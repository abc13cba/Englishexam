import { useMemo, useState } from 'react'
import {
  DAILY_NEW_CAP,
  focusGrade,
  isCardDue,
  type RecallCard,
  type RecallStyle,
} from '../lib/fsrsPipelines'
import type { AnkiProgress } from '../lib/fsrsScheduler'
import type { Passage, VocabGrade } from '../types'

export type ModalTab = 'active' | 'trash' | 'test'

type TestItem = {
  phrase: string
  meaning: string
  grade: VocabGrade
  options: string[]
}

type TestRecord = {
  grade: VocabGrade
  correct: boolean
}

type Props = {
  initialTab: ModalTab
  passageTitle: string
  passageLabel: string
  recallStyle: RecallStyle
  userGrade: VocabGrade
  dailyNewUsed: number
  activeCards: RecallCard[]
  trashedCards: RecallCard[]
  hiddenByGradeCount: number
  progress: AnkiProgress | undefined
  allPassages: Passage[]
  onClose: () => void
  onChangeGrade: (grade: VocabGrade) => void
  onTrashCard: (cardId: string) => void
  onRestoreCard: (cardId: string) => void
  onRestoreAll: () => void
  onDeleteCustomForever: (cardId: string) => void
}

const GRADES: VocabGrade[] = [1, 2, 3, 4, 5]
const TOTAL_TEST_QUESTIONS = 10

function shuffle<T>(list: readonly T[]): T[] {
  const copy = list.slice()
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export default function VocabManagerModal({
  initialTab,
  passageTitle,
  passageLabel,
  recallStyle,
  userGrade,
  dailyNewUsed,
  activeCards,
  trashedCards,
  hiddenByGradeCount,
  progress,
  allPassages,
  onClose,
  onChangeGrade,
  onTrashCard,
  onRestoreCard,
  onRestoreAll,
  onDeleteCustomForever,
}: Props) {
  const [tab, setTab] = useState<ModalTab>(initialTab)

  // Pool grouped by grade 1..5 for adaptive level test
  const testPools = useMemo(() => {
    const byGrade: Record<VocabGrade, { phrase: string; meaning: string; grade: VocabGrade }[]> = {
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
    }
    const seen = new Set<string>()
    allPassages.forEach((p) => {
      p.sentences.forEach((s) => {
        s.focus.forEach((f) => {
          const key = f.phrase.toLowerCase()
          if (!f.phrase || !f.meaning || seen.has(key)) return
          seen.add(key)
          const g = focusGrade(f)
          byGrade[g].push({ phrase: f.phrase, meaning: f.meaning, grade: g })
        })
      })
    })
    const allMeanings = Array.from(
      new Set(Object.values(byGrade).flatMap((list) => list.map((x) => x.meaning))),
    )
    return { byGrade, allMeanings }
  }, [allPassages])

  const pickQuestion = (targetGrade: VocabGrade, usedPhrases: Set<string>): TestItem => {
    const order: VocabGrade[] = [
      targetGrade,
      ...GRADES.filter((g) => g !== targetGrade).sort((a, b) => Math.abs(a - targetGrade) - Math.abs(b - targetGrade)),
    ]
    let chosen: { phrase: string; meaning: string; grade: VocabGrade } | undefined
    for (const g of order) {
      const avail = testPools.byGrade[g].filter((item) => !usedPhrases.has(item.phrase))
      if (avail.length > 0) {
        chosen = avail[Math.floor(Math.random() * avail.length)]
        break
      }
    }
    if (!chosen) {
      const fallback = testPools.byGrade[3][0] ?? { phrase: 'overall', meaning: '전반적인', grade: 4 as VocabGrade }
      chosen = fallback
    }
    const distractors = shuffle(testPools.allMeanings.filter((m) => m !== chosen.meaning)).slice(0, 3)
    return {
      ...chosen,
      options: shuffle([chosen.meaning, ...distractors]),
    }
  }

  const [testUsed, setTestUsed] = useState<Set<string>>(() => new Set())
  const [testCurrent, setTestCurrent] = useState<TestItem>(() => pickQuestion(3, new Set()))
  const [testHistory, setTestHistory] = useState<TestRecord[]>([])

  const restartTest = () => {
    const freshUsed = new Set<string>()
    setTestUsed(freshUsed)
    setTestHistory([])
    setTestCurrent(pickQuestion(3, freshUsed))
  }

  const answerTest = (pickedMeaning: string | null) => {
    const isCorrect = pickedMeaning !== null && pickedMeaning === testCurrent.meaning
    const nextHistory = [...testHistory, { grade: testCurrent.grade, correct: isCorrect }]
    setTestHistory(nextHistory)
    if (nextHistory.length >= TOTAL_TEST_QUESTIONS) return

    const nextUsed = new Set(testUsed)
    nextUsed.add(testCurrent.phrase)
    setTestUsed(nextUsed)

    const nextGrade = (
      isCorrect ? Math.max(1, testCurrent.grade - 1) : Math.min(5, testCurrent.grade + 1)
    ) as VocabGrade
    setTestCurrent(pickQuestion(nextGrade, nextUsed))
  }

  const testDone = testHistory.length >= TOTAL_TEST_QUESTIONS

  const recommendedGrade = useMemo<VocabGrade>(() => {
    if (!testDone) return userGrade
    // Highest difficulty grade (1..5) with >= 60% accuracy (or trailing convergence average)
    const recent = testHistory.slice(-5)
    const correctRecent = recent.filter((r) => r.correct)
    if (correctRecent.length === 0) return 5
    const avg = recent.reduce((acc, r) => acc + (r.correct ? r.grade : Math.min(5, r.grade + 1)), 0) / recent.length
    const clamped = Math.max(1, Math.min(5, Math.round(avg)))
    return clamped as VocabGrade
  }, [testDone, testHistory, userGrade])

  const pipelineName = recallStyle === 'meaning' ? '해석' : '빈칸'

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="체화 어휘 관리" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <span className="label">
              {passageLabel} · {pipelineName} 체화 파이프라인
            </span>
            <h3>{passageTitle}</h3>
          </div>
          <button type="button" className="sel-close" aria-label="닫기" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'active'}
            className={tab === 'active' ? 'on' : ''}
            onClick={() => setTab('active')}
          >
            체화 목록 ({activeCards.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'trash'}
            className={tab === 'trash' ? 'on' : ''}
            onClick={() => setTab('trash')}
          >
            휴지통 ({trashedCards.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'test'}
            className={tab === 'test' ? 'on' : ''}
            onClick={() => {
              setTab('test')
              if (testDone) restartTest()
            }}
          >
            수준 테스트
          </button>
        </div>

        {tab === 'active' && (
          <div className="modal-body">
            <div className="grade-bar">
              <div className="grade-bar-top">
                <span className="label">내 어휘 등급 (1~{userGrade}등급 체화)</span>
                <span className="label num">
                  오늘 신규 유입 {Math.min(dailyNewUsed, DAILY_NEW_CAP)} / {DAILY_NEW_CAP}
                </span>
              </div>
              <div className="grade-pills">
                {GRADES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={`gpill num ${userGrade === g ? 'on' : ''}`}
                    onClick={() => onChangeGrade(g)}
                  >
                    {g}등급
                  </button>
                ))}
              </div>
              <p className="grade-note">
                등급을 올려도 기존 FSRS 기록은 보존되며, 낮추면 기존 복습 우선 후 신규 어휘가 하루 {DAILY_NEW_CAP}개씩 점진 유입됩니다.
                {hiddenByGradeCount > 0 ? ` (현재 등급 밖 ${hiddenByGradeCount}개 숨김)` : ''}
              </p>
            </div>

            {activeCards.length === 0 ? (
              <p className="modal-empty">
                현재 등급({userGrade}등급)에 해당하는 활성 어휘가 없습니다. 등급을 낮추거나 지문에서 표현을 드래그해 추가해 보세요.
              </p>
            ) : (
              <div className="mlist">
                {activeCards.map((card) => {
                  const state = progress?.cards[card.cardId]
                  const statusLabel = !state ? '신규' : isCardDue(state) ? '복습' : '완료'
                  const statusCls = !state ? 'new' : isCardDue(state) ? 'due' : 'done'
                  return (
                    <div key={card.cardId} className="mitem">
                      <span className="gbadge num">{card.custom ? '내 표현' : `${card.grade}등급`}</span>
                      <div className="mitem-main">
                        <div className="mitem-phrase">
                          <span className="mitem-s num">S{card.sentenceIndex + 1}</span>
                          <strong>{card.phrase}</strong>
                          <span className={`sdot ${statusCls}`}>{statusLabel}</span>
                        </div>
                        {card.meaning && <div className="mitem-mean">{card.meaning}</div>}
                      </div>
                      <button
                        type="button"
                        className="mitem-btn danger"
                        onClick={() => onTrashCard(card.cardId)}
                      >
                        삭제
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'trash' && (
          <div className="modal-body">
            <div className="trash-head">
              <span className="label">삭제한 어휘는 FSRS 기록과 함께 보관됩니다 (수동 복구 가능)</span>
              {trashedCards.length > 0 && (
                <button type="button" className="mitem-btn" onClick={onRestoreAll}>
                  전체 복구
                </button>
              )}
            </div>

            {trashedCards.length === 0 ? (
              <p className="modal-empty">휴지통이 비어 있습니다.</p>
            ) : (
              <div className="mlist">
                {trashedCards.map((card) => (
                  <div key={card.cardId} className="mitem">
                    <span className="gbadge num">{card.custom ? '내 표현' : `${card.grade}등급`}</span>
                    <div className="mitem-main">
                      <div className="mitem-phrase">
                        <span className="mitem-s num">S{card.sentenceIndex + 1}</span>
                        <strong>{card.phrase}</strong>
                      </div>
                      {card.meaning && <div className="mitem-mean">{card.meaning}</div>}
                    </div>
                    <div className="mitem-actions">
                      <button
                        type="button"
                        className="mitem-btn primary"
                        onClick={() => onRestoreCard(card.cardId)}
                      >
                        복구
                      </button>
                      {card.custom && (
                        <button
                          type="button"
                          className="mitem-btn danger"
                          onClick={() => onDeleteCustomForever(card.cardId)}
                        >
                          영구삭제
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'test' && (
          <div className="modal-body">
            {!testDone ? (
              <div className="ltest">
                <div className="ltest-meta">
                  <span className="label num">
                    문항 {testHistory.length + 1} / {TOTAL_TEST_QUESTIONS}
                  </span>
                  <span className="gbadge num">현재 탐색: {testCurrent.grade}등급</span>
                </div>
                <div className="ltest-word">{testCurrent.phrase}</div>
                <div className="ltest-opts">
                  {testCurrent.options.map((opt, idx) => (
                    <button key={opt} type="button" className="opt" onClick={() => answerTest(opt)}>
                      <b className="num">{idx + 1}</b>
                      <span>{opt}</span>
                    </button>
                  ))}
                  <button type="button" className="opt idk" onClick={() => answerTest(null)}>
                    <b>?</b>
                    <span>모름 (찍지 않고 넘어가기)</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="ltest-done">
                <span className="label">진단 완료</span>
                <div className="ltest-grade num">{recommendedGrade}등급</div>
                <p className="grade-note">
                  • <strong>지문 체화</strong>: 1~{recommendedGrade}등급 표현 집중 체화
                  <br />• <strong>어휘 변형</strong>: 1~{Math.max(4, recommendedGrade)}등급 + 반복 핵심 키워드 전체 반영
                  <br />• 등급을 낮출 경우 기존 복습 우선 + 신규 하루 {DAILY_NEW_CAP}개 점진 유입
                </p>
                <div className="next-row">
                  <button
                    type="button"
                    className="next vsubmit"
                    onClick={() => {
                      onChangeGrade(recommendedGrade)
                      setTab('active')
                    }}
                  >
                    {recommendedGrade}등급 적용하기
                  </button>
                  <button type="button" className="next ghost" onClick={restartTest}>
                    다시 테스트
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
