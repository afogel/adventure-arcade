// Kappaslashi's data: the three knives, the five shops, the things you cut, the three days and
// the gift. Pure data: no state, no drawing.
import type { Level as ArcadeLevel } from '../engine/arcade';

export type KnifeId = 'nakiri' | 'gyuto' | 'bunka';
export type ShopId = 'tsubaya' | 'seisuke' | 'kamaasa' | 'kamata' | 'union';
export type Shape = 'whole' | 'log' | 'round' | 'peanuts';
export type Material = 'daikon' | 'foam';
export type Perk = 'quick' | 'maker' | 'balance' | 'sharp' | 'calm';

export interface Knife {
  id: KnifeId;
  name: string;
  jp: string;
  reach: number;
  carry: number;
  chop: boolean;
  time: number;
  /** test-cut points are multiplied by this: the harder the knife is to wield, the more */
  skill: number;
  gift: number;
  blurb: string;
}

export interface Shop {
  id: ShopId;
  name: string;
  jp: string;
  open: number;
  close: number;
  giftMul: number;
  perk: Perk;
  blurb: string;
  keeper: string;
  hello: string;
  snob: number;
  good: readonly string[];
  bad: readonly string[];
  door: string;
  color: string;
}

export interface ObjectDef {
  shape: Shape;
  mat: Material;
  targets: readonly number[];
  /** how many peanuts are scattered on the board (peanuts only) */
  count?: number;
  par: (pieces: number) => number;
  tier: number;
}

export interface Level extends ArcadeLevel {
  day: 'TUESDAY' | 'SATURDAY' | 'SUNDAY';
  walk: number;
  time: number;
  spin: number;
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
/** Board pixels a Kamata-sharpened edge adds to every cut's carry. */
export const SHARP_CARRY = 14;

/*
  The knives. Their traits are what the shopkeeper tells you, and what the cutting does:
    reach  how long the blade is drawn in your hand, in board pixels
    carry  how far past your fingertip a cut runs on, in board pixels (a long blade keeps going)
    chop   a tap chops straight down through the whole object (tall, flat blades)
    skill  test-cut points multiplier: a knife that takes more expertise to wield scores more
    time   seconds added to (or taken from) every test cut's timer (handling)
    gift   how good a present it is for a friend who already owns a gyuto and a yanagiba (0-100)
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
    skill: 1.25,
    gift: 90,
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
    skill: 1.5,
    gift: 20,
    blurb: 'Long blade: cuts carry on past your finger. They own one already.',
  },
  {
    id: 'bunka',
    name: 'BUNKA',
    jp: '文化',
    reach: 125,
    carry: 0,
    chop: false,
    time: 2,
    skill: 1,
    gift: 75,
    blurb: 'Nimble k-tip: cuts stop right at your finger. +2s every cut.',
  },
];

/*
  Respect: each shopkeeper starts at RESPECT.start and judges every test cut. Losses are
  multiplied by the shop's `snob`. At `door` or below you're shown out for the day; at `backRoom`
  or above they bring out a master's knife from the back (gift x`masterGift`).
  The respect of the shop you buy from counts towards the gift (they wrap it properly).
*/
export const RESPECT = {
  start: 50,
  door: 15,
  backRoom: 75,
  exact: 12,
  par: 4,
  overcut: -18,
  timeUp: -14,
  miss: -2,
  /** for each piece asked for: up to this much more for perfectly even pieces, and up to this
      much less for badly uneven ones (more pieces means thinner slices: more to win or lose) */
  evenPerPiece: 2,
  /** a swipe that wanders off its straight line */
  wobbly: -3,
  masterGift: 1.3,
  giftPoints: 40,
};

/*
  The shops of Kappabashi, with their hours (minutes after midnight) and the twist each one
  puts on the game:
    giftMul    multiplies the gift score of a knife bought here
    snob       how hard a botched cut hits their respect for you
    good, bad  what they mutter when you cut well or badly; door: what they say as they show you out
    perk       what the shop does for you (see main.js):
                 'quick'   right where you start: test sessions take 15 minutes, not 30
                 'maker'   named smiths: gift x1.3, and closing time is a guess until you're there
                 'balance' practical knives: +3s every test cut
                 'sharp'   sharpening heritage: cuts carry SHARP_CARRY further; free engraving
                 'calm'    forgiving staff; closed on Sundays
*/
export const SHOPS: readonly Shop[] = [
  {
    id: 'tsubaya',
    name: 'TSUBAYA',
    jp: 'つば屋',
    open: 10 * 60,
    close: 17 * 60,
    giftMul: 1,
    perk: 'quick',
    blurb: 'Where you start. Over 1,000 knives, quick 15-min tests.',
    keeper: 'Knife nut in round glasses',
    hello: 'Every steel, every grind. What shall we try?',
    snob: 1.2,
    good: ['Hm! Not bad.', 'Clean. You have done this before.'],
    bad: ['Oh dear.', 'That is not how we hold a knife.'],
    door: 'I think you have seen enough knives today.',
    color: '#c98a2b',
  },
  {
    id: 'seisuke',
    name: 'SEISUKE',
    jp: '清助刃物',
    open: 10 * 60,
    close: 18 * 60,
    giftMul: 1.3,
    perk: 'maker',
    blurb: 'Named smiths, gift x1.3, very snobby. Hours vary!',
    keeper: 'Sharp young assistant',
    hello: 'All signed by the smith. Feel that finish.',
    snob: 1.5,
    good: ['Acceptable.', 'The smith would approve.'],
    bad: ['*sharp intake of breath*', 'Please. That is a Kurosaki-class edge.'],
    door: 'We are, ah, closing early. For you.',
    color: '#3a3a4a',
  },
  {
    id: 'kamaasa',
    name: 'KAMA-ASA',
    jp: '釜浅商店',
    open: 11 * 60,
    close: 17 * 60 + 30,
    giftMul: 1,
    perk: 'balance',
    blurb: 'Since 1908. Practical, balanced: +3s every cut.',
    keeper: 'Calm lady in indigo',
    hello: 'Nothing flashy. Just knives that work.',
    snob: 0.8,
    good: ['Nicely done.', 'Good, steady hands.'],
    bad: ['Mm. Slowly, slowly.', 'Again, calmer this time.'],
    door: 'Perhaps come back after some practice?',
    color: '#2f4f8a',
  },
  {
    id: 'kamata',
    name: 'KAMATA',
    jp: 'かまた刃研社',
    open: 10 * 60,
    close: 18 * 60,
    giftMul: 1,
    perk: 'sharp',
    blurb: 'Since 1923. Razor sharp: cuts carry further. Free engraving.',
    keeper: 'Old sharpener',
    hello: 'Sharpened it myself this morning.',
    snob: 1.3,
    good: ['Hah! Good wrist.', 'You let the edge do the work.'],
    bad: ['You are crushing it, not cutting it.', 'My poor edge...'],
    door: 'Out. Before you blunt anything else.',
    color: '#8a3a2a',
  },
  {
    id: 'union',
    name: 'UNION COMMERCE',
    jp: 'ユニオン・コマース',
    open: 10 * 60,
    close: 17 * 60 + 30,
    giftMul: 1,
    perk: 'calm',
    blurb: 'Relaxed and forgiving. Closed Sundays.',
    keeper: 'Sleepy man in a cardigan',
    hello: 'Hm? Oh. Have a look. Take your time.',
    snob: 0.6,
    good: ['Oh. Very nice.', 'Huh. Good.'],
    bad: ['...zzz. Hm? Oops.', 'Never mind, never mind.'],
    door: 'I need my nap. Goodbye.',
    color: '#6a6a6a',
  },
];

/*
  The things you cut. `shape` names the outline in main.ts; `mat` is 'daikon' or 'foam'.
  Foam means a scatter of `count` styrofoam packing peanuts: light, they skitter when cut, and
  the target counts every piece on the board.
  Each test cut asks for an exact number of pieces (one of `targets`) and gives a par: cut it in
  `par` swipes or fewer for a bonus. `tier` is how hard it is (later tests reach higher tiers).
*/
export const OBJECTS: readonly ObjectDef[] = [
  { shape: 'log', mat: 'daikon', targets: [3, 4, 5], par: (pieces) => pieces - 1, tier: 0 },
  {
    shape: 'peanuts',
    mat: 'foam',
    count: 3,
    targets: [5, 6],
    par: (pieces) => pieces - 4,
    tier: 0,
  },
  { shape: 'whole', mat: 'daikon', targets: [4, 5, 6], par: (pieces) => pieces - 1, tier: 0 },
  {
    shape: 'round',
    mat: 'daikon',
    targets: [6, 8, 10],
    par: (pieces) => Math.ceil(pieces / 2),
    tier: 1,
  },
  {
    shape: 'peanuts',
    mat: 'foam',
    count: 4,
    targets: [7, 8, 9],
    par: (pieces) => pieces - 5,
    tier: 1,
  },
  {
    shape: 'peanuts',
    mat: 'foam',
    count: 5,
    targets: [9, 10, 11],
    par: (pieces) => pieces - 7,
    tier: 2,
  },
  { shape: 'round', mat: 'daikon', targets: [9, 11], par: () => 5, tier: 2 },
  { shape: 'log', mat: 'daikon', targets: [7, 9], par: (pieces) => Math.ceil(pieces / 2), tier: 2 },
];

/**
 * The days. `n` (name) and `m` (score multiplier) are the arcade's shared level fields.
 *   day     shown on the street; Sunday closes Union Commerce
 *   walk    minutes to walk to a shop (crowds at the weekend)
 *   time    seconds per test cut
 *   spin    the object turns this many radians a second, from tier 1 on
 *   tierAt  tests done before the next tier of objects joins in
 */
export const LEVELS: readonly Level[] = [
  { n: 'WEEKDAY', m: 1, day: 'TUESDAY', walk: 15, time: 11, spin: 0.05, tierAt: 2 },
  { n: 'SATURDAY', m: 1.5, day: 'SATURDAY', walk: 25, time: 9, spin: 0.15, tierAt: 1 },
  { n: 'SUNDAY', m: 2, day: 'SUNDAY', walk: 25, time: 7.5, spin: 0.3, tierAt: 1 },
];

/** What the friend says when they open the gift, by knife. */
export const REACTIONS: Record<KnifeId, string> = {
  nakiri: 'A nakiri! Vegetables will never be the same.',
  gyuto: 'Oh... another gyuto. Lovely. Now I have two.',
  bunka: 'A bunka! That k-tip is gorgeous.',
};
