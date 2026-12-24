import { useEffect, useMemo, useState } from 'react';

type TemplateKind = '概要欄' | '固定コメント' | '告知メモ' | '配信ルール';
type SavedTemplate = { id: string; name: string; kind: TemplateKind; content: string };

const storageKey = 'vtooldock-saved-templates';
const steps = [
  { title: '企画を決める', description: '配信内容と参加条件を決めます。', href: '/vtuber/stream-idea-generator/', label: '企画お題を開く' },
  { title: 'タイトル・サムネイルを作る', description: '視聴者が最初に見る内容を整えます。', href: '/vtuber/stream-title-generator/', label: 'タイトルを作る' },
  { title: '予定と告知を作る', description: '日時、URL、タグをそろえて告知します。', href: '/vtuber/stream-announcement-generator/', label: '告知文を作る' },
  { title: 'OBSと音声を確認する', description: 'テスト録画で画面と音を確認します。', href: '/vtuber/pre-stream-checklist/', label: 'チェックリストを開く' },
];

const copy = async (content: string) => { if (content) await navigator.clipboard.writeText(content); };

export default function StreamSetup() {
  const [completed, setCompleted] = useState<boolean[]>(() => Array(steps.length).fill(false));
  const [templates, setTemplates] = useState<SavedTemplate[]>([]);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<TemplateKind>('概要欄');
  const [content, setContent] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setTemplates(JSON.parse(saved));
    } catch { setNotice('保存済みテンプレートを読み込めませんでした。'); }
  }, []);

  const persist = (next: SavedTemplate[]) => {
    setTemplates(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };
  const done = useMemo(() => completed.filter(Boolean).length, [completed]);
  const save = () => {
    if (!name.trim() || !content.trim()) { setNotice('テンプレート名と内容を入力してください。'); return; }
    persist([{ id: crypto.randomUUID(), name: name.trim(), kind, content: content.trim() }, ...templates]);
    setName(''); setContent(''); setNotice('このブラウザに保存しました。');
  };

  return <div className="setup-tool">
    <section className="setup-progress" aria-label="配信準備の進行状況"><div><span>配信準備の進行状況</span><strong>{done} / {steps.length}</strong></div><div className="progress-track"><span style={{ width: `${done / steps.length * 100}%` }} /></div></section>
    <ol className="setup-steps">{steps.map((step, index) => <li className={completed[index] ? 'done' : ''} key={step.title}><label><input type="checkbox" checked={completed[index]} onChange={(event) => setCompleted(completed.map((value, itemIndex) => itemIndex === index ? event.target.checked : value))} /><span>{String(index + 1).padStart(2, '0')}</span></label><div><h2>{step.title}</h2><p>{step.description}</p><a href={step.href}>{step.label} →</a></div></li>)}</ol>
    <section className="template-manager"><div><span className="eyebrow">SAVED TEMPLATES</span><h2>よく使う文章を保存</h2><p>概要欄、固定コメント、告知メモ、配信ルールをこのブラウザ内に保存できます。</p></div><div className="template-form"><label>テンプレート名<input value={name} onChange={(event) => setName(event.target.value)} placeholder="例：参加型ゲーム用ルール" /></label><label>種類<select value={kind} onChange={(event) => setKind(event.target.value as TemplateKind)}><option>概要欄</option><option>固定コメント</option><option>告知メモ</option><option>配信ルール</option></select></label><label>内容<textarea rows={5} value={content} onChange={(event) => setContent(event.target.value)} placeholder="コピーして各ツールや配信ページへ使う文章" /></label><button className="button primary" onClick={save}>この端末に保存</button>{notice && <p className="message">{notice}</p>}</div><div className="saved-template-list">{templates.length ? templates.map((template) => <article key={template.id}><span>{template.kind}</span><h3>{template.name}</h3><p>{template.content}</p><div><button className="button" onClick={() => { copy(template.content); setNotice('テンプレートをコピーしました。'); }}>コピー</button><button className="button" onClick={() => persist(templates.filter((item) => item.id !== template.id))}>削除</button></div></article>) : <p className="empty-result">まだテンプレートは保存されていません。</p>}</div></section>
  </div>;
}
