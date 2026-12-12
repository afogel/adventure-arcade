// Uniqlost: game code. Built into one inline script by tools/build-games.mjs.
//
// A maze chase through a Uniqlo store in the New Year sale: he clears the price tags off each floor while the
// crowd hunts him, then runs for the exit; on the street he also has to find Arielle. Here: the state, the
// rules (stage setup, movement, the crowd's minds, pickups, the frame update), the screens between stages,
// then drawing and input. The numbers and names the rules use are in config.ts, the pixel icons in icons.ts,
// and the generated images and store maps in assets.js (tools/build_uniqlost.py).
import { beep, initAudio, muteButton } from '../engine/audio';
import { clamp, img, orDefault, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { bestScore, levelLabel, onLevelPick, reportScore } from '../engine/arcade';
import { t } from './i18n';
import {
  MAN_IMG,
  HER_IMG,
  CROWD_IMG,
  BG0_IMG,
  BG1_IMG,
  BG2_IMG,
  BG3_IMG,
  BG4_IMG,
  BG5_IMG,
  MAPS,
} from './assets.js';
import { drawIcon } from './icons';
import type { IconName } from './icons';
import {
  TILE,
  COLS,
  ROWS,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  TILE_COUNT,
  STAGE_MAPS,
  LAST_STAGE,
  STAGE_SUBTITLES,
  MAX_SCORE,
  MAX_HEARTS,
  PAR_TIME,
  STARS,
  STAR_TIME,
  STAR_POINTS,
  LEVELS,
  HERO_SPEED,
  KINDS,
  GREETER,
  BARGAIN_HUNTER,
  CART_GUY,
  LOST_TOURIST,
  PHASES,
  BONUS_AT,
  BONUS_POINTS,
  ITEM_NAMES,
  BAG_KINDS,
  BAGS_PER_STAGE,
  BAG_PAY,
  RUSH_AT,
  RUSH_SIZE,
  FLASH_FIRST,
  FLASH_EVERY,
  FLASH_LEN,
} from './config';
import type { BagContent, BagKind, ChaseMode, Level, ShelfKind } from './config';

/* ---------- small checks ---------- */
/** `value`, which the code knows is there (a missing one is a bug, so it stops the game loudly). */
function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Uniqlost: missing ${what}`);
  return value;
}
/** `list[index]`, which the code knows is in range. */
function itemAt<T>(list: ArrayLike<T>, index: number): T {
  const item = list[index];
  if (item === undefined) throw new Error(`Uniqlost: no item ${String(index)}`);
  return item;
}
function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}
function canvasById(id: string): HTMLCanvasElement {
  const element = byId(id);
  if (!(element instanceof HTMLCanvasElement)) throw new Error(`Uniqlost: #${id} is not a canvas`);
  return element;
}
function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  return need(canvas.getContext('2d'), '2d context');
}

/* ---------- the page ---------- */
const gameCanvas = canvasById('game');
const ctx = context2d(gameCanvas);
const hudCanvas = canvasById('hud');
const hudCtx = context2d(hudCanvas);
const view = byId('view');
const pad = byId('pad');
const titleScreen = byId('title');
const stageCard = byId('card');
const overScreen = byId('over');
const reduceMotion = prefersReducedMotion();
const FONT = '"Press Start 2P",monospace';
/* sprites (built by tools/build_uniqlost.py from art/sheets/): man and her 60x92 frames at 2x: front, step, right,
   left, back, cheer;  crowd 68x80 at the map's own scale: greeter, bargain hunter, cart guy, lost tourist */
const manImg = img(MAN_IMG);
const herImg = img(HER_IMG);
const crowdImg = img(CROWD_IMG);
// a frame of him or her
const FRAME_WIDTH = 60;
const FRAME_HEIGHT = 92;
const FRAME_FRONT = 0;
const FRAME_STEP = 1;
const FRAME_RIGHT = 2;
const FRAME_LEFT = 3;
const FRAME_BACK = 4;
const FRAME_CHEER = 5;
// a frame of a shopper
const CROWD_FRAME_WIDTH = 68;
const CROWD_FRAME_HEIGHT = 80;
// the store maps' floors, one per map in MAPS order
const BACKGROUNDS = [BG0_IMG, BG1_IMG, BG2_IMG, BG3_IMG, BG4_IMG, BG5_IMG].map(img);
/* Whether an image is ready to draw (until then the game draws stand-ins). */
function loaded(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 1;
}

function pickOne<T>(list: readonly T[]): T {
  return itemAt(list, Math.floor(Math.random() * list.length));
}
function randomBetween(low: number, high: number): number {
  return low + Math.random() * (high - low);
}

/* ---------- the store maps (made by tools/build_uniqlost.py, in assets.js) ---------- */
/** A tile's column and row. */
type Tile = readonly [x: number, y: number];
/** A step on the grid: one of DIRS. */
type Direction = readonly [dx: number, dy: number];
/** The way you walk to go into a warp: up, left, down, right. */
type WayLetter = 'U' | 'L' | 'D' | 'R';
type RawWarpEnd = readonly [x: number, y: number, way: WayLetter];
/** Both ends of a warp, and its label (empty for a passage through the edge of the floor). */
type RawWarp = readonly [RawWarpEnd, RawWarpEnd, string];
interface Shelf {
  at: Tile;
  kind: ShelfKind;
}
interface StoreMap {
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
// The generator writes uniqlost_maps.json as is, in this shape (JSON can't say a pair is a pair).
const STORE_MAPS = MAPS as unknown as readonly StoreMap[];

/* ---------- state ----------
   Positions are in tiles: (3,5) is the centre of column 3, row 5. Timers named ...T count down in seconds
   unless noted. */
/** title, card (stage intro), play, caught, clear (stage won), over */
type GameState = 'title' | 'card' | 'play' | 'caught' | 'clear' | 'over';
/** wait (at the post), scatter, chase, scared (headphones), sulk (bumped: back to the post) */
type ShopperMode = 'wait' | ChaseMode | 'scared' | 'sulk';

/** Anything that walks the grid. */
interface Walker {
  x: number;
  y: number;
  dx: number;
  dy: number;
}
/** Where he has been, and which way he faced there. */
type TrailPoint = readonly [x: number, y: number, face: number];
interface Hero extends Walker {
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
interface Her {
  x: number;
  y: number;
  found: boolean;
  face: number;
  step: number;
}
interface Shopper extends Walker {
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
interface RushShopper extends Walker {
  /** which crowd sprite they borrow */
  look: number;
  face: number;
  step: number;
  /** seconds before they come in */
  wait: number;
}
interface HeadphoneSpot {
  x: number;
  y: number;
  got: boolean;
}
type BagState = 'shelf' | 'held' | 'gone';
interface LuckyBag {
  x: number;
  y: number;
  /** shelf, held (by him), gone (to the bargain hunter) */
  state: BagState;
  content: BagKind;
}
interface BonusItem {
  x: number;
  y: number;
  kind: ShelfKind;
  timeLeft: number;
}
interface FlashSale {
  /** the aisle's tiles by index */
  onAisle: Set<number>;
  tiles: Tile[];
  /** the middle of the aisle */
  x: number;
  y: number;
  timeLeft: number;
}
interface WarpEnd {
  x: number;
  y: number;
  dir: Direction;
  label: string;
}
/** A warp as seen from the tile you step into it from. */
interface Warp {
  /** the way you walk to go in */
  dir: Direction;
  /** the other end */
  to: Tile;
  /** the way into the other end (he comes out walking the opposite way) */
  out: Direction;
}
interface Popup {
  x: number;
  y: number;
  text: string;
  colour: string;
  age: number;
  life: number;
}
interface Particle {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  life: number;
  age: number;
  colour: string;
}

// the run
let gameState: GameState = 'title';
let level: Level = itemAt(LEVELS, 0);
let stage = 0;
let score = 0;
let hearts = MAX_HEARTS;
let runTime = 0; // counts up
let bagsOpened: BagContent[] = []; // what every lucky bag held, for the end tally
let bonusFinds: ShelfKind[] = []; // bonus items picked up
let stars: boolean[] = []; // one per stage cleared
let stageTally = ''; // the last stage's points, for the next card and the end screen
const bestStore = bestScore('uniqlost.best');
let best = bestStore.read();

// the stage: its map and what is left on the floor
let map: StoreMap | null = null;
let grid: readonly string[] = [];
let stageTime = 0; // counts up
let tags = new Uint8Array(TILE_COUNT); // 1 where a price tag still lies, by tile index
let tagCount = 0;
let tagTotal = 0;
let tagsTaken = 0; // tags picked up
let headphoneSpots: HeadphoneSpot[] = []; // the headphones
let bonusItem: BonusItem | null = null; // a bonus sale item while it lasts
let her: Her | null = null; // Arielle, on the street
let usedBooths = new Set<number>(); // fitting-room booths he has used, by tile index
let warpEnds: WarpEnd[] = []; // both ends of every warp, for drawing
let warpByTile = new Map<number, Warp>(); // warps by the tile you step into them from
let scatterCorners: (Tile | null)[] = []; // each shopper's scatter corner

// the New Year sale
let bags: LuckyBag[] = [];
let bagsHeld = 0; // bags he carries, unpaid
let bagsPaid = 0; // this stage, for its star
let rushT = 0; // to the sale rush
let rushDone = false;
let rushShoppers: RushShopper[] = []; // the rush's shoppers
let flash: FlashSale | null = null; // the flash sale on, if any
let nextFlashT = 0;
let sneakersT = 0; // faster (a lucky bag's sneakers)
let sweaterT = 0; // slower (a lucky bag's XL sweater)
let clogCooldownT = 0; // between "SUMIMASEN!"s
let hitThisStage = false; // caught this stage: no star for stages 1 and 4

// the people
let hero: Hero | null = null;
let crowd: Shopper[] = [];
let hideTime = 0; // counts up while he hides in a booth
let heroHidden = false;
let phaseIndex = 0; // into PHASES
let phaseT = 0;
let headphonesT = 0; // headphones on
let bumpChain = 0; // shoppers bumped on one pair of headphones
let caughtT = 0; // the caught scene
let caughtBy: Shopper | null = null;
let invulnT = 0; // safe (blinking) after being caught
let sayCooldownT = 0; // between "say"s
let clearT = 0; // the stage-clear scene
let exitFlashT = 0; // the green flash when the exit opens

// effects and view
let popups: Popup[] = []; // floating text
let particles: Particle[] = [];
let clock = 0; // the clock for animation, counts up
let camX = 0; // the view's top left in world pixels
let camY = 0;
let scale = 1; // CSS pixels per world pixel
let viewWidth = 1; // the view in CSS pixels
let viewHeight = 1;
let pixelRatio = 1; // device pixels per CSS pixel

/** The stage's map: only asked for while a stage is on. */
function currentMap(): StoreMap {
  return need(map, 'the store map');
}
/** Him: only asked for once a stage has started. */
function currentHero(): Hero {
  return need(hero, 'the hero');
}
function hasTag(tileIndex: number): boolean {
  return tags[tileIndex] === 1;
}

/* ---------- sound effects ---------- */
let tagSoundCooldownT = 0; // tags picked up in a run tick at most this often
let tagTickHigh = false; // and alternate between a high and a low tick
let sirenCooldownT = 0;
/** Every sound in the game, by event. Counted down in update(). */
const sfx = {
  tag(): void {
    if (tagSoundCooldownT > 0) return;
    tagSoundCooldownT = 0.09;
    tagTickHigh = !tagTickHigh;
    beep(tagTickHigh ? 520 : 400, 0.06, 'triangle', 0.05, tagTickHigh ? 160 : -120);
  },
  item(): void {
    [880, 1175, 1568].forEach((frequency, index) => {
      beep(frequency, 0.09, 'square', 0.05, 0, index * 0.07);
    });
  },
  power(): void {
    [392, 523, 659, 784, 1047].forEach((frequency, index) => {
      beep(frequency, 0.08, 'triangle', 0.06, 0, index * 0.05);
    });
  },
  bump(chain: number): void {
    beep(660 + chain * 160, 0.1, 'square', 0.05, 500);
    beep(1500 + chain * 200, 0.12, 'triangle', 0.04, -600, 0.08);
  },
  caught(): void {
    beep(440, 0.15, 'square', 0.06, -200);
    beep(330, 0.25, 'square', 0.06, -150, 0.15);
    beep(220, 0.35, 'triangle', 0.06, -100, 0.38);
  },
  open(): void {
    beep(1568, 0.06, 'square', 0.05);
    beep(2093, 0.18, 'triangle', 0.06, 0, 0.07);
    beep(2637, 0.25, 'sine', 0.04, 0, 0.16);
  },
  clear(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((frequency, index) => {
      beep(frequency, 0.12, 'square', 0.05, 0, index * 0.09);
    });
  },
  nope(): void {
    beep(180, 0.12, 'square', 0.05, -40);
  },
  hide(): void {
    beep(300, 0.08, 'triangle', 0.05, 200);
  },
  warp(): void {
    beep(300, 0.18, 'sine', 0.05, 900);
  },
  bonus(): void {
    beep(1047, 0.08, 'triangle', 0.05);
    beep(1319, 0.1, 'triangle', 0.05, 0, 0.08);
  },
  her(): void {
    [784, 988, 1175, 1568].forEach((frequency, index) => {
      beep(frequency, 0.1, 'triangle', 0.06, 0, index * 0.08);
    });
  },
  // the crowd's hum, quicker and higher while they're scared off
  siren(scared: boolean): void {
    if (sirenCooldownT > 0) return;
    sirenCooldownT = scared ? 0.22 : 0.42;
    if (scared) {
      beep(240, 0.18, 'triangle', 0.018, 120);
    } else {
      beep(330, 0.36, 'sine', 0.012, 110);
    }
  },
};

/* ---------- the floor: what is where, and who can walk there ----------
   Grid legend (tools/uniqlost_maps.json): '#' blocked, '.' floor, 'S' start, 'E' exit, 'C' till (plain floor
   to walk on), 'H' fitting-room booth (only he fits), 'A' where Arielle may wait (street). A map's warps are
   pairs of tiles joined by an escalator or a passage through the edge of the floor: each end names the way you
   walk to go in ('U', 'L', 'D', 'R'), and you come out of the other end. Tiles are indexed y * COLS + x. */
function tileAt(x: number, y: number): string {
  return x < 0 || y < 0 || x >= COLS || y >= ROWS ? '#' : (grid[y]?.[x] ?? '#');
}
function heroCanEnter(x: number, y: number): boolean {
  const tile = tileAt(x, y);
  return tile !== '#' && !usedBooths.has(y * COLS + x);
}
function crowdCanEnter(x: number, y: number): boolean {
  const tile = tileAt(x, y);
  return tile !== '#' && tile !== 'H';
}
// up, left, down, right: the order of a walker's `face`
const DIRS: readonly Direction[] = [
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 0],
];
const DIR_BY_LETTER: Readonly<Record<WayLetter, Direction>> = {
  U: [0, -1],
  L: [-1, 0],
  D: [0, 1],
  R: [1, 0],
};
/* Steps from every tile to (targetX, targetY) over the crowd's walkable floor, warps included (-1: no way
   there), by tile index. Breadth-first; kept for the rest of the frame, as the floor and the warps don't
   change. */
let distanceCache = new Map<string, Int16Array>();
function distancesTo(targetX: number, targetY: number): Int16Array {
  const key = `${String(targetX)},${String(targetY)}`;
  const cached = distanceCache.get(key);
  if (cached) return cached;
  const steps = new Int16Array(TILE_COUNT).fill(-1);
  const queue = new Int16Array(TILE_COUNT * 2); // x, y pairs
  let head = 0;
  let tail = 0;
  steps[targetY * COLS + targetX] = 0;
  queue[tail++] = targetX;
  queue[tail++] = targetY;
  while (head < tail) {
    const x = itemAt(queue, head++);
    const y = itemAt(queue, head++);
    const here = itemAt(steps, y * COLS + x);
    // the four neighbours, then the warp out of this tile, if any
    for (let way = 0; way < 5; way++) {
      let nextX: number;
      let nextY: number;
      if (way < 4) {
        const direction = itemAt(DIRS, way);
        nextX = x + direction[0];
        nextY = y + direction[1];
      } else {
        const warp = warpByTile.get(y * COLS + x);
        if (!warp) break;
        nextX = warp.to[0];
        nextY = warp.to[1];
      }
      if (!crowdCanEnter(nextX, nextY)) continue;
      const nextIndex = nextY * COLS + nextX;
      if (itemAt(steps, nextIndex) >= 0) continue;
      steps[nextIndex] = here + 1;
      queue[tail++] = nextX;
      queue[tail++] = nextY;
    }
  }
  distanceCache.set(key, steps);
  return steps;
}
/* Every tile of one kind ('E', 'C', ...), kept for the stage. */
let tilesOfCache = new Map<string, Tile[]>();
function tilesOf(kind: string): Tile[] {
  const cached = tilesOfCache.get(kind);
  if (cached) return cached;
  const found: Tile[] = [];
  tilesOfCache.set(kind, found);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) if (grid[y]?.[x] === kind) found.push([x, y]);
  return found;
}
/* Tiles split into groups that touch, for one label per exit or row of tills. */
function touchingGroups(tiles: readonly Tile[]): Tile[][] {
  const groups: Tile[][] = [];
  const seen = new Set<string>();
  const keyOf = (tile: Tile): string => `${String(tile[0])},${String(tile[1])}`;
  for (const first of tiles) {
    if (seen.has(keyOf(first))) continue;
    const group: Tile[] = [];
    const queue: Tile[] = [first];
    seen.add(keyOf(first));
    for (let tile = queue.pop(); tile !== undefined; tile = queue.pop()) {
      group.push(tile);
      for (const other of tiles) {
        if (
          !seen.has(keyOf(other)) &&
          Math.abs(other[0] - tile[0]) + Math.abs(other[1] - tile[1]) === 1
        ) {
          seen.add(keyOf(other));
          queue.push(other);
        }
      }
    }
    groups.push(group);
  }
  return groups;
}
/* his goal: clear the tags (and, outside, find Arielle), then reach the exit */
function exitOpen(): boolean {
  return tagCount === 0 && (!her || her.found);
}
/* Where to point him: the exit once it's open; until then Arielle, the tills while he has bags to pay for,
   and the last few stragglers of tags. */
function goalTiles(): Tile[] {
  if (exitOpen()) return tilesOf('E');
  const goals: Tile[] = [];
  if (her && !her.found) goals.push([her.x, her.y]);
  if (bagsHeld > 0) for (const group of touchingGroups(tilesOf('C'))) goals.push(itemAt(group, 0));
  if (tagCount > 0 && tagCount <= 12)
    for (let index = 0; index < TILE_COUNT; index++)
      if (hasTag(index)) goals.push([index % COLS, Math.floor(index / COLS)]);
  return goals;
}

/* ---------- a stage ---------- */
function startStage(): void {
  const stageMap = itemAt(STORE_MAPS, pickOne(itemAt(STAGE_MAPS, stage)));
  map = stageMap;
  grid = stageMap.grid;
  distanceCache = new Map();
  usedBooths = new Set();
  tilesOfCache = new Map();
  const start = itemAt(tilesOf('S'), 0);
  hero = {
    x: start[0],
    y: start[1],
    dx: 0,
    dy: 0,
    want: null,
    face: 2,
    moving: false,
    step: 0,
    startX: start[0],
    startY: start[1],
    trail: [],
    lastTile: start[1] * COLS + start[0],
    booth: -1,
    route: null,
    target: null,
  };
  warpEnds = [];
  warpByTile = new Map();
  for (const rawWarp of stageMap.warps ?? []) {
    const [rawStart, rawEnd, label] = rawWarp;
    const startEnd: WarpEnd = {
      x: rawStart[0],
      y: rawStart[1],
      dir: DIR_BY_LETTER[rawStart[2]],
      label,
    };
    const endEnd: WarpEnd = { x: rawEnd[0], y: rawEnd[1], dir: DIR_BY_LETTER[rawEnd[2]], label };
    warpEnds.push(startEnd, endEnd);
    warpByTile.set(startEnd.y * COLS + startEnd.x, {
      dir: startEnd.dir,
      to: [endEnd.x, endEnd.y],
      out: endEnd.dir,
    });
    warpByTile.set(endEnd.y * COLS + endEnd.x, {
      dir: endEnd.dir,
      to: [startEnd.x, startEnd.y],
      out: startEnd.dir,
    });
  }
  // each shopper's corner for scatter: the open tile nearest each corner of the floor
  const floorCorners: Tile[] = [
    [COLS - 1, 0],
    [0, 0],
    [COLS - 1, ROWS - 1],
    [0, ROWS - 1],
  ];
  scatterCorners = floorCorners.map((corner) => {
    let nearest: Tile | null = null;
    let nearestDistance = 1e9;
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++)
        if (crowdCanEnter(x, y)) {
          const distance = Math.hypot(x - corner[0], y - corner[1]);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = [x, y];
          }
        }
    return nearest;
  });
  // a price tag on every open tile but the start: clearing them all opens the exit
  tags = new Uint8Array(TILE_COUNT);
  tagCount = 0;
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const tile = grid[y]?.[x];
      if ((tile === '.' || tile === 'C') && !(x === start[0] && y === start[1])) {
        tags[y * COLS + x] = 1;
        tagCount++;
      }
    }
  // pickups, Arielle and lucky bags take the place of a tag
  headphoneSpots = stageMap.power.map((spot) => {
    untag(spot[0], spot[1]);
    return { x: spot[0], y: spot[1], got: false };
  });
  her = null;
  bonusItem = null;
  tagsTaken = 0;
  if (stage === LAST_STAGE) {
    const waitingSpot = pickOne(tilesOf('A'));
    her = { x: waitingSpot[0], y: waitingSpot[1], found: false, face: 2, step: 0 };
    untag(waitingSpot[0], waitingSpot[1]);
  }
  bags = [];
  bagsHeld = 0;
  bagsPaid = 0;
  rushShoppers = [];
  flash = null;
  nextFlashT = FLASH_FIRST;
  sneakersT = 0;
  sweaterT = 0;
  hitThisStage = false;
  rushDone = stage === LAST_STAGE;
  rushT = itemAt(RUSH_AT, LEVELS.indexOf(level));
  // lucky bags: three per store floor, by the shelves, away from the start and from each other
  if (stage < LAST_STAGE) {
    const pool = stageMap.shelves.filter(
      (shelf) =>
        Math.abs(shelf.at[0] - start[0]) + Math.abs(shelf.at[1] - start[1]) > 6 &&
        crowdCanEnter(shelf.at[0], shelf.at[1]),
    );
    let guard = 0;
    while (bags.length < BAGS_PER_STAGE && pool.length && guard++ < 200) {
      const farFromOtherBags = pool.filter(
        (shelf) =>
          !bags.some((bag) => Math.abs(bag.x - shelf.at[0]) + Math.abs(bag.y - shelf.at[1]) < 10),
      );
      const shelf = pickOne(farFromOtherBags.length ? farFromOtherBags : pool);
      pool.splice(pool.indexOf(shelf), 1);
      bags.push({ x: shelf.at[0], y: shelf.at[1], state: 'shelf', content: drawLuckyBagContent() });
    }
    for (const bag of bags) untag(bag.x, bag.y);
  }
  tagTotal = tagCount;
  // the crowd starts at its posts and joins in a few seconds apart
  crowd = [];
  const crowdSize = itemAt(level.crowd, stage);
  const joinAfter = [1, 3, 5, 7];
  for (let kind = 0; kind < crowdSize; kind++) {
    const post = itemAt(stageMap.staff, kind);
    crowd.push({
      kind,
      x: post[0],
      y: post[1],
      postX: post[0],
      postY: post[1],
      dx: 0,
      dy: 0,
      mode: 'wait',
      wait: itemAt(joinAfter, kind),
      face: 1,
      step: 0,
      charge: 0,
    });
  }
  phaseIndex = 0;
  phaseT = itemAt(PHASES, 0).seconds;
  headphonesT = 0;
  bumpChain = 0;
  caughtT = 0;
  invulnT = 0;
  hideTime = 0;
  heroHidden = false;
  popups = [];
  particles = [];
  stageTime = 0;
  exitFlashT = 0;
  snapCam();
  showCard();
}
/* Takes a tag off tile (x, y), if there is one there, without scoring it. */
function untag(x: number, y: number): void {
  const tileIndex = y * COLS + x;
  if (hasTag(tileIndex)) {
    tags[tileIndex] = 0;
    tagCount--;
  }
}
/* What's in a lucky bag: one of BAG_KINDS by its odds. */
function drawLuckyBagContent(): BagKind {
  let totalWeight = 0;
  for (const kind of BAG_KINDS) totalWeight += kind.weight;
  let roll = Math.random() * totalWeight;
  for (const kind of BAG_KINDS) {
    roll -= kind.weight;
    if (roll <= 0) return kind;
  }
  return itemAt(BAG_KINDS, 0);
}
/* After he's caught: everyone back to the start of the stage, the tags as they are. */
function resetPositions(): void {
  const player = currentHero();
  player.x = player.startX;
  player.y = player.startY;
  player.dx = 0;
  player.dy = 0;
  player.want = null;
  player.trail = [];
  player.lastTile = player.startY * COLS + player.startX;
  heroHidden = false;
  hideTime = 0;
  const joinAfter = [1, 2.5, 4, 5.5];
  crowd.forEach((shopper, index) => {
    shopper.x = shopper.postX;
    shopper.y = shopper.postY;
    shopper.dx = 0;
    shopper.dy = 0;
    shopper.mode = 'wait';
    shopper.wait = itemAt(joinAfter, index);
    shopper.charge = 0;
  });
  if (her?.found === true) {
    her.x = player.x;
    her.y = player.y;
  }
  headphonesT = 0;
  invulnT = 1.5;
  phaseIndex = 0;
  phaseT = itemAt(PHASES, 0).seconds;
}
/* ---------- movement on the grid ----------
   Everything walks from tile centre to tile centre and turns at centres. He may reverse at any time, and a turn
   asked for just before or after a centre is taken there (the corner is cut a little, so turns feel quick). */

/* Moves a walker `distance` tiles along its way. At each tile centre it reaches, decide(walker, x, y) picks the
   way on (dx, dy); zero means it stops there. */
function advance<W extends Walker>(
  walker: W,
  distance: number,
  decide: (walker: W, tileX: number, tileY: number) => void,
): void {
  let distanceLeft = distance;
  let guard = 0;
  while (distanceLeft > 1e-6 && guard++ < 8) {
    const centreX = Math.round(walker.x);
    const centreY = Math.round(walker.y);
    if (Math.abs(walker.x - centreX) < 1e-6 && Math.abs(walker.y - centreY) < 1e-6) {
      walker.x = centreX;
      walker.y = centreY;
      decide(walker, centreX, centreY);
      if (!walker.dx && !walker.dy) return;
    }
    // the next tile centre along the way
    const nextX =
      walker.dx > 0
        ? Math.floor(walker.x + 1e-6) + 1
        : walker.dx < 0
          ? Math.ceil(walker.x - 1e-6) - 1
          : walker.x;
    const nextY =
      walker.dy > 0
        ? Math.floor(walker.y + 1e-6) + 1
        : walker.dy < 0
          ? Math.ceil(walker.y - 1e-6) - 1
          : walker.y;
    const toCentre = Math.abs(nextX - walker.x) + Math.abs(nextY - walker.y);
    const stepLength = Math.min(toCentre, distanceLeft);
    walker.x += walker.dx * stepLength;
    walker.y += walker.dy * stepLength;
    distanceLeft -= stepLength;
    if (stepLength >= toCentre - 1e-6) {
      walker.x = nextX;
      walker.y = nextY;
    }
  }
}
/* Stepping into an escalator or an edge passage from tile (tileX, tileY) going `way`: out of the other end,
   walking on if the way is open. False if there's no warp that way. */
function warpFrom(walker: Walker, tileX: number, tileY: number, way: Direction): boolean {
  const warp = warpByTile.get(tileY * COLS + tileX);
  if (!warp) return false;
  if (way[0] !== warp.dir[0] || way[1] !== warp.dir[1]) return false;
  walker.x = warp.to[0];
  walker.y = warp.to[1];
  const outX = -warp.out[0];
  const outY = -warp.out[1];
  const canEnter = walker === hero ? heroCanEnter : crowdCanEnter;
  if (canEnter(walker.x + outX, walker.y + outY)) {
    walker.dx = outX;
    walker.dy = outY;
  } else {
    walker.dx = 0;
    walker.dy = 0;
  }
  return true;
}
/* His choice at a tile centre: arriving there first (pickups, the exit), then a warp, the way the player asked
   for if it's open, or on the way he was going until a wall stops him. */
function heroDecide(player: Hero, tileX: number, tileY: number): void {
  const tileIndex = tileY * COLS + tileX;
  if (tileIndex !== player.lastTile) {
    player.lastTile = tileIndex;
    arriveAt(tileX, tileY);
    if (gameState !== 'play') return;
  }
  if (player.route && steerAlongRoute(player, tileX, tileY)) {
    // there: he stops
    player.dx = 0;
    player.dy = 0;
    return;
  }
  const want = player.want;
  const way: Direction =
    want && !heroCanEnter(tileX + want[0], tileY + want[1]) ? want : [player.dx, player.dy];
  if (warpFrom(player, tileX, tileY, way)) {
    sfx.warp();
    sparkle(tileX, tileY, 8, ['#c8a8ff', '#fff6e6']);
    player.lastTile = player.y * COLS + player.x;
    arriveAt(player.x, player.y);
    snapCam();
    return;
  }
  if (want && heroCanEnter(tileX + want[0], tileY + want[1])) {
    player.dx = want[0];
    player.dy = want[1];
  } else if (!heroCanEnter(tileX + player.dx, tileY + player.dy)) {
    player.dx = 0;
    player.dy = 0;
  }
}
/* Tap to walk: at each tile centre, the next step of the route he was given becomes the way he wants to go.
   A step to a tile that isn't next door is a warp: he walks into it. At the end of the route he stops. */
function steerAlongRoute(player: Hero, tileX: number, tileY: number): boolean {
  const route = need(player.route, 'a route');
  let next = route[0];
  while (next?.[0] === tileX && next[1] === tileY) {
    route.shift();
    next = route[0];
  }
  if (next === undefined) {
    player.route = null;
    player.target = null;
    player.want = null;
    return true;
  }
  const nextX = next[0];
  const nextY = next[1];
  if (Math.abs(nextX - tileX) + Math.abs(nextY - tileY) === 1)
    player.want = [nextX - tileX, nextY - tileY];
  else {
    const warp = warpByTile.get(tileY * COLS + tileX);
    player.want = warp ? warp.dir : null;
    if (!warp) player.route = null;
  }
  return false;
}
/** His shortest walks from one tile: steps to every tile (-1: no way there), and the tile before it. */
interface Routes {
  stepsTo: Int16Array;
  cameFrom: Int32Array;
}
/* The hero's shortest walk from (startX, startY) to every tile, warps included. */
function heroRoutesFrom(startX: number, startY: number): Routes {
  const stepsTo = new Int16Array(TILE_COUNT).fill(-1);
  const cameFrom = new Int32Array(TILE_COUNT).fill(-1);
  const queue = [startX, startY];
  let head = 0;
  stepsTo[startY * COLS + startX] = 0;
  while (head < queue.length) {
    const x = itemAt(queue, head++);
    const y = itemAt(queue, head++);
    const tileIndex = y * COLS + x;
    const next: Tile[] = DIRS.map((direction) => [x + direction[0], y + direction[1]]);
    const warp = warpByTile.get(tileIndex);
    if (warp) next.push(warp.to);
    for (const step of next) {
      const nextX = step[0];
      const nextY = step[1];
      if (!heroCanEnter(nextX, nextY)) continue;
      const nextIndex = nextY * COLS + nextX;
      if (itemAt(stepsTo, nextIndex) >= 0) continue;
      stepsTo[nextIndex] = itemAt(stepsTo, tileIndex) + 1;
      cameFrom[nextIndex] = tileIndex;
      queue.push(nextX, nextY);
    }
  }
  return { stepsTo, cameFrom };
}
/* The tiles of the walk to tile index `goal`, not counting where it starts. */
function routeTo(routes: Routes, goal: number): Tile[] {
  const route: Tile[] = [];
  for (
    let tileIndex = goal;
    tileIndex >= 0 && itemAt(routes.stepsTo, tileIndex) > 0;
    tileIndex = itemAt(routes.cameFrom, tileIndex)
  )
    route.unshift([tileIndex % COLS, Math.floor(tileIndex / COLS)]);
  return route;
}
/* A tap on tile (tapX, tapY): send him there, or to the reachable tile nearest it. If he's between two tiles,
   the route starts from whichever end is quicker, turning him round if that's the one behind him. */
function walkTo(tapX: number, tapY: number): void {
  const player = currentHero();
  const centreX = Math.round(player.x);
  const centreY = Math.round(player.y);
  // where the route may start: [x, y, how far he is from it]
  let starts: (readonly [number, number, number])[] = [
    [centreX, centreY, Math.abs(player.x - centreX) + Math.abs(player.y - centreY)],
  ];
  if (player.dx || player.dy) {
    // the tile behind him and the tile ahead
    const behindX =
      player.dx > 0
        ? Math.floor(player.x + 1e-6)
        : player.dx < 0
          ? Math.ceil(player.x - 1e-6)
          : centreX;
    const behindY =
      player.dy > 0
        ? Math.floor(player.y + 1e-6)
        : player.dy < 0
          ? Math.ceil(player.y - 1e-6)
          : centreY;
    starts = [
      [behindX, behindY, Math.abs(player.x - behindX) + Math.abs(player.y - behindY)],
      [
        behindX + player.dx,
        behindY + player.dy,
        Math.abs(player.x - behindX - player.dx) + Math.abs(player.y - behindY - player.dy),
      ],
    ];
  }
  let bestPlan: {
    cost: number;
    start: readonly [number, number, number];
    route: Tile[];
    goal: number;
  } | null = null;
  for (const start of starts) {
    if (!heroCanEnter(start[0], start[1])) continue;
    const routes = heroRoutesFrom(start[0], start[1]);
    let goal = -1;
    let goalScore = 1e9;
    for (let tileIndex = 0; tileIndex < TILE_COUNT; tileIndex++) {
      const steps = itemAt(routes.stepsTo, tileIndex);
      if (steps < 0) continue;
      // nearest reachable tile to the tap, then the shortest walk
      const closeness =
        Math.hypot((tileIndex % COLS) - tapX, Math.floor(tileIndex / COLS) - tapY) * 1000 + steps;
      if (closeness < goalScore) {
        goalScore = closeness;
        goal = tileIndex;
      }
    }
    if (goal < 0) continue;
    const cost = start[2] + itemAt(routes.stepsTo, goal);
    if (!bestPlan || cost < bestPlan.cost)
      bestPlan = { cost, start, route: routeTo(routes, goal), goal };
  }
  if (!bestPlan) return;
  const firstTile = bestPlan.start;
  // head for the route's first tile: turn round if it's behind him
  const towardX = firstTile[0] - player.x;
  const towardY = firstTile[1] - player.y;
  if (Math.abs(towardX) + Math.abs(towardY) > 1e-6) {
    player.dx = Math.sign(towardX);
    player.dy = Math.sign(towardY);
  }
  const firstStep: Tile = [firstTile[0], firstTile[1]];
  player.route = [firstStep].concat(bestPlan.route);
  player.target = [bestPlan.goal % COLS, Math.floor(bestPlan.goal / COLS)];
  player.want = null;
  if (player.dx === 0 && player.dy === 0 && steerAlongRoute(player, centreX, centreY))
    player.want = null;
}
/* The way a move faces: 0 up, 1 left, 2 down, 3 right (as DIRS). */
function faceOf(dx: number, dy: number): number {
  return dy < 0 ? 0 : dx < 0 ? 1 : dy > 0 ? 2 : 3;
}

/* ---------- the crowd ----------
   Like the maze-chase classic: each shopper heads for its own target tile, chosen by its character, and at each
   tile centre takes the way on that brings it closest (never turning back unless boxed in). */

/* A shopper's target tile, or null to wander. */
function crowdTarget(shopper: Shopper): Tile | null {
  const player = currentHero();
  const heroX = Math.round(player.x);
  const heroY = Math.round(player.y);
  if (shopper.mode === 'sulk') return [shopper.postX, shopper.postY];
  if (shopper.mode === 'scatter') return itemAt(scatterCorners, shopper.kind);
  if (heroHidden) return itemAt(scatterCorners, shopper.kind);
  switch (shopper.kind) {
    case GREETER:
      return [heroX, heroY]; // right behind him
    case BARGAIN_HUNTER: {
      // the bargain hunter only wants the lucky bags: she races him for the one nearest him. With none left
      // on the shelves, she comes after him like everyone else.
      const spots: Tile[] = bags
        .filter((bag) => bag.state === 'shelf')
        .map((bag) => [bag.x, bag.y]);
      if (!spots.length) return [heroX, heroY];
      const fromHim = distancesTo(heroX, heroY);
      let target = itemAt(spots, 0);
      let nearestDistance = 1e9;
      for (const spot of spots) {
        let distance = itemAt(fromHim, spot[1] * COLS + spot[0]);
        if (distance < 0) distance = 999;
        if (distance < nearestDistance) {
          nearestDistance = distance;
          target = spot;
        }
      }
      return target;
    }
    case CART_GUY: {
      // four tiles ahead of him, to cut him off
      const facing = itemAt(DIRS, player.face);
      let aheadX = heroX;
      let aheadY = heroY;
      for (let tiles = 0; tiles < 4; tiles++) {
        if (crowdCanEnter(aheadX + facing[0], aheadY + facing[1])) {
          aheadX += facing[0];
          aheadY += facing[1];
        } else break;
      }
      return [aheadX, aheadY];
    }
    default:
      return shopper.charge > 0 ? [heroX, heroY] : null; // LOST_TOURIST: wanders until he spots him
  }
}
/* Whether a shopper can see him: same row or column, close, nothing in between. */
function sees(shopper: Shopper): boolean {
  const player = currentHero();
  const shopperX = Math.round(shopper.x);
  const shopperY = Math.round(shopper.y);
  const heroX = Math.round(player.x);
  const heroY = Math.round(player.y);
  if (heroHidden || (shopperX !== heroX && shopperY !== heroY)) return false;
  const distance = Math.abs(shopperX - heroX) + Math.abs(shopperY - heroY);
  if (distance > 12) return false;
  const stepX = Math.sign(heroX - shopperX);
  const stepY = Math.sign(heroY - shopperY);
  for (let tiles = 1; tiles < distance; tiles++)
    if (!crowdCanEnter(shopperX + stepX * tiles, shopperY + stepY * tiles)) return false;
  return true;
}
/** A way a shopper could go on from a tile centre, and the tile it leads to. */
interface WayOn {
  way: Direction;
  to: Tile;
}
/* A shopper's choice of way at tile centre (tileX, tileY). */
function crowdDecide(shopper: Shopper, tileX: number, tileY: number): void {
  if (shopper.mode === 'sulk' && tileX === shopper.postX && tileY === shopper.postY) {
    shopper.mode = 'wait';
    shopper.wait = 1.5;
    shopper.dx = 0;
    shopper.dy = 0;
    return;
  }
  // options: the open ways on (no turning back unless boxed in), plus a warp if it's standing at one
  let options: WayOn[] = [];
  let back: WayOn | null = null;
  const warp = warpByTile.get(tileY * COLS + tileX);
  for (const way of DIRS) {
    let to: Tile | null = null;
    if (crowdCanEnter(tileX + way[0], tileY + way[1])) to = [tileX + way[0], tileY + way[1]];
    else if (warp?.dir[0] === way[0] && warp.dir[1] === way[1]) to = warp.to;
    if (!to) continue;
    if (way[0] === -shopper.dx && way[1] === -shopper.dy && (shopper.dx || shopper.dy)) {
      back = { way, to };
      continue;
    }
    options.push({ way, to });
  }
  if (!options.length) {
    if (back) options = [back];
    else {
      shopper.dx = 0;
      shopper.dy = 0;
      return;
    }
  }
  let choice: WayOn | undefined;
  if (shopper.mode === 'scared') {
    // keep away from him, give or take
    const player = currentHero();
    const fromHim = distancesTo(Math.round(player.x), Math.round(player.y));
    let farthest = -1;
    for (const option of options) {
      const distance = itemAt(fromHim, option.to[1] * COLS + option.to[0]) + Math.random() * 3;
      if (distance > farthest) {
        farthest = distance;
        choice = option;
      }
    }
  } else {
    const target = crowdTarget(shopper);
    if (target) {
      // the way that's fewest steps from the target, with a little dither to break ties
      const toTarget = distancesTo(target[0], target[1]);
      let nearest = 1e9;
      for (const option of options) {
        let distance = itemAt(toTarget, option.to[1] * COLS + option.to[0]);
        if (distance < 0) distance = 9999;
        distance += Math.random() * 0.3;
        if (distance < nearest) {
          nearest = distance;
          choice = option;
        }
      }
    } else {
      // wander: mostly straight on
      choice = options.find(
        (option) => option.way[0] === shopper.dx && option.way[1] === shopper.dy,
      );
      if (!choice || Math.random() < 0.4) choice = pickOne(options);
    }
  }
  const chosen = need(choice, 'a way on');
  shopper.dx = chosen.way[0];
  shopper.dy = chosen.way[1];
  if (shopper.dx) shopper.face = shopper.dx;
  if (!crowdCanEnter(tileX + shopper.dx, tileY + shopper.dy))
    warpFrom(shopper, tileX, tileY, chosen.way);
}
/* A rush shopper's choice at a tile centre: mostly toward the flash sale while there is one, otherwise
   wandering. They don't take warps. */
function rushShopperDecide(shopper: RushShopper, tileX: number, tileY: number): void {
  const options: Direction[] = [];
  for (const way of DIRS) {
    if (
      crowdCanEnter(tileX + way[0], tileY + way[1]) &&
      !(way[0] === -shopper.dx && way[1] === -shopper.dy && (shopper.dx || shopper.dy))
    )
      options.push(way);
  }
  if (!options.length) {
    for (const way of DIRS) if (crowdCanEnter(tileX + way[0], tileY + way[1])) options.push(way);
  }
  if (!options.length) {
    shopper.dx = 0;
    shopper.dy = 0;
    return;
  }
  let choice: Direction | undefined;
  if (flash && Math.random() < 0.8) {
    const toSale = distancesTo(flash.x, flash.y);
    let nearest = 1e9;
    for (const way of options) {
      let distance = itemAt(toSale, (tileY + way[1]) * COLS + tileX + way[0]);
      if (distance < 0) distance = 999;
      distance += Math.random() * 1.5;
      if (distance < nearest) {
        nearest = distance;
        choice = way;
      }
    }
  } else {
    choice = options.find((way) => way[0] === shopper.dx && way[1] === shopper.dy);
    if (!choice || Math.random() < 0.35) choice = pickOne(options);
  }
  const chosen = need(choice, 'a way on');
  shopper.dx = chosen[0];
  shopper.dy = chosen[1];
  if (shopper.dx) shopper.face = shopper.dx;
}

/* ---------- things that happen ---------- */
/* Points, with `text` floating up from (x, y) if given. */
function addScore(points: number, x?: number, y?: number, colour?: string, text?: string): void {
  score = Math.min(MAX_SCORE, score + points);
  if (text !== undefined && x !== undefined && y !== undefined)
    floatText(x, y, text, colour ?? '#fff6e6');
}
/* Floating text at tile (x, y), rising and fading over `life` seconds. */
function floatText(x: number, y: number, text: string, colour: string, life?: number): void {
  popups.push({ x, y, text, colour, age: 0, life: orDefault(life, 1.1) });
}
/* A burst of `count` particles in random colours from `colours` (fewer with reduced motion). */
function sparkle(x: number, y: number, count: number, colours?: readonly string[]): void {
  for (let index = 0; index < (reduceMotion ? 4 : count); index++)
    particles.push({
      x,
      y,
      velocityX: randomBetween(-3, 3),
      velocityY: randomBetween(-4, -1),
      life: randomBetween(0.4, 0.8),
      age: 0,
      colour: pickOne(colours ?? ['#ffd84a', '#fff6e6', '#ff9ab8', '#8fd14f']),
    });
}
/* Him grumbling (no more than once every 1.6 s). */
function say(text: string, colour?: string): void {
  if (sayCooldownT > 0) return;
  sayCooldownT = 1.6;
  const player = currentHero();
  floatText(player.x, player.y - 1.6, text, colour ?? '#ffb7c9', 1.4);
  sfx.nope();
}
function announceExitOpen(x: number, y: number): void {
  exitFlashT = 2.5;
  sfx.open();
  floatText(x, y - 2, t('{exit} IS OPEN!', { exit: t(currentMap().exitLabel) }), '#8fd14f', 2.2);
}
/* He reached tile (x, y): whatever is on it happens. */
function arriveAt(x: number, y: number): void {
  const tileIndex = y * COLS + x;
  if (hasTag(tileIndex)) {
    tags[tileIndex] = 0;
    tagCount--;
    tagsTaken++;
    addScore(flash?.onAisle.has(tileIndex) === true ? 20 : 10);
    sfx.tag();
    if (BONUS_AT.includes(tagsTaken)) spawnBonus();
    if (tagCount === 0) {
      addScore(1000, x, y - 1, '#ffd84a', t('EVERY TAG! +1000'));
      if (exitOpen()) announceExitOpen(x, y);
      else floatText(x, y - 2, t('NOW FIND ARIELLE!'), '#ff9ad8', 2);
    }
  }
  for (const spot of headphoneSpots) {
    if (!spot.got && spot.x === x && spot.y === y) {
      spot.got = true;
      addScore(50);
      putOnHeadphones(x, y);
    }
  }
  for (const bag of bags) {
    if (bag.state === 'shelf' && bag.x === x && bag.y === y) {
      bag.state = 'held';
      bagsHeld++;
      bagsOpened.push(bag.content.id);
      addScore(100);
      sfx.bonus();
      sparkle(x, y, 16, ['#e23b4e', '#ffd84a', '#fff6e6']);
      floatText(
        x,
        y - 1.2,
        t('LUCKY BAG: {item}', { item: bag.content.name }),
        bag.content.id === 'dud' ? '#ffb0b0' : '#ffd84a',
        1.8,
      );
      if (bag.content.id === 'phones') putOnHeadphones(x, y);
      else if (bag.content.id === 'speed') sneakersT = 7;
      else if (bag.content.id === 'heart') {
        if (hearts < MAX_HEARTS) hearts++;
        else addScore(500, x, y - 2.2, '#ffd84a', t('FULL HEARTS +500'));
      } else sweaterT = 5;
      if (bagsHeld === 1) floatText(x, y - 2.4, t('PAY AT A TILL!'), '#8fd14f', 1.8);
    }
  }
  if (bagsHeld > 0 && tileAt(x, y) === 'C') {
    const pay = BAG_PAY * bagsHeld;
    bagsPaid += bagsHeld;
    addScore(
      pay,
      x,
      y - 1,
      '#8fd14f',
      t(bagsHeld > 1 ? 'PAID FOR {n} BAGS +{pay}' : 'PAID FOR {n} BAG +{pay}', {
        n: bagsHeld,
        pay,
      }),
    );
    bagsHeld = 0;
    sfx.open();
    sparkle(x, y, 16, ['#ffd84a', '#fff6e6']);
  }
  if (bonusItem?.x === x && bonusItem.y === y) {
    const bonusPoints = itemAt(BONUS_POINTS, stage);
    addScore(
      bonusPoints,
      x,
      y - 1,
      '#ffd84a',
      `${ITEM_NAMES[bonusItem.kind]} +${String(bonusPoints)}`,
    );
    sfx.item();
    sparkle(x, y, 14);
    bonusFinds.push(bonusItem.kind);
    bonusItem = null;
  }
  const tile = tileAt(x, y);
  if (tile === 'E') {
    if (exitOpen()) {
      if (bagsHeld > 0) {
        floatText(x, y - 2.6, t('BEEP! UNPAID BAGS STAY HERE'), '#ff7a8a', 2.4);
        bagsHeld = 0;
      }
      stageClear();
    } else say(tagCount > 0 ? t('{n} TAGS LEFT!', { n: tagCount }) : t('FIND ARIELLE!'), '#ff7a8a');
  }
  if (her && !her.found && her.x === x && her.y === y) {
    her.found = true;
    addScore(500, x, y - 1, '#ff9ad8', t('FOUND HER! +500'));
    sfx.her();
    sparkle(x, y, 20, ['#ff9ad8', '#ffd84a', '#fff6e6']);
    currentHero().trail = [];
    if (exitOpen()) announceExitOpen(x, y);
    else floatText(x, y - 2, t('NOW CLEAR THE TAGS!'), '#ffd84a', 2);
  }
  if (tile === 'H' && !usedBooths.has(tileIndex)) {
    heroHidden = true;
    hideTime = 0;
    currentHero().booth = tileIndex;
    sfx.hide();
    floatText(x, y - 1.4, t('HIDING...'), '#c8a8ff', 1);
  }
}
/* Headphones on: he can't hear the crowd, and they're scared of him (turning around). */
function putOnHeadphones(x: number, y: number): void {
  headphonesT = level.power;
  bumpChain = 0;
  sfx.power();
  floatText(x, y - 1.2, t("CAN'T HEAR YOU!"), '#7fd0ff', 1.4);
  for (const shopper of crowd) {
    if (shopper.mode !== 'sulk') {
      if (shopper.mode === 'chase' || shopper.mode === 'scatter') {
        shopper.dx = -shopper.dx;
        shopper.dy = -shopper.dy;
      }
      shopper.mode = shopper.mode === 'wait' ? 'wait' : 'scared';
    }
  }
}
/* A flash sale on one aisle: its tags count double, and the rush heads for it. The aisle is the best of a
   dozen tries: a run of up to nine open tiles across or down through a random tag, with the most tags on it. */
function startFlashSale(): void {
  const tagged: number[] = [];
  for (let tileIndex = 0; tileIndex < TILE_COUNT; tileIndex++)
    if (hasTag(tileIndex)) tagged.push(tileIndex);
  if (tagged.length < 6) return;
  let aisle: Tile[] | null = null;
  let aisleTags = 0;
  const acrossAndDown: Direction[] = [
    [1, 0],
    [0, 1],
  ];
  for (let attempt = 0; attempt < 12; attempt++) {
    const origin = pickOne(tagged);
    const originX = origin % COLS;
    const originY = Math.floor(origin / COLS);
    for (const direction of acrossAndDown) {
      const run: Tile[] = [[originX, originY]];
      for (let offset = 1; offset <= 4; offset++) {
        const x = originX + direction[0] * offset;
        const y = originY + direction[1] * offset;
        if (tileAt(x, y) === '#') break;
        run.push([x, y]);
      }
      for (let offset = 1; offset <= 4; offset++) {
        const x = originX - direction[0] * offset;
        const y = originY - direction[1] * offset;
        if (tileAt(x, y) === '#') break;
        run.unshift([x, y]);
      }
      const tagsOnRun = run.filter((tile) => hasTag(tile[1] * COLS + tile[0])).length;
      if (tagsOnRun > aisleTags) {
        aisleTags = tagsOnRun;
        aisle = run;
      }
    }
  }
  if (!aisle) return;
  const onAisle = new Set<number>();
  for (const tile of aisle) onAisle.add(tile[1] * COLS + tile[0]);
  const middle = itemAt(aisle, Math.floor(aisle.length / 2));
  flash = { onAisle, tiles: aisle, x: middle[0], y: middle[1], timeLeft: FLASH_LEN };
  floatText(middle[0], middle[1] - 1.5, t('FLASH SALE! 50% OFF'), '#ff7ad0', 2);
  sfx.bonus();
}
/* Doors open: a crowd of sale shoppers pours in at the entrance, one after another. */
function startRush(): void {
  rushDone = true;
  const entrances = tilesOf('E');
  const count = itemAt(RUSH_SIZE, LEVELS.indexOf(level));
  for (let index = 0; index < count; index++) {
    const entrance = itemAt(entrances, index % entrances.length);
    rushShoppers.push({
      x: entrance[0],
      y: entrance[1],
      dx: 0,
      dy: 0,
      look: index % 4,
      face: 1,
      step: 0,
      wait: index * 0.9,
    });
  }
  const door = itemAt(entrances, 0);
  floatText(door[0], door[1] - 2, t('DOORS OPEN! SALE RUSH!'), '#ff7ad0', 2.4);
  sfx.caught();
}
/* Like a bonus fruit: a sale item turns up by a shelf, away from him, for ten seconds. */
function spawnBonus(): void {
  const player = currentHero();
  const heroX = Math.round(player.x);
  const heroY = Math.round(player.y);
  const spots = currentMap().shelves.filter(
    (shelf) =>
      Math.abs(shelf.at[0] - heroX) + Math.abs(shelf.at[1] - heroY) > 5 &&
      crowdCanEnter(shelf.at[0], shelf.at[1]),
  );
  if (!spots.length) return;
  const shelf = pickOne(spots);
  bonusItem = { x: shelf.at[0], y: shelf.at[1], kind: shelf.kind, timeLeft: 10 };
  floatText(shelf.at[0], shelf.at[1] - 1.4, t('SALE!'), '#ffd84a', 1.6);
  sfx.bonus();
}
/* Out of the booth onto the open floor beside it, trying down, right, up, left. Never into another booth
   (standing in one he didn't walk into wouldn't hide him): with only booths around he stays put. */
function kickOutOfBooth(): void {
  const player = currentHero();
  const centreX = Math.round(player.x);
  const centreY = Math.round(player.y);
  for (let attempt = 0; attempt < 4; attempt++) {
    const direction = itemAt(DIRS, (attempt + 2) % 4);
    const x = centreX + direction[0];
    const y = centreY + direction[1];
    if (heroCanEnter(x, y) && tileAt(x, y) !== 'H') {
      player.x = x;
      player.y = y;
      player.dx = 0;
      player.dy = 0;
      player.lastTile = y * COLS + x;
      return;
    }
  }
}
/* A shopper caught him: a heart gone, and his bags and power-ups with it. */
function caughtBySomeone(shopper: Shopper): void {
  gameState = 'caught';
  caughtT = 1.8;
  caughtBy = shopper;
  hearts--;
  hitThisStage = true;
  sfx.caught();
  const player = currentHero();
  player.dx = 0;
  player.dy = 0;
  if (bagsHeld > 0) {
    floatText(player.x, player.y - 2.4, t('DROPPED THE LUCKY BAGS!'), '#ff7a8a', 1.8);
    bagsHeld = 0;
  }
  sweaterT = 0;
  sneakersT = 0;
}

/* ---------- the loop ---------- */
function update(deltaSeconds: number): void {
  clock += deltaSeconds;
  tickEffects(deltaSeconds);
  if (gameState === 'play') updateMarkTip(deltaSeconds);
  if (gameState === 'caught') {
    caughtT -= deltaSeconds;
    if (caughtT <= 0) {
      if (hearts <= 0) gameOver(false);
      else {
        resetPositions();
        gameState = 'play';
      }
    }
    return;
  }
  if (gameState === 'clear') {
    clearT -= deltaSeconds;
    if (clearT <= 0) nextStage();
    return;
  }
  if (gameState !== 'play') return;
  stageTime += deltaSeconds;
  runTime += deltaSeconds;
  distanceCache = new Map(); // everyone moves: last frame's distances are stale
  tickStageTimers(deltaSeconds);
  tickCrowdPhase(deltaSeconds);
  if (!moveHero(deltaSeconds)) return; // he made it out of the open exit
  moveHer(deltaSeconds);
  moveCrowd(deltaSeconds);
  moveRushShoppers(deltaSeconds);
  bargainHunterGrabsBags();
  if (!checkRunIns()) return;
  followCam(deltaSeconds);
}
/* Cooldowns, floating text and particles: these run on every screen. */
function tickEffects(deltaSeconds: number): void {
  if (tagSoundCooldownT > 0) tagSoundCooldownT -= deltaSeconds;
  if (sirenCooldownT > 0) sirenCooldownT -= deltaSeconds;
  if (sayCooldownT > 0) sayCooldownT -= deltaSeconds;
  if (exitFlashT > 0) exitFlashT -= deltaSeconds;
  for (let index = popups.length - 1; index >= 0; index--) {
    const popup = itemAt(popups, index);
    popup.age += deltaSeconds;
    if (popup.age > popup.life) popups.splice(index, 1);
  }
  for (let index = particles.length - 1; index >= 0; index--) {
    const particle = itemAt(particles, index);
    particle.age += deltaSeconds;
    particle.x += particle.velocityX * deltaSeconds;
    particle.y += particle.velocityY * deltaSeconds;
    particle.velocityY += 9 * deltaSeconds; // gravity, in tiles/s²
    if (particle.age > particle.life) particles.splice(index, 1);
  }
  glintBags(deltaSeconds);
}
/* A glint now and then rising off each lucky bag still on its shelf: about 2.4 a second per bag. */
function glintBags(deltaSeconds: number): void {
  if (reduceMotion || !map) return; // only where the floor is drawn
  for (const bag of bags) {
    if (bag.state === 'shelf' && Math.random() < 2.4 * deltaSeconds)
      particles.push({
        x: bag.x + randomBetween(-0.4, 0.4),
        y: bag.y - 0.4,
        velocityX: 0,
        velocityY: -1,
        life: 0.5,
        age: 0,
        colour: '#ffd84a',
      });
  }
}
/* The stage's clocks: power-ups running out, the sale rush, flash sales. */
function tickStageTimers(deltaSeconds: number): void {
  if (invulnT > 0) invulnT -= deltaSeconds;
  if (bonusItem) {
    bonusItem.timeLeft -= deltaSeconds;
    if (bonusItem.timeLeft <= 0) bonusItem = null;
  }
  if (sneakersT > 0) sneakersT -= deltaSeconds;
  if (sweaterT > 0) sweaterT -= deltaSeconds;
  if (clogCooldownT > 0) clogCooldownT -= deltaSeconds;
  if (!rushDone) {
    rushT -= deltaSeconds;
    if (rushT <= 0) startRush();
  }
  if (stage < LAST_STAGE) {
    if (flash) {
      flash.timeLeft -= deltaSeconds;
      if (flash.timeLeft <= 0) flash = null;
    } else {
      nextFlashT -= deltaSeconds;
      if (nextFlashT <= 0) {
        nextFlashT = FLASH_EVERY;
        startFlashSale();
      }
    }
  }
}
/* The headphones running out, and the scatter/chase rhythm, which pauses while they're on. Changing phase turns
   everyone around, so the player can see it happen. */
function tickCrowdPhase(deltaSeconds: number): void {
  sfx.siren(headphonesT > 0);
  if (headphonesT > 0) {
    headphonesT -= deltaSeconds;
    if (headphonesT <= 0)
      for (const shopper of crowd) {
        if (shopper.mode === 'scared') shopper.mode = itemAt(PHASES, phaseIndex).mode;
      }
  } else {
    phaseT -= deltaSeconds;
    if (phaseT <= 0 && phaseIndex < PHASES.length - 1) {
      phaseIndex++;
      phaseT = itemAt(PHASES, phaseIndex).seconds;
      for (const shopper of crowd) {
        if (shopper.mode === 'chase' || shopper.mode === 'scatter') {
          shopper.mode = itemAt(PHASES, phaseIndex).mode;
          if (shopper.dx || shopper.dy) {
            shopper.dx = -shopper.dx;
            shopper.dy = -shopper.dy;
          }
        }
      }
    }
  }
}
/* Him, for one frame. False if the stage stopped being played on the way (he reached the open exit). */
function moveHero(deltaSeconds: number): boolean {
  const player = currentHero();
  const startX = player.x;
  const startY = player.y;
  const want = player.want;
  if (want?.[0] === -player.dx && want[1] === -player.dy && (player.dx || player.dy)) {
    // turning back: at once
    player.dx = want[0];
    player.dy = want[1];
  } else if (want && (player.dx || player.dy) && (want[0] !== player.dx || want[1] !== player.dy)) {
    // cornering: a turn asked for within a third of a tile of a centre snaps him to it, to turn below
    const centreX = Math.round(player.x);
    const centreY = Math.round(player.y);
    if (
      Math.abs(player.x - centreX) + Math.abs(player.y - centreY) < 0.34 &&
      heroCanEnter(centreX + want[0], centreY + want[1])
    ) {
      player.x = centreX;
      player.y = centreY;
      player.dx = 0;
      player.dy = 0;
    }
  }
  if (!player.dx && !player.dy && (want || player.route)) {
    // standing still with somewhere to go: decide now
    const centreX = Math.round(player.x);
    const centreY = Math.round(player.y);
    player.x = centreX;
    player.y = centreY;
    heroDecide(player, centreX, centreY);
    if (gameState !== 'play') return false;
  }
  if (heroHidden) {
    // a booth hides him until he steps out, or for four seconds
    hideTime += deltaSeconds;
    const boothX = player.booth % COLS;
    const boothY = Math.floor(player.booth / COLS);
    if (Math.abs(player.x - boothX) + Math.abs(player.y - boothY) > 0.4) {
      heroHidden = false;
      usedBooths.add(player.booth);
    } else if (hideTime > 4) {
      floatText(player.x, player.y - 1.4, t('ALL DONE IN THERE?'), '#c8a8ff', 1.3);
      heroHidden = false;
      usedBooths.add(player.booth);
      kickOutOfBooth();
    }
  }
  // the rush's shoppers get in his way
  const clog = rushShoppers.some(
    (shopper) =>
      shopper.wait <= 0 &&
      Math.abs(shopper.x - player.x) < 0.7 &&
      Math.abs(shopper.y - player.y) < 0.7,
  );
  if (clog && clogCooldownT <= 0) {
    clogCooldownT = 2;
    floatText(player.x, player.y - 1.5, t('SUMIMASEN!'), '#fff6e6', 0.9);
  }
  const speed =
    HERO_SPEED *
    (sneakersT > 0 ? 1.35 : 1) *
    (sweaterT > 0 ? 0.7 : 1) *
    (1 - 0.06 * bagsHeld) *
    (clog ? 0.55 : 1);
  if (sneakersT > 0 && player.moving && !reduceMotion && Math.random() < 0.5)
    particles.push({
      x: player.x - player.dx * 0.4,
      y: player.y + 0.3,
      velocityX: -player.dx * 2,
      velocityY: -0.5,
      life: 0.3,
      age: 0,
      colour: '#fff6e6',
    });
  advance(player, speed * deltaSeconds, heroDecide);
  if (gameState !== 'play') return false;
  player.moving = Math.abs(player.x - startX) + Math.abs(player.y - startY) > 1e-4;
  if (player.moving) {
    // face the way he moved (a warp jumps far: then the way he's going)
    const movedX = player.x - startX;
    const movedY = player.y - startY;
    if (Math.abs(movedX) + Math.abs(movedY) < 1.5) player.face = faceOf(movedX, movedY);
    else player.face = faceOf(player.dx, player.dy);
    player.step += deltaSeconds;
    const last = player.trail[player.trail.length - 1];
    if (!last || Math.abs(last[0] - player.x) + Math.abs(last[1] - player.y) >= 0.1) {
      player.trail.push([player.x, player.y, player.face]);
      if (player.trail.length > 40) player.trail.shift();
    }
  }
  return true;
}
/* Her, once found: a dozen trail points behind him. */
function moveHer(deltaSeconds: number): void {
  if (her?.found !== true) return;
  const trail = currentHero().trail;
  const trailIndex = trail.length - 12;
  if (trailIndex < 0) return;
  const spot = itemAt(trail, trailIndex);
  if (Math.abs(spot[0] - her.x) + Math.abs(spot[1] - her.y) > 1e-4) {
    her.step += deltaSeconds;
    her.face = spot[2];
  }
  her.x = spot[0];
  her.y = spot[1];
}
/* The crowd. The greeter gets pushier as the tags run out; the lost tourist charges when he sees him. */
function moveCrowd(deltaSeconds: number): void {
  const speed = level.speed + 0.2 * stage;
  const tagsLeft = tagCount / Math.max(1, tagTotal);
  for (const shopper of crowd) {
    if (shopper.mode === 'wait') {
      shopper.wait -= deltaSeconds;
      shopper.step += deltaSeconds * 0.3;
      if (shopper.wait <= 0)
        shopper.mode = headphonesT > 0 ? 'scared' : itemAt(PHASES, phaseIndex).mode;
      continue;
    }
    if (shopper.kind === LOST_TOURIST) {
      if (sees(shopper)) {
        if (shopper.charge <= 0) floatText(shopper.x, shopper.y - 1.6, '!', '#5ac8ff', 0.8);
        shopper.charge = 1.5;
      } else if (shopper.charge > 0) shopper.charge -= deltaSeconds;
    }
    let shopperSpeed = shopper.mode === 'scared' ? 2.4 : shopper.mode === 'sulk' ? 9 : speed;
    if (shopper.kind === GREETER && shopper.mode !== 'scared' && shopper.mode !== 'sulk') {
      if (tagsLeft < 0.1) {
        shopperSpeed *= 1.15;
        if (shopper.mode === 'scatter') shopper.mode = 'chase';
      } else if (tagsLeft < 0.25) shopperSpeed *= 1.07;
    }
    if (shopper.kind === LOST_TOURIST && shopper.charge > 0 && shopper.mode === 'chase')
      shopperSpeed *= 1.3;
    const startX = shopper.x;
    const startY = shopper.y;
    advance(shopper, shopperSpeed * deltaSeconds, crowdDecide);
    if (Math.abs(shopper.x - startX) + Math.abs(shopper.y - startY) > 1e-4)
      shopper.step += deltaSeconds;
  }
}
function moveRushShoppers(deltaSeconds: number): void {
  for (const shopper of rushShoppers) {
    if (shopper.wait > 0) {
      shopper.wait -= deltaSeconds;
      continue;
    }
    const startX = shopper.x;
    const startY = shopper.y;
    advance(shopper, 2.6 * deltaSeconds, rushShopperDecide);
    if (Math.abs(shopper.x - startX) + Math.abs(shopper.y - startY) > 1e-4)
      shopper.step += deltaSeconds;
  }
}
/* The bargain hunter beats him to a bag: it's gone. */
function bargainHunterGrabsBags(): void {
  for (const shopper of crowd) {
    if (shopper.kind !== BARGAIN_HUNTER || shopper.mode === 'sulk' || shopper.mode === 'scared')
      continue;
    for (const bag of bags) {
      if (
        bag.state === 'shelf' &&
        Math.abs(shopper.x - bag.x) + Math.abs(shopper.y - bag.y) < 0.3
      ) {
        bag.state = 'gone';
        floatText(bag.x, bag.y - 1.4, t('SOLD OUT!'), '#ff7ad0', 1.6);
        sfx.nope();
      }
    }
  }
}
/* Run-ins with the crowd: a scared shopper bumped away scores (doubling along a chain), anyone else catches
   him. False if he was caught. */
function checkRunIns(): boolean {
  const player = currentHero();
  for (const shopper of crowd) {
    if (shopper.mode === 'sulk') continue;
    if (Math.abs(shopper.x - player.x) < 0.6 && Math.abs(shopper.y - player.y) < 0.6) {
      if (shopper.mode === 'scared') {
        bumpChain++;
        const points = 200 * Math.pow(2, Math.min(3, bumpChain - 1));
        shopper.mode = 'sulk';
        addScore(
          points,
          shopper.x,
          shopper.y - 1.4,
          '#7fd0ff',
          t('NO THANKS! +{n}', { n: points }),
        );
        sfx.bump(bumpChain);
        sparkle(shopper.x, shopper.y - 0.5, 10, ['#7fd0ff', '#fff6e6']);
      } else if (invulnT <= 0 && !heroHidden) {
        caughtBySomeone(shopper);
        return false;
      }
    }
  }
  return true;
}

/* ---------- from stage to stage ---------- */
/* He's out: the stage's points, its star, and on the street the win. The next stage follows in clearT. */
function stageClear(): void {
  gameState = 'clear';
  clearT = 3.2;
  const stagePoints = 1000 * (stage + 1);
  const timePoints = Math.max(0, Math.round((PAR_TIME - stageTime) * 20));
  addScore(stagePoints + timePoints);
  stageTally = t('STAGE {n} CLEAR +{stage}<br>TIME BONUS +{time}', {
    n: stage + 1,
    stage: stagePoints,
    time: timePoints,
  });
  // stage 2's star is for paying for every bag, stage 3's for its time, the others' for not getting caught
  const star =
    stage === 1 ? bagsPaid >= BAGS_PER_STAGE : stage === 2 ? stageTime < STAR_TIME : !hitThisStage;
  stars.push(star);
  const starText = itemAt(STARS, stage);
  if (star) {
    addScore(STAR_POINTS);
    stageTally += `<br>&#9733; ${starText} +${String(STAR_POINTS)}`;
  } else stageTally += t('<br>NO STAR ({star})', { star: starText });
  sfx.clear();
  const player = currentHero();
  sparkle(player.x, player.y - 0.5, 30);
  floatText(
    player.x,
    player.y - 2,
    stage === LAST_STAGE ? t('HOME FREE!') : t('STAGE CLEAR!'),
    '#ffd84a',
    3,
  );
  if (stage === LAST_STAGE) {
    const heartPoints = hearts * 1000;
    addScore(5000 + heartPoints);
    stageTally += t('<br>WIN +5000 &middot; HEARTS +{n}', { n: heartPoints });
  }
}
function nextStage(): void {
  if (stage >= LAST_STAGE) {
    gameOver(true);
    return;
  }
  stage++;
  startStage();
}
function startGame(): void {
  initAudio();
  titleScreen.hidden = true;
  overScreen.hidden = true;
  stage = 0;
  score = 0;
  hearts = MAX_HEARTS;
  runTime = 0;
  stageTally = '';
  bonusFinds = [];
  bagsOpened = [];
  stars = [];
  seenMarks = new Set();
  markTip = null;
  startStage();
}
/* A change of screen: the arrow pad shows only while playing, which changes the layout. */
function setState(state: GameState): void {
  gameState = state;
  padLayout();
}
/* The card before each stage: last stage's tally, then what this one asks of him. */
function showCard(): void {
  setState('card');
  const exitLabel = t(currentMap().exitLabel);
  byId('cardTitle').textContent = t('STAGE {n} OF 4', { n: stage + 1 });
  byId('cardSub').textContent = itemAt(STAGE_SUBTITLES, stage);
  let text =
    stage < LAST_STAGE
      ? t('Clear all {n} price tags.<br>Then the {exit} opens: run!', {
          n: tagTotal,
          exit: exitLabel,
        })
      : t('Find Arielle and clear all {n} tags.<br>Then catch the {exit}!', {
          n: tagTotal,
          exit: exitLabel,
        });
  if (stage < LAST_STAGE) text += t('<br><span class="r">3 lucky bags</span>: pay at a till!');
  if (stage === 0) text += t('<br>Tap anywhere to walk there, or use the arrows.');
  text += `<br><span class="y">&#9733; ${itemAt(STARS, stage)}</span>`;
  if (stageTally) text = `<span class="g">${stageTally}</span><br><br>${text}`;
  byId('cardText').innerHTML = text;
  const kinds: MarkKind[] = ['tag'];
  if (her) kinds.push('her');
  kinds.push('exit', 'phones');
  if (stage < LAST_STAGE) kinds.push('luck', 'till');
  if (warpEnds.length) kinds.push('warp');
  byId('cardKey').innerHTML = keyHtml(kinds);
  drawGoals(context2d(canvasById('cardGoals')), 600, 80, 2);
  stageCard.hidden = false;
}
/* GO: from the card into the stage. */
function dismissCard(): void {
  if (gameState !== 'card') return;
  initAudio();
  stageCard.hidden = true;
  setState('play');
}
/* The run is over: the level's multiplier, the arcade and the best score are told, and the end screen shows. */
function gameOver(won: boolean): void {
  setState('over');
  score = Math.min(MAX_SCORE, Math.round(score * level.m));
  reportScore(score);
  if (score > best) {
    best = score;
    bestStore.save(best);
  }
  showOverScreen(won);
}
/* Where Arielle had got to while he was lost: at the sushi belt (Kaiten Chomp), or doing a good deed
   for a lost tourist (Sumimasprint). Picked by the run's time, so no extra random draw. */
const WHERE_SHE_WAS: readonly string[] = [
  'SHE WAS AT THE SUSHI BELT. ONE MORE PLATE.',
  'SHE WAS SHOWING A LOST TOURIST THE WAY.',
];
function whereSheWas(): string {
  return t(itemAt(WHERE_SHE_WAS, Math.floor(runTime) % WHERE_SHE_WAS.length));
}
function showOverScreen(won: boolean): void {
  byId('verdict').innerHTML = won ? t('HOME<br>FREE!') : t('STILL<br>SHOPPING');
  let finds = bonusFinds.length ? t('<br>SALE FINDS: {n}', { n: bonusFinds.length }) : '';
  if (bagsOpened.length) {
    const countByContent = new Map<BagContent, number>();
    for (const content of bagsOpened)
      countByContent.set(content, (countByContent.get(content) ?? 0) + 1);
    finds += t('<br>LUCKY BAGS HELD: {list}', {
      list: BAG_KINDS.filter((kind) => countByContent.has(kind.id))
        .map((kind) => `${String(countByContent.get(kind.id))} ${kind.short}`)
        .join(', '),
    });
  }
  if (stars.length)
    finds += t('<br>STARS {stars}', {
      stars: stars.map((star) => (star ? '&#9733;' : '&#9734;')).join(''),
    });
  byId('bonus').innerHTML =
    (won ? `${stageTally}<br>${whereSheWas()}` : t('Made it to stage {n} of 4', { n: stage + 1 })) +
    finds;
  byId('mode').textContent = levelLabel(level);
  byId('final').textContent = String(score);
  byId('best').textContent = String(best);
  byId('rank').textContent = won
    ? runTime < 480
      ? t('SPEED SHOPPER')
      : t('FOUND THE WAY')
    : stage >= 2
      ? t('ALMOST OUT')
      : stage >= 1
        ? t('WINDOW SHOPPER')
        : t('LOST IN HEATTECH');
  // him standing there, or the two of them cheering
  const art = context2d(canvasById('overArt'));
  art.clearRect(0, 0, 160, 72);
  art.imageSmoothingEnabled = false;
  if (loaded(manImg)) {
    const frame = won ? FRAME_CHEER : FRAME_FRONT;
    art.drawImage(
      manImg,
      frame * FRAME_WIDTH,
      0,
      FRAME_WIDTH,
      FRAME_HEIGHT,
      won ? 36 : 56,
      2,
      44,
      68,
    );
    if (won && loaded(herImg))
      art.drawImage(herImg, FRAME_CHEER * FRAME_WIDTH, 0, FRAME_WIDTH, FRAME_HEIGHT, 82, 2, 44, 68);
  }
  overScreen.hidden = false;
}

/* ---------- camera and layout ---------- */
function layout(): void {
  const viewRect = view.getBoundingClientRect();
  viewWidth = Math.max(1, viewRect.width);
  viewHeight = Math.max(1, viewRect.height);
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);
  gameCanvas.width = Math.round(viewWidth * pixelRatio);
  gameCanvas.height = Math.round(viewHeight * pixelRatio);
  const whole = Math.min(viewWidth / WORLD_WIDTH, viewHeight / WORLD_HEIGHT);
  // the whole floor when it fits at a readable size; otherwise fill the height (at least 12 tiles across), following him
  scale = whole >= 0.5 ? whole : Math.min(viewHeight / WORLD_HEIGHT, viewWidth / (12 * TILE));
  const hudRect = hudCanvas.getBoundingClientRect();
  hudCanvas.width = Math.round(hudRect.width * pixelRatio);
  hudCanvas.height = Math.round(hudRect.height * pixelRatio);
  snapCam();
}
/* Where the view's top left should be: centred on him, kept inside the floor. */
function camTarget(): readonly [x: number, y: number] {
  const width = viewWidth / scale;
  const height = viewHeight / scale;
  const focusX = hero ? hero.x * TILE + TILE / 2 : WORLD_WIDTH / 2;
  const focusY = hero ? hero.y * TILE : WORLD_HEIGHT / 2;
  return [
    width >= WORLD_WIDTH
      ? (WORLD_WIDTH - width) / 2
      : clamp(focusX - width / 2, 0, WORLD_WIDTH - width),
    height >= WORLD_HEIGHT
      ? (WORLD_HEIGHT - height) / 2
      : clamp(focusY - height / 2, 0, WORLD_HEIGHT - height),
  ];
}
function snapCam(): void {
  const target = camTarget();
  camX = target[0];
  camY = target[1];
}
function followCam(deltaSeconds: number): void {
  const target = camTarget();
  const ease = Math.min(1, deltaSeconds * 6);
  camX += (target[0] - camX) * ease;
  camY += (target[1] - camY) * ease;
}
function padLayout(): void {
  goalbar.classList.toggle('on', !!map && gameState !== 'title' && gameState !== 'over');
  const coarse = window.matchMedia('(pointer:coarse)').matches;
  pad.classList.toggle(
    'on',
    coarse &&
      window.innerHeight > window.innerWidth &&
      gameState !== 'title' &&
      gameState !== 'card' &&
      gameState !== 'over',
  );
  layout();
}

/* ---------- drawing ---------- */
/* A copy of a sprite sheet washed over with `colour` (deep blue while they can't get his attention), made
   once it has loaded and kept under `key`. */
const tintCache = new Map<string, HTMLCanvasElement>();
function tinted(image: HTMLImageElement, key: string, colour: string): CanvasImageSource {
  const cached = tintCache.get(key);
  if (cached) return cached;
  if (!loaded(image)) return image;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = context2d(canvas);
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = 'source-atop';
  context.fillStyle = colour;
  context.fillRect(0, 0, canvas.width, canvas.height);
  tintCache.set(key, canvas);
  return canvas;
}
/* A soft shadow on the floor under someone, in world pixels. */
function shadow(x: number, y: number, width: number): void {
  ctx.fillStyle = 'rgba(30,15,10,.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, width, width * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
}
/* Text on the floor, outlined in ink so it reads on any tile; centred on (x, y) unless `align` says. */
function worldText(
  text: string,
  x: number,
  y: number,
  colour: string,
  size: number,
  align?: CanvasTextAlign,
): void {
  ctx.font = `${String(size)}px ${FONT}`;
  ctx.textAlign = align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2.5, size * 0.4);
  ctx.strokeStyle = '#1a1020';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}
/* A speech bubble pointing down at (x, y), kept on screen sideways. */
function bubble(text: string, x: number, y: number, colour?: string): void {
  ctx.font = `8px ${FONT}`;
  const width = ctx.measureText(text).width + 12;
  const left = clamp(x - width / 2, camX + 4, camX + viewWidth / scale - width - 4);
  const top = y - 22;
  ctx.fillStyle = '#1a1020';
  ctx.fillRect(left - 2, top - 2, width + 4, 20);
  ctx.fillStyle = '#fff6e6';
  ctx.fillRect(left, top, width, 16);
  ctx.fillStyle = '#fff6e6';
  ctx.beginPath();
  ctx.moveTo(x - 4, top + 16);
  ctx.lineTo(x + 4, top + 16);
  ctx.lineTo(x, top + 22);
  ctx.fill();
  ctx.fillStyle = colour ?? '#1a1020';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + 6, top + 8.5);
}
/** Which sprite frame to draw, mirrored or not, and how far it bobs up. */
interface PersonPose {
  frame: number;
  flip: boolean;
  bob: number;
}
/* Which frame of him or her to draw for a facing (up, left, down, right), with a step for walking: the front
   frame alternates with the step frame, the back frame flips, and the side frames bob. */
function personFrame(face: number, moving: boolean, step: number): PersonPose {
  const stepPhase = moving && !reduceMotion ? Math.floor(step * 7) % 2 : 0;
  if (face === 2) return { frame: stepPhase ? FRAME_STEP : FRAME_FRONT, flip: false, bob: 0 };
  if (face === 0) return { frame: FRAME_BACK, flip: !!stepPhase, bob: 0 };
  return { frame: face === 3 ? FRAME_RIGHT : FRAME_LEFT, flip: false, bob: stepPhase ? -1 : 0 };
}
/* Him or her (from sprite sheet `image`) standing on tile (x, y). */
function drawPerson(
  image: HTMLImageElement,
  x: number,
  y: number,
  face: number,
  moving: boolean,
  step: number,
  cheer: boolean,
): void {
  const footX = x * TILE + TILE / 2;
  const footY = y * TILE + TILE / 2 + 12;
  const width = 30;
  const height = 46;
  shadow(footX, footY - 1, 11);
  if (!loaded(image)) {
    ctx.fillStyle = '#2f3f78';
    ctx.fillRect(footX - 8, footY - 30, 16, 30);
    return;
  }
  const pose = cheer
    ? { frame: FRAME_CHEER, flip: false, bob: 0 }
    : personFrame(face, moving, step);
  ctx.save();
  if (pose.flip) {
    ctx.translate(footX, 0);
    ctx.scale(-1, 1);
    ctx.translate(-footX, 0);
  }
  ctx.drawImage(
    image,
    pose.frame * FRAME_WIDTH,
    0,
    FRAME_WIDTH,
    FRAME_HEIGHT,
    footX - width / 2,
    footY - height + pose.bob,
    width,
    height,
  );
  ctx.restore();
}
/* One of the crowd: a ring in their colour, blue and wobbling while scared (white as the headphones run out). */
function drawShopper(shopper: Shopper): void {
  const footX = shopper.x * TILE + TILE / 2;
  const footY = shopper.y * TILE + TILE / 2 + 12;
  const kind = itemAt(KINDS, shopper.kind);
  if (shopper.mode === 'sulk') {
    // bumped away: just a shopping bag hurrying back to his post
    const bob = reduceMotion ? 0 : Math.round(Math.sin(clock * 14) * 2);
    ctx.globalAlpha = 0.85;
    drawIcon(ctx, 'bag', footX - 10, footY - 26 + bob, 20);
    ctx.globalAlpha = 1;
    worldText('HMPH', footX, footY - 32, '#fff6e6', 6);
    return;
  }
  const scared = shopper.mode === 'scared';
  // the headphones running out: blinking white
  const ending = scared && headphonesT < 2 && !reduceMotion && Math.floor(clock * 6) % 2 !== 0;
  const bob =
    !reduceMotion && shopper.mode !== 'wait' ? (Math.floor(shopper.step * 7) % 2 ? -1 : 0) : 0;
  // a coloured ring on the floor says who's who
  const ring = scared ? (ending ? '#ffffff' : '#3a6aff') : kind.colour;
  ctx.strokeStyle = ring;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(footX, footY - 1, 13, 4.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  shadow(footX, footY - 1, 10);
  const sprites = scared
    ? ending
      ? tinted(crowdImg, 'white', 'rgba(255,255,255,.75)')
      : tinted(crowdImg, 'blue', 'rgba(40,80,255,.72)')
    : crowdImg;
  if (!loaded(crowdImg)) {
    ctx.fillStyle = scared ? '#3a6aff' : kind.colour;
    ctx.fillRect(footX - 8, footY - 34, 16, 34);
  } else {
    const flip = kind.face !== 0 && shopper.face !== kind.face;
    const width = 44;
    const height = 52;
    const wobble = scared && !reduceMotion ? Math.sin(clock * 20) * 0.08 : 0;
    ctx.save();
    ctx.translate(footX, footY);
    ctx.rotate(wobble);
    if (flip) ctx.scale(-1, 1);
    ctx.translate(-footX, -footY);
    ctx.drawImage(
      sprites,
      shopper.kind * CROWD_FRAME_WIDTH,
      0,
      CROWD_FRAME_WIDTH,
      CROWD_FRAME_HEIGHT,
      footX - width / 2,
      footY - height + bob + 1,
      width,
      height,
    );
    ctx.restore();
  }
  if (scared) worldText('?', footX + 13, footY - 50, ending ? '#ffffff' : '#7fd0ff', 11);
  else if (shopper.mode === 'wait') worldText('...', footX, footY - 56, '#fff6e6', 7);
  else if (shopper.kind === LOST_TOURIST && shopper.charge > 0)
    worldText('!', footX + 12, footY - 50, '#5ac8ff', 12);
}
/* Sale shoppers: washed out, no ring; they don't chase, they just get in the way. */
function drawRushShopper(shopper: RushShopper): void {
  const footX = shopper.x * TILE + TILE / 2;
  const footY = shopper.y * TILE + TILE / 2 + 12;
  const bob = !reduceMotion ? (Math.floor(shopper.step * 6) % 2 ? -1 : 0) : 0;
  const kind = itemAt(KINDS, shopper.look);
  shadow(footX, footY - 1, 9);
  if (!loaded(crowdImg)) {
    ctx.fillStyle = '#a08070';
    ctx.fillRect(footX - 7, footY - 30, 14, 30);
    return;
  }
  const flip = kind.face !== 0 && shopper.face !== kind.face;
  ctx.save();
  ctx.globalAlpha = 0.85;
  if (flip) {
    ctx.translate(footX, 0);
    ctx.scale(-1, 1);
    ctx.translate(-footX, 0);
  }
  ctx.drawImage(
    tinted(crowdImg, 'sale', 'rgba(255,240,220,.35)'),
    shopper.look * CROWD_FRAME_WIDTH,
    0,
    CROWD_FRAME_WIDTH,
    CROWD_FRAME_HEIGHT,
    footX - 19,
    footY - 45 + bob,
    38,
    45,
  );
  ctx.restore();
  drawIcon(ctx, 'luck', footX + 6, footY - 22, 10);
}
/* A pulsing ring and a bobbing arrow over a goal tile. */
function beacon(x: number, y: number, colour: string): void {
  const centreX = x * TILE + TILE / 2;
  const centreY = y * TILE + TILE / 2;
  const pulse = reduceMotion ? 0.5 : (clock * 1.4) % 1;
  ctx.strokeStyle = colour;
  ctx.globalAlpha = 1 - pulse;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(centreX, centreY + 6, 8 + pulse * 16, (8 + pulse * 16) * 0.45, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  const bob = reduceMotion ? 0 : Math.round(Math.sin(clock * 5) * 3);
  ctx.fillStyle = '#1a1020';
  ctx.beginPath();
  ctx.moveTo(centreX - 8, centreY - 30 + bob);
  ctx.lineTo(centreX + 8, centreY - 30 + bob);
  ctx.lineTo(centreX, centreY - 20 + bob);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(centreX - 5, centreY - 29 + bob);
  ctx.lineTo(centreX + 5, centreY - 29 + bob);
  ctx.lineTo(centreX, centreY - 23 + bob);
  ctx.fill();
}
/* Where he's walking to: a dotted trail along the route and a ring on the tile, plus a ripple where the finger
   landed. */
function drawRoute(): void {
  if (tapMark) {
    tapMark.age += 1 / 60;
    if (tapMark.age > 0.4) tapMark = null;
    else {
      ctx.strokeStyle = `rgba(255,255,255,${String(1 - tapMark.age / 0.4)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tapMark.x, tapMark.y, 6 + tapMark.age * 40, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (!hero?.route || gameState !== 'play') return;
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  hero.route.forEach((tile, index) => {
    if (index % 2) return;
    ctx.fillRect(tile[0] * TILE + TILE / 2 - 2, tile[1] * TILE + TILE / 2 + 8, 4, 4);
  });
  if (hero.target) {
    const centreX = hero.target[0] * TILE + TILE / 2;
    const centreY = hero.target[1] * TILE + TILE / 2 + 10;
    const pulse = reduceMotion ? 0 : Math.sin(clock * 8) * 1.5;
    ctx.strokeStyle = '#1a1020';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(centreX, centreY, 11 + pulse, 5 + pulse * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
/* One frame of the floor, drawn back to front in world pixels, then the screen-space overlays and the HUD. */
function draw(): void {
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  ctx.fillStyle = '#120d0c';
  ctx.fillRect(0, 0, viewWidth, viewHeight);
  if (!map) {
    drawHud();
    return;
  }
  const worldScale = scale * pixelRatio;
  ctx.setTransform(worldScale, 0, 0, worldScale, -camX * worldScale, -camY * worldScale);
  const open = exitOpen();
  const goals = gameState === 'play' || gameState === 'caught' ? goalTiles() : null;
  drawFloor();
  drawBooths();
  drawWarps();
  drawExits(open);
  drawSaleSigns();
  drawTags();
  drawPickups();
  drawRoute();
  if (goals)
    for (const goal of goals) {
      const isHer = her !== null && !her.found && goal[0] === her.x && goal[1] === her.y;
      beacon(goal[0], goal[1], open ? '#8fd14f' : isHer ? '#ff9ad8' : '#ffd84a');
    }
  drawActors();
  drawCarried();
  if (gameState === 'caught' && caughtBy) drawCaught(caughtBy);
  drawEffects();
  if (gameState === 'play') drawMarkTip();
  // screen space
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawWashes();
  if (goals) drawEdgeArrows(goals, open);
  drawHud();
  updateGoalbar();
}
/* The store map (or, until it loads, a plain floor with the walls blocked in). */
function drawFloor(): void {
  ctx.imageSmoothingEnabled = true;
  const background = itemAt(BACKGROUNDS, STORE_MAPS.indexOf(currentMap()));
  if (loaded(background)) ctx.drawImage(background, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  else {
    ctx.fillStyle = '#e8c896';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++)
        if (grid[y]?.[x] === '#') {
          ctx.fillStyle = '#7a5a40';
          ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        }
  }
  ctx.imageSmoothingEnabled = false;
}
/* Used fitting rooms get their curtain drawn (in tile order). */
function drawBooths(): void {
  const booths = [...usedBooths].sort((left, right) => left - right);
  for (const booth of booths) {
    const left = (booth % COLS) * TILE;
    const top = Math.floor(booth / COLS) * TILE;
    ctx.fillStyle = '#8a3a4a';
    ctx.fillRect(left + 4, top + 2, TILE - 8, TILE - 6);
    ctx.fillStyle = '#b04a5e';
    for (let fold = 0; fold < 4; fold++) ctx.fillRect(left + 6 + fold * 6, top + 2, 3, TILE - 6);
  }
}
/* Warps: a purple glow and an arrow pointing in, and escalators say so. */
function drawWarps(): void {
  for (const warpEnd of warpEnds) {
    const centreX = warpEnd.x * TILE + TILE / 2;
    const centreY = warpEnd.y * TILE + TILE / 2;
    const glow = reduceMotion ? 0.45 : 0.3 + 0.2 * Math.sin(clock * 4 + warpEnd.x);
    ctx.fillStyle = `rgba(170,120,255,${String(glow)})`;
    ctx.fillRect(warpEnd.x * TILE + 2, warpEnd.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.save();
    ctx.translate(centreX + warpEnd.dir[0] * 9, centreY + warpEnd.dir[1] * 9);
    ctx.rotate(Math.atan2(warpEnd.dir[1], warpEnd.dir[0]));
    ctx.fillStyle = '#1a1020';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -7);
    ctx.lineTo(-5, 7);
    ctx.fill();
    ctx.fillStyle = '#e0ccff';
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(-3, -4);
    ctx.lineTo(-3, 4);
    ctx.fill();
    ctx.restore();
    if (warpEnd.label)
      worldText(t(warpEnd.label), centreX, centreY + (warpEnd.dir[1] > 0 ? -20 : 22), '#e0ccff', 6);
  }
}
/* The exit: always labelled, red and locked until the stage's goals are met, then flashing green. */
function drawExits(open: boolean): void {
  const exits = tilesOf('E');
  for (const exit of exits) {
    ctx.fillStyle = open
      ? reduceMotion || Math.floor(clock * 3) % 2
        ? 'rgba(80,220,120,.55)'
        : 'rgba(80,220,120,.3)'
      : 'rgba(255,90,90,.18)';
    ctx.fillRect(exit[0] * TILE + 1, exit[1] * TILE + 1, TILE - 2, TILE - 2);
  }
  const exitLabel = currentMap().exitLabel;
  for (const group of touchingGroups(exits)) {
    // the label over the middle of the group's top row
    let labelX = 0;
    let labelY = 1e9;
    for (const exit of group) {
      labelX += exit[0];
      labelY = Math.min(labelY, exit[1]);
    }
    labelX /= group.length;
    const textX = labelX * TILE + TILE / 2;
    const textY = labelY * TILE - 4;
    worldText(t(exitLabel), textX, textY, open ? '#8fd14f' : '#ffb0b0', 11);
    if (!open) drawIcon(ctx, 'lock', textX - 9, textY - 30, 18);
  }
}
/* The sale: the flash sale aisle, the tills (lit up while he carries bags) and the rush counting down by the
   entrance. */
function drawSaleSigns(): void {
  if (flash) {
    const aisleAlpha = reduceMotion ? 0.3 : 0.22 + 0.12 * Math.sin(clock * 8);
    for (const tile of flash.tiles) {
      ctx.fillStyle = `rgba(255,90,170,${String(aisleAlpha)})`;
      ctx.fillRect(tile[0] * TILE + 1, tile[1] * TILE + 1, TILE - 2, TILE - 2);
    }
    if (reduceMotion || flash.timeLeft > 3 || Math.floor(clock * 6) % 2)
      worldText('50% OFF', flash.x * TILE + TILE / 2, flash.y * TILE - 2, '#ff9ad8', 9);
  }
  for (const till of tilesOf('C')) {
    ctx.fillStyle =
      bagsHeld > 0
        ? reduceMotion || Math.floor(clock * 3) % 2
          ? 'rgba(140,220,90,.55)'
          : 'rgba(140,220,90,.3)'
        : 'rgba(255,216,74,.14)';
    ctx.fillRect(till[0] * TILE + 2, till[1] * TILE + 2, TILE - 4, TILE - 4);
  }
  if (bagsHeld > 0)
    for (const group of touchingGroups(tilesOf('C'))) {
      const first = itemAt(group, 0);
      worldText('PAY', first[0] * TILE + TILE / 2, first[1] * TILE - 4, '#8fd14f', 8);
    }
  if (!rushDone && rushT < 10) {
    const door = itemAt(tilesOf('E'), 0);
    worldText(
      t('SALE RUSH IN {n}', { n: Math.ceil(rushT) }),
      door[0] * TILE + TILE / 2,
      door[1] * TILE + TILE + 12,
      '#ff9ad8',
      9,
    );
  }
}
/* The trail of price tags (pink on the flash sale aisle). */
function drawTags(): void {
  for (let tileIndex = 0; tileIndex < TILE_COUNT; tileIndex++)
    if (hasTag(tileIndex)) {
      const tagX = (tileIndex % COLS) * TILE + TILE / 2;
      const tagY = Math.floor(tileIndex / COLS) * TILE + TILE / 2 + 4;
      const onSale = flash?.onAisle.has(tileIndex) === true;
      drawTagMark(ctx, tagX, tagY, 1, onSale);
    }
}
/* Headphones (big blinking pickups), lucky bags on the shelves and the bonus sale item. */
function drawPickups(): void {
  for (const spot of headphoneSpots) {
    if (spot.got) continue;
    const centreX = spot.x * TILE + TILE / 2;
    const centreY = spot.y * TILE + TILE / 2;
    const lit = reduceMotion || Math.floor(clock * 4) % 2 !== 0;
    ctx.fillStyle = `rgba(127,208,255,${String(lit ? 0.55 : 0.25)})`;
    ctx.beginPath();
    ctx.arc(centreX, centreY + 2, 14, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(ctx, 'phones', centreX - 11, centreY - 10, 22);
  }
  for (const bag of bags) {
    if (bag.state !== 'shelf') continue;
    const centreX = bag.x * TILE + TILE / 2;
    const centreY = bag.y * TILE + TILE / 2;
    const bob = reduceMotion ? 0 : Math.round(Math.sin(clock * 3 + bag.x) * 2);
    ctx.fillStyle = `rgba(255,216,74,${String(reduceMotion ? 0.35 : 0.25 + 0.15 * Math.sin(clock * 5 + bag.y))})`;
    ctx.beginPath();
    ctx.arc(centreX, centreY + 2, 15, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(ctx, 'luck', centreX - 12, centreY - 14 + bob, 24);
  }
  // blinking for its last 2.5 seconds
  if (bonusItem && (bonusItem.timeLeft > 2.5 || reduceMotion || Math.floor(clock * 6) % 2)) {
    const centreX = bonusItem.x * TILE + TILE / 2;
    const centreY = bonusItem.y * TILE + TILE / 2;
    const bob = reduceMotion ? 0 : Math.round(Math.sin(clock * 4) * 2);
    ctx.fillStyle = '#1a1020';
    ctx.beginPath();
    ctx.arc(centreX, centreY + bob, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd84a';
    ctx.beginPath();
    ctx.arc(centreX, centreY + bob, 12, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(ctx, bonusItem.kind, centreX - 9, centreY - 9 + bob, 18);
  }
}
/** Someone to draw, and how far down the floor they stand. */
type Actor =
  | { y: number; who: 'shopper'; shopper: Shopper }
  | { y: number; who: 'rush'; shopper: RushShopper }
  | { y: number; who: 'hero' }
  | { y: number; who: 'her' };
/* Everyone, back to front (the higher up the floor, the further back). */
function drawActors(): void {
  const actors: Actor[] = crowd.map((shopper) => ({ y: shopper.y, who: 'shopper', shopper }));
  for (const shopper of rushShoppers) {
    if (shopper.wait <= 0) actors.push({ y: shopper.y, who: 'rush', shopper });
  }
  actors.push({ y: currentHero().y + 0.01, who: 'hero' });
  if (her) actors.push({ y: her.y, who: 'her' });
  actors.sort((front, back) => front.y - back.y);
  const cheer = gameState === 'clear';
  for (const actor of actors) {
    switch (actor.who) {
      case 'hero':
        drawHero(cheer);
        break;
      case 'her':
        drawHer(cheer);
        break;
      case 'rush':
        drawRushShopper(actor.shopper);
        break;
      case 'shopper':
        drawShopper(actor.shopper);
        break;
    }
  }
}
function drawHero(cheer: boolean): void {
  const player = currentHero();
  const blink = invulnT > 0 && !reduceMotion && Math.floor(clock * 12) % 2 !== 0;
  if (heroHidden) {
    worldText('zZ', player.x * TILE + TILE / 2, player.y * TILE - 6, '#c8a8ff', 8);
    return;
  }
  // caught: he spins
  const face = gameState === 'caught' && !reduceMotion ? Math.floor(clock * 10) % 4 : player.face;
  if (!blink)
    drawPerson(
      manImg,
      player.x,
      player.y,
      face,
      player.moving && gameState === 'play',
      player.step,
      cheer,
    );
  if (headphonesT > 0 && gameState === 'play') {
    // headphones on: a ring that shrinks as they run out, and what to do now
    const centreX = player.x * TILE + TILE / 2;
    const footY = player.y * TILE + TILE / 2 + 12;
    const left = headphonesT / level.power;
    const ending = headphonesT < 2 && !reduceMotion && Math.floor(clock * 6) % 2 !== 0;
    ctx.strokeStyle = ending ? '#ffffff' : '#7fd0ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(centreX, footY - 1, 10 + 14 * left, (10 + 14 * left) * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawIcon(ctx, 'phones', centreX - 9, player.y * TILE - 26, 18);
    worldText(
      ending ? t('ALMOST OVER!') : t('BUMP THEM!'),
      centreX,
      player.y * TILE - 36,
      ending ? '#ffffff' : '#7fd0ff',
      8,
    );
  }
}
function drawHer(cheer: boolean): void {
  if (!her) return;
  // until found she waves (cheering on and off) under a blinking heart
  drawPerson(
    herImg,
    her.x,
    her.y,
    her.found ? her.face : 2,
    her.found && currentHero().moving,
    her.step,
    cheer || (!her.found && Math.floor(clock * 1.5) % 2 === 0),
  );
  if (!her.found && (reduceMotion || Math.floor(clock * 2) % 2))
    drawIcon(ctx, 'heart', her.x * TILE + TILE / 2 - 8, her.y * TILE - 28, 16);
}
/* What he's carrying, and how he feels about it. */
function drawCarried(): void {
  if (gameState === 'clear') return;
  const player = currentHero();
  const centreX = player.x * TILE + TILE / 2;
  const centreY = player.y * TILE + TILE / 2;
  for (let index = 0; index < bagsHeld; index++)
    drawIcon(ctx, 'luck', centreX + 10 + index * 7, centreY - 4 - index * 3, 14);
  if (sweaterT > 0) {
    drawIcon(ctx, 'knit', centreX - 24, centreY - 30, 14);
    worldText('XL', centreX - 17, centreY - 34, '#ffb0b0', 6);
  }
  if (sneakersT > 0) drawIcon(ctx, 'shoes', centreX - 24, centreY - 30, 14);
}
/* Caught: what the shopper says, and stars round his head. */
function drawCaught(shopper: Shopper): void {
  bubble(
    itemAt(KINDS, shopper.kind).line,
    shopper.x * TILE + TILE / 2,
    shopper.y * TILE - 22,
    '#1a1020',
  );
  const player = currentHero();
  for (let index = 0; index < 3; index++) {
    const angle = clock * 5 + index * 2.1;
    worldText(
      '*',
      player.x * TILE + TILE / 2 + Math.cos(angle) * 12,
      player.y * TILE - 20 + Math.sin(angle) * 4,
      '#ffd84a',
      8,
    );
  }
}
/* Particles, then the floating text (kept on screen sideways). */
function drawEffects(): void {
  for (const particle of particles) {
    ctx.globalAlpha = 1 - particle.age / particle.life;
    ctx.fillStyle = particle.colour;
    ctx.fillRect(particle.x * TILE + TILE / 2 - 1.5, particle.y * TILE + TILE / 2 - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
  for (const popup of popups) {
    ctx.globalAlpha = Math.min(1, (popup.life - popup.age) * 3);
    worldText(
      popup.text,
      clamp(popup.x * TILE + TILE / 2, camX + 70, camX + viewWidth / scale - 70),
      popup.y * TILE + TILE / 2 - popup.age * 18,
      popup.colour,
      9,
    );
  }
  ctx.globalAlpha = 1;
}
/* Screen space: a blue wash while the headphones are on (flickering as they run out), a green one as the exit
   opens. */
function drawWashes(): void {
  if (headphonesT > 0 && gameState === 'play') {
    const flicker = headphonesT < 2 && !reduceMotion && Math.floor(clock * 6) % 2 !== 0;
    ctx.fillStyle = `rgba(60,110,255,${String(flicker ? 0.04 : 0.1)})`;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
  }
  if (exitFlashT > 0 && !reduceMotion) {
    ctx.fillStyle = `rgba(120,255,150,${String((exitFlashT / 2.5) * 0.25)})`;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
  }
}
/** Something worth an arrow at the edge of the screen when it's out of view. */
interface Pointee {
  x: number;
  y: number;
  colour: string;
  goal: boolean;
}
/* Arrows at the edge of the screen toward goals and shoppers out of view. */
function drawEdgeArrows(goals: readonly Tile[], open: boolean): void {
  const pointees: Pointee[] = goals.map((goal) => ({
    x: goal[0],
    y: goal[1],
    colour: open ? '#8fd14f' : '#ffd84a',
    goal: true,
  }));
  if (bonusItem) pointees.push({ x: bonusItem.x, y: bonusItem.y, colour: '#ffd84a', goal: true });
  for (const shopper of crowd) {
    if (shopper.mode !== 'sulk')
      pointees.push({
        x: shopper.x,
        y: shopper.y,
        colour: shopper.mode === 'scared' ? '#3a6aff' : itemAt(KINDS, shopper.kind).colour,
        goal: false,
      });
  }
  for (const pointee of pointees) {
    edgeArrow(
      (pointee.x * TILE + TILE / 2 - camX) * scale,
      (pointee.y * TILE + TILE / 2 - camY) * scale,
      pointee.colour,
      pointee.goal,
    );
  }
}
/* An arrow at the edge of the screen pointing at screen point (screenX, screenY), if that's off screen. */
function edgeArrow(screenX: number, screenY: number, colour: string, goal: boolean): void {
  const margin = 14;
  if (screenX >= 0 && screenX <= viewWidth && screenY >= 0 && screenY <= viewHeight) return;
  const centreX = viewWidth / 2;
  const centreY = viewHeight / 2;
  const offsetX = screenX - centreX;
  const offsetY = screenY - centreY;
  // how far along the line from the centre the edge (less the margin) comes
  const reach = Math.min(
    (viewWidth / 2 - margin) / Math.abs(offsetX || 1e-6),
    (viewHeight / 2 - margin) / Math.abs(offsetY || 1e-6),
  );
  const arrowX = centreX + offsetX * reach;
  const arrowY = centreY + offsetY * reach;
  const angle = Math.atan2(offsetY, offsetX);
  const size = goal ? 11 : 8;
  ctx.save();
  ctx.translate(arrowX, arrowY);
  ctx.rotate(angle);
  ctx.fillStyle = '#1a1020';
  ctx.beginPath();
  ctx.moveTo(size + 3, 0);
  ctx.lineTo(-size, -size - 2);
  ctx.lineTo(-size, size + 2);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size + 2, -size + 1);
  ctx.lineTo(-size + 2, size - 1);
  ctx.fill();
  ctx.restore();
}
/** A box in the goals strip (its picture, whether it's done, whether it's the thing to do now), or an arrow. */
type GoalStripItem =
  | { arrow: true }
  | { arrow: false; icon: 'tag' | IconName; done: boolean; now: boolean; count: number };
/* The stage's goals as a strip, centred on a width x height canvas at `unit` device pixels per pixel: tags left
   (counting down), Arielle on the street, then the exit. For the HUD and the stage card. */
function drawGoals(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  unit: number,
): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, width, height);
  context.imageSmoothingEnabled = false;
  const boxSize = Math.min(24 * unit, height - 12 * unit);
  const gap = boxSize * 0.45;
  const items: GoalStripItem[] = [];
  const open = exitOpen();
  const blink = reduceMotion || Math.floor(clock * 3) % 2 !== 0;
  items.push({
    arrow: false,
    icon: 'tag',
    done: tagCount === 0,
    now: tagCount > 0,
    count: tagCount,
  });
  if (her) items.push({ arrow: false, icon: 'heart', done: her.found, now: !her.found, count: 0 });
  items.push({ arrow: true });
  items.push({ arrow: false, icon: open ? 'exit' : 'lock', done: false, now: open, count: 0 });
  context.font = `${String(Math.round(10 * unit))}px ${FONT}`;
  let stripWidth = 0;
  for (const item of items) {
    stripWidth += item.arrow
      ? gap + 4 * unit
      : boxSize + gap + (item.count ? context.measureText(String(item.count)).width + 4 * unit : 0);
  }
  let x = (width - stripWidth) / 2;
  const y = (height - boxSize) / 2;
  for (const item of items) {
    if (item.arrow) {
      context.fillStyle = '#8a7a70';
      context.beginPath();
      context.moveTo(x, y + boxSize / 2 - 4 * unit);
      context.lineTo(x + gap, y + boxSize / 2);
      context.lineTo(x, y + boxSize / 2 + 4 * unit);
      context.fill();
      x += gap + 4 * unit;
      continue;
    }
    context.fillStyle = item.now && blink ? '#ffd84a' : '#000';
    context.fillRect(x - 2 * unit, y - 2 * unit, boxSize + 4 * unit, boxSize + 4 * unit);
    context.fillStyle = item.done ? '#3a5a2a' : '#3a2622';
    context.fillRect(x, y, boxSize, boxSize);
    context.globalAlpha = item.done ? 0.55 : 1;
    if (item.icon === 'tag')
      drawTagMark(context, x + boxSize / 2, y + boxSize / 2, boxSize / 10, false);
    else drawIcon(context, item.icon, x + 2 * unit, y + 2 * unit, boxSize - 4 * unit);
    context.globalAlpha = 1;
    if (item.done) {
      // a tick
      context.strokeStyle = '#8fd14f';
      context.lineWidth = 3 * unit;
      context.beginPath();
      context.moveTo(x + 4 * unit, y + boxSize * 0.55);
      context.lineTo(x + boxSize * 0.42, y + boxSize - 5 * unit);
      context.lineTo(x + boxSize - 3 * unit, y + 4 * unit);
      context.stroke();
    }
    x += boxSize + gap;
    if (item.count) {
      context.fillStyle = '#ffd84a';
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.fillText(String(item.count), x - gap + 4 * unit, y + boxSize / 2);
      x += context.measureText(String(item.count)).width + 4 * unit;
    }
  }
}
/* The HUD bar: stage, hearts, the goals strip (drawn at full resolution on a scratch canvas) and the score. */
const scratch = document.createElement('canvas');
function drawHud(): void {
  const deviceWidth = hudCanvas.width;
  const deviceHeight = hudCanvas.height;
  const context = hudCtx;
  if (!deviceWidth || !deviceHeight) return;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, deviceWidth, deviceHeight);
  if (gameState === 'title' || !map) return;
  const unit = pixelRatio;
  const width = deviceWidth / unit;
  const height = deviceHeight / unit;
  context.setTransform(unit, 0, 0, unit, 0, 0);
  context.textBaseline = 'middle';
  const small = width < 520;
  const fontSize = small ? 8 : 10;
  context.font = `${String(fontSize)}px ${FONT}`;
  context.textAlign = 'left';
  context.fillStyle = '#ffd84a';
  context.fillText(
    small ? t('ST{n}', { n: stage + 1 }) : t('STAGE {n}/4', { n: stage + 1 }),
    8,
    height / 2 - (small ? 8 : 0),
  );
  for (let heart = 0; heart < MAX_HEARTS; heart++) {
    context.globalAlpha = heart < hearts ? 1 : 0.25;
    drawIcon(
      context,
      'heart',
      (small ? 6 : 110) + heart * 15,
      small ? height / 2 + 2 : height / 2 - 8,
      16,
    );
  }
  context.globalAlpha = 1;
  context.textAlign = 'right';
  context.fillStyle = '#fff6e6';
  context.font = `${String(small ? 9 : 12)}px ${FONT}`;
  context.fillText(String(score).padStart(6, '0'), width - 52, height / 2);
  const stripLeft = small ? 56 : 164;
  const stripRight = width - (small ? 114 : 140);
  const stripWidth = stripRight - stripLeft;
  const scratchWidth = Math.max(1, Math.round(stripWidth * unit));
  const scratchHeight = Math.round(height * unit);
  if (scratch.width !== scratchWidth) scratch.width = scratchWidth;
  if (scratch.height !== scratchHeight) scratch.height = scratchHeight;
  drawGoals(context2d(scratch), scratchWidth, scratchHeight, unit);
  context.drawImage(scratch, stripLeft, 0, stripWidth, height);
}

/* ---------- what's what ----------
   Every marker on the floor has a picture (drawn as in the game) and a few words: in the key on the title
   screen and stage cards, in the goal bar, and floating over it the first time it comes into view in a run. */
const goalbar = byId('goalbar');
/* A price tag as on the floor, centred on (centreX, centreY), `unit` pixels per floor pixel. */
function drawTagMark(
  context: CanvasRenderingContext2D,
  centreX: number,
  centreY: number,
  unit: number,
  onSale: boolean,
): void {
  context.fillStyle = '#1a1020';
  context.fillRect(centreX - 3 * unit, centreY - 3 * unit, 6 * unit, 6 * unit);
  context.fillStyle = onSale ? '#ff5aa0' : '#ffd84a';
  context.fillRect(centreX - 2 * unit, centreY - 2 * unit, 4 * unit, 4 * unit);
  context.fillStyle = '#fff6c0';
  context.fillRect(centreX - 2 * unit, centreY - 2 * unit, 2 * unit, 2 * unit);
}
/* A tile of floor with a tint, for the key's pictures. */
function keyTile(context: CanvasRenderingContext2D, tint?: string): void {
  context.fillStyle = '#e8c896';
  context.fillRect(0, 0, TILE, TILE);
  context.fillStyle = '#d8b480';
  context.fillRect(0, TILE - 2, TILE, 2);
  context.fillRect(TILE - 2, 0, 2, TILE);
  if (tint !== undefined) {
    context.fillStyle = tint;
    context.fillRect(2, 2, TILE - 4, TILE - 4);
  }
}
function keyGlow(context: CanvasRenderingContext2D, colour: string): void {
  context.fillStyle = colour;
  context.beginPath();
  context.arc(16, 17, 14, 0, Math.PI * 2);
  context.fill();
}
type MarkKind = 'tag' | 'her' | 'exit' | 'phones' | 'luck' | 'till' | 'warp' | 'bonus';
interface Mark {
  label: string;
  /** what the first-sighting bubble says, if not the label */
  tip?: () => string;
  draw: (context: CanvasRenderingContext2D) => void;
}
const MARKS: Readonly<Record<MarkKind, Mark>> = {
  tag: {
    label: t('PRICE TAG: pick up all'),
    draw: (context) => {
      keyTile(context);
      drawTagMark(context, 16, 16, 2.4, false);
    },
  },
  her: {
    label: t('ARIELLE: find her'),
    draw: (context) => {
      keyTile(context);
      drawIcon(context, 'heart', 5, 5, 22);
    },
  },
  exit: {
    label: t('EXIT: opens once tags are gone'),
    tip: () =>
      t(exitOpen() ? '{exit} IS OPEN: GO!' : '{exit}: OPENS ONCE TAGS ARE GONE', {
        exit: t(currentMap().exitLabel),
      }),
    draw: (context) => {
      keyTile(context, 'rgba(255,90,90,.45)');
      drawIcon(context, 'lock', 7, 6, 18);
    },
  },
  phones: {
    label: t('HEADPHONES: scare shoppers'),
    draw: (context) => {
      keyTile(context);
      keyGlow(context, 'rgba(127,208,255,.6)');
      drawIcon(context, 'phones', 5, 6, 22);
    },
  },
  luck: {
    label: t('LUCKY BAG: grab, then pay'),
    draw: (context) => {
      keyTile(context);
      keyGlow(context, 'rgba(255,216,74,.45)');
      drawIcon(context, 'luck', 4, 3, 24);
    },
  },
  till: {
    label: t('TILL: pay for bags here'),
    draw: (context) => {
      keyTile(context, 'rgba(140,220,90,.6)');
      drawIcon(context, 'coin', 7, 7, 18);
    },
  },
  warp: {
    label: t('SHORTCUT: step in'),
    draw: (context) => {
      keyTile(context, 'rgba(170,120,255,.5)');
      context.fillStyle = '#1a1020';
      context.beginPath();
      context.moveTo(26, 16);
      context.lineTo(10, 6);
      context.lineTo(10, 26);
      context.fill();
      context.fillStyle = '#e0ccff';
      context.beginPath();
      context.moveTo(22, 16);
      context.lineTo(12, 10);
      context.lineTo(12, 22);
      context.fill();
    },
  },
  bonus: {
    label: t('BONUS ITEM: grab it fast'),
    draw: (context) => {
      keyTile(context);
      context.fillStyle = '#1a1020';
      context.beginPath();
      context.arc(16, 16, 14, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffd84a';
      context.beginPath();
      context.arc(16, 16, 12, 0, Math.PI * 2);
      context.fill();
      drawIcon(context, 'tee', 7, 7, 18);
    },
  },
};
/** The markers in the order first sightings check them. */
const MARK_KINDS: readonly MarkKind[] = [
  'tag',
  'her',
  'exit',
  'phones',
  'luck',
  'till',
  'warp',
  'bonus',
];
/** A marker's picture, or one that isn't a marker of its own: the exit once it's open. */
type PictureKind = MarkKind | 'exitOpen';
function drawOpenExitPicture(context: CanvasRenderingContext2D): void {
  keyTile(context, 'rgba(80,220,120,.6)');
  drawIcon(context, 'exit', 5, 5, 22);
}
const markPics = new Map<PictureKind, string>();
/* A picture, as an image URL (drawn once, then kept). */
function markPic(kind: PictureKind): string {
  let url = markPics.get(kind);
  if (url === undefined) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = TILE * 2;
    const context = context2d(canvas);
    context.imageSmoothingEnabled = false;
    context.scale(2, 2);
    if (kind === 'exitOpen') drawOpenExitPicture(context);
    else MARKS[kind].draw(context);
    url = canvas.toDataURL();
    markPics.set(kind, url);
  }
  return url;
}
function markImg(kind: PictureKind): string {
  return `<img alt="" src="${markPic(kind)}">`;
}
function keyHtml(kinds: readonly MarkKind[]): string {
  return kinds
    .map((kind) => `<div>${markImg(kind)}<span>${MARKS[kind].label}</span></div>`)
    .join('');
}
byId('titleKey').innerHTML = keyHtml([
  'tag',
  'exit',
  'phones',
  'luck',
  'till',
  'warp',
  'bonus',
  'her',
]);

/* The goal bar: what to do next, in words. */
let goalbarHtml = '';
function updateGoalbar(): void {
  if (!map || gameState === 'title' || gameState === 'over') return;
  const open = exitOpen();
  let html: string;
  if (open)
    html = `${markImg('exitOpen')}<span>${t('{exit} OPEN: RUN!', { exit: t(map.exitLabel) })}</span>`;
  else {
    const parts: string[] = [];
    if (tagCount)
      parts.push(
        `${markImg('tag')}<span>${t(tagCount === 1 ? '{n} TAG' : '{n} TAGS', { n: tagCount })}</span>`,
      );
    if (her && !her.found) parts.push(`${markImg('her')}<span>${t('FIND ARIELLE')}</span>`);
    html = `${parts.join('<span>+</span>')}<span>${t('THEN')}</span>${markImg('exit')}<span>${t(map.exitLabel)}</span>`;
  }
  if (bagsHeld)
    html += `<span class="bags">${markImg('till')} ${t(bagsHeld === 1 ? 'PAY: {n} BAG' : 'PAY: {n} BAGS', { n: bagsHeld })}</span>`;
  if (html === goalbarHtml) return;
  goalbarHtml = html;
  goalbar.innerHTML = html;
  goalbar.classList.toggle('open', open);
}

/* First sightings: the first time each kind of marker is on screen in a run, it's ringed and named for a few
   seconds, one at a time. */
let seenMarks = new Set<MarkKind>();
let markTip: { kind: MarkKind; x: number; y: number; timeLeft: number } | null = null; // while one is named
let markTipGap = 0; // seconds before the next
function onScreen(x: number, y: number): boolean {
  const screenX = (x * TILE + TILE / 2 - camX) * scale;
  const screenY = (y * TILE + TILE / 2 - camY) * scale;
  return screenX > 24 && screenX < viewWidth - 24 && screenY > 40 && screenY < viewHeight - 24;
}
/* The first of `tiles` on screen, or null. */
function firstOnScreen(tiles: readonly Tile[]): Tile | null {
  for (const tile of tiles) if (onScreen(tile[0], tile[1])) return tile;
  return null;
}
/* Where a marker of this kind is on screen to be named, if anywhere. */
function markSpot(kind: MarkKind): Tile | null {
  if (kind === 'tag') {
    // the nearest tag to him on screen, but not under his feet
    const player = currentHero();
    let nearestTag: Tile | null = null;
    let nearestDistance = 1e9;
    for (let tileIndex = 0; tileIndex < TILE_COUNT; tileIndex++) {
      if (!hasTag(tileIndex)) continue;
      const x = tileIndex % COLS;
      const y = Math.floor(tileIndex / COLS);
      const distance = Math.abs(x - player.x) + Math.abs(y - player.y);
      if (distance > 0.5 && distance < nearestDistance && onScreen(x, y)) {
        nearestDistance = distance;
        nearestTag = [x, y];
      }
    }
    return nearestTag;
  }
  if (kind === 'her') return her && !her.found ? firstOnScreen([[her.x, her.y]]) : null;
  if (kind === 'exit') return firstOnScreen(tilesOf('E'));
  if (kind === 'phones')
    return firstOnScreen(
      headphoneSpots.filter((spot) => !spot.got).map((spot): Tile => [spot.x, spot.y]),
    );
  if (kind === 'luck')
    return firstOnScreen(
      bags.filter((bag) => bag.state === 'shelf').map((bag): Tile => [bag.x, bag.y]),
    );
  if (kind === 'till') return stage < LAST_STAGE ? firstOnScreen(tilesOf('C')) : null;
  if (kind === 'warp')
    return firstOnScreen(warpEnds.map((warpEnd): Tile => [warpEnd.x, warpEnd.y]));
  return bonusItem ? firstOnScreen([[bonusItem.x, bonusItem.y]]) : null;
}
function updateMarkTip(deltaSeconds: number): void {
  if (markTip) {
    markTip.timeLeft -= deltaSeconds;
    // a tag picked up while it's named: that's the point made
    if (markTip.kind === 'tag' && !hasTag(markTip.y * COLS + markTip.x))
      markTip.timeLeft = Math.min(markTip.timeLeft, 0.4);
    if (markTip.timeLeft <= 0) {
      markTip = null;
      markTipGap = 0.6;
    }
    return;
  }
  if (markTipGap > 0) {
    markTipGap -= deltaSeconds;
    return;
  }
  for (const kind of MARK_KINDS) {
    if (seenMarks.has(kind)) continue;
    const spot = markSpot(kind);
    if (!spot) continue;
    seenMarks.add(kind);
    markTip = { kind, x: spot[0], y: spot[1], timeLeft: 3 };
    return;
  }
}
function drawMarkTip(): void {
  if (!markTip) return;
  const mark = MARKS[markTip.kind];
  const centreX = markTip.x * TILE + TILE / 2;
  const centreY = markTip.y * TILE + TILE / 2;
  const radius = 17 + (reduceMotion ? 0 : 3 * Math.sin(clock * 8));
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1a1020';
  ctx.beginPath();
  ctx.arc(centreX, centreY, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#fff6e6';
  ctx.stroke();
  bubble(
    mark.tip ? mark.tip() : mark.label.toUpperCase(),
    centreX,
    centreY - radius + 4,
    '#1a1020',
  );
}

/* ---------- input ----------
   Tap or click where he should go: he walks there along the shortest way. The arrow pad and the arrow keys
   say which way he should go next, as in the maze-chase classic, and drop any tapped route. */
let tapMark: { x: number; y: number; age: number } | null = null; // where the last tap landed, for a little ripple
function setWant(dx: number, dy: number): void {
  if (!hero) return;
  hero.route = null;
  hero.target = null;
  hero.want = [dx, dy];
}
view.addEventListener('pointerdown', (event) => {
  if (gameState === 'card') {
    dismissCard();
    return;
  }
  if (gameState !== 'play' || !hero) return;
  initAudio();
  const viewRect = view.getBoundingClientRect();
  const worldX = (event.clientX - viewRect.left) / scale + camX;
  const worldY = (event.clientY - viewRect.top) / scale + camY;
  // his sprite stands a little above his tile: aim at the tile under the finger
  walkTo(Math.floor(worldX / TILE), Math.floor(worldY / TILE));
  tapMark = { x: worldX, y: worldY, age: 0 };
});
/* The arrow pad: anywhere on it (gaps and margin included) counts, by the angle from its centre, and sliding
   the thumb round it turns him, as on a real d-pad. Its touches never reach the floor behind it. */
const padButtons = new Map<string, HTMLButtonElement>(); // by their 'dx,dy'
for (const button of pad.querySelectorAll('button')) {
  const way = button.getAttribute('data-d');
  if (way !== null) padButtons.set(way, button);
}
let padPointer: number | null = null; // the finger on the pad
let padDir: string | null = null; // the arrow it's on, as 'dx,dy'
function padAt(event: PointerEvent): void {
  const padRect = pad.getBoundingClientRect();
  const offsetX = event.clientX - (padRect.left + padRect.width / 2);
  const offsetY = event.clientY - (padRect.top + padRect.height / 2);
  if (Math.abs(offsetX) + Math.abs(offsetY) < padRect.width * 0.08) return; // dead centre: keep the last arrow
  const way =
    Math.abs(offsetX) > Math.abs(offsetY) ? [Math.sign(offsetX), 0] : [0, Math.sign(offsetY)];
  const key = way.join(',');
  if (key === padDir) return;
  if (padDir !== null) padButtons.get(padDir)?.classList.remove('down');
  padDir = key;
  padButtons.get(key)?.classList.add('down');
  setWant(itemAt(way, 0), itemAt(way, 1));
}
function padRelease(): void {
  if (padDir !== null) padButtons.get(padDir)?.classList.remove('down');
  padPointer = null;
  padDir = null;
}
pad.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  event.stopPropagation();
  initAudio();
  if (gameState === 'card') {
    dismissCard();
    return;
  }
  if (gameState !== 'play') return;
  padRelease();
  padPointer = event.pointerId;
  try {
    pad.setPointerCapture(event.pointerId);
  } catch {
    /* the finger is already gone: this press is all there is */
  }
  padAt(event);
});
pad.addEventListener('pointermove', (event) => {
  if (event.pointerId === padPointer) padAt(event);
});
for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
  pad.addEventListener(eventName, (event) => {
    if (event.pointerId === padPointer) padRelease();
  });
}
// arrows and WASD
const KEYS: Readonly<Record<string, Direction>> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  W: [0, -1],
  S: [0, 1],
  A: [-1, 0],
  D: [1, 0],
};
window.addEventListener('keydown', (event) => {
  const key = event.key;
  const way = KEYS[key];
  if (way) {
    event.preventDefault();
    if (gameState === 'card') {
      dismissCard();
      return;
    }
    setWant(way[0], way[1]);
    return;
  }
  if (key === ' ' || key === 'Enter') {
    event.preventDefault();
    if (event.repeat) return;
    if (gameState === 'title') startGame();
    else if (gameState === 'card') dismissCard();
    else if (gameState === 'over') startGame();
  } else if (key === 'm' || key === 'M') toggleMute();
});

/* ---------- buttons, and off we go ---------- */
// M toggles the sound too (see keydown above)
const toggleMute = muteButton(byId('mute'));
onLevelPick(LEVELS, (picked) => {
  level = picked;
  startGame();
});
byId('go').addEventListener('click', (event) => {
  event.stopPropagation();
  dismissCard();
});
byId('levels').addEventListener('click', () => {
  map = null;
  setState('title');
  overScreen.hidden = true;
  titleScreen.hidden = false;
});
byId('again').addEventListener('click', startGame);
window.addEventListener('resize', padLayout);
padLayout();
startLoop(update, draw, { pauseWhenHidden: true });
