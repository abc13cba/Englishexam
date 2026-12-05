import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { mock2026SepG2Passages } from './content/mock2026SepG2'
import {
  applyFsrsRating,
  isFsrsCardDue,
  readAnkiProgress,
  writeAnkiProgress,
  type AnkiProgress,
  type RatingLabel,
} from './lib/fsrsScheduler'
import type { FocusUnit, Passage } from './types'

type Page = 'home' | 'passage' | 'practice'
type SheetLayout = 'lr' | 'tb'
type SheetGrouping = 'paired' | 'separate'
type PracticeTab = 'arr' | 'ttl' | 'voc'
type RecallStyle = 'meaning' | 'cloze'
type TitleLang = 'en' | 'ko'

type RecallItem = {
  cardId: string
  sentenceIndex: number
  phrase: string
  meaning: string
  custom?: boolean
}

type CustomFocusUnit = {
  id: string
  sentenceIndex: number
  phrase: string
  meaning: string
}

type PendingSelection = {
  sentenceIndex: number
  phrase: string
}

type ArrQuestion = {
  passageIndex: number
  answers: string[]
  pool: { text: string; index: number }[]
  picked: number[]
}

type TtlQuestion = {
  passageIndex: number
  options: number[]
  picked: number | null
}

type VocQuestion = {
  sentence: string
  phrase: string
  meaning: string
  passageNo: string
  options: string[]
  picked: number | null
}

const OWNER_ID = 'local'
const ACTIVITY_KEY = 'readon-daily-activity'
const LAST_PASSAGE_KEY = 'readon-last-passage'
const RECALL_STYLE_KEY = 'readon-recall-style'
const LAYOUT_KEY = 'readon-sheet-layout'
const GROUPING_KEY = 'readon-sheet-grouping'
const CUSTOM_FOCUS_KEY = 'readon-custom-focus'
const TITLE_LANG_KEY = 'readon-title-lang'
const RATING_LABELS: RatingLabel[] = ['다시', '어려움', '보통', '쉬움']

function readCustomFocus(): Record<string, CustomFocusUnit[]> {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_FOCUS_KEY) ?? '{}') as unknown
    if (raw && typeof raw === 'object') return raw as Record<string, CustomFocusUnit[]>
  } catch {
    // Ignore malformed local custom focus cache.
  }
  return {}
}

function writeCustomFocus(map: Record<string, CustomFocusUnit[]>) {
  localStorage.setItem(CUSTOM_FOCUS_KEY, JSON.stringify(map))
}

function modeCardId(baseCardId: string, style: RecallStyle) {
  return `${baseCardId}:${style}`
}

function readModeCard(progress: AnkiProgress | undefined, baseCardId: string, style: RecallStyle) {
  if (!progress) return undefined
  const direct = progress.cards[modeCardId(baseCardId, style)]
  if (direct) return direct
  return style === 'cloze' ? progress.cards[baseCardId] : undefined
}

function todayKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function readActivity(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(ACTIVITY_KEY) ?? '{}') as unknown
    if (raw && typeof raw === 'object') return raw as Record<string, number>
  } catch {
    // Ignore malformed local activity cache.
  }
  return {}
}

function recordActivity(delta = 1): Record<string, number> {
  const next = { ...readActivity() }
  const key = todayKey()
  next[key] = (next[key] ?? 0) + delta
  localStorage.setItem(ACTIVITY_KEY, JSON.stringify(next))
  return next
}

function passageNo(passage: Passage) {
  const parts = passage.collection.split('·')
  return (parts[parts.length - 1] ?? passage.label).trim()
}

function focusCardId(passageId: string, sentenceIndex: number, focus: FocusUnit) {
  return focus.id ?? `${passageId}:${sentenceIndex}:${focus.phrase}`
}

function getRecallItems(passage: Passage, customUnits: CustomFocusUnit[] = []): RecallItem[] {
  const items: RecallItem[] = []
  passage.sentences.forEach((sentence, sentenceIndex) => {
    sentence.focus.forEach((focus) => {
      if (focus.phrase && sentence.en.includes(focus.phrase)) {
        items.push({
          cardId: focusCardId(passage.id, sentenceIndex, focus),
          sentenceIndex,
          phrase: focus.phrase,
          meaning: focus.meaning,
        })
      }
    })
  })
  customUnits.forEach((unit) => {
    const sentence = passage.sentences[unit.sentenceIndex]
    if (sentence && unit.phrase && sentence.en.includes(unit.phrase)) {
      items.push({
        cardId: unit.id,
        sentenceIndex: unit.sentenceIndex,
        phrase: unit.phrase,
        meaning: unit.meaning,
        custom: true,
      })
    }
  })
  return items.sort((a, b) => a.sentenceIndex - b.sentenceIndex)
}

function shuffle<T>(list: readonly T[]): T[] {
  const copy = list.slice()
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function buildArrQuestion(passages: Passage[]): ArrQuestion {
  const passageIndex = Math.floor(Math.random() * passages.length)
  const answers = passages[passageIndex].sentences.map((s) => s.en)
  return {
    passageIndex,
    answers,
    pool: shuffle(answers.map((text, index) => ({ text, index }))),
    picked: [],
  }
}

function buildTtlQuestion(passages: Passage[]): TtlQuestion {
  const passageIndex = Math.floor(Math.random() * passages.length)
  const distractors = shuffle(passages.map((_, i) => i).filter((i) => i !== passageIndex)).slice(0, 3)
  return {
    passageIndex,
    options: shuffle([passageIndex, ...distractors]),
    picked: null,
  }
}

function buildVocQuestion(passages: Passage[]): VocQuestion {
  const all = passages.flatMap((p) =>
    p.sentences.flatMap((s) =>
      s.focus
        .filter((f) => f.phrase && s.en.includes(f.phrase))
        .map((f) => ({
          sentence: s.en,
          phrase: f.phrase,
          meaning: f.meaning,
          passageNo: passageNo(p),
        })),
    ),
  )
  const target = all[Math.floor(Math.random() * all.length)]
  const distractors = shuffle(
    Array.from(new Set(all.filter((item) => item.meaning !== target.meaning).map((item) => item.meaning))),
  ).slice(0, 3)
  return {
    ...target,
    options: shuffle([target.meaning, ...distractors]),
    picked: null,
  }
}

function renderPhraseParts(sentence: string, phrase: string, mode: 'plain' | 'mark' | 'hide' | 'show') {
  if (!phrase || mode === 'plain') return sentence
  const idx = sentence.indexOf(phrase)
  if (idx < 0) return sentence
  const before = sentence.slice(0, idx)
  const after = sentence.slice(idx + phrase.length)
  return (
    <>
      {before}
      {mode === 'hide' ? (
        <span className="blank">{phrase}</span>
      ) : mode === 'mark' ? (
        <span className="m">{phrase}</span>
      ) : (
        <span className="m reveal">{phrase}</span>
      )}
      {after}
    </>
  )
}

export default function App() {
  const passages = mock2026SepG2Passages

  const [page, setPage] = useState<Page>('home')
  const [passageIndex, setPassageIndex] = useState<number>(() => {
    const saved = localStorage.getItem(LAST_PASSAGE_KEY)
    const idx = saved ? passages.findIndex((p) => p.id === saved) : -1
    return idx >= 0 ? idx : 0
  })
  const [layout, setLayout] = useState<SheetLayout>(() =>
    localStorage.getItem(LAYOUT_KEY) === 'tb' ? 'tb' : 'lr',
  )
  const [grouping, setGrouping] = useState<SheetGrouping>(() =>
    localStorage.getItem(GROUPING_KEY) === 'separate' ? 'separate' : 'paired',
  )
  const [showNumbers, setShowNumbers] = useState(true)

  const updateLayout = (next: SheetLayout) => {
    setLayout(next)
    localStorage.setItem(LAYOUT_KEY, next)
  }

  const updateGrouping = (next: SheetGrouping) => {
    setGrouping(next)
    localStorage.setItem(GROUPING_KEY, next)
  }

  // Audio playback
  const [audioPlaying, setAudioPlaying] = useState(false)
  const [audioSentenceIndex, setAudioSentenceIndex] = useState(-1)
  const audioActiveRef = useRef(false)

  // Recall mode (zero layout shift inside Passage view)
  const [recallMode, setRecallMode] = useState(false)
  const [recallStyle, setRecallStyle] = useState<RecallStyle>(() => {
    const saved = localStorage.getItem(RECALL_STYLE_KEY)
    return saved === 'cloze' ? 'cloze' : 'meaning'
  })
  const [recallCursor, setRecallCursor] = useState(0)
  const [revealed, setRevealed] = useState(false)

  // FSRS progress & daily activity
  const [progressByPassage, setProgressByPassage] = useState<Record<string, AnkiProgress>>(() => {
    const map: Record<string, AnkiProgress> = {}
    passages.forEach((p) => {
      map[p.id] = readAnkiProgress(OWNER_ID, p.id)
    })
    return map
  })
  const [activity, setActivity] = useState<Record<string, number>>(() => readActivity())
  const [customFocusByPassage, setCustomFocusByPassage] = useState<Record<string, CustomFocusUnit[]>>(() =>
    readCustomFocus(),
  )
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null)
  const [pendingMeaning, setPendingMeaning] = useState('')

  // Practice state
  const [practiceTab, setPracticeTab] = useState<PracticeTab>('arr')
  const [titleLang, setTitleLang] = useState<TitleLang>(() =>
    localStorage.getItem(TITLE_LANG_KEY) === 'ko' ? 'ko' : 'en',
  )
  const [arrQ, setArrQ] = useState<ArrQuestion>(() => buildArrQuestion(passages))
  const [ttlQ, setTtlQ] = useState<TtlQuestion>(() => buildTtlQuestion(passages))
  const [vocQ, setVocQ] = useState<VocQuestion>(() => buildVocQuestion(passages))

  const updateTitleLang = (next: TitleLang) => {
    setTitleLang(next)
    localStorage.setItem(TITLE_LANG_KEY, next)
  }

  const currentPassage = passages[passageIndex] ?? passages[0]
  const currentCustomUnits = customFocusByPassage[currentPassage.id] ?? []
  const currentRecallItems = useMemo(
    () => getRecallItems(currentPassage, customFocusByPassage[currentPassage.id] ?? []),
    [currentPassage, customFocusByPassage],
  )

  const clearSelection = useCallback(() => {
    setPendingSelection(null)
    setPendingMeaning('')
    try {
      window.getSelection()?.removeAllRanges()
    } catch {
      // Ignore selection clear errors.
    }
  }, [])

  const stopAudio = useCallback(() => {
    audioActiveRef.current = false
    setAudioPlaying(false)
    setAudioSentenceIndex(-1)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }, [])

  const speakFrom = useCallback(
    (passage: Passage, startIndex: number) => {
      if (!audioActiveRef.current || startIndex >= passage.sentences.length) {
        stopAudio()
        return
      }
      setAudioSentenceIndex(startIndex)
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        globalThis.setTimeout(() => speakFrom(passage, startIndex + 1), 1800)
        return
      }
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(passage.sentences[startIndex].en)
      utterance.lang = 'en-US'
      utterance.rate = 0.95
      utterance.onend = () => {
        if (audioActiveRef.current) speakFrom(passage, startIndex + 1)
      }
      utterance.onerror = () => {
        if (audioActiveRef.current) stopAudio()
      }
      window.speechSynthesis.speak(utterance)
    },
    [stopAudio],
  )

  useEffect(() => () => stopAudio(), [stopAudio])

  useEffect(() => {
    if (page !== 'passage') return
    const findSentenceEl = (node: Node | null): HTMLElement | null => {
      const el = node instanceof HTMLElement ? node : node?.parentElement ?? null
      return el ? el.closest<HTMLElement>('[data-sidx]') : null
    }
    const onSelectionChange = () => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) return
      const aEl = findSentenceEl(sel.anchorNode)
      const fEl = findSentenceEl(sel.focusNode)
      if (!aEl || !fEl || aEl !== fEl) return
      const sidx = Number(aEl.dataset.sidx)
      if (Number.isNaN(sidx)) return
      const raw = sel.toString().replace(/\s+/g, ' ').trim()
      const phrase = raw.replace(/^[\s.,!?;:"'()]+|[\s.,!?;:"'()]+$/g, '')
      const sentence = currentPassage.sentences[sidx]
      if (!sentence || phrase.length < 2 || !sentence.en.includes(phrase)) return
      setPendingSelection((prev) =>
        prev && prev.sentenceIndex === sidx && prev.phrase === phrase ? prev : { sentenceIndex: sidx, phrase },
      )
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [page, currentPassage])

  const addCustomFocus = () => {
    if (!pendingSelection) return
    const exists = currentRecallItems.some(
      (item) =>
        item.sentenceIndex === pendingSelection.sentenceIndex &&
        item.phrase.toLowerCase() === pendingSelection.phrase.toLowerCase(),
    )
    if (exists) {
      clearSelection()
      return
    }
    const unit: CustomFocusUnit = {
      id: `custom:${currentPassage.id}:${pendingSelection.sentenceIndex}:${Date.now()}`,
      sentenceIndex: pendingSelection.sentenceIndex,
      phrase: pendingSelection.phrase,
      meaning: pendingMeaning.trim(),
    }
    const nextMap = {
      ...customFocusByPassage,
      [currentPassage.id]: [...(customFocusByPassage[currentPassage.id] ?? []), unit],
    }
    writeCustomFocus(nextMap)
    setCustomFocusByPassage(nextMap)
    clearSelection()
  }

  const removeCustomFocus = (passageId: string, unitId: string) => {
    const nextList = (customFocusByPassage[passageId] ?? []).filter((u) => u.id !== unitId)
    const nextMap = { ...customFocusByPassage, [passageId]: nextList }
    writeCustomFocus(nextMap)
    setCustomFocusByPassage(nextMap)
  }

  const openPassage = (index: number) => {
    stopAudio()
    clearSelection()
    setPassageIndex(index)
    localStorage.setItem(LAST_PASSAGE_KEY, passages[index].id)
    setPage('passage')
    setRecallMode(false)
    setRecallCursor(0)
    setRevealed(false)
  }

  const navigate = (nextPage: Page) => {
    stopAudio()
    clearSelection()
    setPage(nextPage)
    setRecallMode(false)
    setRevealed(false)
  }

  const toggleAudio = () => {
    if (audioPlaying) {
      stopAudio()
      return
    }
    setRecallMode(false)
    setRevealed(false)
    audioActiveRef.current = true
    setAudioPlaying(true)
    speakFrom(currentPassage, 0)
  }

  const pickFirstDueIndex = useCallback(
    (style: RecallStyle) => {
      const progress = progressByPassage[currentPassage.id]
      const firstDue = currentRecallItems.findIndex((item) =>
        isFsrsCardDue(readModeCard(progress, item.cardId, style)),
      )
      return firstDue >= 0 ? firstDue : 0
    },
    [currentPassage.id, currentRecallItems, progressByPassage],
  )

  const toggleRecall = () => {
    stopAudio()
    setRecallMode((prev) => {
      const next = !prev
      if (next) {
        setRecallCursor(pickFirstDueIndex(recallStyle))
        setRevealed(false)
      }
      return next
    })
  }

  const changeRecallStyle = (style: RecallStyle) => {
    if (style === recallStyle) return
    setRecallStyle(style)
    localStorage.setItem(RECALL_STYLE_KEY, style)
    setRecallCursor(pickFirstDueIndex(style))
    setRevealed(false)
  }

  const activeRecallItem =
    recallMode && currentRecallItems.length > 0
      ? currentRecallItems[recallCursor % currentRecallItems.length]
      : null

  const rateRecall = useCallback(
    (rating: RatingLabel) => {
      if (!activeRecallItem) return
      const now = new Date()
      const prev = progressByPassage[currentPassage.id] ?? readAnkiProgress(OWNER_ID, currentPassage.id)
      const prevCard = readModeCard(prev, activeRecallItem.cardId, recallStyle)
      const nextCard = applyFsrsRating(prevCard, rating, now)
      const nextProgress: AnkiProgress = {
        ...prev,
        updatedAt: now.toISOString(),
        cards: { ...prev.cards, [modeCardId(activeRecallItem.cardId, recallStyle)]: nextCard },
      }
      writeAnkiProgress(OWNER_ID, currentPassage.id, nextProgress)
      setProgressByPassage((map) => ({ ...map, [currentPassage.id]: nextProgress }))
      setActivity(recordActivity(1))
      setRecallCursor((c) => (c + 1) % currentRecallItems.length)
      setRevealed(false)
    },
    [activeRecallItem, currentPassage.id, currentRecallItems.length, progressByPassage, recallStyle],
  )

  useEffect(() => {
    if (page !== 'passage' || !recallMode) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.code === 'Space') {
        event.preventDefault()
        setRevealed(true)
      } else if (event.code === 'Escape') {
        setRecallMode(false)
        setRevealed(false)
      } else if (revealed && ['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault()
        rateRecall(RATING_LABELS[Number(event.key) - 1])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [page, recallMode, revealed, rateRecall])

  // Home derived metrics
  const stats = useMemo(() => {
    let totalDue = 0
    let totalUnits = 0
    let donePassages = 0
    let inProgressPassages = 0

    const perPassage = passages.map((p) => {
      const items = getRecallItems(p, customFocusByPassage[p.id] ?? [])
      const prog = progressByPassage[p.id]
      let reviewed = 0
      let meaningMastered = 0
      let clozeMastered = 0
      let due = 0
      items.forEach((item) => {
        const mCard = readModeCard(prog, item.cardId, 'meaning')
        const cCard = readModeCard(prog, item.cardId, 'cloze')
        if (mCard) {
          reviewed += 1
          if (!isFsrsCardDue(mCard)) meaningMastered += 1
          else due += 1
        } else {
          due += 1
        }
        if (cCard) {
          reviewed += 1
          if (!isFsrsCardDue(cCard)) clozeMastered += 1
          else due += 1
        } else {
          due += 1
        }
      })
      totalUnits += items.length
      totalDue += due
      const totalCards = items.length * 2
      const totalMastered = meaningMastered + clozeMastered
      const status: 'done' | 'half' | '' =
        totalCards > 0 && totalMastered === totalCards ? 'done' : reviewed > 0 ? 'half' : ''
      if (status === 'done') donePassages += 1
      else if (status === 'half') inProgressPassages += 1
      return { total: items.length, meaningMastered, clozeMastered, totalMastered, totalCards, status }
    })

    // 28-day heatmap & streak
    const days: number[] = []
    const now = new Date()
    for (let offset = 27; offset >= 0; offset -= 1) {
      const d = new Date(now)
      d.setDate(now.getDate() - offset)
      const count = activity[todayKey(d)] ?? 0
      days.push(count === 0 ? 0 : count < 5 ? 1 : count < 15 ? 2 : 3)
    }
    let streak = 0
    for (let offset = 0; offset < 365; offset += 1) {
      const d = new Date(now)
      d.setDate(now.getDate() - offset)
      if ((activity[todayKey(d)] ?? 0) > 0) streak += 1
      else if (offset === 0) continue
      else break
    }

    return { totalDue, totalUnits, donePassages, inProgressPassages, perPassage, days, streak }
  }, [passages, progressByPassage, activity, customFocusByPassage])

  const currentStat = stats.perPassage[passageIndex] ?? {
    total: 0,
    meaningMastered: 0,
    clozeMastered: 0,
    totalMastered: 0,
    totalCards: 0,
    status: '',
  }
  const currentPercent =
    currentStat.totalCards > 0 ? Math.round((currentStat.totalMastered / currentStat.totalCards) * 100) : 0

  const startPractice = (tab: PracticeTab) => {
    stopAudio()
    setPracticeTab(tab)
    setPage('practice')
    if (tab === 'arr') setArrQ(buildArrQuestion(passages))
    if (tab === 'ttl') setTtlQ(buildTtlQuestion(passages))
    if (tab === 'voc') setVocQ(buildVocQuestion(passages))
  }

  return (
    <div className="app">
      <header className="top">
        <button className="logo" onClick={() => navigate('home')}>
          <i aria-hidden="true" />
          read:on
        </button>
        <nav className="nav" aria-label="주요 메뉴">
          <button className={page === 'home' ? 'on' : ''} onClick={() => navigate('home')}>
            홈
          </button>
          <button className={page === 'passage' ? 'on' : ''} onClick={() => navigate('passage')}>
            지문
          </button>
          <button className={page === 'practice' ? 'on' : ''} onClick={() => navigate('practice')}>
            유형연습
          </button>
        </nav>
      </header>

      <main className="main">
        {page === 'home' && (
          <>
            <h1>
              오늘 복습할 표현 <em className="num">{stats.totalDue}</em>개
            </h1>
            <p className="sub">2026년 9월 고2 모의고사 · {passages.length}개 지문 · 총 {stats.totalUnits}개 표현</p>

            <div className="bento">
              <section className="tile t-read">
                <span className="label">이어 읽기 · {passageNo(currentPassage)}</span>
                <h2>{currentPassage.title}</h2>
                <span className="t-read-topic">{currentPassage.topic}</span>
                <span className="grow" />
                <div className="bar">
                  <b style={{ width: `${currentPercent}%` }} />
                </div>
                <div className="read-foot">
                  <button className="cta" onClick={() => openPassage(passageIndex)}>
                    지문 열기 →
                  </button>
                  <span className="label num">
                    해석 {currentStat.meaningMastered}/{currentStat.total} · 빈칸 {currentStat.clozeMastered}/{currentStat.total}
                  </span>
                </div>
              </section>

              <section className="tile t-prac">
                <span className="label">유형연습</span>
                <div>
                  <button className="row" onClick={() => startPractice('arr')}>
                    <span>무작위 배열</span>
                    <span>문장 순서</span>
                  </button>
                  <button className="row" onClick={() => startPractice('ttl')}>
                    <span>제목 판단</span>
                    <span>{passages.length}개 제목</span>
                  </button>
                  <button className="row" onClick={() => startPractice('voc')}>
                    <span>어휘 의미</span>
                    <span>{stats.totalUnits}개 표현</span>
                  </button>
                </div>
              </section>

              <section className="tile t-streak">
                <span className="label">최근 4주</span>
                <div className="streak-num">
                  <span className="big num">{stats.streak}</span>
                  <span className="sub">일 연속</span>
                </div>
                <span className="grow" />
                <div className="heat" aria-label="최근 28일 학습 기록">
                  {stats.days.map((level, idx) => (
                    <i key={idx} className={`l${level}`} />
                  ))}
                </div>
              </section>

              <section className="tile t-scope">
                <div className="scope-head">
                  <span className="label">시험 범위</span>
                  <span className="label num">
                    {stats.donePassages} 완료 · {stats.inProgressPassages} 진행 중
                  </span>
                </div>
                <div className="chips">
                  {passages.map((p, idx) => (
                    <button
                      key={p.id}
                      className={`chip num ${stats.perPassage[idx]?.status ?? ''}`}
                      onClick={() => openPassage(idx)}
                    >
                      {passageNo(p).replace('번', '')}
                    </button>
                  ))}
                </div>
                <span className="grow" />
                <span className="sub">교과서 범위는 추가 예정</span>
              </section>
            </div>
          </>
        )}

        {page === 'passage' && (
          <>
            <div className="pick" role="tablist" aria-label="지문 선택">
              {passages.map((p, idx) => (
                <button
                  key={p.id}
                  role="tab"
                  aria-selected={idx === passageIndex}
                  className={`num ${idx === passageIndex ? 'on' : ''}`}
                  onClick={() => openPassage(idx)}
                >
                  {passageNo(p)}
                </button>
              ))}
            </div>

            <div className="phead">
              <div>
                <span className="label">2026년 9월 고2 · {passageNo(currentPassage)}</span>
                <h2>{currentPassage.title}</h2>
              </div>
              <span className="sub">{currentPassage.topic}</span>
            </div>

            {currentCustomUnits.length > 0 && (
              <div className="custom-bar" aria-label="내가 추가한 표현">
                <span className="label">내 표현</span>
                {currentCustomUnits.map((unit) => (
                  <span key={unit.id} className="custom-pill">
                    <span>
                      {unit.phrase}
                      {unit.meaning ? ` · ${unit.meaning}` : ''}
                    </span>
                    <button
                      aria-label={`${unit.phrase} 삭제`}
                      onClick={() => removeCustomFocus(currentPassage.id, unit.id)}
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}

            {grouping === 'paired' ? (
              <div className={`sheet ${layout} paired ${showNumbers ? '' : 'hideN'}`}>
                {currentPassage.sentences.map((sentence, idx) => {
                  const isRecallSentence = activeRecallItem?.sentenceIndex === idx
                  const isPlayingSentence = audioSentenceIndex === idx
                  const mode = !isRecallSentence
                    ? 'plain'
                    : recallStyle === 'meaning'
                      ? 'mark'
                      : revealed
                        ? 'show'
                        : 'hide'
                  return (
                    <div
                      key={idx}
                      className={`pair-row ${isRecallSentence ? 'cur' : ''} ${isPlayingSentence ? 'play' : ''}`}
                    >
                      <div
                        className={`pair-cell en ${audioPlaying ? 'clickable' : ''}`}
                        onClick={() => {
                          if (audioPlaying) speakFrom(currentPassage, idx)
                        }}
                      >
                        <span className="s" data-sidx={idx}>
                          <span className="n num">{idx + 1}</span>
                          {renderPhraseParts(sentence.en, activeRecallItem?.phrase ?? '', mode)}
                          {isRecallSentence && revealed && activeRecallItem.meaning && (
                            <span className="mtag reveal">{activeRecallItem.meaning}</span>
                          )}
                        </span>
                      </div>
                      <div className="pair-cell ko">
                        <span className="s">
                          <span className="n num">{idx + 1}</span>
                          {isRecallSentence && !revealed ? (
                            <span className="blank">{sentence.ko}</span>
                          ) : (
                            <span className={isRecallSentence ? 'reveal' : ''}>{sentence.ko}</span>
                          )}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className={`sheet ${layout} ${showNumbers ? '' : 'hideN'}`}>
                <div className="col en">
                  <div className="prose">
                    {currentPassage.sentences.map((sentence, idx) => {
                      const isRecallSentence = activeRecallItem?.sentenceIndex === idx
                      const isPlayingSentence = audioSentenceIndex === idx
                      const mode = !isRecallSentence
                        ? 'plain'
                        : recallStyle === 'meaning'
                          ? 'mark'
                          : revealed
                            ? 'show'
                            : 'hide'
                      return (
                        <span key={idx}>
                          <span
                            data-sidx={idx}
                            className={`s ${isRecallSentence ? 'cur' : ''} ${isPlayingSentence ? 'play' : ''} ${audioPlaying ? 'clickable' : ''}`}
                            onClick={() => {
                              if (audioPlaying) speakFrom(currentPassage, idx)
                            }}
                          >
                            <span className="n num">{idx + 1}</span>
                            {renderPhraseParts(sentence.en, activeRecallItem?.phrase ?? '', mode)}
                            {isRecallSentence && revealed && activeRecallItem.meaning && (
                              <span className="mtag reveal">{activeRecallItem.meaning}</span>
                            )}
                          </span>{' '}
                        </span>
                      )
                    })}
                  </div>
                </div>

                <div className="col ko">
                  <div className="prose">
                    {currentPassage.sentences.map((sentence, idx) => {
                      const isRecallSentence = activeRecallItem?.sentenceIndex === idx
                      const isPlayingSentence = audioSentenceIndex === idx
                      return (
                        <span key={idx}>
                          <span
                            className={`s ${isRecallSentence ? 'cur' : ''} ${isPlayingSentence ? 'play' : ''}`}
                          >
                            <span className="n num">{idx + 1}</span>
                            {isRecallSentence && !revealed ? (
                              <span className="blank">{sentence.ko}</span>
                            ) : (
                              <span className={isRecallSentence ? 'reveal' : ''}>{sentence.ko}</span>
                            )}
                          </span>{' '}
                        </span>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {page === 'practice' && (
          <>
            <h1>유형연습</h1>
            <p className="sub">{passages.length}개 지문에서 무작위로 출제돼요</p>
            <div className="tabs" role="tablist">
              <button className={practiceTab === 'arr' ? 'on' : ''} onClick={() => startPractice('arr')}>
                무작위 배열
              </button>
              <button className={practiceTab === 'ttl' ? 'on' : ''} onClick={() => startPractice('ttl')}>
                제목 판단
              </button>
              <button className={practiceTab === 'voc' ? 'on' : ''} onClick={() => startPractice('voc')}>
                어휘 의미
              </button>
            </div>

            <div className="card">
              {practiceTab === 'arr' && (() => {
                const done = arrQ.picked.length === arrQ.answers.length
                const ok = done && arrQ.picked.every((g, i) => g === i)
                const correctCount = done ? arrQ.picked.filter((g, i) => g === i).length : 0
                return (
                  <>
                    <div className="qmeta">
                      <h2>문장을 순서대로 누르세요</h2>
                      <span className="label num">
                        {passageNo(passages[arrQ.passageIndex])} · {arrQ.picked.length} / {arrQ.answers.length}문장
                      </span>
                    </div>
                    {arrQ.answers.map((_, slotIdx) => {
                      const pickedIdx = arrQ.picked[slotIdx]
                      if (pickedIdx === undefined) {
                        return (
                          <div key={slotIdx} className="slot">
                            <span className="num">{slotIdx + 1}</span>
                          </div>
                        )
                      }
                      const slotState = done ? (pickedIdx === slotIdx ? 'ok' : 'no') : ''
                      return (
                        <button
                          key={slotIdx}
                          className={`slot fill ${slotState}`}
                          disabled={done}
                          onClick={() =>
                            setArrQ((prev) => ({
                              ...prev,
                              picked: prev.picked.filter((_, idx) => idx !== slotIdx),
                            }))
                          }
                        >
                          <b className="num">{slotIdx + 1}</b>
                          <span>{arrQ.answers[pickedIdx]}</span>
                        </button>
                      )
                    })}
                    <div className="opt-list">
                      {arrQ.pool.map((item, idx) => (
                        <button
                          key={item.index}
                          className={`opt ${arrQ.picked.includes(item.index) ? 'used' : ''}`}
                          onClick={() => {
                            if (arrQ.picked.includes(item.index)) return
                            const nextPicked = [...arrQ.picked, item.index]
                            setArrQ((prev) => ({ ...prev, picked: nextPicked }))
                            if (nextPicked.length === arrQ.answers.length) setActivity(recordActivity(1))
                          }}
                        >
                          <b>{String.fromCharCode(65 + idx)}</b>
                          <span>{item.text}</span>
                        </button>
                      ))}
                    </div>
                    {done && (
                      <>
                        <div className="result">
                          {ok
                            ? `전체 ${arrQ.answers.length}문장 모두 맞아요`
                            : `${correctCount} / ${arrQ.answers.length}문장 맞았어요. 틀린 순서를 다시 확인해 보세요`}
                        </div>
                        <div className="next-row">
                          {!ok && (
                            <button
                              className="next ghost"
                              onClick={() => setArrQ((prev) => ({ ...prev, picked: [] }))}
                            >
                              다시 풀기
                            </button>
                          )}
                          <button className="next" onClick={() => setArrQ(buildArrQuestion(passages))}>
                            다음 문제
                          </button>
                        </div>
                      </>
                    )}
                  </>
                )
              })()}

              {practiceTab === 'ttl' && (
                <>
                  <div className="qmeta">
                    <h2>이 지문에 맞는 제목은?</h2>
                    <div className="qmeta-right">
                      <span className="subtabs" role="tablist" aria-label="제목 언어">
                        <button
                          role="tab"
                          aria-selected={titleLang === 'en'}
                          className={titleLang === 'en' ? 'on' : ''}
                          onClick={() => updateTitleLang('en')}
                        >
                          영어 제목
                        </button>
                        <button
                          role="tab"
                          aria-selected={titleLang === 'ko'}
                          className={titleLang === 'ko' ? 'on' : ''}
                          onClick={() => updateTitleLang('ko')}
                        >
                          한글 제목
                        </button>
                      </span>
                      <span className="label">{passageNo(passages[ttlQ.passageIndex])}</span>
                    </div>
                  </div>
                  <p className="qexcerpt">
                    {passages[ttlQ.passageIndex].sentences.map((s) => s.en).join(' ')}
                  </p>
                  {ttlQ.options.map((optPassageIdx, idx) => {
                    const cls =
                      ttlQ.picked === null
                        ? ''
                        : optPassageIdx === ttlQ.passageIndex
                          ? 'ok'
                          : ttlQ.picked === optPassageIdx
                            ? 'no'
                            : ''
                    return (
                      <button
                        key={optPassageIdx}
                        className={`opt ${cls}`}
                        onClick={() => {
                          if (ttlQ.picked !== null) return
                          setTtlQ((prev) => ({ ...prev, picked: optPassageIdx }))
                          setActivity(recordActivity(1))
                        }}
                      >
                        <b className="num">{idx + 1}</b>
                        <span>
                          {titleLang === 'en' ? passages[optPassageIdx].title : passages[optPassageIdx].topic}
                        </span>
                      </button>
                    )
                  })}
                  {ttlQ.picked !== null && (
                    <button className="next" onClick={() => setTtlQ(buildTtlQuestion(passages))}>
                      다음 문제
                    </button>
                  )}
                </>
              )}

              {practiceTab === 'voc' && (
                <>
                  <div className="qmeta">
                    <h2>표시된 표현의 뜻은?</h2>
                    <span className="label">{vocQ.passageNo}</span>
                  </div>
                  <p className="qsent">{renderPhraseParts(vocQ.sentence, vocQ.phrase, 'show')}</p>
                  {vocQ.options.map((meaning, idx) => {
                    const cls =
                      vocQ.picked === null
                        ? ''
                        : meaning === vocQ.meaning
                          ? 'ok'
                          : vocQ.picked === idx
                            ? 'no'
                            : ''
                    return (
                      <button
                        key={meaning}
                        className={`opt ${cls}`}
                        onClick={() => {
                          if (vocQ.picked !== null) return
                          setVocQ((prev) => ({ ...prev, picked: idx }))
                          setActivity(recordActivity(1))
                        }}
                      >
                        <b className="num">{idx + 1}</b>
                        <span>{meaning}</span>
                      </button>
                    )
                  })}
                  {vocQ.picked !== null && (
                    <button className="next" onClick={() => setVocQ(buildVocQuestion(passages))}>
                      다음 문제
                    </button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </main>

      {page === 'passage' && pendingSelection && (
        <div className="sel-wrap">
          <form
            className="sel-bar"
            onSubmit={(event) => {
              event.preventDefault()
              addCustomFocus()
            }}
          >
            <span className="sel-phrase" title={pendingSelection.phrase}>
              {pendingSelection.phrase}
            </span>
            <input
              className="sel-input"
              type="text"
              placeholder="뜻 입력 (선택)"
              value={pendingMeaning}
              onChange={(event) => setPendingMeaning(event.target.value)}
            />
            <button type="submit" className="sel-add">
              + 체화 추가
            </button>
            <button type="button" className="sel-close" aria-label="취소" onClick={clearSelection}>
              ✕
            </button>
          </form>
        </div>
      )}

      {page === 'passage' && (
        <div className="dockwrap">
          {recallMode ? (
            <div className="dock">
              <span className="dock-seg only-d" role="tablist" aria-label="체화 모드">
                <button
                  role="tab"
                  aria-selected={recallStyle === 'meaning'}
                  className={recallStyle === 'meaning' ? 'on' : ''}
                  onClick={() => changeRecallStyle('meaning')}
                >
                  해석
                </button>
                <button
                  role="tab"
                  aria-selected={recallStyle === 'cloze'}
                  className={recallStyle === 'cloze' ? 'on' : ''}
                  onClick={() => changeRecallStyle('cloze')}
                >
                  빈칸
                </button>
              </span>
              {!revealed && (
                <button
                  className="on only-m"
                  aria-label="체화 모드 전환"
                  onClick={() => changeRecallStyle(recallStyle === 'meaning' ? 'cloze' : 'meaning')}
                >
                  {recallStyle === 'meaning' ? '해석' : '빈칸'}
                </button>
              )}
              <span className={`msg num ${revealed ? 'only-d' : ''}`}>
                {currentRecallItems.length > 0 ? `${(recallCursor % currentRecallItems.length) + 1} / ${currentRecallItems.length}` : '0 / 0'}
              </span>
              <span className={`sep ${revealed ? 'only-d' : ''}`} />
              {revealed ? (
                <span className="rate">
                  {RATING_LABELS.map((label, idx) => (
                    <button key={label} onClick={() => rateRecall(label)}>
                      {label}
                      <kbd>{idx + 1}</kbd>
                    </button>
                  ))}
                </span>
              ) : (
                <>
                  <span className="msg msg-muted opt-hide">
                    {recallStyle === 'meaning' ? '뜻과 해석을 떠올려 보세요' : '빈칸 표현을 떠올려 보세요'}
                  </span>
                  <button className="go" onClick={() => setRevealed(true)}>
                    정답 보기
                    <kbd>Space</kbd>
                  </button>
                </>
              )}
              <span className="sep" />
              <button className="only-d" onClick={toggleRecall}>
                끝내기
              </button>
              <button className="only-m" aria-label="체화 끝내기" onClick={toggleRecall}>
                ✕
              </button>
            </div>
          ) : (
            <div className="dock">
              <span className="dock-seg only-d" role="group" aria-label="방향">
                <button className={layout === 'lr' ? 'on' : ''} onClick={() => updateLayout('lr')}>
                  좌우
                </button>
                <button className={layout === 'tb' ? 'on' : ''} onClick={() => updateLayout('tb')}>
                  상하
                </button>
              </span>
              <button
                className="on only-m"
                aria-label="방향 전환"
                onClick={() => updateLayout(layout === 'lr' ? 'tb' : 'lr')}
              >
                {layout === 'lr' ? '좌우' : '상하'}
              </button>
              <span className="dock-seg only-d" role="group" aria-label="보기 방식">
                <button className={grouping === 'paired' ? 'on' : ''} onClick={() => updateGrouping('paired')}>
                  한개씩
                </button>
                <button className={grouping === 'separate' ? 'on' : ''} onClick={() => updateGrouping('separate')}>
                  한번에
                </button>
              </span>
              <button
                className="on only-m"
                aria-label="보기 방식 전환"
                onClick={() => updateGrouping(grouping === 'paired' ? 'separate' : 'paired')}
              >
                {grouping === 'paired' ? '한개씩' : '한번에'}
              </button>
              <button className={showNumbers ? 'on' : ''} onClick={() => setShowNumbers((v) => !v)}>
                번호
              </button>
              <span className="sep" />
              <button className={audioPlaying ? 'on' : ''} onClick={toggleAudio}>
                {audioPlaying ? '■ 정지' : '▶ 음성'}
              </button>
              <button className="go" onClick={toggleRecall} disabled={currentRecallItems.length === 0}>
                체화
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
