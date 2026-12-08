// What every Hikarikyu scene shares: the size of the world, the Scene shape, colours and the
// night sky with its low cloud haze.
import { clamp, lerp } from '../engine/draw';

/** The world is 320x480, drawn at 2x on the 640x960 canvas, with no smoothing: big pixels. */
export const WORLD_W = 320;
export const WORLD_H = 480;

export type RGB = [number, number, number];
export type Colour = readonly [number, number, number];

/** What a scene draws with. */
export interface World {
  ctx: CanvasRenderingContext2D;
  /** the light buffer (half resolution, added onto the world after `light()`) */
  glow: CanvasRenderingContext2D;
  glowDiv: number;
  /** seconds since the page opened */
  clock: number;
  /** 0..1: how long a finger has been held down; it eases up while held and away on letting go */
  press: number;
  reduceMotion: boolean;
  /** a soft round glow on the light buffer, in world coordinates; `squash` flattens it (a pool on the ground) */
  blob: (
    x: number,
    y: number,
    r: number,
    colour: readonly number[],
    alpha: number,
    squash?: number,
  ) => void;
}

/** One stop on the walk. */
export interface Scene {
  name: string;
  jp: string;
  /** its name on the last screen */
  short: string;
  /** (re)start it */
  enter: () => void;
  /** `demo`: nobody's playing (it's behind the title), so move on its own */
  update: (dt: number, demo: boolean) => void;
  /** the background, then the light (on the light buffer), then everything in front */
  back: () => void;
  light: () => void;
  front: () => void;
  down: (x: number, y: number) => void;
  move: (x: number, y: number) => void;
  up: () => void;
  /** 0..1: at 1 the scene has had enough and WALK ON appears (you can stay) */
  progress: () => number;
  points: () => number;
  /** what to do, and how it's going */
  hint: () => string;
  tally: () => string;
  /** true until the player has done the scene's thing once */
  idle: () => boolean;
}

export function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Hikarikyu: missing ${what}`);
  return value;
}

export function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = need(c.getContext('2d'), '2d context');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

/**
 * Paints one of the art backgrounds (a data URI from assets.js) over a scene's own drawn one, as
 * soon as it has decoded. Until then, and if it never does, the drawn one stands in.
 */
export function paintOver(g: CanvasRenderingContext2D, src: string, then?: () => void): void {
  const image = new Image();
  image.addEventListener('load', () => {
    g.drawImage(image, 0, 0, WORLD_W, WORLD_H);
    then?.();
  });
  image.src = src;
}

/** A small seeded random, for scenery that should look the same every time. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rgba(c: readonly number[], a = 1): string {
  const [r = 0, g = 0, b = 0] = c;
  return `rgba(${String(Math.round(r))},${String(Math.round(g))},${String(Math.round(b))},${String(Math.round(a * 1000) / 1000)})`;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

/** Moves `value` toward `target` at `rate` per second, smoothly. */
export function ease(value: number, target: number, rate: number, dt: number): number {
  return lerp(value, target, 1 - Math.exp(-rate * dt));
}

export function easeColour(c: RGB, target: Colour, rate: number, dt: number): void {
  c[0] = ease(c[0], target[0], rate, dt);
  c[1] = ease(c[1], target[1], rate, dt);
  c[2] = ease(c[2], target[2], rate, dt);
}

export function mix(a: readonly number[], b: readonly number[], t: number): RGB {
  return [
    lerp(a[0] ?? 0, b[0] ?? 0, t),
    lerp(a[1] ?? 0, b[1] ?? 0, t),
    lerp(a[2] ?? 0, b[2] ?? 0, t),
  ];
}

/** A colour from a palette that loops: `phase` 0..1 goes once round, gliding between neighbours. */
/**
 * The garden's slow breath, 0..1: in and out about once every ten seconds. `offset` (0..1) puts
 * a thing out of step with its neighbours, so a field of them undulates.
 */
export function breathe(clock: number, offset = 0): number {
  return 0.5 - 0.5 * Math.cos((clock / 10 + offset) * Math.PI * 2);
}

/**
 * The lights only ever blend two or three colours at a time. Each scheme is one such set, as seen
 * on the night; the garden holds a scheme for a while, then cross-fades to the next.
 */
export const SCHEMES: readonly (readonly [Colour, Colour, Colour])[] = [
  // magenta into blue, with a little cyan
  [
    [255, 70, 200],
    [110, 100, 255],
    [90, 200, 255],
  ],
  // leaf green and pale cyan
  [
    [120, 255, 130],
    [180, 240, 255],
    [150, 255, 90],
  ],
  // crimson and cream
  [
    [236, 44, 84],
    [255, 130, 150],
    [255, 244, 214],
  ],
  // deep blue and violet, a touch of lime
  [
    [70, 80, 255],
    [150, 90, 255],
    [150, 255, 90],
  ],
  // magenta and green
  [
    [255, 70, 200],
    [255, 200, 230],
    [120, 255, 130],
  ],
];
const SCHEME_HOLD = 16;
const SCHEME_FADE = 8;

/** The colour at `u` (0..1) across scheme number `index`: its first colour, through to its last. */
export function schemeShade(index: number, u: number): RGB {
  const scheme = SCHEMES[((index % SCHEMES.length) + SCHEMES.length) % SCHEMES.length];
  if (!scheme) return [255, 255, 255];
  const v = Math.min(1, Math.max(0, u)) * 2;
  const i = v < 1 ? 0 : 1;
  const t = v - i;
  return mix(scheme[i], scheme[i + 1] ?? scheme[2], t * t * (3 - 2 * t));
}

/** The colour at `u` (0..1) across whichever scheme the garden is in at `clock` seconds. */
export function schemeColour(u: number, clock: number): RGB {
  const span = SCHEME_HOLD + SCHEME_FADE;
  const index = Math.floor(clock / span);
  const into = clock - index * span;
  if (into < SCHEME_HOLD) return schemeShade(index, u);
  const t = (into - SCHEME_HOLD) / SCHEME_FADE;
  // one set of colours gives way to the next through a pale moment, as the real lights do
  const turned = mix(schemeShade(index, u), schemeShade(index + 1, u), t * t * (3 - 2 * t));
  return mix(turned, [255, 250, 245], 0.4 * Math.sin(Math.PI * t));
}

export function paletteAt(colours: readonly Colour[], phase: number): RGB {
  const f = ((phase % 1) + 1) % 1;
  const scaled = f * colours.length;
  const i = Math.floor(scaled);
  const t = scaled - i;
  const e = t * t * (3 - 2 * t);
  const a = colours[i % colours.length] ?? [255, 255, 255];
  const b = colours[(i + 1) % colours.length] ?? [255, 255, 255];
  return mix(a, b, e);
}

/**
 * The night sky over the garden: a low, rain-heavy cloud lit from below by the city, towers
 * fading up into it, and a dark line of trees along `horizon`.
 */
export function paintSky(g: CanvasRenderingContext2D, horizon: number, seed: number): void {
  const rnd = seeded(seed);
  const cloudBase = horizon * 0.38;
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#5a524f');
  sky.addColorStop(0.5, '#6b625b');
  sky.addColorStop(0.85, '#574c55');
  sky.addColorStop(1, '#2a2434');
  g.fillStyle = sky;
  g.fillRect(0, 0, WORLD_W, horizon + 4);
  // towers: far ones paler (more haze between), near ones darker
  for (const layer of [0, 1]) {
    let x = -6 - layer * 9;
    while (x < WORLD_W) {
      const w = 12 + Math.floor(rnd() * 24);
      const h = (layer === 0 ? 40 : 24) + Math.floor(rnd() * (layer === 0 ? 70 : 50));
      const top = horizon - 8 - h;
      g.fillStyle = layer === 0 ? '#4a4248' : rnd() < 0.5 ? '#2c2632' : '#28232e';
      g.fillRect(x, top, w, h + 8);
      for (let wy = top + 3; wy < horizon - 10; wy += 3) {
        // windows higher up are lost in the cloud
        const seen = clamp((wy - cloudBase + 10) / 40, 0, 1) * (layer === 0 ? 0.35 : 0.6);
        for (let wx = x + 2; wx < x + w - 2; wx += 3) {
          if (rnd() < 0.45) {
            g.fillStyle =
              rnd() < 0.8
                ? `rgba(255,226,170,${String(seen)})`
                : `rgba(210,225,255,${String(seen)})`;
            g.fillRect(wx, wy, 1, 1);
          }
        }
      }
      x += w + Math.floor(rnd() * 12) - 3;
    }
    g.fillStyle = 'rgba(104,94,88,0.35)';
    g.fillRect(0, 0, WORLD_W, horizon);
  }
  // the cloud base swallowing the tower tops, in bands with a dithered edge
  for (let y = 0; y < cloudBase + 14; y += 2) {
    const t = y / (cloudBase + 14);
    const a = clamp(1 - t * t, 0, 1) * 0.92;
    g.fillStyle = `rgba(110,100,94,${String(Math.round(a * 8) / 8)})`;
    g.fillRect(0, y, WORLD_W, 2);
  }
  for (let y = Math.floor(cloudBase) - 8; y < cloudBase + 18; y++) {
    for (let x = y % 2; x < WORLD_W; x += 2) {
      if (rnd() < 0.55 - (y - cloudBase) / 40) {
        g.fillStyle = 'rgba(120,110,102,0.5)';
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  // the glow of the city, low down
  const band = g.createLinearGradient(0, horizon - 40, 0, horizon);
  band.addColorStop(0, 'rgba(255,200,150,0)');
  band.addColorStop(1, 'rgba(255,190,140,0.16)');
  g.fillStyle = band;
  g.fillRect(0, horizon - 40, WORLD_W, 40);
  // the far trees: dark and lumpy, with the odd tall pine
  g.fillStyle = '#0c0b14';
  for (let tx = -10; tx < WORLD_W + 10; tx += 6) {
    const th = 12 + Math.sin(tx * 0.07) * 7 + rnd() * 9 + (rnd() < 0.08 ? 14 : 0);
    g.fillRect(tx, horizon - th, 7, th + 4);
  }
}

/** Dark, damp ground from `top` down, speckled. */
export function paintGround(
  g: CanvasRenderingContext2D,
  top: number,
  seed: number,
  from = '#0d0f14',
  to = '#141a17',
): void {
  const rnd = seeded(seed);
  const lawn = g.createLinearGradient(0, top, 0, WORLD_H);
  lawn.addColorStop(0, from);
  lawn.addColorStop(1, to);
  g.fillStyle = lawn;
  g.fillRect(0, top, WORLD_W, WORLD_H - top);
  for (let i = 0; i < 1400; i++) {
    const sx = Math.floor(rnd() * WORLD_W);
    const sy = top + Math.floor(rnd() * (WORLD_H - top));
    g.fillStyle = rnd() < 0.5 ? 'rgba(40,50,44,0.6)' : 'rgba(4,5,6,0.6)';
    g.fillRect(sx, sy, rnd() < 0.3 ? 2 : 1, 1);
  }
}

/** A dark wood at night, for the forest scenes: no sky, just depth. */
export function paintWood(g: CanvasRenderingContext2D, seed: number, floor: number): void {
  const rnd = seeded(seed);
  const dark = g.createLinearGradient(0, 0, 0, WORLD_H);
  dark.addColorStop(0, '#0b0a14');
  dark.addColorStop(1, '#0a0b10');
  g.fillStyle = dark;
  g.fillRect(0, 0, WORLD_W, WORLD_H);
  // scraps of city-lit sky between the leaves, high up
  for (let i = 0; i < 26; i++) {
    g.fillStyle = 'rgba(120,108,100,0.5)';
    g.fillRect(
      Math.floor(rnd() * WORLD_W),
      Math.floor(rnd() * 70),
      2 + Math.floor(rnd() * 5),
      1 + Math.floor(rnd() * 3),
    );
  }
  // far trunks and dim foliage
  for (let i = 0; i < 9; i++) {
    const x = rnd() * WORLD_W;
    g.fillStyle = 'rgba(20,18,30,0.9)';
    g.fillRect(Math.round(x), 0, 3 + Math.floor(rnd() * 5), floor);
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(22,30,34,0.8)' : 'rgba(16,14,26,0.8)';
    g.fillRect(Math.floor(rnd() * WORLD_W), Math.floor(rnd() * floor), 3, 1);
  }
  // the forest floor: fallen leaves
  const ground = g.createLinearGradient(0, floor, 0, WORLD_H);
  ground.addColorStop(0, '#0d0b12');
  ground.addColorStop(1, '#15111a');
  g.fillStyle = ground;
  g.fillRect(0, floor, WORLD_W, WORLD_H - floor);
  for (let i = 0; i < 1100; i++) {
    const roll = rnd();
    g.fillStyle =
      roll < 0.4 ? 'rgba(44,32,40,0.7)' : roll < 0.7 ? 'rgba(30,24,36,0.7)' : 'rgba(6,5,8,0.7)';
    g.fillRect(Math.floor(rnd() * WORLD_W), floor + Math.floor(rnd() * (WORLD_H - floor)), 2, 1);
  }
}
