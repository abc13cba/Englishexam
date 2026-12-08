import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { BookOpen, Check, Copy, KeyRound, LogOut, QrCode, RefreshCw, X } from 'lucide-react'
import { ApiClientError, apiClient, type AdminUserSummary } from '../lib/apiClient'
import { authStore, type AuthState } from '../lib/authStore'
import { buildQrLoginUrl } from '../lib/qrLogin'
import type { SyncStatus, SyncStatusKind } from '../lib/syncEngine'
import type { ToastKind } from './Toast'
import { ScreenHelp } from './ScreenHelp'
import { UsageStats } from './UsageStats'

export interface AccountSheetProps {
  auth: AuthState
  syncStatus: SyncStatus
  onClose: () => void
  onSyncNow: () => Promise<void>
  onLogout: () => Promise<void>
  onOpenAuth: () => void
  onOpenTutorial: () => void
  onNotify: (kind: ToastKind, message: string) => void
}

type SheetTab = 'account' | 'admin' | 'usage'

const SYNC_LABELS: Record<SyncStatusKind, string> = {
  idle: '대기 중',
  syncing: '동기화 중...',
  synced: '동기화됨',
  offline: '오프라인',
  error: '동기화 오류',
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return '기록 없음'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '기록 없음'
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  return `${month}.${day} ${hour}:${min}`
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError) {
    if (err.isNetworkError) return '네트워크에 연결할 수 없습니다.'
    return err.message || fallback
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

export function AccountSheet({
  auth,
  syncStatus,
  onClose,
  onSyncNow,
  onLogout,
  onOpenAuth,
  onOpenTutorial,
  onNotify,
}: AccountSheetProps) {
  const isAuthenticated = auth.mode === 'authenticated' && auth.user !== null
  const isAdmin = isAuthenticated && auth.user?.role === 'admin'

  const [tab, setTab] = useState<SheetTab>('account')
  const [syncingManual, setSyncingManual] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [nicknameDraft, setNicknameDraft] = useState<string | null>(null)
  const [nicknameError, setNicknameError] = useState<string | null>(null)
  const [savingNickname, setSavingNickname] = useState(false)

  // Change password state
  const [pwOpen, setPwOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwError, setPwError] = useState<string | null>(null)
  const [pwSubmitting, setPwSubmitting] = useState(false)

  // QR login state
  const [qrOpen, setQrOpen] = useState(false)
  const [qrLoading, setQrLoading] = useState(false)
  const [qrError, setQrError] = useState<string | null>(null)
  const [qrUrl, setQrUrl] = useState<string | null>(null)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [qrExpiresAtMs, setQrExpiresAtMs] = useState<number | null>(null)
  const [qrRemainingSec, setQrRemainingSec] = useState(0)
  const [qrCopied, setQrCopied] = useState(false)
  const qrRequestIdRef = useRef(0)

  // Admin panel state
  const [adminLoading, setAdminLoading] = useState(false)
  const [adminError, setAdminError] = useState<string | null>(null)
  const [adminUsers, setAdminUsers] = useState<AdminUserSummary[]>([])
  const [resetTargetId, setResetTargetId] = useState<string | null>(null)
  const [resetPasswordVal, setResetPasswordVal] = useState('')
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const boxRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    boxRef.current?.focus()
    return () => {
      prev?.focus()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return
    setAdminLoading(true)
    setAdminError(null)
    try {
      const res = await apiClient.adminListUsers()
      setAdminUsers(res.users)
    } catch (err) {
      setAdminError(extractErrorMessage(err, '관리자 정보를 불러오지 못했습니다.'))
    } finally {
      setAdminLoading(false)
    }
  }, [isAdmin])

  useEffect(() => {
    if (isAdmin && tab === 'admin') {
      void loadAdminData()
    }
  }, [isAdmin, tab, loadAdminData])

  const handleNicknameSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (savingNickname || nicknameDraft === null || !auth.user) return
    const nickname = nicknameDraft.trim().normalize('NFC')
    if (!nickname || nickname.length > 40) {
      setNicknameError('닉네임을 1~40자로 입력해 주세요.')
      return
    }
    if (nickname === auth.user.displayName) return

    setNicknameError(null)
    setSavingNickname(true)
    try {
      if (await authStore.updateDisplayName(nickname)) {
        setNicknameDraft(null)
        onNotify('success', '닉네임을 저장했어요.')
      }
    } catch (err) {
      setNicknameError(extractErrorMessage(err, '닉네임을 저장하지 못했습니다.'))
    } finally {
      setSavingNickname(false)
    }
  }

  const handleSyncNow = async () => {
    if (syncingManual || syncStatus.kind === 'syncing') return
    setSyncingManual(true)
    try {
      await onSyncNow()
    } finally {
      setSyncingManual(false)
    }
  }

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await onLogout()
      onClose()
    } finally {
      setLoggingOut(false)
    }
  }

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    if (pwSubmitting) return
    if (currentPassword.length < 1) {
      setPwError('현재 비밀번호를 입력해 주세요.')
      return
    }
    if (newPassword.length < 4 || newPassword.length > 128) {
      setPwError('새 비밀번호(또는 PIN)는 4자 이상 입력해 주세요.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwError('새 비밀번호가 서로 일치하지 않습니다.')
      return
    }
    setPwError(null)
    setPwSubmitting(true)
    try {
      await apiClient.changePassword({ currentPassword, newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPwOpen(false)
      onNotify('success', '비밀번호를 변경했습니다.')
    } catch (err) {
      setPwError(extractErrorMessage(err, '비밀번호 변경에 실패했습니다.'))
    } finally {
      setPwSubmitting(false)
    }
  }

  useEffect(() => {
    if (!qrOpen || qrExpiresAtMs === null) return
    const updateRemaining = () => {
      const diff = Math.max(0, Math.ceil((qrExpiresAtMs - Date.now()) / 1000))
      setQrRemainingSec(diff)
    }
    updateRemaining()
    const timer = window.setInterval(updateRemaining, 1000)
    return () => window.clearInterval(timer)
  }, [qrOpen, qrExpiresAtMs])

  const generateQrLogin = useCallback(async () => {
    const reqId = ++qrRequestIdRef.current
    setQrLoading(true)
    setQrError(null)
    setQrCopied(false)
    try {
      const res = await apiClient.createQrLoginToken()
      const loginUrl = buildQrLoginUrl(res.token)
      const QRCode = await import('qrcode')
      const dataUrl = await QRCode.toDataURL(loginUrl, {
        width: 224,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      })
      if (reqId !== qrRequestIdRef.current) return
      const expiresMs = Date.parse(res.expiresAt)
      const fallbackExpiresMs = Date.now() + res.expiresInSeconds * 1000
      const resolvedExpiresMs = Number.isNaN(expiresMs) ? fallbackExpiresMs : expiresMs
      setQrUrl(loginUrl)
      setQrDataUrl(dataUrl)
      setQrExpiresAtMs(resolvedExpiresMs)
      setQrRemainingSec(Math.max(0, Math.ceil((resolvedExpiresMs - Date.now()) / 1000)))
    } catch (err) {
      if (reqId !== qrRequestIdRef.current) return
      setQrError(extractErrorMessage(err, 'QR 로그인 코드를 만들지 못했습니다.'))
    } finally {
      if (reqId === qrRequestIdRef.current) {
        setQrLoading(false)
      }
    }
  }, [])

  const handleToggleQr = () => {
    if (qrOpen) {
      setQrOpen(false)
      return
    }
    setQrOpen(true)
    const isStillValid = qrUrl !== null && qrDataUrl !== null && qrExpiresAtMs !== null && qrExpiresAtMs > Date.now() + 5000
    if (!isStillValid) {
      void generateQrLogin()
    }
  }

  const handleCopyQrLink = async () => {
    if (!qrUrl || qrRemainingSec <= 0) return
    try {
      await navigator.clipboard.writeText(qrUrl)
      setQrCopied(true)
      onNotify('success', '1회용 로그인 링크를 복사했어요.')
      window.setTimeout(() => setQrCopied(false), 2000)
    } catch {
      onNotify('warn', '링크 복사에 실패했어요. QR 코드를 직접 스캔해 주세요.')
    }
  }

  const handleAdminResetPassword = async (user: AdminUserSummary) => {
    if (busyUserId) return
    if (resetPasswordVal.length < 4 || resetPasswordVal.length > 128) {
      onNotify('warn', '새 비밀번호는 4자 이상 입력해 주세요.')
      return
    }
    setBusyUserId(user.id)
    try {
      await apiClient.adminResetPassword({ userId: user.id, newPassword: resetPasswordVal })
      setResetTargetId(null)
      setResetPasswordVal('')
      onNotify('success', `${user.displayName}님의 비밀번호를 재설정했습니다.`)
    } catch (err) {
      onNotify('error', extractErrorMessage(err, '비밀번호 재설정에 실패했습니다.'))
    } finally {
      setBusyUserId(null)
    }
  }

  const handleToggleDisabled = async (user: AdminUserSummary) => {
    if (busyUserId || user.id === auth.user?.id) return
    setBusyUserId(user.id)
    try {
      const res = await apiClient.adminUpdateUser(user.id, { disabled: !user.disabled })
      setAdminUsers((prev) => prev.map((item) => (item.id === user.id ? res.user : item)))
      onNotify(
        'success',
        res.user.disabled
          ? `${res.user.displayName}님 계정을 비활성화했습니다.`
          : `${res.user.displayName}님 계정을 다시 활성화했습니다.`,
      )
    } catch (err) {
      onNotify('error', extractErrorMessage(err, '계정 상태 변경에 실패했습니다.'))
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <div
      className="modal-backdrop sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="계정 및 동기화 설정"
      onClick={onClose}
    >
      <div
        ref={boxRef}
        tabIndex={-1}
        className="modal-box account-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3>{isAuthenticated ? auth.user?.displayName : '게스트 모드'}</h3>
          <button type="button" className="sel-close" aria-label="닫기" onClick={onClose}>
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {isAdmin && (
          <div className="modal-tabs" role="tablist" aria-label="계정 메뉴">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'account'}
              className={tab === 'account' ? 'on' : ''}
              onClick={() => setTab('account')}
            >
              내 계정
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'admin'}
              className={tab === 'admin' ? 'on' : ''}
              onClick={() => setTab('admin')}
            >
              관리자
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'usage'}
              className={tab === 'usage' ? 'on' : ''}
              onClick={() => setTab('usage')}
            >
              이용 현황
            </button>
          </div>
        )}

        {!isAuthenticated ? (
          <div className="modal-body">
            <ScreenHelp topic="login" />
            <div className="sheet-section">
              <div className="account-profile">
                <div>
                  <div className="account-name">로컬 전용 학습 중</div>
                  <p className="grade-note">
                    지금은 이 기기에만 학습 기록이 저장됩니다. 로그인하면 다른 기기에서도 이어서 공부할 수 있습니다.
                  </p>
                </div>
              </div>
              <div className="sheet-actions">
                <button
                  type="button"
                  className="next vsubmit"
                  onClick={() => {
                    onClose()
                    onOpenAuth()
                  }}
                >
                  로그인 / 회원가입
                </button>
                <button
                  type="button"
                  className="next ghost"
                  onClick={() => {
                    onClose()
                    onOpenTutorial()
                  }}
                >
                  튜토리얼 다시보기
                </button>
              </div>
            </div>
          </div>
        ) : tab === 'account' ? (
          <div className="modal-body">
            <ScreenHelp topic="account" />
            <div className="sheet-section">
              <div className="account-profile">
                <div className="account-name-row">
                  <span className="account-handle">@{auth.user?.username}</span>
                  {isAdmin && <span className="gbadge">관리자</span>}
                </div>
                <button
                  type="button"
                  className="mitem-btn"
                  aria-expanded={nicknameDraft !== null}
                  aria-controls="nickname-form"
                  disabled={savingNickname}
                  onClick={() => {
                    setNicknameError(null)
                    setNicknameDraft(nicknameDraft === null ? (auth.user?.displayName ?? '') : null)
                  }}
                >
                  {nicknameDraft === null ? '닉네임 변경' : '닉네임 변경 취소'}
                </button>
              </div>
              {nicknameDraft !== null && (
                <form id="nickname-form" className="auth-form account-edit-form" onSubmit={handleNicknameSubmit} noValidate>
                  <div className="auth-field">
                    <label className="label" htmlFor="account-nickname">닉네임</label>
                    <input
                      id="account-nickname"
                      name="nickname"
                      type="text"
                      className="sel-input auth-input"
                      aria-describedby="nickname-help"
                      autoComplete="nickname"
                      autoFocus
                      maxLength={40}
                      value={nicknameDraft}
                      onChange={(event) => {
                        setNicknameDraft(event.target.value)
                        setNicknameError(null)
                      }}
                      disabled={savingNickname}
                    />
                    <p id="nickname-help" className="grade-note">계정과 사용자 목록에 표시되는 이름이에요.</p>
                  </div>
                  {nicknameError && <div className="auth-err" role="alert">{nicknameError}</div>}
                  <button
                    type="submit"
                    className="mitem-btn primary nickname-save"
                    disabled={savingNickname || nicknameDraft.trim().normalize('NFC') === auth.user?.displayName}
                  >
                    {savingNickname ? '저장 중...' : '닉네임 저장'}
                  </button>
                </form>
              )}
            </div>

            <div className="sheet-section">
              <div className="sync-row">
                <div className="sync-info">
                  <div className="sync-status-line">
                    <span className={`sync-dot ${syncStatus.kind}`} aria-hidden="true" />
                    <strong>{SYNC_LABELS[syncStatus.kind]}</strong>
                    {syncStatus.pending && syncStatus.kind !== 'syncing' && (
                      <span className="sdot new">변경사항 대기</span>
                    )}
                  </div>
                  <div className="sync-meta num">
                    최근 동기화: {formatTimestamp(syncStatus.lastSyncedAt)}
                  </div>
                  {syncStatus.lastError && syncStatus.kind === 'error' && (
                    <div className="sync-err">{syncStatus.lastError}</div>
                  )}
                </div>
                <button
                  type="button"
                  className="mitem-btn primary"
                  disabled={syncingManual || syncStatus.kind === 'syncing'}
                  onClick={handleSyncNow}
                >
                  <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
                  {syncingManual || syncStatus.kind === 'syncing' ? '동기화 중...' : '지금 동기화'}
                </button>
              </div>
            </div>

            <div className="sheet-section">
              <div className="sheet-menu">
                <button
                  type="button"
                  className="mitem-btn"
                  aria-expanded={qrOpen}
                  aria-controls="qr-login-panel"
                  onClick={handleToggleQr}
                >
                  <QrCode size={16} strokeWidth={1.75} aria-hidden="true" />
                  {qrOpen ? 'QR 로그인 닫기' : '다른 기기 QR 로그인'}
                </button>
                <button
                  type="button"
                  className="mitem-btn"
                  onClick={() => {
                    onClose()
                    onOpenTutorial()
                  }}
                >
                  <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" />
                  튜토리얼 다시보기
                </button>
                <button
                  type="button"
                  className="mitem-btn"
                  onClick={() => {
                    setPwOpen((prev) => !prev)
                    setPwError(null)
                  }}
                >
                  <KeyRound size={16} strokeWidth={1.75} aria-hidden="true" />
                  {pwOpen ? '비밀번호 변경 닫기' : '비밀번호 변경'}
                </button>
                <button
                  type="button"
                  className="mitem-btn danger"
                  disabled={loggingOut}
                  onClick={handleLogout}
                >
                  <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                  {loggingOut ? '로그아웃 중...' : '로그아웃'}
                </button>
              </div>

              {qrOpen && (
                <div id="qr-login-panel" className="qr-login-panel">
                  {qrLoading && !qrDataUrl ? (
                    <div className="qr-status">QR 코드를 만들고 있어요...</div>
                  ) : qrError ? (
                    <div className="qr-error-box">
                      <div className="auth-err" role="alert">{qrError}</div>
                      <button
                        type="button"
                        className="mitem-btn primary"
                        disabled={qrLoading}
                        onClick={() => void generateQrLogin()}
                      >
                        <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
                        다시 시도
                      </button>
                    </div>
                  ) : qrDataUrl ? (
                    <>
                      <div className={`qr-code-frame${qrRemainingSec <= 0 ? ' expired' : ''}`}>
                        <img
                          className="qr-code-img"
                          src={qrDataUrl}
                          alt="다른 기기 로그인 QR 코드"
                          width={200}
                          height={200}
                        />
                        {qrRemainingSec <= 0 && (
                          <div className="qr-expired-overlay">
                            <span>코드가 만료되었어요</span>
                          </div>
                        )}
                      </div>
                      <div className="qr-timer num">
                        {qrRemainingSec > 0
                          ? `유효 시간 ${String(Math.floor(qrRemainingSec / 60)).padStart(2, '0')}:${String(qrRemainingSec % 60).padStart(2, '0')} · 1회용`
                          : '만료됨 · 새 코드를 발급해 주세요'}
                      </div>
                      <p className="grade-note qr-note">
                        다른 기기 카메라로 QR을 찍으면 아이디·비밀번호 없이 바로 로그인돼요. 1회 사용 후 자동 폐기되니 다른 사람에게 공유하지 마세요.
                      </p>
                      <div className="qr-actions">
                        <button
                          type="button"
                          className="mitem-btn"
                          disabled={qrLoading || qrRemainingSec <= 0}
                          onClick={() => void handleCopyQrLink()}
                        >
                          {qrCopied
                            ? <Check size={14} strokeWidth={1.75} aria-hidden="true" />
                            : <Copy size={14} strokeWidth={1.75} aria-hidden="true" />}
                          {qrCopied ? '복사됨' : '링크 복사'}
                        </button>
                        <button
                          type="button"
                          className="mitem-btn primary"
                          disabled={qrLoading}
                          onClick={() => void generateQrLogin()}
                        >
                          <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
                          {qrLoading ? '발급 중...' : '새로 발급'}
                        </button>
                      </div>
                    </>
                  ) : null}
                </div>
              )}

              {pwOpen && (
                <form className="auth-form account-edit-form" onSubmit={handleChangePassword} noValidate>
                  <div className="auth-field">
                    <label className="label" htmlFor="pw-current">
                      현재 비밀번호
                    </label>
                    <input
                      id="pw-current"
                      type="password"
                      className="sel-input auth-input"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      autoComplete="current-password"
                      disabled={pwSubmitting}
                    />
                  </div>
                  <div className="auth-field">
                    <label className="label" htmlFor="pw-new">
                      새 비밀번호 / PIN (4자 이상)
                    </label>
                    <input
                      id="pw-new"
                      type="password"
                      className="sel-input auth-input"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                      disabled={pwSubmitting}
                    />
                  </div>
                  <div className="auth-field">
                    <label className="label" htmlFor="pw-confirm">
                      새 비밀번호 확인
                    </label>
                    <input
                      id="pw-confirm"
                      type="password"
                      className="sel-input auth-input"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      disabled={pwSubmitting}
                    />
                  </div>
                  {pwError && (
                    <div className="auth-err" role="alert">
                      {pwError}
                    </div>
                  )}
                  <button type="submit" className="next vsubmit" disabled={pwSubmitting}>
                    {pwSubmitting ? '변경 중...' : '비밀번호 저장'}
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : tab === 'usage' && isAdmin ? (
          <div className="modal-body"><UsageStats /></div>
        ) : (
          <div className="modal-body">
            <ScreenHelp topic="admin" />
            {adminError && <div className="auth-err" role="alert">{adminError}</div>}
            {[
              { title: '내 정보', users: adminUsers.filter((user) => user.id === auth.user?.id) },
              { title: '다른 사용자', users: adminUsers.filter((user) => user.id !== auth.user?.id) },
            ].filter(({ title, users }) => title === '내 정보' || users.length > 0).map(({ title, users }) => (
              <section key={title} className="sheet-section" aria-label={title}>
                <div className="trash-head">
                  <span className="label">{title}</span>
                  {title === '내 정보' && (
                    <button
                      type="button"
                      className="mitem-btn"
                      disabled={adminLoading}
                      onClick={() => void loadAdminData()}
                    >
                      <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
                      {adminLoading ? '불러오는 중…' : '새로고침'}
                    </button>
                  )}
                </div>
                <div className="mlist">
                  {users.map((u) => {
                    const isSelf = u.id === auth.user?.id
                    const isResetting = resetTargetId === u.id
                    const isBusy = busyUserId === u.id
                    return (
                      <div key={u.id} className="mitem admin-user-item">
                        <div className="admin-user-top">
                          <div className="mitem-main">
                            <div className="mitem-phrase">
                              <strong>{u.displayName}</strong>
                              <span className="mitem-s">@{u.username}</span>
                              <span className="gbadge">{u.role === 'admin' ? '관리자' : '멤버'}</span>
                              {u.disabled && <span className="sdot due">비활성</span>}
                            </div>
                            <div className="mitem-mean num">
                              최근 로그인 {formatTimestamp(u.lastLoginAt)} · 동기화 {formatTimestamp(u.syncedAt)}
                            </div>
                          </div>
                          {!isSelf && (
                            <div className="mitem-actions">
                              <button
                                type="button"
                                className="mitem-btn"
                                disabled={isBusy}
                                onClick={() => {
                                  setResetTargetId(isResetting ? null : u.id)
                                  setResetPasswordVal('')
                                }}
                              >
                                {isResetting ? '취소' : '비번 초기화'}
                              </button>
                              <button
                                type="button"
                                className={`mitem-btn ${u.disabled ? 'primary' : 'danger'}`}
                                disabled={isBusy}
                                onClick={() => void handleToggleDisabled(u)}
                              >
                                {u.disabled ? '활성화' : '비활성화'}
                              </button>
                            </div>
                          )}
                        </div>

                        {isResetting && (
                          <div className="admin-reset-row">
                            <input
                              type="password"
                              className="sel-input auth-input"
                              value={resetPasswordVal}
                              onChange={(e) => setResetPasswordVal(e.target.value)}
                              placeholder="새 비밀번호 (4자 이상)"
                              aria-label={`${u.displayName} 새 비밀번호 입력`}
                              disabled={isBusy}
                            />
                            <button
                              type="button"
                              className="mitem-btn primary"
                              disabled={isBusy || resetPasswordVal.length < 4}
                              onClick={() => void handleAdminResetPassword(u)}
                            >
                              {isBusy ? '저장 중...' : '저장'}
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default AccountSheet
