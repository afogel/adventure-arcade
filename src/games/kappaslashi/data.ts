// Kappaslashi's data: the three knives (one per difficulty), the three shops, the things you cut. Pure data: no state, no drawing.
import type { Level as ArcadeLevel } from '../engine/arcade';

export type KnifeId = 'nakiri' | 'gyuto' | 'bunka';
export type ShopId = 'tsubaya' | 'seisuke' | 'kamaasa';
export type Shape = 'log' | 'peanut';
export type Material = 'daikon' | 'foam';
export type Perk = 'quick' | 'maker' | 'balance';

export interface Knife {
  id: KnifeId;
  name: string;
  jp: string;
  reach: number;
  carry: number;
  chop: boolean;
  time: number;
  blurb: string;
}

export interface Shop {
  id: ShopId;
  name: string;
  jp: string;
  open: number;
  close: number;
  /** the quality (0-100) their regular knives can be: each day it's somewhere in this range */
  quality: readonly [number, number];
  /** how many test sessions they'll put up with before they stop letting you test */
  patience: number;
  perk: Perk;
  blurb: string;
  keeper: string;
  hello: string;
  snob: number;
  good: readonly string[];
  bad: readonly string[];
  /** what they say as they show you out (one at random) */
  doors: readonly string[];
  /** the first thing they let slip about their master's knife as they warm to you (the second
      clue depends on whose knife is best this game: see MASTER_CLUES) */
  rumour: string;
  color: string;
}

export interface ObjectDef {
  shape: Shape;
  mat: Material;
  targets: readonly number[];
  par: (pieces: number) => number;
  tier: number;
}

export interface Level extends ArcadeLevel {
  /** the knife you came to Kappabashi for */
  knife: KnifeId;
  walk: number;
  time: number;
  tierAt: number;
}

/** The day runs from 10:00 to 18:00, in minutes after midnight. */
export const DAY_START = 10 * 60;
export const DAY_END = 18 * 60;
/** Minutes a test session (three test cuts) takes (Tsubaya is quicker). */
export const TEST_MINUTES = 30;
export const QUICK_TEST_MINUTES = 15;
/** Test cuts per session. */
export const TESTS_PER_SESSION = 3;

/*
  The knives. Their traits are what the shopkeeper tells you, and what the cutting does:
    reach  how long the blade is drawn in your hand, in board pixels
    carry  how far past your fingertip a cut runs on, in board pixels (a long blade keeps going)
    chop   a tap chops straight down through the whole object (tall, flat blades)
    time   seconds added to (or taken from) every test cut's timer (handling)
*/
export const KNIVES: readonly Knife[] = [
  {
    id: 'nakiri',
    name: 'NAKIRI',
    jp: '菜切',
    reach: 128,
    carry: 8,
    chop: true,
    time: 0,
    blurb: 'Square vegetable blade. Tap to chop straight down.',
  },
  {
    id: 'gyuto',
    name: 'GYUTO',
    jp: '牛刀',
    reach: 175,
    carry: 30,
    chop: false,
    time: 0,
    blurb: 'Long blade: every cut carries on past your finger. Hard to control.',
  },
  {
    id: 'bunka',
    name: 'BUNKA',
    jp: '文化',
    reach: 125,
    carry: 0,
    chop: false,
    time: 2,
    blurb: 'Nimble k-tip: cuts stop right at your finger. +2s every cut.',
  },
];

/*
  Respect: each shopkeeper starts at RESPECT.start and judges every test cut. Losses are
  multiplied by the shop's `snob`. At `door` or below you're shown out for the day; at `backRoom`
  or above they bring out their master's knife from the back room: the knife you came for.
  The respect of the shop you buy from counts towards your score (they sell it to you proudly).
*/
export const RESPECT = {
  start: 50,
  door: 15,
  backRoom: 80,
  /** respect at which a keeper lets slip their first and second clue about the master's knife */
  clues: [62, 72] as const,
  exact: 4,
  par: 2,
  overcut: -20,
  timeUp: -16,
  miss: -3,
  /** finished, but with the clock nearly out (under `slowShare` of the time left) */
  slow: -3,
  slowShare: 0.25,
  /** gains shrink as respect grows: a gain is scaled by (1 - respect / pickier) */
  pickier: 125,
  /** for each piece asked for: up to this much more for perfectly even pieces, and up to this
      much less for badly uneven ones (more pieces means thinner slices: more to win or lose) */
  evenPerPiece: 2,
  /** a swipe that wanders off its straight line */
  wobbly: -4,
  /** score points per respect point of the shop you buy from */
  points: 40,
};

/*
  The shops of Kappabashi, with their hours (minutes after midnight) and the twist each one
  puts on the game:
    quality       the range today's regular knife can fall in
    patience      test sessions they allow
    snob       how hard a botched cut hits their respect for you
    good, bad  what they mutter when you cut well or badly; doors: what they say as they show you out
    perk       what the shop does for you (see main.js):
                 'quick'   right where you start: test sessions take 15 minutes, not 30
                 'maker'   named smiths: the best knives, and closing time is a guess until you're there
                 'balance' practical knives: +3s every test cut
*/
export const SHOPS: readonly Shop[] = [
  {
    id: 'tsubaya',
    name: 'TSUBAYA',
    jp: 'つば屋',
    open: 10 * 60,
    close: 17 * 60,
    quality: [55, 80],
    patience: 3,
    perk: 'quick',
    blurb: 'Where you start. Over 1,000 knives, quick 15-min tests.',
    keeper: 'Knife nut in round glasses',
    hello: 'Every steel, every grind. What shall we try?',
    snob: 1.2,
    good: ['Hm! Not bad.', 'Clean. You have done this before.'],
    bad: ['Oh dear.', 'That is not how we hold a knife.'],
    doors: [
      'Oh, I can tell you put your knives in the dishwasher. These are not for you.',
      'I have 1,000 knives and not one of them deserves what you just did.',
      'You hold that like a TV remote. Out you go, please.',
      'There is a 100-yen shop round the corner. Their peelers are very forgiving.',
      'Maybe you should try buying your knives at Don Quijote.',
      'I am going to need to lie down. Please see yourself out.',
      'Every knife in here just went a little bit blunt out of sadness.',
    ],
    rumour: "Our master's knife? The owner traded three good ones for it.",
    color: '#c98a2b',
  },
  {
    id: 'seisuke',
    name: 'SEISUKE',
    jp: '清助刃物',
    open: 10 * 60,
    close: 18 * 60,
    quality: [70, 85],
    patience: 2,
    perk: 'maker',
    blurb: 'Named smiths. Very snobby, little patience. Hours vary!',
    keeper: 'Sharp young assistant',
    hello: 'All signed by the smith. Feel that finish.',
    snob: 1.5,
    good: ['Acceptable.', 'The smith would approve.'],
    bad: ['*sharp intake of breath*', 'Please. That is a Kurosaki-class edge.'],
    doors: [
      'We are, ah, closing early. For you.',
      'You have disgraced my master, his master, and the anvil they share.',
      'The smith will hear of this. He will weep into his whetstone.',
      'Kindly leave before the knives notice who touched them.',
      'Do you also open wine bottles with a katana? Please go.',
      'I will need to purify this cutting board. With fire. Goodbye.',
    ],
    rumour: 'The smith signs every knife in our back room. Every one.',
    color: '#3a3a4a',
  },
  {
    id: 'kamaasa',
    name: 'KAMA-ASA',
    jp: '釜浅商店',
    open: 11 * 60,
    close: 17 * 60 + 30,
    quality: [50, 75],
    patience: 4,
    perk: 'balance',
    blurb: 'Since 1908. Patient and forgiving: +3s every cut.',
    keeper: 'Calm lady in indigo',
    hello: 'Nothing flashy. Just knives that work.',
    snob: 0.8,
    good: ['Nicely done.', 'Good, steady hands.'],
    bad: ['Mm. Slowly, slowly.', 'Again, calmer this time.'],
    doors: [
      'Perhaps come back after some practice? Some years of practice.',
      'My grandmother cut better with her eyes closed. In 1952. Goodnight, dear.',
      'Oh dear. You saw the daikon like it owes you money.',
      'I think you would be happier with scissors. Lovely scissors.',
      'Our founder is turning in his grave, and he was a calm man.',
      'Go home, drink some tea, and stay away from sharp things for a while.',
    ],
    rumour: 'Ours is old, honest steel. My grandmother cooked with it.',
    color: '#2f4f8a',
  },
];

/*
  The things you cut. `shape` names the outline in main.ts; `mat` is 'daikon' or 'foam'.
  Only straight things: a daikon log and one big straight packing peanut (light, so its pieces
  skitter apart). What makes a test harder is how many pieces it asks for.
  Each test cut asks for an exact number of pieces (one of `targets`) and gives a par: cut it in
  `par` swipes or fewer for a bonus. `tier` is how hard it is (later tests reach higher tiers).
*/
export const OBJECTS: readonly ObjectDef[] = [
  { shape: 'log', mat: 'daikon', targets: [2, 3], par: (pieces) => pieces - 1, tier: 0 },
  { shape: 'peanut', mat: 'foam', targets: [2, 3], par: (pieces) => pieces - 1, tier: 0 },
  { shape: 'log', mat: 'daikon', targets: [4, 5], par: (pieces) => pieces - 1, tier: 1 },
  { shape: 'peanut', mat: 'foam', targets: [3, 4], par: (pieces) => pieces - 1, tier: 1 },
  { shape: 'log', mat: 'daikon', targets: [6, 7], par: (pieces) => pieces - 1, tier: 2 },
  { shape: 'peanut', mat: 'foam', targets: [5, 6], par: (pieces) => pieces - 1, tier: 2 },
];

/**
 * The levels are the knife you're hunting for, easiest first. `n` (name) and `m` (score
 * multiplier) are the arcade's shared level fields: a harder knife scores more.
 *   knife   the knife you want (and test)
 *   walk    minutes to walk to another shop
 *   time    seconds per test cut
 *   tierAt  tests done before the next tier of objects joins in
 */
export const LEVELS: readonly Level[] = [
  { n: 'BUNKA', m: 1, knife: 'bunka', walk: 15, time: 11, tierAt: 2 },
  { n: 'NAKIRI', m: 1.5, knife: 'nakiri', walk: 15, time: 10, tierAt: 2 },
  { n: 'GYUTO', m: 2, knife: 'gyuto', walk: 15, time: 9, tierAt: 1 },
];

/** How good the three master's knives are. Which shop holds which is shuffled every game. */
export const MASTER_QUALITIES = [99, 92, 88] as const;

/**
 * The second clue a keeper lets slip, by how their master's knife ranks this game (0 is the best).
 * `{best}` is the shop with the best one.
 */
export const MASTER_CLUES = [
  'Between you and me, there is no finer knife on this street. Not anywhere.',
  'Very fine. But they say {best} keeps something finer in the back.',
  'An honest knife, not a show piece. Both the others keep finer ones.',
] as const;
