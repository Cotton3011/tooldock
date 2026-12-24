import type { APIRoute } from 'astro';
import { json, validOrigin } from '../../../../lib/writer-auth';
import { readyForReview } from '../../../../lib/writer-articles';
import { readSections } from '../../../../lib/sections';
export const POST: APIRoute = async ({request,locals,params}) => {
  if (!validOrigin(request)) return json({error:'許可されていないリクエストです。'},403);
  const database=locals.runtime.env.NEWS_DB;
  const article=await database.prepare("SELECT * FROM articles WHERE id=? AND author_type='writer' AND review_status='pending_review'").bind(params.id).first<any>();
  if (!article) return json({error:'審査待ち記事が見つかりません。'},404);
  const form=await request.formData(); const action=String(form.get('action'));
  if (!['publish','draft','rejected'].includes(action)) return json({error:'操作が不正です。'},400);
  if (action==='publish' && !readyForReview({...article,sections:await readSections(database,article.id)})) return json({error:'必須4項目が不足しています。'},400);
  const now=new Date().toISOString();
  const result=await database.prepare(`UPDATE articles SET status=?,review_status=?,published_at=?,updated_at=? WHERE id=? AND review_status='pending_review' ${action==='publish' ? "AND EXISTS(SELECT 1 FROM writers WHERE id=articles.author_id AND status='approved')" : ''}`).bind(action==='publish'?'published':'draft',action==='publish'?'published':action,action==='publish'?now:null,now,article.id).run();
  if (!result.meta.changes) return json({error:'記事状態が変わったか、投稿者の権限が解除されています。'},409);
  return new Response(null,{status:303,headers:{location:'/admin/reviews'}});
};
