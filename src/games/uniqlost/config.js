// uniqlost: the rules' numbers and names. Data only: the code that uses them is in main.js.

/* ---------- the world ----------
   A 38x20 grid of 32px tiles laid over the store map's own floor tiles (the maps are in assets.js, made by
   tools/build_uniqlost.py from tools/uniqlost_maps.json). */
export const TILE = 32;
export const COLS = 38;
export const ROWS = 20;
export const WORLD_W = COLS * TILE;
export const WORLD_H = ROWS * TILE;
export const TILE_COUNT = COLS * ROWS;

/** Stages 2 and 3 have two layouts each (indexes into MAPS): one is picked per run. */
export const STAGE_MAPS = [[0], [1, 2], [3, 4], [5]];
export const LAST_STAGE = 3;
/** Under the card's stage title. */
export const STAGE_SUBTITLES = [
  'FLOOR 3 · HE TOOK A WRONG TURN',
  'FLOOR 2 · STILL LOST',
  'FLOOR 1 · ALMOST THERE',
  'OUTSIDE · WHERE DID SHE GO?',
];

/* ---------- scoring ---------- */
export const MAX_SCORE = 200000;
export const MAX_HEARTS = 3;
/** Seconds: each second under par at the exit is worth 20 points. */
export const PAR_TIME = 150;
/** Seconds: stage 3's star is for clearing it in under this (keep its STARS text in step). */
export const STAR_TIME = 150;
/** Each stage's star, and what it takes. */
export const STARS = ['NO HITS', 'PAY FOR ALL 3 LUCKY BAGS', 'CLEAR IN UNDER 2:30', 'NO HITS'];
export const STAR_POINTS = 2000;

/* ---------- difficulty ----------
   n/m: name and score multiplier. crowd: chasers per stage. speed: their speed (tiles/s, +0.2 each stage).
   power: how long the headphones last (s). */
export const LEVELS = [
  { n: 'WEEKDAY', m: 1, crowd: [2, 3, 4, 4], speed: 3.4, power: 8 },
  { n: 'WEEKEND', m: 1.5, crowd: [3, 4, 4, 4], speed: 3.9, power: 6.5 },
  { n: 'SALE DAY', m: 2, crowd: [4, 4, 4, 4], speed: 4.4, power: 5 },
];
/** His speed in tiles per second. */
export const HERO_SPEED = 5.4;

/* ---------- the crowd ----------
   One per sprite in the crowd sheet. col: their ring and pointer. line: what they say when they catch him.
   face: which way the sprite faces (-1 left, 1 right, 0 never flipped). */
export const KINDS = [
  { name: 'GREETER', col: '#ff4a5a', line: 'Irasshaimase! Try this on!', face: -1 },
  { name: 'BARGAIN HUNTER', col: '#ff7ad0', line: 'Those headphones are MINE!', face: 0 },
  { name: 'CART GUY', col: '#ffa030', line: 'Coming through!', face: 1 },
  { name: 'LOST TOURIST', col: '#5ac8ff', line: 'Sumimasen! Which way is out?', face: 1 },
];
export const GREETER = 0;
export const BARGAIN_HUNTER = 1;
export const CART_GUY = 2;
export const LOST_TOURIST = 3;
/** Scatter and chase: every so often the crowd drifts off to its own corner of the floor, then hunts again. */
export const PHASES = [
  ['scatter', 6],
  ['chase', 20],
  ['scatter', 6],
  ['chase', 20],
  ['scatter', 4],
  ['chase', 1e9],
];

/* ---------- pickups ---------- */
/** Tags picked up at which a bonus sale item turns up by a shelf, and what it is worth on each stage. */
export const BONUS_AT = [70, 170];
export const BONUS_POINTS = [500, 800, 1200, 2000];
/** The bonus items, by shelf kind. */
export const ITEM_NAMES = {
  tee: 'AIRISM TEE',
  ut: 'UT TEE',
  knit: 'HEATTECH',
  jacket: 'PUFFER',
  jeans: 'JEANS',
  socks: 'SOCKS',
  kids: 'KIDS TEE',
  bag: 'TOTE BAG',
  shoes: 'SNEAKERS',
};

/* ---------- the New Year sale ----------
   Sealed lucky bags (fukubukuro) with a surprise inside, a rush of shoppers when the doors open, and flash
   sales on one aisle at a time. */
/** What a lucky bag may hold. w: its odds, relative to the others. short: its name in the end tally. */
export const BAG_KINDS = [
  { k: 'phones', name: 'HEADPHONES!', w: 3, short: 'HEADPHONES' },
  { k: 'speed', name: 'SNEAKERS! ZOOM', w: 2.5, short: 'SNEAKERS' },
  { k: 'heart', name: 'SPARE HEART!', w: 1.5, short: 'HEART' },
  { k: 'dud', name: 'XL SWEATER... HEAVY', w: 3, short: 'XL SWEATER' },
];
export const BAGS_PER_STAGE = 3;
/** Points per bag paid for at a till. */
export const BAG_PAY = 800;
/** Seconds into a stage the rush comes, and how many shoppers, by level. */
export const RUSH_AT = [30, 25, 20];
export const RUSH_SIZE = [4, 5, 6];
/** Seconds to the first flash sale, between flash sales, and how long one lasts. */
export const FLASH_FIRST = 22;
export const FLASH_EVERY = 32;
export const FLASH_LEN = 12;
