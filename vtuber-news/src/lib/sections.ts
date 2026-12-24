export type SectionImageInput = { image_key: string; alt?: string; caption?: string; image_size?: string; image_width?: number | null; image_height?: number | null };
export type ArticleSectionInput = { title?: string; content?: string; images?: SectionImageInput[] };

export async function readSections(database: D1Database, articleId: string | number) {
  const sections = await database.prepare('SELECT id,title,content,sort_order FROM article_sections WHERE article_id=? ORDER BY sort_order,id').bind(articleId).all<{ id: number; title: string; content: string; sort_order: number }>();
  return Promise.all(sections.results.map(async section => ({ ...section, images: (await database.prepare('SELECT image_key,alt,caption,image_size,image_width,image_height,sort_order FROM article_section_images WHERE section_id=? ORDER BY sort_order,id').bind(section.id).all<{ image_key: string; alt: string; caption: string; image_size: string; image_width: number | null; image_height: number | null; sort_order: number }>()).results })));
}

export async function saveSections(database: D1Database, articleId: number, sections: ArticleSectionInput[]) {
  const oldSections = await database.prepare('SELECT id FROM article_sections WHERE article_id=?').bind(articleId).all<{ id: number }>();
  for (const section of oldSections.results) await database.prepare('DELETE FROM article_section_images WHERE section_id=?').bind(section.id).run();
  await database.prepare('DELETE FROM article_sections WHERE article_id=?').bind(articleId).run();
  for (let index = 0; index < sections.length; index++) {
    const section = sections[index];
    const inserted = await database.prepare('INSERT INTO article_sections(article_id,title,content,sort_order) VALUES(?,?,?,?)').bind(articleId, section.title?.trim() || '本文', section.content ?? '', index).run();
    const sectionId = inserted.meta.last_row_id!;
    for (let imageIndex = 0; imageIndex < (section.images?.length ?? 0); imageIndex++) {
      const image = section.images![imageIndex];
      if (!image.image_key) continue;
      const width = Number(image.image_width); const height = Number(image.image_height);
      await database.prepare('INSERT INTO article_section_images(section_id,image_key,alt,caption,image_size,image_width,image_height,sort_order) VALUES(?,?,?,?,?,?,?,?)').bind(sectionId, image.image_key, image.alt ?? '', image.caption ?? '', ['small', 'medium', 'large', 'full'].includes(image.image_size ?? '') ? image.image_size : 'full', Number.isInteger(width) && width > 0 && width <= 3000 ? width : null, Number.isInteger(height) && height > 0 && height <= 3000 ? height : null, imageIndex).run();
    }
  }
}
