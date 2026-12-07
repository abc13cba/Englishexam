import {
  useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type KeyboardEvent, type PointerEvent,
} from 'react'
import { ArrowDownRight, ArrowUp, X } from 'lucide-react'
import PassageSparkle from './PassageSparkle'
import { apiClient, ApiClientError } from '../lib/apiClient'
import {
  PASSAGE_ASSISTANT_HISTORY_ANSWER_LIMIT,
  PASSAGE_ASSISTANT_HISTORY_LIMIT,
  PASSAGE_ASSISTANT_QUESTION_LIMIT,
  type PassageAssistantRequest,
  type PassageAssistantResponse,
} from '../lib/passageAssistant'

const summaryQuestion = '이 지문을 세 줄로 요약해 줘.'
const takeawayQuestion = '이 지문의 핵심 주장은 뭐야?'
const sheetQuery = '(max-width: 640px)'
const sheetStops = [0.38, 0.62, 1]
const sheetLabels = ['낮게 보기', '중간 보기', '크게 보기']
const middleStop = 1

function isMobileSheet() {
  return window.matchMedia(sheetQuery).matches
}

function subscribeToSheetSize(onChange: () => void) {
  const query = window.matchMedia(sheetQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function sheetHeights(viewportHeight: number) {
  const max = Math.max(0, viewportHeight - 12)
  return sheetStops.map((stop) => Math.min(max, Math.max(176, Math.round(viewportHeight * stop))))
}

type SheetDrag = { pointerId: number; y: number; height: number; moved: boolean }
type Turn = {
  id: number
  text: string
  body: PassageAssistantRequest
  answer?: PassageAssistantResponse
  error?: string
}
type Availability = 'loading' | 'ready' | 'disabled' | 'unreachable'

export default function PassageAssistant({
  open, passageId, authenticated, selection, onClose, onLogin, onEvidence,
}: {
  open: boolean
  passageId: string
  authenticated: boolean
  selection?: { sentence: number; phrase: string }
  onClose: () => void
  onLogin: () => void
  onEvidence: (sentence: number) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  const nextTurn = useRef(0)
  const drag = useRef<SheetDrag | null>(null)
  const ignoreHandleClick = useRef(false)
  const mobile = useSyncExternalStore(subscribeToSheetSize, isMobileSheet)
  const [sheetStop, setSheetStop] = useState(middleStop)
  const [draft, setDraft] = useState('')
  const [selectedSentence, setSelectedSentence] = useState<number>()
  const [turns, setTurns] = useState<Turn[]>([])
  const [availability, setAvailability] = useState<Availability>('loading')
  const [pendingTurn, setPendingTurn] = useState<number>()
  const working = pendingTurn !== undefined

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    if (element.open && (!open || element.matches(':modal') === mobile)) element.close()
    if (open && !element.open) {
      if (mobile) element.show()
      else element.showModal()
    }
    if (!open) setSheetStop(middleStop)
  }, [open, mobile])

  useEffect(() => {
    if (!open) return
    const status = new AbortController()
    setAvailability((previous) => previous === 'ready' ? previous : 'loading')
    void apiClient.passageAssistantStatus(status.signal).then(
      ({ enabled }) => { if (!status.signal.aborted) setAvailability(enabled ? 'ready' : 'disabled') },
      () => { if (!status.signal.aborted) setAvailability('unreachable') },
    )
    return () => status.abort()
  }, [open])

  useEffect(() => {
    if (!open || !selection) return
    const suffix = '”는 여기서 어떤 뜻인가요?'
    const phrase = selection.phrase.slice(0, PASSAGE_ASSISTANT_QUESTION_LIMIT - suffix.length - 1)
    setDraft(`“${phrase}${suffix}`)
    setSelectedSentence(selection.sentence)
  }, [open, selection])

  useEffect(() => () => request.current?.abort(), [])

  useLayoutEffect(() => {
    const element = dialog.current
    if (!open || !mobile || !element) return
    const viewport = window.visualViewport
    const app = element.closest<HTMLElement>('.app')

    function fitViewport() {
      const viewHeight = viewport?.height ?? window.innerHeight
      const bottom = Math.max(0, window.innerHeight - viewHeight - (viewport?.offsetTop ?? 0))
      const height = sheetHeights(viewHeight)[sheetStop]
      const list = transcript.current
      const atEnd = list && list.scrollHeight - list.clientHeight - list.scrollTop <= 24
      element?.style.setProperty('--assistant-height', `${height}px`)
      element?.style.setProperty('--assistant-bottom', `${bottom}px`)
      app?.style.setProperty('--reader-assistant-space', `${height + bottom}px`)
      if (atEnd) list.scrollTop = list.scrollHeight
    }

    fitViewport()
    window.addEventListener('resize', fitViewport)
    viewport?.addEventListener('resize', fitViewport)
    viewport?.addEventListener('scroll', fitViewport)
    return () => {
      window.removeEventListener('resize', fitViewport)
      viewport?.removeEventListener('resize', fitViewport)
      viewport?.removeEventListener('scroll', fitViewport)
      app?.style.removeProperty('--reader-assistant-space')
    }
  }, [open, mobile, sheetStop])

  useLayoutEffect(() => {
    const element = dialog.current
    if (!open || !mobile || !element) return
    const reader = element.closest('.app')?.querySelector('.main-passage .sheet')
    const readerTop = reader?.getBoundingClientRect().top
    const panelTop = element.getBoundingClientRect().top
    if (readerTop !== undefined && readerTop > panelTop - 100) {
      window.scrollBy({ top: Math.max(0, readerTop - 72), behavior: 'instant' })
    }
  }, [open, mobile])

  useEffect(() => {
    const list = transcript.current
    if (open && list) list.scrollTop = list.scrollHeight
  }, [open, availability, turns])

  function startSheetDrag(event: PointerEvent<HTMLButtonElement>) {
    const element = dialog.current
    if (!element || !event.isPrimary || event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    ignoreHandleClick.current = false
    drag.current = {
      pointerId: event.pointerId, y: event.clientY, height: element.getBoundingClientRect().height, moved: false,
    }
  }

  function moveSheet(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    const delta = active.y - event.clientY
    if (!active.moved && Math.abs(delta) < 6) return
    active.moved = true
    const stops = sheetHeights(window.visualViewport?.height ?? window.innerHeight)
    const height = Math.min(stops[stops.length - 1], Math.max(stops[0], active.height + delta))
    dialog.current?.style.setProperty('--assistant-drag-height', `${height}px`)
  }

  function finishSheetDrag(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    drag.current = null
    dialog.current?.style.removeProperty('--assistant-drag-height')
    ignoreHandleClick.current = active.moved
    if (!commit || !active.moved) return

    const height = active.height + active.y - event.clientY
    const stops = sheetHeights(window.visualViewport?.height ?? window.innerHeight)
    const nearest = stops.reduce((closest, stop, index) =>
      Math.abs(height - stop) < Math.abs(height - stops[closest]) ? index : closest, sheetStop)
    setSheetStop(nearest)
  }

  function resizeWithKeys(event: KeyboardEvent<HTMLButtonElement>) {
    const last = sheetStops.length - 1
    const next = event.key === 'ArrowUp' ? Math.min(last, sheetStop + 1)
      : event.key === 'ArrowDown' ? Math.max(0, sheetStop - 1)
        : event.key === 'Home' ? 0 : event.key === 'End' ? last : undefined
    if (next === undefined) return
    event.preventDefault()
    setSheetStop(next)
  }

  async function ask(turn: Turn) {
    if (request.current || !authenticated || availability !== 'ready') return
    const controller = new AbortController()
    request.current = controller
    setPendingTurn(turn.id)
    setTurns((previous) => previous.some(({ id }) => id === turn.id)
      ? previous.map((item) => item.id === turn.id ? turn : item)
      : [...previous, turn])
    try {
      const answer = await apiClient.passageAssistant(turn.body, controller.signal)
      if (!controller.signal.aborted) {
        setTurns((previous) => previous.map((item) => item.id === turn.id ? { ...item, answer } : item))
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const error = err instanceof ApiClientError ? err.message : '답변을 불러오지 못했어요. 다시 시도해 주세요.'
        setTurns((previous) => previous.map((item) => item.id === turn.id ? { ...item, error } : item))
      }
    } finally {
      if (!controller.signal.aborted) setPendingTurn(undefined)
      if (request.current === controller) request.current = null
    }
  }

  function sendQuestion(text: string, sentence?: number) {
    const question = text.trim()
    if (!question || request.current || availability !== 'ready') return
    const history = turns.flatMap((turn) => turn.answer?.points.length ? [{
      question: turn.text,
      answer: turn.answer.points.map((point) => point.text).join('\n').slice(0, PASSAGE_ASSISTANT_HISTORY_ANSWER_LIMIT),
    }] : []).slice(-PASSAGE_ASSISTANT_HISTORY_LIMIT)
    void ask({
      id: nextTurn.current++,
      text: question,
      body: { passageId, action: 'question', question, sentence, ...(history.length ? { history } : {}) },
    })
    setDraft('')
    setSelectedSentence(undefined)
  }

  function requestSummary() {
    void ask({ id: nextTurn.current++, text: summaryQuestion, body: { passageId, action: 'summary' } })
  }

  const status = availability === 'loading' ? 'AI 질문 연결을 확인하고 있어요.'
    : availability === 'disabled' ? 'AI 질문을 준비하고 있어요.'
      : 'AI 질문에 연결하지 못했어요. 잠시 후 다시 열어 주세요.'

  return (
    <dialog
      ref={dialog}
      className="passage-assistant"
      aria-labelledby="passage-assistant-title"
      onKeyDown={(event) => {
        if (mobile && event.key === 'Escape') {
          event.preventDefault()
          onClose()
        }
      }}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className="passage-assistant-head">
        {mobile && (
          <button
            type="button"
            className="passage-assistant-handle"
            aria-label={`AI 질문 창 높이, ${sheetLabels[sheetStop]}`}
            title="위아래로 끌거나 눌러서 높이 조절"
            onPointerDown={startSheetDrag}
            onPointerMove={moveSheet}
            onPointerUp={(event) => finishSheetDrag(event, true)}
            onPointerCancel={(event) => finishSheetDrag(event, false)}
            onLostPointerCapture={(event) => finishSheetDrag(event, false)}
            onKeyDown={resizeWithKeys}
            onClick={(event) => {
              if (event.detail && ignoreHandleClick.current) return
              setSheetStop((previous) => (previous + 1) % sheetStops.length)
            }}
          />
        )}
        <h2 id="passage-assistant-title">
          <span className="passage-ai-icon"><PassageSparkle size={17} /></span>
          AI 질문
        </h2>
        <button type="button" className="top-icon-btn" onClick={onClose} aria-label="AI 질문 닫기">
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="passage-assistant-body" ref={transcript}>
        {availability !== 'ready' ? (
          <p className="passage-assistant-status" role="status">{status}</p>
        ) : !authenticated ? (
          <div className="passage-assistant-start">
            <h3>지문에서 막히는 부분이 있나요?</h3>
            <p>로그인하면 요약을 보고 문장이나 표현을 질문할 수 있어요.</p>
            <button type="button" className="cta" onClick={onLogin}>로그인</button>
          </div>
        ) : turns.length === 0 ? (
          <div className="passage-assistant-start">
            <h3>어떤 부분이 궁금한가요?</h3>
            <p>지문의 내용이나 문장 구조를 물어보세요.</p>
            <button type="button" onClick={requestSummary}>
              <ArrowDownRight size={16} aria-hidden="true" /> 세 줄 요약
            </button>
            <button type="button" onClick={() => sendQuestion(takeawayQuestion)}>
              <ArrowDownRight size={16} aria-hidden="true" /> {takeawayQuestion}
            </button>
          </div>
        ) : (
          <div role="log" aria-relevant="additions text" aria-label="AI 질문 대화" className="passage-assistant-turns">
            {turns.map((turn) => (
              <div className="passage-assistant-turn" key={turn.id}>
                <p className="passage-assistant-user">{turn.text}</p>
                <section className="passage-assistant-answer" aria-label="AI 답변">
                  <div className="passage-assistant-speaker"><PassageSparkle size={14} /> AI</div>
                  {pendingTurn === turn.id && <p>지문에서 답의 근거를 찾고 있어요.</p>}
                  {turn.error && (
                    <>
                      <p role="alert">{turn.error}</p>
                      <button type="button" className="tool-pill" disabled={working}
                        onClick={() => void ask({ ...turn, error: undefined })}>다시 시도</button>
                    </>
                  )}
                  {turn.answer && (turn.answer.points.length ? (
                    <ul>
                      {turn.answer.points.map((point, index) => (
                        <li key={index}>
                          <p>{point.text}</p>
                          <div className="passage-assistant-evidence">
                            {point.evidence.map(({ sentence, quote }) => (
                              <button key={sentence} type="button" onClick={() => onEvidence(sentence)} className="tool-pill">
                                <span>{sentence}번 문장</span><span lang="en">{quote}</span>
                              </button>
                            ))}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>이 지문에서 답의 근거를 찾지 못했어요. 궁금한 문장이나 표현을 지정해 보세요.</p>
                  ))}
                </section>
              </div>
            ))}
          </div>
        )}
      </div>
      {authenticated && availability === 'ready' && (
        <form className="passage-assistant-composer" onSubmit={(event) => {
          event.preventDefault()
          sendQuestion(draft, selectedSentence)
        }}>
          <div className="passage-assistant-input">
            <textarea
              id="passage-question"
              aria-label="AI에 질문하기"
              value={draft}
              rows={1}
              maxLength={PASSAGE_ASSISTANT_QUESTION_LIMIT}
              placeholder={turns.length ? '이어서 질문하기' : '예: 3번 문장의 it은 뭘 가리켜?'}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return
                event.preventDefault()
                sendQuestion(draft, selectedSentence)
              }}
            />
            <button type="submit" className="passage-assistant-send" aria-label="질문 보내기" disabled={working || !draft.trim()}>
              <ArrowUp size={20} strokeWidth={2.3} aria-hidden="true" />
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}
