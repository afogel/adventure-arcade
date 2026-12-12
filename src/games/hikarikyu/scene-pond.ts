// Scene 3, the tidal pond: lit pines along the far bank and the foggy towers behind them, all
// mirrored in still water. Touch a tree and its light turns to a new colour, which runs down its
// reflection. Touch the water and rings spread out, breaking the mirror until it settles again.
import { beep } from '../engine/audio';
import { BG_POND } from './assets.js';
import { eggTone } from './music';
import { treeArt } from './trees';
import {
  WORLD_H,
  WORLD_W,
  canvasOf,
  dist,
  easeColour,
  paintGround,
  paintOver,
  paintSky,
  rgba,
  schemeShade,
  seeded,
} from './world';
import type { Colour, RGB, Scene, World } from './world';
import { t } from './i18n';

/** Trees to turn and rings to make: both, and the scene is complete. */
const TURNS = 5;
const RINGS = 5;
/** The far bank's ground starts here, the water here, and the near shore here. */
const BANK = 226;
const WATER = 262;
const SHORE = 432;
/** How fast a ring spreads (world px per second) and how long it lasts (seconds). */
const RING_SPEED = 38;
const RING_LIFE = 6;
/** A tree before you touch it: plain pale uplight. */
const PALE: Colour = [170, 176, 200];
const PALE2: Colour = [150, 176, 226];
const DARK: readonly Colour[] = [
  [8, 12, 13],
  [14, 22, 20],
  [24, 34, 30],
];
const TONE = [0.3, 0.62, 1] as const;
/** trunk x, canopy size, and whether it's a pine (flat tiers) or a round broadleaf */
const TREES: readonly (readonly [number, number, boolean])[] = [
  [34, 40, false],
  [100, 46, true],
  [168, 36, false],
  [228, 50, true],
  [294, 38, false],
];

interface Leaf {
  x: number;
  y: number;
  w: number;
  tone: 0 | 1 | 2;
}

interface Tree {
  x: number;
  cx: number;
  cy: number;
  size: number;
  leaves: Leaf[];
  trunk: [number, number][];
  /** the two colours that blend across it: low on the trunk side, high in the crown */
  rgb: RGB;
  target: Colour;
  rgb2: RGB;
  target2: Colour;
  flash: number;
  turned: boolean;
}

interface Ring {
  x: number;
  y: number;
  born: number;
}

export function pond(world: World): Scene {
  const { ctx } = world;
  const [bgCanvas, bg] = canvasOf(WORLD_W, WORLD_H);
  paintSky(bg, BANK, 71);
  paintGround(bg, BANK, 72, '#0b0d10', '#11161a');
  // the stones along the far bank
  for (let x = 0; x < WORLD_W; x += 5) {
    bg.fillStyle = x % 10 === 0 ? '#2c2a36' : '#191822';
    bg.fillRect(x, WATER - 3, 5, 3);
  }
  const [shoreCanvas, shore] = canvasOf(WORLD_W, WORLD_H);
  paintGround(shore, SHORE, 73);
  shore.clearRect(0, 0, WORLD_W, SHORE);
  // the painted pond replaces all of this once it has loaded: its near shore goes in front
  paintOver(bg, BG_POND, () => {
    shore.clearRect(0, 0, WORLD_W, WORLD_H);
    shore.drawImage(
      bgCanvas,
      0,
      SHORE,
      WORLD_W,
      WORLD_H - SHORE,
      0,
      SHORE,
      WORLD_W,
      WORLD_H - SHORE,
    );
  });
  {
    const rnd = seeded(74);
    // an uneven grassy edge where the near shore meets the water
    shore.fillStyle = '#0d1012';
    for (let x = 0; x < WORLD_W; x += 3) {
      const h = 3 + Math.sin(x * 0.05) * 3 + rnd() * 3;
      shore.fillRect(x, SHORE - h, 3, h + 1);
    }
    // dark leaves hanging into the top corners, as if you're looking out from under a tree
    for (let i = 0; i < 520; i++) {
      const side = rnd() < 0.5 ? 0 : 1;
      const reach = rnd() * rnd();
      const x = side === 0 ? reach * 120 : WORLD_W - reach * 100;
      const y = rnd() * rnd() * (side === 0 ? 74 : 56) * (1 - reach * 0.7);
      shore.fillStyle = rnd() < 0.25 ? '#141a18' : '#07090b';
      shore.fillRect(
        Math.round(x),
        Math.round(y),
        2 + Math.floor(rnd() * 3),
        1 + Math.floor(rnd() * 2),
      );
    }
  }

  let trees: Tree[] = [];
  let rings: Ring[] = [];
  let turns = 0;
  let ringCount = 0;
  let touched = false;
  let nextColour = 0;
  let lastDrag = 0;

  const build = (): void => {
    const rnd = seeded(707);
    trees = TREES.map(([x, size, pine], index) => {
      const trunkH = size * (pine ? 0.9 : 0.75);
      const cx = x + (pine ? size * 0.15 : 0);
      const cy = BANK + 14 - trunkH - size * 0.35;
      const heaps: [number, number, number, number][] = [];
      if (pine) {
        for (let t = 0; t < 4; t++) {
          const side = t % 2 === 0 ? 1 : -1;
          heaps.push([
            cx + side * size * 0.2,
            cy - size * 0.5 + t * size * 0.36,
            size * (0.5 + t * 0.2),
            size * 0.17,
          ]);
        }
      } else {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + rnd();
          const r = size * 0.4 * rnd();
          heaps.push([
            cx + Math.cos(a) * r * 1.3,
            cy + Math.sin(a) * r * 0.7,
            size * (0.42 + rnd() * 0.2),
            size * (0.32 + rnd() * 0.16),
          ]);
        }
      }
      const leaves: Leaf[] = [];
      for (const [hx, hy, rx, ry] of heaps) {
        const count = Math.round((rx * ry) / 2.6);
        for (let n = 0; n < count; n++) {
          const a = rnd() * Math.PI * 2;
          const r = Math.sqrt(rnd()) * 1.1;
          const y = hy + Math.sin(a) * r * ry;
          const roll = rnd() + ((y - hy) / ry) * 0.5;
          leaves.push({
            x: Math.round(hx + Math.cos(a) * r * rx),
            y: Math.round(y),
            w: rnd() < 0.5 ? 2 : 3,
            tone: roll > 0.9 ? 2 : roll > 0.4 ? 1 : 0,
          });
        }
      }
      leaves.sort((a, b) => a.tone - b.tone);
      const lean = (rnd() - 0.5) * size * 0.5;
      const trunk: [number, number][] = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        trunk.push([x + lean * t * t + Math.sin(t * 5 + index) * 2, BANK + 14 - trunkH * t]);
      }
      return {
        x,
        cx,
        cy,
        size,
        leaves,
        trunk,
        rgb: [PALE[0], PALE[1], PALE[2]],
        target: schemeShade(0, (index % 3) * 0.2),
        rgb2: [PALE2[0], PALE2[1], PALE2[2]],
        // already softly lit when you arrive: two shades of the first scheme, fading up
        target2: schemeShade(0, 0.55 + (index % 3) * 0.2),
        flash: 0,
        turned: false,
      };
    });
  };

  const turn = (tree: Tree, loud: number): void => {
    // two colours from the next scheme along, blended across the tree
    nextColour++;
    const from = Math.random() * 0.35;
    tree.target = schemeShade(nextColour, from);
    tree.target2 = schemeShade(nextColour, from + 0.5 + Math.random() * 0.15);
    tree.flash = 1;
    if (loud > 0) {
      eggTone(Math.round((tree.x / WORLD_W) * 9), 0, loud);
      if (!tree.turned) turns++;
      tree.turned = true;
    }
  };

  const ring = (x: number, y: number, loud: number): void => {
    rings.push({ x, y, born: world.clock });
    if (rings.length > 8) rings.shift();
    if (loud > 0) {
      beep(196 + (1 - (y - WATER) / (SHORE - WATER)) * 130, 1.4, 'sine', 0.045 * loud, -70);
      eggTone(Math.round((x / WORLD_W) * 9) + 1, 0.08, 0.4 * loud);
    }
  };

  const treeAt = (x: number, y: number): Tree | null => {
    let found: Tree | null = null;
    let nearest = Infinity;
    for (const tree of trees) {
      const d = dist(x, y, tree.cx, tree.cy + tree.size * 0.2);
      if (d < tree.size * 1.15 && d < nearest) {
        nearest = d;
        found = tree;
      }
    }
    return found;
  };

  const art = treeArt(() => undefined);
  /** Which drawing each tree along the bank is: maple, pine, slender, wide, gnarled. */
  const KINDS = [1, 5, 3, 4, 2] as const;

  const drawTree = (tree: Tree, index: number): void => {
    const wave = world.reduceMotion ? 0 : Math.sin(world.clock * 0.45 - tree.x * 0.02);
    const light = 0.82 + tree.flash * 0.3 + wave * 0.22;
    if (art.ready()) {
      const lit = (c: RGB): string => rgba(c.map((v) => Math.min(255, v * (light + 0.22))));
      art.draw(
        ctx,
        KINDS[index % KINDS.length] ?? 0,
        lit(tree.rgb),
        lit(tree.rgb2),
        tree.x,
        BANK + 17,
        tree.size * 2,
      );
      return;
    }
    const shade = (k: 0 | 1 | 2): string => {
      const dark = DARK[k] ?? [0, 0, 0];
      const t = Math.min(1, TONE[k] * light);
      return rgba([0, 1, 2].map((i) => (dark[i] ?? 0) * (1 - t) + (tree.rgb[i] ?? 0) * t));
    };
    ctx.strokeStyle = shade(1);
    ctx.lineWidth = Math.max(3, tree.size * 0.1);
    ctx.lineCap = 'round';
    ctx.beginPath();
    tree.trunk.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    const sway = world.reduceMotion ? 0 : Math.sin(world.clock * 0.7 + tree.x) * 0.8;
    for (const tone of [0, 1, 2] as const) {
      ctx.fillStyle = shade(tone);
      ctx.beginPath();
      for (const leaf of tree.leaves) {
        if (leaf.tone !== tone) continue;
        ctx.rect(Math.round(leaf.x + sway * ((BANK - leaf.y) / 60)), leaf.y, leaf.w, 1);
      }
      ctx.fill();
    }
  };

  /** How far the water shifts the mirror sideways at a row, from the swell and every ring. */
  const shiftAt = (y: number): number => {
    const t = world.reduceMotion ? 0 : world.clock;
    const depth = (y - WATER) / (SHORE - WATER);
    // a long slow swell under a shorter ripple: the water never quite lies still
    let shift =
      Math.sin(y * 0.22 + t * 1.1) * (0.8 + depth * 2.2) + Math.sin(y * 0.06 - t * 0.5) * 2.2;
    for (const r of rings) {
      const age = world.clock - r.born;
      const behind = age * RING_SPEED - Math.abs(y - r.y) * 2.2;
      if (behind < 0 || behind > 60) continue;
      shift += Math.sin(behind * 0.3) * 7 * (1 - age / RING_LIFE) * (1 - behind / 60);
    }
    return shift;
  };

  return {
    name: t('The Tidal Pond'),
    jp: '潮入の池',
    short: 'POND',
    enter: () => {
      build();
      rings = [];
      turns = 0;
      ringCount = 0;
      touched = false;
    },
    update: (dt, demo) => {
      for (const tree of trees) {
        easeColour(tree.rgb, tree.target, 0.9, dt);
        easeColour(tree.rgb2, tree.target2, 0.9, dt);
        tree.flash = Math.max(0, tree.flash - dt * 0.7);
      }
      rings = rings.filter((r) => world.clock - r.born < RING_LIFE);
      // the rain keeps the surface alive, and behind the title the trees turn by themselves
      if (Math.random() < dt * 0.5) {
        ring(Math.random() * WORLD_W, WATER + 20 + Math.random() * (SHORE - WATER - 40), 0);
      }
      if (demo && Math.random() < dt * 0.25) {
        const tree = trees[Math.floor(Math.random() * trees.length)];
        if (tree) turn(tree, 0);
      }
    },
    back: () => {
      ctx.drawImage(bgCanvas, 0, 0);
      // the trees stand in the picture, not on top of it: the light and the haze fall over them
      trees.forEach(drawTree);
      // mist lying along the far bank: the trunks sink into it and the crowns rise out of it
      const mist = ctx.createLinearGradient(0, BANK - 120, 0, WATER);
      mist.addColorStop(0, 'rgba(96,100,150,0)');
      mist.addColorStop(0.45, 'rgba(96,100,150,0.1)');
      mist.addColorStop(0.86, 'rgba(110,112,160,0.42)');
      mist.addColorStop(1, 'rgba(60,62,100,0.3)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, BANK - 120, WORLD_W, WATER - BANK + 120);
    },
    light: () => {
      for (const tree of trees) {
        world.blob(tree.cx, tree.cy, tree.size * 1.7, tree.rgb2, 0.3 + tree.flash * 0.25);
        world.blob(tree.x, BANK + 14, tree.size, tree.rgb, 0.4, 0.3);
        // the long smear of its colour on the water
        world.blob(tree.cx, WATER + tree.size * 1.4, tree.size * 1.8, tree.rgb, 0.2, 1.6);
      }
    },
    front: () => {
      // the mirror: everything above the waterline, flipped, in thin strips the water pushes about
      const canvas = ctx.canvas;
      for (let y = WATER; y < SHORE; y += 2) {
        const from = WATER - (y - WATER) * 0.98 - 2;
        if (from < 0) break;
        ctx.drawImage(canvas, 0, from, WORLD_W, 2, Math.round(shiftAt(y)), y, WORLD_W, 2);
      }
      // water is darker and bluer than what it mirrors, more so towards you
      const water = ctx.createLinearGradient(0, WATER, 0, SHORE);
      water.addColorStop(0, 'rgba(8,12,30,0.3)');
      water.addColorStop(1, 'rgba(6,8,20,0.72)');
      ctx.fillStyle = water;
      ctx.fillRect(0, WATER, WORLD_W, SHORE - WATER);
      ctx.lineWidth = 1;
      // rings belong to the water: nothing of them shows on the bank, the trees or the shore
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, WATER, WORLD_W, SHORE - WATER);
      ctx.clip();
      for (const r of rings) {
        const age = world.clock - r.born;
        const radius = 2 + age * RING_SPEED;
        ctx.strokeStyle = `rgba(210,220,255,${String(Math.round((1 - age / RING_LIFE) * 45) / 100)})`;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, radius, radius * 0.38, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      ctx.drawImage(shoreCanvas, 0, 0);
    },
    down: (x, y) => {
      touched = true;
      lastDrag = world.clock;
      if (y >= WATER && y < SHORE) {
        ringCount++;
        ring(x, y, 1);
        return;
      }
      const tree = treeAt(x, y);
      if (tree) turn(tree, 0.9);
    },
    move: (x, y) => {
      if (y < WATER || y >= SHORE || world.clock - lastDrag < 0.5) return;
      lastDrag = world.clock;
      ring(x, y, 0.5);
    },
    up: () => undefined,
    progress: () => (Math.min(turns, TURNS) + Math.min(ringCount, RINGS)) / (TURNS + RINGS),
    points: () => (Math.min(turns, TURNS) + Math.min(ringCount, RINGS)) * 100,
    hint: () => t('Tap a tree to change its colour. Tap the water for ripples.'),
    tally: () =>
      `TREES ${String(Math.min(turns, TURNS))}/${String(TURNS)}  RINGS ${String(Math.min(ringCount, RINGS))}/${String(RINGS)}`,
    idle: () => !touched,
  };
}
