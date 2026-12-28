/**
 * Canvas renderer for Shokkenki! (320x480 logical world scaled 2x to 640x960).
 * Distinct from gravity match-3: every cell is a fixed mechanical shokkenki vending button.
 * Winning buttons STAMP & LOCK in place with glowing gold bezels while unlocked cells whirl
 * in place during Sticky-Win Free Respins!
 */
import { clamp, lerp } from '../engine/draw';
import { drawBackdrop, drawCast, drawSymbol } from './art';
import {
  BASE_ROWS,
  COLS,
  H,
  JACKPOTS,
  POT_HOT,
  POT_MAX,
  REGULAR_SYMBOLS,
  SYMBOL_MAP,
  W,
  type CastId,
  type PotColor,
  type SymbolId,
} from './config';
import { t } from './i18n';
import type { BonusTile, Cabinet, Cell, LineHit } from './rules';
import { UPGRADE_MAP, type UpgradeId } from './upgrades';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Layout constants in logical world pixels (320x480). */
export const LAYOUT = {
  potsY: 27,
  potsH: 48,
  orderY: 79,
  orderH: 68,
  cabinetX: 10,
  cabinetY: 151,
  cabinetW: 300,
  cabinetH: 222,
  gridX: 18,
  gridY: 164,
  gridW: 284,
  gridH: 162,
  holdY: 332,
  holdH: 28,
  chuteY: 363,
} as const;

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'spark' | 'ticket' | 'frost';
  rot: number;
  vrot: number;
}

export interface Projectile {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t: number;
  duration: number;
  kind: 'pot' | 'orb' | 'order';
  color: string;
  symbol?: SymbolId;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface RenderState {
  time: number;
  shake: number;
  displayGrid: Cell[][];
  /** Per-column spin timer remaining (>0 means column is spinning on initial pull). */
  spinTimers: readonly number[];
  /** Cell coordinates ("r,c") currently spinning IN PLACE during a Sticky-Win Free Respin. */
  respinningKeys: ReadonlySet<string>;
  /** Cell coordinates ("r,c") STAMPED & LOCKED in place during a Sticky-Win Respin chain. */
  lockedKeys: ReadonlySet<string>;
  teaseCol: number;
  activeHits: readonly LineHit[];
  bannerText: string;
  bannerColor: string;
  bannerTimer: number;
  speechSpeaker: CastId;
  speechText: string;
  castBounce: Record<CastId, number>;
  potPulse: Record<PotColor, number>;
  /** Pulse timer per installed upgrade ID when its synergy fires on the cabinet! */
  upgradePulse: Partial<Record<UpgradeId, number>>;
  projectiles: readonly Projectile[];
  particles: readonly Particle[];
  floaters: readonly Floater[];
  bonusSpinning: boolean;
  /** True only once the cabinet has entered Broth Link bonus mode (not during base spin/respin). */
  showingBonus: boolean;
}

export function cellRect(row: number, col: number, rows: number): Rect {
  const padX = 3;
  const padY = rows > 4 ? 2 : 3;
  const areaY = rows > BASE_ROWS ? LAYOUT.gridY + 25 : LAYOUT.gridY;
  const areaH = rows > BASE_ROWS ? 174 : LAYOUT.gridH;
  const cellW = (LAYOUT.gridW - padX * (COLS - 1)) / COLS;
  const cellH = (areaH - padY * (rows - 1)) / rows;
  return {
    x: LAYOUT.gridX + col * (cellW + padX),
    y: areaY + row * (cellH + padY),
    w: cellW,
    h: cellH,
  };
}

export function holdRect(col: number): Rect {
  const padX = 3;
  const cellW = (LAYOUT.gridW - padX * (COLS - 1)) / COLS;
  return {
    x: LAYOUT.gridX + col * (cellW + padX),
    y: LAYOUT.holdY,
    w: cellW,
    h: LAYOUT.holdH,
  };
}

export function upgradeSlotRect(index: number): Rect {
  const slipX = 72;
  const slipW = W - 144;
  const barX = slipX + 5;
  const barW = slipW - 10;
  const slotGap = 3;
  const slotW = (barW - slotGap * 4) / 5;
  return {
    x: barX + index * (slotW + slotGap),
    y: LAYOUT.orderY + 36,
    w: slotW,
    h: 16,
  };
}

export function potCenter(pot: PotColor): { x: number; y: number } {
  const idx = pot === 'red' ? 0 : pot === 'blue' ? 1 : 2;
  const span = 94;
  const startX = 19;
  return { x: startX + idx * span + 44, y: LAYOUT.potsY + 23 };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size: number,
  align: CanvasTextAlign = 'center',
  shadow = '#000',
): void {
  ctx.font = `${String(size)}px "Press Start 2P", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (shadow !== '') {
    ctx.fillStyle = shadow;
    ctx.fillText(text, x + 0.8, y + 0.9);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  color: string,
  size: number,
  align: CanvasTextAlign = 'center',
  shadow = '#000',
): void {
  ctx.font = `${String(size)}px "Press Start 2P", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (shadow !== '') {
    ctx.fillStyle = shadow;
    ctx.fillText(text, x + 0.7, y + 0.8, maxWidth);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, maxWidth);
}

export function renderFrame(ctx: CanvasRenderingContext2D, cab: Cabinet, rs: RenderState): void {
  ctx.save();

  if (rs.shake > 0.01) {
    const mag = rs.shake * 4.5;
    const ox = Math.sin(rs.time * 57) * mag;
    const oy = Math.cos(rs.time * 43) * mag;
    ctx.translate(ox, oy);
  }

  drawBackdrop(ctx, W, H);
  const vig = ctx.createLinearGradient(0, 0, 0, H);
  vig.addColorStop(0, 'rgba(12, 8, 18, 0.56)');
  vig.addColorStop(0.28, 'rgba(12, 8, 18, 0.42)');
  vig.addColorStop(0.78, 'rgba(12, 8, 18, 0.50)');
  vig.addColorStop(1, 'rgba(10, 6, 14, 0.78)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  drawPots(ctx, cab, rs);
  drawOrderBar(ctx, cab, rs);
  drawCabinetFrame(ctx, cab, rs);

  if (rs.showingBonus && cab.bonus !== null) {
    drawBrothLinkBoard(ctx, cab, rs);
  } else {
    drawBaseReels(ctx, cab, rs);
    drawHoldButtons(ctx, cab, rs);
  }

  drawTicketChute(ctx, rs);
  drawProjectiles(ctx, rs);
  drawParticles(ctx, rs);
  drawBanner(ctx, rs);
  drawFloaters(ctx, rs);

  ctx.restore();
}

function drawPots(ctx: CanvasRenderingContext2D, cab: Cabinet, rs: RenderState): void {
  const specs: readonly {
    pot: PotColor;
    sym: SymbolId;
    label: string;
    fill: string;
    glow: string;
    border: string;
  }[] = [
    {
      pot: 'red',
      sym: 'orb',
      label: t('TAMA-CHAN'),
      fill: '#e63946',
      glow: '#ff857a',
      border: '#ff968a',
    },
    {
      pot: 'blue',
      sym: 'gem',
      label: t('OOMORI 2X'),
      fill: '#2580e8',
      glow: '#6dc4ff',
      border: '#8fd2ff',
    },
    {
      pot: 'gold',
      sym: 'coin',
      label: t('KAEDAMA'),
      fill: '#d99a14',
      glow: '#ffe066',
      border: '#ffe585',
    },
  ];

  const y = LAYOUT.potsY;
  const cardW = 90;
  const cardH = 38;
  const gap = 7;
  const startX = (W - (cardW * 3 + gap * 2)) / 2;

  for (let i = 0; i < specs.length; i += 1) {
    const sp = specs[i];
    if (!sp) continue;
    const x = startX + i * (cardW + gap);
    const val = cab.pots[sp.pot];
    const ratio = clamp(val / POT_MAX, 0, 1);
    const hot = val >= POT_HOT;
    const active = rs.showingBonus && (cab.bonus?.activePots.includes(sp.pot) ?? false);
    const pulse = rs.potPulse[sp.pot];

    ctx.save();
    const cx = x + cardW / 2;
    const cy = y + cardH / 2;
    if (active || hot || pulse > 0) {
      const wobble = active
        ? Math.sin(rs.time * 18 + i) * 1.4
        : hot
          ? Math.sin(rs.time * 12 + i * 2) * 0.8
          : 0;
      const sc = 1 + pulse * 0.08 + (active ? 0.03 * Math.sin(rs.time * 10) : 0);
      ctx.translate(cx + wobble, cy);
      ctx.scale(sc, sc);
      ctx.translate(-cx, -cy);
    }

    roundRect(ctx, x, y, cardW, cardH, 6);
    ctx.fillStyle = active ? '#2e1624' : '#1b1325ee';
    ctx.fill();

    if (ratio > 0) {
      ctx.save();
      roundRect(ctx, x + 2, y + 2, cardW - 4, cardH - 4, 4);
      ctx.clip();
      const fillH = (cardH - 4) * (active ? 1 : ratio);
      const grad = ctx.createLinearGradient(0, y + cardH - fillH, 0, y + cardH);
      grad.addColorStop(0, sp.glow);
      grad.addColorStop(1, sp.fill);
      ctx.globalAlpha = active ? 0.88 : hot ? 0.68 : 0.48;
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + cardH - 2 - fillH, cardW - 4, fillH);
      ctx.restore();
    }

    roundRect(ctx, x, y, cardW, cardH, 6);
    ctx.lineWidth = active ? 2.2 : hot ? 1.8 : 1.2;
    ctx.strokeStyle = active ? '#ffd84d' : hot ? sp.glow : sp.border;
    ctx.stroke();

    drawSymbol(ctx, sp.sym, x + 4, y + 5, 27);
    drawFittedText(ctx, sp.label, x + 59, y + 13, 54, '#fff7e6', 5.2, 'center');
    const statusText = active ? 'ACTIVE!' : `${String(Math.round(val))}%`;
    drawText(
      ctx,
      statusText,
      x + 59,
      y + 27,
      active ? '#ffd84d' : hot ? '#fff' : '#d8d2e8',
      active ? 5.5 : 6,
      'center',
    );
    ctx.restore();
  }

  const mqY = y + cardH + 2;
  roundRect(ctx, 14, mqY, W - 28, 10, 3);
  ctx.fillStyle = '#180d1fe6';
  ctx.fill();
  ctx.strokeStyle = '#ffd84d88';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  const tiers: readonly { key: 'mini' | 'minor' | 'major' | 'grand'; x: number }[] = [
    { key: 'mini', x: 52 },
    { key: 'minor', x: 122 },
    { key: 'major', x: 194 },
    { key: 'grand', x: 266 },
  ];
  for (const item of tiers) {
    const jp = JACKPOTS[item.key];
    const hit = rs.showingBonus && cab.bonus?.jackpotHit === item.key;
    drawFittedText(
      ctx,
      `${jp.label} ${String(jp.value)}`,
      item.x,
      mqY + 5.4,
      64,
      hit ? '#ffffff' : jp.color,
      4.5,
      'center',
    );
  }
}

function drawOrderBar(ctx: CanvasRenderingContext2D, cab: Cabinet, rs: RenderState): void {
  const y = LAYOUT.orderY;
  const h = LAYOUT.orderH;

  // Ariel (left) & Arielle (right) flank their personal Ramen Order Ticket.
  // Tama-chan pops in on the left during Red Pot Broth Link or Tama Toss!
  const leftCast: CastId =
    (rs.showingBonus && cab.bonus?.activePots.includes('red') === true) ||
    (rs.speechSpeaker === 'tama' && rs.castBounce.tama > 0)
      ? 'tama'
      : 'ariel';
  const rightCast: CastId =
    rs.speechSpeaker === 'chef' && rs.castBounce.chef > 0 ? 'chef' : 'arielle';

  const drawPortrait = (id: CastId, px: number, py: number, size: number, label: string): void => {
    const bounce = rs.castBounce[id];
    const dy = bounce > 0 ? -Math.abs(Math.sin(bounce * Math.PI * 2)) * 5 : 0;
    const isSpeaking = rs.speechSpeaker === id;

    ctx.save();
    roundRect(ctx, px, py + dy, size, size, 8);
    ctx.fillStyle = id === 'tama' ? '#4a1b24' : '#2c1928';
    ctx.fill();
    ctx.lineWidth = isSpeaking ? 2 : 1.3;
    ctx.strokeStyle = isSpeaking ? '#ffd84d' : '#ffbf7a99';
    ctx.stroke();

    ctx.save();
    roundRect(ctx, px + 1, py + dy + 1, size - 2, size - 2, 7);
    ctx.clip();
    drawCast(ctx, id, px - 1, py + dy + 1, size + 2);
    ctx.restore();

    roundRect(ctx, px + 2, py + size - 10 + dy, size - 4, 10, 3);
    ctx.fillStyle = '#140c1ad9';
    ctx.fill();
    drawFittedText(ctx, label, px + size / 2, py + size - 4.8 + dy, size - 6, '#ffe9b8', 4.5);
    ctx.restore();
  };

  const pSize = 58;
  drawPortrait(leftCast, 10, y + 4, pSize, leftCast === 'tama' ? 'TAMA' : 'ARIEL');
  drawPortrait(rightCast, W - 10 - pSize, y + 4, pSize, rightCast === 'chef' ? 'CHEF' : 'ARIELLE');

  // Crystal-clear SHOP TAB & INSTALLED MACHINE UPGRADES ticket
  const slipX = 72;
  const slipW = W - 144;
  const slipH = h - 2;
  roundRect(ctx, slipX, y + 1, slipW, slipH, 6);
  ctx.fillStyle = '#fff6e4';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#c8342b';
  ctx.stroke();

  roundRect(ctx, slipX + 2, y + 3, slipW - 4, 12, 4);
  ctx.fillStyle = '#b92624';
  ctx.fill();
  drawFittedText(
    ctx,
    `${t('GOAL')}: ¥${cab.stage.tab.toLocaleString()} · ${SYMBOL_MAP[cab.stage.special].shortLabel} 1.5X`,
    slipX + slipW / 2,
    y + 9.2,
    slipW - 8,
    '#fff4d2',
    4.6,
    'center',
    '#4d0d0c',
  );

  // Big unmistakable GOAL PROGRESS BAR
  const barX = slipX + 5;
  const barY = y + 17;
  const barW = slipW - 10;
  const barH = 16;
  const paid = cab.isStageCleared();
  const ratio = clamp(cab.shopYen / cab.stage.tab, 0, 1);
  const remaining = Math.max(0, cab.stage.tab - cab.shopYen);

  roundRect(ctx, barX, barY, barW, barH, 4);
  ctx.fillStyle = '#2a1622';
  ctx.fill();
  if (ratio > 0) {
    ctx.save();
    roundRect(ctx, barX + 1, barY + 1, barW - 2, barH - 2, 3);
    ctx.clip();
    const fillW = Math.max(6, (barW - 2) * ratio);
    const fillGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    if (paid) {
      fillGrad.addColorStop(0, '#22c55e');
      fillGrad.addColorStop(1, '#6ee7b7');
    } else {
      fillGrad.addColorStop(0, '#d97706');
      fillGrad.addColorStop(1, '#ffd84d');
    }
    ctx.fillStyle = fillGrad;
    ctx.fillRect(barX + 1, barY + 1, fillW, barH - 2);
    ctx.restore();
  }
  roundRect(ctx, barX, barY, barW, barH, 4);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = paid ? '#16a34a' : '#8c4a1c';
  ctx.stroke();

  const tabText = paid
    ? `${t('GOAL PAID!')} ¥${cab.shopYen.toLocaleString()}`
    : `¥${cab.shopYen.toLocaleString()} / ¥${cab.stage.tab.toLocaleString()} (¥${remaining.toLocaleString()} ${t('LEFT')})`;
  drawFittedText(
    ctx,
    tabText,
    barX + barW / 2,
    barY + barH / 2 + 0.5,
    barW - 8,
    paid ? '#062814' : '#ffffff',
    4.9,
    'center',
    paid ? '' : '#240b0e',
  );

  // 5-Slot INSTALLED MACHINE UPGRADES shelf (icon + compact label; tap any slot to read its rule!)
  for (let i = 0; i < 5; i += 1) {
    const slot = upgradeSlotRect(i);
    const upId = cab.upgrades[i];
    if (upId !== undefined) {
      const def = UPGRADE_MAP[upId];
      const pulse = rs.upgradePulse[upId] ?? 0;
      ctx.save();
      if (pulse > 0) {
        const sc = 1 + pulse * 0.14;
        const cx = slot.x + slot.w / 2;
        const cy = slot.y + slot.h / 2;
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);
        ctx.translate(-cx, -cy);
      }
      roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 3);
      ctx.fillStyle = pulse > 0 ? '#5a3a0e' : '#241428';
      ctx.fill();
      ctx.lineWidth = pulse > 0 ? 1.6 : 1;
      ctx.strokeStyle = pulse > 0 ? '#ffffff' : def.accent;
      ctx.stroke();
      drawSymbol(ctx, def.icon, slot.x + 1, slot.y + 3, 10);
      drawFittedText(
        ctx,
        def.shortTag,
        slot.x + 11 + (slot.w - 12) / 2,
        slot.y + slot.h / 2 + 0.5,
        slot.w - 12,
        '#ffe878',
        3.4,
        'center',
        '',
      );
      ctx.restore();
    } else {
      roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 3);
      ctx.fillStyle = '#ead8b8';
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = '#c4a678';
      ctx.stroke();
      drawText(
        ctx,
        '+',
        slot.x + slot.w / 2,
        slot.y + slot.h / 2 + 0.5,
        '#a88a5e',
        5,
        'center',
        '',
      );
    }
  }

  // Bottom live callout line inside the ticket
  drawFittedText(
    ctx,
    rs.speechText,
    slipX + slipW / 2,
    y + slipH - 6.5,
    slipW - 10,
    '#5e2418',
    4.5,
    'center',
    '',
  );
}

function drawCabinetFrame(ctx: CanvasRenderingContext2D, cab: Cabinet, rs: RenderState): void {
  const { cabinetX: x, cabinetY: y, cabinetW: w, cabinetH: h } = LAYOUT;
  const isBonus = rs.showingBonus && cab.bonus !== null;
  const isRespin = rs.lockedKeys.size > 0;

  roundRect(ctx, x, y, w, h, 10);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (isBonus) {
    grad.addColorStop(0, '#5a1338');
    grad.addColorStop(0.5, '#2b0d30');
    grad.addColorStop(1, '#1b0a26');
  } else {
    grad.addColorStop(0, '#a82222');
    grad.addColorStop(0.15, '#7c181a');
    grad.addColorStop(1, '#3b1116');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = isBonus || isRespin ? '#ffd84d' : '#e6aa42';
  ctx.stroke();

  roundRect(ctx, x + 6, y + 10, w - 12, h - 18, 6);
  ctx.fillStyle = isBonus ? '#0e0a24' : '#140f1f';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = isBonus || isRespin ? '#ffe066' : '#ffd84d88';
  ctx.stroke();

  const speed = isBonus || isRespin || rs.activeHits.length > 0 ? 14 : 3.5;
  const phase = Math.floor(rs.time * speed);
  const bulbCount = 15;
  for (let i = 0; i < bulbCount; i += 1) {
    const bx = x + 16 + (i * (w - 32)) / (bulbCount - 1);
    const lit = (i + phase) % 3 === 0;
    const color = isBonus || isRespin ? (lit ? '#ffffff' : '#ffd84d') : lit ? '#ffe57a' : '#ff7052';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(bx, y + 5, lit ? 2.1 : 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBaseReels(ctx: CanvasRenderingContext2D, cab: Cabinet, rs: RenderState): void {
  const grid = rs.displayGrid;
  const specialSym = cab.stage.special;

  if (rs.activeHits.length > 0) {
    const colors = ['#ffd84d', '#6ee7b7', '#ff7a90', '#7dd3fc'];
    ctx.save();
    for (let i = 0; i < rs.activeHits.length; i += 1) {
      const hit = rs.activeHits[i];
      if (!hit || hit.cells.length < 2) continue;
      ctx.beginPath();
      for (let idx = 0; idx < hit.cells.length; idx += 1) {
        const pair = hit.cells[idx];
        if (!pair) continue;
        const [r, c] = pair;
        const rect = cellRect(r, c, BASE_ROWS);
        const cx = rect.x + rect.w / 2;
        const cy = rect.y + rect.h / 2;
        if (idx === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      }
      ctx.strokeStyle = colors[i % colors.length] ?? '#ffd84d';
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(rs.time * 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  const analysis = cab.analyzeHolds();

  for (let c = 0; c < COLS; c += 1) {
    const held = cab.holds[c] === true;
    const colSpinning = (rs.spinTimers[c] ?? 0) > 0;
    const teasing = rs.teaseCol === c && colSpinning;

    if (held || teasing) {
      const topR = cellRect(0, c, BASE_ROWS);
      const botR = cellRect(BASE_ROWS - 1, c, BASE_ROWS);
      roundRect(ctx, topR.x - 1.5, topR.y - 1.5, topR.w + 3, botR.y + botR.h - topR.y + 3, 6);
      ctx.fillStyle = teasing ? 'rgba(255, 216, 77, 0.22)' : 'rgba(255, 216, 77, 0.14)';
      ctx.fill();
      ctx.lineWidth = teasing ? 2 : 1.5;
      ctx.strokeStyle = teasing ? ((rs.time * 14) % 2 < 1 ? '#ffffff' : '#ffd84d') : '#ffd84d';
      ctx.stroke();
    }

    for (let r = 0; r < BASE_ROWS; r += 1) {
      const cell = grid[r]?.[c];
      if (!cell) continue;
      const rect = cellRect(r, c, BASE_ROWS);
      const key = `${String(r)},${String(c)}`;
      const isLocked = rs.lockedKeys.has(key);
      const isCellSpinning = colSpinning || rs.respinningKeys.has(key);
      const isSpecial = cell.symbol === specialSym;
      const isHot = cab.isHotSlot(r, c);
      const synergyTag = analysis.boostedCells.get(key);

      drawShokkenkiButton(
        ctx,
        rect,
        cell,
        isCellSpinning,
        isLocked,
        isSpecial,
        isHot,
        synergyTag,
        rs.time,
        r,
        c,
      );
    }
  }
}

function drawShokkenkiButton(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  cell: Cell,
  spinning: boolean,
  isLocked: boolean,
  isSpecial: boolean,
  isHot: boolean,
  synergyTag: string | undefined,
  time: number,
  row: number,
  col: number,
): void {
  let sym: SymbolId = cell.symbol;
  let flipScaleY = 1;
  if (spinning) {
    // Mechanical flip-drum whirl IN PLACE (readable cadence, no falling tiles!)
    const speed = 13 + col * 1.4 + row * 1.1;
    const phase = time * speed + col * 1.7 + row * 1.3;
    const idx = Math.floor(phase) % REGULAR_SYMBOLS.length;
    sym = REGULAR_SYMBOLS[idx] ?? 'shoyu';
    flipScaleY = 0.58 + 0.42 * Math.abs(Math.cos(phase * Math.PI));
  }

  const meta = SYMBOL_MAP[sym];

  ctx.save();
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5);
  ctx.fillStyle = isLocked ? '#5a3b0f' : isHot ? '#1d2d44' : meta.tint;
  ctx.fill();

  // Backlit glossy button bevel
  roundRect(ctx, rect.x + 2, rect.y + 2, rect.w - 4, rect.h * 0.42, 3);
  ctx.fillStyle = isLocked
    ? 'rgba(255, 240, 160, 0.24)'
    : isHot
      ? 'rgba(110, 231, 255, 0.16)'
      : 'rgba(255, 255, 255, 0.09)';
  ctx.fill();

  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5);
  ctx.lineWidth = isLocked ? 2.4 : isHot ? 2 : meta.isWild || meta.pot !== undefined ? 1.8 : 1.1;
  ctx.strokeStyle = isLocked ? '#ffe878' : isHot ? '#5ce1ff' : meta.accent;
  ctx.stroke();

  // Clipped symbol icon flipping in place
  ctx.save();
  roundRect(ctx, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 4);
  ctx.clip();

  const iconSize = 38;
  const lockPulse = isLocked ? 1 + 0.08 * Math.sin(time * 20) : 1;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2 - 2;
  ctx.translate(cx, cy);
  ctx.scale(lockPulse, spinning ? flipScaleY : lockPulse);
  if (spinning) ctx.globalAlpha = 0.72;
  drawSymbol(ctx, sym, -iconSize / 2, -iconSize / 2, iconSize);
  ctx.restore();

  if (!spinning) {
    const tagY = rect.y + rect.h - 6.5;

    // Explicit top-left badge: LOCK > EGG 2X synergy > 1.5X Shop Special!
    if (isLocked) {
      roundRect(ctx, rect.x + 2, rect.y + 2, 24, 9, 2.5);
      ctx.fillStyle = '#ffe066';
      ctx.fill();
      drawText(ctx, 'LOCK', rect.x + 14, rect.y + 6.7, '#381604', 4.2, 'center', '');
    } else if (synergyTag !== undefined && cell.obstacle === null) {
      roundRect(ctx, rect.x + 2, rect.y + 2, 28, 9, 2.5);
      ctx.fillStyle = '#34d399';
      ctx.fill();
      drawFittedText(ctx, synergyTag, rect.x + 16, rect.y + 6.7, 26, '#052814', 3.8, 'center', '');
    } else if (isSpecial && cell.obstacle === null) {
      roundRect(ctx, rect.x + 2, rect.y + 2, 21, 8.5, 2.5);
      ctx.fillStyle = '#ffd84d';
      ctx.fill();
      drawText(ctx, '1.5X', rect.x + 12.5, rect.y + 6.5, '#3b1804', 3.9, 'center', '');
    }

    // Top-right badge: Wild multiplier > HOT 2X slot!
    if (cell.mult > 1) {
      roundRect(ctx, rect.x + rect.w - 20, rect.y + 2, 18, 10, 3);
      ctx.fillStyle = '#ffd84d';
      ctx.fill();
      drawText(
        ctx,
        `${String(cell.mult)}X`,
        rect.x + rect.w - 11,
        rect.y + 7.2,
        '#2a1204',
        5,
        'center',
        '',
      );
    } else if (isHot) {
      roundRect(ctx, rect.x + rect.w - 27, rect.y + 2, 25, 8.5, 2.5);
      ctx.fillStyle = '#38d9ff';
      ctx.fill();
      drawText(ctx, 'HOT2X', rect.x + rect.w - 14.5, rect.y + 6.5, '#072236', 3.7, 'center', '');
    }

    if (cell.double && !isLocked && synergyTag === undefined) {
      roundRect(ctx, rect.x + 2, rect.y + 2, 18, 10, 3);
      ctx.fillStyle = '#38a6ff';
      ctx.fill();
      drawText(ctx, '2X', rect.x + 11, rect.y + 7.2, '#ffffff', 5, 'center', '#0c2a4a');
    }

    drawFittedText(
      ctx,
      meta.shortLabel,
      rect.x + rect.w / 2,
      tagY,
      rect.w - 6,
      isLocked || meta.isWild ? '#ffe878' : meta.pot !== undefined ? '#ffd6a5' : '#fff3dc',
      4.3,
      'center',
    );
  }

  if (cell.obstacle === 'soldout') {
    roundRect(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 4);
    ctx.fillStyle = 'rgba(155, 18, 24, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 8, 12, 0.7)';
    ctx.lineWidth = 1.4;
    for (let sy = rect.y + 8; sy < rect.y + rect.h - 4; sy += 8) {
      ctx.beginPath();
      ctx.moveTo(rect.x + 3, sy);
      ctx.lineTo(rect.x + rect.w - 3, sy);
      ctx.stroke();
    }
    roundRect(ctx, rect.x + 4, rect.y + rect.h / 2 - 7, rect.w - 8, 14, 3);
    ctx.fillStyle = '#ffd84d';
    ctx.fill();
    drawFittedText(
      ctx,
      t('SOLD OUT!'),
      rect.x + rect.w / 2,
      rect.y + rect.h / 2 + 0.5,
      rect.w - 10,
      '#6a0e12',
      4.6,
      'center',
      '',
    );
  } else if (cell.obstacle === 'frost') {
    roundRect(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 4);
    ctx.fillStyle = 'rgba(116, 208, 255, 0.34)';
    ctx.fill();
    ctx.strokeStyle = '#d4f3ff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rect.x + 6, rect.y + 14);
    ctx.lineTo(rect.x + 16, rect.y + 4);
    ctx.moveTo(rect.x + rect.w - 16, rect.y + rect.h - 4);
    ctx.lineTo(rect.x + rect.w - 5, rect.y + rect.h - 15);
    ctx.stroke();
  } else if (cell.obstacle === 'steam') {
    roundRect(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 4);
    ctx.fillStyle = 'rgba(235, 240, 250, 0.44)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    const drift = Math.sin(time * 2.5 + col + row) * 3;
    ctx.beginPath();
    ctx.arc(rect.x + rect.w * 0.36 + drift, rect.y + rect.h * 0.48, 10, 0, Math.PI * 2);
    ctx.arc(rect.x + rect.w * 0.65 - drift, rect.y + rect.h * 0.54, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawHoldButtons(ctx: CanvasRenderingContext2D, cab: Cabinet, rs: RenderState): void {
  const busy = rs.spinTimers.some((v) => v > 0) || rs.lockedKeys.size > 0;
  const suggested = !busy ? cab.analyzeHolds().suggestedCols : [];
  const pulse = 0.5 + 0.5 * Math.sin(rs.time * 7);

  for (let c = 0; c < COLS; c += 1) {
    const r = holdRect(c);
    const held = cab.holds[c] === true;
    const isSuggested = !held && suggested.includes(c);
    const atCap = !held && cab.holdCount >= cab.maxHolds;

    roundRect(ctx, r.x, r.y, r.w, r.h, 5);
    ctx.fillStyle = held
      ? '#ffd84d'
      : isSuggested
        ? '#4c2d1e'
        : atCap || busy
          ? '#251c2e'
          : '#3a2234';
    ctx.fill();
    ctx.lineWidth = held ? 1.8 : isSuggested ? 1.6 : 1.1;
    ctx.strokeStyle = held
      ? '#fff7d6'
      : isSuggested
        ? pulse > 0.5
          ? '#ffd84d'
          : '#ff9f43'
        : atCap || busy
          ? '#5a4866'
          : '#f29e4c';
    ctx.stroke();

    ctx.fillStyle = held ? '#d62828' : isSuggested ? '#ffd84d' : '#55445c';
    ctx.beginPath();
    ctx.arc(r.x + 7, r.y + r.h / 2, 2.2, 0, Math.PI * 2);
    ctx.fill();

    drawFittedText(
      ctx,
      `${String(c + 1)} ${held ? t('HELD') : t('HOLD')}`,
      r.x + r.w / 2 + 3,
      r.y + r.h / 2 + 0.5,
      r.w - 13,
      held ? '#281006' : atCap || busy ? '#7b6c88' : '#ffe9c6',
      4.7,
      'center',
      held ? '' : '#000',
    );
  }
}

function drawBrothLinkBoard(ctx: CanvasRenderingContext2D, cab: Cabinet, rs: RenderState): void {
  const b = cab.bonus;
  if (!b) return;

  // Unmistakable FREE BONUS pill + Broth Link title + live respin/Yen readout
  roundRect(ctx, LAYOUT.gridX, 162, 60, 11, 3);
  ctx.fillStyle = '#ffd84d';
  ctx.fill();
  drawFittedText(ctx, t('FREE BONUS'), LAYOUT.gridX + 30, 167.7, 56, '#2c1004', 4.4, 'center', '');

  const title =
    b.activePots.length >= 3
      ? t('TRIPLE MEGA LINK!')
      : b.activePots.length === 2
        ? t('DOUBLE LINK!')
        : t('BROTH LINK!');
  drawFittedText(ctx, title, 146, 167.7, 124, '#ffe878', 5.2, 'center');

  drawFittedText(
    ctx,
    `${t('RESPINS {n}', { n: b.respinsLeft })} · +¥${b.totalWon.toLocaleString()}`,
    256,
    167.7,
    88,
    '#6ee7b7',
    4.6,
    'center',
  );

  // Plain-English 1-line rule strip right inside the bonus board so players instantly know what this grid is!
  roundRect(ctx, LAYOUT.gridX, 175, LAYOUT.gridW, 11, 3);
  ctx.fillStyle = b.finished ? '#143828' : '#261438';
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = b.finished ? '#6ee7b7' : '#ffd84d88';
  ctx.stroke();
  drawFittedText(
    ctx,
    b.finished
      ? t('BONUS COMPLETE! Tap COLLECT to add ¥ to your Tab!')
      : t('HOLD & SPIN! Prizes stick & pay ¥ into your Shop Tab!'),
    LAYOUT.gridX + LAYOUT.gridW / 2,
    180.7,
    LAYOUT.gridW - 8,
    b.finished ? '#a7f3d0' : '#fff0c8',
    4.3,
    'center',
    '',
  );

  for (let r = 0; r < b.rows; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const rect = cellRect(r, c, b.rows);
      const tile: BonusTile | null = b.cells[r]?.[c] ?? null;

      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 4);
      if (tile === null) {
        const shimmer = rs.bonusSpinning ? 0.22 + 0.18 * Math.sin(rs.time * 13 + r + c) : 0.08;
        ctx.fillStyle = `rgba(255, 190, 80, ${String(shimmer)})`;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = rs.bonusSpinning ? '#ffe066' : '#5e4570';
        ctx.stroke();

        if (rs.bonusSpinning) {
          const fakeSym: SymbolId =
            (['ticket', 'orb', 'gem', 'coin'] as const)[Math.floor(rs.time * 9 + r * 3 + c) % 4] ??
            'ticket';
          ctx.save();
          ctx.globalAlpha = 0.55;
          const s = Math.min(rect.w, rect.h) - 6;
          drawSymbol(ctx, fakeSym, rect.x + (rect.w - s) / 2, rect.y + (rect.h - s) / 2, s);
          ctx.restore();
        } else {
          // Subtle '+' slot mark so empty squares read as open prize vaults to fill
          drawText(
            ctx,
            '+',
            rect.x + rect.w / 2,
            rect.y + rect.h / 2 + 0.5,
            'rgba(255, 216, 77, 0.22)',
            5.5,
            'center',
            '',
          );
        }
        continue;
      }

      const isJp = tile.kind === 'jackpot';
      const isExtra = tile.kind === 'extra_spin';
      ctx.fillStyle = isJp ? '#5b1448' : isExtra ? '#4b340a' : tile.double ? '#13355c' : '#3a2612';
      ctx.fill();
      ctx.lineWidth = tile.fresh ? 2.2 : 1.5;
      ctx.strokeStyle = tile.fresh
        ? '#ffffff'
        : isJp
          ? '#ff85d0'
          : tile.double
            ? '#6dc4ff'
            : '#ffd84d';
      ctx.stroke();

      const iconS = Math.min(rect.w - 8, rect.h - 8, 26);
      drawSymbol(ctx, tile.symbol, rect.x + 3, rect.y + (rect.h - iconS) / 2, iconS);

      const valX = rect.x + rect.w - 4;
      const valText =
        tile.tier !== undefined
          ? JACKPOTS[tile.tier].label
          : isExtra
            ? '+SPIN'
            : `+¥${String(tile.double ? tile.value * 2 : tile.value)}`;
      drawFittedText(
        ctx,
        valText,
        valX,
        rect.y + rect.h / 2 + (tile.double ? 4 : 0.5),
        rect.w - iconS - 4,
        isJp ? '#ff9ee0' : isExtra ? '#ffe878' : '#fff5d2',
        b.rows >= 6 ? 4.4 : 5,
        'right',
      );

      if (tile.double) {
        drawText(ctx, '2X', rect.x + rect.w - 4, rect.y + 6, '#7ef0ff', 4.5, 'right');
      }
    }
  }
}

function drawTicketChute(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  const y = LAYOUT.chuteY;
  roundRect(ctx, 112, y, 96, 8, 3);
  ctx.fillStyle = '#09060c';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = rs.activeHits.length > 0 ? '#ffd84d' : '#c68d38';
  ctx.stroke();
}

function drawProjectiles(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  for (const p of rs.projectiles) {
    const u = clamp(p.t / p.duration, 0, 1);
    const arc = Math.sin(u * Math.PI) * 28;
    const x = lerp(p.fromX, p.toX, u);
    const y = lerp(p.fromY, p.toY, u) - arc;

    ctx.save();
    if (p.kind === 'orb') {
      ctx.shadowColor = '#ffd84d';
      ctx.shadowBlur = 10;
      drawSymbol(ctx, 'orb', x - 14, y - 14, 28);
    } else if (p.symbol !== undefined) {
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      drawSymbol(ctx, p.symbol, x - 10, y - 10, 20);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  for (const pt of rs.particles) {
    const alpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    if (pt.kind === 'ticket') {
      ctx.fillStyle = '#ffd84d';
      ctx.fillRect(-pt.size, -pt.size * 0.6, pt.size * 2, pt.size * 1.2);
      ctx.strokeStyle = '#9a4d08';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(-pt.size, -pt.size * 0.6, pt.size * 2, pt.size * 1.2);
      ctx.fillStyle = '#b92624';
      ctx.fillRect(-pt.size * 0.5, -1, pt.size, 2);
    } else if (pt.kind === 'frost') {
      ctx.fillStyle = '#d8f6ff';
      ctx.beginPath();
      ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
    }
    ctx.restore();
  }
}

function drawBanner(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  if (rs.bannerTimer <= 0 || rs.bannerText === '') return;
  const alpha = clamp(rs.bannerTimer * 3, 0, 1);
  const scale = 1 + 0.05 * Math.sin(rs.time * 18);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(W / 2, 246);
  ctx.scale(scale, scale);

  roundRect(ctx, -132, -19, 264, 38, 8);
  ctx.fillStyle = 'rgba(20, 8, 28, 0.92)';
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = rs.bannerColor;
  ctx.stroke();

  drawFittedText(ctx, rs.bannerText, 0, 1, 246, rs.bannerColor, 9.5, 'center');
  ctx.restore();
}

function drawFloaters(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  for (const fl of rs.floaters) {
    const u = 1 - clamp(fl.life / fl.maxLife, 0, 1);
    const alpha = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    drawFittedText(ctx, fl.text, fl.x, fl.y - u * 26, 150, fl.color, fl.size, 'center');
    ctx.restore();
  }
}
