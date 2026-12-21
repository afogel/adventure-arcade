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
  cloneGrid,
  countAnchored,
  countFlipTiles,
  createLiveLaunch,
  finishLiveVoyage,
  gridKey,
  passThreshold,
  previewPath,
  scoreCrossing,
  simulateLaunch,
  simulateLaunchWithMidShift,
  stepLiveArrival,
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
  assert.equal(b.photoBonus, 1000);
  assert.equal(b.perfectBonus, 1000);
  assert.equal(b.tideBonus, 600);
  assert.equal(b.speedBonus, 400);
  assert.equal(b.total, 6200);
});

await test('createLiveLaunch steps match simulateLaunch identically without mid-shift', () => {
  const g = emptyGrid();
  setCell(g, 1, 2, { kind: 'anchor', color: 'coral', held: null });
  setCell(g, 3, 4, { kind: 'switch', color: 'coral' });
  setCell(g, 3, 2, { kind: 'photo', snapped: false });
  setCell(g, 3, 1, { kind: 'flip', dir: 'N', alt: 'W' });

  const parked = simulateLaunch(g, RED_HAT_BUBBLE, 1);
  const expected = simulateLaunch(parked.nextGrid, GOLD_ONION_JET, 3);

  const liveGrid = cloneGrid(parked.nextGrid);
  const live = createLiveLaunch(liveGrid, GOLD_ONION_JET, 3);
  while (live.current !== null) {
    while (live.current.phase === 'travel') {
      stepLiveArrival(live);
    }
    finishLiveVoyage(live);
  }
  assert.equal(live.savedBoats.length, expected.saved);
  assert.equal(live.lostBoats.length, expected.lost);
  assert.equal(live.photosSnapped, expected.photosSnapped);
  assert.equal(live.flippedCount, expected.flippedCount);
  assert.equal(live.bellsRung, expected.bellsRung);
  assert.equal(gridKey(live.grid), gridKey(expected.nextGrid));
});

await test('simulateLaunchWithMidShift unlocks greedy photo detours that fail under pre-launch shift', () => {
  const g = emptyGrid();
  setCell(g, 3, 4, { kind: 'flip', dir: 'N', alt: 'S' });
  setCell(g, 3, 1, { kind: 'flip', dir: 'N', alt: 'W' });
  setCell(g, 2, 1, { kind: 'photo', snapped: false });
  setCell(g, 1, 1, { kind: 'arrow', dir: 'N' });
  setCell(g, 1, 0, { kind: 'photo', snapped: false });

  assert.equal(countFlipTiles(g), 2);
  // 0 shifts: safe, 0 photos
  const noShift = simulateLaunch(g, GOLD_ONION_JET, 3);
  assert.equal(noShift.saved, 1);
  assert.equal(noShift.lost, 0);
  assert.equal(noShift.photosSnapped, 0);

  // Pre-launch shift (0 steps): flips (3,4) to 'S' -> sails off bottom!
  const preShift = simulateLaunchWithMidShift(g, GOLD_ONION_JET, 3, 0);
  assert.equal(preShift.saved, 0);
  assert.equal(preShift.lost, 1);

  // Live mid-voyage shift (after arriving at (3,4), step 2): flips (3,1) to 'W' -> snaps BOTH photos!
  const midShift = simulateLaunchWithMidShift(g, GOLD_ONION_JET, 3, 2);
  assert.equal(midShift.saved, 1);
  assert.equal(midShift.lost, 0);
  assert.equal(midShift.photosSnapped, 2);
});

interface SolveOptions {
  readonly onlyGate?: number;
  readonly fixedQueueOrder?: boolean;
  readonly forbidFlips?: boolean;
  readonly forbidBells?: boolean;
  readonly forbidAnchors?: boolean;
  readonly forbidBumps?: boolean;
  readonly requireZeroPhotos?: boolean;
}

function countPhotoTiles(grid: readonly (readonly Tile[])[]): number {
  let count = 0;
  for (const row of grid) {
    for (const tile of row) {
      if (tile.kind === 'photo') count += 1;
    }
  }
  return count;
}

function countSnappedPhotos(grid: readonly (readonly Tile[])[]): number {
  let count = 0;
  for (const row of grid) {
    for (const tile of row) {
      if (tile.kind === 'photo' && tile.snapped) count += 1;
    }
  }
  return count;
}

function solveCrossing(crossing: CrossingDef, opts: SolveOptions = {}): boolean {
  const startKey = `${gridKey(crossing.grid)}|rem:${crossing.boats.map((b) => String(b.id)).join(',')}`;
  const seen = new Set<string>([startKey]);
  const stack: { grid: Tile[][]; rem: Boat[]; saved: number }[] = [
    { grid: crossing.grid.map((r) => [...r]), rem: [...crossing.boats], saved: 0 },
  ];
  const gates = opts.onlyGate !== undefined ? [opts.onlyGate] : crossing.gates;
  let nodes = 0;
  while (stack.length > 0 && nodes < 100_000) {
    nodes += 1;
    const cur = stack.pop();
    if (!cur) break;
    if (cur.rem.length === 0) {
      if (cur.saved === crossing.boats.length && countAnchored(cur.grid) === 0) return true;
      continue;
    }
    const indices = opts.fixedQueueOrder === true ? [0] : cur.rem.map((_, idx) => idx);
    for (const i of indices) {
      const boat = cur.rem[i];
      if (!boat) continue;
      for (const gate of gates) {
        const res = simulateLaunch(cur.grid, boat, gate);
        if (res.lost > 0) continue;
        if (opts.forbidFlips === true && res.flippedCount > 0) continue;
        if (opts.forbidBells === true && res.bellsRung > 0) continue;
        if (opts.forbidAnchors === true && countAnchored(res.nextGrid) > 0) continue;
        if (opts.forbidBumps === true && res.bumps > 0) continue;
        if (opts.requireZeroPhotos === true && res.photosSnapped > 0) continue;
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

function solveWithPhotos(
  crossing: CrossingDef,
  maxShifts: number,
  allowMidShift: boolean,
  requiredPhotos: number,
): boolean {
  const hasFlips = countFlipTiles(crossing.grid) > 0;
  const startKey = `${gridKey(crossing.grid)}|rem:${crossing.boats.map((b) => String(b.id)).join(',')}|s:${String(maxShifts)}`;
  const seen = new Set<string>([startKey]);
  const stack: { grid: Tile[][]; rem: Boat[]; saved: number; shiftsLeft: number }[] = [
    {
      grid: crossing.grid.map((r) => [...r]),
      rem: [...crossing.boats],
      saved: 0,
      shiftsLeft: maxShifts,
    },
  ];
  let nodes = 0;
  while (stack.length > 0 && nodes < 100_000) {
    nodes += 1;
    const cur = stack.pop();
    if (!cur) break;
    if (cur.rem.length === 0) {
      if (
        cur.saved === crossing.boats.length &&
        countAnchored(cur.grid) === 0 &&
        countSnappedPhotos(cur.grid) >= requiredPhotos
      ) {
        return true;
      }
      continue;
    }

    for (let i = 0; i < cur.rem.length; i += 1) {
      const boat = cur.rem[i];
      if (!boat) continue;
      const nextRem = cur.rem.filter((_, idx) => idx !== i);
      const remKey = nextRem.map((b) => String(b.id)).join(',');
      for (const gate of crossing.gates) {
        // Branch 1: no shift during this launch
        const res0 = simulateLaunch(cur.grid, boat, gate);
        if (res0.lost === 0) {
          const key = `${gridKey(res0.nextGrid)}|rem:${remKey}|s:${String(cur.shiftsLeft)}`;
          if (!seen.has(key)) {
            seen.add(key);
            stack.push({
              grid: res0.nextGrid,
              rem: nextRem,
              saved: cur.saved + res0.saved,
              shiftsLeft: cur.shiftsLeft,
            });
          }
        }
        // Branch 2: pre-launch shift (shiftAfterSteps = 0)
        if (cur.shiftsLeft > 0 && hasFlips) {
          const resPre = simulateLaunchWithMidShift(cur.grid, boat, gate, 0);
          if (resPre.lost === 0) {
            const key = `${gridKey(resPre.nextGrid)}|rem:${remKey}|s:${String(cur.shiftsLeft - 1)}`;
            if (!seen.has(key)) {
              seen.add(key);
              stack.push({
                grid: resPre.nextGrid,
                rem: nextRem,
                saved: cur.saved + resPre.saved,
                shiftsLeft: cur.shiftsLeft - 1,
              });
            }
          }
          // Branch 3: live mid-voyage shift after primary boat steps 1..primaryLen
          if (allowMidShift) {
            const baseTrace = res0.voyages[0];
            const maxStep = Math.max(8, (baseTrace?.steps.length ?? 0) + 1);
            for (let k = 1; k <= maxStep; k += 1) {
              const resMid = simulateLaunchWithMidShift(cur.grid, boat, gate, k);
              if (resMid.lost > 0) continue;
              const key = `${gridKey(resMid.nextGrid)}|rem:${remKey}|s:${String(cur.shiftsLeft - 1)}`;
              if (seen.has(key)) continue;
              seen.add(key);
              stack.push({
                grid: resMid.nextGrid,
                rem: nextRem,
                saved: cur.saved + resMid.saved,
                shiftsLeft: cur.shiftsLeft - 1,
              });
            }
          }
        }
      }
    }
  }
  return false;
}

const LIVE_SHIFT_CROSSINGS = new Set([
  'c3-bell',
  'c4-anchor',
  'c5-twin',
  'c6-onaruto',
  's3-bell',
  's4-anchor',
  'k3-bell',
  'k4-anchor',
]);

await test('all 18 crossings satisfy strict anti-cheese and greedy photo route proofs', () => {
  assert.equal(LEVELS.length, 3);
  let total = 0;
  for (let l = 0; l < LEVELS.length; l += 1) {
    const levelDef = LEVELS[l];
    assert.ok(levelDef !== undefined);
    const group = CROSSINGS[l];
    assert.ok(group?.length === 6, `level ${String(l)} must have 6 crossings`);
    for (const [idx, c] of group.entries()) {
      total += 1;

      assert.equal(solveCrossing(c), true, `${c.id} must be 100% solvable with 0 Tide Shifts`);
      const totalPhotos = countPhotoTiles(c.grid);
      assert.ok(totalPhotos >= 1, `${c.id} must have at least 1 optional photo buoy`);
      assert.equal(
        solveCrossing(c, { requireZeroPhotos: true }),
        true,
        `${c.id} must have a 0-shift safe win with 0 freebie photos`,
      );
      assert.equal(
        solveWithPhotos(c, levelDef.shifts, true, totalPhotos),
        true,
        `${c.id} must allow snapping all ${String(totalPhotos)} greedy photos within ${String(levelDef.shifts)} shifts`,
      );
      if (LIVE_SHIFT_CROSSINGS.has(c.id)) {
        assert.equal(
          solveWithPhotos(c, 0, false, totalPhotos),
          false,
          `${c.id} must not grant all greedy photos with 0 Tide Shifts`,
        );
        assert.equal(
          solveWithPhotos(c, levelDef.shifts, false, totalPhotos),
          false,
          `${c.id} must require a live mid-voyage Tide Shift to snap all greedy photos`,
        );
      }

      for (const gate of c.gates) {
        assert.equal(
          solveCrossing(c, { onlyGate: gate }),
          false,
          `${c.id} must not be cheeseable using only Gate ${String(gate)}`,
        );
      }
      if (idx >= 1) {
        assert.equal(
          solveCrossing(c, { fixedQueueOrder: true }),
          false,
          `${c.id} must require reordering the launch queue`,
        );
      }
      if (idx === 1) {
        assert.equal(
          solveCrossing(c, { forbidFlips: true }),
          false,
          `${c.id} must require flip arrows`,
        );
      }
      if (idx === 2) {
        assert.equal(
          solveCrossing(c, { forbidBells: true }),
          false,
          `${c.id} must require ringing a buoy bell`,
        );
      }
      if (idx === 3) {
        assert.equal(
          solveCrossing(c, { forbidAnchors: true }),
          false,
          `${c.id} must require parking in an anchor eddy`,
        );
        assert.equal(
          solveCrossing(c, { forbidBells: true }),
          false,
          `${c.id} must require ringing a buoy bell`,
        );
      }
      if (idx === 4) {
        assert.equal(
          solveCrossing(c, { forbidBumps: true }),
          false,
          `${c.id} must require sideways anchor bump-push`,
        );
        assert.equal(
          solveCrossing(c, { forbidBells: true }),
          false,
          `${c.id} must require ringing a buoy bell`,
        );
      }
      if (idx === 5) {
        assert.equal(
          solveCrossing(c, { forbidAnchors: true }),
          false,
          `${c.id} must require parking in an anchor eddy`,
        );
        assert.equal(
          solveCrossing(c, { forbidBells: true }),
          false,
          `${c.id} must require ringing a buoy bell`,
        );
        if (l >= 1) {
          assert.equal(
            solveCrossing(c, { forbidBumps: true }),
            false,
            `${c.id} must require sideways anchor bump-push`,
          );
        }
        if (l === 2) {
          assert.equal(
            solveCrossing(c, { forbidFlips: true }),
            false,
            `${c.id} must require flip arrows`,
          );
        }
      }
    }
  }
  assert.equal(total, 18);
});

await test('i18n dictionaries cover all crossing labels and keep parity across ja, ko, and he', () => {
  const jaDict = DICTS.ja ?? {};
  const koDict = DICTS.ko ?? {};
  const heDict = DICTS.he ?? {};
  for (const group of CROSSINGS) {
    for (const c of group) {
      assert.ok(c.name in jaDict, `ja missing crossing name "${c.name}"`);
      assert.ok(c.subtitle in jaDict, `ja missing crossing subtitle "${c.subtitle}"`);
    }
  }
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
