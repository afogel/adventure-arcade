// Crisp 16-bit SNES pixel-art renderer for Kirieizan (480x270 offscreen -> 960x540 display).

import { clamp, img } from '../engine/draw';
import {
  BG_0,
  BG_1,
  BG_2,
  BG_3,
  BG_4,
  BG_5,
  BG_6,
  DEER,
  DEER_CELL,
  HIKERS,
  HIKERS_CELL,
  PROPS,
  PROPS_CELL,
} from './assets.js';
import {
  CHAPTERS,
  CHAPTER_COUNT,
  CHAPTER_W,
  GROUND_Y,
  HOTSPOTS,
  SCALE,
  WORLD_H,
  WORLD_W,
  seeded,
} from './config';
import { drawFogField } from './fog';
import type { CoinDenom, GameState } from './state';

const BG_SRCS: readonly string[] = [BG_0, BG_1, BG_2, BG_3, BG_4, BG_5, BG_6];

interface MistSpeck {
  readonly x: number;
  readonly y: number;
  readonly speed: number;
  readonly phase: number;
}

const MIST_SPECKS: readonly MistSpeck[] = (() => {
  const r = seeded(31337);
  return Array.from({ length: 28 }, () => ({
    x: r() * WORLD_W,
    y: r() * WORLD_H,
    speed: 14 + r() * 14,
    phase: r() * 40,
  }));
})();

export interface Renderer {
  readonly worldCanvas: HTMLCanvasElement;
  readonly draw: (state: GameState, reduceMotion: boolean) => void;
  readonly capturePolaroid: () => string;
}

function ready(im: HTMLImageElement): boolean {
  return im.complete && im.naturalWidth > 0;
}

function drawCoinPixel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  denom: CoinDenom,
  shine = false,
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  let fill = '#d8e0e6';
  let rim = '#4c5660';
  if (denom === 5) {
    fill = '#e6b84c';
    rim = '#6a4b14';
  } else if (denom === 10) {
    fill = '#c67448';
    rim = '#582e18';
  } else if (denom === 50 || denom === 100) {
    fill = '#e2e8ee';
    rim = '#454e58';
  }
  ctx.fillStyle = rim;
  ctx.fillRect(ix - 2, iy - 1, 4, 3);
  ctx.fillStyle = fill;
  ctx.fillRect(ix - 1, iy - 1, 2, 2);
  if (denom === 5 || denom === 50) {
    // Signature hole in 5-yen and 50-yen coins
    ctx.fillStyle = '#332818';
    ctx.fillRect(ix, iy - 1, 1, 1);
  }
  if (shine) {
    ctx.fillStyle = '#fff9d6';
    ctx.fillRect(ix - 1, iy - 2, 1, 1);
  }
}

export function createRenderer(screenCanvas: HTMLCanvasElement): Renderer {
  const screen = screenCanvas.getContext('2d');
  if (!screen) throw new Error('2D context unavailable');
  screen.imageSmoothingEnabled = false;

  const worldCanvas = document.createElement('canvas');
  worldCanvas.width = WORLD_W;
  worldCanvas.height = WORLD_H;
  const ctx = worldCanvas.getContext('2d');
  if (!ctx) throw new Error('Offscreen 2D context unavailable');
  ctx.imageSmoothingEnabled = false;

  const bgs = BG_SRCS.map((src) => img(src));
  const hikersImg = img(HIKERS);
  const deerImg = img(DEER);
  const propsImg = img(PROPS);

  const [hw = 29, hh = 55] = HIKERS_CELL;
  const [dw = 47, dh = 46] = DEER_CELL;
  const [pw = 39, ph = 48] = PROPS_CELL;

  const drawSprite = (
    sheet: HTMLImageElement,
    cw: number,
    ch: number,
    col: number,
    row: number,
    footX: number,
    footY: number,
    flipX = false,
  ): void => {
    if (!ready(sheet)) return;
    ctx.save();
    ctx.translate(Math.round(footX), Math.round(footY));
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(sheet, col * cw, row * ch, cw, ch, Math.round(-cw / 2), -ch, cw, ch);
    ctx.restore();
  };

  const drawChapterEffects = (state: GameState, camX: number, reduceMotion: boolean): void => {
    const t = reduceMotion ? 0 : state.clock;

    // Ch 1: Ridge valley reveal + rain puddle ripples
    if (camX < CHAPTER_W) {
      if (state.ridgeRevealed) {
        ctx.save();
        ctx.fillStyle = 'rgba(130,152,166,0.34)';
        const rx = Math.round(HOTSPOTS.ridgeValley.x - camX);
        ctx.beginPath();
        ctx.moveTo(rx - 90, 128);
        ctx.lineTo(rx - 32, 86);
        ctx.lineTo(rx + 28, 106);
        ctx.lineTo(rx + 88, 78);
        ctx.lineTo(rx + 120, 128);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      for (const rip of state.puddleRipples) {
        const u = rip.age / 2.4;
        const a = Math.round((1 - u) * 75) / 100;
        ctx.strokeStyle = `rgba(224,242,255,${String(a)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(
          Math.round(rip.x - camX),
          Math.round(rip.y),
          2 + u * 22,
          1 + u * 6,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
    }

    // Ch 2: Stone Lantern warm firebox glow + Stele sakaki dew shimmer
    if (camX + WORLD_W > CHAPTER_W && camX < CHAPTER_W * 2) {
      if (state.lanternGlow > 0.02) {
        const lx = Math.round(HOTSPOTS.steleLantern.x - camX);
        const ly = HOTSPOTS.steleLantern.y;
        const flicker = reduceMotion ? 1 : 0.88 + 0.12 * Math.sin(t * 11) * Math.sin(t * 4.3);
        const g = state.lanternGlow * flicker;

        // Warm golden halo on stone lantern + stele
        const grad = ctx.createRadialGradient(lx, ly, 2, lx, ly, 58);
        grad.addColorStop(0, `rgba(255,216,120,${String(0.55 * g)})`);
        grad.addColorStop(0.45, `rgba(244,162,72,${String(0.24 * g)})`);
        grad.addColorStop(1, 'rgba(244,162,72,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(lx - 58, ly - 58, 116, 116);

        // Crisp glowing paper-window ember core
        ctx.fillStyle = `rgba(255,232,164,${String(clamp(0.9 * g, 0, 1))})`;
        ctx.fillRect(lx - 5, ly - 4, 10, 8);
        ctx.fillStyle = `rgba(255,248,214,${String(clamp(0.95 * g, 0, 1))})`;
        ctx.fillRect(lx - 3, ly - 2, 6, 4);
      }
      if (state.steleShimmer > 0) {
        const sx = Math.round(HOTSPOTS.steleSakaki.x - camX);
        const sy = HOTSPOTS.steleSakaki.y;
        const pulse = Math.sin((state.steleShimmer / 2.4) * Math.PI);
        ctx.fillStyle = `rgba(204,252,188,${String(Math.round(pulse * 85) / 100)})`;
        ctx.fillRect(sx - 24, sy - 4, 2, 2);
        ctx.fillRect(sx + 22, sy - 6, 2, 2);
      }
    }

    // Ch 3: Gorinto Grove mossy chimes aura
    if (camX + WORLD_W > CHAPTER_W * 2 && camX < CHAPTER_W * 3) {
      HOTSPOTS.gorintos.forEach((gPos, idx) => {
        if (state.gorintoLit[idx] !== true) return;
        const gx = Math.round(gPos.x - camX);
        const gy = gPos.y;
        const pulse = reduceMotion ? 0.8 : 0.72 + 0.28 * Math.sin(t * 2.2 + idx * 1.3);
        const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, 26);
        grad.addColorStop(0, `rgba(176,244,158,${String(0.32 * pulse)})`);
        grad.addColorStop(1, 'rgba(176,244,158,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(gx - 26, gy - 26, 52, 52);
      });
    }

    // Ch 4: Cedar Cathedral diagonal silver-gold light beams & floating needles
    if (camX + WORLD_W > CHAPTER_W * 3 && camX < CHAPTER_W * 4) {
      const ax = Math.round(HOTSPOTS.cathedralAisle.x - camX);
      const beamAlpha = clamp(0.08 + state.breath * 0.26, 0, 0.36);
      ctx.save();
      ctx.fillStyle = `rgba(242,246,232,${String(Math.round(beamAlpha * 100) / 100)})`;
      for (const offset of [-36, 0, 38]) {
        const sway = reduceMotion ? 0 : Math.sin(t * 0.4 + offset) * 4;
        ctx.beginPath();
        ctx.moveTo(ax + offset - 8, 0);
        ctx.lineTo(ax + offset + 12, 0);
        ctx.lineTo(ax + offset + 48 + sway, 232);
        ctx.lineTo(ax + offset + 8 + sway, 232);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      for (const needle of state.needles) {
        ctx.fillStyle = 'rgba(182,102,48,0.85)';
        ctx.fillRect(Math.round(needle.x - camX), Math.round(needle.y), 2, 1);
      }
    }

    // Ch 5: Enryaku-ji pagoda mist shroud / reveal + hanging eaves bell + soundwave rings
    if (camX + WORLD_W > CHAPTER_W * 4 && camX < CHAPTER_W * 5) {
      const px = Math.round(HOTSPOTS.enryakujiPagoda.x - camX);
      const py = HOTSPOTS.enryakujiPagoda.y;
      if (!state.pagodaRevealed) {
        const shroud = ctx.createRadialGradient(px, py, 10, px, py, 92);
        shroud.addColorStop(0, 'rgba(226,234,240,0.58)');
        shroud.addColorStop(1, 'rgba(226,234,240,0)');
        ctx.fillStyle = shroud;
        ctx.fillRect(px - 92, py - 92, 184, 184);
      } else {
        const glow = ctx.createRadialGradient(px, py, 8, px, py, 82);
        glow.addColorStop(0, 'rgba(255,196,154,0.2)');
        glow.addColorStop(1, 'rgba(255,196,154,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(px - 82, py - 82, 164, 164);
      }

      // Subtle amber resonance glint at the painted eaves bell when rung
      const bx = Math.round(HOTSPOTS.enryakujiBell.x - camX);
      const by = HOTSPOTS.enryakujiBell.y;
      if (state.bellSwing > 0.05) {
        const vib = reduceMotion ? 0 : Math.round(Math.sin(t * 28) * state.bellSwing * 2);
        ctx.fillStyle = `rgba(255,228,162,${String(Math.round(state.bellSwing * 65) / 100)})`;
        ctx.fillRect(bx + vib - 3, by - 4, 6, 8);
      }

      for (const wave of state.bellWaves) {
        const u = wave.age / 2.8;
        const a = Math.round((1 - u) * 75) / 100;
        ctx.strokeStyle = `rgba(255,224,164,${String(a)})`;
        ctx.lineWidth = u < 0.3 ? 2 : 1;
        ctx.beginPath();
        ctx.arc(Math.round(wave.x - camX), Math.round(wave.y), 6 + u * 155, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Ch 6: Praying Stone Monk coins + balanced 5-yen fingertip coin
    if (camX + WORLD_W > CHAPTER_W * 5 && camX < CHAPTER_W * 6) {
      for (const c of state.lapCoins) {
        drawCoinPixel(ctx, c.x - camX, c.y, c.denom);
      }
      for (const arc of state.coinArcs) {
        const cx = arc.x0 + (arc.x1 - arc.x0) * arc.t;
        const cy = arc.y0 + (arc.y1 - arc.y0) * arc.t - Math.sin(Math.PI * arc.t) * 26;
        drawCoinPixel(ctx, cx - camX, cy, arc.denom, true);
      }
      if (state.fingertipCoin) {
        const fx = HOTSPOTS.monkHands.x - camX;
        const fy = HOTSPOTS.monkHands.y - 3;
        const pulse = reduceMotion ? 0.8 : 0.65 + 0.35 * Math.sin(t * 3.2);
        const halo = ctx.createRadialGradient(fx, fy, 1, fx, fy, 18);
        halo.addColorStop(0, `rgba(255,226,120,${String(0.55 * pulse)})`);
        halo.addColorStop(1, 'rgba(255,226,120,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(Math.round(fx - 18), Math.round(fy - 18), 36, 36);
        drawCoinPixel(ctx, fx, fy, 5, true);
      }
    }

    // Ch 7: Cloud break valley uplift, six stupas shimmer, wild deer & foreground brush
    if (camX + WORLD_W > CHAPTER_W * 6) {
      if (state.cloudBreak) {
        const vx = Math.round(HOTSPOTS.terraceValley.x - camX);
        ctx.fillStyle = 'rgba(244,250,255,0.28)';
        for (let i = 0; i < 4; i++) {
          const lift = (t * 8 + i * 24) % 72;
          ctx.fillRect(vx - 30 + i * 18, Math.round(138 - lift), 22, 4);
        }
      }
      if (state.stupasBlessed || state.stupasGlow > 0) {
        const sx = Math.round(HOTSPOTS.terraceStupas.x - camX);
        const g = Math.max(0.35, state.stupasGlow / 2.8);
        const grad = ctx.createRadialGradient(sx, 146, 6, sx, 146, 76);
        grad.addColorStop(0, `rgba(255,232,162,${String(0.28 * g)})`);
        grad.addColorStop(1, 'rgba(255,232,162,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(sx - 76, 70, 152, 152);
      }
      if (state.deerPhase !== 'hidden') {
        const stepping = state.deerPhase === 'emerging' && !reduceMotion;
        const stepFrame = stepping ? Math.floor(state.deerStep) % 2 : 0;
        const doeX = state.deerX - camX;
        const fawnX = doeX + 27;
        // Ground shadows
        ctx.fillStyle = 'rgba(10,16,12,0.42)';
        ctx.fillRect(Math.round(doeX - 13), GROUND_Y - 14, 26, 3);
        ctx.fillRect(Math.round(fawnX - 10), GROUND_Y - 12, 20, 3);
        drawSprite(deerImg, dw, dh, stepFrame, 0, doeX, GROUND_Y - 12);
        drawSprite(deerImg, dw, dh, 2 + stepFrame, 0, fawnX, GROUND_Y - 10);
      }
      // Rust-red autumn brush layered gently in front so the deer step out from behind it
      if (ready(propsImg)) {
        const bx = Math.round(3286 - camX);
        ctx.drawImage(
          propsImg,
          pw * 3,
          0,
          pw,
          ph,
          bx - Math.round(pw / 2),
          GROUND_Y - ph + 4,
          pw,
          ph,
        );
      }
    }
  };

  const drawHikers = (state: GameState, camX: number, reduceMotion: boolean): void => {
    const sx = Math.round(state.hikerX - camX);
    const sy = GROUND_Y;
    const walking = Math.abs(state.hikerVx) > 2;
    const flip = state.facing < 0;

    // Ground contact shadows
    ctx.fillStyle = 'rgba(8,14,10,0.42)';
    ctx.fillRect(sx - 20, sy - 2, 18, 3);
    ctx.fillRect(sx + 1, sy - 2, 18, 3);

    if (state.kissTimer > 0) {
      // Soft rose-gold warmth around them while sharing a kiss in the mist
      const warm = ctx.createRadialGradient(sx, sy - 30, 3, sx, sy - 30, 36);
      warm.addColorStop(0, 'rgba(255,204,218,0.28)');
      warm.addColorStop(1, 'rgba(255,204,218,0)');
      ctx.fillStyle = warm;
      ctx.fillRect(sx - 36, sy - 66, 72, 72);
      drawSprite(hikersImg, hw, hh, 5, 0, sx - 7, sy, false);
      drawSprite(hikersImg, hw, hh, 0, 1, sx + 7, sy, true);
      return;
    }

    if (state.celebrateTimer > 0) {
      drawSprite(hikersImg, hw, hh, 4, 0, sx - 11, sy, false);
      drawSprite(hikersImg, hw, hh, 5, 1, sx + 12, sy, false);
      return;
    }

    if (state.photoPoseTimer > 0 || state.breath > 0.14) {
      drawSprite(hikersImg, hw, hh, 4, 0, sx - 11, sy, false);
      drawSprite(hikersImg, hw, hh, 4, 1, sx + 12, sy, false);
      return;
    }

    const arielCol = walking ? Math.floor(state.walkCycle) % 4 : 0;
    const arielleCol = walking ? Math.floor(state.walkCycle + 1.5) % 4 : 0;
    const trailingOffset = flip ? 11 : -11;
    const leadOffset = flip ? -8 : 8;

    // Arielle slightly behind/beside Ariel along the misty trail
    drawSprite(hikersImg, hw, hh, arielleCol, 1, sx + trailingOffset, sy - 1, flip);
    drawSprite(hikersImg, hw, hh, arielCol, 0, sx + leadOffset, sy, flip);

    // Subtle cold mountain breath puff while paused
    if (!walking && !reduceMotion) {
      const cycle = state.clock % 4.5;
      if (cycle < 1.1) {
        const u = cycle / 1.1;
        const px = sx + leadOffset + (flip ? -6 - u * 7 : 6 + u * 7);
        const py = sy - 41 - u * 6;
        ctx.fillStyle = `rgba(240,246,252,${String(Math.round((1 - u) * 45) / 100)})`;
        ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
      }
    }
  };

  return {
    worldCanvas,
    draw: (state, reduceMotion) => {
      const camX = state.camX;
      ctx.fillStyle = '#c8d6df';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // 1. Seamless horizontally-scrolled chapter paintings
      const firstCh = clamp(Math.floor(camX / CHAPTER_W), 0, CHAPTER_COUNT - 1);
      const lastCh = clamp(Math.ceil((camX + WORLD_W) / CHAPTER_W), 0, CHAPTER_COUNT - 1);
      for (let c = firstCh; c <= lastCh; c++) {
        const bg = bgs[c];
        const drawX = Math.round(c * CHAPTER_W - camX);
        if (bg && ready(bg)) {
          ctx.drawImage(bg, drawX, 0, WORLD_W, WORLD_H);
        }
      }

      // Soft mist veil across chapter boundaries for smooth continuity
      for (let c = firstCh + 1; c <= lastCh; c++) {
        const seamX = Math.round(c * CHAPTER_W - camX);
        const seamGrad = ctx.createLinearGradient(seamX - 44, 0, seamX + 44, 0);
        seamGrad.addColorStop(0, 'rgba(224,233,239,0)');
        seamGrad.addColorStop(0.5, 'rgba(224,233,239,0.62)');
        seamGrad.addColorStop(1, 'rgba(224,233,239,0)');
        ctx.fillStyle = seamGrad;
        ctx.fillRect(seamX - 44, 0, 88, WORLD_H);
      }

      // 2. Landmark effects & wildlife
      drawChapterEffects(state, camX, reduceMotion);

      // 3. Ariel & Arielle on the trail
      if (state.mode === 'hike') {
        drawHikers(state, camX, reduceMotion);
      }

      // 4. Floating shrine wisps
      for (const w of state.wisps) {
        const a = clamp(1 - w.age / w.life, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = w.color;
        ctx.fillRect(Math.round(w.x - camX), Math.round(w.y), 2, 2);
        ctx.restore();
      }

      // 5. Interactive mountain mist layer
      const chSpec = CHAPTERS[state.chapter] ?? CHAPTERS[0];
      const fogBase = chSpec ? chSpec.fogBase : 0.6;
      drawFogField(ctx, state.fog, camX, WORLD_W, fogBase, reduceMotion);

      // 6. Subtle drifting mountain drizzle motes
      const t = reduceMotion ? 0 : state.clock;
      ctx.fillStyle = 'rgba(235,244,250,0.32)';
      for (const m of MIST_SPECKS) {
        const mx = Math.round((((m.x - camX * 0.6 - t * 6) % WORLD_W) + WORLD_W) % WORLD_W);
        const my = Math.round((((m.y + t * m.speed) % WORLD_H) + WORLD_H) % WORLD_H);
        ctx.fillRect(mx, my, 1, 2);
      }

      // 7. Polaroid camera shutter flash
      if (state.flashTimer > 0) {
        const fa = clamp(state.flashTimer / 0.36, 0, 1);
        ctx.fillStyle = `rgba(255,252,240,${String(Math.round(fa * 85) / 100)})`;
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }

      // Present crisp 2x onto the 960x540 display canvas
      screen.imageSmoothingEnabled = false;
      screen.drawImage(worldCanvas, 0, 0, WORLD_W * SCALE, WORLD_H * SCALE);
    },
    capturePolaroid: () => {
      const mini = document.createElement('canvas');
      mini.width = 144;
      mini.height = 81;
      const mg = mini.getContext('2d');
      if (mg) {
        mg.imageSmoothingEnabled = false;
        mg.drawImage(worldCanvas, 0, 0, 144, 81);
      }
      return mini.toDataURL('image/jpeg', 0.85);
    },
  };
}
