CREATE TABLE IF NOT EXISTS reviews (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  spot_id      TEXT NOT NULL,
  display_name TEXT,
  rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment      TEXT NOT NULL,
  visited_at   TEXT,
  status       TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'hidden')),
  ai_check     TEXT NOT NULL DEFAULT 'not_checked',
  ip_hash      TEXT NOT NULL,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reviews_spot ON reviews (spot_id, status, id);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews (status, id);
CREATE TABLE IF NOT EXISTS reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id  INTEGER NOT NULL REFERENCES reviews (id),
  reason     TEXT NOT NULL,
  ip_hash    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (review_id, ip_hash)
);
CREATE TABLE IF NOT EXISTS rate_limits (
  ip_hash      TEXT PRIMARY KEY,
  last_post_at INTEGER NOT NULL,
  post_date    TEXT NOT NULL,
  post_count   INTEGER NOT NULL
);
