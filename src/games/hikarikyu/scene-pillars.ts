// Scene 7, the pillars of wind: tall ribbons of light, held up by moving air, towering over the
// lawn. Hold to breathe in and they rise and straighten; let go to breathe out and they sink and
// swirl. A ring keeps a slow pace: four seconds in, six out. Five breaths and the walk is done.
import { beep } from '../engine/audio';
import { clamp, lerp } from '../engine/draw';
import { BG_WIND } from './assets.js';
import {
  WORLD_H,
  WORLD_W,
  canvasOf,
  paintGround,
  paintOver,
  paintSky,
  paletteAt,
  rgba,
} from './world';
import type { Colour, Scene, World } from './world';

/** Breaths that make the scene complete. */
const BREATHS = 5;
/** Seconds for a full breath in, and a full breath out. */
const IN = 4;
const OUT = 6;
const HORIZON = 424;
const BASE_X = 160;
const BASE_Y = 428;
const TUBES = 5;
const JOINTS = 26;
const COLOURS: readonly Colour[] = [
  [255, 130, 220],
  [180, 120, 255],
  [236, 236, 255],
  [150, 255, 210],
  [255, 190, 170],
];

export function windPillars(world: World): Scene {
  const { ctx } = world;
  const [bgCanvas, bg] = canvasOf(WORLD_W, WORLD_H);
  paintSky(bg, HORIZON, 61);
  paintGround(bg, HORIZON, 62);
  // the dark clump of trees the pillars stand in front of, and the low box they rise from
  bg.fillStyle = '#0a0a10';
  for (const [x, r] of [
    [96, 44],
    [150, 56],
    [214, 48],
    [262, 34],
    [48, 30],
  ] as const) {
    bg.beginPath();
    bg.ellipse(x, HORIZON - r * 0.5, r, r * 0.8, 0, 0, Math.PI * 2);
    bg.fill();
  }
  bg.fillStyle = '#060609';
  bg.fillRect(BASE_X - 44, BASE_Y - 6, 88, 12);
  paintOver(bg, BG_WIND);

  /** 0 = all the way out (low, loose), 1 = all the way in (tall, straight) */
  let breath = 0;
  let holding = false;
  let breaths = 0;
  /** this breath has reached the top, and is waiting to come all the way down */
  let full = false;
  let held = false;

  /** Where joint `j` of tube `k` is. */
  const joint = (k: number, j: number): [number, number] => {
    const t = j / (JOINTS - 1);
    const clock = world.reduceMotion ? 0 : world.clock;
    const phase = k * 1.7;
    const height = lerp(150, 348, breath);
    const loose = lerp(1, 0.3, breath);
    // more and more sway the higher up the ribbon
    const reach = t ** 1.7 * 86 * loose;
    const swayX =
      Math.sin(clock * 0.55 + phase + t * 3.2) * reach +
      Math.sin(clock * 0.93 + phase * 2.3 + t * 7) * reach * 0.45;
    // loose ribbons curl over and droop at the top
    const droop = t ** 3 * 110 * loose * (0.6 + 0.4 * Math.sin(clock * 0.4 + phase));
    const x = BASE_X + (k - (TUBES - 1) / 2) * 8 + swayX;
    const y = BASE_Y - t * height + droop;
    return [x, y];
  };

  const drawTubes = (
    g: CanvasRenderingContext2D,
    scale: number,
    alpha: number,
    fat: number,
  ): void => {
    g.lineCap = 'round';
    for (let k = 0; k < TUBES; k++) {
      let [px, py] = joint(k, 0);
      for (let j = 1; j < JOINTS; j++) {
        const t = j / (JOINTS - 1);
        const [x, y] = joint(k, j);
        // colour slides slowly up each ribbon
        // all the ribbons are one colour at a time, a little ahead towards the tips
        const colour = paletteAt(COLOURS, k * 0.03 + t * 0.12 - world.clock * 0.05);
        g.strokeStyle = rgba(colour, alpha * (1 - t * 0.6));
        g.lineWidth = Math.max(1, lerp(5, 1, t) * fat) / scale;
        g.beginPath();
        g.moveTo(px / scale, py / scale);
        g.lineTo(x / scale, y / scale);
        g.stroke();
        px = x;
        py = y;
      }
    }
  };

  return {
    name: 'Pillars of Wind',
    jp: '風の柱',
    short: 'WIND',
    enter: () => {
      breath = 0;
      holding = false;
      breaths = 0;
      full = false;
      held = false;
    },
    update: (dt, demo) => {
      // behind the title (or the end), it breathes by itself
      const inward = demo ? world.clock % (IN + OUT) < IN : holding;
      breath = clamp(breath + (inward ? dt / IN : -dt / OUT), 0, 1);
      if (breath >= 0.92) full = true;
      if (full && breath <= 0.12 && !demo) {
        full = false;
        breaths++;
        beep(392, 1.2, 'triangle', 0.035, 0, 0);
        beep(587, 1.6, 'triangle', 0.03, 0, 0.25);
      }
    },
    back: () => {
      ctx.drawImage(bgCanvas, 0, 0);
    },
    light: () => {
      const colour = paletteAt(COLOURS, -world.clock * 0.06);
      world.blob(BASE_X, BASE_Y, 90, colour, 0.5, 0.35);
      world.blob(BASE_X, BASE_Y - 120, 150, colour, 0.12 + breath * 0.1);
      drawTubes(world.glow, world.glowDiv, 0.3, 2);
    },
    front: () => {
      drawTubes(ctx, 1, 0.95, 1);
      // the breathing ring: it grows as you breathe in, shrinks as you breathe out
      const cx = WORLD_W / 2;
      const cy = 430;
      const r = lerp(7, 20, breath);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rgba(paletteAt(COLOURS, -world.clock * 0.06), 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    },
    down: () => {
      holding = true;
      held = true;
      beep(147, IN, 'sine', 0.04, 73);
    },
    move: () => undefined,
    up: () => {
      if (!holding) return;
      holding = false;
      beep(220, OUT * 0.8, 'sine', 0.03, -110);
    },
    progress: () => breaths / BREATHS,
    points: () => Math.min(breaths, BREATHS) * 200,
    hint: () => 'HOLD TO BREATHE IN',
    tally: () => {
      const count = `BREATHS ${String(breaths)}/${String(BREATHS)}`;
      if (holding) return breath >= 0.98 ? `LET GO, BREATHE OUT  ${count}` : `BREATHE IN  ${count}`;
      return breath > 0.05 ? `BREATHE OUT  ${count}` : `HOLD, BREATHE IN  ${count}`;
    },
    idle: () => !held,
  };
}
