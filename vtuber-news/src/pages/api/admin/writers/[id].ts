import type { APIRoute } from 'astro';
import { json, validOrigin } from '../../../../lib/writer-auth';
export const POST: APIRoute = async ({request,locals,params}) => {
  if (!validOrigin(request)) return json({error:'許可されていないリクエストです。'},403);
  const form=await request.formData(); const status=String(form.get('status'));
  if (!['approved','rejected','revoked'].includes(status)) return json({error:'状態が不正です。'},400);
  const now=new Date().toISOString();
  const result=await locals.runtime.env.NEWS_DB.prepare('UPDATE writers SET status=?,updated_at=?,approved_at=?,approved_by=? WHERE id=?').bind(status,now,status==='approved'?now:null,status==='approved'?request.headers.get('cf-access-authenticated-user-email'):null,params.id).run();
  if (!result.meta.changes) return json({error:'申請が見つかりません。'},404);
  return new Response(null,{status:303,headers:{location:'/admin/writers'}});
};
