// signsekai: 320x216 SNES scene renderer (SCALE=2 on 640x432 canvas) — layered 3D Osaka signs,
// rival storefronts, Y-sorted street crowd, active promos, popups & market-share tug-of-war bar.

import { clamp, pixelPainter, textPainter } from '../engine/draw';
import { DEAL_IDS, FOOD_IDS, FOODS, SIGNS, type FoodId, type SignId } from './catalog';
import { t } from './i18n';
import {
  computeShopStats,
  type GameState,
  type RivalState,
  type Shopper,
  type ShopStats,
} from './rules';

export const W = 320;
export const H = 216;
export const SCALE = 2;

export const SIGN_CELL = 128;
export const CAST_CELL = 64;
export const FOOD_CELL = 48;

export const BILLIKEN_HIT = { x: 198, y: 138, w: 42, h: 46 } as const;

export interface SignsekaiSprites {
  street: HTMLImageElement;
  signs: HTMLImageElement;
  cast: HTMLImageElement;
  food: HTMLImageElement;
}

export interface Popup {
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export interface VisualState {
  game: GameState;
  sprites?: SignsekaiSprites;
  popups: readonly Popup[];
  sparks: readonly Spark[];
  reduceMotion: boolean;
}

interface SignAnchor {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SIGN_ANCHORS: Readonly<Record<SignId, SignAnchor>> = {
  nebuta: { x: 122, y: 40, w: 76, h: 56 },
  octopus: { x: 126, y: 82, w: 68, h: 46 },
  kanji_board: { x: 91, y: 86, w: 38, h: 35 },
  tako_king: { x: 191, y: 85, w: 38, h: 36 },
  lanterns: { x: 70, y: 140, w: 37, h: 38 },
  billiken: { x: 207, y: 143, w: 31, h: 35 },
};

const SIGN_ORDER: readonly SignId[] = [
  'nebuta',
  'kanji_board',
  'tako_king',
  'octopus',
  'lanterns',
  'billiken',
];

function drawSignCell(
  ctx: CanvasRenderingContext2D,
  sprites: SignsekaiSprites | undefined,
  col: number,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (sprites === undefined || !sprites.signs.complete || sprites.signs.naturalWidth === 0) {
    return;
  }
  ctx.drawImage(
    sprites.signs,
    col * SIGN_CELL,
    0,
    SIGN_CELL,
    SIGN_CELL,
    Math.round(x),
    Math.round(y),
    Math.round(w),
    Math.round(h),
  );
}

function drawCastCell(
  ctx: CanvasRenderingContext2D,
  sprites: SignsekaiSprites | undefined,
  col: number,
  cx: number,
  bottomY: number,
  size: number,
  flipX: boolean,
): void {
  if (sprites === undefined || !sprites.cast.complete || sprites.cast.naturalWidth === 0) {
    return;
  }
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(bottomY));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(
    sprites.cast,
    col * CAST_CELL,
    0,
    CAST_CELL,
    CAST_CELL,
    Math.round(-size / 2),
    -size,
    size,
    size,
  );
  ctx.restore();
}

function drawFoodCell(
  ctx: CanvasRenderingContext2D,
  sprites: SignsekaiSprites | undefined,
  col: number,
  x: number,
  y: number,
  size: number,
): void {
  if (sprites === undefined || !sprites.food.complete || sprites.food.naturalWidth === 0) {
    return;
  }
  ctx.drawImage(
    sprites.food,
    col * FOOD_CELL,
    0,
    FOOD_CELL,
    FOOD_CELL,
    Math.round(x),
    Math.round(y),
    size,
    size,
  );
}

function drawBackdrop(ctx: CanvasRenderingContext2D, v: VisualState): void {
  const px = pixelPainter(ctx);
  const { sprites, game, reduceMotion } = v;
  if (sprites !== undefined && sprites.street.complete && sprites.street.naturalWidth > 0) {
    ctx.drawImage(sprites.street, 0, 0, W, H);
  } else {
    px('#17142b', 0, 0, W, 178);
    px('#3c3648', 0, 178, W, 38);
  }

  // Subtle animated night shimmer on Tsutenkaku neon & stars
  const pulse = reduceMotion ? 0 : Math.floor(game.animClock * 4) % 4;
  const starColors = ['#ffe59e', '#8ce8ff', '#ff92d0', '#ffffff'];
  const c0 = starColors[pulse] ?? '#ffe59e';
  const c1 = starColors[(pulse + 2) % 4] ?? '#8ce8ff';
  px(c0, 159, 17, 2, 2); // Tsutenkaku pinnacle beacon
  px(c1, 153, 30, 14, 1); // tower gallery neon stripe
  if (!reduceMotion && Math.floor(game.animClock * 2) % 2 === 0) {
    px('#fff4df', 44, 14, 1, 1);
    px('#fff4df', 262, 19, 1, 1);
    px('#9fe3ff', 108, 22, 1, 1);
    px('#ffd257', 214, 12, 1, 1);
  }
}

function drawSoftGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rgb: string,
  alpha: number,
): void {
  const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius);
  grad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(2)})`);
  grad.addColorStop(0.58, `rgba(${rgb}, ${(alpha * 0.42).toFixed(2)})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawRivalShop(ctx: CanvasRenderingContext2D, v: VisualState, rival: RivalState): void {
  const px = pixelPainter(ctx);
  const txt = textPainter(ctx);
  const { game, sprites, reduceMotion } = v;
  const isLeft = rival.side === 'left';
  const bayX = isLeft ? 18 : 244;
  const bayW = 58;

  if (!rival.open) {
    // Closed metal shutter across vacant rival shop doorway
    for (let sy = 128; sy < 172; sy += 4) {
      px(sy % 8 === 0 ? '#272436' : '#1b1826', bayX, sy, bayW, 3);
      px('#110f1a', bayX, sy + 3, bayW, 1);
    }
    px('#120e1c', bayX + 4, 145, bayW - 8, 12);
    txt(t('CLOSED'), bayX + bayW / 2, 148, '#8d87a8', 5, 'center');
    return;
  }

  // Soft interior doorway light + lintel accent for open rival
  drawSoftGlow(ctx, bayX + bayW / 2, 150, 28, isLeft ? '255, 168, 72' : '72, 210, 255', 0.22);
  px(isLeft ? '#ffb65c' : '#58e3ff', bayX + 10, 127, bayW - 20, 1);

  // Rival 3D Sign (Daruma col 6, Showa col 7), scaled by signLevel
  const col = isLeft ? 6 : 7;
  const size = rival.signLevel === 3 ? 54 : rival.signLevel === 2 ? 46 : 40;
  const centerX = isLeft ? 48 : 274;
  const signX = Math.round(centerX - size / 2);
  const signY = Math.round(132 - size);
  drawSignCell(ctx, sprites, col, signX, signY, size, size);

  // Upgraded rival marquee border dots for Level 2/3
  if (rival.signLevel >= 2) {
    const chase = reduceMotion ? 0 : Math.floor(game.animClock * 6) % 2;
    const dotCol = isLeft ? '#ff5b42' : '#4ce5ff';
    const insetY = isLeft ? 5 : 3;
    for (let i = 0; i < 6; i += 1) {
      const lit = (i + chase) % 2 === 0;
      const dx = signX + 6 + Math.round(((size - 14) * i) / 5);
      px(lit ? dotCol : '#4a2a2a', dx, signY + insetY, 2, 2);
      px(lit ? '#ffe26a' : '#4a2a2a', dx, signY + size - insetY - 2, 2, 2);
    }
  }

  // Active Rival Ad Blitz spotlight & alert tag
  if (rival.adTimer > 0 && game.dealTimers.counter_ad <= 0) {
    const flash = reduceMotion || Math.floor(game.animClock * 8) % 2 === 0;
    drawSoftGlow(ctx, centerX, 118, 44, isLeft ? '255, 82, 58' : '64, 216, 255', 0.24);
    px('#140b12', centerX - 24, Math.max(4, signY - 12), 48, 11);
    px(isLeft ? '#ff5a4f' : '#4ce5ff', centerX - 23, Math.max(5, signY - 11), 46, 9);
    txt(
      t('RIVAL AD'),
      centerX,
      Math.max(7, signY - 9),
      flash ? '#ffffff' : '#140b12',
      4.5,
      'center',
    );
  }

  // Megaphone tout pacing on sidewalk when rival is advertising
  if (rival.toutActive) {
    const bob = reduceMotion ? 0 : Math.abs(Math.round(Math.sin(game.animClock * 7) * 1.5));
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(Math.round(rival.toutX - 6), 179, 12, 3);
    drawCastCell(ctx, sprites, 5, rival.toutX, 181 - bob, 26, !isLeft);
    if (rival.adTimer > 0 && game.dealTimers.counter_ad <= 0) {
      const wave = reduceMotion ? 0 : Math.floor(game.animClock * 6) % 2;
      const sx = isLeft ? rival.toutX + 12 : rival.toutX - 15;
      px('#ff5a4f', sx, 162 - wave, 3, 2);
      px('#ffd257', sx + (isLeft ? 4 : -4), 160 + wave, 3, 2);
    }
  }
}

function drawPlayerStall(ctx: CanvasRenderingContext2D, v: VisualState, stats: ShopStats): void {
  const px = pixelPainter(ctx);
  const txt = textPainter(ctx);
  const { game, sprites, reduceMotion } = v;

  // Hotspot radial aura behind our stall
  if (game.hotspot >= 55) {
    const alpha = clamp((game.hotspot - 45) / 140, 0.08, 0.28);
    drawSoftGlow(ctx, 160, 122, 72, '255, 206, 86', alpha);
  }

  // Counter-blitz spotlight burst
  if (game.dealTimers.counter_ad > 0) {
    drawSoftGlow(ctx, 160, 112, 82, '255, 232, 120', 0.22);
  }

  // Ariel & Arielle cooking/waving behind the counter window (y=134..161)
  const bobA = reduceMotion ? 0 : Math.round(Math.sin(game.animClock * 4.5));
  const bobB = reduceMotion ? 0 : Math.round(Math.cos(game.animClock * 4.2));
  const cheerLift = game.calloutPulse > 0 && !reduceMotion ? -2 : 0;
  drawCastCell(ctx, sprites, 0, 126, 161 + bobA + cheerLift, 26, false);
  drawCastCell(ctx, sprites, 1, 186, 161 + bobB + cheerLift, 26, false);

  // Wooden counter top edge framing Ariel & Arielle's waist cleanly
  px('#5a3520', 102, 158, 116, 4);
  px('#8c5634', 102, 159, 116, 1);

  // Display owned Osaka food plates along counter ledge (y=147..161)
  const ownedFoods = FOOD_IDS.filter((id) => game.foods[id]);
  const plateSlots: readonly number[] = [139, 151, 163, 175, 198, 111];
  for (let i = 0; i < ownedFoods.length; i += 1) {
    const id: FoodId | undefined = ownedFoods[i];
    const slotX = plateSlots[i];
    if (id !== undefined && slotX !== undefined) {
      drawFoodCell(ctx, sprites, FOODS[id].spriteCol, slotX, 146, 14);
    }
  }
  if (game.drinkCombo) {
    drawFoodCell(ctx, sprites, FOODS.master_sauce.spriteCol, 153, 143, 13);
  }

  // Mount every owned 3D sign onto the player stall facade
  for (const id of SIGN_ORDER) {
    const lv = game.signs[id];
    if (lv === 0) continue;
    const def = SIGNS[id];
    const anchor = SIGN_ANCHORS[id];
    if (lv === 2) {
      // Soft radial neon aura behind upgraded LV2 sign
      drawSoftGlow(
        ctx,
        anchor.x + anchor.w / 2,
        anchor.y + anchor.h / 2,
        Math.round(Math.max(anchor.w, anchor.h) * 0.65),
        '255, 220, 102',
        0.24,
      );
    }
    drawSignCell(ctx, sprites, def.spriteCol, anchor.x, anchor.y, anchor.w, anchor.h);
    if (lv === 2) {
      const tick = reduceMotion ? 0 : Math.floor(game.animClock * 7) % 3;
      for (let i = 0; i < 4; i += 1) {
        const bx = anchor.x + 4 + Math.round(((anchor.w - 10) * i) / 3);
        const lit = (i + tick) % 3 === 0;
        px(lit ? '#fff6a8' : '#ffb838', bx, anchor.y + 1, 2, 2);
        px(lit ? '#66f0ff' : '#ff7b3b', bx, anchor.y + anchor.h - 3, 2, 2);
      }
    }
  }

  // Golden Billiken interactive shimmer cue when ready to rub
  if (game.signs.billiken >= 1 && game.billikenCooldown <= 0) {
    const glint = reduceMotion ? 0 : Math.floor(game.animClock * 4) % 2;
    px('#fff8b0', 216 + glint * 6, 150 - glint * 3, 2, 2);
    px('#ffd257', 225 - glint * 4, 162, 2, 2);
  }

  // Active Deals bunting across awning lip
  const activeTimed = DEAL_IDS.filter((d) => d !== 'drink_combo' && game.dealTimers[d] > 0);
  if (activeTimed.length > 0) {
    const flagCols = ['#ffd257', '#ff5e4d', '#58e3ff', '#92ec64'];
    for (let x = 98; x < 220; x += 8) {
      const idx = Math.floor(x / 8) % flagCols.length;
      px(flagCols[idx] ?? '#ffd257', x, 123, 5, 3);
    }
  }

  // Tourist Trap warning flash on storefront
  if (stats.touristTrapActive) {
    const blink = reduceMotion || Math.floor(game.animClock * 5) % 2 === 0;
    if (blink) {
      px('#20080c', 124, 113, 72, 10);
      px('#e23b4e', 125, 114, 70, 8);
      txt(t('TRAP!'), 160, 116, '#fff4df', 5, 'center');
    }
  }

  // Callout expanding sound ring
  if (game.calloutPulse > 0) {
    const prog = 1 - game.calloutPulse / 1.8;
    const radius = Math.round(18 + prog * 48);
    ctx.strokeStyle = `rgba(255, 226, 98, ${(1 - prog).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(160, 148, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawShopper(ctx: CanvasRenderingContext2D, v: VisualState, s: Shopper): void {
  const px = pixelPainter(ctx);
  const txt = textPainter(ctx);
  const { sprites, reduceMotion } = v;
  const col = s.kind === 'vip' ? 4 : s.kind === 'tourist' ? 2 : 3;
  const moving = s.stage === 'stroll' || s.stage === 'leave';
  const bob = moving && !reduceMotion ? Math.abs(Math.round(Math.sin(s.walkPhase) * 1.5)) : 0;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(Math.round(s.x - 6), Math.round(s.y - 2), 12, 3);

  drawCastCell(ctx, sprites, col, s.x, s.y - bob, 26, s.dir < 0);

  // Queue wait meter if queued at player stall
  if (s.stage === 'queue') {
    const ratio = clamp(1 - s.waitTimer / s.maxWait, 0, 1);
    const barColor = ratio > 0.5 ? '#8fd14f' : ratio > 0.25 ? '#ffd257' : '#ff5e4d';
    px('#140c16', s.x - 7, s.y - 29, 14, 4);
    if (ratio > 0) {
      px(barColor, s.x - 6, s.y - 28, Math.max(1, Math.round(12 * ratio)), 2);
    }
  } else if (s.kind === 'vip' && s.stage !== 'leave') {
    px('#ffd257', s.x - 2, s.y - 29, 4, 3);
  } else if (s.mood === 'pricey' || s.mood === 'trap') {
    px('#ff5e4d', s.x - 4, s.y - 29, 8, 6);
    txt('!', s.x, s.y - 28, '#fff', 4.5, 'center');
  } else if (s.mood === 'viral') {
    px('#ffd257', s.x - 4, s.y - 29, 8, 6);
    txt('★', s.x, s.y - 28, '#1c1014', 4.5, 'center');
  }
}

function drawMarketShareBar(ctx: CanvasRenderingContext2D, stats: ShopStats): void {
  const px = pixelPainter(ctx);
  const txt = textPainter(ctx);
  const barX = 6;
  const barY = 207;
  const barW = W - 12; // 308
  const barH = 8;

  px('#120a14', barX - 1, barY - 1, barW + 2, barH + 2);

  const total = stats.leftPull + stats.playerPull + stats.rightPull + stats.walkWeight;
  const leftW = total > 0 ? Math.round((stats.leftPull / total) * barW) : 0;
  const playerW = total > 0 ? Math.max(4, Math.round((stats.playerPull / total) * barW)) : barW;
  const rightW = total > 0 ? Math.round((stats.rightPull / total) * barW) : 0;
  const restW = Math.max(0, barW - leftW - playerW - rightW);

  let cursor = barX;
  if (leftW > 0) {
    px('#e04646', cursor, barY, leftW, barH);
    cursor += leftW;
  }
  px('#ffd257', cursor, barY, Math.min(playerW, barX + barW - cursor), barH);
  cursor += playerW;
  if (restW > 0) {
    px('#3c3754', cursor, barY, Math.min(restW, barX + barW - cursor), barH);
    cursor += restW;
  }
  if (rightW > 0 && cursor < barX + barW) {
    px('#39b8e6', cursor, barY, barX + barW - cursor, barH);
  }

  txt(`${t('SHARE %')} ${String(stats.sharePct)}%`, W / 2, barY + 1, '#fff8e8', 5, 'center');
}

export function drawScene(ctx: CanvasRenderingContext2D, v: VisualState): void {
  const px = pixelPainter(ctx);
  const txt = textPainter(ctx);
  const stats = computeShopStats(v.game);

  drawBackdrop(ctx, v);
  drawRivalShop(ctx, v, v.game.leftRival);
  drawRivalShop(ctx, v, v.game.rightRival);
  drawPlayerStall(ctx, v, stats);

  // Y-sorted walking & queuing shoppers
  const sorted = [...v.game.shoppers].sort((a, b) => a.y - b.y);
  for (const s of sorted) {
    drawShopper(ctx, v, s);
  }

  // Sparks
  for (const sp of v.sparks) {
    px(sp.color, sp.x, sp.y, sp.size, sp.size);
  }

  // Floating popups
  for (const pop of v.popups) {
    txt(pop.text, pop.x, pop.y, pop.color, 5.5, 'center');
  }

  drawMarketShareBar(ctx, stats);
}
