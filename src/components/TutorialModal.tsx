import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, X } from 'lucide-react'
import arrangeImage from '../assets/tutorial/arrange.png'
import practiceImage from '../assets/tutorial/practice.png'
import readingImage from '../assets/tutorial/reading.png'
import recallImage from '../assets/tutorial/recall.png'
import recallRatingImage from '../assets/tutorial/recall-rating.png'
import homeImage from '../assets/tutorial/guide-home.png'
import readerDockImage from '../assets/tutorial/guide-reading-dock.png'
import expressionsImage from '../assets/tutorial/guide-expressions.png'
import levelImage from '../assets/tutorial/guide-level.png'
import titleImage from '../assets/tutorial/guide-title.png'
import vocabImage from '../assets/tutorial/guide-vocab.png'
import { guideHelp } from './ScreenHelp'
import { guideSections, type GuideLesson, type GuideTopic } from '../lib/studyGuide'

export const CURRENT_TUTORIAL_VERSION = 2

type Marker = readonly [x: number, y: number, instruction: string]
type Visual = {
  image: string
  height: number
  alt: string
  markers: readonly Marker[]
  moveArrow?: boolean
}
type Lesson = {
  tab: string
  title: string
  lead?: string
  types?: string
  visuals?: Visual[]
  detail?: string
}

const guideOrder = guideSections.flatMap<GuideLesson>((section) => section.topics)

const lessons: Record<GuideLesson, Lesson> = {
  intro: {
    tab: '소개', title: '빈출 문제와 자동 복습',
    lead: '대원고 기출을 바탕으로 만든 내신 영어 공부 순서예요. 시험범위 지문과 자주 나오는 문제를 휴대폰에서 익히고 복습할 수 있어요.',
  },
  home: {
    tab: '홈', title: '시험까지 남은 시간부터 정해요',
    lead: '홈의 복습 방식에서 시험까지 남은 시간에 맞는 것을 고르고, 복습 시작을 누르세요.',
    visuals: [{ image: homeImage, height: 240, alt: '홈의 복습 방식 선택과 복습 시작 버튼', markers: [
      [33.3, 23.9, '시험 직전 · 시험이 코앞이고 아직 범위를 다 못 봤다면 범위 훑기로 한 바퀴 돌아요. 한 지문이 특히 어렵다면 한 지문 집중을 고르세요.'],
      [62.6, 23.9, '시험 대비 · 범위가 정해졌고 복습할 시간이 며칠 이상 남았을 때 골라요. 시험 전에 같은 표현과 지문을 더 자주 봐요.'],
      [91.8, 23.9, '장기 학습 · 시험이 멀거나 평소에 꾸준히 공부할 때 골라요. 잘 기억한 표현과 맞힌 지문은 더 긴 간격으로 다시 나와요.'],
      [32, 74.5, '복습 시작을 누르면 오늘 볼 표현이 열려요. 시험범위 내용을 처음부터 익히려면 상단 지문으로, 빈출 문제를 풀려면 유형연습으로 가세요.'],
    ] }],
    detail: '시험 직전에 한 연습은 학습 횟수에 기록돼요. 시험 대비와 장기 학습은 정답과 평가 기록으로 다음 복습 시점을 계산해요.',
  },
  passage: {
    tab: '지문 읽기', title: '지문의 전체 뜻부터 잡아요',
    lead: '영어 원문과 한글 해석을 함께 보고, 각 문장이 앞뒤 내용과 어떻게 이어지는지 읽어 보세요.',
    types: '내용 일치 · 흐름과 무관한 문장 · 구·문장 빈칸 · 지칭 대상 · 이어질 내용 추론',
    detail: 'AI 답변 아래에서 이어서 물어보거나 세 줄 요약을 요청할 수 있어요. 휴대폰에서는 대화창 위 손잡이를 끌면 지문을 보면서 질문할 수 있어요.',
    visuals: [
      { image: readingImage, height: 591, alt: '지문 출처와 번호를 고르고 문장 듣기를 켜는 화면', markers: [
        [15.8, 20.7, '모의고사나 교과서를 고르세요.'],
        [15.8, 29.8, '시험범위 지문 번호나 교과서 단원을 고르면 영어와 해석을 볼 수 있어요.'],
        [59.6, 58, '문장 듣기를 켜고 영어 문장을 누르면 그 문장만 재생돼요.'],
      ] },
      { image: readerDockImage, height: 121, alt: '지문 아래 보기 설정, 전체 듣기와 AI 질문 별 버튼', markers: [
        [16.8, 55.4, '좌우·상하로 영어와 한글 해석의 위치를 바꿔요.'],
        [30.6, 55.4, '문장별·전체로 한 문장씩 볼지, 지문을 한꺼번에 볼지 정해요.'],
        [42.9, 55.4, '번호로 문장 번호를 표시하거나 숨겨요.'],
        [67.3, 55.4, '전체 듣기로 열린 지문을 처음부터 들어요.'],
        [80.2, 53.1, '별 버튼의 AI 질문에서 지문을 두고 물어보세요. 예를 들어 “2번 문장에서 글쓴이는 무엇을 준비해?”라고 쓰고, 답변의 문장 번호를 누르면 원문 근거로 이동해요.'],
      ] },
    ],
  },
  expressions: {
    tab: '표현', title: '내 수준에 맞는 표현을 골라 봐요',
    lead: '설정한 등급까지의 표현과 선생님 필기, 내가 추가한 표현이 체화 목록에 들어가요.',
    types: '본문 표현 그대로 나온 어휘 오류와 단어 빈칸 · 문맥 속 단어 뜻 · 뜻이 같은 표현',
    visuals: [
      { image: expressionsImage, height: 387, alt: '어휘 등급과 표현 표시 버튼, 밑줄 친 본문 표현', markers: [
        [73.7, 11.2, '지문 상단의 등급 버튼을 누르면 수준 테스트가 열려요. 어휘 목록에서는 등급을 직접 바꿀 수 있어요.'],
        [41.2, 11.2, '표현 표시를 켜면 체화 목록에 있는 표현에 밑줄이 생겨요.'],
        [38.3, 83.3, '밑줄 친 표현을 누르면 그 자리에서 한글 뜻을 볼 수 있어요.'],
      ] },
      { image: levelImage, height: 295, alt: '수준 테스트의 뜻 선택 화면', markers: [
        [94.4, 11.3, '수준 테스트 탭을 열면 영어 표현이 하나씩 나와요.'],
        [94.4, 77.3, '뜻을 고르고, 모르면 모름으로 넘어가세요. 마지막에 추천 등급을 적용해요.'],
      ] },
    ],
  },
  recall: {
    tab: '체화', title: '뜻과 빈칸을 떠올려 본 뒤 평가해요',
    lead: '읽기 화면 아래 체화를 누르면 공부할 표현이 하나씩 나와요.',
    visuals: [
      { image: readerDockImage, height: 121, alt: '지문 하단의 체화 진입 버튼', markers: [
        [91.9, 55.4, '체화를 눌러 이 지문의 표현 복습을 시작하세요.'],
      ] },
      { image: recallImage, height: 125, alt: '체화에서 복습 방식 전환과 정답 보기', markers: [
        [26.7, 56.8, '해석은 표현의 뜻을, 빈칸은 문장 속 영어 표현을 머릿속으로 떠올려요.'],
        [55.6, 56.8, '떠올린 뒤 정답 보기를 눌러 확인해요.'],
      ] },
      { image: recallRatingImage, height: 93, alt: '정답을 본 뒤 고르는 체화 평가 버튼', markers: [
        [28.9, 41.9, '기억나지 않으면 다시, 많이 망설였으면 어려움을 눌러요.'],
        [65.7, 41.9, '생각해서 맞혔으면 보통, 바로 떠올랐으면 쉬움을 눌러요.'],
      ] },
    ],
    detail: '평가한 기록으로 다음 복습 시점을 정해요. 헷갈린 표현은 더 일찍, 잘 기억한 표현은 나중에 다시 나와요. 홈의 복습 시작을 누르면 다시 볼 차례부터 이어져요.',
  },
  arr: {
    tab: '무작위 배열', title: '흐름을 떠올리며 문장을 배치해요',
    lead: '유형연습에서 모의고사 또는 교과서를 고르고, 전체를 돌거나 특정 지문을 골라 반복할 수 있어요.',
    types: '문장 순서 · 문장 삽입',
    visuals: [
      { image: practiceImage, height: 544, alt: '유형연습과 무작위 배열을 선택하는 화면', markers: [
        [90.3, 13.5, '유형연습을 열고 출처와 공부할 범위를 골라요.'],
        [31, 33, '무작위 배열을 고르세요.'],
        [29.5, 81.5, '도움이 필요하면 문장을 놓기 전에 첫 문장 고정을 켜요.'],
      ] },
      { image: arrangeImage, height: 199, alt: '놓은 문장을 손잡이로 옮기는 화면', moveArrow: true, markers: [
        [90.3, 67.2, '아래에서 문장을 누르면 순서에 들어가요. 이미 놓은 문장을 다시 누르면 뺄 수 있어요.'],
        [90.3, 32.1, '놓은 문장을 옮길 때는 손잡이를 길게 눌러 원하는 위치에 놓아요. 모두 배치한 뒤 채점하기를 누르세요.'],
      ] },
    ],
    detail: '채점 후 정답 순서를 비교하고, 다시 섞어 같은 지문을 풀어 보세요. 전체에서 다음 문제로 가면 다른 지문을 풀어요. 틀렸던 지문은 시간이 지나 복습으로 다시 나올 수 있어요.',
  },
  ttl: {
    tab: '제목·주장', title: '비슷한 선택지에서 글의 핵심을 골라요',
    lead: '유형연습 → 제목·주장을 고른 뒤, 영어 또는 한글로 선택지 언어를 정해요. 제목, 주장, 요지 중 무엇을 묻는지 먼저 확인하세요.',
    types: '제목 · 주장 · 요지',
    visuals: [{ image: titleImage, height: 244, alt: '제목·주장 문제의 선택지 화면', markers: [
      [91.3, 40, '지문에서 반복되는 대상과 글쓴이가 말하려는 한 가지를 떠올리고, 가장 잘 담은 선택지를 고르세요.'],
      [91.3, 66.1, '선택하는 즉시 채점해요. 비슷해 보인 오답이 왜 틀렸는지 각 선택지의 해설을 비교하세요.'],
    ] }],
    detail: '길게 읽을 때는 하단 지문으로·선택지로 버튼으로 오갈 수 있어요. 해설을 읽은 뒤 다음 문제를 누르세요. 같은 지문도 다음 복습에서 질문과 선택지가 달라질 수 있어요.',
  },
  voc: {
    tab: '어휘 변형', title: '문맥에 어긋나는 표현만 골라요',
    lead: '유형연습 → 어휘 변형에서 지문을 읽어요. 원문과 다른 단어가 들어가 있어도 뜻이 자연스러우면 그대로 두세요.',
    types: '바뀐 단어의 어휘 오류 · 변형된 본문·요약문 단어 빈칸',
    visuals: [{ image: vocabImage, height: 453, alt: '문맥과 어울리지 않는 표현을 고르고 채점하는 화면', markers: [
      [73.1, 11.5, '표시된 표현 중 문맥과 맞지 않는 것만 누르세요. 한 번 더 누르면 선택을 취소해요.'],
      [95.1, 90.5, '선택한 표현 채점을 누르세요. 모두 자연스러우면 모두 맞음으로 채점을 누르면 돼요.'],
    ] }],
    detail: '채점 뒤 놓친 표현과 잘못 고른 표현을 원문 뜻과 비교하세요. 같은 지문 새 변형을 누르면 바뀐 표현으로 다시 연습할 수 있어요. 전체에서 틀린 지문은 더 일찍 복습에 돌아와요.',
  },
  strategy: {
    tab: '기말 전략', title: '이번 기말 전략 확인하기',
    lead: '고2 기출을 바탕으로 지문 읽기와 유형연습이 어떤 문제에 연결되는지, 각각 한 시험에서 평균 몇 문항이었는지 확인할 수 있어요.',
  },
}

function TutorialFigure({ visual, start }: { visual: Visual; start: number }) {
  return (
    <figure className="tut-figure">
      <div className="tut-visual">
        <img src={visual.image} width={390} height={visual.height} alt={visual.alt} />
        {visual.moveArrow && <span className="tut-move-arrow" aria-hidden="true" />}
        {visual.markers.map(([x, y, instruction], idx) => (
          <span key={instruction} className="tut-marker num" style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true">
            {start + idx}
          </span>
        ))}
      </div>
      <figcaption>
        <ol className="tut-actions" start={start}>
          {visual.markers.map(([, , instruction]) => <li key={instruction}>{instruction}</li>)}
        </ol>
      </figcaption>
    </figure>
  )
}

function isGuideLesson(topic: GuideTopic): topic is GuideLesson {
  return guideOrder.some((item) => item === topic)
}

export default function TutorialModal({
  initialTopic, onComplete, onSkip, onOpenStrategy,
}: {
  initialTopic: GuideTopic
  onComplete: () => void
  onSkip: () => void
  onOpenStrategy: () => void
}) {
  const [topic, setTopic] = useState(initialTopic)
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const tabs = useRef<HTMLDivElement>(null)
  const sectionIndex = guideSections.findIndex((section) => section.topics.some((item) => item === topic))
  const section = guideSections[sectionIndex]
  const isLesson = isGuideLesson(topic)
  const lessonIndex = isLesson ? guideOrder.indexOf(topic) : -1
  const lesson = isLesson ? lessons[topic] : null
  const extra = isLesson ? null : guideHelp[topic]
  const lastPage = lessonIndex === guideOrder.length - 1
  const lessonHelp = lesson && topic in guideHelp ? guideHelp[topic as keyof typeof guideHelp] : null

  useLayoutEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
    return () => el?.close()
  }, [])

  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [topic])

  const visuals = lesson?.visuals ?? []
  return (
    <dialog
      ref={dialog}
      className="guide-dialog"
      aria-label="read:on 사용 가이드"
      onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation() }}
      onCancel={(event) => { event.preventDefault(); onSkip() }}
      onClick={(event) => { if (event.target === event.currentTarget) onSkip() }}
    >
      <div className="modal-box tut-box">
        <div className="modal-head">
          <div>
            {section && <span className="tut-step-meta num">{sectionIndex + 1} / {guideSections.length}</span>}
            <h3 id="guide-heading">{lesson?.title ?? extra?.title}</h3>
          </div>
          <button type="button" className="sel-close" aria-label="튜토리얼 닫기" onClick={onSkip}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {section && (
          <div ref={tabs} className="tut-steps" role="tablist" aria-label="튜토리얼 목차">
            {guideSections.map((item, i) => (
              <button key={item.label} id={`guide-tab-${i}`} type="button" role="tab" aria-selected={i === sectionIndex}
                aria-controls="guide-body" tabIndex={i === sectionIndex ? 0 : -1}
                onClick={() => { if (i !== sectionIndex) setTopic(item.topics[0]) }}
                onKeyDown={(event) => {
                  const positions: Record<string, number> = {
                    ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: guideSections.length - 1,
                  }
                  const requested = positions[event.key]
                  if (requested === undefined) return
                  event.preventDefault()
                  const next = Math.min(guideSections.length - 1, Math.max(0, requested))
                  if (next !== i) setTopic(guideSections[next].topics[0])
                  tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
                }}>
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div className="modal-body guide-body" ref={body} id="guide-body" role={section ? 'tabpanel' : undefined}
          aria-labelledby={section ? `guide-tab-${sectionIndex}` : 'guide-heading'}>
          {section && section.topics.length > 1 && (
            <div className="tut-substeps" role="group" aria-label={`${section.label} 세부 목차`}>
              {section.topics.map((item) => (
                <button key={item} type="button" aria-current={item === topic ? 'true' : undefined}
                  onClick={() => setTopic(item)}>
                  {lessons[item].tab}
                </button>
              ))}
            </div>
          )}
          {lesson?.lead && <p className="guide-lead">{lesson.lead}</p>}
          {topic === 'intro' && (
            <dl className="guide-intro">
              <div>
                <dt>기출에서 필요한 문제만</dt>
                <dd>출제된 지문과 유형을 분석해 내용 일치, 문장 순서, 제목·주장, 어휘 변형처럼 시험에 자주 나오는 공부부터 골랐어요.</dd>
              </div>
              <div>
                <dt>내 기록으로 다음 복습을 자동으로</dt>
                <dd>표현을 얼마나 잘 기억했는지, 어느 문제를 틀렸는지에 따라 헷갈린 것부터 다시 나와요. 폰에서 필요한 지문과 문제를 계속 돌며 빈출 유형 대부분에 대비할 수 있어요.</dd>
              </div>
            </dl>
          )}
          {lesson?.types && <p className="guide-type"><strong>대비할 유형</strong> {lesson.types}</p>}
          {visuals.map((visual, i) => (
            <TutorialFigure key={visual.image} visual={visual}
              start={1 + visuals.slice(0, i).reduce((count, preceding) => count + preceding.markers.length, 0)} />
          ))}
          {lesson?.detail && <p className="guide-detail">{lesson.detail}</p>}
          {lessonHelp && (
            <details className="guide-more">
              <summary>세부 조작 더 보기</summary>
              <dl className="guide-intro">
                {lessonHelp.items.map(([label, explanation]) => (
                  <div key={label}><dt>{label}</dt><dd>{explanation}</dd></div>
                ))}
              </dl>
            </details>
          )}
          {topic === 'strategy' && (
            <div className="guide-strategy">
              <p>상단의 종 아이콘에서도 이번 기말 전략을 열 수 있어요.</p>
              <button type="button" className="cta" onClick={onOpenStrategy}>
                이번 기말 전략 바로 보기 <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          )}
          {extra && (
            <dl className="guide-intro">
              {extra.items.map(([label, explanation]) => (
                <div key={label}><dt>{label}</dt><dd>{explanation}</dd></div>
              ))}
            </dl>
          )}
        </div>

        <div className="modal-foot tut-foot">
          <button type="button" className="mitem-btn" onClick={onSkip}>
            {lesson ? '건너뛰기' : '닫기'}
          </button>
          <div className="tut-foot-right">
            {lessonIndex > 0 && (
              <button type="button" className="next ghost" onClick={() => setTopic(guideOrder[lessonIndex - 1])}>
                <ChevronLeft size={16} aria-hidden="true" /> 이전
              </button>
            )}
            {!lesson ? (
              <button type="button" className="next ghost" onClick={() => setTopic('intro')}>전체 사용법</button>
            ) : lastPage ? (
              <button type="button" className="next vsubmit" onClick={onComplete}>시작하기</button>
            ) : (
              <button type="button" className="next vsubmit" onClick={() => setTopic(guideOrder[lessonIndex + 1])}>
                다음 <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  )
}
