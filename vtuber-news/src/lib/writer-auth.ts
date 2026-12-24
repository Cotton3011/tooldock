import type { APIContext } from 'astro';

export const writerOrigin = 'https://news.vtooldock.com';
export const writerCookie = '__Host-news-writer';
export const cookieOptions = { path: '/', secure: true, httpOnly: true, sameSite: 'lax' as const };
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const randomToken = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
export async function hashToken(value: string) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), byte => byte.toString(16).padStart(2, '0')).join(''); }
export async function identity(context: APIContext) {
  const token = context.cookies.get(writerCookie)?.value;
  if (!token) return undefined;
  return await context.locals.runtime.env.NEWS_DB.prepare(`SELECT s.google_sub,s.email,w.id writer_id,w.author_name,w.status FROM writer_sessions s LEFT JOIN writers w ON w.google_sub=s.google_sub WHERE s.token_hash=? AND s.expires_at>?`).bind(await hashToken(token), Math.floor(Date.now() / 1000)).first<NonNullable<App.Locals['writerIdentity']>>() ?? undefined;
}
export const validOrigin = (request: Request) => request.headers.get('origin') === writerOrigin;
