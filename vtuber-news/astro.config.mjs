import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://news.vtooldock.com',
  output: 'server',
  adapter: cloudflare(),
  integrations: [react()],
});
