/** The arithmetic behind the walkthrough view (engine/walk-math.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  RING_PANINI,
  distanceOf,
  ease,
  fitRing,
  fitView,
  flatWindow,
  lensOf,
  multiply,
  pointOf,
  poseBetween,
  poseMatrix,
  projectView,
  projection,
  radians,
  ringAngle,
  ringLens,
  ringPoint,
  ringSpan,
  ringSpot,
  safeBackup,
  samePose,
  slidPart,
  spotAt,
  transform,
  turnBetween,
  turnSwing,
  unprojectView,
  viewMatrix,
  zoomFit,
} from '../../src/games/engine/walk-math';

const near = (a: number, b: number, by = 1e-5): void => {
  assert.ok(Math.abs(a - b) <= by, `${String(a)} is not near ${String(b)}`);
};

await test('ease starts and ends at rest and passes the middle', () => {
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  near(ease(0.5), 0.5);
  assert.equal(ease(-3), 0);
  assert.equal(ease(7), 1);
  assert.ok(ease(0.1) < 0.1);
});

await test('turnBetween goes the shorter way round', () => {
  near(turnBetween(radians(350), radians(10)), radians(20));
  near(turnBetween(radians(10), radians(350)), radians(-20));
  near(turnBetween(0, radians(90)), radians(90));
});

await test('poseBetween moves and turns part of the way', () => {
  const half = poseBetween(
    { at: [0, 1, 0], yaw: radians(350), pitch: 0 },
    { at: [2, 1, -4], yaw: radians(10), pitch: radians(10) },
    0.5,
  );
  near(half.at[0], 1);
  near(half.at[2], -2);
  near(half.yaw, radians(360));
  near(half.pitch, radians(5));
});

await test('distanceOf reads white as nearest and black as farthest', () => {
  near(distanceOf(1, 0.5, 20), 0.5);
  near(distanceOf(0, 0.5, 20), 20);
  // even steps of 1/distance: the middle value is much nearer than half way
  assert.ok(distanceOf(0.5, 0.5, 20) < 1.1);
  near(distanceOf(4, 0.5, 20), 0.5);
});

await test('a point of a picture comes back to the same place on the screen', () => {
  const lens = lensOf(90, 400, 300);
  near(lens[0], 1);
  near(lens[1], 0.75);
  const pose = { at: [3, 1.5, -2] as const, yaw: radians(40), pitch: radians(-5) };
  const screen = multiply(projection(lens[0], lens[1], 0.1, 50), viewMatrix(pose));
  for (const [u, v, far] of [
    [0.5, 0.5, 4],
    [0.1, 0.9, 1],
    [0.8, 0.2, 12],
  ] as const) {
    const world = transform(poseMatrix(pose), pointOf(u, v, far, lens));
    const at = transform(screen, [world.x, world.y, world.z]);
    assert.ok(at.w > 0);
    near(at.x * 0.5 + 0.5, u, 1e-4);
    near(0.5 - at.y * 0.5, v, 1e-4);
  }
});

await test('fitView never looks past the edge of the picture', () => {
  const tall = lensOf(62, 9, 16);
  const wide = lensOf(92, 16, 9);
  for (const lens of [tall, wide]) {
    for (const aspect of [0.46, 0.9, 1.6]) {
      const fit = fitView(lens, aspect);
      near(fit.tanH / fit.tanV, aspect, 1e-6);
      assert.ok(Math.atan(fit.tanH) + fit.yawRange <= Math.atan(lens[0]) + 1e-9);
      assert.ok(Math.atan(fit.tanV) + fit.pitchRange <= Math.atan(lens[1]) + 1e-9);
      assert.ok(fit.yawRange >= 0 && fit.pitchRange >= 0);
    }
  }
  // a wide picture on a tall phone leaves a long way to look along it
  assert.ok(fitView(wide, 0.46).yawRange > radians(20));
});

await test('flatWindow stays inside the picture however far the player looks', () => {
  const lens = lensOf(92, 16, 9);
  const fit = fitView(lens, 0.5);
  const middle = flatWindow(lens, fit, 0, 0);
  near(middle.u + middle.w / 2, 0.5);
  near(middle.v + middle.h / 2, 0.5);
  const right = flatWindow(lens, fit, 5, 5);
  near(right.u + right.w, 1);
  near(right.v, 0);
  const left = flatWindow(lens, fit, -5, -5);
  near(left.u, 0);
  near(left.v + left.h, 1);
});

await test('spotAt picks the nearest spot within reach', () => {
  const spots = [
    { id: 'a', u: 0.2, v: 0.5 },
    { id: 'b', u: 0.3, v: 0.5 },
    { id: 'c', u: 0.8, v: 0.8, reach: 0.2 },
  ];
  assert.equal(spotAt(spots, 0.21, 0.5, 1)?.id, 'a');
  assert.equal(spotAt(spots, 0.27, 0.5, 1)?.id, 'b');
  assert.equal(spotAt(spots, 0.5, 0.2, 1), null);
  assert.equal(spotAt(spots, 0.65, 0.8, 1)?.id, 'c');
  // on a tall picture the same step up or down is further than it is across
  assert.equal(spotAt(spots, 0.2, 0.56, 1)?.id, 'a');
  assert.equal(spotAt(spots, 0.2, 0.56, 0.5), null);
});

await test('a spot in a ring comes back from the direction it lies in', () => {
  const lens = ringLens(1194, 336);
  near(lens, (Math.PI * 336) / 1194);
  near(ringAngle(0.25), 0);
  near(ringAngle(0.5), Math.PI / 2);
  // straight ahead is a quarter of the way across, and down the -z axis like any other stop
  const ahead = ringPoint(0.25, 0.5, 3, lens);
  near(ahead[0], 0);
  near(ahead[2], -3);
  for (const [u, v] of [
    [0.02, 0.3],
    [0.25, 0.5],
    [0.6, 0.8],
    [0.97, 0.1],
  ] as const) {
    const back = ringSpot(ringPoint(u, v, 4.2, lens), lens);
    near(back.u, u);
    near(back.v, v);
  }
});

await test('fitRing fills the height a ring has and never looks past its top', () => {
  const lens = ringLens(1194, 336);
  for (const aspect of [0.46, 0.9, 1.8]) {
    const fit = fitRing(lens, aspect);
    near(fit.tanH / fit.tanV, aspect, 1e-6);
    assert.ok(Math.atan(fit.tanV) + fit.pitchRange <= Math.atan(lens) + 1e-9);
    assert.ok(fit.tanH <= Math.tan(radians(50)) + 1e-9);
  }
});

await test('a sliding door keeps to its box and is gone once it has slid its own width', () => {
  const box = [0.2, 0.3, 0.4, 0.9] as const;
  assert.deepEqual(slidPart(box, [0.2, 0], 0), { from: box, to: box });
  const half = slidPart(box, [0.2, 0], 0.5);
  assert.ok(half);
  // the door's left half is still in sight, now in the right half of the doorway
  near(half.from[0], 0.2);
  near(half.from[2], 0.3);
  near(half.to[0], 0.3);
  near(half.to[2], 0.4);
  assert.equal(slidPart(box, [0.2, 0], 1), null);
  // a drawer coming down and out by half its height
  const drawer = slidPart(box, [0, -0.3], 1);
  assert.ok(drawer);
  near(drawer.to[1], 0.3);
  near(drawer.to[3], 0.6);
  near(drawer.from[1], 0.6);
});

await test('samePose compares position, wrapped yaw, and pitch', () => {
  const base = { at: [0, 1.5, 0] as const, yaw: 0, pitch: 0 };
  assert.equal(samePose(base, { at: [0, 1.5, 0], yaw: Math.PI * 2, pitch: 0 }), true);
  assert.equal(samePose(base, { at: [0.01, 1.5, 0], yaw: 0, pitch: 0 }), false);
  assert.equal(samePose(base, { at: [0, 1.5, 0], yaw: radians(1), pitch: 0 }), false);
  assert.equal(samePose(base, { at: [0, 1.5, 0], yaw: 0, pitch: radians(1) }), false);
});

await test('safeBackup keeps near picture edges strictly outside the view', () => {
  for (const aspect of [0.46, 1.33, 2.16]) {
    for (const fov of [62, 92]) {
      const lens = lensOf(fov, 16, 9);
      const fit = fitView(lens, aspect);
      const near = 1.0;
      const d = safeBackup(lens, fit, near, false);
      assert.ok((lens[0] * near) / (near + d) > fit.tanH);
      assert.ok((lens[1] * near) / (near + d) > fit.tanV);
    }
    const ring = [1, ringLens(1194, 336)] as const;
    const fit = fitRing(ring[1], aspect);
    const near = 2.2;
    const d = safeBackup(ring, fit, near, true);
    assert.ok((ring[1] * near) / (near + d) > fit.tanV);
  }
});

await test('turnSwing covers the wipe band with zero gaps or edge seams from lookX = +1', () => {
  for (const aspect of [0.46, 1.33, 1.8, 2.16]) {
    for (const fov of [62, 92]) {
      const lens = lensOf(fov, 16, 9);
      const fit = fitView(lens, aspect);
      const half = Math.atan(lens[0]);
      const swing = turnSwing(lens, lens, fit, fit, false, false);
      for (const along of [0, 0.25, 0.5, 0.75, 1]) {
        const e = ease(along);
        const leaveR = 0.5 + (0.5 * Math.tan(half - fit.yawRange - swing * e * e)) / fit.tanH;
        const arriveL = 0.5 + (0.5 * Math.tan(-half + swing * (1 - e))) / fit.tanH;
        const xHi = Math.min(1, 1.3 * (1 - along));
        const xLo = Math.max(0, 1 - 1.3 * along);
        assert.ok(
          leaveR > arriveL,
          `gap at fov=${String(fov)} aspect=${String(aspect)} along=${String(along)}`,
        );
        if (along < 1) {
          assert.ok(
            leaveR >= xHi,
            `leave seam at fov=${String(fov)} aspect=${String(aspect)} along=${String(along)}`,
          );
        }
        if (along > 0) {
          assert.ok(
            arriveL <= xLo,
            `arrive seam at fov=${String(fov)} aspect=${String(aspect)} along=${String(along)}`,
          );
        }
      }
    }
  }
});

await test('zoomFit narrows FOV while preserving aspect and clamping within source picture', () => {
  const flat = lensOf(90, 16, 9);
  const baseFlat = fitView(flat, 16 / 9);
  assert.equal(zoomFit(baseFlat, flat, false, 1), baseFlat);
  assert.equal(zoomFit(baseFlat, flat, false, 0.5), baseFlat);

  const zoomed = zoomFit(baseFlat, flat, false, 1.8);
  near(zoomed.tanH, baseFlat.tanH / 1.8);
  near(zoomed.tanV, baseFlat.tanV / 1.8);
  near(zoomed.tanH / zoomed.tanV, 16 / 9, 1e-6);
  assert.ok(zoomed.yawRange > baseFlat.yawRange);
  assert.ok(zoomed.pitchRange > baseFlat.pitchRange);
  assert.ok(Math.atan(zoomed.tanH) + zoomed.yawRange <= Math.atan(flat[0]) + 1e-9);
  assert.ok(Math.atan(zoomed.tanV) + zoomed.pitchRange <= Math.atan(flat[1]) + 1e-9);

  const clampedMax = zoomFit(baseFlat, flat, false, 2.2);
  const overZoom = zoomFit(baseFlat, flat, false, 5);
  assert.deepEqual(overZoom, clampedMax);

  const ring = [1, ringLens(1194, 336)] as const;
  const baseRing = fitRing(ring[1], 16 / 9);
  const zoomedRing = zoomFit(baseRing, ring, true, 1.75);
  near(zoomedRing.tanH, baseRing.tanH / 1.75);
  near(zoomedRing.tanV, baseRing.tanV / 1.75);
  assert.equal(zoomedRing.yawRange, Math.PI);
  assert.ok(zoomedRing.pitchRange > baseRing.pitchRange);
  assert.ok(Math.atan(zoomedRing.tanV) + zoomedRing.pitchRange <= Math.atan(ring[1]) + 1e-9);
});

await test('stereographic Panini keeps verticals plumb under vertical panning and round-trips screen rays', () => {
  const lens = ringLens(2048, 576);
  const fit = fitRing(lens, 1.8);
  near(ringSpan(fit.tanH, RING_PANINI), 120 / 360);
  // Any vertical line (constant u, varying v) keeps identical screen x across ndcShift values
  for (const u of [0.12, 0.25, 0.38]) {
    const xs = [-0.25, 0, 0.25].flatMap((ndcShift) =>
      [0.15, 0.5, 0.85].map((v) => {
        const p = ringPoint(u, v, 3.5, lens);
        const proj = projectView(p, fit.tanH, fit.tanV, 0.1, 80, RING_PANINI, ndcShift);
        assert.ok(proj.inFront);
        return proj.x;
      }),
    );
    for (const x of xs) near(x, xs[0] ?? 0, 1e-6);
  }
  // Round-trip screen coordinates (x, y) -> unprojectView -> projectView across vertical lens shifts
  for (const ndcShift of [-0.3, 0, 0.3]) {
    for (const [sx, sy] of [
      [0.1, 0.2],
      [0.5, 0.5],
      [0.9, 0.8],
    ] as const) {
      const ray = unprojectView(sx, sy, fit.tanH, fit.tanV, RING_PANINI, ndcShift);
      const back = projectView(
        [ray[0] * 4, ray[1] * 4, ray[2] * 4],
        fit.tanH,
        fit.tanV,
        0.1,
        80,
        RING_PANINI,
        ndcShift,
      );
      assert.ok(back.inFront);
      near(back.x * 0.5 + 0.5, sx, 1e-5);
      near(0.5 - back.y * 0.5, sy, 1e-5);
    }
  }
});
