CREATE TABLE IF NOT EXISTS qr_login_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_qr_login_tokens_user_id ON qr_login_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_qr_login_tokens_expires_at ON qr_login_tokens(expires_at);
