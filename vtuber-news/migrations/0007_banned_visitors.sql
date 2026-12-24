CREATE TABLE banned_visitors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_hash TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL DEFAULT '',
  banned_at TEXT NOT NULL,
  expires_at TEXT,
  created_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','lifted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX bans_status_expiry ON banned_visitors(status,expires_at);
