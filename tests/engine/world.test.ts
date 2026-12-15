/** A world's rules: conditions, effects, what is carried, what is kept (engine/world.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  checkWorld,
  createWorld,
  explored,
  fitState,
  freshState,
  holds,
  viewOf,
  walkthrough,
} from '../../src/games/engine/world';
import type { WorldDef } from '../../src/games/engine/world';

/** A hut with a locked door, a key under a stone, a lamp and a dial. */
const HUT: WorldDef = {
  start: 'yard',
  items: { key: 'Iron key' },
  facts: { dial: 0 },
  places: [
    {
      id: 'yard',
      name: 'The yard',
      view: [{ view: 'yard-night', when: '!lamp' }, { view: 'yard-lit' }],
      hotspots: [
        { id: 'lamp', kind: 'use', u: 0.2, v: 0.5, act: [{ toggle: 'lamp' }] },
        {
          id: 'stone',
          kind: 'take',
          u: 0.5,
          v: 0.8,
          when: { not: { has: 'key' } },
          act: [{ give: 'key' }, { say: 'A key, under the stone.' }, { note: 'The key was cold.' }],
        },
        {
          id: 'door',
          kind: 'go',
          u: 0.8,
          v: 0.5,
          needs: 'key',
          act: [{ set: 'open' }, { go: 'hut' }],
          locked: [{ say: 'Locked.' }],
        },
      ],
    },
    {
      id: 'hut',
      view: 'hut',
      enter: [{ when: '!beenIn', then: [{ set: 'beenIn' }, { say: 'Dust everywhere.' }] }],
      hotspots: [
        { id: 'dial', kind: 'use', u: 0.5, v: 0.5, act: [{ add: 'dial', wrap: 3 }] },
        {
          id: 'chest',
          kind: 'use',
          u: 0.3,
          v: 0.7,
          act: [
            {
              when: { fact: 'dial', is: 2 },
              then: [{ sound: 'creak' }, { end: 'opened' }],
              otherwise: [{ say: 'It will not open.' }],
            },
          ],
        },
        { id: 'out', kind: 'back', u: 0.5, v: 0.95, act: [{ go: 'yard', how: 'step' }] },
      ],
    },
  ],
};

await test('conditions read facts, items and places', () => {
  const state = { ...freshState(HUT), facts: { lit: true, count: 3, word: 'east', off: false } };
  state.items.push('key');
  assert.equal(holds(state, undefined), true);
  assert.equal(holds(state, 'lit'), true);
  assert.equal(holds(state, '!lit'), false);
  assert.equal(holds(state, 'never-set'), false);
  assert.equal(holds(state, '!never-set'), true);
  assert.equal(holds(state, 'off'), false);
  assert.equal(holds(state, { fact: 'count', is: 3 }), true);
  assert.equal(holds(state, { fact: 'count', not: 3 }), false);
  assert.equal(holds(state, { fact: 'count', atLeast: 3 }), true);
  assert.equal(holds(state, { fact: 'count', below: 3 }), false);
  assert.equal(holds(state, { fact: 'count', atLeast: 2, below: 4 }), true);
  assert.equal(holds(state, { fact: 'word', is: 'east' }), true);
  assert.equal(holds(state, { fact: 'word' }), true);
  assert.equal(holds(state, { fact: 'off' }), false);
  assert.equal(holds(state, { fact: 'off', is: false }), true);
  assert.equal(holds(state, { has: 'key' }), true);
  assert.equal(holds(state, { has: 'rope' }), false);
  assert.equal(holds(state, { seen: 'yard' }), true);
  assert.equal(holds(state, { seen: 'hut' }), false);
  assert.equal(holds(state, { all: ['lit', { has: 'key' }] }), true);
  assert.equal(holds(state, { all: ['lit', 'off'] }), false);
  assert.equal(holds(state, { any: ['off', { has: 'key' }] }), true);
  assert.equal(holds(state, { not: { has: 'key' } }), false);
});

await test('a place shows the first view whose condition holds', () => {
  const world = createWorld(HUT);
  assert.equal(world.view, 'yard-night');
  const events = world.touch('lamp');
  assert.equal(world.view, 'yard-lit');
  assert.deepEqual(events, [
    { type: 'fact', name: 'lamp', value: true },
    { type: 'view', place: 'yard', view: 'yard-lit' },
  ]);
  assert.equal(viewOf({ id: 'x', view: [], hotspots: [] }, world.state), '');
});

await test('a hotspot that needs an item does its locked effects without it', () => {
  const world = createWorld(HUT);
  assert.deepEqual(world.touch('door'), [{ type: 'said', words: 'Locked.' }]);
  assert.equal(world.state.at, 'yard');
  world.touch('stone');
  assert.deepEqual(world.state.items, ['key']);
  // carried, but not in hand
  assert.deepEqual(world.touch('door'), [{ type: 'said', words: 'Locked.' }]);
  // in hand, but not carried: a lie from the page is not believed
  const other = createWorld(HUT);
  assert.deepEqual(other.touch('door', 'key'), [{ type: 'said', words: 'Locked.' }]);
});

await test('taking gives the item once, says so and writes the note down once', () => {
  const world = createWorld(HUT);
  assert.deepEqual(world.touch('stone'), [
    { type: 'got', item: 'key' },
    { type: 'said', words: 'A key, under the stone.' },
    { type: 'noted', words: 'The key was cold.' },
  ]);
  // the hotspot is gone once the key is carried
  assert.equal(
    world.hotspots().some((hotspot) => hotspot.id === 'stone'),
    false,
  );
  assert.deepEqual(world.touch('stone'), []);
  assert.deepEqual(world.state.notes, ['The key was cold.']);
});

await test('going somewhere moves the player, marks the place seen and runs its entering', () => {
  const world = createWorld(HUT);
  world.touch('stone');
  const events = world.touch('door', 'key');
  assert.equal(world.state.at, 'hut');
  assert.deepEqual(world.state.seen, ['yard', 'hut']);
  assert.deepEqual(
    events.map((event) => event.type),
    ['fact', 'moved', 'fact', 'said'],
  );
  const moved = events.find((event) => event.type === 'moved');
  assert.equal(moved?.how, 'in');
  assert.equal(moved.spot?.id, 'door');
  // coming back in, the dust is not remarked on again
  world.touch('out');
  assert.equal(world.state.at, 'yard');
  const again = world.touch('door', 'key');
  assert.deepEqual(
    again.map((event) => event.type),
    ['moved'],
  );
});

await test('a count wraps round, and the ending stops everything', () => {
  const world = walkthrough(HUT, [
    ['yard', 'stone'],
    ['yard', 'door', 'key'],
    ['hut', 'dial'],
  ]);
  assert.equal(world.fact('dial'), 1);
  assert.deepEqual(world.touch('chest'), [{ type: 'said', words: 'It will not open.' }]);
  world.touch('dial');
  world.touch('dial');
  world.touch('dial');
  world.touch('dial');
  assert.equal(world.fact('dial'), 2);
  assert.deepEqual(world.touch('chest'), [
    { type: 'sound', name: 'creak' },
    { type: 'ended', ending: 'opened' },
  ]);
  assert.equal(world.state.ended, 'opened');
  assert.deepEqual(world.touch('dial'), []);
});

await test('watchers hear what happened, until they stop listening', () => {
  const world = createWorld(HUT);
  const heard: string[] = [];
  const stop = world.watch((events) => heard.push(...events.map((event) => event.type)));
  world.touch('lamp');
  stop();
  world.touch('lamp');
  assert.deepEqual(heard, ['fact', 'view']);
});

await test('a snapshot puts the world back exactly, through JSON', () => {
  const world = walkthrough(HUT, [
    ['yard', 'lamp'],
    ['yard', 'stone'],
    ['yard', 'door', 'key'],
    ['hut', 'dial'],
  ]);
  const kept: unknown = JSON.parse(JSON.stringify(world.snapshot()));
  const later = createWorld(HUT, kept);
  assert.deepEqual(later.state, world.state);
  assert.equal(later.state.at, 'hut');
  assert.equal(later.fact('lamp'), true);
  // a snapshot is a copy: the world moving on does not change it
  const copy = world.snapshot();
  world.touch('dial');
  assert.equal(copy.facts['dial'], 1);
});

await test('a kept state is fitted to the world as it is now, not trusted', () => {
  assert.equal(fitState(HUT, null), null);
  assert.equal(fitState(HUT, 'yard'), null);
  assert.equal(fitState(HUT, { facts: {} }), null);
  const fitted = fitState(HUT, {
    at: 'cellar',
    facts: { lamp: true, dial: 2, odd: { nested: 1 }, nan: Number.NaN },
    items: ['key', 'sword', 'key', 7],
    seen: ['yard', 'cellar', 'hut'],
    notes: ['a', 'a', 3],
    moves: -4,
    ended: 5,
  });
  assert.deepEqual(fitted, {
    at: 'yard',
    facts: { dial: 2, lamp: true },
    items: ['key'],
    seen: ['yard', 'hut'],
    notes: ['a'],
    moves: 0,
    ended: null,
  });
  const world = createWorld(HUT);
  assert.equal(world.restore({ nonsense: true }), false);
  assert.equal(world.state.at, 'yard');
  assert.equal(world.restore({ at: 'hut' }), true);
  assert.equal(world.state.at, 'hut');
  world.reset();
  assert.deepEqual(world.state, freshState(HUT));
});

await test('explored is the share of places seen', () => {
  const world = createWorld(HUT);
  assert.equal(explored(HUT, world.state), 0.5);
  world.touch('stone');
  world.touch('door', 'key');
  assert.equal(explored(HUT, world.state), 1);
});

await test('effects that go round in a ring stop instead of hanging', () => {
  const ring: WorldDef = {
    start: 'a',
    items: {},
    places: [
      {
        id: 'a',
        view: 'a',
        enter: [{ go: 'b' }],
        hotspots: [{ id: 'go', kind: 'go', u: 0.5, v: 0.5, act: [{ go: 'b' }] }],
      },
      { id: 'b', view: 'b', enter: [{ go: 'a' }], hotspots: [] },
    ],
  };
  const events = createWorld(ring).touch('go');
  assert.ok(events.length <= 200);
});

await test('checkWorld finds nothing wrong with a sound world', () => {
  assert.deepEqual(checkWorld(HUT, ['yard-night', 'yard-lit', 'hut']), []);
});

await test('checkWorld says what is wrong with a broken one', () => {
  const broken: WorldDef = {
    start: 'nowhere',
    items: { key: 'Key', spoon: 'Spoon' },
    places: [
      {
        id: 'a',
        view: 'missing-view',
        hotspots: [
          { id: 'x', kind: 'go', u: 0.5, v: 0.5, act: [{ go: 'c' }] },
          { id: 'x', kind: 'go', u: 1.5, v: 0.5, needs: 'key', act: [{ give: 'sword' }] },
        ],
      },
      { id: 'b', view: 'b', hotspots: [] },
    ],
  };
  const problems = checkWorld(broken, ['b']).join('\n');
  for (const expected of [
    'the start "nowhere" is not a place',
    'shows "missing-view", which is not a stop',
    'two hotspots called "x"',
    'is outside the picture',
    'goes to "c", which is not a place',
    'gives "sword", which is not an item',
    'needs "key" but says nothing without it',
    'needs "key", which nothing gives',
    'nothing gives the item "spoon"',
    'nothing leads to place "b"',
    'nothing ends the visit',
  ]) {
    assert.ok(problems.includes(expected), `expected "${expected}" in:\n${problems}`);
  }
});

await test('a walkthrough that goes wrong says where', () => {
  assert.throws(() => walkthrough(HUT, [['hut', 'dial']]), /step 1 .*the player is at "yard"/u);
  assert.throws(() => walkthrough(HUT, [['yard', 'well']]), /no such hotspot/u);
  assert.throws(() => walkthrough(HUT, [['yard', 'door', 'key']]), /not carrying "key"/u);
});

/** One room seen in two pictures, each the other's left and right. */
const ROUND: WorldDef = {
  start: 'north',
  items: {},
  places: [
    {
      id: 'north',
      view: 'north',
      turns: { left: 'south', right: 'south' },
      hotspots: [{ id: 'end', kind: 'use', u: 0.5, v: 0.5, act: [{ end: 'done' }] }],
    },
    { id: 'south', view: 'south', turns: { left: 'north' }, hotspots: [] },
  ],
};

await test('turning goes to the place on that side, and nowhere when there is none', () => {
  const world = createWorld(ROUND);
  assert.deepEqual(world.turn('right'), [
    { type: 'moved', from: 'north', to: 'south', how: 'right', seconds: 1.1 },
  ]);
  assert.equal(world.state.at, 'south');
  assert.deepEqual(world.turn('right'), []);
  assert.equal(world.turn('left')[0]?.type, 'moved');
  assert.equal(world.state.at, 'north');
  assert.deepEqual(world.state.seen, ['north', 'south']);
  world.touch('end');
  assert.deepEqual(world.turn('left'), []);
});

await test('a place reached only by turning is reached, and a turn to nowhere is a problem', () => {
  assert.deepEqual(checkWorld(ROUND), []);
  const lost: WorldDef = {
    ...ROUND,
    places: ROUND.places.map((place) =>
      place.id === 'north' ? { ...place, turns: { left: 'east' } } : place,
    ),
  };
  const problems = checkWorld(lost).join('\n');
  assert.ok(problems.includes('turns left to "east", which is not a place'), problems);
  assert.ok(problems.includes('nothing leads to place "south"'), problems);
});

await test('a fact the game sets itself is kept with the rest', () => {
  const world = createWorld(ROUND);
  world.set('spent', 42);
  assert.equal(world.fact('spent'), 42);
  assert.equal(createWorld(ROUND, world.snapshot()).fact('spent'), 42);
});
