import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { zipSync, strToU8 } from 'fflate';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const load=async path=>{const result=await build({entryPoints:[path],bundle:true,write:false,platform:'node',format:'esm'});return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));};
const {importDrafts}=await load('importer/index.ts');
const {parseArticle}=await load('importer/parse.ts');

const sqlite=new DatabaseSync(':memory:');
for(const name of readdirSync('migrations').sort()) sqlite.exec(readFileSync(`migrations/${name}`,'utf8'));
const database={
  prepare(sql){let args=[];return {bind(...values){args=values;return this;},async first(){return sqlite.prepare(sql).get(...args)??null;},async all(){return {results:sqlite.prepare(sql).all(...args)};},async run(){return {meta:sqlite.prepare(sql).run(...args)};}};},
  async batch(statements){sqlite.exec('BEGIN');try{for(const statement of statements)await statement.run();sqlite.exec('COMMIT');}catch(error){sqlite.exec('ROLLBACK');throw error;}},
};

const draft=(title,source)=>`﻿説明の行\r\n<VTNEWS_ARTICLE>\r\nTITLE: ${title}\r\nSUMMARY: 要約です。\r\nCATEGORY: 発表\r\nTAGS: テスト, VTuber, テスト\r\nBODY_MARKDOWN:\r\n結論<script>alert(1)</script>の段落。\r\n\r\n## 何が起きた\r\n**重要**な日付。\r\nhttps://x.com/example/status/123\r\n\\- 項目\r\n![出典 example.com](https://example.com/a.png)\r\n出典\r\n${source}\r\n</VTNEWS_ARTICLE>\r\n`;

const parsed=parseArticle(draft('新衣装の公開が決定','https://example.com/news'));
assert.equal(parsed.categorySlug,'announcement');
assert.deepEqual(parsed.tags,['テスト','VTuber']);
assert.ok(parsed.html.includes('<blockquote class="twitter-tweet">'));
assert.ok(parsed.html.includes('<ul><li>項目</li></ul>'));
assert.ok(!parsed.html.includes('<script'));
assert.ok(!parsed.html.includes('a.png'));
assert.throws(()=>parseArticle(draft('出典なし','').replace('https://x.com/example/status/123','')),/出典/);

let files=[{id:'a',modifiedTime:'1'},{id:'b',modifiedTime:'1'},{id:'c',modifiedTime:'1'}];
const bodies={a:draft('新衣装の公開が決定','https://example.com/news'),b:draft('別の題名だが出典が同じ','https://example.com/news'),c:'壊れた原稿'};
// テキストの各行を段落にした Docx を作る。[[IMG]] の行は画像の段落にする
const png=new Uint8Array([0x89,0x50,0x4e,0x47,13,10,26,10,1,2,3]);
function toDocx(text){
  const escape=v=>v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const paragraphs=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(line=>line==='[[IMG]]'?'<w:p><w:r><w:drawing><a:graphic><a:blip r:embed="rId7"/></a:graphic></w:drawing></w:r></w:p>':line?'<w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr><w:r><w:t xml:space="preserve">'+escape(line)+'</w:t></w:r></w:p>':'<w:p/>').join('');
  return zipSync({'word/document.xml':strToU8('<w:document><w:body>'+paragraphs+'</w:body></w:document>'),'word/_rels/document.xml.rels':strToU8('<Relationships><Relationship Id="rId7" Target="media/image1.png"/></Relationships>'),'word/media/image1.png':png});
}
globalThis.fetch=async url=>{
  const value=String(url);
  if(value.includes('oauth2'))return Response.json({access_token:'t'});
  const match=value.match(/files\/([^/]+)\/export/);
  const media=value.match(/files\/([^/?]+)\?alt=media/);
  return match?new Response(toDocx(bodies[match[1]])):media?new Response(toDocx(bodies[media[1]])):Response.json({files});
};
const env={NEWS_DB:database,VTNEWS_DRIVE_FOLDER_ID:'folder',GOOGLE_DRIVE_CLIENT_ID:'i',GOOGLE_DRIVE_CLIENT_SECRET:'s',GOOGLE_DRIVE_REFRESH_TOKEN:'r'};

assert.deepEqual(await importDrafts(env),{imported:1,ignored:1,failed:1});
const article=sqlite.prepare('SELECT * FROM articles').get();
assert.equal(article.status,'draft');
assert.equal(article.published_at,null);
assert.equal(sqlite.prepare('SELECT COUNT(*) count FROM sources').get().count,1);
assert.equal(sqlite.prepare('SELECT COUNT(*) count FROM article_tags').get().count,2);
assert.equal(sqlite.prepare("SELECT article_id FROM drive_imports WHERE drive_file_id='a'").get().article_id,article.id);

// 2回目は何もしない。失敗した原稿は、書き直されたら読み直す。
assert.deepEqual(await importDrafts(env),{imported:0,ignored:0,failed:0});
bodies.c=draft('3Dライブ開催のお知らせ','https://example.com/live');
files=files.map(file=>file.id==='c'?{id:'c',modifiedTime:'2'}:file);
assert.deepEqual(await importDrafts(env),{imported:1,ignored:0,failed:0});
assert.equal(sqlite.prepare('SELECT COUNT(*) count FROM articles').get().count,2);
// 自動公開: 種別にかかわらず公開する
files=[{id:'d',modifiedTime:'1'},{id:'e',modifiedTime:'1'}];
bodies.d=draft('公式グッズの受注が開始','https://example.com/goods');
bodies.e=draft('配信中の発言が波紋を呼ぶ','https://example.com/incident').replace('CATEGORY: 発表','CATEGORY: 騒動');
assert.deepEqual(await importDrafts({...env,AUTO_PUBLISH:'1'}),{imported:2,ignored:0,failed:0});
const statuses=sqlite.prepare("SELECT c.slug,a.status,a.published_at FROM articles a JOIN categories c ON c.id=a.category_id ORDER BY a.id DESC LIMIT 2").all();
assert.equal(statuses.find(row=>row.slug==='announcement').status,'published');
assert.ok(statuses.find(row=>row.slug==='announcement').published_at);
assert.equal(statuses.find(row=>row.slug==='incident').status,'published');

// BODY_MARKDOWN: の行や出典のURLが抜けても補って読む
const broken=draft('行が抜けた原稿','なし').replace('BODY_MARKDOWN:\r\n','');
assert.deepEqual(parseArticle(broken).sources,['https://x.com/example/status/123']);
assert.equal(parseArticle(broken).thumbnailSource,null);

// サムネイルは og:image から保存し、UPDATE はURLと公開日を変えずに差し替える
const stored=new Map();
const bucket={async put(key,bytes){stored.set(key,bytes);}};
const driveFetch=globalThis.fetch;
globalThis.fetch=async url=>{
  const value=String(url);
  if(value==='https://example.com/press')return new Response('<meta content="/img.png" property="og:image">',{headers:{'content-type':'text/html; charset=utf-8'}});
  if(value==='https://example.com/img.png')return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'image/png'}});
  return driveFetch(url);
};
const withThumbnail=text=>text.replace('BODY_MARKDOWN:','THUMBNAIL_SOURCE: https://example.com/press\r\nBODY_MARKDOWN:');
files=[{id:'f',modifiedTime:'1'}];
bodies.f=withThumbnail(draft('周年記念ライブの詳細が公開','https://example.com/anniversary'));
assert.deepEqual(await importDrafts({...env,AUTO_PUBLISH:'1',NEWS_IMAGES:bucket}),{imported:1,ignored:0,failed:0});
const created=sqlite.prepare('SELECT * FROM articles ORDER BY id DESC LIMIT 1').get();
assert.match(created.thumbnail_key,/^articles\/drive-.+\.png$/);
assert.ok(stored.has(created.thumbnail_key));

const update=draft('周年記念ライブの追加情報','https://example.com/anniversary-2').replace('TITLE:',`ARTICLE_ACTION: UPDATE\r\nTARGET_ARTICLE_ID: https://news.vtooldock.com/articles/${created.slug}\r\nTITLE:`);
files=[{id:'g',modifiedTime:'1'}];bodies.g=update;
assert.deepEqual(await importDrafts(env),{imported:0,ignored:1,failed:0}); // 下書き運用では公開中の記事を書き換えない
files=[{id:'h',modifiedTime:'1'}];bodies.h=update;
assert.deepEqual(await importDrafts({...env,AUTO_PUBLISH:'1'}),{imported:1,ignored:0,failed:0});
const updated=sqlite.prepare('SELECT * FROM articles WHERE id=?').get(created.id);
assert.equal(updated.title,'周年記念ライブの追加情報');
assert.equal(updated.slug,created.slug);
assert.equal(updated.published_at,created.published_at);
assert.equal(updated.thumbnail_key,created.thumbnail_key);
assert.deepEqual(sqlite.prepare('SELECT url FROM sources WHERE article_id=?').all(created.id).map(row=>row.url),['https://example.com/anniversary-2']);
console.log('drive import: ok');

const sample=readFileSync('docs/muse-vtuber-prompt.md','utf8').replace(/\r\n/g,'\n').match(/^<VTNEWS_ARTICLE>$[\s\S]*?^<\/VTNEWS_ARTICLE>$/m)[0].replace('CATEGORY: 話題 / 賛否両論 / 騒動 / 活動休止・卒業 / 発表 / その他 のどれか1つ','CATEGORY: 話題').replace('20〜45字のタイトル','見本のタイトル').replace('https://出典1のURL','https://example.com/1').replace('https://出典2のURL','https://example.com/2').replace('サムネイルにする画像があるページのURL。なければ NONE','NONE');
const example=parseArticle(sample);
assert.equal(example.title,'見本のタイトル');
assert.equal(example.updateSlug,null);
assert.equal(example.thumbnailSource,null);
assert.deepEqual(example.sources,['https://example.com/1','https://example.com/2']);
console.log('prompt sample: ok');

// 指定の入稿フォーマット（CATEGORY・TAGSの行なし）と、本文の画像・Xの埋め込み
const manual=['<VTNEWS_ARTICLE>','ARTICLE_ACTION: CREATE','TARGET_ARTICLE_ID: NONE','CONFIDENCE: HIGH','REASON: 確認のため','POLL_QUESTION: これは必要だと思いますか？','ADMIN_NOTE: 見守ります。','TITLE: スクリーンショット付きの原稿','SUMMARY: 要約です。','THUMBNAIL_SOURCE: NONE','<IMAGE>','MIME_TYPE: image/png','BASE64: NONE','</IMAGE>','BODY_MARKDOWN:','冒頭の段落。','[[IMG]]','## 反応','https://x.com/example/status/456','出典','https://example.com/screenshot','</VTNEWS_ARTICLE>'].join('\n');
for(const [id,mimeType] of [['i',undefined],['j','application/vnd.openxmlformats-officedocument.wordprocessingml.document']]){
  files=[{id,modifiedTime:'1',mimeType}];
  bodies[id]=id==='i'?manual:manual.replace('スクリーンショット付きの原稿','アップロードされたワード文書の確認').replace('example.com/screenshot','example.com/word');
  stored.clear();
  assert.deepEqual(await importDrafts({...env,AUTO_PUBLISH:'1',NEWS_IMAGES:bucket}),{imported:1,ignored:0,failed:0});
  const row=sqlite.prepare('SELECT * FROM articles ORDER BY id DESC LIMIT 1').get();
  assert.equal(row.status,'published');
  assert.equal(row.thumbnail_key,null);
  assert.equal(row.poll_question,'これは必要だと思いますか？');
  assert.equal(row.admin_note,'見守ります。');
  assert.equal(stored.size,1);
  const [key]=stored.keys();
  assert.ok(row.content.includes('<img src="/images/'+key+'"'));
  assert.ok(row.content.includes('<blockquote class="twitter-tweet">'));
  assert.ok(!row.content.includes('BASE64'));
  // 記事ページの無害化を通しても画像と埋め込みが残る
  const out=join(tmpdir(),'vtnews-markdown.cjs');
  await build({entryPoints:['src/lib/news.ts'],bundle:true,outfile:out,platform:'node',format:'cjs',logLevel:'silent'});
  const shown=createRequire(import.meta.url)(out).markdown(row.content);
  assert.ok(shown.includes('<img src="/images/'+key+'"'),shown);
  assert.ok(shown.includes('<blockquote class="twitter-tweet">'),shown);
}
console.log('inline images: ok');

// スラッグ・番号でも更新先を指定できる
const base=draft('更新先の指定を確かめる原稿','https://example.com/target').replace('TITLE:','ARTICLE_ACTION: UPDATE\r\nTARGET_ARTICLE_ID: ID\r\nTITLE:');
assert.equal(parseArticle(base.replace('ID: ID','ID: vt-d4869362b6a871ff')).updateSlug,'vt-d4869362b6a871ff');
assert.equal(parseArticle(base.replace('ID: ID','ID: 16')).updateSlug,'16');
const target=sqlite.prepare("SELECT id,slug FROM articles WHERE status='published' ORDER BY id DESC LIMIT 1").get();
for(const [file,key] of [['s',target.slug],['n',String(target.id)]]){
  files=[{id:file,modifiedTime:'1'}];bodies[file]=base.replace('ID: ID','ID: '+key).replace('確かめる原稿','確かめる原稿'+file);
  assert.deepEqual(await importDrafts({...env,AUTO_PUBLISH:'1'}),{imported:1,ignored:0,failed:0});
  assert.equal(sqlite.prepare('SELECT title FROM articles WHERE id=?').get(target.id).title,'更新先の指定を確かめる原稿'+file);
}
console.log('update target: ok');

// サムネイルだけの UPDATE は、本文と出典がなくても通り、本文の書き換えにはしない
const thumbOnly=parseArticle('<VTNEWS_ARTICLE>\nARTICLE_ACTION: UPDATE\nTARGET_ARTICLE_ID: vt-abc\nTITLE: t\nSUMMARY: s\nTHUMBNAIL_SOURCE: https://example.com/p\nBODY_MARKDOWN:\nサムネイル差し替えのみ。本文の変更なし。\n</VTNEWS_ARTICLE>');
assert.equal(thumbOnly.thumbnailOnly,true);
assert.equal(thumbOnly.updateSlug,'vt-abc');
assert.equal(parsed.thumbnailOnly,false);
assert.throws(()=>parseArticle('<VTNEWS_ARTICLE>\nTITLE: t\nSUMMARY: s\nTHUMBNAIL_SOURCE: https://example.com/p\nBODY_MARKDOWN:\n本文の変更なし\n</VTNEWS_ARTICLE>'),/出典/);
console.log('thumbnail-only ok');
