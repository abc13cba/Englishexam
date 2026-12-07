import { useLayoutEffect, useRef } from 'react'
import { ArrowRight, X } from 'lucide-react'
import {
  averageQuestions, coveredQuestionTotal, examQuestionTotal, examSamples, skillQuestionCount, strategySkills,
} from '../lib/examStrategy'

const readingSkills = strategySkills.filter((skill) => skill.tab === '지문')
const practiceSkills = strategySkills.filter((skill) => skill.tab === '유형연습')
const groups = [
  { label: '지문', kind: 'reading', questions: readingSkills.reduce((sum, skill) => sum + skillQuestionCount(skill), 0) },
  { label: '유형연습', kind: 'practice', questions: practiceSkills.reduce((sum, skill) => sum + skillQuestionCount(skill), 0) },
  { label: '그 외', kind: 'other', questions: examQuestionTotal - coveredQuestionTotal },
] as const

function SkillAverages({ skills }: { skills: ReadonlyArray<typeof strategySkills[number]> }) {
  return (
    <dl className="exam-skill-averages">
      {skills.map((skill) => (
        <div key={skill.label}>
          <dt>{skill.label}</dt>
          <dd className="exam-skill-average num">{averageQuestions(skillQuestionCount(skill))}문항</dd>
          <dd className="exam-skill-types">{skill.types}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function ExamStrategy({
  onRead, onPractice,
}: {
  onRead: () => void
  onPractice: () => void
}) {
  return (
    <article className="exam-strategy" aria-labelledby="exam-strategy-title">
      <header className="exam-strategy-head">
        <h1 id="exam-strategy-title">이번 기말 전략</h1>
        <p>시험범위 지문의 뜻을 먼저 잡고, 모의고사 빈출 유형으로 이어가세요.</p>
      </header>

      <section className="exam-recap" aria-labelledby="exam-coverage">
        <div className="exam-recap-lead">
          <h2 id="exam-coverage">고2 기출 4회 분석 결과</h2>
          <p className="exam-strategy-number num">한 시험 평균 <strong>{averageQuestions(coveredQuestionTotal)}</strong> 문항</p>
          <p>객관식 평균 {averageQuestions(examQuestionTotal)}문항 중 지문과 유형연습으로 대비하는 유형의 합계예요.</p>
        </div>

        <figure className="exam-breakdown">
          <figcaption>한 시험의 평균 문항 구성</figcaption>
          <div className="exam-breakdown-track" aria-hidden="true">
            {groups.map(({ kind, questions }) => (
              <span key={kind} data-kind={kind} style={{ flexGrow: questions }} />
            ))}
          </div>
          <dl className="exam-breakdown-key">
            {groups.map(({ label, kind, questions }) => (
              <div key={kind} data-kind={kind}>
                <dt>{label}</dt>
                <dd className="num">{averageQuestions(questions)}문항</dd>
              </div>
            ))}
          </dl>
        </figure>
      </section>

      <div className="exam-study-routes">
        <section className="exam-study-route" aria-labelledby="exam-reading">
          <div className="exam-study-head">
            <div>
              <h2 id="exam-reading">지문의 뜻부터 잡기</h2>
              <p>읽고 뜻을 익힌 뒤, 표현을 떠올려 보세요.</p>
            </div>
            <button type="button" className="exam-study-link" onClick={onRead}>
              지문 열기 <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
          <SkillAverages skills={readingSkills} />
        </section>

        <section className="exam-study-route practice-route" aria-labelledby="exam-practice">
          <div className="exam-study-head">
            <div>
              <h2 id="exam-practice">빈출 유형 풀기</h2>
              <p>무작위 배열, 제목·주장, 어휘 변형을 풀어 보세요.</p>
            </div>
            <button type="button" className="exam-study-link" onClick={onPractice}>
              유형연습 열기 <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
          <SkillAverages skills={practiceSkills} />
        </section>
      </div>

      <aside className="exam-strategy-priority" aria-labelledby="exam-order">
        <h2 id="exam-order">시간이 부족하면 모의고사 배열부터</h2>
        <p>한 시험에서 문장 순서·삽입은 모의고사 지문 평균 2문항, 교과서 평균 1문항이었어요. 문장 순서만 보면 교과서는 평균 0.5문항이었어요.</p>
        <p><strong>교과서 무작위 배열은 거의 건너뛰세요.</strong> 시간이 남으면 연결어와 문단 흐름을 한 번 확인하세요.</p>
      </aside>

      <footer className="exam-strategy-footer">
        <p className="exam-strategy-device">
          화면 디자인을 다듬는 중이에요. 지문과 해석을 한눈에 보려면 휴대폰보다 태블릿 화면을 권장해요.
        </p>
        <details className="exam-strategy-source">
          <summary>집계 기준 보기</summary>
          <p>
            대원고 영어 내신 분석표의 고2 기출 {examSamples.length}회({examSamples.map((exam) => exam.label).join(', ')}) 객관식 기록을 사용했어요.
            22m은 표에 기록된 유형별 문항을 합산했고, 각 문항은 관련성이 가장 큰 연습 한 곳에만 넣었어요.
            어법과 추가 문장 절 빈칸은 연습 합계에서 제외했어요. 실제 기말의 문항 수는 달라질 수 있어요.
          </p>
        </details>
      </footer>
    </article>
  )
}

export function ExamStrategyReminder({
  onOpen, onDismiss, onDismissToday,
}: {
  onOpen: () => void
  onDismiss: () => void
  onDismissToday: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => element?.close()
  }, [])

  return (
    <dialog ref={dialog} className="exam-reminder" aria-labelledby="exam-reminder-title"
      onCancel={(event) => { event.preventDefault(); onDismiss() }}>
      <div className="exam-reminder-head">
        <h2 id="exam-reminder-title">이번 기말 전략을 확인하세요</h2>
        <button type="button" className="top-icon-btn" onClick={onDismiss} aria-label="기말 전략 알림 닫기">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <p>고2 기출을 바탕으로 무엇부터 공부할지, 연습별로 어떤 문제에 대비할 수 있는지 정리했어요.</p>
      <div className="exam-reminder-actions">
        <button type="button" className="cta" onClick={onOpen}>바로 보러가기 <ArrowRight size={16} aria-hidden="true" /></button>
        <button type="button" className="grade-cta" onClick={onDismissToday}>오늘 확인하지 않기</button>
      </div>
    </dialog>
  )
}
