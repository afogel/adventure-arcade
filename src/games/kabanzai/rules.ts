// Kabanzai!: the rules, with nothing of the page in them (tests/engine/kabanzai.test.ts plays
// them in Node).
//
// A bag is a box of cells `w` wide, `d` deep and `h` layers tall, open at the top. A thing is a
// handful of cells stuck together (a polycube). It can be turned (about the upright axis) and
// tipped over (about the left-right axis), then dropped straight down from above: it comes to
// rest on the floor or on whatever it meets first, and must end up wholly under the lid.
//
// Three more rules make it a puzzle rather than a pile:
//   - clean clothes that touch dirty ones pick up the smell,
//   - something fragile cracks when something hard is put right on top of it, and is safe (and
//     worth more) wrapped in clothes,
//   - a layer of a bag with no gap in it earns a bonus, like a line in a falling-blocks game.

/** A cell of a thing or a bag: across, back-to-front (0 is the far side), and up. */
export type Cell = readonly [x: number, y: number, z: number];

/** Whether a piece of clothing has been worn. Things that aren't clothes are neither. */
export type Wash = 'clean' | 'dirty' | 'none';

export interface Kind {
  id: string;
  /** In English; the page translates it. */
  name: string;
  cells: readonly Cell[];
  wash: Wash;
  /** Cracks under something hard. */
  fragile: boolean;
  /** The first stage (0, 1, 2...) it can turn up on. */
  from: number;
  /** How often it turns up, next to the others. */
  often: number;
}

/** Clothes are soft: they pad fragile things and can lie on them. */
export function isSoft(kind: Kind): boolean {
  return kind.wash !== 'none';
}

const flat = (...at: readonly (readonly [number, number])[]): Cell[] =>
  at.map(([x, y]): Cell => [x, y, 0]);

export const KINDS: readonly Kind[] = [
  // clean clothes
  {
    id: 'socks',
    name: 'CLEAN SOCKS',
    cells: flat([0, 0], [1, 0]),
    wash: 'clean',
    fragile: false,
    from: 0,
    often: 3,
  },
  {
    id: 'tee',
    name: 'CLEAN TEE',
    cells: flat([0, 0], [1, 0], [0, 1]),
    wash: 'clean',
    fragile: false,
    from: 0,
    often: 4,
  },
  {
    id: 'jeans',
    name: 'JEANS',
    cells: flat([0, 0], [1, 0], [2, 0]),
    wash: 'clean',
    fragile: false,
    from: 0,
    often: 3,
  },
  {
    id: 'yukata',
    name: 'YUKATA',
    cells: flat([0, 0], [1, 0], [0, 1], [1, 1]),
    wash: 'clean',
    fragile: false,
    from: 1,
    often: 3,
  },
  {
    id: 'heattech',
    name: 'THERMALS',
    cells: flat([0, 0], [1, 0], [1, 1], [2, 1]),
    wash: 'clean',
    fragile: false,
    from: 2,
    often: 2,
  },
  // dirty clothes
  {
    id: 'dsock',
    name: 'DIRTY SOCK',
    cells: flat([0, 0]),
    wash: 'dirty',
    fragile: false,
    from: 0,
    often: 3,
  },
  {
    id: 'dundies',
    name: 'DIRTY UNDIES',
    cells: flat([0, 0], [1, 0]),
    wash: 'dirty',
    fragile: false,
    from: 0,
    often: 3,
  },
  {
    id: 'dtee',
    name: 'DIRTY TEE',
    cells: flat([0, 0], [1, 0], [0, 1]),
    wash: 'dirty',
    fragile: false,
    from: 0,
    often: 4,
  },
  {
    id: 'dtowel',
    name: 'DAMP TOWEL',
    cells: flat([0, 0], [1, 0], [2, 0]),
    wash: 'dirty',
    fragile: false,
    from: 1,
    often: 2,
  },
  {
    id: 'dhoodie',
    name: 'DIRTY HOODIE',
    cells: flat([0, 0], [1, 0], [2, 0], [1, 1]),
    wash: 'dirty',
    fragile: false,
    from: 1,
    often: 3,
  },
  // chotchkes
  {
    id: 'gacha',
    name: 'GACHA CAPSULE',
    cells: [[0, 0, 0]],
    wash: 'none',
    fragile: false,
    from: 0,
    often: 2,
  },
  {
    id: 'kitkat',
    name: 'MATCHA KITKATS',
    cells: flat([0, 0], [1, 0]),
    wash: 'none',
    fragile: false,
    from: 0,
    often: 3,
  },
  {
    id: 'neko',
    name: 'LUCKY CAT',
    cells: [
      [0, 0, 0],
      [0, 0, 1],
    ],
    wash: 'none',
    fragile: true,
    from: 0,
    often: 3,
  },
  {
    id: 'cups',
    name: 'TEA CUPS',
    cells: flat([0, 0], [1, 0]),
    wash: 'none',
    fragile: true,
    from: 1,
    often: 2,
  },
  {
    id: 'sake',
    name: 'SAKE BOTTLE',
    cells: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 0, 2],
    ],
    wash: 'none',
    fragile: true,
    from: 1,
    often: 3,
  },
  {
    id: 'tower',
    name: 'TOKYO TOWER',
    cells: [
      [0, 0, 0],
      [1, 0, 0],
      [0, 0, 1],
    ],
    wash: 'none',
    fragile: false,
    from: 1,
    often: 3,
  },
  {
    id: 'umbrella',
    name: 'UMBRELLA',
    cells: flat([0, 0], [1, 0], [2, 0], [3, 0]),
    wash: 'none',
    fragile: false,
    from: 2,
    often: 2,
  },
  {
    id: 'bowl',
    name: 'RAMEN BOWL',
    cells: flat([0, 0], [1, 0], [0, 1], [1, 1]),
    wash: 'none',
    fragile: true,
    from: 2,
    often: 2,
  },
  {
    id: 'daruma',
    name: 'DARUMA',
    cells: [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ],
    wash: 'none',
    fragile: false,
    from: 2,
    often: 2,
  },
  {
    id: 'torii',
    name: 'MINI TORII',
    cells: [
      [0, 0, 0],
      [2, 0, 0],
      [0, 0, 1],
      [1, 0, 1],
      [2, 0, 1],
    ],
    wash: 'none',
    fragile: false,
    from: 3,
    often: 2,
  },
];

/* ---------- turning things over ---------- */

/** The same shape pushed into the corner (its lowest cell on each axis at 0), cells in order. */
export function settled(cells: readonly Cell[]): Cell[] {
  let x0 = Infinity,
    y0 = Infinity,
    z0 = Infinity;
  for (const [x, y, z] of cells) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    z0 = Math.min(z0, z);
  }
  return cells
    .map(([x, y, z]): Cell => [x - x0, y - y0, z - z0])
    .sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
}

/** A quarter turn, seen from above: what pointed right now points to the front. */
export function turned(cells: readonly Cell[]): Cell[] {
  return settled(cells.map(([x, y, z]): Cell => [-y, x, z]));
}

/** Tipped over towards the front: what stood up now lies down, front to back. */
export function tipped(cells: readonly Cell[]): Cell[] {
  return settled(cells.map(([x, y, z]): Cell => [x, z, -y]));
}

/** How much room a shape takes: across, front to back, and up. */
export function extent(cells: readonly Cell[]): [w: number, d: number, h: number] {
  let w = 0,
    d = 0,
    h = 0;
  for (const [x, y, z] of cells) {
    w = Math.max(w, x + 1);
    d = Math.max(d, y + 1);
    h = Math.max(h, z + 1);
  }
  return [w, d, h];
}

const shapeKey = (cells: readonly Cell[]): string => cells.map((c) => c.join(',')).join(' ');

/** Every different way up a shape can be put down (at most 24). */
export function everyWayUp(cells: readonly Cell[]): Cell[][] {
  const seen = new Map<string, Cell[]>();
  const todo = [settled(cells)];
  for (let next = todo.pop(); next !== undefined; next = todo.pop()) {
    const key = shapeKey(next);
    if (seen.has(key)) continue;
    seen.set(key, next);
    todo.push(turned(next), tipped(next));
  }
  return [...seen.values()];
}

/* ---------- bags ---------- */

export interface BagSize {
  w: number;
  d: number;
  h: number;
}

/** Something packed: what, which way up, the cell its corner is at, and optional booster protection. */
export interface Packed {
  kind: Kind;
  cells: readonly Cell[];
  x: number;
  y: number;
  z: number;
  /** Protected by Bubble Wrap: cannot crack under hard items and counts as padded. */
  wrapped?: boolean;
  /** Sealed in an Airtight Pouch: dirty clothes cannot make clean clothes smelly. */
  sealed?: boolean;
}

/**
 * Who is in each cell of a bag: the place in `packed` of the thing there, or -1. Read it with
 * `at`, which answers -1 outside the bag too.
 */
export interface Fill {
  size: BagSize;
  who: Int16Array;
}

export function fillOf(size: BagSize, packed: readonly Packed[]): Fill {
  const who = new Int16Array(size.w * size.d * size.h).fill(-1);
  packed.forEach((thing, index) => {
    for (const [cx, cy, cz] of thing.cells)
      who[thing.x + cx + (thing.y + cy) * size.w + (thing.z + cz) * size.w * size.d] = index;
  });
  return { size, who };
}

export function at(fill: Fill, x: number, y: number, z: number): number {
  const { w, d, h } = fill.size;
  if (x < 0 || y < 0 || z < 0 || x >= w || y >= d || z >= h) return -1;
  return fill.who[x + y * w + z * w * d] ?? -1;
}

function clear(fill: Fill, cells: readonly Cell[], x: number, y: number, z: number): boolean {
  return cells.every(([cx, cy, cz]) => at(fill, x + cx, y + cy, z + cz) < 0);
}

/**
 * How high a shape dropped with its corner at (x, y) comes to rest, or null when it can't go
 * there: over the side, or sticking out of the top.
 */
export function landing(fill: Fill, cells: readonly Cell[], x: number, y: number): number | null {
  const [w, d, h] = extent(cells);
  const { size } = fill;
  if (x < 0 || y < 0 || x + w > size.w || y + d > size.d || h > size.h) return null;
  let z = size.h - h;
  if (!clear(fill, cells, x, y, z)) return null;
  while (z > 0 && clear(fill, cells, x, y, z - 1)) z -= 1;
  return z;
}

/** True when the shape has somewhere to go in the bag, some way up. */
export function fitsSomewhere(fill: Fill, cells: readonly Cell[]): boolean {
  for (const way of everyWayUp(cells))
    for (let y = 0; y < fill.size.d; y++)
      for (let x = 0; x < fill.size.w; x++) if (landing(fill, way, x, y) !== null) return true;
  return false;
}

/* ---------- what a packed bag is worth ---------- */

const SIDES: readonly Cell[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** What has become of each thing in a bag, in the order of `packed`, and the bag's full layers. */
export interface Verdict {
  /** Clean clothes touching dirty ones. */
  smelly: boolean[];
  /** Fragile, with something hard right on top. */
  cracked: boolean[];
  /** Fragile, whole, and touching something soft. */
  padded: boolean[];
  /** Layers with no gap in them, counted from the floor up. */
  layers: number;
}

export function judge(size: BagSize, packed: readonly Packed[]): Verdict {
  const fill = fillOf(size, packed);
  const smelly = packed.map(() => false);
  const cracked = packed.map(() => false);
  const padded = packed.map(() => false);
  packed.forEach((thing, index) => {
    let soft = false;
    for (const [cx, cy, cz] of thing.cells) {
      for (const [dx, dy, dz] of SIDES) {
        const other = at(fill, thing.x + cx + dx, thing.y + cy + dy, thing.z + cz + dz);
        const beside = other >= 0 && other !== index ? packed[other] : undefined;
        if (beside === undefined) continue;
        if (thing.kind.wash === 'clean' && beside.kind.wash === 'dirty' && beside.sealed !== true)
          smelly[index] = true;
        if (isSoft(beside.kind)) soft = true;
        else if (thing.kind.fragile && dz === 1 && thing.wrapped !== true) cracked[index] = true;
      }
    }
    padded[index] = thing.kind.fragile && (soft || thing.wrapped === true);
  });
  cracked.forEach((broke, index) => {
    if (broke) padded[index] = false;
  });
  let layers = 0;
  for (let z = 0; z < size.h; z++) {
    let full = true;
    for (let i = 0; i < size.w * size.d; i++)
      if ((fill.who[i + z * size.w * size.d] ?? -1) < 0) full = false;
    if (full) layers += 1;
  }
  return { smelly, cracked, padded, layers };
}

export const POINTS = {
  /** Per cell of a thing packed. */
  cell: 20,
  layer: 200,
  padded: 60,
  cracked: -100,
  smelly: -80,
  /** Per thing left in the hotel room. */
  left: -40,
  /** Nothing left behind. */
  everything: 300,
  /** Per second left on the clock, when nothing is left behind. */
  second: 5,
  /** Nothing left behind, nothing cracked, nothing smelly. */
  spotless: 500,
} as const;

export interface Tally {
  packed: number;
  cells: number;
  layers: number;
  padded: number;
  cracked: number;
  smelly: number;
  left: number;
  seconds: number;
  everything: boolean;
  spotless: boolean;
  total: number;
}

const count = (flags: readonly boolean[]): number => flags.filter(Boolean).length;

/**
 * The score for a stage: its bags as packed, `left` things not packed, `seconds` on the clock.
 * While the stage is still being packed (`done` false) nothing is counted for finishing.
 */
export function tallyOf(
  bags: readonly { size: BagSize; packed: readonly Packed[] }[],
  left: number,
  seconds: number,
  done = true,
): Tally {
  const tally: Tally = {
    packed: 0,
    cells: 0,
    layers: 0,
    padded: 0,
    cracked: 0,
    smelly: 0,
    left,
    seconds: 0,
    everything: false,
    spotless: false,
    total: 0,
  };
  for (const bag of bags) {
    const verdict = judge(bag.size, bag.packed);
    tally.packed += bag.packed.length;
    for (const thing of bag.packed) tally.cells += thing.cells.length;
    tally.layers += verdict.layers;
    tally.padded += count(verdict.padded);
    tally.cracked += count(verdict.cracked);
    tally.smelly += count(verdict.smelly);
  }
  tally.everything = done && left === 0 && tally.packed > 0;
  tally.spotless = tally.everything && tally.cracked === 0 && tally.smelly === 0;
  tally.seconds = tally.everything ? Math.max(0, Math.floor(seconds)) : 0;
  tally.total = Math.max(
    0,
    tally.cells * POINTS.cell +
      tally.layers * POINTS.layer +
      tally.padded * POINTS.padded +
      tally.cracked * POINTS.cracked +
      tally.smelly * POINTS.smelly +
      tally.left * POINTS.left +
      (tally.everything ? POINTS.everything + tally.seconds * POINTS.second : 0) +
      (tally.spotless ? POINTS.spotless : 0),
  );
  return tally;
}

/* ---------- what there is to pack ---------- */

/** True when putting `thing` into the bag would make nothing smelly and crack nothing. */
function harmless(fill: Fill, packed: readonly Packed[], thing: Packed): boolean {
  for (const [cx, cy, cz] of thing.cells) {
    for (const [dx, dy, dz] of SIDES) {
      const other = at(fill, thing.x + cx + dx, thing.y + cy + dy, thing.z + cz + dz);
      const beside = other >= 0 ? packed[other] : undefined;
      if (beside === undefined) continue;
      const washes = [thing.kind.wash, beside.kind.wash];
      if (washes.includes('clean') && washes.includes('dirty')) return false;
      if (dz === -1 && beside.kind.fragile && !isSoft(thing.kind)) return false;
    }
  }
  return true;
}

/** Empty cells that would be shut in right under the thing. */
function gapsUnder(fill: Fill, thing: Packed): number {
  let gaps = 0;
  for (const [cx, cy, cz] of thing.cells) {
    if (thing.cells.some(([ox, oy, oz]) => ox === cx && oy === cy && oz === cz - 1)) continue;
    for (let z = thing.z + cz - 1; z >= 0 && at(fill, thing.x + cx, thing.y + cy, z) < 0; z--)
      gaps += 1;
  }
  return gaps;
}

function pick(kinds: readonly Kind[], random: () => number): Kind | undefined {
  let roll = random() * kinds.reduce((sum, kind) => sum + kind.often, 0);
  for (const kind of kinds) {
    roll -= kind.often;
    if (roll < 0) return kind;
  }
  return kinds[kinds.length - 1];
}

/** A load and the way it was packed to make it. */
export interface Packing {
  things: Kind[];
  cells: number;
  bags: { size: BagSize; packed: Packed[] }[];
}

/**
 * One go at filling bags of these sizes with `target` cells' worth of `kinds`, one harmless thing
 * at a time, low and tight.
 */
export function packOnce(
  sizes: readonly BagSize[],
  kinds: readonly Kind[],
  target: number,
  random: () => number,
): Packing {
  const bags = sizes.map((size) => ({ size, packed: [] as Packed[] }));
  const things: Kind[] = [];
  let cells = 0;
  for (let misses = 0; cells < target && misses < 30;) {
    const kind = pick(kinds, random);
    if (kind === undefined) break;
    let best: { bag: (typeof bags)[number]; thing: Packed } | undefined;
    let bestCost = Infinity;
    if (cells + kind.cells.length <= target + 1) {
      for (const bag of bags) {
        const fill = fillOf(bag.size, bag.packed);
        for (const way of everyWayUp(kind.cells)) {
          for (let y = 0; y < bag.size.d; y++) {
            for (let x = 0; x < bag.size.w; x++) {
              const z = landing(fill, way, x, y);
              if (z === null) continue;
              const thing: Packed = { kind, cells: way, x, y, z };
              if (!harmless(fill, bag.packed, thing)) continue;
              // low first, no gaps, lying down rather than standing; a little chance among equals
              const cost = z * 10 + gapsUnder(fill, thing) * 25 + extent(way)[2] * 3 + random() * 6;
              if (cost < bestCost) {
                bestCost = cost;
                best = { bag, thing };
              }
            }
          }
        }
      }
    }
    if (best === undefined) {
      misses += 1;
      continue;
    }
    best.bag.packed.push(best.thing);
    things.push(kind);
    cells += kind.cells.length;
  }
  return { things, cells, bags };
}

/**
 * The things to pack into bags of these sizes on stage `stage`: a load that is known to go in
 * with nothing smelly and nothing cracked (it was packed that way to make it), filling about
 * `share` of the room. They come back in the order they went in, which is one order that works.
 */
export function load(
  sizes: readonly BagSize[],
  stage: number,
  share: number,
  random: () => number,
): Kind[] {
  const kinds = KINDS.filter((kind) => kind.from <= stage);
  const room = sizes.reduce((sum, size) => sum + size.w * size.d * size.h, 0);
  const target = Math.round(room * share);
  let best: Pick<Packing, 'things' | 'cells'> = { things: [], cells: 0 };
  for (let go = 0; go < 6 && best.cells < target - 1; go++) {
    const made = packOnce(sizes, kinds, target, random);
    if (made.cells > best.cells) best = made;
  }
  return best.things;
}

/* ---------- Candy Crush-style boosters, stars, streaks & hints ---------- */

export type BoosterId = 'squish' | 'wrap' | 'pouch';

export const BOOSTER_POINTS = {
  squish: 120,
  wrap: 80,
  pouch: 100,
  unused: 50,
} as const;

export type StarThresholds = readonly [number, number, number];

export function starThresholds(things: readonly Kind[]): StarThresholds {
  const cells = things.reduce((sum, kind) => sum + kind.cells.length, 0);
  const base = cells * POINTS.cell;
  const s1 = Math.max(100, Math.round((base * 0.72) / 10) * 10);
  const s2 = Math.max(s1 + 100, Math.round((base + POINTS.everything) / 10) * 10);
  const s3 = Math.max(
    s2 + 200,
    Math.round((base + POINTS.everything + POINTS.spotless + POINTS.layer) / 10) * 10,
  );
  return [s1, s2, s3];
}

export function starsFor(score: number, thresholds: StarThresholds): 0 | 1 | 2 | 3 {
  if (score >= thresholds[2]) return 3;
  if (score >= thresholds[1]) return 2;
  if (score >= thresholds[0]) return 1;
  return 0;
}

export function streakBonus(streak: number, fever: boolean): number {
  if (streak < 2) return 0;
  return Math.min(120, (streak - 1) * 15) * (fever ? 2 : 1);
}

export interface Praise {
  text: string;
  color: string;
}

export function praiseFor(streak: number, cascade: number, fullLayer: boolean): Praise | null {
  if (cascade >= 2) return { text: 'KABANZAI!', color: '#ffd257' };
  if (streak >= 9) return { text: 'DIVINE!', color: '#ff9ab0' };
  if (streak >= 7 || (fullLayer && streak >= 4)) return { text: 'SUPERB!', color: '#ffd257' };
  if (streak >= 5 || fullLayer) return { text: 'SNUG!', color: '#8fe36a' };
  if (streak === 3) return { text: 'NEAT!', color: '#9fd8ff' };
  return null;
}

export interface CascadeMove {
  item: Packed;
  fromZ: number;
  toZ: number;
}

export interface CompressResult {
  removed: Packed[];
  kept: Packed[];
  moved: CascadeMove[];
}

/**
 * Vacuum-compresses the lowest soft clothing layer (falling back to the lowest soft items if none
 * sit flat on one layer), then re-settles every remaining item downward by gravity.
 */
export function compressBag(size: BagSize, packed: readonly Packed[]): CompressResult {
  let targetZ = -1;
  for (let z = 0; z < size.h; z++) {
    const flatSoft = packed.some(
      (thing) => isSoft(thing.kind) && thing.cells.every(([, , cz]) => thing.z + cz === z),
    );
    if (flatSoft) {
      targetZ = z;
      break;
    }
  }
  const removedSet = new Set<number>();
  if (targetZ >= 0) {
    packed.forEach((thing, idx) => {
      if (isSoft(thing.kind) && thing.cells.every(([, , cz]) => thing.z + cz === targetZ)) {
        removedSet.add(idx);
      }
    });
  } else {
    let minSoftZ = Infinity;
    for (const thing of packed) {
      if (isSoft(thing.kind)) minSoftZ = Math.min(minSoftZ, thing.z);
    }
    if (Number.isFinite(minSoftZ)) {
      packed.forEach((thing, idx) => {
        if (isSoft(thing.kind) && thing.z === minSoftZ) removedSet.add(idx);
      });
    }
  }
  if (removedSet.size === 0) {
    return { removed: [], kept: [...packed], moved: [] };
  }

  const removed: Packed[] = [];
  const remaining: Packed[] = [];
  packed.forEach((thing, idx) => {
    if (removedSet.has(idx)) removed.push(thing);
    else remaining.push(thing);
  });

  // Sort ascending by z so lower items always settle before items stacked above them.
  remaining.sort((a, b) => a.z - b.z);
  const kept: Packed[] = [];
  const moved: CascadeMove[] = [];
  for (const thing of remaining) {
    const fill = fillOf(size, kept);
    const landed = landing(fill, thing.cells, thing.x, thing.y);
    const toZ = landed ?? thing.z;
    const settledThing: Packed = { ...thing, z: toZ };
    kept.push(settledThing);
    if (toZ < thing.z) {
      moved.push({ item: settledThing, fromZ: thing.z, toZ });
    }
  }
  return { removed, kept, moved };
}

/** Empty cells on any layer that has only 1 or 2 gaps remaining. */
export function nearFullCells(size: BagSize, packed: readonly Packed[]): Cell[] {
  const fill = fillOf(size, packed);
  const out: Cell[] = [];
  for (let z = 0; z < size.h; z++) {
    const holes: Cell[] = [];
    for (let y = 0; y < size.d; y++) {
      for (let x = 0; x < size.w; x++) {
        if (at(fill, x, y, z) < 0) holes.push([x, y, z]);
      }
    }
    if (holes.length === 1 || holes.length === 2) {
      out.push(...holes);
    }
  }
  return out;
}

export interface Suggestion {
  bag: number;
  x: number;
  y: number;
  z: number;
  cells: Cell[];
  needsReshape: boolean;
}

/**
 * Picks a smart harmless move for the idle shimmer: prefers completing a full layer, padding a
 * fragile item, sitting low, and avoiding gaps underneath. Tries the current orientation first.
 */
export function suggestMove(
  bags: readonly { size: BagSize; packed: readonly Packed[] }[],
  kind: Kind,
  currentCells: readonly Cell[],
): Suggestion | null {
  const evaluate = (
    orientations: readonly (readonly Cell[])[],
    needsReshape: boolean,
  ): Suggestion | null => {
    let best: Suggestion | null = null;
    let bestCost = Infinity;
    bags.forEach((bag, bagIndex) => {
      const fill = fillOf(bag.size, bag.packed);
      const before = judge(bag.size, bag.packed);
      const beforePadded = before.padded.filter(Boolean).length;
      for (const way of orientations) {
        for (let y = 0; y < bag.size.d; y++) {
          for (let x = 0; x < bag.size.w; x++) {
            const z = landing(fill, way, x, y);
            if (z === null) continue;
            const candidate: Packed = { kind, cells: way, x, y, z };
            if (!harmless(fill, bag.packed, candidate)) continue;
            const after = judge(bag.size, [...bag.packed, candidate]);
            const completesLayer = after.layers > before.layers;
            const addsPad = after.padded.filter(Boolean).length > beforePadded;
            const cost =
              (completesLayer ? -1000 : 0) +
              (addsPad ? -150 : 0) +
              z * 10 +
              gapsUnder(fill, candidate) * 25 +
              extent(way)[2] * 2;
            if (cost < bestCost) {
              bestCost = cost;
              best = { bag: bagIndex, x, y, z, cells: [...way], needsReshape };
            }
          }
        }
      }
    });
    return best;
  };

  const direct = evaluate([currentCells], false);
  if (direct !== null) return direct;
  const curKey = shapeKey(settled(currentCells));
  const others = everyWayUp(currentCells).filter((way) => shapeKey(way) !== curKey);
  return evaluate(others, true);
}
