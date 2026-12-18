// Shared constants, types, chapter specs, and calibrated landmark coordinates for Kirieizan.

import { MOODS } from '../engine/music-score';
import type { Mood } from '../engine/music-score';

export const WORLD_W = 480;
export const WORLD_H = 270;
export const SCALE = 2;
export const CHAPTER_W = 480;
export const CHAPTER_COUNT = 7;
export const TRAIL_LEN = CHAPTER_W * CHAPTER_COUNT; // 3360
export const GROUND_Y = 236;
export const MAX_SCORE = 200_000;

export type ChapterId =
  'ridge' | 'stele' | 'gorinto' | 'cathedral' | 'enryakuji' | 'monk' | 'terrace';

export type TrailGround = 'moss' | 'needles' | 'stone';

export type DeerPhase = 'hidden' | 'emerging' | 'watching' | 'departing';

export type SoundEvent =
  | { kind: 'step'; ground: TrailGround }
  | { kind: 'fogBrush'; intensity: number }
  | { kind: 'puddle' }
  | { kind: 'kiss' }
  | { kind: 'lantern' }
  | { kind: 'stele' }
  | { kind: 'gorinto'; index: number }
  | { kind: 'breathIn' }
  | { kind: 'breathOut' }
  | { kind: 'breathComplete' }
  | { kind: 'pagodaReveal' }
  | { kind: 'bell' }
  | { kind: 'coin'; fingertip: boolean }
  | { kind: 'cloudBreak' }
  | { kind: 'celebrate' }
  | { kind: 'deer' }
  | { kind: 'shutter' };

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface ChapterSpec {
  readonly id: ChapterId;
  readonly index: number;
  readonly name: string;
  readonly jp: string;
  readonly ground: TrailGround;
  /** World X where the hikers pause smoothly during auto-stroll. */
  readonly stopX: number;
  /** Natural mist thickness in this chapter (0..1). */
  readonly fogBase: number;
  readonly whisper: readonly [string, string];
  readonly hint: string;
  readonly mood: Mood;
  readonly air: Readonly<Record<string, number>>;
}

export const CHAPTERS: readonly ChapterSpec[] = [
  {
    id: 'ridge',
    index: 0,
    name: 'The Misty Ridge',
    jp: '霧の尾根',
    ground: 'moss',
    stopX: 185,
    fogBase: 0.72,
    whisper: ['Above Kyoto, the trail climbs', 'straight into a sea of cloud.'],
    hint: 'Sweep the valley fog · Tap the puddle or each other',
    mood: {
      ...MOODS.garden,
      scale: 'yo',
      root: 50,
      phrase: 20,
      flute: 0.65,
      koto: 0.4,
      shade: 0.45,
      seed: 101,
    },
    air: { wind: 0.55, leaves: 0.25, birds: 0.22, drips: 0.25, hum: 0 },
  },
  {
    id: 'stele',
    index: 1,
    name: 'The Guardian Stele',
    jp: '鎮護の石碑',
    ground: 'needles',
    stopX: 740,
    fogBase: 0.58,
    whisper: ['Chiselled guardian stone, fresh sakaki,', 'and log steps warm with needles.'],
    hint: 'Tap the stone lantern to light it · Touch the stele',
    mood: {
      ...MOODS.shrine,
      scale: 'hirajoshi',
      root: 48,
      phrase: 20,
      flute: 0.5,
      koto: 0.45,
      bellEvery: 0,
      shade: 0.55,
      seed: 202,
    },
    air: { wind: 0.35, leaves: 0.4, birds: 0.18, drips: 0.18, hum: 0.15 },
  },
  {
    id: 'gorinto',
    index: 2,
    name: 'Gorinto Grove',
    jp: '五輪塔の杜',
    ground: 'needles',
    stopX: 1205,
    fogBase: 0.62,
    whisper: ['Rows of mossy five-ring stones,', 'older than the mist between them.'],
    hint: 'Touch the mossy five-ring pagodas across the terrace',
    mood: {
      ...MOODS.water,
      scale: 'hirajoshi',
      root: 47,
      phrase: 22,
      flute: 0.55,
      koto: 0.55,
      bellEvery: 0,
      shade: 0.6,
      seed: 303,
    },
    air: { wind: 0.28, leaves: 0.35, birds: 0.14, drips: 0.35, hum: 0.25 },
  },
  {
    id: 'cathedral',
    index: 3,
    name: 'The Cedar Cathedral',
    jp: '杉木立の回廊',
    ground: 'needles',
    stopX: 1670,
    fogBase: 0.56,
    whisper: ['Tall straight sugi holding up the sky.', 'No wind down here, only needles.'],
    hint: 'Hold anywhere to breathe the cedar air · Sweep the mist',
    mood: {
      ...MOODS.garden,
      scale: 'ritsu',
      root: 52,
      phrase: 24,
      pad: 0.9,
      flute: 0.72,
      koto: 0.25,
      shade: 0.35,
      seed: 404,
    },
    air: { wind: 0.18, leaves: 0.52, birds: 0.3, drips: 0.1, hum: 0.2 },
  },
  {
    id: 'enryakuji',
    index: 4,
    name: 'Enryaku-ji in Mist',
    jp: '霧の延暦寺',
    ground: 'stone',
    stopX: 2135,
    fogBase: 0.8,
    whisper: ['Vermilion railings appear out of white;', 'a bronze bell answers the cloud.'],
    hint: 'Part the mist over the pagoda · Tap the bell to ring',
    mood: {
      ...MOODS.shrine,
      scale: 'in',
      root: 45,
      phrase: 20,
      flute: 0.48,
      koto: 0.4,
      bellEvery: 4,
      shade: 0.65,
      seed: 505,
    },
    air: { wind: 0.42, leaves: 0.2, birds: 0.1, drips: 0.22, hum: 0.45 },
  },
  {
    id: 'monk',
    index: 5,
    name: 'The Praying Monk',
    jp: '合掌の石仏',
    ground: 'needles',
    stopX: 2545,
    fogBase: 0.54,
    whisper: ['Everyone leaves small coins in his lap.', 'One balances right on his prayer.'],
    hint: 'Tap his mossy lap to leave coins · Watch his fingertips',
    mood: {
      ...MOODS.water,
      scale: 'yo',
      root: 50,
      phrase: 18,
      flute: 0.55,
      koto: 0.62,
      bellEvery: 0,
      shade: 0.42,
      seed: 606,
    },
    air: { wind: 0.24, leaves: 0.38, birds: 0.24, drips: 0.2, hum: 0.28 },
  },
  {
    id: 'terrace',
    index: 6,
    name: 'Break in the Clouds',
    jp: '雲の晴れ間',
    ground: 'stone',
    stopX: 3090,
    fogBase: 0.46,
    whisper: ['The clouds part for a breath,', 'and two wild deer stand watching.'],
    hint: 'Sweep the valley sky · Tap the six stupas · Watch the brush',
    mood: {
      ...MOODS.solved,
      scale: 'ritsu',
      root: 53,
      phrase: 18,
      pad: 0.85,
      flute: 0.78,
      koto: 0.75,
      shade: 0.22,
      seed: 707,
    },
    air: { wind: 0.38, leaves: 0.45, birds: 0.45, drips: 0.12, hum: 0.15 },
  },
];

/** Exact world-pixel landmark coordinates calibrated from art/sheets/800..806 (480x270 per chapter). */
export const HOTSPOTS = {
  ridgeValley: { x: 225, y: 112 },
  ridgeBench: { x: 332, y: 185 },
  ridgePuddle: { x: 408, y: 205 },
  steleStone: { x: 650, y: 140 },
  steleSakaki: { x: 650, y: 175 },
  steleLantern: { x: 833, y: 119 },
  gorintos: [
    { x: 1049, y: 136 },
    { x: 1122, y: 121 },
    { x: 1179, y: 140 },
    { x: 1251, y: 130 },
    { x: 1336, y: 133 },
  ] as readonly Point2D[],
  cathedralAisle: { x: 1672, y: 108 },
  enryakujiBell: { x: 2104, y: 96 },
  enryakujiBasin: { x: 2064, y: 184 },
  enryakujiPagoda: { x: 2256, y: 124 },
  monkStatue: { x: 2640, y: 166 },
  monkLap: { x: 2640, y: 188 },
  monkHands: { x: 2640, y: 128 },
  terraceValley: { x: 2972, y: 108 },
  terraceStupas: { x: 3168, y: 148 },
  terraceBrush: { x: 3285, y: 192 },
  deerHome: { x: 3246, y: 224 },
} as const;

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
