/// <reference types="astro/client" />
type RuntimeEnv = { NEWS_DB: D1Database; NEWS_IMAGES: R2Bucket; ADMIN_EMAILS?: string; COMMENT_ID_SALT?: string; CONTACT_IP_SALT?: string; TURNSTILE_SECRET_KEY?: string; PUBLIC_TURNSTILE_SITE_KEY?: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string };
declare namespace App { interface Locals { runtime: { env: RuntimeEnv }; writerIdentity?: { google_sub: string; email: string; writer_id: number | null; author_name: string | null; status: string | null } } }
