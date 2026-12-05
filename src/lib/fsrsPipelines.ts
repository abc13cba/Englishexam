import { createEmptyCard, fsrs, Rating, type Card, type CardInput, type FSRS } from 'ts-fsrs'
import type { FocusUnit, Passage } from '../types'
import type { AnkiProgress, RatingLabel, SerializedFsrsCard } from './fsrsScheduler'

export type RecallStyle = 'meaning' | 'cloze'
export type TitleLang = 'en' | 'ko'

export type PipelineId = 'recall-meaning' | 'recall-cloze' | 'title-en' | 'title-ko' | 'vocab-transform'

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
  custom?: boolean
}

export type TitleCard = {
  cardId: string
  pipeline: 'title-en' | 'title-ko'
  passageIndex: number
  passageId: string
}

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
}

function serializeCard(card: Card): SerializedFsrsCard {
  return {
    ...card,
    due: card.due.toISOString(),
    last_review: card.last_review?.toISOString(),
  }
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

function customFocusStorageKey(pipeline: 'recall-meaning' | 'recall-cloze') {
  return `readon-custom:${pipeline}`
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

/**
 * Reads isolated FSRS progress for a recall pipeline (meaning or cloze).
 * Falls back once to legacy combined storage so existing study history is preserved.
 */
export function readRecallProgress(style: RecallStyle, ownerId: string, passageId: string): AnkiProgress {
  const pipeline = recallPipelineOf(style)
  const direct = parseProgress(localStorage.getItem(recallStorageKey(pipeline, ownerId, passageId)))
  if (direct) return direct

  // One-time migration read from legacy shared bucket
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

export function readPipelineCustomFocus(style: RecallStyle): Record<string, CustomFocusUnit[]> {
  const pipeline = recallPipelineOf(style)
  try {
    const direct = localStorage.getItem(customFocusStorageKey(pipeline))
    if (direct) {
      const parsed = JSON.parse(direct) as unknown
      if (parsed && typeof parsed === 'object') return parsed as Record<string, CustomFocusUnit[]>
    }
    // Fallback read from legacy shared custom focus storage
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

function baseFocusId(passageId: string, sentenceIndex: number, focus: FocusUnit) {
  return focus.id ?? `${passageId}:${sentenceIndex}:${focus.phrase}`
}

/** Independent card-building pipeline for meaning vs cloze recall modes. */
export function buildRecallCards(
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
        custom: true,
      })
    }
  })
  return cards.sort((a, b) => a.sentenceIndex - b.sentenceIndex)
}

/** Independent card-building pipeline for English vs Korean title practice. */
export function buildTitleCards(lang: TitleLang, passages: Passage[]): TitleCard[] {
  const pipeline = titlePipelineOf(lang)
  return passages.map((passage, passageIndex) => ({
    cardId: passage.id,
    pipeline,
    passageIndex,
    passageId: passage.id,
  }))
}

/** Picks the next card index prioritizing overdue/due cards, then earliest upcoming due card. */
export function pickNextDueRecallIndex(cards: RecallCard[], progress: AnkiProgress | undefined, now = new Date()) {
  if (cards.length === 0) return 0
  let bestIndex = -1
  let bestTime = Infinity
  cards.forEach((item, idx) => {
    const state = progress?.cards[item.cardId]
    if (isCardDue(state, now)) {
      const t = state ? Date.parse(state.due) : now.getTime()
      if (t < bestTime) {
        bestTime = t
        bestIndex = idx
      }
    }
  })
  return bestIndex >= 0 ? bestIndex : 0
}

/** Picks the next passage index for title practice using that language's FSRS schedule. */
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
    // Prioritize reviewed overdue cards first, otherwise pick among new due cards
    const overdue = due.filter((c) => Boolean(progress.cards[c.cardId]))
    if (overdue.length > 0) {
      overdue.sort((a, b) => Date.parse(progress.cards[a.cardId].due) - Date.parse(progress.cards[b.cardId].due))
      return overdue[0].passageIndex
    }
    return due[Math.floor(Math.random() * due.length)].passageIndex
  }

  // All mastered: pick the card with the earliest upcoming due date
  const sorted = pool.slice().sort((a, b) => {
    const ta = Date.parse(progress.cards[a.cardId]?.due ?? '') || 0
    const tb = Date.parse(progress.cards[b.cardId]?.due ?? '') || 0
    return ta - tb
  })
  return sorted[0]?.passageIndex ?? 0
}

function vocabStorageKey(ownerId: string) {
  return `readon-fsrs:vocab-transform:${ownerId}`
}

export function readVocabProgress(ownerId: string): AnkiProgress {
  return parseProgress(localStorage.getItem(vocabStorageKey(ownerId))) ?? createEmptyPipelineProgress()
}

export function writeVocabProgress(ownerId: string, progress: AnkiProgress) {
  localStorage.setItem(vocabStorageKey(ownerId), JSON.stringify(progress))
}

export function pickNextVocabPassageIndex(
  passages: Passage[],
  progress: AnkiProgress,
  excludeIndex?: number,
  now = new Date(),
): number {
  const candidates = passages
    .map((p, passageIndex) => ({ passageIndex, cardId: p.id }))
    .filter((c) => c.passageIndex !== excludeIndex)
  const pool = candidates.length > 0 ? candidates : passages.map((p, passageIndex) => ({ passageIndex, cardId: p.id }))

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
