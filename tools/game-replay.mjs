#!/usr/bin/env node
/**
 * Deterministic replay test for the games.
 *
 *   node tools/game-replay.mjs check [slug...]           compare each built game with its recording
 *   node tools/game-replay.mjs record [slug...]          re-record (after an intended gameplay change)
 *   node tools/game-replay.mjs record --from <dir> ...   record from <dir>/<slug>.html instead
 *   node tools/game-replay.mjs perf [slug...]            CPU time per frame, built game vs --from <dir>
 *
 * Each game is loaded in headless Chromium with Math.random seeded, time frozen and advanced one
 * 60 fps frame at a time, sound stubbed, and a seeded stream of taps, swipes, key presses and
 * level/again button presses fed in. Every 30 frames it fingerprints every canvas's pixels and
 * the text of the page, and it records every score the game reports. A refactor that changes
 * nothing a player could see or hear about the game produces the same fingerprints.
 *
 * Pixels depend on the machine's text rasteriser, so recordings are only comparable on the same
 * machine and Chromium. The scores and page text are not, and are checked everywhere.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildGame, gameSlugs } from './build-games.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'tests/games');
const FRAMES = 5400; // 90 s of play per level
const EVERY = 30;
const ORIGIN = 'http://arcade.test';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const name of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) {
    try {
      return require(name);
    } catch {
      /* try the next one */
    }
  }
  throw new Error('Playwright not found: npm i -D playwright-core');
}

/* Runs inside the page before any game code. */
function harness() {
  function prng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const realNow = performance.now.bind(performance);
  Math.random = prng(1234567);
  let now = 0;
  performance.now = () => now;
  const EPOCH = 1767225600000;
  Date.now = () => EPOCH + Math.floor(now);

  let raf = [];
  let rafId = 0;
  window.requestAnimationFrame = (cb) => {
    raf.push([++rafId, cb]);
    return rafId;
  };
  window.cancelAnimationFrame = (id) => {
    raf = raf.filter(([i]) => i !== id);
  };
  let timers = [];
  let timerId = 0;
  window.setTimeout = (cb, ms = 0, ...args) => {
    timers.push({ id: ++timerId, at: now + Number(ms || 0), cb: () => cb(...args) });
    return timerId;
  };
  window.clearTimeout = (id) => {
    timers = timers.filter((t) => t.id !== id);
  };
  window.setInterval = (cb, ms = 0, ...args) => {
    const id = ++timerId;
    const tick = () => {
      timers.push({ id, at: now + Math.max(1, Number(ms || 0)), cb: tick });
      cb(...args);
    };
    timers.push({ id, at: now + Math.max(1, Number(ms || 0)), cb: tick });
    return id;
  };
  window.clearInterval = window.clearTimeout;

  // Sound: anything goes, nothing plays. currentTime follows the frozen clock.
  const stub = () =>
    new Proxy(
      function stubbed() {
        return undefined;
      },
      {
        get(_t, key) {
          if (key === 'currentTime') return now / 1000;
          if (key === 'state') return 'running';
          if (key === 'value') return 0;
          if (key === Symbol.toPrimitive) return () => 0;
          if (key === 'then') return undefined;
          return stub();
        },
        set: () => true,
        apply: () => stub(),
        construct: () => stub(),
      },
    );
  const FakeAudio = function () {
    return stub();
  };
  Object.assign(window, { AudioContext: FakeAudio, webkitAudioContext: FakeAudio });
  navigator.vibrate = () => true;
  try {
    localStorage.clear();
  } catch {
    /* no storage */
  }

  const images = [];
  // Each image's load (or error) event, as a promise. The listener goes on first, before the
  // game's own, so that the game's load handlers can be waited for too (see __setup).
  const loads = new Map();
  const track = (image) => {
    images.push(image);
    loads.set(
      image,
      new Promise((done) => {
        image.addEventListener('load', done, { once: true });
        image.addEventListener('error', done, { once: true });
      }),
    );
  };
  const NativeImage = window.Image;
  window.Image = function (w, h) {
    const image = new NativeImage(w, h);
    track(image);
    return image;
  };
  window.Image.prototype = NativeImage.prototype;
  const nativeCreate = Document.prototype.createElement;
  Document.prototype.createElement = function (tag, ...rest) {
    const el = nativeCreate.call(this, tag, ...rest);
    if (String(tag).toLowerCase() === 'img') track(el);
    return el;
  };

  const scores = [];
  const nativePost = window.postMessage.bind(window);
  window.postMessage = (data, ...rest) => {
    if (data && data.type === 'arcade:score')
      scores.push({ frame: window.__frame, score: data.score });
    return nativePost(data, ...rest);
  };

  function fnv(hash, str) {
    let h = hash;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function fnvBytes(hash, bytes) {
    let h = hash;
    for (const b of bytes) h = Math.imul(h ^ b, 16777619);
    return h >>> 0;
  }
  function fingerprint() {
    let h = 2166136261;
    for (const c of document.querySelectorAll('canvas')) {
      if (!c.width || !c.height) continue;
      const g = c.getContext('2d');
      if (!g) continue;
      h = fnvBytes(h, g.getImageData(0, 0, c.width, c.height).data);
    }
    return h.toString(16).padStart(8, '0');
  }
  function pageText() {
    const parts = [];
    for (const el of document.querySelectorAll('body *')) {
      if (
        el.children.length ||
        el.closest('[hidden]') ||
        el.tagName === 'SCRIPT' ||
        el.tagName === 'STYLE'
      )
        continue;
      const t = el.textContent.trim();
      if (t) parts.push(t);
    }
    return parts.join('|');
  }

  const visible = (el) => el && !el.closest('[hidden]') && el.getClientRects().length > 0;
  function fire(target, type, x, y, Ctor = PointerEvent) {
    target.dispatchEvent(
      new Ctor(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: x,
        clientY: y,
        pointerId: 1,
        pointerType: 'touch',
        isPrimary: true,
        button: 0,
        buttons: type === 'pointerup' || type === 'click' ? 0 : 1,
      }),
    );
  }
  function key(type, k) {
    const target = document.activeElement || document.body;
    target.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
  }
  const KEYS = [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    ' ',
    'Enter',
    '1',
    '2',
    '3',
    '4',
    'h',
    'w',
    'c',
    'd',
    't',
    'r',
    'g',
    's',
    'b',
  ];

  window.__setup = async (level) => {
    // Load every font the page declares now, used yet or not. A face first needed in the middle
    // of a run (a caption that appears later) would otherwise arrive at some unknown moment, or
    // already be cached from the level before, and move the buttons the taps are aimed at.
    await Promise.all([...document.fonts].map((face) => face.load().catch(() => null)));
    await document.fonts.ready;
    await Promise.all(images.map((i) => (i.complete ? null : i.decode().catch(() => null))));
    await Promise.all(images.map((i) => i.decode().catch(() => null)));
    // decode() can settle before the load event is dispatched, and a game may paint its scenery
    // in a load handler: wait for every load event, then one more turn of the event loop so the
    // game's own handlers have run. Otherwise the run can start with a backdrop still unpainted.
    await Promise.all(images.map((i) => (i.getAttribute('src') ? loads.get(i) : null)));
    for (let turn = 0; turn < 2; turn++) {
      await new Promise((done) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = done;
        channel.port2.postMessage(0);
      });
    }
    window.__level = level;
    window.__input = prng(424242 + level);
    window.__pending = [];
    window.__frame = 0;
    window.__cpu = [];
  };

  function input() {
    const f = window.__frame;
    const rnd = window.__input;
    const due = window.__pending.filter((p) => p.frame <= f);
    window.__pending = window.__pending.filter((p) => p.frame > f);
    for (const p of due) p.run();

    const lvl = document.querySelector(`.lvl[data-level="${window.__level}"]`);
    if (visible(lvl)) {
      if (rnd() < 0.05) lvl.click();
      return;
    }
    const again = document.querySelector('#again');
    if (visible(again)) {
      if (rnd() < 0.02) (rnd() < 0.5 ? again : document.querySelector('#levels') || again).click();
      return;
    }
    const stage = document.querySelector('#stage') || document.body;
    const r = stage.getBoundingClientRect();
    const roll = rnd();
    const pt = () => [r.left + rnd() * r.width, r.top + rnd() * r.height];
    if (roll < 0.1) {
      const [x, y] = pt();
      const el = document.elementFromPoint(x, y) || stage;
      fire(el, 'pointerdown', x, y);
      window.__pending.push({
        frame: f + 2,
        run: () => {
          fire(el, 'pointerup', x, y);
          fire(el, 'click', x, y, MouseEvent);
        },
      });
    } else if (roll < 0.14) {
      const [x0, y0] = pt();
      const [x1, y1] = pt();
      const el = document.elementFromPoint(x0, y0) || stage;
      fire(el, 'pointerdown', x0, y0);
      for (let i = 1; i <= 5; i++) {
        const x = x0 + ((x1 - x0) * i) / 5;
        const y = y0 + ((y1 - y0) * i) / 5;
        window.__pending.push({ frame: f + i, run: () => fire(el, 'pointermove', x, y) });
      }
      window.__pending.push({ frame: f + 6, run: () => fire(el, 'pointerup', x1, y1) });
    } else if (roll < 0.24) {
      const k = KEYS[Math.floor(rnd() * KEYS.length)];
      key('keydown', k);
      const hold = 1 + Math.floor(rnd() * 20);
      window.__pending.push({ frame: f + hold, run: () => key('keyup', k) });
    }
  }

  window.__run = (frames, every) => {
    const prints = [];
    for (let i = 0; i < frames; i++) {
      window.__frame = i;
      input();
      now += 1000 / 60;
      const t0 = realNow();
      const due = timers.filter((t) => t.at <= now).sort((a, b) => a.at - b.at || a.id - b.id);
      timers = timers.filter((t) => t.at > now);
      for (const t of due) t.cb();
      const queue = raf;
      raf = [];
      for (const [, cb] of queue) cb(now);
      window.__cpu.push(realNow() - t0);
      if ((i + 1) % every === 0) prints.push(fingerprint());
    }
    const cpu = [...window.__cpu].sort((a, b) => a - b);
    return {
      prints,
      text: fnv(2166136261, pageText()).toString(16),
      scores,
      cpuMean: cpu.reduce((a, b) => a + b, 0) / cpu.length,
      cpuP95: cpu[Math.floor(cpu.length * 0.95)],
    };
  };
}

async function play(browser, html, level) {
  const page = await browser.newPage({
    viewport: { width: 480, height: 720 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route(`${ORIGIN}/**`, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }),
  );
  await page.addInitScript(harness);
  await page.goto(`${ORIGIN}/game.html`);
  await page.evaluate((l) => window.__setup(l), level);
  const result = await page.evaluate(([f, e]) => window.__run(f, e), [FRAMES, EVERY]);
  await page.close();
  return { ...result, errors };
}

async function sourceFor(slug, from) {
  if (from) return readFile(join(from, `${slug}.html`), 'utf8');
  return buildGame(slug);
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args.shift();
  let from = null;
  const fromAt = args.indexOf('--from');
  if (fromAt !== -1) {
    from = resolve(args[fromAt + 1]);
    args.splice(fromAt, 2);
  }
  const slugs = args.length ? args : await gameSlugs();
  if (!['check', 'record', 'perf'].includes(mode)) {
    console.error('usage: game-replay.mjs check|record|perf [--from dir] [slug...]');
    process.exit(2);
  }
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  await mkdir(OUT, { recursive: true });
  let failed = false;
  for (const slug of slugs) {
    if (mode === 'perf') {
      const now = await buildGame(slug);
      const before = from ? await readFile(join(from, `${slug}.html`), 'utf8') : null;
      for (const [label, html] of [
        ['before', before],
        ['after', now],
      ]) {
        if (!html) continue;
        const runs = [];
        for (const level of [0, 1, 2]) runs.push(await play(browser, html, level));
        const mean = runs.reduce((a, r) => a + r.cpuMean, 0) / runs.length;
        const p95 = Math.max(...runs.map((r) => r.cpuP95));
        console.log(
          `${slug.padEnd(18)} ${label.padEnd(6)} ${(html.length / 1024).toFixed(0).padStart(5)} KB  mean ${mean.toFixed(3)} ms/frame  p95 ${p95.toFixed(3)} ms`,
        );
      }
      continue;
    }
    const html = await sourceFor(slug, from);
    const levels = [];
    for (const level of [0, 1, 2]) {
      const r = await play(browser, html, level);
      levels.push({ level, prints: r.prints, text: r.text, scores: r.scores, errors: r.errors });
    }
    const file = join(OUT, `${slug}.json`);
    if (mode === 'record') {
      await writeFile(
        file,
        `${JSON.stringify({ slug, frames: FRAMES, every: EVERY, levels }, null, 1)}\n`,
      );
      const games = levels.map((l) => l.scores.length).join('/');
      const errs = levels.flatMap((l) => l.errors);
      console.log(
        `recorded ${slug}: games finished per level ${games}${errs.length ? `, ERRORS: ${errs.join('; ')}` : ''}`,
      );
      continue;
    }
    const want = JSON.parse(await readFile(file, 'utf8'));
    for (const got of levels) {
      const exp = want.levels[got.level];
      const problems = [];
      if (got.errors.length) problems.push(`page errors: ${got.errors.join('; ')}`);
      if (JSON.stringify(got.scores) !== JSON.stringify(exp.scores))
        problems.push(`scores ${JSON.stringify(got.scores)} != ${JSON.stringify(exp.scores)}`);
      if (got.text !== exp.text) problems.push('page text differs at the end');
      const firstDiff = got.prints.findIndex((p, i) => p !== exp.prints[i]);
      if (firstDiff !== -1)
        problems.push(`pixels first differ at frame ${(firstDiff + 1) * EVERY}`);
      if (problems.length) failed = true;
      console.log(
        `${problems.length ? 'FAIL' : 'ok  '} ${slug} level ${got.level}${problems.length ? `: ${problems.join(' | ')}` : ''}`,
      );
    }
  }
  await browser.close();
  if (failed) process.exit(1);
}

await main();
