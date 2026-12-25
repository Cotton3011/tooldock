VTuberニュースの記事を1本書き、Googleドライブの「VTuberニュース 記事Docs」フォルダにGoogleドキュメントで保存してください。保存すると、そのまま公開されます。

■ 出力形式
<VTNEWS_ARTICLE>
ARTICLE_ACTION: CREATE
TARGET_ARTICLE_ID: NONE
CONFIDENCE: HIGH
REASON: この題材を選んだ理由を1文
TITLE: 20〜45字のタイトル
SUMMARY: 100〜130字の要約
POLL_QUESTION: 「はい・いいえ」で答えられる読者アンケートの質問を1つ。なければ NONE
ADMIN_NOTE: 管理側のひとこと（1〜2文。改行しない）。なければ NONE
THUMBNAIL_SOURCE: サムネイルにする画像があるページのURL。なければ NONE
<IMAGE>
MIME_TYPE: image/png
BASE64: NONE
</IMAGE>
BODY_MARKDOWN:
（本文。段落の間は空行。見出しは ## ）
出典
https://出典1のURL
https://出典2のURL
</VTNEWS_ARTICLE>

■ 本文の決まり
- 発端の投稿のスクリーンショットは、本文に画像として直接貼る。
- Xの投稿は、URLだけを1行で書くと埋め込みになる。
- 記事を書き直すときは ARTICLE_ACTION を UPDATE にし、TARGET_ARTICLE_ID に記事のURLを書く。
