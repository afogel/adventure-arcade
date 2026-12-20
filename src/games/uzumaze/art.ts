// Uzumaze!: 320x480 SNES renderer (SCALE=2 on 640x960 canvas).
// Draws the Naruto Strait backdrop, Onaruto Bridge couple portrait, 5x6 current grid,
// glowing trait matches, sonar preview, animated boats, launch gates, and Awaji pier queue.

import { clamp, img, textPainter } from '../engine/draw';
import { BOATS_IMG, COUPLE_IMG, ICONS_IMG, STRAIT_IMG } from './assets.js';
import { t } from './i18n';
import type { CrossingDef } from './puzzles';
import type { Boat, Dir, PreviewPoint, SwitchColor, Tile, Trait } from './rules';
import { COLS, ROWS, SCORE_PHOTO, boatHasTrait, dirDelta, tileAt } from './rules';

export const WORLD_W = 320;
export const WORLD_H = 480;
export const SCALE = 2;

export const GRID_X = 15;
export const GRID_Y = 92;
export const TILE_W = 58;
export const TILE_H = 42;

export const GATE_Y = 356;
export const GATE_H = 26;

export const QUEUE_Y = 387;
export const QUEUE_H = 44;

export type CoupleMood = 'idle' | 'cheer' | 'gasp' | 'kiss';

export interface ActiveBoatDraw {
  readonly boat: Boat;
  readonly x: number;
  readonly y: number;
  readonly dir: Dir;
  readonly scale: number;
  readonly angleOffset: number;
  readonly alpha: number;
}

export interface FloatPopup {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly age: number;
  readonly maxAge: number;
}

export interface FlashRing {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly age: number;
  readonly maxAge: number;
  readonly maxR: number;
}

export interface GateBox {
  readonly gateCol: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface QueueBox {
  readonly boatIndex: number;
  readonly boat: Boat;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface RenderState {
  readonly time: number;
  readonly crossingIndex: number;
  readonly crossingCount: number;
  readonly crossing: CrossingDef;
  readonly grid: readonly (readonly Tile[])[];
  readonly queue: readonly Boat[];
  readonly savedBoats: readonly Boat[];
  readonly selectedBoatIdx: number;
  readonly aimedGateCol: number;
  readonly preview: readonly PreviewPoint[];
  readonly activeBoat: ActiveBoatDraw | null;
  readonly dragBoat: { readonly boat: Boat; readonly x: number; readonly y: number } | null;
  readonly inspected: { readonly col: number; readonly row: number; readonly text: string } | null;
  readonly popups: readonly FloatPopup[];
  readonly rings: readonly FlashRing[];
  readonly coupleMood: CoupleMood;
  readonly tideFlash: number;
  readonly isSailing: boolean;
  readonly shake: number;
}

const straitEl = img(STRAIT_IMG);
const boatsEl = img(BOATS_IMG);
const iconsEl = img(ICONS_IMG);
const coupleEl = img(COUPLE_IMG);

const BOAT_COL: Record<Boat['color'], number> = { red: 0, gold: 1, mint: 2 };
const ICON_COL = { whirlpool: 0, onion: 1, hat: 2, cam: 3 } as const;
const COUPLE_COL: Record<CoupleMood, number> = { idle: 0, cheer: 1, gasp: 2, kiss: 3 };

const HULL_HEX: Record<Boat['color'], string> = {
  red: '#e85046',
  gold: '#f4c542',
  mint: '#3bc49d',
};

const SWITCH_HEX: Record<SwitchColor, { fill: string; ring: string; light: string }> = {
  coral: { fill: '#e85c6b', ring: '#ff96a1', light: '#ffd4da' },
  amber: { fill: '#e8a82e', ring: '#ffd770', light: '#fff0bd' },
};

export function cellCenter(col: number, row: number): { readonly x: number; readonly y: number } {
  return {
    x: GRID_X + col * TILE_W + TILE_W / 2,
    y: GRID_Y + row * TILE_H + TILE_H / 2,
  };
}

export function gridCellAt(
  wx: number,
  wy: number,
): { readonly col: number; readonly row: number } | null {
  if (wx < GRID_X || wx >= GRID_X + COLS * TILE_W || wy < GRID_Y || wy >= GRID_Y + ROWS * TILE_H) {
    return null;
  }
  return {
    col: Math.floor((wx - GRID_X) / TILE_W),
    row: Math.floor((wy - GRID_Y) / TILE_H),
  };
}

export function gateBoxes(gates: readonly number[]): GateBox[] {
  return gates.map((gateCol) => ({
    gateCol,
    x: GRID_X + gateCol * TILE_W + 4,
    y: GATE_Y,
    w: TILE_W - 8,
    h: GATE_H,
  }));
}

export function queueBoxes(queue: readonly Boat[]): QueueBox[] {
  const n = queue.length;
  if (n === 0) return [];
  const pad = 4;
  const maxW = 46;
  const avail = WORLD_W - 12;
  const cardW = Math.min(maxW, Math.floor((avail - pad * (n - 1)) / n));
  const totalW = n * cardW + (n - 1) * pad;
  const startX = Math.floor((WORLD_W - totalW) / 2);
  return queue.map((boat, boatIndex) => ({
    boatIndex,
    boat,
    x: startX + boatIndex * (cardW + pad),
    y: QUEUE_Y,
    w: cardW,
    h: QUEUE_H,
  }));
}

function dirAngle(dir: Dir): number {
  switch (dir) {
    case 'N':
      return 0;
    case 'E':
      return Math.PI / 2;
    case 'S':
      return Math.PI;
    case 'W':
      return -Math.PI / 2;
  }
}

export function describeTile(tile: Tile): string {
  switch (tile.kind) {
    case 'water':
      return t('CALM WATER: boats drift straight on.');
    case 'whirlpool':
      return t('WHIRLPOOL: sucks boats under!');
    case 'arrow':
      return t('CURRENT: steers every boat {dir}.', { dir: t(tile.dir) });
    case 'flip':
      return t('FLIP ARROW: steers {dir}, then flips to {alt}.', {
        dir: t(tile.dir),
        alt: t(tile.alt),
      });
    case 'trait':
      return t('TRAIT: steers {trait} boats {dir}.', {
        trait: t(tile.trait.toUpperCase()),
        dir: t(tile.dir),
      });
    case 'switch':
      return tile.color === 'coral'
        ? t('CORAL BELL: flips coral arrows & frees coral eddies.')
        : t('AMBER BELL: flips amber arrows & frees amber eddies.');
    case 'colorArrow':
      return tile.color === 'coral'
        ? t('CORAL ARROW: steers {dir} (flip with coral bell).', { dir: t(tile.dir) })
        : t('AMBER ARROW: steers {dir} (flip with amber bell).', { dir: t(tile.dir) });
    case 'anchor':
      return tile.color === 'coral'
        ? t('CORAL EDDY: holds 1 boat. Ring bell or bump!')
        : t('AMBER EDDY: holds 1 boat. Ring bell or bump!');
    case 'photo':
      return t('PHOTO BUOY: bonus +{n} snapshot!', { n: SCORE_PHOTO });
  }
}

function drawChevron(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dir: Dir,
  size: number,
  fill: string,
  stroke: string,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate(dirAngle(dir));
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.85, size * 0.4);
  ctx.lineTo(size * 0.3, size * 0.4);
  ctx.lineTo(size * 0.3, size * 0.95);
  ctx.lineTo(-size * 0.3, size * 0.95);
  ctx.lineTo(-size * 0.3, size * 0.4);
  ctx.lineTo(-size * 0.85, size * 0.4);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawTraitGlyph(
  ctx: CanvasRenderingContext2D,
  trait: Trait,
  cx: number,
  cy: number,
  size: number,
): void {
  if (trait === 'red' || trait === 'gold' || trait === 'mint') {
    // Mini pennant flag
    ctx.save();
    ctx.fillStyle = '#2d1c10';
    ctx.fillRect(cx - size * 0.42, cy - size * 0.48, 2, size * 0.96);
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.32, cy - size * 0.45);
    ctx.lineTo(cx + size * 0.48, cy - size * 0.14);
    ctx.lineTo(cx - size * 0.32, cy + size * 0.18);
    ctx.closePath();
    ctx.fillStyle = HULL_HEX[trait];
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#091826';
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (trait === 'bubble') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(135, 240, 255, 0.55)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#aef8ff';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - size * 0.14, cy - size * 0.14, size * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
    return;
  }
  if (trait === 'jet') {
    ctx.save();
    ctx.strokeStyle = '#e6f7ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.32, cy + size * 0.38);
    ctx.lineTo(cx - size * 0.16, cy - size * 0.35);
    ctx.moveTo(cx + size * 0.32, cy + size * 0.38);
    ctx.lineTo(cx + size * 0.16, cy - size * 0.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.45);
    ctx.lineTo(cx + size * 0.25, cy + size * 0.05);
    ctx.lineTo(cx - size * 0.25, cy + size * 0.05);
    ctx.closePath();
    ctx.fillStyle = '#ffd257';
    ctx.fill();
    ctx.restore();
    return;
  }
  if (iconsEl.complete) {
    const srcCol = ICON_COL[trait];
    const drawS = size * 1.1;
    ctx.drawImage(iconsEl, srcCol * 64, 0, 64, 64, cx - drawS / 2, cy - drawS / 2, drawS, drawS);
  }
}

function drawBoatSprite(
  ctx: CanvasRenderingContext2D,
  boat: Boat,
  cx: number,
  cy: number,
  size: number,
  dir: Dir,
  angleOffset = 0,
  showAura = true,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(dirAngle(dir) + angleOffset);

  if (showAura) {
    if (boat.prop === 'bubble') {
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.56, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(130, 238, 255, 0.25)';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(190, 250, 255, 0.9)';
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-size * 0.24, size * 0.34);
      ctx.lineTo(-size * 0.36, size * 0.62);
      ctx.moveTo(size * 0.24, size * 0.34);
      ctx.lineTo(size * 0.36, size * 0.62);
      ctx.stroke();
    }
  }

  if (boatsEl.complete) {
    const col = boat.vip ? 3 : BOAT_COL[boat.color];
    ctx.drawImage(boatsEl, col * 64, 0, 64, 64, -size / 2, -size / 2, size, size);
  }
  if (boat.vip) {
    ctx.fillStyle = '#ffd257';
    ctx.strokeStyle = '#1b1108';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, -size * 0.42, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  grid: readonly (readonly Tile[])[],
  tile: Tile,
  col: number,
  row: number,
  time: number,
  selectedBoat: Boat | undefined,
  isInspected: boolean,
): void {
  const x = GRID_X + col * TILE_W;
  const y = GRID_Y + row * TILE_H;
  const cx = x + TILE_W / 2;
  const cy = y + TILE_H / 2;
  const matches =
    tile.kind === 'trait' && selectedBoat !== undefined && boatHasTrait(selectedBoat, tile.trait);
  const pulse = 0.5 + 0.5 * Math.sin(time * 6);

  // Subtle sea-glass tile cell
  drawRoundedRect(ctx, x + 2, y + 2, TILE_W - 4, TILE_H - 4, 5);
  ctx.fillStyle = matches
    ? `rgba(255, 210, 87, ${String(0.24 + pulse * 0.14)})`
    : 'rgba(11, 46, 78, 0.38)';
  ctx.fill();
  ctx.lineWidth = isInspected ? 2 : matches ? 2 : 1;
  ctx.strokeStyle = isInspected ? '#ffffff' : matches ? '#ffd257' : 'rgba(140, 215, 245, 0.32)';
  ctx.stroke();

  switch (tile.kind) {
    case 'water': {
      // Gentle current shimmer line
      ctx.strokeStyle = 'rgba(165, 232, 255, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const oy = Math.sin(time * 2 + col + row) * 2;
      ctx.moveTo(cx - 10, cy + oy);
      ctx.lineTo(cx + 10, cy + oy);
      ctx.stroke();
      break;
    }

    case 'whirlpool': {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-time * 2.4);
      if (iconsEl.complete) {
        const s = 38;
        ctx.drawImage(iconsEl, ICON_COL.whirlpool * 64, 0, 64, 64, -s / 2, -s / 2, s, s);
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 110, 100, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    }

    case 'arrow':
      drawChevron(ctx, cx, cy, tile.dir, 11, '#fff6e0', '#0a2238', 0.95);
      break;

    case 'flip': {
      // Dim alternate direction + crisp active direction
      drawChevron(ctx, cx, cy, tile.alt, 8, '#7aa4bf', '#0a2238', 0.55);
      drawChevron(ctx, cx, cy, tile.dir, 11, '#ffffff', '#081b2e', 1);
      // Small dual-swap spark dot
      ctx.fillStyle = '#9fe9ff';
      ctx.beginPath();
      ctx.arc(x + TILE_W - 8, y + 8, 2.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'trait': {
      // Badge left + steering arrow right
      const bx = cx - 10;
      ctx.beginPath();
      ctx.arc(bx, cy, 12, 0, Math.PI * 2);
      ctx.fillStyle = matches ? 'rgba(255, 210, 87, 0.92)' : 'rgba(9, 32, 56, 0.85)';
      ctx.fill();
      ctx.lineWidth = matches ? 1.8 : 1.2;
      ctx.strokeStyle = matches ? '#fff8dd' : '#96d8f5';
      ctx.stroke();
      drawTraitGlyph(ctx, tile.trait, bx, cy, 17);
      drawChevron(ctx, cx + 12, cy, tile.dir, 8.5, matches ? '#ffd257' : '#fff4de', '#081b2e');
      break;
    }

    case 'switch': {
      const c = SWITCH_HEX[tile.color];
      const r = 13 + Math.sin(time * 4) * 0.8;
      ctx.save();
      ctx.translate(cx, cy);
      if (tile.color === 'amber') {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = c.fill;
        ctx.strokeStyle = c.light;
        ctx.lineWidth = 2;
        ctx.fillRect(-10, -10, 20, 20);
        ctx.strokeRect(-10, -10, 20, 20);
        ctx.rotate(-Math.PI / 4);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = c.fill;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = c.light;
        ctx.stroke();
      }
      // Bell dome silhouette
      ctx.fillStyle = '#fff9eb';
      ctx.beginPath();
      ctx.arc(0, -1, 4.5, Math.PI, 0);
      ctx.lineTo(6, 5);
      ctx.lineTo(-6, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-1.5, 5.5, 3, 2);
      ctx.restore();
      break;
    }

    case 'colorArrow': {
      const c = SWITCH_HEX[tile.color];
      drawRoundedRect(ctx, x + 5, y + 5, TILE_W - 10, TILE_H - 10, 4);
      ctx.fillStyle = 'rgba(8, 28, 48, 0.55)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = c.ring;
      ctx.stroke();
      drawChevron(ctx, cx, cy, tile.alt, 7.5, '#6a7c8c', '#091826', 0.45);
      drawChevron(ctx, cx, cy, tile.dir, 11, c.ring, '#180d10', 1);
      break;
    }

    case 'anchor': {
      const c = SWITCH_HEX[tile.color];
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 1.4);
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.strokeStyle = c.light;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fillStyle = tile.held ? 'rgba(255, 255, 255, 0.16)' : 'rgba(8, 28, 48, 0.6)';
      ctx.fill();
      if (tile.held) {
        const exitDir = tile.held.enterDir;
        drawBoatSprite(ctx, tile.held.boat, cx, cy, 24, exitDir, 0, true);
        const { dc, dr } = dirDelta(exitDir);
        const nextCol = col + dc;
        const nextRow = row + dr;
        const nextTile = tileAt(grid, nextCol, nextRow);
        const outDanger = nextCol < 0 || nextCol >= COLS || nextRow >= ROWS;
        const isDanger = outDanger || nextTile?.kind === 'whirlpool';
        const arrowColor = isDanger ? '#ff5f52' : '#8fd14f';
        const arrowAlpha = isDanger ? 0.78 + 0.22 * Math.sin(time * 8) : 0.95;
        drawChevron(
          ctx,
          cx + dc * 16,
          cy + dr * 15,
          exitDir,
          5.5,
          arrowColor,
          '#110a0a',
          arrowAlpha,
        );
      } else {
        ctx.fillStyle = c.ring;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'photo': {
      ctx.save();
      ctx.translate(cx, cy);
      if (tile.snapped) {
        ctx.globalAlpha = 0.45;
      } else {
        const glowR = 13 + Math.sin(time * 5) * 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 224, 120, 0.8)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      if (iconsEl.complete) {
        ctx.drawImage(iconsEl, ICON_COL.cam * 64, 0, 64, 64, -12, -12, 24, 24);
      }
      ctx.restore();
      if (tile.snapped) {
        ctx.fillStyle = '#8fd14f';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('OK', cx, cy + 12);
      }
      break;
    }
  }
}

export function renderFrame(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const txt = textPainter(ctx);
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  if (state.shake > 0) {
    const sx = (Math.sin(state.time * 55) * state.shake * 4) | 0;
    const sy = (Math.cos(state.time * 47) * state.shake * 3) | 0;
    ctx.translate(sx, sy);
  }

  // 1. Naruto Strait backdrop
  if (straitEl.complete) {
    ctx.drawImage(straitEl, 0, 0, WORLD_W, WORLD_H);
  } else {
    ctx.fillStyle = '#0e4c75';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  // Subtle animated ocean sparkle over the strait
  ctx.fillStyle = 'rgba(220, 248, 255, 0.25)';
  for (let i = 0; i < 8; i += 1) {
    const wx = ((i * 47 + state.time * 12) % (WORLD_W - 20)) + 10;
    const wy = 100 + ((i * 37) % 230);
    ctx.fillRect(wx, wy, 4, 1.5);
  }

  // 2. Top Bridge / Shikoku Arrival Banner & Couple Portrait
  drawRoundedRect(ctx, 8, 24, 234, 58, 6);
  ctx.fillStyle = 'rgba(7, 25, 43, 0.58)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 210, 87, 0.72)';
  ctx.stroke();

  const crossingLabel = t('CROSSING {n}/{of}', {
    n: state.crossingIndex + 1,
    of: state.crossingCount,
  });
  txt(crossingLabel, 16, 30, '#9fd8ff', 6, 'left');
  txt(
    t('SAFE {n}/{of}', { n: state.savedBoats.length, of: state.crossing.boats.length }),
    234,
    30,
    '#8fd14f',
    6,
    'right',
  );
  txt(t(state.crossing.name), 16, 42, '#ffd257', 8, 'left');

  // Mini docked safe boats strip
  const dockLimit = Math.min(8, state.savedBoats.length);
  for (let i = 0; i < dockLimit; i += 1) {
    const sb = state.savedBoats[i];
    if (!sb) continue;
    drawBoatSprite(ctx, sb, 26 + i * 24, 67, 19, 'N', 0, false);
  }
  if (state.savedBoats.length === 0) {
    const sub = t(state.crossing.subtitle);
    const words = sub.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current === '' ? word : `${current} ${word}`;
      if (candidate.length > 36 && current !== '') {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current !== '') lines.push(current);
    const firstLine = lines[0] ?? '';
    const secondLine = lines[1] ?? '';
    txt(firstLine, 16, secondLine === '' ? 62 : 57, '#eef8ff', 5, 'left');
    if (secondLine !== '') txt(secondLine, 16, 66, '#eef8ff', 5, 'left');
  }

  // Couple portrait frame (Ariel & Arielle watching from Uzu-no-Michi!)
  drawRoundedRect(ctx, 248, 22, 64, 62, 6);
  ctx.fillStyle = 'rgba(7, 25, 43, 0.85)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle =
    state.coupleMood === 'cheer' || state.coupleMood === 'kiss'
      ? '#ffd257'
      : state.coupleMood === 'gasp'
        ? '#ff7a6a'
        : '#9fd8ff';
  ctx.stroke();
  if (coupleEl.complete) {
    const bob = Math.sin(state.time * 3) * (state.coupleMood === 'cheer' ? 1.8 : 0.6);
    const frameCol = COUPLE_COL[state.coupleMood];
    ctx.drawImage(coupleEl, frameCol * 96, 0, 96, 96, 250, 23 + bob, 60, 60);
  }

  // 3. 5x6 Current Grid
  const selectedBoat = state.queue[state.selectedBoatIdx];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const tile = tileAt(state.grid, c, r);
      if (!tile) continue;
      const isInspected =
        state.inspected !== null && state.inspected.col === c && state.inspected.row === r;
      drawTile(
        ctx,
        state.grid,
        tile,
        c,
        r,
        state.time,
        state.isSailing ? undefined : selectedBoat,
        isInspected,
      );
    }
  }

  // 4. Sonar Preview Path (mobile aim helper)
  if (!state.isSailing && state.preview.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    const startC = cellCenter(state.aimedGateCol, ROWS - 1);
    ctx.beginPath();
    ctx.moveTo(startC.x, GATE_Y + 2);
    for (const pt of state.preview) {
      const p = cellCenter(pt.col, pt.row);
      ctx.lineTo(p.x, p.y);
    }
    ctx.setLineDash([4, 5]);
    ctx.lineDashOffset = -state.time * 24;
    ctx.strokeStyle = 'rgba(255, 240, 150, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.setLineDash([]);

    const lastPt = state.preview[state.preview.length - 1];
    if (lastPt) {
      const lp = cellCenter(lastPt.col, lastPt.row);
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle =
        lastPt.terminal === 'whirlpool' || lastPt.terminal === 'out'
          ? '#ff5f52'
          : lastPt.terminal === 'safe'
            ? '#8fd14f'
            : '#ffd257';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#07192b';
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5. Tide-shift flash wash
  if (state.tideFlash > 0) {
    ctx.fillStyle = `rgba(140, 240, 255, ${String(clamp(state.tideFlash * 0.45, 0, 0.45))})`;
    ctx.fillRect(GRID_X, GRID_Y, COLS * TILE_W, ROWS * TILE_H);
  }

  // 6. Flash rings (bell, photo, flip, bump)
  for (const ring of state.rings) {
    const p = clamp(ring.age / ring.maxAge, 0, 1);
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 6 + ring.maxR * p, 0, Math.PI * 2);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = 2.5 * (1 - p * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Active sailing boat
  if (state.activeBoat) {
    const ab = state.activeBoat;
    ctx.save();
    ctx.globalAlpha = ab.alpha;
    drawBoatSprite(ctx, ab.boat, ab.x, ab.y, 34 * ab.scale, ab.dir, ab.angleOffset, true);
    ctx.restore();
  }

  // 8. Inspector toast strip (between grid & gates)
  const bannerText = state.inspected
    ? state.inspected.text
    : state.queue.length > 0 && !state.isSailing
      ? t('TAP GATE AGAIN TO LAUNCH')
      : '';
  if (bannerText !== '') {
    ctx.fillStyle = 'rgba(7, 25, 43, 0.85)';
    ctx.fillRect(8, 342, WORLD_W - 16, 13);
    txt(
      bannerText.slice(0, 44),
      WORLD_W / 2,
      345,
      state.inspected ? '#fff4de' : '#ffd257',
      5,
      'center',
    );
  }

  // 9. Launch Gates (aligned under grid columns)
  for (const gb of gateBoxes(state.crossing.gates)) {
    const armed = gb.gateCol === state.aimedGateCol && !state.isSailing && state.queue.length > 0;
    drawRoundedRect(ctx, gb.x, gb.y, gb.w, gb.h, 5);
    ctx.fillStyle = armed ? '#ffd257' : 'rgba(13, 52, 86, 0.9)';
    ctx.fill();
    ctx.lineWidth = armed ? 2.2 : 1.5;
    ctx.strokeStyle = armed ? '#fff8df' : '#7acaf0';
    ctx.stroke();
    drawChevron(
      ctx,
      gb.x + gb.w / 2,
      gb.y + gb.h / 2,
      'N',
      7.5,
      armed ? '#15293e' : '#bfe9ff',
      armed ? '#fff8df' : '#081b2e',
    );
  }

  // 10. Boat Queue Dock (Awaji Pier)
  drawRoundedRect(ctx, 4, QUEUE_Y - 3, WORLD_W - 8, QUEUE_H + 6, 6);
  ctx.fillStyle = 'rgba(7, 25, 43, 0.72)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255, 244, 222, 0.35)';
  ctx.stroke();

  for (const qb of queueBoxes(state.queue)) {
    const sel = qb.boatIndex === state.selectedBoatIdx && !state.isSailing;
    drawRoundedRect(ctx, qb.x, qb.y, qb.w, qb.h, 5);
    ctx.fillStyle = sel ? 'rgba(255, 210, 87, 0.95)' : 'rgba(16, 56, 92, 0.92)';
    ctx.fill();
    ctx.lineWidth = sel ? 2.2 : 1.2;
    ctx.strokeStyle = sel ? '#fff8df' : qb.boat.vip ? '#ffd257' : '#6ec2ea';
    ctx.stroke();

    const cx = qb.x + qb.w / 2;
    drawBoatSprite(ctx, qb.boat, cx, qb.y + 18, 26, 'N', 0, false);

    // Top-right charm badge
    const badgeX = qb.x + qb.w - 8;
    const badgeY = qb.y + 8;
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = '#07192b';
    ctx.fill();
    drawTraitGlyph(ctx, qb.boat.charm, badgeX, badgeY, 9.5);

    // Bottom propulsion pill (bubble vs jet)
    const propY = qb.y + qb.h - 7;
    ctx.fillStyle = qb.boat.prop === 'bubble' ? '#2596be' : '#4a5568';
    drawRoundedRect(ctx, qb.x + 4, propY - 4, qb.w - 8, 8, 3);
    ctx.fill();
    drawTraitGlyph(ctx, qb.boat.prop, cx, propY, 7);
  }

  // 11. Dragged boat following finger
  if (state.dragBoat) {
    drawBoatSprite(ctx, state.dragBoat.boat, state.dragBoat.x, state.dragBoat.y, 38, 'N', 0, true);
  }

  // 12. Floating score/event popups
  for (const pop of state.popups) {
    const p = clamp(pop.age / pop.maxAge, 0, 1);
    ctx.save();
    ctx.globalAlpha = 1 - p * p;
    txt(pop.text, pop.x, pop.y - p * 18, pop.color, 6, 'center');
    ctx.restore();
  }

  ctx.restore();
}
