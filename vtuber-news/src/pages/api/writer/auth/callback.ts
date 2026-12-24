import type { APIRoute } from 'astro';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { cookieOptions, hashToken, randomToken, writerCookie, writerOrigin } from '../../../../lib/writer-auth';

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
export const GET: APIRoute = async ({ locals, cookies, url, redirect }) => {
  const state = url.searchParams.get('state'); const code = url.searchParams.get('code');
  if (!state || state !== cookies.get('__Host-news-oauth')?.value || !code) return new Response('認証をやり直してください。', { status: 400 });
  cookies.delete('__Host-news-oauth', cookieOptions);
  const database = locals.runtime.env.NEWS_DB;
  const saved = await database.prepare('DELETE FROM writer_oauth_states WHERE state_hash=? AND expires_at>? RETURNING nonce,verifier').bind(await hashToken(state), Math.floor(Date.now() / 1000)).first<{ nonce: string; verifier: string }>();
  if (!saved) return new Response('認証の有効期限が切れています。', { status: 400 });
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code, client_id: locals.runtime.env.GOOGLE_CLIENT_ID!, client_secret: locals.runtime.env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${writerOrigin}/api/writer/auth/callback`, grant_type: 'authorization_code', code_verifier: saved.verifier }) });
    const result = await response.json() as { id_token?: string };
    if (!response.ok || !result.id_token) throw new Error('認証失敗');
    const { payload } = await jwtVerify(result.id_token, keys, { issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: locals.runtime.env.GOOGLE_CLIENT_ID!, algorithms: ['RS256'], requiredClaims: ['exp', 'iat', 'sub', 'email', 'email_verified', 'nonce'] });
    if (payload.nonce !== saved.nonce || payload.email_verified !== true || typeof payload.email !== 'string' || !payload.sub) throw new Error('認証失敗');
    const writer = await database.prepare('SELECT status FROM writers WHERE google_sub=?').bind(payload.sub).first<{ status: string }>();
    if (writer && ['rejected', 'revoked'].includes(writer.status)) return new Response('投稿者としての利用は許可されていません。', { status: 403 });
    const oldToken = cookies.get(writerCookie)?.value;
    if (oldToken) await database.prepare('DELETE FROM writer_sessions WHERE token_hash=?').bind(await hashToken(oldToken)).run();
    const token = randomToken();
    await database.prepare('INSERT INTO writer_sessions VALUES(?,?,?,?)').bind(await hashToken(token), payload.sub, payload.email.toLowerCase(), Math.floor(Date.now() / 1000) + 86400).run();
    cookies.set(writerCookie, token, { ...cookieOptions, maxAge: 86400 });
    return redirect(writer?.status === 'approved' ? '/writer' : '/writer/apply', 303);
  } catch { return new Response('Google認証に失敗しました。ログインをやり直してください。', { status: 400 }); }
};
