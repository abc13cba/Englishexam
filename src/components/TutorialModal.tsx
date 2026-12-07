import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import accountImage from '../assets/tutorial/account.png'
import arrangeImage from '../assets/tutorial/arrange.png'
import practiceImage from '../assets/tutorial/practice.png'
import readingImage from '../assets/tutorial/reading.png'
import recallImage from '../assets/tutorial/recall.png'
import recallRatingImage from '../assets/tutorial/recall-rating.png'
import { PRACTICE_OVERVIEW, RECALL_OVERVIEW } from './ScreenHelp'

export const CURRENT_TUTORIAL_VERSION = 1

export interface TutorialModalProps {
  onComplete: () => void
  onSkip: () => void
}

interface TutorialVisual {
  image: string
  height: number
  annotations: { x: number; y: number; label: string }[]
  showMoveArrow?: boolean
}

interface TutorialStep extends TutorialVisual {
  title: string
  overview?: string
  followup?: TutorialVisual
}

const STEPS: TutorialStep[] = [
  {
    title: '지문 골라 읽기',
    image: readingImage,
    height: 535,
    annotations: [
      { x: 43.8, y: 2.8, label: '지문 탭 열기' },
      { x: 19, y: 14, label: '모의고사 또는 교과서' },
      { x: 16.1, y: 24.1, label: '지문 번호 고르기' },
      { x: 41.2, y: 55, label: '표현 표시를 켜고 밑줄을 눌러 뜻 보기' },
      { x: 59.6, y: 55, label: '문장 듣기를 켠 뒤 영어 문장 누르기' },
    ],
  },
  {
    title: '뜻과 빈칸 복습하기',
    image: recallImage,
    height: 125,
    overview: RECALL_OVERVIEW,
    annotations: [
      { x: 26.7, y: 56.8, label: '체화에서 해석 또는 빈칸' },
      { x: 55.6, y: 56.8, label: '떠올린 뒤 정답 보기' },
    ],
    followup: {
      image: recallRatingImage,
      height: 93,
      annotations: [
        { x: 28.9, y: 41.9, label: '떠오르지 않았으면 다시' },
        { x: 65.7, y: 41.9, label: '곧바로 떠올랐으면 쉬움' },
      ],
    },
  },
  {
    title: '유형연습으로 지문 다시 풀기',
    overview: PRACTICE_OVERVIEW,
    image: practiceImage,
    height: 373,
    annotations: [
      { x: 58.4, y: 4, label: '유형연습 탭 열기' },
      { x: 33.4, y: 35.1, label: '풀고 싶은 유형 고르기' },
    ],
  },
  {
    title: '문장 순서 바꾸기',
    image: arrangeImage,
    height: 199,
    showMoveArrow: true,
    annotations: [
      { x: 90.3, y: 67.2, label: '손잡이 길게 누르기' },
      { x: 90.3, y: 32.1, label: '원하는 위치에 놓기' },
    ],
  },
  {
    title: '다른 기기에서 이어서 공부하기',
    image: accountImage,
    height: 679,
    annotations: [
      { x: 94.4, y: 14.6, label: '로그인 메뉴에서 회원가입' },
      { x: 94.4, y: 26.7, label: '아이디 정하기' },
      { x: 94.4, y: 60.2, label: '비밀번호 입력' },
      { x: 94.4, y: 69.6, label: '회원가입 누르기' },
    ],
  },
]

function TutorialFigure({ visual, label, offset = 0 }: { visual: TutorialVisual; label: string; offset?: number }) {
  return (
    <div className="tut-visual">
      <img src={visual.image} width={390} height={visual.height} alt={label} />
      {visual.showMoveArrow && <span className="tut-move-arrow" aria-hidden="true" />}
      {visual.annotations.map(({ x, y, label }, index) => (
        <span key={label} className="tut-marker num" style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true">
          {offset + index + 1}
        </span>
      ))}
    </div>
  )
}

export function TutorialModal({ onComplete, onSkip }: TutorialModalProps) {
  const [stepIndex, setStepIndex] = useState(0)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const step = STEPS[stepIndex]
  const annotations = [...step.annotations, ...(step.followup?.annotations ?? [])]
  const isFirst = stepIndex === 0
  const isLast = stepIndex === STEPS.length - 1

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }, [stepIndex])

  useEffect(() => {
    for (const source of STEPS.slice(1).flatMap((step) => step.followup ? [step.image, step.followup.image] : [step.image])) {
      const image = new Image()
      image.src = source
    }
  }, [])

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
        onSkip()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onSkip])

  return (
    <div
      className="modal-backdrop tut-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="read:on 사용 가이드"
      onClick={onSkip}
    >
      <div
        ref={boxRef}
        tabIndex={-1}
        className="modal-box tut-box"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="tut-step-meta num">{stepIndex + 1} / {STEPS.length}</span>
            <h3>{step.title}</h3>
          </div>
          <button type="button" className="sel-close" aria-label="튜토리얼 닫기" onClick={onSkip}>
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body" ref={bodyRef}>
          {step.overview && <p className="tut-overview">{step.overview}</p>}
          <TutorialFigure key={step.image} visual={step} label={`read:on 화면 예시 · ${step.title}`} />
          {step.followup && (
            <TutorialFigure visual={step.followup} label="정답을 본 뒤 고르는 체화 평가 버튼" offset={step.annotations.length} />
          )}
          <ol className="tut-actions">
            {annotations.map(({ label }) => <li key={label}>{label}</li>)}
          </ol>
        </div>

        <div className="modal-foot">
          <div className="tut-steps" role="tablist" aria-label="튜토리얼 단계">
            {STEPS.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                role="tab"
                aria-selected={idx === stepIndex}
                aria-label={`${idx + 1}단계: ${s.title}`}
                className={`tut-dot ${idx === stepIndex ? 'on' : ''}`}
                onClick={() => setStepIndex(idx)}
              />
            ))}
          </div>

          <div className="tut-foot">
            <button type="button" className="mitem-btn" onClick={onSkip}>
              건너뛰기
            </button>
            <div className="tut-foot-right">
              {!isFirst && (
                <button
                  type="button"
                  className="next ghost"
                  onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                >
                  <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
                  이전
                </button>
              )}
              {isLast ? (
                <button type="button" className="next vsubmit" onClick={onComplete}>
                  시작하기
                  <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="next vsubmit"
                  onClick={() => setStepIndex((prev) => Math.min(STEPS.length - 1, prev + 1))}
                >
                  다음
                  <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default TutorialModal
