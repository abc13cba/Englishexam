import { authenticateRequest } from './auth.ts'
import { isCramStyle, isReviewMode } from '../src/lib/reviewMode.ts'
import {
  ApiError,
  RECALL_PIPELINES,
  VALID_PIPELINES,
  jsonResponse,
  parseJsonBody,
  type CustomFocusUnit,
  type D1Database,
  type Env,
  type FsrsStateSlice,
  type PipelineId,
  type RecallPipelineId,
  type SerializedFsrsCard,
  type SyncSnapshot,
  type UiPrefs,
  type UserStatePayload,
  type VocabGrade,
} from './types.ts'

export const EPOCH_ISO = '1970-01-01T00:00:00.000Z'
export const MAX_SYNC_BODY_BYTES = 2 * 1024 * 1024 // 2 MB

const MAX_FSRS_SLICES = 500
const MAX_CARDS_PER_SLICE = 5_000
const VALID_PIPELINE_SET = new Set<string>(VALID_PIPELINES)
const RECALL_PIPELINE_SET = new Set<string>(RECALL_PIPELINES)
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

const VALID_SOURCES = new Set(['모의고사', '교과서'])
const VALID_LAYOUTS = new Set(['lr', 'tb'])
const VALID_GROUPINGS = new Set(['paired', 'separate'])
const VALID_RECALL_STYLES = new Set(['meaning', 'cloze'])
const VALID_TITLE_LANGS = new Set(['en', 'ko'])

interface UserStateRow {
  user_grade: number
  tutorial_seen_version: number
  ui_prefs_json: string
  custom_focus_json: string
  trash_json: string
  daily_new_json: string
  daily_activity_json: string
  seen_title_ids_json: string
  updated_at: string
}

interface FsrsStateRow {
  pipeline: string
  scope_id: string
  cards_json: string
  updated_at: string
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isSafeKey(key: string): boolean {
  return key.length > 0 && key.length <= 256 && !FORBIDDEN_KEYS.has(key)
}

function parseValidTimestamp(iso: string | undefined): number | null {
  if (typeof iso !== 'string' || iso.length === 0) return null
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? null : ms
}

function maxIsoTimestamp(a: string, b: string): string {
  const ma = parseValidTimestamp(a) ?? 0
  const mb = parseValidTimestamp(b) ?? 0
  return new Date(Math.max(ma, mb)).toISOString()
}

function safeJsonParse(raw: string | null | undefined, fallback: unknown): unknown {
  if (typeof raw !== 'string' || raw.length === 0) return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function createDefaultUserState(): UserStatePayload {
  return {
    userGrade: 4,
    tutorialSeenVersion: 0,
    uiPrefs: {},
    customFocus: { 'recall-meaning': {}, 'recall-cloze': {} },
    trash: { 'recall-meaning': {}, 'recall-cloze': {} },
    dailyNew: { 'recall-meaning': {}, 'recall-cloze': {} },
    dailyActivity: {},
    seenTitleIds: [],
  }
}

export function createDefaultSyncSnapshot(updatedAt = EPOCH_ISO): SyncSnapshot {
  return {
    updatedAt,
    userState: createDefaultUserState(),
    fsrsStates: [],
  }
}

function normalizeVocabGrade(raw: unknown): VocabGrade {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= 5) {
    return raw as VocabGrade
  }
  return 4
}

function normalizeUiPrefs(raw: unknown): UiPrefs {
  const out: UiPrefs = {}
  if (!isPlainObject(raw)) return out

  if (
    typeof raw.lastPassageId === 'string' &&
    raw.lastPassageId.trim().length > 0 &&
    raw.lastPassageId.length <= 128
  ) {
    out.lastPassageId = raw.lastPassageId.trim()
  }
  if (typeof raw.source === 'string' && VALID_SOURCES.has(raw.source)) {
    out.source = raw.source as UiPrefs['source']
  }
  if (typeof raw.layout === 'string' && VALID_LAYOUTS.has(raw.layout)) {
    out.layout = raw.layout as UiPrefs['layout']
  }
  if (typeof raw.grouping === 'string' && VALID_GROUPINGS.has(raw.grouping)) {
    out.grouping = raw.grouping as UiPrefs['grouping']
  }
  if (typeof raw.recallStyle === 'string' && VALID_RECALL_STYLES.has(raw.recallStyle)) {
    out.recallStyle = raw.recallStyle as UiPrefs['recallStyle']
  }
  if (typeof raw.titleLang === 'string' && VALID_TITLE_LANGS.has(raw.titleLang)) {
    out.titleLang = raw.titleLang as UiPrefs['titleLang']
  }
  if (isReviewMode(raw.reviewMode)) out.reviewMode = raw.reviewMode
  if (isCramStyle(raw.cramStyle)) out.cramStyle = raw.cramStyle
  if (typeof raw.showNumbers === 'boolean') {
    out.showNumbers = raw.showNumbers
  }
  if (typeof raw.showStudyExpressions === 'boolean') {
    out.showStudyExpressions = raw.showStudyExpressions
  }
  if (
    typeof raw.ttsRate === 'number' &&
    Number.isFinite(raw.ttsRate) &&
    raw.ttsRate >= 0.5 &&
    raw.ttsRate <= 2.0
  ) {
    out.ttsRate = raw.ttsRate
  }

  return out
}

function normalizeCountMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!isPlainObject(raw)) return out
  for (const [k, v] of Object.entries(raw)) {
    if (!isSafeKey(k)) continue
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[k] = v
    }
  }
  return out
}

function normalizeCustomFocusByStyle(raw: unknown): Record<string, CustomFocusUnit[]> {
  const out: Record<string, CustomFocusUnit[]> = {}
  if (!isPlainObject(raw)) return out

  for (const [passageId, items] of Object.entries(raw)) {
    if (!isSafeKey(passageId) || !Array.isArray(items)) continue
    const byId = new Map<string, CustomFocusUnit>()
    for (const item of items) {
      if (!isPlainObject(item)) continue
      if (typeof item.id !== 'string' || item.id.trim().length === 0) continue
      if (
        typeof item.sentenceIndex !== 'number' ||
        !Number.isInteger(item.sentenceIndex) ||
        item.sentenceIndex < 0
      ) {
        continue
      }
      if (typeof item.phrase !== 'string' || item.phrase.length === 0) continue
      if (typeof item.meaning !== 'string') continue

      const normalized: CustomFocusUnit = {
        id: item.id.trim(),
        sentenceIndex: item.sentenceIndex,
        phrase: item.phrase,
        meaning: item.meaning,
      }
      // Keep last occurrence if duplicate id exists within the same array
      if (byId.has(normalized.id)) {
        byId.delete(normalized.id)
      }
      byId.set(normalized.id, normalized)
    }

    if (byId.size > 0) {
      out[passageId] = Array.from(byId.values())
    }
  }

  return out
}

function normalizeCustomFocus(raw: unknown): UserStatePayload['customFocus'] {
  const obj = isPlainObject(raw) ? raw : {}
  return {
    'recall-meaning': normalizeCustomFocusByStyle(
      Object.hasOwn(obj, 'recall-meaning') ? obj['recall-meaning'] : undefined,
    ),
    'recall-cloze': normalizeCustomFocusByStyle(
      Object.hasOwn(obj, 'recall-cloze') ? obj['recall-cloze'] : undefined,
    ),
  }
}

function normalizeTrashByStyle(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  if (!isPlainObject(raw)) return out

  for (const [passageId, ids] of Object.entries(raw)) {
    if (!isSafeKey(passageId) || !Array.isArray(ids)) continue
    const seen = new Set<string>()
    const clean: string[] = []
    for (const id of ids) {
      if (typeof id !== 'string') continue
      const trimmed = id.trim()
      if (trimmed.length === 0 || seen.has(trimmed)) continue
      seen.add(trimmed)
      clean.push(trimmed)
    }
    if (clean.length > 0) {
      out[passageId] = clean
    }
  }

  return out
}

function normalizeTrash(raw: unknown): UserStatePayload['trash'] {
  const obj = isPlainObject(raw) ? raw : {}
  return {
    'recall-meaning': normalizeTrashByStyle(
      Object.hasOwn(obj, 'recall-meaning') ? obj['recall-meaning'] : undefined,
    ),
    'recall-cloze': normalizeTrashByStyle(
      Object.hasOwn(obj, 'recall-cloze') ? obj['recall-cloze'] : undefined,
    ),
  }
}

function normalizeDailyNew(raw: unknown): UserStatePayload['dailyNew'] {
  const obj = isPlainObject(raw) ? raw : {}
  return {
    'recall-meaning': normalizeCountMap(
      Object.hasOwn(obj, 'recall-meaning') ? obj['recall-meaning'] : undefined,
    ),
    'recall-cloze': normalizeCountMap(
      Object.hasOwn(obj, 'recall-cloze') ? obj['recall-cloze'] : undefined,
    ),
  }
}

function normalizeSeenTitleIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim()
    if (trimmed.length === 0 || seen.has(trimmed)) continue
    seen.add(trimmed)
    out.push(trimmed)
  }
  return out
}

function normalizeUserState(raw: unknown): UserStatePayload {
  const obj = isPlainObject(raw) ? raw : {}
  const tutorialSeenVersion =
    typeof obj.tutorialSeenVersion === 'number' &&
    Number.isFinite(obj.tutorialSeenVersion) &&
    obj.tutorialSeenVersion >= 0
      ? Math.floor(obj.tutorialSeenVersion)
      : 0

  return {
    userGrade: normalizeVocabGrade(obj.userGrade),
    tutorialSeenVersion,
    uiPrefs: normalizeUiPrefs(obj.uiPrefs),
    customFocus: normalizeCustomFocus(obj.customFocus),
    trash: normalizeTrash(obj.trash),
    dailyNew: normalizeDailyNew(obj.dailyNew),
    dailyActivity: normalizeCountMap(obj.dailyActivity),
    seenTitleIds: normalizeSeenTitleIds(obj.seenTitleIds),
  }
}

function isNonNegativeNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0
}

function isNonNegativeInteger(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0
}

function validateFsrsCard(
  raw: unknown,
): { ok: true; card: SerializedFsrsCard } | { ok: false; message: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, message: 'FSRS 카드 항목은 객체여야 합니다.' }
  }

  const dueMs = parseValidTimestamp(
    typeof raw.due === 'string' ? raw.due : undefined,
  )
  if (dueMs === null) {
    return { ok: false, message: 'FSRS 카드의 due 타임스탬프가 올바르지 않습니다.' }
  }

  if (
    !isNonNegativeNumber(raw.stability) ||
    !isNonNegativeNumber(raw.difficulty) ||
    !isNonNegativeNumber(raw.elapsed_days) ||
    !isNonNegativeNumber(raw.scheduled_days) ||
    !isNonNegativeInteger(raw.reps) ||
    !isNonNegativeInteger(raw.lapses) ||
    !isNonNegativeInteger(raw.state) ||
    raw.state > 3
  ) {
    return { ok: false, message: 'FSRS 카드의 숫자 필드가 올바르지 않습니다.' }
  }

  let learningSteps = 0
  if (raw.learning_steps !== undefined && raw.learning_steps !== null) {
    if (!isNonNegativeInteger(raw.learning_steps)) {
      return { ok: false, message: 'FSRS 카드의 learning_steps 필드가 올바르지 않습니다.' }
    }
    learningSteps = raw.learning_steps
  }

  const card: SerializedFsrsCard = {
    due: new Date(dueMs).toISOString(),
    stability: raw.stability,
    difficulty: raw.difficulty,
    elapsed_days: raw.elapsed_days,
    scheduled_days: raw.scheduled_days,
    learning_steps: learningSteps,
    reps: raw.reps,
    lapses: raw.lapses,
    state: raw.state,
  }

  if (raw.last_review !== undefined && raw.last_review !== null) {
    if (typeof raw.last_review !== 'string') {
      return { ok: false, message: 'FSRS 카드의 last_review는 ISO 문자열이어야 합니다.' }
    }
    const lastReviewMs = parseValidTimestamp(raw.last_review)
    if (lastReviewMs === null) {
      return {
        ok: false,
        message: 'FSRS 카드의 last_review 타임스탬프가 올바르지 않습니다.',
      }
    }
    card.last_review = new Date(lastReviewMs).toISOString()
  }

  return { ok: true, card }
}

function normalizeStoredCards(raw: unknown): Record<string, SerializedFsrsCard> {
  const out: Record<string, SerializedFsrsCard> = {}
  if (!isPlainObject(raw)) return out
  for (const [cardId, rawCard] of Object.entries(raw)) {
    if (!isSafeKey(cardId)) continue
    const validated = validateFsrsCard(rawCard)
    if (validated.ok) {
      out[cardId] = validated.card
    }
  }
  return out
}

function cloneCard(card: SerializedFsrsCard): SerializedFsrsCard {
  const out: SerializedFsrsCard = {
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
  }
  if (card.last_review !== undefined) {
    out.last_review = card.last_review
  }
  return out
}

export function mergeFsrsCard(
  existing: SerializedFsrsCard,
  incoming: SerializedFsrsCard,
): SerializedFsrsCard {
  const existingReview = parseValidTimestamp(existing.last_review)
  const incomingReview = parseValidTimestamp(incoming.last_review)

  // 1. Valid last_review beats missing last_review
  if (incomingReview !== null && existingReview === null) return cloneCard(incoming)
  if (existingReview !== null && incomingReview === null) return cloneCard(existing)

  // 2. Newer last_review wins
  if (
    incomingReview !== null &&
    existingReview !== null &&
    incomingReview !== existingReview
  ) {
    return cloneCard(incomingReview > existingReview ? incoming : existing)
  }

  // 3. Tie-breaker 1: higher reps
  if (incoming.reps !== existing.reps) {
    return cloneCard(incoming.reps > existing.reps ? incoming : existing)
  }

  // 4. Tie-breaker 2: higher lapses
  if (incoming.lapses !== existing.lapses) {
    return cloneCard(incoming.lapses > existing.lapses ? incoming : existing)
  }

  // 5. When both lack last_review, tie-break by later due date
  if (incomingReview === null && existingReview === null) {
    const existingDue = parseValidTimestamp(existing.due)
    const incomingDue = parseValidTimestamp(incoming.due)
    if (incomingDue !== null && existingDue === null) return cloneCard(incoming)
    if (existingDue !== null && incomingDue === null) return cloneCard(existing)
    if (incomingDue !== null && existingDue !== null && incomingDue !== existingDue) {
      return cloneCard(incomingDue > existingDue ? incoming : existing)
    }
  }

  // 6. Final deterministic tie-breaker: incoming wins
  return cloneCard(incoming)
}

export function mergeFsrsCards(
  existing: Record<string, SerializedFsrsCard>,
  incoming: Record<string, SerializedFsrsCard>,
): Record<string, SerializedFsrsCard> {
  const merged: Record<string, SerializedFsrsCard> = {}
  for (const [cardId, card] of Object.entries(existing)) {
    if (!isSafeKey(cardId)) continue
    merged[cardId] = cloneCard(card)
  }
  for (const [cardId, card] of Object.entries(incoming)) {
    if (!isSafeKey(cardId)) continue
    merged[cardId] = Object.hasOwn(merged, cardId)
      ? mergeFsrsCard(merged[cardId], card)
      : cloneCard(card)
  }
  return merged
}

function sortFsrsSlices(slices: FsrsStateSlice[]): FsrsStateSlice[] {
  return slices.sort((a, b) => {
    const pa = VALID_PIPELINES.indexOf(a.pipeline)
    const pb = VALID_PIPELINES.indexOf(b.pipeline)
    if (pa !== pb) return pa - pb
    return a.scopeId.localeCompare(b.scopeId)
  })
}

function upsertFsrsSlice(
  byKey: Map<string, FsrsStateSlice>,
  slice: FsrsStateSlice,
): void {
  const key = `${slice.pipeline}\0${slice.scopeId}`
  const prev = byKey.get(key)
  if (!prev) {
    byKey.set(key, {
      pipeline: slice.pipeline,
      scopeId: slice.scopeId,
      updatedAt: slice.updatedAt,
      cards: mergeFsrsCards({}, slice.cards),
    })
  } else {
    byKey.set(key, {
      pipeline: slice.pipeline,
      scopeId: slice.scopeId,
      updatedAt: maxIsoTimestamp(prev.updatedAt, slice.updatedAt),
      cards: mergeFsrsCards(prev.cards, slice.cards),
    })
  }
}

export function mergeFsrsStates(
  existing: FsrsStateSlice[],
  incoming: FsrsStateSlice[],
): FsrsStateSlice[] {
  const byKey = new Map<string, FsrsStateSlice>()

  for (const slice of existing) {
    upsertFsrsSlice(byKey, slice)
  }

  for (const slice of incoming) {
    upsertFsrsSlice(byKey, slice)
  }

  return sortFsrsSlices(Array.from(byKey.values()))
}

export function validateAndNormalizeSyncSnapshot(
  input: unknown,
): { ok: true; snapshot: SyncSnapshot } | { ok: false; message: string } {
  if (!isPlainObject(input)) {
    return { ok: false, message: '동기화 페이로드는 JSON 객체여야 합니다.' }
  }

  if (typeof input.updatedAt !== 'string') {
    return { ok: false, message: 'updatedAt 타임스탬프 문자열이 필요합니다.' }
  }
  const updatedAtMs = parseValidTimestamp(input.updatedAt)
  if (updatedAtMs === null) {
    return { ok: false, message: 'updatedAt 타임스탬프 형식이 올바르지 않습니다.' }
  }
  const normalizedUpdatedAt = new Date(updatedAtMs).toISOString()

  if (!isPlainObject(input.userState)) {
    return { ok: false, message: 'userState 객체가 필요합니다.' }
  }

  const rawUserState = input.userState
  if (rawUserState.userGrade !== undefined) {
    if (
      typeof rawUserState.userGrade !== 'number' ||
      !Number.isInteger(rawUserState.userGrade) ||
      rawUserState.userGrade < 1 ||
      rawUserState.userGrade > 5
    ) {
      return { ok: false, message: 'userState.userGrade는 1~5 사이의 정수여야 합니다.' }
    }
  }

  if (rawUserState.tutorialSeenVersion !== undefined) {
    if (!isNonNegativeInteger(rawUserState.tutorialSeenVersion)) {
      return {
        ok: false,
        message: 'userState.tutorialSeenVersion은 0 이상의 정수여야 합니다.',
      }
    }
  }

  if (!Array.isArray(input.fsrsStates)) {
    return { ok: false, message: 'fsrsStates 배열이 필요합니다.' }
  }
  if (input.fsrsStates.length > MAX_FSRS_SLICES) {
    return { ok: false, message: 'fsrsStates 항목 수가 허용 한도를 초과했습니다.' }
  }

  const userState = normalizeUserState(rawUserState)
  const sliceMap = new Map<string, FsrsStateSlice>()

  for (const rawSlice of input.fsrsStates) {
    if (!isPlainObject(rawSlice)) {
      return { ok: false, message: 'fsrsStates 각 항목은 객체여야 합니다.' }
    }

    if (typeof rawSlice.pipeline !== 'string' || !VALID_PIPELINE_SET.has(rawSlice.pipeline)) {
      return { ok: false, message: `지원하지 않는 FSRS 파이프라인입니다: ${String(rawSlice.pipeline)}` }
    }
    const pipeline = rawSlice.pipeline as PipelineId

    if (typeof rawSlice.scopeId !== 'string') {
      return { ok: false, message: 'fsrsStates 항목에 scopeId 문자열이 필요합니다.' }
    }
    const scopeId = rawSlice.scopeId.trim()
    if (!isSafeKey(scopeId) || scopeId.length > 128) {
      return { ok: false, message: '올바르지 않은 scopeId 값입니다.' }
    }
    if (!RECALL_PIPELINE_SET.has(pipeline) && scopeId !== 'global') {
      return {
        ok: false,
        message: `${pipeline} 파이프라인의 scopeId는 'global'이어야 합니다.`,
      }
    }

    let sliceUpdatedAt = normalizedUpdatedAt
    if (rawSlice.updatedAt !== undefined) {
      if (typeof rawSlice.updatedAt !== 'string') {
        return { ok: false, message: 'fsrsStates 항목의 updatedAt이 올바르지 않습니다.' }
      }
      const sliceMs = parseValidTimestamp(rawSlice.updatedAt)
      if (sliceMs === null) {
        return { ok: false, message: 'fsrsStates 항목의 updatedAt 타임스탬프가 올바르지 않습니다.' }
      }
      sliceUpdatedAt = new Date(sliceMs).toISOString()
    }

    if (!isPlainObject(rawSlice.cards)) {
      return { ok: false, message: 'fsrsStates 항목의 cards는 객체여야 합니다.' }
    }

    const entries = Object.entries(rawSlice.cards)
    if (entries.length > MAX_CARDS_PER_SLICE) {
      return { ok: false, message: '단일 FSRS 슬라이스의 카드 수가 한도를 초과했습니다.' }
    }

    const cards: Record<string, SerializedFsrsCard> = {}
    for (const [cardId, rawCard] of entries) {
      if (FORBIDDEN_KEYS.has(cardId)) continue
      if (cardId.trim().length === 0 || cardId.length > 256) {
        return { ok: false, message: '올바르지 않은 FSRS 카드 ID입니다.' }
      }
      const validated = validateFsrsCard(rawCard)
      if (!validated.ok) {
        return validated
      }
      cards[cardId] = validated.card
    }

    const key = `${pipeline}\0${scopeId}`
    const prev = sliceMap.get(key)
    if (!prev) {
      sliceMap.set(key, { pipeline, scopeId, updatedAt: sliceUpdatedAt, cards })
    } else {
      sliceMap.set(key, {
        pipeline,
        scopeId,
        updatedAt: maxIsoTimestamp(prev.updatedAt, sliceUpdatedAt),
        cards: mergeFsrsCards(prev.cards, cards),
      })
    }
  }

  return {
    ok: true,
    snapshot: {
      updatedAt: normalizedUpdatedAt,
      userState,
      fsrsStates: sortFsrsSlices(Array.from(sliceMap.values())),
    },
  }
}

function mergeCountMaps(
  existing: Record<string, number>,
  incoming: Record<string, number>,
): Record<string, number> {
  const merged: Record<string, number> = {}
  const keys = new Set([...Object.keys(existing), ...Object.keys(incoming)])
  for (const key of keys) {
    if (!isSafeKey(key)) continue
    const a = Object.hasOwn(existing, key) ? existing[key] : undefined
    const b = Object.hasOwn(incoming, key) ? incoming[key] : undefined
    const validA = typeof a === 'number' && Number.isFinite(a) && a >= 0 ? a : null
    const validB = typeof b === 'number' && Number.isFinite(b) && b >= 0 ? b : null
    if (validA !== null && validB !== null) {
      merged[key] = Math.max(validA, validB)
    } else if (validA !== null) {
      merged[key] = validA
    } else if (validB !== null) {
      merged[key] = validB
    }
  }
  return merged
}

function mergeCustomFocusByStyle(
  existing: Record<string, CustomFocusUnit[]>,
  incoming: Record<string, CustomFocusUnit[]>,
  incomingIsNewer: boolean,
): Record<string, CustomFocusUnit[]> {
  const merged: Record<string, CustomFocusUnit[]> = {}
  const passageIds = new Set([...Object.keys(existing), ...Object.keys(incoming)])

  for (const passageId of passageIds) {
    if (!isSafeKey(passageId)) continue
    const existingList = Object.hasOwn(existing, passageId) ? existing[passageId] : []
    const incomingList = Object.hasOwn(incoming, passageId) ? incoming[passageId] : []
    const byId = new Map<string, CustomFocusUnit>()

    for (const unit of existingList) {
      byId.set(unit.id, { ...unit })
    }
    for (const unit of incomingList) {
      const prev = byId.get(unit.id)
      if (!prev) {
        byId.set(unit.id, { ...unit })
      } else if (incomingIsNewer) {
        byId.set(unit.id, { ...unit })
      }
    }

    if (byId.size > 0) {
      merged[passageId] = Array.from(byId.values())
    }
  }

  return merged
}

function cloneTrash(
  trash: UserStatePayload['trash'],
): UserStatePayload['trash'] {
  const cloneStyle = (map: Record<string, string[]>): Record<string, string[]> => {
    const out: Record<string, string[]> = {}
    for (const [passageId, ids] of Object.entries(map)) {
      if (!isSafeKey(passageId)) continue
      out[passageId] = [...ids]
    }
    return out
  }
  return {
    'recall-meaning': cloneStyle(trash['recall-meaning']),
    'recall-cloze': cloneStyle(trash['recall-cloze']),
  }
}

function mergeSeenTitleIds(existing: string[], incoming: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of existing) {
    if (!seen.has(id)) {
      seen.add(id)
      out.push(id)
    }
  }
  for (const id of incoming) {
    if (!seen.has(id)) {
      seen.add(id)
      out.push(id)
    }
  }
  return out
}

function mergeUiPrefs(
  existing: UiPrefs,
  incoming: UiPrefs,
  incomingIsNewer: boolean,
): UiPrefs {
  const older = incomingIsNewer ? existing : incoming
  const newer = incomingIsNewer ? incoming : existing
  const out: UiPrefs = {}
  for (const [k, v] of Object.entries(older)) {
    if (isSafeKey(k) && v !== undefined) {
      ;(out as Record<string, unknown>)[k] = v
    }
  }
  for (const [k, v] of Object.entries(newer)) {
    if (isSafeKey(k) && v !== undefined) {
      ;(out as Record<string, unknown>)[k] = v
    }
  }
  return out
}

export function mergeSyncSnapshots(
  existing: SyncSnapshot,
  incoming: SyncSnapshot,
): SyncSnapshot {
  const existingMs = parseValidTimestamp(existing.updatedAt) ?? 0
  const incomingMs = parseValidTimestamp(incoming.updatedAt) ?? 0
  const incomingIsNewer = incomingMs >= existingMs
  const mergedUpdatedAt = new Date(Math.max(existingMs, incomingMs)).toISOString()

  const mergedDailyNew: UserStatePayload['dailyNew'] = {
    'recall-meaning': mergeCountMaps(
      existing.userState.dailyNew['recall-meaning'],
      incoming.userState.dailyNew['recall-meaning'],
    ),
    'recall-cloze': mergeCountMaps(
      existing.userState.dailyNew['recall-cloze'],
      incoming.userState.dailyNew['recall-cloze'],
    ),
  }

  const mergedCustomFocus: UserStatePayload['customFocus'] = {
    'recall-meaning': mergeCustomFocusByStyle(
      existing.userState.customFocus['recall-meaning'],
      incoming.userState.customFocus['recall-meaning'],
      incomingIsNewer,
    ),
    'recall-cloze': mergeCustomFocusByStyle(
      existing.userState.customFocus['recall-cloze'],
      incoming.userState.customFocus['recall-cloze'],
      incomingIsNewer,
    ),
  }

  const mergedUserState: UserStatePayload = {
    userGrade: incomingIsNewer
      ? incoming.userState.userGrade
      : existing.userState.userGrade,
    tutorialSeenVersion: incomingIsNewer
      ? incoming.userState.tutorialSeenVersion
      : existing.userState.tutorialSeenVersion,
    uiPrefs: mergeUiPrefs(
      existing.userState.uiPrefs,
      incoming.userState.uiPrefs,
      incomingIsNewer,
    ),
    customFocus: mergedCustomFocus,
    trash: cloneTrash(
      incomingIsNewer ? incoming.userState.trash : existing.userState.trash,
    ),
    dailyNew: mergedDailyNew,
    dailyActivity: mergeCountMaps(
      existing.userState.dailyActivity,
      incoming.userState.dailyActivity,
    ),
    seenTitleIds: mergeSeenTitleIds(
      existing.userState.seenTitleIds,
      incoming.userState.seenTitleIds,
    ),
  }

  return {
    updatedAt: mergedUpdatedAt,
    userState: mergedUserState,
    fsrsStates: mergeFsrsStates(existing.fsrsStates, incoming.fsrsStates),
  }
}

interface LoadedUserSnapshot {
  snapshot: SyncSnapshot
  stateRow: UserStateRow | null
  fsrsRowsByKey: Map<string, FsrsStateRow>
}

const MAX_SYNC_CAS_ATTEMPTS = 6
const userSyncQueues = new Map<string, Promise<void>>()

async function withUserSyncLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const prev = userSyncQueues.get(userId) ?? Promise.resolve()
  let release!: () => void
  const current = new Promise<void>((resolve) => {
    release = resolve
  })
  const tail = prev.then(() => current)
  userSyncQueues.set(userId, tail)
  try {
    await prev
    return await fn()
  } finally {
    release()
    if (userSyncQueues.get(userId) === tail) {
      userSyncQueues.delete(userId)
    }
  }
}

async function loadUserSnapshotWithRaw(
  db: D1Database,
  userId: string,
): Promise<LoadedUserSnapshot> {
  const [stateRes, fsrsRes] = await db.batch([
    db
      .prepare(
        `SELECT user_grade, tutorial_seen_version, ui_prefs_json,
                custom_focus_json, trash_json, daily_new_json,
                daily_activity_json, seen_title_ids_json, updated_at
         FROM user_state
         WHERE user_id = ?`,
      )
      .bind(userId),
    db
      .prepare(
        `SELECT pipeline, scope_id, cards_json, updated_at
         FROM fsrs_states
         WHERE user_id = ?
         ORDER BY pipeline, scope_id`,
      )
      .bind(userId),
  ])

  const stateRow = (stateRes.results?.[0] ?? null) as UserStateRow | null
  const fsrsRows = (fsrsRes.results ?? []) as unknown as FsrsStateRow[]
  const fsrsRowsByKey = new Map<string, FsrsStateRow>()
  for (const row of fsrsRows) {
    fsrsRowsByKey.set(`${row.pipeline}\0${row.scope_id}`, row)
  }

  if (!stateRow && fsrsRows.length === 0) {
    return {
      snapshot: createDefaultSyncSnapshot(EPOCH_ISO),
      stateRow: null,
      fsrsRowsByKey,
    }
  }

  const userState: UserStatePayload = stateRow
    ? normalizeUserState({
        userGrade: stateRow.user_grade,
        tutorialSeenVersion: stateRow.tutorial_seen_version,
        uiPrefs: safeJsonParse(stateRow.ui_prefs_json, {}),
        customFocus: safeJsonParse(stateRow.custom_focus_json, {}),
        trash: safeJsonParse(stateRow.trash_json, {}),
        dailyNew: safeJsonParse(stateRow.daily_new_json, {}),
        dailyActivity: safeJsonParse(stateRow.daily_activity_json, {}),
        seenTitleIds: safeJsonParse(stateRow.seen_title_ids_json, []),
      })
    : createDefaultUserState()

  const fsrsStates: FsrsStateSlice[] = []
  for (const row of fsrsRows) {
    if (!VALID_PIPELINE_SET.has(row.pipeline)) continue
    const pipeline = row.pipeline as PipelineId
    const sliceMs = parseValidTimestamp(row.updated_at)
    const sliceUpdatedAt = sliceMs !== null ? new Date(sliceMs).toISOString() : EPOCH_ISO
    fsrsStates.push({
      pipeline,
      scopeId: row.scope_id,
      updatedAt: sliceUpdatedAt,
      cards: normalizeStoredCards(safeJsonParse(row.cards_json, {})),
    })
  }

  let updatedAt = EPOCH_ISO
  if (stateRow) {
    const stateMs = parseValidTimestamp(stateRow.updated_at)
    if (stateMs !== null) {
      updatedAt = new Date(stateMs).toISOString()
    }
  } else {
    for (const slice of fsrsStates) {
      updatedAt = maxIsoTimestamp(updatedAt, slice.updatedAt)
    }
  }

  return {
    snapshot: {
      updatedAt,
      userState,
      fsrsStates: sortFsrsSlices(fsrsStates),
    },
    stateRow,
    fsrsRowsByKey,
  }
}

export async function loadUserSnapshot(
  db: D1Database,
  userId: string,
): Promise<SyncSnapshot> {
  const { snapshot } = await loadUserSnapshotWithRaw(db, userId)
  return snapshot
}

export async function handleGetSync(request: Request, env: Env): Promise<Response> {
  const { user } = await authenticateRequest(request, env)
  const snapshot = await loadUserSnapshot(env.DB, user.id)
  return jsonResponse(snapshot, 200)
}

export async function handlePutSync(request: Request, env: Env): Promise<Response> {
  const { user } = await authenticateRequest(request, env)
  const body = await parseJsonBody(request, { maxBytes: MAX_SYNC_BODY_BYTES })
  const validated = validateAndNormalizeSyncSnapshot(body)
  if (!validated.ok) {
    throw new ApiError(400, 'INVALID_SYNC_PAYLOAD', validated.message)
  }

  const incoming = validated.snapshot
  const incomingSliceKeys = new Set(
    incoming.fsrsStates.map((s) => `${s.pipeline}\0${s.scopeId}`),
  )

  const { merged, syncedAt } = await withUserSyncLock(user.id, async () => {
    for (let attempt = 0; attempt < MAX_SYNC_CAS_ATTEMPTS; attempt += 1) {
      const {
        snapshot: existing,
        stateRow,
        fsrsRowsByKey,
      } = await loadUserSnapshotWithRaw(env.DB, user.id)
      const merged = mergeSyncSnapshots(existing, incoming)
      const syncedAt = new Date().toISOString()

      const statements: ReturnType<D1Database['prepare']>[] = []
      if (stateRow) {
        statements.push(
          env.DB.prepare(
            `UPDATE user_state
               SET user_grade = ?,
                   tutorial_seen_version = ?,
                   ui_prefs_json = ?,
                   custom_focus_json = ?,
                   trash_json = ?,
                   daily_new_json = ?,
                   daily_activity_json = ?,
                   seen_title_ids_json = ?,
                   updated_at = ?
             WHERE user_id = ?
               AND user_grade = ?
               AND tutorial_seen_version = ?
               AND ui_prefs_json = ?
               AND custom_focus_json = ?
               AND trash_json = ?
               AND daily_new_json = ?
               AND daily_activity_json = ?
               AND seen_title_ids_json = ?
               AND updated_at = ?`,
          ).bind(
            merged.userState.userGrade,
            merged.userState.tutorialSeenVersion,
            JSON.stringify(merged.userState.uiPrefs),
            JSON.stringify(merged.userState.customFocus),
            JSON.stringify(merged.userState.trash),
            JSON.stringify(merged.userState.dailyNew),
            JSON.stringify(merged.userState.dailyActivity),
            JSON.stringify(merged.userState.seenTitleIds),
            merged.updatedAt,
            user.id,
            stateRow.user_grade,
            stateRow.tutorial_seen_version,
            stateRow.ui_prefs_json,
            stateRow.custom_focus_json,
            stateRow.trash_json,
            stateRow.daily_new_json,
            stateRow.daily_activity_json,
            stateRow.seen_title_ids_json,
            stateRow.updated_at,
          ),
        )
      } else {
        statements.push(
          env.DB.prepare(
            `INSERT OR IGNORE INTO user_state (
               user_id, user_grade, tutorial_seen_version, ui_prefs_json,
               custom_focus_json, trash_json, daily_new_json,
               daily_activity_json, seen_title_ids_json, updated_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            user.id,
            merged.userState.userGrade,
            merged.userState.tutorialSeenVersion,
            JSON.stringify(merged.userState.uiPrefs),
            JSON.stringify(merged.userState.customFocus),
            JSON.stringify(merged.userState.trash),
            JSON.stringify(merged.userState.dailyNew),
            JSON.stringify(merged.userState.dailyActivity),
            JSON.stringify(merged.userState.seenTitleIds),
            merged.updatedAt,
          ),
        )
      }

      for (const slice of merged.fsrsStates) {
        const key = `${slice.pipeline}\0${slice.scopeId}`
        if (!incomingSliceKeys.has(key)) continue
        const existingSliceRow = fsrsRowsByKey.get(key)
        if (existingSliceRow) {
          statements.push(
            env.DB.prepare(
              `UPDATE fsrs_states
                 SET cards_json = ?,
                     updated_at = ?
               WHERE user_id = ?
                 AND pipeline = ?
                 AND scope_id = ?
                 AND cards_json = ?
                 AND updated_at = ?`,
            ).bind(
              JSON.stringify(slice.cards),
              slice.updatedAt,
              user.id,
              slice.pipeline,
              slice.scopeId,
              existingSliceRow.cards_json,
              existingSliceRow.updated_at,
            ),
          )
        } else {
          statements.push(
            env.DB.prepare(
              `INSERT OR IGNORE INTO fsrs_states (user_id, pipeline, scope_id, cards_json, updated_at)
               VALUES (?, ?, ?, ?, ?)`,
            ).bind(
              user.id,
              slice.pipeline,
              slice.scopeId,
              JSON.stringify(slice.cards),
              slice.updatedAt,
            ),
          )
        }
      }

      const results = await env.DB.batch(statements)
      const hadConflict = results.some((res) => (res.meta?.changes ?? 0) === 0)
      if (!hadConflict) {
        return { merged, syncedAt }
      }
    }

    throw new ApiError(409, 'SYNC_CONFLICT', 'Concurrent sync conflict; please retry.')
  })

  return jsonResponse({ merged, syncedAt }, 200)
}

export type { RecallPipelineId }
