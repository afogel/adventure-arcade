/**
 * Unit tests for Aizomatch! (Bando Shoten Awa indigo shibori dyeing puzzle):
 * - tool normalization, toggling, recipe equality & matching diagnostics
 * - deterministic resist map & pairwise visual distinctness across every level's orders
 * - scoring & rank calculation
 * - level / keepsake invariants (Ariel & Arielle cloths present in every level)
 * - full i18n dictionary parity across ja, ko, and he + HTML data-i18n coverage
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { FakeDocument, setGlobal } from './fakes';

// Ensure engine/i18n initializes cleanly in Node without a browser DOM.
setGlobal('document', new FakeDocument());

const { DICTS } = await import('../../src/games/aizomatch/i18n');
const { LEVELS, ORDERS } = await import('../../src/games/aizomatch/puzzles');
const {
  ALL_DIPS,
  ALL_FOLDS,
  ALL_TOOLS,
  PASS_THRESHOLD,
  computeResistMap,
  evaluateMatch,
  normalizeTools,
  rankForScore,
  recipeKey,
  resistDifference,
  sameRecipe,
  scoreOrder,
  toggleTool,
} = await import('../../src/games/aizomatch/rules');
import type { Recipe } from '../../src/games/aizomatch/rules';

await test('normalizeTools and toggleTool maintain canonical order without duplicates', () => {
  assert.deepEqual(normalizeTools(['string', 'tube', 'band', 'tube']), ['tube', 'band', 'string']);
  assert.deepEqual(toggleTool(['tube'], 'string'), ['tube', 'string']);
  assert.deepEqual(toggleTool(['tube', 'string'], 'tube'), ['string']);
  assert.deepEqual(toggleTool([], 'ribbon'), ['ribbon']);
});

await test('sameRecipe ignores tool order and detects fold or dip differences', () => {
  const a: Recipe = { fold: 'pleat', tools: ['ribbon', 'tube'], dip: 'indigo' };
  const b: Recipe = { fold: 'pleat', tools: ['tube', 'ribbon'], dip: 'indigo' };
  const c: Recipe = { fold: 'flat', tools: ['tube', 'ribbon'], dip: 'indigo' };
  const d: Recipe = { fold: 'pleat', tools: ['tube', 'ribbon'], dip: 'sky' };
  assert.equal(sameRecipe(a, b), true);
  assert.equal(sameRecipe(a, c), false);
  assert.equal(sameRecipe(a, d), false);
});

await test('evaluateMatch scores exact, near-miss, and mismatch recipes accurately', () => {
  const target: Recipe = { fold: 'pleat', tools: ['tube', 'ribbon'], dip: 'indigo' };
  const exact = evaluateMatch(target, { fold: 'pleat', tools: ['ribbon', 'tube'], dip: 'indigo' });
  assert.equal(exact.matchPct, 100);
  assert.equal(exact.exact, true);
  assert.equal(exact.passed, true);
  assert.equal(exact.hintKey, 'EXACT BANDO MATCH!');

  const wrongDip = evaluateMatch(target, { fold: 'pleat', tools: ['tube', 'ribbon'], dip: 'sky' });
  assert.equal(wrongDip.exact, false);
  assert.equal(wrongDip.foldOk, true);
  assert.equal(wrongDip.toolsOk, true);
  assert.equal(wrongDip.dipOk, false);
  assert.equal(wrongDip.passed, true);
  assert.ok(wrongDip.matchPct <= 95);
  assert.equal(wrongDip.hintKey, 'Pattern matches — check the indigo dip!');

  const wrongAll = evaluateMatch(target, { fold: 'diagonal', tools: ['band'], dip: 'ombre' });
  assert.equal(wrongAll.passed, false);
  assert.ok(wrongAll.matchPct < PASS_THRESHOLD);
});

await test('scoreOrder and rankForScore compute expected totals and tiers', () => {
  const exactPts = scoreOrder({
    targetToolsCount: 2,
    matchPct: 100,
    exact: true,
    passed: true,
    swatchesLeft: 2,
    elapsedSecs: 15,
    streak: 3,
  });
  assert.equal(exactPts.base, 1600);
  assert.equal(exactPts.perfectBonus, 400);
  assert.equal(exactPts.swatchBonus, 300);
  assert.equal(exactPts.speedBonus, 240);
  assert.equal(exactPts.streakBonus, 500);
  assert.equal(exactPts.total, 3040);

  const failPts = scoreOrder({
    targetToolsCount: 2,
    matchPct: 45,
    exact: false,
    passed: false,
    swatchesLeft: 1,
    elapsedSecs: 10,
    streak: 0,
  });
  assert.equal(failPts.total, 0);

  assert.equal(rankForScore(19_000, 6, 6), 'GRAND AI SHOKUNIN');
  assert.equal(rankForScore(13_000, 6, 6), 'TOKUSHIMA MASTER DYER');
  assert.equal(rankForScore(8_000, 5, 6), 'BANDO SHOTEN ARTISAN');
  assert.equal(rankForScore(3_000, 3, 6), 'INDIGO APPRENTICE');
  assert.equal(rankForScore(0, 0, 6), 'FRESH COTTON');
});

await test('computeResistMap is strictly deterministic and produces distinct patterns per order', () => {
  const r1: Recipe = { fold: 'diagonal', tools: ['string'], dip: 'ombre' };
  const m1a = computeResistMap(r1, 48, 24);
  const m1b = computeResistMap(r1, 48, 24);
  assert.deepEqual(m1a, m1b);

  // Every individual tool on flat fold produces a meaningfully distinct resist map
  for (let i = 0; i < ALL_TOOLS.length; i += 1) {
    const ti = ALL_TOOLS[i];
    assert.ok(ti !== undefined);
    for (let j = i + 1; j < ALL_TOOLS.length; j += 1) {
      const tj = ALL_TOOLS[j];
      assert.ok(tj !== undefined);
      const diff = resistDifference(
        { fold: 'flat', tools: [ti], dip: 'indigo' },
        { fold: 'flat', tools: [tj], dip: 'indigo' },
      );
      assert.ok(diff > 0.08, `tools ${ti} and ${tj} too similar: ${String(diff)}`);
    }
  }

  // Every order within each level has a unique recipe key
  for (let lvl = 0; lvl < LEVELS.length; lvl += 1) {
    const list = ORDERS[lvl] ?? [];
    const seen = new Set<string>();
    for (const order of list) {
      const key = recipeKey(order.recipe);
      assert.equal(seen.has(key), false, `duplicate recipe ${key} in level ${String(lvl)}`);
      seen.add(key);
    }
  }
});

await test('level orders cover every tool, fold, dip, and both keepsake cloths', () => {
  assert.equal(LEVELS.length, 3);
  assert.equal(ORDERS[0]?.length, 6);
  assert.equal(ORDERS[1]?.length, 7);
  assert.equal(ORDERS[2]?.length, 8);

  const seenFolds = new Set<string>();
  const seenTools = new Set<string>();
  const seenDips = new Set<string>();

  for (let lvl = 0; lvl < LEVELS.length; lvl += 1) {
    const list = ORDERS[lvl] ?? [];
    const keepsakes = new Set(list.map((o) => o.keepsake).filter((k) => k !== undefined));
    assert.equal(keepsakes.has('ariel'), true, `level ${String(lvl)} missing Ariel keepsake`);
    assert.equal(keepsakes.has('arielle'), true, `level ${String(lvl)} missing Arielle keepsake`);

    for (const o of list) {
      seenFolds.add(o.recipe.fold);
      seenDips.add(o.recipe.dip);
      for (const tool of o.recipe.tools) seenTools.add(tool);
    }
  }

  for (const f of ALL_FOLDS) assert.equal(seenFolds.has(f), true, `missing fold ${f}`);
  for (const tool of ALL_TOOLS) assert.equal(seenTools.has(tool), true, `missing tool ${tool}`);
  for (const d of ALL_DIPS) assert.equal(seenDips.has(d), true, `missing dip ${d}`);
});

await test('i18n dictionaries have full key, placeholder, and HTML coverage', () => {
  const jaDict = DICTS.ja ?? {};
  const koDict = DICTS.ko ?? {};
  const heDict = DICTS.he ?? {};
  const jaKeys = Object.keys(jaDict).sort();
  const koKeys = Object.keys(koDict).sort();
  const heKeys = Object.keys(heDict).sort();
  assert.deepEqual(koKeys, jaKeys);
  assert.deepEqual(heKeys, jaKeys);

  const placeholders = (text: string): string[] =>
    [...text.matchAll(/\{[a-z]+\}/gu)].map((m) => m[0]).sort();

  for (const key of jaKeys) {
    const expected = placeholders(key);
    for (const [lang, dict] of [
      ['ja', jaDict],
      ['ko', koDict],
      ['he', heDict],
    ] as const) {
      const val = dict[key] ?? '';
      assert.ok(val.length > 0, `${lang} missing value for "${key}"`);
      assert.deepEqual(placeholders(val), expected, `${lang} placeholder mismatch for "${key}"`);
    }
  }

  // Every order name and Master Bando intro must exist in the dictionaries.
  for (const list of ORDERS) {
    for (const o of list) {
      assert.ok(o.name in jaDict, `missing i18n key for order name "${o.name}"`);
      assert.ok(o.senseiIntro in jaDict, `missing i18n key for intro "${o.senseiIntro}"`);
    }
  }

  // Every data-i18n="<key>" attribute and simple element text with bare data-i18n in index.html must exist.
  const html = readFileSync(resolve('src/games/aizomatch/index.html'), 'utf8');
  for (const match of html.matchAll(/data-i18n="([^"]+)"/gu)) {
    const key = match[1] ?? '';
    assert.ok(key in jaDict, `missing i18n key for data-i18n="${key}"`);
  }
  for (const match of html.matchAll(/data-i18n>([^<]+)</gu)) {
    const text = (match[1] ?? '').trim().replaceAll('&amp;', '&');
    if (text.length > 0) {
      assert.ok(text in jaDict, `missing i18n key for HTML text "${text}"`);
    }
  }
});
