// Scene 5, the net of light: a green lattice thrown over a dark clearing, moving like the
// surface of water. Touch it and a ripple rolls out through the net, bending every line it meets.
import { beep } from '../engine/audio';
import { BG_NET } from './assets.js';
import { eggTone } from './music';
import { WORLD_H, WORLD_W, canvasOf, mix, paintOver, paintWood, rgba } from './world';
import type { Colour, Scene, World } from './world';
import { t } from './i18n';

/** Ripples that make the scene complete. */
const RIPPLES = 10;
/** How fast a ripple travels (world px per second) and how long it lasts (seconds). */
const SPEED = 46;
const LIFE = 7;
/** The net: lines each way, points along each line, and the size of a cell in world px. */
const LINES = 15;
const POINTS = 22;
const CELL = 26;
const GREEN: Colour = [120, 255, 90];
const PALE: Colour = [220, 255, 190];

interface Ripple {
  x: number;
  y: number;
  born: number;
}

export function netOfLight(world: World): Scene {
  const { ctx } = world;
  const [bgCanvas, bg] = canvasOf(WORLD_W, WORLD_H);
  paintWood(bg, 41, 330);
  // dark shrubs along the back of the clearing
  bg.fillStyle = '#0a0f0c';
  for (let x = -8; x < WORLD_W; x += 9) {
    const h = 26 + Math.sin(x * 0.11) * 12 + Math.sin(x * 0.37) * 6;
    bg.fillRect(x, 330 - h, 12, h);
  }

  paintOver(bg, BG_NET);

  let ripples: Ripple[] = [];
  let count = 0;
  let touched = false;
  let demoTimer = 1;
  let lastDrag = 0;

  /** How far the water pushes a point of the net, and how bright that makes it. */
  const sway = (x: number, y: number): [number, number, number] => {
    const t = world.clock;
    // the slow swell that's always there
    let dx = Math.sin(y * 0.035 + t * 0.7) * 4 + Math.sin(x * 0.02 + y * 0.05 + t * 0.43) * 3;
    let dy = Math.cos(x * 0.04 + t * 0.6) * 3 + Math.sin(x * 0.03 - y * 0.02 + t * 0.31) * 2;
    let bright = 0;
    for (const r of ripples) {
      const age = t - r.born;
      const d = Math.hypot(x - r.x, y - r.y) || 1;
      const front = age * SPEED;
      const behind = front - d;
      if (behind < 0 || behind > 70) continue;
      // a few rings behind the front, fading as it ages and as it trails off
      const fade = (1 - age / LIFE) * (1 - behind / 70);
      const wave = Math.sin(behind * 0.2) * 9 * fade;
      dx += ((x - r.x) / d) * wave;
      dy += ((y - r.y) / d) * wave;
      bright += Math.max(0, Math.cos(behind * 0.2)) * fade;
    }
    return [dx, dy, bright];
  };

  /** A point of the net: line `i` of its family, `j` along it. The net is a lattice of diamonds. */
  const netPoint = (family: 0 | 1, i: number, j: number): [number, number, number] => {
    const a = (i - LINES / 2) * CELL;
    const b = (j / (POINTS - 1) - 0.5) * CELL * LINES;
    // two families of parallel lines, crossing; squashed as if lying across the ground and bushes
    const x = WORLD_W / 2 + (family === 0 ? a + b : a - b) * 0.72;
    const y = 250 + (family === 0 ? b - a : b + a) * 0.36;
    const [dx, dy, bright] = sway(x, y);
    return [x + dx, y + dy, bright];
  };

  const drawNet = (
    g: CanvasRenderingContext2D,
    scale: number,
    alpha: number,
    width: number,
  ): void => {
    g.lineWidth = width;
    g.lineJoin = 'round';
    for (const family of [0, 1] as const) {
      for (let i = 0; i <= LINES; i++) {
        // each line in short runs, so the bright crest of a ripple shows along it
        let [px, py, pb] = netPoint(family, i, 0);
        for (let j = 1; j < POINTS; j++) {
          const [x, y, b] = netPoint(family, i, j);
          const glint = Math.min(1, (pb + b) / 2);
          const shimmer =
            0.55 + 0.45 * Math.sin(world.clock * 1.3 + i * 1.7 + j * 0.9 + family * 2);
          g.strokeStyle = rgba(
            mix(GREEN, PALE, glint),
            alpha * (0.35 + 0.4 * shimmer + 0.5 * glint),
          );
          g.beginPath();
          g.moveTo(px / scale, py / scale);
          g.lineTo(x / scale, y / scale);
          g.stroke();
          px = x;
          py = y;
          pb = b;
        }
      }
    }
  };

  const drop = (x: number, y: number, loud: number): void => {
    ripples.push({ x, y, born: world.clock });
    if (ripples.length > 7) ripples.shift();
    if (loud > 0) {
      beep(180 + (1 - y / WORLD_H) * 120, 1.6, 'sine', 0.05 * loud, -60);
      eggTone(Math.round((x / WORLD_W) * 9), 0.05, 0.5 * loud);
    }
  };

  return {
    name: t('The Net of Light'),
    jp: '光の網',
    short: 'NET',
    enter: () => {
      ripples = [];
      count = 0;
      touched = false;
      demoTimer = 1;
    },
    update: (dt, demo) => {
      ripples = ripples.filter((r) => world.clock - r.born < LIFE);
      // left alone, the rain sets off a ripple now and then
      demoTimer -= dt;
      if (demoTimer <= 0 && (demo || ripples.length === 0)) {
        demoTimer = 5;
        drop(60 + Math.random() * 200, 190 + Math.random() * 140, 0);
      }
    },
    back: () => {
      ctx.drawImage(bgCanvas, 0, 0);
    },
    light: () => {
      world.blob(160, 280, 190, GREEN, 0.1, 0.6);
      // the trees behind breathe: deep blue, down to dark, back as ember red, and round again
      const beat = world.reduceMotion ? 0.125 : (world.clock * 0.07) % 1;
      const glowing = Math.max(0, Math.sin(beat * Math.PI * 4)) ** 0.7;
      const wash: Colour = beat < 0.25 || beat > 0.5 ? [70, 60, 255] : [255, 70, 40];
      world.blob(160, 130, 260, wash, 0.3 * glowing, 0.7);
      drawNet(world.glow, world.glowDiv, 0.55, 2);
    },
    front: () => {
      drawNet(ctx, 1, 0.8, 1);
    },
    down: (x, y) => {
      touched = true;
      count++;
      lastDrag = world.clock;
      drop(x, y, 1);
    },
    move: (x, y) => {
      // trailing a finger through it leaves a wake of small ripples
      if (world.clock - lastDrag < 0.45) return;
      lastDrag = world.clock;
      drop(x, y, 0.5);
    },
    up: () => undefined,
    progress: () => count / RIPPLES,
    points: () => Math.min(count, RIPPLES) * 100,
    hint: () => t('Tap or drag across the net to send ripples.'),
    tally: () => `RIPPLES ${String(count)}/${String(RIPPLES)}`,
    idle: () => !touched,
  };
}
