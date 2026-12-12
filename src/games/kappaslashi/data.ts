// Kappaslashi's data: the three knives (one per difficulty), the three shops, the things you cut. Pure data: no state, no drawing.
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t } from './i18n';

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
  /** the first thing they let slip about their master's knife as they warm to you (one, picked
      each game; the second clue depends on whose knife is best this game: see MASTER_CLUES) */
  rumours: readonly string[];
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
    name: t('NAKIRI'),
    jp: '菜切',
    reach: 128,
    carry: 8,
    chop: true,
    time: 0,
    blurb: t('Square vegetable blade. Tap to chop straight down.'),
  },
  {
    id: 'gyuto',
    name: t('GYUTO'),
    jp: '牛刀',
    reach: 175,
    carry: 30,
    chop: false,
    time: 0,
    blurb: t('Long blade: every cut carries on past your finger. Hard to control.'),
  },
  {
    id: 'bunka',
    name: t('BUNKA'),
    jp: '文化',
    reach: 125,
    carry: 0,
    chop: false,
    time: 2,
    blurb: t('Nimble k-tip: cuts stop right at your finger. +2s every cut.'),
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
  door: 20,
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
  pickier: 200,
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
    name: t('TSUBAYA'),
    jp: 'つば屋',
    open: 10 * 60,
    close: 17 * 60,
    quality: [55, 80],
    patience: 3,
    perk: 'quick',
    blurb: t('Over 1,000 knives, quick 15-min tests.'),
    keeper: t('Knife nut in round glasses'),
    hello: t('Every steel, every grind. What shall we try?'),
    snob: 1.2,
    good: [
      t('Hm! Not bad.'),
      t('Clean. You have done this before.'),
      t('Oh! The knife liked that.'),
      t('Nice. I may write that down.'),
      t('Ooh, you did not even squint.'),
      t('That cut has a future.'),
      t('Good. My glasses did not fog up once.'),
    ],
    bad: [
      t('Oh dear.'),
      t('That is not how we hold a knife.'),
      t('You are sawing. Why are you sawing?'),
      t('Please do not wave it, it is not a fan.'),
      t('My glasses just fogged up in shame.'),
      t('Gently. It is a knife, not a hammer.'),
      t('Was that on purpose? Tell me it was not.'),
    ],
    doors: [
      t('I have 1,000 knives and not one of them deserves what you just did.'),
      t('You hold that like a TV remote. Out you go, please.'),
      t('I am going to need to lie down. Please see yourself out.'),
      t('Every knife in here just went a little bit blunt out of sadness.'),
    ],
    rumours: [
      t("Our master's knife? The owner traded three good ones for it."),
      t('The owner keeps the back-room knife in a box lined with silk. He talks to it.'),
      t("A chef from Osaka once cried when we showed him our master's knife. Happy crying."),
      t("Only twelve customers have held our master's knife. You could be thirteen."),
      t('Our back-room knife has its own little cushion. It is a very good cushion.'),
    ],
    color: '#c98a2b',
  },
  {
    id: 'seisuke',
    name: t('SEISUKE'),
    jp: '清助刃物',
    open: 10 * 60,
    close: 18 * 60,
    quality: [70, 85],
    patience: 3,
    perk: 'maker',
    blurb: t('Named smiths. The snobbiest on the street. Hours vary!'),
    keeper: t('Sharp young assistant'),
    hello: t('All signed by the smith. Feel that finish.'),
    snob: 1.5,
    good: [
      t('Acceptable.'),
      t('The smith would approve.'),
      t('Hm. Not entirely shameful.'),
      t('Fine. I will stop frowning. For now.'),
      t('The steel is pleased. Do not let it go to your head.'),
      t('Adequate. I mean that as a compliment.'),
      t('The smith nodded. Once.'),
    ],
    bad: [
      t('*sharp intake of breath*'),
      t('Please. That is a Kurosaki-class edge.'),
      t('The smith felt that. From across town.'),
      t('You have the hands of a man opening a parcel.'),
      t('Are you cutting, or negotiating with it?'),
      t('I will pretend I did not see that.'),
      t('That knife cost more than your shoes.'),
    ],
    doors: [
      t('We are, ah, closing early. For you.'),
      t('You have disgraced my master, his master, and the anvil they share.'),
      t('The smith will hear of this. He will weep into his whetstone.'),
      t('Kindly leave before the knives notice who touched them.'),
      t('Do you also open wine bottles with a katana? Please go.'),
      t('I will need to purify this cutting board. With fire. Goodbye.'),
    ],
    rumours: [
      t('The smith signs every knife in our back room. Every one.'),
      t('Our back-room knife took the smith eleven months. He only spoke to it.'),
      t("They say the smith quenched our master's knife in snow from Mount Fuji. They say."),
      t('The back room is locked twice. The second lock is for people like you.'),
      t('The smith refuses to sell the back-room knife to anyone who says "awesome".'),
    ],
    color: '#3a3a4a',
  },
  {
    id: 'kamaasa',
    name: t('KAMA-ASA'),
    jp: '釜浅商店',
    open: 11 * 60,
    close: 17 * 60 + 30,
    quality: [50, 75],
    patience: 4,
    perk: 'balance',
    blurb: t('Since 1908. Patient and forgiving: +3s every cut.'),
    keeper: t('Calm lady in indigo'),
    hello: t('Nothing flashy. Just knives that work.'),
    snob: 0.8,
    good: [
      t('Nicely done.'),
      t('Good, steady hands.'),
      t('Lovely. Like slicing silk.'),
      t('My grandmother would have smiled at that.'),
      t('Calm and clean. That is the way.'),
      t('There you go, dear.'),
      t('Mm. Very tidy.'),
    ],
    bad: [
      t('Mm. Slowly, slowly.'),
      t('Again, calmer this time.'),
      t('Breathe, dear. The daikon is not going anywhere.'),
      t('Oh my. Shall I fetch you a spoon?'),
      t('Softer. You are not angry at it.'),
      t('Try again. Pretend it is tofu.'),
      t('Goodness, the whole counter shook.'),
    ],
    doors: [
      t('Perhaps come back after some practice? Some years of practice.'),
      t('My grandmother cut better with her eyes closed. In 1952. Goodnight, dear.'),
      t('Oh dear. You saw the daikon like it owes you money.'),
      t('I think you would be happier with scissors. Lovely scissors.'),
      t('Our founder is turning in his grave, and he was a calm man.'),
      t('Go home, drink some tea, and stay away from sharp things for a while.'),
    ],
    rumours: [
      t('Ours is old, honest steel. My grandmother cooked with it.'),
      t("Our master's knife has fed four generations. And one very lucky cat."),
      t('The back-room knife was a wedding present. The marriage did not last. The knife did.'),
      t("We keep the master's knife wrapped in my grandfather's old apron."),
      t('Our back-room knife has never once been in a dishwasher. We checked.'),
    ],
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
  { n: t('BUNKA'), m: 1, knife: 'bunka', walk: 15, time: 10, tierAt: 2 },
  { n: t('NAKIRI'), m: 1.5, knife: 'nakiri', walk: 15, time: 9, tierAt: 2 },
  { n: t('GYUTO'), m: 2, knife: 'gyuto', walk: 15, time: 8, tierAt: 1 },
];

/** How good the three master's knives are. Which shop holds which is shuffled every game. */
export const MASTER_QUALITIES = [99, 92, 88] as const;

/**
 * The second clue a keeper lets slip, by how their master's knife ranks this game (0 is the best;
 * one line of the row is picked each game). `{best}` is the shop with the best one.
 */
export const MASTER_CLUES = [
  [
    t('Between you and me, there is no finer knife on this street. Not anywhere.'),
    t('The other shops? They come here to look at ours. Quietly.'),
    t('If you find a better knife than ours on this street, I will eat my apron.'),
    t('Ours is the one the other keepers whisper about.'),
  ],
  [
    t('Very fine. But they say {best} keeps something finer in the back.'),
    t('Ours is excellent. {best} has better. Do not tell them I said that.'),
    t('Second best on the street. {best} beat us. We do not talk about {best}.'),
    t('Lovely knife. Still, I would go and charm {best} if I were you.'),
  ],
  [
    t('An honest knife, not a show piece. Both the others keep finer ones.'),
    t('Ours is the humble one. If you want the best, try {best}.'),
    t('Honestly? {best} has the knife you want. Ours is for cooking, not showing off.'),
    t('We are not the shop for treasures. {best} is. Ours is for Tuesday dinners.'),
  ],
] as const;

/**
 * The favourite send-offs: any keeper may use these, and they come up more often than a keeper's
 * own lines (FAVOURITE_DOOR_CHANCE of the time).
 */
export const FAVOURITE_DOORS = [
  t('Oh, I can tell you put your knives in the dishwasher. These are not for you.'),
  t('There is a 100-yen shop round the corner. Their peelers are very forgiving.'),
  t('Maybe you should try buying your knives at Don Quijote.'),
] as const;
export const FAVOURITE_DOOR_CHANCE = 0.6;
