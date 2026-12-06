CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_state (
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
);

CREATE TABLE IF NOT EXISTS fsrs_states (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pipeline TEXT NOT NULL CHECK (pipeline IN ('recall-meaning', 'recall-cloze', 'title-en', 'title-ko', 'vocab-transform', 'arrange')),
  scope_id TEXT NOT NULL,
  cards_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, pipeline, scope_id)
);

CREATE INDEX IF NOT EXISTS idx_fsrs_states_user_id ON fsrs_states(user_id);

CREATE TABLE IF NOT EXISTS login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  username TEXT NOT NULL,
  attempted_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_lookup ON login_attempts(ip, username, attempted_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_attempted_at ON login_attempts(attempted_at);

CREATE TABLE IF NOT EXISTS review_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pipeline TEXT NOT NULL CHECK (pipeline IN ('recall-meaning', 'recall-cloze', 'title-en', 'title-ko', 'vocab-transform', 'arrange')),
  scope_id TEXT NOT NULL,
  card_id TEXT NOT NULL,
  rating TEXT NOT NULL,
  reviewed_at TEXT NOT NULL,
  meta_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_review_logs_user_reviewed ON review_logs(user_id, reviewed_at);
