// Scene 6, the old tree: a huge leaning trunk, covered from its roots to its main branches in
// flowers of light that are always opening, holding and fading, never spilling past the bark. Trace your
// finger along it and bigger, brighter ones open where you touch.
import { img } from '../engine/draw';
import { BG_TREE, FLOWERS, FLOWER_CELL, TREE_MASK } from './assets.js';
import { eggTone } from './music';
import {
  WORLD_H,
  WORLD_W,
  breathe,
  canvasOf,
  dist,
  mix,
  paintOver,
  paintWood,
  rgba,
  seeded,
} from './world';
import type { Colour, Scene, World } from './world';
import { t } from './i18n';

/** Flowers you open that make the scene complete. */
const BLOOMS = 30;
/** World px of tracing between one flower and the next. */
const SPACING = 11;
/** A flower's life in seconds: opening, in bloom, fading. */
const OPEN = 1.6;
const HOLD = 9;
const FADE = 2.5;
const MOST = 680;
/** How many flowers the tree carries by itself, and the seconds between new ones. */
const COVER = 470;
const WILD = 0.026;
const PETALS: readonly Colour[] = [
  [255, 214, 90],
  [255, 150, 60],
  [255, 130, 190],
  [170, 120, 255],
  [120, 150, 255],
  [255, 244, 230],
];
/** Which three of the petal colours are opening together: warm ones mostly, as on the night. */
const TRIOS: readonly (readonly number[])[] = [
  [1, 2, 3],
  [0, 1, 2],
  [2, 3, 4],
  [0, 2, 5],
];
/** The tree: limbs as [x1, y1, x2, y2, width at the start, width at the end]. */
const LIMBS: readonly (readonly [number, number, number, number, number, number])[] = [
  [70, 410, 128, 300, 54, 36],
  [128, 300, 176, 205, 36, 26],
  [176, 205, 158, 112, 26, 16],
  [176, 205, 284, 132, 18, 9],
  [158, 112, 66, 44, 13, 6],
  [158, 112, 240, 30, 13, 6],
  [128, 300, 28, 214, 16, 7],
  [284, 132, 316, 60, 9, 5],
];

interface Flower {
  x: number;
  y: number;
  age: number;
  size: number;
  colour: number;
  petals: number;
  turn: number;
  mine: boolean;
}

export function oldTree(world: World): Scene {
  const { ctx } = world;
  const [bgCanvas, bg] = canvasOf(WORLD_W, WORLD_H);
  const [, mask] = canvasOf(WORLD_W, WORLD_H);
  paintWood(bg, 51, 380);

  const shape = (g: CanvasRenderingContext2D, colour: string): void => {
    g.fillStyle = colour;
    // the mound it stands on
    g.beginPath();
    g.ellipse(150, 440, 210, 62, 0, 0, Math.PI * 2);
    g.fill();
    for (const [x1, y1, x2, y2, w1, w2] of LIMBS) {
      const steps = Math.ceil(dist(x1, y1, x2, y2) / 2);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const w = w1 + (w2 - w1) * t;
        g.beginPath();
        g.arc(
          x1 + (x2 - x1) * t + Math.sin(t * 5 + x1) * 3,
          y1 + (y2 - y1) * t,
          w / 2,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
    }
  };
  shape(mask, '#fff');
  shape(bg, '#241d2e');
  // bark: darker cracks and paler ridges
  const data = mask.getImageData(0, 0, WORLD_W, WORLD_H).data;
  // the painted tree's own shape: one bit per 2x2 world pixels, traced from the art by the tool
  const bits = atob(TREE_MASK);
  const maskW = WORLD_W / 2;
  const painted = bits.length * 8 >= maskW * (WORLD_H / 2);
  const onTree = (x: number, y: number): boolean => {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= WORLD_W || py >= WORLD_H) return false;
    if (painted) {
      const bit = (py >> 1) * maskW + (px >> 1);
      return ((bits.charCodeAt(bit >> 3) >> (7 - (bit & 7))) & 1) === 1;
    }
    return (data[(py * WORLD_W + px) * 4 + 3] ?? 0) > 128;
  };
  {
    const rnd = seeded(505);
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * WORLD_W;
      const y = rnd() * WORLD_H;
      if (!onTree(x, y)) continue;
      bg.fillStyle = rnd() < 0.5 ? 'rgba(62,50,76,0.9)' : 'rgba(12,9,16,0.9)';
      bg.fillRect(Math.round(x), Math.round(y), 1, 2 + Math.floor(rnd() * 3));
    }
  }
  // The flowers are projected light, not things stuck on the tree. They're drawn together on
  // their own layer, cut to the tree's shape, darkened where the bark is in shadow, and then
  // added to the picture as light, so the bark shows through them.
  const [layerCanvas, layer] = canvasOf(WORLD_W, WORLD_H);
  const [shapeCanvas, shapeG] = canvasOf(WORLD_W, WORLD_H);
  const [barkCanvas, barkG] = canvasOf(WORLD_W, WORLD_H);
  if (painted) {
    shapeG.fillStyle = '#fff';
    for (let y = 0; y < WORLD_H; y += 2) {
      for (let x = 0; x < WORLD_W; x += 2) if (onTree(x, y)) shapeG.fillRect(x, y, 2, 2);
    }
  } else {
    shape(shapeG, '#fff');
  }
  paintOver(bg, BG_TREE, () => {
    // everything but the light goes darker, so the projection is the only bright thing
    bg.fillStyle = 'rgba(4,2,10,0.42)';
    bg.fillRect(0, 0, WORLD_W, WORLD_H);
    // the cracks and hollows of the painted bark take less of the light than its ridges
    const picture = bg.getImageData(0, 0, WORLD_W, WORLD_H).data;
    const shadow = barkG.createImageData(WORLD_W, WORLD_H);
    for (let i = 0; i < picture.length; i += 4) {
      const lum = ((picture[i] ?? 0) + (picture[i + 1] ?? 0) + (picture[i + 2] ?? 0)) / 3;
      shadow.data[i + 3] = Math.round(Math.min(0.45, Math.max(0, 1 - (lum - 12) / 34)) * 255);
    }
    barkG.putImageData(shadow, 0, 0);
  });
  const sheet = img(FLOWERS);

  let flowers: Flower[] = [];
  let mine = 0;
  let traced = false;
  let last: { x: number; y: number } | null = null;
  let wild = 0;
  let lastTone = 0;

  /** how long the finger has rested since the last flower, and how far out the next may open */
  let rest = 0;
  let spread = 4;

  const bloom = (x: number, y: number, byPlayer: boolean, age = 0): void => {
    // only three colours open at a time; which three moves on every so often
    const trio = TRIOS[Math.floor(world.clock / 20) % TRIOS.length] ?? [1, 2, 3];
    flowers.push({
      x,
      y,
      age,
      // yours are a little bigger, no more: they join the tree's own flowers, not shout over them
      size: byPlayer ? 5 + Math.random() * 4 : 3 + Math.random() * 5,
      colour: trio[Math.floor(Math.random() * trio.length)] ?? 2,
      petals: 6 + Math.floor(Math.random() * 4),
      turn: Math.random() * Math.PI,
      mine: byPlayer,
    });
    if (flowers.length > MOST) flowers.shift();
    if (byPlayer) {
      mine++;
      if (world.clock - lastTone > 0.3) {
        lastTone = world.clock;
        eggTone(Math.round((1 - y / WORLD_H) * 9), 0, 0.3);
      }
    }
  };

  /** The spot on the tree at or near a touch: a finger is wider than a branch. */
  const nearTree = (x: number, y: number): [number, number] | null => {
    if (onTree(x, y)) return [x, y];
    for (const reach of [7, 14, 22]) {
      for (let turn = 0; turn < 8; turn++) {
        const px = x + Math.cos((turn * Math.PI) / 4) * reach;
        const py = y + Math.sin((turn * Math.PI) / 4) * reach;
        if (onTree(px, py)) return [px, py];
      }
    }
    return null;
  };

  /** One flower somewhere on the tree, opened by nobody. */
  const wildBloom = (age: number): void => {
    for (let tries = 0; tries < 12; tries++) {
      const x = Math.random() * WORLD_W;
      const y = 20 + Math.random() * (WORLD_H - 50);
      if (onTree(x, y)) {
        bloom(x, y, false, age);
        return;
      }
    }
  };

  /** A flower's openness (0..1) and brightness (0..1) at its age. */
  const stage = (age: number): [number, number] => {
    if (age < OPEN) {
      const t = age / OPEN;
      return [t * t * (3 - 2 * t), 1];
    }
    if (age < OPEN + HOLD) return [1, 1];
    return [1, Math.max(0, 1 - (age - OPEN - HOLD) / FADE)];
  };

  const drawFlower = (
    g: CanvasRenderingContext2D,
    f: Flower,
    scale: number,
    glow: boolean,
  ): void => {
    const [open, alive] = stage(f.age);
    if (alive <= 0) return;
    const colour = PETALS[f.colour] ?? [255, 255, 255];
    const r = f.size * open;
    if (glow) {
      g.fillStyle = rgba(colour, 0.26 * alive);
      g.fillRect((f.x - r) / scale, (f.y - r) / scale, (r * 2) / scale, (r * 2) / scale);
      return;
    }
    if (sheet.complete && sheet.naturalWidth > 0) {
      // a pool of its colour first: projected flowers smear into each other
      g.fillStyle = rgba(
        colour.map((v) => v * 0.8),
        (f.mine ? 0.14 : 0.3) * alive * open,
      );
      g.beginPath();
      g.arc(Math.round(f.x), Math.round(f.y), f.size * 1.3 * open, 0, Math.PI * 2);
      g.fill();
      // the flower art: a bud, then half open, then in bloom, growing as it goes
      const row = open < 0.3 ? 0 : open < 0.7 ? 1 : 2;
      const side = Math.max(3, Math.round(f.size * 2.3 * (0.45 + 0.55 * open)));
      g.globalAlpha = alive * (f.mine ? 0.7 : 0.9);
      g.drawImage(
        sheet,
        f.colour * FLOWER_CELL,
        row * FLOWER_CELL,
        FLOWER_CELL,
        FLOWER_CELL,
        Math.round(f.x - side / 2),
        Math.round(f.y - side / 2),
        side,
        side,
      );
      g.globalAlpha = 1;
      return;
    }
    const turn = f.turn + world.clock * 0.08;
    // two rings of petals, the outer one a shade deeper
    for (const [ring, shade, dot] of [
      [1, 0.75, 2],
      [0.55, 1, 2],
    ] as const) {
      g.fillStyle = rgba(mix([40, 20, 60], colour, shade), alive);
      for (let p = 0; p < f.petals; p++) {
        const a = turn + (p / f.petals) * Math.PI * 2 + ring;
        const px = Math.round(f.x + Math.cos(a) * r * ring);
        const py = Math.round(f.y + Math.sin(a) * r * ring * 0.8);
        g.fillRect(px - 1, py - 1, r > 6 ? dot + 1 : dot, dot);
      }
    }
    g.fillStyle = rgba(mix(colour, [255, 255, 255], 0.6), alive);
    g.fillRect(Math.round(f.x) - 1, Math.round(f.y) - 1, 2, 2);
  };

  return {
    name: t('The Old Tree'),
    jp: '花と古木',
    short: 'FLOWERS',
    enter: () => {
      flowers = [];
      mine = 0;
      traced = false;
      last = null;
      wild = 0.5;
      // it's already in full flower when you arrive, every bloom at a different point in its life
      for (let i = 0; i < COVER; i++) wildBloom(Math.random() * (OPEN + HOLD));
    },
    update: (dt) => {
      // a finger resting on the bark: flowers keep opening around it, a little further each time
      if (last) {
        rest += dt;
        if (rest > 0.7) {
          rest = 0;
          spread = Math.min(26, spread + 3);
          const a = Math.random() * Math.PI * 2;
          const spot = nearTree(last.x + Math.cos(a) * spread, last.y + Math.sin(a) * spread);
          if (spot) bloom(spot[0], spot[1], true);
        }
      }
      // new ones keep opening as the old ones fade, so the tree stays covered
      wild -= dt;
      if (wild <= 0) {
        wild = WILD;
        wildBloom(0);
      }
      for (const f of flowers) f.age += dt;
      flowers = flowers.filter((f) => f.age < OPEN + HOLD + FADE);
    },
    back: () => {
      ctx.drawImage(bgCanvas, 0, 0);
    },
    light: () => {
      layer.globalCompositeOperation = 'source-over';
      layer.clearRect(0, 0, WORLD_W, WORLD_H);
      for (const f of flowers) drawFlower(layer, f, 1, false);
      layer.globalCompositeOperation = 'destination-in';
      layer.drawImage(shapeCanvas, 0, 0);
      layer.globalCompositeOperation = 'source-atop';
      layer.drawImage(barkCanvas, 0, 0);
    },
    front: () => {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = world.reduceMotion ? 1 : 0.72 + 0.28 * breathe(world.clock);
      ctx.drawImage(layerCanvas, 0, 0);
      ctx.restore();
    },
    down: (x, y) => {
      last = { x, y };
      rest = 0;
      spread = 4;
      const spot = nearTree(x, y);
      if (!spot) return;
      traced = true;
      bloom(spot[0], spot[1], true);
    },
    move: (x, y) => {
      if (!last || dist(last.x, last.y, x, y) < SPACING) return;
      last = { x, y };
      rest = 0;
      spread = 4;
      const spot = nearTree(x, y);
      if (!spot) return;
      traced = true;
      // a little off the line, so a trail looks grown, not ruled
      bloom(spot[0] + (Math.random() - 0.5) * 8, spot[1] + (Math.random() - 0.5) * 8, true);
    },
    up: () => {
      last = null;
    },
    progress: () => mine / BLOOMS,
    points: () => Math.min(mine, BLOOMS) * 25,
    hint: () => t('Drag along the trunk and branches to open flowers.'),
    tally: () => `FLOWERS ${String(Math.min(mine, 999))}/${String(BLOOMS)}`,
    idle: () => !traced,
  };
}
