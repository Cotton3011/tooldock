import type { APIContext } from 'astro';
import { markdown } from './news';
import { json } from './writer-auth';
export function readyForReview(value: any) {
  return Boolean(String(value.title ?? '').trim() && String(value.summary ?? '').trim() && value.thumbnail_key && (value.sections?.some((section: any) => markdown(String(section.content ?? '')).replace(/<[^>]*>/g, '').replace(/&(?:nbsp|#160|#xA0);/gi, '').replace(/[\s\u200B-\u200D\uFEFF]/g, '')) || String(value.content ?? '').replace(/<[^>]*>/g, '').trim()));
}
export async function saveWriterArticle(context: APIContext) {
  const { locals, request, params } = context;
  const database = locals.runtime.env.NEWS_DB;
  const user = locals.writerIdentity!;
  if (Number(request.headers.get('content-length')) > 500000) return json({error:'記事が大きすぎます。'},413);
  let value: any;
  try { const raw = await request.text(); if (raw.length > 500000) return json({error:'記事が大きすぎます。'},413); value = JSON.parse(raw); } catch { return json({error:'入力内容が不正です。'},400); }
  if (!['draft','pending_review'].includes(value.status)) return json({error:'投稿者は直接公開できません。'},403);
  if (!Array.isArray(value.sections) || value.sections.length > 30 || !Array.isArray(value.sources) || value.sources.length > 50) return json({error:'セクション・情報元の内容が不正です。'},400);
  if (String(value.title ?? '').length > 300 || String(value.summary ?? '').length > 2000) return json({error:'タイトルまたは概要が長すぎます。'},400);
  const ownsImage = (key: unknown) => typeof key === 'string' && new RegExp(`^writers/${user.writer_id}/[a-f0-9-]+\\.(png|jpg|webp)$`).test(key);
  if (value.thumbnail_key && !ownsImage(value.thumbnail_key)) return json({error:'この画像は利用できません。'},403);
  for (const section of value.sections) {
    if (!Array.isArray(section.images) || section.images.length > 30) return json({error:'画像の内容が不正です。'},400);
    section.content = markdown(String(section.content ?? ''));
    for (const match of section.content.matchAll(/src="\/images\/([^"]+)"/g)) if (!ownsImage(match[1])) return json({error:'この本文画像は利用できません。'},403);
    if (section.images.some((image: any) => !ownsImage(image.image_key))) return json({error:'この画像は利用できません。'},403);
  }
  if (value.status === 'pending_review' && !readyForReview({...value, content:''})) return json({error:'タイトル・ひとこと概要・サムネイル・本文はすべて必須です。'},400);
  const category = await database.prepare('SELECT id FROM categories WHERE id=?').bind(Number(value.category_id)).first();
  if (!category) return json({error:'カテゴリを選択してください。'},400);
  let id = Number(params.id);
  if (params.id) {
    const article = await database.prepare("SELECT id,review_status FROM articles WHERE id=? AND author_type='writer' AND author_id=?").bind(id,user.writer_id).first<any>();
    if (!article) return json({error:'記事が見つかりません。'},404);
    if (!['draft','rejected'].includes(article.review_status)) return json({error:'審査中・公開済みの記事は編集できません。'},409);
  } else {
    const now = new Date().toISOString();
    const result = await database.prepare("INSERT INTO articles(title,slug,summary,content,category_id,status,created_at,updated_at,author_type,author_id,author_name) VALUES(?,?,'','',?,'draft',?,?,'writer',?,?)").bind(String(value.title ?? '').trim(),`writer-${crypto.randomUUID()}`,value.category_id,now,now,user.writer_id,user.author_name).run();
    id = result.meta.last_row_id!;
  }
  const now = new Date().toISOString();
  // バッチ全体で所有権・承認状態・編集可能状態を再確認する
  const guard = "SELECT id FROM articles WHERE id=? AND author_id=? AND author_type='writer' AND review_status IN ('draft','rejected') AND EXISTS(SELECT 1 FROM writers WHERE id=author_id AND status='approved')";
  const batch = [database.prepare(`DELETE FROM sources WHERE article_id IN (${guard})`).bind(id,user.writer_id), database.prepare(`DELETE FROM article_sections WHERE article_id IN (${guard})`).bind(id,user.writer_id)];
  for (let index=0; index<value.sections.length; index++) {
    const section=value.sections[index];
    batch.push(database.prepare(`INSERT INTO article_sections(article_id,title,content,sort_order) SELECT id,?,?,? FROM articles WHERE id IN (${guard})`).bind(String(section.title || '本文').slice(0,200),section.content,index,id,user.writer_id));
    for (let imageIndex=0;imageIndex<section.images.length;imageIndex++) {
      const image=section.images[imageIndex];
      batch.push(database.prepare(`INSERT INTO article_section_images(section_id,image_key,alt,caption,image_size,sort_order) SELECT id,?,?,?,?,? FROM article_sections WHERE article_id IN (${guard}) AND sort_order=?`).bind(image.image_key,String(image.alt ?? '').slice(0,500),String(image.caption ?? '').slice(0,2000),['small','medium','large','full'].includes(image.image_size) ? image.image_size : 'full',imageIndex,id,user.writer_id,index));
    }
  }
  for (let index=0;index<value.sources.length;index++) {
    const source=value.sources[index];
    if (!source.label || !/^https:\/\//i.test(source.url)) continue;
    batch.push(database.prepare(`INSERT INTO sources(article_id,label,url,source_type,sort_order) SELECT id,?,?,?,? FROM articles WHERE id IN (${guard})`).bind(String(source.label).slice(0,300),String(source.url).slice(0,2000),String(source.source_type || 'その他').slice(0,50),index,id,user.writer_id));
  }
  batch.push(database.prepare(`UPDATE articles SET title=?,summary=?,content=?,thumbnail_key=?,category_id=?,review_status=?,submitted_at=?,updated_at=? WHERE id IN (${guard})`).bind(String(value.title ?? '').trim(),String(value.summary ?? '').trim(),value.sections[0]?.content ?? '',value.thumbnail_key || null,value.category_id,value.status,value.status==='pending_review' ? now : null,now,id,user.writer_id));
  const results=await database.batch(batch);
  if (!results[results.length-1].meta.changes) return json({error:'権限または記事の状態が変更されました。'},409);
  return json({id}, params.id ? 200 : 201);
}
