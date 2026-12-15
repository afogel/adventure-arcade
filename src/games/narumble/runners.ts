// narumble: the Nara marathon goes past in the foreground. Every so often a runner or a small
// pack jogs across the very front of the picture, close to the camera, so that only their heads
// and shoulders bob along the bottom edge. They come from sheet 613, one pose each, cut by
// tools/build_narumble.py into 5 columns of RUNNER_W x RUNNER_H cells.
import { img } from '../engine/draw';
import { H, W } from './data';
import { RUNNERS_IMG } from './assets.js';

const ATLAS = img(RUNNERS_IMG);
const RUNNER_W = 216,
  RUNNER_H = 190,
  COLUMNS = 5;
/** The single runners, and the packs of two and three. */
const SINGLES = [0, 1, 2, 3, 4, 5, 6] as const,
  PACKS = [7, 8, 9] as const;
/** World pixels per atlas pixel: nearly twice a fighter's size, as they are nearer. */
const NEAR = 0.42;
/** Where their feet would be: well under the bottom edge. */
const FEET_Y = H + 40;

interface Runner {
  x: number;
  way: 1 | -1;
  speed: number;
  frame: number;
  /** Seconds running, for the bob. */
  t: number;
}

let pack: Runner[] = [];
let wait = 6;

/** Clears the road, at the start of a fight. */
export function resetRunners(): void {
  pack = [];
  wait = 5 + Math.random() * 6;
}

/** Moves whoever is running, and sends the next few when it is time and `mayStart` is true. */
export function updateRunners(dt: number, mayStart: boolean): void {
  for (const each of pack) {
    each.x += each.way * each.speed * dt;
    each.t += dt;
  }
  pack = pack.filter((each) => each.x > -80 && each.x < W + 80);
  wait -= dt;
  if (wait > 0 || !mayStart || pack.length > 0) return;
  wait = 11 + Math.random() * 12;
  const way: 1 | -1 = Math.random() < 0.8 ? 1 : -1;
  // one of the packs drawn together, or one to three runners strung out
  if (Math.random() < 0.35) {
    pack.push({
      x: way > 0 ? -70 : W + 70,
      way,
      speed: 150 + Math.random() * 20,
      frame: PACKS[Math.floor(Math.random() * PACKS.length)] ?? 7,
      t: Math.random(),
    });
    return;
  }
  const many = 1 + Math.floor(Math.random() * 3);
  const first = Math.floor(Math.random() * SINGLES.length);
  for (let at = 0; at < many; at++)
    pack.push({
      x: (way > 0 ? -60 : W + 60) - way * at * (38 + Math.random() * 30),
      way,
      speed: 150 + Math.random() * 30,
      frame: SINGLES[(first + at * 2) % SINGLES.length] ?? 0,
      t: Math.random(),
    });
}

/** Draws the runners over the fight, in screen (unzoomed) world pixels. */
export function drawRunners(ctx: CanvasRenderingContext2D): void {
  if (!ATLAS.complete || ATLAS.naturalWidth < 2) return;
  for (const each of pack) {
    const bob = Math.abs(Math.sin((each.t / 0.13) * Math.PI)) * 4;
    const wide = RUNNER_W * NEAR,
      tall = RUNNER_H * NEAR;
    ctx.save();
    ctx.translate(Math.round(each.x), Math.round(FEET_Y - bob));
    if (each.way < 0) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      ATLAS,
      (each.frame % COLUMNS) * RUNNER_W,
      Math.floor(each.frame / COLUMNS) * RUNNER_H,
      RUNNER_W,
      RUNNER_H,
      -wide / 2,
      -tall,
      wide,
      tall,
    );
    ctx.restore();
  }
}
