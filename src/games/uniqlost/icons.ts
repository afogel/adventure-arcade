/**
 * Uniqlost's 10x10 pixel icons: the clothes on the shelves, pickups, hearts and signs.
 * Art key: k ink, m the icon's main colour, d that colour darker, w white, r red, y yellow, . clear.
 */
const ART = {
  tee: [
    '.kk....kk.',
    'kmmk..kmmk',
    'kmmmkkmmmk',
    'kmmmmmmmmk',
    '.kkmmmmkk.',
    '..kmmmmk..',
    '..kmmmmk..',
    '..kmmmmk..',
    '..kmmmmk..',
    '..kkkkkk..',
  ],
  ut: [
    '.kk....kk.',
    'kmmk..kmmk',
    'kmmmkkmmmk',
    'kmmmmmmmmk',
    '.kkmrrmkk.',
    '..krwwrk..',
    '..kmrrmk..',
    '..kmmmmk..',
    '..kmmmmk..',
    '..kkkkkk..',
  ],
  knit: [
    '.kkk..kkk.',
    'kmmmkkmmmk',
    'kmmmmmmmmk',
    'kmddddddmk',
    'kmkmmmmkmk',
    'kmkddddkmk',
    'kmkmmmmkmk',
    'kdkmmmmkdk',
    'kkkddddkkk',
    '..kkkkkk..',
  ],
  jacket: [
    '..kkkkkk..',
    '.kmmwwmmk.',
    'kmmmwmmmmk',
    'kddmwmmddk',
    'kmmmwmmmmk',
    'kddmwmmddk',
    'kmmmwmmmmk',
    'kddmwmmddk',
    'kmmmwmmmmk',
    'kkkkkkkkkk',
  ],
  jeans: [
    '.kkkkkkkk.',
    '.kmmmmmmk.',
    '.kmwmmwmk.',
    '.kmmmmmmk.',
    '.kmmkkmmk.',
    '.kmmkkmmk.',
    '.kmmkkmmk.',
    '.kmmkkmmk.',
    '.kddkkddk.',
    '.kkkkkkkk.',
  ],
  socks: [
    '.kkk......',
    '.kwk......',
    '.kmk..kkk.',
    '.kmk..kwk.',
    '.kmk..kmk.',
    'kmmk..kmk.',
    'kmdk.kmmk.',
    'kkk..kmdk.',
    '.....kkk..',
    '..........',
  ],
  kids: [
    '..........',
    '..kk..kk..',
    '.kmmkkmmk.',
    '.kmmmmmmk.',
    '..kmwwmk..',
    '..kmmmmk..',
    '..kmmmmk..',
    '..kmkkmk..',
    '..kk..kk..',
    '..........',
  ],
  bag: [
    '...kkkk...',
    '..k....k..',
    '..k....k..',
    '.kkkkkkkk.',
    '.kmmmmmmk.',
    '.kmrrrrmk.',
    '.kmrwwrmk.',
    '.kmrrrrmk.',
    '.kmmmmmmk.',
    '.kkkkkkkk.',
  ],
  shoes: [
    '..........',
    '..........',
    '.kkk......',
    '.kmmk.....',
    '.kmmmkkk..',
    '.kmmmmmmk.',
    'kmmwwmmmmk',
    'krrrrrrrrk',
    'kkkkkkkkkk',
    '..........',
  ],
  phones: [
    '..kkkkkk..',
    '.kmmmmmmk.',
    'km......mk',
    'k........k',
    'k........k',
    'kkk....kkk',
    'krrk..krrk',
    'krrk..krrk',
    'kkkk..kkkk',
    '..........',
  ],
  coin: [
    '..........',
    '...kkkk...',
    '..kyyyyk..',
    '.kywyyyyk.',
    '.kywyyyyk.',
    '.kyyyyyyk.',
    '.kyyyyyyk.',
    '..kyyyyk..',
    '...kkkk...',
    '..........',
  ],
  exit: [
    'kkkkkkkk..',
    'kmmmmmmk..',
    'kmmmmmmk..',
    'kmmmmmmkk.',
    'kmmmwmmmwk',
    'kmmmmmmkk.',
    'kmmmmmmk..',
    'kmmmmmmk..',
    'kmmmmmmk..',
    'kkkkkkkk..',
  ],
  heart: [
    '..........',
    '.kk...kk..',
    'krrk.krrk.',
    'krwrkrrrk.',
    'krrrrrrrk.',
    '.krrrrrk..',
    '..krrrk...',
    '...krk....',
    '....k.....',
    '..........',
  ],
  luck: [
    '...kkkk...',
    '..kyyyyk..',
    '.kkkkkkkk.',
    'krrrrrrrrk',
    'krrwwwwrrk',
    'krrwrrwrrk',
    'krrwwwwrrk',
    'krrrrrrrrk',
    'krrrrrrrrk',
    'kkkkkkkkkk',
  ],
  star: [
    '....kk....',
    '...kyyk...',
    'kkkkyykkkk',
    'kyyyyyyyyk',
    '.kyyyyyyk.',
    '..kyyyyk..',
    '.kyykkyyk.',
    '.kyk..kyk.',
    '.kk....kk.',
    '..........',
  ],
  lock: [
    '...kkkk...',
    '..k....k..',
    '..k....k..',
    '.kkkkkkkk.',
    '.kyyyyyyk.',
    '.kyykkyyk.',
    '.kyykkyyk.',
    '.kyyyyyyk.',
    '.kkkkkkkk.',
    '..........',
  ],
} as const;

export type IconName = keyof typeof ART;

/** Each icon's main colour (m in the art; d is a darker shade of it). */
const MAIN: Record<IconName, string> = {
  tee: '#7fc8ff',
  ut: '#ffffff',
  knit: '#e23b4e',
  jacket: '#3a4c90',
  jeans: '#4a78c8',
  socks: '#c8c8d0',
  kids: '#ffd84a',
  bag: '#e8d2a8',
  shoes: '#ffffff',
  phones: '#ffffff',
  coin: '#ffd84a',
  exit: '#4fbf6f',
  heart: '#ff5a7a',
  lock: '#ffd84a',
  luck: '#e23b4e',
  star: '#ffd84a',
};

const INK = '#1a1020';

/** `hex` (#rrggbb) with each channel scaled by `factor` (below 1 darkens it), as an rgb() colour. */
function shade(hex: string, factor: number): string {
  const value = parseInt(hex.slice(1), 16);
  const red = value >> 16;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return `rgb(${String(Math.round(red * factor))},${String(Math.round(green * factor))},${String(Math.round(blue * factor))})`;
}

const cache = new Map<IconName, HTMLCanvasElement>();

/** The icon drawn once at 1:1 on its own canvas, then kept. */
function icon(name: IconName): HTMLCanvasElement {
  const cached = cache.get(name);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 10;
  canvas.height = 10;
  const context = canvas.getContext('2d');
  const main = MAIN[name];
  const palette: Record<string, string> = {
    k: INK,
    m: main,
    d: shade(main, 0.68),
    w: '#ffffff',
    r: '#e23b4e',
    g: '#7f8a96',
    y: '#ffd84a',
  };
  if (context) {
    ART[name].forEach((row, rowIndex) => {
      for (let column = 0; column < 10; column++) {
        const colour = palette[row.charAt(column)];
        if (colour !== undefined) {
          context.fillStyle = colour;
          context.fillRect(column, rowIndex, 1, 1);
        }
      }
    });
  }
  cache.set(name, canvas);
  return canvas;
}

/** Draws icon `name` as an `size`-pixel square at (x, y), crisp. */
export function drawIcon(
  context: CanvasRenderingContext2D,
  name: IconName,
  x: number,
  y: number,
  size: number,
): void {
  context.imageSmoothingEnabled = false;
  context.drawImage(icon(name), x, y, size, size);
}
