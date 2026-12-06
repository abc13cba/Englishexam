import { useState } from 'react'

export default function StudyExpression({ expression, meaning }: { expression: string; meaning: string }) {
  const [revealed, setRevealed] = useState(false)
  const toggle = () => setRevealed((previous) => !previous)

  if (!meaning) return <span className="study-underline">{expression}</span>

  return (
    <span
      className={`study-underline study-gloss${revealed ? ' is-revealed' : ''}`}
      role="button"
      tabIndex={0}
      lang={revealed ? 'ko' : 'en'}
      aria-label={revealed ? `${meaning}, 영어로 돌아가기` : `${expression}, 한글 뜻 보기`}
      onClick={(event) => {
        event.stopPropagation()
        const selection = window.getSelection()
        if (!selection || selection.isCollapsed) toggle()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.stopPropagation()
        event.preventDefault()
        if (!event.repeat) toggle()
      }}
    >
      {revealed ? meaning : expression}
    </span>
  )
}
