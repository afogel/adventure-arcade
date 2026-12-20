/**
 * Bando Shoten (Tokushima) workshop orders & difficulty tiers for Aizomatch!.
 * Includes both real keepsake cloths made by Ariel & Arielle during their visit.
 */
import type { Level } from '../engine/arcade';
import type { Recipe } from './rules';

export interface LevelDef extends Level {
  readonly index: number;
  readonly swatches: number;
  readonly lives: number;
  readonly showChecks: boolean;
  readonly sub: string;
}

export interface OrderDef {
  readonly id: string;
  readonly name: string;
  readonly recipe: Recipe;
  readonly senseiIntro: string;
  readonly keepsake?: 'ariel' | 'arielle';
}

export const LEVELS: readonly LevelDef[] = [
  {
    index: 0,
    n: 'APPRENTICE',
    m: 1,
    swatches: 4,
    lives: 3,
    showChecks: true,
    sub: '4 swatches',
  },
  {
    index: 1,
    n: 'ARTISAN',
    m: 1.5,
    swatches: 2,
    lives: 3,
    showChecks: true,
    sub: '2 swatches',
  },
  {
    index: 2,
    n: 'AWA MASTER',
    m: 2,
    swatches: 1,
    lives: 3,
    showChecks: false,
    sub: '1 swatch',
  },
];

export const ORDERS: readonly (readonly OrderDef[])[] = [
  // Level 0: APPRENTICE (6 orders)
  [
    {
      id: 'app-1',
      name: 'FIRST MOON',
      recipe: { fold: 'flat', tools: ['tube'], dip: 'indigo' },
      senseiIntro: 'Crisp white moons mean plastic film tubes.',
    },
    {
      id: 'app-2',
      name: 'BANDO SASH',
      recipe: { fold: 'pleat', tools: ['ribbon'], dip: 'sky' },
      senseiIntro: 'Wide crisp bars come from ribbon on pleats.',
    },
    {
      id: 'app-3',
      name: 'KUMO RING',
      recipe: { fold: 'flat', tools: ['band'], dip: 'indigo' },
      senseiIntro: 'Rubber bands pinch spiky hollow starbursts!',
    },
    {
      id: 'app-4',
      name: "ARIELLE'S STORM",
      recipe: { fold: 'diagonal', tools: ['string'], dip: 'ombre' },
      senseiIntro: "Arielle's keepsake: string rolled diagonally!",
      keepsake: 'arielle',
    },
    {
      id: 'app-5',
      name: 'MOON & SASH',
      recipe: { fold: 'flat', tools: ['tube', 'ribbon'], dip: 'indigo' },
      senseiIntro: 'Combine two bindings on one flat tenugui.',
    },
    {
      id: 'app-6',
      name: "ARIEL'S TENUGUI",
      recipe: { fold: 'pleat', tools: ['tube', 'ribbon'], dip: 'indigo' },
      senseiIntro: "Ariel's cloth: pleated bars plus tube moons!",
      keepsake: 'ariel',
    },
  ],
  // Level 1: ARTISAN (7 orders)
  [
    {
      id: 'art-1',
      name: 'SKY PLEATS',
      recipe: { fold: 'pleat', tools: ['string'], dip: 'sky' },
      senseiIntro: 'Listen to the grain — dappled sky chevrons.',
    },
    {
      id: 'art-2',
      name: 'BIAS SASH',
      recipe: { fold: 'diagonal', tools: ['ribbon', 'tube'], dip: 'indigo' },
      senseiIntro: 'Watch the angle of those sweeping bands!',
    },
    {
      id: 'art-3',
      name: 'STARBURST SKY',
      recipe: { fold: 'flat', tools: ['band', 'tube'], dip: 'sky' },
      senseiIntro: 'Spot the difference: hollow rings vs moons.',
    },
    {
      id: 'art-4',
      name: "ARIELLE'S STORM",
      recipe: { fold: 'diagonal', tools: ['string'], dip: 'ombre' },
      senseiIntro: 'Arashi rain fade — just like Arielle dyed!',
      keepsake: 'arielle',
    },
    {
      id: 'art-5',
      name: 'DIAMOND RAIN',
      recipe: { fold: 'pleat', tools: ['band', 'string'], dip: 'ombre' },
      senseiIntro: 'Pinched diamonds floating over soft fade.',
    },
    {
      id: 'art-6',
      name: "ARIEL'S TENUGUI",
      recipe: { fold: 'pleat', tools: ['tube', 'ribbon'], dip: 'indigo' },
      senseiIntro: "Rebuild Ariel's exact Bando Shoten cloth!",
      keepsake: 'ariel',
    },
    {
      id: 'art-7',
      name: 'BANDO GRAND',
      recipe: { fold: 'pleat', tools: ['tube', 'ribbon', 'string'], dip: 'indigo' },
      senseiIntro: 'Three tools at once! Check with a swatch.',
    },
  ],
  // Level 2: AWA MASTER (8 orders)
  [
    {
      id: 'mst-1',
      name: 'MISTY MOONS',
      recipe: { fold: 'diagonal', tools: ['tube', 'string'], dip: 'ombre' },
      senseiIntro: 'One swatch only. Trust your indigo eyes.',
    },
    {
      id: 'mst-2',
      name: 'LOOM LATTICE',
      recipe: { fold: 'pleat', tools: ['band', 'ribbon'], dip: 'sky' },
      senseiIntro: 'Crisp bars crossing hollow diamond eyes.',
    },
    {
      id: 'mst-3',
      name: 'STORM SASH',
      recipe: { fold: 'diagonal', tools: ['ribbon', 'string'], dip: 'indigo' },
      senseiIntro: 'Diagonal rain parted by deep white sashes.',
    },
    {
      id: 'mst-4',
      name: 'TWILIGHT RINGS',
      recipe: { fold: 'flat', tools: ['band', 'ribbon'], dip: 'ombre' },
      senseiIntro: 'Starburst kumo tucked between wide bands.',
    },
    {
      id: 'mst-5',
      name: "ARIELLE'S STORM",
      recipe: { fold: 'diagonal', tools: ['string'], dip: 'ombre' },
      senseiIntro: "Master's check on Arielle's storm cloth.",
      keepsake: 'arielle',
    },
    {
      id: 'mst-6',
      name: 'TOKUSHIMA STAR',
      recipe: { fold: 'diagonal', tools: ['tube', 'band', 'ribbon'], dip: 'indigo' },
      senseiIntro: 'Three bold resists locked on a bias roll!',
    },
    {
      id: 'mst-7',
      name: "ARIEL'S TENUGUI",
      recipe: { fold: 'pleat', tools: ['tube', 'ribbon'], dip: 'indigo' },
      senseiIntro: "No room for error on Ariel's keepsake!",
      keepsake: 'ariel',
    },
    {
      id: 'mst-8',
      name: 'AWA MASTERPIECE',
      recipe: { fold: 'pleat', tools: ['tube', 'band', 'string'], dip: 'ombre' },
      senseiIntro: 'Final exam! Make Bando Shoten proud.',
    },
  ],
];
