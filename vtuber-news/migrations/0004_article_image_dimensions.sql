ALTER TABLE article_section_images ADD COLUMN image_width INTEGER CHECK(image_width BETWEEN 1 AND 3000);
ALTER TABLE article_section_images ADD COLUMN image_height INTEGER CHECK(image_height BETWEEN 1 AND 3000);
