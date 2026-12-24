CREATE TABLE IF NOT EXISTS article_sections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '本文',
  content TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS article_section_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  section_id INTEGER NOT NULL REFERENCES article_sections(id) ON DELETE CASCADE,
  image_key TEXT NOT NULL,
  alt TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  image_size TEXT NOT NULL DEFAULT 'large',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS article_sections_article_order_idx ON article_sections(article_id, sort_order);
CREATE INDEX IF NOT EXISTS article_section_images_section_order_idx ON article_section_images(section_id, sort_order);
