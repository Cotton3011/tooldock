import type { ReactElement } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { trackCopy, trackDownload, trackToolUse } from '../../lib/analytics';
import { activityDays, bingoCells, lines, opaqueBounds, splitTeams } from '../../lib/extras';

const copy = async (id: string, value: string) => { if (!value) return; await navigator.clipboard.writeText(value); trackCopy(id); };
const read = <T,>(key: string, fallback: T): T => { try { const saved = localStorage.getItem(key); return saved ? JSON.parse(saved) as T : fallback; } catch { return fallback; } };
const pad = (value: number) => String(value).padStart(2, '0');
const todayText = () => { const now = new Date(); return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`; };

function ViewerQueue() {
  const [queue, setQueue] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [size, setSize] = useState(3);
  const [rejoin, setRejoin] = useState(false);
  const [history, setHistory] = useState<string[][]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setQueue(read('vtooldock-viewer-queue', [])); setLoaded(true); }, []);
  useEffect(() => { if (loaded) localStorage.setItem('vtooldock-viewer-queue', JSON.stringify(queue)); }, [queue, loaded]);
  const add = () => { const names = lines(draft).filter((name) => !queue.includes(name)); setQueue([...queue, ...names]); setDraft(''); trackToolUse('viewer-queue', 'add'); };
  const playing = queue.slice(0, size);
  const waiting = queue.slice(size);
  const next = () => { setHistory([...history, queue]); setQueue(rejoin ? [...waiting, ...playing] : waiting); };
  return <div className="generator-grid">
    <div className="field-stack">
      <label>参加希望の名前（1行1名）<textarea rows={5} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={'あかり\nしろ\nあお'} /></label>
      <button className="button primary" onClick={add} disabled={!draft.trim()}>順番に追加する</button>
      <div className="input-grid"><label>1回の参加人数<input type="number" min="1" max="50" value={size} onChange={(event) => setSize(Math.max(1, Math.min(50, +event.target.value || 1)))} /></label></div>
      <label className="check-field"><input type="checkbox" checked={rejoin} onChange={(event) => setRejoin(event.target.checked)} /> 終わった人を最後尾に戻す</label>
      <div className="button-row">
        <button className="button primary" onClick={next} disabled={!playing.length}>次の回へ</button>
        <button className="button" onClick={() => { setQueue(history[history.length - 1]); setHistory(history.slice(0, -1)); }} disabled={!history.length}>ひとつ戻す</button>
        <button className="button" onClick={() => { setHistory([...history, queue]); setQueue([]); }} disabled={!queue.length}>すべて消す</button>
      </div>
    </div>
    <div className="field-stack" aria-live="polite">
      <div><div className="field-label"><strong>今の回</strong><span>{playing.length}名</span></div>
        {playing.length ? <ol className="queue-list now">{playing.map((name) => <li key={name}><span>{name}</span><button onClick={() => setQueue(queue.filter((item) => item !== name))} aria-label={`${name}を外す`}>×</button></li>)}</ol> : <p className="empty-result">名前を追加してください</p>}</div>
      <div><div className="field-label"><strong>順番待ち</strong><span>{waiting.length}名</span></div>
        {waiting.length > 0 && <ol className="queue-list">{waiting.map((name) => <li key={name}><span>{name}</span><button onClick={() => setQueue(queue.filter((item) => item !== name))} aria-label={`${name}を外す`}>×</button></li>)}</ol>}</div>
      <button className="button" disabled={!queue.length} onClick={() => copy('viewer-queue', [`今の回：${playing.join('、')}`, waiting.length ? `待ち：${waiting.join('、')}` : ''].filter(Boolean).join('\n'))}>順番をコピー</button>
    </div>
  </div>;
}

function TeamSplitter() {
  const [names, setNames] = useState('');
  const [count, setCount] = useState(2);
  const [teams, setTeams] = useState<string[][]>([]);
  const list = lines(names);
  const text = teams.map((team, index) => `チーム${index + 1}：${team.join('、')}`).join('\n');
  return <div className="generator-grid">
    <div className="field-stack">
      <label>参加者（1行1名）<textarea rows={10} value={names} onChange={(event) => setNames(event.target.value)} placeholder={'あかり\nしろ\nあお\nみどり'} /></label>
      <small>{list.length}名</small>
      <div className="input-grid"><label>チーム数<input type="number" min="2" max="20" value={count} onChange={(event) => setCount(Math.max(2, Math.min(20, +event.target.value || 2)))} /></label></div>
      <button className="button primary" disabled={list.length < 2} onClick={() => { setTeams(splitTeams(list, count)); trackToolUse('team-splitter', 'split'); }}>{teams.length ? 'もう一度分ける' : 'チームに分ける'}</button>
    </div>
    <div className="field-stack" aria-live="polite">
      {teams.length ? <>{teams.map((team, index) => <div className="team-box" key={index}><strong>チーム{index + 1}<span>{team.length}名</span></strong><p>{team.join('、')}</p></div>)}<button className="button" onClick={() => copy('team-splitter', text)}>結果をコピー</button></> : <p className="empty-result">2名以上入力して分けてください</p>}
    </div>
  </div>;
}

function ActivityDays() {
  const [start, setStart] = useState('');
  const [name, setName] = useState('');
  useEffect(() => { const saved = read('vtooldock-activity', { start: '', name: '' }); setStart(saved.start); setName(saved.name); }, []);
  const save = (next: { start: string; name: string }) => { setStart(next.start); setName(next.name); localStorage.setItem('vtooldock-activity', JSON.stringify(next)); };
  const result = activityDays(start, todayText());
  const text = result ? `${name ? `${name}の` : ''}活動${result.days}日目です！\n次の節目：${result.milestones.map((item) => `${item.label}（${item.date}・あと${item.left}日）`).join(' / ')}` : '';
  return <div className="calculator-panel">
    <div className="input-grid"><label>活動を始めた日（デビュー日）<input type="date" value={start} onChange={(event) => save({ start: event.target.value, name })} /></label><label>活動名（任意）<input value={name} maxLength={40} onChange={(event) => save({ start, name: event.target.value })} /></label></div>
    <div aria-live="polite">{result ? <><div className="calculation-result"><span>今日で活動</span><strong>{result.days}日目</strong></div>
      <div className="goal-numbers">{result.milestones.map((item) => <div key={item.label}><span>{item.label}　{item.date}</span><strong>あと{item.left}日</strong></div>)}</div></> : <p className="empty-result">{start ? '今日以前の日付を選んでください' : '開始日を選ぶと、日数と次の節目が出ます'}</p>}</div>
    <div className="button-row"><button className="button primary" disabled={!text} onClick={() => copy('activity-days', text)}>告知用の文章をコピー</button></div>
  </div>;
}

const zones = [
  ['Asia/Seoul', '韓国'], ['Asia/Shanghai', '中国・台湾'], ['Asia/Jakarta', 'インドネシア'], ['Europe/London', 'イギリス'],
  ['Europe/Paris', '中欧'], ['America/New_York', 'アメリカ東部'], ['America/Los_Angeles', 'アメリカ西部'], ['Australia/Sydney', 'オーストラリア東部'],
] as const;

function TimezoneConverter() {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('20:00');
  useEffect(() => { setDate(todayText()); }, []);
  const rows = useMemo(() => {
    const start = new Date(`${date}T${time}:00+09:00`);
    if (Number.isNaN(start.getTime())) return [];
    return zones.map(([zone, label]) => ({ label, text: new Intl.DateTimeFormat('ja-JP', { timeZone: zone, month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(start) }));
  }, [date, time]);
  const text = rows.length ? [`JST ${date} ${time}`, ...rows.map((row) => `${row.label}: ${row.text}`)].join('\n') : '';
  return <div className="calculator-panel">
    <div className="input-grid"><label>配信日（日本時間）<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><label>開始時刻（日本時間）<input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label></div>
    <dl className="zone-list" aria-live="polite">{rows.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.text}</dd></div>)}</dl>
    <div className="button-row"><button className="button primary" disabled={!text} onClick={() => copy('timezone-converter', text)}>一覧をコピー</button></div>
  </div>;
}

const bingoSample = ['初見さんが来る', '噛む', '水を飲む', '笑いすぎる', '機材トラブル', '「やばい」と言う', 'スパチャを読む', 'ゲームオーバー', '神プレイ', 'くしゃみ', '名前を読み間違える', '脱線する', '歌い出す', '伝説の一言', '寝落ち宣言', '猫の声', 'ミュート芸', '時間を忘れる', '同じ話をする', '絶叫', '告知を忘れる', 'リスナーに教わる', '延長する', 'おつかれさま'];

function drawBingo(canvas: HTMLCanvasElement, title: string, cells: string[], size: number, color: string) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.fillStyle = '#fff'; context.fillRect(0, 0, 1080, 1180);
  context.fillStyle = color; context.fillRect(0, 0, 1080, 140);
  context.fillStyle = '#fff'; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.font = 'bold 56px sans-serif'; context.fillText(title || '配信ビンゴ', 540, 72, 1000);
  const cell = 1000 / size;
  cells.forEach((label, index) => {
    const x = 40 + (index % size) * cell, y = 160 + Math.floor(index / size) * cell;
    context.fillStyle = label === 'FREE' ? color : '#fff'; context.fillRect(x, y, cell, cell);
    context.strokeStyle = '#161616'; context.lineWidth = 4; context.strokeRect(x, y, cell, cell);
    context.fillStyle = label === 'FREE' ? '#fff' : '#161616';
    const fontSize = Math.round(cell / 7);
    context.font = `bold ${fontSize}px sans-serif`;
    // マスの幅で折り返す
    const rows: string[] = [''];
    for (const char of Array.from(label)) {
      if (context.measureText(rows[rows.length - 1] + char).width > cell - 24 && rows[rows.length - 1]) rows.push('');
      rows[rows.length - 1] += char;
    }
    rows.slice(0, 4).forEach((row, line, all) => context.fillText(row, x + cell / 2, y + cell / 2 + (line - (all.length - 1) / 2) * fontSize * 1.25));
  });
}

function BingoCard() {
  const [title, setTitle] = useState('今日の配信ビンゴ');
  const [items, setItems] = useState(bingoSample.join('\n'));
  const [size, setSize] = useState(5);
  const [free, setFree] = useState(true);
  const [color, setColor] = useState('#d0021b');
  const [seed, setSeed] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const card = useMemo(() => bingoCells(lines(items), size, free), [items, size, free, seed]);
  useEffect(() => { if (canvas.current) drawBingo(canvas.current, title, card.cells ?? [], size, color); }, [card, title, size, color]);
  const download = () => { const link = document.createElement('a'); link.href = canvas.current?.toDataURL('image/png') ?? ''; link.download = 'stream-bingo.png'; link.click(); trackDownload('bingo-card', 'png'); };
  return <div className="thumbnail-editor">
    <div className="field-stack">
      <label>タイトル<input value={title} maxLength={30} onChange={(event) => setTitle(event.target.value)} /></label>
      <label>マスに入れる言葉（1行1件）<textarea rows={10} value={items} onChange={(event) => setItems(event.target.value)} /></label>
      <div className="input-grid"><label>マス数<select value={size} onChange={(event) => setSize(+event.target.value)}><option value="3">3×3</option><option value="4">4×4</option><option value="5">5×5</option></select></label><label>色<input type="color" value={color} onChange={(event) => setColor(event.target.value)} /></label></div>
      <label className="check-field"><input type="checkbox" checked={free} onChange={(event) => setFree(event.target.checked)} /> 中央をFREEにする（3×3・5×5）</label>
      {!card.cells && <p className="message error">言葉が足りません。{card.needed}件以上入力してください。</p>}
      <div className="button-row"><button className="button" disabled={!card.cells} onClick={() => setSeed(seed + 1)}>並びを変える</button><button className="button primary" disabled={!card.cells} onClick={download}>PNGを保存</button></div>
    </div>
    <div className="thumbnail-preview"><canvas ref={canvas} width="1080" height="1180" className="schedule-canvas" aria-label="ビンゴカードのプレビュー" /></div>
  </div>;
}

function TransparentTrimmer() {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [margin, setMargin] = useState(0);
  const [info, setInfo] = useState('');
  const [name, setName] = useState('image');
  const canvas = useRef<HTMLCanvasElement>(null);
  const load = (file?: File) => {
    if (!file?.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const next = new Image();
    next.onload = () => { setImage(next); setName(file.name.replace(/\.[^.]+$/, '')); URL.revokeObjectURL(url); };
    next.onerror = () => { setInfo('画像を読み込めませんでした。'); URL.revokeObjectURL(url); };
    next.src = url;
  };
  const bounds = useMemo(() => {
    if (!image) return null;
    const work = document.createElement('canvas');
    work.width = image.width; work.height = image.height;
    const context = work.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0);
    return opaqueBounds(context.getImageData(0, 0, work.width, work.height).data, work.width, work.height);
  }, [image]);
  useEffect(() => {
    const target = canvas.current;
    if (!target || !image) return;
    if (!bounds) { setInfo('画像全体が透明です。'); return; }
    target.width = bounds.width + margin * 2; target.height = bounds.height + margin * 2;
    target.getContext('2d')?.drawImage(image, bounds.x, bounds.y, bounds.width, bounds.height, margin, margin, bounds.width, bounds.height);
    setInfo(`${image.width}×${image.height} → ${target.width}×${target.height}${bounds.width === image.width && bounds.height === image.height ? '（透明な余白はありませんでした）' : ''}`);
  }, [image, bounds, margin]);
  const download = () => canvas.current?.toBlob((blob) => { if (!blob) return; const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${name}-trimmed.png`; link.click(); URL.revokeObjectURL(link.href); trackDownload('transparent-trimmer', 'png'); }, 'image/png');
  return <div className="image-layout">
    <label className="dropzone"><input type="file" accept="image/png,image/webp,image/gif" onChange={(event) => load(event.target.files?.[0])} /><strong>透過画像（PNG・WebP）を選択</strong><small>画像は外部へ送信されません</small></label>
    {info && <p className="source-size" role="status">{info}</p>}
    {image && bounds && <><div className="input-grid"><label>まわりに残す余白（px）<input type="number" min="0" max="500" value={margin} onChange={(event) => setMargin(Math.max(0, Math.min(500, +event.target.value || 0)))} /></label></div><div className="button-row"><button className="button primary" onClick={download}>PNGを保存</button></div></>}
    <div className="checker" hidden={!image || !bounds}><canvas ref={canvas} /></div>
  </div>;
}

export const extraTools: Record<string, () => ReactElement> = {
  'viewer-queue': ViewerQueue,
  'team-splitter': TeamSplitter,
  'activity-days': ActivityDays,
  'timezone-converter': TimezoneConverter,
  'bingo-card': BingoCard,
  'transparent-trimmer': TransparentTrimmer,
};
