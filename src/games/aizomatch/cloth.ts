/**
 * Offscreen tenugui cloth renderer (with Awa indigo oxidation color shift)
 * and physical bound-cloth workbench drawing for Aizomatch!.
 */
import { clamp, lerp } from '../engine/draw';
import { computeResistMap, recipeKey } from './rules';
import type { DipKind, Recipe, ToolKind } from './rules';

interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

const COTTON: Rgb = { r: 247, g: 242, b: 229 };
const FRESH_DARK: Rgb = { r: 26, g: 98, b: 79 };
const FRESH_MID: Rgb = { r: 58, g: 138, b: 108 };

const SKY_DARK: Rgb = { r: 44, g: 104, b: 168 };
const SKY_LIGHT: Rgb = { r: 109, g: 168, b: 224 };

const INDIGO_DARK: Rgb = { r: 13, g: 31, b: 82 };
const INDIGO_MID: Rgb = { r: 32, g: 70, b: 143 };

const OMBRE_TOP: Rgb = { r: 14, g: 36, b: 84 };
const OMBRE_MID: Rgb = { r: 62, g: 122, b: 186 };
const OMBRE_BOT: Rgb = { r: 214, g: 230, b: 244 };

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return {
    r: lerp(a.r, b.r, t),
    g: lerp(a.g, b.g, t),
    b: lerp(a.b, b.b, t),
  };
}

function dyeColorFor(dip: DipKind, v: number, grain: number, oxidation: number): Rgb {
  const ox = clamp(oxidation, 0, 1);
  let target: Rgb;
  if (dip === 'sky') {
    target = mixRgb(SKY_DARK, SKY_LIGHT, 0.35 + grain * 0.45 + v * 0.2);
  } else if (dip === 'indigo') {
    target = mixRgb(INDIGO_DARK, INDIGO_MID, 0.22 + grain * 0.38);
  } else {
    // Classic Awa indigo ombre: deep midnight at top, serene sky in middle, misty white at bottom.
    if (v < 0.52) {
      target = mixRgb(OMBRE_TOP, OMBRE_MID, v / 0.52);
    } else {
      target = mixRgb(OMBRE_MID, OMBRE_BOT, (v - 0.52) / 0.48);
    }
    target = mixRgb(target, INDIGO_MID, (grain - 0.5) * 0.16);
  }
  const fresh = mixRgb(
    FRESH_DARK,
    FRESH_MID,
    0.25 + grain * 0.45 + (dip === 'ombre' ? v * 0.3 : 0),
  );
  return mixRgb(fresh, target, ox);
}

const staticCache = new Map<string, HTMLCanvasElement>();

function makeClothCanvas(
  recipe: Recipe,
  w: number,
  h: number,
  oxidation: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const imgData = ctx.createImageData(w, h);
  const data = imgData.data;
  const resistMap = computeResistMap(recipe, w, h);

  for (let py = 0; py < h; py += 1) {
    const v = (py + 0.5) / h;
    for (let px = 0; px < w; px += 1) {
      const resist = resistMap[py * w + px] ?? 0;
      // Subtle linen weave texture
      const weave = ((px + py) & 1) === 0 ? 0.035 : -0.025;
      const grain = ((px * 13 + py * 7) % 11) / 11;
      const dye = dyeColorFor(recipe.dip, v, grain, oxidation);

      // Slight soft halo between resisted cotton and deep indigo
      const blend = clamp(resist * 1.04 + weave * 0.35, 0, 1);
      const r = clamp(Math.round(lerp(dye.r, COTTON.r, blend) + weave * 18), 0, 255);
      const g = clamp(Math.round(lerp(dye.g, COTTON.g, blend) + weave * 16), 0, 255);
      const b = clamp(Math.round(lerp(dye.b, COTTON.b, blend) + weave * 12), 0, 255);

      const idx = (py * w + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/** Returns a cached oxidized (oxidation = 1) tenugui canvas for fast redraws. */
export function getClothCanvas(recipe: Recipe, w = 120, h = 56): HTMLCanvasElement {
  const key = `${recipeKey(recipe)}@${String(w)}x${String(h)}`;
  const cached = staticCache.get(key);
  if (cached) return cached;
  const created = makeClothCanvas(recipe, w, h, 1);
  if (staticCache.size > 64) {
    const first = staticCache.keys().next();
    if (first.done !== true) {
      staticCache.delete(first.value);
    }
  }
  staticCache.set(key, created);
  return created;
}

/** Draws a tenugui cloth with live oxidation color (0 = fresh emerald-teal, 1 = deep indigo). */
export function drawOxidizingCloth(
  ctx: CanvasRenderingContext2D,
  recipe: Recipe,
  x: number,
  y: number,
  w: number,
  h: number,
  oxidation: number,
): void {
  if (oxidation >= 0.995) {
    ctx.drawImage(getClothCanvas(recipe, 120, 56), x, y, w, h);
    return;
  }
  const quant = Math.round(clamp(oxidation, 0, 1) * 16) / 16;
  const canvas = makeClothCanvas(recipe, 96, 44, quant);
  ctx.drawImage(canvas, x, y, w, h);
}

/** Draws a compact film canister / plastic tube protruding from a bound cotton knob. */
function drawFilmTube(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  // Cloth pinched shadow
  ctx.fillStyle = '#d3cbb6';
  ctx.beginPath();
  ctx.arc(1, 1.5, r + 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Translucent pale blue-white film tube body
  ctx.fillStyle = '#cfe8f8';
  ctx.strokeStyle = '#1b1614';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Rim highlight
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(-0.5, -0.5, r - 1.2, Math.PI * 0.9, Math.PI * 1.85);
  ctx.stroke();
  // Inner hollow cap shadow
  ctx.fillStyle = '#8cc2e6';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.5, r * 0.45), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRibbonStrap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.fillStyle = '#8cc5e8';
  ctx.strokeStyle = '#1b1614';
  ctx.lineWidth = 1.1;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  // Center cream stripe
  ctx.fillStyle = '#fff8e8';
  if (w > h) {
    ctx.fillRect(x + 1, y + h * 0.3, w - 2, h * 0.4);
  } else {
    ctx.fillRect(x + w * 0.3, y + 1, w * 0.4, h - 2);
  }
  ctx.restore();
}

function drawRubberBand(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  // Pinched fabric puff
  ctx.fillStyle = '#f6f1e4';
  ctx.strokeStyle = '#1b1614';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Stretchy coral/amber rubber band loops
  ctx.strokeStyle = '#e06c38';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, r + 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffd257';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, r + 2.5, r * 0.58, 0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawStringCoils(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  diagonal: boolean,
): void {
  ctx.save();
  ctx.strokeStyle = '#8b6f47';
  ctx.lineWidth = 2.1;
  const count = diagonal ? 8 : 6;
  for (let i = 0; i < count; i += 1) {
    const t = (i + 0.5) / count;
    ctx.beginPath();
    if (diagonal) {
      const sx = x + t * w;
      ctx.moveTo(sx - 6, y - 2);
      ctx.lineTo(sx + 6, y + h + 2);
    } else {
      const sy = y + t * h;
      ctx.moveTo(x - 2, sy);
      ctx.lineTo(x + w + 2, sy);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = '#f3e3bd';
  ctx.lineWidth = 1;
  for (let i = 0; i < count; i += 1) {
    const t = (i + 0.5) / count;
    ctx.beginPath();
    if (diagonal) {
      const sx = x + t * w;
      ctx.moveTo(sx - 6.5, y - 2);
      ctx.lineTo(sx + 5.5, y + h + 2);
    } else {
      const sy = y + t * h;
      ctx.moveTo(x - 2, sy - 0.5);
      ctx.lineTo(x + w + 2, sy - 0.5);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws the physical white cotton cloth folded and bound with toggled tools on the workbench. */
export function drawBoundCloth(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  recipe: Recipe,
  time: number,
  bounce: number,
): void {
  const tools = new Set<ToolKind>(recipe.tools);
  const scale = 1 + bounce * 0.08;
  const bob = Math.sin(time * 2.4) * 1.2;

  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(scale, scale);

  // Soft table shadow
  ctx.fillStyle = 'rgba(28, 16, 8, 0.34)';
  ctx.beginPath();
  ctx.ellipse(2, h * 0.34 + 6, w * 0.44, h * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();

  if (recipe.fold === 'flat') {
    const rx = -w * 0.42;
    const ry = -h * 0.36;
    const rw = w * 0.84;
    const rh = h * 0.72;
    // Open cotton cloth
    ctx.fillStyle = '#f8f4e8';
    ctx.strokeStyle = '#1d1614';
    ctx.lineWidth = 2;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);

    // Subtle crease lines
    ctx.strokeStyle = '#dfd7c3';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx + 6, ry + rh * 0.5);
    ctx.lineTo(rx + rw - 6, ry + rh * 0.5);
    ctx.stroke();

    if (tools.has('string')) {
      drawStringCoils(ctx, rx + 2, ry + 4, rw - 4, rh - 8, false);
    }
    if (tools.has('ribbon')) {
      drawRibbonStrap(ctx, rx - 3, ry + rh * 0.22, rw + 6, 8);
      drawRibbonStrap(ctx, rx - 3, ry + rh * 0.64, rw + 6, 8);
    }
    if (tools.has('band')) {
      drawRubberBand(ctx, rx + rw * 0.22, ry + rh * 0.5, 6);
      drawRubberBand(ctx, rx + rw * 0.5, ry + rh * 0.46, 6.5);
      drawRubberBand(ctx, rx + rw * 0.78, ry + rh * 0.52, 6);
    }
    if (tools.has('tube')) {
      drawFilmTube(ctx, rx + rw * 0.2, ry + rh * 0.3, 5);
      drawFilmTube(ctx, rx + rw * 0.5, ry + rh * 0.25, 5.5);
      drawFilmTube(ctx, rx + rw * 0.8, ry + rh * 0.3, 5);
      drawFilmTube(ctx, rx + rw * 0.36, ry + rh * 0.72, 5);
      drawFilmTube(ctx, rx + rw * 0.66, ry + rh * 0.72, 5);
    }
  } else if (recipe.fold === 'pleat') {
    const rx = -w * 0.26;
    const ry = -h * 0.4;
    const rw = w * 0.52;
    const rh = h * 0.8;
    // Layered accordion fan edges
    for (let layer = 3; layer >= 0; layer -= 1) {
      const offX = (layer - 1.5) * 4.5;
      const offY = layer * 2.2 - 3;
      ctx.fillStyle = layer % 2 === 0 ? '#faf6ea' : '#e6dec9';
      ctx.strokeStyle = '#1d1614';
      ctx.lineWidth = 1.6;
      ctx.fillRect(rx + offX, ry + offY, rw, rh);
      ctx.strokeRect(rx + offX, ry + offY, rw, rh);
    }

    if (tools.has('string')) {
      drawStringCoils(ctx, rx - 6, ry + 6, rw + 12, rh - 10, false);
    }
    if (tools.has('ribbon')) {
      drawRibbonStrap(ctx, rx + rw * 0.36, ry - 6, 12, rh + 12);
    }
    if (tools.has('band')) {
      drawRubberBand(ctx, rx + rw * 0.5, ry + rh * 0.26, 6.5);
      drawRubberBand(ctx, rx + rw * 0.5, ry + rh * 0.74, 6.5);
    }
    if (tools.has('tube')) {
      drawFilmTube(ctx, rx - 4, ry + rh * 0.25, 5.5);
      drawFilmTube(ctx, rx + rw + 4, ry + rh * 0.68, 5.5);
    }
  } else {
    // Diagonal Arashi roll wrapped around a cedar pole.
    ctx.rotate(-0.34);
    const poleW = w * 0.96;
    // Wooden pole ends
    ctx.fillStyle = '#9c6838';
    ctx.strokeStyle = '#1d1614';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-poleW * 0.5, -5, poleW, 10);
    ctx.strokeRect(-poleW * 0.5, -5, poleW, 10);

    // Rolled white cotton cylinder
    const rx = -w * 0.34;
    const ry = -h * 0.22;
    const rw = w * 0.68;
    const rh = h * 0.44;
    ctx.fillStyle = '#f8f4e8';
    ctx.strokeStyle = '#1d1614';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 6);
    ctx.fill();
    ctx.stroke();

    // Diagonal fold shading
    ctx.strokeStyle = '#d9cfba';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 6; i += 1) {
      const lx = rx + (rw * i) / 6;
      ctx.beginPath();
      ctx.moveTo(lx - 4, ry + 2);
      ctx.lineTo(lx + 4, ry + rh - 2);
      ctx.stroke();
    }

    if (tools.has('string')) {
      drawStringCoils(ctx, rx + 4, ry, rw - 8, rh, true);
    }
    if (tools.has('ribbon')) {
      drawRibbonStrap(ctx, rx + rw * 0.16, ry - 2, 10, rh + 4);
      drawRibbonStrap(ctx, rx + rw * 0.66, ry - 2, 10, rh + 4);
    }
    if (tools.has('band')) {
      drawRubberBand(ctx, rx + rw * 0.34, ry + rh * 0.5, 5.5);
      drawRubberBand(ctx, rx + rw * 0.62, ry + rh * 0.5, 5.5);
    }
    if (tools.has('tube')) {
      drawFilmTube(ctx, rx + rw * 0.22, ry - 4, 5);
      drawFilmTube(ctx, rx + rw * 0.52, ry + rh + 4, 5);
      drawFilmTube(ctx, rx + rw * 0.8, ry - 3, 5);
    }
  }

  ctx.restore();
}
