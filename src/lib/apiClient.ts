import type { VocabGrade } from '../types.ts'
import type { SerializedFsrsCard } from './fsrsScheduler.ts'
import type { CramStyle, ReviewMode } from './reviewMode.ts'
import type { PassageAssistantRequest, PassageAssistantResponse } from './passageAssistant.ts'
import type { UsageCount } from './usage.ts'

export type { VocabGrade, SerializedFsrsCard }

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

export interface CustomFocusUnit {
  id: string
  sentenceIndex: number
  phrase: string
  meaning: string
}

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

export interface ApiErrorPayload {
  error: {
    code: string
    message: string
  }
}

export interface HealthResponse {
  ok: true
  db: 'ok'
  hasAdmin: boolean
}

export interface RegisterRequest {
  username: string
  displayName?: string
  password: string
  inviteCode?: string
}

export interface RegisterResponse {
  user: AuthUser
  inviteCode?: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  user: AuthUser
}

export interface MeResponse {
  user: AuthUser
}

export interface OkResponse {
  ok: true
}

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

export interface QrLoginTokenResponse {
  token: string
  expiresAt: string
  expiresInSeconds: number
}

export interface AdminUsersResponse {
  users: AdminUserSummary[]
  inviteCode: string
}

export interface RotateInviteCodeRequest {
  customCode?: string
}

export interface RotateInviteCodeResponse {
  inviteCode: string
}

export interface AdminResetPasswordRequest {
  userId: string
  newPassword: string
}

export interface AdminUpdateUserRequest {
  disabled: boolean
}

export interface AdminUpdateUserResponse {
  user: AdminUserSummary
}

export interface PutSyncResponse {
  merged: SyncSnapshot
  syncedAt: string
}

export interface ApiClientErrorOptions {
  status: number
  code: string
  message: string
  retryAfter?: number
  isNetworkError?: boolean
}

export class ApiClientError extends Error {
  status: number
  code: string
  retryAfter?: number
  isNetworkError: boolean

  constructor(opts: ApiClientErrorOptions) {
    super(opts.message)
    this.name = 'ApiClientError'
    this.status = opts.status
    this.code = opts.code
    this.retryAfter = opts.retryAfter
    this.isNetworkError = Boolean(opts.isNetworkError)
  }
}

export interface ApiClientConfig {
  baseUrl?: string
  fetchImpl?: typeof fetch
}

export interface ApiClient {
  health(): Promise<HealthResponse>
  passageAssistantStatus(signal?: AbortSignal): Promise<{ enabled: boolean }>
  passageAssistant(body: PassageAssistantRequest, signal?: AbortSignal): Promise<PassageAssistantResponse>
  register(body: RegisterRequest): Promise<RegisterResponse>
  login(body: LoginRequest): Promise<LoginResponse>
  logout(): Promise<OkResponse>
  me(): Promise<MeResponse>
  updateDisplayName(displayName: string, expectedUserId: string): Promise<MeResponse>
  changePassword(body: ChangePasswordRequest): Promise<OkResponse>
  createQrLoginToken(): Promise<QrLoginTokenResponse>
  redeemQrLoginToken(token: string): Promise<LoginResponse>
  adminListUsers(): Promise<AdminUsersResponse>
  adminUsage(): Promise<{ rows: UsageCount[]; nonAdminRows?: UsageCount[] }>
  adminRotateInviteCode(body?: RotateInviteCodeRequest): Promise<RotateInviteCodeResponse>
  adminResetPassword(body: AdminResetPasswordRequest): Promise<OkResponse>
  adminUpdateUser(userId: string, body: AdminUpdateUserRequest): Promise<AdminUpdateUserResponse>
  getSync(): Promise<SyncSnapshot>
  putSync(snapshot: SyncSnapshot, options?: { keepalive?: boolean }): Promise<PutSyncResponse>
}

function parseRetryAfter(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined
  const trimmed = headerValue.trim()
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number.parseInt(trimmed, 10)
    if (Number.isFinite(seconds) && seconds >= 0) {
      return seconds
    }
  }
  const dateMs = Date.parse(trimmed)
  if (Number.isFinite(dateMs)) {
    const diffSec = Math.ceil((dateMs - Date.now()) / 1000)
    return diffSec > 0 ? diffSec : 0
  }
  return undefined
}

function isApiErrorPayload(value: unknown): value is ApiErrorPayload {
  if (!value || typeof value !== 'object') return false
  const err = (value as { error?: unknown }).error
  if (!err || typeof err !== 'object') return false
  const rec = err as Record<string, unknown>
  return typeof rec.code === 'string' && typeof rec.message === 'string'
}

export function createApiClient(config: ApiClientConfig = {}): ApiClient {
  const baseUrl = (config.baseUrl ?? '').replace(/\/+$/, '')

  const getFetch = (): typeof fetch => {
    if (config.fetchImpl) return config.fetchImpl
    if (typeof globalThis.fetch !== 'function') {
      throw new ApiClientError({
        status: 0,
        code: 'NETWORK_ERROR',
        message: '네트워크 요청 기능을 사용할 수 없습니다.',
        isNetworkError: true,
      })
    }
    return globalThis.fetch.bind(globalThis)
  }

  async function request<T>(
    path: string,
    init: {
      method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
      body?: unknown
      keepalive?: boolean
      signal?: AbortSignal
    } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    }
    let bodyStr: string | undefined
    if (init.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      bodyStr = JSON.stringify(init.body)
    }

    const fetchOptions: RequestInit = {
      method: init.method ?? 'GET',
      credentials: 'include',
      headers,
      signal: init.signal,
    }
    if (bodyStr !== undefined) {
      fetchOptions.body = bodyStr
    }
    if (init.keepalive) {
      fetchOptions.keepalive = true
    }

    let response: Response
    try {
      response = await getFetch()(`${baseUrl}${path}`, fetchOptions)
    } catch {
      throw new ApiClientError({
        status: 0,
        code: 'NETWORK_ERROR',
        message: '네트워크 연결을 확인해주세요.',
        isNetworkError: true,
      })
    }

    let rawText = ''
    try {
      rawText = await response.text()
    } catch {
      throw new ApiClientError({
        status: 0,
        code: 'NETWORK_ERROR',
        message: '네트워크 응답을 읽지 못했습니다.',
        isNetworkError: true,
      })
    }

    let parsed: unknown = null
    if (rawText.length > 0) {
      try {
        parsed = JSON.parse(rawText) as unknown
      } catch {
        parsed = null
      }
    }

    if (!response.ok) {
      const retryAfter = parseRetryAfter(response.headers.get('retry-after'))
      if (isApiErrorPayload(parsed)) {
        throw new ApiClientError({
          status: response.status,
          code: parsed.error.code,
          message: parsed.error.message,
          retryAfter,
          isNetworkError: false,
        })
      }
      throw new ApiClientError({
        status: response.status,
        code: `HTTP_${response.status}`,
        message: response.statusText || `요청에 실패했습니다. (${response.status})`,
        retryAfter,
        isNetworkError: false,
      })
    }

    if (parsed === null) {
      throw new ApiClientError({
        status: response.status,
        code: 'INVALID_RESPONSE',
        message: '서버 응답 형식이 올바르지 않습니다.',
        isNetworkError: false,
      })
    }

    return parsed as T
  }

  return {
    health() {
      return request<HealthResponse>('/api/health', { method: 'GET' })
    },
    passageAssistantStatus(signal) {
      return request<{ enabled: boolean }>('/api/passage-assistant', { signal })
    },
    passageAssistant(body, signal) {
      return request<PassageAssistantResponse>('/api/passage-assistant', { method: 'POST', body, signal })
    },
    register(body) {
      return request<RegisterResponse>('/api/auth/register', { method: 'POST', body })
    },
    login(body) {
      return request<LoginResponse>('/api/auth/login', { method: 'POST', body })
    },
    logout() {
      return request<OkResponse>('/api/auth/logout', { method: 'POST' })
    },
    me() {
      return request<MeResponse>('/api/auth/me', { method: 'GET' })
    },
    updateDisplayName(displayName, expectedUserId) {
      return request<MeResponse>('/api/auth/profile', { method: 'PATCH', body: { displayName, expectedUserId } })
    },
    changePassword(body) {
      return request<OkResponse>('/api/auth/change-password', { method: 'POST', body })
    },
    createQrLoginToken() {
      return request<QrLoginTokenResponse>('/api/auth/qr-token', { method: 'POST' })
    },
    redeemQrLoginToken(token) {
      return request<LoginResponse>('/api/auth/qr-redeem', { method: 'POST', body: { token } })
    },
    adminListUsers() {
      return request<AdminUsersResponse>('/api/admin/users', { method: 'GET' })
    },
    adminUsage() {
      return request<{ rows: UsageCount[]; nonAdminRows?: UsageCount[] }>('/api/admin/usage', { method: 'GET' })
    },
    adminRotateInviteCode(body) {
      return request<RotateInviteCodeResponse>('/api/admin/invite-code', {
        method: 'POST',
        body: body ?? {},
      })
    },
    adminResetPassword(body) {
      return request<OkResponse>('/api/admin/reset-password', { method: 'POST', body })
    },
    adminUpdateUser(userId, body) {
      return request<AdminUpdateUserResponse>(
        `/api/admin/users/${encodeURIComponent(userId)}`,
        { method: 'PATCH', body },
      )
    },
    getSync() {
      return request<SyncSnapshot>('/api/sync', { method: 'GET' })
    },
    putSync(snapshot, options) {
      return request<PutSyncResponse>('/api/sync', {
        method: 'PUT',
        body: snapshot,
        keepalive: options?.keepalive,
      })
    },
  }
}

export const apiClient: ApiClient = createApiClient()
