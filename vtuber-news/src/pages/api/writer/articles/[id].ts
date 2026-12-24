import type { APIRoute } from 'astro';
import { saveWriterArticle } from '../../../../lib/writer-articles';
import { readSections } from '../../../../lib/sections';
import { json } from '../../../../lib/writer-auth';
export const PUT: APIRoute = saveWriterArticle;
export const GET: APIRoute = async ({locals,params}) => {
  const database=locals.runtime.env.NEWS_DB;
  const article=await database.prepare("SELECT * FROM articles WHERE id=? AND author_type='writer' AND author_id=?").bind(params.id,locals.writerIdentity!.writer_id).first<any>();
  if (!article) return json({error:'記事が見つかりません。'},404);
  return json({...article,sections:await readSections(database,article.id),sources:(await database.prepare('SELECT * FROM sources WHERE article_id=? ORDER BY sort_order').bind(article.id).all()).results});
};
