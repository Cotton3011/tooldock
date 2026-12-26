// Google DriveのMuse原稿を news のD1に取り込む定期実行Worker。
// AUTO_PUBLISH="1" のときはすべて公開し、それ以外は下書き保存する。
import { parseArticle, titleSimilarity, type ParsedArticle } from './parse';
import { saveThumbnail } from './thumbnail';
import { readDocx, type DocImage } from './docx';

export interface Env {
  NEWS_DB: D1Database;
  NEWS_IMAGES?: R2Bucket;
  AUTO_PUBLISH?: string;
  VTNEWS_DRIVE_FOLDER_ID?: string;
  GOOGLE_DRIVE_CLIENT_ID?: string;
  GOOGLE_DRIVE_CLIENT_SECRET?: string;
  GOOGLE_DRIVE_REFRESH_TOKEN?: string;
}

const docsMime = 'application/vnd.google-apps.document';
const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const maxChars = 200_000;
const maxImages = 10;
const maxImageBytes = 5 * 1024 * 1024;
const duplicateTitle = 0.6;

async function accessToken(env: Env) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id: env.GOOGLE_DRIVE_CLIENT_ID!, client_secret: env.GOOGLE_DRIVE_CLIENT_SECRET!, refresh_token: env.GOOGLE_DRIVE_REFRESH_TOKEN! }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`Google認証に失敗しました (${response.status})。`);
  return ((await response.json()) as { access_token: string }).access_token;
}

async function driveGet(token: string, path: string) {
  const response = await fetch(`https://www.googleapis.com/drive/v3/${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) {
    // Googleが返す理由（APIが無効、権限不足など）をログに残す
    const reason = ((await response.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message ?? '';
    throw new Error(`Google Driveの取得に失敗しました (${response.status})。${reason.slice(0, 300)}`);
  }
  return response;
}

async function duplicateReason(db: D1Database, article: ParsedArticle) {
  const marks = article.sources.map(() => '?').join(',');
  const source = await db.prepare(`SELECT article_id FROM sources WHERE url IN (${marks}) LIMIT 1`).bind(...article.sources).first<{ article_id: number }>();
  if (source) return `出典が記事ID ${source.article_id} と重複しています。`;
  const recent = await db.prepare('SELECT id,title FROM articles ORDER BY id DESC LIMIT 200').all<{ id: number; title: string }>();
  const similar = recent.results.find(item => titleSimilarity(item.title, article.title) >= duplicateTitle);
  return similar ? `タイトルが記事ID ${similar.id} と似ています。` : null;
}

function record(db: D1Database, fileId: string, status: string, message: string | null, modifiedTime: string) {
  return db.prepare('INSERT INTO drive_imports(drive_file_id,status,message,modified_time,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(drive_file_id) DO UPDATE SET status=excluded.status,message=excluded.message,modified_time=excluded.modified_time,updated_at=excluded.updated_at')
    .bind(fileId, status, message, modifiedTime, new Date().toISOString());
}

const sourceRows = (db: D1Database, slug: string, article: ParsedArticle) => {
  const articleId = '(SELECT id FROM articles WHERE slug=?)';
  return [
    ...article.sources.map((url, index) => db.prepare(`INSERT INTO sources(article_id,label,url,source_type,sort_order) VALUES(${articleId},?,?,?,?)`)
      .bind(slug, new URL(url).hostname, url, /^https:\/\/(www\.)?(x|twitter)\.com\//.test(url) ? 'X' : 'Web', index)),
    ...article.tags.flatMap(name => [
      db.prepare('INSERT OR IGNORE INTO tags(name,slug) VALUES(?,?)').bind(name, name.toLocaleLowerCase('ja-JP')),
      db.prepare(`INSERT OR IGNORE INTO article_tags(article_id,tag_id) SELECT ${articleId},id FROM tags WHERE name=? OR slug=? LIMIT 1`).bind(slug, name, name.toLocaleLowerCase('ja-JP')),
    ]),
  ];
};

// 既存の記事を、URLと公開日を変えずに差し替える
async function updateArticle(db: D1Database, fileId: string, modifiedTime: string, article: ParsedArticle, id: number, slug: string, thumbnail: string | null) {
  await db.batch([
    // 質問が変わるときは、前の回答を消す
    db.prepare('DELETE FROM poll_votes WHERE article_id=? AND EXISTS(SELECT 1 FROM articles WHERE id=? AND ? IS NOT NULL AND poll_question IS NOT ?)').bind(id, id, article.pollQuestion, article.pollQuestion),
    db.prepare('UPDATE articles SET title=?,summary=?,content=?,thumbnail_key=COALESCE(?,thumbnail_key),poll_question=COALESCE(?,poll_question),admin_note=COALESCE(?,admin_note),updated_at=? WHERE id=?')
      .bind(article.title, article.summary, article.html, thumbnail, article.pollQuestion, article.adminNote, new Date().toISOString(), id),
    // 管理画面で編集した記事は本文がセクション側にあるので、差し替え時は消す
    db.prepare('DELETE FROM article_section_images WHERE section_id IN (SELECT id FROM article_sections WHERE article_id=?)').bind(id),
    db.prepare('DELETE FROM article_sections WHERE article_id=?').bind(id),
    db.prepare('DELETE FROM sources WHERE article_id=?').bind(id),
    db.prepare('DELETE FROM article_tags WHERE article_id=?').bind(id),
    ...sourceRows(db, slug, article),
    record(db, fileId, 'imported', '記事を更新しました。', modifiedTime),
    db.prepare('UPDATE drive_imports SET article_id=? WHERE drive_file_id=?').bind(id, fileId),
  ]);
}

async function saveDraft(db: D1Database, fileId: string, modifiedTime: string, article: ParsedArticle, publish: boolean, thumbnail: string | null) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fileId));
  const slug = `vt-${Array.from(new Uint8Array(digest)).slice(0, 8).map(byte => byte.toString(16).padStart(2, '0')).join('')}`;
  const now = new Date().toISOString();
  const articleId = '(SELECT id FROM articles WHERE slug=?)';
  // batchは1つのトランザクション。途中で失敗した記事は残らない。
  await db.batch([
    db.prepare("INSERT INTO articles(title,slug,summary,content,thumbnail_key,category_id,status,published_at,review_status,created_at,updated_at,author_name,poll_question,admin_note) VALUES(?,?,?,?,?,(SELECT id FROM categories WHERE slug=?),?,?,?,?,?,?,?,?)")
      .bind(article.title, slug, article.summary, article.html, thumbnail, article.categorySlug, publish ? 'published' : 'draft', publish ? now : null, publish ? 'published' : 'draft', now, now, 'VTuberニュース編集部', article.pollQuestion, article.adminNote),
    ...sourceRows(db, slug, article),
    record(db, fileId, 'imported', null, modifiedTime),
    db.prepare(`UPDATE drive_imports SET article_id=${articleId} WHERE drive_file_id=?`).bind(slug, fileId),
  ]);
}

// 本文の画像をR2に保存し、目印を保存先のURLに置き換える。保存できないときは例外にして、記事を出さない
async function saveImages(bucket: R2Bucket | undefined, article: ParsedArticle, images: (DocImage | null)[]) {
  const used = [...article.html.matchAll(/__IMG(\d+)__/g)].map(match => Number(match[1]));
  for (const index of used) {
    const image = images[index]!;
    if (!bucket) throw new Error('画像の保存先が設定されていません。');
    const key = `articles/drive-${crypto.randomUUID()}.${image.extension}`;
    await bucket.put(key, image.bytes, { httpMetadata: { contentType: image.type } });
    article.html = article.html.replace(`__IMG${index}__`, `/images/${key}`);
  }
}

function checkImages(article: ParsedArticle, images: (DocImage | null)[]) {
  const used = [...article.html.matchAll(/__IMG(\d+)__/g)].map(match => images[Number(match[1])]);
  if (used.length > maxImages) throw new Error(`本文の画像は ${maxImages} 枚までです。`);
  if (used.some(image => !image)) throw new Error('本文に読み取れない画像があります（PNG / JPEG / GIF / WebP にしてください）。');
  if (used.some(image => image!.bytes.byteLength > maxImageBytes)) throw new Error('本文の画像が5MBを超えています。');
}

// 指定されたサムネイルが取れなかったときは、取り込み履歴に残す
async function noteThumbnail(db: D1Database, fileId: string, article: ParsedArticle, thumbnail: string | null) {
  if (article.thumbnailSource && !thumbnail) await db.prepare("UPDATE drive_imports SET message='記事は取り込みましたが、サムネイルを取得できませんでした。' WHERE drive_file_id=?").bind(fileId).run();
}

export async function importDrafts(env: Env, limit = 5) {
  const result = { imported: 0, ignored: 0, failed: 0 };
  if (!env.VTNEWS_DRIVE_FOLDER_ID || !env.GOOGLE_DRIVE_CLIENT_ID || !env.GOOGLE_DRIVE_CLIENT_SECRET || !env.GOOGLE_DRIVE_REFRESH_TOKEN) {
    console.warn('Drive import is not configured');
    return result;
  }
  const token = await accessToken(env);
  const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const folder = env.VTNEWS_DRIVE_FOLDER_ID.replace(/[\\']/g, '\\$&');
  const query = new URLSearchParams({ q: `'${folder}' in parents and (mimeType = '${docsMime}' or mimeType = '${docxMime}') and modifiedTime > '${since}' and trashed = false`, fields: 'files(id,modifiedTime,mimeType)', orderBy: 'modifiedTime', pageSize: '100' });
  const { files = [] } = (await (await driveGet(token, `files?${query}`)).json()) as { files?: { id: string; modifiedTime: string; mimeType?: string }[] };

  let considered = 0;
  for (const file of files) {
    if (considered >= limit) break;
    const seen = await env.NEWS_DB.prepare('SELECT status,modified_time FROM drive_imports WHERE drive_file_id=?').bind(file.id).first<{ status: string; modified_time: string }>();
    // 失敗した原稿は、書き直されたときだけ読み直す
    if (seen && !(seen.status === 'failed' && seen.modified_time !== file.modifiedTime)) continue;
    considered++;
    try {
      // 通信エラーは記録せず、次の定期実行でやり直す
      // 画像を残すため、Googleドキュメントは Docx に書き出して読む
      const id = encodeURIComponent(file.id);
      const path = file.mimeType === docxMime ? `files/${id}?alt=media` : `files/${id}/export?mimeType=${encodeURIComponent(docxMime)}`;
      let data: ArrayBuffer;
      try {
        data = await (await driveGet(token, path)).arrayBuffer();
      } catch (error) {
        // Googleドキュメントの書き出しには大きさの上限がある。何度やっても失敗するので記録する
        if (!/too large|exportSizeLimit/i.test((error as Error).message)) throw error;
        await record(env.NEWS_DB, file.id, 'failed', '原稿が大きすぎます。画像を小さくしてください。', file.modifiedTime).run();
        result.failed++;
        continue;
      }
      let article: ParsedArticle;
      let images: (DocImage | null)[];
      try {
        const document = readDocx(data);
        images = document.images;
        if (document.text.length > maxChars) throw new Error('原稿が大きすぎます。');
        article = parseArticle(document.text);
        checkImages(article, images);
      } catch (error) {
        await record(env.NEWS_DB, file.id, 'failed', (error as Error).message, file.modifiedTime).run();
        result.failed++;
        continue;
      }
      const publish = env.AUTO_PUBLISH === '1';
      if (article.updateSlug) {
        const target = await env.NEWS_DB.prepare('SELECT id,slug,status FROM articles WHERE slug=? OR id=? ORDER BY slug=? DESC LIMIT 1').bind(article.updateSlug, /^\d+$/.test(article.updateSlug) ? Number(article.updateSlug) : -1, article.updateSlug).first<{ id: number; slug: string; status: string }>();
        // 公開中の記事は、自動公開できる原稿でなければ書き換えない
        const problem = !target ? '更新先の記事が見つかりません。' : target.status === 'published' && !publish ? '下書き運用中のため、公開中の記事の更新は反映しません。管理画面で直してください。' : null;
        if (problem) {
          await record(env.NEWS_DB, file.id, 'ignored', problem, file.modifiedTime).run();
          result.ignored++;
          continue;
        }
        if (article.thumbnailOnly) {
          const image = await saveThumbnail(env.NEWS_IMAGES, article.thumbnailSource);
          if (!image) {
            await record(env.NEWS_DB, file.id, 'failed', 'サムネイルを取得できませんでした。', file.modifiedTime).run();
            result.failed++;
            continue;
          }
          await env.NEWS_DB.batch([
            env.NEWS_DB.prepare('UPDATE articles SET thumbnail_key=?,updated_at=? WHERE id=?').bind(image, new Date().toISOString(), target!.id),
            record(env.NEWS_DB, file.id, 'imported', 'サムネイルを差し替えました。', file.modifiedTime),
            env.NEWS_DB.prepare('UPDATE drive_imports SET article_id=? WHERE drive_file_id=?').bind(target!.id, file.id),
          ]);
          result.imported++;
          continue;
        }
        await saveImages(env.NEWS_IMAGES, article, images);
        const thumbnail = await saveThumbnail(env.NEWS_IMAGES, article.thumbnailSource);
        await updateArticle(env.NEWS_DB, file.id, file.modifiedTime, article, target!.id, target!.slug, thumbnail);
        await noteThumbnail(env.NEWS_DB, file.id, article, thumbnail);
        result.imported++;
        continue;
      }
      const duplicate = await duplicateReason(env.NEWS_DB, article);
      if (duplicate) {
        await record(env.NEWS_DB, file.id, 'ignored', duplicate, file.modifiedTime).run();
        result.ignored++;
        continue;
      }
      await saveImages(env.NEWS_IMAGES, article, images);
      const thumbnail = await saveThumbnail(env.NEWS_IMAGES, article.thumbnailSource);
      await saveDraft(env.NEWS_DB, file.id, file.modifiedTime, article, publish, thumbnail);
      await noteThumbnail(env.NEWS_DB, file.id, article, thumbnail);
      result.imported++;
    } catch (error) {
      console.error('Drive import failed', file.id, error instanceof Error ? error.message : 'unknown');
    }
  }
  console.info('Drive import finished', JSON.stringify(result));
  return result;
}

export default {
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(importDrafts(env));
  },
};
