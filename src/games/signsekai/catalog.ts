// signsekai: immutable game tables — difficulty levels, 3D signs, Osaka foods, deals, prices & night scripts.
// Kept free of DOM / i18n imports so Node tests run standalone; UI translates strings via t(...).

import type { Level } from '../engine/arcade';

export const TOTAL_NIGHTS = 8;
export const NIGHT_DURATION = 20;

export const BASE_TASTE = 1;
export const BASE_COGS = 220;
export const BASE_CAPACITY = 3;
export const BASE_SERVE_TIME = 1.55;
export const BASE_STALL_ATTN = 4;
export const WALK_BY_WEIGHT = 30;
export const COMBO_WINDOW = 4.6;
export const FEVER_FULL = 100;
export const FEVER_DURATION = 7.0;

export interface GameLevel extends Level {
  startCash: number;
  baseRent: number;
  rentStep: number;
  rivalScale: number;
  patienceMult: number;
}

export const LEVELS: readonly [GameLevel, GameLevel, GameLevel] = [
  {
    n: 'ALLEY',
    m: 1,
    startCash: 2200,
    baseRent: 550,
    rentStep: 200,
    rivalScale: 0.78,
    patienceMult: 1.2,
  },
  {
    n: 'SHINSEKAI',
    m: 1.5,
    startCash: 1900,
    baseRent: 720,
    rentStep: 260,
    rivalScale: 1.0,
    patienceMult: 1.0,
  },
  {
    n: 'DOTONBORI',
    m: 2,
    startCash: 1650,
    baseRent: 900,
    rentStep: 320,
    rivalScale: 1.22,
    patienceMult: 0.88,
  },
];

export const SIGN_IDS = [
  'lanterns',
  'tako_king',
  'kanji_board',
  'billiken',
  'octopus',
  'nebuta',
] as const;

export type SignId = (typeof SIGN_IDS)[number];

export interface SignDef {
  id: SignId;
  name: string;
  short: string;
  tag: string;
  cost: number;
  upgradeCost: number;
  masterCost: number;
  attnLv1: number;
  attnLv2: number;
  attnLv3: number;
  upkeepLv1: number;
  upkeepLv2: number;
  upkeepLv3: number;
  touristBonus: number;
  localBonus: number;
  hypeBonus: number;
  adResist: number;
  spriteCol: number;
}

// Sprite column order matches 711-signsekai-signs.jpg -> build_signsekai.py:
// 0 lanterns, 1 tako_king, 2 octopus, 3 nebuta, 4 billiken, 5 kanji_board, 6 rival_daruma, 7 rival_showa
export const SIGNS: Readonly<Record<SignId, SignDef>> = {
  lanterns: {
    id: 'lanterns',
    name: 'CHOCHIN LANTERNS',
    short: 'LANTERNS',
    tag: 'Warm curb glow',
    cost: 600,
    upgradeCost: 950,
    masterCost: 2400,
    attnLv1: 18,
    attnLv2: 28,
    attnLv3: 42,
    upkeepLv1: 60,
    upkeepLv2: 110,
    upkeepLv3: 170,
    touristBonus: 0.12,
    localBonus: 0.1,
    hypeBonus: 0,
    adResist: 0,
    spriteCol: 0,
  },
  tako_king: {
    id: 'tako_king',
    name: 'TAKO KING CROWN',
    short: 'TAKO KING',
    tag: 'Glowing neon sign',
    cost: 1500,
    upgradeCost: 2200,
    masterCost: 4200,
    attnLv1: 30,
    attnLv2: 46,
    attnLv3: 68,
    upkeepLv1: 140,
    upkeepLv2: 240,
    upkeepLv3: 360,
    touristBonus: 0.22,
    localBonus: 0.08,
    hypeBonus: 0,
    adResist: 0,
    spriteCol: 1,
  },
  kanji_board: {
    id: 'kanji_board',
    name: 'KANJI BILLBOARD',
    short: 'BILLBOARD',
    tag: 'Draws Osaka locals',
    cost: 2800,
    upgradeCost: 3600,
    masterCost: 5800,
    attnLv1: 38,
    attnLv2: 58,
    attnLv3: 84,
    upkeepLv1: 220,
    upkeepLv2: 360,
    upkeepLv3: 520,
    touristBonus: 0.12,
    localBonus: 0.35,
    hypeBonus: 0,
    adResist: 0,
    spriteCol: 5,
  },
  billiken: {
    id: 'billiken',
    name: 'GOLDEN BILLIKEN',
    short: 'BILLIKEN',
    tag: '+35% tips & foot rub',
    cost: 3800,
    upgradeCost: 4600,
    masterCost: 7200,
    attnLv1: 28,
    attnLv2: 44,
    attnLv3: 64,
    upkeepLv1: 150,
    upkeepLv2: 260,
    upkeepLv3: 390,
    touristBonus: 0.2,
    localBonus: 0.15,
    hypeBonus: 0.35,
    adResist: 0,
    spriteCol: 4,
  },
  octopus: {
    id: 'octopus',
    name: 'GIANT 3D OCTOPUS',
    short: '3D OCTOPUS',
    tag: 'Huge tourist magnet',
    cost: 6500,
    upgradeCost: 8500,
    masterCost: 12500,
    attnLv1: 62,
    attnLv2: 95,
    attnLv3: 135,
    upkeepLv1: 420,
    upkeepLv2: 680,
    upkeepLv3: 980,
    touristBonus: 0.45,
    localBonus: 0.12,
    hypeBonus: 0.1,
    adResist: 0,
    spriteCol: 2,
  },
  nebuta: {
    id: 'nebuta',
    name: 'NEBUTA FLOAT SIGN',
    short: 'NEBUTA',
    tag: '40% ad shield + icon',
    cost: 11000,
    upgradeCost: 14000,
    masterCost: 20000,
    attnLv1: 105,
    attnLv2: 160,
    attnLv3: 225,
    upkeepLv1: 750,
    upkeepLv2: 1200,
    upkeepLv3: 1650,
    touristBonus: 0.55,
    localBonus: 0.35,
    hypeBonus: 0.2,
    adResist: 0.4,
    spriteCol: 3,
  },
};

export const FOOD_IDS = [
  'fresh_tako',
  'kushikatsu',
  'griddle_pro',
  'okonomiyaki',
  'flame_wings',
  'master_sauce',
] as const;

export type FoodId = (typeof FOOD_IDS)[number];

export interface FoodDef {
  id: FoodId;
  name: string;
  short: string;
  tag: string;
  cost: number;
  taste: number;
  cogs: number;
  valueBonus: number;
  speedMult: number;
  capacity: number;
  localPullBonus: number;
  vipBonus: number;
  spriteCol: number;
}

// FOOD_IMG columns: 0 takoyaki, 1 kushikatsu, 2 okonomiyaki, 3 yakitori, 4 combo, 5 yakisoba
export const FOODS: Readonly<Record<FoodId, FoodDef>> = {
  fresh_tako: {
    id: 'fresh_tako',
    name: 'FRESH TAKO BATTER',
    short: 'FRESH TAKO',
    tag: 'Taste +1★, Value +¥100',
    cost: 550,
    taste: 1,
    cogs: 40,
    valueBonus: 100,
    speedMult: 1,
    capacity: 0,
    localPullBonus: 0.05,
    vipBonus: 0,
    spriteCol: 0,
  },
  kushikatsu: {
    id: 'kushikatsu',
    name: 'CRISPY KUSHIKATSU',
    short: 'KUSHIKATSU',
    tag: 'Taste +1★, Value +¥140',
    cost: 1400,
    taste: 1,
    cogs: 55,
    valueBonus: 140,
    speedMult: 1,
    capacity: 0,
    localPullBonus: 0.1,
    vipBonus: 0.05,
    spriteCol: 1,
  },
  griddle_pro: {
    id: 'griddle_pro',
    name: 'TURBO GRIDDLE',
    short: 'GRIDDLE',
    tag: 'Serve 45% faster, +3 cap',
    cost: 2400,
    taste: 0,
    cogs: 10,
    valueBonus: 0,
    speedMult: 1.45,
    capacity: 3,
    localPullBonus: 0.05,
    vipBonus: 0,
    spriteCol: 5,
  },
  okonomiyaki: {
    id: 'okonomiyaki',
    name: 'SIZZLING OKONOMI',
    short: 'OKONOMIYAKI',
    tag: 'Taste +1★, Local pull',
    cost: 4200,
    taste: 1,
    cogs: 70,
    valueBonus: 170,
    speedMult: 1,
    capacity: 0,
    localPullBonus: 0.28,
    vipBonus: 0.1,
    spriteCol: 2,
  },
  flame_wings: {
    id: 'flame_wings',
    name: 'FLAME YAKITORI',
    short: 'YAKITORI',
    tag: 'Taste +1★, VIP magnet',
    cost: 6400,
    taste: 1,
    cogs: 80,
    valueBonus: 180,
    speedMult: 1,
    capacity: 0,
    localPullBonus: 0.1,
    vipBonus: 0.35,
    spriteCol: 3,
  },
  master_sauce: {
    id: 'master_sauce',
    name: 'SECRET GOLD SAUCE',
    short: 'GOLD SAUCE',
    tag: 'No trap & 2x VIP rush',
    cost: 9800,
    taste: 1,
    cogs: 35,
    valueBonus: 220,
    speedMult: 1,
    capacity: 0,
    localPullBonus: 0.15,
    vipBonus: 0.25,
    spriteCol: 4,
  },
};

export const DEAL_IDS = [
  'samples',
  'happy_hour',
  'drink_combo',
  'lucky_stamp',
  'counter_ad',
] as const;

export const PROMO_DEAL_IDS = ['samples', 'happy_hour', 'lucky_stamp'] as const;
export type PromoDealId = (typeof PROMO_DEAL_IDS)[number];
export const COUNTER_AD_COOLDOWN = 6;

export function stampCostFor(cashCost: number): number {
  if (cashCost <= 2500) return 1;
  if (cashCost <= 7500) return 2;
  return 3;
}

export type DealId = (typeof DEAL_IDS)[number];

export interface DealDef {
  id: DealId;
  name: string;
  short: string;
  tag: string;
  cost: number;
  duration: number;
  permanent: boolean;
}

export const DEALS: Readonly<Record<DealId, DealDef>> = {
  samples: {
    id: 'samples',
    name: 'FREE SAMPLES',
    short: 'SAMPLES',
    tag: 'Taste boosts street pull',
    cost: 350,
    duration: 10,
    permanent: false,
  },
  happy_hour: {
    id: 'happy_hour',
    name: 'HAPPY HOUR -30%',
    short: 'HAPPY HOUR',
    tag: '30% off & hype boost',
    cost: 280,
    duration: 12,
    permanent: false,
  },
  drink_combo: {
    id: 'drink_combo',
    name: 'BEER + TAKO COMBO',
    short: 'BEER COMBO',
    tag: '+¥240 spend per plate',
    cost: 1800,
    duration: 0,
    permanent: true,
  },
  lucky_stamp: {
    id: 'lucky_stamp',
    name: 'LUCKY RAFFLE',
    short: 'RAFFLE',
    tag: '1.7x tourists + tips',
    cost: 650,
    duration: 14,
    permanent: false,
  },
  counter_ad: {
    id: 'counter_ad',
    name: 'COUNTER BLITZ',
    short: 'COUNTER AD',
    tag: 'Stop rival ads & rally',
    cost: 600,
    duration: 12,
    permanent: false,
  },
};

export const PRICE_TIERS = [450, 650, 850, 1050, 1300] as const;
export const DEFAULT_PRICE_INDEX = 1; // ¥650

export type NightGoalKind = 'serve' | 'share' | 'combo' | 'vip';

export interface NightScript {
  night: number;
  title: string;
  hint: string;
  spawnRate: number;
  touristShare: number;
  vipChance: number;
  leftOpen: boolean;
  leftLevel: 0 | 1 | 2 | 3;
  leftBasePull: number;
  leftAdInterval: number;
  rightOpen: boolean;
  rightLevel: 0 | 1 | 2 | 3;
  rightBasePull: number;
  rightAdInterval: number;
  goalKind: NightGoalKind;
  goalTarget: number;
  goalBonus: number;
}

export const NIGHT_SCRIPTS: readonly NightScript[] = [
  {
    night: 1,
    title: 'GRAND OPENING',
    hint: 'Calm street—build signs & taste early!',
    spawnRate: 0.74,
    touristShare: 0.45,
    vipChance: 0,
    leftOpen: false,
    leftLevel: 0,
    leftBasePull: 0,
    leftAdInterval: 0,
    rightOpen: false,
    rightLevel: 0,
    rightBasePull: 0,
    rightAdInterval: 0,
    goalKind: 'serve',
    goalTarget: 6,
    goalBonus: 350,
  },
  {
    night: 2,
    title: 'DARUMA MOVES IN',
    hint: 'Daruma Katsu opens on the left plot!',
    spawnRate: 0.84,
    touristShare: 0.48,
    vipChance: 0.04,
    leftOpen: true,
    leftLevel: 1,
    leftBasePull: 24,
    leftAdInterval: 0,
    rightOpen: false,
    rightLevel: 0,
    rightBasePull: 0,
    rightAdInterval: 0,
    goalKind: 'share',
    goalTarget: 50,
    goalBonus: 450,
  },
  {
    night: 3,
    title: 'FLYER TOUT WAR',
    hint: 'Daruma hires a megaphone tout to steal guests!',
    spawnRate: 0.9,
    touristShare: 0.5,
    vipChance: 0.06,
    leftOpen: true,
    leftLevel: 1,
    leftBasePull: 28,
    leftAdInterval: 11,
    rightOpen: false,
    rightLevel: 0,
    rightBasePull: 0,
    rightAdInterval: 0,
    goalKind: 'combo',
    goalTarget: 4,
    goalBonus: 550,
  },
  {
    night: 4,
    title: 'SHOWA NEON OPENS',
    hint: 'Showa Yakiniku opens right; Daruma upgrades!',
    spawnRate: 1.0,
    touristShare: 0.52,
    vipChance: 0.08,
    leftOpen: true,
    leftLevel: 2,
    leftBasePull: 44,
    leftAdInterval: 10,
    rightOpen: true,
    rightLevel: 1,
    rightBasePull: 28,
    rightAdInterval: 0,
    goalKind: 'serve',
    goalTarget: 10,
    goalBonus: 700,
  },
  {
    night: 5,
    title: 'INFLUENCER WAVE',
    hint: 'VIP bloggers hit Shinsekai—earn Viral Rush!',
    spawnRate: 1.08,
    touristShare: 0.56,
    vipChance: 0.16,
    leftOpen: true,
    leftLevel: 2,
    leftBasePull: 50,
    leftAdInterval: 10,
    rightOpen: true,
    rightLevel: 1,
    rightBasePull: 34,
    rightAdInterval: 11,
    goalKind: 'vip',
    goalTarget: 2,
    goalBonus: 900,
  },
  {
    night: 6,
    title: 'NEON ARMS RACE',
    hint: 'Both rivals go huge—upgrade signs & griddle!',
    spawnRate: 1.18,
    touristShare: 0.58,
    vipChance: 0.12,
    leftOpen: true,
    leftLevel: 3,
    leftBasePull: 68,
    leftAdInterval: 9.5,
    rightOpen: true,
    rightLevel: 2,
    rightBasePull: 52,
    rightAdInterval: 10,
    goalKind: 'combo',
    goalTarget: 6,
    goalBonus: 1100,
  },
  {
    night: 7,
    title: 'RIVAL PRICE BLITZ',
    hint: 'Coordinated rival ads! Keep Counter Blitz ready!',
    spawnRate: 1.26,
    touristShare: 0.6,
    vipChance: 0.14,
    leftOpen: true,
    leftLevel: 3,
    leftBasePull: 76,
    leftAdInterval: 7.5,
    rightOpen: true,
    rightLevel: 3,
    rightBasePull: 76,
    rightAdInterval: 8.0,
    goalKind: 'share',
    goalTarget: 55,
    goalBonus: 1300,
  },
  {
    night: 8,
    title: 'SHINSEKAI FESTIVAL',
    hint: 'Massive festival crowd! Claim the crown!',
    spawnRate: 1.52,
    touristShare: 0.68,
    vipChance: 0.18,
    leftOpen: true,
    leftLevel: 3,
    leftBasePull: 88,
    leftAdInterval: 7.5,
    rightOpen: true,
    rightLevel: 3,
    rightBasePull: 84,
    rightAdInterval: 7.5,
    goalKind: 'serve',
    goalTarget: 14,
    goalBonus: 1800,
  },
];

export function nightScript(night: number): NightScript {
  const index = Math.max(0, Math.min(NIGHT_SCRIPTS.length - 1, night - 1));
  const script = NIGHT_SCRIPTS[index];
  if (script === undefined) {
    throw new Error(`Signsekai: missing night script ${String(night)}`);
  }
  return script;
}
