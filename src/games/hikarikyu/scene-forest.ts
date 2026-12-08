// Scene 2, the forest: old trees lit from below, the way the real ones are. Nothing is pasted on
// top of the painting: there is a soft field of coloured light, and it falls on the painted bark,
// leaves and roots themselves, brighter where they are pale and not at all where they are black.
// A few lamps keep the wood glowing in the colours of the moment. Draw a finger through it and
// a pale, pearly light follows, shifting as it goes, then settles slowly back into the wood.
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

/** The light is kept small and drawn back smooth, so it has no edges anywhere. */
const FIELD_DIV = 4;
/** Strokes that count as having explored the wood. */
const STROKES = 6;
/** How far the light reaches from your finger, world px. */
const BRUSH = 38;
const WHITE: RGB = [255, 250, 244];
/** Moonlight through wet leaves: every colour in the wood is thinned with this, so none shouts. */
const MOON: RGB = [196, 206, 224];
/** How much of the moment's colour is left in the lamps (the rest is moonlight). */
const TINT = 0.45;

/** The lamps in the wood: where, how far they reach, and which of the moment's colours. */
const LAMPS: readonly (readonly [number, number, number, number])[] = [
  [56, 250, 150, 0.1],
  [268, 240, 155, 0.9],
  [150, 150, 140, 0.5],
  [40, 60, 130, 0.75],
  [250, 50, 135, 0.3],
  [170, 350, 120, 0.6],
];

export function forest(world: World): Scene {
  const { ctx } = world;
  const [bgCanvas, bg] = canvasOf(WORLD_W, WORLD_H);
  /** how much light each pixel of the painting takes: its own paleness, more on the trees */
  const [takeCanvas, take] = canvasOf(WORLD_W, WORLD_H);
  const [fieldCanvas, field] = canvasOf(WORLD_W / FIELD_DIV, WORLD_H / FIELD_DIV);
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
  paintOver(bg, BG_FOREST, measure);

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

  /** The lamps top the wood up a little every frame, each breathing out of step. */
  const lamps = (strength: number): void => {
    // a little of the moment's colour everywhere, so no corner of the wood goes black
    field.fillStyle = rgba(mix(schemeColour(0.5, world.clock), MOON, 0.7), strength * 0.2);
    field.fillRect(0, 0, fieldCanvas.width, fieldCanvas.height);
    LAMPS.forEach(([x, y, r, u], k) => {
      const t = world.reduceMotion ? 0 : world.clock;
      const swell = 0.8 + 0.2 * Math.sin(t * 0.35 + k * 1.7);
      const sway = Math.sin(t * 0.13 + k * 2.3) * 14;
      const colour = mix(
        schemeColour((u + Math.sin(t * 0.05 + k) * 0.12 + 1) % 1, world.clock),
        MOON,
        1 - TINT,
      );
      // a held finger swells every lamp in the wood, and letting go lets them sink back
      pour(
        x + sway,
        y + Math.cos(t * 0.11 + k) * 10,
        r * swell * (1 + 0.25 * world.press),
        colour,
        strength * (0.8 + 0.9 * world.press),
      );
    });
  };

  const brush = (x: number, y: number): void => {
    // pale and pearly, its tint sliding through the moment's colours as the stroke goes on
    const colour = mix(
      schemeColour((travelled * 0.004 + strokes * 0.31) % 1, world.clock),
      WHITE,
      0.68,
    );
    pour(x, y, BRUSH, colour, 0.34);
    pour(x, y, BRUSH * 0.45, WHITE, 0.16);
  };

  const reset = (): void => {
    field.globalCompositeOperation = 'source-over';
    field.fillStyle = '#000';
    field.fillRect(0, 0, fieldCanvas.width, fieldCanvas.height);
    // already alight when you arrive
    for (let i = 0; i < 40; i++) lamps(0.08);
    strokes = 0;
    drawn = false;
    pointer = null;
    travelled = 0;
  };

  return {
    name: 'The Forest',
    jp: '呼応する木々',
    short: 'FOREST',
    enter: reset,
    update: (dt, demo) => {
      // everything fades a little, and the lamps pour a little back: so the light is always
      // moving, and what you drew sinks slowly into the colours of the wood
      field.globalCompositeOperation = 'source-over';
      field.fillStyle = `rgba(0,0,0,${String(Math.min(0.2, dt * 0.5))})`;
      field.fillRect(0, 0, fieldCanvas.width, fieldCanvas.height);
      lamps(Math.min(0.2, dt * 1.5));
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
      lit.drawImage(fieldCanvas, 0, 0, WORLD_W, WORLD_H);
      lit.globalCompositeOperation = 'multiply';
      lit.drawImage(takeCanvas, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = world.reduceMotion ? 0.72 : 0.6 + 0.16 * breathe(world.clock);
      ctx.drawImage(litCanvas, 0, 0);
      ctx.restore();
    },
    light: () => {
      // and a little of it hanging in the wet air
      const g = world.glow;
      g.save();
      g.imageSmoothingEnabled = true;
      g.globalAlpha = 0.2;
      g.drawImage(litCanvas, 0, 0, WORLD_W / world.glowDiv, WORLD_H / world.glowDiv);
      g.globalAlpha = 0.08;
      g.drawImage(fieldCanvas, 0, 0, WORLD_W / world.glowDiv, WORLD_H / world.glowDiv);
      g.restore();
    },
    front: () => undefined,
    down: (x, y) => {
      drawn = true;
      strokes++;
      pointer = { x, y };
      brush(x, y);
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
    hint: () => 'DRAW LIGHT THROUGH THE TREES',
    tally: () => `STROKES ${String(Math.min(strokes, STROKES))}/${String(STROKES)}`,
    idle: () => !drawn,
  };
}
