import type { APIRoute } from 'astro';
import { json } from '../../../../lib/comments';
export const GET: APIRoute = async ({ locals }) => json((await locals.runtime.env.NEWS_DB.prepare('SELECT r.id,r.comment_id,r.reason,r.details,r.created_at,c.article_id,c.response_number,c.content,a.title article_title FROM comment_reports r JOIN comments c ON c.id=r.comment_id JOIN articles a ON a.id=c.article_id ORDER BY r.created_at DESC LIMIT 500').all()).results);
