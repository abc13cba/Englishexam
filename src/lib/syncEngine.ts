import {
  ApiClientError,
  VALID_PIPELINES,
  apiClient,
  type ApiClient,
  type CustomFocusUnit,
  type FsrsStateSlice,
  type SerializedFsrsCard,
  type SyncSnapshot,
  type UiPrefs,
  type UserStatePayload,
} from './apiClient.ts'
import {
  DEFAULT_OWNER_ID,
  EPOCH_ISO,
  exportOwnerSnapshot,
  importOwnerSnapshot,
  normalizeOwnerId,
  safeGetItem,
  safeSetItem,
  touchOwnerUpdatedAt,
  type StorageLike,
} from './fsrsPipelines.ts'

export { EPOCH_ISO }

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const DEFAULT_DEBOUNCE_MS = 3_000

export type SyncStatusKind = 'idle' | 'syncing' | 'synced' | 'offline' | 'error'

export interface SyncStatus {
  kind: SyncStatusKind
  pending: boolean
  lastSyncedAt: string | null
  lastError: string | null
}

export interface SyncEngineDeps {
  api?: ApiClient
  storage?: StorageLike
  debounceMs?: number
  now?: () => Date
  onSnapshotApplied?: (snapshot: SyncSnapshot) => void
  onUnauthorized?: () => void
}

export interface SyncEngine {
  getStatus(): SyncStatus
  subscribe(listener: () => void): () => void
  syncOnLogin(userId: string): Promise<SyncSnapshot | null>
  scheduleSync(ownerId: string): void
  flushSync(ownerId: string, opts?: { keepalive?: boolean }): Promise<SyncSnapshot | null>
  attachLifecycleListeners(getOwnerId: () => string): () => void
  dispose(): void
}

function isSafeKey(key: string): boolean {
  return key.length > 0 && !FORBIDDEN_KEYS.has(key)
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

export function createDefaultUserState(): UserStatePayload {
  return {
    userGrade: 4,
    tutorialSeenVersion: 0,
    uiPrefs: {},
    customFocus: {
      'recall-meaning': {},
      'recall-cloze': {},
    },
    trash: {
      'recall-meaning': {},
      'recall-cloze': {},
    },
    dailyNew: {
      'recall-meaning': {},
      'recall-cloze': {},
    },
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

function upsertFsrsSlice(byKey: Map<string, FsrsStateSlice>, slice: FsrsStateSlice): void {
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

function cloneTrash(trash: UserStatePayload['trash']): UserStatePayload['trash'] {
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
    uiPrefs: mergeUiPrefs(existing.userState.uiPrefs, incoming.userState.uiPrefs, incomingIsNewer),
    customFocus: mergedCustomFocus,
    trash: cloneTrash(incomingIsNewer ? incoming.userState.trash : existing.userState.trash),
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

export function hasMeaningfulStudyData(snapshot: SyncSnapshot): boolean {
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
  if (snapshot.userState.userGrade !== 4) {
    return true
  }
  if (Object.keys(snapshot.userState.uiPrefs).length > 0) {
    return true
  }
  return false
}

export function readLocalSnapshot(ownerId: string, storage?: StorageLike): SyncSnapshot {
  return exportOwnerSnapshot(ownerId, undefined, storage)
}

export function writeLocalSnapshot(
  ownerId: string,
  snapshot: SyncSnapshot,
  storage?: StorageLike,
): void {
  importOwnerSnapshot(snapshot, ownerId, storage)
}

function migrationMarkerKey(owner: string): string {
  return `readon-migrated-local:${owner}`
}

export function createSyncEngine(deps: SyncEngineDeps = {}): SyncEngine {
  const api = deps.api ?? apiClient
  const storage = deps.storage
  const debounceMs = deps.debounceMs ?? DEFAULT_DEBOUNCE_MS
  const now = deps.now ?? (() => new Date())
  const listeners = new Set<() => void>()

  let status: SyncStatus = {
    kind: 'idle',
    pending: false,
    lastSyncedAt: null,
    lastError: null,
  }

  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let inFlightPromise: Promise<SyncSnapshot | null> | null = null
  let resyncRequested = false
  let pendingOwnerId: string | null = null
  let pendingKeepalive = false

  function setStatus(patch: Partial<SyncStatus>): SyncStatus {
    status = { ...status, ...patch }
    for (const listener of listeners) {
      listener()
    }
    return status
  }

  function clearDebounceTimer(): void {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }
  }

  async function executeFlush(
    owner: string,
    opts?: { keepalive?: boolean },
  ): Promise<SyncSnapshot | null> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus({ kind: 'offline', pending: true, lastError: null })
      return null
    }
    setStatus({ kind: 'syncing', lastError: null })
    const outgoing = readLocalSnapshot(owner, storage)

    try {
      const res = await api.putSync(outgoing, { keepalive: opts?.keepalive })
      const latestLocal = readLocalSnapshot(owner, storage)
      const finalMerged = mergeSyncSnapshots(latestLocal, res.merged)
      writeLocalSnapshot(owner, finalMerged, storage)

      const stillDirty = resyncRequested
      setStatus({
        kind: 'synced',
        pending: stillDirty,
        lastSyncedAt: res.syncedAt,
        lastError: null,
      })
      deps.onSnapshotApplied?.(finalMerged)
      return finalMerged
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.isNetworkError) {
          setStatus({
            kind: 'offline',
            pending: true,
            lastError: err.message,
          })
          return null
        }
        if (err.status === 401 || err.code === 'ACCOUNT_DISABLED') {
          resyncRequested = false
          pendingKeepalive = false
          setStatus({
            kind: 'idle',
            pending: false,
            lastError: null,
          })
          deps.onUnauthorized?.()
          return null
        }
      }
      setStatus({
        kind: 'error',
        pending: true,
        lastError: err instanceof Error ? err.message : '동기화에 실패했습니다.',
      })
      return null
    }
  }

  async function executeSyncOnLogin(owner: string): Promise<SyncSnapshot | null> {
    let localUserSnap = readLocalSnapshot(owner, storage)
    const markerKey = migrationMarkerKey(owner)
    const alreadyMigrated = safeGetItem(markerKey, storage) === '1'
    let didMergeGuest = false

    if (!alreadyMigrated) {
      const guestSnap = readLocalSnapshot(DEFAULT_OWNER_ID, storage)
      if (hasMeaningfulStudyData(guestSnap)) {
        const normalizedGuest =
          guestSnap.updatedAt === EPOCH_ISO
            ? { ...guestSnap, updatedAt: now().toISOString() }
            : guestSnap
        localUserSnap = mergeSyncSnapshots(localUserSnap, normalizedGuest)
        writeLocalSnapshot(owner, localUserSnap, storage)
        safeSetItem(markerKey, '1', storage)
        didMergeGuest = true
      }
    }

    setStatus({ kind: 'syncing', lastError: null })

    try {
      let serverMerged: SyncSnapshot
      let syncedAt: string

      if (hasMeaningfulStudyData(localUserSnap)) {
        const res = await api.putSync(localUserSnap)
        serverMerged = res.merged
        syncedAt = res.syncedAt
      } else {
        serverMerged = await api.getSync()
        syncedAt =
          serverMerged.updatedAt !== EPOCH_ISO
            ? serverMerged.updatedAt
            : now().toISOString()
      }

      const latestLocal = readLocalSnapshot(owner, storage)
      const finalMerged = mergeSyncSnapshots(latestLocal, serverMerged)
      writeLocalSnapshot(owner, finalMerged, storage)
      safeSetItem(markerKey, '1', storage)

      const stillDirty = resyncRequested
      setStatus({
        kind: 'synced',
        pending: stillDirty,
        lastSyncedAt: syncedAt,
        lastError: null,
      })
      deps.onSnapshotApplied?.(finalMerged)
      return finalMerged
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.isNetworkError) {
          setStatus({
            kind: 'offline',
            pending: didMergeGuest || resyncRequested || hasMeaningfulStudyData(localUserSnap),
            lastError: err.message,
          })
          return localUserSnap
        }
        if (err.status === 401 || err.code === 'ACCOUNT_DISABLED') {
          resyncRequested = false
          pendingKeepalive = false
          setStatus({
            kind: 'idle',
            pending: false,
            lastError: null,
          })
          deps.onUnauthorized?.()
          return null
        }
      }
      setStatus({
        kind: 'error',
        pending: true,
        lastError: err instanceof Error ? err.message : '로그인 동기화에 실패했습니다.',
      })
      return localUserSnap
    }
  }

  async function drainPendingFlushes(
    initialOwner: string,
    initialResult: SyncSnapshot | null,
  ): Promise<SyncSnapshot | null> {
    let lastResult = initialResult
    let currentOwner = initialOwner

    while (
      resyncRequested &&
      status.kind !== 'offline' &&
      status.kind !== 'error' &&
      status.kind !== 'idle'
    ) {
      clearDebounceTimer()
      resyncRequested = false
      currentOwner = pendingOwnerId ?? currentOwner
      const nextOpts = pendingKeepalive ? { keepalive: true } : undefined
      pendingKeepalive = false
      lastResult = await executeFlush(currentOwner, nextOpts)
    }

    pendingKeepalive = false
    return lastResult
  }

  async function flushSync(
    ownerId: string,
    opts?: { keepalive?: boolean },
  ): Promise<SyncSnapshot | null> {
    const owner = normalizeOwnerId(ownerId)
    if (owner === DEFAULT_OWNER_ID) return null

    clearDebounceTimer()

    if (inFlightPromise) {
      resyncRequested = true
      pendingOwnerId = owner
      pendingKeepalive = pendingKeepalive || Boolean(opts?.keepalive)
      return inFlightPromise
    }

    const run = async (): Promise<SyncSnapshot | null> => {
      resyncRequested = false
      pendingKeepalive = false
      const firstResult = await executeFlush(owner, opts)
      return drainPendingFlushes(owner, firstResult)
    }

    const promise = run().finally(() => {
      if (inFlightPromise === promise) {
        inFlightPromise = null
      }
    })
    inFlightPromise = promise
    return promise
  }

  return {
    getStatus() {
      return status
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    async syncOnLogin(userId) {
      const owner = normalizeOwnerId(userId)
      if (owner === DEFAULT_OWNER_ID) {
        return readLocalSnapshot(owner, storage)
      }

      clearDebounceTimer()

      const prev = inFlightPromise
      const run = async (): Promise<SyncSnapshot | null> => {
        if (prev) {
          try {
            await prev
          } catch {
            // Ignore prior sync failure and proceed with login sync
          }
        }

        resyncRequested = false
        pendingKeepalive = false
        const firstResult = await executeSyncOnLogin(owner)
        return drainPendingFlushes(owner, firstResult)
      }

      const promise = run().finally(() => {
        if (inFlightPromise === promise) {
          inFlightPromise = null
        }
      })
      inFlightPromise = promise
      return promise
    },

    scheduleSync(ownerId) {
      const owner = normalizeOwnerId(ownerId)
      if (owner === DEFAULT_OWNER_ID) return

      touchOwnerUpdatedAt(owner, now(), storage)
      pendingOwnerId = owner
      if (inFlightPromise) {
        resyncRequested = true
      }
      if (!status.pending) {
        setStatus({ pending: true })
      }

      clearDebounceTimer()
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        void flushSync(owner)
      }, debounceMs)
    },

    flushSync,

    attachLifecycleListeners(getOwnerId) {
      if (typeof window === 'undefined' || typeof document === 'undefined') {
        return () => {}
      }

      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden' && status.pending) {
          const owner = normalizeOwnerId(getOwnerId())
          if (owner !== DEFAULT_OWNER_ID) {
            void flushSync(owner, { keepalive: true })
          }
        }
      }

      const handlePageHide = () => {
        if (status.pending) {
          const owner = normalizeOwnerId(getOwnerId())
          if (owner !== DEFAULT_OWNER_ID) {
            void flushSync(owner, { keepalive: true })
          }
        }
      }

      const handleOnline = () => {
        if (status.pending || status.kind === 'offline') {
          const owner = normalizeOwnerId(getOwnerId())
          if (owner !== DEFAULT_OWNER_ID) {
            void flushSync(owner)
          }
        }
      }

      document.addEventListener('visibilitychange', handleVisibilityChange)
      window.addEventListener('pagehide', handlePageHide)
      window.addEventListener('online', handleOnline)

      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
        window.removeEventListener('pagehide', handlePageHide)
        window.removeEventListener('online', handleOnline)
        clearDebounceTimer()
      }
    },

    dispose() {
      clearDebounceTimer()
      resyncRequested = false
      pendingOwnerId = null
    },
  }
}

export const syncEngine: SyncEngine = createSyncEngine()
