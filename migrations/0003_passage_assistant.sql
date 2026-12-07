CREATE TABLE IF NOT EXISTS passage_ai_usage (
  day TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total INTEGER NOT NULL CHECK(total > 0),
  PRIMARY KEY (day, user_id)
);

CREATE TABLE IF NOT EXISTS passage_ai_summaries (
  cache_key TEXT PRIMARY KEY NOT NULL,
  answer TEXT NOT NULL
);
