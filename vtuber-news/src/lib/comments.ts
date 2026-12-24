export const limits = { minLength: 1, maxLength: 1000, cooldownSeconds: 10, perMinute: 5, perHour: 30 };
export const rateMessage = '短時間に投稿が集中しています。しばらくしてからお試しください。';
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
export const validId = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;
export const sameOrigin = (request: Request) => {
  const origin = request.headers.get('origin');
  return !!origin && origin === new URL(request.url).origin;
};
export const browserId = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : null;
export const clientIp = (request: Request) => request.headers.get('cf-connecting-ip');
export async function hmac(salt: string, value: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(salt), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value)));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function identities(salt: string, ip: string, now: Date) {
  const day = now.toISOString().slice(0, 10);
  const daily = await hmac(salt, `public:news.vtooldock.com:${day}:${ip}`);
  return { publicId: BigInt(`0x${daily.slice(0, 12)}`).toString(36).padStart(8, '0').slice(0, 8), ipHash: await hmac(salt, `internal:news.vtooldock.com:${ip}`) };
}
export async function publishedArticle(database: D1Database, id: unknown) {
  if (!validId(id)) return null;
  return database.prepare("SELECT id FROM articles WHERE id=? AND status='published'").bind(id).first<{ id: number }>();
}
export async function siteverify(secret: string, token: string, ip: string) {
  const body = new URLSearchParams({ secret, response: token, remoteip: ip });
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const result = await response.json() as { success?: boolean; hostname?: string };
    return response.ok && result.success === true && (result.hostname === 'news.vtooldock.com' || (secret === '1x0000000000000000000000000000000AA' && result.hostname === 'example.com'));
  } catch { return false; }
}
export type PublicComment = { id: number; response_number: number; display_name: string; content: string; public_user_id: string; reply_to_comment_id: number | null; created_at: string; badge: string | null };
export const publicColumns = "id,response_number,display_name,content,public_user_id,reply_to_comment_id,created_at,CASE WHEN author_type='admin' AND admin_display_mode='visible' THEN '運営' ELSE NULL END AS badge";
