import type { APIRoute } from 'astro';
import { json, sameOrigin, validId } from '../../../../lib/comments';
export const GET: APIRoute = async ({ locals }) => json((await locals.runtime.env.NEWS_DB.prepare('SELECT * FROM comment_ng_words ORDER BY id DESC').all()).results);
export const POST: APIRoute = async ({ request, locals }) => {
  if (!sameOrigin(request)) return json({ error: '送信元が不正です。' }, 403);
  let value: Record<string, unknown>;
  try { value = await request.json() as Record<string, unknown>; } catch { return json({ error: '入力内容が不正です。' }, 400); }
  const word = typeof value.word === 'string' ? value.word.trim() : '';
  if (!word || word.length > 100 || !['exact','partial'].includes(String(value.match_type)) || !['reject','hide'].includes(String(value.action))) return json({ error: '設定内容が不正です。' }, 400);
  await locals.runtime.env.NEWS_DB.prepare('INSERT INTO comment_ng_words(word,match_type,action) VALUES(?,?,?)').bind(word,value.match_type,value.action).run();
  return json({ ok: true }, 201);
};
export const DELETE: APIRoute = async ({ request, locals }) => {
  if (!sameOrigin(request)) return json({ error: '送信元が不正です。' }, 403);
  const id = Number(new URL(request.url).searchParams.get('id'));
  if (!validId(id)) return json({ error: 'IDが不正です。' }, 400);
  await locals.runtime.env.NEWS_DB.prepare('DELETE FROM comment_ng_words WHERE id=?').bind(id).run();
  return json({ ok: true });
};
