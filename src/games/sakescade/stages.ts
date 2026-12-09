// sakescade: the seven stages of one brewing year, from the autumn well to the wall at Meiji Jingu.
// The story is one cutscene (INTRO), three pages: Ariel and Arielle, on their honeymoon, pass the
// water basin and a wedding procession, find the wall and wonder how a barrel gets there. The stages answer, a line each. Each stage has a board (see Board.setup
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
    moves: 14,
    goals: [
      { type: 'color', color: MIZU, need: 18 },
      { type: 'color', color: KOME, need: 18 },
    ],
    story:
      'Every barrel on the wall began the same way: with cold, soft water and the new autumn rice.',
    goalText: 'Gather WATER and RICE.',
    tip: 'Swipe a barrel to swap it. Match 3 with the same label.',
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
    moves: 17,
    goals: [{ type: 'husk' }],
    story:
      'The rice is milled until only its bright heart is left. The more husk goes, the finer the sake.',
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
    moves: 16,
    goals: [{ type: 'straw' }, { type: 'color', color: KOME, need: 20 }],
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
    moves: 14,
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
    moves: 15,
    goals: [
      { type: 'specials', need: 8 },
      { type: 'color', color: MIZU, need: 26 },
    ],
    story: 'Rice, koji, water and starter fizz together in the big tank, stirred night and day.',
    goalText: 'Stir it up: set off 8 SPECIALS. Gather WATER.',
    tip: '5 in a line makes the MALLET. Swap it with a label to clear them all.',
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
    moves: 17,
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
    moves: 18,
    goals: [
      { type: 'barrel', need: 3 },
      { type: 'color', color: TSURU, need: 22 },
    ],
    story:
      'Wrapped in straw and painted, the best barrels travel to Tokyo for the wall at Meiji Jingu.',
    goalText: 'Carry 3 BARRELS to the wall. Gather CRANES for luck.',
    tip: 'Swap two specials together for the biggest blasts.',
    lost: 'So close. The barrel waits at the shrine gate.',
  },
];

/** The opening cutscene: Ariel and Arielle at the wall, before the first stage. */
/** The opening cutscene, a page at a time: what Ariel and Arielle saw on the way in to the wall. */
export interface Page {
  step: string;
  name: string;
  story: string;
  /** Which picture goes with it (see SCENES in main.ts). A page without one yet is words only. */
  art: 'water' | 'wedding' | 'wall';
}

export const INTRO: readonly Page[] = [
  {
    step: 'MEIJI JINGU, TOKYO',
    name: 'THE WATER',
    story:
      'Honeymoon, Tokyo. For once nobody is sprinting for a train. At the water basin before the shrine, two tiny kids in kimono and obi rinse their hands, very seriously, while their parents steady the ladles. Ariel and Arielle wait their turn and try to do it half as well.',
    art: 'water',
  },
  {
    step: 'MEIJI JINGU, TOKYO',
    name: 'THE PROCESSION',
    story:
      "In the courtyard everything goes quiet. A wedding procession crosses in slow step: priests, shrine maidens, and a bride and groom under a great red umbrella. Arielle squeezes Ariel's hand. Newlyweds know newlyweds.",
    art: 'wedding',
  },
  {
    step: 'MEIJI JINGU, TOKYO',
    name: 'THE WALL',
    story:
      'On the gravel path back they stop dead: a wall of sake barrels, hundreds of them, from breweries all over Japan. "How does one even get up there?" says Arielle. Like this.',
    art: 'wall',
  },
];

export const WON =
  'A new barrel takes its place on the wall, right where Ariel and Arielle are standing. Arielle takes the photo, and it beats the one from Shibuya. KANPAI!';

/** Added to a stage's `lost` line when there is a spare batch. */
export const RETELL = ' There is rice enough to brew this step once more.';
