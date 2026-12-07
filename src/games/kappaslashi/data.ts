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
  steer: number;
  chop: boolean;
  /** seconds stuck in [daikon, styrofoam peanuts] */
  stick: readonly [number, number];
  time: number;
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

/*
  The knives. Their traits are what the shopkeeper tells you, and what the cutting does:
    reach  how long a swipe can be, in board pixels: a swipe longer than the blade stops short
    steer  degrees a single-bevel blade pulls the cut off your line (clockwise)
    chop   a tap chops straight down through the whole object (tall, flat blades)
    stick  seconds the blade sticks in daikon / peanuts after a cut (thick blades wedge)
    time   seconds added to (or taken from) every test cut's timer (handling)
    gift   how good a present it is for a friend who already owns a gyuto and a yanagiba (0-100)
*/
export const KNIVES: readonly Knife[] = [
  {
    id: 'nakiri',
    name: 'NAKIRI',
    jp: '菜切',
    reach: 128,
    steer: 0,
    chop: true,
    stick: [0, 0.2],
    time: 0,
    gift: 90,
    blurb: 'Square vegetable blade. Tap to chop straight down.',
  },
  {
    id: 'gyuto',
    name: 'GYUTO',
    jp: '牛刀',
    reach: 175,
    steer: 0,
    chop: false,
    stick: [0.3, 0],
    time: 0,
    gift: 20,
    blurb: 'Long all-rounder. They already own one, though.',
  },
  {
    id: 'bunka',
    name: 'BUNKA',
    jp: '文化',
    reach: 125,
    steer: 0,
    chop: false,
    stick: [0, 0],
    time: 2,
    gift: 75,
    blurb: 'Nimble k-tip. Never sticks, +2s every cut. Short.',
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
  tooShort: -4,
  stuck: -3,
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
                 'sharp'   sharpening heritage: nothing sticks; free engraving on a gift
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
    blurb: 'Since 1923. Razor sharp, nothing sticks. Free engraving.',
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
  { shape: 'log', mat: 'daikon', targets: [2, 3, 4], par: (pieces) => pieces - 1, tier: 0 },
  {
    shape: 'peanuts',
    mat: 'foam',
    count: 2,
    targets: [3, 4],
    par: (pieces) => pieces - 2,
    tier: 0,
  },
  { shape: 'whole', mat: 'daikon', targets: [3, 4, 5], par: (pieces) => pieces - 1, tier: 0 },
  {
    shape: 'round',
    mat: 'daikon',
    targets: [4, 6, 8],
    par: (pieces) => Math.ceil(pieces / 2),
    tier: 1,
  },
  {
    shape: 'peanuts',
    mat: 'foam',
    count: 3,
    targets: [5, 6],
    par: (pieces) => pieces - 4,
    tier: 1,
  },
  {
    shape: 'peanuts',
    mat: 'foam',
    count: 4,
    targets: [6, 7, 8],
    par: (pieces) => pieces - 5,
    tier: 2,
  },
  { shape: 'round', mat: 'daikon', targets: [7, 9], par: () => 4, tier: 2 },
  { shape: 'log', mat: 'daikon', targets: [6, 8], par: (pieces) => Math.ceil(pieces / 2), tier: 2 },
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
  { n: 'WEEKDAY', m: 1, day: 'TUESDAY', walk: 15, time: 16, spin: 0, tierAt: 3 },
  { n: 'SATURDAY', m: 1.5, day: 'SATURDAY', walk: 25, time: 13, spin: 0.12, tierAt: 2 },
  { n: 'SUNDAY', m: 2, day: 'SUNDAY', walk: 25, time: 11, spin: 0.25, tierAt: 1 },
];

/** What the friend says when they open the gift, by knife. */
export const REACTIONS: Record<KnifeId, string> = {
  nakiri: 'A nakiri! Vegetables will never be the same.',
  gyuto: 'Oh... another gyuto. Lovely. Now I have two.',
  bunka: 'A bunka! That k-tip is gorgeous.',
};
