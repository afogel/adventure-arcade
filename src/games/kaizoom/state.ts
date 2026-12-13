// Kaizoom's state: what a party, a seat, a rival and the rest are, and the one `game` object that
// the rules change and the drawing reads.
import { bestScore } from '../engine/arcade';
import { itemAt } from '../engine/dom';
import type { Point } from '../engine/input';
import { BENCH_SEATS, LEVELS } from './data';
import type { Level, UpgradeId } from './data';

export const best = bestScore('kaizoom.best');

export type Mode = 'title' | 'banner' | 'load' | 'depart' | 'race' | 'finish' | 'shop' | 'over';

/**
 * Who's in the queue. Now and then a familiar face from Ariel and Arielle's earlier stops turns up:
 * the rabbi from Sumimasprint's mitzvah van, out on a day trip (happiest sat next to somebody;
 * alone, he hands out his card), or Shibuya Scramble's photobomber in his green hoodie, who throws
 * a peace sign into the shot of any camera tourist sat beside him.
 */
export type Who = 'tourist' | 'rabbi' | 'bomber';

/** A party in the queue: 1 to 3 people in matching hats. */
export interface Party {
  size: number;
  hat: string;
  /** A camera tourist (parties of 1 or 2): +coins on a rail seat. */
  camera: boolean;
  who: Who;
}

export interface Seat {
  x: number;
  y: number;
  /** At either end of its bench, by the ship's rail. */
  rail: boolean;
  /** Someone is walking to it or sitting in it. */
  taken: boolean;
  /** The hat of whoever sits there, once they've arrived. */
  hat: string | null;
  /** The hat of whoever it was given to, from the moment they're sent (for matching rows). */
  booked: string | null;
  /** game.clock when its sitter sat down (for the little drop into the seat). */
  landed: number;
  camera: boolean;
  who: Who;
}

/** Someone walking from the plank to their seat. */
interface Walker {
  seat: Seat;
  hat: string;
  camera: boolean;
  who: Who;
  from: Point;
  age: number;
  coins: number;
}

/**
 * A speck of foam, spray or confetti, in world px. On the lake (`drifts`), it's carried down the
 * screen as you sail on. `fall` is its gravity.
 */
interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fall: number;
  life: number;
  maxLife: number;
  colour: string;
  size: number;
  drifts: boolean;
}

/** A ring spreading out from a tap. */
interface Ripple {
  x: number;
  y: number;
  age: number;
  colour: string;
}

interface Pop {
  x: number;
  y: number;
  text: string;
  colour: string;
  life: number;
  maxLife: number;
  size: number;
}

/** On the lake: rocks, buoys, swan boats, and gusts of wind to catch. */
export type ObstacleKind = 'rock' | 'buoy' | 'swan' | 'gust';

export interface Obstacle {
  kind: ObstacleKind;
  x: number;
  /** Distance along the lake. */
  pos: number;
  radius: number;
  /** Sideways speed (swan boats paddle back and forth). */
  drift: number;
  hit: boolean;
  /** Already counted towards the clean-sailing streak (passed without a bump). */
  passed: boolean;
}

interface RivalShip {
  pos: number;
  speed: number;
  x: number;
  /** How far it leans into its turn, in radians (drawing only). */
  heel: number;
  /** When it filled up and left, seconds into boarding. */
  fillTime: number;
  slow: number;
  slowWait: number;
  finished: boolean;
}

export interface Game {
  mode: Mode;
  level: Level;
  /** 0-based voyage. */
  voyage: number;
  tiers: Record<UpgradeId, number>;
  wallet: number;
  /** Coins earned in total: the score before the level multiplier. */
  earned: number;
  score: number;
  best: number;
  wins: number;
  fulls: number;
  clock: number;
  modeTime: number;
  // boarding
  rows: Seat[][];
  seats: number;
  loadTime: number;
  elapsed: number;
  front: Party | null;
  queue: Party[];
  bench: (Party | null)[];
  stepWait: number;
  lock: number;
  callUps: number;
  walkers: Walker[];
  /** game.clock when the front party stepped up. */
  frontAt: number;
  hatTurn: number;
  full: boolean;
  departWait: number;
  voyageCoins: number;
  // race
  rivals: RivalShip[];
  pos: number;
  x: number;
  steer: number | null;
  /** Sideways speed (not counting the current), world px a second. */
  vx: number;
  heel: number;
  /** Has steered at all this game (the hint shows until you do). */
  steered: boolean;
  /** Rivals ahead of you, last frame (passing one cheers). */
  ahead: number;
  /** Seconds of screen shake left after a bump. */
  shake: number;
  /** Boarding combo: parties seated in a row, each within the window of the last. */
  combo: number;
  comboWait: number;
  /** Clean sailing: obstacles passed (and gusts caught) since the last bump. */
  streak: number;
  bestStreak: number;
  bestCombo: number;
  keyLeft: boolean;
  keyRight: boolean;
  boost: number;
  bump: number;
  current: number;
  currentWait: number;
  obstacles: Obstacle[];
  length: number;
  place: number;
  prize: number;
  pops: Pop[];
  specks: Speck[];
  ripples: Ripple[];
  /** The score the HUD shows, counting up to the real one. */
  shownScore: number;
  /** Distance last frame, to carry the lake's specks along with the scroll. */
  lastPos: number;
  wakeWait: number;
  overDelay: number;
}

export function freshTiers(): Record<UpgradeId, number> {
  return {
    plank: 0,
    bench: 0,
    megaphone: 0,
    tickets: 0,
    band: 0,
    sails: 0,
    rudder: 0,
    spinnaker: 0,
    hull: 0,
  };
}

export const game: Game = {
  mode: 'title',
  level: itemAt(LEVELS, 0),
  voyage: 0,
  tiers: freshTiers(),
  wallet: 0,
  earned: 0,
  score: 0,
  best: best.read(),
  wins: 0,
  fulls: 0,
  clock: 0,
  modeTime: 0,
  rows: [],
  seats: 0,
  loadTime: 30,
  elapsed: 0,
  front: null,
  queue: [],
  bench: [],
  stepWait: 0,
  lock: 0,
  callUps: 0,
  walkers: [],
  frontAt: 0,
  hatTurn: 0,
  full: false,
  departWait: 0,
  voyageCoins: 0,
  rivals: [],
  pos: 0,
  x: 80,
  steer: null,
  vx: 0,
  heel: 0,
  steered: false,
  ahead: 0,
  shake: 0,
  combo: 0,
  comboWait: 0,
  streak: 0,
  bestStreak: 0,
  bestCombo: 0,
  keyLeft: false,
  keyRight: false,
  boost: 0,
  bump: 1,
  current: 1,
  currentWait: 6,
  obstacles: [],
  length: 1500,
  place: 0,
  prize: 0,
  pops: [],
  specks: [],
  ripples: [],
  shownScore: 0,
  lastPos: 0,
  wakeWait: 0,
  overDelay: 0,
};

/** How many of the pier's waiting benches are unlocked. */
export function benchCount(): number {
  return itemAt(BENCH_SEATS, game.tiers.bench);
}
