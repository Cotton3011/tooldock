import type { APIRoute } from 'astro';
import { json } from '../../../lib/writer-auth';
export const POST: APIRoute = async ({request,locals}) => {
  if (Number(request.headers.get('content-length')) > 6*1024*1024) return json({error:'画像は5MB以下にしてください。'},413);
  const form=await request.formData(); const file=form.get('file');
  if (!(file instanceof File) || file.size > 5*1024*1024) return json({error:'画像は5MB以下にしてください。'},400);
  const bytes=new Uint8Array(await file.arrayBuffer());
  const png=bytes[0]===137 && bytes[1]===80 && bytes[2]===78 && bytes[3]===71;
  const jpg=bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  const webp=new TextDecoder().decode(bytes.slice(0,4))==='RIFF' && new TextDecoder().decode(bytes.slice(8,12))==='WEBP';
  const ext=png?'png':jpg?'jpg':webp?'webp':null;
  if (!ext) return json({error:'PNG・JPEG・WebPのみ利用できます。'},400);
  const key=`writers/${locals.writerIdentity!.writer_id}/${crypto.randomUUID()}.${ext}`;
  await locals.runtime.env.NEWS_IMAGES.put(key,bytes,{httpMetadata:{contentType:ext==='jpg'?'image/jpeg':`image/${ext}`}});
  return json({key,url:`/images/${key}`},201);
};
