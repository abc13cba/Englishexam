import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

export const CURRENT_TUTORIAL_VERSION = 1

export interface TutorialModalProps {
  onComplete: () => void
  onSkip: () => void
}

interface TutorialStep {
  badge: string
  title: string
  summary: string
  points: string[]
}

const STEPS: TutorialStep[] = [
  {
    badge: '1 / 5 · 구조',
    title: '3개 탭으로 끝내는 영어 시험 대비',
    summary: '사이드바 없이 홈 · 지문 · 유형연습 3개 탭만으로 오늘의 복습과 실전 풀이를 오갈 수 있습니다.',
    points: [
      '홈: 오늘 남은 복습량, 28일 학습 잔디, 지문별 진행률을 한눈에 확인',
      '지문: 모의고사 21지문과 교과서 2·4과 원문·해석 정독 및 체화',
      '유형연습: 어휘변형 · 제목·주장 · 무작위 배열 실전 문제 풀이',
    ],
  },
  {
    badge: '2 / 5 · 지문 체화',
    title: '읽기에서 바로 이어지는 해석·빈칸 체화',
    summary: '하단 독의 체화 버튼으로 원문 위치 그대로 해석 가리기와 핵심 표현 빈칸 훈련을 전환할 수 있습니다.',
    points: [
      '모바일에서도 좌우 2열 보기를 유지해 원문과 해석을 나란히 비교',
      '모르는 표현은 지문에서 드래그해 내 어휘로 바로 추가',
      '이미 아는 표현은 휴지통으로 보내고 필요할 때 언제든 복구',
    ],
  },
  {
    badge: '3 / 5 · 유형연습',
    title: '3가지 실전 유형과 6개 독립 FSRS',
    summary: '기억 곡선(FSRS)이 6개 파이프라인을 따로 추적해 잊기 직전의 지문과 표현을 우선 출제합니다.',
    points: [
      '어휘변형: 유의어·반의어·꼬인어 변형 문항에서 어색한 표현 찾기',
      '제목·주장: 5지선다 전체 지문 문제와 오답 함정(지엽·일반화·반전·이탈) 해설',
      '무작위 배열: 문장 순서 배열로 지문 흐름과 연결어 감각 점검',
    ],
  },
  {
    badge: '4 / 5 · 어휘 관리',
    title: '10문항 적응형 레벨 테스트 (1~5등급)',
    summary: '지문 상단의 등급 버튼을 눌러 내 어휘 수준을 빠르게 진단하고 학습 범위를 맞출 수 있습니다.',
    points: [
      '정답·오답에 따라 난이도가 실시간으로 조절되는 10문항 테스트',
      '설정한 등급에 맞춰 체화 어휘와 어휘변형 출제 범위 자동 조정',
      '등급을 낮춰도 기존 복습이 우선되며 신규 어휘는 하루 15개씩 점진 유입',
    ],
  },
  {
    badge: '5 / 5 · 동기화',
    title: '초대코드 계정 & 오프라인 우선 학습',
    summary: '초대코드로 계정을 만들면 폰과 PC 어디서나 학습 기록이 자동으로 이어집니다.',
    points: [
      '로그인 없이 먼저 공부해도, 나중에 로그인하면 게스트 기록이 자동 병합',
      '오프라인 상태에서도 끊김 없이 학습하고 연결되면 자동 동기화',
      '상단 ? 버튼이나 계정 메뉴에서 이 튜토리얼을 언제든 다시 볼 수 있습니다',
    ],
  },
]

export function TutorialModal({ onComplete, onSkip }: TutorialModalProps) {
  const [stepIndex, setStepIndex] = useState(0)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const step = STEPS[stepIndex]
  const isFirst = stepIndex === 0
  const isLast = stepIndex === STEPS.length - 1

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
            <span className="tut-step-meta num">{step.badge}</span>
            <h3>{step.title}</h3>
          </div>
          <button type="button" className="sel-close" aria-label="튜토리얼 닫기" onClick={onSkip}>
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          <div className="tut-card">
            <p className="tut-summary">{step.summary}</p>
            <ul className="tut-list">
              {step.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="modal-foot">
          <div className="tut-steps" role="tablist" aria-label="튜토리얼 단계">
            {STEPS.map((s, idx) => (
              <button
                key={s.badge}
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
