// narumble: the finishing moves. Each is a short piece of theatre: where the two fighters stand
// and how, second by second, and what is drawn around them. Nobody is hurt in any of them.
import { clamp, lerp } from '../engine/draw';
import { GROUND, W, type FighterDef, type FinishKind } from './data';
import { drawFighter, drawRunningDeer, drawShadow, type Stance } from './figures';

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
      s.apose = t < 0.9 ? 'walk' : 'finish';
      if (t > 1.2) {
        s.vx = to + way * (t - 1.2) * 230;
        s.vpose = 'down';
      }
      break;
    case 'tape':
      if (t > 0.6) {
        s.ax = lerp(from, to + way * 62, clamp((t - 0.6) / 0.7, 0, 1));
        s.apose = t < 1.3 ? 'finish' : 'win';
      }
      if (t > 0.95 && t < 2.3) {
        s.vpose = 'hurt';
        s.vface = Math.floor(t / 0.09) % 2 === 0 ? 1 : -1;
      }
      break;
    case 'wail':
      s.apose = 'finish';
      if (t > 0.8) {
        s.vx = to + way * (t - 0.8) * 150;
        s.vpose = 'guard';
      }
      break;
    case 'avalanche':
      s.apose = 'finish';
      s.vhidden = t > 1.9;
      break;
    case 'stampede': {
      s.apose = 'finish';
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
      s.apose = t < 1 ? 'walk' : 'finish';
      if (t > 1) s.vpose = 'sit';
      break;
    case 'incense':
      s.apose = 'finish';
      if (t > 1.4) s.vpose = 'sit';
      break;
    case 'munch':
      // she walks up, and eats your map in front of you
      s.ax = lerp(from, to - way * 22, clamp(t / 0.8, 0, 1));
      s.apose = t < 0.8 ? 'walk' : t < 2.6 ? 'munch' : 'win';
      s.vpose = t > 2.6 ? 'down' : t > 0.8 ? 'hurt' : 'dizzy';
      break;
    case 'twinbow':
      // one twin either side, bowing at exactly the same time
      if (t < 2.5) {
        s.apose = beat ? 'bow' : 'idle';
        if (t > 0.9) s.vpose = beat ? 'idle' : 'bow';
      } else {
        s.apose = 'win';
        s.vpose = 'down';
      }
      break;
    case 'boo':
      // round behind, a tap on the shoulder, and there he is
      if (t < 1) {
        s.ax = lerp(from, to + way * 22, clamp(t / 0.9, 0, 1));
        s.apose = 'walk';
      } else {
        s.ax = to + way * (t > 1.7 ? 14 : 22);
        s.aface = flip(way);
        s.apose = t > 1.7 ? 'hit' : 'idle';
        if (t > 1.7) {
          s.vface = way;
          s.vpose = t > 2.2 ? 'down' : 'hurt';
          s.vlift = t < 2.2 ? Math.sin(((t - 1.7) / 0.5) * Math.PI) * 14 : 0;
        }
      }
      break;
    case 'jam':
      // she lies down on top of you; two more wander up and join her
      s.ax = lerp(from, to, clamp(t / 1, 0, 1));
      s.apose = t < 1 ? 'walk' : 'sit';
      s.vpose = 'down';
      s.vhidden = t > 1.1;
      break;
    case 'mob': {
      // all three bow at you, faster and faster, until you hand one over
      const quick = Math.floor((t * t) / 0.35) % 2 === 0;
      s.apose = t < 2.6 ? (quick ? 'bow' : 'idle') : 'win';
      s.vpose = t > 2.2 ? 'bow' : 'dizzy';
      break;
    }
    case 'onemore':
      // a cracker held out, and snatched back, three times
      s.apose = t < 2.7 ? 'idle' : 'munch';
      s.vpose = t > 2.7 ? 'down' : Math.floor(t / 0.45) % 2 === 1 ? 'hit' : 'idle';
      break;
    case 'enlighten':
      // a nose to the forehead, and up you go
      s.ax = lerp(from, to - way * 26, clamp(t / 0.8, 0, 1));
      s.apose = t < 0.8 ? 'walk' : t < 1.4 ? 'bow' : 'idle';
      s.vpose = 'sit';
      s.vlift = t > 1.4 ? (t - 1.4) * (t - 1.4) * 34 : 0;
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
  /** Whose finishing move it is, for the ones with more deer in them. */
  def?: FighterDef,
): void {
  const way: 1 | -1 = to >= from ? 1 : -1;
  const s = staging(kind, t, from, to);
  const extra = (x: number, face: 1 | -1, pose: Stance): void => {
    if (def === undefined) return;
    drawShadow(ctx, x, GROUND, 13);
    drawFighter(ctx, { def, x, y: GROUND, face, pose, t, clock });
  };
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
        ctx.fillRect(-60, 0, W + 120, 180); // past both ends of the longest screen
      }
      break;
    case 'munch': {
      // the map, smaller with every bite, and the bits of it
      const left = clamp(1 - (t - 0.8) / 1.6, 0, 1);
      if (t > 0.6 && left > 0) {
        const wide = Math.round(12 * left);
        ctx.fillStyle = '#1a1210';
        ctx.fillRect(Math.round(s.ax + way * 14) - 1, GROUND - 31, wide + 2, 10);
        ctx.fillStyle = '#f4f0e6';
        ctx.fillRect(Math.round(s.ax + way * 14), GROUND - 30, wide, 8);
        ctx.fillStyle = '#9fd8ff';
        ctx.fillRect(Math.round(s.ax + way * 14), GROUND - 27, Math.max(0, wide - 3), 1);
      }
      if (t > 0.9 && t < 2.8)
        for (let bit = 0; bit < 7; bit++) {
          const out = (t * 40 + bit * 11) % 30;
          ctx.fillStyle = '#f4f0e6';
          ctx.fillRect(
            Math.round(s.ax + way * 16 + Math.sin(bit * 2.3) * out),
            Math.round(GROUND - 26 - Math.cos(bit * 1.9) * out * 0.6 + out * 0.4),
            2,
            2,
          );
        }
      break;
    }
    case 'twinbow': {
      const beat = Math.floor(t / 0.4) % 2 === 0;
      const along = clamp(t / 0.7, 0, 1);
      extra(
        lerp(to + way * 90, to + way * 30, along),
        way === 1 ? -1 : 1,
        along < 1 ? 'walk' : t < 2.5 ? (beat ? 'bow' : 'idle') : 'win',
      );
      if (t > 2.5) heart(ctx, Math.round(to), GROUND - 34, '#ffb7c8');
      break;
    }
    case 'boo':
      if (t > 1.2 && t < 1.7) {
        // tap, tap
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(to + way * 9), GROUND - 34 - (Math.floor(t * 12) % 2) * 2, 2, 2);
      }
      if (t > 1.7 && t < 2.5) {
        ctx.fillStyle = '#ff7a6a';
        ctx.fillRect(Math.round(to) - 1, GROUND - 66, 3, 9);
        ctx.fillRect(Math.round(to) - 1, GROUND - 54, 3, 3);
      }
      break;
    case 'jam':
      [-1, 1].forEach((side, at) => {
        const along = clamp((t - 1.2 - at * 0.4) / 0.9, 0, 1);
        if (along <= 0) return;
        const face: 1 | -1 = side === -1 ? 1 : -1;
        extra(lerp(to + side * 130, to + side * 24, along), face, along < 1 ? 'walk' : 'sit');
      });
      if (t > 2.2) {
        // one hand out from underneath, waving: quite all right down there
        ctx.fillStyle = '#f0c8a0';
        ctx.fillRect(Math.round(to + Math.sin(clock * 10) * 2), GROUND - 4, 4, 5);
      }
      break;
    case 'mob': {
      const quick = Math.floor((t * t) / 0.35) % 2 === 0;
      [1, 2].forEach((each) => {
        extra(
          from - way * each * 17,
          way,
          t < 2.6 ? ((each === 1 ? !quick : quick) ? 'bow' : 'idle') : 'win',
        );
      });
      if (t > 2.2) {
        // the cracker, handed over
        const along = clamp((t - 2.2) / 0.5, 0, 1);
        ctx.fillStyle = '#1a1210';
        ctx.fillRect(Math.round(lerp(to, from + way * 12, along)) - 3, GROUND - 25, 7, 6);
        ctx.fillStyle = '#d9a860';
        ctx.fillRect(Math.round(lerp(to, from + way * 12, along)) - 2, GROUND - 24, 5, 4);
      }
      break;
    }
    case 'onemore':
      if (t < 2.7) {
        // out it goes, and back it comes
        const reach = Math.abs(Math.sin((t / 0.9) * Math.PI));
        const x = Math.round(lerp(from + way * 14, to - way * 12, reach));
        ctx.fillStyle = '#1a1210';
        ctx.fillRect(x - 3, GROUND - 27, 7, 6);
        ctx.fillStyle = '#d9a860';
        ctx.fillRect(x - 2, GROUND - 26, 5, 4);
      } else
        for (let crumb = 0; crumb < 6; crumb++) {
          ctx.fillStyle = '#d9a860';
          ctx.fillRect(
            Math.round(from + way * 12 + Math.sin(crumb * 2.1) * (t - 2.7) * 30),
            Math.round(GROUND - 22 + (t - 2.7) * 20 * (1 + (crumb % 3))),
            2,
            2,
          );
        }
      break;
    case 'enlighten': {
      if (t > 1.2) {
        // the beam, and a ring of gold on the ground
        const glow = clamp((t - 1.2) / 0.4, 0, 1);
        ctx.fillStyle = `rgba(255,240,170,${String(0.4 * glow)})`;
        ctx.fillRect(Math.round(to) - 14, 0, 28, GROUND);
        ctx.fillStyle = `rgba(255,255,255,${String(0.45 * glow)})`;
        ctx.fillRect(Math.round(to) - 6, 0, 12, GROUND);
        ctx.fillStyle = '#ffd257';
        ctx.fillRect(Math.round(to) - 16, GROUND - 1, 32, 2);
        for (let mote = 0; mote < 8; mote++) {
          const rise = (t * 46 + mote * 19) % 120;
          ctx.fillStyle = '#fff3dc';
          ctx.fillRect(
            Math.round(to + Math.sin(mote * 2.2 + t * 2) * 11),
            Math.round(GROUND - rise),
            2,
            2,
          );
        }
      }
      break;
    }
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
