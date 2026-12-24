import type { APIRoute } from 'astro';
import { saveWriterArticle } from '../../../../lib/writer-articles';
export const POST: APIRoute = saveWriterArticle;
