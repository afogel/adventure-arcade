/**
 * The 6 ramen-ya stops on Ariel & Arielle's Japan Shokkenki tour.
 * Each stop introduces one fresh vending-machine twist while keeping
 * the exact same one-tap controls.
 */
import type { CastId, RegularSymbol } from './config';

export type ObstacleKind = 'soldout' | 'frost' | 'steam';

export interface StageGoal {
  kind: 'symbol' | 'obstacle' | 'points';
  /** For 'symbol' goals: which ramen bowl or topping to serve. */
  symbol?: RegularSymbol;
  /** For 'obstacle' goals: which vending-machine blocker to clear. */
  obstacle?: ObstacleKind;
  /** Number required to complete this goal item. */
  target: number;
}

export interface StageDef {
  id: number;
  shop: string;
  district: string;
  /** Subtitle / order flavor line shown on the stage card. */
  blurb: string;
  /** Base number of yen-coin pulls before difficulty modifier. */
  pulls: number;
  /** Goals that must ALL be completed to clear the shop. */
  goals: readonly StageGoal[];
  /** Initial obstacles placed on the 5x3 grid as [row, col, kind]. */
  obstacles: readonly (readonly [number, number, ObstacleKind])[];
  /** If true, dry pulls (no win) creep steam onto 1 open cell. */
  steamSpreads: boolean;
  /** Featured symbols boosted slightly in the reel strip so orders feel fair and snappy. */
  featured: readonly RegularSymbol[];
  /** Starting pot charges [red, blue, gold] so every shop feels lively immediately. */
  startPots: readonly [number, number, number];
  /** Who speaks on stage intro ('ariel' | 'arielle' | 'chef' | 'tama'). */
  speaker: CastId;
  /** Intro speech line from that character. */
  quote: string;
}

export const STAGES: readonly [StageDef, ...StageDef[]] = [
  {
    id: 1,
    shop: 'SHINJUKU ALLEY',
    district: 'Omoide Yokocho',
    blurb: 'Classic Shoyu & Ajitama! Tap reels to HOLD, pull to cascade!',
    pulls: 13,
    goals: [
      { kind: 'symbol', symbol: 'shoyu', target: 5 },
      { kind: 'symbol', symbol: 'egg', target: 5 },
      { kind: 'points', target: 1200 },
    ],
    obstacles: [],
    steamSpreads: false,
    featured: ['shoyu', 'egg', 'nori'],
    startPots: [35, 25, 25],
    speaker: 'arielle',
    quote: 'Two Shoyu bowls & extra jammy eggs! Hit the glowing ticket button!',
  },
  {
    id: 2,
    shop: 'IKEBUKURO RUSH',
    district: 'Ramen Row',
    blurb: 'SOLD OUT shutters jam the slots! Win beside them or fire Tama Toss!',
    pulls: 14,
    goals: [
      { kind: 'symbol', symbol: 'miso', target: 6 },
      { kind: 'obstacle', obstacle: 'soldout', target: 4 },
      { kind: 'points', target: 2000 },
    ],
    obstacles: [
      [0, 1, 'soldout'],
      [0, 3, 'soldout'],
      [2, 1, 'soldout'],
      [2, 3, 'soldout'],
    ],
    steamSpreads: false,
    featured: ['miso', 'menma', 'gyoza'],
    startPots: [40, 30, 30],
    speaker: 'ariel',
    quote: 'Four buttons say SOLD OUT! Crack the shutters for Miso Butter Corn!',
  },
  {
    id: 3,
    shop: 'SAPPORO WINTER STALL',
    district: 'Susukino Alley',
    blurb: 'Winter frost chills the vending glass — crack it to heat up Tama-chan!',
    pulls: 14,
    goals: [
      { kind: 'symbol', symbol: 'yuzu', target: 6 },
      { kind: 'obstacle', obstacle: 'frost', target: 5 },
      { kind: 'points', target: 2600 },
    ],
    obstacles: [
      [0, 0, 'frost'],
      [0, 2, 'frost'],
      [0, 4, 'frost'],
      [2, 1, 'frost'],
      [2, 3, 'frost'],
    ],
    steamSpreads: false,
    featured: ['yuzu', 'nori', 'egg'],
    startPots: [50, 30, 35],
    speaker: 'tama',
    quote: 'Nyaa! Crack the frosty buttons and I will toss golden Dashi Orbs!',
  },
  {
    id: 4,
    shop: 'SHIBUYA MIDNIGHT',
    district: 'Center Gai',
    blurb: 'Kitchen steam fogs missed pulls! Chain cascades & Blue Oomori Gems!',
    pulls: 15,
    goals: [
      { kind: 'symbol', symbol: 'tantan', target: 7 },
      { kind: 'symbol', symbol: 'gyoza', target: 6 },
      { kind: 'points', target: 3200 },
    ],
    obstacles: [
      [1, 0, 'steam'],
      [1, 4, 'steam'],
    ],
    steamSpreads: true,
    featured: ['tantan', 'gyoza', 'egg'],
    startPots: [35, 55, 35],
    speaker: 'arielle',
    quote: 'Spicy Tantan + crispy gyoza! Keep the combos hot to clear the steam!',
  },
  {
    id: 5,
    shop: 'ASAKUSA LANTERN BAR',
    district: 'Nakamise Street',
    blurb: 'Shutters + frost lock the cabinet! Pop 2+ pots for MEGA BROTH LINK!',
    pulls: 15,
    goals: [
      { kind: 'symbol', symbol: 'yuzu', target: 7 },
      { kind: 'obstacle', obstacle: 'soldout', target: 3 },
      { kind: 'obstacle', obstacle: 'frost', target: 3 },
    ],
    obstacles: [
      [0, 1, 'soldout'],
      [1, 2, 'soldout'],
      [2, 3, 'soldout'],
      [0, 3, 'frost'],
      [1, 1, 'frost'],
      [2, 1, 'frost'],
    ],
    steamSpreads: false,
    featured: ['yuzu', 'miso', 'menma'],
    startPots: [50, 50, 45],
    speaker: 'chef',
    quote: 'Pop two or three bowls at once for an expanded 5x6 Grand Broth Link!',
  },
  {
    id: 6,
    shop: 'TOKYO RAMEN STREET',
    district: 'Grand Finale',
    blurb: 'All 3 pots boiling hot! Land the Grand Ramen Feast for Ariel & Arielle!',
    pulls: 16,
    goals: [
      { kind: 'symbol', symbol: 'tantan', target: 8 },
      { kind: 'symbol', symbol: 'miso', target: 8 },
      { kind: 'points', target: 4800 },
    ],
    obstacles: [
      [0, 0, 'frost'],
      [0, 4, 'frost'],
      [2, 0, 'soldout'],
      [2, 4, 'soldout'],
      [1, 2, 'steam'],
    ],
    steamSpreads: true,
    featured: ['tantan', 'miso', 'shoyu', 'yuzu'],
    startPots: [60, 55, 55],
    speaker: 'ariel',
    quote: 'Final stop on Ramen Street! Trigger Triple Broth Link and feast!',
  },
];
