/**
 * 6 escalating Tokyo Ramen Shops for Shokkenki! (Ramen Machine-Builder).
 * Beat each shop's Yen Tab within its pull budget, then draft 1 of 3 permanent
 * machine upgrades to snowball your vending machine into a combo powerhouse!
 */
import type { CastId, RegularSymbol } from './config';

export type ObstacleKind = 'soldout' | 'frost' | 'steam';

export interface ObstaclePlacement {
  row: number;
  col: number;
  kind: ObstacleKind;
}

export interface StageDef {
  id: number;
  shop: string;
  /** Target Yen tab the player must reach in this shop before pulls run out! */
  tab: number;
  /** Pull budget for this shop (adjusted by difficulty + Kaedama upgrades). */
  pulls: number;
  /** Ariel & Arielle's Shop Special bowl/topping — worth +50% Bonus Yen in this shop! */
  special: RegularSymbol;
  /** Two glowing 2X HOT SLOTS on the 5x3 panel; matching through them doubles the hit! */
  hotSlots: readonly (readonly [number, number])[];
  /** Initial mechanical blockers placed on the 5x3 shokkenki panel. */
  obstacles: readonly ObstaclePlacement[];
  /** If true, dry pulls (no win) drift a puff of steam onto one open button. */
  steamSpreads: boolean;
  /** Cast portrait & opening tip shown in the Shop Tab bar. */
  speaker: CastId;
  quote: string;
}

export const STAGES: readonly [StageDef, ...StageDef[]] = [
  {
    id: 1,
    shop: 'SHINJUKU ALLEY',
    tab: 1200,
    pulls: 7,
    special: 'shoyu',
    hotSlots: [
      [1, 1],
      [1, 3],
    ],
    obstacles: [],
    steamSpreads: false,
    speaker: 'ariel',
    quote: 'HOLD Cols 1+2 to lock Shoyu (1.5X) through the HOT 2X slot!',
  },
  {
    id: 2,
    shop: 'IKEBUKURO RUSH',
    tab: 2400,
    pulls: 7,
    special: 'miso',
    hotSlots: [
      [1, 1],
      [1, 2],
    ],
    obstacles: [
      { row: 0, col: 1, kind: 'soldout' },
      { row: 2, col: 1, kind: 'soldout' },
      { row: 0, col: 3, kind: 'soldout' },
      { row: 2, col: 3, kind: 'soldout' },
    ],
    steamSpreads: false,
    speaker: 'arielle',
    quote: 'Crack SOLD OUT flaps! Miso pays 1.5X — aim for HOT 2X!',
  },
  {
    id: 3,
    shop: 'SAPPORO WINTER STALL',
    tab: 4200,
    pulls: 7,
    special: 'yuzu',
    hotSlots: [
      [0, 1],
      [2, 3],
    ],
    obstacles: [
      { row: 0, col: 2, kind: 'frost' },
      { row: 1, col: 2, kind: 'frost' },
      { row: 2, col: 2, kind: 'frost' },
      { row: 1, col: 4, kind: 'frost' },
    ],
    steamSpreads: false,
    speaker: 'tama',
    quote: 'Nyaa! Crack frost for Red Pot charge & Yuzu 1.5X!',
  },
  {
    id: 4,
    shop: 'SHIBUYA MIDNIGHT',
    tab: 6800,
    pulls: 7,
    special: 'tantan',
    hotSlots: [
      [1, 0],
      [1, 3],
    ],
    obstacles: [
      { row: 0, col: 1, kind: 'steam' },
      { row: 2, col: 3, kind: 'steam' },
    ],
    steamSpreads: true,
    speaker: 'arielle',
    quote: 'Dry pulls spread steam! Hold combos to keep chains alive!',
  },
  {
    id: 5,
    shop: 'ASAKUSA LANTERN BAR',
    tab: 10500,
    pulls: 8,
    special: 'gyoza',
    hotSlots: [
      [0, 2],
      [2, 2],
    ],
    obstacles: [
      { row: 0, col: 2, kind: 'soldout' },
      { row: 2, col: 2, kind: 'soldout' },
      { row: 1, col: 1, kind: 'frost' },
      { row: 1, col: 3, kind: 'frost' },
    ],
    steamSpreads: false,
    speaker: 'chef',
    quote: 'Crack Col 3 SOLD OUT to unlock BOTH HOT 2X slots!',
  },
  {
    id: 6,
    shop: 'TOKYO RAMEN STREET',
    tab: 16000,
    pulls: 8,
    special: 'egg',
    hotSlots: [
      [1, 1],
      [1, 4],
    ],
    obstacles: [
      { row: 0, col: 1, kind: 'soldout' },
      { row: 2, col: 3, kind: 'soldout' },
      { row: 1, col: 2, kind: 'frost' },
      { row: 0, col: 3, kind: 'steam' },
    ],
    steamSpreads: true,
    speaker: 'ariel',
    quote: 'Final goal ¥16,000! Unleash your full ramen machine!',
  },
];
