// Docx（Googleドキュメントの書き出し、またはアップロードされた .docx）を、
// 行のテキストと本文画像に分ける。画像の位置には目印の行を入れる。
import { unzipSync } from 'fflate';

export type DocImage = { bytes: Uint8Array; type: string; extension: string };
export const imageMarker = (index: number) => `\u0002IMG${index}\u0003`;

const maxEntryBytes = 8 * 1024 * 1024;

const decode = (value: string) => value.replace(/&(#x?[0-9a-fA-F]+|lt|gt|quot|apos|amp);/g, (_, name: string) => {
  if (name[0] === '#') return String.fromCodePoint(name[1] === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1)));
  return ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' } as Record<string, string>)[name];
});

// 拡張子ではなく中身の先頭で形式を判定する
function imageKind(bytes: Uint8Array) {
  const head = String.fromCharCode(...bytes.subarray(0, 12));
  if (head.startsWith('\x89PNG')) return { type: 'image/png', extension: 'png' };
  if (head.startsWith('\xff\xd8\xff')) return { type: 'image/jpeg', extension: 'jpg' };
  if (head.startsWith('GIF8')) return { type: 'image/gif', extension: 'gif' };
  if (head.startsWith('RIFF') && head.slice(8) === 'WEBP') return { type: 'image/webp', extension: 'webp' };
  return null;
}

export function readDocx(data: ArrayBuffer): { text: string; images: (DocImage | null)[] } {
  const files = unzipSync(new Uint8Array(data), {
    filter: file => file.originalSize <= maxEntryBytes && (file.name === 'word/document.xml' || file.name === 'word/_rels/document.xml.rels' || file.name.startsWith('word/media/')),
  });
  const decoder = new TextDecoder();
  if (!files['word/document.xml']) throw new Error('Docxの本文を読み取れません。');
  const targets = new Map<string, string>();
  for (const [tag] of decoder.decode(files['word/_rels/document.xml.rels'] ?? new Uint8Array()).matchAll(/<Relationship\b[^>]*>/g)) {
    const id = tag.match(/\bId="([^"]+)"/)?.[1];
    const target = tag.match(/\bTarget="([^"]+)"/)?.[1];
    if (id && target && !/TargetMode="External"/.test(tag)) targets.set(id, `word/${target.replace(/^\/?(word\/)?/, '')}`);
  }

  // 代替表示（mc:Fallback）は同じ内容の重複なので捨てる
  const xml = decoder.decode(files['word/document.xml']).replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
  const images: (DocImage | null)[] = [];
  const lines: string[] = [];
  let previousList = false;
  for (const [, inner = ''] of xml.matchAll(/<w:p(?:\s[^>]*)?\/>|<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    const properties = inner.match(/<w:pPr>[\s\S]*?<\/w:pPr>/)?.[0] ?? '';
    const heading = properties.match(/<w:pStyle w:val="(?:Heading|heading ?)([23])"/)?.[1];
    const list = /<w:numPr>/.test(properties) && !heading;
    let text = '';
    const found: number[] = [];
    for (const token of inner.replace(properties, '').matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(?:br|cr)\b[^>]*\/>|<w:tab\s*\/>|(?:<a:blip\b[^>]*?\br:embed|<v:imagedata\b[^>]*?\br:id)="([^"]+)"/g)) {
      if (token[1] !== undefined) text += decode(token[1]);
      else if (token[2] !== undefined) {
        const bytes = files[targets.get(token[2]) ?? ''];
        const kind = bytes && imageKind(bytes);
        found.push(images.push(bytes && kind ? { bytes, ...kind } : null) - 1);
      } else text += token[0].startsWith('<w:tab') ? ' ' : '\n';
    }
    if (heading && text.trim() && !text.trim().startsWith('#')) text = `${'#'.repeat(Number(heading))} ${text.trim()}`;
    if (list && text.trim() && !/^\s*[-*]\s/.test(text)) text = `- ${text.trim()}`;
    // 段落の間は空行にする。箇条書きが続くときは詰める
    if (lines.length && !(list && previousList)) lines.push('');
    if (text || !found.length) lines.push(text);
    for (const index of found) lines.push('', imageMarker(index));
    previousList = list;
  }
  return { text: lines.join('\n'), images };
}
