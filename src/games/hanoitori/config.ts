// hanoitori: layout geometry, cut catalog, thermal zones, difficulty modes, and scoring constants
// for the widescreen Omoide Yokocho yakitori counter orchestrator.
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t } from './i18n';

/** Widescreen 16:9 world coordinates (rendered at SCALE = 2 on a 1280x720 pixel-art canvas). */
export const WIDTH = 640,
  HEIGHT = 360,
  SCALE = 2,
  MAX_SCORE = 200_000;

/** Total shift duration in seconds (Dusk -> Dinner Rush -> Last Train). */
export const SHIFT_SECONDS = 150;

export type CutId = 'shishito' | 'hatsu' | 'momo' | 'tsukune' | 'tebasaki' | 'kawa';
export type GrillStyle = 'shio' | 'tare';
export type HeatZone = 'medium' | 'hot' | 'warm';

export interface CutDef {
  id: CutId;
  name: string;
  jp: string;
  /** Seconds to reach Golden Sear on Medium (1.0x) embers. */
  cookTime: number;
  /** Seconds after Golden before charring on Medium (1.0x) embers (before flip bonus). */
  burnTime: number;
  /** Seconds to caramelize after Tare dip on Medium (1.0x) embers. */
  glazeTime: number;
  /** Preferred seasoning on authentic yakitori menus. */
  preferred: GrillStyle;
  /** Base score when served Golden. */
  points: number;
  /** Accent color for badges, glow, and cooked-bar tinting. */
  accent: string;
  /** Short flavor/timing tag shown on the Marudori cutting board. */
  speedTag: string;
  /** Wave (1..3) when guests begin requesting this cut. */
  unlockWave: 1 | 2 | 3;
}

/** Six authentic whole-bird (marudori) yakitori cuts ordered fast -> slow. */
export const CUT_MAP: Readonly<Record<CutId, CutDef>> = {
  shishito: {
    id: 'shishito',
    name: 'SHISHITO',
    jp: 'ししとう',
    cookTime: 3.8,
    burnTime: 5.5,
    glazeTime: 2.0,
    preferred: 'shio',
    points: 140,
    accent: '#63d455',
    speedTag: '3.8s',
    unlockWave: 1,
  },
  hatsu: {
    id: 'hatsu',
    name: 'HATSU',
    jp: 'ハツ',
    cookTime: 5.2,
    burnTime: 6.2,
    glazeTime: 2.2,
    preferred: 'shio',
    points: 170,
    accent: '#e05a5a',
    speedTag: '5.2s',
    unlockWave: 1,
  },
  momo: {
    id: 'momo',
    name: 'MOMO',
    jp: 'もも',
    cookTime: 6.8,
    burnTime: 7.2,
    glazeTime: 2.4,
    preferred: 'shio',
    points: 200,
    accent: '#e89643',
    speedTag: '6.8s',
    unlockWave: 1,
  },
  tsukune: {
    id: 'tsukune',
    name: 'TSUKUNE',
    jp: 'つくね',
    cookTime: 8.2,
    burnTime: 7.5,
    glazeTime: 2.4,
    preferred: 'tare',
    points: 240,
    accent: '#d96634',
    speedTag: '8.2s',
    unlockWave: 1,
  },
  tebasaki: {
    id: 'tebasaki',
    name: 'TEBASAKI',
    jp: '手羽先',
    cookTime: 9.4,
    burnTime: 7.8,
    glazeTime: 2.6,
    preferred: 'shio',
    points: 260,
    accent: '#f0b84c',
    speedTag: '9.4s',
    unlockWave: 2,
  },
  kawa: {
    id: 'kawa',
    name: 'KAWA',
    jp: '皮',
    cookTime: 10.8,
    burnTime: 8.2,
    glazeTime: 2.6,
    preferred: 'tare',
    points: 300,
    accent: '#ffd257',
    speedTag: '10.8s',
    unlockWave: 2,
  },
};

export const CUTS: readonly CutDef[] = [
  CUT_MAP.shishito,
  CUT_MAP.hatsu,
  CUT_MAP.momo,
  CUT_MAP.tsukune,
  CUT_MAP.tebasaki,
  CUT_MAP.kawa,
];

export interface ZoneDef {
  id: HeatZone;
  label: string;
  rateLabel: string;
  /** Multiplier applied to cooking & glazing speed. */
  cookMult: number;
  /** Multiplier applied to burn speed (0 = never burns!). */
  burnMult: number;
  glow: string;
  border: string;
}

export const ZONES: Readonly<Record<HeatZone, ZoneDef>> = {
  medium: {
    id: 'medium',
    label: 'MEDIUM',
    rateLabel: '1.0x',
    cookMult: 1.0,
    burnMult: 1.0,
    glow: '#e85a24',
    border: '#ff9652',
  },
  hot: {
    id: 'hot',
    label: 'WHITE-HOT',
    rateLabel: '1.7x',
    cookMult: 1.75,
    burnMult: 1.65,
    glow: '#ff942e',
    border: '#ffe073',
  },
  warm: {
    id: 'warm',
    label: 'REST RAIL',
    rateLabel: 'HOLD',
    cookMult: 0.2,
    burnMult: 0,
    glow: '#7a8a9c',
    border: '#b8c8d8',
  },
};

/** 6 horizontal grill slots: 3 thermal columns x 2 rows. */
export interface SlotLayout {
  index: number;
  col: number;
  row: number;
  zone: HeatZone;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const GRILL_X = 164,
  GRILL_Y = 120,
  GRILL_W = 368,
  GRILL_H = 232;

const COL_ZONES: readonly HeatZone[] = ['medium', 'hot', 'warm'];
export const SLOTS: readonly SlotLayout[] = (() => {
  const out: SlotLayout[] = [];
  const colW = 116;
  const colGap = 6;
  const rowH = 92;
  const rowGap = 10;
  const startX = GRILL_X + 4;
  const startY = GRILL_Y + 34;
  let index = 0;
  for (let col = 0; col < 3; col++) {
    const zone = COL_ZONES[col] ?? 'medium';
    for (let row = 0; row < 2; row++) {
      out.push({
        index,
        col,
        row,
        zone,
        x: startX + col * (colW + colGap),
        y: startY + row * (rowH + rowGap),
        w: colW,
        h: rowH,
      });
      index++;
    }
  }
  return out;
})();

/** Panel geometry in 640x360 world coordinates. */
export const RECT = {
  counterTop: { x: 0, y: 0, w: WIDTH, h: 114 },
  arielSeat: { x: 8, y: 24, w: 204, h: 84 },
  centerBoard: { x: 218, y: 24, w: 204, h: 84 },
  arielleSeat: { x: 428, y: 24, w: 204, h: 84 },
  prepBoard: { x: 8, y: 120, w: 150, h: 232 },
  grill: { x: GRILL_X, y: GRILL_Y, w: GRILL_W, h: GRILL_H },
  tarePot: { x: 538, y: 120, w: 94, h: 112 },
  fanBtn: { x: 538, y: 238, w: 94, h: 114 },
} as const;

export interface Level extends ArcadeLevel {
  /** Number of skewers required in the stick cup to complete the omakase goal. */
  goalSticks: number;
  /** Multiplier on burn tolerance (> 1 = more forgiving). */
  burnGrace: number;
  /** Multiplier on guest patience (> 1 = calmer guests). */
  patienceScale: number;
  /** Multiplier on eating duration (lower = guests eat faster -> brisker rhythm). */
  eatScale: number;
  /** Share of Wave 2/3 orders requesting Tare glaze. */
  tareChance: number;
}

export const LEVELS: readonly [Level, Level, Level] = [
  {
    n: t('SHIO'),
    m: 1,
    goalSticks: 12,
    burnGrace: 1.35,
    patienceScale: 1.25,
    eatScale: 1.15,
    tareChance: 0.35,
  },
  {
    n: t('TARE'),
    m: 1.5,
    goalSticks: 16,
    burnGrace: 1.0,
    patienceScale: 1.0,
    eatScale: 1.0,
    tareChance: 0.5,
  },
  {
    n: t('BINCHOTAN'),
    m: 2,
    goalSticks: 20,
    burnGrace: 0.82,
    patienceScale: 0.85,
    eatScale: 0.88,
    tareChance: 0.62,
  },
];

export const POINTS = {
  flip: 50,
  cadenceBonus: 120,
  tareMatchBonus: 160,
  marudoriBonus: 1000,
  goalCompleteBonus: 1500,
  encoreStickBonus: 120,
} as const;

export const FAN_FULL = 100;
export const FAN_SURGE_DURATION = 4.0;
export const FAN_COOK_BOOST = 0.36;

export const RANKS = [
  t('CHARCOAL APPRENTICE'),
  t('SKEWER HAND'),
  t('SHIO GRILLER'),
  t('TARE GLAZER'),
  t('RHYTHM CHEF'),
  t('MARUDORI ARTISAN'),
  t('OMOIDE STAR'),
  t('BINCHOTAN MASTER'),
] as const;

export interface WaveDef {
  wave: 1 | 2 | 3;
  name: string;
  atElapsed: number;
  clockLabel: string;
}

export const WAVES: readonly [WaveDef, WaveDef, WaveDef] = [
  { wave: 1, name: t('DUSK OPENING'), atElapsed: 0, clockLabel: '18:00' },
  { wave: 2, name: t('DINNER RUSH'), atElapsed: 50, clockLabel: '20:00' },
  { wave: 3, name: t('LAST TRAIN'), atElapsed: 105, clockLabel: '22:30' },
];
