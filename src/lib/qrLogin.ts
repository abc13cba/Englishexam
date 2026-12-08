export const QR_LOGIN_HASH_PREFIX = '#qr-login='
export const QR_LOGIN_QUERY_PARAM = 'qr_login'
export const QR_LOGIN_TOKEN_RE = /^[0-9a-f]{64}$/i

export function buildQrLoginUrl(token: string, origin?: string): string {
  const baseOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : '')
  const normalizedBase = baseOrigin.replace(/\/+$/, '')
  return `${normalizedBase}/${QR_LOGIN_HASH_PREFIX}${encodeURIComponent(token.trim())}`
}

export function parseQrLoginTokenFromLocation(loc: {
  hash: string
  search: string
}): { token: string; source: 'hash' | 'search' } | null {
  if (loc.hash.startsWith(QR_LOGIN_HASH_PREFIX)) {
    const raw = loc.hash.slice(QR_LOGIN_HASH_PREFIX.length)
    try {
      const decoded = decodeURIComponent(raw).trim()
      if (decoded.length > 0) {
        return { token: decoded, source: 'hash' }
      }
    } catch {
      return { token: raw.trim(), source: 'hash' }
    }
  }

  if (loc.search) {
    const params = new URLSearchParams(loc.search)
    const queryToken = params.get(QR_LOGIN_QUERY_PARAM)?.trim()
    if (queryToken) {
      return { token: queryToken, source: 'search' }
    }
  }

  return null
}

export function consumeQrLoginTokenFromWindow(): string | null {
  if (typeof window === 'undefined') return null
  const found = parseQrLoginTokenFromLocation(window.location)
  if (!found) return null

  try {
    const url = new URL(window.location.href)
    if (found.source === 'hash') {
      url.hash = ''
    } else {
      url.searchParams.delete(QR_LOGIN_QUERY_PARAM)
    }
    const clean = `${url.pathname}${url.search}${url.hash}`
    window.history.replaceState(null, '', clean || '/')
  } catch {
    // Best-effort URL cleanup
  }

  return found.token
}
