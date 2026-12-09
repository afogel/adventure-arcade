// sakescade: the seven stages of one brewing year, from the autumn well to the wall at Meiji Jingu.
// Each has a board (see Board.setup for the letters), a number of moves, goals, and its page of
// the story.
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
  /** The page of the story shown before it. */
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
      'Autumn at Hoshizora Brewery. The new rice is in and the old well runs sweet and cold. Toji Gen, the master brewer, hands you a bucket. "Forty years since we sent a barrel to Meiji Jingu. This is the year, apprentice."',
    goalText: 'Gather WATER and RICE.',
    tip: 'Swipe a barrel to swap it. Match 3 with the same label.',
    lost: 'The well ran low before the rice was washed. Toji Gen sighs: "Next autumn, then."',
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
      'Good sake hides in the heart of the grain. The mill turns day and night, grinding the brown husk away. "Polish it till it shines like a star," says Gen. "That is our name, after all."',
    goalText: 'Polish away all the HUSK: match on top of it.',
    tip: 'Match 4 in a line for a HOOP. It clears a whole row or column.',
    lost: 'The rice went into the tank half polished. The sake came out rough as a rope.',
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
    story:
      'The koji room is hot as a bath. Steamed rice sleeps under straw blankets while the koji turns it sweet. Miso the brewery cat is not allowed in. Miso is in.',
    goalText: 'Lift every STRAW blanket: match beside it. Gather RICE.',
    tip: 'An L or T of 5 makes a MASU. It blasts everything around it.',
    lost: 'The koji overheated under its blankets. Miso the cat looks very innocent.',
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
      'Deep winter. Snow on the roof, and the yeast starter bubbling in its little tub. But something sour has crept in. "Wild yeast," growls Gen. "Get it out before it takes the batch."',
    goalText: 'Clear all the WILD YEAST. Any turn you clear none, it spreads.',
    tip: 'A square of 4 makes a TOKKURI. It pours on what the goal needs.',
    lost: 'The wild yeast took the whole starter. The brewery smells of pickles until spring.',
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
    story:
      'The big tank is full: rice, koji, water and the starter, all fizzing together. It has to be stirred night and day. Gen sings the old stirring songs, badly, to keep time.',
    goalText: 'Stir it up: set off 8 SPECIALS. Gather WATER.',
    tip: '5 in a line makes the MALLET. Swap it with a label to clear them all.',
    lost: 'The mash went flat in the night. Gen says it was your singing. It was his.',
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
      'Spring, and the plum trees are out. The mash is pressed through cotton bags and the new sake runs clear as the well. Four cedar barrels are filled to the brim. Now get them down to the cellar.',
    goalText: 'Roll 4 full BARRELS to the bottom of the board.',
    tip: 'Clear the tiles under a barrel and it rolls down.',
    lost: 'One barrel got stuck on the stairs. The cellar opens late, and the sake misses its ride.',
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
      'The best barrel is wrapped in straw and painted with a star. It rides the train to Tokyo on your lap. At Meiji Jingu, under the tall trees, the wall of barrels waits with one empty place.',
    goalText: 'Carry 3 BARRELS to the wall. Gather CRANES for luck.',
    tip: 'Swap two specials together for the biggest blasts.',
    lost: 'So close. The barrel waits at the shrine gate. "Next year," says Gen. "We know the way now."',
  },
];

export const WON =
  'Your barrel takes its place on the wall, between a crane and a pine. Later a couple in beanies stops to take its photo. Toji Gen says there is rain in his eye. KANPAI!';
