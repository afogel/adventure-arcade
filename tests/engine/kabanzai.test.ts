/** Kabanzai!'s rules: turning things over, dropping them in, what spoils, and loads that fit. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { iconProblems } from '../../src/games/kabanzai/art';
import {
  KINDS,
  POINTS,
  everyWayUp,
  extent,
  fillOf,
  fitsSomewhere,
  judge,
  landing,
  load,
  packOnce,
  settled,
  tallyOf,
  tipped,
  turned,
} from '../../src/games/kabanzai/rules';
import type { BagSize, Cell, Kind, Packed } from '../../src/games/kabanzai/rules';

function kind(id: string): Kind {
  const found = KINDS.find((one) => one.id === id);
  assert.ok(found, `there is a ${id}`);
  return found;
}

/** `id` put down as it comes, its corner at (x, y, z). */
function put(id: string, x: number, y: number, z: number, cells?: readonly Cell[]): Packed {
  const what = kind(id);
  return { kind: what, cells: cells ?? what.cells, x, y, z };
}

/** The same numbers every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BOX: BagSize = { w: 3, d: 2, h: 3 };

await test('four quarter turns, or four tips, bring a shape back to where it was', () => {
  for (const one of KINDS) {
    const start = settled(one.cells);
    let spun: Cell[] = start;
    let rolled: Cell[] = start;
    for (let i = 0; i < 4; i++) {
      spun = turned(spun);
      rolled = tipped(rolled);
    }
    assert.deepEqual(spun, start, `${one.id} turned`);
    assert.deepEqual(rolled, start, `${one.id} tipped`);
  }
});

await test('tipping a bottle lays it down; a shape has as many ways up as its symmetry leaves', () => {
  const sake = kind('sake');
  assert.deepEqual(extent(sake.cells), [1, 1, 3]);
  assert.deepEqual(extent(tipped(sake.cells)), [1, 3, 1]);
  assert.deepEqual(extent(turned(tipped(sake.cells))), [3, 1, 1]);
  assert.equal(everyWayUp(sake.cells).length, 3);
  assert.equal(everyWayUp(kind('daruma').cells).length, 1);
  assert.equal(everyWayUp(kind('tee').cells).length, 12);
  for (const one of KINDS)
    for (const way of everyWayUp(one.cells)) assert.equal(way.length, one.cells.length);
});

await test('a thing drops to the floor, or onto what is under it, and must stay under the lid', () => {
  const empty = fillOf(BOX, []);
  const socks = kind('socks').cells;
  assert.equal(landing(empty, socks, 0, 0), 0);
  assert.equal(landing(empty, socks, 2, 0), null, 'over the side');
  assert.equal(landing(empty, socks, -1, 0), null);
  const one = fillOf(BOX, [put('gacha', 1, 0, 0)]);
  assert.equal(landing(one, socks, 0, 0), 1, 'half of it rests on the capsule');
  assert.equal(landing(one, socks, 0, 1), 0);
  const sake = kind('sake').cells;
  assert.equal(landing(empty, sake, 0, 0), 0);
  assert.equal(landing(one, sake, 1, 0), null, 'a bottle on a capsule sticks out');
  assert.equal(landing(one, tipped(sake), 1, 0), null, 'and lying front to back it is too long');
  assert.equal(landing(one, turned(tipped(sake)), 0, 0), 1);
  assert.equal(landing(fillOf({ w: 3, d: 2, h: 2 }, []), sake, 0, 0), null, 'taller than the bag');
});

await test('a torii can stand over something small', () => {
  const torii = kind('torii').cells;
  const one = fillOf(BOX, [put('gacha', 1, 0, 0)]);
  assert.equal(landing(one, torii, 0, 0), 0);
  const tall = fillOf(BOX, [put('neko', 1, 0, 0)]);
  assert.equal(landing(tall, torii, 0, 0), 1, 'but not over something as tall as itself');
});

await test('fitsSomewhere tries every way up', () => {
  const low: BagSize = { w: 3, d: 1, h: 1 };
  assert.equal(fitsSomewhere(fillOf(low, []), kind('sake').cells), true);
  assert.equal(fitsSomewhere(fillOf(low, [put('gacha', 1, 0, 0)]), kind('sake').cells), false);
  assert.equal(fitsSomewhere(fillOf(low, []), kind('daruma').cells), false);
});

await test('clean clothes touching dirty ones get smelly, side by side or stacked', () => {
  const beside = judge(BOX, [put('socks', 0, 0, 0), put('dsock', 2, 0, 0)]);
  assert.deepEqual(beside.smelly, [true, false]);
  const apart = judge(BOX, [put('socks', 0, 0, 0), put('dsock', 2, 1, 0)]);
  assert.deepEqual(apart.smelly, [false, false]);
  const stacked = judge(BOX, [put('dsock', 0, 0, 0), put('socks', 0, 0, 1)]);
  assert.deepEqual(stacked.smelly, [false, true]);
  const walled = judge(BOX, [put('socks', 0, 0, 0), put('gacha', 2, 0, 0), put('dsock', 2, 1, 0)]);
  assert.deepEqual(walled.smelly, [false, false, false], 'a capsule between them is enough');
});

await test('something fragile cracks under something hard, and is padded by clothes', () => {
  const cups = put('cups', 0, 0, 0);
  const crushed = judge(BOX, [cups, put('kitkat', 0, 0, 1)]);
  assert.deepEqual(crushed.cracked, [true, false]);
  assert.deepEqual(crushed.padded, [false, false]);
  const covered = judge(BOX, [cups, put('dundies', 0, 0, 1)]);
  assert.deepEqual(covered.cracked, [false, false]);
  assert.deepEqual(covered.padded, [true, false]);
  const beside = judge(BOX, [cups, put('kitkat', 0, 1, 0)]);
  assert.deepEqual(beside.cracked, [false, false], 'hard things beside it do no harm');
  assert.deepEqual(beside.padded, [false, false]);
  const both = judge(BOX, [cups, put('kitkat', 0, 0, 1), put('dsock', 2, 0, 0)]);
  assert.deepEqual(both.padded, [false, false, false], 'padding does not mend a crack');
  const onTop = judge(BOX, [put('kitkat', 0, 0, 0), put('cups', 0, 0, 1)]);
  assert.deepEqual(onTop.cracked, [false, false], 'fragile on top of hard is fine');
});

await test('a layer with no gap counts, and the score adds up', () => {
  const floor = [put('jeans', 0, 0, 0), put('jeans', 0, 1, 0)];
  assert.equal(judge(BOX, floor).layers, 1);
  assert.equal(judge(BOX, [put('jeans', 0, 0, 0), put('socks', 0, 1, 0)]).layers, 0);
  const bags = [{ size: BOX, packed: floor }];
  const done = tallyOf(bags, 0, 12.7);
  assert.equal(done.cells, 6);
  assert.equal(done.everything, true);
  assert.equal(done.spotless, true);
  assert.equal(
    done.total,
    6 * POINTS.cell + POINTS.layer + POINTS.everything + 12 * POINTS.second + POINTS.spotless,
  );
  const left = tallyOf(bags, 2, 30);
  assert.equal(left.everything, false);
  assert.equal(left.total, 6 * POINTS.cell + POINTS.layer + 2 * POINTS.left);
  const going = tallyOf(bags, 0, 30, false);
  assert.equal(going.total, 6 * POINTS.cell + POINTS.layer, 'nothing for finishing until it is');
  assert.equal(tallyOf([{ size: BOX, packed: [] }], 9, 0).total, 0, 'never below nothing');
});

await test('every load fits its bags with nothing smelly and nothing cracked', () => {
  const stages: BagSize[][] = [
    [{ w: 4, d: 4, h: 2 }],
    [{ w: 4, d: 5, h: 3 }],
    [{ w: 5, d: 6, h: 3 }],
    [
      { w: 4, d: 4, h: 3 },
      { w: 5, d: 6, h: 3 },
    ],
  ];
  stages.forEach((sizes, stage) => {
    const room = sizes.reduce((sum, size) => sum + size.w * size.d * size.h, 0);
    const kinds = KINDS.filter((one) => one.from <= stage);
    for (const share of [0.66, 0.78, 0.9]) {
      for (let seed = 1; seed <= 5; seed++) {
        const target = Math.round(room * share);
        const made = packOnce(sizes, kinds, target, seeded(seed));
        const tally = tallyOf(made.bags, 0, 0);
        assert.equal(tally.cracked, 0);
        assert.equal(tally.smelly, 0);
        assert.equal(tally.packed, made.things.length);
        const things = load(sizes, stage, share, seeded(seed));
        const cells = things.reduce((sum, one) => sum + one.cells.length, 0);
        assert.ok(cells <= target + 1, `stage ${String(stage)}: no more than the target`);
        assert.ok(
          cells >= target - 3,
          `stage ${String(stage)}: close to the target, got ${String(cells)} of ${String(target)}`,
        );
        assert.ok(things.every((one) => one.from <= stage));
      }
    }
  });
});

await test('every thing has a picture', () => {
  assert.deepEqual(iconProblems(KINDS), []);
  assert.equal(new Set(KINDS.map((one) => one.id)).size, KINDS.length);
});
