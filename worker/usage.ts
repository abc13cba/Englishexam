import { authenticateRequest, requireAdmin } from './auth.ts'
import { ApiError, jsonResponse, parseJsonBody, type Env } from './types.ts'

const USAGE_EVENTS = new Set(['home_view', 'review_start', 'theme_switch', 'meaning_use'])
const THEMES = new Set(['light', 'dark'])
const VARIANTS = new Set(['solid', 'outline'])

async function isAdminSession(request: Request, env: Env): Promise<boolean> {
  if (!request.headers.get('cookie')) return false
  try {
    const { user } = await authenticateRequest(request, env)
    return user.role === 'admin'
  } catch {
    return false
  }
}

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
  const admin = await isAdminSession(request, env)
  const statements = [
    env.DB.prepare(`
      INSERT INTO usage_counts (day, event, theme, variant, total)
      VALUES (?, ?, ?, ?, 1)
      ON CONFLICT(day, event, theme, variant) DO UPDATE SET total = total + 1
    `).bind(day, event, theme, variant),
  ]
  if (admin) {
    statements.push(
      env.DB.prepare(`
        INSERT INTO usage_counts_admin (day, event, theme, variant, total)
        VALUES (?, ?, ?, ?, 1)
        ON CONFLICT(day, event, theme, variant) DO UPDATE SET total = total + 1
      `).bind(day, event, theme, variant),
    )
  }
  await env.DB.batch(statements)
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}

export async function handleListUsage(request: Request, env: Env): Promise<Response> {
  await requireAdmin(request, env)
  const start = new Date(Date.now() - 13 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const [totalResult, adminResult] = await Promise.all([
    env.DB.prepare(`
      SELECT event, theme, variant, SUM(total) AS total
      FROM usage_counts WHERE day >= ? GROUP BY event, theme, variant
    `).bind(start).all<{ event: string; theme: string; variant: string; total: number }>(),
    env.DB.prepare(`
      SELECT event, theme, variant, SUM(total) AS total
      FROM usage_counts_admin WHERE day >= ? GROUP BY event, theme, variant
    `).bind(start).all<{ event: string; theme: string; variant: string; total: number }>(),
  ])
  const rows = totalResult.results ?? []
  const adminMap = new Map<string, number>()
  for (const r of adminResult.results ?? []) {
    adminMap.set(`${r.event}|${r.theme}|${r.variant}`, Number(r.total) || 0)
  }
  const nonAdminRows = rows
    .map((r) => {
      const adminTotal = adminMap.get(`${r.event}|${r.theme}|${r.variant}`) ?? 0
      return {
        ...r,
        total: Math.max(0, (Number(r.total) || 0) - adminTotal),
      }
    })
    .filter((r) => r.total > 0)
  return jsonResponse({ rows, nonAdminRows })
}
