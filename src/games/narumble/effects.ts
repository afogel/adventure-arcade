// narumble: small things drawn over a fight, cut from sheets 610, 612 and 660 by
// tools/build_narumble.py into one atlas of FX_CELL squares, each thing centred in its square.
// And the ribbons from sheet 632, one above the other.
import { img } from '../engine/draw';
import { FX_IMG, RIBBONS_IMG } from './assets.js';
import type { CrackKind } from './data';

const ATLAS = img(FX_IMG),
  RIBBONS = img(RIBBONS_IMG);
const FX_CELL = 96,
  COLUMNS = 8;
const RIBBON_W = 400,
  RIBBON_H = 120;

/** Where each thing is in the atlas: keep in step with FX in tools/build_narumble.py. */
export const FX = {
  /** Three sizes of hit star. */
  star: 0,
  shield: 6,
  /** Four frames of senbei going round a dizzy head. */
  dizzy: 7,
  senbei: 11,
  coin: 13,
  coinEmpty: 14,
  /** The crackling aura, three frames, and the golden one, three frames. */
  aura: 21,
  goldAura: 24,
  rosette: 30,
  sleep: 20,
  fur: 35,
  /** Three frames of dust thinning out, a ring of it for a landing, and a poof. */
  dust: 37,
  landing: 40,
  poof: 42,
  /** White strokes for the hits nobody is told about, all drawn swinging to the right. */
  slash: 43,
  cross: 44,
  rising: 45,
  falling: 46,
  shock: 47,
  /** The blue flash of a guard put up at the very last moment. */
  flash: 48,
} as const;

/** What circles a cracked-up deer's head. */
const SWIRL = 15,
  BOLTS = 16,
  SPARKLE = 17,
  HEARTS = 19;
export const HEAD_RING: Record<CrackKind, number> = {
  zoomies: BOLTS,
  munchies: SPARKLE,
  giggles: HEARTS,
  itchies: SWIRL,
  bigeyes: SWIRL,
  stubborn: SWIRL,
  frenzy: BOLTS,
  rage: BOLTS,
  always: BOLTS,
  golden: SPARKLE,
};
/** Which cracked-up deer crackle, and with which aura. */
export const AURA: Partial<Record<CrackKind, number>> = {
  zoomies: FX.aura,
  rage: FX.aura,
  always: FX.aura,
  golden: FX.goldAura,
};

/** Draws thing `at` centred on (x, y), `size` world pixels across, mirrored when `face` is -1. */
export function drawFx(
  ctx: CanvasRenderingContext2D,
  at: number,
  x: number,
  y: number,
  size: number,
  alpha = 1,
  face: 1 | -1 = 1,
): void {
  if (!ATLAS.complete || ATLAS.naturalWidth < 2) return;
  ctx.save();
  if (face < 0) {
    ctx.translate(x * 2, 0);
    ctx.scale(-1, 1);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha *= alpha;
  ctx.drawImage(
    ATLAS,
    (at % COLUMNS) * FX_CELL,
    Math.floor(at / COLUMNS) * FX_CELL,
    FX_CELL,
    FX_CELL,
    x - size / 2,
    y - size / 2,
    size,
    size,
  );
  ctx.restore();
}

/** Draws a ribbon (0 red, 1 gold) centred on (x, y), `wide` world pixels across. */
export function drawRibbon(
  ctx: CanvasRenderingContext2D,
  which: 0 | 1,
  x: number,
  y: number,
  wide: number,
): void {
  if (!RIBBONS.complete || RIBBONS.naturalWidth < 2) return;
  const tall = (wide * RIBBON_H) / RIBBON_W;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    RIBBONS,
    0,
    which * RIBBON_H,
    RIBBON_W,
    RIBBON_H,
    x - wide / 2,
    y - tall / 2,
    wide,
    tall,
  );
  ctx.restore();
}
