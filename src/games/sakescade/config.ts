// sakescade: the numbers and names the table plays by: the size of the screen and where things
// sit on it, what things score, what chains and ranks are called, and each season's colours.
import { ROWS } from './rules';
import { TILE } from './art';
import { t } from './i18n';
import type { Stage } from './stages';

export const WIDTH = 320,
  HEIGHT = 480,
  SCALE = 2,
  MAX_SCORE = 200000;
export const BOARD_X = 16, // the rack's top-left cell
  BOARD_Y = 86,
  STRIP_Y = 32, // the stage strip: name, goals, moves
  METER_Y = BOARD_Y + ROWS * TILE + 8; // the KANPAI! cup's bar
export const KANPAI_FULL = 40, // points of chain and special to fill the cup
  KANPAI_GIFTS = 3;
export const POINTS = { tile: 5, block: 20, husk: 15, special: 50, barrel: 300, stage: 1000, spare: 150, batch: 1000 }; // prettier-ignore
export const SPARE_BATCHES = 2; // stages that may be spoiled and brewed again
/** What a chain is called as it grows: the second match of a move, the third, and so on. */
export const CHAIN_NAMES = [
  t('SPLASH!'),
  t('BIG POUR!'),
  t('OVERFLOW!'),
  t('FLOOD!'),
  t('SAKESCADE!'),
] as const;
export const CHAIN_GIFT = 3, // a chain this long drops a bonus special on the rack, and every one after
  CHAIN_MALLET = 5, // and at this length, the bonus is a mallet
  BIG_MOVE = 14; // barrels burst in one move to earn the count-up bonus
export const BURST_TIME = 0.26,
  HINT_AFTER = 6;
export const RANKS = [
  t('BUCKET CARRIER'),
  t('RICE WASHER'),
  t('KOJI SITTER'),
  t('YEAST WRANGLER'),
  t('MASH STIRRER'),
  t('CELLAR HAND'),
  t('ROAD TO TOKYO'),
  t('MASTER BREWER'),
] as const;
export const SEASONS: Readonly<
  Record<Stage['season'], { sky: string; low: string; fleck: string }>
> = {
  AUTUMN: { sky: '#2a1a24', low: '#3a2220', fleck: '#e8742a' },
  WINTER: { sky: '#141c34', low: '#1c2a48', fleck: '#e8f0ff' },
  SPRING: { sky: '#1c2238', low: '#2a2a44', fleck: '#ffb7d0' },
};
