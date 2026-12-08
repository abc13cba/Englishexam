import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, Bell, Check, ChevronRight, HelpCircle, Moon, Square, Sun, Volume2, X } from 'lucide-react'
import AccountSheet from './components/AccountSheet'
import ArrangeSlots from './components/ArrangeSlots'
import AuthScreen from './components/AuthScreen'
import PassageAssistant from './components/PassageAssistant'
import PassageSparkle from './components/PassageSparkle'
import { ScreenHelp } from './components/ScreenHelp'
import ExamStrategy, { ExamStrategyReminder } from './components/ExamStrategy'
import { dismissExamStrategyToday, examStrategyDismissedToday } from './lib/examStrategy'
import { StudyGuideContext, type GuideTopic } from './lib/studyGuide'
import StudyExpression from './components/StudyExpression'
import ToastContainer, { type ToastItem, type ToastKind } from './components/Toast'
import TutorialModal, { CURRENT_TUTORIAL_VERSION } from './components/TutorialModal'
import VocabManagerModal, { type ModalTab } from './components/VocabManagerModal'
import {
  allVocabTransforms,
  titleBankMock,
  titleBankTextbook,
  type TitleOption,
  type TitleQuestion,
  type TitleStyle,
  type TransformKind,
  type TrapType,
} from './content/generated/index'
import { mock2026SepG2Passages } from './content/mock2026SepG2'
import passageAudio from './content/passageAudio.json'
import { textbookNeungyul2Passages } from './content/textbookNeungyul2'
import type { AuthUser, UiPrefs } from './lib/apiClient'
import { authStore, getActiveOwnerId } from './lib/authStore'
import { consumeQrLoginTokenFromWindow } from './lib/qrLogin'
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
  readDailyActivity,
  readDailyNewCounts,
  readPipelineCustomFocus,
  readPipelineTrash,
  readRecallProgress,
  readSeenTitleIds,
  readTitleProgress,
  readTutorialSeenVersion,
  readUiPrefs,
  readUserGrade,
  readVocabProgress,
  recordDailyActivity,
  titlePipelineOf,
  writeArrangeProgress,
  writeDailyNewCounts,
  writePipelineCustomFocus,
  writePipelineTrash,
  writeRecallProgress,
  writeSeenTitleIds,
  writeTitleProgress,
  writeTutorialSeenVersion,
  writeUiPrefs,
  writeUserGrade,
  writeVocabProgress,
  type CustomFocusUnit,
  type PracticeSection,
  type RecallCard,
  type RecallStyle,
  type TitleLang,
} from './lib/fsrsPipelines'
import type { AnkiProgress, RatingLabel, SerializedFsrsCard } from './lib/fsrsScheduler'
import {
  CRAM_STYLES, CRAM_STYLE_DESCRIPTIONS, CRAM_STYLE_LABELS, DEFAULT_CRAM_STYLE,
  DEFAULT_REVIEW_MODE, REVIEW_MODES, REVIEW_MODE_DESCRIPTIONS, REVIEW_MODE_LABELS, REVIEW_MODE_WHEN,
  type CramStyle, type ReviewMode,
} from './lib/reviewMode'
import { createSyncEngine } from './lib/syncEngine'
import { suggestMeanings } from './lib/meaningSuggestions'
import { readReviewButtonVariant, readUsageEnabled, recordUsage, writeUsageEnabled } from './lib/usage'
import { usePassageAudio, type PassageAudio } from './lib/usePassageAudio'
import type { Passage, SourceType, VocabGrade } from './types'

type Page = 'home' | 'passage' | 'practice' | 'notice'
type SheetLayout = 'lr' | 'tb'
type SheetGrouping = 'paired' | 'separate'
type PracticeTab = 'arr' | 'ttl' | 'voc'
type PracticeFilter = 'all' | number
type ReviewTiming = 'new' | 'due' | 'early'
type PracticeReason = ReviewTiming | 'fixed' | 'retry' | 'variant'
const PASSAGE_AUDIO: Partial<Record<string, PassageAudio>> = passageAudio
let qrLoginBootstrapInFlight = false

type PendingSelection = {
  sentenceIndex: number
  start: number
  phrase: string
}

type ArrQuestion = {
  reason: PracticeReason
  sectionIndex: number
  section: PracticeSection
  answers: string[]
  pool: { text: string; index: number }[]
  picked: number[]
  graded: boolean
}

type TtlOption = {
  key: string
  text: string
  isCorrect: boolean
  trapType?: TrapType
  reason: string
}

type TtlQuestion = {
  reason: ReviewTiming
  questionId: string | null
  passageIndex: number
  style: TitleStyle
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
  reason: PracticeReason
  sectionIndex: number
  section: PracticeSection
  slots: VocSlot[]
  selected: number[]
  submitted: boolean
}

const syncCallbackHolder: {
  onSnapshotApplied?: () => void
  onUnauthorized?: () => void
} = {}

const appSyncEngine = createSyncEngine({
  onSnapshotApplied: () => syncCallbackHolder.onSnapshotApplied?.(),
  onUnauthorized: () => syncCallbackHolder.onUnauthorized?.(),
})

type SweepItem = { passage: Passage; cardId: string }
type SweepSession = {
  items: SweepItem[]
  index: number
  missed: SweepItem[]
  retry: boolean
  done: boolean
}

const RATING_LABELS: RatingLabel[] = ['다시', '어려움', '보통', '쉬움']

const TRANSFORM_LABEL: Record<TransformKind, string> = {
  syn: '유의어',
  ant: '반의어',
  skew: '꼬인어',
}

const TITLE_PROMPT_BY_STYLE: Record<TitleStyle, string> = {
  title: '이 지문의 제목으로 가장 적절한 것은?',
  claim: '이 지문의 필자의 주장으로 가장 적절한 것은?',
  gist: '이 지문의 요지로 가장 적절한 것은?',
}

const TRAP_BADGE_LABEL: Record<TrapType, string> = {
  'too-narrow': '지엽적 함정',
  'too-broad': '과도한 일반화',
  'polarity-flip': '극성 반전',
  'topic-drift': '주제 이탈',
}

function todayKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function loadAllRecallProgress(
  targetOwnerId: string,
  passages: Passage[],
): Record<RecallStyle, Record<string, AnkiProgress>> {
  const meaning: Record<string, AnkiProgress> = {}
  const cloze: Record<string, AnkiProgress> = {}
  passages.forEach((p) => {
    meaning[p.id] = readRecallProgress('meaning', targetOwnerId, p.id)
    cloze[p.id] = readRecallProgress('cloze', targetOwnerId, p.id)
  })
  return { meaning, cloze }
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

function getReviewTiming(card?: SerializedFsrsCard): ReviewTiming {
  if (!card) return 'new'
  return isCardDue(card) ? 'due' : 'early'
}

const RECALL_NOTES: Record<ReviewTiming, string> = {
  new: '새 표현 · 평가하면 다음 복습 간격이 정해져요.',
  due: '복습 차례 · 전에 본 표현을 다시 떠올려 보세요.',
  early: '미리 연습 · 다시 볼 때가 되기 전에 풀고 있어요.',
}

const PRACTICE_NOTES: Record<PracticeReason, string> = {
  new: '새 지문 · 채점 결과로 다음 복습 간격을 정해요.',
  due: '복습 차례 · 전에 풀었던 지문이에요.',
  early: '미리 연습 · 다시 볼 때가 되기 전에 풀고 있어요.',
  fixed: '선택한 범위 · 이 지문으로 계속 연습해요.',
  retry: '다시 풀기 · 같은 문제를 처음부터 풀어요.',
  variant: '새 변형 · 같은 지문에서 바뀐 표현을 다시 골랐어요.',
}

function buildArrQuestion(
  sections: PracticeSection[],
  progress: AnkiProgress,
  options?: { fixedSectionIndex?: number; excludeSectionIndex?: number },
): ArrQuestion {
  const fixed = options?.fixedSectionIndex
  const isFixed = fixed !== undefined && Boolean(sections[fixed])
  const sectionIndex = isFixed ? fixed : pickNextVocabSectionIndex(sections, progress, options?.excludeSectionIndex)
  const section = sections[sectionIndex] ?? sections[0]
  const answers = section.sentences.map((s) => s.en)
  return {
    reason: isFixed ? 'fixed' : getReviewTiming(progress.cards[section.sectionId]),
    sectionIndex,
    section,
    answers,
    pool: shuffle(answers.map((text, index) => ({ text, index }))),
    picked: [],
    graded: false,
  }
}

function buildTtlQuestion(
  source: SourceType,
  passages: Passage[],
  lang: TitleLang,
  progress: AnkiProgress,
  seenTitleIds: string[],
  options?: { fixedPassageIndex?: number; excludePassageIndex?: number; excludeQuestionId?: string | null },
): TtlQuestion {
  const passageIndex = options?.fixedPassageIndex ?? pickNextTitleIndex(lang, passages, progress, options?.excludePassageIndex)
  const target = passages[passageIndex] ?? passages[0]
  const reason = getReviewTiming(progress.cards[target.id])
  const bank: TitleQuestion[] = source === '교과서' ? titleBankTextbook : titleBankMock
  const candidates = bank.filter((q) => q.passageId === target.id && q.lang === lang)

  if (candidates.length > 0) {
    const seenSet = new Set(seenTitleIds)
    const unseen = candidates.filter((q) => !seenSet.has(q.id))
    let pool = unseen.length > 0 ? unseen : candidates
    if (options?.excludeQuestionId && pool.length > 1) {
      const filtered = pool.filter((q) => q.id !== options.excludeQuestionId)
      if (filtered.length > 0) pool = filtered
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)]
    const shuffledOptions: TtlOption[] = shuffle(
      chosen.options.map((opt: TitleOption, idx: number) => ({
        key: `${chosen.id}:opt:${idx}`,
        text: opt.text,
        isCorrect: opt.isCorrect,
        trapType: opt.trapType,
        reason: opt.reason,
      })),
    )
    return {
      reason,
      questionId: chosen.id,
      passageIndex,
      style: chosen.style,
      options: shuffledOptions,
      picked: null,
    }
  }

  return {
    reason,
    questionId: null,
    passageIndex,
    style: 'title',
    options: [
      {
        key: `correct:${target.id}`,
        text: lang === 'en' ? target.title : target.topic,
        isCorrect: true,
        reason: '지문 전체의 핵심 주제를 정확히 담고 있습니다.',
      },
    ],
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
  options?: { fixedSectionIndex?: number; excludeSectionIndex?: number; regenerate?: boolean },
): VocQuestion {
  const fixed = options?.fixedSectionIndex
  const isFixed = fixed !== undefined && Boolean(sections[fixed])
  const sectionIndex = isFixed ? fixed : pickNextVocabSectionIndex(sections, progress, options?.excludeSectionIndex)
  const section = sections[sectionIndex] ?? sections[0]
  const reason = options?.regenerate ? 'variant' : isFixed ? 'fixed' : getReviewTiming(progress.cards[section.sectionId])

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
        Boolean(allVocabTransforms[`${section.passageId}:${globalIdx}:${f.phrase}`]),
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
    const entry = allVocabTransforms[slot.key]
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
    reason,
    sectionIndex,
    section,
    slots,
    selected: [],
    submitted: false,
  }
}

type ExpressionRange = { start: number; end: number; id: string; meaning: string; priority: number }

function studyExpressionRanges(passage: Passage, cards: RecallCard[]) {
  const bySentence = new Map<number, ExpressionRange[]>()
  for (const card of cards) {
    const { sentenceIndex, phrase } = card
    const start = passage.sentences[sentenceIndex].en.indexOf(phrase)
    if (start < 0) continue
    const meaning = card.meaning.trim()
    const priority = meaning ? (card.custom ? 3 : card.teacher ? 2 : 1) : 0
    const range = { start, end: start + phrase.length, id: `${card.pipeline}:${card.cardId}`, meaning, priority }
    const ranges = bySentence.get(sentenceIndex)
    if (ranges) ranges.push(range)
    else bySentence.set(sentenceIndex, [range])
  }

  for (const [sentenceIndex, ranges] of bySentence) {
    ranges.sort((a, b) => b.priority - a.priority || (b.end - b.start) - (a.end - a.start) || a.start - b.start)
    const visible: ExpressionRange[] = []
    for (const range of ranges) {
      if (!visible.some((other) => range.start < other.end && other.start < range.end)) visible.push(range)
    }
    bySentence.set(sentenceIndex, visible.sort((a, b) => a.start - b.start))
  }
  return bySentence
}

function renderStudyExpressions(sentence: string, ranges?: ExpressionRange[]) {
  if (!ranges?.length) return sentence
  return (
    <>
      {ranges.map(({ start, end, id, meaning }, idx) => (
        <Fragment key={id}>
          {sentence.slice(ranges[idx - 1]?.end ?? 0, start)}
          <StudyExpression expression={sentence.slice(start, end)} meaning={meaning} />
        </Fragment>
      ))}
      {sentence.slice(ranges[ranges.length - 1].end)}
    </>
  )
}

function renderPhraseParts(sentence: string, phrase: string, mode: 'plain' | 'mark' | 'hide' | 'show', ranges?: ExpressionRange[]) {
  if (mode === 'plain') return renderStudyExpressions(sentence, ranges)
  if (!phrase) return sentence
  const idx = sentence.indexOf(phrase)
  if (idx < 0) return sentence
  const before = sentence.slice(0, idx)
  const after = sentence.slice(idx + phrase.length)
  return (
    <>
      {before}
      {mode === 'hide' ? (
        <span className="blank cloze-mask">{phrase}</span>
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
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  )
  const [usageEnabled, setUsageEnabled] = useState(readUsageEnabled)
  const [buttonVariant] = useState(readReviewButtonVariant)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (themeColor) themeColor.content = themeColor.dataset[theme] ?? themeColor.content
  }, [theme])

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    if (usageEnabled) {
      recordUsage('theme_switch', next, buttonVariant, {
        isAdmin: authStore.getSnapshot().user?.role === 'admin',
      })
    }
    try {
      localStorage.setItem('readon-color-theme', next)
    } catch {
      // The theme still applies when storage is unavailable.
    }
  }

  // Auth & Sync subscriptions
  const auth = useSyncExternalStore(authStore.subscribe, authStore.getSnapshot)
  const ownerId = getActiveOwnerId(auth)
  const syncStatus = useSyncExternalStore(appSyncEngine.subscribe, appSyncEngine.getStatus)

  // Modal / overlay states
  const [entryChoiceMade, setEntryChoiceMade] = useState(() => readTutorialSeenVersion('local') > 0)
  const [authScreenOpen, setAuthScreenOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [guideTopic, setGuideTopic] = useState<GuideTopic | null>(null)
  const tutorialOpen = guideTopic !== null
  const [tutorialSeenVersion, setTutorialSeenVersion] = useState<number>(() => readTutorialSeenVersion(ownerId))
  const [strategyReminderDismissed, setStrategyReminderDismissed] = useState(examStrategyDismissedToday)
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const showEntryAuth = auth.mode === 'guest' && !auth.isOffline && !entryChoiceMade
  const showAuthScreen = showEntryAuth || authScreenOpen

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id)
    if (timer) {
      clearTimeout(timer)
      toastTimersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const pushToast = useCallback(
    (kind: ToastKind, message: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev.slice(-3), { id, kind, message }])
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(id)
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, 3800)
      toastTimersRef.current.set(id, timer)
    },
    [],
  )

  const reportAudioError = useCallback(() => {
    pushToast('warn', '음성을 재생하지 못했어요. 잠시 후 다시 눌러 주세요.')
  }, [pushToast])
  const { playback, play: playAudio, stop: stopAudio } = usePassageAudio(reportAudioError)

  useEffect(() => {
    const timers = toastTimersRef.current
    return () => {
      timers.forEach((t) => clearTimeout(t))
      timers.clear()
    }
  }, [])

  const scheduleSyncForOwner = useCallback(
    (targetOwnerId: string) => {
      if (auth.mode === 'authenticated' && targetOwnerId !== 'local') {
        appSyncEngine.scheduleSync(targetOwnerId)
      }
    },
    [auth.mode],
  )

  const initialPrefs = useMemo(() => readUiPrefs(ownerId), []) // eslint-disable-line react-hooks/exhaustive-deps

  const [reviewMode, setReviewMode] = useState<ReviewMode>(initialPrefs.reviewMode ?? DEFAULT_REVIEW_MODE)
  const [cramStyle, setCramStyle] = useState<CramStyle>(initialPrefs.cramStyle ?? DEFAULT_CRAM_STYLE)
  const [sweep, setSweep] = useState<SweepSession | null>(null)
  const sweeping = reviewMode === 'cram' && cramStyle === 'sweep'
  const [page, setPage] = useState<Page>('home')
  const [source, setSource] = useState<SourceType>(() =>
    initialPrefs.source === '교과서' ? '교과서' : '모의고사',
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
    const saved = initialPrefs.lastPassageId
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
    initialPrefs.layout === 'tb' ? 'tb' : 'lr',
  )
  const [grouping, setGrouping] = useState<SheetGrouping>(() =>
    initialPrefs.grouping === 'separate' ? 'separate' : 'paired',
  )
  const [showNumbers, setShowNumbers] = useState<boolean>(() => initialPrefs.showNumbers ?? true)
  const [showStudyExpressions, setShowStudyExpressions] = useState(() => initialPrefs.showStudyExpressions ?? false)

  const [sentenceListening, setSentenceListening] = useState(false)
  const audioSentenceIndex = playback?.status === 'playing' ? playback.index : -1
  const audioAsset = PASSAGE_AUDIO[currentPassage.id]
  const availableAudio = audioAsset?.cues.length === currentPassage.sentences.length + 1 ? audioAsset : undefined
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const dockRef = useRef<HTMLDivElement | null>(null)
  const passagePickerRef = useRef<HTMLDivElement>(null)
  const practicePickerRef = useRef<HTMLDivElement>(null)

  // Vocab grade (1~5등급) + Modal state (어휘 목록 / 휴지통 / 수준 테스트)
  const [userGrade, setUserGrade] = useState<VocabGrade>(() => readUserGrade(ownerId))
  const [modalTab, setModalTab] = useState<ModalTab | null>(null)

  // Recall mode (2 completely independent pipelines: meaning vs cloze)
  const [recallMode, setRecallMode] = useState(false)
  const [recallStyle, setRecallStyle] = useState<RecallStyle>(() =>
    initialPrefs.recallStyle === 'cloze' ? 'cloze' : 'meaning',
  )
  const [recallCursor, setRecallCursor] = useState(0)
  const [revealed, setRevealed] = useState(false)

  const [recallProgress, setRecallProgress] = useState<Record<RecallStyle, Record<string, AnkiProgress>>>(() =>
    loadAllRecallProgress(ownerId, allPassages),
  )

  const [customFocus, setCustomFocus] = useState<Record<RecallStyle, Record<string, CustomFocusUnit[]>>>(() => ({
    meaning: readPipelineCustomFocus('meaning', ownerId),
    cloze: readPipelineCustomFocus('cloze', ownerId),
  }))

  const [trashByStyle, setTrashByStyle] = useState<Record<RecallStyle, Record<string, string[]>>>(() => ({
    meaning: readPipelineTrash('meaning', ownerId),
    cloze: readPipelineTrash('cloze', ownerId),
  }))

  const [dailyNewByStyle, setDailyNewByStyle] = useState<Record<RecallStyle, Record<string, number>>>(() => ({
    meaning: readDailyNewCounts('meaning', ownerId),
    cloze: readDailyNewCounts('cloze', ownerId),
  }))

  // Title practice (2 completely independent FSRS pipelines: en vs ko)
  const [titleLang, setTitleLang] = useState<TitleLang>(() =>
    initialPrefs.titleLang === 'ko' ? 'ko' : 'en',
  )
  const [titleProgress, setTitleProgress] = useState<Record<TitleLang, AnkiProgress>>(() => ({
    en: readTitleProgress('en', ownerId),
    ko: readTitleProgress('ko', ownerId),
  }))
  const [seenTitleIds, setSeenTitleIds] = useState<string[]>(() => readSeenTitleIds(ownerId))

  // Vocab transformation & arrangement practice (independent FSRS pipelines)
  const [vocabProgress, setVocabProgress] = useState<AnkiProgress>(() => readVocabProgress(ownerId))
  const [arrangeProgress, setArrangeProgress] = useState<AnkiProgress>(() => readArrangeProgress(ownerId))

  const [activity, setActivity] = useState<Record<string, number>>(() => readDailyActivity(ownerId))
  const [assistantPrompt, setAssistantPrompt] = useState<{ passageId: string; selection?: { sentence: number; phrase: string } } | null>(null)

  useEffect(() => {
    if (assistantPrompt && (page !== 'passage' || recallMode || assistantPrompt.passageId !== currentPassage.id)) {
      setAssistantPrompt(null)
    }
  }, [page, recallMode, currentPassage.id, assistantPrompt])
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null)
  const meaningSuggestion = pendingSelection
    ? suggestMeanings(currentPassage, pendingSelection.sentenceIndex, pendingSelection.phrase, pendingSelection.start)
    : null
  const [pendingMeaning, setPendingMeaning] = useState('')
  useEffect(() => { setPendingMeaning('') }, [pendingSelection])
  const [pendingTarget, setPendingTarget] = useState<RecallStyle>(recallStyle)

  // Practice state ('all' = FSRS across all sections; number = locked to that specific section while still updating FSRS)
  const [practiceTab, setPracticeTab] = useState<PracticeTab>('arr')
  const [practiceFilter, setPracticeFilter] = useState<PracticeFilter>('all')
  const [arrFirstFixed, setArrFirstFixed] = useState(false)
  const [arrQ, setArrQ] = useState<ArrQuestion>(() => buildArrQuestion(sourceSections, arrangeProgress))
  const [arrSlotsExpanded, setArrSlotsExpanded] = useState(false)

  useEffect(() => {
    setArrSlotsExpanded(false)
  }, [arrQ.section.sectionId])
  const [ttlQ, setTtlQ] = useState<TtlQuestion>(() =>
    buildTtlQuestion(source, sourcePassages, titleLang, titleProgress[titleLang], seenTitleIds),
  )
  const [vocQ, setVocQ] = useState<VocQuestion>(() =>
    buildVocQuestion(sourceSections, vocabProgress, userGrade),
  )

  const persistUiPrefs = useCallback(
    (patch: Partial<UiPrefs>) => {
      const next: UiPrefs = {
        lastPassageId: patch.lastPassageId ?? activePassageId,
        source: patch.source ?? source,
        layout: patch.layout ?? layout,
        grouping: patch.grouping ?? grouping,
        showNumbers: patch.showNumbers ?? showNumbers,
        showStudyExpressions: patch.showStudyExpressions ?? showStudyExpressions,
        recallStyle: patch.recallStyle ?? recallStyle,
        titleLang: patch.titleLang ?? titleLang,
        reviewMode: patch.reviewMode ?? reviewMode,
        cramStyle: patch.cramStyle ?? cramStyle,
      }
      writeUiPrefs(next, ownerId)
      scheduleSyncForOwner(ownerId)
    },
    [activePassageId, cramStyle, grouping, layout, ownerId, recallStyle, reviewMode, scheduleSyncForOwner, showNumbers, showStudyExpressions, source, titleLang],
  )

  const updateLayout = (next: SheetLayout) => {
    setLayout(next)
    persistUiPrefs({ layout: next })
  }

  const updateGrouping = (next: SheetGrouping) => {
    setGrouping(next)
    persistUiPrefs({ grouping: next })
  }

  const toggleShowNumbers = () => {
    const next = !showNumbers
    setShowNumbers(next)
    persistUiPrefs({ showNumbers: next })
  }

  const toggleStudyExpressions = () => {
    const next = !showStudyExpressions
    setShowStudyExpressions(next)
    persistUiPrefs({ showStudyExpressions: next })
  }

  const rehydrateOwnerState = useCallback(
    (targetOwnerId: string, opts?: { rebuildPractice?: boolean }) => {
      const prefs = readUiPrefs(targetOwnerId)
      const nextSource: SourceType = prefs.source === '교과서' ? '교과서' : '모의고사'
      const nextPassages = nextSource === '교과서' ? textbookNeungyul2Passages : mock2026SepG2Passages
      const nextSections = nextPassages.flatMap((p, idx) => getPassageSections(p, idx))
      const nextActivePassageId =
        prefs.lastPassageId && allPassages.some((p) => p.id === prefs.lastPassageId)
          ? prefs.lastPassageId
          : nextPassages[0].id
      const nextLayout: SheetLayout = prefs.layout === 'tb' ? 'tb' : 'lr'
      const nextGrouping: SheetGrouping = prefs.grouping === 'separate' ? 'separate' : 'paired'
      const nextShowNumbers = prefs.showNumbers ?? true
      const nextRecallStyle: RecallStyle = prefs.recallStyle === 'cloze' ? 'cloze' : 'meaning'
      const nextTitleLang: TitleLang = prefs.titleLang === 'ko' ? 'ko' : 'en'

      const nextGrade = readUserGrade(targetOwnerId)
      const nextRecallProgress = loadAllRecallProgress(targetOwnerId, allPassages)
      const nextCustomFocus: Record<RecallStyle, Record<string, CustomFocusUnit[]>> = {
        meaning: readPipelineCustomFocus('meaning', targetOwnerId),
        cloze: readPipelineCustomFocus('cloze', targetOwnerId),
      }
      const nextTrashByStyle: Record<RecallStyle, Record<string, string[]>> = {
        meaning: readPipelineTrash('meaning', targetOwnerId),
        cloze: readPipelineTrash('cloze', targetOwnerId),
      }
      const nextDailyNewByStyle: Record<RecallStyle, Record<string, number>> = {
        meaning: readDailyNewCounts('meaning', targetOwnerId),
        cloze: readDailyNewCounts('cloze', targetOwnerId),
      }
      const nextTitleProgress: Record<TitleLang, AnkiProgress> = {
        en: readTitleProgress('en', targetOwnerId),
        ko: readTitleProgress('ko', targetOwnerId),
      }
      const nextSeenTitleIds = readSeenTitleIds(targetOwnerId)
      const nextVocabProgress = readVocabProgress(targetOwnerId)
      const nextArrangeProgress = readArrangeProgress(targetOwnerId)
      const nextActivity = readDailyActivity(targetOwnerId)
      const nextTutorialSeen = readTutorialSeenVersion(targetOwnerId)

      setSource(nextSource)
      setActivePassageId(nextActivePassageId)
      setLayout(nextLayout)
      setGrouping(nextGrouping)
      setShowNumbers(nextShowNumbers)
      setShowStudyExpressions(prefs.showStudyExpressions ?? false)
      setRecallStyle(nextRecallStyle)
      setTitleLang(nextTitleLang)
      setReviewMode(prefs.reviewMode ?? DEFAULT_REVIEW_MODE)
      setCramStyle(prefs.cramStyle ?? DEFAULT_CRAM_STYLE)
      setUserGrade(nextGrade)
      setRecallProgress(nextRecallProgress)
      setCustomFocus(nextCustomFocus)
      setTrashByStyle(nextTrashByStyle)
      setDailyNewByStyle(nextDailyNewByStyle)
      setTitleProgress(nextTitleProgress)
      setSeenTitleIds(nextSeenTitleIds)
      setVocabProgress(nextVocabProgress)
      setArrangeProgress(nextArrangeProgress)
      setActivity(nextActivity)
      setTutorialSeenVersion(nextTutorialSeen)

      if (opts?.rebuildPractice) {
        setPracticeFilter('all')
        setArrQ(buildArrQuestion(nextSections, nextArrangeProgress))
        setTtlQ(buildTtlQuestion(nextSource, nextPassages, nextTitleLang, nextTitleProgress[nextTitleLang], nextSeenTitleIds))
        setVocQ(buildVocQuestion(nextSections, nextVocabProgress, nextGrade))
      }
    },
    [allPassages],
  )

  // Bootstrap auth (or redeem one-time QR login link) & attach sync lifecycle listeners once on mount
  useEffect(() => {
    const redeemQrToken = async (token: string, fallbackToBootstrap: boolean) => {
      try {
        const user = await authStore.redeemQrLogin(token)
        setEntryChoiceMade(true)
        setAuthScreenOpen(false)
        setAccountOpen(false)
        pushToast('success', `${user.displayName}님 계정으로 로그인했어요.`)
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'QR 로그인에 실패했어요. 기존 기기에서 새 QR 코드를 만들어 주세요.'
        pushToast('warn', msg)
        if (fallbackToBootstrap) {
          void authStore.bootstrap()
        }
      }
    }

    const qrToken = consumeQrLoginTokenFromWindow()
    if (qrToken) {
      qrLoginBootstrapInFlight = true
      void redeemQrToken(qrToken, true).finally(() => {
        qrLoginBootstrapInFlight = false
      })
    } else if (!qrLoginBootstrapInFlight) {
      void authStore.bootstrap()
    }

    const onHashChange = () => {
      const nextToken = consumeQrLoginTokenFromWindow()
      if (nextToken) {
        void redeemQrToken(nextToken, false)
      }
    }
    window.addEventListener('hashchange', onHashChange)
    const detach = appSyncEngine.attachLifecycleListeners(() => getActiveOwnerId())
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      detach()
    }
  }, [pushToast])

  // Keep appSyncEngine callbacks synced with latest handlers
  useEffect(() => {
    syncCallbackHolder.onSnapshotApplied = () => {
      rehydrateOwnerState(getActiveOwnerId(), { rebuildPractice: false })
    }
    syncCallbackHolder.onUnauthorized = () => {
      authStore.handleUnauthorized()
      pushToast('warn', '세션이 만료되어 게스트 모드로 전환되었습니다.')
    }
    return () => {
      syncCallbackHolder.onSnapshotApplied = undefined
      syncCallbackHolder.onUnauthorized = undefined
    }
  }, [pushToast, rehydrateOwnerState])

  // Rehydrate whenever ownerId changes (guest <-> authenticated user)
  const prevOwnerIdRef = useRef(ownerId)
  useEffect(() => {
    if (prevOwnerIdRef.current !== ownerId) {
      prevOwnerIdRef.current = ownerId
      setSweep(null)
      setRecallMode(false)
      setRecallCursor(0)
      setRevealed(false)
      rehydrateOwnerState(ownerId, { rebuildPractice: true })
    }
  }, [ownerId, rehydrateOwnerState])

  // Run syncOnLogin once per authenticated user session, then rehydrate React state
  const syncedSessionUserIdRef = useRef<string | null>(null)
  const [syncedUserId, setSyncedUserId] = useState<string | null>(null)
  useEffect(() => {
    if (auth.mode === 'authenticated' && auth.user) {
      const uid = auth.user.id
      if (syncedSessionUserIdRef.current !== uid) {
        syncedSessionUserIdRef.current = uid
        void (async () => {
          try {
            const snap = await appSyncEngine.syncOnLogin(uid)
            if (snap && getActiveOwnerId() === uid) {
              rehydrateOwnerState(uid, { rebuildPractice: true })
            }
          } finally {
            if (getActiveOwnerId() === uid) {
              setSyncedUserId(uid)
            }
          }
        })()
      }
    } else {
      syncedSessionUserIdRef.current = null
      setSyncedUserId(null)
    }
  }, [auth.mode, auth.user, rehydrateOwnerState])

  const readyForEntryGuidance = auth.mode !== 'loading' && !showAuthScreen && !accountOpen && modalTab === null
    && (auth.mode !== 'authenticated' || !auth.user || syncedUserId === auth.user.id)

  useEffect(() => {
    if (readyForEntryGuidance && page !== 'notice' && tutorialSeenVersion < CURRENT_TUTORIAL_VERSION) {
      setGuideTopic((current) => current ?? 'intro')
    }
  }, [page, readyForEntryGuidance, tutorialSeenVersion])

  const showStrategyReminder = readyForEntryGuidance && !tutorialOpen && page !== 'notice'
    && tutorialSeenVersion >= CURRENT_TUTORIAL_VERSION && !strategyReminderDismissed

  const closeTutorial = useCallback(() => {
    setGuideTopic(null)
    if (guideTopic === 'intro' && tutorialSeenVersion < CURRENT_TUTORIAL_VERSION) {
      writeTutorialSeenVersion(CURRENT_TUTORIAL_VERSION, ownerId)
      setTutorialSeenVersion(CURRENT_TUTORIAL_VERSION)
      scheduleSyncForOwner(ownerId)
    }
  }, [guideTopic, ownerId, scheduleSyncForOwner, tutorialSeenVersion])

  const handleAuthenticated = useCallback(
    (result: { user: AuthUser; isRegister?: boolean; isFirstAdmin?: boolean }) => {
      setEntryChoiceMade(true)
      setAuthScreenOpen(false)
      if (result.isFirstAdmin) {
        pushToast('success', '관리자 계정이 생성되었습니다.')
      } else if (result.isRegister) {
        pushToast('success', `${result.user.displayName}님, 가입이 완료되었습니다.`)
      } else {
        pushToast('success', `${result.user.displayName}님, 환영합니다.`)
      }
    },
    [pushToast],
  )

  const handleSyncNow = useCallback(async () => {
    if (auth.mode !== 'authenticated') return
    const result = await appSyncEngine.flushSync(ownerId)
    if (result) {
      rehydrateOwnerState(ownerId, { rebuildPractice: false })
      pushToast('success', '클라우드 동기화가 완료되었습니다.')
    } else {
      pushToast('warn', '오프라인이거나 동기화에 실패했습니다. 연결 후 자동으로 다시 시도합니다.')
    }
  }, [auth.mode, ownerId, pushToast, rehydrateOwnerState])

  const handleLogout = useCallback(async () => {
    if (auth.mode === 'authenticated' && syncStatus.pending) {
      try {
        await appSyncEngine.flushSync(ownerId)
      } catch {
        // Best-effort flush before logout.
      }
    }
    appSyncEngine.dispose()
    await authStore.logout()
    setAccountOpen(false)
    pushToast('info', '로그아웃되었습니다.')
  }, [auth.mode, ownerId, pushToast, syncStatus.pending])

  const today = todayKey()
  const currentDailyNewUsed = dailyNewByStyle[recallStyle][today] ?? 0
  const currentCustomUnits = customFocus[recallStyle][currentPassage.id]
  const currentTrashIds = trashByStyle[recallStyle][currentPassage.id]

  const currentAllRecallCards = useMemo(
    () => buildAllPassageRecallCards(recallStyle, currentPassage, currentCustomUnits),
    [recallStyle, currentPassage, currentCustomUnits],
  )
  const currentRecallCards = useMemo(
    () => buildRecallCards(recallStyle, currentPassage, currentCustomUnits, userGrade, currentTrashIds),
    [recallStyle, currentPassage, currentCustomUnits, userGrade, currentTrashIds],
  )
  const readingRanges = useMemo(
    () => showStudyExpressions && !recallMode ? studyExpressionRanges(currentPassage, currentRecallCards) : null,
    [showStudyExpressions, recallMode, currentPassage, currentRecallCards],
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

  useEffect(() => {
    stopAudio()
  }, [currentPassage.id, stopAudio])

  const changeSource = useCallback((nextSource: SourceType) => {
    const nextPassages = nextSource === '교과서' ? textbookNeungyul2Passages : mock2026SepG2Passages
    const nextSections = nextPassages.flatMap((p, idx) => getPassageSections(p, idx))
    setSource(nextSource)
    setPracticeFilter('all')
    setArrQ(buildArrQuestion(nextSections, arrangeProgress))
    setTtlQ(buildTtlQuestion(nextSource, nextPassages, titleLang, titleProgress[titleLang], seenTitleIds))
    setVocQ(buildVocQuestion(nextSections, vocabProgress, userGrade))
    return nextPassages
  }, [arrangeProgress, seenTitleIds, titleLang, titleProgress, userGrade, vocabProgress])

  const switchSource = (nextSource: SourceType) => {
    if (nextSource === source) return
    setSweep(null)
    stopAudio()
    clearSelection()
    setRecallMode(false)
    setRecallCursor(0)
    setRevealed(false)

    const nextPassages = changeSource(nextSource)
    let nextActiveId = activePassageId
    if (!nextPassages.some((p) => p.id === activePassageId)) {
      nextActiveId = nextPassages[0].id
      setActivePassageId(nextActiveId)
    }
    persistUiPrefs({ source: nextSource, lastPassageId: nextActiveId })
  }

  const updateUserGrade = (nextGrade: VocabGrade) => {
    setUserGrade(nextGrade)
    if (sweep) {
      setSweep(null)
      setRecallMode(false)
    }
    writeUserGrade(nextGrade, ownerId)
    scheduleSyncForOwner(ownerId)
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
      const range = sel.getRangeAt(0)
      const body = aEl.querySelector('.sentence-text')
      if (!body?.contains(range.startContainer) || !body.contains(range.endContainer)) return
      const raw = range.toString()
      const phrase = raw.replace(/^[\s.,!?;:"'()]+|[\s.,!?;:"'()]+$/g, '')
      const sentence = currentPassage.sentences[sidx]
      if (!sentence || !/[a-z]/i.test(phrase)) return
      const prefix = document.createRange()
      prefix.selectNodeContents(body)
      prefix.setEnd(range.startContainer, range.startOffset)
      const offset = prefix.toString().length + raw.indexOf(phrase)
      const start = sentence.en.startsWith(phrase, offset) ? offset : sentence.en.indexOf(phrase)
      if (start < 0) return
      setPendingTarget(recallStyle)
      setPendingSelection((prev) =>
        prev && prev.sentenceIndex === sidx && prev.start === start && prev.phrase === phrase
          ? prev
          : { sentenceIndex: sidx, phrase, start },
      )
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [page, currentPassage, recallStyle])

  const addCustomFocus = () => {
    if (!pendingSelection) return
    const targetStyle = recallMode ? recallStyle : pendingTarget
    const existingCustomUnits = customFocus[targetStyle][currentPassage.id] ?? []
    const existingTrashIds = trashByStyle[targetStyle][currentPassage.id] ?? []
    const trashSet = new Set(existingTrashIds)
    const normalizedPhrase = pendingSelection.phrase.toLowerCase()
    const trimmedMeaning = pendingMeaning.trim()

    const activeCards = buildRecallCards(
      targetStyle,
      currentPassage,
      existingCustomUnits,
      userGrade,
      existingTrashIds,
    )
    const activeMatch = activeCards.find(
      (item) =>
        item.sentenceIndex === pendingSelection.sentenceIndex &&
        item.phrase.toLowerCase() === normalizedPhrase,
    )
    if (activeMatch) {
      if (activeMatch.custom && trimmedMeaning !== activeMatch.meaning && (trimmedMeaning.length > 0 || targetStyle === 'cloze')) {
        const nextList = existingCustomUnits.map((u) =>
          u.id === activeMatch.cardId ? { ...u, meaning: trimmedMeaning } : u,
        )
        const nextStyleMap = { ...customFocus[targetStyle], [currentPassage.id]: nextList }
        writePipelineCustomFocus(targetStyle, nextStyleMap, ownerId)
        scheduleSyncForOwner(ownerId)
        setCustomFocus((prev) => ({ ...prev, [targetStyle]: nextStyleMap }))
        pushToast('success', '표현 뜻을 수정했어요.')
      } else {
        pushToast('info', '이미 학습 목록에 있는 표현이에요.')
      }
      clearSelection()
      return
    }

    // If a built-in card with the exact same phrase is in trash and no custom meaning was entered, restore it.
    if (trimmedMeaning.length === 0) {
      const allCards = buildAllPassageRecallCards(targetStyle, currentPassage, existingCustomUnits)
      const trashedBuiltin = allCards.find(
        (item) =>
          !item.custom &&
          trashSet.has(item.cardId) &&
          item.sentenceIndex === pendingSelection.sentenceIndex &&
          item.phrase.toLowerCase() === normalizedPhrase,
      )
      if (trashedBuiltin) {
        const nextTrashMap = {
          ...trashByStyle[targetStyle],
          [currentPassage.id]: existingTrashIds.filter((id) => id !== trashedBuiltin.cardId),
        }
        writePipelineTrash(targetStyle, nextTrashMap, ownerId)
        scheduleSyncForOwner(ownerId)
        setTrashByStyle((prev) => ({ ...prev, [targetStyle]: nextTrashMap }))
        pushToast('success', '휴지통에서 표현을 복원했어요.')
        clearSelection()
        return
      }
    }

    // Drop any previously trashed custom units for the same phrase so the new entry replaces them cleanly.
    const cleanedCustomUnits = existingCustomUnits.filter(
      (u) =>
        !(
          trashSet.has(u.id) &&
          u.sentenceIndex === pendingSelection.sentenceIndex &&
          u.phrase.toLowerCase() === normalizedPhrase
        ),
    )
    const unit: CustomFocusUnit = {
      id: `custom:${targetStyle}:${currentPassage.id}:${pendingSelection.sentenceIndex}:${Date.now()}`,
      sentenceIndex: pendingSelection.sentenceIndex,
      phrase: pendingSelection.phrase,
      meaning: trimmedMeaning,
    }
    const nextStyleMap = {
      ...customFocus[targetStyle],
      [currentPassage.id]: [...cleanedCustomUnits, unit],
    }
    writePipelineCustomFocus(targetStyle, nextStyleMap, ownerId)
    scheduleSyncForOwner(ownerId)
    setCustomFocus((prev) => ({ ...prev, [targetStyle]: nextStyleMap }))
    pushToast('success', '표현을 추가했어요.')
    clearSelection()
  }

  const removeCustomForever = (style: RecallStyle, passageId: string, unitId: string) => {
    const nextList = (customFocus[style][passageId] ?? []).filter((u) => u.id !== unitId)
    const nextStyleMap = { ...customFocus[style], [passageId]: nextList }
    writePipelineCustomFocus(style, nextStyleMap, ownerId)
    setCustomFocus((prev) => ({ ...prev, [style]: nextStyleMap }))

    // Also remove from trash if present
    const nextTrash = (trashByStyle[style][passageId] ?? []).filter((id) => id !== unitId)
    const nextTrashMap = { ...trashByStyle[style], [passageId]: nextTrash }
    writePipelineTrash(style, nextTrashMap, ownerId)
    setTrashByStyle((prev) => ({ ...prev, [style]: nextTrashMap }))
    scheduleSyncForOwner(ownerId)
  }

  const moveCardToTrash = useCallback(
    (cardId: string) => {
      const prevIds = trashByStyle[recallStyle][currentPassage.id] ?? []
      if (prevIds.includes(cardId)) return
      const nextMap = { ...trashByStyle[recallStyle], [currentPassage.id]: [...prevIds, cardId] }
      writePipelineTrash(recallStyle, nextMap, ownerId)
      scheduleSyncForOwner(ownerId)
      setTrashByStyle((prev) => ({ ...prev, [recallStyle]: nextMap }))
      setRevealed(false)
    },
    [currentPassage.id, ownerId, recallStyle, scheduleSyncForOwner, trashByStyle],
  )

  const restoreCardFromTrash = (cardId: string) => {
    const prevIds = trashByStyle[recallStyle][currentPassage.id] ?? []
    const nextMap = { ...trashByStyle[recallStyle], [currentPassage.id]: prevIds.filter((id) => id !== cardId) }
    writePipelineTrash(recallStyle, nextMap, ownerId)
    scheduleSyncForOwner(ownerId)
    setTrashByStyle((prev) => ({ ...prev, [recallStyle]: nextMap }))
  }

  const restoreAllFromTrash = () => {
    const nextMap = { ...trashByStyle[recallStyle], [currentPassage.id]: [] }
    writePipelineTrash(recallStyle, nextMap, ownerId)
    scheduleSyncForOwner(ownerId)
    setTrashByStyle((prev) => ({ ...prev, [recallStyle]: nextMap }))
  }

  const openPassageById = useCallback((
    passage: Passage,
    review?: { style: RecallStyle; cursor: number },
    session: SweepSession | null = null,
  ) => {
    setSweep(session)
    stopAudio()
    clearSelection()
    if (passage.source !== source) {
      changeSource(passage.source)
    }
    setActivePassageId(passage.id)
    persistUiPrefs({ source: passage.source, lastPassageId: passage.id, recallStyle: review?.style })
    setPage('passage')
    if (review) setRecallStyle(review.style)
    setRecallMode(Boolean(review))
    setRecallCursor(review?.cursor ?? 0)
    setRevealed(false)
    if (!session) window.scrollTo(0, 0)
  }, [changeSource, clearSelection, persistUiPrefs, source, stopAudio])

  const navigate = (nextPage: Page) => {
    if (nextPage === 'notice') setStrategyReminderDismissed(true)
    setSweep(null)
    stopAudio()
    clearSelection()
    setPage(nextPage)
    setRecallMode(false)
    setRevealed(false)
    window.scrollTo(0, 0)
  }

  const toggleAudio = () => {
    if (playback) {
      stopAudio()
      return
    }
    if (!availableAudio) return
    setSentenceListening(false)
    void playAudio(availableAudio)
  }

  const toggleSentenceListening = () => {
    stopAudio()
    clearSelection()
    setSentenceListening((active) => !active)
  }

  const canListenBySentence = Boolean(availableAudio) && sentenceListening && !recallMode

  const sentencePlaybackControls = (index: number, text: string, hasGlossTargets: boolean) => {
    if (!canListenBySentence || !availableAudio) return { interaction: undefined, shortcut: null }
    const active = playback?.mode === 'sentence' && playback.index === index
    const listen = () => {
      if (active) stopAudio()
      else void playAudio(availableAudio, index)
    }
    const label = `${index + 1}번 문장 듣기. ${text}`
    const onClick = () => {
      const selection = window.getSelection()
      if (!selection || selection.isCollapsed) listen()
    }
    if (hasGlossTargets) {
      return {
        interaction: { onClick },
        shortcut: (
          <button
            type="button"
            className="sentence-audio-shortcut"
            aria-label={label}
            aria-pressed={active}
            onClick={(event) => {
              event.stopPropagation()
              listen()
            }}
          />
        ),
      }
    }
    return {
      interaction: {
        role: 'button',
        tabIndex: 0,
        'aria-label': label,
        'aria-pressed': active,
        onClick,
        onKeyDown: (event: ReactKeyboardEvent<HTMLSpanElement>) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          if (!event.repeat) listen()
        },
      },
      shortcut: null,
    }
  }

  const openSweepItem = useCallback((session: SweepSession, style: RecallStyle) => {
    const item = session.items[session.index]
    const cards = buildRecallCards(
      style, item.passage, customFocus[style][item.passage.id] ?? [], userGrade,
      trashByStyle[style][item.passage.id] ?? [],
    )
    const cursor = Math.max(0, cards.findIndex((card) => card.cardId === item.cardId))
    openPassageById(item.passage, { style, cursor }, session)
  }, [customFocus, openPassageById, trashByStyle, userGrade])

  const startSweep = (style: RecallStyle, from?: Passage) => {
    const start = from ? Math.max(0, sourcePassages.indexOf(from)) : 0
    const ordered = [...sourcePassages.slice(start), ...sourcePassages.slice(0, start)]
    const now = new Date()
    const items = ordered.flatMap((passage) => {
      const cards = buildRecallCards(
        style, passage, customFocus[style][passage.id] ?? [], userGrade,
        trashByStyle[style][passage.id] ?? [],
      )
      const progress = recallProgress[style][passage.id]
      return getPassageSections(passage, 0).flatMap((section) => {
        const end = section.startIndex + section.sentences.length
        const sectionCards = cards.filter((card) => card.sentenceIndex >= section.startIndex && card.sentenceIndex < end)
        const cursor = pickNextDueRecallIndex(sectionCards, progress, 0, now)
        const card = sectionCards[cursor]
        return card ? [{ passage, cardId: card.cardId }] : []
      })
    })
    if (!items.length) {
      pushToast('info', '이 범위에는 복습할 표현이 없어요.')
      return
    }
    openSweepItem({ items, index: 0, missed: [], retry: false, done: false }, style)
  }

  const toggleRecall = () => {
    if (!recallMode && sweeping) {
      startSweep(recallStyle, currentPassage)
      return
    }
    setSweep(null)
    stopAudio()
    setRecallMode((prev) => {
      const next = !prev
      if (next) {
        setRecallCursor(
          reviewMode === 'cram' ? 0 : pickNextDueRecallIndex(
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
    if (sweep) {
      startSweep(style, currentPassage)
      return
    }
    setRecallStyle(style)
    persistUiPrefs({ recallStyle: style })
    const cards = buildRecallCards(
      style,
      currentPassage,
      customFocus[style][currentPassage.id] ?? [],
      userGrade,
      trashByStyle[style][currentPassage.id] ?? [],
    )
    const used = dailyNewByStyle[style][today] ?? 0
    setRecallCursor(reviewMode === 'cram' ? 0 : pickNextDueRecallIndex(cards, recallProgress[style][currentPassage.id], used))
    setRevealed(false)
  }

  const activeRecallCard =
    recallMode && currentRecallCards.length > 0
      ? currentRecallCards[recallCursor % currentRecallCards.length]
      : null
  const cramRoundRef = useRef<{ remaining: string[]; retry: string[] } | null>(null)
  useEffect(() => {
    cramRoundRef.current = null
  }, [ownerId, currentPassage.id, currentRecallCards, recallStyle, recallMode, reviewMode])
  const recallTiming = activeRecallCard
    ? getReviewTiming(recallProgress[recallStyle][currentPassage.id]?.cards[activeRecallCard.cardId])
    : null

  const activeSentenceIdx = recallMode
    ? (activeRecallCard?.sentenceIndex ?? -1)
    : audioSentenceIndex
  const playingPassage = playback?.mode === 'passage'

  useEffect(() => {
    if (page !== 'passage' || activeSentenceIdx < 0 || (!recallMode && !playingPassage)) return
    const row = sheetRef.current?.querySelector<HTMLElement>(
      `[data-active-sidx="${activeSentenceIdx}"]`,
    )
    if (!row) return
    const target = !recallMode ? (row.querySelector<HTMLElement>('.pair-cell.en') ?? row) : row
    if (!recallMode) {
      const bounds = target.getBoundingClientRect()
      const visibleBottom = dockRef.current?.getBoundingClientRect().top ?? window.innerHeight
      if (bounds.top >= 8 && bounds.bottom <= visibleBottom - 8) return
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'center',
    })
  }, [page, activeSentenceIdx, currentPassage.id, grouping, layout, playingPassage, recallMode])

  const rateRecall = useCallback(
    (rating: RatingLabel) => {
      if (!activeRecallCard) return
      const now = new Date()
      const nextInOrder = (recallCursor + 1) % currentRecallCards.length
      if (reviewMode === 'cram') {
        if (sweep && !sweep.done) {
          const missed = !sweep.retry && (rating === '다시' || rating === '어려움')
            ? [...sweep.missed, { passage: currentPassage, cardId: activeRecallCard.cardId }]
            : sweep.missed
          const index = sweep.index + 1
          if (index < sweep.items.length) {
            openSweepItem({ ...sweep, missed, index }, recallStyle)
          } else {
            setSweep({ ...sweep, missed, done: true })
            setRecallMode(false)
            setRevealed(false)
          }
          setActivity(recordDailyActivity(1, ownerId, now))
          scheduleSyncForOwner(ownerId)
          return
        }
        const cardId = activeRecallCard.cardId
        const round = cramRoundRef.current ?? {
          remaining: currentRecallCards.filter((card) => card.cardId !== cardId).map((card) => card.cardId),
          retry: [],
        }
        if (rating === '다시' || rating === '어려움') round.retry.push(cardId)
        if (round.remaining.length === 0) {
          round.remaining = round.retry
          round.retry = []
        }
        const nextId = round.remaining.shift()
        const nextIndex = currentRecallCards.findIndex((card) => card.cardId === nextId)
        cramRoundRef.current = nextId ? round : null
        setRecallCursor(nextIndex === -1 ? nextInOrder : nextIndex)
        setRevealed(false)
        setActivity(recordDailyActivity(1, ownerId, now))
        scheduleSyncForOwner(ownerId)
        return
      }
      const prev =
        recallProgress[recallStyle][currentPassage.id] ??
        readRecallProgress(recallStyle, ownerId, currentPassage.id)
      const wasNew = !prev.cards[activeRecallCard.cardId]
      const nextCard = ratePipelineCard(activeRecallCard.pipeline, prev.cards[activeRecallCard.cardId], rating, now, reviewMode)
      const nextProgress: AnkiProgress = {
        ...prev,
        updatedAt: now.toISOString(),
        cards: { ...prev.cards, [activeRecallCard.cardId]: nextCard },
      }
      writeRecallProgress(recallStyle, ownerId, currentPassage.id, nextProgress)
      setRecallProgress((map) => ({
        ...map,
        [recallStyle]: { ...map[recallStyle], [currentPassage.id]: nextProgress },
      }))

      let nextDailyUsed = currentDailyNewUsed
      if (wasNew) {
        const dKey = todayKey(now)
        nextDailyUsed = (dailyNewByStyle[recallStyle][dKey] ?? 0) + 1
        const nextDailyMap = { ...dailyNewByStyle[recallStyle], [dKey]: nextDailyUsed }
        writeDailyNewCounts(recallStyle, nextDailyMap, ownerId)
        setDailyNewByStyle((map) => ({ ...map, [recallStyle]: nextDailyMap }))
      }

      setActivity(recordDailyActivity(1, ownerId, now))
      scheduleSyncForOwner(ownerId)
      const nextDue = pickNextDueRecallIndex(currentRecallCards, nextProgress, nextDailyUsed, now, nextInOrder)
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
      currentPassage,
      currentRecallCards,
      dailyNewByStyle,
      openSweepItem,
      ownerId,
      recallCursor,
      recallProgress,
      recallStyle,
      reviewMode,
      scheduleSyncForOwner,
      sweep,
    ],
  )

  useEffect(() => {
    if (page !== 'passage' || !recallMode || modalTab !== null || tutorialOpen || accountOpen || authScreenOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.code === 'Space') {
        if (event.target instanceof HTMLElement && event.target.closest('button, summary, [role="button"]')) return
        event.preventDefault()
        setRevealed(true)
      } else if (event.code === 'Escape') {
        setSweep(null)
        setRecallMode(false)
        setRevealed(false)
      } else if (revealed && ['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault()
        rateRecall(RATING_LABELS[Number(event.key) - 1])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [page, recallMode, revealed, rateRecall, modalTab, tutorialOpen, accountOpen, authScreenOpen])

  // Title/Claim/Gist practice independent FSRS handlers
  const updateTitleLang = (nextLang: TitleLang) => {
    if (nextLang === titleLang) return
    setTitleLang(nextLang)
    persistUiPrefs({ titleLang: nextLang })
    setTtlQ(buildTtlQuestion(source, sourcePassages, nextLang, titleProgress[nextLang], seenTitleIds))
  }

  const answerTitleQuestion = (opt: TtlOption) => {
    if (ttlQ.picked !== null) return
    const targetPassage = sourcePassages[ttlQ.passageIndex] ?? sourcePassages[0]
    const now = new Date()
    if (reviewMode !== 'cram') {
      const prev = titleProgress[titleLang]
      const pipeline = titlePipelineOf(titleLang)
      const nextCard = ratePipelineCard(pipeline, prev.cards[targetPassage.id], opt.isCorrect ? '보통' : '다시', now, reviewMode)
      const nextProgress: AnkiProgress = {
        ...prev,
        updatedAt: now.toISOString(),
        cards: { ...prev.cards, [targetPassage.id]: nextCard },
      }
      writeTitleProgress(titleLang, ownerId, nextProgress)
      setTitleProgress((map) => ({ ...map, [titleLang]: nextProgress }))

      if (ttlQ.questionId && !seenTitleIds.includes(ttlQ.questionId)) {
        const nextSeen = [...seenTitleIds, ttlQ.questionId]
        writeSeenTitleIds(nextSeen, ownerId)
        setSeenTitleIds(nextSeen)
      }
    }
    setTtlQ((prevQ) => ({ ...prevQ, picked: opt.key }))
    setActivity(recordDailyActivity(1, ownerId, now))
    scheduleSyncForOwner(ownerId)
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
    if (reviewMode !== 'cram') {
      const nextCard = ratePipelineCard(
        'vocab-transform',
        vocabProgress.cards[vocQ.section.sectionId],
        isExact ? '보통' : '다시',
        now,
        reviewMode,
      )
      const nextProgress: AnkiProgress = {
        ...vocabProgress,
        updatedAt: now.toISOString(),
        cards: { ...vocabProgress.cards, [vocQ.section.sectionId]: nextCard },
      }
      writeVocabProgress(ownerId, nextProgress)
      setVocabProgress(nextProgress)
    }
    setVocQ((prev) => ({ ...prev, submitted: true }))
    setActivity(recordDailyActivity(1, ownerId, now))
    scheduleSyncForOwner(ownerId)
  }

  // Home derived metrics across all passages (respecting userGrade & trash & daily new cap)
  const stats = useMemo(() => {
    let reviewDue = 0
    const newPool = { meaning: 0, cloze: 0 }
    const newRemaining = {
      meaning: Math.max(0, DAILY_NEW_CAP - (dailyNewByStyle.meaning[today] ?? 0)),
      cloze: Math.max(0, DAILY_NEW_CAP - (dailyNewByStyle.cloze[today] ?? 0)),
    }
    const reviewTargets: { passage: Passage; style: RecallStyle; cursor: number; isNew: boolean }[] = []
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
          newPool.meaning += 1
        }
      })

      cCards.forEach((item) => {
        const card = cProg?.cards[item.cardId]
        if (card) {
          reviewed += 1
          if (!isCardDue(card)) clozeMastered += 1
          else reviewDue += 1
        } else {
          newPool.cloze += 1
        }
      })

      for (const style of ['meaning', 'cloze'] as const) {
        const cards = style === 'meaning' ? mCards : cCards
        const progress = style === 'meaning' ? mProg : cProg
        const cursor = pickNextDueRecallIndex(cards, progress, dailyNewByStyle[style][today] ?? 0)
        const item = cards[cursor]
        if (!item) continue
        const state = progress?.cards[item.cardId]
        if (state ? isCardDue(state) : newRemaining[style] > 0) {
          reviewTargets.push({ passage: p, style, cursor, isNew: !state })
        }
      }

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

    const totalDue = reviewDue + Math.min(newPool.meaning, newRemaining.meaning) + Math.min(newPool.cloze, newRemaining.cloze)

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

    return { totalDue, donePassages, inProgressPassages, perPassageById, days, streak, reviewTargets }
  }, [allPassages, recallProgress, customFocus, trashByStyle, userGrade, dailyNewByStyle, today, activity])

  const reviewTarget = stats.reviewTargets.find((target) => !target.isNew && target.passage.id === lastOpenedPassage.id)
    ?? stats.reviewTargets.find((target) => !target.isNew)
    ?? stats.reviewTargets.find((target) => target.passage.id === lastOpenedPassage.id && target.style === recallStyle)
    ?? stats.reviewTargets.find((target) => target.passage.id === lastOpenedPassage.id)
    ?? stats.reviewTargets[0]

  const canStartReview = Boolean(reviewTarget) || reviewMode === 'cram'
  useEffect(() => {
    if (usageEnabled && page === 'home' && auth.mode !== 'loading' && !showAuthScreen && canStartReview) {
      recordUsage('home_view', theme, buttonVariant, { isAdmin: auth.user?.role === 'admin' })
    }
  }, [usageEnabled, page, auth.mode, auth.user?.role, showAuthScreen, canStartReview, theme, buttonVariant])

  const startHomeReview = () => {
    if (usageEnabled) {
      recordUsage('review_start', theme, buttonVariant, { isAdmin: auth.user?.role === 'admin' })
    }
    if (sweeping) {
      startSweep(recallStyle)
    } else if (reviewMode === 'cram') {
      openPassageById(lastOpenedPassage, { style: recallStyle, cursor: 0 })
    } else if (reviewTarget) {
      openPassageById(reviewTarget.passage, reviewTarget)
    }
  }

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
    if (reviewMode !== 'cram') {
      const nextCard = ratePipelineCard(
        'arrange',
        arrangeProgress.cards[sectionId],
        allCorrect ? '보통' : '다시',
        now,
        reviewMode,
      )
      const nextProgress: AnkiProgress = {
        ...arrangeProgress,
        updatedAt: now.toISOString(),
        cards: { ...arrangeProgress.cards, [sectionId]: nextCard },
      }
      writeArrangeProgress(ownerId, nextProgress)
      setArrangeProgress(nextProgress)
    }
    setActivity(recordDailyActivity(1, ownerId, now))
    scheduleSyncForOwner(ownerId)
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
    if (tab === 'ttl') {
      setTtlQ(buildTtlQuestion(source, sourcePassages, titleLang, titleProgress[titleLang], seenTitleIds))
    }
    if (tab === 'voc') setVocQ(buildVocQuestion(sourceSections, vocabProgress, userGrade, { fixedSectionIndex: fixed }))
    window.scrollTo(0, 0)
  }

  useLayoutEffect(() => {
    const picker = page === 'passage' ? passagePickerRef.current : practicePickerRef.current
    const selected = picker?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!picker || !selected) return

    const track = picker.getBoundingClientRect()
    const tab = selected.getBoundingClientRect()
    if (tab.left < track.left || tab.width > track.width) {
      picker.scrollBy({ left: tab.left - track.left, behavior: 'instant' })
    } else if (tab.right > track.right) {
      picker.scrollBy({ left: tab.right - track.right, behavior: 'instant' })
    }
  }, [page, source, currentPassage.id, practiceTab, practiceFilter])

  const jumpToPractice = (id: string) => {
    const target = document.getElementById(id)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start' })
  }

  const returnToQuestion = () => {
    requestAnimationFrame(() => jumpToPractice('practice-question'))
  }

  function openExamStrategy() {
    closeTutorial()
    setModalTab(null)
    setAccountOpen(false)
    setAuthScreenOpen(false)
    navigate('notice')
  }

  return (
    <StudyGuideContext.Provider value={setGuideTopic}>
    <div className="app">
      <header className="top" inert={auth.mode === 'loading' || showAuthScreen}>
        <button className="logo" onClick={() => navigate('home')}>
          <i aria-hidden="true" />
          read:on
        </button>
        <nav className="nav" aria-label="주요 메뉴">
          <button className={page === 'home' ? 'on' : ''} aria-current={page === 'home' ? 'page' : undefined} onClick={() => navigate('home')}>
            홈
          </button>
          <button className={page === 'passage' ? 'on' : ''} aria-current={page === 'passage' ? 'page' : undefined} onClick={() => navigate('passage')}>
            지문
          </button>
          <button className={page === 'practice' ? 'on' : ''} aria-current={page === 'practice' ? 'page' : undefined} onClick={() => navigate('practice')}>
            유형연습
          </button>
        </nav>
        <div className="top-actions">
          <div className="top-tools" role="group" aria-label="빠른 도구">
            <button
              type="button"
              className="top-icon-btn theme-toggle"
              aria-label="다크 모드"
              aria-pressed={theme === 'dark'}
              title={theme === 'dark' ? '밝은 모드로 전환' : '다크 모드로 전환'}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun size={17} strokeWidth={1.8} aria-hidden="true" /> : <Moon size={17} strokeWidth={1.8} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="top-icon-btn"
              aria-label="튜토리얼 보기"
              title="튜토리얼 보기"
              onClick={() => setGuideTopic('intro')}
            >
              <HelpCircle size={17} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="top-icon-btn top-notice-btn"
              aria-label="알림"
              aria-current={page === 'notice' ? 'page' : undefined}
              title="알림"
              onClick={() => navigate('notice')}
            >
              <Bell size={17} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            className="top-acct-btn"
            aria-label={auth.mode === 'authenticated' ? '계정 및 동기화 설정' : '로그인 또는 계정 설정'}
            onClick={() => (auth.mode === 'authenticated' ? setAccountOpen(true) : setAuthScreenOpen(true))}
          >
            {auth.mode === 'authenticated' ? (
              <>
                <span className={`sync-dot ${syncStatus.kind}`} aria-hidden="true" />
                <span className="top-acct-label only-d">{auth.user?.displayName ?? '계정'}</span>
                <span className="only-m">계정</span>
              </>
            ) : '로그인'}
          </button>
        </div>
      </header>

      <main className={`main main-${page}`} inert={auth.mode === 'loading' || showAuthScreen}>
        {page === 'notice' && <ExamStrategy onRead={() => navigate('passage')} onPractice={() => navigate('practice')} />}
        {page === 'home' && (
          <>
            <section className="home-head" aria-labelledby="home-review-heading">
              <div>
                <h1 id="home-review-heading">
                  {reviewMode === 'cram' ? '시험 직전 복습' : <>오늘 공부할 표현 <span className="num">{stats.totalDue}</span>개</>}
                </h1>
                {reviewMode === 'cram' ? (
                  <p className="sub">{sweeping ? `${source} 전체를 한 바퀴 돌아요.` : `${lastOpenedPassage.source} ${passageNo(lastOpenedPassage)}부터 복습해요.`}</p>
                ) : reviewTarget ? (
                  <p className="sub">
                    {reviewTarget.isNew ? '새 표현은 ' : ''}{reviewTarget.passage.source} {passageNo(reviewTarget.passage)} {reviewTarget.style === 'meaning' ? '해석' : '빈칸'}부터 {reviewTarget.isNew ? '시작해요.' : '복습해요.'}
                  </p>
                ) : <p className="sub">오늘 분량을 마쳤어요. 지문을 골라 더 연습할 수 있어요.</p>}
              </div>
            </section>

            <section className="review-settings" aria-labelledby="review-mode-heading">
              <h2 id="review-mode-heading">복습 방식 선택</h2>
              <div className="review-mode-primary" role="group" aria-label="복습 방식 선택">
                {REVIEW_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={reviewMode === mode}
                    aria-label={REVIEW_MODE_LABELS[mode]}
                    aria-describedby={'review-mode-hint-' + mode}
                    onClick={() => {
                      if (mode === reviewMode) return
                      setReviewMode(mode)
                      persistUiPrefs({ reviewMode: mode })
                    }}
                  >
                    <span className="review-mode-name">{REVIEW_MODE_LABELS[mode]}</span>
                    <span className="review-mode-hint" id={'review-mode-hint-' + mode}>{REVIEW_MODE_WHEN[mode]}</span>
                    {reviewMode === mode && <Check className="review-mode-check" size={14} aria-hidden="true" />}
                  </button>
                ))}
              </div>
              {reviewMode === 'cram' && (
                <div className="cram-settings">
                  <div className="review-mode-options" role="group" aria-label="시험 직전 복습 방식">
                    {CRAM_STYLES.map((style) => (
                      <button key={style} type="button" aria-pressed={cramStyle === style} onClick={() => {
                        setCramStyle(style)
                        persistUiPrefs({ cramStyle: style })
                      }}>
                        {CRAM_STYLE_LABELS[style]}
                      </button>
                    ))}
                  </div>
                  {sweeping && (
                    <div className="review-mode-options" role="group" aria-label="훑을 범위">
                      {(['모의고사', '교과서'] as const).map((scope) => (
                        <button key={scope} type="button" aria-pressed={source === scope} onClick={() => switchSource(scope)}>
                          {scope}
                        </button>
                      ))}
                    </div>
                  )}
                  <p>{CRAM_STYLE_DESCRIPTIONS[cramStyle]}</p>
                </div>
              )}
              <div className="review-settings-foot">
                <p>{REVIEW_MODE_DESCRIPTIONS[reviewMode]}</p>
                <div className="home-actions">
                  {canStartReview && (
                    <button
                      type="button"
                      className="cta home-review"
                      data-variant={usageEnabled ? buttonVariant : 'solid'}
                      onClick={startHomeReview}
                    >
                      복습 시작 <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  )}
                  <button type="button" className="grade-cta" onClick={() => setModalTab('test')}>
                    어휘 수준 <span className="num">{userGrade}등급</span>
                  </button>
                </div>
              </div>
            </section>

            <div className="bento">
              <section className="tile t-read">
                <span className="label">
                  {lastOpenedPassage.source} {passageNo(lastOpenedPassage)}
                </span>
                <div className="read-heading">
                  <h2 lang="en">{lastOpenedPassage.title}</h2>
                  <p className="t-read-topic">{lastOpenedPassage.topic}</p>
                </div>
                <div className="bar" aria-hidden="true">
                  <b style={{ width: `${lastPercent}%` }} />
                </div>
                <div className="read-foot">
                  <button className="cta" onClick={() => openPassageById(lastOpenedPassage)}>
                    이어 읽기 <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <span className="read-counts label num">
                    <span>해석 {lastStat.meaningMastered}/{lastStat.meaningTotal}</span>
                    <span>빈칸 {lastStat.clozeMastered}/{lastStat.clozeTotal}</span>
                  </span>
                </div>
              </section>

              <section className="tile t-prac">
                <h2 className="home-section-title">유형연습</h2>
                <div>
                  <button className="row" onClick={() => startPractice('arr')}>
                    <span>무작위 배열</span>
                    <span>지문·소제목의 문장 순서 맞추기</span>
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                  <button className="row" onClick={() => startPractice('ttl')}>
                    <span>제목·주장</span>
                    <span>글의 제목이나 주장 고르기</span>
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                  <button className="row" onClick={() => startPractice('voc')}>
                    <span>어휘 변형</span>
                    <span>문맥에 어울리지 않는 표현 찾기</span>
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </div>
              </section>

              <section className="tile t-streak">
                <div className="streak-head">
                  <h2 className="home-section-title">학습 기록</h2>
                  <p className="label num">{stats.streak}일 연속</p>
                </div>
                <div className="heat" aria-hidden="true">
                  {stats.days.map((level, idx) => (
                    <i key={idx} className={`l${level}`} />
                  ))}
                </div>
                <p className="label activity-caption">최근 28일간 {stats.days.filter(Boolean).length}일 공부했어요.</p>
              </section>

              <section className="tile t-scope">
                <div className="scope-head">
                  <h2 className="home-section-title">시험 범위</h2>
                  <span className="label num">
                    {stats.donePassages}개 완료, {stats.inProgressPassages}개 진행 중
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
            <ScreenHelp topic="home" />
            <label className="usage-choice">
              <input
                type="checkbox"
                checked={usageEnabled}
                onChange={(event) => {
                  setUsageEnabled(event.target.checked)
                  writeUsageEnabled(event.target.checked)
                }}
              />
              익명 이용 통계 보내기
            </label>
          </>
        )}

        {page === 'passage' && (
          <>
            <div className={`src-row${source === '교과서' ? ' is-textbook' : ''}`}>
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

              <div className="pick" ref={passagePickerRef} role="tablist" aria-label="지문 선택">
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
                <h2 lang="en">{currentPassage.title}</h2>
                <span className="sub">{currentPassage.topic}</span>
                <span className="label">
                  {currentPassage.source === '교과서' ? '영어Ⅱ 능률(오선영)' : '2026년 9월 고2 모의고사'}{' '}
                  {passageNo(currentPassage)}
                </span>
              </div>
              <div className="phead-actions">
                <button type="button" className="tool-pill" onClick={() => setModalTab('active')}>
                  어휘 목록 <span className="num">{currentRecallCards.length}</span>
                  {currentTrashedCards.length > 0 && (
                    <span className="pill-sub num"> · 휴지통 {currentTrashedCards.length}</span>
                  )}
                </button>
                {!recallMode && (
                  <button
                    type="button"
                    className="tool-pill"
                    aria-pressed={showStudyExpressions}
                    title="체화 표현에 밑줄을 긋고, 누르면 한글 뜻을 보여줍니다"
                    onClick={toggleStudyExpressions}
                  >
                    표현 표시
                  </button>
                )}
                {!recallMode && (
                  <button
                    type="button"
                    className="tool-pill"
                    aria-pressed={canListenBySentence}
                    title="영어 문장을 누르면 그 문장만 재생합니다"
                    disabled={!availableAudio}
                    onClick={toggleSentenceListening}
                  >
                    문장 듣기
                  </button>
                )}
                <button type="button" className="tool-pill accent" onClick={() => setModalTab('test')}>
                  <span className="num">{userGrade}등급</span>
                </button>
              </div>
            </div>

            <ScreenHelp topic={recallMode ? 'recall' : 'passage'} />

            {grouping === 'paired' ? (
              <div ref={sheetRef} className={`sheet ${layout} paired ${showNumbers ? '' : 'hideN'}`}>
                {currentPassage.sentences.map((sentence, idx) => {
                  const isRecallSentence = activeRecallCard?.sentenceIndex === idx
                  const isPlayingSentence = audioSentenceIndex === idx
                  const ranges = readingRanges?.get(idx)
                  const controls = sentencePlaybackControls(idx, sentence.en, Boolean(ranges?.some((range) => range.meaning)))
                  const mode = !isRecallSentence
                    ? 'plain'
                    : recallStyle === 'meaning'
                      ? 'mark'
                      : revealed
                        ? 'show'
                        : 'hide'
                  return (
                    <Fragment key={idx}>
                      {sentence.subheading && (
                        <div className="subhead-row">
                          <strong>{sentence.subheading}</strong>
                          {sentence.subheadingKo && <span>{sentence.subheadingKo}</span>}
                        </div>
                      )}
                      <div
                        data-active-sidx={idx}
                        className={`pair-row ${isRecallSentence ? 'cur' : ''} ${isPlayingSentence ? 'play' : ''}`}
                      >
                        <div lang="en" className="pair-cell en">
                          <span
                            className={`s${canListenBySentence ? ' sentence-listen-target' : ''}`}
                            data-sidx={idx}
                            {...controls.interaction}
                          >
                            <span className="n num">{idx + 1}</span>
                            {controls.shortcut}
                            <span className="sentence-text">{renderPhraseParts(sentence.en, activeRecallCard?.phrase ?? '', mode, ranges)}</span>
                            {isRecallSentence && activeRecallCard.meaning && (
                              <span
                                className={`mtag ${revealed ? 'reveal' : 'is-hidden'}`}
                                aria-hidden={!revealed}
                              >
                                {activeRecallCard.meaning}
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="pair-cell ko">
                          <span className="s">
                            <span className="n num">{idx + 1}</span>
                            <span className={isRecallSentence ? (revealed ? 'reveal' : 'blank') : ''}>
                              {sentence.ko}
                            </span>
                          </span>
                        </div>
                      </div>
                    </Fragment>
                  )
                })}
              </div>
            ) : (
              <div ref={sheetRef} className={`sheet ${layout} ${showNumbers ? '' : 'hideN'}`}>
                <div className="col en" lang="en">
                  <div className="prose">
                    {currentPassage.sentences.map((sentence, idx) => {
                      const isRecallSentence = activeRecallCard?.sentenceIndex === idx
                      const isPlayingSentence = audioSentenceIndex === idx
                      const ranges = readingRanges?.get(idx)
                      const controls = sentencePlaybackControls(idx, sentence.en, Boolean(ranges?.some((range) => range.meaning)))
                      const mode = !isRecallSentence
                        ? 'plain'
                        : recallStyle === 'meaning'
                          ? 'mark'
                          : revealed
                            ? 'show'
                            : 'hide'
                      return (
                        <Fragment key={idx}>
                          {sentence.subheading && <span className="subhead-inline">{sentence.subheading}</span>}
                          <span
                            data-sidx={idx}
                            data-active-sidx={idx}
                            className={`s ${isRecallSentence ? 'cur' : ''} ${isPlayingSentence ? 'play' : ''}${canListenBySentence ? ' sentence-listen-target' : ''}`}
                            {...controls.interaction}
                          >
                            <span className="n num">{idx + 1}</span>
                            {controls.shortcut}
                            <span className="sentence-text">{renderPhraseParts(sentence.en, activeRecallCard?.phrase ?? '', mode, ranges)}</span>
                            {isRecallSentence && activeRecallCard.meaning && (
                              <span
                                className={`mtag ${revealed ? 'reveal' : 'is-hidden'}`}
                                aria-hidden={!revealed}
                              >
                                {activeRecallCard.meaning}
                              </span>
                            )}
                          </span>{' '}
                        </Fragment>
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
                        <Fragment key={idx}>
                          {sentence.subheading && (
                            <span className="subhead-inline">
                              {sentence.subheadingKo ?? sentence.subheading}
                            </span>
                          )}
                          <span
                            className={`s ${isRecallSentence ? 'cur' : ''} ${isPlayingSentence ? 'play' : ''}`}
                          >
                            <span className="n num">{idx + 1}</span>
                            <span className={isRecallSentence ? (revealed ? 'reveal' : 'blank') : ''}>
                              {sentence.ko}
                            </span>
                          </span>{' '}
                        </Fragment>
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

              <div className="tabs practice-types" role="tablist" aria-label="유형 선택">
                <button className={practiceTab === 'arr' ? 'on' : ''} aria-current={practiceTab === 'arr' ? 'true' : undefined} onClick={() => startPractice('arr')}>
                  무작위 배열
                </button>
                <button className={practiceTab === 'ttl' ? 'on' : ''} aria-current={practiceTab === 'ttl' ? 'true' : undefined} onClick={() => startPractice('ttl')}>
                  제목·주장
                </button>
                <button className={practiceTab === 'voc' ? 'on' : ''} aria-current={practiceTab === 'voc' ? 'true' : undefined} onClick={() => startPractice('voc')}>
                  어휘 변형
                </button>
              </div>
            </div>

            {practiceTab !== 'ttl' && (
              <div
                className="pick sec-pick"
                ref={practicePickerRef}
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

            <ScreenHelp topic={practiceTab} />

            <div className="card practice-card">
              {practiceTab === 'arr' && (() => {
                const done = arrQ.graded
                const fixed = arrFirstFixed && arrQ.answers.length > 1 ? 1 : 0
                const picked = fixed ? [0, ...arrQ.picked] : arrQ.picked
                const available = arrQ.answers.length - fixed
                const allPlaced = arrQ.picked.length === available
                const correctCount = arrQ.picked.filter((answer, i) => answer === i + fixed).length
                const ok = done && correctCount === available
                const useCompactTray = !done && arrQ.answers.length > 6
                const hiddenPlacedCount =
                  useCompactTray && !arrSlotsExpanded && arrQ.picked.length > 3
                    ? arrQ.picked.length - 3
                    : 0
                const visibleStartIdx = hiddenPlacedCount + fixed
                return (
                  <>
                    <div className="qmeta practice-anchor" id="practice-question" tabIndex={-1}>
                      <h2>문장을 순서대로 놓으세요</h2>
                      <span className="label num">
                        {arrQ.section.label}{practiceFilter === 'all' && ` · 풀 차례인 지문 ${arrangeDueCount}개`}
                      </span>
                      <p className="practice-review-note">{reviewMode === 'cram' ? '시험 직전 · 이번 채점으로 복습 날짜가 바뀌지 않아요.' : PRACTICE_NOTES[arrQ.reason]}</p>
                      {!done && arrQ.answers.length > 1 && (
                        <button
                          type="button"
                          className="mitem-btn arr-first-toggle"
                          aria-pressed={Boolean(fixed)}
                          disabled={arrQ.picked.length > 0}
                          onClick={() => setArrFirstFixed(!fixed)}
                        >
                          첫 문장 고정
                        </button>
                      )}
                      {done ? (
                        <span className="label num">{arrQ.picked.length}/{available}문장 배치</span>
                      ) : (
                        <div className="arr-tray-bar">
                          <span className="label num" aria-live="polite">
                            {arrQ.picked.length}/{available}문장 배치
                          </span>
                          <div className="arr-tray-actions">
                            {useCompactTray && arrQ.picked.length > 3 && (
                              <button
                                type="button"
                                className="mitem-btn"
                                onClick={() => setArrSlotsExpanded((prev) => !prev)}
                              >
                                {arrSlotsExpanded ? '최근 3개만' : '전체 보기'}
                              </button>
                            )}
                            <button
                              type="button"
                              className="mitem-btn"
                              disabled={arrQ.picked.length === 0}
                              onClick={() =>
                                setArrQ((prev) => ({
                                  ...prev,
                                  picked: prev.picked.slice(0, -1),
                                }))
                              }
                            >
                              마지막 취소
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    {done && (
                      <div className="result practice-anchor" id="practice-result" tabIndex={-1}>
                        {ok
                          ? `배치한 ${available}문장 모두 맞아요`
                          : `배치한 ${available}문장 중 ${correctCount}문장의 위치를 맞혔어요. 아래에서 순서를 확인해 보세요.`}
                      </div>
                    )}
                    {hiddenPlacedCount > 0 && (
                      <button
                        type="button"
                        className="arr-collapsed-pill num"
                        onClick={() => setArrSlotsExpanded(true)}
                      >
                        이전 {hiddenPlacedCount}문장 배치됨 · 펼쳐서 확인
                      </button>
                    )}
                    {!done && arrQ.picked.length > 1 && (
                      <p className="arr-hint">오른쪽 손잡이를 길게 눌러 문장을 옮기세요</p>
                    )}
                    {fixed === 1 && (
                      <div className="slot arr-first-fixed">
                        <b className="num">1</b>
                        <span><strong>첫 문장</strong> {arrQ.answers[0]}</span>
                      </div>
                    )}
                    <ArrangeSlots
                      key={arrQ.section.sectionId}
                      answers={arrQ.answers}
                      picked={picked}
                      start={visibleStartIdx}
                      graded={done}
                      onRemove={(position) =>
                        setArrQ((prev) => ({
                          ...prev,
                          picked: prev.picked.filter((_, idx) => idx !== position - fixed),
                        }))
                      }
                      onMove={(from, to) =>
                        setArrQ((prev) => {
                          const picked = [...prev.picked]
                          const [sentence] = picked.splice(from - fixed, 1)
                          picked.splice(to - fixed, 0, sentence)
                          return { ...prev, picked }
                        })
                      }
                    />
                    {!done && !allPlaced && (
                      <div className="slot slot-next">
                        <b className="num">{picked.length + 1}</b>
                        <span>아래에서 {picked.length ? '다음' : '첫'} 문장을 고르세요</span>
                      </div>
                    )}
                    <div className={`opt-list arr-pool practice-anchor${done ? ' is-graded' : ''}`} id="practice-choices" tabIndex={-1}>
                      {!done && !allPlaced && <h3 className="practice-section-heading">고를 문장</h3>}
                      {arrQ.pool.filter((item) => item.index >= fixed).map((item, idx) => (
                        <button
                          key={item.index}
                          className={`opt ${arrQ.picked.includes(item.index) ? 'used' : ''}`}
                          onClick={() => {
                            setArrQ((prev) => {
                              if (prev.graded || prev.picked.includes(item.index)) return prev
                              return { ...prev, picked: [...prev.picked, item.index] }
                            })
                          }}
                        >
                          <b>{idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1)}</b>
                          <span>{item.text}</span>
                        </button>
                      ))}
                    </div>
                    {done && (
                      <>
                        <div className="next-row">
                          {!ok && (
                            <button
                              className="next ghost"
                              onClick={() => {
                                setArrSlotsExpanded(false)
                                setArrQ((prev) => ({ ...prev, reason: 'retry', picked: [], graded: false }))
                                returnToQuestion()
                              }}
                            >
                              다시 풀기
                            </button>
                          )}
                          <button
                            className="next"
                            onClick={() => {
                              setArrQ(
                                buildArrQuestion(
                                  sourceSections,
                                  arrangeProgress,
                                  typeof practiceFilter === 'number'
                                    ? { fixedSectionIndex: practiceFilter }
                                    : reviewMode === 'cram'
                                      ? { fixedSectionIndex: (arrQ.sectionIndex + 1) % sourceSections.length }
                                      : { excludeSectionIndex: arrQ.sectionIndex },
                                ),
                              )
                              returnToQuestion()
                            }}
                          >
                            {typeof practiceFilter === 'number' ? '다시 섞어 풀기' : '다음 문제'}
                          </button>
                        </div>
                      </>
                    )}
                    {!done && (
                      <div className="practice-actions">
                        <button type="button" className="practice-shortcut" onClick={() => jumpToPractice('practice-question')}>
                          <ArrowUp size={16} aria-hidden="true" /> 배치 순서
                        </button>
                        {allPlaced ? (
                          <button type="button" className="next vsubmit" onClick={() => {
                            setArrQ({ ...arrQ, graded: true })
                            recordArrangeResult(arrQ.section.sectionId, correctCount === available)
                            requestAnimationFrame(() => jumpToPractice('practice-result'))
                          }}>
                            채점하기
                          </button>
                        ) : (
                          <button type="button" className="practice-shortcut" onClick={() => jumpToPractice('practice-choices')}>
                            남은 문장 <ArrowDown size={16} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )
              })()}

              {practiceTab === 'ttl' && (() => {
                const targetPassage = sourcePassages[ttlQ.passageIndex] ?? sourcePassages[0]
                return (
                  <>
                    <div className="qmeta practice-anchor" id="practice-question" tabIndex={-1}>
                      <h2>
                        <span className="label question-type">제목·주장</span>
                        {TITLE_PROMPT_BY_STYLE[ttlQ.style]}
                      </h2>
                      <div className="qmeta-right">
                        <span className="subtabs" role="tablist" aria-label="제목·주장 언어">
                          <button
                            role="tab"
                            aria-label="영어 제목·주장"
                            aria-selected={titleLang === 'en'}
                            className={titleLang === 'en' ? 'on' : ''}
                            onClick={() => updateTitleLang('en')}
                          >
                            영어
                          </button>
                          <button
                            role="tab"
                            aria-label="한글 제목·주장"
                            aria-selected={titleLang === 'ko'}
                            className={titleLang === 'ko' ? 'on' : ''}
                            onClick={() => updateTitleLang('ko')}
                          >
                            한국어
                          </button>
                        </span>
                        <span className="label num">
                          {passageNo(targetPassage)} · 풀 차례인 지문 {titleDueCount}개
                        </span>
                      </div>
                      <p className="practice-review-note">{reviewMode === 'cram' ? '시험 직전 · 이번 채점으로 복습 날짜가 바뀌지 않아요.' : PRACTICE_NOTES[ttlQ.reason]}</p>
                    </div>
                    <p className="qexcerpt" lang="en">
                      {targetPassage.sentences.map((s, idx) => (
                        <span key={idx}>
                          {s.subheading && <span className="subhead-inline">{s.subheading}</span>}
                          {s.en}{' '}
                        </span>
                      ))}
                    </p>
                    <div className="ttl-opts practice-anchor" id="practice-choices" tabIndex={-1}>
                      <h3 className="practice-section-heading">선택지</h3>
                      {ttlQ.options.map((opt, idx) => {
                        const cls =
                          ttlQ.picked === null
                            ? ''
                            : opt.isCorrect
                              ? 'ok'
                              : ttlQ.picked === opt.key
                                ? 'no'
                                : ''
                        return (
                          <button
                            key={opt.key}
                            className={`opt ${cls}`}
                            lang={titleLang}
                            onClick={() => answerTitleQuestion(opt)}
                          >
                            <b className="num">{idx + 1}</b>
                            <span>{opt.text}</span>
                          </button>
                        )
                      })}
                    </div>
                    {ttlQ.picked !== null && (
                      <>
                        <div className="ttl-explain" aria-label="선택지별 해설">
                          <div className="ttl-explain-head">선택지별 해설</div>
                          {ttlQ.options.map((opt, idx) => {
                            const isPicked = ttlQ.picked === opt.key
                            const badgeLabel = opt.isCorrect
                              ? '정답'
                              : opt.trapType
                                ? TRAP_BADGE_LABEL[opt.trapType]
                                : '오답'
                            const badgeCls = opt.isCorrect ? 'correct' : opt.trapType ?? 'topic-drift'
                            return (
                              <div
                                key={opt.key}
                                className={`ttl-explain-item ${opt.isCorrect ? 'ok' : ''} ${isPicked ? 'picked' : ''}`}
                              >
                                <div className="ttl-explain-top">
                                  <span className="ttl-explain-num num">{idx + 1}</span>
                                  <span className={`trap-badge ${badgeCls}`}>{badgeLabel}</span>
                                  {isPicked && <span className="ttl-picked-tag">내 선택</span>}
                                </div>
                                <p className="ttl-explain-reason">{opt.reason}</p>
                              </div>
                            )
                          })}
                        </div>
                        <button
                          className="next"
                          onClick={() => {
                            setTtlQ(
                              buildTtlQuestion(source, sourcePassages, titleLang, titleProgress[titleLang], seenTitleIds, {
                                fixedPassageIndex: reviewMode === 'cram'
                                  ? (ttlQ.passageIndex + 1) % sourcePassages.length
                                  : undefined,
                                excludePassageIndex: ttlQ.passageIndex,
                                excludeQuestionId: ttlQ.questionId,
                              }),
                            )
                            returnToQuestion()
                          }}
                        >
                          다음 문제
                        </button>
                      </>
                    )}
                    <div className="practice-actions">
                      <button type="button" className="practice-shortcut" onClick={() => jumpToPractice('practice-question')}>
                        <ArrowUp size={16} aria-hidden="true" /> 지문으로
                      </button>
                      <button type="button" className="practice-shortcut" onClick={() => jumpToPractice('practice-choices')}>
                        선택지로 <ArrowDown size={16} aria-hidden="true" />
                      </button>
                    </div>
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
                    <div className="qmeta practice-anchor" id="practice-question" tabIndex={-1}>
                      <h2>문맥상 틀린 표현을 모두 고르세요</h2>
                      <span className="label num">
                        {section.label}{practiceFilter === 'all' && ` · 풀 차례인 지문 ${vocabDueCount}개`}
                      </span>
                      <p className="practice-review-note">{reviewMode === 'cram' ? '시험 직전 · 이번 채점으로 복습 날짜가 바뀌지 않아요.' : PRACTICE_NOTES[vocQ.reason]}</p>
                    </div>

                    <p className="qexcerpt vpassage" lang="en">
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
                      <div className="practice-actions vact">
                        <span className="label num" aria-live="polite">
                          {vocQ.selected.length}개 선택
                        </span>
                        <button type="button" className="next vsubmit" onClick={() => {
                          submitVocQuestion()
                          requestAnimationFrame(() => jumpToPractice('practice-result'))
                        }}>
                          {vocQ.selected.length === 0 ? '모두 맞음으로 채점' : '선택한 표현 채점'}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="result practice-anchor" id="practice-result" tabIndex={-1}>
                          {isExact
                            ? wrongSlots.length === 0
                              ? '정답입니다. 이번 지문은 모두 맞는 유의어였어요'
                              : `틀린 표현 ${wrongSlots.length}개를 모두 찾았어요`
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
                                  <span className="varrow" aria-hidden="true">→</span>
                                  <strong>{slot.originalPhrase}</strong>
                                  <span className="vmean">{slot.meaning}</span>
                                </span>
                                <span className="vmark">
                                  {itemOk ? (
                                    <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                                  ) : (
                                    <X size={15} strokeWidth={2.2} aria-hidden="true" />
                                  )}
                                </span>
                              </div>
                            )
                          })}
                        </div>

                        <div className="next-row">
                          <button
                            type="button"
                            className="next ghost"
                            onClick={() => {
                              setVocQ(
                                buildVocQuestion(sourceSections, vocabProgress, userGrade, {
                                  fixedSectionIndex: vocQ.sectionIndex,
                                  regenerate: true,
                                }),
                              )
                              returnToQuestion()
                            }}
                          >
                            같은 {source === '교과서' ? '소제목' : '지문'} 새 변형
                          </button>
                          {practiceFilter === 'all' && (
                            <button
                              type="button"
                              className="next"
                              onClick={() => {
                                setVocQ(
                                  buildVocQuestion(sourceSections, vocabProgress, userGrade, {
                                    fixedSectionIndex: reviewMode === 'cram'
                                      ? (vocQ.sectionIndex + 1) % sourceSections.length
                                      : undefined,
                                    excludeSectionIndex: vocQ.sectionIndex,
                                  }),
                                )
                                returnToQuestion()
                              }}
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
            {meaningSuggestion && (
              <div className="meaning-suggestions" role="group" aria-label="뜻 추천">
                <span>{meaningSuggestion.label}</span>
                {meaningSuggestion.context && (
                  <span className="meaning-context" lang="ko">{meaningSuggestion.context}</span>
                )}
                {meaningSuggestion.meanings.map((meaning) => (
                  <button key={meaning} type="button" onClick={() => {
                    setPendingMeaning(meaning)
                    if (usageEnabled) {
                      recordUsage('meaning_use', theme, buttonVariant, { isAdmin: auth.user?.role === 'admin' })
                    }
                  }}>
                    {meaning}
                  </button>
                ))}
              </div>
            )}
            {!recallMode && (
              <button type="button" className="tool-pill passage-ai-selection" aria-haspopup="dialog" onClick={() => {
                stopAudio()
                setAssistantPrompt({
                  passageId: currentPassage.id,
                  selection: { sentence: pendingSelection.sentenceIndex + 1, phrase: pendingSelection.phrase.slice(0, 120) },
                })
                clearSelection()
              }}>
                <PassageSparkle size={14} /> 이 표현 질문
              </button>
            )}
            <button type="submit" className="sel-add">
              + {(recallMode ? recallStyle : pendingTarget) === 'meaning' ? '해석' : '빈칸'} 추가
            </button>
            <button type="button" className="sel-close" aria-label="취소" onClick={clearSelection}>
              <X size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </form>
        </div>
      )}

      {page === 'passage' && (
        <div className={recallMode || sweep?.done ? 'dockwrap recall-dockwrap' : 'dockwrap'} ref={dockRef}>
          {sweep?.done && !pendingSelection && (
            <div className="recall-review-note sweep-result">
              <span role="status">{sweep.retry ? '헷갈린 표현 확인 완료' : `범위 훑기 완료 · ${sweep.items.length}곳 확인`}</span>
              {sweep.missed.length > 0 && (
                <button type="button" onClick={() => openSweepItem(
                  { items: sweep.missed, index: 0, missed: [], retry: true, done: false }, recallStyle,
                )}>헷갈린 표현 {sweep.missed.length}개 다시</button>
              )}
              <button type="button" aria-label="복습 결과 닫기" onClick={() => setSweep(null)}>
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          )}
          {recallTiming && !pendingSelection && (
            <p className="recall-review-note" role="status">{sweep ? (
              `${sweep.retry ? '헷갈린 표현 다시 보기' : '범위 훑기 · 표현 1개씩'} · ${sweep.index + 1} / ${sweep.items.length}`
            ) : reviewMode === 'cram' ? '시험 직전 · 한 바퀴 뒤 헷갈린 표현을 다시 봐요.' : RECALL_NOTES[recallTiming]}</p>
          )}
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
              {!sweep && (
                <span className={`msg num ${revealed ? 'only-d' : ''}`} title="현재 표현의 목록 위치">
                  {currentRecallCards.length > 0 ? `${(recallCursor % currentRecallCards.length) + 1} / ${currentRecallCards.length}` : '0 / 0'}
                </span>
              )}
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
                  {activeRecallCard && !sweep && (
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
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="dock reader-dock">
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
                title={layout === 'lr' ? '현재 좌우 보기 · 상하 보기로 전환' : '현재 상하 보기 · 좌우 보기로 전환'}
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
                title={grouping === 'paired' ? '현재 문장별 · 지문 전체로 전환' : '현재 지문 전체 · 문장별로 전환'}
                onClick={() => updateGrouping(grouping === 'paired' ? 'separate' : 'paired')}
              >
                {grouping === 'paired' ? '문장별' : '전체'}
              </button>
              <button className={showNumbers ? 'on' : ''} aria-pressed={showNumbers} onClick={toggleShowNumbers}>
                번호
              </button>
              <span className="sep" />
              <button
                type="button"
                className={`audio-button${playback ? ' on' : ''}`}
                aria-label={playback?.status === 'loading' ? '음성 불러오기 취소' : playback ? '음성 정지' : '전체 듣기'}
                disabled={!availableAudio && !playback}
                onClick={toggleAudio}
              >
                {playback ? (
                  <>
                    <Square size={12} fill="currentColor" aria-hidden="true" /> <span>{playback.status === 'loading' ? '취소' : '정지'}</span>
                  </>
                ) : (
                  <>
                    <Volume2 size={15} strokeWidth={1.8} aria-hidden="true" /> <span>전체 듣기</span>
                  </>
                )}
              </button>
              <button
                type="button"
                className="passage-ai-launch"
                aria-label="AI 질문"
                title="AI 질문"
                aria-haspopup="dialog"
                onClick={() => {
                  stopAudio()
                  clearSelection()
                  setAssistantPrompt({ passageId: currentPassage.id })
                }}
              >
                <PassageSparkle />
              </button>
              <button className="go" onClick={toggleRecall} disabled={!sweeping && currentRecallCards.length === 0}>
                체화
              </button>
            </div>
          )}
        </div>
      )}

      {page === 'passage' && !recallMode && (
        <PassageAssistant
          key={`${ownerId}:${currentPassage.id}`}
          open={assistantPrompt?.passageId === currentPassage.id}
          passageId={currentPassage.id}
          authenticated={auth.mode === 'authenticated'}
          selection={assistantPrompt?.selection}
          onClose={() => setAssistantPrompt(null)}
          onLogin={() => {
            setAssistantPrompt(null)
            setAuthScreenOpen(true)
          }}
          onEvidence={(sentence) => {
            setAssistantPrompt(null)
            requestAnimationFrame(() => {
              const target = sheetRef.current?.querySelector<HTMLElement>(`[data-sidx="${sentence - 1}"] .sentence-text`)
              if (!target) return
              target.tabIndex = -1
              target.focus({ preventScroll: true })
              target.scrollIntoView({ block: 'center' })
            })
          }}
        />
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

      {showAuthScreen && (
        <AuthScreen
          auth={auth}
          onClose={showEntryAuth ? undefined : () => setAuthScreenOpen(false)}
          onAuthenticated={handleAuthenticated}
          onContinueAsGuest={() => {
            authStore.enterGuestMode()
            setEntryChoiceMade(true)
            setAuthScreenOpen(false)
          }}
        />
      )}

      {accountOpen && (
        <AccountSheet
          auth={auth}
          syncStatus={syncStatus}
          onClose={() => setAccountOpen(false)}
          onSyncNow={handleSyncNow}
          onLogout={handleLogout}
          onOpenAuth={() => {
            setAccountOpen(false)
            setAuthScreenOpen(true)
          }}
          onOpenTutorial={() => {
            setAccountOpen(false)
            setGuideTopic('intro')
          }}
          onNotify={pushToast}
        />
      )}

      {guideTopic && (
        <TutorialModal key={guideTopic} initialTopic={guideTopic} onComplete={closeTutorial} onSkip={closeTutorial}
          onOpenStrategy={openExamStrategy} />
      )}
      {showStrategyReminder && (
        <ExamStrategyReminder onOpen={openExamStrategy} onDismiss={() => setStrategyReminderDismissed(true)}
          onDismissToday={() => {
            dismissExamStrategyToday()
            setStrategyReminderDismissed(true)
          }} />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
    </StudyGuideContext.Provider>
  )
}
