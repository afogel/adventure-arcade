// Uniqlost: everything that changes while the game runs, in one place, so that every module reads and
// writes the same run, stage and people.
import { itemAt, need } from '../engine/dom';
import { bestScore } from '../engine/arcade';
import { LEVELS, MAX_HEARTS, TILE_COUNT } from './config';
import type { BagContent, ShelfKind } from './config';
import type {
  BonusItem,
  FlashSale,
  GameState,
  HeadphoneSpot,
  Her,
  Hero,
  LuckyBag,
  MarkKind,
  Particle,
  Popup,
  RushShopper,
  Shopper,
  StoreMap,
  Tile,
  Warp,
  WarpEnd,
} from './types';

export const bestStore = bestScore('uniqlost.best');

/* Positions are in tiles: (3,5) is the centre of column 3, row 5. Timers named ...T count down in seconds
   unless noted. */
export const game = {
  // the run
  gameState: 'title' as GameState,
  level: itemAt(LEVELS, 0),
  stage: 0,
  score: 0,
  hearts: MAX_HEARTS,
  runTime: 0, // counts up
  bagsOpened: [] as BagContent[], // what every lucky bag held, for the end tally
  bonusFinds: [] as ShelfKind[], // bonus items picked up
  stars: [] as boolean[], // one per stage cleared
  stageTally: '', // the last stage's points, for the next card and the end screen
  best: bestStore.read(),

  // the stage: its map and what is left on the floor
  map: null as StoreMap | null,
  grid: [] as readonly string[],
  stageTime: 0, // counts up
  tags: new Uint8Array(TILE_COUNT), // 1 where a price tag still lies, by tile index
  tagCount: 0,
  tagTotal: 0,
  tagsTaken: 0, // tags picked up
  headphoneSpots: [] as HeadphoneSpot[], // the headphones
  bonusItem: null as BonusItem | null, // a bonus sale item while it lasts
  her: null as Her | null, // Arielle, on the street
  usedBooths: new Set<number>(), // fitting-room booths he has used, by tile index
  warpEnds: [] as WarpEnd[], // both ends of every warp, for drawing
  warpByTile: new Map<number, Warp>(), // warps by the tile you step into them from
  scatterCorners: [] as (Tile | null)[], // each shopper's scatter corner

  // the New Year sale
  bags: [] as LuckyBag[],
  bagsHeld: 0, // bags he carries, unpaid
  bagsPaid: 0, // this stage, for its star
  rushT: 0, // to the sale rush
  rushDone: false,
  rushShoppers: [] as RushShopper[], // the rush's shoppers
  flash: null as FlashSale | null, // the flash sale on, if any
  nextFlashT: 0,
  sneakersT: 0, // faster (a lucky bag's sneakers)
  sweaterT: 0, // slower (a lucky bag's XL sweater)
  clogCooldownT: 0, // between "SUMIMASEN!"s
  hitThisStage: false, // caught this stage: no star for stages 1 and 4

  // the people
  hero: null as Hero | null,
  crowd: [] as Shopper[],
  hideTime: 0, // counts up while he hides in a booth
  heroHidden: false,
  phaseIndex: 0, // into PHASES
  phaseT: 0,
  headphonesT: 0, // headphones on
  bumpChain: 0, // shoppers bumped on one pair of headphones
  caughtT: 0, // the caught scene
  caughtBy: null as Shopper | null,
  invulnT: 0, // safe (blinking) after being caught
  sayCooldownT: 0, // between "say"s
  clearT: 0, // the stage-clear scene
  exitFlashT: 0, // the green flash when the exit opens

  // effects and view
  popups: [] as Popup[], // floating text
  particles: [] as Particle[],
  clock: 0, // the clock for animation, counts up
  camX: 0, // the view's top left in world pixels
  camY: 0,
  scale: 1, // CSS pixels per world pixel
  viewWidth: 1, // the view in CSS pixels
  viewHeight: 1,
  pixelRatio: 1, // device pixels per CSS pixel

  // the sounds
  tagSoundCooldownT: 0, // tags picked up in a run tick at most this often
  tagTickHigh: false, // and alternate between a high and a low tick
  sirenCooldownT: 0,

  // what the floor remembers (see floor.ts)
  distanceCache: new Map<string, Int16Array>(), // steps to a tile from every tile, for the frame
  tilesOfCache: new Map<string, Tile[]>(), // every tile of one kind, for the stage

  // first sightings (see tips.ts)
  seenMarks: new Set<MarkKind>(),
  markTip: null as { kind: MarkKind; x: number; y: number; timeLeft: number } | null, // while one is named
  markTipGap: 0, // seconds before the next

  // input
  tapMark: null as { x: number; y: number; age: number } | null, // where the last tap landed, for a little ripple
};

/** The stage's map: only asked for while a stage is on. */
export function currentMap(): StoreMap {
  return need(game.map, 'the store map');
}
/** Him: only asked for once a stage has started. */
export function currentHero(): Hero {
  return need(game.hero, 'the hero');
}
export function hasTag(tileIndex: number): boolean {
  return game.tags[tileIndex] === 1;
}
