// chiongong: the numbers the night plays by: the size of the screen, the three levels, what
// things score, where things sit in the scene and the hall, and how long a pull takes.
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t as tr } from './i18n';
import type { LevelSpec } from './rules';

export const W = 160,
  H = 240,
  SCALE = 4,
  MAX_SCORE = 200000;
export const TRIES = 3;

export interface Level extends ArcadeLevel, LevelSpec {
  /** How many times the abbot whispers a secret after a failed try. */
  whispers: number;
  /** How many secrets are already in the notes when the night starts. */
  head: number;
}

// difficulty levels: more monks to choose from, fewer helpful ones, more troublesome ones, and a bell fewer crews can ring
export const LEVELS: readonly [Level, Level, Level] = [
  {
    n: tr('NOVICE'),
    m: 1,
    roster: 8,
    travellers: 0,
    share: 0.05,
    whispers: 2,
    head: 1,
    traits: {
      mighty: 1,
      chanter: 1,
      buddies: 1,
      feeble: 2,
      sleepy: 1,
      badback: 1,
      feud: 1,
      sneezy: 1,
    },
  },
  {
    n: tr('MONK'),
    m: 1.5,
    roster: 12,
    travellers: 2,
    share: 0.06,
    whispers: 1,
    head: 0,
    traits: {
      mighty: 1,
      chanter: 1,
      anchor: 1,
      buddies: 1,
      feeble: 2,
      sleepy: 1,
      offbeat: 1,
      badback: 1,
      feud: 1,
      sneezy: 1,
      shy: 1,
      bossy: 1,
    },
  },
  {
    n: tr('ABBOT'),
    m: 2,
    roster: 20,
    travellers: 2,
    share: 0.008,
    whispers: 0,
    head: 0,
    traits: {
      mighty: 2,
      chanter: 1,
      anchor: 1,
      buddies: 1,
      feeble: 3,
      sleepy: 3,
      offbeat: 2,
      badback: 2,
      feud: 2,
      sneezy: 2,
      shy: 1,
      bossy: 1,
    },
  },
];

// points
export const RANG_ON = [5000, 3000, 1800],
  PER_OVERSHOOT = 4000, // for each whole bell's need of swing to spare (up to half of one)
  PER_SECRET = 100,
  PER_COMBO = 400, // for each combo in the pull that rang it
  PER_PERCENT = 10; // of the best swing, when the bell never rings

// the scene, in world pixels
export const SCENE_H = 84;
// where the bell hangs in the picture of the bell house, and where the log swings
export const BELL_X = 105,
  BELL_TOP = 44,
  BELL_W = 25,
  BELL_H = 30;
export const LOG_Y = 61,
  LOG_LEN = 44,
  LOG_REST = BELL_X - Math.ceil(BELL_W / 2) - 1; // where the log's striking end hangs at rest
export const ROOF_Y = 36; // the beam the log's ropes hang from
export const CREW_X0 = 5,
  CREW_DX = 11,
  CREW_FEET = 82;
// the hall: a 4 x 5 grid of monk cards
export const CARD_W = 40,
  CARD_H = 25,
  CARD_Y0 = 86;
// the pull, in seconds
export const HEAVE_END = 1.8,
  STRIKE_AT = 2.1,
  PULL_END = 3.6,
  ENDING_LEN = 5;
export const BONNO = 108;
