import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { isSecureRequest } from '../worker/auth.ts'
import {
  INVITE_ALPHABET,
  PBKDF2_ITERATIONS,
  generateInviteCode,
  generateSessionToken,
  hashPassword,
  sha256Hex,
  timingSafeEqualBytes,
  timingSafeEqualStrings,
  verifyPassword,
} from '../worker/crypto.ts'
import { DDL_STATEMENTS, ensureSchema } from '../worker/db.ts'
import worker from '../worker/index.ts'
import {
  EPOCH_ISO,
  createDefaultSyncSnapshot,
  mergeFsrsCard,
  mergeFsrsCards,
  mergeFsrsStates,
  mergeSyncSnapshots,
  validateAndNormalizeSyncSnapshot,
} from '../worker/sync.ts'
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  Env,
  SerializedFsrsCard,
  SyncSnapshot,
} from '../worker/types.ts'
import { ApiClientError, createApiClient } from '../src/lib/apiClient.ts'
import {
  AUTH_HINT_KEY,
  GUEST_OWNER_ID,
  createAuthStore,
  getActiveOwnerId,
} from '../src/lib/authStore.ts'
import {
  buildQrLoginUrl,
  parseQrLoginTokenFromLocation,
} from '../src/lib/qrLogin.ts'
import {
  DEFAULT_OWNER_ID,
  EPOCH_ISO as CLIENT_EPOCH_ISO,
  clearOwnerData,
  exportOwnerSnapshot,
  hasOwnerStudyData,
  importOwnerSnapshot,
  listOwnerRecallPassageIds,
  normalizeOwnerId,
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
  writeArrangeProgress,
  writeDailyActivity,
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
  type StorageLike,
} from '../src/lib/fsrsPipelines.ts'
import {
  createDefaultSyncSnapshot as clientCreateDefaultSyncSnapshot,
  createSyncEngine,
  hasMeaningfulStudyData,
  mergeFsrsCard as clientMergeFsrsCard,
  mergeFsrsCards as clientMergeFsrsCards,
  mergeFsrsStates as clientMergeFsrsStates,
  mergeSyncSnapshots as clientMergeSyncSnapshots,
  readLocalSnapshot,
  writeLocalSnapshot,
} from '../src/lib/syncEngine.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const repoRoot = path.resolve(__dirname, '..')

function makeCard(overrides: Partial<SerializedFsrsCard> = {}): SerializedFsrsCard {
  return {
    due: '2026-09-10T00:00:00.000Z',
    stability: 4.5,
    difficulty: 5.1,
    elapsed_days: 1,
    scheduled_days: 4,
    learning_steps: 0,
    reps: 1,
    lapses: 0,
    state: 2,
    last_review: '2026-09-06T00:00:00.000Z',
    ...overrides,
  }
}

function createSqliteD1Mock(): { db: D1Database; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:')
  raw.exec('PRAGMA foreign_keys = ON;')

  const makeStatement = (sql: string, params: unknown[] = []): D1PreparedStatement => {
    const stmt: D1PreparedStatement = {
      bind(...values: unknown[]) {
        return makeStatement(sql, values)
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        const prepared = raw.prepare(sql)
        const row = prepared.get(...(params as SQLInputValue[])) as
          | Record<string, unknown>
          | undefined
        if (!row) return null
        if (colName !== undefined) {
          return (row[colName] as T) ?? null
        }
        return row as T
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const prepared = raw.prepare(sql)
        const results = prepared.all(...(params as SQLInputValue[])) as T[]
        return { success: true, results, meta: {} }
      },
      async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const prepared = raw.prepare(sql)
        const info = prepared.run(...(params as SQLInputValue[]))
        return {
          success: true,
          results: [],
          meta: {
            changes: Number(info.changes ?? 0),
            last_row_id: Number(info.lastInsertRowid ?? 0),
          },
        }
      },
    }
    ;(stmt as D1PreparedStatement & { _sql: string; _params: unknown[] })._sql = sql
    ;(stmt as D1PreparedStatement & { _sql: string; _params: unknown[] })._params = params
    return stmt
  }

  const db: D1Database = {
    prepare(query: string) {
      return makeStatement(query)
    },
    async batch<T = Record<string, unknown>>(
      statements: D1PreparedStatement[],
    ): Promise<D1Result<T>[]> {
      raw.exec('BEGIN')
      try {
        const out: D1Result<T>[] = []
        for (const s of statements) {
          const internal = s as D1PreparedStatement & { _sql: string; _params: unknown[] }
          const trimmed = internal._sql.trim().toUpperCase()
          const prepared = raw.prepare(internal._sql)
          if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH')) {
            const results = prepared.all(...(internal._params as SQLInputValue[])) as T[]
            out.push({ success: true, results, meta: {} })
          } else {
            const info = prepared.run(...(internal._params as SQLInputValue[]))
            out.push({
              success: true,
              results: [],
              meta: {
                changes: Number(info.changes ?? 0),
                last_row_id: Number(info.lastInsertRowid ?? 0),
              },
            })
          }
        }
        raw.exec('COMMIT')
        return out
      } catch (err) {
        raw.exec('ROLLBACK')
        throw err
      }
    },
  }

  return { db, raw }
}

class CookieClient {
  readonly baseUrl: string
  readonly cookies = new Map<string, string>()

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl
  }

  getCookieHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ')
  }

  async request(
    pathname: string,
    init: {
      method?: string
      body?: unknown
      rawBody?: string
      headers?: Record<string, string>
    } = {},
  ): Promise<{
    res: Response
    status: number
    json: Record<string, unknown>
    text: string
    setCookies: string[]
  }> {
    const headers = new Headers(init.headers)
    const cookieHeader = this.getCookieHeader()
    if (cookieHeader && !headers.has('cookie')) {
      headers.set('cookie', cookieHeader)
    }

    let body: string | undefined
    if (init.rawBody !== undefined) {
      body = init.rawBody
      if (!headers.has('content-type')) {
        headers.set('content-type', 'application/json')
      }
    } else if (init.body !== undefined) {
      body = JSON.stringify(init.body)
      if (!headers.has('content-type')) {
        headers.set('content-type', 'application/json')
      }
    }

    const res = await fetch(`${this.baseUrl}${pathname}`, {
      method: init.method ?? 'GET',
      headers,
      body,
    })

    const setCookies =
      typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
    for (const sc of setCookies) {
      const [pair] = sc.split(';')
      const eq = pair.indexOf('=')
      if (eq > 0) {
        const name = pair.slice(0, eq).trim()
        const value = pair.slice(eq + 1).trim()
        if (value === '' || /Max-Age=0/i.test(sc)) {
          this.cookies.delete(name)
        } else {
          this.cookies.set(name, value)
        }
      }
    }

    const text = await res.text()
    let json: Record<string, unknown> = {}
    try {
      const parsed = JSON.parse(text)
      if (parsed && typeof parsed === 'object') {
        json = parsed as Record<string, unknown>
      }
    } catch {
      // non-JSON response (e.g. SPA HTML)
    }

    return { res, status: res.status, json, text, setCookies }
  }
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      if (!addr || typeof addr === 'string') {
        server.close(() => reject(new Error('Failed to obtain ephemeral port')))
        return
      }
      const { port } = addr
      server.close((err) => (err ? reject(err) : resolve(port)))
    })
  })
}

function assertJsonHeaders(res: Response) {
  assert.equal(
    res.headers.get('content-type'),
    'application/json; charset=utf-8',
    'Expected JSON content-type with utf-8 charset',
  )
  assert.equal(
    res.headers.get('cache-control'),
    'no-store',
    'Expected Cache-Control: no-store on API responses',
  )
}

function assertErrorShape(body: Record<string, unknown>, expectedCode?: string) {
  assert.ok(body.error && typeof body.error === 'object', 'Expected { error: { code, message } }')
  const err = body.error as Record<string, unknown>
  assert.equal(typeof err.code, 'string')
  assert.equal(typeof err.message, 'string')
  assert.ok((err.message as string).length > 0)
  if (expectedCode) {
    assert.equal(err.code, expectedCode)
  }
}

// ============================================================================
// Suite A — Unit Tests: worker/crypto.ts
// ============================================================================
describe('Suite A — worker/crypto.ts unit tests', () => {
  test('hashPassword + verifyPassword (100k iter, exact match & rejections)', async () => {
    const hash = await hashPassword('ReadOn#2026!')
    const parts = hash.split('$')
    assert.equal(parts.length, 4)
    assert.equal(parts[0], 'pbkdf2_sha256')
    assert.equal(parts[1], String(PBKDF2_ITERATIONS))
    assert.equal(parts[2].length, 32) // 16-byte salt
    assert.equal(parts[3].length, 64) // 32-byte derived key

    assert.equal(await verifyPassword('ReadOn#2026!', hash), true)
    assert.equal(await verifyPassword('ReadOn#2026?', hash), false)
    assert.equal(await verifyPassword('readon#2026!', hash), false)
    assert.equal(await verifyPassword('', hash), false)
  })

  test('hashPassword generates unique random salts for identical password', async () => {
    const [h1, h2] = await Promise.all([
      hashPassword('same-password'),
      hashPassword('same-password'),
    ])
    assert.notEqual(h1, h2)
    assert.notEqual(h1.split('$')[2], h2.split('$')[2])
    assert.equal(await verifyPassword('same-password', h1), true)
    assert.equal(await verifyPassword('same-password', h2), true)
  })

  test('verifyPassword returns false without throwing on malformed hashes', async () => {
    const badHashes = [
      '',
      'not-a-hash',
      'pbkdf2_sha256$100000$abcd',
      'scrypt$100000$' + '0'.repeat(32) + '$' + '0'.repeat(64),
      'pbkdf2_sha256$0$' + '0'.repeat(32) + '$' + '0'.repeat(64),
      'pbkdf2_sha256$999999$' + '0'.repeat(32) + '$' + '0'.repeat(64),
      'pbkdf2_sha256$1e5$' + '0'.repeat(32) + '$' + '0'.repeat(64),
      'pbkdf2_sha256$ 100000 $' + '0'.repeat(32) + '$' + '0'.repeat(64),
      'pbkdf2_sha256$+100000$' + '0'.repeat(32) + '$' + '0'.repeat(64),
      'pbkdf2_sha256$100000$short$' + '0'.repeat(64),
      'pbkdf2_sha256$100000$' + 'z'.repeat(32) + '$' + '0'.repeat(64),
    ]
    for (const bad of badHashes) {
      assert.equal(await verifyPassword('pass1234', bad), false)
    }
  })

  test('timingSafeEqualBytes & timingSafeEqualStrings', async () => {
    const a = new Uint8Array([1, 2, 3, 4])
    const b = new Uint8Array([1, 2, 3, 4])
    const cFirst = new Uint8Array([9, 2, 3, 4])
    const cLast = new Uint8Array([1, 2, 3, 9])
    const shorter = new Uint8Array([1, 2, 3])

    assert.equal(timingSafeEqualBytes(a, b), true)
    assert.equal(timingSafeEqualBytes(a, cFirst), false)
    assert.equal(timingSafeEqualBytes(a, cLast), false)
    assert.equal(timingSafeEqualBytes(a, shorter), false)

    assert.equal(await timingSafeEqualStrings('INVITE99', 'INVITE99'), true)
    assert.equal(await timingSafeEqualStrings('INVITE99', 'INVITE98'), false)
    assert.equal(await timingSafeEqualStrings('SHORT', 'LONGER_STRING'), false)
  })

  test('sha256Hex matches NIST test vector & token generators produce valid formats', async () => {
    assert.equal(
      await sha256Hex('abc'),
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )

    const token = generateSessionToken()
    assert.match(token, /^[0-9a-f]{64}$/)

    const invite = generateInviteCode()
    assert.equal(invite.length, 8)
    for (const ch of invite) {
      assert.ok(INVITE_ALPHABET.includes(ch), `Unexpected invite char: ${ch}`)
    }
  })
})

// ============================================================================
// Suite B — Sync Merge Unit Tests & node:sqlite D1 Mock Tests
// ============================================================================
describe('Suite B — worker/sync.ts merge & node:sqlite D1 unit tests', () => {
  test('exam review limits a mature card to 14 days after the next rating', () => {
    const now = new Date('2026-12-01T12:00:00Z')
    const previous: SerializedFsrsCard = {
      due: now.toISOString(), stability: 125, difficulty: 4, elapsed_days: 85,
      scheduled_days: 85, learning_steps: 0, reps: 9, lapses: 0, state: 2,
      last_review: '2026-09-07T12:00:00.000Z',
    }
    const exam = ratePipelineCard('recall-meaning', previous, '쉬움', now, 'exam')
    const steady = ratePipelineCard('recall-meaning', previous, '쉬움', now, 'steady')
    assert.equal(exam.due, '2026-12-15T12:00:00.000Z')
    assert.equal(exam.scheduled_days, 14)
    assert.ok(steady.scheduled_days > 14)
    assert.equal(previous.scheduled_days, 85)
  })

  test('DDL_STATEMENTS in worker/db.ts mirrors ordered migrations', () => {
    const directory = path.join(repoRoot, 'migrations')
    const fileStatements = fs.readdirSync(directory).filter((entry) => entry.endsWith('.sql')).sort()
      .map((entry) => fs.readFileSync(path.join(directory, entry), 'utf8'))
      .join('\n')
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)

    const normalize = (s: string) => s.replace(/\s+/g, ' ').trim()
    assert.equal(DDL_STATEMENTS.length, fileStatements.length)
    for (let i = 0; i < fileStatements.length; i++) {
      assert.equal(normalize(DDL_STATEMENTS[i]), normalize(fileStatements[i]))
    }
  })

  test('createDefaultSyncSnapshot returns epoch-0 snapshot with grade 4', () => {
    const snap = createDefaultSyncSnapshot()
    assert.equal(snap.updatedAt, EPOCH_ISO)
    assert.equal(snap.userState.userGrade, 4)
    assert.equal(snap.userState.tutorialSeenVersion, 0)
    assert.deepEqual(snap.userState.uiPrefs, {})
    assert.deepEqual(snap.userState.dailyActivity, {})
    assert.deepEqual(snap.userState.seenTitleIds, [])
    assert.deepEqual(snap.fsrsStates, [])
  })

  test('cram style survives sync and drops unsupported values', () => {
    const snapshot = createDefaultSyncSnapshot()
    snapshot.userState.uiPrefs = { reviewMode: 'cram', cramStyle: 'sweep' }
    const valid = validateAndNormalizeSyncSnapshot(snapshot)
    assert.equal(valid.ok, true)
    if (valid.ok) assert.deepEqual(valid.snapshot.userState.uiPrefs, snapshot.userState.uiPrefs)

    const invalid = validateAndNormalizeSyncSnapshot({
      ...snapshot,
      userState: { ...snapshot.userState, uiPrefs: { cramStyle: 'invalid' } },
    })
    assert.equal(invalid.ok, true)
    if (invalid.ok) assert.deepEqual(invalid.snapshot.userState.uiPrefs, {})
  })

  test('validateAndNormalizeSyncSnapshot rejects malformed payloads and sanitizes edge inputs', () => {
    assert.equal(validateAndNormalizeSyncSnapshot(null).ok, false)
    assert.equal(validateAndNormalizeSyncSnapshot([]).ok, false)
    assert.equal(
      validateAndNormalizeSyncSnapshot({ updatedAt: 'not-a-date', userState: {}, fsrsStates: [] }).ok,
      false,
    )
    assert.equal(
      validateAndNormalizeSyncSnapshot({
        updatedAt: '2026-09-01T00:00:00.000Z',
        userState: null,
        fsrsStates: [],
      }).ok,
      false,
    )
    assert.equal(
      validateAndNormalizeSyncSnapshot({
        updatedAt: '2026-09-01T00:00:00.000Z',
        userState: {},
        fsrsStates: [{ pipeline: 'invalid-pipe', scopeId: 'global', cards: {} }],
      }).ok,
      false,
    )
    assert.equal(
      validateAndNormalizeSyncSnapshot({
        updatedAt: '2026-09-01T00:00:00.000Z',
        userState: {},
        fsrsStates: [{ pipeline: 'title-en', scopeId: 'not-global', cards: {} }],
      }).ok,
      false,
    )
    assert.equal(
      validateAndNormalizeSyncSnapshot({
        updatedAt: '2026-09-01T00:00:00.000Z',
        userState: {},
        fsrsStates: [{ pipeline: 'recall-meaning', scopeId: '   ', cards: {} }],
      }).ok,
      false,
    )
    assert.equal(
      validateAndNormalizeSyncSnapshot({
        updatedAt: '2026-09-01T00:00:00.000Z',
        userState: {},
        fsrsStates: [
          {
            pipeline: 'arrange',
            scopeId: 'global',
            cards: { c1: { ...makeCard(), due: 'bad-due' } },
          },
        ],
      }).ok,
      false,
    )

    // Strict rejection for invalid explicitly-supplied userGrade & tutorialSeenVersion
    for (const badGrade of [0, 6, 3.5, -1, 99, null, '3']) {
      assert.equal(
        validateAndNormalizeSyncSnapshot({
          updatedAt: '2026-09-01T00:00:00.000Z',
          userState: { userGrade: badGrade },
          fsrsStates: [],
        }).ok,
        false,
        `Expected userGrade=${String(badGrade)} to be rejected`,
      )
    }
    for (const badTut of [-1, -3, 1.5, null, '1']) {
      assert.equal(
        validateAndNormalizeSyncSnapshot({
          updatedAt: '2026-09-01T00:00:00.000Z',
          userState: { tutorialSeenVersion: badTut },
          fsrsStates: [],
        }).ok,
        false,
        `Expected tutorialSeenVersion=${String(badTut)} to be rejected`,
      )
    }

    // Strict rejection for negative / non-integer / out-of-range FSRS card fields
    const badCardCases: Array<Partial<SerializedFsrsCard>> = [
      { stability: -0.1 },
      { difficulty: -1 },
      { elapsed_days: -1 },
      { scheduled_days: -1 },
      { learning_steps: -1 },
      { learning_steps: 1.5 },
      { reps: -1 },
      { reps: 1.5 },
      { lapses: -1 },
      { lapses: 0.5 },
      { state: -1 },
      { state: 4 },
      { state: 999 },
      { state: 1.5 },
    ]
    for (const override of badCardCases) {
      assert.equal(
        validateAndNormalizeSyncSnapshot({
          updatedAt: '2026-09-01T00:00:00.000Z',
          userState: {},
          fsrsStates: [
            {
              pipeline: 'arrange',
              scopeId: 'global',
              cards: { c1: { ...makeCard(), ...override } },
            },
          ],
        }).ok,
        false,
        `Expected invalid card override ${JSON.stringify(override)} to be rejected`,
      )
    }

    // Sanitization + defaults when omitted + prototype pollution guard + missing learning_steps + duplicate slice merge
    const rawWithProto = JSON.parse(
      JSON.stringify({
        updatedAt: '2026-09-05T12:00:00Z',
        userState: {
          uiPrefs: {
            layout: 'lr',
            source: 'INVALID',
            ttsRate: 1.25,
            extraUnknownKey: 'drop-me',
          },
          dailyActivity: {
            '2026-09-01': 5,
            '2026-09-02': -2,
          },
          seenTitleIds: ['t1', 't1', '  ', 't2'],
        },
        fsrsStates: [
          {
            pipeline: 'title-en',
            scopeId: 'global',
            updatedAt: '2026-09-05T10:00:00Z',
            cards: {
              c1: {
                due: '2026-09-10T00:00:00Z',
                stability: 2,
                difficulty: 5,
                elapsed_days: 0,
                scheduled_days: 1,
                reps: 1,
                lapses: 0,
                state: 1,
                last_review: '2026-09-05T10:00:00Z',
              },
            },
          },
          {
            pipeline: 'title-en',
            scopeId: 'global',
            updatedAt: '2026-09-05T11:00:00Z',
            cards: {
              c1: makeCard({ reps: 2, last_review: '2026-09-05T11:00:00.000Z' }),
            },
          },
        ],
      }),
    )
    Object.defineProperty(rawWithProto.userState.dailyActivity, '__proto__', {
      value: 999,
      enumerable: true,
    })

    const res = validateAndNormalizeSyncSnapshot(rawWithProto)
    assert.equal(res.ok, true)
    if (!res.ok) return
    assert.equal(res.snapshot.userState.userGrade, 4)
    assert.equal(res.snapshot.userState.tutorialSeenVersion, 0)
    assert.deepEqual(res.snapshot.userState.uiPrefs, { layout: 'lr', ttsRate: 1.25 })
    assert.deepEqual(res.snapshot.userState.dailyActivity, { '2026-09-01': 5 })
    assert.equal(
      Object.prototype.hasOwnProperty.call(res.snapshot.userState.dailyActivity, '__proto__'),
      false,
    )
    assert.deepEqual(res.snapshot.userState.seenTitleIds, ['t1', 't2'])
    assert.equal(res.snapshot.fsrsStates.length, 1)
    assert.equal(res.snapshot.fsrsStates[0].cards.c1.reps, 2)
    assert.equal(res.snapshot.fsrsStates[0].cards.c1.learning_steps, 0)
  })

  test('mergeFsrsCard & mergeFsrsCards obey all deterministic tie-breakers', () => {
    const t1 = '2026-09-01T10:00:00.000Z'
    const t2 = '2026-09-02T10:00:00.000Z'

    // 1. Newer last_review wins (both directions)
    assert.equal(
      mergeFsrsCard(makeCard({ last_review: t1, reps: 5 }), makeCard({ last_review: t2, reps: 1 }))
        .last_review,
      t2,
    )
    assert.equal(
      mergeFsrsCard(makeCard({ last_review: t2, reps: 1 }), makeCard({ last_review: t1, reps: 5 }))
        .last_review,
      t2,
    )

    // 2. Valid last_review beats missing last_review (both directions)
    const noRev = makeCard({ last_review: undefined, reps: 9 })
    const withRev = makeCard({ last_review: t1, reps: 1 })
    assert.equal(mergeFsrsCard(noRev, withRev).last_review, t1)
    assert.equal(mergeFsrsCard(withRev, noRev).last_review, t1)

    // 3. Equal last_review -> higher reps wins
    assert.equal(
      mergeFsrsCard(makeCard({ last_review: t1, reps: 2 }), makeCard({ last_review: t1, reps: 4 }))
        .reps,
      4,
    )
    assert.equal(
      mergeFsrsCard(makeCard({ last_review: t1, reps: 4 }), makeCard({ last_review: t1, reps: 2 }))
        .reps,
      4,
    )

    // 4. Equal last_review & reps -> higher lapses wins
    assert.equal(
      mergeFsrsCard(
        makeCard({ last_review: t1, reps: 3, lapses: 1 }),
        makeCard({ last_review: t1, reps: 3, lapses: 2 }),
      ).lapses,
      2,
    )
    assert.equal(
      mergeFsrsCard(
        makeCard({ last_review: t1, reps: 3, lapses: 2 }),
        makeCard({ last_review: t1, reps: 3, lapses: 1 }),
      ).lapses,
      2,
    )

    // 5. Equal last_review, reps, lapses -> incoming wins deterministically
    assert.equal(
      mergeFsrsCard(
        makeCard({ last_review: t1, reps: 3, lapses: 1, stability: 1.5 }),
        makeCard({ last_review: t1, reps: 3, lapses: 1, stability: 7.5 }),
      ).stability,
      7.5,
    )

    // 6. Both missing last_review -> reps -> lapses -> later due -> incoming
    const m1 = makeCard({ last_review: undefined, reps: 0, lapses: 0, due: t1 })
    const m2 = makeCard({ last_review: undefined, reps: 0, lapses: 0, due: t2 })
    assert.equal(mergeFsrsCard(m1, m2).due, t2)
    assert.equal(mergeFsrsCard(m2, m1).due, t2)

    // 7. Server-only and client-only cards both preserved
    const mergedMap = mergeFsrsCards(
      { serverOnly: makeCard({ reps: 2 }), shared: makeCard({ last_review: t1, reps: 1 }) },
      { clientOnly: makeCard({ reps: 3 }), shared: makeCard({ last_review: t2, reps: 2 }) },
    )
    assert.deepEqual(Object.keys(mergedMap).sort(), ['clientOnly', 'serverOnly', 'shared'])
    assert.equal(mergedMap.shared.reps, 2)
  })

  test('mergeSyncSnapshots merges all 6 pipelines, monotonic counts, unions, LWW, and is idempotent', () => {
    const t0 = '2026-09-01T08:00:00.000Z'
    const t1 = '2026-09-01T12:00:00.000Z'
    const t2 = '2026-09-01T16:00:00.000Z'

    const server: SyncSnapshot = {
      updatedAt: t1,
      userState: {
        userGrade: 2,
        tutorialSeenVersion: 1,
        uiPrefs: { layout: 'tb', source: '교과서', showNumbers: true },
        customFocus: {
          'recall-meaning': {
            p1: [{ id: 'u-server', sentenceIndex: 0, phrase: 'focus', meaning: '집중' }],
          },
          'recall-cloze': {},
        },
        trash: {
          'recall-meaning': { p1: ['trash-server'] },
          'recall-cloze': {},
        },
        dailyNew: {
          'recall-meaning': { '2026-09-01': 8 },
          'recall-cloze': { '2026-09-01': 3 },
        },
        dailyActivity: { '2026-09-01': 10 },
        seenTitleIds: ['t1', 't2'],
      },
      fsrsStates: [
        {
          pipeline: 'recall-meaning',
          scopeId: 'p1',
          updatedAt: t1,
          cards: {
            c1: makeCard({ last_review: t1, reps: 2 }),
            cServer: makeCard({ last_review: t1, reps: 1 }),
          },
        },
        {
          pipeline: 'recall-cloze',
          scopeId: 'p1',
          updatedAt: t1,
          cards: { rc1: makeCard({ last_review: t1, reps: 1 }) },
        },
        {
          pipeline: 'title-en',
          scopeId: 'global',
          updatedAt: t1,
          cards: { te1: makeCard({ last_review: t1, reps: 1 }) },
        },
      ],
    }

    // Stale offline device pushing at t0 < t1, but carrying newer card reviews & higher counts
    const staleDevice: SyncSnapshot = {
      updatedAt: t0,
      userState: {
        userGrade: 5,
        tutorialSeenVersion: 0,
        uiPrefs: { layout: 'lr', ttsRate: 1.1 },
        customFocus: {
          'recall-meaning': {
            p1: [{ id: 'u-client', sentenceIndex: 1, phrase: 'spark', meaning: '촉발하다' }],
          },
          'recall-cloze': {},
        },
        trash: {
          'recall-meaning': { p1: ['trash-stale'] },
          'recall-cloze': {},
        },
        dailyNew: {
          'recall-meaning': { '2026-09-01': 4, '2026-09-02': 6 },
          'recall-cloze': { '2026-09-01': 9 },
        },
        dailyActivity: { '2026-09-01': 14, '2026-09-02': 5 },
        seenTitleIds: ['t2', 't3'],
      },
      fsrsStates: [
        {
          pipeline: 'recall-meaning',
          scopeId: 'p1',
          updatedAt: t2,
          cards: {
            c1: makeCard({ last_review: t0, reps: 1 }),
            cClient: makeCard({ last_review: t2, reps: 4 }),
          },
        },
        {
          pipeline: 'title-ko',
          scopeId: 'global',
          updatedAt: t2,
          cards: { tk1: makeCard({ last_review: t2, reps: 2 }) },
        },
        {
          pipeline: 'vocab-transform',
          scopeId: 'global',
          updatedAt: t2,
          cards: { vt1: makeCard({ last_review: t2, reps: 3 }) },
        },
        {
          pipeline: 'arrange',
          scopeId: 'global',
          updatedAt: t2,
          cards: { ar1: makeCard({ last_review: t2, reps: 1 }) },
        },
      ],
    }

    const merged = mergeSyncSnapshots(server, staleDevice)
    assert.equal(merged.updatedAt, t1) // Stale t0 must not rewind updatedAt
    assert.equal(merged.userState.userGrade, 2) // LWW keeps newer server
    assert.equal(merged.userState.tutorialSeenVersion, 1) // LWW keeps newer server
    assert.deepEqual(merged.userState.trash['recall-meaning'].p1, ['trash-server'])
    // uiPrefs preserves server's defined keys while keeping non-conflicting key from older
    assert.deepEqual(merged.userState.uiPrefs, {
      layout: 'tb',
      source: '교과서',
      showNumbers: true,
      ttsRate: 1.1,
    })
    assert.deepEqual(merged.userState.dailyActivity, { '2026-09-01': 14, '2026-09-02': 5 })
    assert.deepEqual(merged.userState.dailyNew['recall-meaning'], {
      '2026-09-01': 8,
      '2026-09-02': 6,
    })
    assert.deepEqual(merged.userState.dailyNew['recall-cloze'], { '2026-09-01': 9 })
    assert.deepEqual(merged.userState.seenTitleIds, ['t1', 't2', 't3'])
    assert.deepEqual(
      merged.userState.customFocus['recall-meaning'].p1.map((u) => u.id),
      ['u-server', 'u-client'],
    )

    // All 6 pipelines preserved!
    assert.deepEqual(
      merged.fsrsStates.map((s) => s.pipeline),
      ['recall-meaning', 'recall-cloze', 'title-en', 'title-ko', 'vocab-transform', 'arrange'],
    )
    const rmSlice = merged.fsrsStates[0]
    assert.equal(rmSlice.cards.c1.reps, 2) // t1 beat t0
    assert.equal(rmSlice.cards.cServer.reps, 1)
    assert.equal(rmSlice.cards.cClient.reps, 4)

    // Idempotency
    const twice = mergeSyncSnapshots(merged, merged)
    assert.deepEqual(twice, merged)

    // Epoch-0 server default loses LWW to real client snapshot
    const freshMerged = mergeSyncSnapshots(createDefaultSyncSnapshot(), server)
    assert.equal(freshMerged.userState.userGrade, 2)
    assert.equal(freshMerged.userState.tutorialSeenVersion, 1)
    assert.equal(freshMerged.updatedAt, t1)
  })

  test('Object.prototype keys (toString, valueOf, hasOwnProperty) in customFocus, dailyActivity & fsrsStates[].cards merge safely', () => {
    const protoKeys = ['toString', 'valueOf', 'hasOwnProperty'] as const
    const unreviewedCard: SerializedFsrsCard = {
      due: '2026-09-10T00:00:00.000Z',
      stability: 4.5,
      difficulty: 5.1,
      elapsed_days: 1,
      scheduled_days: 4,
      learning_steps: 0,
      reps: 0,
      lapses: 0,
      state: 0,
    }

    // 1. mergeFsrsCards preserves unreviewed cards keyed by Object.prototype property names
    const mergedCards = mergeFsrsCards(
      {},
      {
        toString: unreviewedCard,
        valueOf: unreviewedCard,
        hasOwnProperty: unreviewedCard,
      },
    )
    for (const key of protoKeys) {
      assert.equal(Object.hasOwn(mergedCards, key), true)
      assert.deepEqual(mergedCards[key], unreviewedCard)
    }

    // 2. mergeSyncSnapshots handles Object.prototype keys in customFocus, dailyActivity, & cards without crashing or corrupting
    const validated = validateAndNormalizeSyncSnapshot({
      updatedAt: '2026-09-06T00:00:00.000Z',
      userState: {
        userGrade: 3,
        tutorialSeenVersion: 1,
        customFocus: {
          'recall-meaning': {
            toString: [{ id: 'cf-ts', sentenceIndex: 0, phrase: 'word', meaning: '단어' }],
            valueOf: [{ id: 'cf-vo', sentenceIndex: 1, phrase: 'term', meaning: '용어' }],
            hasOwnProperty: [{ id: 'cf-hop', sentenceIndex: 2, phrase: 'clue', meaning: '단서' }],
          },
          'recall-cloze': {},
        },
        dailyActivity: {
          toString: 3,
          valueOf: 5,
          hasOwnProperty: 7,
        },
      },
      fsrsStates: [
        {
          pipeline: 'vocab-transform',
          scopeId: 'global',
          updatedAt: '2026-09-06T01:00:00.000Z',
          cards: {
            toString: unreviewedCard,
            valueOf: unreviewedCard,
            hasOwnProperty: unreviewedCard,
          },
        },
      ],
    })
    assert.equal(validated.ok, true)
    if (!validated.ok) return

    const merged = mergeSyncSnapshots(createDefaultSyncSnapshot(), validated.snapshot)
    for (const key of protoKeys) {
      assert.equal(Object.hasOwn(merged.userState.customFocus['recall-meaning'], key), true)
      assert.equal(merged.userState.customFocus['recall-meaning'][key].length, 1)
      assert.equal(Object.hasOwn(merged.userState.dailyActivity, key), true)
      assert.equal(Object.hasOwn(merged.fsrsStates[0].cards, key), true)
      assert.deepEqual(merged.fsrsStates[0].cards[key], unreviewedCard)
    }
    assert.equal(merged.userState.dailyActivity.toString, 3)
    assert.equal(merged.userState.dailyActivity.valueOf, 5)
    assert.equal(merged.userState.dailyActivity.hasOwnProperty, 7)

    // Merging back in reverse direction (existing has proto keys, incoming is empty) also preserves cleanly
    const mergedReverse = mergeSyncSnapshots(merged, createDefaultSyncSnapshot())
    assert.deepEqual(mergedReverse, merged)
  })

  test('mergeFsrsStates folds duplicate (pipeline, scopeId) slices in existing without dropping cards', () => {
    const t1 = '2026-09-01T10:00:00.000Z'
    const t2 = '2026-09-01T12:00:00.000Z'
    const merged = mergeFsrsStates(
      [
        {
          pipeline: 'title-en',
          scopeId: 'global',
          updatedAt: t1,
          cards: {
            cardA: makeCard({ last_review: t1, reps: 2 }),
            shared: makeCard({ last_review: t2, reps: 5 }),
          },
        },
        {
          pipeline: 'title-en',
          scopeId: 'global',
          updatedAt: t2,
          cards: {
            cardB: makeCard({ last_review: t2, reps: 3 }),
            shared: makeCard({ last_review: t1, reps: 1 }),
          },
        },
      ],
      [],
    )
    assert.equal(merged.length, 1)
    assert.equal(merged[0].updatedAt, t2)
    assert.deepEqual(Object.keys(merged[0].cards).sort(), ['cardA', 'cardB', 'shared'])
    assert.equal(merged[0].cards.cardA.reps, 2)
    assert.equal(merged[0].cards.cardB.reps, 3)
    assert.equal(merged[0].cards.shared.reps, 5)
  })

  test('isSecureRequest preserves Secure on https:// even with spoofed x-forwarded-proto: http', () => {
    assert.equal(
      isSecureRequest(
        new Request('https://readon.example/api/auth/login', {
          headers: { 'x-forwarded-proto': 'http' },
        }),
      ),
      true,
    )
    assert.equal(
      isSecureRequest(
        new Request('https://readon.example/api/auth/login'),
      ),
      true,
    )
    assert.equal(
      isSecureRequest(
        new Request('http://127.0.0.1/api/auth/login', {
          headers: { 'x-forwarded-proto': 'https, http' },
        }),
      ),
      true,
    )
    assert.equal(
      isSecureRequest(
        new Request('http://127.0.0.1/api/auth/login', {
          headers: { 'x-forwarded-proto': 'http' },
        }),
      ),
      false,
    )
    assert.equal(
      isSecureRequest(new Request('http://127.0.0.1/api/auth/login')),
      false,
    )
  })

  test('Passage assistant authenticates, grounds responses, caches summaries and enforces quotas', async (t) => {
    const { db, raw } = createSqliteD1Mock()
    t.after(() => raw.close())
    const env: Env = { DB: db, OPENAI_API_KEY: 'mock-luna-key' }
    const url = 'https://readon.example'
    const status = await worker.fetch(new Request(url + '/api/passage-assistant'), { DB: db })
    assert.deepEqual(await status.json(), { enabled: false })
    const registration = await worker.fetch(new Request(url + '/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'luna-reader', password: 'password123' }),
    }), env)
    assert.equal(registration.status, 201)
    const cookie = registration.headers.get('set-cookie')?.split(';')[0] ?? ''

    let calls = 0
    const history = [{ question: '무엇을 준비해?', answer: '새 홍보 소책자를 준비하고 있어요.' }]
    const upstream = t.mock.method(globalThis, 'fetch', async (endpoint: string, init: RequestInit) => {
      const data = JSON.parse(init.body as string)
      assert.equal(new Headers(init.headers).get('authorization'), 'Bearer mock-luna-key')
      if (endpoint.endsWith('/moderations')) {
        return Response.json({ results: [{ flagged: data.input === 'blocked test question' }] })
      }
      assert.equal(endpoint, 'https://api.openai.com/v1/responses')
      assert.equal(data.model, 'gpt-6-luna')
      assert.equal(data.store, false)
      const input = JSON.parse(data.input)
      assert.equal(input.passage.sentences[1].number, 2)
      assert.match(input.passage.sentences[1].english, /Pendington High School/)
      assert.doesNotMatch(data.input, /luna-reader|private extra/)
      assert.deepEqual(input.followUp, input.question === '그걸 왜 만들어?' ? history : undefined)
      calls += 1
      return Response.json({ status: 'completed', output: [{ type: 'message', content: [{
        type: 'output_text', text: JSON.stringify({ points: [
          { text: '새 홍보 소책자를 준비하고 있어요.', evidence: [
            { sentence: 2, quote: 'preparing a new school promotional brochure' },
            { sentence: 1, quote: 'a made-up phrase' },
          ] },
          { text: '근거 없는 주장', evidence: [{ sentence: 900, quote: 'not real' }] },
        ] }),
      }] }] })
    })

    const ask = (input: Record<string, unknown>, session = cookie) => worker.fetch(new Request(url + '/api/passage-assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: session },
      body: JSON.stringify({ passageId: 'mock-2026-09-18', ...input }),
    }), env)

    assert.equal((await ask({ action: 'summary' }, '')).status, 401)
    assert.equal((await ask({ action: 'question', question: '무슨 내용이야?', passageId: 'missing' })).status, 404)
    assert.equal((await ask({ action: 'question', question: 'x'.repeat(401) })).status, 400)
    assert.equal((await ask({ action: 'question', question: '무슨 내용이야?', sentence: 500 })).status, 400)
    assert.equal((await ask({ action: 'question', question: '그걸 왜 만들어?', history: Array(4).fill(history[0]) })).status, 400)
    assert.equal((await ask({ action: 'question', question: '그걸 왜 만들어?', history: [{ ...history[0], answer: 'x'.repeat(801) }] })).status, 400)
    assert.equal(upstream.mock.callCount(), 0)
    assert.equal((await ask({ action: 'question', question: 'blocked test question' })).status, 422)
    assert.equal(calls, 0)

    const answer = await ask({ action: 'question', question: '무엇을 준비해?', context: 'private extra', sentence: 2 })
    assert.equal(answer.status, 200)
    const expected = { points: [{ text: '새 홍보 소책자를 준비하고 있어요.', evidence: [
      { sentence: 2, quote: 'preparing a new school promotional brochure' },
    ] }] }
    assert.deepEqual(await answer.json(), expected)
    assert.equal(calls, 1)
    const followUp = await ask({ action: 'question', question: '그걸 왜 만들어?', history: [
      { ...history[0], extra: 'private extra' },
    ] })
    assert.equal(followUp.status, 200)
    assert.deepEqual(await followUp.json(), expected)
    assert.deepEqual(await (await ask({ action: 'summary' })).json(), expected)
    assert.deepEqual(await (await ask({ action: 'summary' })).json(), expected)
    assert.equal(calls, 3)

    // The blocked question, two answered questions, and first summary used four slots.
    const attempts = await Promise.all(Array.from({ length: 47 }, () =>
      ask({ action: 'question', question: '무엇을 준비해?' })))
    assert.equal(attempts.filter((response) => response.status === 200).length, 46)
    const rejected = attempts.filter((response) => response.status === 429)
    assert.equal(rejected.length, 1)
    assert.equal((await rejected[0].json()).error.code, 'ASSISTANT_DAILY_LIMIT')
    assert.equal(calls, 49)
    assert.deepEqual(await (await ask({ action: 'summary' })).json(), expected)
    assert.equal(calls, 49)
  })

  test('node:sqlite D1 mock: ensureSchema idempotency, env.INVITE_CODE override, HTTPS Secure cookie, open registration, & ASSETS fallback', async () => {
    const { db: db1, raw: raw1 } = createSqliteD1Mock()
    const { db: db2, raw: raw2 } = createSqliteD1Mock()

    try {
      // Idempotent ensureSchema across repeated calls + separate DB instances
      await Promise.all([ensureSchema(db1), ensureSchema(db1)])
      await ensureSchema(db2)

      let assetsCalled = false
      const env: Env = {
        DB: db1,
        INVITE_CODE: 'SEED2026',
        ASSETS: {
          async fetch() {
            assetsCalled = true
            return new Response('<html>SPA</html>', {
              status: 200,
              headers: { 'Content-Type': 'text/html' },
            })
          },
        },
      }

      // Non-/api route falls back to ASSETS
      const spaRes = await worker.fetch(new Request('http://127.0.0.1/practice'), env)
      assert.equal(spaRes.status, 200)
      assert.equal(assetsCalled, true)

      // First user registers over HTTPS -> receives Secure cookie & seeded env.INVITE_CODE
      const regAdminRes = await worker.fetch(
        new Request('https://readon.example/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: '홍길동',
            password: 'password123',
          }),
        }),
        env,
      )
      assert.equal(regAdminRes.status, 201)
      const adminCookie = regAdminRes.headers.get('set-cookie') ?? ''
      assert.match(adminCookie, /readon_session=[0-9a-f]{64}/)
      assert.match(adminCookie, /HttpOnly/)
      assert.match(adminCookie, /SameSite=Lax/)
      assert.match(adminCookie, /Max-Age=2592000/)
      assert.match(adminCookie, /;\s*Secure\b/)

      const adminBody = (await regAdminRes.json()) as {
        user: { username: string; role: string }
        inviteCode: string
      }
      assert.equal(adminBody.user.role, 'admin')
      assert.equal(adminBody.user.username, '홍길동')
      assert.equal(adminBody.inviteCode, 'SEED2026')

      const usageUrl = 'https://readon.example/api/usage'
      const usage = { event: 'review_start', theme: 'dark', variant: 'outline' }
      const postUsage = (origin: string, body: unknown) => worker.fetch(new Request(usageUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify(body),
      }), env)
      assert.equal((await postUsage('https://other.example', usage)).status, 403)
      assert.equal((await postUsage('https://readon.example', { ...usage, event: 'unknown' })).status, 400)
      assert.equal((await postUsage('https://readon.example', usage)).status, 204)
      assert.equal((await postUsage('https://readon.example', usage)).status, 204)

      const adminUsageUrl = 'https://readon.example/api/admin/usage'
      assert.equal((await worker.fetch(new Request(adminUsageUrl), env)).status, 401)
      const summary = await worker.fetch(new Request(adminUsageUrl, {
        headers: { Cookie: adminCookie.split(';')[0] },
      }), env)
      assert.deepEqual(await summary.json(), {
        rows: [{ ...usage, total: 2 }],
        nonAdminRows: [{ ...usage, total: 2 }],
      })

      // Admin rotates invite code -> MUST override env.INVITE_CODE!
      const rawCookiePair = adminCookie.split(';')[0]
      const rotateRes = await worker.fetch(
        new Request('https://readon.example/api/admin/invite-code', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: rawCookiePair,
          },
          body: JSON.stringify({ customCode: 'NEWCODE99' }),
        }),
        env,
      )
      assert.equal(rotateRes.status, 200)
      const rotateJson = (await rotateRes.json()) as { inviteCode: string }
      assert.equal(rotateJson.inviteCode, 'NEWCODE99')

      // Public signup still sends a Secure cookie when forwarded over HTTPS.
      const newCodeRes = await worker.fetch(
        new Request('http://127.0.0.1/api/auth/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-proto': 'https',
          },
          body: JSON.stringify({
            username: 'member_02',
            password: 'password123',
          }),
        }),
        env,
      )
      assert.equal(newCodeRes.status, 201)
      assert.match(newCodeRes.headers.get('set-cookie') ?? '', /;\s*Secure\b/)

      // Validation edge cases: invalid usernames & passwords -> 400
      for (const badUser of ['a', 'a'.repeat(21), 'bad space', 'user@1']) {
        const r = await worker.fetch(
          new Request('http://127.0.0.1/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: badUser,
              password: 'password123',
              inviteCode: 'NEWCODE99',
            }),
          }),
          env,
        )
        assert.equal(r.status, 400, `Expected 400 for username ${badUser}`)
      }
      for (const badPass of ['123', 'x'.repeat(129)]) {
        const r = await worker.fetch(
          new Request('http://127.0.0.1/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: 'validuser',
              password: badPass,
              inviteCode: 'NEWCODE99',
            }),
          }),
          env,
        )
        assert.equal(r.status, 400)
      }

      // Seed 30 existing users, then register another member through the public API.
      const nowIso = new Date().toISOString()
      const insertUser = raw1.prepare(
        `INSERT INTO users (id, username, display_name, password_hash, role, disabled, created_at, updated_at, last_login_at)
         VALUES (?, ?, ?, ?, 'member', 0, ?, ?, ?)`,
      )
      for (let i = 3; i <= 30; i++) {
        insertUser.run(`uid-${i}`, `user_${i}`, `User ${i}`, 'dummy', nowIso, nowIso, nowIso)
      }

      // The next registration succeeds without an invite.
      const capRes = await worker.fetch(
        new Request('http://127.0.0.1/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: 'user_31',
            password: 'password123',
          }),
        }),
        env,
      )
      assert.equal(capRes.status, 201)
      const signup = (await capRes.json()) as { user: { role: string } }
      assert.equal(signup.user.role, 'member')
    } finally {
      raw1.close()
      raw2.close()
    }
  })

  test('node:sqlite D1 mock: expired session, lingering disabled session, rate-limit isolation, NFD Hangul, & 413 guard', async () => {
    const { db, raw } = createSqliteD1Mock()
    try {
      const env: Env = { DB: db }
      await ensureSchema(db)

      // Register admin with NFD Hangul username -> stored normalized as NFC
      const nfdHangul = '김철수'.normalize('NFD')
      const nfcHangul = '김철수'.normalize('NFC')
      const regRes = await worker.fetch(
        new Request('http://127.0.0.1/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: nfdHangul, password: 'password123' }),
        }),
        env,
      )
      assert.equal(regRes.status, 201)
      const regJson = (await regRes.json()) as { user: { id: string; username: string }; inviteCode: string }
      assert.equal(regJson.user.username, nfcHangul)

      // Oversized body (> 64KB) -> 413 PAYLOAD_TOO_LARGE
      const hugeRes = await worker.fetch(
        new Request('http://127.0.0.1/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: nfcHangul, password: 'a'.repeat(70_000) }),
        }),
        env,
      )
      assert.equal(hugeRes.status, 413)
      assertErrorShape((await hugeRes.json()) as Record<string, unknown>, 'PAYLOAD_TOO_LARGE')

      // Rate-limit isolation: 10 failed attempts for (ip1, nfcHangul) -> 11th returns 429
      // Meanwhile different IP (ip2) can still log in and clears only its own (ip2, nfcHangul)
      for (let i = 0; i < 10; i++) {
        const f = await worker.fetch(
          new Request('http://127.0.0.1/api/auth/login', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'cf-connecting-ip': '203.0.113.10',
            },
            body: JSON.stringify({ username: nfcHangul, password: 'wrong' }),
          }),
          env,
        )
        assert.equal(f.status, 401)
      }
      const blockedIp1 = await worker.fetch(
        new Request('http://127.0.0.1/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'cf-connecting-ip': '203.0.113.10',
          },
          body: JSON.stringify({ username: nfcHangul, password: 'password123' }),
        }),
        env,
      )
      assert.equal(blockedIp1.status, 429)

      // Different IP is unaffected and succeeds using NFD input
      const okIp2 = await worker.fetch(
        new Request('http://127.0.0.1/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'cf-connecting-ip': '203.0.113.20',
          },
          body: JSON.stringify({ username: nfdHangul, password: 'password123' }),
        }),
        env,
      )
      assert.equal(okIp2.status, 200)
      const ip2Cookie = (okIp2.headers.get('set-cookie') ?? '').split(';')[0]

      // Expired session row -> 401 + clears cookie + deletes row
      raw
        .prepare("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z'")
        .run()
      const expiredMe = await worker.fetch(
        new Request('http://127.0.0.1/api/auth/me', {
          headers: { Cookie: ip2Cookie },
        }),
        env,
      )
      assert.equal(expiredMe.status, 401)
      assert.match(expiredMe.headers.get('set-cookie') ?? '', /Max-Age=0/)

      // Re-login and simulate a lingering session row on a disabled account -> 403 ACCOUNT_DISABLED
      const relogin = await worker.fetch(
        new Request('http://127.0.0.1/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'cf-connecting-ip': '203.0.113.20',
          },
          body: JSON.stringify({ username: nfcHangul, password: 'password123' }),
        }),
        env,
      )
      assert.equal(relogin.status, 200)
      const lingeringCookie = (relogin.headers.get('set-cookie') ?? '').split(';')[0]
      raw.prepare('UPDATE users SET disabled = 1 WHERE id = ?').run(regJson.user.id)

      const disabledMe = await worker.fetch(
        new Request('http://127.0.0.1/api/auth/me', {
          headers: { Cookie: lingeringCookie },
        }),
        env,
      )
      assert.equal(disabledMe.status, 403)
      assertErrorShape((await disabledMe.json()) as Record<string, unknown>, 'ACCOUNT_DISABLED')
      assert.match(disabledMe.headers.get('set-cookie') ?? '', /Max-Age=0/)
    } finally {
      raw.close()
    }
  })
})

// ============================================================================
// Suite C — Live wrangler dev + Local SQLite D1 Integration Tests
// ============================================================================
describe('Suite C — Live wrangler dev + Local SQLite D1 HTTP integration tests', () => {
  let child: ChildProcess | null = null
  let tmpDir = ''
  let baseUrl = ''
  let cleanedUp = false

  const cleanup = async () => {
    if (cleanedUp) return
    cleanedUp = true

    if (child && child.pid && child.exitCode === null) {
      const pid = child.pid
      try {
        process.kill(-pid, 'SIGTERM')
      } catch {
        try {
          child.kill('SIGTERM')
        } catch {
          // already dead
        }
      }

      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          try {
            process.kill(-pid, 'SIGKILL')
          } catch {
            try {
              child?.kill('SIGKILL')
            } catch {
              // ignore
            }
          }
          resolve()
        }, 5_000)

        child?.once('exit', () => {
          clearTimeout(timer)
          resolve()
        })
      })
    }

    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  }

  const syncCleanupOnProcessExit = () => {
    if (cleanedUp) return
    cleanedUp = true
    if (child && child.pid && child.exitCode === null) {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        // ignore
      }
    }
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }
  }

  before(async () => {
    const port = await getFreePort()
    const inspectorPort = await getFreePort()
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'readon-worker-test-'))
    const persistDir = path.join(tmpDir, 'd1-state')
    baseUrl = `http://127.0.0.1:${port}`

    const wranglerBin = path.resolve(repoRoot, 'node_modules/.bin/wrangler')
    const args = [
      'dev',
      '--local',
      '--ip',
      '127.0.0.1',
      '--port',
      String(port),
      '--inspector-port',
      String(inspectorPort),
      '--persist-to',
      persistDir,
      '--show-interactive-dev-session=false',
      '--log-level',
      'warn',
    ]

    if (!fs.existsSync(path.join(repoRoot, 'dist', 'index.html'))) {
      const tmpDist = path.join(tmpDir, 'dist')
      fs.mkdirSync(tmpDist, { recursive: true })
      fs.writeFileSync(
        path.join(tmpDist, 'index.html'),
        '<!doctype html><html><body>SPA</body></html>',
      )
      args.push('--assets', tmpDist)
    }

    process.on('exit', syncCleanupOnProcessExit)

    let logs = ''
    child = spawn(wranglerBin, args, {
      cwd: repoRoot,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' },
    })
    child.stdout?.on('data', (chunk) => {
      logs += String(chunk)
    })
    child.stderr?.on('data', (chunk) => {
      logs += String(chunk)
    })

    const deadline = Date.now() + 30_000
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new Error(`wrangler dev exited early (${child.exitCode}):\n${logs}`)
      }
      try {
        const res = await fetch(`${baseUrl}/api/health`)
        if (res.ok) return
      } catch {
        // not ready yet
      }
      await new Promise((r) => setTimeout(r, 200))
    }

    throw new Error(`Timed out waiting for wrangler dev on ${baseUrl}:\n${logs}`)
  })

  after(async () => {
    process.off('exit', syncCleanupOnProcessExit)
    await cleanup()
  })

  test('full end-to-end Worker API lifecycle: health, auth, rate-limit, admin, multi-device sync, & error routes', async () => {
    const anon = new CookieClient(baseUrl)
    const admin = new CookieClient(baseUrl)
    const member2 = new CookieClient(baseUrl)
    const member3 = new CookieClient(baseUrl)

    // 1. Health on empty DB
    const health0 = await anon.request('/api/health')
    assert.equal(health0.status, 200)
    assertJsonHeaders(health0.res)
    assert.deepEqual(health0.json, { ok: true, db: 'ok', hasAdmin: false })

    // 2. Unauthenticated guards -> 401
    for (const protectedPath of ['/api/auth/me', '/api/sync', '/api/admin/users']) {
      const r = await anon.request(protectedPath)
      assert.equal(r.status, 401, `Expected 401 on ${protectedPath}`)
      assertJsonHeaders(r.res)
      assertErrorShape(r.json, 'UNAUTHORIZED')
    }

    // 3. First-user Admin bootstrap (no inviteCode required)
    const regAdmin = await admin.request('/api/auth/register', {
      method: 'POST',
      body: { username: 'Admin01', displayName: '방장', password: 'password123' },
    })
    assert.equal(regAdmin.status, 201)
    assertJsonHeaders(regAdmin.res)
    const adminUser = regAdmin.json.user as Record<string, unknown>
    assert.equal(adminUser.role, 'admin')
    assert.equal(adminUser.username, 'admin01')
    assert.equal(adminUser.displayName, '방장')
    assert.equal(typeof regAdmin.json.inviteCode, 'string')
    const initialInviteCode = regAdmin.json.inviteCode as string
    assert.ok(initialInviteCode.length >= 4)

    const adminSetCookie = regAdmin.setCookies.find((c) => c.startsWith('readon_session=')) ?? ''
    assert.match(adminSetCookie, /HttpOnly/)
    assert.match(adminSetCookie, /SameSite=Lax/)
    assert.match(adminSetCookie, /Path=\//)
    assert.match(adminSetCookie, /Max-Age=2592000/)
    assert.doesNotMatch(adminSetCookie, /;\s*Secure\b/)

    // Health now reports hasAdmin: true
    const health1 = await anon.request('/api/health')
    assert.deepEqual(health1.json, { ok: true, db: 'ok', hasAdmin: true })

    // GET /api/auth/me with admin cookie
    const adminMe = await admin.request('/api/auth/me')
    assert.equal(adminMe.status, 200)
    assert.equal((adminMe.json.user as Record<string, unknown>).id, adminUser.id)

    // 4. Member signup is open even when an administrator already exists.
    const regMember2 = await member2.request('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'Member02',
        displayName: '친구2',
        password: 'password123',
      },
    })
    assert.equal(regMember2.status, 201)
    const member2User = regMember2.json.user as Record<string, unknown>
    assert.equal(member2User.role, 'member')
    assert.equal(member2User.username, 'member02')

    const profilePath = '/api/auth/profile'
    const changeProfile = {
      method: 'PATCH',
      body: { expectedUserId: member2User.id, displayName: '  문장 탐험가  ' },
    }
    assert.equal((await anon.request(profilePath, changeProfile)).status, 401)
    const wrongAccount = await member2.request(profilePath, {
      method: 'PATCH',
      body: { expectedUserId: adminUser.id, displayName: '다른 계정 이름' },
    })
    assert.equal(wrongAccount.status, 409)
    assertErrorShape(wrongAccount.json, 'ACCOUNT_CHANGED')
    for (const displayName of ['', 'x'.repeat(41), '두\n줄']) {
      const invalid = await member2.request(profilePath, {
        method: 'PATCH',
        body: { expectedUserId: member2User.id, displayName },
      })
      assert.equal(invalid.status, 400)
      assertErrorShape(invalid.json, 'INVALID_DISPLAY_NAME')
    }
    const profile = await member2.request(profilePath, changeProfile)
    assert.equal(profile.status, 200)
    assert.deepEqual(profile.json.user, { ...member2User, displayName: '문장 탐험가' })
    assert.deepEqual((await member2.request('/api/auth/me')).json.user, profile.json.user)
    const renamedList = await admin.request('/api/admin/users')
    const renamedMember = (renamedList.json.users as Array<Record<string, unknown>>)
      .find((user) => user.id === member2User.id)
    assert.equal(renamedMember?.displayName, '문장 탐험가')
    assert.equal('inviteCode' in regMember2.json, false)

    // 5. Duplicate username (case-insensitive) & input validation
    const dupUser = await anon.request('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'ADMIN01',
        password: 'password123',
        inviteCode: initialInviteCode,
      },
    })
    assert.equal(dupUser.status, 409)
    assertErrorShape(dupUser.json, 'USERNAME_TAKEN')

    const shortPass = await anon.request('/api/auth/register', {
      method: 'POST',
      body: { username: 'newkid', password: '123', inviteCode: initialInviteCode },
    })
    assert.equal(shortPass.status, 400)
    assertErrorShape(shortPass.json, 'INVALID_PASSWORD')

    // 6. Non-admin forbidden on all /api/admin/* endpoints
    assert.equal((await member2.request('/api/admin/users')).status, 403)
    assert.equal(
      (await member2.request('/api/admin/invite-code', { method: 'POST', body: {} })).status,
      403,
    )
    assert.equal(
      (
        await member2.request('/api/admin/reset-password', {
          method: 'POST',
          body: { userId: adminUser.id, newPassword: 'newpassword' },
        })
      ).status,
      403,
    )
    assert.equal(
      (
        await member2.request(`/api/admin/users/${adminUser.id}`, {
          method: 'PATCH',
          body: { disabled: true },
        })
      ).status,
      403,
    )

    // 7. Login rate limiting (10 failures -> 11th returns 429 + Retry-After)
    for (let i = 1; i <= 10; i++) {
      const fail = await anon.request('/api/auth/login', {
        method: 'POST',
        body: { username: 'ratelimit_target', password: 'wrongpassword' },
      })
      assert.equal(fail.status, 401, `Attempt ${i} should be 401`)
      assertErrorShape(fail.json, 'INVALID_CREDENTIALS')
    }
    const limited = await anon.request('/api/auth/login', {
      method: 'POST',
      body: { username: 'ratelimit_target', password: 'wrongpassword' },
    })
    assert.equal(limited.status, 429)
    assertErrorShape(limited.json, 'RATE_LIMITED')
    assert.ok(Number(limited.res.headers.get('retry-after')) >= 1)

    // 8. Session logout revocation
    const capturedMember2Cookie = member2.getCookieHeader()
    assert.ok(capturedMember2Cookie.includes('readon_session='))
    const logoutRes = await member2.request('/api/auth/logout', { method: 'POST' })
    assert.equal(logoutRes.status, 200)
    assert.deepEqual(logoutRes.json, { ok: true })
    assert.match(logoutRes.setCookies.join(';'), /Max-Age=0/)

    // Replaying captured cookie must fail 401 (D1 row deleted)
    const replayMe = await anon.request('/api/auth/me', {
      headers: { cookie: capturedMember2Cookie },
    })
    assert.equal(replayMe.status, 401)

    // 9. Password change (revokes other sessions, invalidates old password)
    const member2OtherDevice = new CookieClient(baseUrl)
    assert.equal(
      (
        await member2.request('/api/auth/login', {
          method: 'POST',
          body: { username: 'member02', password: 'password123' },
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await member2OtherDevice.request('/api/auth/login', {
          method: 'POST',
          body: { username: 'member02', password: 'password123' },
        })
      ).status,
      200,
    )

    const badChange = await member2.request('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword: 'wrong', newPassword: 'newpassword456' },
    })
    assert.equal(badChange.status, 401)

    const okChange = await member2.request('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword: 'password123', newPassword: 'newpassword456' },
    })
    assert.equal(okChange.status, 200)
    assert.deepEqual(okChange.json, { ok: true })

    // Current session stays valid; other device session revoked!
    assert.equal((await member2.request('/api/auth/me')).status, 200)
    assert.equal((await member2OtherDevice.request('/api/auth/me')).status, 401)

    // Old password fails, new password works
    assert.equal(
      (
        await anon.request('/api/auth/login', {
          method: 'POST',
          body: { username: 'member02', password: 'password123' },
        })
      ).status,
      401,
    )
    const relogin = new CookieClient(baseUrl)
    assert.equal(
      (
        await relogin.request('/api/auth/login', {
          method: 'POST',
          body: { username: 'member02', password: 'newpassword456' },
        })
      ).status,
      200,
    )

    // 10. Admin management endpoints
    const list1 = await admin.request('/api/admin/users')
    assert.equal(list1.status, 200)
    assert.equal(list1.json.inviteCode, initialInviteCode)
    const users1 = list1.json.users as Array<Record<string, unknown>>
    assert.equal(users1.length, 2)
    for (const u of users1) {
      assert.equal('password_hash' in u, false)
      assert.equal('passwordHash' in u, false)
      assert.equal(u.syncedAt, null)
    }

    // Auto-rotate invite code, then set custom invite code
    const autoRot = await admin.request('/api/admin/invite-code', { method: 'POST' })
    assert.equal(autoRot.status, 200)
    assert.equal((autoRot.json.inviteCode as string).length, 8)

    const customRot = await admin.request('/api/admin/invite-code', {
      method: 'POST',
      body: { customCode: 'class-2026' },
    })
    assert.equal(customRot.status, 200)
    assert.equal(customRot.json.inviteCode, 'CLASS-2026')

    // Code rotation has no bearing on public signup.
    const regMember3 = await member3.request('/api/auth/register', {
      method: 'POST',
      body: { username: 'member03', password: 'initpass' },
    })
    assert.equal(regMember3.status, 201)
    const member3Id = (regMember3.json.user as Record<string, unknown>).id as string

    // Admin resets Member 3's password -> revokes Member 3's active session immediately
    const resetRes = await admin.request('/api/admin/reset-password', {
      method: 'POST',
      body: { userId: member3Id, newPassword: 'resetpass99' },
    })
    assert.equal(resetRes.status, 200)
    assert.equal((await member3.request('/api/auth/me')).status, 401)
    assert.equal(
      (
        await member3.request('/api/auth/login', {
          method: 'POST',
          body: { username: 'member03', password: 'resetpass99' },
        })
      ).status,
      200,
    )

    // Self-disable admin rejected 400
    const selfDisable = await admin.request(`/api/admin/users/${adminUser.id}`, {
      method: 'PATCH',
      body: { disabled: true },
    })
    assert.equal(selfDisable.status, 400)
    assertErrorShape(selfDisable.json, 'CANNOT_DISABLE_SELF')

    // Disable Member 3 -> revokes session & blocks lingering cookie + fresh login
    const disableM3 = await admin.request(`/api/admin/users/${member3Id}`, {
      method: 'PATCH',
      body: { disabled: true },
    })
    assert.equal(disableM3.status, 200)
    assert.equal((disableM3.json.user as Record<string, unknown>).disabled, true)

    assert.equal((await member3.request('/api/auth/me')).status, 401)
    assert.equal((await member3.request('/api/sync')).status, 401)
    const blockedLogin = await member3.request('/api/auth/login', {
      method: 'POST',
      body: { username: 'member03', password: 'resetpass99' },
    })
    assert.equal(blockedLogin.status, 403)
    assertErrorShape(blockedLogin.json, 'ACCOUNT_DISABLED')

    // Re-enable Member 3 -> login succeeds again
    const enableM3 = await admin.request(`/api/admin/users/${member3Id}`, {
      method: 'PATCH',
      body: { disabled: false },
    })
    assert.equal(enableM3.status, 200)
    assert.equal((enableM3.json.user as Record<string, unknown>).disabled, false)
    assert.equal(
      (
        await member3.request('/api/auth/login', {
          method: 'POST',
          body: { username: 'member03', password: 'resetpass99' },
        })
      ).status,
      200,
    )

    // 11. Multi-device GET /api/sync + PUT /api/sync conflict merge
    const deviceA = new CookieClient(baseUrl)
    const deviceB = new CookieClient(baseUrl)
    assert.equal(
      (
        await deviceA.request('/api/auth/login', {
          method: 'POST',
          body: { username: 'member03', password: 'resetpass99' },
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await deviceB.request('/api/auth/login', {
          method: 'POST',
          body: { username: 'member03', password: 'resetpass99' },
        })
      ).status,
      200,
    )

    const initialSync = await deviceA.request('/api/sync')
    assert.equal(initialSync.status, 200)
    assert.equal(initialSync.json.updatedAt, EPOCH_ISO)
    assert.deepEqual(initialSync.json.fsrsStates, [])

    const T0 = '2026-09-01T09:00:00.000Z'
    const T1 = '2026-09-01T12:00:00.000Z'
    const T2 = '2026-09-01T15:00:00.000Z'
    const T3 = '2026-09-01T18:00:00.000Z'

    const putA = await deviceA.request('/api/sync', {
      method: 'PUT',
      body: {
        updatedAt: T1,
        userState: {
          userGrade: 2,
          tutorialSeenVersion: 1,
          uiPrefs: { layout: 'tb', source: '교과서' },
          customFocus: {
            'recall-meaning': {
              'mock-2026-09-18': [
                { id: 'unitA', sentenceIndex: 0, phrase: 'appeal', meaning: '호소하다' },
              ],
            },
            'recall-cloze': {},
          },
          trash: { 'recall-meaning': { 'mock-2026-09-18': ['old-trash'] }, 'recall-cloze': {} },
          dailyNew: { 'recall-meaning': { '2026-09-01': 5 }, 'recall-cloze': {} },
          dailyActivity: { '2026-09-01': 5 },
          seenTitleIds: ['t1', 't2'],
        },
        fsrsStates: [
          {
            pipeline: 'recall-meaning',
            scopeId: 'mock-2026-09-18',
            updatedAt: T1,
            cards: {
              card1: makeCard({ last_review: T1, reps: 2 }),
              cardAOnly: makeCard({ last_review: T1, reps: 1 }),
            },
          },
          {
            pipeline: 'title-en',
            scopeId: 'global',
            updatedAt: T1,
            cards: { title1: makeCard({ last_review: T1, reps: 1 }) },
          },
        ],
      },
    })
    assert.equal(putA.status, 200)
    assert.equal(typeof putA.json.syncedAt, 'string')

    // Device B pushes stale T0 snapshot with older card1, newer card2, cardBOnly, higher dailyActivity
    const putB = await deviceB.request('/api/sync', {
      method: 'PUT',
      body: {
        updatedAt: T0,
        userState: {
          userGrade: 5,
          tutorialSeenVersion: 0,
          uiPrefs: { layout: 'lr', ttsRate: 0.9 },
          customFocus: {
            'recall-meaning': {
              'mock-2026-09-18': [
                { id: 'unitB', sentenceIndex: 2, phrase: 'retain', meaning: '유지하다' },
              ],
            },
            'recall-cloze': {},
          },
          trash: { 'recall-meaning': {}, 'recall-cloze': {} },
          dailyNew: { 'recall-meaning': { '2026-09-01': 2, '2026-09-02': 4 }, 'recall-cloze': {} },
          dailyActivity: { '2026-09-01': 9, '2026-09-02': 3 },
          seenTitleIds: ['t2', 't3'],
        },
        fsrsStates: [
          {
            pipeline: 'recall-meaning',
            scopeId: 'mock-2026-09-18',
            updatedAt: T2,
            cards: {
              card1: makeCard({ last_review: T0, reps: 1 }),
              card2: makeCard({ last_review: T2, reps: 3 }),
              cardBOnly: makeCard({ last_review: T2, reps: 2 }),
            },
          },
          {
            pipeline: 'arrange',
            scopeId: 'global',
            updatedAt: T2,
            cards: { arr1: makeCard({ last_review: T2, reps: 1 }) },
          },
        ],
      },
    })
    assert.equal(putB.status, 200)

    // Verify persisted merged state via GET /api/sync from deviceA
    const getAfterMerge = await deviceA.request('/api/sync')
    assert.equal(getAfterMerge.status, 200)
    const synced = getAfterMerge.json as unknown as SyncSnapshot
    assert.equal(synced.updatedAt, T1)
    assert.equal(synced.userState.userGrade, 2)
    assert.equal(synced.userState.tutorialSeenVersion, 1)
    assert.deepEqual(synced.userState.uiPrefs, {
      layout: 'tb',
      source: '교과서',
      ttsRate: 0.9,
    })
    assert.deepEqual(synced.userState.dailyActivity, { '2026-09-01': 9, '2026-09-02': 3 })
    assert.deepEqual(synced.userState.dailyNew['recall-meaning'], {
      '2026-09-01': 5,
      '2026-09-02': 4,
    })
    assert.deepEqual(synced.userState.seenTitleIds, ['t1', 't2', 't3'])
    assert.deepEqual(
      synced.userState.customFocus['recall-meaning']['mock-2026-09-18'].map((u) => u.id),
      ['unitA', 'unitB'],
    )

    const rmSlice = synced.fsrsStates.find(
      (s) => s.pipeline === 'recall-meaning' && s.scopeId === 'mock-2026-09-18',
    )
    assert.ok(rmSlice)
    assert.equal(rmSlice.cards.card1.reps, 2) // kept T1 over T0
    assert.equal(rmSlice.cards.card2.reps, 3)
    assert.equal(rmSlice.cards.cardAOnly.reps, 1)
    assert.equal(rmSlice.cards.cardBOnly.reps, 2)
    assert.ok(synced.fsrsStates.some((s) => s.pipeline === 'title-en' && s.scopeId === 'global'))
    assert.ok(synced.fsrsStates.some((s) => s.pipeline === 'arrange' && s.scopeId === 'global'))

    // Device B pushes newer T3 update -> LWW updates userGrade & trash cleanly
    const putT3 = await deviceB.request('/api/sync', {
      method: 'PUT',
      body: {
        updatedAt: T3,
        userState: {
          userGrade: 3,
          tutorialSeenVersion: 2,
          uiPrefs: { layout: 'lr' },
          customFocus: { 'recall-meaning': {}, 'recall-cloze': {} },
          trash: { 'recall-meaning': {}, 'recall-cloze': {} },
          dailyNew: { 'recall-meaning': {}, 'recall-cloze': {} },
          dailyActivity: {},
          seenTitleIds: [],
        },
        fsrsStates: [],
      },
    })
    assert.equal(putT3.status, 200)
    const mergedT3 = putT3.json.merged as SyncSnapshot
    assert.equal(mergedT3.userState.userGrade, 3)
    assert.equal(mergedT3.userState.tutorialSeenVersion, 2)
    assert.deepEqual(mergedT3.userState.trash['recall-meaning'], {})
    assert.equal(mergedT3.userState.uiPrefs.layout, 'lr')

    // Admin user list now reflects member03 syncedAt === T3
    const list2 = await admin.request('/api/admin/users')
    const m3Summary = (list2.json.users as Array<Record<string, unknown>>).find(
      (u) => u.id === member3Id,
    )
    assert.equal(m3Summary?.syncedAt, T3)

    // 12. Live HTTP regression tests: Object.prototype keys round-trip & strict 400 validation
    const unreviewedProtoCard: SerializedFsrsCard = {
      due: '2026-09-10T00:00:00.000Z',
      stability: 4.5,
      difficulty: 5.1,
      elapsed_days: 1,
      scheduled_days: 4,
      learning_steps: 0,
      reps: 0,
      lapses: 0,
      state: 0,
    }
    const T4 = '2026-09-02T00:00:00.000Z'
    const putProtoKeys = await deviceA.request('/api/sync', {
      method: 'PUT',
      body: {
        updatedAt: T4,
        userState: {
          userGrade: 3,
          tutorialSeenVersion: 2,
          customFocus: {
            'recall-meaning': {
              toString: [{ id: 'cf-ts', sentenceIndex: 0, phrase: 'word', meaning: '단어' }],
              valueOf: [{ id: 'cf-vo', sentenceIndex: 1, phrase: 'term', meaning: '용어' }],
              hasOwnProperty: [{ id: 'cf-hop', sentenceIndex: 2, phrase: 'clue', meaning: '단서' }],
            },
            'recall-cloze': {},
          },
          trash: { 'recall-meaning': {}, 'recall-cloze': {} },
          dailyNew: { 'recall-meaning': {}, 'recall-cloze': {} },
          dailyActivity: {},
          seenTitleIds: [],
        },
        fsrsStates: [
          {
            pipeline: 'vocab-transform',
            scopeId: 'global',
            updatedAt: T4,
            cards: {
              toString: unreviewedProtoCard,
              valueOf: unreviewedProtoCard,
              hasOwnProperty: unreviewedProtoCard,
            },
          },
        ],
      },
    })
    assert.equal(putProtoKeys.status, 200)
    const putProtoMerged = putProtoKeys.json.merged as SyncSnapshot
    const getProtoAfter = await deviceA.request('/api/sync')
    assert.equal(getProtoAfter.status, 200)
    const persistedProto = getProtoAfter.json as unknown as SyncSnapshot
    const vtSlicePut = putProtoMerged.fsrsStates.find(
      (s) => s.pipeline === 'vocab-transform' && s.scopeId === 'global',
    )
    const vtSliceGet = persistedProto.fsrsStates.find(
      (s) => s.pipeline === 'vocab-transform' && s.scopeId === 'global',
    )
    assert.ok(vtSlicePut)
    assert.ok(vtSliceGet)
    for (const protoKey of ['toString', 'valueOf', 'hasOwnProperty'] as const) {
      assert.equal(Object.hasOwn(persistedProto.userState.customFocus['recall-meaning'], protoKey), true)
      assert.equal(persistedProto.userState.customFocus['recall-meaning'][protoKey].length, 1)
      assert.deepEqual(vtSlicePut.cards[protoKey], unreviewedProtoCard)
      assert.deepEqual(vtSliceGet.cards[protoKey], unreviewedProtoCard)
    }

    // Strict 400 INVALID_SYNC_PAYLOAD on invalid userGrade, tutorialSeenVersion, and FSRS card fields
    const invalidSyncPayloads = [
      { updatedAt: '2026-09-03T00:00:00.000Z', userState: { userGrade: 0 }, fsrsStates: [] },
      { updatedAt: '2026-09-03T00:00:00.000Z', userState: { userGrade: 6 }, fsrsStates: [] },
      { updatedAt: '2026-09-03T00:00:00.000Z', userState: { userGrade: 3.5 }, fsrsStates: [] },
      { updatedAt: '2026-09-03T00:00:00.000Z', userState: { tutorialSeenVersion: -1 }, fsrsStates: [] },
      { updatedAt: '2026-09-03T00:00:00.000Z', userState: { tutorialSeenVersion: 1.5 }, fsrsStates: [] },
      {
        updatedAt: '2026-09-03T00:00:00.000Z',
        userState: {},
        fsrsStates: [
          {
            pipeline: 'arrange',
            scopeId: 'global',
            cards: { badReps: makeCard({ reps: -1 }) },
          },
        ],
      },
      {
        updatedAt: '2026-09-03T00:00:00.000Z',
        userState: {},
        fsrsStates: [
          {
            pipeline: 'arrange',
            scopeId: 'global',
            cards: { badState: makeCard({ state: 999 }) },
          },
        ],
      },
    ]
    for (const payload of invalidSyncPayloads) {
      const badRes = await deviceA.request('/api/sync', {
        method: 'PUT',
        body: payload,
      })
      assert.equal(badRes.status, 400, `Expected 400 for payload ${JSON.stringify(payload)}`)
      assertJsonHeaders(badRes.res)
      assertErrorShape(badRes.json, 'INVALID_SYNC_PAYLOAD')
    }
    // Verify valid persisted state was NOT clobbered by rejected payloads
    const afterRejected = await deviceA.request('/api/sync')
    assert.equal(afterRejected.status, 200)
    assert.equal((afterRejected.json as unknown as SyncSnapshot).userState.userGrade, 3)
    assert.equal((afterRejected.json as unknown as SyncSnapshot).userState.tutorialSeenVersion, 2)

    // 13. Error routes: malformed JSON, invalid sync payload, bare /api 404 JSON, 404 JSON, 405 Allow, malformed URI, SPA HTML
    const badJson = await deviceA.request('/api/sync', {
      method: 'PUT',
      rawBody: '{not-valid-json',
    })
    assert.equal(badJson.status, 400)
    assertErrorShape(badJson.json, 'INVALID_JSON')

    const badSync = await deviceA.request('/api/sync', {
      method: 'PUT',
      body: { updatedAt: 'bad', userState: {}, fsrsStates: [] },
    })
    assert.equal(badSync.status, 400)
    assertErrorShape(badSync.json, 'INVALID_SYNC_PAYLOAD')

    const bareApi = await anon.request('/api')
    assert.equal(bareApi.status, 404)
    assertJsonHeaders(bareApi.res)
    assertErrorShape(bareApi.json, 'NOT_FOUND')

    const notFound = await anon.request('/api/does-not-exist')
    assert.equal(notFound.status, 404)
    assertJsonHeaders(notFound.res)
    assertErrorShape(notFound.json, 'NOT_FOUND')

    const wrongMethod = await anon.request('/api/auth/login', { method: 'GET' })
    assert.equal(wrongMethod.status, 405)
    assertJsonHeaders(wrongMethod.res)
    assertErrorShape(wrongMethod.json, 'METHOD_NOT_ALLOWED')
    assert.equal(wrongMethod.res.headers.get('allow'), 'POST')

    const badAdminId = await admin.request('/api/admin/users/%E0%A4%A', {
      method: 'PATCH',
      body: { disabled: true },
    })
    assert.equal(badAdminId.status, 400)
    assertJsonHeaders(badAdminId.res)
    assertErrorShape(badAdminId.json, 'INVALID_USER_ID')

    const spaRoute = await anon.request('/some-client-route')
    assert.equal(spaRoute.status, 200)
    assert.match(spaRoute.res.headers.get('content-type') ?? '', /text\/html/i)
  })
})

// ============================================================================
// Suite D — Client Auth/Sync & Live End-to-End Integration
// ============================================================================
class MemoryStorage implements StorageLike {
  private readonly store = new Map<string, string>()

  get length(): number {
    return this.store.size
  }

  key(index: number): string | null {
    const keys = Array.from(this.store.keys())
    return keys[index] ?? null
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) ?? null) : null
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value))
  }

  removeItem(key: string): void {
    this.store.delete(key)
  }
}

function createCookieJarFetch(): typeof fetch {
  const cookies = new Map<string, string>()
  return async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const headers = new Headers(init?.headers)
    if (cookies.size > 0 && !headers.has('cookie')) {
      const cookieStr = Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ')
      headers.set('cookie', cookieStr)
    }
    const res = await fetch(input, { ...init, headers })
    const setCookies =
      typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
    for (const sc of setCookies) {
      const [pair] = sc.split(';')
      const eq = pair.indexOf('=')
      if (eq > 0) {
        const name = pair.slice(0, eq).trim()
        const value = pair.slice(eq + 1).trim()
        if (value === '' || /Max-Age=0/i.test(sc)) {
          cookies.delete(name)
        } else {
          cookies.set(name, value)
        }
      }
    }
    return res
  }
}

describe('Suite D — Client fsrsPipelines, syncEngine, authStore & live E2E integration', () => {
  test('fsrsPipelines ownerId scoping, local-only legacy fallback, EPOCH_ISO empty state & snapshot round-trip', () => {
    const storage = new MemoryStorage()

    // normalizeOwnerId strips ':' and unsafe chars
    assert.equal(normalizeOwnerId(''), DEFAULT_OWNER_ID)
    assert.equal(normalizeOwnerId('   '), DEFAULT_OWNER_ID)
    assert.equal(normalizeOwnerId('user:a/b?c'), 'user_a_b_c')

    // Untouched empty state exports EPOCH_ISO and zero empty FSRS slices
    const emptySnap = exportOwnerSnapshot('user-empty', undefined, storage)
    assert.equal(emptySnap.updatedAt, CLIENT_EPOCH_ISO)
    assert.deepEqual(emptySnap.fsrsStates, [])
    assert.equal(emptySnap.userState.userGrade, 4)
    assert.equal(hasOwnerStudyData('user-empty', storage), false)

    // Seed legacy unscoped keys (must ONLY be read by 'local', NEVER by authenticated user!)
    storage.setItem('readon-user-grade', '2')
    storage.setItem(
      'readon-custom:recall-meaning',
      JSON.stringify({
        p1: [{ id: 'leg-1', sentenceIndex: 0, phrase: 'focus', meaning: '집중' }],
      }),
    )
    storage.setItem('readon-trash:recall-meaning', JSON.stringify({ p1: ['t-leg'] }))
    storage.setItem('readon-daily-new:recall-meaning', JSON.stringify({ '2026-09-01': 7 }))
    storage.setItem('readon-daily-activity', JSON.stringify({ '2026-09-01': 12 }))
    storage.setItem('readon-last-passage', 'mock-2026-09-18')
    storage.setItem('readon-source', '모의고사')
    storage.setItem('readon-sheet-layout', 'tb')
    storage.setItem('readon-sheet-grouping', 'separate')
    storage.setItem('readon-recall-style', 'cloze')
    storage.setItem('readon-title-lang', 'ko')
    storage.setItem(
      'readon-fsrs-anki:local:p-legacy',
      JSON.stringify({
        algorithmVersion: 'fsrs-v6-default',
        updatedAt: '2026-09-01T10:00:00.000Z',
        cards: {
          'c-leg:meaning': makeCard({ reps: 3, last_review: '2026-09-01T10:00:00.000Z' }),
        },
      }),
    )

    // 'local' reads all legacy unscoped fallbacks
    assert.equal(readUserGrade('local', storage), 2)
    assert.equal(readPipelineCustomFocus('meaning', 'local', storage).p1?.length, 1)
    assert.deepEqual(readPipelineTrash('meaning', 'local', storage), { p1: ['t-leg'] })
    assert.deepEqual(readDailyNewCounts('meaning', 'local', storage), { '2026-09-01': 7 })
    assert.deepEqual(readDailyActivity('local', storage), { '2026-09-01': 12 })
    assert.deepEqual(readUiPrefs('local', storage), {
      lastPassageId: 'mock-2026-09-18',
      source: '모의고사',
      layout: 'tb',
      grouping: 'separate',
      recallStyle: 'cloze',
      titleLang: 'ko',
    })
    assert.deepEqual(listOwnerRecallPassageIds('local', storage), ['p-legacy'])
    assert.equal(readRecallProgress('meaning', 'local', 'p-legacy', storage).cards['c-leg']?.reps, 3)
    assert.equal(hasOwnerStudyData('local', storage), true)

    // Authenticated user-a MUST NOT inherit ANY legacy unscoped keys
    assert.equal(readUserGrade('user-a', storage), 4)
    assert.deepEqual(readPipelineCustomFocus('meaning', 'user-a', storage), {})
    assert.deepEqual(readPipelineTrash('meaning', 'user-a', storage), {})
    assert.deepEqual(readDailyNewCounts('meaning', 'user-a', storage), {})
    assert.deepEqual(readDailyActivity('user-a', storage), {})
    assert.deepEqual(readUiPrefs('user-a', storage), {})
    assert.deepEqual(listOwnerRecallPassageIds('user-a', storage), [])
    assert.equal(hasOwnerStudyData('user-a', storage), false)

    // Owner isolation between user-a and user-b across all 6 FSRS pipelines + userState
    const tA = '2026-09-05T09:00:00.000Z'
    writeUserGrade(1, 'user-a', storage)
    writeTutorialSeenVersion(2, 'user-a', storage)
    writeUiPrefs({ layout: 'lr', showNumbers: false, ttsRate: 1.1, cramStyle: 'sweep' }, 'user-a', storage)
    writePipelineCustomFocus(
      'cloze',
      { p2: [{ id: 'ua-1', sentenceIndex: 1, phrase: 'vivid', meaning: '생생한' }] },
      'user-a',
      storage,
    )
    writePipelineTrash('cloze', { p2: ['tr-a'] }, 'user-a', storage)
    writeDailyNewCounts('cloze', { '2026-09-05': 4 }, 'user-a', storage)
    writeDailyActivity({ '2026-09-05': 9 }, 'user-a', storage)
    recordDailyActivity(3, 'user-a', new Date('2026-09-05T12:00:00.000Z'), storage)
    writeSeenTitleIds(['mock-18:en:1', 'mock-18:en:1', 'mock-19:ko:2'], 'user-a', storage)
    writeRecallProgress(
      'meaning',
      'user-a',
      'p2',
      { algorithmVersion: 'fsrs-v6-default', updatedAt: tA, cards: { rm1: makeCard({ reps: 2 }) } },
      storage,
    )
    writeRecallProgress(
      'cloze',
      'user-a',
      'p2',
      { algorithmVersion: 'fsrs-v6-default', updatedAt: tA, cards: { rc1: makeCard({ reps: 3 }) } },
      storage,
    )
    writeTitleProgress(
      'en',
      'user-a',
      { algorithmVersion: 'fsrs-v6-default', updatedAt: tA, cards: { te1: makeCard({ reps: 1 }) } },
      storage,
    )
    writeTitleProgress(
      'ko',
      'user-a',
      { algorithmVersion: 'fsrs-v6-default', updatedAt: tA, cards: { tk1: makeCard({ reps: 4 }) } },
      storage,
    )
    writeVocabProgress(
      'user-a',
      { algorithmVersion: 'fsrs-v6-default', updatedAt: tA, cards: { vt1: makeCard({ reps: 5 }) } },
      storage,
    )
    writeArrangeProgress(
      'user-a',
      { algorithmVersion: 'fsrs-v6-default', updatedAt: tA, cards: { ar1: makeCard({ reps: 6 }) } },
      storage,
    )

    // user-b remains completely isolated
    assert.equal(readUserGrade('user-b', storage), 4)
    assert.equal(readTutorialSeenVersion('user-b', storage), 0)
    assert.deepEqual(readSeenTitleIds('user-b', storage), [])
    assert.deepEqual(readVocabProgress('user-b', storage).cards, {})
    assert.deepEqual(readArrangeProgress('user-b', storage).cards, {})

    // Export user-a snapshot and verify scopeId conventions + round-trip import to user-c
    const snapA = exportOwnerSnapshot('user-a', undefined, storage)
    assert.equal(snapA.userState.userGrade, 1)
    assert.equal(snapA.userState.tutorialSeenVersion, 2)
    assert.deepEqual(snapA.userState.seenTitleIds, ['mock-18:en:1', 'mock-19:ko:2'])
    assert.equal(snapA.userState.dailyActivity['2026-09-05'], 12)
    assert.equal(snapA.fsrsStates.length, 6)
    for (const slice of snapA.fsrsStates) {
      if (slice.pipeline === 'recall-meaning' || slice.pipeline === 'recall-cloze') {
        assert.equal(slice.scopeId, 'p2')
      } else {
        assert.equal(slice.scopeId, 'global')
      }
    }

    importOwnerSnapshot(snapA, 'user-c', storage)
    const snapC = exportOwnerSnapshot('user-c', undefined, storage)
    assert.deepEqual(snapC, snapA)
    assert.equal(readUiPrefs('user-c', storage).cramStyle, 'sweep')
    assert.equal(readTitleProgress('en', 'user-c', storage).cards.te1.reps, 1)
    assert.equal(readTitleProgress('ko', 'user-c', storage).cards.tk1.reps, 4)

    // clearOwnerData removes user-c without touching user-a
    clearOwnerData('user-c', { storage })
    assert.equal(hasOwnerStudyData('user-c', storage), false)
    assert.equal(hasOwnerStudyData('user-a', storage), true)
  })

  test('syncEngine merge parity with worker/sync.ts (6-step tie-break, Object.prototype keys, duplicate slices)', () => {
    assert.deepEqual(clientCreateDefaultSyncSnapshot(), createDefaultSyncSnapshot())

    const t0 = '2026-09-01T08:00:00.000Z'
    const t1 = '2026-09-01T12:00:00.000Z'
    const t2 = '2026-09-01T16:00:00.000Z'

    // 6-step FSRS tie-break parity
    const pairs: Array<[SerializedFsrsCard, SerializedFsrsCard]> = [
      [makeCard({ last_review: t1, reps: 5 }), makeCard({ last_review: t2, reps: 1 })],
      [makeCard({ last_review: undefined, reps: 9 }), makeCard({ last_review: t1, reps: 1 })],
      [makeCard({ last_review: t1, reps: 2 }), makeCard({ last_review: t1, reps: 4 })],
      [makeCard({ last_review: t1, reps: 3, lapses: 1 }), makeCard({ last_review: t1, reps: 3, lapses: 2 })],
      [
        makeCard({ last_review: undefined, reps: 0, lapses: 0, due: t1 }),
        makeCard({ last_review: undefined, reps: 0, lapses: 0, due: t2 }),
      ],
      [
        makeCard({ last_review: t1, reps: 3, lapses: 1, stability: 2 }),
        makeCard({ last_review: t1, reps: 3, lapses: 1, stability: 8 }),
      ],
    ]
    for (const [a, b] of pairs) {
      assert.deepEqual(clientMergeFsrsCard(a, b), mergeFsrsCard(a, b))
      assert.deepEqual(clientMergeFsrsCard(b, a), mergeFsrsCard(b, a))
    }

    // Object.prototype keys + duplicate slices in both existing & incoming
    const unreviewedCard: SerializedFsrsCard = {
      due: '2026-09-10T00:00:00.000Z',
      stability: 4.5,
      difficulty: 5.1,
      elapsed_days: 1,
      scheduled_days: 4,
      learning_steps: 0,
      reps: 0,
      lapses: 0,
      state: 0,
    }

    const snapExisting: SyncSnapshot = {
      updatedAt: t1,
      userState: {
        userGrade: 2,
        tutorialSeenVersion: 1,
        uiPrefs: { layout: 'tb', source: '교과서' },
        customFocus: {
          'recall-meaning': {
            toString: [{ id: 'cf-1', sentenceIndex: 0, phrase: 'a', meaning: '가' }],
            valueOf: [{ id: 'cf-2', sentenceIndex: 1, phrase: 'b', meaning: '나' }],
          },
          'recall-cloze': {},
        },
        trash: { 'recall-meaning': { p1: ['x1'] }, 'recall-cloze': {} },
        dailyNew: { 'recall-meaning': { '2026-09-01': 8 }, 'recall-cloze': {} },
        dailyActivity: { '2026-09-01': 10, toString: 3 },
        seenTitleIds: ['t1', 't2'],
      },
      fsrsStates: [
        {
          pipeline: 'vocab-transform',
          scopeId: 'global',
          updatedAt: t0,
          cards: { toString: unreviewedCard, c1: makeCard({ last_review: t0, reps: 1 }) },
        },
        {
          pipeline: 'vocab-transform',
          scopeId: 'global',
          updatedAt: t1,
          cards: { c1: makeCard({ last_review: t1, reps: 2 }) },
        },
      ],
    }

    const snapIncoming: SyncSnapshot = {
      updatedAt: t0,
      userState: {
        userGrade: 5,
        tutorialSeenVersion: 0,
        uiPrefs: { layout: 'lr', ttsRate: 1.2 },
        customFocus: {
          'recall-meaning': {
            hasOwnProperty: [{ id: 'cf-3', sentenceIndex: 2, phrase: 'c', meaning: '다' }],
          },
          'recall-cloze': {},
        },
        trash: { 'recall-meaning': { p1: ['stale'] }, 'recall-cloze': {} },
        dailyNew: { 'recall-meaning': { '2026-09-01': 4, '2026-09-02': 5 }, 'recall-cloze': {} },
        dailyActivity: { '2026-09-01': 15, hasOwnProperty: 2 },
        seenTitleIds: ['t2', 't3'],
      },
      fsrsStates: [
        {
          pipeline: 'vocab-transform',
          scopeId: 'global',
          updatedAt: t2,
          cards: { valueOf: unreviewedCard, hasOwnProperty: unreviewedCard },
        },
        {
          pipeline: 'vocab-transform',
          scopeId: 'global',
          updatedAt: t1,
          cards: { c2: makeCard({ last_review: t2, reps: 4 }) },
        },
      ],
    }

    const clientMerged = clientMergeSyncSnapshots(snapExisting, snapIncoming)
    const serverMerged = mergeSyncSnapshots(snapExisting, snapIncoming)
    assert.deepEqual(clientMerged, serverMerged)
    assert.equal(clientMerged.fsrsStates.length, 1)
    assert.deepEqual(
      clientMergeFsrsCards({ toString: unreviewedCard }, { valueOf: unreviewedCard }),
      mergeFsrsCards({ toString: unreviewedCard }, { valueOf: unreviewedCard }),
    )
    assert.deepEqual(
      clientMergeFsrsStates(snapExisting.fsrsStates, snapIncoming.fsrsStates),
      mergeFsrsStates(snapExisting.fsrsStates, snapIncoming.fsrsStates),
    )
    assert.equal(hasMeaningfulStudyData(clientCreateDefaultSyncSnapshot()), false)
    assert.equal(hasMeaningfulStudyData(clientMerged), true)
  })

  test('syncEngine one-time guest migration, debounce, in-flight concurrent edit preservation, keepalive, offline & 401', async () => {
    const storage = new MemoryStorage()
    const tGuest = '2026-09-01T10:00:00.000Z'

    // Seed guest ('local') study data
    writeUserGrade(2, 'local', storage)
    writeDailyActivity({ '2026-09-01': 6 }, 'local', storage)
    writeVocabProgress(
      'local',
      {
        algorithmVersion: 'fsrs-v6-default',
        updatedAt: tGuest,
        cards: { 'guest-card': makeCard({ last_review: tGuest, reps: 2 }) },
      },
      storage,
    )

    let serverState: SyncSnapshot = clientCreateDefaultSyncSnapshot()
    let putCalls = 0
    let getCalls = 0
    const keepaliveFlags: Array<boolean | undefined> = []
    let failMode: 'none' | 'network' | '401' = 'none'
    let holdFirstPut: (() => void) | null = null
    let holdPromise: Promise<void> | null = null
    let unauthorizedCount = 0
    const appliedSnapshots: SyncSnapshot[] = []

    const mockApi = {
      ...createApiClient({
        fetchImpl: async () => new Response('{}', { status: 200 }),
      }),
      async getSync(): Promise<SyncSnapshot> {
        getCalls += 1
        if (failMode === 'network') {
          throw new ApiClientError({
            status: 0,
            code: 'NETWORK_ERROR',
            message: 'offline',
            isNetworkError: true,
          })
        }
        return serverState
      },
      async putSync(snapshot: SyncSnapshot, opts?: { keepalive?: boolean }) {
        putCalls += 1
        keepaliveFlags.push(opts?.keepalive)
        if (holdPromise) {
          const p = holdPromise
          holdPromise = null
          await p
        }
        if (failMode === 'network') {
          throw new ApiClientError({
            status: 0,
            code: 'NETWORK_ERROR',
            message: 'offline',
            isNetworkError: true,
          })
        }
        if (failMode === '401') {
          throw new ApiClientError({
            status: 401,
            code: 'UNAUTHORIZED',
            message: '세션 만료',
            isNetworkError: false,
          })
        }
        serverState = mergeSyncSnapshots(serverState, snapshot)
        return { merged: serverState, syncedAt: serverState.updatedAt }
      },
    }

    const engine = createSyncEngine({
      api: mockApi,
      storage,
      debounceMs: 25,
      onSnapshotApplied: (s) => appliedSnapshots.push(s),
      onUnauthorized: () => {
        unauthorizedCount += 1
      },
    })

    // 1. First login migrates 'local' guest data once via PUT /api/sync
    const firstMerged = await engine.syncOnLogin('user-1')
    assert.ok(firstMerged)
    assert.equal(putCalls, 1)
    assert.equal(getCalls, 0)
    assert.equal(storage.getItem('readon-migrated-local:user-1'), '1')
    assert.equal(firstMerged.userState.userGrade, 2)
    assert.equal(firstMerged.fsrsStates[0]?.cards['guest-card']?.reps, 2)
    assert.equal(engine.getStatus().kind, 'synced')
    assert.equal(engine.getStatus().pending, false)

    // Mutate guest data later; second syncOnLogin for user-1 MUST NOT re-migrate guest data!
    writeDailyActivity({ '2026-09-01': 99 }, 'local', storage)
    await engine.syncOnLogin('user-1')
    assert.equal(readLocalSnapshot('user-1', storage).userState.dailyActivity['2026-09-01'], 6)

    // 2. Debounced scheduleSync (no-op for 'local', fires for 'user-1')
    const putsBeforeDebounce = putCalls
    engine.scheduleSync('local')
    await new Promise((r) => setTimeout(r, 40))
    assert.equal(putCalls, putsBeforeDebounce)

    writeDailyActivity({ '2026-09-01': 11 }, 'user-1', storage)
    engine.scheduleSync('user-1')
    assert.equal(engine.getStatus().pending, true)
    await new Promise((r) => setTimeout(r, 60))
    assert.equal(putCalls, putsBeforeDebounce + 1)
    assert.equal(serverState.userState.dailyActivity['2026-09-01'], 11)

    // 3. In-flight concurrent local edit preservation + single follow-up flush
    holdPromise = new Promise<void>((resolve) => {
      holdFirstPut = resolve
    })
    writeDailyActivity({ '2026-09-02': 3 }, 'user-1', storage)
    const flush1 = engine.flushSync('user-1', { keepalive: true })

    // While flush1 is in flight, make another local edit and schedule sync
    writeDailyActivity({ '2026-09-02': 7 }, 'user-1', storage)
    writeArrangeProgress(
      'user-1',
      {
        algorithmVersion: 'fsrs-v6-default',
        updatedAt: '2026-09-02T12:00:00.000Z',
        cards: { 'mid-flight': makeCard({ last_review: '2026-09-02T12:00:00.000Z', reps: 4 }) },
      },
      storage,
    )
    engine.scheduleSync('user-1')

    holdFirstPut!()
    await flush1

    // Wait briefly for follow-up flush to settle
    await new Promise((r) => setTimeout(r, 40))
    assert.equal(keepaliveFlags.includes(true), true)
    const afterConcurrent = readLocalSnapshot('user-1', storage)
    assert.equal(afterConcurrent.userState.dailyActivity['2026-09-02'], 7)
    assert.equal(
      serverState.fsrsStates.find((s) => s.pipeline === 'arrange')?.cards['mid-flight']?.reps,
      4,
    )

    // 4. Offline NETWORK_ERROR keeps pending=true and recovers on next flush
    failMode = 'network'
    writeDailyActivity({ '2026-09-03': 5 }, 'user-1', storage)
    const offlineRes = await engine.flushSync('user-1')
    assert.equal(offlineRes, null)
    assert.equal(engine.getStatus().kind, 'offline')
    assert.equal(engine.getStatus().pending, true)

    failMode = 'none'
    const recovered = await engine.flushSync('user-1')
    assert.ok(recovered)
    assert.equal(engine.getStatus().kind, 'synced')
    assert.equal(engine.getStatus().pending, false)
    assert.equal(serverState.userState.dailyActivity['2026-09-03'], 5)

    // 5. 401 invokes onUnauthorized and resets pending
    failMode = '401'
    const unauthRes = await engine.flushSync('user-1')
    assert.equal(unauthRes, null)
    assert.equal(unauthorizedCount, 1)
    assert.equal(engine.getStatus().kind, 'idle')
    assert.equal(engine.getStatus().pending, false)
    assert.ok(appliedSnapshots.length >= 2)

    // 6. attachLifecycleListeners is safe no-op in Node (no window/document)
    const detach = engine.attachLifecycleListeners(() => 'user-1')
    detach()
    engine.dispose()
  })

  test('authStore bootstrap, register, login, logout, offline cached hint restore & 401 clear', async () => {
    const storage = new MemoryStorage()
    const sampleUser = {
      id: 'u-admin-1',
      username: 'admin01',
      displayName: '방장',
      role: 'admin' as const,
      createdAt: '2026-09-01T00:00:00.000Z',
    }

    let meBehavior: 'ok' | '401' | 'network' = '401'
    let hasAdminValue = false

    const mockApi = {
      ...createApiClient({
        fetchImpl: async () => new Response('{}', { status: 200 }),
      }),
      async health() {
        if (meBehavior === 'network') {
          throw new ApiClientError({
            status: 0,
            code: 'NETWORK_ERROR',
            message: 'offline',
            isNetworkError: true,
          })
        }
        return { ok: true as const, db: 'ok' as const, hasAdmin: hasAdminValue }
      },
      async me() {
        if (meBehavior === 'network') {
          throw new ApiClientError({
            status: 0,
            code: 'NETWORK_ERROR',
            message: 'offline',
            isNetworkError: true,
          })
        }
        if (meBehavior === '401') {
          throw new ApiClientError({
            status: 401,
            code: 'UNAUTHORIZED',
            message: '로그인이 필요합니다.',
            isNetworkError: false,
          })
        }
        return { user: sampleUser }
      },
      async register() {
        hasAdminValue = true
        meBehavior = 'ok'
        return { user: sampleUser, inviteCode: 'ABCD2345' }
      },
      async login() {
        meBehavior = 'ok'
        return { user: sampleUser }
      },
      async logout() {
        meBehavior = '401'
        return { ok: true as const }
      },
    }

    const store = createAuthStore({ api: mockApi, storage })
    let notifications = 0
    const unsub = store.subscribe(() => {
      notifications += 1
    })

    // 1. Initial 401 bootstrap -> guest mode, hasAdmin: false
    const s0 = await store.bootstrap()
    assert.equal(s0.mode, 'guest')
    assert.equal(s0.user, null)
    assert.equal(s0.hasAdmin, false)
    assert.equal(getActiveOwnerId(s0), GUEST_OWNER_ID)

    // 2. Register first admin -> authenticated + bootstrapInviteCode + hint cached
    const reg = await store.register({ username: 'admin01', password: 'password123' })
    assert.equal(reg.inviteCode, 'ABCD2345')
    assert.equal(store.getSnapshot().mode, 'authenticated')
    assert.equal(store.getSnapshot().bootstrapInviteCode, 'ABCD2345')
    assert.equal(getActiveOwnerId(store.getSnapshot()), 'u-admin-1')
    assert.ok(storage.getItem(AUTH_HINT_KEY))

    // 3. Offline bootstrap restores cached hint with isOffline: true
    meBehavior = 'network'
    const offlineState = await store.bootstrap()
    assert.equal(offlineState.mode, 'authenticated')
    assert.equal(offlineState.user?.id, 'u-admin-1')
    assert.equal(offlineState.isOffline, true)

    // 4. Subsequent 401 bootstrap clears cached hint & transitions to guest
    meBehavior = '401'
    const expiredState = await store.bootstrap()
    assert.equal(expiredState.mode, 'guest')
    assert.equal(expiredState.user, null)
    assert.equal(expiredState.isOffline, false)
    assert.equal(storage.getItem(AUTH_HINT_KEY), null)

    // 5. Login then handleUnauthorized clears hint
    await store.login({ username: 'admin01', password: 'password123' })
    assert.ok(storage.getItem(AUTH_HINT_KEY))
    store.handleUnauthorized()
    assert.equal(store.getSnapshot().mode, 'guest')
    assert.equal(storage.getItem(AUTH_HINT_KEY), null)

    // 6. Login then logout clears hint
    await store.login({ username: 'admin01', password: 'password123' })
    await store.logout()
    assert.equal(store.getSnapshot().mode, 'guest')
    assert.equal(storage.getItem(AUTH_HINT_KEY), null)
    assert.ok(notifications > 0)
    unsub()
  })

  test('authStore generation guard prevents stale bootstrap from clobbering login/enterGuestMode, and handleUnauthorized clears lastError', async () => {
    const storage = new MemoryStorage()
    const sampleUser = {
      id: 'u-race-1',
      username: 'race_user',
      displayName: '레이스',
      role: 'member' as const,
      createdAt: '2026-09-01T00:00:00.000Z',
    }

    let resolveMe!: (value: { user: typeof sampleUser }) => void
    let rejectMe!: (reason: unknown) => void
    let resolveHealth!: (value: { ok: true; db: 'ok'; hasAdmin: boolean }) => void
    let loginShouldFail = false

    const makeDeferredMe = () =>
      new Promise<{ user: typeof sampleUser }>((res, rej) => {
        resolveMe = res
        rejectMe = rej
      })
    const makeDeferredHealth = () =>
      new Promise<{ ok: true; db: 'ok'; hasAdmin: boolean }>((res) => {
        resolveHealth = res
      })

    const mockApi = {
      ...createApiClient({
        fetchImpl: async () => new Response('{}', { status: 200 }),
      }),
      health: () => makeDeferredHealth(),
      me: () => makeDeferredMe(),
      async login() {
        if (loginShouldFail) {
          throw new ApiClientError({
            status: 401,
            code: 'INVALID_CREDENTIALS',
            message: '비밀번호가 일치하지 않습니다.',
            isNetworkError: false,
          })
        }
        return { user: sampleUser }
      },
    }

    const store = createAuthStore({ api: mockApi, storage })

    // 1. Slow bootstrap returning 401 after login() succeeds MUST NOT clobber authenticated state or hint
    const slowBoot1 = store.bootstrap()
    assert.equal(store.getSnapshot().mode, 'loading')

    await store.login({ username: 'race_user', password: 'password123' })
    assert.equal(store.getSnapshot().mode, 'authenticated')
    assert.equal(store.getSnapshot().user?.id, 'u-race-1')
    assert.ok(storage.getItem(AUTH_HINT_KEY))

    resolveHealth({ ok: true, db: 'ok', hasAdmin: true })
    rejectMe(
      new ApiClientError({
        status: 401,
        code: 'UNAUTHORIZED',
        message: '로그인이 필요합니다.',
        isNetworkError: false,
      }),
    )
    const staleRes1 = await slowBoot1
    assert.equal(staleRes1.mode, 'authenticated')
    assert.equal(store.getSnapshot().mode, 'authenticated')
    assert.equal(store.getSnapshot().user?.id, 'u-race-1')
    assert.ok(storage.getItem(AUTH_HINT_KEY), 'stale bootstrap 401 must not clear readon-auth-hint')

    // 2. Slow bootstrap returning 200 after enterGuestMode() MUST NOT clobber guest state
    const slowBoot2 = store.bootstrap()
    store.enterGuestMode()
    assert.equal(store.getSnapshot().mode, 'guest')
    assert.equal(store.getSnapshot().user, null)

    resolveHealth({ ok: true, db: 'ok', hasAdmin: true })
    resolveMe({ user: sampleUser })
    const staleRes2 = await slowBoot2
    assert.equal(staleRes2.mode, 'guest')
    assert.equal(store.getSnapshot().mode, 'guest')
    assert.equal(store.getSnapshot().user, null)

    // 3. Slow bootstrap returning 401 after enterGuestMode() also leaves guest state intact
    const slowBoot3 = store.bootstrap()
    store.enterGuestMode()
    resolveHealth({ ok: true, db: 'ok', hasAdmin: true })
    rejectMe(
      new ApiClientError({
        status: 401,
        code: 'UNAUTHORIZED',
        message: '로그인이 필요합니다.',
        isNetworkError: false,
      }),
    )
    const staleRes3 = await slowBoot3
    assert.equal(staleRes3.mode, 'guest')
    assert.equal(store.getSnapshot().mode, 'guest')

    // 4. handleUnauthorized() clears stale lastError to null
    loginShouldFail = true
    await assert.rejects(() => store.login({ username: 'race_user', password: 'wrong' }))
    assert.equal(store.getSnapshot().lastError, '비밀번호가 일치하지 않습니다.')

    store.handleUnauthorized()
    assert.equal(store.getSnapshot().mode, 'guest')
    assert.equal(store.getSnapshot().lastError, null)
    assert.equal(storage.getItem(AUTH_HINT_KEY), null)
  })

  test('syncEngine serializes syncOnLogin with flushSync/scheduleSync, preserves keepalive on coalesced flush, and guards 5xx guest migration retry', async () => {
    // Part 1: syncOnLogin serialization + mid-flight edit follow-up + coalesced keepalive
    {
      const storage = new MemoryStorage()
      let serverState: SyncSnapshot = createDefaultSyncSnapshot(EPOCH_ISO)
      let activePutCount = 0
      let maxConcurrentPuts = 0
      const putCalls: Array<{ keepalive: boolean; dailyActivity: Record<string, number> }> = []
      let releaseFirstPut: (() => void) | null = null
      let firstPutPaused = false
      let releaseThirdPut: (() => void) | null = null
      let pauseThirdPut = false

      const mockApi = {
        ...createApiClient({
          fetchImpl: async () => new Response('{}', { status: 200 }),
        }),
        async getSync() {
          return serverState
        },
        async putSync(snapshot: SyncSnapshot, opts?: { keepalive?: boolean }) {
          activePutCount += 1
          maxConcurrentPuts = Math.max(maxConcurrentPuts, activePutCount)
          putCalls.push({
            keepalive: Boolean(opts?.keepalive),
            dailyActivity: { ...snapshot.userState.dailyActivity },
          })

          if (!firstPutPaused) {
            firstPutPaused = true
            await new Promise<void>((resolve) => {
              releaseFirstPut = resolve
            })
          } else if (pauseThirdPut) {
            pauseThirdPut = false
            await new Promise<void>((resolve) => {
              releaseThirdPut = resolve
            })
          }

          serverState = mergeSyncSnapshots(serverState, snapshot)
          activePutCount -= 1
          return { merged: serverState, syncedAt: '2026-09-05T10:00:00.000Z' }
        },
      }

      const engine = createSyncEngine({
        api: mockApi,
        storage,
        debounceMs: 15,
        now: () => new Date('2026-09-05T10:00:00.000Z'),
      })

      // Seed local data for user-s1 so syncOnLogin uses putSync
      writeDailyActivity({ '2026-09-01': 2 }, 'user-s1', storage)

      const loginPromise = engine.syncOnLogin('user-s1')
      // Wait a microtask for putSync #1 to start
      await new Promise((r) => setTimeout(r, 10))
      assert.equal(putCalls.length, 1)

      // Mid-flight edit + scheduleSync & flushSync while syncOnLogin is in flight
      writeDailyActivity({ '2026-09-01': 2, '2026-09-02': 7 }, 'user-s1', storage)
      engine.scheduleSync('user-s1')
      const midFlushPromise = engine.flushSync('user-s1')

      // Must NOT overlap with syncOnLogin's PUT
      await new Promise((r) => setTimeout(r, 10))
      assert.equal(putCalls.length, 1, 'flushSync must wait for in-flight syncOnLogin')
      assert.equal(maxConcurrentPuts, 1)

      releaseFirstPut!()
      const [loginRes, midFlushRes] = await Promise.all([loginPromise, midFlushPromise])
      assert.ok(loginRes)
      assert.ok(midFlushRes)
      assert.equal(maxConcurrentPuts, 1, 'syncOnLogin and follow-up flush must never overlap')
      assert.equal(putCalls.length, 2, 'follow-up flush must automatically upload mid-flight edit')
      assert.equal(serverState.userState.dailyActivity['2026-09-02'], 7)
      assert.equal(engine.getStatus().kind, 'synced')
      assert.equal(engine.getStatus().pending, false)

      // Coalesced flushSync with { keepalive: true } must preserve keepalive on follow-up PUT
      pauseThirdPut = true
      writeDailyActivity({ '2026-09-01': 2, '2026-09-02': 7, '2026-09-03': 3 }, 'user-s1', storage)
      const regularFlush = engine.flushSync('user-s1')
      await new Promise((r) => setTimeout(r, 10))
      assert.equal(putCalls.length, 3)
      assert.equal(putCalls[2].keepalive, false)

      // While regularFlush is in flight, pagehide triggers keepalive flushSync
      writeDailyActivity({ '2026-09-01': 2, '2026-09-02': 7, '2026-09-03': 9 }, 'user-s1', storage)
      const keepaliveFlush = engine.flushSync('user-s1', { keepalive: true })
      assert.equal(putCalls.length, 3, 'keepalive flush must coalesce behind in-flight flush')

      releaseThirdPut!()
      await Promise.all([regularFlush, keepaliveFlush])
      assert.equal(putCalls.length, 4)
      assert.equal(putCalls[3].keepalive, true, 'coalesced follow-up flush must preserve keepalive: true')
      assert.equal(serverState.userState.dailyActivity['2026-09-03'], 9)

      engine.dispose()
    }

    // Part 2: Guest migration marker persisted before putSync prevents re-stamping on 5xx retry
    {
      const storage = new MemoryStorage()
      let serverState: SyncSnapshot = createDefaultSyncSnapshot(EPOCH_ISO)
      let failWith500 = true
      let currentClock = new Date('2026-09-05T10:00:00.000Z')

      // Legacy guest data WITHOUT updatedAt (so guestSnap.updatedAt === EPOCH_ISO)
      storage.setItem('readon-user-grade', '2')

      const mockApi = {
        ...createApiClient({
          fetchImpl: async () => new Response('{}', { status: 200 }),
        }),
        async getSync() {
          return serverState
        },
        async putSync(snapshot: SyncSnapshot) {
          if (failWith500) {
            throw new ApiClientError({
              status: 500,
              code: 'INTERNAL_ERROR',
              message: 'server error',
              isNetworkError: false,
            })
          }
          serverState = mergeSyncSnapshots(serverState, snapshot)
          return { merged: serverState, syncedAt: currentClock.toISOString() }
        },
      }

      const engine = createSyncEngine({
        api: mockApi,
        storage,
        debounceMs: 25,
        now: () => currentClock,
      })

      // First syncOnLogin merges guest (userGrade: 2) into user-5xx, then hits 500
      await engine.syncOnLogin('user-5xx')
      assert.equal(engine.getStatus().kind, 'error')
      assert.equal(readLocalSnapshot('user-5xx', storage).userState.userGrade, 2)

      // User now edits their own grade to 5 at T+1min
      currentClock = new Date('2026-09-05T10:01:00.000Z')
      writeUserGrade(5, 'user-5xx', storage)
      engine.scheduleSync('user-5xx')
      // Cancel debounce timer by calling syncOnLogin retry at T+2min
      currentClock = new Date('2026-09-05T10:02:00.000Z')
      failWith500 = false

      const retried = await engine.syncOnLogin('user-5xx')
      assert.ok(retried)
      assert.equal(
        retried.userState.userGrade,
        5,
        '5xx retry of syncOnLogin must NOT re-stamp legacy guest data over newer user edits',
      )
      assert.equal(serverState.userState.userGrade, 5)
      engine.dispose()
    }
  })
})

describe('Suite D2 — Live Client↔Worker End-to-End (authStore + syncEngine + apiClient + D1)', () => {
  let child: ChildProcess | null = null
  let tmpDir = ''
  let baseUrl = ''
  let cleanedUp = false

  const cleanup = async () => {
    if (cleanedUp) return
    cleanedUp = true
    if (child && child.pid && child.exitCode === null) {
      try {
        process.kill(-child.pid, 'SIGTERM')
      } catch {
        // ignore
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          if (child && child.pid && child.exitCode === null) {
            try {
              process.kill(-child.pid, 'SIGKILL')
            } catch {
              // ignore
            }
          }
          resolve()
        }, 3000)
        child?.once('exit', () => {
          clearTimeout(timer)
          resolve()
        })
      })
    }
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  }

  const syncCleanupOnExit = () => {
    if (cleanedUp) return
    cleanedUp = true
    if (child && child.pid && child.exitCode === null) {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        // ignore
      }
    }
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }
  }

  before(async () => {
    const port = await getFreePort()
    const inspectorPort = await getFreePort()
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'readon-worker-test-'))
    const persistDir = path.join(tmpDir, 'd1-state')
    baseUrl = `http://127.0.0.1:${port}`

    const wranglerBin = path.resolve(repoRoot, 'node_modules/.bin/wrangler')
    const args = [
      'dev',
      '--local',
      '--ip',
      '127.0.0.1',
      '--port',
      String(port),
      '--inspector-port',
      String(inspectorPort),
      '--persist-to',
      persistDir,
      '--show-interactive-dev-session=false',
      '--log-level',
      'warn',
    ]

    if (!fs.existsSync(path.join(repoRoot, 'dist', 'index.html'))) {
      const tmpDist = path.join(tmpDir, 'dist')
      fs.mkdirSync(tmpDist, { recursive: true })
      fs.writeFileSync(
        path.join(tmpDist, 'index.html'),
        '<!doctype html><html><body>SPA</body></html>',
      )
      args.push('--assets', tmpDist)
    }

    process.on('exit', syncCleanupOnExit)

    let logs = ''
    child = spawn(wranglerBin, args, {
      cwd: repoRoot,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' },
    })
    child.stdout?.on('data', (chunk) => {
      logs += String(chunk)
    })
    child.stderr?.on('data', (chunk) => {
      logs += String(chunk)
    })

    const deadline = Date.now() + 30_000
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new Error(`wrangler dev exited early (${child.exitCode}):\n${logs}`)
      }
      try {
        const res = await fetch(`${baseUrl}/api/health`)
        if (res.ok) return
      } catch {
        // waiting
      }
      await new Promise((r) => setTimeout(r, 200))
    }
    throw new Error(`Timed out waiting for wrangler dev on ${baseUrl}:\n${logs}`)
  })

  after(async () => {
    process.off('exit', syncCleanupOnExit)
    await cleanup()
  })

  test('register admin via authStore, migrate guest local data, and sync two devices concurrently against live D1', async () => {
    // Device A: has pre-existing guest ('local') study data before signing up
    const storageA = new MemoryStorage()
    const apiA = createApiClient({ baseUrl, fetchImpl: createCookieJarFetch() })
    const authA = createAuthStore({ api: apiA, storage: storageA })
    const syncA = createSyncEngine({ api: apiA, storage: storageA, debounceMs: 25 })

    const tGuest = '2026-09-01T08:00:00.000Z'
    writeUserGrade(3, 'local', storageA)
    writeDailyActivity({ '2026-09-01': 5 }, 'local', storageA)
    writeSeenTitleIds(['mock-18:en:1'], 'local', storageA)
    writeRecallProgress(
      'meaning',
      'local',
      'mock-2026-09-18',
      {
        algorithmVersion: 'fsrs-v6-default',
        updatedAt: tGuest,
        cards: {
          'guest-c1': makeCard({ last_review: tGuest, reps: 1 }),
        },
      },
      storageA,
    )

    // Bootstrap -> guest mode, hasAdmin: false
    const bootA = await authA.bootstrap()
    assert.equal(bootA.mode, 'guest')
    assert.equal(bootA.hasAdmin, false)

    // Register first admin via authStore
    const reg = await authA.register({
      username: 'e2e_admin',
      displayName: 'E2E방장',
      password: 'password123',
    })
    assert.equal(reg.user.role, 'admin')
    assert.ok(reg.inviteCode && reg.inviteCode.length >= 4)

    // Migrate guest 'local' data to D1 via syncOnLogin
    const migratedA = await syncA.syncOnLogin(reg.user.id)
    assert.ok(migratedA)
    assert.equal(migratedA.userState.userGrade, 3)
    assert.equal(migratedA.userState.dailyActivity['2026-09-01'], 5)
    assert.deepEqual(migratedA.userState.seenTitleIds, ['mock-18:en:1'])
    assert.equal(
      migratedA.fsrsStates.find((s) => s.pipeline === 'recall-meaning' && s.scopeId === 'mock-2026-09-18')
        ?.cards['guest-c1']?.reps,
      1,
    )

    // Device B: fresh device logs into the same admin account
    const storageB = new MemoryStorage()
    const apiB = createApiClient({ baseUrl, fetchImpl: createCookieJarFetch() })
    const authB = createAuthStore({ api: apiB, storage: storageB })
    const syncB = createSyncEngine({ api: apiB, storage: storageB, debounceMs: 25 })

    const loggedInB = await authB.login({ username: 'e2e_admin', password: 'password123' })
    assert.equal(loggedInB.id, reg.user.id)

    const pulledB = await syncB.syncOnLogin(loggedInB.id)
    assert.ok(pulledB)
    assert.equal(pulledB.userState.userGrade, 3)
    assert.equal(
      pulledB.fsrsStates.find((s) => s.pipeline === 'recall-meaning' && s.scopeId === 'mock-2026-09-18')
        ?.cards['guest-c1']?.reps,
      1,
    )

    // Simulate concurrent offline edits on both Device A and Device B
    const tA2 = '2026-09-02T10:00:00.000Z'
    const tB2 = '2026-09-02T11:00:00.000Z'

    // Device A reviews guest-c1 (older tA2) + adds vocab-transform card + bumps dailyActivity
    writeRecallProgress(
      'meaning',
      reg.user.id,
      'mock-2026-09-18',
      {
        algorithmVersion: 'fsrs-v6-default',
        updatedAt: tA2,
        cards: {
          'guest-c1': makeCard({ last_review: tA2, reps: 2 }),
          'devA-only': makeCard({ last_review: tA2, reps: 1 }),
        },
      },
      storageA,
    )
    writeVocabProgress(
      reg.user.id,
      {
        algorithmVersion: 'fsrs-v6-default',
        updatedAt: tA2,
        cards: { 'vt-a': makeCard({ last_review: tA2, reps: 3 }) },
      },
      storageA,
    )
    writeDailyActivity({ '2026-09-01': 9, '2026-09-02': 4 }, reg.user.id, storageA)
    writeSeenTitleIds(['mock-18:en:1', 'mock-19:en:2'], reg.user.id, storageA)

    // Device B reviews guest-c1 (newer tB2!) + adds arrange card + updates tutorialSeenVersion
    writeRecallProgress(
      'meaning',
      loggedInB.id,
      'mock-2026-09-18',
      {
        algorithmVersion: 'fsrs-v6-default',
        updatedAt: tB2,
        cards: {
          'guest-c1': makeCard({ last_review: tB2, reps: 3 }),
          'devB-only': makeCard({ last_review: tB2, reps: 2 }),
        },
      },
      storageB,
    )
    writeArrangeProgress(
      loggedInB.id,
      {
        algorithmVersion: 'fsrs-v6-default',
        updatedAt: tB2,
        cards: { 'ar-b': makeCard({ last_review: tB2, reps: 1 }) },
      },
      storageB,
    )
    writeTutorialSeenVersion(1, loggedInB.id, storageB)
    writeDailyActivity({ '2026-09-01': 6, '2026-09-02': 8 }, loggedInB.id, storageB)
    writeSeenTitleIds(['mock-18:en:1', 'mock-20:ko:1'], loggedInB.id, storageB)

    // Flush both devices concurrently
    const [resA, resB] = await Promise.all([
      syncA.flushSync(reg.user.id),
      syncB.flushSync(loggedInB.id),
    ])
    assert.ok(resA)
    assert.ok(resB)

    // Final GET /api/sync from D1 must contain the deterministic merged union of both devices
    const persisted = await apiA.getSync()
    assert.equal(persisted.userState.dailyActivity['2026-09-01'], 9)
    assert.equal(persisted.userState.dailyActivity['2026-09-02'], 8)
    assert.equal(persisted.userState.tutorialSeenVersion, 1)
    assert.ok(persisted.userState.seenTitleIds.includes('mock-18:en:1'))
    assert.ok(persisted.userState.seenTitleIds.includes('mock-19:en:2'))
    assert.ok(persisted.userState.seenTitleIds.includes('mock-20:ko:1'))

    const rmSlice = persisted.fsrsStates.find(
      (s) => s.pipeline === 'recall-meaning' && s.scopeId === 'mock-2026-09-18',
    )
    assert.ok(rmSlice)
    assert.equal(rmSlice.cards['guest-c1']?.last_review, tB2)
    assert.equal(rmSlice.cards['guest-c1']?.reps, 3)
    assert.equal(rmSlice.cards['devA-only']?.reps, 1)
    assert.equal(rmSlice.cards['devB-only']?.reps, 2)
    assert.equal(
      persisted.fsrsStates.find((s) => s.pipeline === 'vocab-transform')?.cards['vt-a']?.reps,
      3,
    )
    assert.equal(
      persisted.fsrsStates.find((s) => s.pipeline === 'arrange')?.cards['ar-b']?.reps,
      1,
    )

    // Clean round-trip via writeLocalSnapshot -> readLocalSnapshot
    const storageC = new MemoryStorage()
    writeLocalSnapshot(reg.user.id, persisted, storageC)
    const roundTripped = readLocalSnapshot(reg.user.id, storageC)
    assert.deepEqual(roundTripped, persisted)

    syncA.dispose()
    syncB.dispose()
  })

  test('5 concurrent PUT /api/sync requests with overlapping dailyActivity, FSRS cards & identical updatedAt timestamps never lose updates', async () => {
    const api = createApiClient({ baseUrl, fetchImpl: createCookieJarFetch() })
    await api.login({ username: 'e2e_admin', password: 'password123' })

    const sharedTimestamp = '2026-09-10T12:00:00.000Z'
    const baseSnapshot = await api.getSync()

    // Build 5 concurrent PUT payloads with the EXACT SAME updatedAt timestamp,
    // overlapping dailyActivity keys (different values), distinct FSRS cards in the same slice,
    // and distinct seenTitleIds.
    const payloads: SyncSnapshot[] = [
      {
        updatedAt: sharedTimestamp,
        userState: {
          ...baseSnapshot.userState,
          dailyActivity: { '2026-09-10': 3, '2026-09-11': 11 },
          seenTitleIds: ['stress-title-1'],
        },
        fsrsStates: [
          {
            pipeline: 'recall-meaning',
            scopeId: 'stress-passage',
            updatedAt: sharedTimestamp,
            cards: {
              'card-shared': makeCard({ last_review: sharedTimestamp, reps: 2 }),
              'card-w1': makeCard({ last_review: sharedTimestamp, reps: 1 }),
            },
          },
        ],
      },
      {
        updatedAt: sharedTimestamp,
        userState: {
          ...baseSnapshot.userState,
          dailyActivity: { '2026-09-10': 14, '2026-09-11': 4 },
          seenTitleIds: ['stress-title-2'],
        },
        fsrsStates: [
          {
            pipeline: 'recall-meaning',
            scopeId: 'stress-passage',
            updatedAt: sharedTimestamp,
            cards: {
              'card-shared': makeCard({ last_review: sharedTimestamp, reps: 5 }),
              'card-w2': makeCard({ last_review: sharedTimestamp, reps: 2 }),
            },
          },
        ],
      },
      {
        updatedAt: sharedTimestamp,
        userState: {
          ...baseSnapshot.userState,
          dailyActivity: { '2026-09-10': 7, '2026-09-12': 19 },
          seenTitleIds: ['stress-title-3'],
        },
        fsrsStates: [
          {
            pipeline: 'recall-meaning',
            scopeId: 'stress-passage',
            updatedAt: sharedTimestamp,
            cards: {
              'card-shared': makeCard({ last_review: sharedTimestamp, reps: 4 }),
              'card-w3': makeCard({ last_review: sharedTimestamp, reps: 3 }),
            },
          },
        ],
      },
      {
        updatedAt: sharedTimestamp,
        userState: {
          ...baseSnapshot.userState,
          dailyActivity: { '2026-09-10': 9, '2026-09-11': 6, '2026-09-13': 8 },
          seenTitleIds: ['stress-title-4'],
        },
        fsrsStates: [
          {
            pipeline: 'recall-meaning',
            scopeId: 'stress-passage',
            updatedAt: sharedTimestamp,
            cards: {
              'card-w4': makeCard({ last_review: sharedTimestamp, reps: 4 }),
            },
          },
          {
            pipeline: 'vocab-transform',
            scopeId: 'global',
            updatedAt: sharedTimestamp,
            cards: {
              'stress-vt-4': makeCard({ last_review: sharedTimestamp, reps: 2 }),
            },
          },
        ],
      },
      {
        updatedAt: sharedTimestamp,
        userState: {
          ...baseSnapshot.userState,
          dailyActivity: { '2026-09-10': 5, '2026-09-12': 10, '2026-09-14': 22 },
          seenTitleIds: ['stress-title-5'],
        },
        fsrsStates: [
          {
            pipeline: 'recall-meaning',
            scopeId: 'stress-passage',
            updatedAt: sharedTimestamp,
            cards: {
              'card-shared': makeCard({ last_review: sharedTimestamp, reps: 3 }),
              'card-w5': makeCard({ last_review: sharedTimestamp, reps: 5 }),
            },
          },
          {
            pipeline: 'arrange',
            scopeId: 'global',
            updatedAt: sharedTimestamp,
            cards: {
              'stress-ar-5': makeCard({ last_review: sharedTimestamp, reps: 6 }),
            },
          },
        ],
      },
    ]

    const responses = await Promise.all(payloads.map((snap) => api.putSync(snap)))
    assert.equal(responses.length, 5)
    for (const res of responses) {
      assert.ok(res.merged)
    }

    const finalSnap = await api.getSync()
    assert.equal(finalSnap.userState.dailyActivity['2026-09-10'], 14)
    assert.equal(finalSnap.userState.dailyActivity['2026-09-11'], 11)
    assert.equal(finalSnap.userState.dailyActivity['2026-09-12'], 19)
    assert.equal(finalSnap.userState.dailyActivity['2026-09-13'], 8)
    assert.equal(finalSnap.userState.dailyActivity['2026-09-14'], 22)

    for (let i = 1; i <= 5; i += 1) {
      assert.ok(
        finalSnap.userState.seenTitleIds.includes(`stress-title-${i}`),
        `missing stress-title-${i}`,
      )
    }

    const stressSlice = finalSnap.fsrsStates.find(
      (s) => s.pipeline === 'recall-meaning' && s.scopeId === 'stress-passage',
    )
    assert.ok(stressSlice)
    assert.equal(stressSlice.cards['card-shared']?.reps, 5)
    assert.equal(stressSlice.cards['card-w1']?.reps, 1)
    assert.equal(stressSlice.cards['card-w2']?.reps, 2)
    assert.equal(stressSlice.cards['card-w3']?.reps, 3)
    assert.equal(stressSlice.cards['card-w4']?.reps, 4)
    assert.equal(stressSlice.cards['card-w5']?.reps, 5)
    assert.equal(
      finalSnap.fsrsStates.find((s) => s.pipeline === 'vocab-transform')?.cards['stress-vt-4']?.reps,
      2,
    )
    assert.equal(
      finalSnap.fsrsStates.find((s) => s.pipeline === 'arrange')?.cards['stress-ar-5']?.reps,
      6,
    )
  })
})

describe('Suite E — Single-use QR login token lifecycle & client redemption', () => {
  function createInMemoryWorkerFetch(env: Env): typeof fetch {
    const cookies = new Map<string, string>()
    return (async (input: RequestInfo | URL, init?: RequestInit) => {
      const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      const fullUrl = rawUrl.startsWith('http') ? rawUrl : `http://127.0.0.1${rawUrl}`
      const headers = new Headers(init?.headers)
      if (cookies.size > 0 && !headers.has('cookie')) {
        headers.set(
          'cookie',
          Array.from(cookies.entries())
            .map(([k, v]) => `${k}=${v}`)
            .join('; '),
        )
      }
      const req = new Request(fullUrl, { ...init, headers })
      const res = await worker.fetch(req, env)
      const setCookie = res.headers.get('set-cookie')
      if (setCookie) {
        const pair = setCookie.split(';')[0] ?? ''
        const eqIdx = pair.indexOf('=')
        if (eqIdx > 0) {
          const name = pair.slice(0, eqIdx).trim()
          const val = pair.slice(eqIdx + 1).trim()
          if (val === '' || /Max-Age=0/i.test(setCookie)) {
            cookies.delete(name)
          } else {
            cookies.set(name, val)
          }
        }
      }
      return res
    }) as typeof fetch
  }

  test('E1: QR URL builder and location parser handle hash and query fallback', () => {
    const sampleToken = 'a'.repeat(64)
    const built = buildQrLoginUrl(sampleToken, 'https://readon.example.com/')
    assert.equal(built, `https://readon.example.com/#qr-login=${sampleToken}`)

    const parsedHash = parseQrLoginTokenFromLocation({
      hash: `#qr-login=${sampleToken}`,
      search: '',
    })
    assert.deepEqual(parsedHash, { token: sampleToken, source: 'hash' })

    const parsedQuery = parseQrLoginTokenFromLocation({
      hash: '',
      search: `?foo=1&qr_login=${sampleToken}`,
    })
    assert.deepEqual(parsedQuery, { token: sampleToken, source: 'search' })

    assert.equal(parseQrLoginTokenFromLocation({ hash: '', search: '' }), null)
  })

  test('E2: authenticated device generates 1-time QR token and another device redeems it without password', async () => {
    const { db, raw } = createSqliteD1Mock()
    const env: Env = { DB: db }
    await ensureSchema(db)

    // Unauthenticated device cannot create QR token
    const anonApi = createApiClient({ fetchImpl: createInMemoryWorkerFetch(env) })
    await assert.rejects(
      () => anonApi.createQrLoginToken(),
      (err: unknown) => err instanceof ApiClientError && err.status === 401,
    )

    // Device A signs up
    const deviceAApi = createApiClient({ fetchImpl: createInMemoryWorkerFetch(env) })
    const reg = await deviceAApi.register({
      username: 'qr_student',
      displayName: 'QR학생',
      password: 'pass1234',
    })

    // Device A generates first token, then re-issues second token (first becomes invalid)
    const firstQr = await deviceAApi.createQrLoginToken()
    assert.match(firstQr.token, /^[0-9a-f]{64}$/)
    assert.equal(firstQr.expiresInSeconds, 180)

    const secondQr = await deviceAApi.createQrLoginToken()
    assert.notEqual(secondQr.token, firstQr.token)

    // Device B (fresh cookie jar + authStore) fails with superseded first token
    const deviceBApi = createApiClient({ fetchImpl: createInMemoryWorkerFetch(env) })
    const deviceBStore = createAuthStore({ api: deviceBApi, storage: new MemoryStorage() })
    await assert.rejects(
      () => deviceBStore.redeemQrLogin(firstQr.token),
      (err: unknown) => err instanceof ApiClientError && err.status === 401 && err.code === 'INVALID_QR_TOKEN',
    )

    // Device B succeeds with active second token
    const redeemedUser = await deviceBStore.redeemQrLogin(secondQr.token)
    assert.equal(redeemedUser.id, reg.user.id)
    assert.equal(redeemedUser.displayName, 'QR학생')
    assert.equal(deviceBStore.getSnapshot().mode, 'authenticated')

    // Device B now has a real session cookie
    const me = await deviceBApi.me()
    assert.equal(me.user.id, reg.user.id)

    // Second redemption of the same token fails (single-use)
    const deviceCApi = createApiClient({ fetchImpl: createInMemoryWorkerFetch(env) })
    await assert.rejects(
      () => deviceCApi.redeemQrLoginToken(secondQr.token),
      (err: unknown) => err instanceof ApiClientError && err.status === 401 && err.code === 'INVALID_QR_TOKEN',
    )

    // Expired token fails with QR_TOKEN_EXPIRED
    const thirdQr = await deviceAApi.createQrLoginToken()
    const thirdHash = await sha256Hex(thirdQr.token)
    raw
      .prepare('UPDATE qr_login_tokens SET expires_at = ? WHERE token_hash = ?')
      .run('2020-01-01T00:00:00.000Z', thirdHash)
    await assert.rejects(
      () => deviceCApi.redeemQrLoginToken(thirdQr.token),
      (err: unknown) => err instanceof ApiClientError && err.status === 401 && err.code === 'QR_TOKEN_EXPIRED',
    )

    // Password change revokes pending QR token
    const fourthQr = await deviceAApi.createQrLoginToken()
    await deviceAApi.changePassword({ currentPassword: 'pass1234', newPassword: 'newpass5678' })
    await assert.rejects(
      () => deviceCApi.redeemQrLoginToken(fourthQr.token),
      (err: unknown) => err instanceof ApiClientError && err.status === 401 && err.code === 'INVALID_QR_TOKEN',
    )
  })

  test('E3: usage stats separate admin events into nonAdminRows while preserving total rows', async () => {
    const { db } = createSqliteD1Mock()
    const env: Env = { DB: db }
    await ensureSchema(db)

    const adminFetch = createInMemoryWorkerFetch(env)
    const adminApi = createApiClient({ fetchImpl: adminFetch })
    await adminApi.register({
      username: 'usage_admin',
      displayName: '관리자',
      password: 'adminpassword',
    })

    // Admin sends 2 home_view events with session cookie
    for (let i = 0; i < 2; i += 1) {
      const res = await adminFetch('http://127.0.0.1/api/usage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://127.0.0.1',
        },
        body: JSON.stringify({ event: 'home_view', theme: 'light', variant: 'solid' }),
      })
      assert.equal(res.status, 204)
    }

    // Anonymous learner sends 1 home_view event without cookie
    const anonFetch = createInMemoryWorkerFetch(env)
    const anonRes = await anonFetch('http://127.0.0.1/api/usage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://127.0.0.1',
      },
      body: JSON.stringify({ event: 'home_view', theme: 'light', variant: 'solid' }),
    })
    assert.equal(anonRes.status, 204)

    const stats = await adminApi.adminUsage()
    const totalRow = stats.rows.find((r) => r.event === 'home_view' && r.theme === 'light' && r.variant === 'solid')
    const nonAdminRow = (stats.nonAdminRows ?? []).find(
      (r) => r.event === 'home_view' && r.theme === 'light' && r.variant === 'solid',
    )
    assert.equal(totalRow?.total, 3)
    assert.equal(nonAdminRow?.total, 1)
  })
})


