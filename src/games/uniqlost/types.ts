// Uniqlost: the shapes of the things in the game: the store maps, the people, what lies on the floor.
import type { ShelfKind, ChaseMode, BagKind } from './config';

/* ---------- the store maps (made by tools/build_uniqlost.py, in assets.js) ---------- */
/** A tile's column and row. */
export type Tile = readonly [x: number, y: number];
/** A step on the grid: one of DIRS. */
export type Direction = readonly [dx: number, dy: number];
/** The way you walk to go into a warp: up, left, down, right. */
export type WayLetter = 'U' | 'L' | 'D' | 'R';
export type RawWarpEnd = readonly [x: number, y: number, way: WayLetter];
/** Both ends of a warp, and its label (empty for a passage through the edge of the floor). */
export type RawWarp = readonly [RawWarpEnd, RawWarpEnd, string];
export interface Shelf {
  at: Tile;
  kind: ShelfKind;
}
export interface StoreMap {
  id: string;
  exitLabel: string;
  /** ROWS strings of COLS characters (the legend is under "the floor" below) */
  grid: readonly string[];
  /** where each shopper starts */
  staff: readonly Tile[];
  /** where the headphones lie */
  power: readonly Tile[];
  /** where lucky bags and bonus items can turn up */
  shelves: readonly Shelf[];
  warps?: readonly RawWarp[];
}

/* ---------- the run, the people and what lies on the floor (the state itself is in state.ts) ---------- */
/** title, card (stage intro), play, caught, clear (stage won), over */
export type GameState = 'title' | 'card' | 'play' | 'caught' | 'clear' | 'over';
/** wait (at the post), scatter, chase, scared (headphones), sulk (bumped: back to the post) */
export type ShopperMode = 'wait' | ChaseMode | 'scared' | 'sulk';

/** Anything that walks the grid. */
export interface Walker {
  x: number;
  y: number;
  dx: number;
  dy: number;
}
/** Where he has been, and which way he faced there. */
export type TrailPoint = readonly [x: number, y: number, face: number];
export interface Hero extends Walker {
  /** the way the player last asked for, taken at the next chance */
  want: Direction | null;
  /** up, left, down, right (see DIRS) */
  face: number;
  moving: boolean;
  /** walking time, for the walk cycle */
  step: number;
  startX: number;
  startY: number;
  /** where he has been: she follows it */
  trail: TrailPoint[];
  lastTile: number;
  /** the booth he hides in, by tile index */
  booth: number;
  /** tap to walk: the tiles still to walk through, and where it ends */
  route: Tile[] | null;
  target: Tile | null;
}
export interface Her {
  x: number;
  y: number;
  found: boolean;
  face: number;
  step: number;
}
export interface Shopper extends Walker {
  /** index into KINDS */
  kind: number;
  postX: number;
  postY: number;
  mode: ShopperMode;
  /** seconds left waiting at the post */
  wait: number;
  /** the way the sprite looks: -1 left, 1 right */
  face: number;
  step: number;
  /** the lost tourist: seconds left charging at him */
  charge: number;
}
export interface RushShopper extends Walker {
  /** which crowd sprite they borrow */
  look: number;
  face: number;
  step: number;
  /** seconds before they come in */
  wait: number;
}
export interface HeadphoneSpot {
  x: number;
  y: number;
  got: boolean;
}
export type BagState = 'shelf' | 'held' | 'gone';
export interface LuckyBag {
  x: number;
  y: number;
  /** shelf, held (by him), gone (to the bargain hunter) */
  state: BagState;
  content: BagKind;
}
export interface BonusItem {
  x: number;
  y: number;
  kind: ShelfKind;
  timeLeft: number;
}
export interface FlashSale {
  /** the aisle's tiles by index */
  onAisle: Set<number>;
  tiles: Tile[];
  /** the middle of the aisle */
  x: number;
  y: number;
  timeLeft: number;
}
export interface WarpEnd {
  x: number;
  y: number;
  dir: Direction;
  label: string;
}
/** A warp as seen from the tile you step into it from. */
export interface Warp {
  /** the way you walk to go in */
  dir: Direction;
  /** the other end */
  to: Tile;
  /** the way into the other end (he comes out walking the opposite way) */
  out: Direction;
}
export interface Popup {
  x: number;
  y: number;
  text: string;
  colour: string;
  age: number;
  life: number;
}
export interface Particle {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  life: number;
  age: number;
  colour: string;
}
export type MarkKind = 'tag' | 'her' | 'exit' | 'phones' | 'luck' | 'till' | 'warp' | 'bonus';
