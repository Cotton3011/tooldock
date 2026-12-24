import type { APIRoute } from 'astro';
import { json, sameOrigin, validId } from '../../../../lib/comments';

export const PATCH: APIRoute = async ({ params, request, locals }) => {
  if (!sameOrigin(request)) return json({ error: '送信元が不正です。' }, 403);
  const id = Number(params.id);
  let value: { status?: string };
  try { value = await request.json() as { status?: string }; } catch { return json({ error: '入力内容が不正です。' }, 400); }
  if (!validId(id) || !['published', 'hidden', 'deleted'].includes(value.status || '')) return json({ error: '状態が不正です。' }, 400);
  const now = new Date().toISOString();
  const result = await locals.runtime.env.NEWS_DB.prepare('UPDATE comments SET status=?,updated_at=?,deleted_at=CASE WHEN ?=\'deleted\' THEN ? ELSE NULL END WHERE id=?').bind(value.status, now, value.status, now, id).run();
  return result.meta.changes ? json({ ok: true }) : json({ error: 'コメントが見つかりません。' }, 404);
};
