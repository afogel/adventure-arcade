/**
 * Shokkenki! — Tokyo Ramen Ticket Vending Slot Machine.
 * Shared dimensions, symbol catalog, paylines, jackpots, and difficulty levels.
 */
import type { Level } from '../engine/arcade';

/** Logical world canvas dimensions (portrait 2:3, drawn crisp at SCALE=2 -> 640x960). */
export const W = 320;
export const H = 480;
export const SCALE = 2;

/** Base reel matrix size (5 cols x 3 rows); Broth Link expands up to 6 rows! */
export const COLS = 5;
export const BASE_ROWS = 3;
export const MAX_ROWS = 6;

/** Maximum reels the player may HOLD simultaneously before pulling. */
export const MAX_HOLDS = 2;

/** Tama-chan Dashi Toss meter capacity (fills on cascades/wins; tap to unleash Tama Toss!). */
export const TAMA_METER_MAX = 100;

/** Pot charge needed for a guaranteed metamorphic pop (can also pop early with "LUCK HAS ARRIVED!"). */
export const POT_MAX = 100;
export const POT_HOT = 65;

export type SymbolId =
  | 'shoyu'
  | 'miso'
  | 'yuzu'
  | 'tantan'
  | 'egg'
  | 'nori'
  | 'menma'
  | 'gyoza'
  | 'ticket'
  | 'orb'
  | 'gem'
  | 'coin';

export type RegularSymbol =
  'shoyu' | 'miso' | 'yuzu' | 'tantan' | 'egg' | 'nori' | 'menma' | 'gyoza';

export type PotColor = 'red' | 'blue' | 'gold';

export type JackpotTier = 'mini' | 'minor' | 'major' | 'grand';

export interface SymbolMeta {
  id: SymbolId;
  /** Index inside the 12-tile SYMBOLS_IMG horizontal strip (0..11). */
  spriteIndex: number;
  label: string;
  shortLabel: string;
  /** Accent frame colour for its shokkenki button bezel. */
  accent: string;
  /** Soft glowing backing tint behind the symbol. */
  tint: string;
  /** Base payout for 3-of-a-kind (4-of-a-kind = 2.4x, 5-of-a-kind = 5.5x). */
  pay3: number;
  /** True for the 4 premium broth bowls, false for toppings/specials. */
  isBowl: boolean;
  /** True for Golden Ticket (Wild). */
  isWild: boolean;
  /** Which metamorphic pot this bonus symbol charges (if any). */
  pot?: PotColor;
}

export const SYMBOLS: readonly SymbolMeta[] = [
  {
    id: 'shoyu',
    spriteIndex: 0,
    label: 'Shoyu Ramen',
    shortLabel: 'SHOYU',
    accent: '#c97834',
    tint: '#3c2416',
    pay3: 120,
    isBowl: true,
    isWild: false,
  },
  {
    id: 'miso',
    spriteIndex: 1,
    label: 'Miso Corn',
    shortLabel: 'MISO',
    accent: '#f0b63a',
    tint: '#3c2c12',
    pay3: 140,
    isBowl: true,
    isWild: false,
  },
  {
    id: 'yuzu',
    spriteIndex: 2,
    label: 'Yuzu Shio',
    shortLabel: 'YUZU',
    accent: '#e8dc5a',
    tint: '#303318',
    pay3: 160,
    isBowl: true,
    isWild: false,
  },
  {
    id: 'tantan',
    spriteIndex: 3,
    label: 'Spicy Tantan',
    shortLabel: 'TANTAN',
    accent: '#e8493a',
    tint: '#3e1818',
    pay3: 180,
    isBowl: true,
    isWild: false,
  },
  {
    id: 'egg',
    spriteIndex: 4,
    label: 'Ajitama Egg',
    shortLabel: 'EGG',
    accent: '#f5a33b',
    tint: '#362616',
    pay3: 90,
    isBowl: false,
    isWild: false,
  },
  {
    id: 'nori',
    spriteIndex: 5,
    label: 'Nori & Naruto',
    shortLabel: 'NORI',
    accent: '#48b878',
    tint: '#163024',
    pay3: 85,
    isBowl: false,
    isWild: false,
  },
  {
    id: 'menma',
    spriteIndex: 6,
    label: 'Menma & Negi',
    shortLabel: 'MENMA',
    accent: '#9bd150',
    tint: '#243018',
    pay3: 85,
    isBowl: false,
    isWild: false,
  },
  {
    id: 'gyoza',
    spriteIndex: 7,
    label: 'Crispy Gyoza',
    shortLabel: 'GYOZA',
    accent: '#e09a56',
    tint: '#362418',
    pay3: 100,
    isBowl: false,
    isWild: false,
  },
  {
    id: 'ticket',
    spriteIndex: 8,
    label: 'Golden Ticket',
    shortLabel: 'WILD',
    accent: '#ffd84d',
    tint: '#4a3a10',
    pay3: 260,
    isBowl: false,
    isWild: true,
  },
  {
    id: 'orb',
    spriteIndex: 9,
    label: 'Golden Dashi Orb',
    shortLabel: 'DASHI',
    accent: '#ff5263',
    tint: '#3d1c24',
    pay3: 150,
    isBowl: false,
    isWild: false,
    pot: 'red',
  },
  {
    id: 'gem',
    spriteIndex: 10,
    label: 'Oomori 2X Gem',
    shortLabel: '2X GEM',
    accent: '#4da8ff',
    tint: '#142a4a',
    pay3: 150,
    isBowl: false,
    isWild: false,
    pot: 'blue',
  },
  {
    id: 'coin',
    spriteIndex: 11,
    label: 'Kaedama Coin',
    shortLabel: '+SPIN',
    accent: '#ffcf48',
    tint: '#3d3012',
    pay3: 150,
    isBowl: false,
    isWild: false,
    pot: 'gold',
  },
];

export const SYMBOL_MAP: Readonly<Record<SymbolId, SymbolMeta>> = Object.fromEntries(
  SYMBOLS.map((s) => [s.id, s]),
) as Record<SymbolId, SymbolMeta>;

export const REGULAR_SYMBOLS: readonly RegularSymbol[] = [
  'shoyu',
  'miso',
  'yuzu',
  'tantan',
  'egg',
  'nori',
  'menma',
  'gyoza',
];

/** 9 crisp paylines over the 5x3 base shokkenki cabinet (row index per column 0..4). */
export const PAYLINES: readonly (readonly [number, number, number, number, number])[] = [
  [1, 1, 1, 1, 1], // 0: Center line
  [0, 0, 0, 0, 0], // 1: Top shelf
  [2, 2, 2, 2, 2], // 2: Bottom shelf
  [0, 1, 2, 1, 0], // 3: V-bowl
  [2, 1, 0, 1, 2], // 4: Inverted-V
  [0, 0, 1, 2, 2], // 5: Descending slide
  [2, 2, 1, 0, 0], // 6: Ascending slide
  [1, 0, 1, 2, 1], // 7: Wave up
  [1, 2, 1, 0, 1], // 8: Wave down
];

/** Jackpot awards (in score points; multiplied by difficulty at final tally). */
export const JACKPOTS: Readonly<
  Record<JackpotTier, { label: string; value: number; color: string }>
> = {
  mini: { label: 'MINI', value: 400, color: '#6ee7b7' },
  minor: { label: 'MINOR', value: 900, color: '#60a5fa' },
  major: { label: 'MAJOR', value: 2000, color: '#f472b6' },
  grand: { label: 'GRAND', value: 5000, color: '#ffd84d' },
};

export interface ShokkenkiLevel extends Level {
  /** Extra pulls added to (or subtracted from) each stage's base budget. */
  pullBonus: number;
  /** Multiplier on pot charge rate so Mild pops Broth Link faster and Spicy is tighter. */
  potRate: number;
  /** Subtitle shown under the difficulty button on the title screen. */
  sub: string;
}

export const LEVELS: readonly [ShokkenkiLevel, ShokkenkiLevel, ShokkenkiLevel] = [
  { n: 'MILD', m: 1, pullBonus: 3, potRate: 1.25, sub: '+3 pulls' },
  { n: 'UMAMI', m: 1.5, pullBonus: 0, potRate: 1.0, sub: 'standard' },
  { n: 'KAIJU', m: 2, pullBonus: -2, potRate: 0.9, sub: '-2 pulls' },
];

/** Sprite indices in CAST_IMG (4 portraits in a horizontal strip). */
export const CAST_INDEX = {
  ariel: 0,
  arielle: 1,
  chef: 2,
  tama: 3,
} as const;

export type CastId = keyof typeof CAST_INDEX;
