CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  response_number INTEGER NOT NULL,
  display_name TEXT NOT NULL,
  content TEXT NOT NULL,
  public_user_id TEXT NOT NULL,
  reply_to_comment_id INTEGER REFERENCES comments(id) ON DELETE SET NULL,
  ip_hash TEXT,
  browser_id TEXT,
  author_type TEXT NOT NULL CHECK(author_type IN ('user','admin')),
  admin_display_mode TEXT CHECK(admin_display_mode IN ('visible','anonymous')),
  status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published','hidden','deleted','pending')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  UNIQUE(article_id, response_number)
);
CREATE INDEX comments_article_status_number_idx ON comments(article_id,status,response_number);
CREATE INDEX comments_ip_created_idx ON comments(ip_hash,created_at);
CREATE INDEX comments_browser_idx ON comments(browser_id);
CREATE TABLE comment_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK(reason IN ('誹謗中傷','個人情報','スパム','なりすまし','その他')),
  details TEXT,
  reporter_ip_hash TEXT NOT NULL,
  reporter_browser_id TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX comment_reports_ip_unique ON comment_reports(comment_id,reporter_ip_hash);
CREATE UNIQUE INDEX comment_reports_browser_unique ON comment_reports(comment_id,reporter_browser_id) WHERE reporter_browser_id IS NOT NULL;
CREATE INDEX comment_reports_comment_idx ON comment_reports(comment_id);
CREATE TABLE comment_ng_words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL,
  match_type TEXT NOT NULL CHECK(match_type IN ('exact','partial')),
  action TEXT NOT NULL CHECK(action IN ('reject','hide')),
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
