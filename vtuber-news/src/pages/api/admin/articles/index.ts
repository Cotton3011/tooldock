import type { APIRoute } from 'astro';
import { saveSections } from '../../../../lib/sections';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
export const GET: APIRoute = async ({ locals }) => json((await locals.runtime.env.NEWS_DB.prepare('SELECT a.*,c.name category_name FROM articles a JOIN categories c ON c.id=a.category_id ORDER BY a.updated_at DESC').all()).results);
export const POST: APIRoute = async ({ request, locals }) => {
  const value = await request.json() as any;
  if (!value.title || (!value.slug && !value.auto_slug)) return json({ error: 'タイトル、slugは必須です。' }, 400);
  const now = new Date().toISOString();
  try {
    const baseSlug = String(value.slug || '').trim() || 'article';
    let articleId = 0;
    for (let number = 1; number <= 100; number++) {
      const slug = number === 1 ? baseSlug : `${baseSlug}-${number}`;
      try {
        const result = await locals.runtime.env.NEWS_DB.prepare('INSERT INTO articles(title,slug,summary,content,thumbnail_key,category_id,status,published_at,created_at,updated_at,author_name,review_status,poll_question,admin_note) VALUES(?,?,?,?,?,(SELECT id FROM categories WHERE slug=\'other\'),?,?,?,?,?,?,?,?)').bind(value.title, slug, value.summary ?? '', value.content ?? value.sections?.[0]?.content ?? '', value.thumbnail_key ?? null, value.status ?? 'draft', value.status === 'published' ? (value.published_at || now) : null, now, now, String(value.author_name || 'VTuberニュース編集部').trim(), value.status === 'published' ? 'published' : 'draft', String(value.poll_question ?? '').trim().slice(0, 200) || null, String(value.admin_note ?? '').trim().slice(0, 500) || null).run();
        articleId = result.meta.last_row_id!;
        break;
      } catch (error) {
        if (!value.auto_slug || !String(error).includes('UNIQUE constraint failed: articles.slug')) throw error;
      }
    }
    if (!articleId) throw new Error('slugの候補が見つかりませんでした。');
    await saveSections(locals.runtime.env.NEWS_DB, articleId, value.sections ?? []);
    await saveSources(locals.runtime.env.NEWS_DB, articleId, value.sources ?? []);
    return json({ id: articleId }, 201);
  } catch { return json({ error: 'slugが重複しているか、入力内容が不正です。' }, 400); }
};
async function saveSources(database: D1Database, articleId: number, sources: Array<{ label: string; url: string; source_type: string }>) { for (let index = 0; index < sources.length; index++) { const source = sources[index]; if (source.label && source.url) await database.prepare('INSERT INTO sources(article_id,label,url,source_type,sort_order) VALUES(?,?,?,?,?)').bind(articleId, source.label, source.url, source.source_type || 'その他', index).run(); } }
