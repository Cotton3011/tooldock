import type { APIRoute } from 'astro';
import { cookieOptions, hashToken, writerCookie } from '../../../../lib/writer-auth';
export const POST: APIRoute = async ({ locals, cookies, redirect }) => { const token = cookies.get(writerCookie)?.value; if (token) await locals.runtime.env.NEWS_DB.prepare('DELETE FROM writer_sessions WHERE token_hash=?').bind(await hashToken(token)).run(); cookies.delete(writerCookie, cookieOptions); return redirect('/', 303); };
