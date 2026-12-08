import {
  handleAdminListUsers,
  handleAdminResetPassword,
  handleAdminRotateInviteCode,
  handleAdminUpdateUser,
  handleChangePassword,
  handleCreateQrLoginToken,
  handleHealth,
  handleLogin,
  handleLogout,
  handleMe,
  handleRedeemQrLoginToken,
  handleRegister,
  handleUpdateProfile,
} from './auth.ts'
import { ensureSchema } from './db.ts'
import { handlePassageAssistant } from './passageAssistant.ts'
import { handleGetSync, handlePutSync } from './sync.ts'
import { handleListUsage, handleRecordUsage } from './usage.ts'
import { ApiError, jsonError, jsonResponse, type Env, type ExportedHandler } from './types.ts'

const ADMIN_USER_RE = /^\/api\/admin\/users\/([^/]+)$/

function methodNotAllowed(allowed: string[]): Response {
  return jsonError(
    405,
    'METHOD_NOT_ALLOWED',
    '허용되지 않은 HTTP 메서드입니다.',
    { Allow: allowed.join(', ') },
  )
}

async function routeApi(
  request: Request,
  pathname: string,
  env: Env,
): Promise<Response> {
  const method = request.method.toUpperCase()

  switch (pathname) {
    case '/api/health':
      return method === 'GET' ? handleHealth(env) : methodNotAllowed(['GET'])

    case '/api/auth/register':
      return method === 'POST'
        ? handleRegister(request, env)
        : methodNotAllowed(['POST'])

    case '/api/auth/login':
      return method === 'POST'
        ? handleLogin(request, env)
        : methodNotAllowed(['POST'])

    case '/api/auth/logout':
      return method === 'POST'
        ? handleLogout(request, env)
        : methodNotAllowed(['POST'])

    case '/api/auth/me':
      return method === 'GET' ? handleMe(request, env) : methodNotAllowed(['GET'])

    case '/api/auth/profile':
      return method === 'PATCH'
        ? handleUpdateProfile(request, env)
        : methodNotAllowed(['PATCH'])

    case '/api/auth/change-password':
      return method === 'POST'
        ? handleChangePassword(request, env)
        : methodNotAllowed(['POST'])

    case '/api/auth/qr-token':
      return method === 'POST'
        ? handleCreateQrLoginToken(request, env)
        : methodNotAllowed(['POST'])

    case '/api/auth/qr-redeem':
      return method === 'POST'
        ? handleRedeemQrLoginToken(request, env)
        : methodNotAllowed(['POST'])

    case '/api/admin/users':
      return method === 'GET'
        ? handleAdminListUsers(request, env)
        : methodNotAllowed(['GET'])

    case '/api/admin/invite-code':
      return method === 'POST'
        ? handleAdminRotateInviteCode(request, env)
        : methodNotAllowed(['POST'])

    case '/api/admin/reset-password':
      return method === 'POST'
        ? handleAdminResetPassword(request, env)
        : methodNotAllowed(['POST'])

    case '/api/passage-assistant':
      if (method === 'GET') return jsonResponse({ enabled: Boolean(env.OPENAI_API_KEY?.trim()) })
      if (method === 'POST') return handlePassageAssistant(request, env)
      return methodNotAllowed(['GET', 'POST'])

    case '/api/usage':
      return method === 'POST' ? handleRecordUsage(request, env) : methodNotAllowed(['POST'])

    case '/api/admin/usage':
      return method === 'GET' ? handleListUsage(request, env) : methodNotAllowed(['GET'])

    case '/api/sync':
      if (method === 'GET') return handleGetSync(request, env)
      if (method === 'PUT') return handlePutSync(request, env)
      return methodNotAllowed(['GET', 'PUT'])

    default: {
      const adminUserMatch = pathname.match(ADMIN_USER_RE)
      if (adminUserMatch) {
        if (method === 'PATCH') {
          return handleAdminUpdateUser(request, env, adminUserMatch[1])
        }
        return methodNotAllowed(['PATCH'])
      }

      return jsonError(404, 'NOT_FOUND', '요청한 API 경로를 찾을 수 없습니다.')
    }
  }
}

const worker: ExportedHandler<Env> = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const { pathname } = url

    // Non-/api/* traffic falls back to Cloudflare Static Assets SPA binding
    if (pathname !== '/api' && !pathname.startsWith('/api/')) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request)
      }
      return new Response('Not Found', { status: 404 })
    }

    try {
      await ensureSchema(env.DB)
      return await routeApi(request, pathname, env)
    } catch (err) {
      if (err instanceof ApiError) {
        return jsonError(err.status, err.code, err.message, err.headers)
      }
      console.error('[worker] unhandled API error:', err)
      return jsonError(500, 'INTERNAL_ERROR', '서버 내부 오류가 발생했습니다.')
    }
  },
}

export default worker
