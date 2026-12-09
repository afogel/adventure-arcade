// sakescade: the seven stages of one brewing year, from the autumn well to the wall at Meiji Jingu.
// The story is told at the wall: Ariel and Arielle, on their honeymoon, meet the brewer Gen there,
// and each stage is the next part of how his barrel was made. The pages call back to games that
// are released, and only where it fits (the sprint for the train and the rabbi from Sumimasprint,
// Kaiten Chomp's sushi, the Kappabashi knife, Hiro's bar in Golden Gai, the Shibuya photo).
// Each stage has a board (see Board.setup for the letters), a number of moves, goals, and its
// page of the story.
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
      'Honeymoon, Tokyo. For once nobody is sprinting for a train. Ariel and Arielle crunch up the gravel at Meiji Jingu and stop dead at a wall of sake barrels. An old brewer is hugging one with a gold star. "Mine," he beams. "I am Gen. It starts with water."',
    goalText: 'Gather WATER and RICE.',
    tip: 'Swipe a barrel to swap it. Match 3 with the same label.',
    lost: 'Gen scratches his head. "No, no. The well ran low in 1987, not this year."',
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
      '"First we polish the rice till every grain shines like a star." Gen mimes a mill. "Is it kosher?" asks Arielle. "Rice, water, koji. Nothing else!" Ariel writes it down for the rabbi anyway.',
    goalText: 'Polish away all the HUSK: match on top of it.',
    tip: 'Match 4 in a line for a HOOP. It clears a whole row or column.',
    lost: '"Half polished, it came out rough as a rope," says Gen. Arielle winces politely.',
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
      '"Then the koji room, hot as a bath. The rice sleeps under straw blankets." "Rice," says Arielle fondly, thinking of last night and a tower of conveyor-belt sushi plates. "And Miso the cat is not allowed in." Gen sighs. "Miso is always in."',
    goalText: 'Lift every STRAW blanket: match beside it. Gather RICE.',
    tip: 'An L or T of 5 makes a MASU. It blasts everything around it.',
    lost: '"The koji overheated under its blankets." Gen glares at a cat who is not there.',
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
      'A shrine wedding drifts past under a red umbrella, and Arielle takes Ariel by the hand. Gen lowers his voice. "Deep winter. Something sour crept into the yeast starter. Wild yeast! It nearly took the batch."',
    goalText: 'Clear all the WILD YEAST. Any turn you clear none, it spreads.',
    tip: 'A square of 4 makes a TOKKURI. It pours on what the goal needs.',
    lost: '"The wild yeast won, and we smelled of pickles till spring." Ariel likes pickles.',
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
      '"Then the big tank, stirred night and day. I sing to keep time." Gen sings. A crow leaves. "Lovely," says Arielle. Ariel stirs along with an umbrella, as seriously as someone who just earned a knife in Kappabashi.',
    goalText: 'Stir it up: set off 8 SPECIALS. Gather WATER.',
    tip: '5 in a line makes the MALLET. Swap it with a label to clear them all.',
    lost: '"The mash went flat in the night. They blamed my singing." Nobody argues.',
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
      '"In spring we press it, and the sake runs clear as the well. Four barrels down the cellar stairs. One goes to Hiro, five stools in Golden Gai. He pays in stories." "We know Hiro!" says Ariel. Gen is not surprised. Everyone knows Hiro.',
    goalText: 'Roll 4 full BARRELS to the bottom of the board.',
    tip: 'Clear the tiles under a barrel and it rolls down.',
    lost: '"One barrel got stuck on the stairs." Gen rubs a knee that still remembers it.',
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
      '"Now carry this one," says Gen, and suddenly Ariel and Arielle have a sake barrel between them. One empty place waits in the wall. "Gently, newlyweds! Forty years, that took."',
    goalText: 'Help carry 3 BARRELS to the wall. Gather CRANES for luck.',
    tip: 'Swap two specials together for the biggest blasts.',
    lost: 'The barrel wobbles and Gen catches it. "Slowly, newlyweds. Slowly."',
  },
];

export const WON =
  'The star barrel sits in the wall, between a crane and a pine. Gen fills three little cups. "To the newlyweds! Kanpai!" "L\'chaim," says Ariel. Gen tries both at once. Arielle takes the photo, and it beats the one from Shibuya.';

/** Added to a stage's `lost` line when there is a spare batch: Gen tells that part again. */
export const RETELL = ' "Wait. Let me tell that part again."';
/** Added when there is none. */
export const GAVE_UP = ' The rest of the story will have to wait for another visit.';
