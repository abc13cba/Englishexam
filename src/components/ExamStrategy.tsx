import { useLayoutEffect, useRef } from 'react'
import { ArrowRight, X } from 'lucide-react'
import {
  coveragePercent, coveredQuestionTotal, examQuestionTotal, examSamples, skillQuestionCount, strategySkills,
} from '../lib/examStrategy'

export default function ExamStrategy({
  onRead, onPractice,
}: {
  onRead: () => void
  onPractice: () => void
}) {
  const typicalExam = 22
  return (
    <article className="exam-strategy" aria-labelledby="exam-strategy-title">
      <header className="exam-strategy-head">
        <h1 id="exam-strategy-title">이번 기말 전략</h1>
        <p>먼저 시험범위 지문의 뜻을 잡고, 표현과 빈출 유형을 이어서 공부하세요.</p>
      </header>

      <section className="exam-strategy-summary" aria-labelledby="exam-coverage">
        <h2 id="exam-coverage">기출에서 이 다섯 가지 연습과 연결된 문항</h2>
        <p className="exam-strategy-number num"><strong>{coveredQuestionTotal}/{examQuestionTotal}</strong> 문항 <span>{coveragePercent(coveredQuestionTotal)}%</span></p>
        <p>이번 기말의 객관식이 {typicalExam}문항이고 출제 비중이 비슷하다면 약 20~21문항에 해당하는 유형이에요.</p>
      </section>

      <div className="exam-strategy-skills">
        {strategySkills.map((skill) => {
          const count = skillQuestionCount(skill)
          const percent = coveragePercent(count)
          const estimate = (typicalExam * count / examQuestionTotal).toFixed(1)
          return (
            <section className="exam-strategy-skill" key={skill.label}>
              <div>
                <p className="exam-strategy-tab">{skill.tab}</p>
                <h2>{skill.label}</h2>
                <p>{skill.types}</p>
              </div>
              <div className="exam-strategy-metric num">
                <strong>{count}문항 <span>{percent}%</span></strong>
                <span>{typicalExam}문항 기준 약 {estimate}개</span>
              </div>
            </section>
          )
        })}
      </div>

      <section className="exam-strategy-priority" aria-labelledby="exam-order">
        <h2 id="exam-order">시간이 부족하면 모의고사 배열부터</h2>
        <p>고2 기출 4회에서 문장 순서·삽입은 모의고사 8문항, 교과서 4문항이었어요. 문장 순서만 보면 교과서는 2문항이었어요.</p>
        <p><strong>교과서 무작위 배열은 거의 건너뛰세요.</strong> 시간이 남으면 연결어와 문단 흐름만 한 번 확인하고, 모의고사 배열에 시간을 더 쓰세요.</p>
      </section>

      <div className="exam-strategy-actions">
        <button type="button" className="cta" onClick={onRead}>지문 열기 <ArrowRight size={16} aria-hidden="true" /></button>
        <button type="button" className="grade-cta" onClick={onPractice}>유형연습 열기</button>
      </div>

      <p className="exam-strategy-source">
        대원고 영어 내신 분석표의 고2 기출 {examSamples.length}회({examSamples.map((exam) => exam.label).join(', ')}) 객관식 기준이에요.
        22m은 분석표에 기록된 유형별 문항을 합해 22문항으로 집계했어요. 문항마다 관련성이 가장 큰 연습 한 곳에만 넣었어요.
        표에 남은 6문항은 어법 5문항과 추가 문장 절 빈칸 1문항이에요.
        실제 시험 문항 수와 개인 정답률은 달라질 수 있어요.
      </p>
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
