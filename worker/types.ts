import type { CramStyle, ReviewMode } from '../src/lib/reviewMode.ts'

export interface D1Meta {
  changed_db?: boolean
  changes?: number
  duration?: number
  last_row_id?: number
  rows_read?: number
  rows_written?: number
  size_after?: number
}

export interface D1Result<T = Record<string, unknown>> {
  results?: T[]
  success: boolean
  error?: string
  meta?: D1Meta
}

export interface D1ExecResult {
  count: number
  duration: number
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
  raw?<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]>
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>
  exec?(query: string): Promise<D1ExecResult>
}

export interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>
}

export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void
  passThroughOnException(): void
}

export interface Env {
  DB: D1Database
  ASSETS?: Fetcher
  INVITE_CODE?: string
  SESSION_SECRET?: string
  OPENAI_API_KEY?: string
}

export interface ExportedHandler<E = Env> {
  fetch(request: Request, env: E, ctx?: ExecutionContext): Response | Promise<Response>
}

export const VALID_PIPELINES = [
  'recall-meaning',
  'recall-cloze',
  'title-en',
  'title-ko',
  'vocab-transform',
  'arrange',
] as const

export type PipelineId = (typeof VALID_PIPELINES)[number]

export const RECALL_PIPELINES = ['recall-meaning', 'recall-cloze'] as const

export type RecallPipelineId = (typeof RECALL_PIPELINES)[number]

export type UserRole = 'admin' | 'member'

export type VocabGrade = 1 | 2 | 3 | 4 | 5

export interface AuthUser {
  id: string
  username: string
  displayName: string
  role: UserRole
  createdAt: string
}

export interface AdminUserSummary extends AuthUser {
  disabled: boolean
  lastLoginAt: string | null
  syncedAt: string | null
}

export interface SerializedFsrsCard {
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

export interface CustomFocusUnit {
  id: string
  sentenceIndex: number
  phrase: string
  meaning: string
}

export type CustomFocusItem = CustomFocusUnit

export interface UiPrefs {
  reviewMode?: ReviewMode
  cramStyle?: CramStyle
  lastPassageId?: string
  source?: '모의고사' | '교과서'
  layout?: 'lr' | 'tb'
  grouping?: 'paired' | 'separate'
  recallStyle?: 'meaning' | 'cloze'
  titleLang?: 'en' | 'ko'
  showNumbers?: boolean
  showStudyExpressions?: boolean
  ttsRate?: number
}

export interface UserStatePayload {
  userGrade: VocabGrade
  tutorialSeenVersion: number
  uiPrefs: UiPrefs
  customFocus: {
    'recall-meaning': Record<string, CustomFocusUnit[]>
    'recall-cloze': Record<string, CustomFocusUnit[]>
  }
  trash: {
    'recall-meaning': Record<string, string[]>
    'recall-cloze': Record<string, string[]>
  }
  dailyNew: {
    'recall-meaning': Record<string, number>
    'recall-cloze': Record<string, number>
  }
  dailyActivity: Record<string, number>
  seenTitleIds: string[]
}

export interface FsrsStateSlice {
  pipeline: PipelineId
  scopeId: string
  updatedAt: string
  cards: Record<string, SerializedFsrsCard>
}

export interface SyncSnapshot {
  updatedAt: string
  userState: UserStatePayload
  fsrsStates: FsrsStateSlice[]
}

export interface ApiErrorBody {
  error: {
    code: string
    message: string
  }
}

export class ApiError extends Error {
  status: number
  code: string
  headers?: Record<string, string>

  constructor(
    status: number,
    code: string,
    message: string,
    headers?: Record<string, string>,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.headers = headers
  }
}

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit,
): Response {
  const headers = new Headers(extraHeaders)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  return new Response(JSON.stringify(data), { status, headers })
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  extraHeaders?: HeadersInit,
): Response {
  const body: ApiErrorBody = { error: { code, message } }
  return jsonResponse(body, status, extraHeaders)
}

export async function parseJsonBody<
  T extends Record<string, unknown> = Record<string, unknown>,
>(
  request: Request,
  options?: { allowEmpty?: boolean; maxBytes?: number },
): Promise<T> {
  const maxBytes = options?.maxBytes ?? 65_536
  const raw = await request.text()

  const byteLength = new TextEncoder().encode(raw).byteLength
  if (byteLength > maxBytes) {
    throw new ApiError(
      413,
      'PAYLOAD_TOO_LARGE',
      '요청 본문 크기가 허용 한도를 초과했습니다.',
    )
  }

  if (raw.trim() === '') {
    if (options?.allowEmpty) {
      return {} as T
    }
    throw new ApiError(400, 'INVALID_JSON', 'JSON 요청 본문이 필요합니다.')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new ApiError(400, 'INVALID_JSON', '올바른 JSON 형식이 아닙니다.')
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiError(400, 'INVALID_JSON', 'JSON 객체 형식의 요청 본문이 필요합니다.')
  }

  return parsed as T
}
