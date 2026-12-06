import { createEmptyCard, fsrs, Rating, type Card, type CardInput, type FSRS } from 'ts-fsrs'
import type { FocusUnit, Passage, PassageSentence, VocabGrade } from '../types.ts'
import type { AnkiProgress, RatingLabel, SerializedFsrsCard } from './fsrsScheduler.ts'
import { isCramStyle, isReviewMode } from './reviewMode.ts'
import type {
  CustomFocusUnit,
  FsrsStateSlice,
  PipelineId,
  SyncSnapshot,
  UiPrefs,
  UserStatePayload,
} from './apiClient.ts'

export type { CustomFocusUnit, FsrsStateSlice, PipelineId, SyncSnapshot, UiPrefs, UserStatePayload }

export type RecallStyle = 'meaning' | 'cloze'
export type TitleLang = 'en' | 'ko'

export type RecallCard = {
  cardId: string
  pipeline: 'recall-meaning' | 'recall-cloze'
  sentenceIndex: number
  phrase: string
  meaning: string
  grade: VocabGrade
  isKeyword?: boolean
  teacher?: boolean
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

export interface StorageLike {
  readonly length: number
  key(index: number): string | null
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export const DAILY_NEW_CAP = 15
export const DEFAULT_OWNER_ID = 'local'
export const EPOCH_ISO = '1970-01-01T00:00:00.000Z'

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

const LEGACY_USER_GRADE_KEY = 'readon-user-grade'
const LEGACY_CUSTOM_FOCUS_KEY = 'readon-custom-focus'
const LEGACY_DAILY_ACTIVITY_KEY = 'readon-daily-activity'
const LEGACY_TUTORIAL_SEEN_KEY = 'readon-tutorial-seen'
const LEGACY_SEEN_TITLES_KEY = 'readon-seen-titles'
const LEGACY_LAST_PASSAGE_KEY = 'readon-last-passage'
const LEGACY_SOURCE_KEY = 'readon-source'
const LEGACY_LAYOUT_KEY = 'readon-sheet-layout'
const LEGACY_GROUPING_KEY = 'readon-sheet-grouping'
const LEGACY_RECALL_STYLE_KEY = 'readon-recall-style'
const LEGACY_TITLE_LANG_KEY = 'readon-title-lang'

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

const EXAM_MAX_DAYS = 14

function createScheduler(exam = false): FSRS {
  return fsrs({
    request_retention: exam ? 0.94 : 0.9,
    maximum_interval: exam ? EXAM_MAX_DAYS : 365,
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

const examScheduler = createScheduler(true)

function isSafeKey(key: string): boolean {
  return key.length > 0 && !FORBIDDEN_KEYS.has(key)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseValidTimestamp(value: unknown): number | null {
  if (typeof value !== 'string' || value.trim().length === 0) return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

function maxIsoTimestamp(a: string, b: string): string {
  const msA = parseValidTimestamp(a) ?? 0
  const msB = parseValidTimestamp(b) ?? 0
  return new Date(Math.max(msA, msB)).toISOString()
}

export function normalizeOwnerId(ownerId?: string): string {
  const trimmed = (ownerId ?? '').trim()
  if (!trimmed) return DEFAULT_OWNER_ID
  const safe = trimmed.replace(/[^a-zA-Z0-9._-]/g, '_')
  return safe.length > 0 ? safe.slice(0, 128) : DEFAULT_OWNER_ID
}

export function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      const candidate = (globalThis as { localStorage?: StorageLike }).localStorage
      if (candidate && typeof candidate.getItem === 'function') {
        return candidate
      }
    }
  } catch {
    // Restricted iframe / Safari private mode / SecurityError
  }
  return null
}

function resolveStorage(storage?: StorageLike): StorageLike | null {
  return storage ?? getDefaultStorage()
}

export function safeGetItem(key: string, storage?: StorageLike): string | null {
  const target = resolveStorage(storage)
  if (!target) return null
  try {
    return target.getItem(key)
  } catch {
    return null
  }
}

export function safeSetItem(key: string, value: string, storage?: StorageLike): boolean {
  const target = resolveStorage(storage)
  if (!target) return false
  try {
    target.setItem(key, value)
    return true
  } catch {
    // QuotaExceededError / SecurityError
    return false
  }
}

export function safeRemoveItem(key: string, storage?: StorageLike): boolean {
  const target = resolveStorage(storage)
  if (!target) return false
  try {
    target.removeItem(key)
    return true
  } catch {
    return false
  }
}

export function safeListKeys(storage?: StorageLike): string[] {
  const target = resolveStorage(storage)
  if (!target) return []
  try {
    const keys: string[] = []
    const len = typeof target.length === 'number' ? target.length : 0
    for (let i = 0; i < len; i += 1) {
      const k = target.key(i)
      if (typeof k === 'string') keys.push(k)
    }
    return keys
  } catch {
    return []
  }
}

function serializeCard(card: Card): SerializedFsrsCard {
  return {
    ...card,
    due: card.due.toISOString(),
    last_review: card.last_review?.toISOString(),
  }
}

function sanitizeCardMap(raw: unknown): Record<string, SerializedFsrsCard> {
  const out: Record<string, SerializedFsrsCard> = {}
  if (!isPlainObject(raw)) return out
  for (const [cardId, card] of Object.entries(raw)) {
    if (!isSafeKey(cardId) || !isPlainObject(card)) continue
    if (typeof card.due !== 'string' || parseValidTimestamp(card.due) === null) continue
    out[cardId] = card as unknown as SerializedFsrsCard
  }
  return out
}

function sanitizeCustomFocusMap(raw: unknown): Record<string, CustomFocusUnit[]> {
  const out: Record<string, CustomFocusUnit[]> = {}
  if (!isPlainObject(raw)) return out
  for (const [passageId, list] of Object.entries(raw)) {
    if (!isSafeKey(passageId) || !Array.isArray(list)) continue
    const clean: CustomFocusUnit[] = []
    for (const item of list) {
      if (!isPlainObject(item)) continue
      if (
        typeof item.id === 'string' &&
        item.id.trim().length > 0 &&
        typeof item.sentenceIndex === 'number' &&
        Number.isInteger(item.sentenceIndex) &&
        item.sentenceIndex >= 0 &&
        typeof item.phrase === 'string' &&
        item.phrase.trim().length > 0 &&
        typeof item.meaning === 'string'
      ) {
        clean.push({
          id: item.id,
          sentenceIndex: item.sentenceIndex,
          phrase: item.phrase,
          meaning: item.meaning,
        })
      }
    }
    if (clean.length > 0) {
      out[passageId] = clean
    }
  }
  return out
}

function sanitizeTrashMap(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  if (!isPlainObject(raw)) return out
  for (const [passageId, list] of Object.entries(raw)) {
    if (!isSafeKey(passageId) || !Array.isArray(list)) continue
    const seen = new Set<string>()
    const clean: string[] = []
    for (const id of list) {
      if (typeof id === 'string' && id.trim().length > 0 && !seen.has(id)) {
        seen.add(id)
        clean.push(id)
      }
    }
    if (clean.length > 0) {
      out[passageId] = clean
    }
  }
  return out
}

function sanitizeCountMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!isPlainObject(raw)) return out
  for (const [dateKey, value] of Object.entries(raw)) {
    if (!isSafeKey(dateKey)) continue
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      out[dateKey] = Math.floor(value)
    }
  }
  return out
}

function sanitizeUiPrefs(raw: unknown): UiPrefs {
  const out: UiPrefs = {}
  if (!isPlainObject(raw)) return out
  if (typeof raw.lastPassageId === 'string' && raw.lastPassageId.trim().length > 0) {
    out.lastPassageId = raw.lastPassageId
  }
  if (raw.source === '모의고사' || raw.source === '교과서') {
    out.source = raw.source
  }
  if (raw.layout === 'lr' || raw.layout === 'tb') {
    out.layout = raw.layout
  }
  if (raw.grouping === 'paired' || raw.grouping === 'separate') {
    out.grouping = raw.grouping
  }
  if (raw.recallStyle === 'meaning' || raw.recallStyle === 'cloze') {
    out.recallStyle = raw.recallStyle
  }
  if (raw.titleLang === 'en' || raw.titleLang === 'ko') {
    out.titleLang = raw.titleLang
  }
  if (isReviewMode(raw.reviewMode)) out.reviewMode = raw.reviewMode
  if (isCramStyle(raw.cramStyle)) out.cramStyle = raw.cramStyle
  if (typeof raw.showNumbers === 'boolean') {
    out.showNumbers = raw.showNumbers
  }
  if (typeof raw.showStudyExpressions === 'boolean') {
    out.showStudyExpressions = raw.showStudyExpressions
  }
  if (typeof raw.ttsRate === 'number' && Number.isFinite(raw.ttsRate) && raw.ttsRate >= 0.5 && raw.ttsRate <= 2.0) {
    out.ttsRate = raw.ttsRate
  }
  return out
}

function sanitizeSeenTitleIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (typeof item === 'string' && item.trim().length > 0 && !seen.has(item)) {
      seen.add(item)
      out.push(item)
    }
  }
  return out
}

function localDateKey(now: Date): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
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

function recallPipelineOf(style: RecallStyle): 'recall-meaning' | 'recall-cloze' {
  return style === 'meaning' ? 'recall-meaning' : 'recall-cloze'
}

export function titlePipelineOf(lang: TitleLang): 'title-en' | 'title-ko' {
  return lang === 'en' ? 'title-en' : 'title-ko'
}

function recallStorageKey(pipeline: 'recall-meaning' | 'recall-cloze', owner: string, passageId: string) {
  return `readon-fsrs:${pipeline}:${owner}:${passageId}`
}

function titleStorageKey(pipeline: 'title-en' | 'title-ko', owner: string) {
  return `readon-fsrs:${pipeline}:${owner}`
}

function vocabStorageKey(owner: string) {
  return `readon-fsrs:vocab-transform:${owner}`
}

function arrangeStorageKey(owner: string) {
  return `readon-fsrs:arrange:${owner}`
}

function userGradeStorageKey(owner: string) {
  return `readon-user-grade:${owner}`
}

function customFocusStorageKey(pipeline: 'recall-meaning' | 'recall-cloze', owner: string) {
  return `readon-custom:${pipeline}:${owner}`
}

function legacyCustomFocusStorageKey(pipeline: 'recall-meaning' | 'recall-cloze') {
  return `readon-custom:${pipeline}`
}

function trashStorageKey(pipeline: 'recall-meaning' | 'recall-cloze', owner: string) {
  return `readon-trash:${pipeline}:${owner}`
}

function legacyTrashStorageKey(pipeline: 'recall-meaning' | 'recall-cloze') {
  return `readon-trash:${pipeline}`
}

function dailyNewStorageKey(pipeline: 'recall-meaning' | 'recall-cloze', owner: string) {
  return `readon-daily-new:${pipeline}:${owner}`
}

function legacyDailyNewStorageKey(pipeline: 'recall-meaning' | 'recall-cloze') {
  return `readon-daily-new:${pipeline}`
}

function dailyActivityStorageKey(owner: string) {
  return `readon-daily-activity:${owner}`
}

function uiPrefsStorageKey(owner: string) {
  return `readon-ui-prefs:${owner}`
}

function tutorialSeenStorageKey(owner: string) {
  return `readon-tutorial-seen:${owner}`
}

function seenTitleIdsStorageKey(owner: string) {
  return `readon-seen-titles:${owner}`
}

function ownerUpdatedAtStorageKey(owner: string) {
  return `readon-state-updated-at:${owner}`
}

export function readOwnerUpdatedAt(ownerId = DEFAULT_OWNER_ID, storage?: StorageLike): string {
  const owner = normalizeOwnerId(ownerId)
  const raw = safeGetItem(ownerUpdatedAtStorageKey(owner), storage)
  const ms = parseValidTimestamp(raw)
  return ms !== null ? new Date(ms).toISOString() : EPOCH_ISO
}

export function touchOwnerUpdatedAt(
  ownerId = DEFAULT_OWNER_ID,
  now = new Date(),
  storage?: StorageLike,
): string {
  const owner = normalizeOwnerId(ownerId)
  const iso = now.toISOString()
  safeSetItem(ownerUpdatedAtStorageKey(owner), iso, storage)
  return iso
}

export function readUserGrade(ownerId = DEFAULT_OWNER_ID, storage?: StorageLike): VocabGrade {
  const owner = normalizeOwnerId(ownerId)
  const direct = safeGetItem(userGradeStorageKey(owner), storage)
  const rawStr =
    direct !== null
      ? direct
      : owner === DEFAULT_OWNER_ID
        ? safeGetItem(LEGACY_USER_GRADE_KEY, storage)
        : null
  const raw = Number(rawStr)
  if (Number.isInteger(raw) && raw >= 1 && raw <= 5) return raw as VocabGrade
  return 4
}

export function writeUserGrade(grade: VocabGrade, ownerId = DEFAULT_OWNER_ID, storage?: StorageLike) {
  const owner = normalizeOwnerId(ownerId)
  safeSetItem(userGradeStorageKey(owner), String(grade), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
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
  mode: 'exam' | 'steady' = 'steady',
): SerializedFsrsCard {
  const current: CardInput = card ?? createEmptyCard(now)
  const scheduler = mode === 'exam' ? examScheduler : schedulers[pipeline]
  const next = serializeCard(scheduler.next(current, now, RATING_MAP[rating]).card)
  if (mode === 'steady') return next

  // FSRS can retain a longer minimum interval for an already mature card.
  const deadline = now.getTime() + EXAM_MAX_DAYS * 86_400_000
  if (Date.parse(next.due) <= deadline) return next
  return { ...next, due: new Date(deadline).toISOString(), scheduled_days: EXAM_MAX_DAYS }
}

function parseProgress(raw: string | null): AnkiProgress | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<AnkiProgress> | null
    if (parsed?.algorithmVersion === 'fsrs-v6-default' && isPlainObject(parsed.cards)) {
      const updatedAtMs = parseValidTimestamp(parsed.updatedAt)
      return {
        algorithmVersion: 'fsrs-v6-default',
        updatedAt: updatedAtMs !== null ? new Date(updatedAtMs).toISOString() : EPOCH_ISO,
        cards: sanitizeCardMap(parsed.cards),
      }
    }
  } catch {
    // Ignore malformed cache.
  }
  return null
}

function readStoredRecallProgress(
  style: RecallStyle,
  owner: string,
  passageId: string,
  storage?: StorageLike,
): AnkiProgress | null {
  const pipeline = recallPipelineOf(style)
  const direct = parseProgress(safeGetItem(recallStorageKey(pipeline, owner, passageId), storage))
  if (direct) return direct

  if (owner === DEFAULT_OWNER_ID) {
    const legacy = parseProgress(safeGetItem(`readon-fsrs-anki:${owner}:${passageId}`, storage))
    if (legacy) {
      const suffix = `:${style}`
      const migrated: Record<string, SerializedFsrsCard> = {}
      for (const [key, card] of Object.entries(legacy.cards)) {
        if (!isSafeKey(key)) continue
        if (key.endsWith(suffix)) {
          const cleanKey = key.slice(0, -suffix.length)
          if (isSafeKey(cleanKey)) migrated[cleanKey] = card
        } else if (style === 'cloze' && !key.endsWith(':meaning') && !key.endsWith(':cloze')) {
          migrated[key] = card
        }
      }
      if (Object.keys(migrated).length > 0) {
        return { algorithmVersion: 'fsrs-v6-default', updatedAt: legacy.updatedAt, cards: migrated }
      }
    }
  }
  return null
}

export function readRecallProgress(
  style: RecallStyle,
  ownerId: string,
  passageId: string,
  storage?: StorageLike,
): AnkiProgress {
  const owner = normalizeOwnerId(ownerId)
  return readStoredRecallProgress(style, owner, passageId, storage) ?? createEmptyPipelineProgress()
}

export function writeRecallProgress(
  style: RecallStyle,
  ownerId: string,
  passageId: string,
  progress: AnkiProgress,
  storage?: StorageLike,
) {
  const owner = normalizeOwnerId(ownerId)
  const pipeline = recallPipelineOf(style)
  safeSetItem(recallStorageKey(pipeline, owner, passageId), JSON.stringify(progress), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function readTitleProgress(lang: TitleLang, ownerId: string, storage?: StorageLike): AnkiProgress {
  const owner = normalizeOwnerId(ownerId)
  const pipeline = titlePipelineOf(lang)
  return parseProgress(safeGetItem(titleStorageKey(pipeline, owner), storage)) ?? createEmptyPipelineProgress()
}

export function writeTitleProgress(
  lang: TitleLang,
  ownerId: string,
  progress: AnkiProgress,
  storage?: StorageLike,
) {
  const owner = normalizeOwnerId(ownerId)
  const pipeline = titlePipelineOf(lang)
  safeSetItem(titleStorageKey(pipeline, owner), JSON.stringify(progress), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function readVocabProgress(ownerId: string, storage?: StorageLike): AnkiProgress {
  const owner = normalizeOwnerId(ownerId)
  return parseProgress(safeGetItem(vocabStorageKey(owner), storage)) ?? createEmptyPipelineProgress()
}

export function writeVocabProgress(ownerId: string, progress: AnkiProgress, storage?: StorageLike) {
  const owner = normalizeOwnerId(ownerId)
  safeSetItem(vocabStorageKey(owner), JSON.stringify(progress), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function readArrangeProgress(ownerId: string, storage?: StorageLike): AnkiProgress {
  const owner = normalizeOwnerId(ownerId)
  return parseProgress(safeGetItem(arrangeStorageKey(owner), storage)) ?? createEmptyPipelineProgress()
}

export function writeArrangeProgress(ownerId: string, progress: AnkiProgress, storage?: StorageLike) {
  const owner = normalizeOwnerId(ownerId)
  safeSetItem(arrangeStorageKey(owner), JSON.stringify(progress), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function readPipelineCustomFocus(
  style: RecallStyle,
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
): Record<string, CustomFocusUnit[]> {
  const owner = normalizeOwnerId(ownerId)
  const pipeline = recallPipelineOf(style)
  try {
    const direct = safeGetItem(customFocusStorageKey(pipeline, owner), storage)
    if (direct !== null) {
      return sanitizeCustomFocusMap(JSON.parse(direct) as unknown)
    }
    if (owner === DEFAULT_OWNER_ID) {
      const legacyPipeline = safeGetItem(legacyCustomFocusStorageKey(pipeline), storage)
      if (legacyPipeline !== null) {
        return sanitizeCustomFocusMap(JSON.parse(legacyPipeline) as unknown)
      }
      const legacyGlobal = safeGetItem(LEGACY_CUSTOM_FOCUS_KEY, storage)
      if (legacyGlobal !== null) {
        return sanitizeCustomFocusMap(JSON.parse(legacyGlobal) as unknown)
      }
    }
  } catch {
    // Ignore malformed custom focus cache.
  }
  return {}
}

export function writePipelineCustomFocus(
  style: RecallStyle,
  map: Record<string, CustomFocusUnit[]>,
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
) {
  const owner = normalizeOwnerId(ownerId)
  const pipeline = recallPipelineOf(style)
  safeSetItem(customFocusStorageKey(pipeline, owner), JSON.stringify(sanitizeCustomFocusMap(map)), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function readPipelineTrash(
  style: RecallStyle,
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
): Record<string, string[]> {
  const owner = normalizeOwnerId(ownerId)
  const pipeline = recallPipelineOf(style)
  try {
    const direct = safeGetItem(trashStorageKey(pipeline, owner), storage)
    if (direct !== null) {
      return sanitizeTrashMap(JSON.parse(direct) as unknown)
    }
    if (owner === DEFAULT_OWNER_ID) {
      const legacy = safeGetItem(legacyTrashStorageKey(pipeline), storage)
      if (legacy !== null) {
        return sanitizeTrashMap(JSON.parse(legacy) as unknown)
      }
    }
  } catch {
    // Ignore malformed trash cache.
  }
  return {}
}

export function writePipelineTrash(
  style: RecallStyle,
  map: Record<string, string[]>,
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
) {
  const owner = normalizeOwnerId(ownerId)
  const pipeline = recallPipelineOf(style)
  safeSetItem(trashStorageKey(pipeline, owner), JSON.stringify(sanitizeTrashMap(map)), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function readDailyNewCounts(
  style: RecallStyle,
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
): Record<string, number> {
  const owner = normalizeOwnerId(ownerId)
  const pipeline = recallPipelineOf(style)
  try {
    const direct = safeGetItem(dailyNewStorageKey(pipeline, owner), storage)
    if (direct !== null) {
      return sanitizeCountMap(JSON.parse(direct) as unknown)
    }
    if (owner === DEFAULT_OWNER_ID) {
      const legacy = safeGetItem(legacyDailyNewStorageKey(pipeline), storage)
      if (legacy !== null) {
        return sanitizeCountMap(JSON.parse(legacy) as unknown)
      }
    }
  } catch {
    // Ignore malformed daily-new cache.
  }
  return {}
}

export function writeDailyNewCounts(
  style: RecallStyle,
  map: Record<string, number>,
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
) {
  const owner = normalizeOwnerId(ownerId)
  const pipeline = recallPipelineOf(style)
  safeSetItem(dailyNewStorageKey(pipeline, owner), JSON.stringify(sanitizeCountMap(map)), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function readDailyActivity(
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
): Record<string, number> {
  const owner = normalizeOwnerId(ownerId)
  try {
    const direct = safeGetItem(dailyActivityStorageKey(owner), storage)
    if (direct !== null) {
      return sanitizeCountMap(JSON.parse(direct) as unknown)
    }
    if (owner === DEFAULT_OWNER_ID) {
      const legacy = safeGetItem(LEGACY_DAILY_ACTIVITY_KEY, storage)
      if (legacy !== null) {
        return sanitizeCountMap(JSON.parse(legacy) as unknown)
      }
    }
  } catch {
    // Ignore malformed activity cache.
  }
  return {}
}

export function writeDailyActivity(
  map: Record<string, number>,
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
) {
  const owner = normalizeOwnerId(ownerId)
  safeSetItem(dailyActivityStorageKey(owner), JSON.stringify(sanitizeCountMap(map)), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function recordDailyActivity(
  delta = 1,
  ownerId = DEFAULT_OWNER_ID,
  now = new Date(),
  storage?: StorageLike,
): Record<string, number> {
  const owner = normalizeOwnerId(ownerId)
  const current = readDailyActivity(owner, storage)
  const today = localDateKey(now)
  const prev = Object.hasOwn(current, today) ? current[today] : 0
  const inc = Number.isFinite(delta) && delta > 0 ? Math.floor(delta) : 0
  const next: Record<string, number> = { ...current, [today]: prev + inc }
  writeDailyActivity(next, owner, storage)
  return next
}

export function readUiPrefs(ownerId = DEFAULT_OWNER_ID, storage?: StorageLike): UiPrefs {
  const owner = normalizeOwnerId(ownerId)
  try {
    const direct = safeGetItem(uiPrefsStorageKey(owner), storage)
    if (direct !== null) {
      return sanitizeUiPrefs(JSON.parse(direct) as unknown)
    }
    if (owner === DEFAULT_OWNER_ID) {
      const legacyRaw: Record<string, unknown> = {}
      const lastPassageId = safeGetItem(LEGACY_LAST_PASSAGE_KEY, storage)
      if (lastPassageId) legacyRaw.lastPassageId = lastPassageId
      const source = safeGetItem(LEGACY_SOURCE_KEY, storage)
      if (source) legacyRaw.source = source
      const layout = safeGetItem(LEGACY_LAYOUT_KEY, storage)
      if (layout) legacyRaw.layout = layout
      const grouping = safeGetItem(LEGACY_GROUPING_KEY, storage)
      if (grouping) legacyRaw.grouping = grouping
      const recallStyle = safeGetItem(LEGACY_RECALL_STYLE_KEY, storage)
      if (recallStyle) legacyRaw.recallStyle = recallStyle
      const titleLang = safeGetItem(LEGACY_TITLE_LANG_KEY, storage)
      if (titleLang) legacyRaw.titleLang = titleLang
      return sanitizeUiPrefs(legacyRaw)
    }
  } catch {
    // Ignore malformed UI prefs cache.
  }
  return {}
}

export function writeUiPrefs(prefs: UiPrefs, ownerId = DEFAULT_OWNER_ID, storage?: StorageLike) {
  const owner = normalizeOwnerId(ownerId)
  safeSetItem(uiPrefsStorageKey(owner), JSON.stringify(sanitizeUiPrefs(prefs)), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function readTutorialSeenVersion(
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
): number {
  const owner = normalizeOwnerId(ownerId)
  const direct = safeGetItem(tutorialSeenStorageKey(owner), storage)
  const rawStr =
    direct !== null
      ? direct
      : owner === DEFAULT_OWNER_ID
        ? safeGetItem(LEGACY_TUTORIAL_SEEN_KEY, storage)
        : null
  const num = Number(rawStr)
  if (Number.isInteger(num) && num >= 0) return num
  return 0
}

export function writeTutorialSeenVersion(
  version: number,
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
) {
  const owner = normalizeOwnerId(ownerId)
  const clean = Number.isInteger(version) && version >= 0 ? version : 0
  safeSetItem(tutorialSeenStorageKey(owner), String(clean), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function readSeenTitleIds(ownerId = DEFAULT_OWNER_ID, storage?: StorageLike): string[] {
  const owner = normalizeOwnerId(ownerId)
  try {
    const direct = safeGetItem(seenTitleIdsStorageKey(owner), storage)
    if (direct !== null) {
      return sanitizeSeenTitleIds(JSON.parse(direct) as unknown)
    }
    if (owner === DEFAULT_OWNER_ID) {
      const legacy = safeGetItem(LEGACY_SEEN_TITLES_KEY, storage)
      if (legacy !== null) {
        return sanitizeSeenTitleIds(JSON.parse(legacy) as unknown)
      }
    }
  } catch {
    // Ignore malformed seen titles cache.
  }
  return []
}

export function writeSeenTitleIds(
  ids: string[],
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
) {
  const owner = normalizeOwnerId(ownerId)
  safeSetItem(seenTitleIdsStorageKey(owner), JSON.stringify(sanitizeSeenTitleIds(ids)), storage)
  touchOwnerUpdatedAt(owner, new Date(), storage)
}

export function listOwnerRecallPassageIds(
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
): string[] {
  const owner = normalizeOwnerId(ownerId)
  const keys = safeListKeys(storage)
  const prefixes = [
    `readon-fsrs:recall-meaning:${owner}:`,
    `readon-fsrs:recall-cloze:${owner}:`,
  ]
  if (owner === DEFAULT_OWNER_ID) {
    prefixes.push(`readon-fsrs-anki:${owner}:`)
  }
  const passageIds = new Set<string>()
  for (const key of keys) {
    for (const prefix of prefixes) {
      if (key.startsWith(prefix)) {
        const passageId = key.slice(prefix.length)
        if (isSafeKey(passageId)) {
          passageIds.add(passageId)
        }
      }
    }
  }
  return Array.from(passageIds).sort((a, b) => a.localeCompare(b))
}

export function exportOwnerSnapshot(
  ownerId = DEFAULT_OWNER_ID,
  knownPassageIds?: readonly string[],
  storage?: StorageLike,
): SyncSnapshot {
  const owner = normalizeOwnerId(ownerId)

  const userState: UserStatePayload = {
    userGrade: readUserGrade(owner, storage),
    tutorialSeenVersion: readTutorialSeenVersion(owner, storage),
    uiPrefs: readUiPrefs(owner, storage),
    customFocus: {
      'recall-meaning': readPipelineCustomFocus('meaning', owner, storage),
      'recall-cloze': readPipelineCustomFocus('cloze', owner, storage),
    },
    trash: {
      'recall-meaning': readPipelineTrash('meaning', owner, storage),
      'recall-cloze': readPipelineTrash('cloze', owner, storage),
    },
    dailyNew: {
      'recall-meaning': readDailyNewCounts('meaning', owner, storage),
      'recall-cloze': readDailyNewCounts('cloze', owner, storage),
    },
    dailyActivity: readDailyActivity(owner, storage),
    seenTitleIds: readSeenTitleIds(owner, storage),
  }

  const passageIdSet = new Set<string>(listOwnerRecallPassageIds(owner, storage))
  if (knownPassageIds) {
    for (const pid of knownPassageIds) {
      if (isSafeKey(pid)) passageIdSet.add(pid)
    }
  }
  const sortedPassageIds = Array.from(passageIdSet).sort((a, b) => a.localeCompare(b))

  const fsrsStates: FsrsStateSlice[] = []

  for (const style of ['meaning', 'cloze'] as const) {
    const pipeline = recallPipelineOf(style)
    for (const passageId of sortedPassageIds) {
      const prog = readStoredRecallProgress(style, owner, passageId, storage)
      if (prog && Object.keys(prog.cards).length > 0) {
        fsrsStates.push({
          pipeline,
          scopeId: passageId,
          updatedAt: prog.updatedAt,
          cards: prog.cards,
        })
      }
    }
  }

  const globalPipelines: Array<{ pipeline: PipelineId; rawKey: string }> = [
    { pipeline: 'title-en', rawKey: titleStorageKey('title-en', owner) },
    { pipeline: 'title-ko', rawKey: titleStorageKey('title-ko', owner) },
    { pipeline: 'vocab-transform', rawKey: vocabStorageKey(owner) },
    { pipeline: 'arrange', rawKey: arrangeStorageKey(owner) },
  ]

  for (const { pipeline, rawKey } of globalPipelines) {
    const prog = parseProgress(safeGetItem(rawKey, storage))
    if (prog && Object.keys(prog.cards).length > 0) {
      fsrsStates.push({
        pipeline,
        scopeId: 'global',
        updatedAt: prog.updatedAt,
        cards: prog.cards,
      })
    }
  }

  let updatedAt = readOwnerUpdatedAt(owner, storage)
  for (const slice of fsrsStates) {
    updatedAt = maxIsoTimestamp(updatedAt, slice.updatedAt)
  }

  return {
    updatedAt,
    userState,
    fsrsStates,
  }
}

export function importOwnerSnapshot(
  snapshot: SyncSnapshot,
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
): void {
  const owner = normalizeOwnerId(ownerId)

  safeSetItem(userGradeStorageKey(owner), String(snapshot.userState.userGrade), storage)
  safeSetItem(
    tutorialSeenStorageKey(owner),
    String(
      Number.isInteger(snapshot.userState.tutorialSeenVersion) &&
        snapshot.userState.tutorialSeenVersion >= 0
        ? snapshot.userState.tutorialSeenVersion
        : 0,
    ),
    storage,
  )
  safeSetItem(
    uiPrefsStorageKey(owner),
    JSON.stringify(sanitizeUiPrefs(snapshot.userState.uiPrefs)),
    storage,
  )
  safeSetItem(
    customFocusStorageKey('recall-meaning', owner),
    JSON.stringify(sanitizeCustomFocusMap(snapshot.userState.customFocus['recall-meaning'])),
    storage,
  )
  safeSetItem(
    customFocusStorageKey('recall-cloze', owner),
    JSON.stringify(sanitizeCustomFocusMap(snapshot.userState.customFocus['recall-cloze'])),
    storage,
  )
  safeSetItem(
    trashStorageKey('recall-meaning', owner),
    JSON.stringify(sanitizeTrashMap(snapshot.userState.trash['recall-meaning'])),
    storage,
  )
  safeSetItem(
    trashStorageKey('recall-cloze', owner),
    JSON.stringify(sanitizeTrashMap(snapshot.userState.trash['recall-cloze'])),
    storage,
  )
  safeSetItem(
    dailyNewStorageKey('recall-meaning', owner),
    JSON.stringify(sanitizeCountMap(snapshot.userState.dailyNew['recall-meaning'])),
    storage,
  )
  safeSetItem(
    dailyNewStorageKey('recall-cloze', owner),
    JSON.stringify(sanitizeCountMap(snapshot.userState.dailyNew['recall-cloze'])),
    storage,
  )
  safeSetItem(
    dailyActivityStorageKey(owner),
    JSON.stringify(sanitizeCountMap(snapshot.userState.dailyActivity)),
    storage,
  )
  safeSetItem(
    seenTitleIdsStorageKey(owner),
    JSON.stringify(sanitizeSeenTitleIds(snapshot.userState.seenTitleIds)),
    storage,
  )

  for (const slice of snapshot.fsrsStates) {
    const progress: AnkiProgress = {
      algorithmVersion: 'fsrs-v6-default',
      updatedAt:
        parseValidTimestamp(slice.updatedAt) !== null
          ? new Date(Date.parse(slice.updatedAt)).toISOString()
          : EPOCH_ISO,
      cards: sanitizeCardMap(slice.cards),
    }

    if (slice.pipeline === 'recall-meaning' || slice.pipeline === 'recall-cloze') {
      if (!isSafeKey(slice.scopeId)) continue
      safeSetItem(
        recallStorageKey(slice.pipeline, owner, slice.scopeId),
        JSON.stringify(progress),
        storage,
      )
    } else if (slice.pipeline === 'title-en' || slice.pipeline === 'title-ko') {
      safeSetItem(titleStorageKey(slice.pipeline, owner), JSON.stringify(progress), storage)
    } else if (slice.pipeline === 'vocab-transform') {
      safeSetItem(vocabStorageKey(owner), JSON.stringify(progress), storage)
    } else if (slice.pipeline === 'arrange') {
      safeSetItem(arrangeStorageKey(owner), JSON.stringify(progress), storage)
    }
  }

  const normalizedUpdatedAt =
    parseValidTimestamp(snapshot.updatedAt) !== null
      ? new Date(Date.parse(snapshot.updatedAt)).toISOString()
      : EPOCH_ISO
  safeSetItem(ownerUpdatedAtStorageKey(owner), normalizedUpdatedAt, storage)
}

export function hasOwnerStudyData(
  ownerId = DEFAULT_OWNER_ID,
  storage?: StorageLike,
): boolean {
  const owner = normalizeOwnerId(ownerId)
  const snapshot = exportOwnerSnapshot(owner, undefined, storage)

  if (snapshot.fsrsStates.some((slice) => Object.keys(slice.cards).length > 0)) {
    return true
  }
  if (Object.values(snapshot.userState.dailyActivity).some((count) => count > 0)) {
    return true
  }
  if (
    Object.values(snapshot.userState.dailyNew['recall-meaning']).some((count) => count > 0) ||
    Object.values(snapshot.userState.dailyNew['recall-cloze']).some((count) => count > 0)
  ) {
    return true
  }
  if (
    Object.values(snapshot.userState.customFocus['recall-meaning']).some((list) => list.length > 0) ||
    Object.values(snapshot.userState.customFocus['recall-cloze']).some((list) => list.length > 0)
  ) {
    return true
  }
  if (
    Object.values(snapshot.userState.trash['recall-meaning']).some((list) => list.length > 0) ||
    Object.values(snapshot.userState.trash['recall-cloze']).some((list) => list.length > 0)
  ) {
    return true
  }
  if (snapshot.userState.seenTitleIds.length > 0) {
    return true
  }
  if (snapshot.userState.tutorialSeenVersion > 0) {
    return true
  }
  if (Object.keys(snapshot.userState.uiPrefs).length > 0) {
    return true
  }
  if (snapshot.userState.userGrade !== 4) {
    return true
  }
  if (safeGetItem(userGradeStorageKey(owner), storage) !== null) {
    return true
  }
  if (owner === DEFAULT_OWNER_ID && safeGetItem(LEGACY_USER_GRADE_KEY, storage) !== null) {
    return true
  }
  return false
}

export function clearOwnerData(
  ownerId = DEFAULT_OWNER_ID,
  options: { includeLegacyUnscoped?: boolean; storage?: StorageLike } = {},
): void {
  const owner = normalizeOwnerId(ownerId)
  const storage = options.storage
  const keys = safeListKeys(storage)

  const exactKeys = new Set<string>([
    userGradeStorageKey(owner),
    customFocusStorageKey('recall-meaning', owner),
    customFocusStorageKey('recall-cloze', owner),
    trashStorageKey('recall-meaning', owner),
    trashStorageKey('recall-cloze', owner),
    dailyNewStorageKey('recall-meaning', owner),
    dailyNewStorageKey('recall-cloze', owner),
    dailyActivityStorageKey(owner),
    uiPrefsStorageKey(owner),
    tutorialSeenStorageKey(owner),
    seenTitleIdsStorageKey(owner),
    ownerUpdatedAtStorageKey(owner),
    titleStorageKey('title-en', owner),
    titleStorageKey('title-ko', owner),
    vocabStorageKey(owner),
    arrangeStorageKey(owner),
  ])

  const prefixes = [
    `readon-fsrs:recall-meaning:${owner}:`,
    `readon-fsrs:recall-cloze:${owner}:`,
  ]

  if (options.includeLegacyUnscoped && owner === DEFAULT_OWNER_ID) {
    exactKeys.add(LEGACY_USER_GRADE_KEY)
    exactKeys.add(LEGACY_CUSTOM_FOCUS_KEY)
    exactKeys.add(legacyCustomFocusStorageKey('recall-meaning'))
    exactKeys.add(legacyCustomFocusStorageKey('recall-cloze'))
    exactKeys.add(legacyTrashStorageKey('recall-meaning'))
    exactKeys.add(legacyTrashStorageKey('recall-cloze'))
    exactKeys.add(legacyDailyNewStorageKey('recall-meaning'))
    exactKeys.add(legacyDailyNewStorageKey('recall-cloze'))
    exactKeys.add(LEGACY_DAILY_ACTIVITY_KEY)
    exactKeys.add(LEGACY_TUTORIAL_SEEN_KEY)
    exactKeys.add(LEGACY_SEEN_TITLES_KEY)
    exactKeys.add(LEGACY_LAST_PASSAGE_KEY)
    exactKeys.add(LEGACY_SOURCE_KEY)
    exactKeys.add(LEGACY_LAYOUT_KEY)
    exactKeys.add(LEGACY_GROUPING_KEY)
    exactKeys.add(LEGACY_RECALL_STYLE_KEY)
    exactKeys.add(LEGACY_TITLE_LANG_KEY)
    prefixes.push(`readon-fsrs-anki:${owner}:`)
  }

  for (const key of exactKeys) {
    safeRemoveItem(key, storage)
  }
  for (const key of keys) {
    if (prefixes.some((p) => key.startsWith(p))) {
      safeRemoveItem(key, storage)
    }
  }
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
    for (const focus of [...sentence.focus, ...(sentence.teacherFocus ?? [])]) {
      if (focus.phrase && sentence.en.includes(focus.phrase)) {
        cards.push({
          cardId: baseFocusId(passage.id, sentenceIndex, focus),
          pipeline,
          sentenceIndex,
          phrase: focus.phrase,
          meaning: focus.meaning,
          grade: focusGrade(focus),
          isKeyword: focus.isKeyword,
          teacher: focus.teacher,
        })
      }
    }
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
    (card) => !trashSet.has(card.cardId) && (card.custom || card.teacher || card.grade <= userGrade),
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
function getOwnCard(
  progress: AnkiProgress | undefined,
  cardId: string,
): AnkiProgress['cards'][string] | undefined {
  if (!progress || !Object.hasOwn(progress.cards, cardId)) return undefined
  return progress.cards[cardId]
}

export function pickNextDueRecallIndex(
  cards: RecallCard[],
  progress: AnkiProgress | undefined,
  dailyNewUsed = 0,
  now = new Date(),
  fallbackIndex = 0,
): number {
  if (cards.length === 0) return 0

  // Priority 1: overdue/due existing review cards
  let bestReviewIdx = -1
  let bestReviewTime = Infinity
  cards.forEach((item, idx) => {
    const state = getOwnCard(progress, item.cardId)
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
    const firstNew = cards.findIndex((item) => !getOwnCard(progress, item.cardId))
    if (firstNew >= 0) return firstNew
  }

  return fallbackIndex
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

  const due = pool.filter((c) => isCardDue(getOwnCard(progress, c.cardId), now))
  if (due.length > 0) {
    const overdue = due.filter((c) => Boolean(getOwnCard(progress, c.cardId)))
    if (overdue.length > 0) {
      overdue.sort(
        (a, b) =>
          Date.parse(getOwnCard(progress, a.cardId)!.due) -
          Date.parse(getOwnCard(progress, b.cardId)!.due),
      )
      return overdue[0].passageIndex
    }
    return due[Math.floor(Math.random() * due.length)].passageIndex
  }

  const sorted = pool.slice().sort((a, b) => {
    const ta = Date.parse(getOwnCard(progress, a.cardId)?.due ?? '') || 0
    const tb = Date.parse(getOwnCard(progress, b.cardId)?.due ?? '') || 0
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

  const due = pool.filter((c) => isCardDue(getOwnCard(progress, c.cardId), now))
  if (due.length > 0) {
    const overdue = due.filter((c) => Boolean(getOwnCard(progress, c.cardId)))
    if (overdue.length > 0) {
      overdue.sort(
        (a, b) =>
          Date.parse(getOwnCard(progress, a.cardId)!.due) -
          Date.parse(getOwnCard(progress, b.cardId)!.due),
      )
      return overdue[0].idx
    }
    return due[Math.floor(Math.random() * due.length)].idx
  }

  const sorted = pool.slice().sort((a, b) => {
    const ta = Date.parse(getOwnCard(progress, a.cardId)?.due ?? '') || 0
    const tb = Date.parse(getOwnCard(progress, b.cardId)?.due ?? '') || 0
    return ta - tb
  })
  return sorted[0]?.idx ?? 0
}
