// shikattacku: the numbers and tables of the game, and the shapes of the things in it.
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t } from './i18n';

/* ---------- config ---------- */

export const W = 160,
  H = 240,
  SCALE = 4,
  MAX_SCORE = 200000;

/* The route is a grid seen from the side: columns from Nara Station (0) east to Todaiji (PATH),
   and three lanes stacked back to front: the park, the sidewalk, the road with the marathon. */
export const PATH = 22, // columns to the Daibutsuden
  NANDAIMON = 14, // the great south gate's column
  TILE = 28, // world px per column
  COUPLE_SX = 46; // the couple's screen x when the camera has caught up
export const PARK = 0,
  SIDEWALK = 1,
  ROAD = 2;
/** Each lane's feet line, back to front. */
export const LANE_Y: readonly [number, number, number] = [94, 120, 146];
/** Each lane's band on screen: top and bottom. */
export const LANE_TOP: readonly [number, number, number] = [74, 100, 126],
  LANE_BOTTOM: readonly [number, number, number] = [100, 126, 154];
export const LANE_NAMES: readonly [string, string, string] = ['PARK', 'SIDEWALK', 'ROAD'];

export type DeerType = 'fawn' | 'doe' | 'buck';

/** How a deer type behaves (see TYPES). */
export interface DeerTraits {
  /** Turns it stands next to you, hungry, before it nibbles (a buck: before it rears to charge). */
  grace: number;
  /** Turns it stays calm after a senbei. */
  calm: number;
}

export const TYPES: Record<DeerType, DeerTraits> = {
  fawn: { grace: 2, calm: 7 },
  doe: { grace: 1, calm: 6 },
  buck: { grace: 1, calm: 5 },
};

/* What each move costs and does. */
export const THROW_COST = 2,
  SCATTER_COST = 3,
  THROW_AHEAD = 3, // columns ahead the thrown senbei land, in the park
  THROW_RANGE = 4, // hungry deer this close to where they land run for them, one per senbei
  THROW_REST = 2, // turns before you can throw again
  RUSH = 2, // tiles a hungry deer covers in a turn
  WANDER = 0.25, // chance a deer with nothing better to do ambles to a tile next to it
  SCENT_PER = 3, // each this many senbei held adds a tile to how far deer smell them
  SCATTER_PULL = 3, // extra scent range the turn after a scatter
  SHOO_PUSH = 2, // tiles a doe or fawn backs off
  SHOO_TURNS = 3, // turns it keeps away
  EAT_TURNS = 4, // turns deer eat thrown or scattered senbei
  CHARGE_REACH = 2, // an angry buck charges from this many tiles away
  CHARGE_CLOTHES = 2,
  BUMP_BACK = 3, // columns the runners push you back
  LOCK_TURNS = 4; // turns two bucks stay locked by the antlers

/** How a deer type looks: where its bubble and tag sit above its feet, its shadow and its dot on the map. */
export interface DeerLooks {
  head: number;
  shadow: number;
  mapColor: string;
}
export const LOOKS: Record<DeerType, DeerLooks> = {
  fawn: { head: 22, shadow: 8, mapColor: '#f0c896' },
  doe: { head: 28, shadow: 11, mapColor: '#d9a066' },
  buck: { head: 34, shadow: 11, mapColor: '#c07a3a' },
};
export const SWEAR = 'fuckin shite give me my crackersu';

/** What the couple is wearing, outermost first: the deer take them in this order. */
export const CLOTHES: readonly string[] = ['HAT', 'SCARF', 'JACKET', 'SWEATER', 'SHOE', 'SOCK'];

/** A difficulty level: the arcade's name (n) and score multiplier (m), plus this game's settings. */
export interface Level extends ArcadeLevel {
  /** Senbei in the stack at the start. */
  senbei: number;
  /** Deer along the route. */
  deer: number;
  /** Share of the deer that are bucks. */
  buck: number;
  /** Turns between packs of marathon runners. */
  runners: number;
  /** Pieces of clothing (see CLOTHES). */
  clothes: number;
}

// more senbei to get rid of, more deer and bucks, runners more often, fewer clothes
export const LEVELS: readonly [Level, Level, Level] = [
  { n: t('FAWN'), m: 1, senbei: 8, deer: 9, buck: 0.15, runners: 6, clothes: 5 },
  { n: t('DOE'), m: 1.5, senbei: 10, deer: 14, buck: 0.3, runners: 5, clothes: 4 },
  { n: t('BUCK'), m: 2, senbei: 12, deer: 18, buck: 0.45, runners: 4, clothes: 3 },
];
/** Seconds input waits after a turn, so each one can be seen. */
export const BUSY_TURN = 0.3,
  BUSY_HIT = 0.9;

/* ---------- types ---------- */

export type Phase = 'title' | 'intro' | 'play' | 'over';
export type Action = 'step' | 'back' | 'up' | 'down' | 'hand' | 'throw' | 'scatter' | 'shoo';
/** One of the couple: him in front, her behind. */
export type Who = 'him' | 'her';
/*  roam: minding its own business; rest: lying down (notices you only from next door);
    hungry: smells senbei and comes for you; calm: fed, sitting and eating; lured: running for thrown
    senbei; scared: shooed off; locked: antlers locked with another buck. */
export type DeerState = 'roam' | 'rest' | 'hungry' | 'calm' | 'lured' | 'scared' | 'locked';

/** A place on the grid. */
export interface Tile {
  col: number;
  lane: number;
}

export interface Deer extends Tile {
  id: number;
  type: DeerType;
  state: DeerState;
  /** Turns left calm, scared or locked. */
  timer: number;
  /** Turns until it nibbles (a buck: rears) while it stands next to you hungry. */
  bite: number;
  /** It was next to you, hungry, at the end of the last turn. */
  close: boolean;
  /** A buck that will charge, from up to CHARGE_REACH tiles away. */
  angry: boolean;
  /** Deer turns an angry buck waits before it charges: 1 when a shoo made it angry (so it
      charges at the end of the player's next turn, not this one), 0 after. */
  fuse: number;
  /** Where thrown senbei it runs for lie. */
  spot: Tile;
  /** The other buck, while locked. */
  partner: Deer | null;
  /** Turns before this buck can lock antlers again. */
  lockCooldown: number;
  /** Fed by hand: sits down with it. */
  sitting: boolean;
  /** Seconds left eating from the couple's hand. */
  handTime: number;
  /** Drawn position: x in columns, y in world px. */
  x: number;
  y: number;
  bubble: string;
  /** Seconds left on the speech bubble; 0 keeps it up until replaced. */
  bubbleTime: number;
  /** Seconds left of its charge. */
  chargeTime: number;
  /** +1 facing right, -1 facing left. */
  facing: number;
  moving: boolean;
  /** Phase of the impatient stamping hop. */
  stamp: number;
}

/** Senbei on the ground, thrown into the park. */
export interface Pile extends Tile {
  left: number;
  /** Turns until the last crumbs are gone. */
  timer: number;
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

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

/** A senbei in the air, from the couple to a deer's mouth or to the ground; x in columns, y in px. */
export interface FlyingCracker {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** 0 at the hand to 1 where it lands; starts below 0 for one thrown a moment later. */
  progress: number;
}

/** What took a piece of clothing, for the game-over panel. */
export interface LossRecord {
  piece: string;
  by: DeerType;
  col: number;
  charge: boolean;
}

/** Where the senbei went, for the game-over panel. */
export interface Ledger {
  start: number;
  handed: number;
  thrown: number;
  scattered: number;
  charged: number;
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

/** Something drawn in depth order by its feet line. */
export interface Figure {
  y: number;
  draw: () => void;
}
