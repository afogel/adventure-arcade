// narumble: the ten places a match is fought. A place with a finished background (cut from its
// sheet by tools/build_narumble.py) shows that; the others are drawn in code until theirs
// arrive. Each is painted once onto its own canvas, the first time a match is fought there.
import { img } from '../engine/draw';
import {
  ARCADE_BG,
  GATE_BG,
  HALL_BG,
  LAWN_BG,
  MAPLES_BG,
  POND_BG,
  ROADSIDE_BG,
  STALL_BG,
  STATION_BG,
  STREET_BG,
} from './assets.js';
import { GROUND, H, SCALE, W, type StageId } from './data';

/** The places that have a finished picture. */
const PICTURE: Partial<Record<StageId, HTMLImageElement>> = {
  station: img(STATION_BG),
  arcade: img(ARCADE_BG),
  lawn: img(LAWN_BG),
  pond: img(POND_BG),
  maples: img(MAPLES_BG),
  roadside: img(ROADSIDE_BG),
  stall: img(STALL_BG),
  gate: img(GATE_BG),
  street: img(STREET_BG),
  hall: img(HALL_BG),
};

const INK = '#1a1210';

interface Brush {
  rect: (colour: string, x: number, y: number, w: number, h: number) => void;
  /** A rectangle with a dark outline. */
  box: (colour: string, x: number, y: number, w: number, h: number) => void;
  blob: (colour: string, cx: number, cy: number, r: number) => void;
  /** A little pseudo-random sequence, the same every time. */
  random: () => number;
}

function brush(ctx: CanvasRenderingContext2D): Brush {
  let seed = 11;
  const rect: Brush['rect'] = (colour, x, y, w, h) => {
    ctx.fillStyle = colour;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  return {
    rect,
    box: (colour, x, y, w, h) => {
      rect(INK, x - 1, y - 1, w + 2, h + 2);
      rect(colour, x, y, w, h);
    },
    blob: (colour, cx, cy, r) => {
      for (let dy = -r; dy <= r; dy++) {
        const half = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)));
        rect(colour, cx - half, cy + dy, half * 2, 1);
      }
    },
    random: () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    },
  };
}

/* ---------- pieces the places share ---------- */

function sky(b: Brush, top: string, low: string): void {
  b.rect(top, 0, 0, W, 60);
  b.rect(low, 0, 60, W, GROUND - 60);
  for (let cloud = 0; cloud < 4; cloud++) {
    const x = 20 + cloud * 70 + b.random() * 20,
      y = 14 + b.random() * 24;
    b.rect('#ffffffaa', x, y, 26, 4);
    b.rect('#ffffffaa', x + 5, y - 3, 14, 3);
  }
}

function floor(b: Brush, colour: string, line: string, seams = 0): void {
  b.rect(INK, 0, GROUND - 13, W, 1);
  b.rect(colour, 0, GROUND - 12, W, H - GROUND + 12);
  b.rect(line, 0, GROUND - 12, W, 2);
  for (let seam = 1; seam < seams; seam++) b.rect(line, (W / seams) * seam, GROUND - 10, 1, 40);
}

function hills(b: Brush, colour: string, y: number): void {
  for (let x = -20; x < W + 40; x += 46) b.blob(colour, x + b.random() * 14, y + 26, 40);
}

function pine(b: Brush, x: number, tall: number): void {
  const base = GROUND - 12;
  b.box('#5a3c26', x - 2, base - tall, 5, tall);
  for (let tier = 0; tier < 3; tier++) {
    const y = base - tall - 6 + tier * 11;
    b.blob(INK, x + (tier % 2 === 0 ? -4 : 5), y, 12 - tier);
    b.blob(tier === 0 ? '#3f7a3a' : '#2f6a34', x + (tier % 2 === 0 ? -4 : 5), y, 11 - tier);
  }
}

function leafy(b: Brush, x: number, tall: number, leaf: string, dark: string): void {
  const base = GROUND - 12;
  b.box('#4a3020', x - 2, base - tall, 5, tall);
  for (const [dx, dy, r] of [
    [0, -8, 15],
    [-12, 2, 11],
    [12, 0, 12],
  ] as const) {
    b.blob(INK, x + dx, base - tall + dy, r + 1);
    b.blob(dark, x + dx, base - tall + dy, r);
    b.blob(leaf, x + dx - 2, base - tall + dy - 3, r - 4);
  }
}

function lantern(b: Brush, x: number): void {
  const base = GROUND - 12;
  b.box('#8a8a84', x - 2, base - 16, 4, 16);
  b.box('#9a9a94', x - 5, base - 24, 10, 8);
  b.rect('#ffd257', x - 2, base - 22, 4, 4);
  b.box('#7a7a74', x - 7, base - 28, 14, 4);
}

/** A temple roof: wide eaves that sweep up at the ends. */
function roof(b: Brush, x: number, y: number, w: number, h: number, colour: string): void {
  for (let row = 0; row < h; row++) {
    const inset = Math.round(((h - row) / h) ** 2 * w * 0.22);
    b.rect(row === 0 ? INK : colour, x + inset, y + row, w - inset * 2, 1);
  }
  b.rect(INK, x - 3, y + h, w + 6, 2);
  b.rect(INK, x - 5, y + h - 2, 4, 2);
  b.rect(INK, x + w + 1, y + h - 2, 4, 2);
}

function building(b: Brush, x: number, w: number, tall: number, wall: string): void {
  const base = GROUND - 12;
  b.box(wall, x, base - tall, w, tall);
  for (let wy = base - tall + 6; wy < base - 14; wy += 11)
    for (let wx = x + 4; wx < x + w - 6; wx += 9) b.rect('#9fc4d8', wx, wy, 5, 6);
}

function awning(b: Brush, x: number, y: number, w: number): void {
  b.rect(INK, x - 1, y - 1, w + 2, 9);
  for (let stripe = 0; stripe < w; stripe += 6)
    b.rect(
      Math.floor(stripe / 6) % 2 === 0 ? '#d3202f' : '#f4f0e6',
      x + stripe,
      y,
      Math.min(6, w - stripe),
      7,
    );
}

function cone(b: Brush, x: number): void {
  const base = GROUND - 12;
  b.box('#ff7a2a', x - 3, base - 3, 7, 3);
  b.box('#ff7a2a', x - 1, base - 10, 3, 7);
  b.rect('#f4f0e6', x - 1, base - 7, 3, 2);
}

function leaves(b: Brush, colours: readonly string[], count: number): void {
  for (let leaf = 0; leaf < count; leaf++)
    b.rect(
      colours[leaf % colours.length] ?? '#d3202f',
      b.random() * W,
      GROUND - 10 + b.random() * 36,
      2,
      1,
    );
}

/* ---------- the ten places ---------- */

const PAINT: Record<StageId, (b: Brush) => void> = {
  station: (b) => {
    sky(b, '#9fc4e0', '#c8dcea');
    building(b, 4, 44, 78, '#c9b8a0');
    building(b, 52, 34, 100, '#8a94a8');
    b.box('#ffd257', 58, 46, 22, 8);
    building(b, 198, 68, 66, '#b8a890');
    // the station's glass canopy
    b.box('#e6ecf0', 90, 86, 104, 54);
    b.box('#7fa8c0', 84, 78, 116, 8);
    for (let post = 96; post < 190; post += 22) b.rect('#5a6a78', post, 86, 2, 54);
    b.box('#3a4654', 124, 104, 36, 36);
    // the marathon's tape and cones along the road
    b.rect('#f4f0e6', 0, 128, W, 2);
    for (let flag = 0; flag < W; flag += 10)
      b.rect(flag % 20 === 0 ? '#d3202f' : '#3a6ad0', flag, 124, 6, 4);
    floor(b, '#4a4c58', '#6a6c78');
    b.rect('#f4f0e6', 0, GROUND + 8, W, 2);
    for (let x = 18; x < W; x += 58) cone(b, x);
  },
  arcade: (b) => {
    b.rect('#d8e6ee', 0, 0, W, GROUND);
    // the arched glass roof and its ribs
    for (let rib = 0; rib < 7; rib++) {
      b.rect('#8a94a8', rib * 44 + 2, 0, 2, 40 - Math.abs(rib - 3) * 2);
      b.rect('#b8c6d0', rib * 44 + 4, 26 - Math.abs(rib - 3) * 2, 42, 2);
    }
    for (let shop = 0; shop < 5; shop++) {
      const x = shop * 56 - 6;
      b.box(['#e8d8c0', '#d8c0a8', '#c8d0b8'][shop % 3] ?? '#e8d8c0', x, 48, 52, 92);
      awning(b, x + 3, 82, 46);
      b.box('#3a2a20', x + 8, 96, 36, 44);
      b.rect(['#ffd257', '#ffb7c8', '#9fe07a'][shop % 3] ?? '#ffd257', x + 12, 104, 28, 20);
      b.box('#d3202f', x + 22, 56, 8, 14);
      b.rect('#ffd257', x + 24, 59, 4, 8);
    }
    floor(b, '#b8a890', '#d8c8b0', 9);
  },
  lawn: (b) => {
    sky(b, '#8fc0e6', '#c8e2f0');
    hills(b, '#7aa86a', 96);
    hills(b, '#5f9454', 112);
    pine(b, 22, 62);
    pine(b, 250, 70);
    leafy(b, 206, 44, '#c8a8a0', '#a88880');
    b.box('#d3202f', 96, 134, 26, 4);
    b.rect('#f4f0e6', 102, 134, 4, 4);
    floor(b, '#6aa85a', '#8fc86a');
  },
  pond: (b) => {
    sky(b, '#a8c8e0', '#d0e2ee');
    hills(b, '#6a9a6a', 92);
    // the five-storey pagoda
    for (let tier = 0; tier < 5; tier++) {
      const w = 34 + tier * 7,
        y = 20 + tier * 18;
      b.box('#5a3a2a', 135 - w / 4, y + 6, w / 2, 12);
      roof(b, 135 - w / 2, y, w, 6, '#6a7078');
    }
    b.rect(INK, 134, 6, 2, 14);
    leafy(b, 40, 52, '#9fc86a', '#6a9a4a');
    leafy(b, 232, 46, '#9fc86a', '#6a9a4a');
    // the water, and the pagoda in it
    b.rect('#6a9ac0', 0, 118, W, 24);
    b.rect('#8ab4d4', 0, 118, W, 2);
    for (let ripple = 0; ripple < 14; ripple++)
      b.rect('#a8cce4', b.random() * W, 122 + b.random() * 16, 10, 1);
    b.rect('#5a7a98', 122, 120, 26, 18);
    lantern(b, 86);
    lantern(b, 190);
    floor(b, '#a8a8a0', '#c8c8c0', 7);
  },
  maples: (b) => {
    sky(b, '#c8d8e0', '#e8e0d0');
    hills(b, '#a87a4a', 100);
    leafy(b, 30, 58, '#e8483a', '#b8302a');
    leafy(b, 96, 70, '#ffb347', '#d98a2a');
    leafy(b, 176, 64, '#e8483a', '#b8302a');
    leafy(b, 244, 54, '#ffd257', '#d9a520');
    for (let x = 12; x < W; x += 22) lantern(b, x);
    floor(b, '#b8b0a0', '#d0c8b8');
    leaves(b, ['#e8483a', '#ffb347', '#ffd257'], 70);
  },
  roadside: (b) => {
    sky(b, '#9fc4e0', '#c8dcea');
    hills(b, '#5f9454', 100);
    pine(b, 30, 64);
    pine(b, 226, 58);
    // the low stone wall
    b.box('#9a9a94', 0, 124, W, 16);
    for (let stone = 0; stone < W; stone += 18) b.rect('#7a7a74', stone, 124, 1, 16);
    // the deer-warning board
    b.box('#5a3c26', 96, 96, 3, 44);
    b.box('#2f7a4a', 82, 78, 32, 24);
    b.rect('#f4f0e6', 86, 82, 10, 7);
    b.rect('#f4f0e6', 100, 82, 10, 7);
    b.rect('#f4f0e6', 86, 92, 24, 5);
    // the vending machine
    b.box('#d3202f', 160, 92, 24, 48);
    b.rect('#f4f0e6', 163, 96, 18, 22);
    b.rect('#ffd257', 163, 122, 18, 3);
    floor(b, '#a8a8a8', '#c4c4c4', 8);
  },
  stall: (b) => {
    sky(b, '#9fc4e0', '#c8dcea');
    hills(b, '#5f9454', 104);
    pine(b, 26, 66);
    pine(b, 240, 60);
    lantern(b, 64);
    // the senbei cart
    b.box('#8a5a2a', 112, 112, 66, 28);
    b.box('#5a3c26', 114, 82, 3, 30);
    b.box('#5a3c26', 173, 82, 3, 30);
    awning(b, 106, 74, 78);
    for (let stack = 0; stack < 5; stack++) {
      b.box('#d9a860', 118 + stack * 12, 102, 9, 10);
      b.rect('#f4f0e6', 118 + stack * 12, 106, 9, 2);
    }
    b.box('#f4f0e6', 132, 118, 24, 12);
    b.box('#b98a4a', 190, 96, 2, 44);
    floor(b, '#b09468', '#c8ac80');
  },
  gate: (b) => {
    sky(b, '#a8c8e0', '#d0e2ee');
    pine(b, 16, 70);
    pine(b, 256, 66);
    // Nandaimon: two roofs on a forest of pillars
    b.box('#4a3024', 62, 60, 146, 22);
    b.box('#4a3024', 54, 96, 162, 44);
    for (let pillar = 0; pillar < 6; pillar++) {
      b.box('#6a4030', 58 + pillar * 30, 96, 7, 44);
      b.rect('#2a1c18', 67 + pillar * 30, 100, 19, 40);
    }
    b.rect('#3a2a20', 121, 100, 26, 40);
    roof(b, 42, 40, 186, 20, '#6a7078');
    roof(b, 30, 80, 210, 16, '#6a7078');
    floor(b, '#b0aca0', '#cac6ba', 8);
  },
  street: (b) => {
    sky(b, '#9fc4e0', '#c8dcea');
    // the great hall's roof, far behind
    roof(b, 80, 62, 110, 16, '#7a8088');
    b.rect('#c8c0b0', 92, 80, 86, 60);
    for (let stand = 0; stand < 4; stand++) {
      const x = stand * 72 - 8;
      b.box('#8a5a2a', x, 100, 56, 40);
      awning(b, x - 2, 92, 60);
      for (let toy = 0; toy < 5; toy++)
        b.rect(
          ['#ffb7c8', '#ffd257', '#9fe07a', '#9fd8ff'][toy % 4] ?? '#ffd257',
          x + 4 + toy * 10,
          106,
          7,
          9,
        );
    }
    // the ice cream stand's giant cone
    b.box('#d9a860', 128, 76, 8, 14);
    b.blob(INK, 132, 72, 8);
    b.blob('#f4f0e6', 132, 72, 7);
    for (let flag = 0; flag < W; flag += 12)
      b.rect(
        ['#d3202f', '#ffd257', '#3a6ad0'][Math.floor(flag / 12) % 3] ?? '#d3202f',
        flag,
        54 + Math.abs((flag % 96) - 48) / 8,
        7,
        5,
      );
    floor(b, '#b0aca0', '#cac6ba', 8);
  },
  hall: (b) => {
    sky(b, '#a8c8e0', '#d8e6ee');
    // the Daibutsuden
    b.box('#f0e8d8', 28, 84, 214, 56);
    for (let beam = 0; beam < 9; beam++) b.rect('#4a3024', 30 + beam * 26, 84, 4, 56);
    b.rect('#4a3024', 28, 104, 214, 3);
    b.box('#2a1c18', 116, 104, 38, 36);
    b.blob('#ffd257', 135, 124, 9);
    b.rect('#e8a820', 129, 130, 12, 10);
    roof(b, 10, 54, 250, 30, '#6a7078');
    roof(b, 44, 26, 182, 24, '#6a7078');
    b.box('#f0e8d8', 60, 50, 150, 6);
    b.box('#ffd257', 46, 18, 5, 9);
    b.box('#ffd257', 219, 18, 5, 9);
    floor(b, '#d0ccc0', '#e4e0d4', 9);
  },
};

const made = new Map<StageId, HTMLCanvasElement>();

/**
 * Whether a place's finished picture is ready. A picture fills the screen as it is and has its
 * floor lower down than the code-drawn places, which are seen through the fight's close-up.
 */
export function stageIsPicture(id: StageId): boolean {
  const picture = PICTURE[id];
  return picture !== undefined && picture.complete && picture.naturalWidth > 1;
}

/** The picture of a place, W by H world pixels at SCALE. */
export function stagePicture(id: StageId): HTMLCanvasElement {
  const ready = made.get(id);
  if (ready !== undefined) return ready;
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  const picture = PICTURE[id];
  const loaded = picture === undefined || (picture.complete && picture.naturalWidth > 1);
  if (ctx !== null) {
    if (picture !== undefined && loaded) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      PAINT[id](brush(ctx));
    }
  }
  // until a picture has loaded its place is the code-drawn one, and is painted again next time
  if (loaded) made.set(id, canvas);
  return canvas;
}
