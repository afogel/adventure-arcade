// Uniqlost: the rules' numbers and names. Data only: the code that uses them is in main.ts.
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t } from './i18n';

/* ---------- the world ----------
   A 38x20 grid of 32px tiles laid over the store map's own floor tiles (the maps are in assets.js, made by
   tools/build_uniqlost.py from tools/uniqlost_maps.json). */
export const TILE = 32;
export const COLS = 38;
export const ROWS = 20;
export const WORLD_WIDTH = COLS * TILE;
export const WORLD_HEIGHT = ROWS * TILE;
export const TILE_COUNT = COLS * ROWS;

/** Stages 2 and 3 have two layouts each (indexes into MAPS): one is picked per run. */
export const STAGE_MAPS: readonly (readonly number[])[] = [[0], [1, 2], [3, 4], [5]];
export const LAST_STAGE = 3;
/** Under the card's stage title. */
export const STAGE_SUBTITLES: readonly string[] = [
  t('FLOOR 3 · HE TOOK A WRONG TURN'),
  t('FLOOR 2 · STILL LOST'),
  t('FLOOR 1 · ALMOST THERE'),
  t('OUTSIDE · WHERE DID SHE GO?'),
];

/* ---------- scoring ---------- */
export const MAX_SCORE = 200000;
export const MAX_HEARTS = 3;
/** Seconds: each second under par at the exit is worth 20 points. */
export const PAR_TIME = 150;
/** Seconds: stage 3's star is for clearing it in under this (keep its STARS text in step). */
export const STAR_TIME = 150;
/** Each stage's star, and what it takes. */
export const STARS: readonly string[] = [
  t('NO HITS'),
  t('PAY FOR ALL 3 LUCKY BAGS'),
  t('CLEAR IN UNDER 2:30'),
  t('NO HITS'),
];
export const STAR_POINTS = 2000;

/* ---------- difficulty ----------
   n/m: name and score multiplier. crowd: chasers per stage. speed: their speed (tiles/s, +0.2 each stage).
   power: how long the headphones last (s). */
export interface Level extends ArcadeLevel {
  crowd: readonly number[];
  speed: number;
  power: number;
}
export const LEVELS: readonly Level[] = [
  { n: t('WEEKDAY'), m: 1, crowd: [2, 3, 4, 4], speed: 3.4, power: 8 },
  { n: t('WEEKEND'), m: 1.5, crowd: [3, 4, 4, 4], speed: 3.9, power: 6.5 },
  { n: t('SALE DAY'), m: 2, crowd: [4, 4, 4, 4], speed: 4.4, power: 5 },
];
/** His speed in tiles per second. */
export const HERO_SPEED = 5.4;

/* ---------- the crowd ----------
   One per sprite in the crowd sheet. colour: their ring and pointer. line: what they say when they catch him.
   face: which way the sprite faces (-1 left, 1 right, 0 never flipped). */
export interface ShopperKind {
  name: string;
  colour: string;
  line: string;
  face: -1 | 0 | 1;
}
export const KINDS: readonly ShopperKind[] = [
  { name: 'GREETER', colour: '#ff4a5a', line: t('Irasshaimase! Try this on!'), face: -1 },
  { name: 'BARGAIN HUNTER', colour: '#ff7ad0', line: t('That lucky bag was MINE!'), face: 0 },
  { name: 'CART GUY', colour: '#ffa030', line: t('Coming through!'), face: 1 },
  { name: 'LOST TOURIST', colour: '#5ac8ff', line: t('Sumimasen! Which way is out?'), face: 1 },
];
export const GREETER = 0;
export const BARGAIN_HUNTER = 1;
export const CART_GUY = 2;
export const LOST_TOURIST = 3;
/** The crowd's two moods while it's out on the floor. */
export type ChaseMode = 'scatter' | 'chase';
export interface Phase {
  mode: ChaseMode;
  seconds: number;
}
/** Scatter and chase: every so often the crowd drifts off to its own corner of the floor, then hunts again. */
export const PHASES: readonly Phase[] = [
  { mode: 'scatter', seconds: 6 },
  { mode: 'chase', seconds: 20 },
  { mode: 'scatter', seconds: 6 },
  { mode: 'chase', seconds: 20 },
  { mode: 'scatter', seconds: 4 },
  { mode: 'chase', seconds: 1e9 },
];

/* ---------- pickups ---------- */
/** Tags picked up at which a bonus sale item turns up by a shelf, and what it is worth on each stage. */
export const BONUS_AT: readonly number[] = [70, 170];
export const BONUS_POINTS: readonly number[] = [500, 800, 1200, 2000];
/** What a shelf holds (also the name of its icon). */
export type ShelfKind =
  'tee' | 'ut' | 'knit' | 'jacket' | 'jeans' | 'socks' | 'kids' | 'bag' | 'shoes';
/** The bonus items, by shelf kind. */
export const ITEM_NAMES: Readonly<Record<ShelfKind, string>> = {
  tee: t('AIRISM TEE'),
  ut: t('UT TEE'),
  knit: t('HEATTECH'),
  jacket: t('PUFFER'),
  jeans: t('JEANS'),
  socks: t('SOCKS'),
  kids: t('KIDS TEE'),
  bag: t('TOTE BAG'),
  shoes: t('SNEAKERS'),
};

/* ---------- the New Year sale ----------
   Sealed lucky bags (fukubukuro) with a surprise inside, a rush of shoppers when the doors open, and flash
   sales on one aisle at a time. */
export type BagContent = 'phones' | 'speed' | 'heart' | 'dud';
/** What a lucky bag may hold. weight: its odds, relative to the others. short: its name in the end tally. */
export interface BagKind {
  id: BagContent;
  name: string;
  weight: number;
  short: string;
}
export const BAG_KINDS: readonly BagKind[] = [
  { id: 'phones', name: t('HEADPHONES!'), weight: 3, short: t('HEADPHONES') },
  { id: 'speed', name: t('SNEAKERS! ZOOM'), weight: 2.5, short: t('SNEAKERS') },
  { id: 'heart', name: t('SPARE HEART!'), weight: 1.5, short: t('HEART') },
  { id: 'dud', name: t('XL SWEATER... HEAVY'), weight: 3, short: t('XL SWEATER') },
];
export const BAGS_PER_STAGE = 3;
/** Points per bag paid for at a till. */
export const BAG_PAY = 800;
/** Seconds into a stage the rush comes, and how many shoppers, by level. */
export const RUSH_AT: readonly number[] = [30, 25, 20];
export const RUSH_SIZE: readonly number[] = [4, 5, 6];
/** Seconds to the first flash sale, between flash sales, and how long one lasts. */
export const FLASH_FIRST = 22;
export const FLASH_EVERY = 32;
export const FLASH_LEN = 12;
