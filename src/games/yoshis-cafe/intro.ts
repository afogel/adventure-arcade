// yoshis-cafe: the opening cutscene, in the manner of Sakescade's and Chiongong's: full-screen
// pictures with the words on top, a tap to turn the page. Just the facts: a cafe in Kyoto, Yoshi,
// and coffee there every morning of the stay. The pictures are painted in code here until the art
// sheets arrive.

import { t } from './i18n';

const W = 160,
  H = 240,
  PICTURE_SCALE = 4;

export interface Page {
  /** The small line above the name: where this is. */
  step: string;
  name: string;
  story: string;
  /** Where the picture drifts from and to, as percentages across it, when the screen is wider. */
  pan: readonly [number, number];
}

export const INTRO: readonly Page[] = [
  {
    step: t('KYOTO'),
    name: t("YOSHI'S CAFE"),
    story: t('A small coffee bar in Kyoto, run by Yoshi. Ariel and Arielle met him here.'),
    pan: [40, 60],
  },
  {
    step: t('KYOTO'),
    name: t('EVERY MORNING'),
    story: t('Coffee at the counter with Yoshi, every morning of the stay.'),
    pan: [60, 40],
  },
  {
    step: t('THE MENU'),
    name: t('SEVEN COFFEES'),
    story: t(
      'Drip coffee, Ethiopia, Duo, Latte, Dirty Espresso, the coffee that has the orange in it, and a babychino. Yoshi is very particular about every one.',
    ),
    pan: [40, 60],
  },
];

const OUTLINE = '#1a1018';

/** Paints the picture for page `index` and returns it as a data URI. */
export function introPicture(index: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = W * PICTURE_SCALE;
  canvas.height = H * PICTURE_SCALE;
  const ctx = canvas.getContext('2d');
  if (ctx === null) return '';
  ctx.setTransform(PICTURE_SCALE, 0, 0, PICTURE_SCALE, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const paint = (c: string, x: number, y: number, w = 1, h = 1): void => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  /** A person seen from the front, head and shoulders over a counter or a whole figure. */
  const person = (
    x: number,
    y: number,
    skin: string,
    hair: string,
    top: string,
    opts: { glasses?: boolean; cap?: boolean; long?: boolean; apron?: boolean },
  ): void => {
    paint(OUTLINE, x - 1, y + 11, 16, 14);
    paint(top, x, y + 12, 14, 13);
    if (opts.apron === true) paint('#2a2a30', x + 4, y + 13, 6, 12);
    paint(OUTLINE, x + 1, y - 1, 12, 13);
    paint(skin, x + 2, y, 10, 11);
    if (opts.cap === true) {
      paint(OUTLINE, x, y - 2, 14, 4);
      paint('#4a3a2a', x + 1, y - 1, 12, 2);
    } else {
      paint(hair, x + 2, y, 10, 3);
      if (opts.long === true) {
        paint(hair, x, y + 1, 3, 13);
        paint(hair, x + 11, y + 1, 3, 13);
      }
    }
    paint(OUTLINE, x + 4, y + 5, 2, 2);
    paint(OUTLINE, x + 8, y + 5, 2, 2);
    if (opts.glasses === true) {
      paint('#e8e8f0', x + 3, y + 4, 4, 1);
      paint('#e8e8f0', x + 7, y + 4, 4, 1);
      paint('#e8e8f0', x + 3, y + 7, 4, 1);
      paint('#e8e8f0', x + 7, y + 7, 4, 1);
    }
    paint('#e88a8a', x + 3, y + 8, 1, 1);
    paint('#e88a8a', x + 10, y + 8, 1, 1);
    paint(OUTLINE, x + 5, y + 9, 4, 1);
  };
  const ariel = (x: number, y: number): void => {
    person(x, y, '#f0cfb0', '#3a2418', '#2f5a8a', { glasses: true });
  };
  const arielle = (x: number, y: number): void => {
    person(x, y, '#f3d6bd', '#5a3020', '#c94f7c', { long: true });
  };
  const yoshi = (x: number, y: number): void => {
    person(x, y, '#e8b896', '#1d1612', '#5a3a24', { glasses: true, cap: true, apron: true });
  };
  const cup = (x: number, y: number, liquid: string): void => {
    paint(OUTLINE, x - 1, y - 1, 9, 9);
    paint('#f6f0e4', x, y, 7, 7);
    paint(liquid, x + 1, y + 1, 5, 2);
    paint(OUTLINE, x + 7, y + 2, 2, 3);
  };
  const steam = (x: number, y: number): void => {
    for (let i = 0; i < 3; i++) paint('#fff3dc99', x + (i % 2), y - i * 4, 1, 3);
  };

  if (index === 0) {
    // the street at dawn and the cafe front: wooden lattice, a noren curtain, a lamp
    const sky = ctx.createLinearGradient(0, 0, 0, 120);
    sky.addColorStop(0, '#f2b880');
    sky.addColorStop(1, '#ffe7c4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 120);
    paint('#b8a8a0', 0, 60, 40, 60);
    paint('#a89890', 120, 50, 40, 70);
    paint('#3b2618', 20, 70, 120, 110);
    paint(OUTLINE, 14, 64, 132, 8);
    paint('#2a1a12', 16, 66, 128, 4);
    for (let x = 24; x < 136; x += 4) paint('#5a3a24', x, 74, 1, 40);
    paint('#ffd257', 40, 120, 80, 40); // the warm window
    paint('#e0a050', 40, 150, 80, 10);
    paint('#3b2618', 79, 120, 2, 40);
    // noren curtain over the door
    paint('#2a3a6a', 54, 76, 52, 20);
    for (let x = 66; x < 106; x += 13) paint('#3b2618', x, 84, 1, 12);
    paint('#fff3dc', 74, 80, 12, 8); // a coffee cup motif
    paint('#2a3a6a', 77, 82, 6, 2);
    paint('#a8a8b0', 0, 180, W, 60);
    for (let x = 0; x < W; x += 20) paint('#989aa2', x, 180, 1, 60);
    paint('#ffd257', 24, 100, 6, 8); // hanging lamp
    paint(OUTLINE, 26, 96, 2, 4);
    ariel(56, 186);
    arielle(90, 186);
  } else if (index === 1) {
    // inside: the counter, Yoshi behind it, the two of you in front with your cups
    paint('#3b2618', 0, 0, W, H);
    for (let x = 0; x < W; x += 16) paint('#33200f', x, 0, 1, 140);
    paint('#5a3a24', 10, 40, 140, 3);
    for (let i = 0; i < 8; i++) paint(i % 2 === 0 ? '#c8a070' : '#f3e3c3', 16 + i * 17, 30, 9, 10);
    paint('#b8b8c4', 110, 70, 36, 34);
    paint('#d8343c', 114, 76, 4, 4);
    paint('#ffd257', 74, 0, 12, 6);
    yoshi(70, 76);
    paint(OUTLINE, 0, 117, W, 1);
    paint('#8a5a2a', 0, 118, W, 6);
    paint('#5a3a24', 0, 124, W, 20);
    cup(40, 108, '#3a2010');
    steam(43, 104);
    cup(108, 108, '#e8d2b0');
    steam(111, 104);
    ariel(30, 150);
    arielle(110, 150);
    paint('#2a1a12', 0, 200, W, 40);
  } else {
    // the menu board, in chalk on black
    paint('#3b2618', 0, 0, W, H);
    paint(OUTLINE, 18, 60, 124, 150);
    paint('#5a3a24', 20, 62, 120, 146);
    paint('#1f2a24', 24, 66, 112, 138);
    const families = ['#c9a080', '#c9a080', '#e0a050', '#e0a050', '#e0a050', '#f3e3c3', '#f3e3c3'];
    families.forEach((colour, i) => {
      const y = 76 + i * 18;
      paint(colour, 32, y, 6, 6); // a chalk cup for each line of the menu
      for (let x = 44; x < 44 + 40 + ((i * 17) % 40); x += 3) paint('#e8e8e0', x, y + 2, 2, 2);
      paint('#e8e8e0', 116, y + 1, 10, 4); // the price
    });
    paint('#ff9a1a', 128, 146, 5, 5); // a chalk orange next to the orange one
  }
  return canvas.toDataURL('image/png');
}
