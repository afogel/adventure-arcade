// sakescade: the stand-in pictures, drawn in code one pixel at a time until the painted sheets
// arrive. Everything is drawn once into small canvases and stamped from there.
import type { BlockKind, Special } from './rules';

export const TILE = 36;

/** Label colours: the main colour, a light and a dark shade. */
export const LABELS: readonly { main: string; light: string; dark: string }[] = [
  { main: '#3f86e0', light: '#a8d4ff', dark: '#1f4a94' }, // water
  { main: '#e8a81e', light: '#ffe28a', dark: '#9a6410' }, // rice
  { main: '#d8352a', light: '#ff8f7a', dark: '#8a1a16' }, // crane
  { main: '#3fa04a', light: '#9be08a', dark: '#1d5a2a' }, // pine
  { main: '#f07fb0', light: '#ffd0e4', dark: '#a63a70' }, // sakura
  { main: '#8a5ad8', light: '#cdb4ff', dark: '#4a2a8a' }, // kiku
];

const INK = '#2b2118',
  STRAW = '#eadfc2',
  STRAW_LINE = '#d6c9a4',
  STRAW_SHADE = '#bfb08a',
  ROPE = '#c9ad6e',
  ROPE_DARK = '#8a7340',
  WHITE = '#fffaf0';

type Px = (c: string, x: number, y: number, w?: number, h?: number) => void;

function sheet(w: number, h: number): { canvas: HTMLCanvasElement; px: Px } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('no canvas');
  return {
    canvas,
    px: (c, x, y, w2 = 1, h2 = 1) => {
      g.fillStyle = c;
      g.fillRect(x, y, w2, h2);
    },
  };
}

function disc(px: Px, c: string, cx: number, cy: number, r: number): void {
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y + r * 0.6));
    px(c, cx - half, cy + y, half * 2 + 1, 1);
  }
}

/** A box with its corners nipped off. */
function slab(px: Px, c: string, x: number, y: number, w: number, h: number, nip = 2): void {
  px(c, x + nip, y, w - nip * 2, h);
  px(c, x, y + nip, w, h - nip * 2);
  if (nip > 1) px(c, x + 1, y + 1, w - 2, h - 2);
}

/**
 * The straw-wrapped barrel every tile sits in: a bulging body, a rope round the top and one
 * round the bottom, and the rope net under it.
 */
function barrel(px: Px, body = STRAW, line = STRAW_LINE, shade = STRAW_SHADE, rope = ROPE): void {
  slab(px, INK, 3, 2, 30, 32, 4);
  slab(px, body, 4, 3, 28, 30, 4);
  for (let y = 5; y < 32; y += 2) px(line, 6, y, 24, 1);
  px(shade, 4, 8, 2, 20);
  px(shade, 30, 8, 2, 20);
  px(WHITE, 7, 4, 10, 1);
  for (const y of [6, 26]) {
    px(INK, 4, y - 1, 28, 1);
    px(rope, 4, y, 28, 2);
    px(INK, 4, y + 2, 28, 1);
    for (let x = 5; x < 31; x += 3) px(ROPE_DARK, x, y + (x % 2), 1, 1);
  }
  // the net of rope under the lower band
  for (let x = 6; x < 30; x += 4) {
    px(rope, x, 29, 1, 1);
    px(rope, x + 1, 30, 1, 1);
    px(rope, x + 2, 31, 1, 1);
    px(rope, x + 3, 30, 1, 1);
  }
}

/** The label of each colour: a different shape for each, so they read without the colour. */
function label(px: Px, color: number): void {
  const c = LABELS[color] ?? { main: '#888', light: '#ccc', dark: '#444' };
  const cx = 18,
    cy = 16;
  if (color === 0) {
    // water: a blue disc with waves
    disc(px, c.dark, cx, cy, 7);
    disc(px, c.main, cx, cy, 6);
    for (const [y, o] of [
      [13, 0],
      [16, 2],
      [19, 0],
    ] as const)
      for (let x = -5; x <= 4; x += 4) {
        px(WHITE, cx + x + o - 1, y, 2, 1);
        px(WHITE, cx + x + o + 1, y - 1, 2, 1);
      }
  } else if (color === 1) {
    // rice: a gold diamond with three grains
    for (let d = 0; d <= 7; d++) px(c.dark, cx - d, cy - 7 + d, d * 2 + 1, 15 - d * 2);
    for (let d = 0; d <= 5; d++) px(c.main, cx - d, cy - 5 + d, d * 2 + 1, 11 - d * 2);
    for (const [x, y] of [
      [-3, 1],
      [0, -3],
      [3, 1],
    ] as const) {
      px(WHITE, cx + x, cy + y - 1, 1, 4);
      px(WHITE, cx + x - 1, cy + y, 3, 2);
    }
  } else if (color === 2) {
    // crane: a red banner with a white crane
    px(c.dark, 8, 9, 20, 15);
    px(c.main, 9, 9, 18, 15);
    px(WHITE, cx - 1, cy - 3, 2, 6);
    px(WHITE, cx - 6, cy - 2, 5, 2);
    px(WHITE, cx + 1, cy - 2, 5, 2);
    px(WHITE, cx - 7, cy - 4, 2, 2);
    px(WHITE, cx + 5, cy - 4, 2, 2);
    px(WHITE, cx, cy - 6, 3, 3);
    px(INK, cx + 2, cy - 5, 1, 1);
    px(WHITE, cx - 1, cy + 3, 1, 3);
    px(WHITE, cx + 1, cy + 3, 1, 3);
  } else if (color === 3) {
    // pine: a green tree
    for (let tier = 0; tier < 3; tier++)
      for (let d = 0; d <= 3; d++) {
        const y = cy - 7 + tier * 4 + d;
        px(d === 3 ? c.dark : c.main, cx - d - tier - 1, y, (d + tier + 1) * 2 + 1, 1);
      }
    px(c.light, cx - 1, cy - 6, 1, 2);
    px(c.light, cx - 3, cy - 2, 2, 1);
    px(c.light, cx - 4, cy + 2, 2, 1);
    px('#6a4424', cx - 1, cy + 5, 3, 3);
  } else if (color === 4) {
    // sakura: five pink petals
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      disc(px, c.dark, Math.round(cx + Math.cos(a) * 4), Math.round(cy + Math.sin(a) * 4), 3);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      disc(px, c.main, Math.round(cx + Math.cos(a) * 4), Math.round(cy + Math.sin(a) * 4), 2);
      px(c.light, Math.round(cx + Math.cos(a) * 5), Math.round(cy + Math.sin(a) * 5), 1, 1);
    }
    disc(px, WHITE, cx, cy, 2);
    px('#d8352a', cx, cy, 1, 1);
  } else {
    // kiku: a violet square with a gold sunburst
    px(c.dark, 9, 8, 19, 17);
    px(c.main, 10, 9, 17, 15);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (let r = 3; r <= 6; r++)
        px('#ffd257', Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2);
    }
    disc(px, WHITE, cx, cy, 2);
  }
}

function drawTile(px: Px, color: number, special: Special): void {
  if (special === 'mallet') {
    // the lid-breaking mallet: no label of its own, it takes any
    px(INK, 15, 14, 6, 20);
    px('#b98548', 16, 14, 4, 19);
    px('#8a5a2a', 19, 14, 1, 19);
    slab(px, INK, 4, 4, 28, 15, 2);
    slab(px, '#e6b877', 5, 5, 26, 13, 2);
    px('#c98f4a', 5, 14, 26, 3);
    px('#fff1c9', 7, 6, 22, 2);
    LABELS.forEach((c, i) => {
      px(c.main, 6 + i * 4, 9, 4, 4);
    });
    px(INK, 9, 5, 1, 13);
    px(INK, 26, 5, 1, 13);
    return;
  }
  const c = LABELS[color] ?? { main: '#888', light: '#ccc', dark: '#444' };
  if (special === 'masu') {
    // a square cedar cup, seen from above, full to the brim
    px(INK, 3, 4, 30, 29);
    px('#e6b877', 4, 5, 28, 27);
    px('#c98f4a', 4, 28, 28, 4);
    px(INK, 8, 9, 20, 19);
    px(c.main, 9, 10, 18, 17);
    px(c.light, 10, 11, 16, 3);
    px(c.dark, 9, 24, 18, 3);
    px('#fff1c9', 5, 6, 26, 1);
    for (const [x, y] of [
      [4, 5],
      [29, 5],
      [4, 29],
      [29, 29],
    ] as const)
      px('#8a5a2a', x, y, 3, 3);
    px(WHITE, 12, 13, 4, 2);
    return;
  }
  if (special === 'tokkuri') {
    // a sake flask in the label's colour
    slab(px, INK, 13, 2, 10, 5, 1);
    px(WHITE, 14, 3, 8, 3);
    px(INK, 14, 6, 8, 8);
    px(c.light, 15, 6, 6, 8);
    slab(px, INK, 6, 12, 24, 22, 5);
    slab(px, c.main, 7, 13, 22, 20, 5);
    px(c.light, 9, 16, 3, 10);
    px(c.dark, 24, 16, 3, 13);
    px(WHITE, 8, 21, 20, 5);
    px(c.dark, 12, 23, 12, 1);
    return;
  }
  barrel(px);
  label(px, color);
  if (special === 'hoopH' || special === 'hoopV') {
    // two bright bamboo hoops, lying the way they will clear
    const band = (at: number): void => {
      if (special === 'hoopH') {
        px(INK, 1, at - 1, 34, 6);
        px('#7fd45a', 2, at, 32, 4);
        px('#d8ffb0', 2, at, 32, 1);
        px('#3f8a2a', 2, at + 3, 32, 1);
      } else {
        px(INK, at - 1, 1, 6, 34);
        px('#7fd45a', at, 2, 4, 32);
        px('#d8ffb0', at, 2, 1, 32);
        px('#3f8a2a', at + 3, 2, 1, 32);
      }
    };
    band(special === 'hoopH' ? 5 : 6);
    band(special === 'hoopH' ? 25 : 26);
  }
}

const cache = new Map<string, HTMLCanvasElement>();
function cached(key: string, w: number, h: number, draw: (px: Px) => void): HTMLCanvasElement {
  let canvas = cache.get(key);
  if (!canvas) {
    const made = sheet(w, h);
    draw(made.px);
    canvas = made.canvas;
    cache.set(key, canvas);
  }
  return canvas;
}

export function tileSprite(color: number, special: Special): HTMLCanvasElement {
  return cached(`t${String(color)}${special}`, TILE, TILE, (px) => {
    drawTile(px, color, special);
  });
}

/** The offering barrel: red lacquer, gold rope, and the brewery's star. */
export function offeringSprite(): HTMLCanvasElement {
  return cached('offering', TILE, TILE, (px) => {
    barrel(px, '#c8322f', '#a8241f', '#8a1a16', '#ffd257');
    const cx = 18,
      cy = 16;
    disc(px, WHITE, cx, cy, 7);
    for (let d = 0; d <= 5; d++) {
      px('#e8a81e', cx - d, cy - 5 + d, d * 2 + 1, 1);
      px('#e8a81e', cx - 5 + d, cy + 1 + d, 2, 1);
      px('#e8a81e', cx + 4 - d, cy + 1 + d, 2, 1);
    }
    px('#e8a81e', cx - 6, cy - 1, 13, 2);
    px('#e8a81e', cx - 3, cy + 1, 7, 2);
  });
}

export function blockSprite(kind: BlockKind, hp: number, frame = 0): HTMLCanvasElement {
  return cached(`b${kind}${String(hp)}${String(frame)}`, TILE, TILE, (px) => {
    if (kind === 'straw') {
      // a woven straw blanket; two layers have a rope tied round them
      px(INK, 2, 2, 32, 32);
      px('#d6b25e', 3, 3, 30, 30);
      for (let y = 3; y < 33; y += 5)
        for (let x = 3; x < 33; x += 5) {
          const dark = (x + y) % 2 === 0;
          px(dark ? '#b8923f' : '#ecd08a', x, y, 5, 2);
          px(dark ? '#ecd08a' : '#b8923f', x, y + 3, 5, 1);
        }
      px('#8a6a24', 3, 31, 30, 2);
      if (hp > 1) {
        px(INK, 15, 2, 6, 32);
        px(ROPE, 16, 2, 4, 32);
        px(INK, 2, 15, 32, 6);
        px(ROPE, 2, 16, 32, 4);
        for (let k = 3; k < 33; k += 3) {
          px(ROPE_DARK, 17, k, 2, 1);
          px(ROPE_DARK, k, 17, 1, 2);
        }
        px(INK, 13, 13, 10, 10);
        px('#ffd257', 14, 14, 8, 8);
      }
      return;
    }
    // wild yeast: a sour green blob with a scowl, bubbling
    const bob = frame === 0 ? 0 : 1;
    disc(px, INK, 18, 20 + bob, 13);
    disc(px, '#7ab82a', 18, 20 + bob, 12);
    disc(px, '#a4dc4a', 16, 17 + bob, 8);
    disc(px, INK, 8, 9 - bob, 4);
    disc(px, '#a4dc4a', 8, 9 - bob, 3);
    disc(px, INK, 29, 8 + bob, 3);
    disc(px, '#7ab82a', 29, 8 + bob, 2);
    px(INK, 11, 17 + bob, 4, 4);
    px(INK, 21, 17 + bob, 4, 4);
    px(WHITE, 12, 18 + bob, 2, 2);
    px(WHITE, 22, 18 + bob, 2, 2);
    px(INK, 10, 15 + bob, 5, 1);
    px(INK, 21, 15 + bob, 5, 1);
    px(INK, 14, 26 + bob, 8, 2);
    px('#5a2a8a', 15, 27 + bob, 6, 1);
  });
}

/** The floor of a cell with rice husk on it. */
export function huskSprite(layers: number): HTMLCanvasElement {
  return cached(`h${String(layers)}`, TILE, TILE, (px) => {
    px(layers > 1 ? '#7a5226' : '#b08a4e', 0, 0, TILE, TILE);
    px(layers > 1 ? '#5a3a18' : '#8a6a34', 0, 0, TILE, 1);
    px(layers > 1 ? '#5a3a18' : '#8a6a34', 0, 0, 1, TILE);
    const speck = layers > 1 ? '#a87a3e' : '#e0c88a';
    for (let i = 0; i < 26; i++) {
      const x = (i * 23 + 5) % 33,
        y = (i * 17 + 3) % 33;
      px(speck, x + 1, y + 1, 2, 1);
    }
    if (layers > 1)
      for (let i = 0; i < 10; i++) px('#3e2810', ((i * 19) % 31) + 2, ((i * 29) % 31) + 2, 2, 2);
  });
}
