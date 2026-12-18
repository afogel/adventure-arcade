// World-anchored 16-bit misty fog field for Kirieizan.
// The mist covers the full 3360x270 Mount Hiei trail at 8px resolution. Players can sweep
// their finger or cursor across the sky and landmarks to part the clouds; parted pockets
// swirl gently and slowly drift back together over ~15 seconds.

import { clamp, lerp } from '../engine/draw';

export const FOG_CELL = 8;
export const FOG_COLS = 420; // 3360 / 8
export const FOG_ROWS = 34; // ceil(270 / 8)

const SWIRL_DECAY = 1.9;
const CLEAR_RECOVERY = 0.065; // ~15s to gently close back in

export interface FogField {
  /** Base natural mist density per cell (0..1), shaped by terrain height + wind waves. */
  readonly base: Float32Array;
  /** Player-cleared amount per cell (0..1); 1 = crystal clear. */
  readonly clear: Float32Array;
  /** Subtle horizontal swirl displacement from brushing (-1..1). */
  readonly swirlX: Float32Array;
  /** Subtle vertical swirl displacement from brushing (-1..1). */
  readonly swirlY: Float32Array;
  /** World-clock phase for deterministic breathing drift. */
  phase: number;
}

function hash2(c: number, r: number): number {
  let n = Math.imul(c + 37, 374761393) + Math.imul(r + 17, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const tx = x - xi;
  const ty = y - yi;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
}

export function createFogField(): FogField {
  const total = FOG_COLS * FOG_ROWS;
  const base = new Float32Array(total);
  const clear = new Float32Array(total);
  const swirlX = new Float32Array(total);
  const swirlY = new Float32Array(total);

  for (let r = 0; r < FOG_ROWS; r++) {
    // Smooth vertical taper from mountain canopy mist down toward the readable forest trail
    const yNorm = r / (FOG_ROWS - 1);
    const topRamp = clamp(yNorm / 0.12, 0.65, 1);
    const floorFade = yNorm <= 0.52 ? 1 : clamp(1 - (yNorm - 0.52) / 0.38, 0.08, 1);
    const smoothFloor = floorFade * floorFade * (3 - 2 * floorFade);
    const heightBias = topRamp * (0.08 + 0.84 * smoothFloor);
    for (let c = 0; c < FOG_COLS; c++) {
      const n1 = valueNoise(c * 0.12, r * 0.18);
      const n2 = valueNoise(c * 0.28 + 19, r * 0.34 + 7);
      const pocket = 0.55 * n1 + 0.45 * n2;
      base[r * FOG_COLS + c] = clamp(heightBias * (0.45 + 0.75 * pocket), 0, 1);
    }
  }

  return { base, clear, swirlX, swirlY, phase: 0 };
}

/** Parts fog smoothly around `(worldX, worldY)` along stroke `(dx, dy)`. Returns total cleared. */
export function sweepFog(
  field: FogField,
  worldX: number,
  worldY: number,
  dx: number,
  dy: number,
  radius = 44,
): number {
  const minC = clamp(Math.floor((worldX - radius) / FOG_CELL), 0, FOG_COLS - 1);
  const maxC = clamp(Math.floor((worldX + radius) / FOG_CELL), 0, FOG_COLS - 1);
  const minR = clamp(Math.floor((worldY - radius) / FOG_CELL), 0, FOG_ROWS - 1);
  const maxR = clamp(Math.floor((worldY + radius) / FOG_CELL), 0, FOG_ROWS - 1);
  const speed = Math.hypot(dx, dy);
  const nx = speed > 0.1 ? clamp(dx / speed, -1, 1) : 0;
  const ny = speed > 0.1 ? clamp(dy / speed, -1, 1) : -0.35;
  let gained = 0;

  for (let r = minR; r <= maxR; r++) {
    const cy = r * FOG_CELL + FOG_CELL * 0.5;
    for (let c = minC; c <= maxC; c++) {
      const cx = c * FOG_CELL + FOG_CELL * 0.5;
      const dist = Math.hypot(cx - worldX, cy - worldY);
      if (dist > radius) continue;
      const falloff = 1 - dist / radius;
      const smooth = falloff * falloff * (3 - 2 * falloff);
      const idx = r * FOG_COLS + c;
      const prev = field.clear[idx] ?? 0;
      const next = clamp(Math.max(prev, smooth * 0.96), 0, 1);
      if (next > prev) gained += next - prev;
      field.clear[idx] = next;
      const push = smooth * 0.85;
      field.swirlX[idx] = clamp((field.swirlX[idx] ?? 0) + nx * push, -1, 1);
      field.swirlY[idx] = clamp((field.swirlY[idx] ?? 0) + ny * push, -1, 1);
    }
  }
  return gained;
}

/** Radially pushes fog away from `(worldX, worldY)` (bell chime resonance or deep exhale). */
export function pulseFog(
  field: FogField,
  worldX: number,
  worldY: number,
  radius: number,
  strength = 0.95,
): void {
  const minC = clamp(Math.floor((worldX - radius) / FOG_CELL), 0, FOG_COLS - 1);
  const maxC = clamp(Math.floor((worldX + radius) / FOG_CELL), 0, FOG_COLS - 1);
  const minR = clamp(Math.floor((worldY - radius) / FOG_CELL), 0, FOG_ROWS - 1);
  const maxR = clamp(Math.floor((worldY + radius) / FOG_CELL), 0, FOG_ROWS - 1);

  for (let r = minR; r <= maxR; r++) {
    const cy = r * FOG_CELL + FOG_CELL * 0.5;
    for (let c = minC; c <= maxC; c++) {
      const cx = c * FOG_CELL + FOG_CELL * 0.5;
      const dist = Math.hypot(cx - worldX, cy - worldY);
      if (dist > radius) continue;
      const falloff = 1 - dist / radius;
      const idx = r * FOG_COLS + c;
      const prev = field.clear[idx] ?? 0;
      field.clear[idx] = Math.max(prev, falloff * strength);
      const invD = dist > 1 ? 1 / dist : 0;
      field.swirlX[idx] = clamp((field.swirlX[idx] ?? 0) + (cx - worldX) * invD * falloff, -1, 1);
      field.swirlY[idx] = clamp((field.swirlY[idx] ?? 0) + (cy - worldY) * invD * falloff, -1, 1);
    }
  }
}

/** Steps fog swirl decay, gentle regrowth, and mountain wind phase. */
export function updateFogField(field: FogField, dt: number, reduceMotion: boolean): void {
  field.phase += reduceMotion ? 0 : dt;
  const swirlKeep = Math.exp(-SWIRL_DECAY * dt);
  const len = field.clear.length;
  for (let i = 0; i < len; i++) {
    const c = field.clear[i] ?? 0;
    if (c > 0) field.clear[i] = Math.max(0, c - CLEAR_RECOVERY * dt);
    const sx = field.swirlX[i] ?? 0;
    if (Math.abs(sx) > 0.005) field.swirlX[i] = sx * swirlKeep;
    else field.swirlX[i] = 0;
    const sy = field.swirlY[i] ?? 0;
    if (Math.abs(sy) > 0.005) field.swirlY[i] = sy * swirlKeep;
    else field.swirlY[i] = 0;
  }
}

/** Returns 0..1 clarity (1 = cleared by player) sampled in a small neighborhood around `(worldX, worldY)`. */
export function clarityAt(field: FogField, worldX: number, worldY: number, radius = 28): number {
  const minC = clamp(Math.floor((worldX - radius) / FOG_CELL), 0, FOG_COLS - 1);
  const maxC = clamp(Math.floor((worldX + radius) / FOG_CELL), 0, FOG_COLS - 1);
  const minR = clamp(Math.floor((worldY - radius) / FOG_CELL), 0, FOG_ROWS - 1);
  const maxR = clamp(Math.floor((worldY + radius) / FOG_CELL), 0, FOG_ROWS - 1);
  let sum = 0;
  let count = 0;
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      sum += field.clear[r * FOG_COLS + c] ?? 0;
      count++;
    }
  }
  return count > 0 ? sum / count : 0;
}

interface FogSliceBuffer {
  readonly width: number;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly imgData: ImageData;
}

let sliceBuf: FogSliceBuffer | null = null;

function ensureSliceBuffer(width: number): FogSliceBuffer | null {
  if (typeof document === 'undefined') return null;
  if (sliceBuf?.width === width) return sliceBuf;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = FOG_ROWS;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  sliceBuf = {
    width,
    canvas,
    ctx,
    imgData: ctx.createImageData(width, FOG_ROWS),
  };
  return sliceBuf;
}

/**
 * Draws the visible portion of the mountain mist onto the 480x270 world canvas.
 * Samples an offscreen low-resolution ImageData slice composited smoothly over crisp pixel art
 * so fog has organic gradient density with zero coarse blocks or seams.
 */
export function drawFogField(
  ctx: CanvasRenderingContext2D,
  field: FogField,
  camX: number,
  worldW: number,
  chapterFogDensity: number,
  reduceMotion: boolean,
): void {
  const sliceW = Math.ceil(worldW / FOG_CELL) + 3;
  const buf = ensureSliceBuffer(sliceW);
  if (!buf) return;

  const c0 = clamp(Math.floor(camX / FOG_CELL) - 1, 0, FOG_COLS - 1);
  const t = reduceMotion ? 0 : field.phase;
  const data = buf.imgData.data;

  for (let r = 0; r < FOG_ROWS; r++) {
    const skyMix = clamp(1 - r / FOG_ROWS, 0, 1);
    const red = Math.round(228 + skyMix * 14);
    const green = Math.round(236 + skyMix * 10);
    const blue = Math.round(242 + skyMix * 8);

    for (let x = 0; x < sliceW; x++) {
      const c = clamp(c0 + x, 0, FOG_COLS - 1);
      const idx = r * FOG_COLS + c;
      const sx = field.swirlX[idx] ?? 0;
      const sy = field.swirlY[idx] ?? 0;
      const sc = clamp(Math.round(c - sx * 1.4), 0, FOG_COLS - 1);
      const sr = clamp(Math.round(r - sy * 1.2), 0, FOG_ROWS - 1);
      const sIdx = sr * FOG_COLS + sc;

      const base = field.base[sIdx] ?? 0;
      const clear = field.clear[sIdx] ?? 0;
      const drift = reduceMotion ? 0 : 0.12 * Math.sin(t * 0.42 + sc * 0.22 - sr * 0.28);
      const raw = Math.max(0, (base * chapterFogDensity + drift * 0.22) * (1 - clear));
      const alpha = Math.round(clamp(raw * 0.64, 0, 0.64) * 255);

      const p = (r * sliceW + x) * 4;
      data[p] = red;
      data[p + 1] = green;
      data[p + 2] = blue;
      data[p + 3] = alpha;
    }
  }

  buf.ctx.putImageData(buf.imgData, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(buf.canvas, c0 * FOG_CELL - camX, 0, sliceW * FOG_CELL, FOG_ROWS * FOG_CELL);
  ctx.restore();
}
