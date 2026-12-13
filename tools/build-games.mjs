/**
 * Builds each game into the single self-contained HTML document the cabinet serves.
 *
 * A game's source is src/games/<slug>/index.html (markup and styles) plus whatever it pulls in:
 *   <link rel="stylesheet" href="../engine/font.css">   is inlined as a <style>
 *   <script type="module" src="./main.ts"></script>      is bundled (with its imports: the shared
 *                                                       engine, the game's generated assets.js)
 *                                                       into one minified inline <script>
 * so the served game still makes no network requests. Every <style> (the inlined sheets and the
 * page's own) is minified too. The markup is left as written: its white space is part of what
 * the game shows and translates, and squeezing it saves about 100 bytes a game once compressed.
 *
 * Used by the Vite plugin below (the arcade imports `virtual:arcade-games`) and by
 * tools/game-replay.mjs.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build, transform } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const GAMES_DIR = join(ROOT, 'src/games');

export async function gameSlugs() {
  const entries = await readdir(GAMES_DIR, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && existsSync(join(GAMES_DIR, e.name, 'index.html')))
    .map((e) => e.name)
    .sort();
}

const LINK = /<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/gu;
const SCRIPT = /<script\s+type="module"\s+src="([^"]+)"\s*><\/script>/gu;
const STYLE = /<style>([\s\S]*?)<\/style>/gu;

async function replaceAsync(text, pattern, fn) {
  const jobs = [];
  text.replace(pattern, (...m) => {
    jobs.push(fn(...m));
    return '';
  });
  const out = await Promise.all(jobs);
  let i = 0;
  return text.replace(pattern, () => out[i++]);
}

async function bundle(entry) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2019',
    minify: true,
    charset: 'utf8',
    legalComments: 'none',
    logLevel: 'silent',
  });
  return result.outputFiles[0].text.replace(/<\/script/giu, '<\\/script').trimEnd();
}

/** Comments and white space out, values in their shortest form; the rules stay as written. */
async function minifyCss(css) {
  const result = await transform(css, {
    loader: 'css',
    minify: true,
    charset: 'utf8',
    legalComments: 'none',
    logLevel: 'silent',
  });
  return result.code.trim();
}

/** The game's served HTML, as one string. */
export async function buildGame(slug) {
  const dir = join(GAMES_DIR, slug);
  let html = await readFile(join(dir, 'index.html'), 'utf8');
  html = await replaceAsync(html, LINK, async (_m, href) => {
    const css = await readFile(resolve(dir, href), 'utf8');
    return `<style>${css}</style>`;
  });
  html = await replaceAsync(
    html,
    STYLE,
    async (_m, css) => `<style>${await minifyCss(css)}</style>`,
  );
  html = await replaceAsync(
    html,
    SCRIPT,
    async (_m, src) => `<script>${await bundle(resolve(dir, src))}</script>`,
  );
  return html;
}

const VIRTUAL = 'virtual:arcade-games';
const RESOLVED = `\0${VIRTUAL}`;

/** Names the exact bytes of a built game, so a browser that has them is told "not modified". */
export function gameEtag(html) {
  return `W/"${createHash('sha256').update(html).digest('base64url').slice(0, 22)}"`;
}

/**
 * Vite plugin: `import games, { etags } from 'virtual:arcade-games'` gives `{ [slug]: html }`
 * and `{ [slug]: etag }`.
 */
export function arcadeGames() {
  return {
    name: 'arcade-games',
    resolveId(id) {
      return id === VIRTUAL ? RESOLVED : null;
    },
    async load(id) {
      if (id !== RESOLVED) return null;
      const games = {};
      const etags = {};
      for (const slug of await gameSlugs()) {
        games[slug] = await buildGame(slug);
        etags[slug] = gameEtag(games[slug]);
      }
      this.addWatchFile(GAMES_DIR);
      return `export default ${JSON.stringify(games)};\nexport const etags = ${JSON.stringify(etags)};`;
    },
    handleHotUpdate({ file, server }) {
      if (!file.startsWith(GAMES_DIR)) return;
      const mod = server.moduleGraph.getModuleById(RESOLVED);
      if (mod) server.moduleGraph.invalidateModule(mod);
    },
  };
}
