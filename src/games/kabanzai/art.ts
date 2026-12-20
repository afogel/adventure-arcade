// Kabanzai!: how the things look. Everything is drawn in code: each thing is a block of its own
// colour, one cell per cell, seen from the front and a little above (so a layer shows as a lip
// along its front edge), with a ten-pixel picture of what it is on top.
import type { BagSize, Cell, Kind } from './rules';

/** A cell's width and depth on screen, and how far up the screen one layer lifts it. */
export const CELL = 14;
export const LIFT = 4;

/** Sprite atlas geometry (built by tools/build_kabanzai.py). */
export const ICON_CELL = 48;
export const ICON_COLS = 10;

export interface KabanzaiSprites {
  room: HTMLImageElement;
  items: HTMLImageElement;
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
  edge: string;
}
const paints = new Map<string, Paint>();
function paintOf(kind: Kind): Paint {
  let paint = paints.get(kind.id);
  if (paint === undefined) {
    const { top } = LOOKS[kind.id] ?? PLAIN;
    paint = { top, front: shade(top, 0.68), edge: shade(top, 0.42) };
    paints.set(kind.id, paint);
  }
  return paint;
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
}

const keyOf = (x: number, y: number, z: number): number => x + 16 * y + 256 * z + 4096;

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
      ctx.fillRect(x + 2 + wisp * 4 + sway, y + 7 - rise, 1, 2);
    }
  } else if (mark === 'cracked') {
    ctx.fillStyle = '#1d1208';
    const crack: readonly (readonly [number, number])[] = [
      [6, 0],
      [5, 1],
      [5, 2],
      [6, 3],
      [7, 4],
      [6, 5],
      [5, 6],
      [4, 7],
      [5, 8],
      [6, 9],
      [8, 4],
      [9, 3],
      [3, 6],
      [2, 6],
    ];
    for (const [cx, cy] of crack) ctx.fillRect(x + 2 + cx, y + 2 + cy, 1, 1);
  } else if (mark === 'padded') {
    // a twinkle in the corner
    const lit = Math.floor(time * 3) % 2 === 0;
    ctx.fillStyle = lit ? '#ffffff' : '#bfffb0';
    ctx.fillRect(x + 10, y + 1, 3, 1);
    ctx.fillRect(x + 11, y, 1, 3);
  }
}

/**
 * Draws things that share a bag, cell by cell from the back row forward and from the floor up,
 * so nearer and higher cells cover the ones behind. (`left`, `top`) is where the far left corner
 * of the bag's floor is on screen.
 */
export function drawPile(
  ctx: CanvasRenderingContext2D,
  things: readonly Shown[],
  left: number,
  top: number,
  time = 0,
  sprites?: KabanzaiSprites,
): void {
  const owner = new Map<number, number>();
  const cells: { x: number; y: number; z: number; who: number }[] = [];
  things.forEach((thing, who) => {
    for (const [x, y, z] of thing.cells) {
      owner.set(keyOf(x, y, z), who);
      cells.push({ x, y, z, who });
    }
  });
  cells.sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
  const spots = things.map((thing) => iconSpot(thing.cells));
  const same = (x: number, y: number, z: number, who: number): boolean =>
    owner.get(keyOf(x, y, z)) === who;
  const open = (x: number, y: number, z: number): boolean => !owner.has(keyOf(x, y, z + 1));

  for (const { x, y, z, who } of cells) {
    const thing = things[who];
    const spot = spots[who];
    if (thing === undefined || spot === undefined) continue;
    const paint = paintOf(thing.kind);
    const sx = left + x * CELL;
    const sy = top + y * CELL - (z + 1) * LIFT;
    // the front
    ctx.fillStyle = paint.front;
    ctx.fillRect(sx, sy + CELL, CELL, LIFT);
    ctx.fillStyle = paint.edge;
    if (!same(x - 1, y, z, who)) ctx.fillRect(sx, sy + CELL, 1, LIFT);
    if (!same(x + 1, y, z, who)) ctx.fillRect(sx + CELL - 1, sy + CELL, 1, LIFT);
    if (!same(x, y, z - 1, who)) ctx.fillRect(sx, sy + CELL + LIFT - 1, CELL, 1);
    // the top, a touch lighter the higher it is
    ctx.fillStyle = paint.top;
    ctx.fillRect(sx, sy, CELL, CELL);
    if (z > 0) {
      ctx.fillStyle = `rgba(255,255,255,${String(0.12 * z)})`;
      ctx.fillRect(sx, sy, CELL, CELL);
    }
    // subtle 1px top-left inner bevel highlight on exposed top edges
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    if (!same(x, y - 1, z, who)) ctx.fillRect(sx + 1, sy + 1, CELL - 2, 1);
    if (!same(x - 1, y, z, who)) ctx.fillRect(sx + 1, sy + 1, 1, CELL - 2);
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
    // its picture and its mark, once the last cell under them is down, unless something sits on them
    const last = spot.big ? spot.x + 1 === x && spot.y + 1 === y : spot.x === x && spot.y === y;
    if (!last || spot.z !== z) continue;
    const under: readonly (readonly [number, number])[] = spot.big
      ? [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ]
      : [[0, 0]];
    if (!under.every(([dx, dy]) => open(spot.x + dx, spot.y + dy, z))) continue;
    const ix = left + spot.x * CELL;
    const iy = top + spot.y * CELL - (z + 1) * LIFT;
    if (spot.big) drawIcon(ctx, thing.kind, ix + 2, iy + 2, 24, sprites);
    else drawIcon(ctx, thing.kind, ix + 1, iy + 1, 12, sprites);
    if (thing.mark !== undefined && thing.mark !== 'none')
      drawMark(ctx, thing.mark, left + x * CELL, sy, time);
  }
}

/**
 * An open bag seen from the front and above, empty: a backpack or a wheeled case around a floor
 * of cells, with the far wall showing how many layers deep it is. (`left`, `top`) is the far
 * left corner of its floor.
 */
export function drawShell(
  ctx: CanvasRenderingContext2D,
  look: 'pack' | 'case',
  size: BagSize,
  left: number,
  top: number,
): void {
  const box = (color: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const w = size.w * CELL,
    d = size.d * CELL,
    rise = size.h * LIFT;
  const x0 = left - 4,
    y0 = top - rise - 4,
    x1 = left + w + 4,
    y1 = top + d + 4;
  const shell = look === 'case' ? '#2f8f8a' : '#d8553a',
    trim = look === 'case' ? '#1f6662' : '#9c3a26',
    light = look === 'case' ? '#58bbb4' : '#f28268';
  // drop shadow on the tatami mat
  box('#00000028', x0 + 2, y1 + 1, x1 - x0 + 1, 4);
  box('#00000038', x0 + 1, y1, x1 - x0, 2);
  if (look === 'case') {
    // telescopic brushed-metal pull handle with dark grip
    box('#1d1208', left + w / 2 - 11, y0 - 6, 22, 7);
    box('#9397a8', left + w / 2 - 9, y0 - 4, 18, 5);
    box('#dcdce8', left + w / 2 - 9, y0 - 4, 18, 1);
    box('#464a58', left + w / 2 - 6, y0 - 2, 12, 2);
    // twin caster wheels with subtle metallic rim highlight
    box('#1d1208', x0 + 5, y1, 7, 3);
    box('#5e606e', x0 + 6, y1 + 1, 5, 1);
    box('#1d1208', x1 - 12, y1, 7, 3);
    box('#5e606e', x1 - 11, y1 + 1, 5, 1);
  } else {
    // woven grab loop and padded shoulder straps
    box('#1d1208', left + w / 2 - 6, y0 - 5, 12, 6);
    box(trim, left + w / 2 - 4, y0 - 3, 8, 4);
    box(light, left + w / 2 - 4, y0 - 3, 8, 1);
    box('#1d1208', x0 - 3, y0 + 10, 4, y1 - y0 - 20);
    box(trim, x0 - 2, y0 + 11, 2, y1 - y0 - 22);
    box(light, x0 - 2, y0 + 11, 1, y1 - y0 - 24);
    box('#1d1208', x1 - 1, y0 + 10, 4, y1 - y0 - 20);
    box(trim, x1, y0 + 11, 2, y1 - y0 - 22);
    box(light, x1, y0 + 11, 1, y1 - y0 - 24);
  }
  // outer ink border & main body
  box('#1d1208', x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
  box(shell, x0, y0, x1 - x0, y1 - y0);
  // top bevel highlight and lower shadow rim
  box(light, x0, y0, x1 - x0, 1);
  box(light, x0, y0, 1, y1 - y0 - 2);
  box(trim, x0, y1 - 2, x1 - x0, 2);
  if (look === 'case') {
    // molded hardshell ribs along sides & beveled corner guards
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
    // stitched canvas dashes along backpack rim
    for (let sx = x0 + 4; sx < x1 - 3; sx += 5) {
      box('#ffd9b5', sx, y0 + 1, 2, 1);
      box('#ffd9b5', sx, y1 - 3, 2, 1);
    }
  }
  // brass zipper track framing the opening
  box('#1d1208', left - 1, top - rise - 1, w + 2, d + rise + 2);
  for (let zx = left; zx < left + w; zx += 3) {
    box('#d6ae4b', zx, top - rise - 1, 1, 1);
    box('#d6ae4b', zx, top + d, 1, 1);
  }
  for (let zy = top - rise; zy < top + d; zy += 3) {
    box('#d6ae4b', left - 1, zy, 1, 1);
    box('#d6ae4b', left + w, zy, 1, 1);
  }
  // the far wall, with a line for each layer, and the floor in cells
  box('#f3ead6', left, top - rise, w, rise);
  for (let layer = 1; layer < size.h; layer++) box('#d6c8a8', left, top - layer * LIFT, w, 1);
  box('#d9cdb0', left, top, w, d);
  // subtle stitched woven fabric dots across the interior floor
  for (let y = 0; y < size.d; y++) {
    for (let x = 0; x < size.w; x++) {
      const fx = left + x * CELL;
      const fy = top + y * CELL;
      box('#cfc1a1', fx + 3, fy + 3, 1, 1);
      box('#cfc1a1', fx + CELL - 4, fy + CELL - 4, 1, 1);
    }
  }
  for (let x = 1; x < size.w; x++) box('#c4b490', left + x * CELL, top, 1, d);
  for (let y = 1; y < size.d; y++) box('#c4b490', left, top + y * CELL, w, 1);
  box('#00000024', left, top, w, 2);
  box('#00000012', left, top, 1, d);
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
