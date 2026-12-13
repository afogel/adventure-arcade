// golden-gaiden: the numbers and names the table plays by: the size of the screen, where the
// board and the bar sit on it, how long things take, the months' names, who brings each kind of
// trouble, and how big the sprites are drawn.
import { t } from './i18n';
import type { Who } from './rules';

export const WIDTH = 320,
  HEIGHT = 480,
  SCALE = 2,
  MAX_SCORE = 200000;
export const SQUARE = 42, // a board square, world px
  BOARD_X = 13, // the board's top-left corner
  BOARD_Y = 60,
  STEPS_Y = BOARD_Y + 7 * SQUARE + 4; // the ROLL / MOVE / DEAL / CLOSE strip under the board
export const BAR_LEFT = BOARD_X + SQUARE, // the bar, inside the ring
  BAR_TOP = BOARD_Y + SQUARE,
  BAR_RIGHT = BOARD_X + 6 * SQUARE,
  BAR_BOTTOM = BOARD_Y + 6 * SQUARE;
export const STEP_TIME = 0.17, // the pawn's hop from one square to the next
  ROLL_TIME = 0.75;
// Costs (rent, drift, a drama's price) are routine bookkeeping: soft amber, never alarm red.
// Red is kept for real danger: shortfalls, ORDER WILD, game over.
export const COST_COLOR = '#f0c27a';
export const MONTH_NAMES = [
  t('JAN'),
  t('FEB'),
  t('MAR'),
  t('APR'),
  t('MAY'),
  t('JUN'),
  t('JUL'),
  t('AUG'),
  t('SEP'),
  t('OCT'),
  t('NOV'),
  t('DEC'),
];

/** The short name of month `index` (0 = January). */
export function monthName(index: number): string {
  return MONTH_NAMES[index] ?? '';
}

/* Who brought each kind of trouble: frames of the cast atlas, drawn side by side. */
export const VISITORS: Readonly<Record<Who, readonly string[]>> = {
  salaryman: ['salaryman'],
  broke: ['broke'],
  students: ['studentA', 'studentB', 'studentC'],
  landlord: ['landlord'],
  neighbour: ['punk'],
  mama: ['mama'],
  tourist: ['tourist'],
  brawler: ['argueA', 'argueB'],
  suits: ['suitA', 'suitB'],
  singer: ['singer'],
  inspector: ['inspector'],
};
// Where things stand in the bar picture (the inner square of the board), in world px from its
// top-left corner: the back counter Hiro stands behind, and the two stools the guests sit on.
export const HIRO_AT = { x: 132, y: 128 },
  HIM_AT = { x: 32, y: 209 },
  HER_AT = { x: 86, y: 209 };
// Sprites are stored at the screen size they are drawn at (Hiro and the trouble-makers 2 world
// px per art pixel, the seated guests 1.5; see tools/build_golden_gaiden.py), so they are drawn
// one stored pixel per screen pixel: half a world px. Icons are stored at 2x.
export const SPRITE_SCALE = 1 / SCALE;
// Hiro's pawn on the board is his head at half the size he has in the bar: the top PAWN_HEAD
// stored rows of his idle frame.
export const PAWN_SCALE = SPRITE_SCALE / 2,
  PAWN_HEAD = 76;
