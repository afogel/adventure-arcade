// Kabanzai!: how the things look. Everything is drawn in code: each thing is a block of its own
// colour, one cell per cell, seen from the front and a little above (so a layer shows as a lip
// along its front edge), with a ten-pixel picture of what it is on top.
import type { BagSize, Cell, Kind } from './rules';

/** A cell's width and depth on screen, and how far up/left one layer lifts it (3-face cabinet view). */
export const CELL = 13;
export const LIFT = 5;
export const SHIFT_X = 2;

/** Top-left corner of cell (x, y, z)'s top face on screen. */
export function cellTop(
  left: number,
  top: number,
  x: number,
  y: number,
  z: number,
): [number, number] {
  return [left + x * CELL - (z + 1) * SHIFT_X, top + y * CELL - (z + 1) * LIFT];
}

/** Sprite atlas geometry (built by tools/build_kabanzai.py). */
export const ICON_CELL = 48;
export const ICON_COLS = 10;

export interface KabanzaiSprites {
  room: HTMLImageElement;
  items: HTMLImageElement;
}

export interface DrawPileOptions {
  sprites?: KabanzaiSprites;
  /** Bag ceiling height (layers); when set, draws layer-height stack pips on stacked top cells. */
  bagHeight?: number;
  /** Active layer slice (0..h-1): layers > slice draw as faint X-ray wireframes, layers < slice dim. */
  slice?: number | null;
  /** Per-item highlight color (e.g. crack red, smell green, pad cyan) during hover preview. */
  highlights?: ReadonlyMap<number, string>;
}

const INK: Record<string, string> = {
  k: '#1d1208',
  w: '#ffffff',
  r: '#d83a3a',
  p: '#ff9ab0',
  o: '#ff9a4a',
  y: '#ffd257',
  g: '#58b04a',
  b: '#4a8fd8',
  n: '#2a3f7a',
  s: '#c9c9d6',
  t: '#7a5232',
  c: '#f3e3c0',
  m: '#a3a068',
  v: '#9a6bff',
};

const TEE = [
  '..kk..kk..',
  '.kwwkkwwk.',
  'kwwwwwwwwk',
  'kwkwwwwkwk',
  '.kkwbbwkk.',
  '..kwwwwk..',
  '..kwbbwk..',
  '..kwwwwk..',
  '..kwwwwk..',
  '..kkkkkk..',
];
const SOCK = [
  '...kkkk...',
  '...kwwk...',
  '...kbbk...',
  '...kwwk...',
  '...kwwk...',
  '...kwwkk..',
  '...kwwwwk.',
  '...kwwwwwk',
  '....kwwwwk',
  '.....kkkk.',
];
const TOWEL = [
  '..s..s....',
  '...s..s...',
  '..s..s....',
  '.kkkkkkkk.',
  'kwwbwwbwwk',
  'kwwbwwbwwk',
  'kwwbwwbwwk',
  'kwwbwwbwwk',
  '.kkkkkkkk.',
  '..........',
];
/** Worn: white goes murky and the stripes go brown. */
const WORN = { w: 'm', b: 't' };

interface Look {
  /** Tile index in the 10x2 sprite atlas (matching tools/build_kabanzai.py ITEM_IDS). */
  index: number;
  /** The colour of its top. */
  top: string;
  icon: readonly string[];
  /** Letters of the picture to paint in another ink. */
  swap?: Record<string, string>;
}

const LOOKS: Record<string, Look> = {
  socks: { index: 0, top: '#dbe9ff', icon: SOCK },
  tee: { index: 1, top: '#cfe6ff', icon: TEE },
  jeans: {
    index: 2,
    top: '#7d9ee0',
    icon: [
      '.kkkkkkkk.',
      '.knnnnnnk.',
      '.knynnynk.',
      '.knnnnnnk.',
      '.knnkknnk.',
      '.knnkknnk.',
      '.knnkknnk.',
      '.knnkknnk.',
      '.knnkknnk.',
      '.kkkkkkkk.',
    ],
  },
  yukata: {
    index: 3,
    top: '#9fb4f0',
    icon: [
      'kkkkkkkkkk',
      'knnnkknnnk',
      'knwnnnnwnk',
      'kkknnnnkkk',
      '..krrrrk..',
      '..knnwnk..',
      '..knwnnk..',
      '..knnnnk..',
      '..knnwnk..',
      '..kkkkkk..',
    ],
  },
  heattech: {
    index: 4,
    top: '#e6e6f2',
    icon: [
      '.kkkkkkkk.',
      '.ksskkssk.',
      '.ksssssrk.',
      '.kssssssk.',
      '.kkkkkkkk.',
      '.kssssssk.',
      '.kssssssk.',
      '.kssssssk.',
      '.kkkkkkkk.',
      '..........',
    ],
  },
  dsock: { index: 5, top: '#8f8c4e', icon: SOCK, swap: WORN },
  dundies: {
    index: 6,
    top: '#99915a',
    icon: [
      '..........',
      'kkkkkkkkkk',
      'kmmmmmmmmk',
      'kmmmmmmmmk',
      'kmmtmmmmmk',
      '.kmmmmmmk.',
      '.kmmkkmmk.',
      '..kmk.kmk.',
      '..kkk.kkk.',
      '..........',
    ],
  },
  dtee: { index: 7, top: '#868a4c', icon: TEE, swap: WORN },
  dtowel: { index: 8, top: '#a39a66', icon: TOWEL, swap: { w: 'c', b: 't', s: 'g' } },
  dhoodie: {
    index: 9,
    top: '#7d8248',
    icon: [
      '...kkkk...',
      '..kmmmmk..',
      '.kkmkkmkk.',
      'kmmkmmkmmk',
      'kmmmmmmmmk',
      'kmkmttmkmk',
      'kmkmttmkmk',
      'kkkmmmmkkk',
      '..kmmmmk..',
      '..kkkkkk..',
    ],
  },
  gacha: {
    index: 10,
    top: '#d9c2ff',
    icon: [
      '...kkkk...',
      '..kwwwwk..',
      '.kwwswwwk.',
      'kwwswwwwwk',
      'kkkkkkkkkk',
      'kvvvvvvvvk',
      'kvvvvvvvvk',
      '.kvvvvvvk.',
      '..kvvvvk..',
      '...kkkk...',
    ],
  },
  kitkat: {
    index: 11,
    top: '#ffcf6a',
    icon: [
      '..........',
      'kkkkkkkkkk',
      'kggggggggk',
      'kgrrrrrrgk',
      'kgrwwwwrgk',
      'kgrrrrrrgk',
      'kggggggggk',
      'kggyyggggk',
      'kkkkkkkkkk',
      '..........',
    ],
  },
  neko: {
    index: 12,
    top: '#ffb0a0',
    icon: [
      '.k.....k..',
      'kwk...kwk.',
      'kwwkkkwwkk',
      'kwwwwwwwkw',
      'kwkwwkwwkw',
      'kwwwpwwwkk',
      '.krrrrrk..',
      '.kwwywwk..',
      '.kwwwwwk..',
      '..kkkkk...',
    ],
  },
  cups: {
    index: 13,
    top: '#ffa9c8',
    icon: [
      '..........',
      '.kkkkkkkk.',
      '.kggggggk.',
      '.kbbbbbbk.',
      '.kbwbbwbk.',
      '.kbbwwbbk.',
      '.kbwbbwbk.',
      '.kbbbbbbk.',
      '..kkkkkk..',
      '..........',
    ],
  },
  sake: {
    index: 14,
    top: '#ffc0d8',
    icon: [
      '....kk....',
      '...kcck...',
      '...kcck...',
      '..kkcckk..',
      '.kggggggk.',
      '.kgwwwwgk.',
      '.kgwrrwgk.',
      '.kgwwwwgk.',
      '.kggggggk.',
      '.kkkkkkkk.',
    ],
  },
  tower: {
    index: 15,
    top: '#ffd9a0',
    icon: [
      '....kk....',
      '....rr....',
      '....ww....',
      '...krrk...',
      '...rwwr...',
      '..krrrrk..',
      '..rw..wr..',
      '.krr..rrk.',
      '.rw....wr.',
      'krr....rrk',
    ],
  },
  umbrella: {
    index: 16,
    top: '#ffe08a',
    icon: [
      '....kk....',
      '..kkvvkk..',
      '.kvvvvvvk.',
      'kvvvvvvvvk',
      'kvkvkkvkvk',
      '.k..kk..k.',
      '....kk....',
      '....kk....',
      '....kk.k..',
      '....kkkk..',
    ],
  },
  bowl: {
    index: 17,
    top: '#ff9f8f',
    icon: [
      '..kkkkkk..',
      '.krrrrrrk.',
      'krryyyyrrk',
      'kryyywwyrk',
      'kryyywoyrk',
      'krygyyyyrk',
      'kryyypyyrk',
      'krryyyyrrk',
      '.krrrrrrk.',
      '..kkkkkk..',
    ],
  },
  daruma: {
    index: 18,
    top: '#ffb35a',
    icon: [
      '..kkkkkk..',
      '.krrrrrrk.',
      'krrccccrrk',
      'krckcckcrk',
      'krccccccrk',
      'krrckkcrrk',
      'krrrrrrrrk',
      'kryrrrryrk',
      '.krrrrrrk.',
      '..kkkkkk..',
    ],
  },
  torii: {
    index: 19,
    top: '#ffc48a',
    icon: [
      'kkkkkkkkkk',
      'krrrrrrrrk',
      'kkkkkkkkkk',
      '.krk..krk.',
      'kkkkkkkkkk',
      'krrrrrrrrk',
      'kkkkkkkkkk',
      '.krk..krk.',
      '.krk..krk.',
      '.kkk..kkk.',
    ],
  },
};
const PLAIN: Look = { index: -1, top: '#cccccc', icon: [] };

/** `#rrggbb` made darker (factor below 1) or lighter (above 1). */
function shade(hex: string, factor: number): string {
  const channel = (from: number): number =>
    Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(from, from + 2), 16) * factor)));
  return `rgb(${String(channel(1))},${String(channel(3))},${String(channel(5))})`;
}

interface Paint {
  top: string;
  front: string;
  side: string;
  edge: string;
}
const paints = new Map<string, Paint>();
function paintOf(kind: Kind): Paint {
  let paint = paints.get(kind.id);
  if (paint === undefined) {
    const { top } = LOOKS[kind.id] ?? PLAIN;
    paint = {
      top,
      front: shade(top, 0.72),
      side: shade(top, 0.52),
      edge: shade(top, 0.36),
    };
    paints.set(kind.id, paint);
  }
  return paint;
}

function fillPoly(
  ctx: CanvasRenderingContext2D,
  color: string,
  pts: readonly (readonly [number, number])[],
): void {
  const first = pts[0];
  if (first === undefined) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i < pts.length; i++) {
    const pt = pts[i];
    if (pt !== undefined) ctx.lineTo(pt[0], pt[1]);
  }
  ctx.closePath();
  ctx.fill();
}

function strokeLine(
  ctx: CanvasRenderingContext2D,
  color: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width = 1,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawIcon(
  ctx: CanvasRenderingContext2D,
  kind: Kind,
  x: number,
  y: number,
  drawSize: number,
  sprites?: KabanzaiSprites,
): void {
  const look = LOOKS[kind.id] ?? PLAIN;
  if (sprites?.items.complete === true && sprites.items.naturalWidth > 0 && look.index >= 0) {
    const col = look.index % ICON_COLS;
    const row = Math.floor(look.index / ICON_COLS);
    ctx.drawImage(
      sprites.items,
      col * ICON_CELL,
      row * ICON_CELL,
      ICON_CELL,
      ICON_CELL,
      x,
      y,
      drawSize,
      drawSize,
    );
    return;
  }
  const px = drawSize / 10;
  look.icon.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const letter = row.charAt(i);
      const ink = INK[look.swap?.[letter] ?? letter];
      if (ink === undefined) continue;
      ctx.fillStyle = ink;
      ctx.fillRect(x + i * px, y + j * px, px, px);
    }
  });
}

/** What has happened to a packed thing, shown on it. */
export type Mark = 'smelly' | 'cracked' | 'padded' | 'none';

/** A thing to draw: its cells where they are (in the bag's cells), and what to show on it. */
export interface Shown {
  kind: Kind;
  cells: readonly Cell[];
  mark?: Mark;
  /** Bubble-wrapped fragile item sheen. */
  wrapped?: boolean;
  /** Airtight zip-pouch sealed dirty clothing border. */
  sealed?: boolean;
  /** Vertical drop/cascade animation offset in layers (positive floats above). */
  zOffset?: number;
}

const keyOf = (x: number, y: number, z: number): number => x + 16 * y + 256 * z + 4096;
const colKey = (x: number, y: number): number => x + 16 * y;

/** Where the picture goes: one cell, or a square of four when the thing has one on top. */
function iconSpot(cells: readonly Cell[]): { x: number; y: number; z: number; big: boolean } {
  const has = (x: number, y: number, z: number): boolean =>
    cells.some((c) => c[0] === x && c[1] === y && c[2] === z);
  const tops = cells
    .filter(([x, y, z]) => !has(x, y, z + 1))
    .sort((a, b) => b[2] - a[2] || b[1] - a[1] || a[0] - b[0]);
  for (const [x, y, z] of tops) {
    if (
      has(x + 1, y, z) &&
      has(x, y - 1, z) &&
      has(x + 1, y - 1, z) &&
      !has(x + 1, y, z + 1) &&
      !has(x, y - 1, z + 1) &&
      !has(x + 1, y - 1, z + 1)
    )
      return { x, y: y - 1, z, big: true };
  }
  const [x, y, z] = tops[0] ?? [0, 0, 0];
  return { x, y, z, big: false };
}

function drawMark(
  ctx: CanvasRenderingContext2D,
  mark: Mark,
  x: number,
  y: number,
  time: number,
): void {
  if (mark === 'smelly') {
    // three wisps rising off it
    ctx.fillStyle = '#7bd14a';
    for (let wisp = 0; wisp < 3; wisp++) {
      const rise = (time * 5 + wisp * 3) % 9;
      const sway = Math.floor(rise / 2) % 2;
      ctx.fillRect(x + 2 + wisp * 3 + sway, y + 7 - rise, 1, 2);
    }
  } else if (mark === 'cracked') {
    ctx.fillStyle = '#1d1208';
    const crack: readonly (readonly [number, number])[] = [
      [5, 0],
      [4, 1],
      [4, 2],
      [5, 3],
      [6, 4],
      [5, 5],
      [4, 6],
      [3, 7],
      [4, 8],
      [5, 9],
      [7, 4],
      [8, 3],
      [2, 6],
      [1, 6],
    ];
    for (const [cx, cy] of crack) ctx.fillRect(x + 2 + cx, y + 2 + cy, 1, 1);
  } else if (mark === 'padded') {
    // a twinkle in the corner
    const lit = Math.floor(time * 3) % 2 === 0;
    ctx.fillStyle = lit ? '#ffffff' : '#bfffb0';
    ctx.fillRect(x + 2, y + 2, 3, 1);
    ctx.fillRect(x + 3, y + 1, 1, 3);
  }
}

/**
 * Draws things that share a bag in 3-face cabinet projection (bottom to top, back to front, left
 * to right), so nearer and higher cells cover the ones behind. (`left`, `top`) is where the far
 * left corner of the bag's floor is on screen.
 */
export function drawPile(
  ctx: CanvasRenderingContext2D,
  things: readonly Shown[],
  left: number,
  top: number,
  time = 0,
  options?: DrawPileOptions,
): void {
  const slice = options?.slice ?? null;
  const sprites = options?.sprites;
  const bagHeight = options?.bagHeight;
  const highlights = options?.highlights;
  const baseAlpha = ctx.globalAlpha;

  const owner = new Map<number, number>();
  const maxZ = new Map<number, number>();
  const cells: { x: number; y: number; z: number; who: number }[] = [];
  things.forEach((thing, who) => {
    for (const [x, y, z] of thing.cells) {
      owner.set(keyOf(x, y, z), who);
      cells.push({ x, y, z, who });
      if (slice === null || z <= slice) {
        const ck = colKey(x, y);
        maxZ.set(ck, Math.max(maxZ.get(ck) ?? -1, z));
      }
    }
  });
  cells.sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  const spots = things.map((thing) => iconSpot(thing.cells));
  const same = (x: number, y: number, z: number, who: number): boolean =>
    owner.get(keyOf(x, y, z)) === who;
  const open = (x: number, y: number, z: number): boolean =>
    (slice !== null && z + 1 > slice) || !owner.has(keyOf(x, y, z + 1));

  for (const { x, y, z, who } of cells) {
    const thing = things[who];
    const spot = spots[who];
    if (thing === undefined || spot === undefined) continue;
    const paint = paintOf(thing.kind);
    const zDraw = z + (thing.zOffset ?? 0);
    const [sx, sy] = cellTop(left, top, x, y, zDraw);
    const bx = sx + SHIFT_X;
    const by = sy + LIFT;

    // Layers above the active slice render as faint X-ray wireframes so lower layers stay clear.
    if (slice !== null && z > slice) {
      ctx.globalAlpha = baseAlpha * 0.16;
      ctx.strokeStyle = paint.edge;
      ctx.lineWidth = 0.75;
      ctx.strokeRect(sx + 0.5, sy + 0.5, CELL - 1, CELL - 1);
      strokeLine(ctx, paint.edge, sx + CELL, sy, bx + CELL, by, 0.75);
      strokeLine(ctx, paint.edge, sx + CELL, sy + CELL, bx + CELL, by + CELL, 0.75);
      strokeLine(ctx, paint.edge, sx, sy + CELL, bx, by + CELL, 0.75);
      ctx.globalAlpha = baseAlpha;
      continue;
    }

    ctx.globalAlpha = slice !== null && z < slice ? baseAlpha * 0.52 : baseAlpha;

    // Overhang / bridge shadow: if there is empty air directly underneath, project down onto the surface below.
    if (z > 0 && !owner.has(keyOf(x, y, z - 1))) {
      let below = -1;
      for (let sz = z - 1; sz >= 0; sz--) {
        if (owner.has(keyOf(x, y, sz))) {
          below = sz;
          break;
        }
      }
      const surfZ = below + 1;
      const fx = left + x * CELL - surfZ * SHIFT_X;
      const fy = top + y * CELL - surfZ * LIFT;
      ctx.fillStyle = 'rgba(29,18,8,0.34)';
      ctx.fillRect(fx + 1, fy + 1, CELL - 2, CELL - 2);
      ctx.save();
      ctx.setLineDash([1.5, 1.5]);
      strokeLine(ctx, 'rgba(29,18,8,0.45)', fx + 1, fy + CELL - 1, bx + 1, by + CELL - 1, 0.75);
      strokeLine(
        ctx,
        'rgba(29,18,8,0.45)',
        fx + CELL - 1,
        fy + CELL - 1,
        bx + CELL - 1,
        by + CELL - 1,
        0.75,
      );
      ctx.restore();
    }

    // Front face (+y): skewed parallelogram down-right from top edge to bottom plane.
    fillPoly(ctx, paint.front, [
      [sx, sy + CELL],
      [sx + CELL, sy + CELL],
      [bx + CELL, by + CELL],
      [bx, by + CELL],
    ]);
    if (!same(x - 1, y, z, who)) strokeLine(ctx, paint.edge, sx, sy + CELL, bx, by + CELL);
    if (!same(x + 1, y, z, who))
      strokeLine(ctx, paint.edge, sx + CELL, sy + CELL, bx + CELL, by + CELL);
    if (!same(x, y, z - 1, who)) strokeLine(ctx, paint.edge, bx, by + CELL, bx + CELL, by + CELL);
    else strokeLine(ctx, 'rgba(29,18,8,0.34)', bx, by + CELL, bx + CELL, by + CELL, 0.75);

    // Right face (+x): darkest shade for crisp 3D volume.
    fillPoly(ctx, paint.side, [
      [sx + CELL, sy],
      [bx + CELL, by],
      [bx + CELL, by + CELL],
      [sx + CELL, sy + CELL],
    ]);
    if (!same(x, y - 1, z, who)) strokeLine(ctx, paint.edge, sx + CELL, sy, bx + CELL, by);
    if (!same(x, y + 1, z, who))
      strokeLine(ctx, paint.edge, sx + CELL, sy + CELL, bx + CELL, by + CELL);
    if (!same(x, y, z - 1, who)) strokeLine(ctx, paint.edge, bx + CELL, by, bx + CELL, by + CELL);
    else strokeLine(ctx, 'rgba(29,18,8,0.34)', bx + CELL, by, bx + CELL, by + CELL, 0.75);

    // Top face (+z): square, slightly lighter the higher it sits.
    ctx.fillStyle = paint.top;
    ctx.fillRect(sx, sy, CELL, CELL);
    if (z > 0) {
      ctx.fillStyle = `rgba(255,255,255,${String(0.08 * z)})`;
      ctx.fillRect(sx, sy, CELL, CELL);
    }

    // Ambient occlusion shadows cast by taller neighbors behind or to the left.
    const behindTall = (maxZ.get(colKey(x, y - 1)) ?? -1) > z;
    const leftTall = (maxZ.get(colKey(x - 1, y)) ?? -1) > z;
    if (behindTall) {
      ctx.fillStyle = 'rgba(29,18,8,0.26)';
      ctx.fillRect(sx, sy, CELL, 2);
    }
    if (leftTall) {
      ctx.fillStyle = 'rgba(29,18,8,0.20)';
      ctx.fillRect(sx, sy, 2, CELL);
    }

    // Inner top-left bevel highlight on unshadowed exposed edges.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    if (!same(x, y - 1, z, who) && !behindTall) ctx.fillRect(sx + 1, sy + 1, CELL - 2, 1);
    if (!same(x - 1, y, z, who) && !leftTall) ctx.fillRect(sx + 1, sy + 1, 1, CELL - 2);

    ctx.fillStyle = paint.edge;
    if (!same(x - 1, y, z, who)) ctx.fillRect(sx, sy, 1, CELL);
    if (!same(x + 1, y, z, who)) ctx.fillRect(sx + CELL - 1, sy, 1, CELL);
    if (!same(x, y - 1, z, who)) ctx.fillRect(sx, sy, CELL, 1);
    if (!same(x, y + 1, z, who)) ctx.fillRect(sx, sy + CELL - 1, CELL, 1);

    if (thing.kind.fragile && !same(x, y, z + 1, who)) {
      // corner ticks, like the tape on a FRAGILE box
      ctx.fillStyle = '#ffffff';
      for (const [cx, cy] of [
        [1, 1],
        [CELL - 2, 1],
        [1, CELL - 2],
        [CELL - 2, CELL - 2],
      ] as const)
        ctx.fillRect(sx + cx, sy + cy, 1, 1);
    }

    // Shimmering sky-blue/white bubble-wrap overlay on protected fragile items.
    if (thing.wrapped === true && open(x, y, z)) {
      const shimmer = Math.sin(time * 5 + x + y) > 0;
      ctx.fillStyle = shimmer ? 'rgba(255,255,255,0.38)' : 'rgba(180,235,255,0.24)';
      ctx.fillRect(sx + 1, sy + 1, CELL - 2, CELL - 2);
      ctx.fillStyle = shimmer ? '#ffffff' : '#bfefff';
      for (const [bxDot, byDot] of [
        [2, 2],
        [CELL - 4, 2],
        [2, CELL - 4],
        [CELL - 4, CELL - 4],
      ] as const) {
        ctx.fillRect(sx + bxDot, sy + byDot, 2, 2);
      }
      ctx.strokeStyle = '#ff9ad8';
      ctx.lineWidth = 0.75;
      ctx.strokeRect(sx + 0.5, sy + 0.5, CELL - 1, CELL - 1);
    }

    // Crisp mint-cyan airtight zip-seal line along top edge of sealed dirty clothes.
    if (thing.sealed === true && open(x, y, z)) {
      ctx.fillStyle = 'rgba(126,242,212,0.18)';
      ctx.fillRect(sx + 1, sy + 1, CELL - 2, CELL - 2);
      ctx.fillStyle = '#7ef2d4';
      ctx.fillRect(sx + 1, sy + 1, CELL - 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx + 2, sy + 1, 2, 1);
      ctx.fillRect(sx + CELL - 4, sy + 1, 2, 1);
      ctx.fillStyle = '#7ef2d4';
      if (!same(x - 1, y, z, who)) ctx.fillRect(sx + 1, sy + 1, 1, CELL - 2);
      if (!same(x + 1, y, z, who)) ctx.fillRect(sx + CELL - 2, sy + 1, 1, CELL - 2);
      if (!same(x, y + 1, z, who)) ctx.fillRect(sx + 1, sy + CELL - 2, CELL - 2, 1);
    }

    // Neighbor impact highlight during hover preview (crack red, smell green, pad cyan).
    const glow = highlights?.get(who);
    if (glow !== undefined && open(x, y, z)) {
      ctx.fillStyle = glow;
      if (!same(x - 1, y, z, who)) ctx.fillRect(sx, sy, 1.5, CELL);
      if (!same(x + 1, y, z, who)) ctx.fillRect(sx + CELL - 1.5, sy, 1.5, CELL);
      if (!same(x, y - 1, z, who)) ctx.fillRect(sx, sy, CELL, 1.5);
      if (!same(x, y + 1, z, who)) ctx.fillRect(sx, sy + CELL - 1.5, CELL, 1.5);
    }

    // SNES sprite icon once the last cell under it is down and open.
    const last = spot.big ? spot.x + 1 === x && spot.y + 1 === y : spot.x === x && spot.y === y;
    if (last && spot.z === z) {
      const under: readonly (readonly [number, number])[] = spot.big
        ? [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
          ]
        : [[0, 0]];
      if (under.every(([dx, dy]) => open(spot.x + dx, spot.y + dy, z))) {
        const [ix, iy] = cellTop(left, top, spot.x, spot.y, zDraw);
        if (spot.big) drawIcon(ctx, thing.kind, ix + 1, iy + 1, 24, sprites);
        else drawIcon(ctx, thing.kind, ix + 0.5, iy + 0.5, 12, sprites);
        if (thing.mark !== undefined && thing.mark !== 'none')
          drawMark(ctx, thing.mark, sx, sy, time);
      }
    }

    // Compact layer-height stack pips in top-right corner of stacked top cells (gold at ceiling).
    if (bagHeight !== undefined && z >= 1 && open(x, y, z)) {
      const layers = z + 1;
      const px = sx + CELL - 4;
      const py = sy + 1;
      ctx.fillStyle = 'rgba(29,18,8,0.78)';
      ctx.fillRect(px, py, 3, layers * 2 + 1);
      ctx.fillStyle = z >= bagHeight - 1 ? '#ffd257' : '#fff3dc';
      for (let i = 0; i < layers; i++) {
        ctx.fillRect(px + 1, py + 1 + i * 2, 1, 1);
      }
    }

    ctx.globalAlpha = baseAlpha;
  }
}

/**
 * An open 3D bag seen from the front-right-above: a backpack or wheeled case around a floor of
 * cells, with depth-graded back & left interior walls showing every layer, plus optional fill pips.
 * (`left`, `top`) is the far left corner of its floor.
 */
export function drawShell(
  ctx: CanvasRenderingContext2D,
  look: 'pack' | 'case',
  size: BagSize,
  left: number,
  top: number,
  fullLayers?: readonly boolean[],
  activeSlice?: number | null,
): void {
  const box = (color: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const w = size.w * CELL;
  const d = size.d * CELL;
  const riseX = size.h * SHIFT_X;
  const riseY = size.h * LIFT;
  const rimX = left - riseX;
  const rimY = top - riseY;
  const x0 = rimX - 4;
  const y0 = rimY - 4;
  const x1 = left + w + 4;
  const y1 = top + d + 4;
  const shell = look === 'case' ? '#2f8f8a' : '#d8553a';
  const trim = look === 'case' ? '#1f6662' : '#9c3a26';
  const light = look === 'case' ? '#58bbb4' : '#f28268';

  // Drop shadow on the tatami mat.
  box('#00000028', x0 + 3, y1 + 1, x1 - x0 + 1, 4);
  box('#00000038', x0 + 2, y1, x1 - x0, 2);

  if (look === 'case') {
    // Telescopic brushed-metal pull handle centered on the top rim.
    box('#1d1208', rimX + w / 2 - 11, y0 - 6, 22, 7);
    box('#9397a8', rimX + w / 2 - 9, y0 - 4, 18, 5);
    box('#dcdce8', rimX + w / 2 - 9, y0 - 4, 18, 1);
    box('#464a58', rimX + w / 2 - 6, y0 - 2, 12, 2);
    // Twin caster wheels on the bottom edge.
    box('#1d1208', left + 1, y1, 7, 3);
    box('#5e606e', left + 2, y1 + 1, 5, 1);
    box('#1d1208', x1 - 12, y1, 7, 3);
    box('#5e606e', x1 - 11, y1 + 1, 5, 1);
  } else {
    // Woven grab loop and padded shoulder straps.
    box('#1d1208', rimX + w / 2 - 6, y0 - 5, 12, 6);
    box(trim, rimX + w / 2 - 4, y0 - 3, 8, 4);
    box(light, rimX + w / 2 - 4, y0 - 3, 8, 1);
    box('#1d1208', x0 - 3, y0 + 10, 4, y1 - y0 - 20);
    box(trim, x0 - 2, y0 + 11, 2, y1 - y0 - 22);
    box(light, x0 - 2, y0 + 11, 1, y1 - y0 - 24);
    box('#1d1208', x1 - 1, y0 + 10, 4, y1 - y0 - 20);
    box(trim, x1, y0 + 11, 2, y1 - y0 - 22);
    box(light, x1, y0 + 11, 1, y1 - y0 - 24);
  }

  // Outer ink border & main body.
  box('#1d1208', x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
  box(shell, x0, y0, x1 - x0, y1 - y0);
  // Top bevel highlight and lower shadow rim.
  box(light, x0, y0, x1 - x0, 1);
  box(light, x0, y0, 1, y1 - y0 - 2);
  box(trim, x0, y1 - 2, x1 - x0, 2);

  if (look === 'case') {
    for (let ry = y0 + 8; ry < y1 - 6; ry += 12) {
      box(trim, x0, ry, 2, 1);
      box(trim, x1 - 2, ry, 2, 1);
    }
    for (const [cx, cy] of [
      [x0, y0],
      [x1 - 4, y0],
      [x0, y1 - 4],
      [x1 - 4, y1 - 4],
    ] as const) {
      box('#164d4a', cx, cy, 4, 4);
      box('#7cd2cc', cx + 1, cy + 1, 1, 1);
    }
  } else {
    for (let sx = x0 + 4; sx < x1 - 3; sx += 5) {
      box('#ffd9b5', sx, y0 + 1, 2, 1);
      box('#ffd9b5', sx, y1 - 3, 2, 1);
    }
  }

  // Depth-graded back & left interior wall bands (one band per layer).
  const backBands = ['#c9ba96', '#ded1b2', '#f3ead6'];
  const leftBands = ['#b0a07d', '#c5b794', '#dcd0b3'];
  for (let layer = 0; layer < size.h; layer++) {
    const xLo = left - layer * SHIFT_X;
    const yLo = top - layer * LIFT;
    const xHi = left - (layer + 1) * SHIFT_X;
    const yHi = top - (layer + 1) * LIFT;
    const isActive = activeSlice === layer;
    const backColor = isActive
      ? '#ffe7a6'
      : (backBands[Math.min(layer, backBands.length - 1)] ?? '#f3ead6');
    const leftColor = isActive
      ? '#e3c882'
      : (leftBands[Math.min(layer, leftBands.length - 1)] ?? '#dcd0b3');

    // Back wall band.
    fillPoly(ctx, backColor, [
      [xLo, yLo],
      [xLo + w, yLo],
      [xHi + w, yHi],
      [xHi, yHi],
    ]);
    // Left wall band.
    fillPoly(ctx, leftColor, [
      [xLo, yLo],
      [xLo, yLo + d],
      [xHi, yHi + d],
      [xHi, yHi],
    ]);
    if (layer > 0) {
      strokeLine(ctx, '#9f8f6b', xLo, yLo, xLo + w, yLo, 0.75);
      strokeLine(ctx, '#8c7c5a', xLo, yLo, xLo, yLo + d, 0.75);
    }
  }
  // Vertical corner crease connecting floor corner up-left to top rim corner.
  strokeLine(ctx, '#8a7a58', left, top, rimX, rimY, 0.75);

  // Subtle vertical cell dividers along the back wall.
  for (let x = 1; x < size.w; x++) {
    strokeLine(ctx, 'rgba(138,122,88,0.45)', left + x * CELL, top, rimX + x * CELL, rimY, 0.75);
  }
  // Subtle depth cell dividers along the left wall.
  for (let y = 1; y < size.d; y++) {
    strokeLine(ctx, 'rgba(118,102,72,0.45)', left, top + y * CELL, rimX, rimY + y * CELL, 0.75);
  }

  // Interior floor (z = 0) with crisp grid lines and subtle center dots.
  box('#d6c8a6', left, top, w, d);
  for (let y = 0; y < size.d; y++) {
    for (let x = 0; x < size.w; x++) {
      const fx = left + x * CELL;
      const fy = top + y * CELL;
      box('#c0b08a', fx + Math.floor(CELL / 2), fy + Math.floor(CELL / 2), 1, 1);
    }
  }
  for (let x = 1; x < size.w; x++) box('#b6a47d', left + x * CELL, top, 1, d);
  for (let y = 1; y < size.d; y++) box('#b6a47d', left, top + y * CELL, w, 1);
  box('#00000024', left, top, w, 2);
  box('#00000018', left, top, 2, d);

  // Crisp hexagonal 3D opening outline & brass zipper track around the carved rim (no corner gaps).
  ctx.strokeStyle = '#1d1208';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(rimX, rimY);
  ctx.lineTo(rimX + w, rimY);
  ctx.lineTo(left + w, top);
  ctx.lineTo(left + w, top + d);
  ctx.lineTo(left, top + d);
  ctx.lineTo(rimX, rimY + d);
  ctx.closePath();
  ctx.stroke();

  for (let zx = rimX; zx < rimX + w; zx += 3) box('#d6ae4b', zx, rimY - 1, 1, 1);
  for (let zy = rimY; zy < rimY + d; zy += 3) box('#d6ae4b', rimX - 1, zy, 1, 1);
  for (let zx = left; zx < left + w; zx += 3) box('#d6ae4b', zx, top + d, 1, 1);
  for (let zy = top; zy < top + d; zy += 3) box('#d6ae4b', left + w, zy, 1, 1);
  for (let t = 0; t < size.h; t++) {
    const f = (t + 0.5) / size.h;
    box('#d6ae4b', Math.round(rimX + w + f * riseX) - 1, Math.round(rimY + f * riseY) - 1, 1, 1);
    box('#d6ae4b', Math.round(rimX + f * riseX) - 1, Math.round(rimY + d + f * riseY), 1, 1);
  }

  // Layer-fill indicator pips along the left outer rim (bright gold when layer is 100% full).
  for (let layer = 0; layer < size.h; layer++) {
    const pipX = x0 + 1;
    const pipY = top - (layer + 1) * LIFT + 1;
    const full = fullLayers?.[layer] === true;
    box('#1d1208', pipX, pipY, 2, 3);
    box(full ? '#ffd257' : activeSlice === layer ? '#fff3dc' : '#4a4035', pipX, pipY + 0.5, 2, 2);
  }
}

/**
 * Miniature front elevation cross-section showing an item's (x, z) silhouette inside a bag of
 * height `bagHeight`. Tall pieces sticking above the dashed gold ceiling pulse red.
 */
export function drawElevation(
  ctx: CanvasRenderingContext2D,
  kind: Kind,
  cells: readonly Cell[],
  bagHeight: number,
  cx: number,
  cy: number,
  clock: number,
  reduceMotion: boolean,
): void {
  const s = 5;
  const cols = 4;
  const frameW = cols * s;
  const frameH = bagHeight * s;
  const x0 = Math.round(cx - frameW / 2);
  const baseY = Math.round(cy + frameH / 2);
  const topY = baseY - frameH;

  // Background frame & faint horizontal layer bands.
  ctx.fillStyle = '#171022';
  ctx.fillRect(x0 - 1, topY - 1, frameW + 2, frameH + 2);
  for (let layer = 0; layer < bagHeight; layer++) {
    ctx.fillStyle = layer % 2 === 0 ? '#2b223d' : '#352a4c';
    ctx.fillRect(x0, baseY - (layer + 1) * s, frameW, s);
  }

  // Center the shape horizontally in the 4-cell frame.
  let minX = Infinity;
  let maxX = -Infinity;
  for (const [x] of cells) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
  }
  const shapeW = maxX - minX + 1;
  const offX = (cols - shapeW) / 2 - minX;

  // Track front-most depth per (x, z) so rear-only cells shade slightly darker.
  const frontDepth = new Map<string, number>();
  for (const [x, y, z] of cells) {
    const key = `${String(x)},${String(z)}`;
    frontDepth.set(key, Math.max(frontDepth.get(key) ?? -1, y));
  }

  const paint = paintOf(kind);
  const pulse = reduceMotion ? 1 : 0.6 + 0.4 * Math.sin(clock * 10);
  for (const [key, maxY] of frontDepth) {
    const [xs, zs] = key.split(',');
    const x = Number(xs);
    const z = Number(zs);
    const px = Math.round(x0 + (x + offX) * s);
    const py = baseY - (z + 1) * s;
    const over = z >= bagHeight;
    if (over) {
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#ff5a4a';
      ctx.fillRect(px, py, s, s);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffd2c8';
    } else {
      ctx.fillStyle = maxY > 0 ? paint.top : paint.front;
      ctx.fillRect(px, py, s, s);
      ctx.strokeStyle = paint.edge;
    }
    ctx.lineWidth = 0.75;
    ctx.strokeRect(px + 0.375, py + 0.375, s - 0.75, s - 0.75);
  }

  // Dashed gold ceiling (LID) line at z = bagHeight.
  ctx.save();
  ctx.setLineDash([2, 1.5]);
  strokeLine(ctx, '#ffd257', x0 - 2, topY, x0 + frameW + 2, topY, 1);
  ctx.restore();
}

/** Crisp 5-point star centered at (cx, cy) with outer radius r for the 3-Star Progress Bar. */
export function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  filled: boolean,
  glow = false,
): void {
  const inner = r * 0.46;
  const trace = (scale: number): void => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = (i % 2 === 0 ? r : inner) * scale;
      const px = cx + Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };
  if (glow && filled) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,210,87,0.38)';
    trace(1.45);
    ctx.fill();
    ctx.restore();
  }
  trace(1);
  if (filled) {
    ctx.fillStyle = '#ffd257';
    ctx.fill();
    ctx.strokeStyle = '#6b4108';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.fillStyle = '#fff9d6';
    ctx.fillRect(cx - 0.6, cy - r * 0.45, 1.2, 1.2);
  } else {
    ctx.fillStyle = '#231a33';
    ctx.fill();
    ctx.strokeStyle = '#6e608a';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

/** Every thing's picture must be ten rows of ten letters, in inks there are, with a unique atlas index. */
export function iconProblems(kinds: readonly Kind[]): string[] {
  const problems: string[] = [];
  const seen = new Set<number>();
  for (const kind of kinds) {
    const look = LOOKS[kind.id];
    if (look === undefined) {
      problems.push(`${kind.id}: no look`);
      continue;
    }
    if (!Number.isInteger(look.index) || look.index < 0 || look.index >= kinds.length) {
      problems.push(`${kind.id}: invalid index ${String(look.index)}`);
    } else if (seen.has(look.index)) {
      problems.push(`${kind.id}: duplicate index ${String(look.index)}`);
    } else {
      seen.add(look.index);
    }
    if (look.icon.length !== 10) problems.push(`${kind.id}: ${String(look.icon.length)} rows`);
    look.icon.forEach((row, j) => {
      if (row.length !== 10) problems.push(`${kind.id}: row ${String(j)} is ${String(row.length)}`);
      for (const letter of row)
        if (letter !== '.' && INK[look.swap?.[letter] ?? letter] === undefined)
          problems.push(`${kind.id}: no ink ${letter}`);
    });
  }
  return problems;
}
