import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Eye, EyeOff, X } from 'lucide-react'
import { ApiClientError, type AuthUser } from '../lib/apiClient'
import { authStore, type AuthState } from '../lib/authStore'
import { ScreenHelp } from './ScreenHelp'

export interface AuthScreenProps {
  auth: AuthState
  onClose?: () => void
  onAuthenticated: (result: {
    user: AuthUser
    isRegister?: boolean
    isFirstAdmin?: boolean
    inviteCode?: string | null
  }) => void
  onContinueAsGuest: () => void
}

type AuthTab = 'login' | 'register'

const USERNAME_RE = /^[a-z0-9가-힣_-]{2,20}$/

function formatAuthError(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.isNetworkError) {
      return '서버에 연결할 수 없습니다. 인터넷 연결을 확인하거나 로그인 없이 시작해 주세요.'
    }
    if (err.status === 429 || err.code === 'RATE_LIMITED') {
      if (typeof err.retryAfter === 'number' && Number.isFinite(err.retryAfter) && err.retryAfter > 0) {
        return `로그인 시도가 너무 많습니다. ${err.retryAfter}초 후 다시 시도해 주세요.`
      }
      return '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.'
    }
    if (err.status === 401) {
      return '아이디 또는 비밀번호가 올바르지 않습니다.'
    }
    if (err.status === 403) {
      if (err.code === 'INVALID_INVITE_CODE') {
        return '초대코드가 올바르지 않습니다. 관리자에게 최신 초대코드를 확인해 주세요.'
      }
      if (err.code === 'USER_LIMIT_REACHED') {
        return '그룹 최대 가입 인원에 도달해 더 이상 가입할 수 없습니다.'
      }
      if (err.code === 'ACCOUNT_DISABLED') {
        return '비활성화된 계정입니다. 관리자에게 문의해 주세요.'
      }
      return err.message || '접근이 거부되었습니다.'
    }
    if (err.status === 409 || err.code === 'USERNAME_TAKEN') {
      return '이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.'
    }
    return err.message || '요청을 처리하지 못했습니다. 다시 시도해 주세요.'
  }
  if (err instanceof Error && err.message) {
    return err.message
  }
  return '알 수 없는 오류가 발생했습니다. 다시 시도해 주세요.'
}

export function AuthScreen({
  auth,
  onClose,
  onAuthenticated,
  onContinueAsGuest,
}: AuthScreenProps) {
  const isFirstAdminSetup = auth.hasAdmin === false
  const [tab, setTab] = useState<AuthTab>(isFirstAdminSetup ? 'register' : 'login')
  const [userToggledTab, setUserToggledTab] = useState(false)

  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const boxRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    boxRef.current?.focus()
    return () => {
      prev?.focus()
    }
  }, [])

  useEffect(() => {
    if (auth.hasAdmin === false && !userToggledTab) {
      setTab('register')
    }
  }, [auth.hasAdmin, userToggledTab])

  useEffect(() => {
    if (!onClose) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const switchTab = (next: AuthTab) => {
    setUserToggledTab(true)
    setTab(next)
    setError(null)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return

    const cleanUsername = username.trim().toLowerCase()
    const cleanDisplayName = displayName.trim()
    const cleanInvite = inviteCode.trim().toUpperCase()

    if (!USERNAME_RE.test(cleanUsername)) {
      setError('아이디는 2~20자의 영문 소문자, 숫자, 한글, _, - 만 사용할 수 있습니다.')
      return
    }
    if (password.length < 4 || password.length > 128) {
      setError('비밀번호(또는 PIN)는 4자 이상 입력해 주세요.')
      return
    }
    if (tab === 'register') {
      if (cleanDisplayName.length > 40) {
        setError('닉네임은 40자 이하로 입력해 주세요.')
        return
      }
      if (!isFirstAdminSetup && cleanInvite.length === 0) {
        setError('관리자에게 받은 초대코드를 입력해 주세요.')
        return
      }
    }

    setError(null)
    setSubmitting(true)
    try {
      if (tab === 'login') {
        const user = await authStore.login({ username: cleanUsername, password })
        onAuthenticated({ user, isRegister: false })
      } else {
        const res = await authStore.register({
          username: cleanUsername,
          displayName: cleanDisplayName || undefined,
          password,
          inviteCode: isFirstAdminSetup ? undefined : cleanInvite,
        })
        const isFirstAdmin = Boolean(res.inviteCode) || res.user.role === 'admin'
        onAuthenticated({
          user: res.user,
          isRegister: true,
          isFirstAdmin,
          inviteCode: res.inviteCode ?? null,
        })
      }
    } catch (err) {
      setError(formatAuthError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="modal-backdrop auth-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="계정 로그인 및 회원가입"
      onClick={onClose ? onClose : undefined}
    >
      <div
        ref={boxRef}
        tabIndex={-1}
        className="modal-box auth-shell"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="label">read:on 클라우드 동기화</span>
            <h3>{tab === 'login' ? '계정 로그인' : isFirstAdminSetup ? '초기 관리자 가입' : '초대코드 회원가입'}</h3>
          </div>
          {onClose && (
            <button type="button" className="sel-close" aria-label="닫기" onClick={onClose}>
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="modal-tabs" role="tablist" aria-label="인증 방식 선택">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            className={tab === 'login' ? 'on' : ''}
            onClick={() => switchTab('login')}
          >
            로그인
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'register'}
            className={tab === 'register' ? 'on' : ''}
            onClick={() => switchTab('register')}
          >
            회원가입
          </button>
        </div>

        <div className="modal-body">
          {tab === 'register' && isFirstAdminSetup && (
            <div className="auth-banner" role="note">
              첫 가입자는 자동으로 관리자가 됩니다. 가입 완료 시 그룹 초대코드가 발급됩니다.
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-field">
              <label className="label" htmlFor="auth-username">
                아이디 (닉네임)
              </label>
              <input
                id="auth-username"
                type="text"
                className="sel-input auth-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="영문 소문자·숫자·한글 2~20자"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                disabled={submitting}
                required
              />
            </div>

            {tab === 'register' && (
              <div className="auth-field">
                <label className="label" htmlFor="auth-display-name">
                  닉네임 (선택)
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  className="sel-input auth-input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  aria-describedby="auth-nickname-hint"
                  autoComplete="nickname"
                  maxLength={40}
                  disabled={submitting}
                />
                <p id="auth-nickname-hint" className="grade-note">
                  비워 두면 가입 아이디가 닉네임으로 설정돼요.
                  <br />
                  가입 후 계정 → 닉네임 변경에서 바꿀 수 있어요.
                </p>
              </div>
            )}

            <div className="auth-field">
              <label className="label" htmlFor="auth-password">
                비밀번호 / PIN (4자 이상)
              </label>
              <div className="auth-pw-wrap">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  className="sel-input auth-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="4자 이상 입력"
                  autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  className="auth-pw-toggle"
                  aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={submitting}
                >
                  {showPassword ? (
                    <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Eye size={18} strokeWidth={1.75} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {tab === 'register' && !isFirstAdminSetup && (
              <div className="auth-field">
                <label className="label" htmlFor="auth-invite-code">
                  그룹 초대코드
                </label>
                <input
                  id="auth-invite-code"
                  type="text"
                  className="sel-input auth-input auth-code-input"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="예: READON-2026"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={submitting}
                  required
                />
              </div>
            )}

            {error && (
              <div className="auth-err" role="alert">
                {error}
              </div>
            )}

            <button type="submit" className="next vsubmit auth-submit" disabled={submitting}>
              {submitting
                ? '처리 중...'
                : tab === 'login'
                  ? '로그인'
                  : isFirstAdminSetup
                    ? '관리자 계정 만들기'
                    : '회원가입'}
            </button>
          </form>

          {tab === 'login' && (
            <p className="grade-note auth-note">
              아이디나 비밀번호를 잊었다면 그룹 관리자에게 연락해 주세요.
              <br />
              닉네임은 로그인 후 계정 → 닉네임 변경에서 바꿀 수 있어요.
            </p>
          )}

          <div className="auth-divider" />

          <button
            type="button"
            className="next ghost auth-guest"
            onClick={onContinueAsGuest}
            disabled={submitting}
          >
            로그인 없이 시작하기
          </button>
          <p className="grade-note auth-note">
            로그인 없이 시작해도 이 기기에 학습 기록이 저장되며, 나중에 로그인하면 자동으로 병합됩니다.
          </p>
          <ScreenHelp topic="login" />
        </div>
      </div>
    </div>
  )
}

export default AuthScreen
