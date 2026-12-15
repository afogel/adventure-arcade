#!/usr/bin/env node
/**
 * Kabanzai!'s cover (public/covers/kabanzai.png), drawn by the game's own code: a suitcase on the
 * tatami, packed to the lid. The game has no picture sheets, so this is its only built picture.
 *
 *   node tools/build-kabanzai-cover.mjs
 */
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

/* Runs in the page: `art` and `rules` are the game's modules. */
const PAINT = `
  import { CELL, LIFT, drawPile, drawShell } from './art';
  import { KINDS, packOnce } from './rules';
  // the same suitcase every time
  let a = 20261215;
  const random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const size = { w: 5, d: 5, h: 3 };
  let best = packOnce([size], KINDS, 75, random);
  for (let go = 0; go < 20; go++) {
    const made = packOnce([size], KINDS, 75, random);
    if (made.cells > best.cells) best = made;
  }
  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const SCALE = 3, W = canvas.width / SCALE;
  ctx.scale(SCALE, SCALE);
  const box = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  box('#b7b07a', 0, 0, W, W);
  for (let row = 0; row * 32 - 10 < W; row++) {
    const y = row * 32 - 10;
    box('#7e7a4c', 0, y, W, 1);
    for (let x = row % 2 === 0 ? 0 : -40; x < W; x += 80) box('#7e7a4c', x, y, 1, 32);
    for (let line = 4; line < 32; line += 4) box('#aaa36f', 0, y + line, W, 1);
  }
  const left = Math.round((W - size.w * CELL) / 2);
  const top = Math.round((W - size.d * CELL + size.h * LIFT) / 2) + 2;
  drawShell(ctx, 'case', size, left, top);
  const shown = best.bags[0].packed.map((thing) => ({
    kind: thing.kind,
    cells: thing.cells.map(([x, y, z]) => [thing.x + x, thing.y + y, thing.z + z]),
  }));
  drawPile(ctx, shown, left, top);
  document.title = 'done';
`;

const bundled = await build({
  stdin: { contents: PAINT, resolveDir: join(ROOT, 'src/games/kabanzai'), loader: 'ts' },
  bundle: true,
  format: 'iife',
  write: false,
  logLevel: 'warning',
});
const { chromium } = require('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(
    `<canvas width="320" height="320"></canvas><script>${bundled.outputFiles[0].text}</script>`,
  );
  await page.waitForFunction(() => document.title === 'done');
  const png = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
  const out = join(ROOT, 'public/covers/kabanzai.png');
  await writeFile(out, Buffer.from(png.split(',')[1], 'base64'));
  console.log(`wrote ${out}`);
} finally {
  await browser.close();
}
