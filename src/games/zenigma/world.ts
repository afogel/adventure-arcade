// Zenigma's world: seven views of Kyoto gardens at dusk, three stone lanterns, a rope and a
// bell. It is small on purpose. It is here to show, and to test, everything the engine's
// exploring games are made of (engine/world.ts): ways between places, things to look at and
// take, something carried and used, facts that stay changed and change what a place looks
// like, clues written down, and an ending.
//
// The puzzle: the great bell's striking log has lost its rope, and the bell only wakes the
// gardens when the lanterns are as the board by the tower says: lit by the water, lit under
// the pine, dark on the moss.
import type { Colour, WalkLamp, WalkStop } from '../engine/walk';
import type { Hotspot, WorldDef } from '../engine/world';
import { DEPTHS, PICTURES } from './assets.js';

/* ---------- the views ---------- */

const FLAME: Colour = [1, 0.62, 0.28];
const lamp = (u: number, v: number, reach: number): WalkLamp => ({
  u,
  v,
  colour: FLAME,
  reach,
  power: 1.8,
  flicker: 0.6,
  lift: 0.4,
});

/** A view: its photograph, its lens, and the light in it at dusk. */
function view(
  id: string,
  picture: keyof typeof PICTURES,
  fov: number,
  near: number,
  far: number,
  more: Partial<WalkStop> = {},
): WalkStop {
  return {
    id,
    picture: PICTURES[picture],
    depth: DEPTHS[picture],
    fov,
    near,
    far,
    at: [0, 1.6, 0],
    yaw: 0,
    ambient: [0.86, 0.9, 1],
    ...more,
  };
}

/** Where each lantern stands in its view, and how far its light carries. */
const WATER_LANTERN = { u: 0.79, v: 0.43 };
const MOSS_LANTERN = { u: 0.47, v: 0.68 };
const PINE_LANTERN = { u: 0.13, v: 0.45 };

export const STOPS: readonly WalkStop[] = [
  view('path', 'path', 69, 2, 60, { sways: [{ u: 0.62, v: 0.8, r: 0.1 }] }),
  view('pond', 'pond', 69, 4, 80),
  view('pond-lit', 'pond', 69, 4, 80, {
    lamps: [{ ...lamp(WATER_LANTERN.u, WATER_LANTERN.v, 16), power: 3 }],
  }),
  view('bridge', 'bridge', 69, 3, 80),
  view('moss', 'moss', 100, 1.5, 30),
  view('moss-lit', 'moss', 100, 1.5, 30, {
    lamps: [lamp(MOSS_LANTERN.u, MOSS_LANTERN.v, 5)],
  }),
  view('garden', 'garden', 100, 1.5, 40),
  view('garden-lit', 'garden', 100, 1.5, 40, {
    lamps: [lamp(PINE_LANTERN.u, PINE_LANTERN.v, 7)],
  }),
  view('tower', 'tower', 54, 4, 40, { ambient: [0.95, 0.97, 1.05] }),
  view('bell', 'bell', 100, 1.2, 25),
];

/* ---------- the world ---------- */

/** A stone lantern that a touch lights or puts out. */
function lantern(fact: string, at: { u: number; v: number }): Hotspot {
  return {
    id: 'lantern',
    kind: 'use',
    ...at,
    reach: 0.08,
    act: [
      { toggle: fact },
      { sound: 'flame' },
      {
        when: fact,
        then: [{ say: 'The stone lantern takes the flame.' }],
        otherwise: [{ say: 'The flame goes out.' }],
      },
    ],
  };
}

const back = (to: string, u = 0.5): Hotspot => ({
  id: `back-${to}`,
  kind: 'back',
  u,
  v: 0.93,
  act: [{ go: to, how: 'step' }],
});

export const WORLD: WorldDef = {
  start: 'path',
  items: { rope: 'Straw rope' },
  // someone was here before: the wrong lantern is the one that is burning
  facts: { mossLit: true },
  places: [
    {
      id: 'path',
      name: 'The pond path',
      view: 'path',
      air: { wind: 0.35, crickets: 0.4, leaves: 0.5, pond: 0.15 },
      mood: 'dusk',
      hotspots: [
        { id: 'to-pond', kind: 'go', u: 0.55, v: 0.47, act: [{ go: 'pond' }] },
        { id: 'to-moss', kind: 'go', u: 0.08, v: 0.72, act: [{ go: 'moss' }] },
        {
          id: 'old-lantern',
          kind: 'look',
          u: 0.27,
          v: 0.51,
          reach: 0.05,
          hidden: true,
          act: [{ say: 'A small lantern across the water. Too far to reach from here.' }],
        },
      ],
    },
    {
      id: 'pond',
      name: 'The hall on the water',
      view: [{ view: 'pond-lit', when: 'waterLit' }, { view: 'pond' }],
      air: { wind: 0.25, crickets: 0.3, pond: 0.5, drips: 0.5 },
      mood: 'water',
      hotspots: [
        lantern('waterLit', WATER_LANTERN),
        { id: 'to-bridge', kind: 'go', u: 0.04, v: 0.4, act: [{ go: 'bridge' }] },
        {
          id: 'hall',
          kind: 'look',
          u: 0.2,
          v: 0.3,
          act: [{ say: 'The hall is shuttered. Its other self lies on the water, wide awake.' }],
        },
        back('path'),
      ],
    },
    {
      id: 'bridge',
      name: 'The covered bridge',
      view: 'bridge',
      air: { wind: 0.4, crickets: 0.25, pond: 0.4, drips: 0.3, leaves: 0.2 },
      mood: 'water',
      hotspots: [
        {
          id: 'pavilion',
          kind: 'look',
          u: 0.45,
          v: 0.4,
          reach: 0.07,
          act: [
            { say: 'Cut into the bridge rail: a bell, and three small flames. One is struck out.' },
            { note: 'On the bridge: a bell and three flames, one of them struck out.' },
          ],
        },
        { id: 'to-garden', kind: 'go', u: 0.76, v: 0.42, act: [{ go: 'garden' }] },
        back('pond'),
      ],
    },
    {
      id: 'moss',
      name: 'The moss bank',
      view: [{ view: 'moss-lit', when: 'mossLit' }, { view: 'moss' }],
      air: { wind: 0.3, leaves: 0.7, birds: 0.35, stream: 0.3 },
      mood: 'dusk',
      hotspots: [
        lantern('mossLit', MOSS_LANTERN),
        {
          id: 'rope',
          kind: 'take',
          u: 0.31,
          v: 0.89,
          reach: 0.07,
          when: { not: { has: 'rope' } },
          act: [
            {
              when: 'roped',
              then: [{ say: 'Nothing but split bamboo now.' }],
              otherwise: [
                { give: 'rope' },
                { say: 'A coil of straw rope, left by the gardeners with their bamboo.' },
              ],
            },
          ],
        },
        { id: 'to-tower', kind: 'go', u: 0.56, v: 0.45, act: [{ go: 'tower' }] },
        back('path', 0.15),
      ],
    },
    {
      id: 'garden',
      name: 'The pine garden',
      view: [{ view: 'garden-lit', when: 'pineLit' }, { view: 'garden' }],
      air: { wind: 0.45, leaves: 0.6, crickets: 0.35, birds: 0.15 },
      mood: 'dusk',
      hotspots: [
        lantern('pineLit', PINE_LANTERN),
        { id: 'to-tower', kind: 'go', u: 0.85, v: 0.62, act: [{ go: 'tower' }] },
        back('bridge'),
      ],
    },
    {
      id: 'tower',
      name: 'The bell tower',
      view: 'tower',
      air: { wind: 0.5, hum: 0.5, leaves: 0.3 },
      mood: 'shrine',
      hotspots: [
        { id: 'to-bell', kind: 'go', u: 0.5, v: 0.55, act: [{ go: 'bell' }] },
        {
          id: 'board',
          kind: 'look',
          u: 0.3,
          v: 0.69,
          act: [
            { say: 'A board on the fence, the ink nearly gone:' },
            { say: 'Light where the water rests. Light under the pine. Let the moss sleep.' },
            { note: 'Light where the water rests. Light under the pine. Let the moss sleep.' },
          ],
        },
        back('moss', 0.25),
        back('garden', 0.78),
      ],
    },
    {
      id: 'bell',
      name: 'The great bell',
      view: 'bell',
      air: { wind: 0.3, hum: 0.8 },
      mood: 'shrine',
      hotspots: [
        {
          id: 'bronze',
          kind: 'look',
          u: 0.42,
          v: 0.42,
          act: [{ say: 'Bronze, taller than you, and cold. It has not spoken in a long time.' }],
        },
        {
          id: 'log',
          kind: 'use',
          u: 0.7,
          v: 0.4,
          when: '!roped',
          needs: 'rope',
          act: [
            { take: 'rope' },
            { set: 'roped' },
            { sound: 'knot' },
            { say: 'You tie the rope to the striking log. It swings free.' },
          ],
          locked: [{ say: 'The striking log hangs ready, but there is nothing to pull it by.' }],
        },
        {
          id: 'strike',
          kind: 'use',
          u: 0.7,
          v: 0.4,
          when: 'roped',
          act: [
            { add: 'strokes' },
            {
              when: { all: ['waterLit', 'pineLit', '!mossLit'] },
              then: [
                { sound: 'bell-true' },
                { say: 'The bell speaks. Across the water, one by one, every lantern answers.' },
                { end: 'woken' },
              ],
              otherwise: [
                { sound: 'bell-dull' },
                { say: 'The bell speaks, and the dusk swallows it. Nothing answers.' },
              ],
            },
          ],
        },
        back('tower'),
      ],
    },
  ],
};

/** The shortest way through, for the game's test: [place, hotspot, item in hand]. */
export const SOLUTION: readonly (readonly [string, string, string?])[] = [
  ['path', 'to-moss'],
  ['moss', 'lantern'],
  ['moss', 'rope'],
  ['moss', 'back-path'],
  ['path', 'to-pond'],
  ['pond', 'lantern'],
  ['pond', 'to-bridge'],
  ['bridge', 'to-garden'],
  ['garden', 'lantern'],
  ['garden', 'to-tower'],
  ['tower', 'to-bell'],
  ['bell', 'log', 'rope'],
  ['bell', 'strike'],
];
