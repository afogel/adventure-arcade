/**
 * Unit tests for Hanoitori! (Towers-of-Hanoi yakitori cascade puzzle):
 * - Hanoi size stacking rules (smaller/equal legal, larger illegal, clamp shelf, flare block)
 * - Hanoi Tower (4-3-2-1) and Triple Stack detection + special forging
 * - Special blasts (tare horizontal wave, fan vertical blast, yuzu 3x3, gold global cut)
 * - Multiplicative special-on-special combos & VIP delivery to tier 0
 * - Gravity collapse, flare spread, and all 7 stages start with legal moves
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeDocument, setGlobal } from './fakes';

setGlobal('document', new FakeDocument());

const { cellIndex, GrillBoard } = await import('../../src/games/hanoitori/rules');
const { STAGES } = await import('../../src/games/hanoitori/stages');

function seededBoard(): InstanceType<typeof GrillBoard> {
  let s = 42;
  return new GrillBoard(() => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  });
}

await test('Hanoi stacking allows smaller/equal cuts, empty skewers, and clamps, but rejects larger cuts and flares', () => {
  const b = seededBoard();
  b.setup(['4', '2', 'c', 'f', '']);

  // Size 2 onto size 4 -> legal
  assert.equal(b.canMove(1, 0), true);
  // Size 4 onto size 2 -> illegal (Hanoi violation)
  assert.equal(b.canMove(0, 1), false);
  // Size 4 onto empty skewer -> legal
  assert.equal(b.canMove(0, 4), true);
  // Size 4 onto clamp shelf -> legal
  assert.equal(b.canMove(0, 2), true);
  // Size 2 onto burning flare -> illegal
  assert.equal(b.canMove(1, 3), false);
  // Cannot lift clamp or flare
  assert.equal(b.canLift(2), false);
  assert.equal(b.canLift(3), false);
});

await test('completing 4-3-2-1 triggers a Hanoi Tower clear and forges a Bamboo Fan special', () => {
  const b = seededBoard();
  b.setup(['432', '1', '', '', '']);
  assert.equal(b.findClears().length, 0);

  const dst = b.move(1, 0);
  assert.equal(dst, cellIndex(0, 3));
  const groups = b.findClears();
  assert.equal(groups.length, 1);
  const hanoiGroup = groups[0];
  assert.ok(hanoiGroup !== undefined);
  assert.equal(hanoiGroup.kind, 'hanoi');
  assert.equal(hanoiGroup.special, 'fan');

  const res = b.clearGroups(groups, [dst]);
  assert.equal(res.hanoiCount, 1);
  assert.equal(res.made.length, 1);
  const madeHanoi = res.made[0];
  assert.ok(madeHanoi !== undefined);
  assert.equal(madeHanoi.special, 'fan');
  b.collapse();
  assert.equal(b.height(0), 1);
  assert.equal(b.topPiece(0)?.special, 'fan');
});

await test('stacking 3 identical cuts triggers a Triple Stack and forges a Tare Brush that sweeps horizontally', () => {
  const b = seededBoard();
  b.setup(['22', '2', '43', '42', '41']);
  b.move(1, 0);
  const groups = b.findClears();
  assert.equal(groups.length, 1);
  const tripleGroup = groups[0];
  assert.ok(tripleGroup !== undefined);
  assert.equal(tripleGroup.kind, 'triple');
  assert.equal(tripleGroup.special, 'tare');

  const res = b.clearGroups(groups, [cellIndex(0, 2)]);
  const madeTriple = res.made[0];
  assert.ok(madeTriple !== undefined);
  assert.equal(madeTriple.special, 'tare');
  b.collapse();
  // Tare Brush now sits at (0, 0); firing it sweeps tier 0 across all 5 skewers
  const fire = b.clearSpecial(cellIndex(0, 0));
  assert.ok(fire.bursts.length >= 4);
  b.collapse();
  // Pieces that were at tier 1 on skewers 2,3,4 dropped down to tier 0!
  assert.equal(b.at(cellIndex(2, 0)).piece?.size, 3);
  assert.equal(b.at(cellIndex(3, 0)).piece?.size, 2);
  assert.equal(b.at(cellIndex(4, 0)).piece?.size, 1);
});

await test('combining two specials ignores size rules and triggers a multiplicative combo', () => {
  const b = seededBoard();
  b.setup(['43T', '42F', '432', '431', '421']);
  assert.equal(b.moveKind(0, 1), 'combo');
  const res = b.clearCombo(0, 1);
  // Grand Cross-Sear fires both fan column and tare horizontal rows
  assert.ok(res.shots.length >= 2);
  assert.ok(res.bursts.length >= 8);
});

await test('VIP dishes are blast-proof and deliver when reaching tier 0', () => {
  const b = seededBoard();
  b.setup(['4v', 'T', '', '', '']);
  // Tare brush at (1, 0) sweeps tier 0: clears the '4' beneath VIP without destroying VIP
  b.clearSpecial(cellIndex(1, 0));
  b.collapse();
  assert.equal(b.at(cellIndex(0, 0)).piece?.kind, 'vip');
  const delivered = b.deliverVips();
  assert.equal(delivered.length, 1);
  assert.equal(b.height(0), 0);
});

await test('every authored stage loads cleanly with at least one legal move and no pre-triggered clears', () => {
  for (const stage of STAGES) {
    const b = seededBoard();
    b.setup(stage.skewers, stage.ash);
    assert.equal(
      b.findClears().length,
      0,
      `stage "${stage.name}" should not start with auto-clears`,
    );
    assert.notEqual(
      b.hint(),
      null,
      `stage "${stage.name}" must start with at least one legal move`,
    );
  }
});

await test('specials are wild-size and previewDrop / neededNext report exact outcomes', () => {
  const b = seededBoard();
  b.setup(['432', '431', '22', '4T', '']);

  // Ready-to-finish hints
  assert.deepEqual(b.neededNext(0), { kind: 'hanoi', size: 1 });
  assert.deepEqual(b.neededNext(2), { kind: 'triple', size: 2 });
  assert.equal(b.neededNext(4), null);

  // Live drop outcome previews
  assert.equal(b.previewDrop(1, 0), 'hanoi');
  assert.equal(b.previewDrop(1, 2), 'move');
  assert.equal(b.previewDrop(2, 1), 'invalid'); // size 2 cannot land on size 1

  // Wild special (Tare Brush on skewer 3) can land freely onto size 1 on skewer 1!
  assert.equal(b.canMove(3, 1), true);
  assert.equal(b.previewDrop(3, 1), 'move');
});
