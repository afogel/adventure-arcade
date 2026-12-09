// sakescade: the seven stages of one brewing year, from the autumn well to the wall at Meiji Jingu.
// The story is one cutscene (INTRO), three pages: Ariel and Arielle, on their honeymoon, pass the
// water basin and a wedding procession, then the wall. The stages answer, a line each. Each stage has a board (see Board.setup
// for the letters), a number of moves, goals, and its line.
import type { Level as ArcadeLevel } from '../engine/arcade';

/** The label colours. Only the first `colors` of them are on the board (see LEVELS). */
export const MIZU = 0, // water: blue waves
  KOME = 1, // rice: a gold sheaf
  TSURU = 2, // crane: a red sun
  MATSU = 3, // pine: green
  SAKURA = 4, // cherry blossom: pink
  KIKU = 5; // chrysanthemum: violet
export const COLOR_NAMES = ['WATER', 'RICE', 'CRANE', 'PINE', 'SAKURA', 'KIKU'] as const;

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
  { n: 'JUNMAI', m: 1, colors: 5, moves: 1.15, goals: 1 },
  { n: 'GINJO', m: 1.5, colors: 5, moves: 1, goals: 1.15 },
  { n: 'DAIGINJO', m: 2, colors: 6, moves: 1.25, goals: 1 },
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
    name: 'THE WELL',
    season: 'AUTUMN',
    layout: OPEN,
    moves: 10,
    goals: [
      { type: 'color', color: MIZU, need: 22 },
      { type: 'color', color: KOME, need: 22 },
    ],
    story:
      'Every barrel on the wall began the same way: with cold, soft water and the new autumn rice.',
    goalText: 'Gather WATER and RICE.',
    tip: 'Drag a barrel to roll its whole shelf. Line up 3 of a label.',
    lost: 'The well ran low before the rice was washed.',
  },
  {
    name: 'POLISHING',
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
    story: 'The rice is milled down to its white core. The more husk goes, the finer the sake.',
    goalText: 'Polish away all the HUSK: match on top of it.',
    tip: 'Match 4 in a line for a HOOP. It clears a whole row or column.',
    lost: 'The rice went in half polished, and the sake came out rough.',
  },
  {
    name: 'KOJI ROOM',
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
    story: 'In a hot cedar room the rice rests under straw blankets while the koji turns it sweet.',
    goalText: 'Lift every STRAW blanket: match beside it. Gather RICE.',
    tip: 'An L or T of 5 makes a MASU. It blasts everything around it.',
    lost: 'The koji overheated under its blankets.',
  },
  {
    name: 'THE STARTER',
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
    story:
      'Deep winter. The yeast starter bubbles in its little tub, and wild yeast would love to move in.',
    goalText: 'Clear all the WILD YEAST. Any turn you clear none, it spreads.',
    tip: 'A square of 4 makes a TOKKURI. It pours on what the goal needs.',
    lost: 'The wild yeast took the whole starter.',
  },
  {
    name: 'THE MASH',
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
    story: 'Rice, koji, water and starter fizz together in the big tank, stirred night and day.',
    goalText: 'Stir it up: set off 10 SPECIALS. Gather WATER.',
    tip: '5 in a line makes the MALLET. Tap it twice to break a whole label.',
    lost: 'The mash went flat in the night.',
  },
  {
    name: 'PRESSING',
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
    story:
      'Spring. The mash is pressed, the new sake runs clear, and the cedar barrels are filled.',
    goalText: 'Roll 4 full BARRELS to the bottom of the board.',
    tip: 'Clear the tiles under a barrel and it rolls down.',
    lost: 'A barrel got stuck on the cellar stairs.',
  },
  {
    name: 'THE OFFERING',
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
    story:
      'Wrapped in straw and painted, the best barrels travel to Tokyo for the wall at Meiji Jingu.',
    goalText: 'Carry 3 BARRELS to the wall. Gather CRANES for luck.',
    tip: 'Two specials side by side? Tap one twice for the biggest blasts.',
    lost: 'So close. The barrel waits at the shrine gate.',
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
    step: 'MEIJI JINGU, TOKYO',
    name: 'THE WATER',
    story:
      'Honeymoon, Tokyo. Ariel and Arielle walk through the forest to Meiji Jingu. At the water basin before the shrine, small kids in kimono and obi rinse their hands with their parents.',
    art: 'water',
    pan: [15, 80],
  },
  {
    step: 'MEIJI JINGU, TOKYO',
    name: 'THE PROCESSION',
    story:
      'In the courtyard, a traditional wedding procession passes along the wooden walkway: priests, shrine maidens, and a bride and groom under a red umbrella.',
    art: 'wedding',
    pan: [0, 60],
  },
  {
    step: 'MEIJI JINGU, TOKYO',
    name: 'THE WALL',
    story:
      'On the path back stands a wall of sake barrels, hundreds of them, offered by breweries from all over Japan. This is how one barrel gets there.',
    art: 'wall',
    pan: [0, 70],
  },
];

export const WON = 'A new barrel takes its place on the wall at Meiji Jingu. KANPAI!';

/** Added to a stage's `lost` line when there is a spare batch. */
export const RETELL = ' There is rice enough to brew this step once more.';
