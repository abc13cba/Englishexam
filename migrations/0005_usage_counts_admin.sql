CREATE TABLE IF NOT EXISTS usage_counts_admin (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  theme TEXT NOT NULL,
  variant TEXT NOT NULL,
  total INTEGER NOT NULL CHECK(total >= 0),
  PRIMARY KEY (day, event, theme, variant)
);
