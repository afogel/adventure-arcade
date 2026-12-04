import cloudflare from '@astrojs/cloudflare';
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'server',
  adapter: cloudflare({ imageService: 'passthrough' }),
  // No server-side sessions: players are identified by a token they keep in localStorage.
  session: false,
  devToolbar: { enabled: false },
  vite: {
    // Tells the offline cache when a new version of the site (games included) is out.
    define: { 'import.meta.env.ARCADE_BUILD': JSON.stringify(new Date().toISOString()) },
  },
});
