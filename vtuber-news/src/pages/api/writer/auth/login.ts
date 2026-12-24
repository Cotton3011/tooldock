import type { APIRoute } from 'astro';
import { cookieOptions, hashToken, randomToken, writerOrigin } from '../../../../lib/writer-auth';

export const GET: APIRoute = async ({ locals, cookies, redirect }) => {
  const clientId = locals.runtime.env.GOOGLE_CLIENT_ID;
  if (!clientId || !locals.runtime.env.GOOGLE_CLIENT_SECRET) return new Response('Googleログインの設定が必要です。', { status: 503 });
  const state = randomToken(); const nonce = randomToken(); const verifier = randomToken();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const challenge = btoa(String.fromCharCode(...digest)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const database = locals.runtime.env.NEWS_DB;
  const now = Math.floor(Date.now() / 1000);
  await database.batch([database.prepare('DELETE FROM writer_oauth_states WHERE expires_at<?').bind(now), database.prepare('DELETE FROM writer_sessions WHERE expires_at<?').bind(now), database.prepare('INSERT INTO writer_oauth_states VALUES(?,?,?,?)').bind(await hashToken(state), nonce, verifier, now + 600)]);
  cookies.set('__Host-news-oauth', state, { ...cookieOptions, maxAge: 600 });
  const params = new URLSearchParams({ client_id: clientId, redirect_uri: `${writerOrigin}/api/writer/auth/callback`, response_type: 'code', scope: 'openid email', state, nonce, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' });
  return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, 302);
};
