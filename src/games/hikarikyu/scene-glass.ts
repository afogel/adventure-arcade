// Scene 4, the glass eggs: small eggs of solid light on the forest floor, each full of drifting
// sparks. Every egg rings its own note. Play eight notes and the forest sings them back, over
// and over, while you play along.
import { img } from '../engine/draw';
import { BG_GLASS, GLASS_CELL, GLASS_EGGS } from './assets.js';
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
  paletteAt,
  rgba,
  seeded,
} from './world';
import type { Colour, Scene, World } from './world';
import { t } from './i18n';

/** Notes that make a melody. */
const NOTES = 8;
/** The gap between notes on playback is what you played, kept between these (seconds). */
const GAP_MIN = 0.3;
const GAP_MAX = 1.4;
/** Seconds of quiet between one time through the melody and the next. */
const REST = 2.2;
const FLOOR = 200;
/** x, where it stands, height. Sorted left to right for the notes. */
const LAYOUT: readonly (readonly [number, number, number])[] = [
  [34, 300, 44],
  [62, 236, 31],
  [96, 384, 65],
  [124, 258, 34],
  [160, 318, 49],
  [190, 232, 31],
  [226, 392, 68],
  [244, 268, 36],
  [284, 322, 47],
  [296, 240, 31],
];
const TINTS: readonly Colour[] = [
  [150, 110, 255],
  [255, 110, 230],
  [110, 150, 255],
];
const SPARKS: readonly Colour[] = [
  [255, 90, 120],
  [120, 255, 140],
  [120, 170, 255],
  [255, 230, 120],
  [255, 255, 255],
  [220, 120, 255],
];

interface Spark {
  /** where it sits inside the egg, -1..1 each way */
  u: number;
  v: number;
  colour: number;
  phase: number;
}

interface Egg {
  x: number;
  y: number;
  w: number;
  h: number;
  tint: Colour;
  /** where it is in the slow round of colours every egg drifts through, each out of step */
  phase: number;
  sparks: Spark[];
  ring: number;
  note: number;
}

export function glassEggs(world: World): Scene {
  const { ctx } = world;
  const [bgCanvas, bg] = canvasOf(WORLD_W, WORLD_H);
  paintWood(bg, 31, FLOOR);
  // a few big dark trunks among the eggs
  for (const [x, w] of [
    [20, 16],
    [150, 22],
    [262, 14],
  ] as const) {
    bg.fillStyle = '#0a0810';
    bg.fillRect(x, 0, w, FLOOR + 26);
    bg.fillStyle = 'rgba(70,50,110,0.35)';
    bg.fillRect(x, 60, 3, FLOOR - 40);
  }

  paintOver(bg, BG_GLASS, () => {
    // the whole grove is bathed in the eggs' deep violet, as it was on the night
    bg.globalCompositeOperation = 'multiply';
    bg.fillStyle = '#6a55e8';
    bg.fillRect(0, 0, WORLD_W, WORLD_H);
    bg.globalCompositeOperation = 'lighter';
    bg.fillStyle = 'rgba(52,14,120,0.42)';
    bg.fillRect(0, 0, WORLD_W, WORLD_H);
    bg.globalCompositeOperation = 'source-over';
  });
  // the glass egg art: eight eggs in a row, each with its own pattern of light caught inside
  const sheet = img(GLASS_EGGS);
  const cellW = GLASS_CELL[0] ?? 1;
  const cellH = GLASS_CELL[1] ?? 1;
  const [tintCanvas, tint] = canvasOf(cellW, cellH);

  let eggs: Egg[] = [];
  /** the melody: which egg, and how long after the note before it */
  let melody: { egg: number; gap: number }[] = [];
  let lastTap = 0;
  let tapped = false;
  /** playback: the next note to sing and when */
  let singing = false;
  let singAt = 0;
  let singIndex = 0;
  let rings: { x: number; y: number; born: number; colour: Colour }[] = [];

  /** the egg a sweeping finger is on */
  let swept: number | null = null;

  const ringEgg = (index: number, loud: number): void => {
    const egg = eggs[index];
    if (!egg) return;
    egg.ring = 1;
    eggTone(egg.note, 0, loud);
    rings.push({ x: egg.x, y: egg.y, born: world.clock, colour: egg.tint });
    // the eggs nearby stir, one after another
    eggs.forEach((other) => {
      const d = dist(egg.x, egg.y, other.x, other.y);
      if (other !== egg && d < 90) other.ring = Math.max(other.ring, 0.45 - d / 300);
    });
  };

  const eggAt = (x: number, y: number): number | null => {
    let found: number | null = null;
    let nearest = Infinity;
    eggs.forEach((egg, i) => {
      const d = dist(x, y, egg.x, egg.y - egg.h / 2);
      if (d < Math.max(24, egg.h * 0.8) && d < nearest) {
        nearest = d;
        found = i;
      }
    });
    return found;
  };

  return {
    name: t('The Glass Eggs'),
    jp: '光の結晶',
    short: 'GLASS',
    enter: () => {
      const rnd = seeded(404);
      eggs = LAYOUT.map(([x, y, h], i) => ({
        x,
        y,
        w: h * 0.74,
        h,
        tint: TINTS[i % TINTS.length] ?? [255, 255, 255],
        phase: (i * 0.37) % 1,
        sparks: Array.from({ length: 12 + Math.round(h / 2.5) }, () => {
          const a = rnd() * Math.PI * 2;
          const r = Math.sqrt(rnd()) * 0.8;
          return {
            u: Math.cos(a) * r,
            v: Math.sin(a) * r,
            colour: Math.floor(rnd() * SPARKS.length),
            phase: rnd() * 10,
          };
        }),
        ring: 0,
        note: i,
      }));
      melody = [];
      tapped = false;
      singing = false;
      rings = [];
    },
    update: (dt) => {
      for (const egg of eggs) {
        egg.ring = Math.max(0, egg.ring - dt * 0.9);
        egg.tint = paletteAt(TINTS, egg.phase + world.clock * 0.025);
      }
      rings = rings.filter((r) => world.clock - r.born < 2.4);
      if (singing && world.clock >= singAt) {
        const note = melody[singIndex];
        if (note) ringEgg(note.egg, 0.75);
        singIndex++;
        const next = melody[singIndex];
        if (next) singAt = world.clock + next.gap;
        else {
          singIndex = 0;
          singAt = world.clock + REST;
        }
      }
    },
    back: () => {
      ctx.drawImage(bgCanvas, 0, 0);
    },
    light: () => {
      for (const egg of eggs) {
        const c = mix(egg.tint, [255, 255, 255], egg.ring * 0.5);
        // each egg glows and dims on its own slow breath
        const live = world.reduceMotion ? 1 : 0.6 + 0.4 * breathe(world.clock, egg.phase);
        world.blob(egg.x, egg.y - egg.h * 0.6, egg.h * 1.5, c, 0.4 * live + egg.ring * 0.5);
        // the white-hot heart of each egg
        world.blob(egg.x, egg.y - egg.h * 0.6, egg.h * 0.5, [255, 240, 255], 0.2 + egg.ring * 0.5);
        world.blob(egg.x, egg.y, egg.h * 1.7, c, 0.45 * live + egg.ring * 0.4, 0.3);
      }
      const g = world.glow;
      const d = world.glowDiv;
      for (const r of rings) {
        const age = world.clock - r.born;
        g.strokeStyle = rgba(r.colour, 0.5 * (1 - age / 2.4));
        g.lineWidth = 1.5;
        g.beginPath();
        g.ellipse(r.x / d, r.y / d, (8 + age * 34) / d, (3 + age * 12) / d, 0, 0, Math.PI * 2);
        g.stroke();
      }
    },
    front: () => {
      const order = [...eggs].sort((a, b) => a.y - b.y);
      for (const egg of order) {
        const x = Math.round(egg.x);
        const painted = sheet.complete && sheet.naturalWidth > 0;
        // in the art the egg sits on a plinth, so its middle is higher
        const cy = egg.y - egg.h * (painted ? 0.66 : 0.5);
        if (painted) {
          const kind = (egg.note * 3) % 8;
          const tall = Math.round(egg.h * 1.24);
          const wide = Math.round((tall * cellW) / cellH);
          tint.globalCompositeOperation = 'source-over';
          tint.clearRect(0, 0, cellW, cellH);
          tint.drawImage(sheet, kind * cellW, 0, cellW, cellH, 0, 0, cellW, cellH);
          tint.globalCompositeOperation = 'multiply';
          tint.fillStyle = rgba(mix(egg.tint, [255, 255, 255], 0.08 + egg.ring * 0.7));
          tint.fillRect(0, 0, cellW, cellH);
          tint.globalCompositeOperation = 'destination-in';
          tint.drawImage(sheet, kind * cellW, 0, cellW, cellH, 0, 0, cellW, cellH);
          ctx.drawImage(tintCanvas, x - Math.round(wide / 2), egg.y + 4 - tall, wide, tall);
        }
        // until the art has loaded: its dark plinth
        if (!painted) {
          ctx.fillStyle = '#08070c';
          ctx.fillRect(x - Math.round(egg.w * 0.6), egg.y - 2, Math.round(egg.w * 1.2), 5);
          // the glass: a faint tinted body, a brighter rim
          ctx.beginPath();
          ctx.ellipse(x, cy, egg.w / 2, egg.h / 2, 0, 0, Math.PI * 2);
          ctx.fillStyle = rgba(egg.tint, 0.2 + egg.ring * 0.4);
          ctx.fill();
          ctx.strokeStyle = rgba(mix(egg.tint, [255, 255, 255], 0.5), 0.55 + egg.ring * 0.4);
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        // the sparks inside, drifting; they swirl faster while it rings
        for (const spark of egg.sparks) {
          const swirl = world.clock * (0.25 + egg.ring * 2) + spark.phase;
          const u = spark.u * Math.cos(swirl * 0.6) - spark.v * Math.sin(swirl * 0.6) * 0.4;
          const twinkle = 0.45 + 0.55 * Math.sin(world.clock * 2.2 + spark.phase * 3);
          const colour = SPARKS[
            (spark.colour + Math.floor(world.clock * 0.35 + spark.phase)) % SPARKS.length
          ] ?? [255, 255, 255];
          ctx.fillStyle = rgba(colour, Math.min(1, twinkle + egg.ring));
          const sx = Math.round(x + u * egg.w * 0.42);
          const sy = Math.round(cy + spark.v * egg.h * 0.42);
          ctx.fillRect(sx, sy, 2, egg.h > 44 ? 2 : 1);
          if (egg.h > 40 && twinkle > 0.8) ctx.fillRect(sx, sy - 1, 1, 3);
        }
        if (painted) continue;
        // a highlight down one side
        ctx.fillStyle = `rgba(255,255,255,${String(0.35 + egg.ring * 0.4)})`;
        ctx.fillRect(
          x - Math.round(egg.w * 0.28),
          Math.round(cy - egg.h * 0.28),
          1,
          Math.round(egg.h * 0.3),
        );
      }
    },
    down: (x, y) => {
      const index = eggAt(x, y);
      if (index === null) return;
      tapped = true;
      swept = index;
      ringEgg(index, 1);
      if (melody.length < NOTES) {
        const gap = melody.length === 0 ? 0 : world.clock - lastTap;
        melody.push({ egg: index, gap: Math.min(GAP_MAX, Math.max(GAP_MIN, gap)) });
        if (melody.length === NOTES) {
          singing = true;
          singIndex = 0;
          singAt = world.clock + REST;
        }
      }
      lastTap = world.clock;
    },
    move: (x, y) => {
      // a finger run across the glass rings each egg it crosses, more softly than a tap
      const index = eggAt(x, y);
      if (index === null || index === swept) return;
      swept = index;
      ringEgg(index, 0.3);
    },
    up: () => {
      swept = null;
    },
    progress: () => melody.length / NOTES,
    points: () => melody.length * 125,
    hint: () => t('Tap the glass eggs. Each one plays a note.'),
    tally: () =>
      melody.length < NOTES ? `NOTES ${String(melody.length)}/${String(NOTES)}` : 'IT SINGS BACK',
    idle: () => !tapped,
  };
}
