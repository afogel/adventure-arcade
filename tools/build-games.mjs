/**
 * Builds each game into the single self-contained HTML document the cabinet serves.
 *
 * A game's source is src/games/<slug>/index.html (markup and styles) plus whatever it pulls in:
 *   <link rel="stylesheet" href="../engine/font.css">   is inlined as a <style>
 *   <script type="module" src="./main.ts"></script>      is bundled (with its imports: the shared
 *                                                       engine, the game's generated assets.js)
 *                                                       into one minified inline <script>
 * so the served game still makes no network requests.
 *
 * Used by the Vite plugin below (the arcade imports `virtual:arcade-games`) and by
 * tools/game-replay.mjs.
 */
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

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

/** The game's served HTML, as one string. */
export async function buildGame(slug) {
  const dir = join(GAMES_DIR, slug);
  let html = await readFile(join(dir, 'index.html'), 'utf8');
  html = await replaceAsync(html, LINK, async (_m, href) => {
    const css = await readFile(resolve(dir, href), 'utf8');
    return `<style>\n${css.trim()}\n</style>`;
  });
  html = await replaceAsync(
    html,
    SCRIPT,
    async (_m, src) => `<script>${await bundle(resolve(dir, src))}</script>`,
  );
  return html;
}

const VIRTUAL = 'virtual:arcade-games';
const RESOLVED = `\0${VIRTUAL}`;

/** Vite plugin: `import games from 'virtual:arcade-games'` gives `{ [slug]: html }`. */
export function arcadeGames() {
  return {
    name: 'arcade-games',
    resolveId(id) {
      return id === VIRTUAL ? RESOLVED : null;
    },
    async load(id) {
      if (id !== RESOLVED) return null;
      const games = {};
      for (const slug of await gameSlugs()) games[slug] = await buildGame(slug);
      this.addWatchFile(GAMES_DIR);
      return `export default ${JSON.stringify(games)};`;
    },
    handleHotUpdate({ file, server }) {
      if (!file.startsWith(GAMES_DIR)) return;
      const mod = server.moduleGraph.getModuleById(RESOLVED);
      if (mod) server.moduleGraph.invalidateModule(mod);
    },
  };
}
