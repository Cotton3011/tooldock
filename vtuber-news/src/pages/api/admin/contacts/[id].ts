import type { APIRoute } from 'astro';
import { json, sameOrigin } from '../../../../lib/comments';
import { contactStatuses } from '../../../../lib/contacts';
export const GET: APIRoute = async ({locals,params}) => {
  const row=await locals.runtime.env.NEWS_DB.prepare('SELECT * FROM contact_messages WHERE id=?').bind(params.id).first();
  return row ? json(row) : json({error:'お問い合わせが見つかりません。'},404);
};
export const POST: APIRoute = async ({locals,params,request}) => {
  if (!sameOrigin(request)) return json({error:'送信元が不正です。'},403);
  const form=await request.formData(); const status=String(form.get('status'));
  if (!Object.hasOwn(contactStatuses,status)) return json({error:'状態が不正です。'},400);
  const result=await locals.runtime.env.NEWS_DB.prepare('UPDATE contact_messages SET status=?,updated_at=? WHERE id=?').bind(status,new Date().toISOString(),params.id).run();
  if (!result.meta.changes) return json({error:'お問い合わせが見つかりません。'},404);
  return new Response(null,{status:303,headers:{location:`/admin/contacts/${Number(params.id)}`,'cache-control':'no-store'}});
};
