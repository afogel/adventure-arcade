import cloudflare from '@astrojs/cloudflare';
import { defineConfig } from 'astro/config';

import { arcadeGames } from './tools/build-games.mjs';

export default defineConfig({
  output: 'server',
  adapter: cloudflare({ imageService: 'passthrough' }),
  // No server-side sessions: players are identified by a token they keep in localStorage.
  session: false,
  devToolbar: { enabled: false },
  vite: {
    // Builds each game (src/games/<slug>/) into the single HTML file the cabinet serves.
    plugins: [arcadeGames()],
    // Tells the offline cache when a new version of the site (games included) is out.
    define: { 'import.meta.env.ARCADE_BUILD': JSON.stringify(new Date().toISOString()) },
    // Fonts stay files. Vite would otherwise paste every font file under 4 KB (the old-format
    // copies, the rarely used ranges) into the stylesheet each page waits for, as base64.
    build: { assetsInlineLimit: (file) => (/\.woff2?$/u.test(file) ? false : undefined) },
  },
});
