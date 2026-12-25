// hanoitori: layout numbers, scoring, chain callouts, ranks, and night-alley palettes.
import type { Stage } from './stages';
import { t } from './i18n';

export const WIDTH = 320,
  HEIGHT = 480,
  SCALE = 2,
  MAX_SCORE = 200_000;

export const SKEWER_X0 = 42, // center x of skewer 0
  SKEWER_STEP = 59, // horizontal spacing between the 5 skewers
  GRILL_BOTTOM = 354, // bottom of tier 0 (resting just above the glowing binchotan)
  SLOT_H = 38, // vertical spacing per tier (6 tiers => y 354 up to 126)
  STRIP_Y = 30, // stage strip: name, goals, moves
  METER_Y = 386; // KANPAI! ember-rush bar

export const KANPAI_FULL = 40,
  KANPAI_GIFTS = 2;

export const POINTS = {
  cut: 15,
  hanoi: 240,
  triple: 120,
  ash: 40,
  blocker: 60,
  special: 90,
  combo: 260,
  vip: 350,
  stage: 1000,
  spare: 140,
  batch: 1000,
} as const;

export const SPARE_TRAYS = 2;
export const CHAIN_GIFT = 3;
export const CHAIN_GOLD = 5;
export const BIG_MOVE = 10;
export const BURST_TIME = 0.28;
export const HINT_AFTER = 6;

export const CHAIN_NAMES = [
  t('SIZZLE!'),
  t('SEAR!'),
  t('BLAZE!'),
  t('INFERNO!'),
  t('HANOITORI!'),
] as const;

export const RANKS = [
  t('COAL CARRIER'),
  t('SKEWER PREP'),
  t('TARE BRUSHER'),
  t('FAN WAVING'),
  t('GRILL HAND'),
  t('ALLEY FAVORITE'),
  t('OMOIDE STAR'),
  t('YAKITORI MASTER'),
] as const;

export const MOODS: Readonly<
  Record<Stage['mood'], { glow: string; smoke: string; accent: string }>
> = {
  DUSK: { glow: '#ff6e2e', smoke: '#f5d2a4', accent: '#ffd257' },
  RUSH: { glow: '#ff421c', smoke: '#ffb578', accent: '#ff7a45' },
  MIDNIGHT: { glow: '#ff8a2b', smoke: '#d9c8ff', accent: '#ffe07d' },
};
