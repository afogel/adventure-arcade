/** Zenigma's world is sound and can be finished (games/zenigma/world.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkWorld, createWorld, walkthrough } from '../../src/games/engine/world';
import { t } from '../../src/games/zenigma/i18n-words';
import { SOLUTION, STOPS, WORLD } from '../../src/games/zenigma/world';

await test('the world has nothing wrong with it, and every view has a stop', () => {
  assert.deepEqual(
    checkWorld(
      WORLD,
      STOPS.map((stop) => stop.id),
    ),
    [],
  );
});

await test('every stop has a picture and a depth picture', () => {
  for (const stop of STOPS) {
    assert.match(stop.picture, /^data:image\/webp;base64,/u, stop.id);
    assert.match(stop.depth, /^data:image\/webp;base64,/u, stop.id);
  }
});

await test('the solution wakes the gardens', () => {
  const world = walkthrough(WORLD, SOLUTION);
  assert.equal(world.state.ended, 'woken');
  assert.deepEqual(world.state.items, []);
  assert.equal(world.state.seen.length, WORLD.places.length);
});

await test('the bell does not wake them while the lanterns are wrong', () => {
  const wrong = SOLUTION.filter(([place, hotspot]) => !(place === 'moss' && hotspot === 'lantern'));
  const world = walkthrough(WORLD, wrong);
  assert.equal(world.state.ended, null);
  assert.equal(world.fact('strokes'), 1);
});

await test('the log cannot be pulled before the rope is tied to it', () => {
  const world = createWorld(WORLD, { at: 'bell' });
  assert.deepEqual(world.touch('log'), [
    {
      type: 'said',
      words: 'The striking log hangs ready, but there is nothing to pull it by.',
    },
  ]);
  assert.equal(
    world.hotspots().some((hotspot) => hotspot.id === 'strike'),
    false,
  );
});

await test('every line of the world is in both dictionaries', () => {
  const words = new Set<string>();
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(collect);
    else if (typeof value === 'object' && value !== null) {
      for (const [key, inner] of Object.entries(value)) {
        if ((key === 'say' || key === 'note' || key === 'name') && typeof inner === 'string') {
          words.add(inner);
        } else collect(inner);
      }
    }
  };
  collect(WORLD.places);
  for (const name of Object.values(WORLD.items)) words.add(name);
  assert.ok(words.size > 15);
  for (const lang of ['ja', 'ko'] as const) {
    for (const line of words) assert.ok(line in t[lang], `${lang} is missing: ${line}`);
  }
});
