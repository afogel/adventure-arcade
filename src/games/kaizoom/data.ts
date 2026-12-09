// Kaizoom's numbers as data: the difficulty levels, the five voyages (each a bigger deck), the
// upgrades sold at the dock shop, and the rival ships.
import type { Level as ArcadeLevel } from '../engine/arcade';

export interface Level extends ArcadeLevel {
  /** Seconds on the boarding clock per seat on the deck. */
  perSeat: number;
  /** When each rival is full, as a share of the boarding clock. */
  rivalFill: readonly [number, number];
  /** Rival race speed, world px per second, on voyage 1 (they get a little faster each voyage). */
  rivalSpeed: number;
  /** World px between obstacles on the lake. */
  obstacleGap: number;
  /** Sideways current on the lake, world px per second (it changes direction now and then). */
  current: number;
}

export const LEVELS: readonly Level[] = [
  {
    n: 'CALM',
    m: 1,
    perSeat: 1.3,
    rivalFill: [0.9, 1],
    rivalSpeed: 60,
    obstacleGap: 96,
    current: 0,
  },
  {
    n: 'BREEZY',
    m: 1.5,
    perSeat: 1.0,
    rivalFill: [0.78, 0.9],
    rivalSpeed: 66,
    obstacleGap: 78,
    current: 6,
  },
  {
    n: 'STORMY',
    m: 2,
    perSeat: 0.8,
    rivalFill: [0.68, 0.8],
    rivalSpeed: 71,
    obstacleGap: 64,
    current: 13,
  },
];

/**
 * The deck of each voyage, bow at the top: one string per bench row, X a seat, a dot a mast or a
 * hatch (no seat). A party has to sit side by side on one row with no gap between them.
 */
export const DECKS: readonly (readonly string[])[] = [
  ['XXX', 'XX.XX', 'XXXX', 'XXX'],
  ['XXX', 'XXXX', 'XX.XXX', 'XXXX', 'XXX'],
  ['XXXX', 'XXXXX', 'XX.XX', 'XXXXX', 'XXX.X', 'XXX'],
  ['XXX', 'XXXX', 'XXX.XX', 'XXXXX', 'X.XXX', 'XXXXX', 'XXXX'],
  ['XXXX', 'XXXXX', 'XX.XXX', 'XXXXX', 'XXX.XX', 'XXXXX', 'XX.XX', 'XXX'],
];
export const VOYAGES = DECKS.length;

/** Lake length of each voyage's race, in world px. */
export function raceLength(voyage: number): number {
  return 1500 + voyage * 220;
}

export type UpgradeId = 'plank' | 'bench' | 'megaphone' | 'sails' | 'hull';

export interface Upgrade {
  id: UpgradeId;
  name: string;
  /** What each tier does, shown in the shop (index 0 is what you start with). */
  tiers: readonly string[];
  /** Price of tier 1, 2, 3. */
  costs: readonly number[];
}

export const UPGRADES: readonly Upgrade[] = [
  {
    id: 'plank',
    name: 'WIDE PLANK',
    tiers: ['boarding normal', 'boarding quick', 'boarding quicker', 'boarding flying'],
    costs: [90, 220, 420],
  },
  {
    id: 'bench',
    name: 'PIER BENCH',
    tiers: ['1 waiting seat', '2 waiting seats', '3 waiting seats'],
    costs: [120, 300],
  },
  {
    id: 'megaphone',
    name: 'MEGAPHONE',
    tiers: ['no call-ups', '2 call-ups', '4 call-ups', '6 call-ups'],
    costs: [80, 200, 380],
  },
  {
    id: 'sails',
    name: 'BIG SAILS',
    tiers: ['speed 100%', 'speed 110%', 'speed 120%', 'speed 130%'],
    costs: [110, 260, 480],
  },
  {
    id: 'hull',
    name: 'BUMPER HULL',
    tiers: ['bumps hurt', 'bumps hurt less', 'bumps barely hurt'],
    costs: [100, 250],
  },
];

/** Seconds between parties stepping up to the plank, by WIDE PLANK tier. */
export const STEP_TIME = [0.5, 0.38, 0.28, 0.2] as const;
/** Waiting seats on the pier, by PIER BENCH tier. */
export const BENCH_SEATS = [1, 2, 3] as const;
/** Call-ups per voyage (bring a party further back to the front), by MEGAPHONE tier. */
export const CALL_UPS = [0, 2, 4, 6] as const;
/** Race speed multiplier, by BIG SAILS tier. */
export const SAIL_SPEED = [1, 1.1, 1.2, 1.3] as const;
/** Share of speed kept right after a bump, by BUMPER HULL tier. */
export const BUMP_KEEP = [0.3, 0.55, 0.78] as const;

export interface Rival {
  name: string;
  hull: string;
  sail: string;
}

export const RIVALS: readonly [Rival, Rival] = [
  { name: 'RED KRAKEN', hull: '#8e2f2a', sail: '#e8584a' },
  { name: 'BLUE MARLIN', hull: '#284f86', sail: '#5aa0ff' },
];

/** Hat colours: everyone in a party wears the same one. */
export const HATS = [
  '#ff5a5a',
  '#ffd257',
  '#5ad1ff',
  '#8fd14f',
  '#c58bff',
  '#ff9a4a',
  '#ff8fd0',
  '#f4f4f4',
] as const;

/** Coins. */
export const COIN_SEAT = 10;
/** Per member of a party that sits together (parties of 2 or 3). */
export const COIN_TOGETHER = 5;
/** A camera tourist at the rail. */
export const COIN_RAIL = 15;
export const COIN_FULL = 60;
/** The rabbi seated next to somebody. */
export const COIN_MITZVAH = 25;
/** Bowing a deer off the pier. */
export const COIN_BOW = 10;
/** Catching a glowing egg on the lake. */
export const COIN_EGG = 30;
/** Per whole second left on the clock when the deck is full. */
export const COIN_SPARE = 3;
/** Race prizes for 1st, 2nd, 3rd, multiplied by the voyage number. */
export const PRIZES = [60, 30, 10] as const;
