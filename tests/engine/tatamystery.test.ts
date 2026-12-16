/** Tatamystery's world is sound and every small thing in it can be found (games/tatamystery/world.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkWorld, createWorld } from '../../src/games/engine/world';
import type { World } from '../../src/games/engine/world';
import { ALIVE, FINDS, STOPS, TOTAL, WORLD } from '../../src/games/tatamystery/world';

await test('the world has nothing wrong with it, and every room has a stop and a name', () => {
  assert.deepEqual(
    checkWorld(
      WORLD,
      STOPS.map((stop) => stop.id),
    ),
    [],
  );
  assert.equal(WORLD.places.length, STOPS.length);
  for (const place of WORLD.places) assert.notEqual(place.name ?? '', '', `${place.id} has a name`);
});

await test('there is one small thing for each room, each with something to say', () => {
  assert.equal(TOTAL, 64);
  const said = new Set<string>();
  for (const place of WORLD.places) {
    for (const hotspot of place.hotspots.filter((one) => one.kind === 'look')) {
      const line = hotspot.act.find((effect) => 'say' in effect);
      assert.ok(line && 'say' in line && line.say !== '', `${hotspot.id} says something`);
      said.add(line.say);
    }
  }
  assert.equal(said.size, TOTAL);
  assert.equal([...FINDS.values()].flat().length, TOTAL);
});

/** Walks everywhere the ways and turns lead, noticing everything on the way. */
function wander(world: World): void {
  const visited = new Set<string>();
  /** Asked afresh each time: touching things is what ends the visit. */
  const over = (): boolean => world.state.ended !== null;
  const visit = (): void => {
    const here = world.state.at;
    if (visited.has(here) || over()) return;
    visited.add(here);
    for (const hotspot of world.hotspots().filter((one) => one.kind === 'look')) {
      world.touch(hotspot.id);
    }
    const ways = world
      .hotspots()
      .filter((one) => one.kind !== 'look')
      .map((one) => one.id);
    for (const way of ways) {
      const before = world.snapshot();
      world.touch(way);
      visit();
      if (over()) return;
      // back to where this way began, keeping what was noticed beyond it
      world.restore({ ...world.snapshot(), at: before.at });
    }
    for (const side of ['left', 'right'] as const) {
      const before = world.snapshot();
      if (world.turn(side).length === 0) continue;
      visit();
      if (over()) return;
      world.restore({ ...world.snapshot(), at: before.at });
    }
  };
  visit();
}

await test('walking every way and turn finds everything, and that ends the visit', () => {
  const world = createWorld(WORLD);
  wander(world);
  assert.equal(world.fact('found'), TOTAL);
  assert.equal(world.state.ended, 'seen');
});

await test('a thing is noticed once, counted once, and its glint goes', () => {
  const world = createWorld(WORLD);
  const events = world.touch('find-sign');
  assert.deepEqual(
    events.map((event) => event.type),
    ['fact', 'fact', 'sound', 'said'],
  );
  assert.equal(world.fact('found'), 1);
  assert.equal(world.fact('found-sign'), true);
  assert.deepEqual(world.touch('find-sign'), []);
  // carried on later, on another device: still found
  const later = createWorld(WORLD, JSON.parse(JSON.stringify(world.snapshot())));
  assert.equal(later.fact('found-sign'), true);
  assert.equal(later.fact('found'), 1);
});

await test('every room has a sound and a mood, open air where leaves fall', () => {
  for (const place of WORLD.places) {
    assert.ok(place.mood === 'house' || place.mood === 'garden', place.id);
    const outdoors = (ALIVE.get(place.id) ?? []).some((one) => one.kind === 'leaves');
    assert.equal(place.mood === 'garden', outdoors, place.id);
    assert.ok(Object.keys(place.air ?? {}).length > 0, place.id);
  }
});

await test('the front room doors are shut at first, and the way on is through them once open', () => {
  const world = createWorld(WORLD);
  world.restore({ ...world.snapshot(), at: 'front' });
  const going = (): string[] =>
    world
      .hotspots()
      .filter((one) => one.kind === 'go')
      .flatMap((one) => one.act.flatMap((effect) => ('go' in effect ? [effect.go] : [])));
  assert.deepEqual(going(), []);
  world.touch('part-front-doors');
  assert.equal(world.fact('front-doors'), true);
  assert.deepEqual(going(), ['brazier']);
  // shut again by the door's edge, and the way is gone
  world.touch('part-front-doors-shut');
  assert.equal(world.fact('front-doors'), false);
  assert.deepEqual(going(), []);
});

await test('lifting the kettle lid finds the first letter, once', () => {
  const world = createWorld(WORLD);
  world.restore({ ...world.snapshot(), at: 'front' });
  const events = world.touch('part-kettle-lid');
  assert.ok(events.some((event) => event.type === 'noted'));
  assert.equal(world.state.notes.length, 1);
  assert.equal(
    world.hotspots().some((one) => one.id === 'part-kettle-lid'),
    false,
  );
});

await test('back ways into rings face naturally and visible ring exits walk through doorways', () => {
  const rings = new Set(STOPS.filter((stop) => stop.ring === true).map((stop) => stop.id));
  const checkWay = (
    from: string,
    to: string,
  ): { facing: number | undefined; how: string | undefined } => {
    const place = WORLD.places.find((one) => one.id === from);
    assert.ok(place, `missing place ${from}`);
    for (const hotspot of place.hotspots.filter((one) => one.kind === 'back')) {
      const first = hotspot.act[0];
      if (first && 'go' in first && first.go === to) {
        return { facing: first.facing, how: first.how };
      }
    }
    assert.fail(`missing back way ${from} -> ${to}`);
  };
  for (const place of WORLD.places) {
    for (const hotspot of place.hotspots.filter((one) => one.kind === 'back')) {
      const first = hotspot.act[0];
      assert.ok(first && 'go' in first);
      if (rings.has(first.go)) {
        assert.ok(
          first.facing !== undefined && first.facing >= 0 && first.facing < 1,
          `${place.id} -> ${first.go} has ring facing`,
        );
      }
    }
  }
  const passageToEntrance = checkWay('passage', 'entrance');
  assert.ok(Math.abs((passageToEntrance.facing ?? -1) - 0.3488) < 1e-4);
  assert.equal(passageToEntrance.how, undefined);

  const upstairsToBoxstairs = checkWay('upstairs', 'boxstairs');
  assert.ok(Math.abs((upstairsToBoxstairs.facing ?? -1) - 0.0773) < 1e-4);
  assert.equal(upstairsToBoxstairs.how, 'step');

  const stairsToCabinet = checkWay('stairs', 'cabinet');
  assert.ok(Math.abs((stairsToCabinet.facing ?? -1) - 0.7971) < 1e-4);
  assert.equal(stairsToCabinet.how, 'step');

  assert.equal(checkWay('entrance', 'street').how, undefined);
  assert.equal(checkWay('front', 'passage').how, 'step');
});
