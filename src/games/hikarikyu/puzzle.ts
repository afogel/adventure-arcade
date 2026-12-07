// Hikarikyu's rules, with no drawing: who resonates with whom, where a touch's light reaches,
// how a garden's wishes are made (always from a real answer) and the fewest touches that grant them.
import { CHANNELS } from './gardens';
import type { Channel, GardenDef, Mask } from './gardens';

/** Eggs closer than this (world px, between where they stand) resonate with each other. */
export const LINK_R = 84;
/** An egg closer than this to a tree's trunk lights the tree, and the tree lights it. */
export const TREE_R = 96;
/** At high tide, floating eggs this close resonate across the water. */
export const WATER_R = 150;

export type Tide = 0 | 1;

export interface Tap {
  egg: number;
  channel: Channel;
  tide: Tide;
}

/** The garden as a graph, worked out once. Egg sets are bitmasks (egg i is bit i). */
export interface Graph {
  count: number;
  /** eggs each egg resonates with on land (and at low tide) */
  near: readonly number[];
  /** extra eggs each floating egg resonates with at high tide */
  water: readonly number[];
  /** trees each egg lights (bitmask over trees) */
  treesOf: readonly number[];
  /** eggs each tree lights (bitmask over eggs) */
  eggsOf: readonly number[];
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function buildGraph(garden: GardenDef): Graph {
  const eggs = garden.eggs;
  const near: number[] = [];
  const water: number[] = [];
  const treesOf: number[] = [];
  const eggsOf: number[] = garden.trees.map(() => 0);
  eggs.forEach((a, i) => {
    let n = 0;
    let w = 0;
    eggs.forEach((b, j) => {
      if (i === j) return;
      const d = dist(a.x, a.y, b.x, b.y);
      if (d <= LINK_R) n |= 1 << j;
      else if (a.float === true && b.float === true && d <= WATER_R) w |= 1 << j;
    });
    near.push(n);
    water.push(w);
    let t = 0;
    garden.trees.forEach((tree, k) => {
      if (dist(a.x, a.y, tree.x, tree.y) <= TREE_R) {
        t |= 1 << k;
        eggsOf[k] = (eggsOf[k] ?? 0) | (1 << i);
      }
    });
    treesOf.push(t);
  });
  return { count: eggs.length, near, water, treesOf, eggsOf };
}

function bitsOf(mask: number): number[] {
  const out: number[] = [];
  for (let i = 0; mask >> i !== 0; i++) if ((mask >> i) & 1) out.push(i);
  return out;
}

/** The eggs a touch on `egg` lights: itself, the eggs it resonates with, and every egg of every tree it lights. */
export function reach(graph: Graph, egg: number, tide: Tide): number {
  let mask = (1 << egg) | (graph.near[egg] ?? 0);
  if (tide === 1) mask |= graph.water[egg] ?? 0;
  for (const t of bitsOf(graph.treesOf[egg] ?? 0)) mask |= graph.eggsOf[t] ?? 0;
  return mask;
}

/** The fewest of `options` (egg sets) whose union is exactly `want`, or Infinity. */
function fewest(want: number, options: readonly number[]): number {
  const memo = new Map<number, number>();
  const go = (covered: number): number => {
    if (covered === want) return 0;
    const known = memo.get(covered);
    if (known !== undefined) return known;
    // the lowest egg still dark must be lit by one of the options that covers it
    const left = want & ~covered;
    const low = left & -left;
    let best = Infinity;
    for (const option of options) if (option & low) best = Math.min(best, 1 + go(covered | option));
    memo.set(covered, best);
    return best;
  };
  return go(0);
}

/**
 * The fewest touches that light every egg exactly as wished (`wish[i]` is egg i's mask), counting
 * a turn of the tide as a touch. Each colour is its own puzzle (light only adds), so: for each
 * colour, the fewest touches whose reach stays inside the eggs that want that colour.
 */
export function par(graph: Graph, wish: readonly Mask[], tidal: boolean): number {
  let lowOnly = 0;
  let any = 0;
  for (const channel of CHANNELS) {
    let want = 0;
    wish.forEach((m, i) => {
      if (m & channel) want |= 1 << i;
    });
    if (want === 0) continue;
    const low: number[] = [];
    const all: number[] = [];
    for (let egg = 0; egg < graph.count; egg++) {
      for (const tide of tidal ? ([0, 1] as const) : ([0] as const)) {
        const r = reach(graph, egg, tide);
        if ((r & ~want) !== 0) continue;
        all.push(r);
        if (tide === 0) low.push(r);
      }
    }
    lowOnly += fewest(want, low);
    any += fewest(want, all);
  }
  // starting at low tide, any answer that needs the high tide turns it once
  return tidal ? Math.min(lowOnly, 1 + any) : lowOnly;
}

/** Every egg's wish after these touches. */
export function wishesFrom(graph: Graph, taps: readonly Tap[]): Mask[] {
  const wish: Mask[] = new Array<Mask>(graph.count).fill(0);
  for (const tap of taps) {
    for (const egg of bitsOf(reach(graph, tap.egg, tap.tide))) {
      wish[egg] = (wish[egg] ?? 0) | tap.channel;
    }
  }
  return wish;
}

export interface Puzzle {
  wish: Mask[];
  par: number;
}

/**
 * A garden's wishes, made by really touching it `taps` times with the allowed colours, so there's
 * always an answer. Picks one that needs (nearly) all those touches and leaves some eggs dark.
 */
export function makePuzzle(
  garden: GardenDef,
  graph: Graph,
  taps: number,
  colours: Mask,
  random: () => number,
): Puzzle {
  const channels = CHANNELS.filter((c) => colours & c);
  let best: Puzzle | null = null;
  let bestGap = Infinity;
  for (let attempt = 0; attempt < 160; attempt++) {
    const chosen: Tap[] = [];
    for (let i = 0; i < taps; i++) {
      chosen.push({
        egg: Math.floor(random() * graph.count),
        channel: channels[Math.floor(random() * channels.length)] ?? CHANNELS[0],
        tide: garden.tide && random() < 0.45 ? 1 : 0,
      });
    }
    const wish = wishesFrom(graph, chosen);
    const dark = wish.filter((m) => m === 0).length;
    // some eggs must stay dark (or the wish is "light everything"), but most should glow
    if (dark === 0 || dark > graph.count * 0.5) continue;
    const p = par(graph, wish, garden.tide);
    const gap = Math.abs(taps - p) + (p < 2 ? 5 : 0);
    if (gap < bestGap) {
      best = { wish, par: p };
      bestGap = gap;
      if (gap === 0) break;
    }
  }
  if (best) return best;
  // a garden so tangled nothing fits: one touch, one colour
  const wish = wishesFrom(graph, [{ egg: 0, channel: channels[0] ?? CHANNELS[0], tide: 0 }]);
  return { wish, par: 1 };
}
