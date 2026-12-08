import {
  DUMMY_PASSWORD_HASH,
  generateInviteCode,
  generateSessionToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from './crypto.ts'
import {
  ensureSchema,
  getOrInitInviteCode,
  getOrInitSessionSecret,
  setInviteCode,
} from './db.ts'
import {
  ApiError,
  jsonResponse,
  parseJsonBody,
  type AdminUserSummary,
  type AuthUser,
  type D1Database,
  type Env,
  type UserRole,
} from './types.ts'

export const SESSION_COOKIE_NAME = 'readon_session'
export const SESSION_TTL_SECONDS = 2_592_000 // 30 days
export const QR_LOGIN_TTL_SECONDS = 180 // 3 minutes
export const MAX_LOGIN_FAILURES = 10
export const LOGIN_WINDOW_MS = 15 * 60 * 1000 // 15 minutes

const USERNAME_RE = /^[a-z0-9가-힣_-]{2,20}$/
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/
const CUSTOM_INVITE_RE = /^[A-Z0-9_-]{4,32}$/
const SESSION_TOKEN_RE = /^[0-9a-f]{64}$/i

interface UserRow {
  id: string
  username: string
  display_name: string
  password_hash: string
  role: UserRole
  disabled: number
  created_at: string
  updated_at: string
  last_login_at: string | null
}

interface SessionUserRow {
  token_hash: string
  expires_at: string
  id: string
  username: string
  display_name: string
  role: UserRole
  disabled: number
  created_at: string
}

interface AdminUserRow {
  id: string
  username: string
  display_name: string
  role: UserRole
  disabled: number
  created_at: string
  last_login_at: string | null
  synced_at: string | null
}

function toAuthUser(row: {
  id: string
  username: string
  display_name: string
  role: UserRole
  created_at: string
}): AuthUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    createdAt: row.created_at,
  }
}

function toAdminUserSummary(row: AdminUserRow): AdminUserSummary {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    createdAt: row.created_at,
    disabled: row.disabled === 1,
    lastLoginAt: row.last_login_at ?? null,
    syncedAt: row.synced_at ?? null,
  }
}

function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new ApiError(
      400,
      'INVALID_USERNAME',
      '아이디는 2~20자의 영문, 한글, 숫자, _, -만 사용할 수 있습니다.',
    )
  }
  const normalized = raw.trim().normalize('NFC').toLowerCase()
  if (!USERNAME_RE.test(normalized)) {
    throw new ApiError(
      400,
      'INVALID_USERNAME',
      '아이디는 2~20자의 영문, 한글, 숫자, _, -만 사용할 수 있습니다.',
    )
  }
  return normalized
}

function normalizeDisplayName(rawDisplayName: unknown, fallback?: string): string {
  if (typeof rawDisplayName !== 'string') {
    throw new ApiError(400, 'INVALID_DISPLAY_NAME', '닉네임은 1~40자로 입력해 주세요.')
  }
  const trimmed = rawDisplayName.trim().normalize('NFC')
  if (!trimmed && fallback !== undefined) return fallback.trim().normalize('NFC')
  if (!trimmed || trimmed.length > 40 || CONTROL_CHARS_RE.test(trimmed)) {
    throw new ApiError(
      400,
      'INVALID_DISPLAY_NAME',
      '닉네임은 제어 문자를 제외한 1~40자로 입력해 주세요.',
    )
  }
  return trimmed
}

function validatePassword(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length < 4 || raw.length > 128) {
    throw new ApiError(
      400,
      'INVALID_PASSWORD',
      '비밀번호는 4자 이상 128자 이하로 입력해주세요.',
    )
  }
  return raw
}

function normalizeCustomInviteCode(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new ApiError(
      400,
      'INVALID_INVITE_CODE',
      '초대 코드는 4~32자의 영문, 숫자, _, -만 사용할 수 있습니다.',
    )
  }
  const normalized = raw.trim().toUpperCase()
  if (!CUSTOM_INVITE_RE.test(normalized)) {
    throw new ApiError(
      400,
      'INVALID_INVITE_CODE',
      '초대 코드는 4~32자의 영문, 숫자, _, -만 사용할 수 있습니다.',
    )
  }
  return normalized
}

function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.includes('UNIQUE') || msg.includes('SQLITE_CONSTRAINT')
}

export function isSecureRequest(request: Request): boolean {
  try {
    if (new URL(request.url).protocol === 'https:') {
      return true
    }
  } catch {
    // Fall through to forwarded header inspection
  }
  const forwardedProto = request.headers.get('x-forwarded-proto')
  if (forwardedProto) {
    const first = forwardedProto.split(',')[0]?.trim().toLowerCase()
    if (first === 'https') return true
  }
  return false
}

export function buildSessionCookie(token: string, secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ]
  if (secure) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

export function buildClearSessionCookie(secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ]
  if (secure) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

export function extractSessionToken(request: Request): string | null {
  const cookieHeader = request.headers.get('cookie')
  if (!cookieHeader) return null

  const pairs = cookieHeader.split(';')
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=')
    if (eqIndex <= 0) continue
    const name = pair.slice(0, eqIndex).trim()
    if (name !== SESSION_COOKIE_NAME) continue
    const value = pair.slice(eqIndex + 1).trim()
    if (SESSION_TOKEN_RE.test(value)) {
      return value.toLowerCase()
    }
    return null
  }
  return null
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp.slice(0, 64)

  const xff = request.headers.get('x-forwarded-for')
  if (xff) {
    const first = xff.split(',')[0]?.trim()
    if (first) return first.slice(0, 64)
  }

  return '127.0.0.1'
}

async function createSession(
  db: D1Database,
  userId: string,
  now: Date,
): Promise<{ token: string; tokenHash: string; expiresAt: string }> {
  const token = generateSessionToken()
  const tokenHash = await sha256Hex(token)
  const nowIso = now.toISOString()
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString()

  await db
    .prepare(
      `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(tokenHash, userId, nowIso, expiresAt, nowIso)
    .run()

  return { token, tokenHash, expiresAt }
}

export async function authenticateRequest(
  request: Request,
  env: Env,
): Promise<{ user: AuthUser; tokenHash: string }> {
  const token = extractSessionToken(request)
  if (!token) {
    throw new ApiError(401, 'UNAUTHORIZED', '로그인이 필요합니다.')
  }

  const tokenHash = await sha256Hex(token)
  const row = await env.DB.prepare(
    `SELECT s.token_hash, s.expires_at,
            u.id, u.username, u.display_name, u.role, u.disabled, u.created_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
  )
    .bind(tokenHash)
    .first<SessionUserRow>()

  if (!row) {
    throw new ApiError(401, 'UNAUTHORIZED', '세션이 유효하지 않습니다.')
  }

  const expiresMs = Date.parse(row.expires_at)
  if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
      .bind(tokenHash)
      .run()
    throw new ApiError(401, 'UNAUTHORIZED', '세션이 만료되었습니다.', {
      'Set-Cookie': buildClearSessionCookie(isSecureRequest(request)),
    })
  }

  if (row.disabled === 1) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
      .bind(tokenHash)
      .run()
    throw new ApiError(
      403,
      'ACCOUNT_DISABLED',
      '비활성화된 계정입니다. 관리자에게 문의하세요.',
      {
        'Set-Cookie': buildClearSessionCookie(isSecureRequest(request)),
      },
    )
  }

  return { user: toAuthUser(row), tokenHash }
}

export async function requireAdmin(
  request: Request,
  env: Env,
): Promise<{ user: AuthUser; tokenHash: string }> {
  const auth = await authenticateRequest(request, env)
  if (auth.user.role !== 'admin') {
    throw new ApiError(403, 'FORBIDDEN', '관리자 권한이 필요합니다.')
  }
  return auth
}

export async function handleHealth(env: Env): Promise<Response> {
  await ensureSchema(env.DB)
  await getOrInitSessionSecret(env.DB, env)
  const row = await env.DB.prepare(
    "SELECT EXISTS(SELECT 1 FROM users WHERE role = 'admin') AS has_admin",
  ).first<{ has_admin: number }>()
  return jsonResponse({
    ok: true,
    db: 'ok',
    hasAdmin: Boolean(row?.has_admin),
  })
}

export async function handleRegister(request: Request, env: Env): Promise<Response> {
  const body = await parseJsonBody<{
    username?: unknown
    displayName?: unknown
    password?: unknown
  }>(request)

  const username = normalizeUsername(body.username)
  const displayName = normalizeDisplayName(body.displayName ?? '', String(body.username))
  const password = validatePassword(body.password)

  const countRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM users').first<{
    cnt: number
  }>()
  const userCount = countRow?.cnt ?? 0

  const existingUser = await env.DB.prepare(
    'SELECT 1 AS found FROM users WHERE username = ? LIMIT 1',
  )
    .bind(username)
    .first<{ found: number }>()

  if (existingUser) {
    throw new ApiError(409, 'USERNAME_TAKEN', '이미 사용 중인 아이디입니다.')
  }

  const passwordHash = await hashPassword(password)
  const userId = crypto.randomUUID()
  const now = new Date()
  const nowIso = now.toISOString()
  const secure = isSecureRequest(request)

  if (userCount === 0) {
    let bootstrapRes
    try {
      bootstrapRes = await env.DB.prepare(
        `INSERT INTO users (id, username, display_name, password_hash, role, disabled, created_at, updated_at, last_login_at)
         SELECT ?, ?, ?, ?, 'admin', 0, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM users)`,
      )
        .bind(userId, username, displayName, passwordHash, nowIso, nowIso, nowIso)
        .run()
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ApiError(409, 'USERNAME_TAKEN', '이미 사용 중인 아이디입니다.')
      }
      throw err
    }

    if ((bootstrapRes.meta?.changes ?? 0) === 1) {
      const activeInviteCode = await getOrInitInviteCode(env.DB, env)
      const { token } = await createSession(env.DB, userId, now)
      const user: AuthUser = {
        id: userId,
        username,
        displayName,
        role: 'admin',
        createdAt: nowIso,
      }
      return jsonResponse(
        { user, inviteCode: activeInviteCode },
        201,
        { 'Set-Cookie': buildSessionCookie(token, secure) },
      )
    }

  }

  try {
    await env.DB.prepare(
      `INSERT INTO users (id, username, display_name, password_hash, role, disabled, created_at, updated_at, last_login_at)
       VALUES (?, ?, ?, ?, 'member', 0, ?, ?, ?)`,
    )
      .bind(userId, username, displayName, passwordHash, nowIso, nowIso, nowIso)
      .run()
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new ApiError(409, 'USERNAME_TAKEN', '이미 사용 중인 아이디입니다.')
    }
    throw err
  }

  const { token } = await createSession(env.DB, userId, now)
  const user: AuthUser = {
    id: userId,
    username,
    displayName,
    role: 'member',
    createdAt: nowIso,
  }
  return jsonResponse(
    { user },
    201,
    { 'Set-Cookie': buildSessionCookie(token, secure) },
  )
}

export async function handleLogin(request: Request, env: Env): Promise<Response> {
  const body = await parseJsonBody<{ username?: unknown; password?: unknown }>(request)

  if (
    typeof body.username !== 'string' ||
    body.username.trim().length === 0 ||
    typeof body.password !== 'string' ||
    body.password.length === 0
  ) {
    throw new ApiError(400, 'INVALID_REQUEST', '아이디와 비밀번호를 모두 입력해주세요.')
  }

  if (body.password.length > 128) {
    throw new ApiError(400, 'INVALID_PASSWORD', '비밀번호 길이가 허용 범위를 초과했습니다.')
  }

  const username = body.username.trim().normalize('NFC').toLowerCase()
  const password = body.password
  const ip = getClientIp(request)
  const nowMs = Date.now()
  const windowStart = nowMs - LOGIN_WINDOW_MS

  const rateRow = await env.DB.prepare(
    `SELECT COUNT(*) AS cnt, MIN(attempted_at) AS oldest
     FROM login_attempts
     WHERE ip = ? AND username = ? AND attempted_at > ?`,
  )
    .bind(ip, username, windowStart)
    .first<{ cnt: number; oldest: number | null }>()

  if ((rateRow?.cnt ?? 0) >= MAX_LOGIN_FAILURES) {
    const oldest = rateRow?.oldest ?? nowMs
    const retryAfter = Math.max(1, Math.ceil((oldest + LOGIN_WINDOW_MS - nowMs) / 1000))
    throw new ApiError(
      429,
      'RATE_LIMITED',
      '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해주세요.',
      { 'Retry-After': String(retryAfter) },
    )
  }

  const user = await env.DB.prepare(
    `SELECT id, username, display_name, password_hash, role, disabled, created_at, updated_at, last_login_at
     FROM users
     WHERE username = ?`,
  )
    .bind(username)
    .first<UserRow>()

  if (!user) {
    // Timing parity: run PBKDF2 even when user does not exist
    await verifyPassword(password, DUMMY_PASSWORD_HASH)
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO login_attempts (ip, username, attempted_at) VALUES (?, ?, ?)',
      ).bind(ip, username, nowMs),
      env.DB.prepare('DELETE FROM login_attempts WHERE attempted_at <= ?').bind(windowStart),
    ])
    throw new ApiError(
      401,
      'INVALID_CREDENTIALS',
      '아이디 또는 비밀번호가 올바르지 않습니다.',
    )
  }

  const passwordValid = await verifyPassword(password, user.password_hash)
  if (!passwordValid) {
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO login_attempts (ip, username, attempted_at) VALUES (?, ?, ?)',
      ).bind(ip, username, nowMs),
      env.DB.prepare('DELETE FROM login_attempts WHERE attempted_at <= ?').bind(windowStart),
    ])
    throw new ApiError(
      401,
      'INVALID_CREDENTIALS',
      '아이디 또는 비밀번호가 올바르지 않습니다.',
    )
  }

  if (user.disabled === 1) {
    throw new ApiError(
      403,
      'ACCOUNT_DISABLED',
      '비활성화된 계정입니다. 관리자에게 문의하세요.',
    )
  }

  const now = new Date(nowMs)
  const nowIso = now.toISOString()
  const token = generateSessionToken()
  const tokenHash = await sha256Hex(token)
  const expiresAt = new Date(nowMs + SESSION_TTL_SECONDS * 1000).toISOString()

  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_attempts WHERE ip = ? AND username = ?').bind(
      ip,
      username,
    ),
    env.DB.prepare('DELETE FROM login_attempts WHERE attempted_at <= ?').bind(windowStart),
    env.DB.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').bind(
      nowIso,
      nowIso,
      user.id,
    ),
    env.DB.prepare(
      `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).bind(tokenHash, user.id, nowIso, expiresAt, nowIso),
  ])

  return jsonResponse(
    { user: toAuthUser(user) },
    200,
    { 'Set-Cookie': buildSessionCookie(token, isSecureRequest(request)) },
  )
}

export async function handleLogout(request: Request, env: Env): Promise<Response> {
  const token = extractSessionToken(request)
  if (token) {
    const tokenHash = await sha256Hex(token)
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
      .bind(tokenHash)
      .run()
  }

  return jsonResponse(
    { ok: true },
    200,
    { 'Set-Cookie': buildClearSessionCookie(isSecureRequest(request)) },
  )
}

export async function handleMe(request: Request, env: Env): Promise<Response> {
  const { user } = await authenticateRequest(request, env)
  return jsonResponse({ user })
}

export async function handleUpdateProfile(request: Request, env: Env): Promise<Response> {
  const { user } = await authenticateRequest(request, env)
  const body = await parseJsonBody<{ displayName?: unknown; expectedUserId?: unknown }>(request)
  if (body.expectedUserId !== user.id) {
    throw new ApiError(409, 'ACCOUNT_CHANGED', '로그인한 계정이 바뀌었어요. 새로고침한 뒤 다시 시도해 주세요.')
  }
  const displayName = normalizeDisplayName(body.displayName)
  const updated = await env.DB.prepare(
    `UPDATE users SET display_name = ?, updated_at = ?
     WHERE id = ? AND disabled = 0
     RETURNING id, username, display_name, role, created_at`,
  )
    .bind(displayName, new Date().toISOString(), user.id)
    .first<Pick<UserRow, 'id' | 'username' | 'display_name' | 'role' | 'created_at'>>()

  if (!updated) {
    throw new ApiError(403, 'ACCOUNT_DISABLED', '계정을 사용할 수 없습니다.')
  }
  return jsonResponse({ user: toAuthUser(updated) })
}

export async function handleChangePassword(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user, tokenHash } = await authenticateRequest(request, env)
  const body = await parseJsonBody<{
    currentPassword?: unknown
    newPassword?: unknown
  }>(request)

  if (
    typeof body.currentPassword !== 'string' ||
    body.currentPassword.length === 0 ||
    body.currentPassword.length > 128
  ) {
    throw new ApiError(400, 'INVALID_REQUEST', '현재 비밀번호를 입력해주세요.')
  }
  const newPassword = validatePassword(body.newPassword)

  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ password_hash: string }>()

  if (!row || !(await verifyPassword(body.currentPassword, row.password_hash))) {
    throw new ApiError(401, 'INVALID_PASSWORD', '현재 비밀번호가 일치하지 않습니다.')
  }

  const nextHash = await hashPassword(newPassword)
  const nowIso = new Date().toISOString()

  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(
      nextHash,
      nowIso,
      user.id,
    ),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(
      user.id,
      tokenHash,
    ),
    env.DB.prepare('DELETE FROM qr_login_tokens WHERE user_id = ?').bind(user.id),
  ])

  return jsonResponse({ ok: true })
}

export async function handleCreateQrLoginToken(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await authenticateRequest(request, env)
  const token = generateSessionToken()
  const tokenHash = await sha256Hex(token)
  const now = new Date()
  const nowIso = now.toISOString()
  const expiresAt = new Date(now.getTime() + QR_LOGIN_TTL_SECONDS * 1000).toISOString()

  await env.DB.batch([
    env.DB.prepare('DELETE FROM qr_login_tokens WHERE expires_at <= ?').bind(nowIso),
    env.DB.prepare('DELETE FROM qr_login_tokens WHERE user_id = ?').bind(user.id),
    env.DB.prepare(
      `INSERT INTO qr_login_tokens (token_hash, user_id, created_at, expires_at)
       VALUES (?, ?, ?, ?)`,
    ).bind(tokenHash, user.id, nowIso, expiresAt),
  ])

  return jsonResponse({
    token,
    expiresAt,
    expiresInSeconds: QR_LOGIN_TTL_SECONDS,
  })
}

export async function handleRedeemQrLoginToken(
  request: Request,
  env: Env,
): Promise<Response> {
  const body = await parseJsonBody<{ token?: unknown }>(request)
  if (typeof body.token !== 'string') {
    throw new ApiError(400, 'INVALID_QR_TOKEN', 'QR 로그인 코드가 올바르지 않습니다.')
  }
  const normalizedToken = body.token.trim().toLowerCase()
  if (!SESSION_TOKEN_RE.test(normalizedToken)) {
    throw new ApiError(400, 'INVALID_QR_TOKEN', 'QR 로그인 코드가 올바르지 않습니다.')
  }

  const tokenHash = await sha256Hex(normalizedToken)
  const row = await env.DB.prepare(
    `SELECT t.token_hash, t.expires_at,
            u.id, u.username, u.display_name, u.role, u.disabled, u.created_at
     FROM qr_login_tokens t
     JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = ?`,
  )
    .bind(tokenHash)
    .first<SessionUserRow>()

  if (!row) {
    throw new ApiError(
      401,
      'INVALID_QR_TOKEN',
      'QR 로그인 코드가 만료되었거나 이미 사용되었습니다. 기존 기기에서 새 QR 코드를 만들어 주세요.',
    )
  }

  const deleteResult = await env.DB.prepare('DELETE FROM qr_login_tokens WHERE token_hash = ?')
    .bind(tokenHash)
    .run()

  if (deleteResult.meta?.changes !== 1) {
    throw new ApiError(
      401,
      'INVALID_QR_TOKEN',
      'QR 로그인 코드가 만료되었거나 이미 사용되었습니다. 기존 기기에서 새 QR 코드를 만들어 주세요.',
    )
  }

  const now = new Date()
  const expiresMs = Date.parse(row.expires_at)
  if (Number.isNaN(expiresMs) || expiresMs <= now.getTime()) {
    throw new ApiError(
      401,
      'QR_TOKEN_EXPIRED',
      'QR 로그인 코드가 만료되었습니다. 기존 기기에서 새 QR 코드를 만들어 주세요.',
    )
  }

  if (row.disabled === 1) {
    throw new ApiError(
      403,
      'ACCOUNT_DISABLED',
      '비활성화된 계정입니다. 관리자에게 문의하세요.',
    )
  }

  const session = await createSession(env.DB, row.id, now)
  await env.DB.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?')
    .bind(now.toISOString(), now.toISOString(), row.id)
    .run()

  return jsonResponse(
    { user: toAuthUser(row) },
    200,
    {
      'Set-Cookie': buildSessionCookie(session.token, isSecureRequest(request)),
    },
  )
}

export async function handleAdminListUsers(
  request: Request,
  env: Env,
): Promise<Response> {
  await requireAdmin(request, env)

  const res = await env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.role, u.disabled,
            u.created_at, u.last_login_at, us.updated_at AS synced_at
     FROM users u
     LEFT JOIN user_state us ON us.user_id = u.id
     ORDER BY u.created_at ASC`,
  ).all<AdminUserRow>()

  const users = (res.results ?? []).map(toAdminUserSummary)
  const inviteCode = await getOrInitInviteCode(env.DB, env)
  return jsonResponse({ users, inviteCode })
}

export async function handleAdminRotateInviteCode(
  request: Request,
  env: Env,
): Promise<Response> {
  await requireAdmin(request, env)
  const body = await parseJsonBody<{ customCode?: unknown }>(request, {
    allowEmpty: true,
  })

  const nextCode =
    body.customCode !== undefined && body.customCode !== null && body.customCode !== ''
      ? normalizeCustomInviteCode(body.customCode)
      : generateInviteCode()

  const stored = await setInviteCode(env.DB, nextCode)
  return jsonResponse({ inviteCode: stored })
}

export async function handleAdminResetPassword(
  request: Request,
  env: Env,
): Promise<Response> {
  await requireAdmin(request, env)
  const body = await parseJsonBody<{ userId?: unknown; newPassword?: unknown }>(request)

  if (typeof body.userId !== 'string' || body.userId.trim().length === 0) {
    throw new ApiError(400, 'INVALID_REQUEST', '대상 사용자 ID를 입력해주세요.')
  }
  const targetId = body.userId.trim()
  const newPassword = validatePassword(body.newPassword)

  const target = await env.DB.prepare('SELECT id FROM users WHERE id = ?')
    .bind(targetId)
    .first<{ id: string }>()

  if (!target) {
    throw new ApiError(404, 'USER_NOT_FOUND', '대상 사용자를 찾을 수 없습니다.')
  }

  const nextHash = await hashPassword(newPassword)
  const nowIso = new Date().toISOString()

  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(
      nextHash,
      nowIso,
      targetId,
    ),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(targetId),
    env.DB.prepare('DELETE FROM qr_login_tokens WHERE user_id = ?').bind(targetId),
  ])

  return jsonResponse({ ok: true })
}

export async function handleAdminUpdateUser(
  request: Request,
  env: Env,
  rawId: string,
): Promise<Response> {
  const { user: admin } = await requireAdmin(request, env)

  let targetId: string
  try {
    targetId = decodeURIComponent(rawId).trim()
  } catch {
    throw new ApiError(400, 'INVALID_USER_ID', '올바르지 않은 사용자 ID입니다.')
  }
  if (!targetId) {
    throw new ApiError(400, 'INVALID_USER_ID', '올바르지 않은 사용자 ID입니다.')
  }

  const body = await parseJsonBody<{ disabled?: unknown }>(request)
  if (typeof body.disabled !== 'boolean') {
    throw new ApiError(400, 'INVALID_REQUEST', 'disabled 필드는 불리언이어야 합니다.')
  }

  if (targetId === admin.id && body.disabled) {
    throw new ApiError(
      400,
      'CANNOT_DISABLE_SELF',
      '현재 로그인된 관리자 계정은 비활성화할 수 없습니다.',
    )
  }

  const target = await env.DB.prepare('SELECT id FROM users WHERE id = ?')
    .bind(targetId)
    .first<{ id: string }>()

  if (!target) {
    throw new ApiError(404, 'USER_NOT_FOUND', '대상 사용자를 찾을 수 없습니다.')
  }

  const nowIso = new Date().toISOString()
  const statements = [
    env.DB.prepare('UPDATE users SET disabled = ?, updated_at = ? WHERE id = ?').bind(
      body.disabled ? 1 : 0,
      nowIso,
      targetId,
    ),
  ]
  if (body.disabled) {
    statements.push(
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(targetId),
      env.DB.prepare('DELETE FROM qr_login_tokens WHERE user_id = ?').bind(targetId),
    )
  }
  await env.DB.batch(statements)

  const updated = await env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.role, u.disabled,
            u.created_at, u.last_login_at, us.updated_at AS synced_at
     FROM users u
     LEFT JOIN user_state us ON us.user_id = u.id
     WHERE u.id = ?`,
  )
    .bind(targetId)
    .first<AdminUserRow>()

  if (!updated) {
    throw new ApiError(404, 'USER_NOT_FOUND', '대상 사용자를 찾을 수 없습니다.')
  }

  return jsonResponse({ user: toAdminUserSummary(updated) })
}
