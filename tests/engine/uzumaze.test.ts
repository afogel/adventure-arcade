/**
 * Unit tests for Uzumaze! (Naruto whirlpools current-grid puzzle):
 * - every tile type and edge interaction (water, whirlpool, arrow, flip, trait, switch,
 *   colorArrow, anchor hold/switch-release/bump-push, photo, loop safety guard)
 * - exact DFS solver proving all 18 crossings (3 levels × 6 crossings) are 100% solvable
 *   with 0 Tide Shifts and non-trivial under naive Gate-0 launch order
 * - i18n dictionary completeness & {placeholder} parity across ja, ko, and he
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeDocument, setGlobal } from './fakes';

// Ensure engine/i18n can initialize cleanly in Node without a browser DOM.
setGlobal('document', new FakeDocument());

const { DICTS } = await import('../../src/games/uzumaze/i18n');
const { CROSSINGS, LEVELS } = await import('../../src/games/uzumaze/puzzles');
const {
  COLS,
  MAX_VOYAGES,
  ROWS,
  applyTideShift,
  boatHasTrait,
  countAnchored,
  gridKey,
  passThreshold,
  previewPath,
  scoreCrossing,
  simulateLaunch,
  updateStreak,
} = await import('../../src/games/uzumaze/rules');
import type { Boat, Tile } from '../../src/games/uzumaze/rules';
import type { CrossingDef } from '../../src/games/uzumaze/puzzles';

function emptyGrid(): Tile[][] {
  return Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, (): Tile => ({ kind: 'water' })),
  );
}

function setCell(grid: Tile[][], col: number, row: number, tile: Tile): void {
  const r = grid[row];
  assert.ok(r, `row ${String(row)} out of range`);
  r[col] = tile;
}

const RED_HAT_BUBBLE: Boat = { id: 1, color: 'red', charm: 'hat', prop: 'bubble' };
const GOLD_ONION_JET: Boat = { id: 2, color: 'gold', charm: 'onion', prop: 'jet' };
const VIP_BOAT: Boat = { id: 3, color: 'red', charm: 'onion', prop: 'bubble', vip: true };

await test('boatHasTrait matches hull color, charm, and propulsion', () => {
  assert.equal(boatHasTrait(RED_HAT_BUBBLE, 'red'), true);
  assert.equal(boatHasTrait(RED_HAT_BUBBLE, 'gold'), false);
  assert.equal(boatHasTrait(RED_HAT_BUBBLE, 'hat'), true);
  assert.equal(boatHasTrait(RED_HAT_BUBBLE, 'onion'), false);
  assert.equal(boatHasTrait(RED_HAT_BUBBLE, 'bubble'), true);
  assert.equal(boatHasTrait(RED_HAT_BUBBLE, 'jet'), false);
  assert.equal(boatHasTrait(GOLD_ONION_JET, 'gold'), true);
  assert.equal(boatHasTrait(GOLD_ONION_JET, 'onion'), true);
  assert.equal(boatHasTrait(GOLD_ONION_JET, 'jet'), true);
});

await test('calm water exits safe northward; whirlpool sinks; side edge loses', () => {
  const g = emptyGrid();
  const safeRes = simulateLaunch(g, RED_HAT_BUBBLE, 2);
  assert.equal(safeRes.saved, 1);
  assert.equal(safeRes.lost, 0);
  assert.equal(safeRes.voyages[0]?.outcome, 'safe');

  setCell(g, 2, 2, { kind: 'whirlpool' });
  const sinkRes = simulateLaunch(g, RED_HAT_BUBBLE, 2);
  assert.equal(sinkRes.saved, 0);
  assert.equal(sinkRes.lost, 1);
  assert.equal(sinkRes.voyages[0]?.outcome, 'whirlpool');

  const gSide = emptyGrid();
  setCell(gSide, 2, 4, { kind: 'arrow', dir: 'E' });
  const outRes = simulateLaunch(gSide, RED_HAT_BUBBLE, 2);
  assert.equal(outRes.lost, 1);
  assert.equal(outRes.voyages[0]?.outcome, 'out');
});

await test('flip arrows alternate on crossing and under applyTideShift', () => {
  const g = emptyGrid();
  setCell(g, 2, 3, { kind: 'flip', dir: 'W', alt: 'E' });
  setCell(g, 1, 3, { kind: 'arrow', dir: 'N' });
  setCell(g, 3, 3, { kind: 'whirlpool' });

  const first = simulateLaunch(g, RED_HAT_BUBBLE, 2);
  assert.equal(first.saved, 1);
  assert.equal(first.flippedCount, 1);
  const afterFirst = first.nextGrid[3]?.[2];
  assert.deepEqual(afterFirst, { kind: 'flip', dir: 'E', alt: 'W' });

  // Without Tide Shift, the second boat hits the whirlpool on the East side.
  const secondBad = simulateLaunch(first.nextGrid, GOLD_ONION_JET, 2);
  assert.equal(secondBad.lost, 1);

  // With Tide Shift, all flip arrows swap back so the second boat sails West safely!
  const flipped = applyTideShift(first.nextGrid);
  assert.equal(flipped, 1);
  const secondGood = simulateLaunch(first.nextGrid, GOLD_ONION_JET, 2);
  assert.equal(secondGood.saved, 1);
});

await test('trait arrows only redirect matching boats', () => {
  const g = emptyGrid();
  setCell(g, 2, 3, { kind: 'trait', trait: 'onion', dir: 'E' });
  setCell(g, 3, 3, { kind: 'arrow', dir: 'N' });
  setCell(g, 2, 1, { kind: 'whirlpool' });

  const nonMatch = simulateLaunch(g, RED_HAT_BUBBLE, 2);
  assert.equal(nonMatch.lost, 1);
  const match = simulateLaunch(g, GOLD_ONION_JET, 2);
  assert.equal(match.saved, 1);
});

await test('switch bell flips matching colorArrows and frees matching anchor eddies', () => {
  const g = emptyGrid();
  setCell(g, 1, 2, { kind: 'anchor', color: 'coral', held: null });
  setCell(g, 3, 3, { kind: 'switch', color: 'coral' });
  setCell(g, 3, 1, { kind: 'colorArrow', color: 'coral', dir: 'W', alt: 'N' });
  setCell(g, 2, 1, { kind: 'whirlpool' });

  // Boat 1 parks inside coral anchor moving North.
  const hold = simulateLaunch(g, RED_HAT_BUBBLE, 1);
  assert.equal(hold.saved, 0);
  assert.equal(hold.lost, 0);
  assert.equal(countAnchored(hold.nextGrid), 1);

  // Boat 2 rings coral bell -> frees Boat 1 North AND flips (3,1) colorArrow to North!
  const release = simulateLaunch(hold.nextGrid, GOLD_ONION_JET, 3);
  assert.equal(release.bellsRung, 1);
  assert.equal(release.saved, 2);
  assert.equal(release.lost, 0);
  assert.equal(countAnchored(release.nextGrid), 0);
});

await test('anchor bump-push releases held boat along incoming direction and holds new boat', () => {
  const g = emptyGrid();
  setCell(g, 2, 2, { kind: 'anchor', color: 'amber', held: null });

  const first = simulateLaunch(g, RED_HAT_BUBBLE, 2);
  assert.equal(countAnchored(first.nextGrid), 1);

  const second = simulateLaunch(first.nextGrid, GOLD_ONION_JET, 2);
  assert.equal(second.bumps, 1);
  assert.equal(second.saved, 1);
  assert.equal(second.savedBoats[0]?.id, RED_HAT_BUBBLE.id);
  assert.equal(countAnchored(second.nextGrid), 1);
  const held = second.nextGrid[2]?.[2];
  assert.ok(held?.kind === 'anchor' && held.held?.boat.id === GOLD_ONION_JET.id);
});

await test('photo buoy snaps once and previewPath stops accurately', () => {
  const g = emptyGrid();
  setCell(g, 2, 3, { kind: 'photo', snapped: false });

  const preview = previewPath(g, RED_HAT_BUBBLE, 2, 4);
  assert.equal(preview.length, 4);
  assert.equal(preview[0]?.row, 5);

  const first = simulateLaunch(g, RED_HAT_BUBBLE, 2);
  assert.equal(first.photosSnapped, 1);
  const second = simulateLaunch(first.nextGrid, GOLD_ONION_JET, 2);
  assert.equal(second.photosSnapped, 0);
});

await test('MAX_VOYAGES caps infinite anchor-switch ping-pong cycles', () => {
  const g = emptyGrid();
  // Verified infinite 2-anchor ring: VIP bumps B2 N -> S('coral') frees B1 S -> S('amber') frees VIP N -> repeat forever.
  setCell(g, 1, 2, {
    kind: 'anchor',
    color: 'coral',
    held: { boat: RED_HAT_BUBBLE, enterDir: 'S' },
  });
  setCell(g, 1, 3, { kind: 'switch', color: 'amber' });
  setCell(g, 1, 4, { kind: 'arrow', dir: 'E' });
  setCell(g, 2, 4, { kind: 'arrow', dir: 'N' });
  setCell(g, 2, 3, {
    kind: 'anchor',
    color: 'amber',
    held: { boat: GOLD_ONION_JET, enterDir: 'N' },
  });
  setCell(g, 2, 2, { kind: 'switch', color: 'coral' });
  setCell(g, 2, 1, { kind: 'arrow', dir: 'W' });
  setCell(g, 1, 1, { kind: 'arrow', dir: 'S' });

  const res = simulateLaunch(g, VIP_BOAT, 2);
  assert.equal(res.voyages.length, MAX_VOYAGES + 1);
  assert.equal(res.lost > 0, true);
  assert.equal(
    res.voyages.some((v) => v.outcome === 'loop'),
    true,
  );
});

await test('scoreCrossing and updateStreak calculate expected totals and pass threshold', () => {
  assert.equal(passThreshold(5), 3);
  const s1 = updateStreak(0, 'safe');
  const s2 = updateStreak(s1.streak, 'safe');
  assert.equal(s1.bonus, 0);
  assert.equal(s2.bonus, 100);
  assert.equal(updateStreak(s2.streak, 'parked').streak, 2);
  assert.equal(updateStreak(s2.streak, 'whirlpool').streak, 0);

  const b = scoreCrossing({
    totalBoats: 5,
    saved: 5,
    savedVip: 1,
    lost: 0,
    stranded: 0,
    streakBonus: 1000,
    photosSnapped: 2,
    shiftsLeft: 2,
    elapsedSecs: 20,
  });
  assert.equal(b.passed, true);
  assert.equal(b.safeBase, 2000);
  assert.equal(b.vipBonus, 200);
  assert.equal(b.photoBonus, 500);
  assert.equal(b.perfectBonus, 1000);
  assert.equal(b.tideBonus, 600);
  assert.equal(b.speedBonus, 400);
  assert.equal(b.total, 5700);
});

function solveCrossing(crossing: CrossingDef): boolean {
  const startKey = `${gridKey(crossing.grid)}|rem:${crossing.boats.map((b) => String(b.id)).join(',')}`;
  const seen = new Set<string>([startKey]);
  const stack: { grid: Tile[][]; rem: Boat[]; saved: number }[] = [
    { grid: crossing.grid.map((r) => [...r]), rem: [...crossing.boats], saved: 0 },
  ];
  let nodes = 0;
  while (stack.length > 0 && nodes < 25_000) {
    nodes += 1;
    const cur = stack.pop();
    if (!cur) break;
    if (cur.rem.length === 0) {
      if (cur.saved === crossing.boats.length && countAnchored(cur.grid) === 0) return true;
      continue;
    }
    for (let i = 0; i < cur.rem.length; i += 1) {
      const boat = cur.rem[i];
      if (!boat) continue;
      for (const gate of crossing.gates) {
        const res = simulateLaunch(cur.grid, boat, gate);
        if (res.lost > 0) continue;
        const nextRem = cur.rem.filter((_, idx) => idx !== i);
        const key = `${gridKey(res.nextGrid)}|rem:${nextRem.map((b) => String(b.id)).join(',')}`;
        if (seen.has(key)) continue;
        seen.add(key);
        stack.push({ grid: res.nextGrid, rem: nextRem, saved: cur.saved + res.saved });
      }
    }
  }
  return false;
}

await test('all 18 crossings are 100% solvable with 0 Tide Shifts and non-trivial under naive Gate 0', () => {
  assert.equal(LEVELS.length, 3);
  let total = 0;
  for (let l = 0; l < LEVELS.length; l += 1) {
    const group = CROSSINGS[l];
    assert.ok(group?.length === 6, `level ${String(l)} must have 6 crossings`);
    for (const c of group) {
      total += 1;
      assert.equal(solveCrossing(c), true, `${c.id} must be 100% solvable with 0 Tide Shifts`);

      let g: readonly (readonly Tile[])[] = c.grid;
      let saved = 0;
      let lost = 0;
      const g0 = c.gates[0];
      assert.ok(g0 !== undefined);
      for (const boat of c.boats) {
        const res = simulateLaunch(g, boat, g0);
        g = res.nextGrid;
        saved += res.saved;
        lost += res.lost;
      }
      const trivial = saved === c.boats.length && lost === 0 && countAnchored(g) === 0;
      assert.equal(trivial, false, `${c.id} must not be trivially solved by naive Gate 0`);
    }
  }
  assert.equal(total, 18);
});

await test('i18n dictionaries cover the same keys and placeholders in ja, ko, and he', () => {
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
});
