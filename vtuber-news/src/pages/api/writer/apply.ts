import type { APIRoute } from 'astro';
import { json } from '../../../lib/writer-auth';
export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.writerIdentity;
  if (!user || user.writer_id) return json({ error: 'Googleログインが必要です。申請済みの場合は再申請できません。' }, 403);
  const value = await request.formData();
  const name = String(value.get('author_name') ?? '').trim();
  if (!name || name.length > 60) return json({ error: '著者名を1〜60文字で入力してください。' }, 400);
  const now = new Date().toISOString();
  try { await locals.runtime.env.NEWS_DB.prepare("INSERT INTO writers(google_sub,email,author_name,status,created_at,updated_at) VALUES(?,?,?,'pending',?,?)").bind(user.google_sub, user.email, name, now, now).run(); }
  catch { return json({ error: 'このアカウントは申請済みです。' }, 409); }
  return new Response(null, { status: 303, headers: { location: '/writer/apply' } });
};
