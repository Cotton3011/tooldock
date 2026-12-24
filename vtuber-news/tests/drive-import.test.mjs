import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
const load=async path=>{const result=await build({entryPoints:[path],bundle:true,write:false,platform:'node',format:'esm'});return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));};
const {importDrafts}=await load('importer/index.ts');
const {parseArticle}=await load('importer/parse.ts');

const sqlite=new DatabaseSync(':memory:');
for(const name of ['0001_news_schema.sql','0003_comments.sql','0005_writers.sql','0008_drive_imports.sql']) sqlite.exec(readFileSync(`migrations/${name}`,'utf8'));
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
assert.throws(()=>parseArticle(draft('出典なし','')),/出典/);

let files=[{id:'a',modifiedTime:'1'},{id:'b',modifiedTime:'1'},{id:'c',modifiedTime:'1'}];
const bodies={a:draft('新衣装の公開が決定','https://example.com/news'),b:draft('別の題名だが出典が同じ','https://example.com/news'),c:'壊れた原稿'};
globalThis.fetch=async url=>{
  const value=String(url);
  if(value.includes('oauth2'))return Response.json({access_token:'t'});
  const match=value.match(/files\/([^/]+)\/export/);
  return match?new Response(bodies[match[1]]):Response.json({files});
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
// 自動公開: 発表は公開、騒動は下書きのまま
files=[{id:'d',modifiedTime:'1'},{id:'e',modifiedTime:'1'}];
bodies.d=draft('公式グッズの受注が開始','https://example.com/goods');
bodies.e=draft('配信中の発言が波紋を呼ぶ','https://example.com/incident').replace('CATEGORY: 発表','CATEGORY: 騒動');
assert.deepEqual(await importDrafts({...env,AUTO_PUBLISH:'1'}),{imported:2,ignored:0,failed:0});
const statuses=sqlite.prepare("SELECT c.slug,a.status,a.published_at FROM articles a JOIN categories c ON c.id=a.category_id ORDER BY a.id DESC LIMIT 2").all();
assert.equal(statuses.find(row=>row.slug==='announcement').status,'published');
assert.ok(statuses.find(row=>row.slug==='announcement').published_at);
assert.equal(statuses.find(row=>row.slug==='incident').status,'draft');
console.log('drive import: ok');
