import type { APIRoute } from 'astro';
import { activeBanSql, banMessage, isBanned } from '../../lib/bans';
import { clientIp, hmac, json, sameOrigin, siteverify } from '../../lib/comments';
import { contactLimits, contactRateMessage, validateContact } from '../../lib/contacts';
export const POST: APIRoute = async ({request,locals}) => {
  if (!sameOrigin(request)) return json({error:'送信元が不正です。'},403);
  let value: Record<string,unknown>;
  try { const raw=await request.text(); if (raw.length>50000) return json({error:'入力内容が大きすぎます。'},413); value=Object.fromEntries(new URLSearchParams(raw)); } catch { return json({error:'入力内容が不正です。'},400); }
  const checked=validateContact(value);
  if (!checked.fields) return json({error:checked.error},400);
  const env=locals.runtime.env; const ip=clientIp(request);
  if (!ip || !env.CONTACT_IP_SALT || !env.COMMENT_ID_SALT || !env.TURNSTILE_SECRET_KEY) return json({error:'お問い合わせの設定が完了していません。'},503);
  const banHash=await hmac(env.COMMENT_ID_SALT,`internal:news.vtooldock.com:${ip}`);
  if (await isBanned(env.NEWS_DB,banHash)) return json({error:banMessage},403);
  const token=value['cf-turnstile-response'];
  if (typeof token!=='string' || !token || token.length>2048 || !await siteverify(env.TURNSTILE_SECRET_KEY,token,ip)) return json({error:'Turnstile認証に失敗しました。再度お試しください。'},400);
  const fields=checked.fields;
  const rules=await env.NEWS_DB.prepare('SELECT word,match_type FROM comment_ng_words WHERE enabled=1').all<{word:string;match_type:string}>();
  const texts=[fields.subject,fields.message,fields.name].map(text=>text.toLocaleLowerCase('ja-JP'));
  if (rules.results.some(rule=>rule.word && texts.some(text=>rule.match_type==='exact' ? text===rule.word.toLocaleLowerCase('ja-JP') : text.includes(rule.word.toLocaleLowerCase('ja-JP'))))) return json({error:'送信できない表現が含まれています。'},400);
  const ipHash=await hmac(env.CONTACT_IP_SALT,`contact:news.vtooldock.com:${ip}`);
  const now=new Date(); const iso=now.toISOString();
  const ago=(seconds:number)=>new Date(now.getTime()-seconds*1000).toISOString();
  // 同時送信でも制限を超えないよう、保存と判定を単一SQLにする
  const sql=`INSERT INTO contact_messages(category,name,email,subject,message,ip_hash,status,created_at,updated_at)
    SELECT ?,?,?,?,?,?,'unread',?,?
    WHERE NOT EXISTS(SELECT 1 FROM contact_messages WHERE ip_hash=? AND created_at>=?)
      AND (SELECT COUNT(*) FROM contact_messages WHERE ip_hash=? AND created_at>=?)<?
      AND (SELECT COUNT(*) FROM contact_messages WHERE ip_hash=? AND created_at>=?)<?
      AND NOT EXISTS(SELECT 1 FROM contact_messages WHERE ip_hash=? AND subject=? AND message=? AND created_at>=?)
      AND NOT EXISTS(${activeBanSql}) RETURNING id`;
  try {
    const result=await env.NEWS_DB.prepare(sql).bind(fields.category,fields.name,fields.email,fields.subject,fields.message,ipHash,iso,iso,ipHash,ago(contactLimits.cooldownSeconds),ipHash,ago(600),contactLimits.tenMinutes,ipHash,ago(86400),contactLimits.day,ipHash,fields.subject,fields.message,ago(contactLimits.duplicateSeconds),banHash,new Date().toISOString()).first();
    if (!result) return await isBanned(env.NEWS_DB,banHash) ? json({error:banMessage},403) : json({error:contactRateMessage},429);
    return new Response(null,{status:303,headers:{location:'/contact?sent=1','cache-control':'no-store'}});
  } catch { return json({error:'保存に失敗しました。時間を置いてお試しください。'},503); }
};
