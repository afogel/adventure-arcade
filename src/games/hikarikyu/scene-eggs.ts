// Scene 1, the egg field: tall eggs of light crowding a lawn. Push one and it rocks, takes a new
// colour and sings, and the colour washes out across the whole field, egg after egg.
import { clamp, img } from '../engine/draw';
import { BG_EGGS, EGGS, EGG_CELL } from './assets.js';
import { eggTone } from './music';
import {
  WORLD_H,
  WORLD_W,
  canvasOf,
  dist,
  easeColour,
  mix,
  paintGround,
  paintOver,
  paintSky,
  rgba,
} from './world';
import type { Colour, RGB, Scene, World } from './world';

const HORIZON = 206;
/** How fast a colour travels across the field, world px per second. Slow on purpose. */
const WAVE_SPEED = 62;
/** Waves that make the scene complete. */
const WAVES = 5;
/**
 * The field is always in one family of colours, as the real one was: every egg its own shade of
 * it, drifting to another shade now and then. A push brings the next family, egg after egg.
 */
const FAMILIES: readonly (readonly Colour[])[] = [
  // cream, mint, peach and coral
  [
    [255, 240, 214],
    [160, 255, 214],
    [255, 190, 150],
    [255, 136, 120],
    [214, 255, 232],
  ],
  // violet, deep blue and magenta
  [
    [150, 76, 255],
    [76, 88, 255],
    [255, 96, 226],
    [196, 120, 255],
    [110, 110, 255],
  ],
  // ice blue, white and pale green
  [
    [150, 222, 255],
    [226, 244, 255],
    [190, 255, 214],
    [120, 190, 255],
  ],
  // pink, magenta and lilac
  [
    [255, 96, 226],
    [255, 150, 204],
    [200, 130, 255],
    [255, 190, 220],
  ],
];
/** x, where it stands, height. Back row to front row. */
const LAYOUT: readonly (readonly [number, number, number])[] = [
  [18, 232, 58],
  [66, 226, 70],
  [118, 236, 62],
  [170, 228, 74],
  [224, 234, 60],
  [270, 226, 72],
  [312, 238, 56],
  [40, 304, 96],
  [112, 296, 108],
  [190, 306, 92],
  [262, 298, 110],
  [4, 404, 138],
  [96, 420, 150],
  [200, 408, 134],
  [300, 424, 156],
];

interface Egg {
  x: number;
  y: number;
  w: number;
  h: number;
  rgb: RGB;
  target: Colour;
  /** how far it leans (radians) and how fast that's changing: a slow spring back upright */
  tilt: number;
  spin: number;
  /** its shape on a spring: below 0 squashed, above stretched; `give` is how fast it is changing */
  squash: number;
  give: number;
  flash: number;
  tone: number;
  /** which of the four egg drawings it is */
  kind: number;
  /** when it next drifts to another shade of the field's family */
  drift: number;
}

interface Arrival {
  at: number;
  egg: number;
  family: number;
  from: number;
  wave: number;
}

/** The egg's outline, leaning by `tilt` about the point it stands on. */
function eggPath(
  g: CanvasRenderingContext2D,
  x: number,
  yb: number,
  w: number,
  h: number,
  tilt: number,
  lift = 0,
): void {
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  g.beginPath();
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    const up = -Math.cos(a);
    const px = (w / 2) * Math.sin(a) * (up > 0 ? 1 - 0.2 * up : 1 + 0.04 * up);
    const py = -(h / 2) * (1 + up) - lift;
    const rx = x + px * cos - py * sin;
    const ry = yb + px * sin + py * cos;
    if (i === 0) g.moveTo(rx, ry);
    else g.lineTo(rx, ry);
  }
  g.closePath();
}

export function eggField(world: World): Scene {
  const { ctx } = world;
  const [bgCanvas, bg] = canvasOf(WORLD_W, WORLD_H);
  paintSky(bg, HORIZON, 11);
  paintGround(bg, HORIZON, 12);
  paintOver(bg, BG_EGGS);
  // the egg art: four white eggs in a row, tinted here to whatever colour each egg is
  const sheet = img(EGGS);
  const cellW = EGG_CELL[0] ?? 1;
  const cellH = EGG_CELL[1] ?? 1;
  const [tintCanvas, tint] = canvasOf(cellW, cellH);

  let eggs: Egg[] = [];
  let arrivals: Arrival[] = [];
  let waves = 0;
  let family = 0;
  let waveId = 0;
  let pushed = false;
  let demoTimer = 2;

  const shadeOf = (index: number): Colour => {
    const shades = FAMILIES[index % FAMILIES.length] ?? [];
    return shades[Math.floor(Math.random() * shades.length)] ?? [255, 255, 255];
  };

  const reset = (): void => {
    eggs = LAYOUT.map(([x, y, h], i) => {
      const shade = shadeOf(0);
      const start: RGB = [shade[0], shade[1], shade[2]];
      return {
        x,
        y,
        w: h * 0.76,
        h,
        rgb: start,
        target: start,
        tilt: Math.sin(i * 2.4) * 0.05,
        spin: 0,
        squash: 0,
        give: 0,
        flash: 0,
        drift: 2 + ((i * 1.7) % 6),
        tone: Math.round((x / WORLD_W) * 8) + (y < 260 ? 1 : 0),
        kind: (i * 7 + 1) % 4,
      };
    });
    arrivals = [];
    waves = 0;
    family = 0;
    pushed = false;
    demoTimer = 2;
  };

  const push = (index: number, fromX: number, loud: number): void => {
    const egg = eggs[index];
    if (!egg) return;
    family = (family + 1) % FAMILIES.length;
    waveId++;
    egg.spin += (egg.x >= fromX ? 1 : -1) * 1.5;
    // it gives under your hand, then springs back
    egg.give -= 1.6;
    eggs.forEach((other, i) => {
      const d = dist(egg.x, egg.y, other.x, other.y);
      arrivals.push({
        at: world.clock + d / WAVE_SPEED,
        egg: i,
        family,
        from: egg.x,
        wave: waveId,
      });
    });
    eggTone(egg.tone, 0, loud);
    try {
      navigator.vibrate(8);
    } catch {
      /* no buzz */
    }
  };

  /** The frontmost egg under a point. */
  const eggAt = (x: number, y: number): number | null => {
    for (let i = eggs.length - 1; i >= 0; i--) {
      const egg = eggs[i];
      if (!egg) continue;
      const nx = (x - egg.x) / (egg.w / 2 + 3);
      const ny = (y - (egg.y - egg.h / 2)) / (egg.h / 2 + 3);
      if (nx * nx + ny * ny <= 1) return i;
    }
    return null;
  };

  const fill = (egg: Egg): RGB => {
    // every egg swells and dims on its own slow breath, so the field undulates
    const breathe = 0.8 + 0.2 * Math.sin(world.clock * 0.6 + egg.x * 0.045 + egg.y * 0.02);
    const lift = 0.04 + egg.flash * 0.4;
    return [0, 1, 2].map((k) => {
      const c = (egg.rgb[k] ?? 0) * breathe;
      return Math.min(255, c + (255 - c) * lift);
    }) as RGB;
  };

  return {
    name: 'The Egg Field',
    jp: '呼応する卵',
    short: 'EGGS',
    enter: reset,
    update: (dt, demo) => {
      if (demo) {
        demoTimer -= dt;
        if (demoTimer <= 0) {
          demoTimer = 7;
          push(Math.floor(Math.random() * eggs.length), 160, 0);
        }
      }
      const due = arrivals.filter((a) => a.at <= world.clock);
      if (due.length > 0) {
        arrivals = arrivals.filter((a) => a.at > world.clock);
        for (const a of due) {
          const egg = eggs[a.egg];
          if (!egg) continue;
          egg.target = shadeOf(a.family);
          egg.drift = world.clock + 5 + Math.random() * 6;
          egg.flash = 0.6;
          egg.spin += (egg.x >= a.from ? 1 : -1) * 0.35;
          egg.give += 0.5;
          if (!demo) eggTone(egg.tone, 0, 0.3);
          if (!arrivals.some((other) => other.wave === a.wave) && !demo) waves++;
        }
      }
      for (const egg of eggs) {
        // between waves, each egg wanders to another shade of the same family, out of step
        if (world.clock > egg.drift && arrivals.length === 0) {
          egg.target = shadeOf(family);
          egg.drift = world.clock + 5 + Math.random() * 7;
        }
        easeColour(egg.rgb, egg.target, 0.7, dt);
        egg.flash = Math.max(0, egg.flash - dt * 0.8);
        // a soft spring: it rocks, then rights itself
        egg.spin += (-14 * egg.tilt - 1.6 * egg.spin) * dt;
        egg.tilt = clamp(egg.tilt + egg.spin * dt, -0.5, 0.5);
        // and a softer spring for its shape: squashed is below 0, stretched above
        egg.give += (-60 * egg.squash - 7 * egg.give) * dt;
        egg.squash = clamp(egg.squash + egg.give * dt, -0.2, 0.2);
      }
    },
    back: () => {
      ctx.drawImage(bgCanvas, 0, 0);
    },
    light: () => {
      for (const egg of eggs) {
        const c = fill(egg);
        world.blob(egg.x, egg.y - egg.h * 0.5, egg.h * 1.25, c, 0.34 + egg.flash * 0.3);
        world.blob(egg.x, egg.y, egg.h * 1.3, c, 0.36, 0.3);
      }
    },
    front: () => {
      for (const egg of eggs) {
        const c = fill(egg);
        const x = Math.round(egg.x);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(
          x + 2,
          egg.y,
          egg.w * 0.5 * (1 - egg.squash * 0.8),
          Math.max(3, egg.h * 0.05),
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        if (sheet.complete && sheet.naturalWidth > 0) {
          // the white art, multiplied by the egg's colour and cut back to its own shape
          const sx = (egg.kind % 4) * cellW;
          tint.globalCompositeOperation = 'source-over';
          tint.clearRect(0, 0, cellW, cellH);
          tint.drawImage(sheet, sx, 0, cellW, cellH, 0, 0, cellW, cellH);
          tint.globalCompositeOperation = 'multiply';
          tint.fillStyle = rgba(c);
          tint.fillRect(0, 0, cellW, cellH);
          tint.globalCompositeOperation = 'destination-in';
          tint.drawImage(sheet, sx, 0, cellW, cellH, 0, 0, cellW, cellH);
          // lit from inside: the outline takes the colour too, and the heart burns nearly white
          tint.globalCompositeOperation = 'source-atop';
          tint.fillStyle = rgba(c, 0.28);
          tint.fillRect(0, 0, cellW, cellH);
          // rounder: the rim falls away into a deeper shade of the same colour
          const rim = tint.createRadialGradient(
            cellW * 0.46,
            cellH * 0.44,
            cellH * 0.18,
            cellW / 2,
            cellH / 2,
            cellH * 0.62,
          );
          rim.addColorStop(0, 'rgba(20,8,60,0)');
          rim.addColorStop(1, 'rgba(20,8,60,0.5)');
          tint.fillStyle = rim;
          tint.fillRect(0, 0, cellW, cellH);
          const heart = tint.createRadialGradient(
            cellW / 2,
            cellH * 0.45,
            0,
            cellW / 2,
            cellH * 0.45,
            cellH * 0.5,
          );
          heart.addColorStop(0, `rgba(255,255,255,${String(0.42 + egg.flash * 0.3)})`);
          heart.addColorStop(1, 'rgba(255,255,255,0)');
          tint.fillStyle = heart;
          tint.fillRect(0, 0, cellW, cellH);
          const w = Math.round((egg.h * cellW) / cellH);
          ctx.save();
          ctx.translate(x, egg.y);
          // never quite still: a slow lean and a slow swell, each egg out of step
          const sway = world.reduceMotion ? 0 : Math.sin(world.clock * 0.42 + egg.x * 0.07) * 0.03;
          const grow = world.reduceMotion
            ? 1
            : 1 + 0.025 * Math.sin(world.clock * 0.6 + egg.x * 0.045);
          ctx.rotate(egg.tilt + sway);
          ctx.scale(grow * (1 - egg.squash * 0.6), grow * (1 + egg.squash));
          ctx.drawImage(tintCanvas, -Math.round(w / 2), -egg.h, w, egg.h);
          ctx.restore();
          continue;
        }
        // until the art has loaded: three bands of 16-bit shading: rim, body, bright heart
        eggPath(ctx, x, egg.y, egg.w, egg.h, egg.tilt);
        ctx.fillStyle = rgba(c.map((v) => v * 0.8));
        ctx.fill();
        eggPath(ctx, x, egg.y, egg.w * 0.88, egg.h * 0.9, egg.tilt, egg.h * 0.04);
        ctx.fillStyle = rgba(c);
        ctx.fill();
        eggPath(ctx, x, egg.y, egg.w * 0.5, egg.h * 0.5, egg.tilt, egg.h * 0.2);
        ctx.fillStyle = rgba(c.map((v) => v + (255 - v) * 0.5));
        ctx.fill();
        // the warm blush where it meets the ground, like the real ones
        eggPath(ctx, x, egg.y, egg.w * 0.7, egg.h * 0.2, egg.tilt, egg.h * 0.02);
        ctx.fillStyle = rgba(mix(c, [255, 150, 200], 0.35), 0.5);
        ctx.fill();
      }
    },
    down: (x, y) => {
      const index = eggAt(x, y);
      if (index === null) return;
      pushed = true;
      push(index, x, 1);
    },
    move: () => undefined,
    up: () => undefined,
    progress: () => waves / WAVES,
    points: () => Math.min(waves, WAVES) * 200 + clamp(waves - WAVES, 0, 10) * 20,
    hint: () => 'PUSH AN EGG',
    tally: () => `WAVES ${String(waves)}/${String(WAVES)}`,
    idle: () => !pushed,
  };
}
