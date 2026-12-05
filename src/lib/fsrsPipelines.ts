import { createEmptyCard, fsrs, Rating, type Card, type CardInput, type FSRS } from 'ts-fsrs'
import type { FocusUnit, Passage, PassageSentence, VocabGrade } from '../types'
import type { AnkiProgress, RatingLabel, SerializedFsrsCard } from './fsrsScheduler'

export type RecallStyle = 'meaning' | 'cloze'
export type TitleLang = 'en' | 'ko'

export type PipelineId =
  | 'recall-meaning'
  | 'recall-cloze'
  | 'title-en'
  | 'title-ko'
  | 'vocab-transform'
  | 'arrange'

export type CustomFocusUnit = {
  id: string
  sentenceIndex: number
  phrase: string
  meaning: string
}

export type RecallCard = {
  cardId: string
  pipeline: 'recall-meaning' | 'recall-cloze'
  sentenceIndex: number
  phrase: string
  meaning: string
  grade: VocabGrade
  isKeyword?: boolean
  custom?: boolean
}

export type TitleCard = {
  cardId: string
  pipeline: 'title-en' | 'title-ko'
  passageIndex: number
  passageId: string
}

export type PracticeSection = {
  sectionId: string
  passageIndex: number
  passageId: string
  label: string
  subheading?: string
  startIndex: number
  sentences: PassageSentence[]
}

export const DAILY_NEW_CAP = 15

const USER_GRADE_KEY = 'readon-user-grade'
const GRADE5_LEGACY_PHRASES = new Set([
  'intend to',
  'budget',
  'assistance',
  'look forward to',
  'scenery',
  'clerk',
  'annual',
  'shovels',
  'residents',
  'lack',
  'charity',
  'recall',
  'subjects',
  'performance',
  'capital letter',
])

const RATING_MAP: Record<RatingLabel, Rating.Again | Rating.Hard | Rating.Good | Rating.Easy> = {
  다시: Rating.Again,
  어려움: Rating.Hard,
  보통: Rating.Good,
  쉬움: Rating.Easy,
}

function createScheduler(): FSRS {
  return fsrs({
    request_retention: 0.9,
    maximum_interval: 365,
    enable_fuzz: true,
    learning_steps: ['1m', '10m'],
    relearning_steps: ['10m'],
  })
}

/** Completely independent FSRS scheduler instances (one per pipeline). */
const schedulers: Record<PipelineId, FSRS> = {
  'recall-meaning': createScheduler(),
  'recall-cloze': createScheduler(),
  'title-en': createScheduler(),
  'title-ko': createScheduler(),
  'vocab-transform': createScheduler(),
  arrange: createScheduler(),
}

function serializeCard(card: Card): SerializedFsrsCard {
  return {
    ...card,
    due: card.due.toISOString(),
    last_review: card.last_review?.toISOString(),
  }
}

export function focusGrade(focus: FocusUnit): VocabGrade {
  if (focus.grade) return focus.grade
  if (focus.level === '최상') return 1
  if (focus.level === '상') return 2
  if (focus.level === '중') return 3
  return GRADE5_LEGACY_PHRASES.has(focus.phrase) ? 5 : 4
}

/**
 * Union rule for Vocab Transformation:
 * Include expression if grade <= max(4, userGrade) OR isKeyword === true.
 */
export function isTransformEligible(focus: FocusUnit, userGrade: VocabGrade): boolean {
  return focusGrade(focus) <= Math.max(4, userGrade) || Boolean(focus.isKeyword)
}

export function readUserGrade(): VocabGrade {
  const raw = Number(localStorage.getItem(USER_GRADE_KEY))
  if (raw >= 1 && raw <= 5) return raw as VocabGrade
  return 4
}

export function writeUserGrade(grade: VocabGrade) {
  localStorage.setItem(USER_GRADE_KEY, String(grade))
}

export function createEmptyPipelineProgress(now = new Date()): AnkiProgress {
  return {
    algorithmVersion: 'fsrs-v6-default',
    updatedAt: now.toISOString(),
    cards: {},
  }
}

export function isCardDue(card: SerializedFsrsCard | undefined, now = new Date()) {
  return !card || Number.isNaN(Date.parse(card.due)) || Date.parse(card.due) <= now.getTime()
}

export function ratePipelineCard(
  pipeline: PipelineId,
  card: SerializedFsrsCard | undefined,
  rating: RatingLabel,
  now = new Date(),
): SerializedFsrsCard {
  const current: CardInput = card ?? createEmptyCard(now)
  return serializeCard(schedulers[pipeline].next(current, now, RATING_MAP[rating]).card)
}

function recallPipelineOf(style: RecallStyle): 'recall-meaning' | 'recall-cloze' {
  return style === 'meaning' ? 'recall-meaning' : 'recall-cloze'
}

export function titlePipelineOf(lang: TitleLang): 'title-en' | 'title-ko' {
  return lang === 'en' ? 'title-en' : 'title-ko'
}

function recallStorageKey(pipeline: 'recall-meaning' | 'recall-cloze', ownerId: string, passageId: string) {
  return `readon-fsrs:${pipeline}:${ownerId}:${passageId}`
}

function titleStorageKey(pipeline: 'title-en' | 'title-ko', ownerId: string) {
  return `readon-fsrs:${pipeline}:${ownerId}`
}

function vocabStorageKey(ownerId: string) {
  return `readon-fsrs:vocab-transform:${ownerId}`
}

function arrangeStorageKey(ownerId: string) {
  return `readon-fsrs:arrange:${ownerId}`
}

function customFocusStorageKey(pipeline: 'recall-meaning' | 'recall-cloze') {
  return `readon-custom:${pipeline}`
}

function trashStorageKey(pipeline: 'recall-meaning' | 'recall-cloze') {
  return `readon-trash:${pipeline}`
}

function dailyNewStorageKey(pipeline: 'recall-meaning' | 'recall-cloze') {
  return `readon-daily-new:${pipeline}`
}

function parseProgress(raw: string | null): AnkiProgress | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<AnkiProgress> | null
    if (parsed?.algorithmVersion === 'fsrs-v6-default' && parsed.cards && typeof parsed.cards === 'object') {
      return {
        algorithmVersion: 'fsrs-v6-default',
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date(0).toISOString(),
        cards: parsed.cards as Record<string, SerializedFsrsCard>,
      }
    }
  } catch {
    // Ignore malformed cache.
  }
  return null
}

export function readRecallProgress(style: RecallStyle, ownerId: string, passageId: string): AnkiProgress {
  const pipeline = recallPipelineOf(style)
  const direct = parseProgress(localStorage.getItem(recallStorageKey(pipeline, ownerId, passageId)))
  if (direct) return direct

  const legacy = parseProgress(localStorage.getItem(`readon-fsrs-anki:${ownerId}:${passageId}`))
  if (legacy) {
    const suffix = `:${style}`
    const migrated: Record<string, SerializedFsrsCard> = {}
    Object.entries(legacy.cards).forEach(([key, card]) => {
      if (key.endsWith(suffix)) {
        migrated[key.slice(0, -suffix.length)] = card
      } else if (style === 'cloze' && !key.endsWith(':meaning') && !key.endsWith(':cloze')) {
        migrated[key] = card
      }
    })
    if (Object.keys(migrated).length > 0) {
      return { algorithmVersion: 'fsrs-v6-default', updatedAt: legacy.updatedAt, cards: migrated }
    }
  }
  return createEmptyPipelineProgress()
}

export function writeRecallProgress(
  style: RecallStyle,
  ownerId: string,
  passageId: string,
  progress: AnkiProgress,
) {
  const pipeline = recallPipelineOf(style)
  localStorage.setItem(recallStorageKey(pipeline, ownerId, passageId), JSON.stringify(progress))
}

export function readTitleProgress(lang: TitleLang, ownerId: string): AnkiProgress {
  const pipeline = titlePipelineOf(lang)
  return parseProgress(localStorage.getItem(titleStorageKey(pipeline, ownerId))) ?? createEmptyPipelineProgress()
}

export function writeTitleProgress(lang: TitleLang, ownerId: string, progress: AnkiProgress) {
  const pipeline = titlePipelineOf(lang)
  localStorage.setItem(titleStorageKey(pipeline, ownerId), JSON.stringify(progress))
}

export function readVocabProgress(ownerId: string): AnkiProgress {
  return parseProgress(localStorage.getItem(vocabStorageKey(ownerId))) ?? createEmptyPipelineProgress()
}

export function writeVocabProgress(ownerId: string, progress: AnkiProgress) {
  localStorage.setItem(vocabStorageKey(ownerId), JSON.stringify(progress))
}

export function readArrangeProgress(ownerId: string): AnkiProgress {
  return parseProgress(localStorage.getItem(arrangeStorageKey(ownerId))) ?? createEmptyPipelineProgress()
}

export function writeArrangeProgress(ownerId: string, progress: AnkiProgress) {
  localStorage.setItem(arrangeStorageKey(ownerId), JSON.stringify(progress))
}

export function readPipelineCustomFocus(style: RecallStyle): Record<string, CustomFocusUnit[]> {
  const pipeline = recallPipelineOf(style)
  try {
    const direct = localStorage.getItem(customFocusStorageKey(pipeline))
    if (direct) {
      const parsed = JSON.parse(direct) as unknown
      if (parsed && typeof parsed === 'object') return parsed as Record<string, CustomFocusUnit[]>
    }
    const legacy = localStorage.getItem('readon-custom-focus')
    if (legacy) {
      const parsed = JSON.parse(legacy) as unknown
      if (parsed && typeof parsed === 'object') return parsed as Record<string, CustomFocusUnit[]>
    }
  } catch {
    // Ignore malformed custom focus cache.
  }
  return {}
}

export function writePipelineCustomFocus(style: RecallStyle, map: Record<string, CustomFocusUnit[]>) {
  const pipeline = recallPipelineOf(style)
  localStorage.setItem(customFocusStorageKey(pipeline), JSON.stringify(map))
}

export function readPipelineTrash(style: RecallStyle): Record<string, string[]> {
  const pipeline = recallPipelineOf(style)
  try {
    const raw = JSON.parse(localStorage.getItem(trashStorageKey(pipeline)) ?? '{}') as unknown
    if (raw && typeof raw === 'object') return raw as Record<string, string[]>
  } catch {
    // Ignore malformed trash cache.
  }
  return {}
}

export function writePipelineTrash(style: RecallStyle, map: Record<string, string[]>) {
  const pipeline = recallPipelineOf(style)
  localStorage.setItem(trashStorageKey(pipeline), JSON.stringify(map))
}

export function readDailyNewCounts(style: RecallStyle): Record<string, number> {
  const pipeline = recallPipelineOf(style)
  try {
    const raw = JSON.parse(localStorage.getItem(dailyNewStorageKey(pipeline)) ?? '{}') as unknown
    if (raw && typeof raw === 'object') return raw as Record<string, number>
  } catch {
    // Ignore malformed daily-new cache.
  }
  return {}
}

export function writeDailyNewCounts(style: RecallStyle, map: Record<string, number>) {
  const pipeline = recallPipelineOf(style)
  localStorage.setItem(dailyNewStorageKey(pipeline), JSON.stringify(map))
}

function baseFocusId(passageId: string, sentenceIndex: number, focus: FocusUnit) {
  return focus.id ?? `${passageId}:${sentenceIndex}:${focus.phrase}`
}

/** Builds ALL recall cards for a passage (before grade/trash filtering). */
export function buildAllPassageRecallCards(
  style: RecallStyle,
  passage: Passage,
  customUnits: CustomFocusUnit[] = [],
): RecallCard[] {
  const pipeline = recallPipelineOf(style)
  const cards: RecallCard[] = []
  passage.sentences.forEach((sentence, sentenceIndex) => {
    sentence.focus.forEach((focus) => {
      if (focus.phrase && sentence.en.includes(focus.phrase)) {
        cards.push({
          cardId: baseFocusId(passage.id, sentenceIndex, focus),
          pipeline,
          sentenceIndex,
          phrase: focus.phrase,
          meaning: focus.meaning,
          grade: focusGrade(focus),
          isKeyword: focus.isKeyword,
        })
      }
    })
  })
  customUnits.forEach((unit) => {
    const sentence = passage.sentences[unit.sentenceIndex]
    if (sentence && unit.phrase && sentence.en.includes(unit.phrase)) {
      cards.push({
        cardId: unit.id,
        pipeline,
        sentenceIndex: unit.sentenceIndex,
        phrase: unit.phrase,
        meaning: unit.meaning,
        grade: 1,
        custom: true,
      })
    }
  })
  return cards.sort((a, b) => a.sentenceIndex - b.sentenceIndex)
}

/**
 * Active recall cards filtered by:
 * 1) User's vocab grade (custom user-added cards are always kept)
 * 2) Not manually moved to Trash
 */
export function buildRecallCards(
  style: RecallStyle,
  passage: Passage,
  customUnits: CustomFocusUnit[] = [],
  userGrade: VocabGrade = 5,
  trashedIds: readonly string[] = [],
): RecallCard[] {
  const trashSet = new Set(trashedIds)
  return buildAllPassageRecallCards(style, passage, customUnits).filter(
    (card) => !trashSet.has(card.cardId) && (card.custom || card.grade <= userGrade),
  )
}

export function buildTitleCards(lang: TitleLang, passages: Passage[]): TitleCard[] {
  const pipeline = titlePipelineOf(lang)
  return passages.map((passage, passageIndex) => ({
    cardId: passage.id,
    pipeline,
    passageIndex,
    passageId: passage.id,
  }))
}

/**
 * Splits a passage into practice sections:
 * - 모의고사: 1 section for the whole passage (e.g. '30번')
 * - 교과서: 1 section per subheading (e.g. '2과-도입', '2과-Classifying Galaxies')
 */
export function getPassageSections(passage: Passage, passageIndex: number): PracticeSection[] {
  const shortLabel = (passage.collection.split('·').pop() ?? passage.label).trim()
  if (passage.source === '모의고사') {
    return [
      {
        sectionId: passage.id,
        passageIndex,
        passageId: passage.id,
        label: shortLabel,
        startIndex: 0,
        sentences: passage.sentences,
      },
    ]
  }

  const sections: PracticeSection[] = []
  let currentStart = 0
  let currentSub: string | undefined
  let bucket: PassageSentence[] = []

  const flush = () => {
    if (bucket.length === 0) return
    const secName = currentSub ?? '도입'
    sections.push({
      sectionId: `${passage.id}::${sections.length}`,
      passageIndex,
      passageId: passage.id,
      label: `${shortLabel}-${secName}`,
      subheading: currentSub,
      startIndex: currentStart,
      sentences: bucket,
    })
  }

  passage.sentences.forEach((sentence, idx) => {
    if (sentence.subheading && bucket.length > 0) {
      flush()
      currentStart = idx
      currentSub = sentence.subheading
      bucket = [sentence]
    } else {
      if (sentence.subheading) currentSub = sentence.subheading
      bucket.push(sentence)
    }
  })
  flush()

  return sections
}

/**
 * Picks next card index with FSRS grade-downgrade protection:
 * 1) Existing Review cards due now ALWAYS come first (no cap).
 * 2) New (unseen) cards are admitted up to DAILY_NEW_CAP (15/day per pipeline).
 */
export function pickNextDueRecallIndex(
  cards: RecallCard[],
  progress: AnkiProgress | undefined,
  dailyNewUsed = 0,
  now = new Date(),
): number {
  if (cards.length === 0) return 0

  // Priority 1: overdue/due existing review cards
  let bestReviewIdx = -1
  let bestReviewTime = Infinity
  cards.forEach((item, idx) => {
    const state = progress?.cards[item.cardId]
    if (state && isCardDue(state, now)) {
      const t = Date.parse(state.due)
      if (t < bestReviewTime) {
        bestReviewTime = t
        bestReviewIdx = idx
      }
    }
  })
  if (bestReviewIdx >= 0) return bestReviewIdx

  // Priority 2: new cards within today's gradual inflow cap (15/day)
  if (dailyNewUsed < DAILY_NEW_CAP) {
    const firstNew = cards.findIndex((item) => !progress?.cards[item.cardId])
    if (firstNew >= 0) return firstNew
  }

  return 0
}

export function pickNextTitleIndex(
  lang: TitleLang,
  passages: Passage[],
  progress: AnkiProgress,
  excludeIndex?: number,
  now = new Date(),
): number {
  const cards = buildTitleCards(lang, passages)
  const candidates = cards.filter((c) => c.passageIndex !== excludeIndex)
  const pool = candidates.length > 0 ? candidates : cards

  const due = pool.filter((c) => isCardDue(progress.cards[c.cardId], now))
  if (due.length > 0) {
    const overdue = due.filter((c) => Boolean(progress.cards[c.cardId]))
    if (overdue.length > 0) {
      overdue.sort((a, b) => Date.parse(progress.cards[a.cardId].due) - Date.parse(progress.cards[b.cardId].due))
      return overdue[0].passageIndex
    }
    return due[Math.floor(Math.random() * due.length)].passageIndex
  }

  const sorted = pool.slice().sort((a, b) => {
    const ta = Date.parse(progress.cards[a.cardId]?.due ?? '') || 0
    const tb = Date.parse(progress.cards[b.cardId]?.due ?? '') || 0
    return ta - tb
  })
  return sorted[0]?.passageIndex ?? 0
}

export function pickNextVocabSectionIndex(
  sections: PracticeSection[],
  progress: AnkiProgress,
  excludeIndex?: number,
  now = new Date(),
): number {
  const candidates = sections
    .map((s, idx) => ({ idx, cardId: s.sectionId }))
    .filter((c) => c.idx !== excludeIndex)
  const pool = candidates.length > 0 ? candidates : sections.map((s, idx) => ({ idx, cardId: s.sectionId }))

  const due = pool.filter((c) => isCardDue(progress.cards[c.cardId], now))
  if (due.length > 0) {
    const overdue = due.filter((c) => Boolean(progress.cards[c.cardId]))
    if (overdue.length > 0) {
      overdue.sort((a, b) => Date.parse(progress.cards[a.cardId].due) - Date.parse(progress.cards[b.cardId].due))
      return overdue[0].idx
    }
    return due[Math.floor(Math.random() * due.length)].idx
  }

  const sorted = pool.slice().sort((a, b) => {
    const ta = Date.parse(progress.cards[a.cardId]?.due ?? '') || 0
    const tb = Date.parse(progress.cards[b.cardId]?.due ?? '') || 0
    return ta - tb
  })
  return sorted[0]?.idx ?? 0
}
