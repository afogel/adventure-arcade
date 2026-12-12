// sakescade: the seven stages of one brewing year, from the autumn well to the wall at Meiji Jingu.
// The story is one cutscene (INTRO), three pages: Ariel and Arielle, on their honeymoon, pass the
// water basin and a wedding procession, then the wall. The stages answer, a line each. Each stage has a board (see Board.setup
// for the letters), a number of moves, goals, and its line.
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t } from './i18n';

/** The label colours. Only the first `colors` of them are on the board (see LEVELS). */
export const MIZU = 0, // water: blue waves
  KOME = 1, // rice: a gold sheaf
  TSURU = 2, // crane: a red sun
  MATSU = 3, // pine: green
  SAKURA = 4, // cherry blossom: pink
  KIKU = 5; // chrysanthemum: violet
export const COLOR_NAMES = [
  t('WATER'),
  t('RICE'),
  t('CRANE'),
  t('PINE'),
  t('SAKURA'),
  t('KIKU'),
] as const;

export type GoalSpec =
  | { type: 'color'; color: number; need: number }
  | { type: 'husk' }
  | { type: 'straw' }
  | { type: 'yeast' }
  | { type: 'barrel'; need: number }
  | { type: 'specials'; need: number };

export interface Stage {
  /** The step of the brew, on the stage strip. */
  name: string;
  season: 'AUTUMN' | 'WINTER' | 'SPRING';
  layout: readonly string[];
  moves: number;
  goals: readonly GoalSpec[];
  /** The line about this step of the brew, shown before it. */
  story: string;
  /** What to do, in one line under the story. */
  goalText: string;
  /** A tip shown under the board while the stage is played. */
  tip: string;
  /** How the story ends if the moves run out here. */
  lost: string;
}

/** A difficulty: the arcade's name and multiplier, plus how tight the brew is. */
export interface Level extends ArcadeLevel {
  colors: number;
  /** Multiplies every stage's moves. */
  moves: number;
  /** Multiplies every counted goal. */
  goals: number;
}

// named for how far the rice is polished: the finer the sake, the less room for error
export const LEVELS: readonly [Level, Level, Level] = [
  { n: t('JUNMAI'), m: 1, colors: 5, moves: 1.15, goals: 1 },
  { n: t('GINJO'), m: 1.5, colors: 5, moves: 1, goals: 1.15 },
  { n: t('DAIGINJO'), m: 2, colors: 6, moves: 1.25, goals: 1 },
];

const OPEN = [
  '........',
  '........',
  '........',
  '........',
  '........',
  '........',
  '........',
  '........',
] as const;

export const STAGES: readonly [Stage, ...Stage[]] = [
  {
    name: t('THE WELL'),
    season: 'AUTUMN',
    layout: OPEN,
    moves: 10,
    goals: [
      { type: 'color', color: MIZU, need: 22 },
      { type: 'color', color: KOME, need: 22 },
    ],
    story: t(
      'Every barrel on the wall began the same way: with cold, soft water and the new autumn rice.',
    ),
    goalText: t('Gather WATER and RICE.'),
    tip: t('Drag a barrel to roll its whole shelf. Line up 3 of a label.'),
    lost: t('The well ran low before the rice was washed.'),
  },
  {
    name: t('POLISHING'),
    season: 'AUTUMN',
    layout: [
      'hhhhhhhh',
      'hHHHHHHh',
      'hHHHHHHh',
      'hHH..HHh',
      'hHH..HHh',
      'hHHHHHHh',
      'hHHHHHHh',
      'hhhhhhhh',
    ],
    moves: 12,
    goals: [{ type: 'husk' }],
    story: t('The rice is milled down to its white core. The more husk goes, the finer the sake.'),
    goalText: t('Polish away all the HUSK: match on top of it.'),
    tip: t('Match 4 in a line for a HOOP. It clears a whole row or column.'),
    lost: t('The rice went in half polished, and the sake came out rough.'),
  },
  {
    name: t('KOJI ROOM'),
    season: 'WINTER',
    layout: [
      '........',
      '........',
      '........',
      's.SSSS.s',
      '........',
      '.S.ss.S.',
      '........',
      'sS....Ss',
    ],
    moves: 11,
    goals: [{ type: 'straw' }, { type: 'color', color: KOME, need: 24 }],
    story: t(
      'In a hot cedar room the rice rests under straw blankets while the koji turns it sweet.',
    ),
    goalText: t('Lift every STRAW blanket: match beside it. Gather RICE.'),
    tip: t('An L or T of 5 makes a MASU. It blasts everything around it.'),
    lost: t('The koji overheated under its blankets.'),
  },
  {
    name: t('THE STARTER'),
    season: 'WINTER',
    layout: [
      '........',
      '........',
      '........',
      '..y..y..',
      '...yy...',
      '..y..y..',
      '........',
      'yy....yy',
    ],
    moves: 10,
    goals: [{ type: 'yeast' }],
    story: t(
      'Deep winter. The yeast starter bubbles in its little tub, and wild yeast would love to move in.',
    ),
    goalText: t('Clear all the WILD YEAST. Any turn you clear none, it spreads.'),
    tip: t('A square of 4 makes a TOKKURI. It pours on what the goal needs.'),
    lost: t('The wild yeast took the whole starter.'),
  },
  {
    name: t('THE MASH'),
    season: 'WINTER',
    layout: [
      '#......#',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '#......#',
    ],
    moves: 11,
    goals: [
      { type: 'specials', need: 10 },
      { type: 'color', color: MIZU, need: 30 },
    ],
    story: t('Rice, koji, water and starter fizz together in the big tank, stirred night and day.'),
    goalText: t('Stir it up: set off 10 SPECIALS. Gather WATER.'),
    tip: t('5 in a line makes the MALLET. Tap it twice to break a whole label.'),
    lost: t('The mash went flat in the night.'),
  },
  {
    name: t('PRESSING'),
    season: 'SPRING',
    layout: [
      '...b....',
      '........',
      '........',
      '........',
      '........',
      '........',
      '#......#',
      '##....##',
    ],
    moves: 12,
    goals: [{ type: 'barrel', need: 4 }],
    story: t(
      'Spring. The mash is pressed, the new sake runs clear, and the cedar barrels are filled.',
    ),
    goalText: t('Roll 4 full BARRELS to the bottom of the board.'),
    tip: t('Clear the tiles under a barrel and it rolls down.'),
    lost: t('A barrel got stuck on the cellar stairs.'),
  },
  {
    name: t('THE OFFERING'),
    season: 'SPRING',
    layout: [
      '..b..b..',
      '........',
      's......s',
      '........',
      '..s..s..',
      '........',
      '.hhhhhh.',
      'hhHHHHhh',
    ],
    moves: 13,
    goals: [
      { type: 'barrel', need: 3 },
      { type: 'color', color: TSURU, need: 26 },
    ],
    story: t(
      'Wrapped in straw and painted, the best barrels travel to Tokyo for the wall at Meiji Jingu.',
    ),
    goalText: t('Carry 3 BARRELS to the wall. Gather CRANES for luck.'),
    tip: t('Two specials side by side? Tap one twice for the biggest blasts.'),
    lost: t('So close. The barrel waits at the shrine gate.'),
  },
];

/** The opening cutscene: Ariel and Arielle at the wall, before the first stage. */
/** The opening cutscene, a page at a time: what Ariel and Arielle saw on the way in to the wall. */
export interface Page {
  step: string;
  name: string;
  story: string;
  /** Which picture goes with it (see SCENES in main.ts). */
  art: 'water' | 'wedding' | 'wall';
  /** Where the picture drifts from and to, as percentages across it, when the screen is narrower. */
  pan: readonly [number, number];
}

export const INTRO: readonly Page[] = [
  {
    step: t('MEIJI JINGU, TOKYO'),
    name: t('THE WATER'),
    story: t(
      'Honeymoon, Tokyo. Ariel and Arielle walk through the forest to Meiji Jingu. At the water basin before the shrine, small kids in kimono and obi rinse their hands with their parents.',
    ),
    art: 'water',
    pan: [15, 80],
  },
  {
    step: t('MEIJI JINGU, TOKYO'),
    name: t('THE PROCESSION'),
    story: t(
      'In the courtyard, a traditional wedding procession passes along the wooden walkway: priests, shrine maidens, and a bride and groom under a red umbrella.',
    ),
    art: 'wedding',
    pan: [0, 54],
  },
  {
    step: t('MEIJI JINGU, TOKYO'),
    name: t('THE WALL'),
    story: t(
      'On the path back stands a wall of sake barrels, hundreds of them, offered by breweries from all over Japan. This is how one barrel gets there.',
    ),
    art: 'wall',
    pan: [0, 70],
  },
];

export const WON = t('A new barrel takes its place on the wall at Meiji Jingu. KANPAI!');

/** Added to a stage's `lost` line when there is a spare batch. */
export const RETELL = t(' There is rice enough to brew this step once more.');
