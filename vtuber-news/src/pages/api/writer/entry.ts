import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ locals, redirect }) => redirect(locals.writerIdentity?.status === 'approved' ? '/writer' : '/writer/apply', 303);
