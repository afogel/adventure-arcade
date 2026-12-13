/** The frame loop (engine/loop.ts), driven by a requestAnimationFrame the test controls. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { startLoop } from '../../src/games/engine/loop';
import { setGlobal } from './fakes';

/** The frames booked and not yet run, by id. */
let booked = new Map<number, (ts: number) => void>();
let lastId = 0;
const page = { hidden: false };

/** Runs the frames that are booked, at time `ts` (in milliseconds, as the browser gives it). */
function frameAt(ts: number): void {
  const due = [...booked.values()];
  booked = new Map();
  for (const callback of due) callback(ts);
}

beforeEach(() => {
  booked = new Map();
  lastId = 0;
  page.hidden = false;
  setGlobal('document', page);
  setGlobal('requestAnimationFrame', (callback: (ts: number) => void): number => {
    booked.set(++lastId, callback);
    return lastId;
  });
  setGlobal('cancelAnimationFrame', (id: number): void => {
    booked.delete(id);
  });
});

/** A game that writes down every `dt` it is updated with and counts its draws. */
function recorder(): {
  dts: number[];
  draws: () => number;
  update: (dt: number) => void;
  draw: () => void;
} {
  const dts: number[] = [];
  let draws = 0;
  return {
    dts,
    draws: () => draws,
    update: (dt) => {
      dts.push(dt);
    },
    draw: () => {
      draws++;
    },
  };
}

await test('nothing runs until the first frame, then update and draw run once per frame', () => {
  const game = recorder();
  startLoop(game.update, game.draw);
  assert.equal(game.dts.length, 0);
  assert.equal(booked.size, 1);
  frameAt(16);
  frameAt(32);
  assert.equal(game.dts.length, 2);
  assert.equal(game.draws(), 2);
  assert.equal(booked.size, 1);
});

await test('update runs before draw', () => {
  const order: string[] = [];
  startLoop(
    () => order.push('update'),
    () => order.push('draw'),
  );
  frameAt(16);
  assert.deepEqual(order, ['update', 'draw']);
});

await test('dt is the time since the last frame, in seconds', () => {
  const game = recorder();
  startLoop(game.update, game.draw);
  frameAt(1000);
  frameAt(1016);
  frameAt(1041);
  assert.equal(game.dts[1], 0.016);
  assert.equal(game.dts[2], 0.025);
});

await test('dt is capped at 50 ms, however long the stall', () => {
  const game = recorder();
  startLoop(game.update, game.draw);
  frameAt(1000); // the first frame: a second since "time 0"
  frameAt(1016);
  frameAt(9000); // a background tab
  frameAt(9050);
  frameAt(9101);
  assert.deepEqual(game.dts, [0.05, 0.016, 0.05, 0.05, 0.05]);
});

await test('two frames at the same instant give a dt of 0, never NaN', () => {
  const game = recorder();
  startLoop(game.update, game.draw);
  frameAt(0);
  frameAt(0);
  frameAt(Number.NaN);
  assert.deepEqual(game.dts, [0, 0, 0]);
});

await test('pauseWhenHidden still draws a hidden page, but does not update it', () => {
  const game = recorder();
  startLoop(game.update, game.draw, { pauseWhenHidden: true });
  frameAt(16);
  page.hidden = true;
  frameAt(32);
  frameAt(48);
  assert.equal(game.dts.length, 1);
  assert.equal(game.draws(), 3);
  page.hidden = false;
  frameAt(64);
  assert.deepEqual(game.dts, [0.016, 0.016]);
});

await test('without pauseWhenHidden a hidden page is updated all the same', () => {
  const game = recorder();
  startLoop(game.update, game.draw);
  page.hidden = true;
  frameAt(16);
  frameAt(32);
  assert.equal(game.dts.length, 2);
});

await test('the function startLoop returns stops the loop', () => {
  const game = recorder();
  const stop = startLoop(game.update, game.draw);
  frameAt(16);
  stop();
  assert.equal(booked.size, 0);
  frameAt(32);
  assert.equal(game.dts.length, 1);
  assert.equal(game.draws(), 1);
  stop(); // stopping twice is harmless
});

await test('a loop stopped from inside its own update books no more frames', () => {
  const stopper: { stop: () => void } = { stop: () => undefined };
  let updates = 0;
  let draws = 0;
  stopper.stop = startLoop(
    () => {
      updates++;
      if (updates === 2) stopper.stop();
    },
    () => {
      draws++;
    },
  );
  frameAt(16);
  frameAt(32);
  frameAt(48);
  assert.equal(updates, 2);
  assert.equal(draws, 2); // the frame that was under way is finished
  assert.equal(booked.size, 0);
});
