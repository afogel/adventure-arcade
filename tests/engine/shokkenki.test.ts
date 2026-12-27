/**
 * Unit tests for Shokkenki! (Tokyo Ramen Ticket Vending Slot Machine):
 * - initial stage setup with 2 clear Ariel/Arielle orders, HOLD locking & cap enforcement
 * - Sticky-Win Lock & Respin (locked cells stay IN PLACE — zero drop-down!)
 * - payline evaluation, Golden Wild Ticket substitution & multiplicative wild combos
 * - bankable Tama Toss smashing obstacles, stamping wilds & running free sticky respins
 * - 3-Pot metamorphic Broth Link (5x6 expansion, Hold & Spin reset, Oomori 2x, Kaedama +spin)
 * - Victory Lap spare-pull conversion & 4-language i18n parity across ja, ko, he
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { BonusSpinOutcome } from '../../src/games/shokkenki/rules';
import { FakeDocument, setGlobal } from './fakes';

setGlobal('document', new FakeDocument());

const { DICTS } = await import('../../src/games/shokkenki/i18n');
const { BASE_ROWS, COLS, LEVELS, MAX_HOLDS, MAX_ROWS, POT_MAX, TAMA_METER_MAX } =
  await import('../../src/games/shokkenki/config');
const { Cabinet } = await import('../../src/games/shokkenki/rules');
const { STAGES } = await import('../../src/games/shokkenki/stages');

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

await test('Cabinet initializes stage 1 with Ariel & Arielle orders and enforces MAX_HOLDS', () => {
  const mild = new Cabinet(LEVELS[0], seeded(42));
  const kaiju = new Cabinet(LEVELS[2], seeded(42));

  assert.equal(mild.grid.length, BASE_ROWS);
  assert.equal(mild.grid[0]?.length, COLS);
  assert.equal(mild.orders.length, 2);
  assert.equal(mild.orders[0]?.order.who, 'ariel');
  assert.equal(mild.orders[1]?.order.who, 'arielle');
  assert.equal(mild.pullsLeft, STAGES[0].pulls + LEVELS[0].pullBonus);
  assert.equal(kaiju.pullsLeft, STAGES[0].pulls + LEVELS[2].pullBonus);

  assert.equal(mild.toggleHold(0), true);
  assert.equal(mild.toggleHold(2), true);
  assert.equal(mild.holdCount, MAX_HOLDS);
  assert.equal(mild.toggleHold(4), false);
  assert.equal(mild.toggleHold(0), true);
  assert.equal(mild.holdCount, 1);
});

await test('Held columns keep their exact symbols across a spin and holds reset afterward', () => {
  const cab = new Cabinet(LEVELS[1], seeded(1234));
  const col0Before = cab.grid.map((r) => r[0]?.symbol);
  assert.equal(cab.toggleHold(0), true);

  const pullsBefore = cab.pullsLeft;
  const out = cab.spin();
  assert.ok(out !== null);
  assert.equal(cab.pullsLeft, pullsBefore - 1);
  assert.equal(out.spunCols.includes(0), false);
  assert.deepEqual(
    out.landedGrid.map((r) => r[0]?.symbol),
    col0Before,
  );
  assert.equal(cab.holdCount, 0);
});

await test('Sticky-Win Lock & Respin keeps locked winning cells IN PLACE without dropping', () => {
  const cab = new Cabinet(LEVELS[1], seeded(101));
  // Lock columns 0 and 1 with Shoyu on center row, then force a 3-of-a-kind landing
  const row1 = cab.grid[1];
  assert.ok(row1 !== undefined);
  row1[0] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  row1[1] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  cab.toggleHold(0);
  cab.toggleHold(1);

  // Spin until a winning lock triggers (deterministic within a couple spins)
  let lockedStepFound = false;
  for (let i = 0; i < 8; i += 1) {
    if (cab.pullsLeft <= 0) break;
    const out = cab.spin();
    if (!out || out.respins.length === 0) continue;
    lockedStepFound = true;
    const first = out.respins[0];
    assert.ok(first !== undefined);
    assert.ok(first.lockedCells.length >= 3);
    // If a 2nd respin occurred, verify every cell locked in step 1 stayed locked (never dropped!)
    const second = out.respins[1];
    if (second) {
      const s2Set = new Set(second.lockedCells.map(([r, c]) => `${String(r)},${String(c)}`));
      for (const [r, c] of first.lockedCells) {
        assert.equal(s2Set.has(`${String(r)},${String(c)}`), true);
      }
      // Spun cells in step 2 must NEVER include cells locked in step 1
      const s1Set = new Set(first.lockedCells.map(([r, c]) => `${String(r)},${String(c)}`));
      for (const [r, c] of second.spunCells) {
        assert.equal(s1Set.has(`${String(r)},${String(c)}`), false);
      }
    }
    break;
  }
  assert.equal(lockedStepFound, true);
});

await test('All-Ways evaluation multiplies multiple Golden Wild Ticket badges and ignores SOLD OUT', () => {
  const cab = new Cabinet(LEVELS[1], seeded(7));
  for (let r = 0; r < BASE_ROWS; r += 1) {
    const row = cab.grid[r];
    if (!row) continue;
    for (let c = 0; c < COLS; c += 1) {
      row[c] = { symbol: 'egg', mult: 1, double: false, obstacle: null };
    }
  }
  const row1 = cab.grid[1];
  assert.ok(row1 !== undefined);
  row1[0] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  row1[1] = { symbol: 'ticket', mult: 2, double: false, obstacle: null };
  row1[2] = { symbol: 'ticket', mult: 2, double: false, obstacle: null };
  row1[3] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  row1[4] = { symbol: 'egg', mult: 1, double: false, obstacle: null };

  const hits = cab.findPaylineHits(cab.grid);
  const shoyuHit = hits.find((h) => h.symbol === 'shoyu');
  assert.ok(shoyuHit !== undefined);
  assert.equal(shoyuHit.count, 4);
  assert.equal(shoyuHit.multiplier, 4);

  row1[2] = { symbol: 'ticket', mult: 2, double: false, obstacle: 'soldout' };
  const blockedHits = cab.findPaylineHits(cab.grid);
  assert.equal(
    blockedHits.find((h) => h.symbol === 'shoyu'),
    undefined,
  );
});

await test('Bankable Tama Toss smashes stage obstacles, boosts Red Pot, and runs free sticky respin', () => {
  const cab = new Cabinet(LEVELS[1], seeded(99));
  cab.loadStage(1);
  assert.equal(cab.fireTamaToss(), null);

  cab.tamaMeter = TAMA_METER_MAX;
  const pullsBefore = cab.pullsLeft;
  const redBefore = cab.pots.red;

  const out = cab.fireTamaToss();
  assert.ok(out !== null);
  assert.equal(cab.pullsLeft, pullsBefore);
  assert.equal(cab.tamaMeter, 0);
  assert.ok(out.targets.some((tgt) => tgt.action === 'smash'));
  assert.ok(out.totalPoints >= 150);
  assert.ok(cab.pots.red >= redBefore || cab.bonus !== null);
});

await test('Triple-Pot Broth Link expands to 5x6, plays Hold & Spin, and awards points on finish', () => {
  const cab = new Cabinet(LEVELS[0], seeded(2026));
  cab.pots.red = POT_MAX;
  cab.pots.blue = POT_MAX;
  cab.pots.gold = POT_MAX;
  cab.startBrothLink(['red', 'blue', 'gold']);

  assert.ok(cab.bonus !== null);
  assert.equal(cab.bonus.rows, MAX_ROWS);
  assert.equal(cab.bonus.activePots.length, 3);
  assert.equal(cab.bonus.respinsLeft, 4);

  const scoreBefore = cab.score;
  let guard = 0;
  let lastOut: BonusSpinOutcome | null = null;
  while (!cab.bonus.finished && guard < 30) {
    lastOut = cab.spinBrothLink();
    guard += 1;
  }

  assert.ok(lastOut !== null);
  assert.equal(lastOut.finished, true);
  assert.ok(cab.score > scoreBefore);

  cab.closeBrothLink();
  assert.equal(cab.bonus, null);
});

await test('Spare-pull victory lap awards 350 pts per remaining pull', () => {
  const cab = new Cabinet(LEVELS[0], seeded(5));
  cab.pullsLeft = 3;
  const start = cab.score;
  assert.equal(cab.consumeSparePull(), 350);
  assert.equal(cab.consumeSparePull(), 350);
  assert.equal(cab.pullsLeft, 1);
  assert.equal(cab.score, start + 700);
});

await test('i18n dictionaries have matching keys across ja, ko, and he', () => {
  const jaKeys = Object.keys(DICTS.ja ?? {}).sort();
  const koKeys = Object.keys(DICTS.ko ?? {}).sort();
  const heKeys = Object.keys(DICTS.he ?? {}).sort();
  assert.ok(jaKeys.length >= 50);
  assert.deepEqual(koKeys, jaKeys);
  assert.deepEqual(heKeys, jaKeys);
});
