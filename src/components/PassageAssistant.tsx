
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Sparkle, X } from 'lucide-react'
import { apiClient, ApiClientError } from '../lib/apiClient'
import {
  PASSAGE_ASSISTANT_QUESTION_LIMIT,
  type PassageAssistantRequest,
  type PassageAssistantResponse,
} from '../lib/passageAssistant'

export default function PassageAssistant({
  passageId, title, authenticated, selection, onClose, onLogin, onEvidence,
}: {
  passageId: string
  title: string
  authenticated: boolean
  selection?: { sentence: number; phrase: string }
  onClose: () => void
  onLogin: () => void
  onEvidence: (sentence: number) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)
  const [question, setQuestion] = useState(selection ? `“${selection.phrase}”는 여기서 어떤 뜻인가요?` : '')
  const [answer, setAnswer] = useState<PassageAssistantResponse | null>(null)
  const [error, setError] = useState('')
  const [availability, setAvailability] = useState<'loading' | 'ready' | 'disabled' | 'unreachable'>('loading')
  const [working, setWorking] = useState(false)

  useEffect(() => {
    const element = dialog.current
    const status = new AbortController()
    element?.showModal()
    void apiClient.passageAssistantStatus(status.signal).then(
      ({ enabled }) => { if (!status.signal.aborted) setAvailability(enabled ? 'ready' : 'disabled') },
      () => { if (!status.signal.aborted) setAvailability('unreachable') },
    )
    return () => {
      status.abort()
      request.current?.abort()
      element?.close()
    }
  }, [])

  async function ask(body: PassageAssistantRequest) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setAnswer(null)
    setError('')
    setWorking(true)
    try {
      const result = await apiClient.passageAssistant(body, controller.signal)
      if (!controller.signal.aborted) setAnswer(result)
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof ApiClientError ? err.message : '답변을 불러오지 못했어요. 다시 시도해 주세요.')
      }
    } finally {
      if (!controller.signal.aborted) setWorking(false)
      request.current = null
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = question.trim()
    if (text) void ask({ passageId, action: 'question', question: text, sentence: selection?.sentence })
  }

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
        <div>
          <h2 id="passage-assistant-title">
            <span className="passage-ai-icon"><Sparkle size={17} strokeWidth={1.5} fill="currentColor" aria-hidden="true" /></span>
            지문 질문
          </h2>
          <p lang="en">{title}</p>
        </div>
        <button type="button" className="top-icon-btn" onClick={onClose} aria-label="지문 질문 닫기">
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      {availability !== 'ready' ? (
        <p className="passage-assistant-status" role="status">
          {availability === 'loading' ? '지문 질문 연결을 확인하고 있어요.'
            : availability === 'disabled' ? '지문 질문을 준비하고 있어요.'
              : '지문 질문에 연결하지 못했어요. 잠시 후 다시 열어 주세요.'}
        </p>
      ) : authenticated ? (
        <>
          <form onSubmit={submit}>
            {selection && <p className="passage-assistant-selected">{selection.sentence}번 문장 · {selection.phrase}</p>}
            <label htmlFor="passage-question">어떤 부분이 궁금한가요?</label>
            <textarea
              id="passage-question"
              value={question}
              maxLength={PASSAGE_ASSISTANT_QUESTION_LIMIT}
              placeholder="예를 들어, 3번 문장의 it은 무엇을 가리켜?"
              onChange={(event) => setQuestion(event.target.value)}
            />
            <p className="passage-assistant-note">질문은 OpenAI로 전송돼요. 이름이나 연락처는 적지 마세요.</p>
            <div className="passage-assistant-actions">
              <button
                type="button"
                className="tool-pill"
                disabled={working}
                onClick={() => void ask({ passageId, action: 'summary' })}
              >
                세 줄 요약
              </button>
              <button type="submit" className="cta" disabled={working || !question.trim()}>
                질문 보내기
              </button>
            </div>
          </form>
          {working && <p className="passage-assistant-status" role="status">지문에서 답의 근거를 찾고 있어요.</p>}
          {error && <p className="passage-assistant-status" role="alert">{error}</p>}
          {answer && (
            <section className="passage-assistant-answer" aria-label="AI 답변" aria-live="polite">
              {answer.points.length === 0 ? (
                <p>이 지문에서 답의 근거를 찾지 못했어요. 궁금한 문장이나 표현을 지정해 보세요.</p>
              ) : (
                <>
                  <p className="passage-assistant-note">AI 답변 · 문장 번호를 눌러 원문을 확인하세요.</p>
                  <ul>
                    {answer.points.map((point, index) => (
                      <li key={index}>
                        <p>{point.text}</p>
                        <div className="passage-assistant-evidence">
                          {point.evidence.map(({ sentence, quote }) => (
                            <button key={sentence} type="button" onClick={() => onEvidence(sentence)} className="tool-pill">
                              <span>{sentence}번 문장</span> <span lang="en">{quote}</span>
                            </button>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </>
      ) : (
        <>
          <p className="passage-assistant-status">로그인하면 이 지문의 질문과 요약을 이용할 수 있어요.</p>
          <button type="button" className="cta" onClick={onLogin}>로그인</button>
        </>
      )}
    </dialog>
  )
}
