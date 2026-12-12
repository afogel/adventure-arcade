// Scene 1, the egg field: tall eggs of light crowding a lawn. Push one and it rocks, takes a new
// colour and sings, and the colour washes out across the whole field, egg after egg.
import { clamp, img } from '../engine/draw';
import { BG_EGGS, COUPLE_HUG, COUPLE_HUG_CELL, EGGS, EGG_CELL } from './assets.js';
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
import { t } from './i18n';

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
/** The pale colours of the sheen that passes over a touched egg, and back to the first. */
const PEARL: readonly Colour[] = [
  [255, 214, 240],
  [206, 236, 255],
  [214, 255, 226],
  [255, 244, 210],
  [232, 214, 255],
  [255, 214, 240],
];

const LAYOUT: readonly (readonly [number, number, number])[] = [
  [14, 230, 44],
  [50, 224, 78],
  [92, 236, 40],
  [128, 228, 66],
  [172, 226, 90],
  [214, 238, 36],
  [244, 228, 70],
  [290, 232, 52],
  [30, 300, 120],
  [88, 310, 60],
  [132, 296, 96],
  [186, 312, 48],
  [226, 298, 128],
  [286, 308, 74],
  [62, 348, 34],
  [204, 356, 38],
  [10, 408, 170],
  [84, 424, 96],
  [150, 410, 150],
  [226, 428, 84],
  [296, 414, 176],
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
  /** 0..1: an iridescent sheen passing over it, fading slowly */
  sheen: number;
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
  /** a wave of shimmer only: the colours stay as they are */
  sheen: boolean;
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
  // a darker night than the painting: the eggs are the only bright things in it
  paintOver(bg, BG_EGGS, () => {
    bg.fillStyle = 'rgba(5,4,18,0.82)';
    bg.fillRect(0, 0, WORLD_W, WORLD_H);
  });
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
  /** how many times an egg has been pushed */
  let pushes = 0;
  /** when the two of them next lean out from behind an egg, and when they last did */
  let peekAt = 0;
  let peekFrom = -100;
  const PEEK = 10;
  const hugArt = img(COUPLE_HUG);

  /**
   * The two of them leaning out from behind egg `egg`, arms around each other, to say hello.
   * Drawn before that egg, so it hides whatever of them hasn't come out yet.
   */
  const drawPeek = (egg: Egg): void => {
    const t = world.clock - peekFrom;
    if (t < 0 || t > PEEK) return;
    // out with a little overshoot, back in more simply
    // up slowly, settling as they arrive, and down again as gently
    const into = clamp(t / 2, 0, 1);
    const away = clamp((PEEK - t) / 1.8, 0, 1);
    const shown = Math.min(1 - Math.pow(1 - into, 3), away * away * (3 - 2 * away));
    if (hugArt.complete && hugArt.naturalWidth > 0) {
      // the painted hug: she waves first, then they smile and laugh by turns
      const [w = 1, h = 1] = COUPLE_HUG_CELL;
      const frame = t < 4 ? 2 : Math.floor((t - 4) / 2.6) % 2;
      const bob = world.reduceMotion ? 0 : Math.round(Math.sin(world.clock * 1.6));
      ctx.drawImage(
        hugArt,
        frame * w,
        0,
        w,
        h,
        Math.round(egg.x - w / 2) + bob,
        // up from behind the top of the egg, which hides the rest of them
        Math.round(egg.y - egg.h + 16 - (h + 6) * shown),
        w,
        h,
      );
      return;
    }
    const x = Math.round(egg.x - egg.w * 0.5 + 30 - 46 * shown);
    const y = Math.round(egg.y - egg.h * 0.62);
    // they sway together, the way people do when they hug standing up
    const sway = world.reduceMotion ? 0 : Math.round(Math.sin(world.clock * 1.6));
    const blink = Math.sin(world.clock * 0.9) > 0.985;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(2, 2);
    // him: taller, behind
    ctx.fillStyle = '#2b2748';
    ctx.fillRect(2 + sway, 9, 11, 40);
    ctx.fillStyle = '#f0c8a8';
    ctx.fillRect(4 + sway, 0, 7, 8);
    ctx.fillStyle = '#17131f';
    ctx.fillRect(4 + sway, -1, 7, 3);
    ctx.fillRect(10 + sway, 0, 1, 4);
    // her: leaning into him, head on his shoulder
    ctx.fillStyle = '#5a3a78';
    ctx.fillRect(-7 + sway, 13, 11, 36);
    ctx.fillStyle = '#f4d2b6';
    ctx.fillRect(-4 + sway, 4, 7, 8);
    ctx.fillStyle = '#3a1f1a';
    ctx.fillRect(-5 + sway, 3, 8, 3);
    ctx.fillRect(-5 + sway, 5, 2, 10);
    ctx.fillStyle = '#e8a0c0';
    ctx.fillRect(-5 + sway, 12, 8, 2);
    // faces: eyes that blink now and then, and two small smiles
    ctx.fillStyle = '#2a1a22';
    if (!blink) {
      ctx.fillRect(5 + sway, 4, 1, 1);
      ctx.fillRect(8 + sway, 4, 1, 1);
      ctx.fillRect(-3 + sway, 8, 1, 1);
      ctx.fillRect(0 + sway, 8, 1, 1);
    }
    ctx.fillStyle = '#c4705e';
    ctx.fillRect(6 + sway, 6, 2, 1);
    ctx.fillRect(-2 + sway, 10, 2, 1);
    // his arm around her, hers around him
    ctx.fillStyle = '#34305a';
    ctx.fillRect(-6 + sway, 16, 10, 3);
    ctx.fillStyle = '#6b468c';
    ctx.fillRect(2 + sway, 21, 9, 3);
    ctx.fillStyle = '#f4d2b6';
    ctx.fillRect(11 + sway, 21, 2, 3);
    // her free hand waves
    const wave = Math.floor(world.clock * 5) % 2;
    ctx.fillStyle = '#5a3a78';
    ctx.fillRect(-9 + sway, 12 - wave, 2, 6);
    ctx.fillStyle = '#f4d2b6';
    ctx.fillRect(-10 + sway + wave, 9 - wave, 3, 3);
    ctx.restore();
  };

  /** What they call out, in a bubble over everything, with a heart that drifts up now and then. */
  const drawPeekWords = (egg: Egg): void => {
    const t = world.clock - peekFrom;
    if (t < 1.8 || t > PEEK - 1.4) return;
    const fade = clamp(Math.min((t - 1.8) / 1.4, (PEEK - 1.4 - t) / 1.4), 0, 1);
    const alpha = fade * fade * (3 - 2 * fade) * 0.9;
    const wide = 142;
    const x = Math.round(clamp(egg.x - wide / 2 - 24, 4, WORLD_W - wide - 4));
    const y = Math.round(egg.y - egg.h - 106 - Math.sin(world.clock * 0.7) * 1.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fbeef8';
    ctx.fillRect(x + 3, y, wide - 6, 18);
    ctx.fillRect(x + 1, y + 1, wide - 2, 16);
    ctx.fillRect(x, y + 3, wide, 12);
    ctx.fillRect(x + wide / 2 + 20, y + 18, 6, 3);
    ctx.fillRect(x + wide / 2 + 22, y + 21, 3, 2);
    ctx.font = '6px "Press Start 2P",monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#5a2a6a';
    ctx.fillText('WE WISH YOU WERE HERE', x + wide / 2, y + 6);
    const rise = (t * 0.5) % 1;
    ctx.globalAlpha = alpha * (1 - rise);
    ctx.fillStyle = '#ff7ab8';
    const hx = x + wide - 10 + Math.round(Math.sin(t * 3) * 2);
    const hy = y - 6 - Math.round(rise * 16);
    ctx.fillRect(hx, hy, 2, 2);
    ctx.fillRect(hx + 3, hy, 2, 2);
    ctx.fillRect(hx, hy + 1, 5, 2);
    ctx.fillRect(hx + 1, hy + 3, 3, 1);
    ctx.fillRect(hx + 2, hy + 4, 1, 1);
    ctx.restore();
  };

  /** The egg they hide behind: the big one in the middle of the field. */
  const hideout = (): Egg | undefined =>
    eggs.find((egg) => egg.h === 128) ?? eggs[Math.floor(eggs.length / 2)];
  /** the egg a trailing finger last brushed, and where the finger was then */
  let brushed: number | null = null;
  let brushedX = 0;

  const shadeOf = (index: number): Colour => {
    const shades = FAMILIES[index % FAMILIES.length] ?? [];
    // most of the field is one colour, as the real one is; the rest take its neighbours
    const pick = Math.random() < 0.7 ? 0 : Math.floor(Math.random() * shades.length);
    return shades[pick] ?? [255, 255, 255];
  };

  const reset = (): void => {
    eggs = [...LAYOUT]
      .sort((a, b) => a[1] - b[1])
      .map(([x, y, h], i) => {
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
          sheen: 0,
          drift: 2 + ((i * 1.7) % 6),
          tone: Math.round((x / WORLD_W) * 8) + (y < 260 ? 1 : 0),
          kind: (i * 7 + 1) % 4,
        };
      });
    arrivals = [];
    peekAt = world.clock + 7;
    peekFrom = -100;
    waves = 0;
    family = 0;
    pushed = false;
    demoTimer = 2;
  };

  const push = (index: number, fromX: number, loud: number): void => {
    const egg = eggs[index];
    if (!egg) return;
    // the first touches send a shimmer through the field; only every third changes its colour
    pushes++;
    const sheen = pushes % 3 !== 0;
    if (!sheen) family = (family + 1) % FAMILIES.length;
    waveId++;
    egg.spin += (egg.x >= fromX ? 1 : -1) * (sheen ? 0.7 : 1.2);
    // it gives under your hand, then springs back
    egg.give -= sheen ? 0.9 : 1.4;
    eggs.forEach((other, i) => {
      const d = dist(egg.x, egg.y, other.x, other.y);
      arrivals.push({
        at: world.clock + d / WAVE_SPEED,
        egg: i,
        family,
        from: egg.x,
        wave: waveId,
        sheen,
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
    name: t('The Egg Field'),
    jp: '呼応する卵',
    short: 'EGGS',
    enter: reset,
    update: (dt, demo) => {
      // every so often the two of them lean out from behind an egg to say hello
      if (world.clock >= peekAt) {
        peekFrom = world.clock;
        peekAt = world.clock + PEEK + 16 + Math.random() * 10;
      }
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
          egg.sheen = 1;
          if (a.sheen) {
            // just the shimmer, a nod and a quiet note
            egg.spin += (egg.x >= a.from ? 1 : -1) * 0.15;
            egg.give += 0.2;
            if (!demo) eggTone(egg.tone, 0, 0.14);
            continue;
          }
          egg.target = shadeOf(a.family);
          egg.drift = world.clock + 5 + Math.random() * 6;
          // the change passes through white, as the real ones do
          egg.flash = 0.7;
          egg.spin += (egg.x >= a.from ? 1 : -1) * 0.3;
          egg.give += 0.4;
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
        egg.flash = Math.max(0, egg.flash - dt * 0.5);
        egg.sheen = Math.max(0, egg.sheen - dt * 0.28);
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
        // each lights only the ground and air close to it: the night stays dark
        world.blob(egg.x, egg.y - egg.h * 0.5, egg.h * 0.8, c, 0.11 + egg.flash * 0.14);
        world.blob(egg.x, egg.y, egg.h * 1.05, c, 0.17, 0.3);
      }
    },
    front: () => {
      const hiding = hideout();
      for (const egg of eggs) {
        if (egg === hiding) drawPeek(egg);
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
          if (egg.sheen > 0.01) {
            // mother-of-pearl: soft bands of pale colour sliding across the shell
            const slide = ((world.clock * 0.22 + egg.x * 0.004) % 1) * cellW * 2;
            const pearl = tint.createLinearGradient(
              slide - cellW * 1.5,
              0,
              slide + cellW * 0.5,
              cellH * 0.8,
            );
            const strength = 0.5 * egg.sheen * egg.sheen * (3 - 2 * egg.sheen);
            PEARL.forEach((shade, k) => {
              pearl.addColorStop(k / (PEARL.length - 1), rgba(shade, strength));
            });
            tint.fillStyle = pearl;
            tint.fillRect(0, 0, cellW, cellH);
          }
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
          if (egg.sheen > 0.15 && !world.reduceMotion) {
            // and a few glints that wink on and off around it
            for (let k = 0; k < 4; k++) {
              const wink = Math.sin(world.clock * (2.1 + k * 0.6) + egg.x + k * 1.9);
              if (wink < 0.55) continue;
              const gx = Math.round(x + Math.sin(k * 2.4 + egg.x) * egg.w * 0.42);
              const gy = Math.round(egg.y - egg.h * (0.25 + 0.16 * k));
              ctx.fillStyle = rgba([255, 255, 255], (wink - 0.55) * 2 * egg.sheen);
              ctx.fillRect(gx - 1, gy, 3, 1);
              ctx.fillRect(gx, gy - 1, 1, 3);
            }
          }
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
      if (hiding) drawPeekWords(hiding);
    },
    down: (x, y) => {
      const index = eggAt(x, y);
      if (index === null) return;
      pushed = true;
      brushed = index;
      brushedX = x;
      push(index, x, 1);
    },
    move: (x, y) => {
      // a hand trailed through the field: each egg it brushes rocks, hums, and settles
      const index = eggAt(x, y);
      if (index === null || index === brushed) return;
      const egg = eggs[index];
      if (!egg) return;
      egg.spin += (x < brushedX ? -1 : 1) * 0.35;
      egg.give -= 0.3;
      egg.flash = Math.max(egg.flash, 0.2);
      eggTone(egg.tone, 0, 0.18);
      brushed = index;
      brushedX = x;
    },
    up: () => {
      brushed = null;
    },
    progress: () => waves / WAVES,
    points: () => Math.min(waves, WAVES) * 200 + clamp(waves - WAVES, 0, 10) * 20,
    hint: () => t('Tap an egg to push it. Its light spreads.'),
    tally: () => `WAVES ${String(waves)}/${String(WAVES)}`,
    idle: () => !pushed,
  };
}
