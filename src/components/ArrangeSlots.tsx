import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { GripVertical } from 'lucide-react'

interface ArrangeSlotsProps {
  answers: string[]
  picked: number[]
  start: number
  graded: boolean
  onRemove: (position: number) => void
  onMove: (from: number, to: number) => void
}

interface Drag {
  pointerId: number
  from: number
  to: number
  x: number
  y: number
  active: boolean
  timer: number
  frame: number
  footer: HTMLElement | null
}

const HOLD_MS = 250
const SCROLL_EDGE = 64

function visibleBottom(footer: HTMLElement | null) {
  return footer?.getBoundingClientRect().top ?? window.innerHeight
}

export default function ArrangeSlots({ answers, picked, start, graded, onRemove, onMove }: ArrangeSlotsProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const [preview, setPreview] = useState<{ from: number; to: number } | null>(null)
  const [moveControlsFor, setMoveControlsFor] = useState<number | null>(null)

  useEffect(() => () => {
    const drag = dragRef.current
    if (drag) {
      window.clearTimeout(drag.timer)
      window.cancelAnimationFrame(drag.frame)
    }
  }, [])

  function updateTarget(drag: Drag) {
    const y = Math.min(drag.y, visibleBottom(drag.footer) - 1)
    const row = document.elementFromPoint(drag.x, y)?.closest<HTMLElement>('[data-arr-position]')
    const to = row && listRef.current?.contains(row) ? Number(row.dataset.arrPosition) : drag.from
    if (to !== drag.to) {
      drag.to = to
      setPreview({ from: drag.from, to })
    }
  }

  function beginDrag(event: PointerEvent<HTMLButtonElement>, position: number) {
    if (event.button !== 0 || !event.isPrimary || dragRef.current) return
    suppressClick.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    const footer = listRef.current?.closest('.practice-card')?.querySelector<HTMLElement>('.practice-actions')
    const drag: Drag = {
      pointerId: event.pointerId,
      from: position,
      to: position,
      x: event.clientX,
      y: event.clientY,
      active: false,
      timer: 0,
      frame: 0,
      footer: footer && getComputedStyle(footer).position === 'fixed' ? footer : null,
    }
    dragRef.current = drag
    drag.timer = window.setTimeout(() => {
      drag.active = true
      setMoveControlsFor(null)
      setPreview({ from: position, to: position })
      updateTarget(drag)
      const scroll = () => {
        if (drag.y < SCROLL_EDGE) {
          window.scrollBy({ top: -12, behavior: 'instant' })
          updateTarget(drag)
        } else if (drag.y > visibleBottom(drag.footer) - SCROLL_EDGE) {
          window.scrollBy({ top: 12, behavior: 'instant' })
          updateTarget(drag)
        }
        drag.frame = window.requestAnimationFrame(scroll)
      }
      drag.frame = window.requestAnimationFrame(scroll)
    }, HOLD_MS)
  }

  function trackPointer(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return
    drag.x = event.clientX
    drag.y = event.clientY
    if (drag.active) updateTarget(drag)
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return
    if (drag.active && commit) {
      suppressClick.current = true
      trackPointer(event)
      if (drag.from !== drag.to) onMove(drag.from, drag.to)
    }
    window.clearTimeout(drag.timer)
    window.cancelAnimationFrame(drag.frame)
    dragRef.current = null
    setPreview(null)
  }

  return (
    <div className="arr-rows" ref={listRef}>
      {picked.slice(start).map((answerIndex, offset) => {
        const position = start + offset
        const showMoveControls = !graded && moveControlsFor === answerIndex
        const slotState = graded ? (answerIndex === position ? 'ok' : 'no') : ''
        const drop = preview?.from === position
          ? 'source'
          : preview?.to === position
            ? (preview.from < position ? 'after' : 'before')
            : undefined
        return (
          <div key={answerIndex} className="arr-slot-row" data-arr-position={position} data-drop={drop}>
            <button
              type="button"
              className={`slot fill ${slotState}`}
              disabled={graded}
              onClick={() => onRemove(position)}
            >
              <b className="num">{position + 1}</b>
              <span>{answers[answerIndex]}</span>
            </button>
            {!graded && (
              <button
                type="button"
                className="arr-grip"
                aria-label={`${position + 1}번 문장 순서 바꾸기`}
                aria-expanded={showMoveControls}
                aria-keyshortcuts="ArrowUp ArrowDown"
                onContextMenu={(event) => event.preventDefault()}
                onClick={(event) => {
                  if (!suppressClick.current || event.detail === 0) {
                    setMoveControlsFor((current) => current === answerIndex ? null : answerIndex)
                  }
                  suppressClick.current = false
                }}
                onPointerDown={(event) => beginDrag(event, position)}
                onPointerMove={trackPointer}
                onPointerUp={(event) => endDrag(event, true)}
                onPointerCancel={(event) => endDrag(event, false)}
                onLostPointerCapture={(event) => endDrag(event, false)}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                  event.preventDefault()
                  const next = position + (event.key === 'ArrowUp' ? -1 : 1)
                  if (next >= start && next < picked.length) onMove(position, next)
                }}
              >
                <GripVertical size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
            {showMoveControls && (
              <div className="arr-move-actions" role="group" aria-label={`${position + 1}번 문장 이동`}>
                <button type="button" className="mitem-btn" disabled={position === start} onClick={() => onMove(position, position - 1)}>
                  위로 이동
                </button>
                <button type="button" className="mitem-btn" disabled={position === picked.length - 1} onClick={() => onMove(position, position + 1)}>
                  아래로 이동
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
