import type { APIRoute } from 'astro';
import { clientIp, json, sameOrigin, validId } from '../../../lib/comments';

const choices = ['yes', 'no', 'unsure'];

// 1記事につき1つの接続元から1票。投票すると集計を返す
export const POST: APIRoute = async ({ request, locals }) => {
  if (!sameOrigin(request)) return json({ error: '送信元が不正です。' }, 403);
  let value: Record<string, unknown>;
  try { value = await request.json() as Record<string, unknown>; } catch { return json({ error: '入力内容が不正です。' }, 400); }
  const articleId = Number(value.article_id);
  const choice = String(value.choice);
  if (!validId(articleId) || !choices.includes(choice)) return json({ error: '入力内容が不正です。' }, 400);
  const env = locals.runtime.env;
  const ip = clientIp(request);
  if (!ip || !env.COMMENT_ID_SALT) return json({ error: 'アンケートの設定が完了していません。' }, 503);
  const article = await env.NEWS_DB.prepare("SELECT id FROM articles WHERE id=? AND status='published' AND poll_question IS NOT NULL").bind(articleId).first();
  if (!article) return json({ error: 'アンケートが見つかりません。' }, 404);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.COMMENT_ID_SALT), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`poll:${articleId}:${ip}`));
  const voter = Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
  await env.NEWS_DB.prepare('INSERT OR IGNORE INTO poll_votes(article_id,voter_hash,choice,created_at) VALUES(?,?,?,?)').bind(articleId, voter, choice, new Date().toISOString()).run();
  const rows = await env.NEWS_DB.prepare('SELECT choice,COUNT(*) count FROM poll_votes WHERE article_id=? GROUP BY choice').bind(articleId).all<{ choice: string; count: number }>();
  const counts = Object.fromEntries(choices.map(name => [name, rows.results.find(row => row.choice === name)?.count ?? 0]));
  return json({ counts });
};
