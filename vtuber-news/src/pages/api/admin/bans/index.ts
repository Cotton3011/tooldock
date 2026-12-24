import type { APIRoute } from 'astro';
import { json, sameOrigin } from '../../../../lib/comments';
import { banPeriods } from '../../../../lib/bans';
export const GET: APIRoute = async ({locals}) => json((await locals.runtime.env.NEWS_DB.prepare('SELECT * FROM banned_visitors ORDER BY updated_at DESC LIMIT 200').all()).results);
export const POST: APIRoute = async ({request,locals}) => {
  if (!sameOrigin(request)) return json({error:'送信元が不正です。'},403);
  let value: any;
  try { value=await request.json(); } catch { return json({error:'入力が不正です。'},400); }
  if (!value || !Object.hasOwn(banPeriods,String(value.period)) || typeof value.reason!=='string' || [...value.reason].length>500 || !Number.isSafeInteger(Number(value.comment_id))) return json({error:'期間と500文字以内の理由を指定してください。'},400);
  const database=locals.runtime.env.NEWS_DB;
  const comment=await database.prepare("SELECT ip_hash FROM comments WHERE id=? AND author_type='user'").bind(Number(value.comment_id)).first<{ip_hash:string|null}>();
  if (!comment?.ip_hash || !/^[a-f0-9]{64}$/.test(comment.ip_hash)) return json({error:'このコメントからBAN対象を特定できません。管理者コメントは対象外です。'},400);
  const now=new Date(); const iso=now.toISOString(); const seconds=banPeriods[value.period];
  await database.prepare(`INSERT INTO banned_visitors(ip_hash,reason,banned_at,expires_at,created_by,status,created_at,updated_at) VALUES(?,?,?,?,?,'active',?,?)
    ON CONFLICT(ip_hash) DO UPDATE SET reason=excluded.reason,banned_at=excluded.banned_at,expires_at=excluded.expires_at,created_by=excluded.created_by,status='active',updated_at=excluded.updated_at`).bind(comment.ip_hash,value.reason.trim(),iso,seconds===null?null:new Date(now.getTime()+seconds*1000).toISOString(),request.headers.get('cf-access-authenticated-user-email'),iso,iso).run();
  return json({ok:true},201);
};
