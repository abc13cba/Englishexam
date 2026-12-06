import { useEffect, useMemo, useRef, useState } from 'react'
import { ScreenHelp } from './ScreenHelp'
import { RotateCcw, Trash2, X } from 'lucide-react'
import { levelTestBank, type LevelTestQuestion } from '../content/generated/index'
import {
  DAILY_NEW_CAP,
  isCardDue,
  type RecallCard,
  type RecallStyle,
} from '../lib/fsrsPipelines'
import type { AnkiProgress } from '../lib/fsrsScheduler'
import type { Passage, VocabGrade } from '../types'

export type ModalTab = 'active' | 'trash' | 'test'

type TestItem = {
  id: string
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
  allPassages?: Passage[]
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
  onClose,
  onChangeGrade,
  onTrashCard,
  onRestoreCard,
  onRestoreAll,
  onDeleteCustomForever,
}: Props) {
  const [tab, setTab] = useState<ModalTab>(initialTab)
  const boxRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    boxRef.current?.focus()
    return () => {
      prev?.focus()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  // Curated 100-item level test bank grouped by grade 1..5 (20 per grade)
  const testPools = useMemo(() => {
    const byGrade: Record<VocabGrade, LevelTestQuestion[]> = {
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
    }
    levelTestBank.forEach((item) => {
      byGrade[item.grade].push(item)
    })
    return byGrade
  }, [])

  const pickQuestion = (targetGrade: VocabGrade, usedIds: Set<string>): TestItem => {
    const order: VocabGrade[] = [
      targetGrade,
      ...GRADES.filter((g) => g !== targetGrade).sort((a, b) => Math.abs(a - targetGrade) - Math.abs(b - targetGrade)),
    ]
    let chosen: LevelTestQuestion | undefined
    for (const g of order) {
      const avail = testPools[g].filter((item) => !usedIds.has(item.id))
      if (avail.length > 0) {
        chosen = avail[Math.floor(Math.random() * avail.length)]
        break
      }
    }
    if (!chosen) {
      chosen = testPools[3][0] ?? levelTestBank[0]
    }
    return {
      id: chosen.id,
      phrase: chosen.phrase,
      meaning: chosen.answer,
      grade: chosen.grade,
      options: shuffle([chosen.answer, ...chosen.distractors]),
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
    nextUsed.add(testCurrent.id)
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
      <div ref={boxRef} tabIndex={-1} className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <span className="label">
              {passageLabel} · {pipelineName} 체화
            </span>
            <h3>{passageTitle}</h3>
          </div>
          <button type="button" className="sel-close" aria-label="닫기" onClick={onClose}>
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-tabs" role="tablist" aria-label="어휘 관리 탭">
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
            <ScreenHelp topic="vocabulary" />
            <div className="grade-bar">
              <div className="grade-bar-top">
                <span className="label">내 어휘 등급 (1~{userGrade}등급 체화)</span>
                <span className="label num">
                  오늘 새 표현 {Math.min(dailyNewUsed, DAILY_NEW_CAP)} / {DAILY_NEW_CAP}
                </span>
              </div>
              <div className="grade-pills">
                {GRADES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={userGrade === g}
                    className={`gpill num ${userGrade === g ? 'on' : ''}`}
                    onClick={() => onChangeGrade(g)}
                  >
                    {g}등급
                  </button>
                ))}
              </div>
              <p className="grade-note">
                등급을 바꿔도 복습 기록은 그대로입니다. 등급을 낮추면 복습할 표현을 먼저 보여주고 새 어휘는 하루 최대 {DAILY_NEW_CAP}개씩 들어옵니다.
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
                  const statusLabel = !state ? '새 표현' : isCardDue(state) ? '복습 차례' : '나중에'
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
                        <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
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
            <ScreenHelp topic="trash" />
            <div className="trash-head">
              <span className="label">휴지통의 어휘는 복습 기록과 함께 되살릴 수 있습니다</span>
              {trashedCards.length > 0 && (
                <button type="button" className="mitem-btn" onClick={onRestoreAll}>
                  <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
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
                        <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
                        복구
                      </button>
                      {card.custom && (
                        <button
                          type="button"
                          className="mitem-btn danger"
                          onClick={() => onDeleteCustomForever(card.cardId)}
                        >
                          <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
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
            <ScreenHelp topic="level" />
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
                <ul className="tut-list ltest-done-list">
                  <li>
                    <strong>지문 체화</strong>: 1~{recommendedGrade}등급 표현 집중 체화
                  </li>
                  <li>
                    <strong>어휘 변형</strong>: 1~{Math.max(4, recommendedGrade)}등급 + 반복 핵심 키워드 전체 반영
                  </li>
                  <li>
                    등급을 낮추면 복습할 표현부터 보여주고 새 어휘는 하루 최대 {DAILY_NEW_CAP}개씩 추가됩니다
                  </li>
                </ul>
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
