import {
  ApiClientError,
  apiClient,
  type ApiClient,
  type AuthUser,
  type LoginRequest,
  type RegisterRequest,
  type RegisterResponse,
} from './apiClient.ts'
import {
  DEFAULT_OWNER_ID,
  safeGetItem,
  safeRemoveItem,
  safeSetItem,
  type StorageLike,
} from './fsrsPipelines.ts'

export const GUEST_OWNER_ID = DEFAULT_OWNER_ID
export const AUTH_HINT_KEY = 'readon-auth-hint'

export type AuthMode = 'loading' | 'guest' | 'authenticated'

export interface AuthState {
  mode: AuthMode
  user: AuthUser | null
  hasAdmin: boolean | null
  isOffline: boolean
  lastError: string | null
  bootstrapInviteCode: string | null
}

export interface AuthStoreDeps {
  api?: ApiClient
  storage?: StorageLike
}

export interface AuthStore {
  getSnapshot(): AuthState
  subscribe(listener: () => void): () => void
  bootstrap(): Promise<AuthState>
  login(req: LoginRequest): Promise<AuthUser>
  redeemQrLogin(token: string): Promise<AuthUser>
  register(req: RegisterRequest): Promise<RegisterResponse>
  updateDisplayName(displayName: string): Promise<boolean>
  logout(): Promise<void>
  enterGuestMode(): void
  handleUnauthorized(): void
}

function isValidAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== 'object') return false
  const rec = value as Record<string, unknown>
  return (
    typeof rec.id === 'string' &&
    rec.id.trim().length > 0 &&
    typeof rec.username === 'string' &&
    typeof rec.displayName === 'string' &&
    (rec.role === 'admin' || rec.role === 'member') &&
    typeof rec.createdAt === 'string'
  )
}

function readCachedUserHint(storage?: StorageLike): AuthUser | null {
  const raw = safeGetItem(AUTH_HINT_KEY, storage)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (isValidAuthUser(parsed)) {
      return {
        id: parsed.id,
        username: parsed.username,
        displayName: parsed.displayName,
        role: parsed.role,
        createdAt: parsed.createdAt,
      }
    }
  } catch {
    // Ignore corrupt hint
  }
  return null
}

function writeCachedUserHint(user: AuthUser, storage?: StorageLike): void {
  const safeHint: AuthUser = {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
  }
  safeSetItem(AUTH_HINT_KEY, JSON.stringify(safeHint), storage)
}

function clearCachedUserHint(storage?: StorageLike): void {
  safeRemoveItem(AUTH_HINT_KEY, storage)
}

export function createAuthStore(deps: AuthStoreDeps = {}): AuthStore {
  const api = deps.api ?? apiClient
  const storage = deps.storage
  const listeners = new Set<() => void>()

  let generation = 0
  let profileUpdateGeneration: number | null = null

  let state: AuthState = {
    mode: 'loading',
    user: null,
    hasAdmin: null,
    isOffline: false,
    lastError: null,
    bootstrapInviteCode: null,
  }

  function setState(patch: Partial<AuthState>): AuthState {
    state = { ...state, ...patch }
    for (const listener of listeners) {
      listener()
    }
    return state
  }

  return {
    getSnapshot() {
      return state
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    async bootstrap() {
      const myGen = ++generation
      setState({ mode: 'loading', lastError: null })

      const [meResult, healthResult] = await Promise.allSettled([api.me(), api.health()])
      if (myGen !== generation) {
        return state
      }

      const hasAdmin =
        healthResult.status === 'fulfilled'
          ? healthResult.value.hasAdmin
          : state.hasAdmin

      if (meResult.status === 'fulfilled') {
        const user = meResult.value.user
        writeCachedUserHint(user, storage)
        return setState({
          mode: 'authenticated',
          user,
          hasAdmin: hasAdmin ?? true,
          isOffline: false,
          lastError: null,
        })
      }

      const err = meResult.reason
      if (err instanceof ApiClientError) {
        if (err.isNetworkError) {
          const cached = readCachedUserHint(storage)
          if (cached) {
            return setState({
              mode: 'authenticated',
              user: cached,
              hasAdmin,
              isOffline: true,
              lastError: null,
            })
          }
          return setState({
            mode: 'guest',
            user: null,
            hasAdmin,
            isOffline: true,
            lastError: null,
          })
        }

        if (err.status === 401 || err.code === 'ACCOUNT_DISABLED') {
          clearCachedUserHint(storage)
          return setState({
            mode: 'guest',
            user: null,
            hasAdmin,
            isOffline: false,
            lastError: null,
            bootstrapInviteCode: null,
          })
        }
      }

      return setState({
        mode: 'guest',
        user: null,
        hasAdmin,
        isOffline: false,
        lastError: err instanceof Error ? err.message : '인증 상태를 확인하지 못했습니다.',
      })
    },

    async login(req) {
      const myGen = ++generation
      setState({ lastError: null })
      try {
        const res = await api.login(req)
        if (myGen !== generation) {
          return res.user
        }
        writeCachedUserHint(res.user, storage)
        setState({
          mode: 'authenticated',
          user: res.user,
          hasAdmin: true,
          isOffline: false,
          lastError: null,
          bootstrapInviteCode: null,
        })
        return res.user
      } catch (err) {
        if (myGen === generation) {
          const msg = err instanceof Error ? err.message : '로그인에 실패했습니다.'
          setState({ lastError: msg })
        }
        throw err
      }
    },

    async redeemQrLogin(token) {
      const myGen = ++generation
      setState({ mode: 'loading', lastError: null })
      try {
        const res = await api.redeemQrLoginToken(token)
        if (myGen !== generation) {
          return res.user
        }
        writeCachedUserHint(res.user, storage)
        setState({
          mode: 'authenticated',
          user: res.user,
          hasAdmin: true,
          isOffline: false,
          lastError: null,
          bootstrapInviteCode: null,
        })
        return res.user
      } catch (err) {
        if (myGen === generation) {
          const msg = err instanceof Error ? err.message : 'QR 로그인에 실패했습니다.'
          setState({ lastError: msg })
        }
        throw err
      }
    },

    async register(req) {
      const myGen = ++generation
      setState({ lastError: null })
      try {
        const res = await api.register(req)
        if (myGen !== generation) {
          return res
        }
        writeCachedUserHint(res.user, storage)
        setState({
          mode: 'authenticated',
          user: res.user,
          hasAdmin: true,
          isOffline: false,
          lastError: null,
          bootstrapInviteCode: res.inviteCode ?? null,
        })
        return res
      } catch (err) {
        if (myGen === generation) {
          const msg = err instanceof Error ? err.message : '회원가입에 실패했습니다.'
          setState({ lastError: msg })
        }
        throw err
      }
    },

    async updateDisplayName(displayName) {
      const user = state.user
      if (state.mode !== 'authenticated' || !user) {
        throw new Error('로그인 후 닉네임을 변경할 수 있어요.')
      }
      const myGen = generation
      if (profileUpdateGeneration === myGen) {
        throw new Error('닉네임을 저장 중이에요. 잠시 후 다시 시도해 주세요.')
      }

      profileUpdateGeneration = myGen
      try {
        const { user: updated } = await api.updateDisplayName(displayName, user.id)
        if (myGen !== generation || updated.id !== user.id) return false
        writeCachedUserHint(updated, storage)
        setState({ user: updated, isOffline: false })
        return true
      } finally {
        if (profileUpdateGeneration === myGen) profileUpdateGeneration = null
      }
    },

    async logout() {
      const myGen = ++generation
      try {
        await api.logout()
      } catch {
        // Always complete local logout even if offline
      }
      if (myGen !== generation) {
        return
      }
      clearCachedUserHint(storage)
      setState({
        mode: 'guest',
        user: null,
        isOffline: false,
        lastError: null,
        bootstrapInviteCode: null,
      })
    },

    enterGuestMode() {
      ++generation
      setState({
        mode: 'guest',
        user: null,
        lastError: null,
      })
    },

    handleUnauthorized() {
      ++generation
      clearCachedUserHint(storage)
      setState({
        mode: 'guest',
        user: null,
        isOffline: false,
        lastError: null,
        bootstrapInviteCode: null,
      })
    },
  }
}

export const authStore: AuthStore = createAuthStore()

export function getActiveOwnerId(state: AuthState = authStore.getSnapshot()): string {
  return state.user ? state.user.id : GUEST_OWNER_ID
}
