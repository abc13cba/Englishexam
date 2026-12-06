import { requireAdmin } from './auth.ts'
import { ApiError, jsonResponse, parseJsonBody, type Env } from './types.ts'

const USAGE_EVENTS = new Set(['home_view', 'review_start', 'theme_switch', 'meaning_use'])
const THEMES = new Set(['light', 'dark'])
const VARIANTS = new Set(['solid', 'outline'])

export async function handleRecordUsage(request: Request, env: Env): Promise<Response> {
  const origin = request.headers.get('Origin')
  if (origin !== new URL(request.url).origin) {
    throw new ApiError(403, 'FORBIDDEN', '허용되지 않은 이용 통계 요청입니다.')
  }
  const body = await parseJsonBody<{ event?: unknown; theme?: unknown; variant?: unknown }>(request)
  const { event, theme, variant } = body
  if (typeof event !== 'string' || !USAGE_EVENTS.has(event)
    || typeof theme !== 'string' || !THEMES.has(theme)
    || typeof variant !== 'string' || !VARIANTS.has(variant)) {
    throw new ApiError(400, 'INVALID_USAGE', '알 수 없는 이용 통계 항목입니다.')
  }
  const day = new Date().toISOString().slice(0, 10)
  await env.DB.prepare(`
    INSERT INTO usage_counts (day, event, theme, variant, total)
    VALUES (?, ?, ?, ?, 1)
    ON CONFLICT(day, event, theme, variant) DO UPDATE SET total = total + 1
  `).bind(day, event, theme, variant).run()
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}

export async function handleListUsage(request: Request, env: Env): Promise<Response> {
  await requireAdmin(request, env)
  const start = new Date(Date.now() - 13 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const result = await env.DB.prepare(`
    SELECT event, theme, variant, SUM(total) AS total
    FROM usage_counts WHERE day >= ? GROUP BY event, theme, variant
  `).bind(start).all()
  return jsonResponse({ rows: result.results ?? [] })
}
