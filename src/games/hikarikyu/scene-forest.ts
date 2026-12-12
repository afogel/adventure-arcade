// Scene 2, the forest: old trees lit from the ground, the way the real ones are. A lamp sits at
// the foot of each tree and throws one colour up its trunk and into its leaves, strongest at the
// roots and thinning as it climbs. Each tree has its own colour and the dark stays dark between
// them. Nothing is pasted on top of the painting: the light falls on the painted bark and leaves
// themselves. Touch a tree and it shimmers pale, takes a new colour, and its neighbours answer
// one after another. Draw a finger through the wood and a pearly light follows it.
import { clamp } from '../engine/draw';
import { BG_FOREST } from './assets.js';
import { eggTone } from './music';
import {
  WORLD_H,
  WORLD_W,
  breathe,
  canvasOf,
  mix,
  paintOver,
  paintWood,
  rgba,
  schemeColour,
} from './world';
import type { RGB, Scene, World } from './world';
import { t } from './i18n';

/** The light is kept small and drawn back smooth, so it has no edges anywhere. */
const FIELD_DIV = 4;
/** Strokes that count as having explored the wood. */
const STROKES = 6;
/** How far the light reaches from your finger, world px. */
const BRUSH = 38;
const WHITE: RGB = [255, 250, 244];
/** The colours the lamps throw, as on the night: each a little thinned so none shouts. */
const GELS: readonly RGB[] = [
  [255, 92, 84],
  [96, 236, 128],
  [92, 112, 255],
  [246, 92, 214],
  [88, 214, 246],
  [168, 108, 255],
];
/** Seconds a tree takes to turn from one colour to the next, through a pale moment. */
const TURN = 3.2;

/**
 * The lamps: where each sits on the ground, how wide and how high its light reaches, how strong
 * it is, and which colour it starts on. The two great trunks, the far trunk, the pine between
 * them, and the bushes at either side.
 */
const LAMPS: readonly (readonly [number, number, number, number, number, number])[] = [
  [60, 268, 64, 290, 1, 0],
  [278, 270, 60, 290, 1, 1],
  [208, 222, 30, 210, 0.7, 2],
  [142, 196, 58, 150, 0.6, 3],
  [14, 150, 44, 120, 0.45, 4],
  [238, 226, 34, 60, 0.5, 5],
];

interface Lamp {
  /** which gel it shows, the one it is turning to, and how far through the turn it is (0..1) */
  from: number;
  to: number;
  turn: number;
  /** seconds until it starts to turn (a neighbour answering a touch) */
  wait: number;
}

export function forest(world: World): Scene {
  const { ctx } = world;
  const [bgCanvas, bg] = canvasOf(WORLD_W, WORLD_H);
  /** how much light each pixel of the painting takes: its own paleness, more on the trees */
  const [takeCanvas, take] = canvasOf(WORLD_W, WORLD_H);
  const [fieldCanvas, field] = canvasOf(WORLD_W / FIELD_DIV, WORLD_H / FIELD_DIV);
  /** the lamps' own light, drawn afresh every frame (the field only keeps what a finger drew) */
  const [beamCanvas, beams] = canvasOf(WORLD_W / FIELD_DIV, WORLD_H / FIELD_DIV);
  const [litCanvas, lit] = canvasOf(WORLD_W, WORLD_H);
  lit.imageSmoothingEnabled = true;

  const measure = (): void => {
    const picture = bg.getImageData(0, 0, WORLD_W, WORLD_H);
    const out = take.createImageData(WORLD_W, WORLD_H);
    for (let y = 0; y < WORLD_H; y++) {
      // lit from below: trunks and crowns take the light, the forest floor much less
      const height = y < 300 ? 1 : Math.max(0.32, 1 - (y - 300) / 150);
      for (let x = 0; x < WORLD_W; x++) {
        const i = (y * WORLD_W + x) * 4;
        const pale =
          ((picture.data[i] ?? 0) + (picture.data[i + 1] ?? 0) + (picture.data[i + 2] ?? 0)) / 765;
        const v = Math.round(255 * Math.pow(clamp((pale - 0.03) / 0.3, 0, 1), 0.75) * height);
        out.data[i] = v;
        out.data[i + 1] = v;
        out.data[i + 2] = v;
        out.data[i + 3] = 255;
      }
    }
    take.putImageData(out, 0, 0);
  };
  paintWood(bg, 21, 300);
  measure();
  paintOver(bg, BG_FOREST, () => {
    measure();
    // the wood itself is dark, as it was: only what the lamps reach is bright
    bg.fillStyle = 'rgba(3,3,12,0.56)';
    bg.fillRect(0, 0, WORLD_W, WORLD_H);
  });

  let strokes = 0;
  let drawn = false;
  let pointer: { x: number; y: number } | null = null;
  /** how far this stroke has gone: its colour shifts along its length */
  let travelled = 0;
  let lastTone = 0;
  let wander = 0;

  /** A soft round patch of light on the field. */
  const pour = (
    x: number,
    y: number,
    r: number,
    colour: readonly number[],
    alpha: number,
  ): void => {
    const d = FIELD_DIV;
    const glow = field.createRadialGradient(x / d, y / d, 0, x / d, y / d, r / d);
    glow.addColorStop(0, rgba(colour, alpha));
    glow.addColorStop(0.5, rgba(colour, alpha * 0.5));
    glow.addColorStop(1, rgba(colour, 0));
    field.fillStyle = glow;
    field.fillRect((x - r) / d, (y - r) / d, (r * 2) / d, (r * 2) / d);
  };

  const lampsNow: Lamp[] = LAMPS.map(([, , , , , gel]) => ({
    from: gel,
    to: gel,
    turn: 1,
    wait: -1,
  }));

  /** The colour lamp `k` is throwing right now. */
  const gelOf = (k: number): RGB => {
    const lamp = lampsNow[k];
    if (!lamp) return WHITE;
    const a = GELS[lamp.from % GELS.length] ?? WHITE;
    const b = GELS[lamp.to % GELS.length] ?? WHITE;
    const t = lamp.turn * lamp.turn * (3 - 2 * lamp.turn);
    // it goes pale and pearly on the way from one colour to the next
    return mix(mix(a, b, t), WHITE, 0.6 * Math.sin(Math.PI * lamp.turn));
  };

  /** Light thrown up from the ground at (x, y): strongest at the foot, thinning as it climbs. */
  const beam = (
    x: number,
    y: number,
    wide: number,
    high: number,
    colour: readonly number[],
    alpha: number,
  ): void => {
    const d = FIELD_DIV;
    beams.save();
    beams.translate(x / d, y / d);
    beams.scale(wide / d, high / d);
    // centred a little above the lamp, so most of it goes up the tree and a little pools below
    const glow = beams.createRadialGradient(0, -0.12, 0, 0, -0.3, 1);
    glow.addColorStop(0, rgba(colour, alpha));
    glow.addColorStop(0.2, rgba(colour, alpha * 0.7));
    glow.addColorStop(0.4, rgba(colour, alpha * 0.4));
    glow.addColorStop(0.6, rgba(colour, alpha * 0.18));
    glow.addColorStop(0.8, rgba(colour, alpha * 0.05));
    glow.addColorStop(1, rgba(colour, 0));
    beams.fillStyle = glow;
    beams.fillRect(-1.1, -1.4, 2.2, 2.2);
    beams.restore();
  };

  /** Every lamp's light, each breathing out of step. */
  const lamps = (strength: number): void => {
    LAMPS.forEach(([x, y, wide, high, power], k) => {
      const t = world.reduceMotion ? 0 : world.clock;
      const swell = 0.86 + 0.14 * Math.sin(t * 0.35 + k * 1.7);
      // a held finger swells every lamp in the wood, and letting go lets them sink back
      beam(
        x,
        y,
        wide * (1 + 0.12 * world.press),
        high * swell * (1 + 0.1 * world.press),
        gelOf(k),
        strength * power * (0.85 + 0.7 * world.press),
      );
    });
  };

  /** Starts lamp `k` turning to its next colour, now or after `wait` seconds. */
  const turnLamp = (k: number, wait: number): void => {
    const lamp = lampsNow[k];
    if (!lamp || lamp.turn < 1 || lamp.wait >= 0) return;
    lamp.wait = wait;
  };

  /** The lamp whose tree is under (x, y), if any. */
  const lampAt = (x: number, y: number): number => {
    let best = -1;
    let nearest = 1;
    LAMPS.forEach(([lx, ly, wide, high], k) => {
      const dx = (x - lx) / (wide * 0.7);
      const dy = (y - (ly - high * 0.4)) / (high * 0.6);
      const far = dx * dx + dy * dy;
      if (far < nearest) {
        nearest = far;
        best = k;
      }
    });
    return best;
  };

  /** A touch on a tree: it turns, and the others answer, the nearest first. */
  const wake = (x: number, y: number): void => {
    const k = lampAt(x, y);
    if (k < 0) return;
    turnLamp(k, 0);
    const [kx = 0, ky = 0] = LAMPS[k] ?? [];
    LAMPS.forEach(([lx, ly], other) => {
      if (other !== k) turnLamp(other, 0.9 + Math.hypot(lx - kx, ly - ky) / 90);
    });
  };

  const brush = (x: number, y: number): void => {
    // pale and pearly, its tint sliding through the moment's colours as the stroke goes on
    const colour = mix(
      schemeColour((travelled * 0.004 + strokes * 0.31) % 1, world.clock),
      WHITE,
      0.72,
    );
    pour(x, y, BRUSH, colour, 0.26);
    pour(x, y, BRUSH * 0.45, WHITE, 0.12);
  };

  const reset = (): void => {
    field.globalCompositeOperation = 'source-over';
    field.fillStyle = '#000';
    field.fillRect(0, 0, fieldCanvas.width, fieldCanvas.height);
    // already alight when you arrive
    lampsNow.forEach((lamp, k) => {
      lamp.from = LAMPS[k]?.[5] ?? 0;
      lamp.to = lamp.from;
      lamp.turn = 1;
      lamp.wait = -1;
    });
    strokes = 0;
    drawn = false;
    pointer = null;
    travelled = 0;
  };

  return {
    name: t('The Forest'),
    jp: '呼応する木々',
    short: 'FOREST',
    enter: reset,
    update: (dt, demo) => {
      // everything fades a little, and the lamps pour a little back: so the light is always
      // moving, and what you drew sinks slowly into the colours of the wood
      field.globalCompositeOperation = 'source-over';
      field.fillStyle = `rgba(0,0,0,${String(Math.min(0.2, dt * 0.5))})`;
      field.fillRect(0, 0, fieldCanvas.width, fieldCanvas.height);
      lampsNow.forEach((lamp, k) => {
        if (lamp.wait >= 0) {
          lamp.wait -= dt;
          if (lamp.wait < 0) {
            lamp.turn = 0;
            // never the colour of the tree beside it
            lamp.to = (lamp.from + 1 + (k % 2)) % GELS.length;
            if (!demo) eggTone(2 + ((k * 3) % 7), 0, 0.16);
          }
        } else if (lamp.turn < 1) {
          lamp.turn = Math.min(1, lamp.turn + dt / TURN);
          if (lamp.turn >= 1) lamp.from = lamp.to;
        }
      });
      // left alone, the trees still change now and then, one setting off the rest
      if (
        demo &&
        !world.reduceMotion &&
        Math.floor(world.clock / 14) !== Math.floor((world.clock - dt) / 14)
      )
        wake(LAMPS[Math.floor(world.clock / 14) % LAMPS.length]?.[0] ?? 60, 150);
      if (demo && !world.reduceMotion) {
        // left alone, a light wanders through the trees by itself
        wander += dt;
        travelled += dt * 40;
        brush(
          160 + Math.sin(wander * 0.31) * 130 + Math.sin(wander * 0.83) * 20,
          190 + Math.sin(wander * 0.23 + 1) * 150,
        );
      }
    },
    back: () => {
      ctx.drawImage(bgCanvas, 0, 0);
      // the light, falling on the painting itself
      lit.globalCompositeOperation = 'source-over';
      beams.globalCompositeOperation = 'source-over';
      beams.fillStyle = '#000';
      beams.fillRect(0, 0, beamCanvas.width, beamCanvas.height);
      beams.globalCompositeOperation = 'lighter';
      lamps(0.86);
      lit.drawImage(beamCanvas, 0, 0, WORLD_W, WORLD_H);
      lit.globalCompositeOperation = 'lighter';
      lit.drawImage(fieldCanvas, 0, 0, WORLD_W, WORLD_H);
      lit.globalCompositeOperation = 'multiply';
      lit.drawImage(takeCanvas, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = world.reduceMotion ? 0.9 : 0.78 + 0.16 * breathe(world.clock);
      ctx.drawImage(litCanvas, 0, 0);
      // and once more, fainter: bark near a lamp burns brighter than a single wash can show
      ctx.globalAlpha *= 0.55;
      ctx.drawImage(litCanvas, 0, 0);
      ctx.restore();
    },
    light: () => {
      // and a little of it hanging in the wet air
      const g = world.glow;
      g.save();
      g.imageSmoothingEnabled = true;
      g.globalAlpha = 0.32;
      g.drawImage(litCanvas, 0, 0, WORLD_W / world.glowDiv, WORLD_H / world.glowDiv);
      g.globalAlpha = 0.08;
      g.drawImage(fieldCanvas, 0, 0, WORLD_W / world.glowDiv, WORLD_H / world.glowDiv);
      g.restore();
    },
    front: () => {
      // the lamps themselves: small bright fittings in the leaves at the foot of each tree
      LAMPS.forEach(([x, y], k) => {
        ctx.fillStyle = rgba(mix(gelOf(k), WHITE, 0.55), 0.95);
        ctx.fillRect(Math.round(x) - 1, Math.round(y), 2, 1);
        ctx.fillStyle = 'rgba(4,4,10,0.9)';
        ctx.fillRect(Math.round(x) - 2, Math.round(y) + 1, 4, 2);
      });
    },
    down: (x, y) => {
      drawn = true;
      strokes++;
      pointer = { x, y };
      brush(x, y);
      wake(x, y);
    },
    move: (x, y) => {
      if (!pointer) return;
      const far = Math.hypot(x - pointer.x, y - pointer.y);
      // fill in between, so a quick stroke leaves no gaps
      const steps = Math.max(1, Math.ceil(far / (BRUSH * 0.4)));
      for (let s = 1; s <= steps; s++) {
        travelled += far / steps;
        brush(pointer.x + ((x - pointer.x) * s) / steps, pointer.y + ((y - pointer.y) * s) / steps);
      }
      pointer = { x, y };
      if (far > 2 && world.clock - lastTone > 0.6) {
        lastTone = world.clock;
        eggTone(Math.round((1 - y / WORLD_H) * 9), 0, 0.2);
      }
    },
    up: () => {
      pointer = null;
    },
    progress: () => strokes / STROKES,
    points: () => Math.min(strokes, STROKES) * 150,
    hint: () => t('Tap a tree to change its colour. Drag to draw light.'),
    tally: () => `STROKES ${String(Math.min(strokes, STROKES))}/${String(STROKES)}`,
    idle: () => !drawn,
  };
}
