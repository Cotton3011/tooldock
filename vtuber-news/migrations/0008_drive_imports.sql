-- Muse原稿（Google Drive）の取り込み履歴。行を削除すると次の定期実行で読み直す。
CREATE TABLE IF NOT EXISTS drive_imports (
  drive_file_id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK(status IN ('imported','ignored','failed')),
  article_id INTEGER,
  message TEXT,
  modified_time TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
