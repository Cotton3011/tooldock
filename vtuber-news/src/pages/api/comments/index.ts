import type { APIRoute } from 'astro';
import { activeBanSql, banMessage, isBanned } from '../../../lib/bans';
import { browserId, clientIp, identities, json, limits, publicColumns, publishedArticle, rateMessage, sameOrigin, siteverify, validId, type PublicComment } from '../../../lib/comments';

export const GET: APIRoute = async ({ url, locals }) => {
  const articleId = Number(url.searchParams.get('article_id'));
  const after = Number(url.searchParams.get('after') || 0);
  const database = locals.runtime.env.NEWS_DB;
  if (!await publishedArticle(database, articleId) || !Number.isSafeInteger(after) || after < 0) return json({ error: '記事が見つかりません。' }, 404);
  const count = await database.prepare("SELECT COUNT(*) count FROM comments WHERE article_id=? AND status='published'").bind(articleId).first<{ count: number }>();
  const rows = await database.prepare(`SELECT ${publicColumns} FROM comments WHERE article_id=? AND status='published' AND response_number>? ORDER BY response_number LIMIT 51`).bind(articleId, after).all<PublicComment>();
  return json({ comments: rows.results.slice(0, 50), count: count?.count ?? 0, hasMore: rows.results.length > 50 });
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (!sameOrigin(request)) return json({ error: '送信元が不正です。' }, 403);
  let value: Record<string, unknown>;
  try { value = await request.json() as Record<string, unknown>; } catch { return json({ error: '入力内容が不正です。' }, 400); }
  const articleId = Number(value.article_id);
  const content = typeof value.content === 'string' ? value.content.trim() : '';
  const name = typeof value.display_name === 'string' ? value.display_name.trim() : '';
  const replyNumber = value.reply_to_response_number == null ? Number(/>>(\d+)/.exec(content)?.[1] || 0) || null : Number(value.reply_to_response_number);
  const ip = clientIp(request);
  const env = locals.runtime.env;
  if (!await publishedArticle(env.NEWS_DB, articleId)) return json({ error: '記事が見つかりません。' }, 404);
  if (!content || [...content].length > limits.maxLength || /<[^>]*>/.test(content) || name.length > 40 || /[<>]/.test(name) || (replyNumber !== null && !validId(replyNumber))) return json({ error: '本文は1〜1000文字、名前は40文字以内で入力してください。HTMLは使用できません。' }, 400);
  if (!ip || !env.COMMENT_ID_SALT || !env.TURNSTILE_SECRET_KEY || !env.PUBLIC_TURNSTILE_SITE_KEY) return json({ error: 'コメント設定が完了していません。' }, 503);
  const now = new Date();
  const { publicId, ipHash } = await identities(env.COMMENT_ID_SALT, ip, now);
  if (await isBanned(env.NEWS_DB,ipHash)) return json({error:banMessage},403);
  if (typeof value.turnstile_token !== 'string' || !await siteverify(env.TURNSTILE_SECRET_KEY, value.turnstile_token, ip)) return json({ error: 'Turnstile認証に失敗しました。' }, 400);
  let replyId: number | null = null;
  if (replyNumber !== null) {
    const reply = await env.NEWS_DB.prepare("SELECT id FROM comments WHERE article_id=? AND response_number=? AND status='published'").bind(articleId, replyNumber).first<{ id: number }>();
    if (!reply) return json({ error: '返信先が見つかりません。' }, 400);
    replyId = reply.id;
  }
  const rules = await env.NEWS_DB.prepare('SELECT word,match_type,action FROM comment_ng_words WHERE enabled=1').all<{ word: string; match_type: string; action: string }>();
  const normalized = content.toLocaleLowerCase('ja-JP');
  const matched = rules.results.find(rule => rule.word && (rule.match_type === 'exact' ? normalized === rule.word.toLocaleLowerCase('ja-JP') : normalized.includes(rule.word.toLocaleLowerCase('ja-JP'))));
  if (matched?.action === 'reject') return json({ error: '投稿できない表現が含まれています。' }, 400);
  const status = matched?.action === 'hide' ? 'hidden' : 'published';
  // 採番と連投判定を単一の書き込み文で行う。
  const sql = `INSERT INTO comments(article_id,response_number,display_name,content,public_user_id,reply_to_comment_id,ip_hash,browser_id,author_type,admin_display_mode,status,created_at,updated_at)
    SELECT ?,COALESCE((SELECT MAX(response_number) FROM comments WHERE article_id=?),0)+1,?,?,?,?,?,?,'user',NULL,?,?,?
    WHERE EXISTS(SELECT 1 FROM articles WHERE id=? AND status='published')
      AND NOT EXISTS(SELECT 1 FROM comments WHERE ip_hash=? AND created_at>=?)
      AND (SELECT COUNT(*) FROM comments WHERE ip_hash=? AND created_at>=?)<?
      AND (SELECT COUNT(*) FROM comments WHERE ip_hash=? AND created_at>=?)<?
      AND NOT EXISTS(${activeBanSql}) RETURNING id,response_number`;
  const iso = now.toISOString();
  const secondsAgo = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();
  try {
    const result = await env.NEWS_DB.prepare(sql).bind(articleId, articleId, name || '名無しさん', content, publicId, replyId, ipHash, browserId(value.browser_id), status, iso, iso, articleId, ipHash, secondsAgo(limits.cooldownSeconds), ipHash, secondsAgo(60), limits.perMinute, ipHash, secondsAgo(3600), limits.perHour, ipHash, new Date().toISOString()).first<{ id: number; response_number: number }>();
    if (!result) return await isBanned(env.NEWS_DB,ipHash) ? json({error:banMessage},403) : json({ error: rateMessage }, 429);
    return json({ id: result.id, response_number: result.response_number }, 201);
  } catch { return json({ error: '投稿を保存できませんでした。もう一度お試しください。' }, 503); }
};
