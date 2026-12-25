// hanoitori: the 7 stages of one smoky Omoide Yokocho evening with Ariel, Arielle & the Yakitori Master.
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t } from './i18n';

/** Cut sizes from smallest (top of a Hanoi skewer) to largest (base of a Hanoi skewer). */
export const SHISHITO = 1,
  NEGI = 2,
  TSUKUNE = 3,
  MOMO = 4;

export const CUT_NAMES = ['', t('SHISHITO'), t('NEGI'), t('TSUKUNE'), t('MOMO')] as const;

export type GoalSpec =
  | { type: 'hanoi'; need: number }
  | { type: 'cut'; size: 1 | 2 | 3 | 4; need: number }
  | { type: 'ash' }
  | { type: 'flare' }
  | { type: 'clamp' }
  | { type: 'specials'; need: number }
  | { type: 'vip'; need: number };

export interface Stage {
  name: string;
  mood: 'DUSK' | 'RUSH' | 'MIDNIGHT';
  /**
   * 5 skewers (columns 0..4), each described bottom-to-top (tier 0..5).
   * Tokens per slot:
   * - '1'..'4': cut size (1=shishito, 2=negi, 3=tsukune, 4=momo)
   * - 'c'/'C': wooden clamp (1 or 2 HP)
   * - 'f': grease flare (1 HP, spreads if ignored)
   * - 'v': VIP plate (indestructible, deliver to tier 0)
   * - 'T'/'F'/'Y'/'G': pre-placed special (tare/fan/yuzu/gold) on a cut
   */
  skewers: readonly [string, string, string, string, string];
  /** Optional ash layers (0/1/2) per skewer, bottom-to-top. */
  ash?: readonly [string, string, string, string, string];
  moves: number;
  goals: readonly GoalSpec[];
  story: string;
  goalText: string;
  tip: string;
  lost: string;
  /** Who speaks the stage intro banner. */
  speaker: 'ariel' | 'arielle' | 'couple' | 'chef';
}

export interface Level extends ArcadeLevel {
  /** Multiplies every stage's moves. */
  moves: number;
  /** Multiplies counted goals (hanoi, cut, specials). */
  goals: number;
}

export const LEVELS: readonly [Level, Level, Level] = [
  { n: t('SHIO'), m: 1, moves: 1.2, goals: 1 },
  { n: t('TARE'), m: 1.5, moves: 1, goals: 1.15 },
  { n: t('BINCHOTAN'), m: 2, moves: 0.9, goals: 1.25 },
];

export const STAGES: readonly [Stage, ...Stage[]] = [
  {
    name: t('FIRST SKEWERS'),
    mood: 'DUSK',
    skewers: ['432', '413', '221', '431', ''],
    moves: 18,
    goals: [
      { type: 'hanoi', need: 3 },
      { type: 'cut', size: MOMO, need: 8 },
    ],
    story: t(
      'Omoide Yokocho at dusk. Ariel and Arielle grab two warm cedar stools as the charcoal glows awake.',
    ),
    goalText: t('Stack 3 HANOI SKEWERS (4-3-2-1 bottom to top) and sear 8 MOMO.'),
    tip: t('Only smaller or equal cuts land on top. 4-3-2-1 makes a FAN; 3 alike makes TARE!'),
    lost: t('The first round cooled before the skewers lined up.'),
    speaker: 'couple',
  },
  {
    name: t('CHARCOAL ASH'),
    mood: 'DUSK',
    skewers: ['431', '422', '321', '432', '1'],
    ash: ['11', '21', '11', '21', '1'],
    moves: 18,
    goals: [{ type: 'ash' }, { type: 'hanoi', need: 2 }],
    story: t(
      'Old white ash clings to the lower skewers. Sear right over the ash slots to scrub them bright.',
    ),
    goalText: t('Scrub all CHARCOAL ASH and serve 2 HANOI SKEWERS.'),
    tip: t('Clear a triple or Hanoi skewer over ash, or sweep across with a TARE BRUSH.'),
    lost: t('Too much ash left on the grate for Arielle to approve.'),
    speaker: 'arielle',
  },
  {
    name: t('GREASE FLARE'),
    mood: 'RUSH',
    skewers: ['432', 'f21', '431', 'f32', '421'],
    moves: 17,
    goals: [{ type: 'flare' }],
    story: t(
      'Dinner rush! Dripping tare sparks wild flares on the grill. Put one out every turn or they spread!',
    ),
    goalText: t('Extinguish all GREASE FLARES. Clear beside them or blast with specials.'),
    tip: t('Any turn you extinguish zero flares, a new flare pops up!'),
    lost: t('Smoke filled the alley and the chef waved the towel!'),
    speaker: 'chef',
  },
  {
    name: t('TARE RUSH'),
    mood: 'RUSH',
    skewers: ['432T', '422', '331', '431F', '21'],
    moves: 18,
    goals: [
      { type: 'specials', need: 6 },
      { type: 'hanoi', need: 3 },
    ],
    story: t(
      'Ariel dares the master to glaze five skewers at once. Drop one SPECIAL onto another for mega combos!',
    ),
    goalText: t('Fire 6 SPECIALS and serve 3 HANOI SKEWERS.'),
    tip: t('Drop any SPECIAL onto another SPECIAL (any size!) for a huge combo blast.'),
    lost: t('The glaze pot ran low before the crowd got their show.'),
    speaker: 'ariel',
  },
  {
    name: t('BAMBOO CLAMPS'),
    mood: 'RUSH',
    skewers: ['4c32', '4C21', '332', '4c21', '31'],
    moves: 19,
    goals: [{ type: 'clamp' }, { type: 'hanoi', need: 3 }],
    story: t(
      'Heavy bamboo clamps pin down the best thigh cuts. Crack them twice from beside or above!',
    ),
    goalText: t('Break every BAMBOO CLAMP and serve 3 HANOI SKEWERS.'),
    tip: t('You can stack cuts right on top of a clamp to pop a triple and crack it.'),
    lost: t('The clamps held fast while the lunch bell rang out.'),
    speaker: 'chef',
  },
  {
    name: t('VIP FEAST'),
    mood: 'MIDNIGHT',
    skewers: ['43v', '422', '32v', '431', '21'],
    moves: 20,
    goals: [{ type: 'vip', need: 4 }],
    story: t(
      'Golden VIP egg dishes balance atop the skewers! Clear the cuts underneath to drop them onto the plate.',
    ),
    goalText: t('Deliver 4 GOLDEN VIP DISHES to the bottom plate (tier 0).'),
    tip: t('VIP dishes are blast-proof! Sweep under them with TARE BRUSHES or FANS.'),
    lost: t('The VIP egg stayed perched above the charcoal.'),
    speaker: 'arielle',
  },
  {
    name: t('OMOIDE FINALE'),
    mood: 'MIDNIGHT',
    skewers: ['4cv', 'f32', '432T', '4c1v', '321'],
    ash: ['1', '1', '21', '1', '1'],
    moves: 21,
    goals: [{ type: 'vip', need: 3 }, { type: 'hanoi', need: 3 }, { type: 'flare' }],
    story: t(
      'Last order before the Yamanote train! Ash, flares, clamps, and VIP bowls all at once. Kanpai!',
    ),
    goalText: t('Deliver 3 VIP DISHES, extinguish FLARES, and serve 3 HANOI SKEWERS.'),
    tip: t('Fill the KANPAI! bar for 2 free specials, then combine them for board-wide chains!'),
    lost: t('So close! Last train rolled out of Shinjuku Station.'),
    speaker: 'couple',
  },
];

export const WON = t(
  'Last skewer served! Ariel, Arielle & the Master raise a frosty glass. KANPAI!',
);
export const RETELL = t(' Fresh charcoal on the grate: try this round once more.');
