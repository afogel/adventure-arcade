/** Keeping a long game on the device and with the arcade (engine/save.ts, lib/game-save.ts). */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { cleanSave, MAX_SAVE_SIZE as SERVER_MAX } from '../../src/lib/game-save';
import { FakeStorage, setGlobal } from './fakes';

type Listener = (event: unknown) => void;

interface PendingTimer {
  id: number;
  at: number;
  fn: () => void;
}

const fakeTimers = {
  now: 0,
  nextId: 1,
  queue: [] as PendingTimer[],
  reset(): void {
    this.now = 0;
    this.nextId = 1;
    this.queue = [];
  },
  tick(ms: number): void {
    const target = this.now + ms;
    while (this.queue.length > 0) {
      this.queue.sort((a, b) => a.at - b.at || a.id - b.id);
      const next = this.queue[0];
      if (!next || next.at > target) break;
      this.queue.shift();
      this.now = next.at;
      next.fn();
    }
    this.now = target;
  },
};

setGlobal('setTimeout', (fn: (...args: unknown[]) => void, ms = 0, ...args: unknown[]): number => {
  const id = fakeTimers.nextId++;
  fakeTimers.queue.push({
    id,
    at: fakeTimers.now + Math.max(0, ms),
    fn: () => {
      fn(...args);
    },
  });
  return id;
});
setGlobal('clearTimeout', (id: number): void => {
  fakeTimers.queue = fakeTimers.queue.filter((t) => t.id !== id);
});

/** What the game told the arcade, and what the arcade says back. */
let told: Record<string, unknown>[] = [];
let listeners = new Map<string, Listener[]>();
let storage = new FakeStorage();
const parent = {
  postMessage: (message: Record<string, unknown>): void => {
    told.push(message);
  },
};
setGlobal('window', { parent });
setGlobal('location', { origin: 'http://arcade.test' });
setGlobal('addEventListener', (type: string, listener: Listener) => {
  listeners.set(type, [...(listeners.get(type) ?? []), listener]);
});
setGlobal('removeEventListener', (type: string, listener: Listener) => {
  listeners.set(
    type,
    (listeners.get(type) ?? []).filter((one) => one !== listener),
  );
});
const page = { hidden: false, listeners: [] as Listener[] };
setGlobal('document', {
  get hidden() {
    return page.hidden;
  },
  addEventListener: (_type: string, listener: Listener) => {
    page.listeners.push(listener);
  },
});

const { MAX_SAVE_SIZE, asSaved, laterSave, saveSlot } = await import('../../src/games/engine/save');

/** The arcade answering the game. */
function answer(message: Record<string, unknown>, from: unknown = parent): void {
  for (const listener of listeners.get('message') ?? []) {
    listener({ origin: 'http://arcade.test', source: from, data: message });
  }
}

beforeEach(() => {
  told = [];
  listeners = new Map();
  page.listeners = [];
  page.hidden = false;
  storage = new FakeStorage();
  setGlobal('localStorage', storage);
  fakeTimers.reset();
});

const at = (seconds: number): string => new Date(1_800_000_000_000 + seconds * 1000).toISOString();

await test('asSaved takes a save and nothing else', () => {
  assert.equal(asSaved(null), null);
  assert.equal(asSaved({ v: 1, at: 'yesterday', data: {} }), null);
  assert.equal(asSaved({ v: '1', at: at(0), data: {} }), null);
  assert.equal(asSaved({ v: 1, at: at(0) }), null);
  assert.deepEqual(asSaved({ v: 1, at: at(0), data: { a: 1 }, progress: 'lots' }), {
    v: 1,
    at: at(0),
    progress: 0,
    data: { a: 1 },
  });
});

await test('the later of two saves wins; at the same moment, the one further on', () => {
  const early = { v: 1, at: at(0), progress: 0.9, data: 'early' };
  const late = { v: 1, at: at(60), progress: 0.1, data: 'late' };
  assert.equal(laterSave(early, late, 1), late);
  assert.equal(laterSave(late, early, 1), late);
  assert.equal(laterSave(early, null, 1), early);
  assert.equal(laterSave(null, null, 1), null);
  const further = { ...early, progress: 1, data: 'further' };
  assert.equal(laterSave(early, further, 1), further);
});

await test('a save from a newer version of the game is never carried on from', () => {
  const mine = { v: 1, at: at(0), progress: 0, data: 'mine' };
  const newer = { v: 2, at: at(60), progress: 0, data: 'newer' };
  assert.equal(laterSave(mine, newer, 1), mine);
  assert.equal(laterSave(null, newer, 1), null);
  assert.equal(laterSave(mine, newer, 2), newer);
});

await test('save keeps it on the device at once and tells the arcade a moment later, once', () => {
  let now = 1_800_000_000_000;
  const slot = saveSlot('game', { version: 3, delay: 2, now: () => now });
  assert.equal(slot.load(), null);
  slot.save({ at: 'gate' }, 0.25);
  assert.deepEqual(slot.load(), { v: 3, at: at(0), progress: 0.25, data: { at: 'gate' } });
  assert.equal(told.length, 0);
  now += 1000;
  slot.save({ at: 'hall' }, 0.5);
  fakeTimers.tick(2000);
  assert.deepEqual(told, [
    { type: 'arcade:save', save: { v: 3, at: at(1), progress: 0.5, data: { at: 'hall' } } },
  ]);
  fakeTimers.tick(5000);
  assert.equal(told.length, 1);
});

await test('a page being put away hands its save over without waiting', () => {
  const slot = saveSlot('game', { version: 1, now: () => 1_800_000_000_000 });
  slot.save('x');
  page.hidden = true;
  for (const listener of page.listeners) listener({});
  assert.equal(told.length, 1);
  slot.save('y');
  for (const listener of listeners.get('pagehide') ?? []) listener({});
  assert.equal(told.length, 2);
});

await test('nothing is lost when the device keeps nothing', () => {
  storage.broken = true;
  const slot = saveSlot('game', { version: 1 });
  slot.save('x');
  assert.equal(slot.load(), null);
  slot.flush();
  assert.equal(told.length, 1);
});

await test('sync takes the arcade’s save when it is the later one', async () => {
  const slot = saveSlot('game', { version: 1, now: () => 1_800_000_000_000 });
  slot.save('here');
  const asked = slot.sync();
  const ask = told.find((message) => message['type'] === 'arcade:load')?.['ask'];
  assert.equal(typeof ask, 'string');
  // someone else's answer, and an answer to another question, are not listened to
  answer({ type: 'arcade:saved', ask, save: { v: 1, at: at(99), data: 'spoof' } }, {});
  answer({ type: 'arcade:saved', ask: 'other', save: { v: 1, at: at(99), data: 'other' } });
  const remote = { v: 1, at: at(60), progress: 0.5, data: 'there' };
  answer({ type: 'arcade:saved', ask, save: remote });
  assert.deepEqual(await asked, remote);
  assert.deepEqual(slot.load(), remote);
});

await test('sync keeps the device’s save when that is the later one, or nothing comes', async () => {
  const slot = saveSlot('game', { version: 1, patience: 2, now: () => 1_800_000_060_000 });
  slot.save('here');
  const asked = slot.sync();
  const ask = told.find((message) => message['type'] === 'arcade:load')?.['ask'];
  answer({ type: 'arcade:saved', ask, save: { v: 1, at: at(0), progress: 1, data: 'old' } });
  assert.equal(await asked, null);
  assert.equal(slot.load()?.data, 'here');
  const silent = slot.sync();
  fakeTimers.tick(2000);
  assert.equal(await silent, null);
  const none = slot.sync();
  const second = told.filter((message) => message['type'] === 'arcade:load').at(-1)?.['ask'];
  answer({ type: 'arcade:saved', ask: second, save: null });
  assert.equal(await none, null);
});

await test('sync asks again until the arcade is listening, and stops once it has answered', async () => {
  const slot = saveSlot('game', { version: 1, patience: 3 });
  const asked = slot.sync();
  const asks = (): number => told.filter((message) => message['type'] === 'arcade:load').length;
  assert.equal(asks(), 1);
  fakeTimers.tick(600);
  fakeTimers.tick(600);
  assert.equal(asks(), 3);
  const ask = told[0]?.['ask'];
  answer({ type: 'arcade:saved', ask, save: { v: 1, at: at(0), progress: 0, data: 'there' } });
  assert.equal((await asked)?.data, 'there');
  fakeTimers.tick(5000);
  assert.equal(asks(), 3);
});

await test('clear starts again everywhere', () => {
  const slot = saveSlot('game', { version: 1, now: () => 1_800_000_000_000 });
  slot.save({ at: 'hall' });
  slot.clear();
  assert.equal(slot.load()?.data, null);
  assert.deepEqual(told.at(-1), {
    type: 'arcade:save',
    save: { v: 1, at: at(0), progress: 0, data: null },
  });
});

await test('the arcade checks a save before keeping it', () => {
  const now = Date.parse(at(100));
  assert.equal(cleanSave(null, now), null);
  assert.equal(cleanSave({ v: 1.5, at: at(0), data: {} }, now), null);
  assert.equal(cleanSave({ v: 1, at: 'soon', data: {} }, now), null);
  assert.equal(cleanSave({ v: 1, at: at(0) }, now), null);
  assert.deepEqual(cleanSave({ v: 1, at: at(0), progress: 7, data: { a: 1 } }, now), {
    v: 1,
    at: at(0),
    progress: 1,
    data: { a: 1 },
  });
  // a phone whose clock runs ahead can't shut out every later save
  assert.equal(cleanSave({ v: 1, at: at(5000), data: 1 }, now)?.at, at(100));
  assert.equal(cleanSave({ v: 1, at: at(0), data: 'x'.repeat(SERVER_MAX) }, now), null);
  assert.equal(SERVER_MAX, MAX_SAVE_SIZE);
});
