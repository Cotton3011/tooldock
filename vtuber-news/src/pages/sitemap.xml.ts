import type { APIRoute } from 'astro';

const origin = 'https://news.vtooldock.com';
const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const urlEntry = (path: string, updated?: string | null) => {
  const date = updated && !Number.isNaN(Date.parse(updated)) ? `<lastmod>${new Date(updated).toISOString()}</lastmod>` : '';
  return `<url><loc>${escapeXml(new URL(path, origin).href)}</loc>${date}</url>`;
};

export const GET: APIRoute = async ({ locals }) => {
  const articles = await locals.runtime.env.NEWS_DB.prepare("SELECT slug,updated_at FROM articles WHERE status='published' ORDER BY id").all<{ slug: string; updated_at: string }>();
  const categories = await locals.runtime.env.NEWS_DB.prepare("SELECT DISTINCT c.slug FROM categories c JOIN articles a ON a.category_id=c.id WHERE a.status='published' ORDER BY c.slug").all<{ slug: string }>();
  const urls = [urlEntry('/'), urlEntry('/archive'), urlEntry('/about'), urlEntry('/contact'), urlEntry('/privacy'), ...categories.results.map(category => urlEntry(`/category/${encodeURIComponent(category.slug)}`)), ...articles.results.map(article => urlEntry(`/articles/${encodeURIComponent(article.slug)}`, article.updated_at))];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'no-store' } });
};
