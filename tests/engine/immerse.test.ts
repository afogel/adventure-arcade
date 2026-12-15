/** Taking the whole screen and putting the buttons away (engine/immerse.ts). */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { FakeElement, setGlobal } from './fakes';

let told: Record<string, unknown>[] = [];
let asked = 0;
let coarse = true;
let installed = false;
const root: { requestFullscreen?: () => Promise<void> } = {};
setGlobal('window', {
  parent: {
    postMessage: (message: Record<string, unknown>): void => {
      told.push(message);
    },
  },
});
setGlobal('location', { origin: 'http://arcade.test' });
setGlobal('matchMedia', (query: string) => ({
  matches: query.includes('pointer') ? coarse : installed,
}));
setGlobal('navigator', {});
setGlobal('document', { documentElement: root, fullscreenElement: null, hidden: false });

const { canFillScreen, immersion, isInstalled, wantsHomeScreen } =
  await import('../../src/games/engine/immerse');

beforeEach(() => {
  told = [];
  asked = 0;
  coarse = true;
  installed = false;
  root.requestFullscreen = () => {
    asked += 1;
    return Promise.resolve();
  };
});

const stageOf = (): HTMLElement => new FakeElement() as unknown as HTMLElement;

await test('entering takes the full screen on a phone and tells the arcade', () => {
  const stage = stageOf();
  const inside = immersion(stage);
  inside.enter();
  assert.equal(asked, 1);
  assert.deepEqual(told, [{ type: 'arcade:playing', playing: true }]);
  inside.leave();
  assert.deepEqual(told.at(-1), { type: 'arcade:playing', playing: false });
});

await test('with a mouse the window is left as it is, unless asked', () => {
  coarse = false;
  immersion(stageOf()).enter();
  assert.equal(asked, 0);
  immersion(stageOf(), { fullScreen: true }).enter();
  assert.equal(asked, 1);
});

await test('the buttons go once nothing has been touched for a while, and a touch brings them back', () => {
  const stage = stageOf();
  const inside = immersion(stage, { idle: 3 });
  // not before the visit begins
  inside.update(10);
  assert.equal(inside.quiet, false);
  inside.enter();
  inside.update(2);
  assert.equal(stage.classList.contains('quiet'), false);
  inside.update(1.5);
  assert.equal(inside.quiet, true);
  assert.equal(stage.classList.contains('quiet'), true);
  inside.stir();
  assert.equal(stage.classList.contains('quiet'), false);
  inside.update(2.9);
  assert.equal(inside.quiet, false);
  inside.update(0.2);
  assert.equal(inside.quiet, true);
  inside.leave();
  assert.equal(stage.classList.contains('quiet'), false);
});

await test('an iPhone in its browser is the one place the Home Screen is worth a word', () => {
  assert.equal(canFillScreen(), true);
  assert.equal(wantsHomeScreen(), false);
  delete root.requestFullscreen;
  assert.equal(canFillScreen(), false);
  assert.equal(wantsHomeScreen(), true);
  installed = true;
  assert.equal(isInstalled(), true);
  assert.equal(wantsHomeScreen(), false);
  installed = false;
  coarse = false;
  assert.equal(wantsHomeScreen(), false);
});
