#!/usr/bin/env node
/**
 * Checks that a change to a game's styles changed nothing a player could see.
 *
 *   node tools/style-check.mjs [--base <git ref>] [slug...]
 *
 * For each game it takes the page as it was at the git ref (default HEAD) and as it is now in
 * the working tree, each with its linked stylesheets (engine/font.css, engine/base.css...)
 * pasted in from the same side, and compares the computed style of every element, and of its
 * ::before and ::after, in headless Chromium. It does so three times: on a phone-sized screen,
 * again for a player who asked for less motion, and on a wide screen. The game's script is left
 * out and every `hidden` is taken off, so the overlays and panels are compared too.
 *
 * The replay test (tools/game-replay.mjs) only sees the canvas and the page's text, so this is
 * the check to run after moving a game's styles into the shared engine stylesheets. It exits
 * with 1 if any game differs.
 *
 * What it can't see: `:hover`, `:active` and `:focus` styles, and anything the script sets.
 * An empty `#cut` is filled with the markup engine/cutscene.ts makes, so a game that left that
 * markup to the engine is still compared; the engine's `--still` (see cutscene.ts) is not set,
 * so a game that passes `still: 'from'` shows one expected difference for less motion, in
 * `#cut-art`'s `background-position`.
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { GAMES_DIR, gameSlugs } from './build-games.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LINK = /<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/gu;
const SCRIPT = /<script\b[\s\S]*?<\/script>/gu;
const CUT_MARKUP =
  '<div id="cut-art" role="img"></div>' +
  '<div id="cut-words"><p id="cut-place"></p><h1 id="cut-name"></h1><p id="cut-story"></p></div>' +
  '<p id="cut-next"><span id="cut-dots"></span><span class="blink">TAP TO GO ON</span></p>';
/** How many differences to list for a game before saying "and more". */
const LISTED = 25;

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

/** A file of the repository, as it is now (`ref` null) or as it was at a git ref. */
async function fileAt(ref, path) {
  if (ref === null) return readFile(join(ROOT, path), 'utf8');
  return execFileSync('git', ['show', `${ref}:${path}`], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** The game's page with its stylesheets pasted in and its script left out. */
async function pageOf(ref, slug) {
  const dir = posix.join(relative(ROOT, GAMES_DIR).split('\\').join('/'), slug);
  let html = await fileAt(ref, posix.join(dir, 'index.html'));
  const sheets = new Map();
  for (const [, href] of html.matchAll(LINK))
    sheets.set(href, await fileAt(ref, posix.normalize(posix.join(dir, href))));
  html = html.replace(LINK, (_whole, href) => `<style>\n${sheets.get(href).trim()}\n</style>`);
  html = html.replace(SCRIPT, '');
  return html.replace(/(<div id="cut"[^>]*>)\s*(<\/div>)/u, `$1${CUT_MARKUP}$2`);
}

/* Runs in the page: every element's computed style, by where the element is in the page. */
function computedStyles() {
  for (const element of document.querySelectorAll('[hidden]')) element.removeAttribute('hidden');
  for (const animation of document.getAnimations()) {
    animation.pause();
    animation.currentTime = 0;
  }
  const where = (element) => {
    const parts = [];
    for (let e = element; e && e.nodeType === 1; e = e.parentElement) {
      const index = [...(e.parentElement?.children ?? [])].indexOf(e);
      parts.unshift(e.id ? `#${e.id}` : `${e.tagName.toLowerCase()}[${index}]`);
      if (e.id) break;
    }
    return parts.join(' > ');
  };
  const styles = {};
  for (const element of document.querySelectorAll('body, body *')) {
    for (const pseudo of [null, '::before', '::after']) {
      const computed = getComputedStyle(element, pseudo);
      if (pseudo !== null && computed.content === 'none') continue;
      const values = {};
      for (const property of computed) values[property] = computed.getPropertyValue(property);
      styles[where(element) + (pseudo ?? '')] = values;
    }
  }
  return styles;
}

const SCREENS = [
  { name: '', width: 480, height: 720, reducedMotion: 'no-preference' },
  { name: ' [less motion]', width: 480, height: 720, reducedMotion: 'reduce' },
  { name: ' [wide screen]', width: 1100, height: 700, reducedMotion: 'no-preference' },
];

async function stylesOf(browser, html, screen) {
  const page = await browser.newPage({
    viewport: { width: screen.width, height: screen.height },
    reducedMotion: screen.reducedMotion,
  });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  const styles = await page.evaluate(computedStyles);
  await page.close();
  return styles;
}

async function main() {
  const args = process.argv.slice(2);
  let base = 'HEAD';
  const baseAt = args.indexOf('--base');
  if (baseAt !== -1) {
    base = args[baseAt + 1];
    args.splice(baseAt, 2);
  }
  const slugs = args.length ? args : await gameSlugs();
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  let failed = false;
  for (const slug of slugs) {
    const before = await pageOf(base, slug);
    const after = await pageOf(null, slug);
    const problems = new Set();
    for (const screen of SCREENS) {
      const was = await stylesOf(browser, before, screen);
      const is = await stylesOf(browser, after, screen);
      for (const element of Object.keys({ ...was, ...is })) {
        if (!was[element] || !is[element]) {
          problems.add(`${element}: only ${was[element] ? `at ${base}` : 'in the working tree'}`);
          continue;
        }
        for (const [property, value] of Object.entries(was[element])) {
          if (is[element][property] !== value)
            problems.add(
              `${element} { ${property}: ${value} -> ${is[element][property]} }${screen.name}`,
            );
        }
      }
    }
    if (problems.size > 0) failed = true;
    console.log(
      `${problems.size > 0 ? 'FAIL' : 'ok  '} ${slug}${problems.size > 0 ? `: ${problems.size} differences from ${base}` : ''}`,
    );
    for (const problem of [...problems].slice(0, LISTED)) console.log(`       ${problem}`);
    if (problems.size > LISTED) console.log(`       ... and ${problems.size - LISTED} more`);
  }
  await browser.close();
  if (failed) process.exit(1);
}

await main();
