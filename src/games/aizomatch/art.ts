/**
 * Canvas scene renderer, sprite extraction, reveal comparison, and keepsake gallery for Aizomatch!.
 */
import { clamp, img, lerp } from '../engine/draw';
import { CAST_IMG, ICONS_IMG, TOOLS_IMG, WORKSHOP_IMG } from './assets.js';
import { drawBoundCloth, drawOxidizingCloth, getClothCanvas } from './cloth';
import { t } from './i18n';
import type { DipKind, FoldKind, Recipe, ToolKind } from './rules';

export const WORLD_W = 320;
export const WORLD_H = 480;
export const SCALE = 2;

export type SenseiMood = 'teach' | 'nod' | 'hmm' | 'couple';
export type DipPhase = 'dip' | 'oxidize' | 'unfold';

export interface SwatchEntry {
  readonly recipe: Recipe;
  readonly matchPct: number | null;
}

export interface DipAnimState {
  readonly phase: DipPhase;
  readonly progress: number;
  readonly recipe: Recipe;
}

export interface SceneState {
  readonly time: number;
  readonly labMode: boolean;
  readonly target: Recipe;
  readonly current: Recipe;
  readonly lastLabDye: Recipe | null;
  readonly swatches: readonly SwatchEntry[];
  readonly mood: SenseiMood;
  readonly message: string;
  readonly orderLabel: string;
  readonly bounce: number;
  readonly dipAnim: DipAnimState | null;
}

export const workshopImg = img(WORKSHOP_IMG);
export const toolsImg = img(TOOLS_IMG);
export const iconsImg = img(ICONS_IMG);
export const castImg = img(CAST_IMG);

const TOOL_COL: Record<ToolKind, number> = {
  tube: 0,
  ribbon: 1,
  band: 2,
  string: 3,
};

const FOLD_COL: Record<FoldKind, number> = {
  flat: 0,
  pleat: 1,
  diagonal: 2,
};

const CAST_COL: Record<SenseiMood, number> = {
  teach: 0,
  nod: 1,
  hmm: 2,
  couple: 3,
};

const DIP_LABEL: Record<DipKind, string> = {
  sky: 'SKY',
  indigo: 'DEEP',
  ombre: 'OMBRE',
};

const FOLD_LABEL: Record<FoldKind, string> = {
  flat: 'FLAT',
  pleat: 'PLEAT',
  diagonal: 'DIAGONAL',
};

const VAT_BOX = { x: 214, y: 214, w: 94, h: 112 } as const;

export function swatchBox(index: number): { x: number; y: number; w: number; h: number } {
  return {
    x: 14 + index * 148,
    y: 162,
    w: 140,
    h: 36,
  };
}

export function hitTestVat(wx: number, wy: number): boolean {
  return (
    wx >= VAT_BOX.x && wx <= VAT_BOX.x + VAT_BOX.w && wy >= VAT_BOX.y && wy <= VAT_BOX.y + VAT_BOX.h
  );
}

export function hitTestSwatch(wx: number, wy: number, count: number): number | null {
  const shown = Math.min(2, count);
  for (let i = 0; i < shown; i += 1) {
    const b = swatchBox(i);
    if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h) {
      return i;
    }
  }
  return null;
}

/** Extracts one square cell from a horizontal sprite strip as a data URI for HTML buttons. */
export function extractSpriteDataUri(
  sheet: HTMLImageElement,
  col: number,
  cellSize: number,
): string | null {
  if (!sheet.complete || sheet.naturalWidth < cellSize * (col + 1)) return null;
  const off = document.createElement('canvas');
  off.width = cellSize;
  off.height = cellSize;
  const octx = off.getContext('2d');
  if (!octx) return null;
  octx.imageSmoothingEnabled = false;
  octx.drawImage(sheet, col * cellSize, 0, cellSize, cellSize, 0, 0, cellSize, cellSize);
  return off.toDataURL('image/png');
}

function drawRoundedPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke = '#fff4de',
): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(x + 2, y + 2, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x, y, w, h);
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): void {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line.length > 0 ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) break;
    } else {
      line = candidate;
    }
  }
  if (line.length > 0 && lines.length < maxLines) {
    lines.push(line);
  }
  for (let i = 0; i < lines.length; i += 1) {
    const row = lines[i];
    if (row !== undefined) {
      ctx.fillText(row, x, y + i * lineHeight);
    }
  }
}

function drawBackdrop(ctx: CanvasRenderingContext2D, time: number): void {
  if (workshopImg.complete && workshopImg.naturalWidth > 0) {
    ctx.drawImage(workshopImg, 0, 0, WORLD_W, WORLD_H);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, '#3a291d');
    grad.addColorStop(0.45, '#593e28');
    grad.addColorStop(0.46, '#8f6037');
    grad.addColorStop(1, '#2c1e15');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  // Subtle warm lantern shimmer & soft darkening behind UI readability areas
  const glow = 0.08 + Math.sin(time * 2.2) * 0.025;
  const g = ctx.createRadialGradient(90, 48, 8, 90, 48, 120);
  g.addColorStop(0, `rgba(255, 224, 148, ${glow.toFixed(3)})`);
  g.addColorStop(1, 'rgba(255, 224, 148, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD_W, 180);

  // Subtle vignette over lower control dock area
  ctx.fillStyle = 'rgba(10, 18, 34, 0.58)';
  ctx.fillRect(0, 336, WORLD_W, WORLD_H - 336);
}

function drawHangingCloth(ctx: CanvasRenderingContext2D, state: SceneState): void {
  const displayRecipe = state.labMode ? (state.lastLabDye ?? state.current) : state.target;
  const headerText = state.labMode
    ? state.lastLabDye !== null
      ? t('YOUR LAST DYE')
      : t('FREE LAB')
    : t('TARGET PATTERN');

  // Bamboo drying pole across top-left
  ctx.fillStyle = '#a98448';
  ctx.strokeStyle = '#24180e';
  ctx.lineWidth = 1.4;
  ctx.fillRect(10, 36, 186, 6);
  ctx.strokeRect(10, 36, 186, 6);
  // Bamboo segment joints
  ctx.strokeStyle = '#6c5126';
  for (let bx = 38; bx < 190; bx += 38) {
    ctx.beginPath();
    ctx.moveTo(bx, 36);
    ctx.lineTo(bx, 42);
    ctx.stroke();
  }

  // Hanging tenugui cloth with gentle workshop breeze sway
  const sway = Math.sin(state.time * 1.9) * 2.2;
  const cx = 18;
  const cy = 42;
  const cw = 170;
  const ch = 76;

  ctx.save();
  ctx.translate(cx + cw * 0.5, cy);
  ctx.rotate(sway * 0.008);

  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(-cw * 0.5 + 3, 4, cw, ch);

  // White woven frame border + cloth
  ctx.fillStyle = '#fff4de';
  ctx.fillRect(-cw * 0.5 - 2, 0, cw + 4, ch + 4);
  if (state.labMode && state.lastLabDye === null) {
    drawOxidizingCloth(ctx, state.current, -cw * 0.5, 2, cw, ch, 1);
  } else {
    ctx.drawImage(getClothCanvas(displayRecipe, 120, 56), -cw * 0.5, 2, cw, ch);
  }
  ctx.strokeStyle = '#18141c';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-cw * 0.5 - 2, 0, cw + 4, ch + 4);

  // Wooden clothespins
  ctx.fillStyle = '#d9b578';
  ctx.strokeStyle = '#24180e';
  ctx.lineWidth = 1.1;
  ctx.fillRect(-cw * 0.34, -8, 6, 13);
  ctx.strokeRect(-cw * 0.34, -8, 6, 13);
  ctx.fillRect(cw * 0.34 - 6, -8, 6, 13);
  ctx.strokeRect(cw * 0.34 - 6, -8, 6, 13);
  ctx.restore();

  // Small pill tag at top of hanging cloth
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const tagW = Math.min(168, ctx.measureText(headerText).width + 10);
  ctx.fillStyle = state.labMode ? '#1e4a43' : '#10244d';
  ctx.fillRect(18, 24, tagW, 12);
  ctx.strokeStyle = '#ffd257';
  ctx.lineWidth = 1;
  ctx.strokeRect(18, 24, tagW, 12);
  ctx.fillStyle = '#ffd257';
  ctx.fillText(headerText, 23, 30.5);
}

function drawMasterPortrait(ctx: CanvasRenderingContext2D, state: SceneState): void {
  const px = 208;
  const py = 28;
  const pw = 100;
  const ph = 92;

  // Framed portrait backdrop matching workshop wall
  drawRoundedPanel(ctx, px, py, pw, ph, '#203152', '#ffd257');

  const bob = Math.sin(state.time * 2.5) * 1.3;
  if (castImg.complete && castImg.naturalWidth >= 384) {
    const col = CAST_COL[state.mood];
    ctx.drawImage(castImg, col * 96, 0, 96, 96, px + 4, py + 2 + bob, pw - 8, ph - 4);
  } else {
    ctx.fillStyle = '#3b5998';
    ctx.fillRect(px + 6, py + 6, pw - 12, ph - 12);
  }

  // Tiny order pill below portrait edge
  ctx.font = '5.5px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0d1b38';
  ctx.fillRect(px + 4, py + ph - 13, pw - 8, 11);
  ctx.fillStyle = '#fff4de';
  ctx.fillText(state.orderLabel, px + pw * 0.5, py + ph - 7.5);
}

function drawInstructionBanner(ctx: CanvasRenderingContext2D, state: SceneState): void {
  drawRoundedPanel(ctx, 10, 124, 300, 32, 'rgba(13, 28, 60, 0.92)', '#ffd257');
  ctx.font = '6.5px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#fff4de';
  drawWrappedText(ctx, state.message, 18, 131, 284, 10.5, 2);
}

function drawSwatchStrip(ctx: CanvasRenderingContext2D, state: SceneState): void {
  // Clothesline wire
  ctx.strokeStyle = '#d9c598';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(8, 165);
  ctx.lineTo(312, 165);
  ctx.stroke();

  for (let i = 0; i < 2; i += 1) {
    const b = swatchBox(i);
    const entry = state.swatches[i];
    if (!entry) {
      ctx.fillStyle = 'rgba(15, 26, 48, 0.42)';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = 'rgba(255, 244, 222, 0.32)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.setLineDash([]);
      continue;
    }

    drawRoundedPanel(ctx, b.x, b.y, b.w, b.h, 'rgba(16, 33, 66, 0.92)', '#9fd8ff');
    // Mini cloth preview
    ctx.drawImage(getClothCanvas(entry.recipe, 56, 28), b.x + 4, b.y + 4, 54, 28);
    ctx.strokeStyle = '#fff4de';
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x + 4, b.y + 4, 54, 28);

    // Tiny recipe tags
    ctx.font = '5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#fff4de';
    ctx.fillText(t(FOLD_LABEL[entry.recipe.fold]), b.x + 62, b.y + 6);
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText(t(DIP_LABEL[entry.recipe.dip]), b.x + 62, b.y + 15);

    // Match pill
    if (entry.matchPct !== null) {
      ctx.fillStyle =
        entry.matchPct >= 99 ? '#8fd14f' : entry.matchPct >= 70 ? '#ffd257' : '#ff8c7a';
      ctx.fillText(`${String(entry.matchPct)}%`, b.x + 62, b.y + 25);
    }

    // Tiny tool icons strip on bottom-right
    if (toolsImg.complete && toolsImg.naturalWidth >= 256) {
      entry.recipe.tools.forEach((tool, ti) => {
        const col = TOOL_COL[tool];
        ctx.drawImage(toolsImg, col * 64, 0, 64, 64, b.x + 124 - ti * 13, b.y + 20, 12, 12);
      });
    }
  }
}

function drawWorkbench(ctx: CanvasRenderingContext2D, state: SceneState): void {
  // Subtle framed cedar mat area on left half
  ctx.fillStyle = 'rgba(28, 17, 10, 0.36)';
  ctx.fillRect(12, 206, 194, 122);
  ctx.strokeStyle = 'rgba(255, 224, 166, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(12, 206, 194, 122);

  // Active bound cloth on bench (hidden while dipping into vat)
  if (state.dipAnim === null) {
    drawBoundCloth(ctx, 109, 260, 162, 78, state.current, state.time, state.bounce);
  }

  // Recipe tag chip at bottom of workbench
  ctx.font = '5.5px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const foldTxt = t(FOLD_LABEL[state.current.fold]);
  const dipTxt = t(DIP_LABEL[state.current.dip]);
  const countTxt = `${String(state.current.tools.length)}T`;
  ctx.fillStyle = 'rgba(13, 28, 60, 0.85)';
  ctx.fillRect(20, 308, 178, 14);
  ctx.fillStyle = '#ffd257';
  ctx.fillText(`${foldTxt} · ${dipTxt} · ${countTxt}`, 109, 315.5);
}

function drawVat(ctx: CanvasRenderingContext2D, state: SceneState): void {
  const { x, y, w, h } = VAT_BOX;

  // Highlight glow when ready to dip
  const pulse = 0.25 + Math.sin(state.time * 4) * 0.12;
  ctx.fillStyle = `rgba(110, 190, 255, ${pulse.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(x + w * 0.5, y + h * 0.56, w * 0.52, h * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();

  if (iconsImg.complete && iconsImg.naturalWidth >= 256) {
    ctx.drawImage(iconsImg, 3 * 64, 0, 64, 64, x, y + 6, w, h - 12);
  } else {
    ctx.fillStyle = '#8b6e3f';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + h * 0.58, 38, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f2858';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + h * 0.42, 30, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated indigo vat foam shimmer ("ai no hana")
  const fx = x + w * 0.5;
  const fy = y + 34;
  ctx.strokeStyle = 'rgba(159, 216, 255, 0.55)';
  ctx.lineWidth = 1.2;
  const r = 10 + ((state.time * 12) % 16);
  ctx.globalAlpha = 1 - (r - 10) / 16;
  ctx.beginPath();
  ctx.ellipse(fx, fy, r, r * 0.42, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Label badge
  ctx.font = '5.5px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(13, 28, 60, 0.9)';
  ctx.fillRect(x + 6, y + h - 16, w - 12, 13);
  ctx.strokeStyle = '#9fd8ff';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 6, y + h - 16, w - 12, 13);
  ctx.fillStyle = '#ffd257';
  ctx.fillText(t('DYE CLOTH!'), x + w * 0.5, y + h - 9.5);
}

function drawDipAnimation(ctx: CanvasRenderingContext2D, anim: DipAnimState, time: number): void {
  const vx = VAT_BOX.x + VAT_BOX.w * 0.5;
  const vy = VAT_BOX.y + 34;
  const p = clamp(anim.progress, 0, 1);

  if (anim.phase === 'dip') {
    // Bound cloth arcs from workbench into indigo vat
    const cx = lerp(109, vx, p);
    const cy = lerp(260, vy + 18, p * p) - Math.sin(p * Math.PI) * 56;
    ctx.save();
    ctx.globalAlpha = p < 0.8 ? 1 : 1 - (p - 0.8) / 0.2;
    drawBoundCloth(ctx, cx, cy, lerp(140, 74, p), lerp(68, 36, p), anim.recipe, time, 0);
    ctx.restore();

    // Water splash droplets
    if (p > 0.58) {
      const sp = (p - 0.58) / 0.42;
      ctx.fillStyle = '#9fd8ff';
      for (let i = 0; i < 8; i += 1) {
        const ang = (i / 8) * Math.PI * 2 + sp;
        const dist = sp * 28;
        ctx.beginPath();
        ctx.arc(
          vx + Math.cos(ang) * dist,
          vy + Math.sin(ang) * dist * 0.45 - sp * 10,
          2.5,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  } else if (anim.phase === 'oxidize') {
    // Lift cloth up out of the vat as fresh emerald-teal shifts into Awa indigo blue!
    const liftY = lerp(vy + 8, 224, p);
    const liftX = lerp(vx, 160, p);
    const w = lerp(92, 198, p);
    const h = lerp(44, 92, p);

    ctx.fillStyle = '#fff4de';
    ctx.fillRect(liftX - w * 0.5 - 3, liftY - h * 0.5 - 3, w + 6, h + 6);
    drawOxidizingCloth(ctx, anim.recipe, liftX - w * 0.5, liftY - h * 0.5, w, h, p);
    ctx.strokeStyle = '#ffd257';
    ctx.lineWidth = 2;
    ctx.strokeRect(liftX - w * 0.5 - 3, liftY - h * 0.5 - 3, w + 6, h + 6);

    // Rising oxidation sparkle motes
    ctx.fillStyle = '#b9f3d9';
    for (let i = 0; i < 10; i += 1) {
      const mx = liftX + Math.sin(i * 2.1 + time * 4) * (w * 0.46);
      const my = liftY + h * 0.4 - ((p * 90 + i * 19) % 80);
      ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
    }
  } else {
    // Unfold wide triumph reveal
    const cx = 160;
    const cy = 224;
    const w = lerp(198, 232, Math.sin(p * Math.PI * 0.5));
    const h = lerp(92, 108, Math.sin(p * Math.PI * 0.5));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.fillRect(cx - w * 0.5 + 3, cy - h * 0.5 + 4, w, h);
    ctx.fillStyle = '#fff4de';
    ctx.fillRect(cx - w * 0.5 - 3, cy - h * 0.5 - 3, w + 6, h + 6);
    ctx.drawImage(getClothCanvas(anim.recipe, 120, 56), cx - w * 0.5, cy - h * 0.5, w, h);
    ctx.strokeStyle = '#ffd257';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(cx - w * 0.5 - 3, cy - h * 0.5 - 3, w + 6, h + 6);
  }
}

export function renderScene(ctx: CanvasRenderingContext2D, state: SceneState): void {
  ctx.imageSmoothingEnabled = false;
  drawBackdrop(ctx, state.time);
  drawHangingCloth(ctx, state);
  drawMasterPortrait(ctx, state);
  drawInstructionBanner(ctx, state);
  drawSwatchStrip(ctx, state);
  drawWorkbench(ctx, state);
  drawVat(ctx, state);

  if (state.dipAnim !== null) {
    drawDipAnimation(ctx, state.dipAnim, state.time);
  }
}

/** Side-by-side target vs dyed tenugui comparison for the #reveal overlay. */
export function drawRevealComparison(
  canvas: HTMLCanvasElement,
  target: Recipe,
  attempt: Recipe,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0d1b38';
  ctx.fillRect(0, 0, w, h);

  const half = (w - 24) / 2;
  const clothH = h - 30;

  ctx.font = '10px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  // Target
  ctx.fillStyle = '#ffd257';
  ctx.fillText(t('TARGET PATTERN'), 8 + half * 0.5, 6);
  ctx.fillStyle = '#fff4de';
  ctx.fillRect(6, 22, half + 4, clothH + 4);
  ctx.drawImage(getClothCanvas(target, 120, 56), 8, 24, half, clothH);

  // Player cloth
  const rx = 16 + half;
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText(t('YOUR CLOTH'), rx + half * 0.5, 6);
  ctx.fillStyle = '#fff4de';
  ctx.fillRect(rx - 2, 22, half + 4, clothH + 4);
  ctx.drawImage(getClothCanvas(attempt, 120, 56), rx, 24, half, clothH);
}

/** Draws up to 6 keepsake dyed tenugui cloths on the graduation gallery canvas. */
export function drawKeepsakeGallery(canvas: HTMLCanvasElement, recipes: readonly Recipe[]): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0d1b38';
  ctx.fillRect(0, 0, w, h);

  const items = recipes.slice(-6);
  if (items.length === 0) return;

  const cols = Math.min(3, Math.max(1, items.length));
  const rows = Math.ceil(items.length / cols);
  const pad = 8;
  const cellW = (w - pad * (cols + 1)) / cols;
  const cellH = (h - pad * (rows + 1)) / rows;

  items.forEach((recipe, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (cellW + pad);
    const y = pad + row * (cellH + pad);
    ctx.fillStyle = '#fff4de';
    ctx.fillRect(x - 1, y - 1, cellW + 2, cellH + 2);
    ctx.drawImage(getClothCanvas(recipe, 120, 56), x, y, cellW, cellH);
  });
}

export function foldSpriteCol(fold: FoldKind): number {
  return FOLD_COL[fold];
}

export function toolSpriteCol(tool: ToolKind): number {
  return TOOL_COL[tool];
}
