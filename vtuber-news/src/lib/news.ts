import sanitizeHtml from 'sanitize-html';
export type Article = { id: number; title: string; slug: string; summary: string; content: string; thumbnail_key: string | null; category_id: number; status: string; published_at: string | null; created_at: string; updated_at: string; category_name: string; category_slug: string; author_name?: string; author_type?: string; poll_question?: string | null; admin_note?: string | null; comment_count?: number };
export function db(locals: App.Locals) { return locals.runtime.env.NEWS_DB; }
export function imageUrl(key: string | null) { return key ? `/images/${key}` : null; }
export function date(value: string | null, includeTime = true) { return value ? new Intl.DateTimeFormat('ja-JP', { dateStyle: 'long', timeStyle: includeTime ? 'short' : undefined, timeZone: 'Asia/Tokyo' }).format(new Date(value)) : ''; }
const isXPostUrl = (value: string) => /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/[^/]+\/status\/\d+(?:[/?#].*)?$/i.test(value);
export function markdown(value: string) {
  if (/<\/?(?:p|h2|h3|figure|img|blockquote|ul|ol|hr|span)\b/i.test(value)) return safeHtml(richHtml(value));
  return safeHtml(value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/\[x-post\]\((https?:\/\/[^ )]+)\)/g, (_, url) => isXPostUrl(url) ? `<blockquote class="twitter-tweet"><a href="${url}">元のポストをXで見る</a></blockquote>` : `<p><a href="${url}" target="_blank" rel="noreferrer noopener">元のポストを開く ↗</a></p>`)
    .replace(/!\[([^\]]*)\]\((\/images\/[^ )]+)(?: "([^"]*)")?\)/g,(_, alt, url, caption) => `<figure><img src="${url}" alt="${alt}" loading="lazy" />${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`)
    .replace(/^### (.*)$/gm,'<h3>$1</h3>').replace(/^## (.*)$/gm,'<h2>$1</h2>').replace(/^# (.*)$/gm,'<h1>$1</h1>').replace(/^&gt; (.*)$/gm,'<blockquote>$1</blockquote>').replace(/^[-*] (.*)$/gm,'<li>$1</li>').replace(/(<li>.*<\/li>)/gs,'<ul>$1</ul>').replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\[([^\]]+)\]\((https?:\/\/[^ )]+)\)/g,'<a href="$2" rel="noreferrer noopener" target="_blank">$1 ↗</a>')
    .split(/\n{2,}/).map(p => /^<(h[1-3]|ul|blockquote|figure|p)/.test(p) ? p : `<p>${p.replace(/\n/g,'<br>')}</p>`).join(''));
}
function safeHtml(value: string) {
  return sanitizeHtml(value, {
    allowedTags: ['p','br','h1','h2','h3','strong','em','ul','ol','li','blockquote','a','hr','span','figure','img','figcaption'],
    allowedAttributes: { a: ['href','target','rel'], img: ['src','alt','loading'], span: ['data-size'], figure: ['data-size','class'], blockquote: ['class'] },
    allowedClasses: { figure: ['image-size--small','image-size--medium','image-size--large','image-size--full'], blockquote: ['twitter-tweet'] },
    allowedSchemes: ['https'], allowProtocolRelative: false,
    exclusiveFilter: frame => frame.tag === 'img' && !/^\/images\/[a-zA-Z0-9/_%.+-]+$/.test(frame.attribs.src ?? ''),
  });
}
function richHtml(value: string) {
  return value.replace(/<[^>]*>/g, tag => {
    const name = tag.match(/^<\/?\s*([a-z0-9]+)/i)?.[1]?.toLowerCase();
    const closing = /^<\//.test(tag);
    if (!name || !['p','br','h2','h3','strong','em','ul','ol','li','blockquote','a','hr','span','figure','img','figcaption'].includes(name)) return '';
    if (closing || ['p','br','h2','h3','strong','em','ul','ol','li','hr','figcaption'].includes(name)) return closing ? `</${name}>` : `<${name}>`;
    const attribute = (key: string) => new RegExp(`${key}=["']([^"']*)["']`, 'i').exec(tag)?.[1] ?? '';
    if (name === 'a') { const href = attribute('href'); return /^https:\/\//i.test(href) ? `<a href="${href.replace(/"/g, '&quot;')}" target="_blank" rel="noreferrer noopener">` : '<a>'; }
    if (name === 'img') { const src = attribute('src'); return src.startsWith('/images/') ? `<img src="${src.replace(/"/g, '&quot;')}" alt="${attribute('alt').replace(/"/g, '&quot;')}" loading="lazy">` : ''; }
    if (name === 'span') { const size = attribute('data-size'); return ['small','large','x-large'].includes(size) ? `<span data-size="${size}">` : '<span>'; }
    if (name === 'figure') { const size = attribute('data-size'); return `<figure${['small','medium','large','full'].includes(size) ? ` data-size="${size}" class="image-size--${size}"` : ''}>`; }
    return name === 'blockquote' && attribute('class') === 'twitter-tweet' ? '<blockquote class="twitter-tweet">' : '<blockquote>';
  });
}
export async function published(locals: App.Locals, where = '', args: unknown[] = []) { return db(locals).prepare(`SELECT a.*, c.name category_name, c.slug category_slug, (SELECT COUNT(*) FROM comments cm WHERE cm.article_id=a.id AND cm.status='published') comment_count FROM articles a JOIN categories c ON c.id=a.category_id WHERE a.status='published' ${where} ORDER BY a.published_at DESC`).bind(...args).all<Article>(); }
