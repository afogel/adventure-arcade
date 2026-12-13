// Kappaslashi's state: what a piece, a test, a purchase and the rest are, and the one `game`
// object that the rules change and the drawing reads.
import { bestScore } from '../engine/arcade';
import { need } from '../engine/dom';
import { DAY_END, DAY_START, KNIVES, LEVELS, MASTER_QUALITIES, RESPECT, SHOPS } from './data';
import type { Knife, KnifeId, Level, ObjectDef, Shop, ShopId } from './data';
import type { Pt } from './geometry';
import { REST } from './world';
import { readFound } from './combos';
import type { ComboId } from './combos';

export const best = bestScore('kappaslashi.best');

const knifeById = new Map<KnifeId, Knife>(KNIVES.map((knife) => [knife.id, knife]));
export function knifeOf(id: KnifeId): Knife {
  return need(knifeById.get(id), `knife ${id}`);
}

type Mode = 'title' | 'story' | 'street' | 'shop' | 'cut' | 'result' | 'door' | 'over';

export interface Piece {
  /** outline, in the object's own coordinates */
  poly: Pt[];
  /** where the piece has been pushed to (the cut maths uses this) */
  offsetX: number;
  offsetY: number;
  /** where it's drawn: eases toward offsetX, offsetY so pieces glide apart */
  shownX: number;
  shownY: number;
  /** a little twist and bounce that settle down (drawing only) */
  wobble: number;
  bounce: number;
  /** which thing on the board it came from (every peanut is its own family; daikon is one) */
  family: number;
  /** a packing peanut's picture (cut pieces keep their parent's) */
  look?: PeanutLook | undefined;
}

export interface PeanutLook {
  /** which picture in PEANUT_ART */
  art: number;
  /** how far the picture (and its outline) is turned, in radians */
  turn: number;
}

export interface Drag {
  id: number;
  start: Pt;
  end: Pt;
  /** recent finger positions, for the trail: x, y and the clock when it was there */
  trail: { x: number; y: number; time: number }[];
  /** pieces this swipe has already made: one straight swipe can't cut its own pieces again */
  made: Piece[];
  /** every point the finger passed through, to judge how straight the swipe was */
  path: Pt[];
}

export interface Outcome {
  ok: boolean;
  why: string;
  points: number;
  /** one thing to do better next time */
  tip: string;
}

/** One line of the respect tally: what the keeper reacted to, and by how much. */
interface Judgement {
  label: string;
  delta: number;
}

export interface Test {
  obj: ObjectDef;
  target: number;
  par: number;
  pieces: Piece[];
  angle: number;
  time: number;
  timeMax: number;
  cuts: number;
  done: Outcome | null;
  doneTime: number;
  drag: Drag | null;
  /** the area of the whole object, to spot crumbs */
  full: number;
  /** the whole second the "hurry" tick last went off at */
  lastTick: number;
  /** what the keeper thought of each thing you did this test (shown in the review) */
  judged: Judgement[];
  /** swipes that cut nothing, and swipes that wandered off their line */
  misses: number;
  wobbles: number;
  /** daikon crumbs that counted as pieces */
  crumbsCounted: number;
  /** how many separate things the latest swipe cut (peanuts: one swipe can cut several) */
  lastSwipeFamilies: number;
  /** where even cuts would go across the daikon (its own x coordinates; none for peanuts) */
  evenCuts: number[];
  /** the direction of each cut (radians), and how many seconds in the first one landed */
  cutAngles: number[];
  firstCutAt: number | null;
}

export interface Pose {
  x: number;
  y: number;
  ang: number;
  /** the blade's length (as a share of the knife's reach for REST) */
  len: number;
}

export interface StockItem {
  id: KnifeId;
  master: boolean;
}

/** The knife you went home with. */
interface Purchase {
  knife: Knife;
  shop: Shop;
  master: boolean;
  quality: number;
  respect: number;
}

interface Remark {
  text: string;
  good: boolean;
  timeLeft: number;
  /** how long it shows for, in seconds */
  life: number;
  /** the respect change it came with (0: just talking) */
  delta: number;
}

/** A gentle "how to" shown on the board: a ghost finger swiping (or chopping) across. */
interface Hint {
  x: number;
  y: number;
  timeLeft: number;
}

interface Pop {
  text: string;
  x: number;
  y: number;
  colour: string;
  timeLeft: number;
  /** seconds it lasts in all */
  life: number;
}

interface Crumb {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  timeLeft: number;
  colour: string;
  size: number;
}

interface Flash {
  start: Pt;
  end: Pt;
  timeLeft: number;
  hit: boolean;
}

export interface Game {
  mode: Mode;
  level: Level;
  /** seconds since the page loaded (never reset) */
  clock: number;
  /** the time of day, in minutes after midnight */
  minutes: number;
  /** points from test cuts so far */
  testPoints: number;
  testsDone: number;
  /** best test-session points per knife: knowing your knife adds to its score */
  mastery: Partial<Record<KnifeId, number>>;
  /** Seisuke's real closing time today (it only shows once you get there) */
  seisukeClose: number;
  seisukeKnown: boolean;
  /** the shop you're in, the knives on its counter, and whether you've asked to see others */
  shop: Shop | null;
  stock: StockItem[];
  /** the line under the street heading */
  streetSay: string;
  /** you've been out on the street today (the first time, it tells you where you are) */
  walked: boolean;
  /** you haven't walked anywhere yet today: the first shop is no walk */
  atCorner: boolean;
  /** the test session: the knife, the cuts done and the current one */
  knife: Knife;
  session: { ok: boolean; points: number; line: string }[];
  test: Test | null;
  /** each shopkeeper's respect for you (0-100), the meter's eased value, and who's banned you */
  respect: Record<ShopId, number>;
  shownRespect: number;
  banned: ShopId[];
  /** the keeper's last remark, shown while you cut */
  remark: Remark | null;
  /** the how-to ghost, after a tap that can't cut or when you haven't started */
  hint: Hint | null;
  /** where your finger just went down: a ring, so you know the board felt it */
  touch: { x: number; y: number; timeLeft: number } | null;
  /** the first test of the day has shown its how-to already */
  hinted: boolean;
  purchase: Purchase | null;
  /** today's quality (0-100) of each shop's regular knife: hidden until you've tested it there */
  quality: Record<ShopId, number>;
  /** the shops whose regular knife you've tested today (so you know its quality) */
  tested: ShopId[];
  /** the shops whose master's knife you've tested (you must try a knife before you can buy it) */
  triedMaster: ShopId[];
  /** how many clues about their master's knife each keeper has let slip today */
  clues: Record<ShopId, number>;
  /** how good each shop's master's knife is this game (shuffled each game) */
  masters: Record<ShopId, number>;
  /** which rumour and clue lines each keeper uses this game (0 to 1, rolled each game) */
  hearsay: Record<ShopId, number>;
  /** clean tests in a row (exact, par, even, no slips): each one adds to the next one's bonus */
  streak: number;
  /** the combos you've ever found, on this device */
  found: ComboId[];
  /** test sessions you've had at each shop today (their patience runs out) */
  sessionsAt: Record<ShopId, number>;
  best: number;
  /** your hand as drawn: it eases toward where it should be */
  hand: Pose;
  pops: Pop[];
  crumbs: Crumb[];
  flash: Flash | null;
  chop: { x: number; timeLeft: number } | null;
  shake: number;
  hitStop: number;
  /** 1 when the piece count just changed, easing to 0: the counter's pop */
  countPop: number;
}

export const freshRespect = (): Record<ShopId, number> => ({
  tsubaya: RESPECT.start,
  seisuke: RESPECT.start,
  kamaasa: RESPECT.start,
});

/** Deals the master's knives out to the shops at random: a different shop has the best each game. */
export function rollMasters(): Record<ShopId, number> {
  const qualities: number[] = [...MASTER_QUALITIES];
  for (let at = qualities.length - 1; at > 0; at--) {
    const other = Math.floor(Math.random() * (at + 1));
    [qualities[at], qualities[other]] = [
      need(qualities[other], 'quality'),
      need(qualities[at], 'quality'),
    ];
  }
  const [tsubaya, seisuke, kamaasa] = qualities;
  return {
    tsubaya: need(tsubaya, 'tsubaya'),
    seisuke: need(seisuke, 'seisuke'),
    kamaasa: need(kamaasa, 'kamaasa'),
  };
}

/** Today's quality of each shop's regular knife, somewhere in the shop's range. */
export function rollQuality(): Record<ShopId, number> {
  const roll = (shop: ShopId): number => {
    const [low, high] = need(
      SHOPS.find((each) => each.id === shop),
      'shop',
    ).quality;
    return Math.round(low + Math.random() * (high - low));
  };
  return { tsubaya: roll('tsubaya'), seisuke: roll('seisuke'), kamaasa: roll('kamaasa') };
}

export const game: Game = {
  mode: 'title',
  level: need(LEVELS[0], 'level 0'),
  clock: 0,
  minutes: DAY_START,
  testPoints: 0,
  testsDone: 0,
  mastery: {},
  seisukeClose: DAY_END,
  seisukeKnown: false,
  shop: null,
  stock: [],
  streetSay: '',
  walked: false,
  atCorner: true,
  knife: knifeOf('gyuto'),
  session: [],
  test: null,
  respect: freshRespect(),
  shownRespect: RESPECT.start,
  banned: [],
  remark: null,
  hint: null,
  touch: null,
  hinted: false,
  purchase: null,
  quality: { tsubaya: 0, seisuke: 0, kamaasa: 0 },
  tested: [],
  triedMaster: [],
  clues: { tsubaya: 0, seisuke: 0, kamaasa: 0 },
  masters: rollMasters(),
  hearsay: { tsubaya: Math.random(), seisuke: Math.random(), kamaasa: Math.random() },
  streak: 0,
  sessionsAt: { tsubaya: 0, seisuke: 0, kamaasa: 0 },
  best: best.read(),
  found: readFound(),
  hand: { ...REST },
  pops: [],
  crumbs: [],
  flash: null,
  chop: null,
  shake: 0,
  hitStop: 0,
  countPop: 0,
};
