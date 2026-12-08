import { generateInviteCode, generateRandomHex } from './crypto.ts'
import type { D1Database, Env } from './types.ts'

// Match the schema in migrations for both fresh and previously provisioned databases.
export const DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT
)`,
  `CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`,
  `CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS user_state (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  user_grade INTEGER NOT NULL DEFAULT 4 CHECK (user_grade BETWEEN 1 AND 5),
  tutorial_seen_version INTEGER NOT NULL DEFAULT 0,
  ui_prefs_json TEXT NOT NULL DEFAULT '{}',
  custom_focus_json TEXT NOT NULL DEFAULT '{"recall-meaning":{},"recall-cloze":{}}',
  trash_json TEXT NOT NULL DEFAULT '{"recall-meaning":{},"recall-cloze":{}}',
  daily_new_json TEXT NOT NULL DEFAULT '{"recall-meaning":{},"recall-cloze":{}}',
  daily_activity_json TEXT NOT NULL DEFAULT '{}',
  seen_title_ids_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS fsrs_states (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pipeline TEXT NOT NULL CHECK (pipeline IN ('recall-meaning', 'recall-cloze', 'title-en', 'title-ko', 'vocab-transform', 'arrange')),
  scope_id TEXT NOT NULL,
  cards_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, pipeline, scope_id)
)`,
  `CREATE INDEX IF NOT EXISTS idx_fsrs_states_user_id ON fsrs_states(user_id)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  username TEXT NOT NULL,
  attempted_at INTEGER NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS idx_login_attempts_lookup ON login_attempts(ip, username, attempted_at)`,
  `CREATE INDEX IF NOT EXISTS idx_login_attempts_attempted_at ON login_attempts(attempted_at)`,
  `CREATE TABLE IF NOT EXISTS review_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pipeline TEXT NOT NULL CHECK (pipeline IN ('recall-meaning', 'recall-cloze', 'title-en', 'title-ko', 'vocab-transform', 'arrange')),
  scope_id TEXT NOT NULL,
  card_id TEXT NOT NULL,
  rating TEXT NOT NULL,
  reviewed_at TEXT NOT NULL,
  meta_json TEXT
)`,
  `CREATE INDEX IF NOT EXISTS idx_review_logs_user_reviewed ON review_logs(user_id, reviewed_at)`,
  `CREATE TABLE IF NOT EXISTS usage_counts (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  theme TEXT NOT NULL,
  variant TEXT NOT NULL,
  total INTEGER NOT NULL CHECK(total >= 0),
  PRIMARY KEY (day, event, theme, variant)
)`,
  `CREATE TABLE IF NOT EXISTS passage_ai_usage (
  day TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total INTEGER NOT NULL CHECK(total > 0),
  PRIMARY KEY (day, user_id)
)`,
  `CREATE TABLE IF NOT EXISTS passage_ai_summaries (
  cache_key TEXT PRIMARY KEY NOT NULL,
  answer TEXT NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS qr_login_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS idx_qr_login_tokens_user_id ON qr_login_tokens(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_qr_login_tokens_expires_at ON qr_login_tokens(expires_at)`,
  `CREATE TABLE IF NOT EXISTS usage_counts_admin (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  theme TEXT NOT NULL,
  variant TEXT NOT NULL,
  total INTEGER NOT NULL CHECK(total >= 0),
  PRIMARY KEY (day, event, theme, variant)
)`,
]

const schemaInitPromises = new WeakMap<D1Database, Promise<void>>()

export function ensureSchema(db: D1Database): Promise<void> {
  let promise = schemaInitPromises.get(db)
  if (!promise) {
    promise = db
      .batch(DDL_STATEMENTS.map((sql) => db.prepare(sql)))
      .then(() => undefined)
      .catch((err) => {
        schemaInitPromises.delete(db)
        throw err
      })
    schemaInitPromises.set(db, promise)
  }
  return promise
}

export async function getOrInitInviteCode(db: D1Database, env: Env): Promise<string> {
  const existing = await db
    .prepare('SELECT value FROM app_config WHERE key = ?')
    .bind('invite_code')
    .first<{ value: string }>()

  if (existing && typeof existing.value === 'string' && existing.value.trim().length > 0) {
    return existing.value.trim()
  }

  const envCode = env.INVITE_CODE?.trim().toUpperCase()
  const candidate = envCode && envCode.length > 0 ? envCode : generateInviteCode()
  const nowIso = new Date().toISOString()

  await db
    .prepare('INSERT OR IGNORE INTO app_config (key, value, updated_at) VALUES (?, ?, ?)')
    .bind('invite_code', candidate, nowIso)
    .run()

  const seeded = await db
    .prepare('SELECT value FROM app_config WHERE key = ?')
    .bind('invite_code')
    .first<{ value: string }>()

  return seeded?.value?.trim() || candidate
}

export async function setInviteCode(db: D1Database, code: string): Promise<string> {
  const normalized = code.trim().toUpperCase()
  const nowIso = new Date().toISOString()

  await db
    .prepare(
      `INSERT INTO app_config (key, value, updated_at)
       VALUES ('invite_code', ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = excluded.updated_at`,
    )
    .bind(normalized, nowIso)
    .run()

  return normalized
}

export async function getOrInitSessionSecret(db: D1Database, env: Env): Promise<string> {
  const envSecret = env.SESSION_SECRET?.trim()
  if (envSecret && envSecret.length > 0) {
    return envSecret
  }

  const existing = await db
    .prepare('SELECT value FROM app_config WHERE key = ?')
    .bind('session_secret')
    .first<{ value: string }>()

  if (existing && typeof existing.value === 'string' && existing.value.length > 0) {
    return existing.value
  }

  const candidate = generateRandomHex(32)
  const nowIso = new Date().toISOString()

  await db
    .prepare('INSERT OR IGNORE INTO app_config (key, value, updated_at) VALUES (?, ?, ?)')
    .bind('session_secret', candidate, nowIso)
    .run()

  const seeded = await db
    .prepare('SELECT value FROM app_config WHERE key = ?')
    .bind('session_secret')
    .first<{ value: string }>()

  return seeded?.value || candidate
}
