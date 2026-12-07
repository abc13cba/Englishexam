import { useEffect, useRef, useState } from 'react'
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
  const [draft, setDraft] = useState('')
  const [selectedSentence, setSelectedSentence] = useState<number>()
  const [turns, setTurns] = useState<Turn[]>([])
  const [availability, setAvailability] = useState<Availability>('loading')
  const [pendingTurn, setPendingTurn] = useState<number>()
  const working = pendingTurn !== undefined

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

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

  useEffect(() => {
    if (!open) return
    const viewport = window.visualViewport
    const element = dialog.current
    if (!viewport || !element) return

    function fitViewport() {
      if (!viewport || !element) return
      element.style.setProperty('--assistant-height', `${viewport.height}px`)
      element.style.setProperty('--assistant-bottom', `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`)
    }

    fitViewport()
    viewport.addEventListener('resize', fitViewport)
    viewport.addEventListener('scroll', fitViewport)
    return () => {
      viewport.removeEventListener('resize', fitViewport)
      viewport.removeEventListener('scroll', fitViewport)
    }
  }, [open])

  useEffect(() => {
    const list = transcript.current
    if (open && list) list.scrollTop = list.scrollHeight
  }, [open, availability, turns])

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
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className="passage-assistant-head">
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
