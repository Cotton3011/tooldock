// Museが書いた原稿（<VTNEWS_ARTICLE>）を解析する。Watageeの取り込みと混ざらないようタグ名を分けている。
export const categorySlugs: Record<string, string> = {
  '話題': 'topic', '賛否両論': 'debate', '騒動': 'incident', '活動休止・卒業': 'hiatus-graduation', '発表': 'announcement', 'その他': 'other',
};

export type ParsedArticle = { title: string; summary: string; categorySlug: string; tags: string[]; html: string; sources: string[]; updateSlug: string | null; thumbnailSource: string | null; pollQuestion: string | null; adminNote: string | null; thumbnailOnly: boolean };

const xPost = /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/[A-Za-z0-9_]+\/status\/\d+(?:\?[^\s]*)?$/;
const httpsUrl = /^https:\/\/[^\s<>"']+$/;

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (value: string) => escapeHtml(value).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

// 記事ページと管理画面のエディタが扱えるHTMLだけを出力する。
// Docxに貼られた画像は目印の位置に置く（保存先のURLは取り込み時に差し込む）。外部画像の記法は取り込まない。
export function toHtml(markdown: string) {
  const output: string[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (paragraph.length) output.push(`<p>${paragraph.join('<br>')}</p>`);
    if (list.length) output.push(`<ul>${list.map(item => `<li>${item}</li>`).join('')}</ul>`);
    paragraph = []; list = [];
  };
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    const heading = line.match(/^(#{2,3})\s+(.*)$/);
    const image = line.match(/^\u0002IMG(\d+)\u0003$/);
    if (image) { flush(); output.push(`<figure><img src="__IMG${image[1]}__" alt="本文の画像" loading="lazy"></figure>`); }
    else if (!line || /^!\[/.test(line)) flush();
    else if (xPost.test(line)) { flush(); output.push(`<blockquote class="twitter-tweet"><a href="${escapeHtml(line)}">元のポストをXで見る</a></blockquote>`); }
    else if (heading) { flush(); output.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`); }
    else if (/^[-*]\s+/.test(line)) { if (paragraph.length) flush(); list.push(inline(line.replace(/^[-*]\s+/, ''))); }
    else if (httpsUrl.test(line)) { flush(); output.push(`<p><a href="${escapeHtml(line)}">${escapeHtml(line)}</a></p>`); }
    else { if (list.length) flush(); paragraph.push(inline(line)); }
  }
  flush();
  return output.join('');
}

export function parseArticle(document: string): ParsedArticle {
  // Google Docsの書き出しで付くBOMと、記号の前のバックスラッシュを取り除く
  const text = document.replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/^([ \t]*)\\(?=[<#*-])/gm, '$1');
  const start = text.indexOf('<VTNEWS_ARTICLE>');
  if (start < 0) throw new Error('開始タグ <VTNEWS_ARTICLE> がありません。');
  const inner = text.slice(start + '<VTNEWS_ARTICLE>'.length).split('</VTNEWS_ARTICLE>')[0];
  let [head, ...rest] = inner.split(/^[ \t]*BODY_MARKDOWN[ \t]*[:：][ \t]*$/m);
  // Museの出力は崩れることがある。BODY_MARKDOWN: の行が抜けていたら、最初の見出しから本文とみなす
  if (!rest.length) {
    const firstHeading = inner.search(/^##\s/m);
    if (firstHeading < 0) throw new Error('BODY_MARKDOWN: の行がありません。');
    head = inner.slice(0, firstHeading);
    rest = [inner.slice(firstHeading)];
  }
  const [body, ...sourcePart] = rest.join('\n').split(/^[ \t]*(?:#{1,6}[ \t]*)?出典[ \t]*[:：]?[ \t]*$/m);

  const field = (name: string) => head.match(new RegExp(`^[ \\t]*${name}[ \\t]*[:：](.*)$`, 'm'))?.[1].trim() ?? '';
  const title = field('TITLE');
  const summary = field('SUMMARY');
  const category = field('CATEGORY');
  if (!title || title.length > 80) throw new Error('TITLEがないか、80文字を超えています。');
  if (!summary || summary.length > 300) throw new Error('SUMMARYがないか、300文字を超えています。');

  const urlPattern = /https:\/\/[^\s<>"'）)」\]]+/g;
  const sources = [...new Set(sourcePart.join('\n').match(urlPattern) ?? [])];
  // 出典欄にURLがないときは、本文の最初のURLを情報元にする
  if (!sources.length) sources.push(...(body.replace(/!\[[^\]]*\]\([^)]*\)/g, '').match(urlPattern) ?? []).slice(0, 1));
  // サムネイルだけを差し替える UPDATE。本文は書き換えないので、本文と出典は要らない
  const thumbnail = field('THUMBNAIL_SOURCE');
  const thumbnailOnly = field('ARTICLE_ACTION').toUpperCase() === 'UPDATE' && httpsUrl.test(thumbnail) && !/^##\s/m.test(body)
    && (!sources.length || /^(?:NONE)?$/i.test(body.trim()) || /本文の?変更(?:は)?なし|差し替えのみ/.test(body));
  if (!thumbnailOnly && !body.trim()) throw new Error('本文がありません。');
  if (!thumbnailOnly && !sources.length) throw new Error('出典URLがありません。');

  let updateSlug: string | null = null;
  if (field('ARTICLE_ACTION').toUpperCase() === 'UPDATE') {
    // 記事のURL、スラッグ（vt-…）、記事番号のどれでも指定できる
    const target = [field('TARGET_ARTICLE_ID'), field('UPDATE_URL')].find(value => value && value.toUpperCase() !== 'NONE') ?? '';
    updateSlug = target.match(/^(?:https:\/\/news\.vtooldock\.com\/articles\/)?([A-Za-z0-9_%-]+)\/?$/)?.[1] ?? null;
    if (!updateSlug) throw new Error('UPDATEには、TARGET_ARTICLE_ID に記事のURL・スラッグ・番号のどれかが必要です。');
  }
  // 任意の欄。NONE や空欄は「なし」
  const optional = (name: string, max: number) => { const value = field(name); return value && value.toUpperCase() !== 'NONE' ? value.slice(0, max) : null; };

  const tags = [...new Set(field('TAGS').split(/[,、]/).map(tag => tag.trim()).filter(tag => tag && tag.length <= 40))].slice(0, 10);
  return { title, summary, categorySlug: categorySlugs[category] ?? 'other', tags, html: toHtml(body), sources, updateSlug, thumbnailSource: httpsUrl.test(thumbnail) ? thumbnail : null, pollQuestion: optional('POLL_QUESTION', 200), adminNote: optional('ADMIN_NOTE', 500), thumbnailOnly };
}

// 同じ話題の二重投稿を避けるための、タイトルの2文字組の一致率（0〜1）。
export function titleSimilarity(a: string, b: string) {
  const grams = (value: string) => {
    const clean = value.toLocaleLowerCase('ja-JP').replace(/[\s\p{P}\p{S}]/gu, '');
    return new Set(Array.from({ length: Math.max(clean.length - 1, 0) }, (_, index) => clean.slice(index, index + 2)));
  };
  const left = grams(a), right = grams(b);
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const gram of left) if (right.has(gram)) shared++;
  return (2 * shared) / (left.size + right.size);
}
