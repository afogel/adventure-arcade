// shikattacku: the numbers and tables of the game, and the shapes of the things in it.
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t } from './i18n';

/* ---------- config ---------- */

export const W = 160,
  H = 240,
  SCALE = 4,
  MAX_SCORE = 200000;
export const PATH = 30, // stones to the torii
  STALL_STONE = 15, // the senbei stall's stone
  HEARTS = 4,
  STALL_SENBEI = 3; // crackers the stall sells you
export const GROUND_Y = 160, // the feet line
  COUPLE_X = 58, // the couple's screen x
  STONE_PX = 30; // world px per stone

export type DeerType = 'fawn' | 'doe' | 'buck';

/** How a deer type behaves (see TYPES). */
export interface DeerTraits {
  patience: number;
  bows: number;
  leash: number;
  notice: number;
  damage: number;
}

/* Deer types.
   patience: turns of patience (it falls by one each turn the deer is following you).  bows: how many bows it accepts.
   leash: how many stones from its own patch it will follow you before giving up.  notice: how close you must come.
   damage: hearts a charge costs.
   Patience shows in the scene: bowing (polite) -> looking and stamping -> the swear bubble -> rearing -> the charge. */
export const TYPES: Record<DeerType, DeerTraits> = {
  fawn: { patience: 6, bows: 2, leash: 2, notice: 1, damage: 1 },
  doe: { patience: 4, bows: 1, leash: 3, notice: 2, damage: 1 },
  buck: { patience: 3, bows: 1, leash: 4, notice: 2, damage: 2 },
};

/** How a deer type looks (see LOOKS). */
export interface DeerLooks {
  bubble: number;
  ask: number;
  reach: number;
  shadow: number;
  mapColor: string;
}

/* How each type looks, in world px above its feet: where its speech bubble and its "senbei?" ask
   sit, how tall a tap on it may land, plus its shadow's half width and its dot on the path map. */
export const LOOKS: Record<DeerType, DeerLooks> = {
  fawn: { bubble: 30, ask: 28, reach: 28, shadow: 9, mapColor: '#f0c896' },
  doe: { bubble: 35, ask: 33, reach: 33, shadow: 13, mapColor: '#d9a066' },
  buck: { bubble: 42, ask: 39, reach: 40, shadow: 13, mapColor: '#c07a3a' },
};
export const SWEAR = 'fuckin shite give me my crackersu';

/** A place to stand around the couple. */
export interface Slot {
  x: number;
  depth: number;
}

/* Where a following deer stands around the couple: x in stones (positive in front, on his side; negative
   behind, on hers) and depth (+1 in front of the path, -1 behind it). The first deer to follow you gets the
   first slot; slots are handed out again every turn, so they close up when a deer leaves. All of them stay
   on screen, so every deer that can charge can be seen and tapped. */
export const SLOTS: readonly Slot[] = [
  { x: 1.1, depth: 1 },
  { x: -1.05, depth: -1 },
  { x: 1.75, depth: -1 },
  { x: -1.6, depth: 1 },
  { x: 2.3, depth: 1 },
  { x: 2.75, depth: -1 },
  { x: 3.15, depth: 1 },
  { x: -0.55, depth: -1 },
];
export const BOW_PATIENCE = 2; // turns of patience a bow gives back (and a bowed-to deer loses none that turn)

/** A difficulty level: the arcade's name (n) and score multiplier (m), plus this game's settings. */
export interface Level extends ArcadeLevel {
  /** Crackers in the bag at the start. */
  senbei: number;
  /** Deer on the path. */
  deer: number;
  /** Share of the deer that are bucks. */
  buck: number;
}

// difficulty levels: fewer crackers, more deer and more bucks, and a bigger multiplier on the final score
export const LEVELS: readonly [Level, Level, Level] = [
  { n: t('FAWN'), m: 1, senbei: 6, deer: 12, buck: 0.18 },
  { n: t('DOE'), m: 1.5, senbei: 4, deer: 14, buck: 0.28 },
  { n: t('BUCK'), m: 2, senbei: 3, deer: 16, buck: 0.4 },
];
// how long the game is busy (input ignored) after each kind of turn, in seconds
export const BUSY_FEED = 0.55,
  BUSY_BOW = 0.5,
  BUSY_STEP = 0.32,
  BUSY_HIT = 1.45;
export const HIT_TIME = 1.4; // the knock-back animation
export const SULK_TURNS = 3; // turns a deer that gave up (or charged an empty bag) keeps away

/* ---------- types ---------- */

export type Phase = 'title' | 'play' | 'over';
export type TurnKind = 'step' | 'bow' | 'feed';
/** One of the couple: him in front, her behind. */
export type Who = 'him' | 'her';
export type DeerState = 'idle' | 'rest' | 'hungry' | 'rear' | 'fed' | 'sulk';

export interface Deer {
  type: DeerType;
  /** Its patch, in stones. */
  home: number;
  /** Where it stands now, in stones. */
  x: number;
  /** In front of (+1) or behind (-1) the path. */
  lane: number;
  state: DeerState;
  patience: number;
  bows: number;
  /** A fawn's mother. */
  mom: Deer | null;
  /** Index into SLOTS while hungry. */
  slot: number;
  /** The order it started following you in. */
  since: number;
  /** The turn it started following you on. */
  engagedOn: number;
  /** Turns left keeping away. */
  sulk: number;
  bubble: string;
  /** Seconds left on the speech bubble; 0 keeps it up until replaced. */
  bubbleTime: number;
  /** Seconds left of its charge. */
  chargeTime: number;
  /** Which side of the couple it charged from: +1 his, -1 hers. */
  chargeFrom: number;
  /** Seconds left eating. */
  eatTime: number;
  /** Fed by hand (eats from the couple's hand). */
  handFed: boolean;
  /** Eating a cracker that spilled in its charge. */
  spilled: boolean;
  /** Phase of the impatient stamping hop. */
  stamp: number;
  /** +1 facing right, -1 facing left. */
  facing: number;
  /** Seconds left of bowing back. */
  bowTime: number;
  /** Walking this frame. */
  moving: boolean;
}

/** Floating text. */
export interface Popup {
  boxed: boolean;
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

/** A bit of flying debris: a charge's spark or a hand-fed cracker's crumb. */
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface Spark extends Particle {
  color: string;
}

/** A cracker in the air from the bag to a deer. */
export interface FlyingCracker {
  fromX: number;
  fromY: number;
  to: Deer;
  /** Spilled in a charge (to the ground) rather than handed out (to the mouth). */
  spill: boolean;
  /** 0 at the bag to 1 at the deer. */
  progress: number;
}

/** A tap that waits for the current animation. */
export interface QueuedTurn {
  kind: TurnKind;
  target: Deer | undefined;
}

/** Where the crackers went, for the game-over panel. */
export interface Ledger {
  start: number;
  stall: number;
  fed: number;
  dropped: number;
  moms: number;
}

/** A charge that hit the couple, for the game-over panel. */
export interface ChargeRecord {
  type: DeerType;
  damage: number;
  stone: number;
  dropped: boolean;
}

/** A box on screen, in world px. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A speech bubble's wrapped lines and box; `tail` is the y its tail points to. */
export interface BubbleBox extends Rect {
  lines: string[];
  tail: number;
}

/** The tag over a following deer. */
export interface Tag extends Rect {
  deer: Deer;
}

/** Something drawn in depth order by its feet line. */
export interface Figure {
  y: number;
  draw: () => void;
}
