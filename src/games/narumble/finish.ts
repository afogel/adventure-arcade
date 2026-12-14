// narumble: the finishing moves. Each is a short piece of theatre: where the two fighters stand
// and how, second by second, and what is drawn around them. Nobody is hurt in any of them.
import { clamp, lerp } from '../engine/draw';
import { GROUND, W, type FinishKind } from './data';
import { drawRunningDeer, type Stance } from './figures';

/** Where the two fighters are `t` seconds into a finishing move. */
export interface Staging {
  ax: number;
  apose: Stance;
  aface: 1 | -1;
  vx: number;
  /** How far the loser is lifted off the ground. */
  vlift: number;
  vpose: Stance;
  vface: 1 | -1;
  vhidden: boolean;
}

const flip = (way: 1 | -1): 1 | -1 => (way === 1 ? -1 : 1);

/** `from` is the winner's place, `to` the loser's. */
export function staging(kind: FinishKind, t: number, from: number, to: number): Staging {
  const way: 1 | -1 = to >= from ? 1 : -1;
  const s: Staging = {
    ax: from,
    apose: 'idle',
    aface: way,
    vx: to,
    vlift: 0,
    vpose: 'dizzy',
    vface: flip(way),
    vhidden: false,
  };
  const beat = Math.floor(t / 0.4) % 2 === 0;
  switch (kind) {
    case 'hearts':
      if (t > 1.5) s.vpose = 'bow';
      break;
    case 'fur':
      s.ax = lerp(from, to - way * 16, clamp(t / 0.8, 0, 1));
      s.apose = t < 0.8 ? 'walk' : 'special';
      if (t > 1.6) {
        s.vx = to + way * (t - 1.6) * 170;
        s.vpose = 'walk';
        s.vface = way;
      }
      break;
    case 'bow':
      if (t < 2.5) {
        s.apose = beat ? 'bow' : 'idle';
        if (t > 0.5) s.vpose = beat ? 'idle' : 'bow';
      } else {
        s.apose = 'win';
        s.vpose = 'down';
      }
      break;
    case 'sweep':
      s.ax = lerp(from, to - way * 34, clamp(t / 0.9, 0, 1)) + (t > 1.2 ? way * (t - 1.2) * 60 : 0);
      s.apose = t < 0.9 ? 'walk' : 'hit';
      if (t > 1.2) {
        s.vx = to + way * (t - 1.2) * 230;
        s.vpose = 'down';
      }
      break;
    case 'tape':
      if (t > 0.6) {
        s.ax = lerp(from, to + way * 62, clamp((t - 0.6) / 0.7, 0, 1));
        s.apose = t < 1.3 ? 'special' : 'win';
      }
      if (t > 0.95 && t < 2.3) {
        s.vpose = 'hurt';
        s.vface = Math.floor(t / 0.09) % 2 === 0 ? 1 : -1;
      }
      break;
    case 'wail':
      s.apose = 'special';
      if (t > 0.8) {
        s.vx = to + way * (t - 0.8) * 150;
        s.vpose = 'guard';
      }
      break;
    case 'avalanche':
      s.apose = 'special';
      s.vhidden = t > 1.9;
      break;
    case 'stampede': {
      s.apose = t < 1 ? 'special' : 'idle';
      const herd = herdX(t, way);
      if ((herd - to) * way > 0) {
        s.vx = herd;
        s.vlift = 22;
        s.vpose = 'hurt';
      }
      break;
    }
    case 'photo':
      s.ax = lerp(from, to - way * 20, clamp(t / 1, 0, 1));
      s.apose = t < 1 ? 'walk' : 'win';
      if (t > 1) s.vpose = 'sit';
      break;
    case 'incense':
      s.apose = 'special';
      if (t > 1.4) s.vpose = 'sit';
      break;
  }
  return s;
}

/** Where the front of the deer herd is. */
function herdX(t: number, way: 1 | -1): number {
  return (way === 1 ? -40 : W + 40) + way * Math.max(0, t - 1) * 270;
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.fillRect(x - 3, y - 2, 3, 3);
  ctx.fillRect(x + 1, y - 2, 3, 3);
  ctx.fillRect(x - 2, y, 5, 2);
  ctx.fillRect(x - 1, y + 2, 3, 1);
  ctx.fillRect(x, y + 3, 1, 1);
}

function puff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  colour: string,
): void {
  ctx.fillStyle = colour;
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)));
    ctx.fillRect(Math.round(x - half), Math.round(y + dy), half * 2, 1);
  }
}

const TOYS = ['#ffb7c8', '#ffd257', '#9fe07a', '#9fd8ff', '#f4f0e6', '#ff9a4a'] as const;

/** What is drawn over the fighters during a finishing move. */
export function drawFinish(
  ctx: CanvasRenderingContext2D,
  kind: FinishKind,
  t: number,
  from: number,
  to: number,
  clock: number,
): void {
  const way: 1 | -1 = to >= from ? 1 : -1;
  const s = staging(kind, t, from, to);
  switch (kind) {
    case 'hearts':
      // two enormous sparkling eyes, then hearts all the way across
      if (Math.floor(clock * 8) % 2 === 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(from + way * 10, GROUND - 34, 3, 3);
        ctx.fillRect(from + way * 18, GROUND - 38, 2, 2);
      }
      for (let each = 0; each < 9; each++) {
        const rise = (t * 34 + each * 13) % 70;
        if (t * 34 + each * 13 < 20) continue;
        heart(
          ctx,
          Math.round(lerp(from, to, (each % 5) / 4) + Math.sin(t * 4 + each) * 4),
          Math.round(GROUND - 26 - rise),
          each % 2 === 0 ? '#ff7a9a' : '#ffb7c8',
        );
      }
      break;
    case 'fur':
      for (let each = 0; each < Math.min(14, Math.floor(t * 9)); each++)
        puff(
          ctx,
          s.vx + Math.sin(each * 2.4 + t * 3) * 16,
          GROUND - 22 + Math.cos(each * 1.7 + t * 2) * 16,
          4 + (each % 3),
          each % 2 === 0 ? '#b8a890' : '#d0c4b0',
        );
      break;
    case 'bow':
      if (t > 2.5) heart(ctx, Math.round(to), GROUND - 30, '#ffd257');
      break;
    case 'sweep':
      if (t > 0.9)
        for (let each = 0; each < 8; each++)
          puff(
            ctx,
            s.vx - way * each * 9 + Math.sin(each + t * 9) * 2,
            GROUND - 6 - (each % 3) * 4,
            5 + (each % 3),
            each % 2 === 0 ? '#e8dcc0' : '#d0c4a8',
          );
      break;
    case 'tape': {
      const post = to + way * 24;
      ctx.fillStyle = '#1a1210';
      ctx.fillRect(post - 1, GROUND - 40, 3, 40);
      if ((s.ax - post) * way < 0) {
        ctx.fillStyle = '#f4f0e6';
        ctx.fillRect(Math.min(post, post - way * 30), GROUND - 30, 30, 2);
      } else
        for (let each = 0; each < 16; each++) {
          ctx.fillStyle = TOYS[each % TOYS.length] ?? '#ffd257';
          ctx.fillRect(
            Math.round(post + Math.sin(each * 3.1) * 44),
            Math.round(GROUND - 70 + ((t * 50 + each * 17) % 70)),
            2,
            2,
          );
        }
      break;
    }
    case 'wail':
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      for (let ring = 0; ring < 4; ring++) {
        const r = (t * 90 + ring * 26) % 104;
        ctx.beginPath();
        ctx.arc(
          from + way * 8,
          GROUND - 26,
          6 + r,
          way === 1 ? -0.8 : Math.PI - 0.8,
          way === 1 ? 0.8 : Math.PI + 0.8,
        );
        ctx.stroke();
      }
      // tears, squirting sideways
      ctx.fillStyle = '#9fd8ff';
      for (let tear = 0; tear < 4; tear++) {
        const out = (t * 60 + tear * 9) % 20;
        ctx.fillRect(Math.round(from - way * (6 + out)), Math.round(GROUND - 30 + out * 0.6), 2, 2);
      }
      break;
    case 'avalanche':
      for (let each = 0; each < 22; each++) {
        const fallen = clamp((t - 0.5 - each * 0.06) / 0.5, 0, 1);
        if (fallen <= 0) continue;
        const row = Math.floor(each / 6);
        const rest = GROUND - 6 - row * 7;
        const x = to - 18 + (each % 6) * 7 + row * 3;
        ctx.fillStyle = '#1a1210';
        ctx.fillRect(Math.round(x - 1), Math.round(lerp(-12, rest, fallen * fallen) - 1), 8, 8);
        ctx.fillStyle = TOYS[each % TOYS.length] ?? '#ffd257';
        ctx.fillRect(Math.round(x), Math.round(lerp(-12, rest, fallen * fallen)), 6, 6);
      }
      // one hand out of the pile, waving: quite all right in there
      if (t > 2.1) {
        ctx.fillStyle = '#f0c8a0';
        ctx.fillRect(Math.round(to + 6 + Math.sin(clock * 10) * 2), GROUND - 36, 4, 6);
      }
      break;
    case 'stampede': {
      // crackers pour out of the bag, and every deer in Nara comes for them
      for (let each = 0; each < 8; each++) {
        const along = clamp((t - 0.2 - each * 0.07) / 0.5, 0, 1);
        if (along <= 0 || t > 2) continue;
        ctx.fillStyle = '#d9a860';
        ctx.fillRect(
          Math.round(lerp(from + way * 10, to + (each - 4) * 4, along)),
          Math.round(GROUND - 20 - Math.sin(along * Math.PI) * 26 + along * 16),
          4,
          3,
        );
      }
      const herd = herdX(t, way);
      const kinds = ['doe', 'buck', 'fawn', 'doe', 'buck'] as const;
      kinds.forEach((each, at) => {
        drawRunningDeer(
          ctx,
          each,
          herd - way * at * 19,
          GROUND + (at % 2) * 5,
          way,
          clock + at * 0.07,
        );
      });
      break;
    }
    case 'photo':
      if (t > 1.6) {
        const left = Math.min(s.ax, s.vx) - 26,
          wide = Math.abs(s.ax - s.vx) + 52;
        ctx.fillStyle = '#1a1210';
        ctx.fillRect(left - 1, GROUND - 67, wide + 2, 3);
        ctx.fillRect(left - 1, GROUND + 6, wide + 2, 9);
        ctx.fillRect(left - 1, GROUND - 67, 4, 80);
        ctx.fillRect(left + wide - 3, GROUND - 67, 4, 80);
        ctx.fillStyle = '#f4f0e6';
        ctx.fillRect(left, GROUND - 66, wide, 2);
        ctx.fillRect(left, GROUND + 7, wide, 7);
        ctx.fillRect(left, GROUND - 66, 2, 78);
        ctx.fillRect(left + wide - 2, GROUND - 66, 2, 78);
      }
      if (t > 1.5 && t < 1.9) {
        ctx.fillStyle = `rgba(255,255,255,${String(clamp(1 - (t - 1.5) / 0.4, 0, 1))})`;
        ctx.fillRect(0, 0, W, 180);
      }
      break;
    case 'incense':
      for (let each = 0; each < 10; each++) {
        const along = (t * 0.5 + each * 0.1) % 1;
        if (t * 0.5 + each * 0.1 < 0.15) continue;
        puff(
          ctx,
          lerp(from + way * 14, to, along) + Math.sin(each + t * 2) * 5,
          GROUND - 30 - along * 22 + Math.cos(each * 2 + t * 3) * 4,
          3 + (each % 3),
          'rgba(236,236,244,.75)',
        );
      }
      break;
  }
}
