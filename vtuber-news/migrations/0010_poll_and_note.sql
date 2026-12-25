-- 読者アンケート（はい / いいえ / どちらともいえない）と、管理側のひとこと
ALTER TABLE articles ADD COLUMN poll_question TEXT;
ALTER TABLE articles ADD COLUMN admin_note TEXT;
CREATE TABLE poll_votes (
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  voter_hash TEXT NOT NULL,
  choice TEXT NOT NULL CHECK (choice IN ('yes','no','unsure')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (article_id, voter_hash)
);
