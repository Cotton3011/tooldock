import { defineMiddleware } from 'astro:middleware';
import { identity, json, validOrigin } from './lib/writer-auth';

export const onRequest = defineMiddleware(async (context, next) => {
  // 本番のドメインに暗号化なしで来たら https へ送る（ローカル開発は対象外）
  if (context.url.protocol === 'http:' && context.url.hostname === 'news.vtooldock.com' && !context.request.headers.get('host')?.includes(':')) {
    return new Response(null, { status: 308, headers: { Location: `https://news.vtooldock.com${context.url.pathname}${context.url.search}`, 'X-Robots-Tag': 'noindex' } });
  }
  const path = context.url.pathname;
  if (path.startsWith('/writer') || path.startsWith('/api/writer')) {
    if (!['GET','HEAD'].includes(context.request.method) && !validOrigin(context.request)) return json({ error: '許可されていないリクエストです。' }, 403);
    const authRoute = path.startsWith('/api/writer/auth/');
    if (!authRoute) {
      context.locals.writerIdentity = await identity(context);
      const publicRoute = ['/writer/login','/writer/apply','/api/writer/apply','/api/writer/entry'].includes(path);
      if (!publicRoute && context.locals.writerIdentity?.status !== 'approved') return path.startsWith('/api/') ? json({ error: '承認済みの投稿者のみ利用できます。' }, 403) : context.redirect('/writer/apply', 303);
    }
    const response = await next();
    response.headers.set('X-Robots-Tag', 'noindex, nofollow'); response.headers.set('Cache-Control', 'no-store'); response.headers.set('Referrer-Policy', 'same-origin');
    return response;
  }
  if (!context.url.pathname.startsWith('/admin') && !context.url.pathname.startsWith('/api/admin')) {
    const response = await next();
    if (context.url.pathname.startsWith('/api')) response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  }
  const email = context.request.headers.get('cf-access-authenticated-user-email');
  const allowedEmails = context.locals.runtime.env.ADMIN_EMAILS
    ?.split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  if (!email || !allowedEmails?.includes(email.trim().toLowerCase())) {
    return new Response('管理画面へのアクセスは許可されていません。', { status: 403, headers: { 'X-Robots-Tag': 'noindex, nofollow' } });
  }
  const response = await next();
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('Cache-Control', 'no-store');
  return response;
});
