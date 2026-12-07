// Hikarikyu's data: the light colours, the three difficulties and the six corners of the garden
// you walk through in one evening. Pure data: no state, no drawing.
import type { Level as ArcadeLevel } from '../engine/arcade';

/** A light is a mix of three channels, as bits: red 1, green 2, blue 4. */
export type Mask = number;
export const RED = 1;
export const GREEN = 2;
export const BLUE = 4;
export const CHANNELS = [RED, GREEN, BLUE] as const;
export type Channel = (typeof CHANNELS)[number];

/** What each mix of light looks like, as [r, g, b] 0-255. Index = mask. */
export const MIX_RGB: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], // nothing
  [255, 84, 128], // red: beni
  [92, 255, 140], // green: wakaba
  [255, 214, 108], // red + green: amber
  [84, 112, 255], // blue: ai
  [214, 102, 255], // red + blue: peony
  [92, 236, 255], // green + blue: sea glass
  [255, 246, 236], // all three: moonlight
];

export const MIX_NAME: readonly string[] = [
  'to rest',
  'beni red',
  'leaf green',
  'amber',
  'ai blue',
  'peony',
  'sea glass',
  'moonlight',
];

export interface Level extends ArcadeLevel {
  /** how many touches each garden's hidden answer uses, garden by garden */
  taps: readonly number[];
  /** the colours each garden may ask for, garden by garden (masks of channels) */
  colours: readonly Mask[];
}

export const LEVELS: readonly Level[] = [
  { n: 'DUSK', m: 1, taps: [2, 2, 3, 3, 4, 4], colours: [BLUE, RED | BLUE, 7, 7, 7, 7] },
  { n: 'NIGHT', m: 1.5, taps: [2, 3, 4, 4, 5, 5], colours: [RED | BLUE, 7, 7, 7, 7, 7] },
  { n: 'MIDNIGHT', m: 2, taps: [3, 4, 5, 5, 6, 6], colours: [7, 7, 7, 7, 7, 7] },
];

/** The evening: the gates open at 18:00 and close at 21:15 (minutes after midnight). */
export const OPEN = 18 * 60;
export const CLOSE = 21 * 60 + 15;
/** Every touch is five minutes of wandering among the eggs; walking on takes five more. */
export const TOUCH_MINUTES = 5;
export const WALK_MINUTES = 5;

export interface EggDef {
  x: number;
  /** where it stands on the ground */
  y: number;
  /** floats on the tidal pond: at high tide it resonates with every other floating egg */
  float?: boolean;
}

export type TreeKind = 'pine' | 'broad' | 'old';

export interface TreeDef {
  x: number;
  y: number;
  kind: TreeKind;
  /** canopy radius, world px */
  size: number;
}

export interface GardenDef {
  name: string;
  jp: string;
  /** one line as you walk in */
  line: string;
  eggs: readonly EggDef[];
  trees: readonly TreeDef[];
  /** the pond, as an ellipse: centre and radii */
  pond?: { x: number; y: number; rx: number; ry: number };
  /** a stone path, as a polyline */
  path?: readonly (readonly [number, number])[];
  /** a little building on the far side: the tea house or the old duck blind */
  hut?: { x: number; y: number; kind: 'tea' | 'blind' };
  tide: boolean;
}

export const GARDENS: readonly GardenDef[] = [
  {
    name: 'Shiokaze Lawn',
    jp: '潮風の芝',
    line: 'Inside the gate, eggs taller than you glow softly on the wet lawn.',
    eggs: [
      { x: 72, y: 206 },
      { x: 136, y: 184 },
      { x: 204, y: 196 },
      { x: 262, y: 222 },
      { x: 104, y: 276 },
      { x: 180, y: 262 },
      { x: 246, y: 300 },
      { x: 150, y: 342 },
    ],
    trees: [
      { x: 40, y: 150, kind: 'pine', size: 46 },
      { x: 288, y: 156, kind: 'pine', size: 40 },
    ],
    path: [
      [0, 380],
      [120, 372],
      [230, 392],
      [320, 384],
    ],
    tide: false,
  },
  {
    name: 'The 300-Year Pine',
    jp: '三百年の松',
    line: 'An old black pine spreads over the eggs. Light that reaches it, it passes on.',
    eggs: [
      { x: 60, y: 214 },
      { x: 112, y: 250 },
      { x: 214, y: 250 },
      { x: 266, y: 212 },
      { x: 64, y: 312 },
      { x: 160, y: 300 },
      { x: 258, y: 316 },
      { x: 112, y: 362 },
      { x: 214, y: 364 },
    ],
    trees: [
      { x: 162, y: 196, kind: 'pine', size: 73 },
      { x: 30, y: 362, kind: 'broad', size: 35 },
    ],
    tide: false,
  },
  {
    name: 'Shioiri Pond',
    jp: '潮入の池',
    line: 'Seawater from the bay fills this pond. When the tide is high, the floating eggs sing together.',
    eggs: [
      { x: 52, y: 196 },
      { x: 268, y: 192 },
      { x: 118, y: 236, float: true },
      { x: 204, y: 232, float: true },
      { x: 160, y: 286, float: true },
      { x: 90, y: 320, float: true },
      { x: 236, y: 318, float: true },
      { x: 40, y: 372 },
      { x: 160, y: 358 },
      { x: 282, y: 372 },
    ],
    trees: [
      { x: 80, y: 160, kind: 'broad', size: 38 },
      { x: 250, y: 156, kind: 'pine', size: 40 },
    ],
    pond: { x: 162, y: 276, rx: 128, ry: 70 },
    tide: true,
  },
  {
    name: 'Forest Path',
    jp: '森の小径',
    line: 'Under the trees the path is wet and shining. Every tree you light lights the eggs beneath it.',
    eggs: [
      { x: 66, y: 196 },
      { x: 254, y: 186 },
      { x: 120, y: 232 },
      { x: 206, y: 246 },
      { x: 52, y: 290 },
      { x: 270, y: 292 },
      { x: 136, y: 318 },
      { x: 216, y: 346 },
      { x: 74, y: 374 },
      { x: 280, y: 380 },
    ],
    trees: [
      { x: 24, y: 214, kind: 'broad', size: 43 },
      { x: 296, y: 230, kind: 'broad', size: 43 },
      { x: 172, y: 162, kind: 'old', size: 54 },
      { x: 24, y: 340, kind: 'broad', size: 35 },
    ],
    path: [
      [140, 130],
      [170, 210],
      [150, 290],
      [180, 360],
      [168, 480],
    ],
    tide: false,
  },
  {
    name: 'The Old Duck Blind',
    jp: '鴨場',
    line: 'Hunters once hid here to watch the ducks. Now the eggs hide among the reeds.',
    eggs: [
      { x: 56, y: 202 },
      { x: 110, y: 186 },
      { x: 214, y: 186 },
      { x: 268, y: 206 },
      { x: 84, y: 262 },
      { x: 160, y: 250 },
      { x: 238, y: 266 },
      { x: 50, y: 330 },
      { x: 128, y: 318 },
      { x: 196, y: 326 },
      { x: 272, y: 336 },
      { x: 160, y: 382 },
    ],
    trees: [
      { x: 162, y: 150, kind: 'old', size: 49 },
      { x: 22, y: 270, kind: 'broad', size: 35 },
      { x: 298, y: 286, kind: 'broad', size: 35 },
    ],
    hut: { x: 160, y: 132, kind: 'blind' },
    tide: false,
  },
  {
    name: 'Nakajima Tea House',
    jp: '中島の御茶屋',
    line: 'The tea house sits out on the pond. Last light before the gates close.',
    eggs: [
      { x: 44, y: 206 },
      { x: 276, y: 206 },
      { x: 98, y: 246, float: true },
      { x: 222, y: 246, float: true },
      { x: 160, y: 276, float: true },
      { x: 76, y: 306, float: true },
      { x: 244, y: 306, float: true },
      { x: 34, y: 362 },
      { x: 120, y: 370 },
      { x: 200, y: 370 },
      { x: 286, y: 362 },
    ],
    trees: [
      { x: 66, y: 170, kind: 'pine', size: 40 },
      { x: 254, y: 170, kind: 'pine', size: 40 },
      { x: 160, y: 388, kind: 'broad', size: 30 },
    ],
    pond: { x: 160, y: 272, rx: 132, ry: 68 },
    hut: { x: 160, y: 196, kind: 'tea' },
    tide: true,
  },
];
