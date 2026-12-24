import type { APIRoute } from 'astro';
import { browserId, clientIp, hmac, json, sameOrigin, validId } from '../../../lib/comments';

const reasons = ['誹謗中傷', '個人情報', 'スパム', 'なりすまし', 'その他'];
export const POST: APIRoute = async ({ request, locals }) => {
  if (!sameOrigin(request)) return json({ error: '送信元が不正です。' }, 403);
  let value: Record<string, unknown>;
  try { value = await request.json() as Record<string, unknown>; } catch { return json({ error: '入力内容が不正です。' }, 400); }
  const commentId = Number(value.comment_id);
  const ip = clientIp(request);
  const env = locals.runtime.env;
  if (!validId(commentId) || !reasons.includes(String(value.reason)) || !ip || !env.COMMENT_ID_SALT) return json({ error: '通報内容が不正です。' }, 400);
  const details = typeof value.details === 'string' ? value.details.trim().slice(0, 500) : '';
  const ipHash = await hmac(env.COMMENT_ID_SALT, `report:news.vtooldock.com:${ip}`);
  const bid = browserId(value.browser_id);
  const now = new Date();
  const result = await env.NEWS_DB.prepare(`INSERT INTO comment_reports(comment_id,reason,details,reporter_ip_hash,reporter_browser_id,created_at)
    SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM comments c JOIN articles a ON a.id=c.article_id WHERE c.id=? AND c.status='published' AND a.status='published' AND NOT (c.author_type='admin' AND c.admin_display_mode='visible'))
    AND (SELECT COUNT(*) FROM comment_reports WHERE reporter_ip_hash=? AND created_at>=?)<5 ON CONFLICT DO NOTHING RETURNING id`)
    .bind(commentId, value.reason, details || null, ipHash, bid, now.toISOString(), commentId, ipHash, new Date(now.getTime() - 3600000).toISOString()).first<{ id: number }>();
  return result ? json({ ok: true }, 201) : json({ error: 'このコメントは通報済みか、通報できません。' }, 429);
};
