import type { APIRoute } from 'astro';
import { json, sameOrigin } from '../../../../lib/comments';
export const POST: APIRoute = async ({request,locals,params}) => {
  if (!sameOrigin(request)) return json({error:'送信元が不正です。'},403);
  const form=await request.formData(); const action=String(form.get('action'));
  if (!['lift','update'].includes(action)) return json({error:'操作が不正です。'},400);
  const database=locals.runtime.env.NEWS_DB; const now=new Date().toISOString();
  let result;
  if (action==='lift') result=await database.prepare("UPDATE banned_visitors SET status='lifted',updated_at=? WHERE id=?").bind(now,params.id).run();
  else {
    const reason=String(form.get('reason')??'').trim(); const expiry=String(form.get('expires_at')??'').trim();
    const parsed=expiry ? new Date(`${expiry}Z`) : null;
    if ([...reason].length>500 || (parsed && !Number.isFinite(parsed.getTime()))) return json({error:'理由または期限が不正です。'},400);
    result=await database.prepare('UPDATE banned_visitors SET reason=?,expires_at=?,updated_at=? WHERE id=?').bind(reason,parsed?.toISOString()??null,now,params.id).run();
  }
  if (!result.meta.changes) return json({error:'BANが見つかりません。'},404);
  return new Response(null,{status:303,headers:{location:'/admin/bans','cache-control':'no-store'}});
};
