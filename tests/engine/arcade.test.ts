/** Scores, levels and what is kept on the device (engine/arcade.ts). */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import {
  bestScore,
  levelLabel,
  reportProgress,
  reportScore,
  stored,
} from '../../src/games/engine/arcade';
import { FakeStorage, setGlobal } from './fakes';

let storage = new FakeStorage();
beforeEach(() => {
  storage = new FakeStorage();
  setGlobal('localStorage', storage);
});

await test('levelLabel names the level and its multiplier', () => {
  assert.equal(levelLabel({ n: 'MILD', m: 1 }), 'MILD x1');
  assert.equal(levelLabel({ n: 'SPICY', m: 1.5 }), 'SPICY x1.5');
});

await test('levelLabel shows the sum only when the level multiplies the score', () => {
  assert.equal(levelLabel({ n: 'SPICY', m: 1.5 }, 1200), 'SPICY x1.5 (1200 x 1.5)');
  assert.equal(levelLabel({ n: 'MILD', m: 1 }, 1200), 'MILD x1');
  assert.equal(levelLabel({ n: 'HOT', m: 2 }, 0), 'HOT x2 (0 x 2)');
});

await test('bestScore is 0 until one is saved, then what was saved', () => {
  const best = bestScore('game.best');
  assert.equal(best.read(), 0);
  best.save(1200);
  assert.equal(best.read(), 1200);
  assert.equal(storage.items.get('game.best'), '1200');
});

await test('bestScore reads rubbish as 0', () => {
  storage.items.set('game.best', 'lots');
  assert.equal(bestScore('game.best').read(), 0);
});

await test('bestScore works without storage: nothing kept, nothing thrown', () => {
  storage.broken = true;
  const best = bestScore('game.best', ['old.best']);
  assert.equal(best.read(), 0);
  best.save(50);
  assert.equal(best.read(), 0);
});

await test('bestScore finds a best kept under an old key and moves it to the new one', () => {
  storage.items.set('gamebest', '900');
  const best = bestScore('game.best', ['game-best', 'gamebest']);
  assert.equal(best.read(), 900);
  assert.equal(storage.items.get('game.best'), '900');
  assert.equal(storage.items.has('gamebest'), false);
  assert.equal(best.read(), 900);
});

await test('bestScore prefers the new key, and leaves the old one alone once it has one', () => {
  storage.items.set('game.best', '100');
  storage.items.set('gamebest', '900');
  const best = bestScore('game.best', ['gamebest']);
  assert.equal(best.read(), 100);
  assert.equal(storage.items.get('gamebest'), '900');
});

await test('bestScore takes the first old key that holds anything', () => {
  storage.items.set('second', '20');
  storage.items.set('third', '30');
  assert.equal(bestScore('game.best', ['first', 'second', 'third']).read(), 20);
  assert.equal(storage.items.get('third'), '30');
});

await test('bestScore without old keys never looks anywhere else', () => {
  storage.items.set('gamebest', '900');
  assert.equal(bestScore('game.best').read(), 0);
  assert.equal(storage.items.has('game.best'), false);
});

await test('stored keeps a value as JSON and gives it back', () => {
  const wall = stored('game.wall');
  assert.equal(wall.read(), null);
  wall.save([1, 2, 6]);
  assert.equal(storage.items.get('game.wall'), '[1,2,6]');
  assert.deepEqual(wall.read(), [1, 2, 6]);
  wall.save('him');
  assert.equal(wall.read(), 'him');
});

await test('stored gives back plain words saved before it was used, as they are', () => {
  storage.items.set('game.runner', 'him');
  assert.equal(stored('game.runner').read(), 'him');
});

await test('stored works without storage: null, and nothing thrown', () => {
  storage.broken = true;
  const wall = stored('game.wall');
  wall.save([1]);
  assert.equal(wall.read(), null);
});

await test('reportScore posts the score to the arcade around the game', () => {
  const posted: unknown[] = [];
  setGlobal('location', { origin: 'http://arcade.test' });
  setGlobal('window', {
    parent: {
      postMessage: (message: unknown, origin: string): void => {
        posted.push(message, origin);
      },
    },
  });
  reportScore(1234);
  assert.deepEqual(posted, [{ type: 'arcade:score', score: 1234 }, 'http://arcade.test']);
});

await test('reportScore outside the arcade does nothing, quietly', () => {
  setGlobal('window', {
    parent: {
      postMessage: (): void => {
        throw new Error('no arcade here');
      },
    },
  });
  assert.doesNotThrow(() => {
    reportScore(1);
  });
});

await test('reportProgress tells the arcade how many stages are cleared', () => {
  const posted: unknown[] = [];
  setGlobal('location', { origin: 'http://arcade.test' });
  setGlobal('window', {
    parent: {
      postMessage: (message: unknown): void => {
        posted.push(message);
      },
    },
  });
  reportProgress(2, 5);
  assert.deepEqual(posted, [{ type: 'arcade:progress', stage: 2, of: 5 }]);
});
