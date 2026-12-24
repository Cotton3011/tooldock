import type { APIRoute } from 'astro';
import { json, sameOrigin, validId } from '../../../../lib/comments';

export const GET: APIRoute = async ({ url, locals }) => {
  const articleId = Number(url.searchParams.get('article_id') || 0);
  const filters = articleId ? 'WHERE c.article_id=?' : '';
  const rows = await locals.runtime.env.NEWS_DB.prepare(`SELECT c.*,a.title article_title,a.slug article_slug,(SELECT COUNT(*) FROM comment_reports r WHERE r.comment_id=c.id) report_count FROM comments c JOIN articles a ON a.id=c.article_id ${filters} ORDER BY c.created_at DESC,c.id DESC LIMIT 500`).bind(...(articleId ? [articleId] : [])).all();
  return json(rows.results);
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (!sameOrigin(request)) return json({ error: '送信元が不正です。' }, 403);
  let value: Record<string, unknown>;
  try { value = await request.json() as Record<string, unknown>; } catch { return json({ error: '入力内容が不正です。' }, 400); }
  const articleId = Number(value.article_id);
  const content = typeof value.content === 'string' ? value.content.trim() : '';
  const name = typeof value.display_name === 'string' ? value.display_name.trim() : '';
  const mode = value.admin_display_mode;
  const customId = typeof value.public_user_id === 'string' ? value.public_user_id.trim() : '';
  const replyNumber = value.reply_to_response_number == null || value.reply_to_response_number === '' ? null : Number(value.reply_to_response_number);
  if (!validId(articleId) || !content || [...content].length > 1000 || /<[^>]*>/.test(content) || name.length > 40 || /[<>]/.test(name) || !['visible', 'anonymous'].includes(String(mode)) || (customId && !/^[A-Za-z0-9]{4,12}$/.test(customId)) || (replyNumber !== null && !validId(replyNumber))) return json({ error: '入力内容を確認してください。' }, 400);
  const database = locals.runtime.env.NEWS_DB;
  const article = await database.prepare('SELECT id FROM articles WHERE id=?').bind(articleId).first();
  if (!article) return json({ error: '記事が見つかりません。' }, 404);
  let replyId: number | null = null;
  if (replyNumber !== null) {
    const reply = await database.prepare('SELECT id FROM comments WHERE article_id=? AND response_number=?').bind(articleId, replyNumber).first<{ id: number }>();
    if (!reply) return json({ error: '返信先が見つかりません。' }, 400);
    replyId = reply.id;
  }
  const publicId = customId || (mode === 'visible' ? 'ADMIN' : Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => byte.toString(36).padStart(2, '0')).join('').slice(0, 8));
  const now = new Date().toISOString();
  try {
    const result = await database.prepare(`INSERT INTO comments(article_id,response_number,display_name,content,public_user_id,reply_to_comment_id,author_type,admin_display_mode,status,created_at,updated_at)
      SELECT ?,COALESCE((SELECT MAX(response_number) FROM comments WHERE article_id=?),0)+1,?,?,?,?,'admin',?,'published',?,? WHERE EXISTS(SELECT 1 FROM articles WHERE id=?) RETURNING id,response_number`)
      .bind(articleId, articleId, name || (mode === 'visible' ? 'VTuberトピックス 運営' : '名無しさん'), content, publicId, replyId, mode, now, now, articleId).first<{ id: number; response_number: number }>();
    return json(result, 201);
  } catch { return json({ error: '投稿を保存できませんでした。' }, 503); }
};
