import type { APIRoute } from 'astro';
import { json } from '../../../../lib/comments';
export const GET: APIRoute = async ({locals}) => json((await locals.runtime.env.NEWS_DB.prepare('SELECT id,category,name,email,subject,status,created_at FROM contact_messages ORDER BY created_at DESC LIMIT 200').all()).results);
