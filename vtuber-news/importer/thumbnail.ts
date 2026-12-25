// 原稿の THUMBNAIL_SOURCE（画像、または og:image を持つページ）からサムネイルを保存する。
// 取れなくても記事の取り込みは続ける。
const imageTypes: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const maxImageBytes = 5 * 1024 * 1024;

const get = (url: string) => fetch(url, { headers: { 'user-agent': 'VTuberNewsBot/1.0 (+https://news.vtooldock.com/about)' }, signal: AbortSignal.timeout(10000) });
const typeOf = (response: Response) => (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();

export function findOgImage(html: string, base: string) {
  for (const name of ['og:image', 'twitter:image']) {
    for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
      if (!new RegExp(`(?:property|name)=["']${name}["']`, 'i').test(tag)) continue;
      const content = tag.match(/content=["']([^"']+)["']/i)?.[1];
      if (!content) continue;
      try {
        const url = new URL(content.replace(/&amp;/g, '&'), base);
        if (url.protocol === 'https:') return url.href;
      } catch { /* 壊れたURLは無視する */ }
    }
  }
  return null;
}

export async function saveThumbnail(bucket: R2Bucket | undefined, source: string | null) {
  if (!bucket || !source) return null;
  try {
    let response = await get(source);
    if (response.ok && typeOf(response) === 'text/html') {
      const image = findOgImage((await response.text()).slice(0, 3_000_000), response.url || source);
      if (!image) return null;
      response = await get(image);
    }
    const extension = imageTypes[typeOf(response)];
    if (!response.ok || !extension || Number(response.headers.get('content-length') ?? 0) > maxImageBytes) return null;
    const bytes = await response.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > maxImageBytes) return null;
    const key = `articles/drive-${crypto.randomUUID()}.${extension}`;
    await bucket.put(key, bytes, { httpMetadata: { contentType: typeOf(response) } });
    return key;
  } catch (error) {
    console.warn('thumbnail failed', error instanceof Error ? error.message : 'unknown');
    return null;
  }
}
