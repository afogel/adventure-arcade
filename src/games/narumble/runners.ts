// narumble: the Nara marathon goes past in the foreground. Every so often one to three runners
// jog across the very front of the picture, close to the camera, so that only their heads and
// shoulders bob along the bottom edge. They are Bib 42's sprint frames with the vest re-dyed,
// until the runners get a sheet of their own.
import { H, W } from './data';
import { CELL_H, CELL_W, FOOT, atlasOf } from './people';

/** Bib 42's two sprinting frames. */
const STRIDE = [13, 14] as const;
/** Vest colours; null leaves her own navy. */
const VESTS: readonly (readonly [number, number, number] | null)[] = [
  null,
  [214, 64, 52],
  [240, 184, 40],
  [58, 158, 92],
  [226, 110, 168],
];
/** World pixels per atlas pixel: twice a fighter's size, as they are nearer. */
const NEAR = 0.46;
/** Where their feet would be: well under the bottom edge. */
const FEET_Y = H + 38;

interface Runner {
  x: number;
  way: 1 | -1;
  speed: number;
  vest: number;
  /** Seconds running, for the stride and the bob. */
  t: number;
}

let pack: Runner[] = [];
let wait = 6;

/** One dyed copy of the two stride frames per vest colour, made the first time it is wanted. */
const dyed = new Map<number, HTMLCanvasElement>();
function strides(vest: number): HTMLCanvasElement | null {
  const made = dyed.get(vest);
  if (made !== undefined) return made;
  const atlas = atlasOf('bib42');
  if (!atlas.complete || atlas.naturalWidth < 2) return null;
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * STRIDE.length;
  canvas.height = CELL_H;
  const paint = canvas.getContext('2d');
  if (paint === null) return null;
  STRIDE.forEach((frame, at) => {
    paint.drawImage(
      atlas,
      (frame % 6) * CELL_W,
      Math.floor(frame / 6) * CELL_H,
      CELL_W,
      CELL_H,
      at * CELL_W,
      0,
      CELL_W,
      CELL_H,
    );
  });
  const dye = VESTS[vest] ?? null;
  if (dye !== null) {
    const picture = paint.getImageData(0, 0, canvas.width, canvas.height);
    const data = picture.data;
    for (let at = 0; at < data.length; at += 4) {
      const r = data[at] ?? 0,
        g = data[at + 1] ?? 0,
        b = data[at + 2] ?? 0;
      // the vest is the only thing on her that is clearly blue
      if (b > r + 14 && b > g + 6 && b < 190) {
        const light = Math.min(1.25, (r + g + b) / 3 / 72);
        data[at] = Math.min(255, dye[0] * light);
        data[at + 1] = Math.min(255, dye[1] * light);
        data[at + 2] = Math.min(255, dye[2] * light);
      }
    }
    paint.putImageData(picture, 0, 0);
  }
  dyed.set(vest, canvas);
  return canvas;
}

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
  const many = 1 + Math.floor(Math.random() * 3);
  const first = Math.floor(Math.random() * VESTS.length);
  for (let at = 0; at < many; at++)
    pack.push({
      x: (way > 0 ? -60 : W + 60) - way * at * (38 + Math.random() * 30),
      way,
      speed: 150 + Math.random() * 30,
      vest: (first + at) % VESTS.length,
      t: Math.random(),
    });
}

/** Draws the runners over the fight, in screen (unzoomed) world pixels. */
export function drawRunners(ctx: CanvasRenderingContext2D): void {
  for (const each of pack) {
    const frames = strides(each.vest);
    if (frames === null) continue;
    const step = Math.floor(each.t / 0.13) % STRIDE.length;
    const bob = Math.abs(Math.sin((each.t / 0.13) * Math.PI)) * 3;
    const wide = CELL_W * NEAR,
      tall = CELL_H * NEAR;
    ctx.save();
    ctx.translate(Math.round(each.x), Math.round(FEET_Y - bob));
    if (each.way < 0) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      frames,
      step * CELL_W,
      0,
      CELL_W,
      CELL_H,
      -wide / 2,
      -tall + FOOT * NEAR,
      wide,
      tall,
    );
    ctx.restore();
  }
}
