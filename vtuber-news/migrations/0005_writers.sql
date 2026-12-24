CREATE TABLE writers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  author_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','revoked')),
  created_at TEXT NOT NULL,
  approved_at TEXT,
  approved_by TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE writer_sessions (
  token_hash TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE writer_oauth_states (
  state_hash TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX writer_sessions_expiry ON writer_sessions(expires_at);
ALTER TABLE articles ADD COLUMN author_type TEXT NOT NULL DEFAULT 'admin' CHECK(author_type IN ('admin','writer'));
ALTER TABLE articles ADD COLUMN author_id INTEGER REFERENCES writers(id);
ALTER TABLE articles ADD COLUMN author_name TEXT NOT NULL DEFAULT 'VTuberトピックス編集部';
-- 公開状態の既存制約とコメントの外部キーを維持する
ALTER TABLE articles ADD COLUMN review_status TEXT NOT NULL DEFAULT 'draft' CHECK(review_status IN ('draft','pending_review','published','rejected'));
ALTER TABLE articles ADD COLUMN submitted_at TEXT;
UPDATE articles SET review_status='published' WHERE status='published';
CREATE INDEX articles_writer_review ON articles(author_id,review_status);
