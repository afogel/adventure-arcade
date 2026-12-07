// Scene 2, the forest: dark trees waiting for light. Draw your finger across the leaves and
// they take the colour of the moment, which drifts as you go: magenta, violet, sea blue, green,
// ember red. The leaves are painted once onto their own canvas and only the ones you touch change.
import { BG_FOREST } from './assets.js';
import { eggTone } from './music';
import { TREE_KINDS, treeArt } from './trees';
import {
  WORLD_H,
  WORLD_W,
  canvasOf,
  dist,
  paintOver,
  paintWood,
  schemeColour,
  rgba,
  seeded,
} from './world';
import type { Colour, RGB, Scene, World } from './world';

/** Lit leaves (share of all of them) that make the scene complete. */
const ENOUGH = 0.65;
/** How far the light reaches from your finger, world px. */
const BRUSH = 30;
/** Leaves and bark before any light: three tones. */
const DARK: readonly Colour[] = [
  [10, 15, 16],
  [17, 26, 25],
  [28, 40, 36],
];
/** How much of the light each tone takes. */
const TONE = [0.34, 0.66, 1] as const;

interface Leaf {
  x: number;
  y: number;
  w: number;
  h: number;
  tone: 0 | 1 | 2;
  /** from the tree art: how much light this bit takes, 0..1 (the drawn trees use `tone`) */
  shade?: number;
  tree: number;
  lit: boolean;
  rgb: RGB;
  /** where its patch of the wood is across the colours of the moment, 0..1 */
  phase?: number;
}

interface Tree {
  x: number;
  y: number;
  cx: number;
  cy: number;
  size: number;
  /** summed colour of its lit leaves, and how many */
  sum: RGB;
  lit: number;
  count: number;
}

/** trunk x, foot y, canopy size */
const TREES: readonly (readonly [number, number, number])[] = [
  [96, 330, 62],
  [226, 318, 60],
  [30, 452, 84],
  [166, 440, 92],
  [296, 456, 82],
];

export function forest(world: World): Scene {
  const { ctx } = world;
  const [bgCanvas, bg] = canvasOf(WORLD_W, WORLD_H);
  paintWood(bg, 21, 300);
  paintOver(bg, BG_FOREST);
  const [leafCanvas, leafG] = canvasOf(WORLD_W, WORLD_H);

  let leaves: Leaf[] = [];
  let trees: Tree[] = [];
  let litCount = 0;
  let drawn = false;
  let stroke = 0;
  let pointer: { x: number; y: number } | null = null;
  let lastTone = 0;

  const paintLeaf = (leaf: Leaf, bright = 0): void => {
    const shade = leaf.shade;
    const dark: Colour =
      shade === undefined
        ? (DARK[leaf.tone] ?? [0, 0, 0])
        : [10 + shade * 34, 12 + shade * 40, 22 + shade * 88];
    const take = shade === undefined ? TONE[leaf.tone] : 0.3 + shade * 0.9;
    const t = leaf.lit ? Math.min(1, Math.max(0, take + bright)) : 0;
    leafG.fillStyle = rgba([0, 1, 2].map((k) => (dark[k] ?? 0) * (1 - t) + (leaf.rgb[k] ?? 0) * t));
    leafG.fillRect(leaf.x, leaf.y, leaf.w, leaf.h);
  };

  const build = (): void => {
    const rnd = seeded(303);
    leaves = [];
    trees = [];
    leafG.clearRect(0, 0, WORLD_W, WORLD_H);
    TREES.forEach(([x, y, size], index) => {
      if (art.ready()) {
        // the tree art, taken apart into 2x2 world-pixel bits that can each hold a colour
        const side = Math.round(size * 2.5);
        const kind = (index * 5 + 2) % TREE_KINDS;
        trees.push({ x, y, cx: x, cy: y - side * 0.62, size, sum: [0, 0, 0], lit: 0, count: 0 });
        for (let wy = 0; wy < side; wy += 2) {
          for (let wx = 0; wx < side; wx += 2) {
            const light = art.lightAt(kind, (wx + 1) / side, (wy + 1) / side);
            if (light < 0) continue;
            // lit from the ground: the crown takes less of the light than the foot
            const shade = light * (0.5 + 0.5 * (wy / side));
            leaves.push({
              x: Math.round(x - side / 2) + wx,
              y: y + 3 - side + wy,
              w: 2,
              h: 2,
              tone: 1,
              shade,
              tree: index,
              lit: false,
              rgb: [0, 0, 0],
            });
          }
        }
        return;
      }
      const trunkH = size * 1.55;
      const cx = x + (rnd() - 0.5) * size * 0.3;
      const cy = y - trunkH - size * 0.25;
      trees.push({ x, y, cx, cy, size, sum: [0, 0, 0], lit: 0, count: 0 });
      // the trunk, leaning and forking, as chunky bark pixels
      const lean = (rnd() - 0.5) * size * 0.7;
      const limbs: [number, number, number, number, number][] = [
        [x, y, cx + lean * 0.3, cy + size * 0.3, size * 0.16],
      ];
      for (let b = 0; b < 3; b++) {
        const t = 0.45 + b * 0.18;
        const bx = x + (cx + lean * 0.3 - x) * t;
        const by = y + (cy + size * 0.3 - y) * t;
        limbs.push([
          bx,
          by,
          cx + (rnd() - 0.5) * size * 1.6,
          cy + (rnd() - 0.6) * size * 0.7,
          size * 0.07,
        ]);
      }
      for (const [ax, ay, bx, by, width] of limbs) {
        const steps = Math.ceil(dist(ax, ay, bx, by) / 2);
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const w = Math.max(2, Math.round(width * (1 - t * 0.6)));
          for (let k = 0; k < w; k += 2) {
            leaves.push({
              x: Math.round(ax + (bx - ax) * t + Math.sin(t * 6 + index) * 2 - w / 2 + k),
              y: Math.round(ay + (by - ay) * t),
              w: 2,
              h: 2,
              // lit from below-left: the near edge of the bark is brightest
              tone: k === 0 ? 2 : k < w / 2 ? 1 : 0,
              tree: index,
              lit: false,
              rgb: [0, 0, 0],
            });
          }
        }
      }
      // the canopy: heaps of leaves, their undersides catching the most light
      const heaps = 11;
      for (let i = 0; i < heaps; i++) {
        const a = (i / heaps) * Math.PI * 2 + rnd();
        const r = size * 0.55 * Math.sqrt(rnd());
        const hx = cx + Math.cos(a) * r * 1.35;
        const hy = cy + Math.sin(a) * r * 0.75;
        const rx = size * (0.42 + rnd() * 0.25);
        const ry = size * (0.3 + rnd() * 0.18);
        const count = Math.round((rx * ry) / 4);
        for (let n = 0; n < count; n++) {
          const la = rnd() * Math.PI * 2;
          const lr = Math.sqrt(rnd()) * 1.1;
          const ly = hy + Math.sin(la) * lr * ry;
          const roll = rnd() + ((ly - hy) / ry) * 0.5;
          leaves.push({
            x: Math.round(hx + Math.cos(la) * lr * rx),
            y: Math.round(ly),
            w: rnd() < 0.5 ? 3 : 4,
            h: rnd() < 0.7 ? 1 : 2,
            tone: roll > 0.9 ? 2 : roll > 0.4 ? 1 : 0,
            tree: index,
            lit: false,
            rgb: [0, 0, 0],
          });
        }
      }
    });
    // far trees first, dark tones under bright ones
    if (!art.ready()) leaves.sort((a, b) => a.tree - b.tree || a.tone - b.tone);
    for (const leaf of leaves) {
      const tree = trees[leaf.tree];
      if (tree) tree.count++;
      // the wood is already softly lit when you arrive; your finger moves the colours about
      if (tree && art.ready()) {
        leaf.lit = true;
        leaf.phase = patch(leaf.x, leaf.y);
        leaf.rgb = colourAt(leaf.phase);
        tree.lit++;
        tree.sum[0] += leaf.rgb[0];
        tree.sum[1] += leaf.rgb[1];
        tree.sum[2] += leaf.rgb[2];
      }
      paintLeaf(leaf);
    }
    litCount = art.ready() ? leaves.length : 0;
  };

  // once the tree art has decoded, the trees are rebuilt from it (unless you've started painting)
  const art = treeArt(() => {
    if (!drawn) build();
  });

  /**
   * Where a spot is across the garden's two or three colours of the moment: the wood is lit in
   * big soft patches, so one clump can be magenta while the one beside it is blue.
   */
  const patch = (x: number, y: number): number =>
    0.5 + 0.3 * Math.sin(x * 0.021 + 1 + stroke * 0.9) + 0.2 * Math.sin(y * 0.017 + x * 0.006);
  const colourAt = (u: number): RGB => schemeColour(u, world.clock);
  const brushColour = (): RGB => colourAt(pointer ? patch(pointer.x, pointer.y) : 0.5);
  let sweep = 0;

  const brush = (x: number, y: number): void => {
    // each stroke brings another of the moment's colours to wherever it passes
    const phase = (patch(x, y) + 0.3 + stroke * 0.23) % 1;
    const colour = colourAt(phase);
    let fresh = 0;
    for (const leaf of leaves) {
      const d = dist(x, y, leaf.x, leaf.y);
      if (d > BRUSH) continue;
      // a soft edge: far leaves only sometimes catch the light
      if (d > BRUSH * 0.55 && Math.random() > 0.35) continue;
      const tree = trees[leaf.tree];
      if (!tree) continue;
      if (leaf.phase !== phase) fresh++;
      if (leaf.lit) {
        tree.sum[0] -= leaf.rgb[0];
        tree.sum[1] -= leaf.rgb[1];
        tree.sum[2] -= leaf.rgb[2];
      } else {
        leaf.lit = true;
        tree.lit++;
        litCount++;
      }
      leaf.rgb = [colour[0], colour[1], colour[2]];
      leaf.phase = phase;
      tree.sum[0] += colour[0];
      tree.sum[1] += colour[1];
      tree.sum[2] += colour[2];
      paintLeaf(leaf, 0.25);
    }
    if (fresh > 12 && world.clock - lastTone > 0.45) {
      lastTone = world.clock;
      eggTone(Math.round((x / WORLD_W) * 9), 0, 0.45);
    }
  };

  return {
    name: 'The Forest',
    jp: '呼応する木々',
    short: 'FOREST',
    enter: () => {
      build();
      drawn = false;
      stroke = 0;
      pointer = null;
    },
    update: () => {
      // lit leaves shimmer: a few glint each frame, then settle
      if (world.reduceMotion || litCount === 0) return;
      for (let i = 0; i < 14; i++) {
        const leaf = leaves[Math.floor(Math.random() * leaves.length)];
        if (leaf?.lit === true) paintLeaf(leaf, Math.random() < 0.5 ? 0.3 : 0);
      }
      // and every lit leaf keeps turning through the colours with its patch, a few hundred a frame
      const each = Math.min(leaves.length, 700);
      for (let i = 0; i < each; i++) {
        sweep = (sweep + 1) % leaves.length;
        const leaf = leaves[sweep];
        if (leaf?.lit !== true || leaf.phase === undefined) continue;
        const tree = trees[leaf.tree];
        const next = colourAt(leaf.phase);
        if (tree) {
          tree.sum[0] += next[0] - leaf.rgb[0];
          tree.sum[1] += next[1] - leaf.rgb[1];
          tree.sum[2] += next[2] - leaf.rgb[2];
        }
        leaf.rgb = next;
        // a slow wave of brightness rolls through the wood as it turns
        paintLeaf(leaf, 0.16 * Math.sin(world.clock * 0.5 - leaf.x * 0.02 + leaf.y * 0.01));
      }
    },
    back: () => {
      ctx.drawImage(bgCanvas, 0, 0);
    },
    light: () => {
      for (const tree of trees) {
        if (tree.lit === 0) continue;
        const c = tree.sum.map((v) => v / tree.lit);
        const share = tree.lit / tree.count;
        world.blob(tree.cx, tree.cy, tree.size * 2.2, c, 0.5 * share);
        world.blob(tree.x, tree.y, tree.size * 1.2, c, 0.5 * share, 0.3);
      }
      if (pointer) world.blob(pointer.x, pointer.y, BRUSH * 1.6, brushColour(), 0.5);
    },
    front: () => {
      ctx.drawImage(leafCanvas, 0, 0);
      // the little uplighters at the foot of each tree
      for (const tree of trees) {
        ctx.fillStyle = '#07070b';
        ctx.fillRect(Math.round(tree.x - 10), tree.y, 8, 3);
        ctx.fillStyle = tree.lit > 0 ? rgba(tree.sum.map((v) => v / tree.lit)) : 'rgba(70,64,96,1)';
        ctx.fillRect(Math.round(tree.x - 9), tree.y, 6, 1);
      }
      if (pointer) {
        ctx.strokeStyle = rgba(brushColour(), 0.8);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
    down: (x, y) => {
      drawn = true;
      stroke++;
      pointer = { x, y };
      brush(x, y);
    },
    move: (x, y) => {
      if (!pointer) return;
      // fill in between, so a quick stroke leaves no gaps
      const steps = Math.ceil(dist(pointer.x, pointer.y, x, y) / (BRUSH * 0.5));
      for (let s = 1; s <= steps; s++) {
        brush(pointer.x + ((x - pointer.x) * s) / steps, pointer.y + ((y - pointer.y) * s) / steps);
      }
      pointer = { x, y };
    },
    up: () => {
      pointer = null;
    },
    progress: () => (leaves.length === 0 ? 0 : litCount / leaves.length / ENOUGH),
    points: () =>
      leaves.length === 0 ? 0 : Math.round(Math.min(1, litCount / leaves.length / ENOUGH) * 1000),
    hint: () => 'DRAW LIGHT ACROSS THE LEAVES',
    tally: () =>
      `LIT ${String(leaves.length === 0 ? 0 : Math.round((litCount / leaves.length) * 100))}%`,
    idle: () => !drawn,
  };
}
