// The small things that make the garden feel alive under your hand, in every scene: a soft
// light that follows your finger a moment behind it, rings that open where you touch, sparks
// that lift off a stroke and drift up into the rain, and slow motes of light hanging in the
// air that shy away from your finger and wander back.
import { clamp } from '../engine/draw';
import { WORLD_H, WORLD_W, mix, rgba, schemeColour, seeded } from './world';
import type { RGB, World } from './world';

interface Ring {
  x: number;
  y: number;
  age: number;
}

/** Where a touch has stained the sky: it hangs there a long while, drifting, then lets go. */
interface Aurora {
  x: number;
  y: number;
  age: number;
  u: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  u: number;
}

interface Mote {
  x: number;
  y: number;
  /** where it would be with nobody near */
  homeX: number;
  homeY: number;
  phase: number;
  pace: number;
  u: number;
}

export interface Touch {
  down: (x: number, y: number) => void;
  move: (x: number, y: number) => void;
  up: () => void;
  update: (dt: number) => void;
  /** on the light buffer */
  light: () => void;
  /** on the picture, in front of the scene */
  front: () => void;
  /** the newest touch for the shading to ripple from: x, y in 0..1 and its age in seconds */
  ripple: () => { x: number; y: number; age: number } | null;
  /** 0..1: how far the light has swelled under a held finger */
  press: () => number;
}

const RING_LIFE = 1.6;
const AURORA_LIFE = 26;
const WHITE: RGB = [255, 255, 255];

export function touchLayer(world: World): Touch {
  const { ctx } = world;
  const random = seeded(4242);
  const rings: Ring[] = [];
  const sparks: Spark[] = [];
  const auroras: Aurora[] = [];
  const motes: Mote[] = [];
  for (let i = 0; i < (world.reduceMotion ? 6 : 18); i++) {
    const x = random() * WORLD_W;
    const y = 60 + random() * (WORLD_H - 120);
    motes.push({
      x,
      y,
      homeX: x,
      homeY: y,
      phase: random() * 40,
      pace: 0.5 + random(),
      u: random(),
    });
  }
  /** the finger, and the light that trails it */
  const finger = { x: 0, y: 0, held: false };
  const lamp = { x: 0, y: 0, glow: 0 };
  let sinceSpark = 0;
  /** holding swells the light, slowly; letting go lets it sink away, slower still */
  let press = 0;
  let last: Ring | null = null;

  const colourAt = (u: number): RGB => mix(schemeColour(u, world.clock), WHITE, 0.45);

  return {
    down: (x, y) => {
      finger.x = x;
      finger.y = y;
      finger.held = true;
      if (lamp.glow < 0.05) {
        lamp.x = x;
        lamp.y = y;
      }
      last = { x, y, age: 0 };
      rings.push(last);
      // and the sky above takes a little of the colour, for a long while
      if (auroras.length >= 5) auroras.shift();
      auroras.push({ x, y: 30 + random() * 90, age: 0, u: random() });
      if (rings.length > 6) rings.shift();
    },
    move: (x, y) => {
      const travelled = Math.hypot(x - finger.x, y - finger.y);
      finger.x = x;
      finger.y = y;
      sinceSpark += travelled;
      // a stroke sheds a spark every so often, and they float up
      while (sinceSpark > 9 && !world.reduceMotion) {
        sinceSpark -= 9;
        if (sparks.length >= 40) sparks.shift();
        sparks.push({
          x: x + (random() - 0.5) * 8,
          y: y + (random() - 0.5) * 8,
          vx: (random() - 0.5) * 10,
          vy: -6 - random() * 12,
          age: 0,
          life: 1.2 + random() * 1.4,
          u: random(),
        });
      }
    },
    up: () => {
      finger.held = false;
    },
    update: (dt) => {
      // the lamp eases after the finger: quick when far, settling softly when close
      const pull = 1 - Math.exp(-dt * 9);
      lamp.x += (finger.x - lamp.x) * pull;
      lamp.y += (finger.y - lamp.y) * pull;
      const want = finger.held ? 1 : 0;
      lamp.glow += (want - lamp.glow) * (1 - Math.exp(-dt * (finger.held ? 7 : 1.6)));
      press += (want - press) * (1 - Math.exp(-dt * (finger.held ? 1.1 : 0.7)));
      for (const ring of rings) ring.age += dt;
      for (const aurora of auroras) {
        aurora.age += dt;
        aurora.x += Math.sin(world.clock * 0.1 + aurora.u * 9) * 3 * dt;
      }
      while (auroras.length > 0 && (auroras[0]?.age ?? 0) > AURORA_LIFE) auroras.shift();
      while (rings.length > 0 && (rings[0]?.age ?? 0) > RING_LIFE) rings.shift();
      for (const spark of sparks) {
        spark.age += dt;
        spark.vx += Math.sin(world.clock * 2 + spark.u * 20) * 6 * dt;
        spark.vy -= 3 * dt;
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
      }
      while (sparks.length > 0 && (sparks[0]?.age ?? 0) > (sparks[0]?.life ?? 0)) sparks.shift();
      for (const mote of motes) {
        // a slow wander around home
        const t = world.clock * 0.13 * mote.pace + mote.phase;
        let tx = mote.homeX + Math.sin(t) * 22 + Math.sin(t * 2.3) * 7;
        let ty = mote.homeY + Math.cos(t * 0.8) * 14 + Math.sin(t * 1.7) * 5;
        // and away from the finger, like a moth that's been noticed
        if (lamp.glow > 0.05) {
          const dx = tx - lamp.x;
          const dy = ty - lamp.y;
          const d = Math.hypot(dx, dy) || 1;
          const shy = clamp(1 - d / 70, 0, 1) * lamp.glow * 26;
          tx += (dx / d) * shy;
          ty += (dy / d) * shy;
        }
        const ease = 1 - Math.exp(-dt * 2.2);
        mote.x += (tx - mote.x) * ease;
        mote.y += (ty - mote.y) * ease;
      }
    },
    light: () => {
      for (const aurora of auroras) {
        const t = aurora.age / AURORA_LIFE;
        const shown = Math.min(1, aurora.age / 3) * (1 - t) * (1 - t);
        const wave = 1 + 0.15 * Math.sin(world.clock * 0.5 + aurora.u * 20);
        world.blob(
          aurora.x,
          aurora.y,
          130 * wave,
          schemeColour(aurora.u, world.clock),
          0.2 * shown,
          0.45,
        );
      }
      if (lamp.glow > 0.01) {
        const c = colourAt(0.5);
        const pulse = 1 + 0.06 * Math.sin(world.clock * 3.1);
        world.blob(lamp.x, lamp.y, 34 * pulse, c, 0.2 * lamp.glow);
        world.blob(lamp.x, lamp.y, 12 * pulse, WHITE, 0.16 * lamp.glow);
      }
      if (press > 0.02) {
        // the swell: a wide, soft light gathering around the finger for as long as it rests
        const c = colourAt(0.35);
        world.blob(lamp.x, lamp.y, 80 + 120 * press, c, 0.2 * press);
        world.blob(lamp.x, lamp.y, 40 + 50 * press, mix(c, WHITE, 0.5), 0.14 * press);
      }
      for (const ring of rings) {
        // opens fast and slows, like a drop in still water
        const t = ring.age / RING_LIFE;
        const r = 6 + 44 * (1 - Math.pow(1 - t, 3));
        world.blob(ring.x, ring.y, r, colourAt(0.2), 0.16 * (1 - t) * (1 - t));
      }
      for (const mote of motes) {
        const twinkle = 0.5 + 0.5 * Math.sin(world.clock * 1.3 * mote.pace + mote.phase * 3);
        world.blob(mote.x, mote.y, 4, colourAt(mote.u), 0.05 + 0.1 * twinkle);
      }
      for (const spark of sparks) {
        const fade = 1 - spark.age / spark.life;
        world.blob(spark.x, spark.y, 5, colourAt(spark.u), 0.35 * fade);
      }
    },
    front: () => {
      for (const ring of rings) {
        const t = ring.age / RING_LIFE;
        const eased = 1 - Math.pow(1 - t, 3);
        ctx.strokeStyle = rgba(colourAt(0.2), 0.5 * (1 - t) * (1 - t));
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, 3 + 30 * eased, 0, Math.PI * 2);
        ctx.stroke();
        if (t > 0.12) {
          const inner = (t - 0.12) / 0.88;
          ctx.strokeStyle = rgba(colourAt(0.8), 0.3 * (1 - inner) * (1 - inner));
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, 2 + 18 * (1 - Math.pow(1 - inner, 3)), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      for (const mote of motes) {
        const twinkle = 0.5 + 0.5 * Math.sin(world.clock * 1.3 * mote.pace + mote.phase * 3);
        ctx.fillStyle = rgba(colourAt(mote.u), 0.35 + 0.5 * twinkle);
        ctx.fillRect(Math.round(mote.x), Math.round(mote.y), 1, 1);
      }
      for (const spark of sparks) {
        const fade = 1 - spark.age / spark.life;
        ctx.fillStyle = rgba(colourAt(spark.u), 0.9 * fade);
        ctx.fillRect(Math.round(spark.x), Math.round(spark.y), 1, 1);
      }
    },
    ripple: () =>
      last && last.age < RING_LIFE
        ? { x: last.x / WORLD_W, y: last.y / WORLD_H, age: last.age }
        : null,
    press: () => press,
  };
}
