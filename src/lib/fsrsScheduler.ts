import { createEmptyCard, fsrs, Rating, type Card, type CardInput } from 'ts-fsrs'

export type RatingLabel = '다시' | '어려움' | '보통' | '쉬움'

export type SerializedFsrsCard = {
  due: string
  stability: number
  difficulty: number
  elapsed_days: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  state: number
  last_review?: string
}

export type AnkiProgress = Record<string, unknown> & {
  algorithmVersion: 'fsrs-v6-default'
  updatedAt: string
  cards: Record<string, SerializedFsrsCard>
}

const scheduler = fsrs({
  request_retention: 0.9,
  maximum_interval: 365,
  enable_fuzz: true,
  learning_steps: ['1m', '10m'],
  relearning_steps: ['10m'],
})

const ratingByLabel: Record<RatingLabel, Rating.Again | Rating.Hard | Rating.Good | Rating.Easy> = {
  다시: Rating.Again,
  어려움: Rating.Hard,
  보통: Rating.Good,
  쉬움: Rating.Easy,
}

function storageKey(ownerId: string, passageId: string) {
  return `readon-fsrs-anki:${ownerId}:${passageId}`
}

function serialize(card: Card): SerializedFsrsCard {
  return {
    ...card,
    due: card.due.toISOString(),
    last_review: card.last_review?.toISOString(),
  }
}

function asCard(card: SerializedFsrsCard): CardInput {
  return card
}

export function createAnkiProgress(now = new Date()): AnkiProgress {
  return { algorithmVersion: 'fsrs-v6-default', updatedAt: now.toISOString(), cards: {} }
}

export function readAnkiProgress(ownerId: string, passageId: string): AnkiProgress {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey(ownerId, passageId)) ?? 'null') as Partial<AnkiProgress> | null
    if (parsed?.algorithmVersion === 'fsrs-v6-default' && parsed.cards && typeof parsed.cards === 'object') {
      return { algorithmVersion: 'fsrs-v6-default', updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date(0).toISOString(), cards: parsed.cards as Record<string, SerializedFsrsCard> }
    }
  } catch {
    // A malformed local cache is safely replaced by a new FSRS state.
  }
  return createAnkiProgress()
}

export function writeAnkiProgress(ownerId: string, passageId: string, progress: AnkiProgress) {
  localStorage.setItem(storageKey(ownerId, passageId), JSON.stringify(progress))
}

export function isFsrsCardDue(card: SerializedFsrsCard | undefined, now = new Date()) {
  return !card || Number.isNaN(Date.parse(card.due)) || Date.parse(card.due) <= now.getTime()
}

export function schedulePreview(card: SerializedFsrsCard | undefined, now = new Date()): Record<RatingLabel, Date> {
  const current = card ? asCard(card) : createEmptyCard(now)
  const preview = scheduler.repeat(current, now)
  return {
    다시: preview[Rating.Again].card.due,
    어려움: preview[Rating.Hard].card.due,
    보통: preview[Rating.Good].card.due,
    쉬움: preview[Rating.Easy].card.due,
  }
}

export function applyFsrsRating(card: SerializedFsrsCard | undefined, rating: RatingLabel, now = new Date()) {
  const current = card ? asCard(card) : createEmptyCard(now)
  return serialize(scheduler.next(current, now, ratingByLabel[rating]).card)
}
