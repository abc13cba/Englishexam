import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import VocabManagerModal, { type ModalTab } from './components/VocabManagerModal'
import { mock2026SepG2Passages } from './content/mock2026SepG2'
import { textbookNeungyul2Passages } from './content/textbookNeungyul2'
import { textbookVocabTransforms } from './content/textbookVocabTransforms'
import { vocabTransforms, type TransformKind, type VocabTransformEntry } from './content/vocabTransforms'
import {
  buildAllPassageRecallCards,
  buildRecallCards,
  buildTitleCards,
  DAILY_NEW_CAP,
  getPassageSections,
  isCardDue,
  isTransformEligible,
  pickNextDueRecallIndex,
  pickNextTitleIndex,
  pickNextVocabSectionIndex,
  ratePipelineCard,
  readArrangeProgress,
  readDailyNewCounts,
  readPipelineCustomFocus,
  readPipelineTrash,
  readRecallProgress,
  readTitleProgress,
  readUserGrade,
  readVocabProgress,
  titlePipelineOf,
  writeArrangeProgress,
  writeDailyNewCounts,
  writePipelineCustomFocus,
  writePipelineTrash,
  writeRecallProgress,
  writeTitleProgress,
  writeUserGrade,
  writeVocabProgress,
  type CustomFocusUnit,
  type PracticeSection,
  type RecallStyle,
  type TitleLang,
} from './lib/fsrsPipelines'
import type { AnkiProgress, RatingLabel } from './lib/fsrsScheduler'
import type { Passage, SourceType, VocabGrade } from './types'

type Page = 'home' | 'passage' | 'practice'
type SheetLayout = 'lr' | 'tb'
type SheetGrouping = 'paired' | 'separate'
type PracticeTab = 'arr' | 'ttl' | 'voc'
type PracticeFilter = 'all' | number

type PendingSelection = {
  sentenceIndex: number
  phrase: string
}

type ArrQuestion = {
  sectionIndex: number
  section: PracticeSection
  answers: string[]
  pool: { text: string; index: number }[]
  picked: number[]
}

type TtlOption = {
  key: string
  en: string
  ko: string
  correct: boolean
}

type TtlQuestion = {
  passageIndex: number
  options: TtlOption[]
  picked: string | null
}

type VocSlot = {
  /** Index inside section.sentences (0-based) */
  localSentenceIndex: number
  /** Global index inside passage.sentences (0-based) */
  globalSentenceIndex: number
  originalPhrase: string
  meaning: string
  displayPhrase: string
  kind: TransformKind
}

type VocQuestion = {
  sectionIndex: number
  section: PracticeSection
  slots: VocSlot[]
  selected: number[]
  submitted: boolean
}

const ALL_VOCAB_TRANSFORMS: Record<string, VocabTransformEntry> = {
  ...vocabTransforms,
  ...textbookVocabTransforms,
}

const OWNER_ID = 'local'
const ACTIVITY_KEY = 'readon-daily-activity'
const LAST_PASSAGE_KEY = 'readon-last-passage'
const SOURCE_KEY = 'readon-source'
const RECALL_STYLE_KEY = 'readon-recall-style'
const LAYOUT_KEY = 'readon-sheet-layout'
const GROUPING_KEY = 'readon-sheet-grouping'
const TITLE_LANG_KEY = 'readon-title-lang'
const RATING_LABELS: RatingLabel[] = ['다시', '어려움', '보통', '쉬움']

const TRANSFORM_LABEL: Record<TransformKind, string> = {
  syn: '유의어',
  ant: '반의어',
  skew: '꼬인어',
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

function shuffle<T>(list: readonly T[]): T[] {
  const copy = list.slice()
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function buildArrQuestion(
  sections: PracticeSection[],
  progress: AnkiProgress,
  options?: { fixedSectionIndex?: number; excludeSectionIndex?: number },
): ArrQuestion {
  const sectionIndex =
    options?.fixedSectionIndex !== undefined && sections[options.fixedSectionIndex]
      ? options.fixedSectionIndex
      : pickNextVocabSectionIndex(sections, progress, options?.excludeSectionIndex)
  const section = sections[sectionIndex] ?? sections[0]
  const answers = section.sentences.map((s) => s.en)
  return {
    sectionIndex,
    section,
    answers,
    pool: shuffle(answers.map((text, index) => ({ text, index }))),
    picked: [],
  }
}

function buildTtlQuestion(
  passages: Passage[],
  lang: TitleLang,
  progress: AnkiProgress,
  excludeIndex?: number,
): TtlQuestion {
  const passageIndex = pickNextTitleIndex(lang, passages, progress, excludeIndex)
  const target = passages[passageIndex]
  const correctOpt: TtlOption = {
    key: `correct:${target.id}`,
    en: target.title,
    ko: target.topic,
    correct: true,
  }

  const distractorPool: TtlOption[] = []
  passages.forEach((p, idx) => {
    if (idx !== passageIndex) {
      distractorPool.push({ key: `other:${p.id}`, en: p.title, ko: p.topic, correct: false })
    }
  })
  ;(target.distractorTitles ?? []).forEach((d, idx) => {
    distractorPool.push({ key: `dist:${target.id}:${idx}`, en: d.en, ko: d.ko, correct: false })
  })

  const distractors = shuffle(distractorPool).slice(0, 4)
  return {
    passageIndex,
    options: shuffle([correctOpt, ...distractors]),
    picked: null,
  }
}

/**
 * Samples wrong-word count w in [0..total] from a right-skewed unimodal distribution:
 * - Left end (w = 0, 100% synonym) has positive probability below the peak
 * - Peak sits slightly right of left end (~27% wrong / ~73% synonym)
 * - Smoothly decreases toward both ends, with every ratio up to w = total (0% synonym) possible.
 */
function sampleWrongCount(total: number): number {
  if (total <= 0) return 0
  const alpha = 2.4
  const beta = 4.8
  const weights: number[] = []
  let sum = 0
  for (let w = 0; w <= total; w += 1) {
    const x = (w + 0.5) / (total + 1)
    const weight = Math.pow(x, alpha - 1) * Math.pow(1 - x, beta - 1)
    weights.push(weight)
    sum += weight
  }
  let r = Math.random() * sum
  for (let w = 0; w <= total; w += 1) {
    r -= weights[w]
    if (r <= 0) return w
  }
  return total
}

function buildVocQuestion(
  sections: PracticeSection[],
  progress: AnkiProgress,
  userGrade: VocabGrade,
  options?: { fixedSectionIndex?: number; excludeSectionIndex?: number },
): VocQuestion {
  const sectionIndex =
    options?.fixedSectionIndex !== undefined && sections[options.fixedSectionIndex]
      ? options.fixedSectionIndex
      : pickNextVocabSectionIndex(sections, progress, options?.excludeSectionIndex)
  const section = sections[sectionIndex] ?? sections[0]

  // Union rule: grade <= max(4, userGrade) OR isKeyword === true. Pick 1 per sentence.
  const rawSlots: {
    localSentenceIndex: number
    globalSentenceIndex: number
    phrase: string
    meaning: string
    key: string
  }[] = []

  section.sentences.forEach((sentence, localIdx) => {
    const globalIdx = section.startIndex + localIdx
    const candidates = sentence.focus.filter(
      (f) =>
        f.phrase &&
        sentence.en.includes(f.phrase) &&
        isTransformEligible(f, userGrade) &&
        Boolean(ALL_VOCAB_TRANSFORMS[`${section.passageId}:${globalIdx}:${f.phrase}`]),
    )
    if (candidates.length === 0) return
    const chosen = candidates[Math.floor(Math.random() * candidates.length)]
    rawSlots.push({
      localSentenceIndex: localIdx,
      globalSentenceIndex: globalIdx,
      phrase: chosen.phrase,
      meaning: chosen.meaning,
      key: `${section.passageId}:${globalIdx}:${chosen.phrase}`,
    })
  })

  const wrongCount = sampleWrongCount(rawSlots.length)
  const wrongIndices = new Set(shuffle(rawSlots.map((_, i) => i)).slice(0, wrongCount))

  const slots: VocSlot[] = rawSlots.map((slot, idx) => {
    const entry = ALL_VOCAB_TRANSFORMS[slot.key]
    const kind: TransformKind = wrongIndices.has(idx) ? (Math.random() < 0.6 ? 'ant' : 'skew') : 'syn'
    const pool = entry[kind]
    const displayPhrase = pool[Math.floor(Math.random() * pool.length)]
    return {
      localSentenceIndex: slot.localSentenceIndex,
      globalSentenceIndex: slot.globalSentenceIndex,
      originalPhrase: slot.phrase,
      meaning: slot.meaning,
      displayPhrase,
      kind,
    }
  })

  return {
    sectionIndex,
    section,
    slots,
    selected: [],
    submitted: false,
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
  const allPassages = useMemo(() => [...mock2026SepG2Passages, ...textbookNeungyul2Passages], [])

  const [page, setPage] = useState<Page>('home')
  const [source, setSource] = useState<SourceType>(() =>
    localStorage.getItem(SOURCE_KEY) === '교과서' ? '교과서' : '모의고사',
  )

  const sourcePassages = useMemo(
    () => (source === '교과서' ? textbookNeungyul2Passages : mock2026SepG2Passages),
    [source],
  )
  const sourceSections = useMemo(
    () => sourcePassages.flatMap((p, idx) => getPassageSections(p, idx)),
    [sourcePassages],
  )

  const [activePassageId, setActivePassageId] = useState<string>(() => {
    const saved = localStorage.getItem(LAST_PASSAGE_KEY)
    if (saved && allPassages.some((p) => p.id === saved)) return saved
    return mock2026SepG2Passages[0].id
  })

  const currentPassage = useMemo(() => {
    const matchInSource = sourcePassages.find((p) => p.id === activePassageId)
    return matchInSource ?? sourcePassages[0]
  }, [sourcePassages, activePassageId])

  const lastOpenedPassage = useMemo(
    () => allPassages.find((p) => p.id === activePassageId) ?? mock2026SepG2Passages[0],
    [allPassages, activePassageId],
  )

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

  // Vocab grade (1~5등급) + Modal state (어휘 목록 / 휴지통 / 수준 테스트)
  const [userGrade, setUserGrade] = useState<VocabGrade>(() => readUserGrade())
  const [modalTab, setModalTab] = useState<ModalTab | null>(null)

  // Recall mode (2 completely independent pipelines: meaning vs cloze)
  const [recallMode, setRecallMode] = useState(false)
  const [recallStyle, setRecallStyle] = useState<RecallStyle>(() =>
    localStorage.getItem(RECALL_STYLE_KEY) === 'cloze' ? 'cloze' : 'meaning',
  )
  const [recallCursor, setRecallCursor] = useState(0)
  const [revealed, setRevealed] = useState(false)

  const [recallProgress, setRecallProgress] = useState<Record<RecallStyle, Record<string, AnkiProgress>>>(() => {
    const meaning: Record<string, AnkiProgress> = {}
    const cloze: Record<string, AnkiProgress> = {}
    allPassages.forEach((p) => {
      meaning[p.id] = readRecallProgress('meaning', OWNER_ID, p.id)
      cloze[p.id] = readRecallProgress('cloze', OWNER_ID, p.id)
    })
    return { meaning, cloze }
  })

  const [customFocus, setCustomFocus] = useState<Record<RecallStyle, Record<string, CustomFocusUnit[]>>>(() => ({
    meaning: readPipelineCustomFocus('meaning'),
    cloze: readPipelineCustomFocus('cloze'),
  }))

  const [trashByStyle, setTrashByStyle] = useState<Record<RecallStyle, Record<string, string[]>>>(() => ({
    meaning: readPipelineTrash('meaning'),
    cloze: readPipelineTrash('cloze'),
  }))

  const [dailyNewByStyle, setDailyNewByStyle] = useState<Record<RecallStyle, Record<string, number>>>(() => ({
    meaning: readDailyNewCounts('meaning'),
    cloze: readDailyNewCounts('cloze'),
  }))

  // Title practice (2 completely independent FSRS pipelines: en vs ko)
  const [titleLang, setTitleLang] = useState<TitleLang>(() =>
    localStorage.getItem(TITLE_LANG_KEY) === 'ko' ? 'ko' : 'en',
  )
  const [titleProgress, setTitleProgress] = useState<Record<TitleLang, AnkiProgress>>(() => ({
    en: readTitleProgress('en', OWNER_ID),
    ko: readTitleProgress('ko', OWNER_ID),
  }))

  // Vocab transformation & arrangement practice (independent FSRS pipelines)
  const [vocabProgress, setVocabProgress] = useState<AnkiProgress>(() => readVocabProgress(OWNER_ID))
  const [arrangeProgress, setArrangeProgress] = useState<AnkiProgress>(() => readArrangeProgress(OWNER_ID))

  const [activity, setActivity] = useState<Record<string, number>>(() => readActivity())
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null)
  const [pendingMeaning, setPendingMeaning] = useState('')
  const [pendingTarget, setPendingTarget] = useState<RecallStyle>(recallStyle)

  // Practice state ('all' = FSRS across all sections; number = locked to that specific section while still updating FSRS)
  const [practiceTab, setPracticeTab] = useState<PracticeTab>('arr')
  const [practiceFilter, setPracticeFilter] = useState<PracticeFilter>('all')
  const [arrQ, setArrQ] = useState<ArrQuestion>(() => buildArrQuestion(sourceSections, arrangeProgress))
  const [ttlQ, setTtlQ] = useState<TtlQuestion>(() =>
    buildTtlQuestion(sourcePassages, titleLang, titleProgress[titleLang]),
  )
  const [vocQ, setVocQ] = useState<VocQuestion>(() =>
    buildVocQuestion(sourceSections, vocabProgress, userGrade),
  )

  const today = todayKey()
  const currentDailyNewUsed = dailyNewByStyle[recallStyle][today] ?? 0
  const currentCustomUnits = customFocus[recallStyle][currentPassage.id] ?? []
  const currentTrashIds = trashByStyle[recallStyle][currentPassage.id] ?? []

  const currentAllRecallCards = useMemo(
    () => buildAllPassageRecallCards(recallStyle, currentPassage, currentCustomUnits),
    [recallStyle, currentPassage, currentCustomUnits],
  )
  const currentRecallCards = useMemo(
    () => buildRecallCards(recallStyle, currentPassage, currentCustomUnits, userGrade, currentTrashIds),
    [recallStyle, currentPassage, currentCustomUnits, userGrade, currentTrashIds],
  )
  const currentTrashedCards = useMemo(() => {
    const trashSet = new Set(currentTrashIds)
    return currentAllRecallCards.filter((c) => trashSet.has(c.cardId))
  }, [currentAllRecallCards, currentTrashIds])

  const currentHiddenByGradeCount = useMemo(() => {
    const trashSet = new Set(currentTrashIds)
    return currentAllRecallCards.filter((c) => !trashSet.has(c.cardId) && !c.custom && c.grade > userGrade).length
  }, [currentAllRecallCards, currentTrashIds, userGrade])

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

  const switchSource = (nextSource: SourceType) => {
    if (nextSource === source) return
    stopAudio()
    clearSelection()
    setSource(nextSource)
    localStorage.setItem(SOURCE_KEY, nextSource)
    setRecallMode(false)
    setRecallCursor(0)
    setRevealed(false)

    const nextPassages = nextSource === '교과서' ? textbookNeungyul2Passages : mock2026SepG2Passages
    const nextSections = nextPassages.flatMap((p, idx) => getPassageSections(p, idx))
    if (!nextPassages.some((p) => p.id === activePassageId)) {
      setActivePassageId(nextPassages[0].id)
      localStorage.setItem(LAST_PASSAGE_KEY, nextPassages[0].id)
    }
    setPracticeFilter('all')
    setArrQ(buildArrQuestion(nextSections, arrangeProgress))
    setTtlQ(buildTtlQuestion(nextPassages, titleLang, titleProgress[titleLang]))
    setVocQ(buildVocQuestion(nextSections, vocabProgress, userGrade))
  }

  const updateUserGrade = (nextGrade: VocabGrade) => {
    setUserGrade(nextGrade)
    writeUserGrade(nextGrade)
    setRecallCursor(0)
    setRevealed(false)
    setVocQ(
      buildVocQuestion(sourceSections, vocabProgress, nextGrade, {
        fixedSectionIndex: typeof practiceFilter === 'number' ? practiceFilter : undefined,
      }),
    )
  }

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
      setPendingTarget(recallStyle)
      setPendingSelection((prev) =>
        prev && prev.sentenceIndex === sidx && prev.phrase === phrase ? prev : { sentenceIndex: sidx, phrase },
      )
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [page, currentPassage, recallStyle])

  const addCustomFocus = () => {
    if (!pendingSelection) return
    const targetStyle = recallMode ? recallStyle : pendingTarget
    const existingCards = buildAllPassageRecallCards(
      targetStyle,
      currentPassage,
      customFocus[targetStyle][currentPassage.id] ?? [],
    )
    const exists = existingCards.some(
      (item) =>
        item.sentenceIndex === pendingSelection.sentenceIndex &&
        item.phrase.toLowerCase() === pendingSelection.phrase.toLowerCase(),
    )
    if (exists) {
      clearSelection()
      return
    }
    const unit: CustomFocusUnit = {
      id: `custom:${targetStyle}:${currentPassage.id}:${pendingSelection.sentenceIndex}:${Date.now()}`,
      sentenceIndex: pendingSelection.sentenceIndex,
      phrase: pendingSelection.phrase,
      meaning: pendingMeaning.trim(),
    }
    const nextStyleMap = {
      ...customFocus[targetStyle],
      [currentPassage.id]: [...(customFocus[targetStyle][currentPassage.id] ?? []), unit],
    }
    writePipelineCustomFocus(targetStyle, nextStyleMap)
    setCustomFocus((prev) => ({ ...prev, [targetStyle]: nextStyleMap }))
    clearSelection()
  }

  const removeCustomForever = (style: RecallStyle, passageId: string, unitId: string) => {
    const nextList = (customFocus[style][passageId] ?? []).filter((u) => u.id !== unitId)
    const nextStyleMap = { ...customFocus[style], [passageId]: nextList }
    writePipelineCustomFocus(style, nextStyleMap)
    setCustomFocus((prev) => ({ ...prev, [style]: nextStyleMap }))

    // Also remove from trash if present
    const nextTrash = (trashByStyle[style][passageId] ?? []).filter((id) => id !== unitId)
    const nextTrashMap = { ...trashByStyle[style], [passageId]: nextTrash }
    writePipelineTrash(style, nextTrashMap)
    setTrashByStyle((prev) => ({ ...prev, [style]: nextTrashMap }))
  }

  const moveCardToTrash = useCallback(
    (cardId: string) => {
      const prevIds = trashByStyle[recallStyle][currentPassage.id] ?? []
      if (prevIds.includes(cardId)) return
      const nextMap = { ...trashByStyle[recallStyle], [currentPassage.id]: [...prevIds, cardId] }
      writePipelineTrash(recallStyle, nextMap)
      setTrashByStyle((prev) => ({ ...prev, [recallStyle]: nextMap }))
      setRevealed(false)
    },
    [currentPassage.id, recallStyle, trashByStyle],
  )

  const restoreCardFromTrash = (cardId: string) => {
    const prevIds = trashByStyle[recallStyle][currentPassage.id] ?? []
    const nextMap = { ...trashByStyle[recallStyle], [currentPassage.id]: prevIds.filter((id) => id !== cardId) }
    writePipelineTrash(recallStyle, nextMap)
    setTrashByStyle((prev) => ({ ...prev, [recallStyle]: nextMap }))
  }

  const restoreAllFromTrash = () => {
    const nextMap = { ...trashByStyle[recallStyle], [currentPassage.id]: [] }
    writePipelineTrash(recallStyle, nextMap)
    setTrashByStyle((prev) => ({ ...prev, [recallStyle]: nextMap }))
  }

  const openPassageById = (passage: Passage) => {
    stopAudio()
    clearSelection()
    if (passage.source !== source) {
      setSource(passage.source)
      localStorage.setItem(SOURCE_KEY, passage.source)
    }
    setActivePassageId(passage.id)
    localStorage.setItem(LAST_PASSAGE_KEY, passage.id)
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

  const toggleRecall = () => {
    stopAudio()
    setRecallMode((prev) => {
      const next = !prev
      if (next) {
        setRecallCursor(
          pickNextDueRecallIndex(
            currentRecallCards,
            recallProgress[recallStyle][currentPassage.id],
            currentDailyNewUsed,
          ),
        )
        setRevealed(false)
      }
      return next
    })
  }

  const changeRecallStyle = (style: RecallStyle) => {
    if (style === recallStyle) return
    setRecallStyle(style)
    localStorage.setItem(RECALL_STYLE_KEY, style)
    const cards = buildRecallCards(
      style,
      currentPassage,
      customFocus[style][currentPassage.id] ?? [],
      userGrade,
      trashByStyle[style][currentPassage.id] ?? [],
    )
    const used = dailyNewByStyle[style][today] ?? 0
    setRecallCursor(pickNextDueRecallIndex(cards, recallProgress[style][currentPassage.id], used))
    setRevealed(false)
  }

  const activeRecallCard =
    recallMode && currentRecallCards.length > 0
      ? currentRecallCards[recallCursor % currentRecallCards.length]
      : null

  const rateRecall = useCallback(
    (rating: RatingLabel) => {
      if (!activeRecallCard) return
      const now = new Date()
      const prev =
        recallProgress[recallStyle][currentPassage.id] ??
        readRecallProgress(recallStyle, OWNER_ID, currentPassage.id)
      const wasNew = !prev.cards[activeRecallCard.cardId]
      const nextCard = ratePipelineCard(activeRecallCard.pipeline, prev.cards[activeRecallCard.cardId], rating, now)
      const nextProgress: AnkiProgress = {
        ...prev,
        updatedAt: now.toISOString(),
        cards: { ...prev.cards, [activeRecallCard.cardId]: nextCard },
      }
      writeRecallProgress(recallStyle, OWNER_ID, currentPassage.id, nextProgress)
      setRecallProgress((map) => ({
        ...map,
        [recallStyle]: { ...map[recallStyle], [currentPassage.id]: nextProgress },
      }))

      let nextDailyUsed = currentDailyNewUsed
      if (wasNew) {
        const dKey = todayKey(now)
        nextDailyUsed = (dailyNewByStyle[recallStyle][dKey] ?? 0) + 1
        const nextDailyMap = { ...dailyNewByStyle[recallStyle], [dKey]: nextDailyUsed }
        writeDailyNewCounts(recallStyle, nextDailyMap)
        setDailyNewByStyle((map) => ({ ...map, [recallStyle]: nextDailyMap }))
      }

      setActivity(recordActivity(1))
      const nextDue = pickNextDueRecallIndex(currentRecallCards, nextProgress, nextDailyUsed, now)
      setRecallCursor(
        nextDue === recallCursor % currentRecallCards.length
          ? (recallCursor + 1) % currentRecallCards.length
          : nextDue,
      )
      setRevealed(false)
    },
    [
      activeRecallCard,
      currentDailyNewUsed,
      currentPassage.id,
      currentRecallCards,
      dailyNewByStyle,
      recallCursor,
      recallProgress,
      recallStyle,
    ],
  )

  useEffect(() => {
    if (page !== 'passage' || !recallMode || modalTab !== null) return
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
  }, [page, recallMode, revealed, rateRecall, modalTab])

  // Title practice independent FSRS handlers
  const updateTitleLang = (nextLang: TitleLang) => {
    if (nextLang === titleLang) return
    setTitleLang(nextLang)
    localStorage.setItem(TITLE_LANG_KEY, nextLang)
    setTtlQ(buildTtlQuestion(sourcePassages, nextLang, titleProgress[nextLang]))
  }

  const answerTitleQuestion = (opt: TtlOption) => {
    if (ttlQ.picked !== null) return
    const targetPassage = sourcePassages[ttlQ.passageIndex]
    const now = new Date()
    const prev = titleProgress[titleLang]
    const pipeline = titlePipelineOf(titleLang)
    const nextCard = ratePipelineCard(pipeline, prev.cards[targetPassage.id], opt.correct ? '보통' : '다시', now)
    const nextProgress: AnkiProgress = {
      ...prev,
      updatedAt: now.toISOString(),
      cards: { ...prev.cards, [targetPassage.id]: nextCard },
    }
    writeTitleProgress(titleLang, OWNER_ID, nextProgress)
    setTitleProgress((map) => ({ ...map, [titleLang]: nextProgress }))
    setTtlQ((prevQ) => ({ ...prevQ, picked: opt.key }))
    setActivity(recordActivity(1))
  }

  const titleDueCount = useMemo(() => {
    const cards = buildTitleCards(titleLang, sourcePassages)
    const prog = titleProgress[titleLang]
    return cards.filter((c) => isCardDue(prog.cards[c.cardId])).length
  }, [titleLang, sourcePassages, titleProgress])

  const vocabDueCount = useMemo(
    () => sourceSections.filter((s) => isCardDue(vocabProgress.cards[s.sectionId])).length,
    [sourceSections, vocabProgress],
  )

  const toggleVocSlot = (slotIndex: number) => {
    setVocQ((prev) => {
      if (prev.submitted) return prev
      const exists = prev.selected.includes(slotIndex)
      return {
        ...prev,
        selected: exists ? prev.selected.filter((i) => i !== slotIndex) : [...prev.selected, slotIndex],
      }
    })
  }

  const submitVocQuestion = () => {
    if (vocQ.submitted) return
    const wrongIndices = vocQ.slots
      .map((slot, idx) => (slot.kind !== 'syn' ? idx : -1))
      .filter((idx) => idx >= 0)
    const isExact =
      wrongIndices.length === vocQ.selected.length &&
      wrongIndices.every((idx) => vocQ.selected.includes(idx))
    const now = new Date()
    const nextCard = ratePipelineCard(
      'vocab-transform',
      vocabProgress.cards[vocQ.section.sectionId],
      isExact ? '보통' : '다시',
      now,
    )
    const nextProgress: AnkiProgress = {
      ...vocabProgress,
      updatedAt: now.toISOString(),
      cards: { ...vocabProgress.cards, [vocQ.section.sectionId]: nextCard },
    }
    writeVocabProgress(OWNER_ID, nextProgress)
    setVocabProgress(nextProgress)
    setVocQ((prev) => ({ ...prev, submitted: true }))
    setActivity(recordActivity(1))
  }

  // Home derived metrics across all passages (respecting userGrade & trash & daily new cap)
  const stats = useMemo(() => {
    let reviewDue = 0
    let newPool = 0
    let totalUnits = 0
    let donePassages = 0
    let inProgressPassages = 0

    const perPassageById: Record<
      string,
      {
        meaningTotal: number
        clozeTotal: number
        meaningMastered: number
        clozeMastered: number
        totalMastered: number
        totalCards: number
        status: 'done' | 'half' | ''
      }
    > = {}

    allPassages.forEach((p) => {
      const mCards = buildRecallCards(
        'meaning',
        p,
        customFocus.meaning[p.id] ?? [],
        userGrade,
        trashByStyle.meaning[p.id] ?? [],
      )
      const cCards = buildRecallCards(
        'cloze',
        p,
        customFocus.cloze[p.id] ?? [],
        userGrade,
        trashByStyle.cloze[p.id] ?? [],
      )
      const mProg = recallProgress.meaning[p.id]
      const cProg = recallProgress.cloze[p.id]

      let reviewed = 0
      let meaningMastered = 0
      let clozeMastered = 0

      mCards.forEach((item) => {
        const card = mProg?.cards[item.cardId]
        if (card) {
          reviewed += 1
          if (!isCardDue(card)) meaningMastered += 1
          else reviewDue += 1
        } else {
          newPool += 1
        }
      })

      cCards.forEach((item) => {
        const card = cProg?.cards[item.cardId]
        if (card) {
          reviewed += 1
          if (!isCardDue(card)) clozeMastered += 1
          else reviewDue += 1
        } else {
          newPool += 1
        }
      })

      totalUnits += Math.max(mCards.length, cCards.length)
      const totalCards = mCards.length + cCards.length
      const totalMastered = meaningMastered + clozeMastered
      const status: 'done' | 'half' | '' =
        totalCards > 0 && totalMastered === totalCards ? 'done' : reviewed > 0 ? 'half' : ''
      if (status === 'done') donePassages += 1
      else if (status === 'half') inProgressPassages += 1
      perPassageById[p.id] = {
        meaningTotal: mCards.length,
        clozeTotal: cCards.length,
        meaningMastered,
        clozeMastered,
        totalMastered,
        totalCards,
        status,
      }
    })

    const remainingNewToday =
      Math.max(0, DAILY_NEW_CAP - (dailyNewByStyle.meaning[today] ?? 0)) +
      Math.max(0, DAILY_NEW_CAP - (dailyNewByStyle.cloze[today] ?? 0))
    const totalDue = reviewDue + Math.min(newPool, remainingNewToday)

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

    return { totalDue, totalUnits, donePassages, inProgressPassages, perPassageById, days, streak }
  }, [allPassages, recallProgress, customFocus, trashByStyle, userGrade, dailyNewByStyle, today, activity])

  const lastStat = stats.perPassageById[lastOpenedPassage.id] ?? {
    meaningTotal: 0,
    clozeTotal: 0,
    meaningMastered: 0,
    clozeMastered: 0,
    totalMastered: 0,
    totalCards: 0,
    status: '',
  }
  const lastPercent =
    lastStat.totalCards > 0 ? Math.round((lastStat.totalMastered / lastStat.totalCards) * 100) : 0

  const arrangeDueCount = useMemo(
    () => sourceSections.filter((s) => isCardDue(arrangeProgress.cards[s.sectionId])).length,
    [sourceSections, arrangeProgress],
  )

  const recordArrangeResult = (sectionId: string, allCorrect: boolean) => {
    const now = new Date()
    const nextCard = ratePipelineCard(
      'arrange',
      arrangeProgress.cards[sectionId],
      allCorrect ? '보통' : '다시',
      now,
    )
    const nextProgress: AnkiProgress = {
      ...arrangeProgress,
      updatedAt: now.toISOString(),
      cards: { ...arrangeProgress.cards, [sectionId]: nextCard },
    }
    writeArrangeProgress(OWNER_ID, nextProgress)
    setArrangeProgress(nextProgress)
    setActivity(recordActivity(1))
  }

  const selectPracticeFilter = (nextFilter: PracticeFilter) => {
    setPracticeFilter(nextFilter)
    const fixed = typeof nextFilter === 'number' ? nextFilter : undefined
    if (practiceTab === 'arr') {
      setArrQ(buildArrQuestion(sourceSections, arrangeProgress, { fixedSectionIndex: fixed }))
    } else if (practiceTab === 'voc') {
      setVocQ(buildVocQuestion(sourceSections, vocabProgress, userGrade, { fixedSectionIndex: fixed }))
    }
  }

  const startPractice = (tab: PracticeTab) => {
    stopAudio()
    clearSelection()
    setPracticeTab(tab)
    setPage('practice')
    const fixed = typeof practiceFilter === 'number' ? practiceFilter : undefined
    if (tab === 'arr') setArrQ(buildArrQuestion(sourceSections, arrangeProgress, { fixedSectionIndex: fixed }))
    if (tab === 'ttl') setTtlQ(buildTtlQuestion(sourcePassages, titleLang, titleProgress[titleLang]))
    if (tab === 'voc') setVocQ(buildVocQuestion(sourceSections, vocabProgress, userGrade, { fixedSectionIndex: fixed }))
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
            <div className="home-head">
              <div>
                <h1>
                  오늘 복습할 표현 <em className="num">{stats.totalDue}</em>개
                </h1>
                <p className="sub">
                  모의고사 21지문 · 교과서 2·4과 · 현재 {userGrade}등급 기준 ({stats.totalUnits}개 표현)
                </p>
              </div>
              <button
                type="button"
                className="grade-cta"
                onClick={() => setModalTab('test')}
              >
                <span className="num">{userGrade}등급</span> · 어휘 수준 테스트
              </button>
            </div>

            <div className="bento">
              <section className="tile t-read">
                <span className="label">
                  이어 읽기 · {lastOpenedPassage.source} {passageNo(lastOpenedPassage)}
                </span>
                <h2>{lastOpenedPassage.title}</h2>
                <span className="t-read-topic">{lastOpenedPassage.topic}</span>
                <span className="grow" />
                <div className="bar">
                  <b style={{ width: `${lastPercent}%` }} />
                </div>
                <div className="read-foot">
                  <button className="cta" onClick={() => openPassageById(lastOpenedPassage)}>
                    지문 열기 →
                  </button>
                  <span className="label num">
                    해석 {lastStat.meaningMastered}/{lastStat.meaningTotal} · 빈칸 {lastStat.clozeMastered}/{lastStat.clozeTotal}
                  </span>
                </div>
              </section>

              <section className="tile t-prac">
                <span className="label">유형연습</span>
                <div>
                  <button className="row" onClick={() => startPractice('arr')}>
                    <span>무작위 배열</span>
                    <span>모의 전문 · 교과 소제목</span>
                  </button>
                  <button className="row" onClick={() => startPractice('ttl')}>
                    <span>제목 판단</span>
                    <span>5지선다 · 영어·한글 FSRS</span>
                  </button>
                  <button className="row" onClick={() => startPractice('voc')}>
                    <span>어휘 변형</span>
                    <span>4등급↑ ∪ 키워드</span>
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
                <div className="scope-group">
                  <span className="scope-tag">교과서 (능률 영어Ⅱ)</span>
                  <div className="chips">
                    {textbookNeungyul2Passages.map((p) => (
                      <button
                        key={p.id}
                        className={`chip num ${stats.perPassageById[p.id]?.status ?? ''}`}
                        onClick={() => openPassageById(p)}
                      >
                        {passageNo(p)} · {p.title.split(':')[0]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="scope-group">
                  <span className="scope-tag">모의고사 (2026년 9월 고2)</span>
                  <div className="chips">
                    {mock2026SepG2Passages.map((p) => (
                      <button
                        key={p.id}
                        className={`chip num ${stats.perPassageById[p.id]?.status ?? ''}`}
                        onClick={() => openPassageById(p)}
                      >
                        {passageNo(p).replace('번', '')}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          </>
        )}

        {page === 'passage' && (
          <>
            <div className="src-row">
              <span className="tabs src-tabs" role="tablist" aria-label="출처 선택">
                <button
                  role="tab"
                  aria-selected={source === '모의고사'}
                  className={source === '모의고사' ? 'on' : ''}
                  onClick={() => switchSource('모의고사')}
                >
                  모의고사
                </button>
                <button
                  role="tab"
                  aria-selected={source === '교과서'}
                  className={source === '교과서' ? 'on' : ''}
                  onClick={() => switchSource('교과서')}
                >
                  교과서
                </button>
              </span>

              <div className="pick" role="tablist" aria-label="지문 선택">
                {sourcePassages.map((p) => (
                  <button
                    key={p.id}
                    role="tab"
                    aria-selected={p.id === currentPassage.id}
                    className={`num ${p.id === currentPassage.id ? 'on' : ''}`}
                    onClick={() => openPassageById(p)}
                  >
                    {passageNo(p)}
                  </button>
                ))}
              </div>
            </div>

            <div className="phead">
              <div>
                <span className="label">
                  {currentPassage.source === '교과서' ? '영어Ⅱ 능률(오선영)' : '2026년 9월 고2'} ·{' '}
                  {passageNo(currentPassage)}
                </span>
                <h2>{currentPassage.title}</h2>
                <span className="sub">{currentPassage.topic}</span>
              </div>
              <div className="phead-actions">
                <button type="button" className="tool-pill" onClick={() => setModalTab('active')}>
                  어휘 목록 <span className="num">{currentRecallCards.length}</span>
                  {currentTrashedCards.length > 0 && (
                    <span className="pill-sub num"> · 휴지통 {currentTrashedCards.length}</span>
                  )}
                </button>
                <button type="button" className="tool-pill accent" onClick={() => setModalTab('test')}>
                  <span className="num">{userGrade}등급</span>
                </button>
              </div>
            </div>

            {grouping === 'paired' ? (
              <div className={`sheet ${layout} paired ${showNumbers ? '' : 'hideN'}`}>
                {currentPassage.sentences.map((sentence, idx) => {
                  const isRecallSentence = activeRecallCard?.sentenceIndex === idx
                  const isPlayingSentence = audioSentenceIndex === idx
                  const mode = !isRecallSentence
                    ? 'plain'
                    : recallStyle === 'meaning'
                      ? 'mark'
                      : revealed
                        ? 'show'
                        : 'hide'
                  return (
                    <div key={idx}>
                      {sentence.subheading && (
                        <div className="subhead-row">
                          <strong>{sentence.subheading}</strong>
                          {sentence.subheadingKo && <span>{sentence.subheadingKo}</span>}
                        </div>
                      )}
                      <div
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
                            {renderPhraseParts(sentence.en, activeRecallCard?.phrase ?? '', mode)}
                            {isRecallSentence && revealed && activeRecallCard.meaning && (
                              <span className="mtag reveal">{activeRecallCard.meaning}</span>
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
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className={`sheet ${layout} ${showNumbers ? '' : 'hideN'}`}>
                <div className="col en">
                  <div className="prose">
                    {currentPassage.sentences.map((sentence, idx) => {
                      const isRecallSentence = activeRecallCard?.sentenceIndex === idx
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
                          {sentence.subheading && <span className="subhead-inline">{sentence.subheading}</span>}
                          <span
                            data-sidx={idx}
                            className={`s ${isRecallSentence ? 'cur' : ''} ${isPlayingSentence ? 'play' : ''} ${audioPlaying ? 'clickable' : ''}`}
                            onClick={() => {
                              if (audioPlaying) speakFrom(currentPassage, idx)
                            }}
                          >
                            <span className="n num">{idx + 1}</span>
                            {renderPhraseParts(sentence.en, activeRecallCard?.phrase ?? '', mode)}
                            {isRecallSentence && revealed && activeRecallCard.meaning && (
                              <span className="mtag reveal">{activeRecallCard.meaning}</span>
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
                      const isRecallSentence = activeRecallCard?.sentenceIndex === idx
                      const isPlayingSentence = audioSentenceIndex === idx
                      return (
                        <span key={idx}>
                          {sentence.subheading && (
                            <span className="subhead-inline">
                              {sentence.subheadingKo ?? sentence.subheading}
                            </span>
                          )}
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
            <div className="prac-bar">
              <span className="tabs src-tabs" role="tablist" aria-label="출처 선택">
                <button
                  role="tab"
                  aria-selected={source === '모의고사'}
                  className={source === '모의고사' ? 'on' : ''}
                  onClick={() => switchSource('모의고사')}
                >
                  모의고사
                </button>
                <button
                  role="tab"
                  aria-selected={source === '교과서'}
                  className={source === '교과서' ? 'on' : ''}
                  onClick={() => switchSource('교과서')}
                >
                  교과서
                </button>
              </span>

              <div className="tabs" role="tablist" aria-label="유형 선택">
                <button className={practiceTab === 'arr' ? 'on' : ''} onClick={() => startPractice('arr')}>
                  무작위 배열
                </button>
                <button className={practiceTab === 'ttl' ? 'on' : ''} onClick={() => startPractice('ttl')}>
                  제목 판단
                </button>
                <button className={practiceTab === 'voc' ? 'on' : ''} onClick={() => startPractice('voc')}>
                  어휘 변형
                </button>
              </div>
            </div>

            {practiceTab !== 'ttl' && (
              <div
                className="pick sec-pick"
                role="tablist"
                aria-label={source === '교과서' ? '교과서 소제목 선택' : '모의고사 지문 선택'}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={practiceFilter === 'all'}
                  className={practiceFilter === 'all' ? 'on' : ''}
                  onClick={() => selectPracticeFilter('all')}
                >
                  전체
                </button>
                {sourceSections.map((sec, idx) => {
                  const isActive = practiceFilter === idx
                  const shortLabel = sec.label.split(':')[0].replace('-', ' · ')
                  return (
                    <button
                      key={sec.sectionId}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`num ${isActive ? 'on' : ''}`}
                      onClick={() => selectPracticeFilter(idx)}
                    >
                      {shortLabel}
                    </button>
                  )
                })}
              </div>
            )}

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
                        {arrQ.section.label} · {arrQ.picked.length}/{arrQ.answers.length}문장 · 복습 {arrangeDueCount}/{sourceSections.length}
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
                            if (nextPicked.length === arrQ.answers.length) {
                              const allOk = nextPicked.every((g, i) => g === i)
                              recordArrangeResult(arrQ.section.sectionId, allOk)
                            }
                          }}
                        >
                          <b>{idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1)}</b>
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
                          <button
                            className="next"
                            onClick={() =>
                              setArrQ(
                                buildArrQuestion(
                                  sourceSections,
                                  arrangeProgress,
                                  typeof practiceFilter === 'number'
                                    ? { fixedSectionIndex: practiceFilter }
                                    : { excludeSectionIndex: arrQ.sectionIndex },
                                ),
                              )
                            }
                          >
                            {typeof practiceFilter === 'number' ? '다시 섞어 풀기' : '다음 문제'}
                          </button>
                        </div>
                      </>
                    )}
                  </>
                )
              })()}

              {practiceTab === 'ttl' && (() => {
                const targetPassage = sourcePassages[ttlQ.passageIndex] ?? sourcePassages[0]
                return (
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
                        <span className="label num">
                          {passageNo(targetPassage)} · 복습 {titleDueCount}/{sourcePassages.length}
                        </span>
                      </div>
                    </div>
                    <p className="qexcerpt">
                      {targetPassage.sentences.map((s, idx) => (
                        <span key={idx}>
                          {s.subheading && <span className="subhead-inline">{s.subheading}</span>}
                          {s.en}{' '}
                        </span>
                      ))}
                    </p>
                    <div className="ttl-opts">
                      {ttlQ.options.map((opt, idx) => {
                        const cls =
                          ttlQ.picked === null
                            ? ''
                            : opt.correct
                              ? 'ok'
                              : ttlQ.picked === opt.key
                                ? 'no'
                                : ''
                        return (
                          <button
                            key={opt.key}
                            className={`opt ${cls}`}
                            onClick={() => answerTitleQuestion(opt)}
                          >
                            <b className="num">{idx + 1}</b>
                            <span>{titleLang === 'en' ? opt.en : opt.ko}</span>
                          </button>
                        )
                      })}
                    </div>
                    {ttlQ.picked !== null && (
                      <button
                        className="next"
                        onClick={() =>
                          setTtlQ(
                            buildTtlQuestion(sourcePassages, titleLang, titleProgress[titleLang], ttlQ.passageIndex),
                          )
                        }
                      >
                        다음 문제
                      </button>
                    )}
                  </>
                )
              })()}

              {practiceTab === 'voc' && (() => {
                const section = vocQ.section
                const slotByLocalSentence = new Map<number, { slot: VocSlot; index: number }>()
                vocQ.slots.forEach((slot, index) => {
                  slotByLocalSentence.set(slot.localSentenceIndex, { slot, index })
                })
                const wrongSlots = vocQ.slots.filter((s) => s.kind !== 'syn')
                const caughtCount = vocQ.slots.filter(
                  (s, idx) => s.kind !== 'syn' && vocQ.selected.includes(idx),
                ).length
                const falsePosCount = vocQ.slots.filter(
                  (s, idx) => s.kind === 'syn' && vocQ.selected.includes(idx),
                ).length
                const isExact = vocQ.submitted && caughtCount === wrongSlots.length && falsePosCount === 0

                return (
                  <>
                    <div className="qmeta">
                      <h2>문맥상 틀린 표현을 모두 고르세요</h2>
                      <span className="label num">
                        {section.label} · 복습 {vocabDueCount}/{sourceSections.length}
                      </span>
                    </div>

                    <p className="qexcerpt vpassage">
                      {section.sentences.map((sentence, localIdx) => {
                        const hit = slotByLocalSentence.get(localIdx)
                        if (!hit) {
                          return <span key={localIdx}>{sentence.en} </span>
                        }
                        const { slot, index } = hit
                        const pos = sentence.en.indexOf(slot.originalPhrase)
                        if (pos < 0) return <span key={localIdx}>{sentence.en} </span>
                        const before = sentence.en.slice(0, pos)
                        const after = sentence.en.slice(pos + slot.originalPhrase.length)
                        const isSelected = vocQ.selected.includes(index)
                        const isWrong = slot.kind !== 'syn'

                        let cls = 'vword'
                        if (!vocQ.submitted) {
                          if (isSelected) cls += ' sel'
                        } else if (isWrong && isSelected) {
                          cls += ' caught'
                        } else if (isWrong && !isSelected) {
                          cls += ' missed'
                        } else if (!isWrong && isSelected) {
                          cls += ' false-pos'
                        } else {
                          cls += ' syn-ok'
                        }

                        return (
                          <span key={localIdx}>
                            {before}
                            <button
                              type="button"
                              className={cls}
                              aria-pressed={isSelected}
                              disabled={vocQ.submitted}
                              onClick={() => toggleVocSlot(index)}
                            >
                              {slot.displayPhrase}
                            </button>
                            {after}{' '}
                          </span>
                        )
                      })}
                    </p>

                    {!vocQ.submitted ? (
                      <div className="vact">
                        <span className="label num">
                          변형 {vocQ.slots.length}개 중 {vocQ.selected.length}개 선택 (1~{Math.max(4, userGrade)}등급 ∪ 키워드)
                        </span>
                        <button type="button" className="next vsubmit" onClick={submitVocQuestion}>
                          {vocQ.selected.length === 0 ? '모두 맞음으로 채점' : `선택한 ${vocQ.selected.length}개 채점`}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="result">
                          {isExact
                            ? wrongSlots.length === 0
                              ? '정답! 이번 지문은 모두 맞는 유의어였어요'
                              : `완벽해요! 틀린 표현 ${wrongSlots.length}개를 모두 찾았어요`
                            : `틀린 표현 ${wrongSlots.length}개 중 ${caughtCount}개 찾음${falsePosCount > 0 ? ` · 유의어 ${falsePosCount}개 오선택` : ''}`}
                        </div>

                        <div className="vlist">
                          {vocQ.slots.map((slot, idx) => {
                            const isSelected = vocQ.selected.includes(idx)
                            const isWrong = slot.kind !== 'syn'
                            const itemOk = (isWrong && isSelected) || (!isWrong && !isSelected)
                            return (
                              <div key={idx} className={`vitem ${itemOk ? 'ok' : 'bad'}`}>
                                <span className={`vbadge ${slot.kind}`}>{TRANSFORM_LABEL[slot.kind]}</span>
                                <span className="vpair">
                                  <span className="vshown">{slot.displayPhrase}</span>
                                  <span className="varrow">→</span>
                                  <strong>{slot.originalPhrase}</strong>
                                  <span className="vmean">{slot.meaning}</span>
                                </span>
                                <span className="vmark">{itemOk ? '✓' : '✕'}</span>
                              </div>
                            )
                          })}
                        </div>

                        <div className="next-row">
                          <button
                            type="button"
                            className="next ghost"
                            onClick={() =>
                              setVocQ(
                                buildVocQuestion(sourceSections, vocabProgress, userGrade, {
                                  fixedSectionIndex: vocQ.sectionIndex,
                                }),
                              )
                            }
                          >
                            같은 {source === '교과서' ? '소제목' : '지문'} 새 변형
                          </button>
                          {practiceFilter === 'all' && (
                            <button
                              type="button"
                              className="next"
                              onClick={() =>
                                setVocQ(
                                  buildVocQuestion(sourceSections, vocabProgress, userGrade, {
                                    excludeSectionIndex: vocQ.sectionIndex,
                                  }),
                                )
                              }
                            >
                              다음 {source === '교과서' ? '소제목' : '지문'}
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </>
                )
              })()}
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
            {!recallMode && (
              <span className="subtabs" role="tablist" aria-label="추가할 체화 파이프라인">
                <button
                  type="button"
                  role="tab"
                  aria-selected={pendingTarget === 'meaning'}
                  className={pendingTarget === 'meaning' ? 'on' : ''}
                  onClick={() => setPendingTarget('meaning')}
                >
                  해석
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={pendingTarget === 'cloze'}
                  className={pendingTarget === 'cloze' ? 'on' : ''}
                  onClick={() => setPendingTarget('cloze')}
                >
                  빈칸
                </button>
              </span>
            )}
            <input
              className="sel-input"
              type="text"
              placeholder="뜻 입력 (선택)"
              value={pendingMeaning}
              onChange={(event) => setPendingMeaning(event.target.value)}
            />
            <button type="submit" className="sel-add">
              + {(recallMode ? recallStyle : pendingTarget) === 'meaning' ? '해석' : '빈칸'} 추가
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
                {currentRecallCards.length > 0 ? `${(recallCursor % currentRecallCards.length) + 1} / ${currentRecallCards.length}` : '0 / 0'}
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
                  <button className="go" onClick={() => setRevealed(true)} disabled={!activeRecallCard}>
                    정답 보기
                    <kbd>Space</kbd>
                  </button>
                  {activeRecallCard && (
                    <button
                      type="button"
                      title="현재 표현을 휴지통으로 보내기"
                      onClick={() => moveCardToTrash(activeRecallCard.cardId)}
                    >
                      삭제
                    </button>
                  )}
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
              <button className="go" onClick={toggleRecall} disabled={currentRecallCards.length === 0}>
                체화
              </button>
            </div>
          )}
        </div>
      )}

      {modalTab !== null && (
        <VocabManagerModal
          initialTab={modalTab}
          passageTitle={currentPassage.title}
          passageLabel={`${currentPassage.source} ${passageNo(currentPassage)}`}
          recallStyle={recallStyle}
          userGrade={userGrade}
          dailyNewUsed={currentDailyNewUsed}
          activeCards={currentRecallCards}
          trashedCards={currentTrashedCards}
          hiddenByGradeCount={currentHiddenByGradeCount}
          progress={recallProgress[recallStyle][currentPassage.id]}
          allPassages={allPassages}
          onClose={() => setModalTab(null)}
          onChangeGrade={updateUserGrade}
          onTrashCard={moveCardToTrash}
          onRestoreCard={restoreCardFromTrash}
          onRestoreAll={restoreAllFromTrash}
          onDeleteCustomForever={(cardId) => removeCustomForever(recallStyle, currentPassage.id, cardId)}
        />
      )}
    </div>
  )
}
