import { useEffect, useState, type ClipboardEvent, type DragEvent } from 'react';
import Cropper, { type Area } from 'react-easy-crop';

type Props = { label: string; ratios?: Array<{ label: string; value?: number }>; onReady: (file: File) => void };

async function cropImage(source: string, area: Area) {
  const image = new Image(); image.src = source; await image.decode();
  const canvas = document.createElement('canvas'); canvas.width = area.width; canvas.height = area.height;
  const context = canvas.getContext('2d')!; context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
  return new Promise<File>((resolve) => canvas.toBlob((blob) => resolve(new File([blob!], `image-${Date.now()}.jpg`, { type: 'image/jpeg' })), 'image/jpeg', .9));
}

export default function CropUploader({ label, ratios = [{ label: '自由' }], onReady }: Props) {
  const [source, setSource] = useState<string>(); const [original, setOriginal] = useState<File>(); const [editing, setEditing] = useState(false); const [area, setArea] = useState<Area>(); const [ratio, setRatio] = useState<number | undefined>(ratios[0]?.value); const [zoom, setZoom] = useState(1); const [crop, setCrop] = useState({ x: 0, y: 0 }); const [error, setError] = useState('');
  useEffect(() => () => { if (source) URL.revokeObjectURL(source); }, [source]);
  const choose = (file?: File) => { if (!file) return; if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { setError('PNG / JPEG / WebP、5MB以下の画像を選択してください。'); return; } setError(''); setOriginal(file); setArea(undefined); setRatio(ratios[0]?.value); setZoom(1); setCrop({ x: 0, y: 0 }); setSource(URL.createObjectURL(file)); setEditing(false); };
  const paste = (event: ClipboardEvent<HTMLDivElement>) => { const file = [...event.clipboardData.files].find(item => item.type.startsWith('image/')); if (!file) return; event.preventDefault(); choose(file); };
  const drop = (event: DragEvent<HTMLDivElement>) => { event.preventDefault(); choose(event.dataTransfer.files[0]); };
  const apply = async () => { if (!source || !area) return; onReady(await cropImage(source, area)); setSource(undefined); };
  return <div className="crop-uploader"><div className="paste-zone" tabIndex={0} onPaste={paste} onDragOver={event => event.preventDefault()} onDrop={drop}><label>{label}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => { choose(event.target.files?.[0]); event.target.value = ''; }} /></label><span>ドラッグ＆ドロップ、または Ctrl + V で貼り付け</span></div>{error && <p className="crop-error">{error}</p>}{source && <div className="crop-dialog">{editing ? <div className="crop-stage"><Cropper image={source} crop={crop} zoom={zoom} aspect={ratio} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_, pixels) => setArea(pixels)} /></div> : <div className="original-preview"><img src={source} alt="選択した画像の全体プレビュー" /></div>}<div className="crop-tools">{editing && <><div className="ratio-buttons">{ratios.map(item => <button type="button" className={ratio === item.value ? 'selected' : ''} onClick={() => setRatio(item.value)}>{item.label}</button>)}</div><label>拡大<input type="range" min="1" max="3" step=".05" value={zoom} onChange={event => setZoom(Number(event.target.value))} /></label></>}<button type="button" className="primary" onClick={() => { if (original) onReady(original); setSource(undefined); }}>元画像をそのまま追加</button>{editing ? <button type="button" onClick={apply}>切り抜いて追加</button> : <button type="button" onClick={() => setEditing(true)}>切り抜きを開く</button>}<button type="button" onClick={() => setSource(undefined)}>キャンセル</button></div></div>}</div>;
}
