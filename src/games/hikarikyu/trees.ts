// The tree art, shared by the forest and the pond: six uplit trees in a row, each a map of how
// much light that part of the tree takes (bright bark and leaf undersides, dark canopy tops).
// The scenes give the light its colour.
import { TREES, TREE_CELL } from './assets.js';
import { canvasOf } from './world';

export const TREE_KINDS = 6;

export interface TreeArt {
  /** false until the sheet has decoded; until then the scenes draw their own trees */
  ready: () => boolean;
  /**
   * How much light the tree takes at (u, v), each 0..1 across its square, from 0 to 1.
   * -1 where there is no tree.
   */
  lightAt: (kind: number, u: number, v: number) => number;
  /**
   * Draws tree `kind` lit in two colours that blend across it (no tree on the night was one
   * colour), its foot at the bottom middle of a `side` square.
   */
  draw: (
    g: CanvasRenderingContext2D,
    kind: number,
    low: string,
    high: string,
    x: number,
    foot: number,
    side: number,
  ) => void;
}

/** Loads the tree sheet; `then` runs once it can be drawn. */
export function treeArt(then: () => void): TreeArt {
  const cell = TREE_CELL;
  const [sheet, sheetG] = canvasOf(cell * TREE_KINDS, cell);
  const [tintCanvas, tint] = canvasOf(cell, cell);
  let data: Uint8ClampedArray | null = null;
  const image = new Image();
  image.addEventListener('load', () => {
    sheetG.drawImage(image, 0, 0);
    data = sheetG.getImageData(0, 0, sheet.width, sheet.height).data;
    then();
  });
  image.src = TREES;
  return {
    ready: () => data !== null,
    lightAt: (kind, u, v) => {
      if (!data || u < 0 || v < 0 || u >= 1 || v >= 1) return -1;
      const at = (Math.floor(v * cell) * sheet.width + kind * cell + Math.floor(u * cell)) * 4;
      if ((data[at + 3] ?? 0) < 128) return -1;
      return (data[at] ?? 0) / 255;
    },
    draw: (g, kind, low, high, x, foot, side) => {
      // the grey art, multiplied by the two colours and cut back to its own shape
      tint.globalCompositeOperation = 'source-over';
      tint.clearRect(0, 0, cell, cell);
      tint.drawImage(sheet, kind * cell, 0, cell, cell, 0, 0, cell, cell);
      tint.globalCompositeOperation = 'multiply';
      const blend = tint.createLinearGradient(cell * 0.2, cell * 0.95, cell * 0.8, cell * 0.15);
      blend.addColorStop(0.2, low);
      blend.addColorStop(0.8, high);
      tint.fillStyle = blend;
      tint.fillRect(0, 0, cell, cell);
      // lit from the ground: brightest at the foot, falling into shade towards the crown
      const fall = tint.createLinearGradient(0, cell, 0, 0);
      fall.addColorStop(0, '#ffffff');
      fall.addColorStop(0.45, '#d8d4e6');
      fall.addColorStop(1, '#6a6488');
      tint.fillStyle = fall;
      tint.fillRect(0, 0, cell, cell);
      tint.globalCompositeOperation = 'destination-in';
      tint.drawImage(sheet, kind * cell, 0, cell, cell, 0, 0, cell, cell);
      g.drawImage(tintCanvas, Math.round(x - side / 2), Math.round(foot - side), side, side);
    },
  };
}
