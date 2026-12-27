/**
 * The 6 ramen-ya stops on Ariel & Arielle's Japan Shokkenki tour.
 * Every shop has ONE crystal-clear goal: serve Ariel's order and Arielle's order
 * before your yen-coin pulls run out.
 */
import type { CastId, RegularSymbol } from './config';

export type ObstacleKind = 'soldout' | 'frost' | 'steam';

export interface OrderTarget {
  who: 'ariel' | 'arielle';
  symbol: RegularSymbol;
  target: number;
}

export interface StageDef {
  id: number;
  shop: string;
  district: string;
  /** Short one-line shop twist shown in the live ticker. */
  blurb: string;
  /** Base number of yen-coin pulls before difficulty modifier. */
  pulls: number;
  /** Exactly 2 unmistakable cravings: Ariel's bowl/topping and Arielle's bowl/topping. */
  orders: readonly [OrderTarget, OrderTarget];
  /** Initial obstacles placed on the 5x3 vending glass as [row, col, kind]. */
  obstacles: readonly (readonly [number, number, ObstacleKind])[];
  /** If true, dry pulls (no win) fog 1 open button with kitchen steam. */
  steamSpreads: boolean;
  /** Featured symbols boosted in the reel strip so orders feel fair and snappy. */
  featured: readonly RegularSymbol[];
  /** Starting pot charges [red, blue, gold] so every shop feels lively immediately. */
  startPots: readonly [number, number, number];
  /** Who speaks on shop arrival. */
  speaker: CastId;
  /** Short arrival callout. */
  quote: string;
}

export const STAGES: readonly [StageDef, ...StageDef[]] = [
  {
    id: 1,
    shop: 'SHINJUKU ALLEY',
    district: 'Omoide Yokocho',
    blurb: 'Match 3+ to LOCK & FREE-RESPIN!',
    pulls: 12,
    orders: [
      { who: 'ariel', symbol: 'shoyu', target: 4 },
      { who: 'arielle', symbol: 'egg', target: 4 },
    ],
    obstacles: [],
    steamSpreads: false,
    featured: ['shoyu', 'egg', 'nori'],
    startPots: [40, 30, 30],
    speaker: 'arielle',
    quote: 'Serve my Ajitama Eggs & Ariel’s Shoyu!',
  },
  {
    id: 2,
    shop: 'IKEBUKURO RUSH',
    district: 'Ramen Row',
    blurb: 'SOLD OUT shutters crack on nearby locks!',
    pulls: 13,
    orders: [
      { who: 'ariel', symbol: 'miso', target: 5 },
      { who: 'arielle', symbol: 'gyoza', target: 4 },
    ],
    obstacles: [
      [0, 1, 'soldout'],
      [0, 3, 'soldout'],
      [2, 1, 'soldout'],
      [2, 3, 'soldout'],
    ],
    steamSpreads: false,
    featured: ['miso', 'gyoza', 'menma'],
    startPots: [45, 35, 30],
    speaker: 'ariel',
    quote: 'Crack those SOLD OUT flaps for Miso Corn!',
  },
  {
    id: 3,
    shop: 'SAPPORO WINTER STALL',
    district: 'Susukino Alley',
    blurb: 'Crack frosty buttons to heat up Tama-chan!',
    pulls: 13,
    orders: [
      { who: 'ariel', symbol: 'yuzu', target: 5 },
      { who: 'arielle', symbol: 'nori', target: 5 },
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
    startPots: [55, 35, 35],
    speaker: 'tama',
    quote: 'Nyaa! Crack frost to fire Golden Dashi Orbs!',
  },
  {
    id: 4,
    shop: 'SHIBUYA MIDNIGHT',
    district: 'Center Gai',
    blurb: 'Dry pulls fog buttons with steam!',
    pulls: 14,
    orders: [
      { who: 'ariel', symbol: 'tantan', target: 6 },
      { who: 'arielle', symbol: 'gyoza', target: 5 },
    ],
    obstacles: [
      [1, 0, 'steam'],
      [1, 4, 'steam'],
    ],
    steamSpreads: true,
    featured: ['tantan', 'gyoza', 'egg'],
    startPots: [40, 60, 40],
    speaker: 'arielle',
    quote: 'Spicy Tantan & Gyoza — clear the steam!',
  },
  {
    id: 5,
    shop: 'ASAKUSA LANTERN BAR',
    district: 'Nakamise Street',
    blurb: 'Pop 2+ bowls for expanded 5x6 BROTH LINK!',
    pulls: 14,
    orders: [
      { who: 'ariel', symbol: 'yuzu', target: 6 },
      { who: 'arielle', symbol: 'menma', target: 6 },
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
    featured: ['yuzu', 'menma', 'miso'],
    startPots: [55, 55, 50],
    speaker: 'chef',
    quote: 'Pop 2 or 3 pots at once for Mega Broth Link!',
  },
  {
    id: 6,
    shop: 'TOKYO RAMEN STREET',
    district: 'Grand Finale',
    blurb: 'All 3 pots boiling hot — Grand Ramen Feast!',
    pulls: 15,
    orders: [
      { who: 'ariel', symbol: 'tantan', target: 7 },
      { who: 'arielle', symbol: 'miso', target: 7 },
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
    startPots: [65, 60, 60],
    speaker: 'ariel',
    quote: 'Final shop! Serve our feast & hit Grand Link!',
  },
];
