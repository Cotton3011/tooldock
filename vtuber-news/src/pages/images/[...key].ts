import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ params, locals }) => {
  const object = await locals.runtime.env.NEWS_IMAGES.get(decodeURIComponent(params.key!));
  if (!object) return new Response('Not found', { status: 404 });
  return new Response(object.body, { headers: { 'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable' } });
};
