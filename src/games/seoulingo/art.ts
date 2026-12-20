// seoulingo: 160x240 scene renderer (4x on 640x960 canvas) — SNES sprites (Seoul venues, 4-friend
// crew Ariel/Arielle/Molly/TEB, 7 hosts, Korean drinks & anju) with Metro line badges, animated
// atmosphere, procedural fallback, and compact counter HUD meters.

import { clamp, pixelPainter, textPainter } from '../engine/draw';
import type { BarState, CrewWho, HostId, Mood } from './rules';
import type { ItemArt } from './vocab';

export const W = 160;
export const H = 240;
export const SCALE = 4;

export const FACE_W = 39;
export const FACE_H = 37;
export const CREW_W = 27;
export const CREW_H = 26;
export const CUP_SIZE = 14;

export type CoupleMood = 'calm' | 'speak' | 'tipsy' | 'cheer' | 'flustered';

export interface SeoulingoSprites {
  faces: HTMLImageElement;
  drinks: HTMLImageElement;
  bars: Readonly<Record<HostId, HTMLImageElement>>;
}

const CREW_LAYOUT: readonly { who: Exclude<CrewWho, 'CREW'>; row: number; x: number }[] = [
  { who: 'ARIEL', row: 0, x: 0 },
  { who: 'ARIELLE', row: 1, x: 23 },
  { who: 'MOLLY', row: 2, x: 110 },
  { who: 'TEB', row: 3, x: 133 },
];

const HOST_ROW: Readonly<Record<HostId, number>> = {
  minho: 4,
  sunja: 5,
  jiwon: 6,
  dongwoo: 7,
  bong: 8,
  okhee: 9,
  yuna: 10,
};

const MOOD_COL: Readonly<Record<Mood, number>> = {
  guarded: 0,
  confused: 1,
  smirk: 2,
  laugh: 3,
  stern: 4,
};

const COUPLE_COL: Readonly<Record<CoupleMood, number>> = {
  calm: 0,
  speak: 1,
  tipsy: 2,
  cheer: 3,
  flustered: 4,
};

const ITEM_COL: Readonly<Record<ItemArt, number>> = {
  maekju: 0,
  soju: 1,
  mul: 2,
  makgeolli: 3,
  somaek: 4,
  sikhye: 5,
  mandu: 6,
  nogari: 7,
  pajeon: 8,
  chimaek: 9,
};

const AWNING_THEMES: Readonly<
  Record<HostId, { primary: string; stripe: string; trim: string; beam: string }>
> = {
  minho: { primary: '#172338', stripe: '#233554', trim: '#d8aa4a', beam: '#5e4530' },
  sunja: { primary: '#6e2329', stripe: '#8f3038', trim: '#e8c474', beam: '#69442a' },
  jiwon: { primary: '#1f332c', stripe: '#2d473e', trim: '#cfa95c', beam: '#59422e' },
  dongwoo: { primary: '#2b1e36', stripe: '#422c52', trim: '#e87a4a', beam: '#5e3d2b' },
  bong: { primary: '#b5322a', stripe: '#2452a6', trim: '#ffd257', beam: '#614330' },
  okhee: { primary: '#5c3c28', stripe: '#8f5f3c', trim: '#f2a2b0', beam: '#7a5233' },
  yuna: { primary: '#1b222e', stripe: '#2a3547', trim: '#9fd0ff', beam: '#4d3a2e' },
};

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

export interface RenderState {
  bar: BarState;
  mastered: number;
  hearts: number;
  coupleMood: CoupleMood;
  sprites?: SeoulingoSprites;
  displayJeong: number;
  nunchiFlash: number;
  shake: number;
  drinkSlide: number;
  popups: readonly Popup[];
  sparks: readonly Spark[];
}

const PALETTE: Readonly<Record<string, string>> = {
  '.': '',
  k: '#160d12',
  s: '#f6c89f',
  t: '#dfa278',
  w: '#fff6e8',
  c: '#d9d3c7',
  g: '#8b95a5',
  h: '#251a22',
  b: '#5c3828',
  m: '#9b9fa8',
  r: '#e24646',
  o: '#ff9b42',
  y: '#ffd257',
  a: '#f5b83d',
  e: '#55b868',
  u: '#4aa3ff',
  p: '#e85a90',
  n: '#233658',
  d: '#3e241b',
};

const DRINK_SPRITES: Readonly<Record<ItemArt, readonly string[]>> = {
  maekju: [
    '..wwwwww..',
    '.wwwwwwww.',
    '.wkwwwwkw.',
    '.kyyyyyykk',
    '.kyyayyakw',
    '.kyyyyyykw',
    '.kyyayyakw',
    '.kyyyyyykk',
    '.kyyyyyyk.',
    '.kyyyyyyk.',
    '..kkkkkk..',
    '..........',
  ],
  soju: [
    '...kkkk...',
    '...keek...',
    '...keek...',
    '..keeeek..',
    '..kewewk..',
    '..keeeek.k',
    '..keeeekwk',
    '..keeeekwk',
    '..keeeekkk',
    '..kkkkkk..',
    '..........',
    '..........',
  ],
  mul: [
    '..kkkkkk..',
    '.kwwwwwwk.',
    '.kwuwwuwk.',
    '.kwuuuuwk.',
    '.kuwwuuuk.',
    '.kuuuuuuk.',
    '.kuuwuuuk.',
    '.kuuuuuuk.',
    '.kuuuuuuk.',
    '..kkkkkk..',
    '..........',
    '..........',
  ],
  makgeolli: [
    '.....kkk..',
    '....kyyyk.',
    '....kyayk.',
    '.kkkkyyyk.',
    'kwwwwykk..',
    'kwwccwk...',
    '.kyaayk...',
    '.kyaayk...',
    '..kkkk....',
    '..........',
    '..........',
    '..........',
  ],
  somaek: [
    '..wwwwww..',
    '.kwwwwwwk.',
    '.kyyyyyyk.',
    '.kyyayykk.',
    '.kyyyyykwk',
    '.kyyyyykwk',
    '.kyyayykkk',
    '.kyyyyyk..',
    '..kkkkk...',
    '..........',
    '..........',
    '..........',
  ],
  sikhye: [
    '..kkkkkk..',
    '.kwwwwwwk.',
    '.kwcwccwk.',
    '.kccwwcck.',
    '.kcwccwck.',
    '.kccwwcck.',
    '.kcwcwwck.',
    '.kcccccck.',
    '..kkkkkk..',
    '..........',
    '..........',
    '..........',
  ],
  mandu: [
    '..........',
    '..........',
    '..kk..kk..',
    '.kwwkkwwk.',
    'kwcwwwwcwk',
    '.kcckkcck.',
    'kcccccccck',
    '.kggggggk.',
    '..kkkkkk..',
    '..........',
    '..........',
    '..........',
  ],
  nogari: [
    '..........',
    '..........',
    '.kk.kkk...',
    'kbbkbbbk..',
    'kboobobk..',
    '.kbbbbkk..',
    'kcccccckrk',
    '.kgggggkck',
    '..kkkkkk..',
    '..........',
    '..........',
    '..........',
  ],
  pajeon: [
    '..........',
    '..........',
    '..kkkkkk..',
    '.kyeyyeyk.',
    'kyeoyyoeyk',
    'kyyyeyyyek',
    '.kddedddk.',
    '..kddddk..',
    '...kkkk...',
    '..........',
    '..........',
    '..........',
  ],
  chimaek: [
    '..........',
    '..kk.kk...',
    '.koorkork.',
    'korroorro.',
    'koroorook.',
    '.koorrwwk.',
    'kccccccwwk',
    '.kggggggk.',
    '..kkkkkk..',
    '..........',
    '..........',
    '..........',
  ],
};

const HEART_ICON: readonly string[] = ['k.k.k', 'krkrk', 'krrrk', '.krk.', '..k..'];

export function artProblems(): string[] {
  const issues: string[] = [];
  for (const [name, grid] of Object.entries(DRINK_SPRITES)) {
    if (grid.length !== 12) issues.push(`drink ${name} height ${String(grid.length)}`);
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      if (row?.length !== 10) {
        issues.push(`drink ${name} row ${String(r)} width`);
        continue;
      }
      for (const ch of row) {
        if (!(ch in PALETTE)) issues.push(`drink ${name} unknown key '${ch}'`);
      }
    }
  }
  return issues;
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  grid: readonly string[],
  ox: number,
  oy: number,
  scale: number,
  override?: Readonly<Record<string, string>>,
): void {
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    if (row === undefined) continue;
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === undefined || ch === '.') continue;
      const col = override?.[ch] ?? PALETTE[ch];
      if (col === undefined || col === '') continue;
      ctx.fillStyle = col;
      ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
    }
  }
}

function isLoaded(image: HTMLImageElement | undefined): image is HTMLImageElement {
  return image !== undefined && image.complete && image.naturalWidth > 0;
}

function drawSnesFace(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  row: number,
  col: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  ctx.drawImage(
    sheet,
    col * FACE_W * SCALE,
    row * FACE_H * SCALE,
    FACE_W * SCALE,
    FACE_H * SCALE,
    dx,
    dy,
    dw,
    dh,
  );
}

function drawBackdrop(ctx: CanvasRenderingContext2D, hostId: HostId, time: number): void {
  const px = pixelPainter(ctx);
  const bg =
    hostId === 'minho'
      ? '#121c30'
      : hostId === 'sunja'
        ? '#331d19'
        : hostId === 'jiwon'
          ? '#1a2824'
          : hostId === 'dongwoo'
            ? '#241826'
            : hostId === 'bong'
              ? '#1e1b2c'
              : hostId === 'okhee'
                ? '#362216'
                : '#19222c';
  px(bg, 0, 8, W, 74);
  for (let x = 0; x < W; x += 20) {
    px('rgba(255, 224, 178, 0.08)', x, 14, 1, 56);
  }
  const glow = 0.08 + 0.03 * Math.sin(time * 2.5);
  px(`rgba(255, 200, 120, ${glow.toFixed(3)})`, 20, 20, W - 40, 38);
}

function drawEaves(ctx: CanvasRenderingContext2D, hostId: HostId): void {
  const px = pixelPainter(ctx);
  const theme = AWNING_THEMES[hostId];
  // Decorative Korean pocha / hanok eaves beam above the counter scene
  px('#120a0d', 0, 8, W, 1);
  px(theme.beam, 0, 9, W, 2);
  const flaps = 8;
  const flapW = W / flaps;
  for (let i = 0; i < flaps; i++) {
    const x = Math.round(i * flapW);
    const w = Math.round(flapW);
    const fill = i % 2 === 0 ? theme.primary : theme.stripe;
    px(fill, x, 11, w, 5);
    px(theme.trim, x, 15, w, 1);
    px('rgba(0,0,0,0.28)', x, 11, 1, 5);
  }
}

function drawVenueAtmosphere(ctx: CanvasRenderingContext2D, hostId: HostId, time: number): void {
  const px = pixelPainter(ctx);
  switch (hostId) {
    case 'minho': {
      // Twinkling Gangnam skyline bokeh in the center window
      for (let i = 0; i < 6; i++) {
        const a = 0.14 + 0.12 * Math.sin(time * 2.4 + i * 1.3);
        px(
          `rgba(255, 222, 140, ${a.toFixed(3)})`,
          68 + (i % 3) * 10,
          26 + Math.floor(i / 3) * 14,
          2,
          2,
        );
      }
      break;
    }
    case 'sunja': {
      // Soft hanok lantern glow & steaming mandu wisps
      const glow = 0.06 + 0.025 * Math.sin(time * 3);
      px(`rgba(255, 196, 100, ${glow.toFixed(3)})`, 0, 14, W, 56);
      for (let i = 0; i < 3; i++) {
        const lift = Math.floor((time * 5 + i * 5) % 14);
        px('rgba(255, 246, 232, 0.24)', 36 + i * 8 + (lift % 2), 62 - lift, 2, 2);
      }
      break;
    }
    case 'jiwon': {
      // Quiet amber glint across ceramic bottles in Seochon
      const pulse = 0.07 + 0.04 * Math.sin(time * 2.2);
      px(`rgba(255, 210, 130, ${pulse.toFixed(3)})`, 62, 18, 36, 38);
      break;
    }
    case 'dongwoo': {
      // Warm Club Evans jazz spotlight sweep on the upright bass stage
      const sweep = Math.round(Math.sin(time * 1.8) * 3);
      px('rgba(255, 188, 92, 0.10)', 10 + sweep, 20, 32, 52);
      break;
    }
    case 'bong': {
      // Subtle Euljiro neon sign flicker & winter alley shimmer
      const flick = Math.sin(time * 9) > -0.7 ? 0.16 : 0.05;
      px(`rgba(74, 163, 255, ${flick.toFixed(3)})`, 128, 28, 12, 18);
      px(`rgba(255, 108, 142, ${(flick * 0.85).toFixed(3)})`, 14, 30, 10, 14);
      for (let i = 0; i < 4; i++) {
        const sy = Math.floor((time * 6 + i * 5) % 14);
        px('rgba(255, 244, 224, 0.24)', 94 + i * 5 + (sy % 2), 58 - sy, 2, 2);
      }
      break;
    }
    case 'okhee': {
      // Warm charcoal-kiln embers & rising sauna steam
      const ember = 0.06 + 0.03 * Math.sin(time * 5);
      px(`rgba(255, 120, 50, ${ember.toFixed(3)})`, 34, 42, 34, 24);
      for (let i = 0; i < 4; i++) {
        const lift = Math.floor((time * 4.5 + i * 4.5) % 18);
        px('rgba(255, 244, 232, 0.26)', 40 + i * 6 + (lift % 2), 62 - lift, 2, 2);
      }
      break;
    }
    case 'yuna': {
      // Cool blue-hour window contrast with warm Seongsu pendant wash
      const glow = 0.05 + 0.025 * Math.sin(time * 2.8);
      px(`rgba(255, 214, 160, ${glow.toFixed(3)})`, 20, 22, W - 40, 36);
      break;
    }
  }
}

function drawHostFallback(
  ctx: CanvasRenderingContext2D,
  mood: Mood,
  time: number,
  ox: number,
  oy: number,
): void {
  const px = pixelPainter(ctx);
  const bob = mood === 'laugh' ? (Math.sin(time * 16) > 0 ? -1 : 0) : 0;
  px('#160d12', ox + 8, oy + 4 + bob, 16, 16);
  px('#f6c89f', ox + 9, oy + 5 + bob, 14, 14);
  px('#251a22', ox + 8, oy + 2 + bob, 16, 6);
  if (mood === 'laugh') {
    px('#160d12', ox + 11, oy + 10 + bob, 3, 1);
    px('#160d12', ox + 18, oy + 10 + bob, 3, 1);
    px('#e24646', ox + 13, oy + 14 + bob, 6, 3);
  } else {
    px('#160d12', ox + 12, oy + 10 + bob, 2, 2);
    px('#160d12', ox + 18, oy + 10 + bob, 2, 2);
    px('#5c3828', ox + 13, oy + 15 + bob, 6, 1);
  }
  px('#233658', ox + 5, oy + 20, 22, 18);
}

function drawCounterTopAndDrinks(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const px = pixelPainter(ctx);
  const { bar, drinkSlide, sprites } = state;
  const barAsset = sprites?.bars[bar.spec.id];
  const drinksAsset = sprites?.drinks;
  const barImg = isLoaded(barAsset) ? barAsset : undefined;
  const drinksImg = isLoaded(drinksAsset) ? drinksAsset : undefined;

  if (barImg !== undefined) {
    ctx.drawImage(barImg, 0, 64 * SCALE, W * SCALE, 10 * SCALE, 0, 72, W, 10);
  } else {
    px('#160d12', 0, 71, W, 1);
    px('#8c5332', 0, 72, W, 8);
    px('#b87449', 0, 72, W, 2);
    px('#5a3320', 0, 80, W, 2);
  }

  const visible = bar.drinks.slice(-5);
  if (visible.length === 0) return;
  const step = 16;
  const totalW = (visible.length - 1) * step + CUP_SIZE;
  const startX = Math.round((W - totalW) / 2);

  for (let i = 0; i < visible.length; i++) {
    const item = visible[i];
    if (item === undefined) continue;
    const isNewest = i === visible.length - 1 && drinkSlide > 0;
    const dy = isNewest ? -Math.round(drinkSlide * 5) : 0;
    const dx = startX + i * step;
    if (drinksImg !== undefined) {
      const sx = ITEM_COL[item.art] * CUP_SIZE * SCALE;
      px('rgba(22, 13, 18, 0.45)', dx + 2, 77, 10, 2);
      ctx.drawImage(
        drinksImg,
        sx,
        0,
        CUP_SIZE * SCALE,
        CUP_SIZE * SCALE,
        dx,
        64 + dy,
        CUP_SIZE,
        CUP_SIZE,
      );
      if (item.qty >= 2) {
        ctx.drawImage(
          drinksImg,
          sx,
          0,
          CUP_SIZE * SCALE,
          CUP_SIZE * SCALE,
          dx + 5,
          65 + dy,
          CUP_SIZE,
          CUP_SIZE,
        );
      }
    } else {
      px('#f6e7cb', dx + 1, 78, 12, 2);
      const sprite = DRINK_SPRITES[item.art];
      drawGrid(ctx, sprite, dx + 2, 67 + dy, 1);
      if (item.qty >= 2) {
        drawGrid(ctx, sprite, dx + 7, 68 + dy, 1);
      }
    }
  }
}

function drawCrewPortraits(ctx: CanvasRenderingContext2D, state: RenderState, time: number): void {
  const facesAsset = state.sprites?.faces;
  if (!isLoaded(facesAsset)) return;
  const px = pixelPainter(ctx);
  const beat = state.bar.spec.beats[state.bar.beatIndex] ?? state.bar.spec.beats[0];
  const baseCol = COUPLE_COL[state.coupleMood];

  for (let i = 0; i < CREW_LAYOUT.length; i++) {
    const member = CREW_LAYOUT[i];
    if (member === undefined) continue;
    const isSpot = beat.crew.who === member.who;
    const col = isSpot && state.coupleMood === 'calm' ? COUPLE_COL.speak : baseCol;
    const bob =
      state.coupleMood === 'cheer'
        ? Math.sin(time * 14 + i * 1.1) > 0
          ? -2
          : 0
        : isSpot
          ? Math.sin(time * 5.2) > 0
            ? -1
            : 0
          : 0;
    const lift = isSpot ? -3 : 0;
    const drawY = 56 + lift + bob;
    drawSnesFace(ctx, facesAsset, member.row, col, member.x, drawY, CREW_W, CREW_H);

    // Subtle golden pixel caret above the spotlighted crew member
    if (isSpot) {
      const cx = member.x + Math.floor(CREW_W / 2);
      const cy = drawY - 3;
      px('#160d12', cx - 2, cy - 1, 5, 2);
      px('#ffd257', cx - 1, cy - 1, 3, 1);
      px('#ffd257', cx, cy, 1, 1);
    }
  }
}

function drawMeters(ctx: CanvasRenderingContext2D, state: RenderState, time: number): void {
  const px = pixelPainter(ctx);
  const txt = textPainter(ctx);
  const { bar, mastered, hearts, displayJeong, nunchiFlash } = state;
  const beat = bar.spec.beats[bar.beatIndex] ?? bar.spec.beats[0];
  const nunchi = beat.nunchi;

  // Compact dark indigo & brass Seoul Nunchi/Jeong counter-apron fascia (y = 82..100)
  px('#0b0e17', 0, 82, W, 1);
  px('#4b6ba8', 0, 83, W, 1);
  px('#141a2b', 0, 84, W, 15);
  px('#0e1321', 0, 92, W, 1);
  px('#080b12', 0, 99, W, 1);
  px('#d8b058', 1, 84, 2, 2);
  px('#d8b058', W - 3, 84, 2, 2);

  // Row 1 (y = 85..91): JEONG warmth bar + NUNCHI register badge
  const pct = clamp(displayJeong / Math.max(1, bar.goal), 0, 1);
  const barX = 4;
  const barY = 85;
  const barW = 92;
  const barH = 7;

  px('#0c101b', barX, barY, barW, barH);
  px('#222a40', barX + 1, barY + 1, barW - 2, barH - 2);
  const fillW = Math.round((barW - 2) * pct);
  if (fillW > 0) {
    const hot = pct >= 1 || (pct >= 0.8 && Math.sin(time * 8) > 0);
    px(hot ? '#ffd257' : '#4aa3ff', barX + 1, barY + 1, fillW, barH - 2);
    px(hot ? '#fff6e8' : '#9fd8ff', barX + 1, barY + 1, fillW, 1);
  }
  const jeongText = `J ${String(Math.round(bar.jeong))}/${String(bar.goal)}`;
  txt(jeongText, barX + 3, barY + 1, '#fff6e8', 5, 'left');

  // Nunchi register badge (FORMAL / POLITE / VIBE)
  const badgeX = 100;
  const badgeW = 56;
  const flash = nunchiFlash > 0 && Math.floor(nunchiFlash * 18) % 2 === 0;
  const nCol = flash
    ? '#fff6e8'
    : nunchi === 'formal'
      ? '#ffd257'
      : nunchi === 'vibe'
        ? '#ff6b7a'
        : '#55b868';
  const nBg = nunchi === 'formal' ? '#362a10' : nunchi === 'vibe' ? '#361622' : '#132a1d';
  px(nBg, badgeX, 85, badgeW, 7);
  px(nCol, badgeX, 85, badgeW, 1);
  px(nCol, badgeX, 91, badgeW, 1);
  txt(nunchi.toUpperCase(), badgeX + badgeW / 2, 86, nCol, 5, 'center');

  // Row 2 (y = 93..98): Beat pips (1..3), Turns left, Mastered Hangul count, Hearts
  txt('B', 4, 93, '#a8b6d4', 5, 'left');
  for (let i = 0; i < 3; i++) {
    const bx = 12 + i * 7;
    const col = i < bar.beatIndex ? '#55b868' : i === bar.beatIndex ? '#ffd257' : '#242c42';
    px('#0b0e17', bx, 93, 5, 5);
    px(col, bx + 1, 94, 3, 3);
  }

  txt('T', 39, 93, '#ffd257', 5, 'left');
  for (let i = 0; i < 4; i++) {
    if (i >= bar.turnsLeft) continue;
    px('#ffd257', 47 + i * 5, 94, 3, 3);
  }

  txt(`*${String(mastered)}`, 76, 93, '#ffd257', 5, 'left');

  // Hearts (3 lives)
  for (let i = 0; i < 3; i++) {
    const hx = 138 + i * 7;
    if (i < hearts) {
      drawGrid(ctx, HEART_ICON, hx, 93, 1);
    } else {
      px('#2b2636', hx + 1, 94, 3, 3);
    }
  }
}

export function drawScene(ctx: CanvasRenderingContext2D, state: RenderState, time: number): void {
  const px = pixelPainter(ctx);
  const txt = textPainter(ctx);

  ctx.save();
  if (state.shake > 0) {
    const sx = Math.round(Math.sin(time * 55) * state.shake * 2);
    const sy = Math.round(Math.cos(time * 48) * state.shake * 1.5);
    ctx.translate(sx, sy);
  }

  const barAsset = state.sprites?.bars[state.bar.spec.id];
  const facesAsset = state.sprites?.faces;

  if (isLoaded(barAsset)) {
    ctx.drawImage(barAsset, 0, 8, W, 74);
    drawVenueAtmosphere(ctx, state.bar.spec.id, time);
  } else {
    drawBackdrop(ctx, state.bar.spec.id, time);
  }
  drawEaves(ctx, state.bar.spec.id);

  // Compact Seoul Metro line badge + Crew Wish tag tucked under the eaves above the host
  const beat = state.bar.spec.beats[state.bar.beatIndex] ?? state.bar.spec.beats[0];
  const line = state.bar.spec.metroLine;
  px('rgba(12, 16, 27, 0.84)', 50, 19, 60, 8);
  px(line.color, 50, 19, 14, 8);
  txt(line.code, 57, 20, '#0b0e17', 5, 'center');
  px('#4b6ba8', 64, 19, 46, 1);
  px('#4b6ba8', 64, 26, 46, 1);
  txt(beat.crew.who, 87, 20, '#ffd257', 5, 'center');

  if (isLoaded(facesAsset)) {
    const laughBob = state.bar.mood === 'laugh' ? (Math.sin(time * 16) > 0 ? -1 : 0) : 0;
    drawSnesFace(
      ctx,
      facesAsset,
      HOST_ROW[state.bar.spec.id],
      MOOD_COL[state.bar.mood],
      60,
      36 + laughBob,
      FACE_W,
      FACE_H,
    );
  } else {
    drawHostFallback(ctx, state.bar.mood, time, 64, 34);
  }

  drawCounterTopAndDrinks(ctx, state);
  drawCrewPortraits(ctx, state, time);
  drawMeters(ctx, state, time);

  // Midnight indigo tiled/slatted Seoul menu wall behind lower HTML board (y = 100..240)
  px('#121828', 0, 100, W, H - 100);
  for (let x = 0; x < W; x += 10) {
    if ((x / 10) % 2 === 1) {
      px('#161e32', x, 100, 10, H - 100);
    }
    px('#0c101b', x, 100, 1, H - 100);
    px('#1e2942', x + 1, 100, 1, H - 100);
  }
  px('#090c14', 0, 100, W, 2);
  for (const railY of [167, 189, 211]) {
    px('#0c101b', 0, railY, W, 2);
    px('#283757', 0, railY + 2, W, 1);
  }

  for (const s of state.sparks) {
    px(s.color, Math.round(s.x), Math.round(s.y), s.size, s.size);
  }

  for (const p of state.popups) {
    txt(p.text, Math.round(p.x), Math.round(p.y), p.color, 5, 'center');
  }

  ctx.restore();
}
