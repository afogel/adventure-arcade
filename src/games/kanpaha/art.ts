// kanpaha: 160x240 scene renderer (4x on 640x960 canvas) — SNES sprites (bar, cast, drinks)
// with animated atmosphere accents, procedural fallback, and strategic counter HUD meters.

import { clamp, pixelPainter, textPainter } from '../engine/draw';
import type { BartenderId, BarState, Mood } from './rules';
import type { ItemArt } from './vocab';

export const W = 160;
export const H = 240;
export const SCALE = 4;

export const FACE_W = 39;
export const FACE_H = 37;
export const COUPLE_W = 31;
export const COUPLE_H = 29;
export const CUP_SIZE = 14;

export type CoupleMood = 'calm' | 'speak' | 'tipsy' | 'cheer' | 'flustered';

export interface KanpahaSprites {
  faces: HTMLImageElement;
  drinks: HTMLImageElement;
  bars: Readonly<Record<BartenderId, HTMLImageElement>>;
}

const BARTENDER_ROW: Readonly<Record<BartenderId, number>> = {
  kenta: 2,
  reiko: 3,
  kenjiro: 4,
  daiki: 5,
  tetsu: 6,
  goro: 7,
  hana: 8,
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
  biiru: 0,
  kakuteru: 1,
  omizu: 2,
  haibooru: 3,
  nihonshu: 4,
  chuuhai: 5,
  yakitori: 6,
  edamame: 7,
  gyoza: 8,
  karaage: 9,
};

const NOREN_THEMES: Readonly<
  Record<BartenderId, { cloth: string; weave: string; hem: string; rod: string }>
> = {
  kenta: { cloth: '#1b3152', weave: '#264470', hem: '#c84333', rod: '#785032' },
  goro: { cloth: '#7c241b', weave: '#993226', hem: '#e6a944', rod: '#7a5230' },
  reiko: { cloth: '#2c1d38', weave: '#402a52', hem: '#d4a04a', rod: '#6a4834' },
  kenjiro: { cloth: '#193632', weave: '#254f49', hem: '#d9b252', rod: '#6e5234' },
  hana: { cloth: '#1b364d', weave: '#274d6e', hem: '#e8d5b5', rod: '#7c5636' },
  daiki: { cloth: '#202d54', weave: '#2e4178', hem: '#d94e34', rod: '#785032' },
  tetsu: { cloth: '#1e2a38', weave: '#2c3d52', hem: '#9fd8ff', rod: '#6b4d38' },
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
  buzz: number;
  hearts: number;
  coupleMood: CoupleMood;
  sprites?: KanpahaSprites;
  displayLaugh: number;
  guardFlash: number;
  shake: number;
  drinkSlide: number;
  popups: readonly Popup[];
  sparks: readonly Spark[];
}

const PALETTE: Readonly<Record<string, string>> = {
  '.': '',
  k: '#160d12', // outline
  s: '#f6c89f', // light skin
  t: '#dfa278', // warm skin shade
  w: '#fff6e8', // crisp white
  c: '#d9d3c7', // cream/silver
  g: '#8b95a5', // steel/grey
  h: '#251a22', // dark hair
  b: '#5c3828', // chestnut brown
  m: '#9b9fa8', // silver hair
  r: '#e24646', // crimson
  o: '#ff9b42', // warm orange
  y: '#ffd257', // gold/beer
  a: '#f5b83d', // amber/whisky
  e: '#55b868', // emerald/jade
  u: '#4aa3ff', // sky/ice blue
  p: '#e85a90', // rose/cocktail
  v: '#7848b8', // plum/purple
  n: '#233658', // navy apron/curtain
  d: '#3e241b', // walnut wood
};

// 10x12 pixel drink & izakaya dish icons
const DRINK_SPRITES: Readonly<Record<ItemArt, readonly string[]>> = {
  biiru: [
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
  kakuteru: [
    '......kk..',
    '.kkkkkrrk.',
    'kwppppppwk',
    '.kppppppk.',
    '..kppppk..',
    '...kppk...',
    '....kk....',
    '....kk....',
    '....kk....',
    '..kkkkkk..',
    '..kwwwwk..',
    '..........',
  ],
  omizu: [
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
  haibooru: [
    '.....kyk..',
    '..kkkyyyk.',
    '.kwwwwwkk.',
    '.kwawaawk.',
    '.kaaaaawk.',
    '.kawaawak.',
    '.kaaaaaak.',
    '.kaaaaawk.',
    '.kaaaaaak.',
    '..kkkkkk..',
    '..........',
    '..........',
  ],
  nihonshu: [
    '...kkkk...',
    '...kwwk...',
    '....kk....',
    '..kwwwwk..',
    '.kwuwwwuk.',
    '.kwwwwwwk.',
    '.kwwuuwwk.',
    '.kwwwwwwk.',
    '.kkkkkkkk.',
    '....kk....',
    '...kwwk...',
    '...kkkk...',
  ],
  chuuhai: [
    '..kkkkkk..',
    '.kwwwwwwk.',
    '.kyeeeeek.',
    '.kewweewk.',
    '.keeeeeek.',
    '.keewweek.',
    '.keeeeeek.',
    '.keeeeeek.',
    '..kkkkkk..',
    '..........',
    '..........',
    '..........',
  ],
  yakitori: [
    '.......yy.',
    '..kbbkbby.',
    '.kbbobbbk.',
    '.kykkkkk..',
    '..kbbkbbk.',
    '.kbbobbbk.',
    '.kwwwwwwk.',
    'kwwwwwwwwk',
    '.kcccccck.',
    '..kkkkkk..',
    '..........',
    '..........',
  ],
  edamame: [
    '..........',
    '...keeek..',
    '..kewewek.',
    '.keeeeeeek',
    'kdkeeedkdk',
    'kddddddddk',
    '.kddddddk.',
    '..kddddk..',
    '...kkkk...',
    '..........',
    '..........',
    '..........',
  ],
  gyoza: [
    '..........',
    '..........',
    '...kk.kk..',
    '..kyykkyyk',
    '.kyokkyok.',
    '.kwwykwwyk',
    'kwwwwwwwwk',
    'kwccccccwk',
    '.kkkkkkkk.',
    '..........',
    '..........',
    '..........',
  ],
  karaage: [
    '..........',
    '...kbbk...',
    '..kboobk..',
    '.kbaoaabk.',
    '.kbbobyyk.',
    'kwwbkywwyk',
    'kwwwwwwwwk',
    '.kcccccck.',
    '..kkkkkk..',
    '..........',
    '..........',
    '..........',
  ],
};

// 16x18 base torso/head templates per bartender (drawn at 2x = 32x36 world px),
// with mood eyes/mouth overlaid cleanly at sprite coordinates.
interface BartenderLooks {
  hair: string;
  skin: string;
  shirt: string;
  apron: string;
  headband?: string;
  glasses?: boolean;
  mustache?: boolean;
  bowtie?: boolean;
  bandana?: boolean;
}

const LOOKS: Readonly<Record<BartenderId, BartenderLooks>> = {
  kenta: {
    hair: 'h',
    skin: 's',
    shirt: 'w',
    apron: 'r',
    headband: 'r',
  },
  goro: {
    hair: 'm',
    skin: 't',
    shirt: 'c',
    apron: 'b',
    mustache: true,
  },
  reiko: {
    hair: 'h',
    skin: 's',
    shirt: 'v',
    apron: 'k',
    glasses: true,
  },
  kenjiro: {
    hair: 'm',
    skin: 't',
    shirt: 'w',
    apron: 'k',
    mustache: true,
    bowtie: true,
  },
  hana: {
    hair: 'h',
    skin: 's',
    shirt: 'c',
    apron: 'n',
    headband: 'u',
  },
  daiki: {
    hair: 'b',
    skin: 't',
    shirt: 'o',
    apron: 'n',
    bandana: true,
  },
  tetsu: {
    hair: 'm',
    skin: 't',
    shirt: 'c',
    apron: 'd',
    mustache: true,
  },
};

// 16x18 pixel portrait base where '@' is hair, 'S' skin, 'T' shirt, 'A' apron
const BARTENDER_BASE: readonly string[] = [
  '....@@@@@@@@....',
  '...@@@@@@@@@@...',
  '..@@@@@@@@@@@@..',
  '..@@SSSSSSSS@@..',
  '..@SSSSSSSSSS@..',
  '..@SSSSSSSSSS@..',
  '..@SSSSSSSSSS@..',
  '...SSSSSSSSSS...',
  '...SSSSSSSSSS...',
  '....SSSSSSSS....',
  '.....SSSSSS.....',
  '..kkTTTTTTTTkk..',
  '.kTTTTAAAAATTTT.',
  '.kTTTAAAAAAATTT.',
  '.kTTTAAAAAAATTT.',
  '.kTTTAAAAAAATTT.',
  '.kTTTAAAAAAATTT.',
  '.kkkkAAAAAAkkkk.',
];

// 5x5 pixel shield & 5x5 pixel heart
const SHIELD_ICON: readonly string[] = ['.kkk.', 'klllk', 'klwlk', '.klk.', '..k..'];

const HEART_ICON: readonly string[] = ['.k.k.', 'krkrk', 'krrrk', '.krk.', '..k..'];

export function artProblems(): string[] {
  const issues: string[] = [];
  for (const [name, grid] of Object.entries(DRINK_SPRITES)) {
    const first = grid[0];
    if (first === undefined) {
      issues.push(`drink ${name}: empty`);
      continue;
    }
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r] ?? '';
      if (row.length !== first.length) {
        issues.push(
          `drink ${name} row ${String(r)}: width ${String(row.length)} != ${String(first.length)}`,
        );
      }
      for (const ch of row) {
        if (!(ch in PALETTE)) issues.push(`drink ${name}: unknown key '${ch}'`);
      }
    }
  }
  const baseW = BARTENDER_BASE[0]?.length ?? 0;
  for (let r = 0; r < BARTENDER_BASE.length; r++) {
    const row = BARTENDER_BASE[r] ?? '';
    if (row.length !== baseW) issues.push(`bartender row ${String(r)}: jagged width`);
    for (const ch of row) {
      if (ch !== '.' && ch !== 'k' && ch !== '@' && ch !== 'S' && ch !== 'T' && ch !== 'A') {
        issues.push(`bartender: unknown template key '${ch}'`);
      }
    }
  }
  return issues;
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  grid: readonly string[],
  x: number,
  y: number,
  scale = 1,
  overrides?: Readonly<Record<string, string>>,
): void {
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    if (row === undefined) continue;
    for (let c = 0; c < row.length; c++) {
      const key = row[c] ?? '.';
      if (key === '.') continue;
      const color = overrides?.[key] ?? PALETTE[key] ?? '';
      if (color === '') continue;
      ctx.fillStyle = color;
      ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
    }
  }
}

function drawBackdrop(ctx: CanvasRenderingContext2D, id: BartenderId, time: number): void {
  const px = pixelPainter(ctx);

  // Top HUD dark band
  px('#120a0e', 0, 0, W, 12);
  px('#2d1b1e', 0, 11, W, 1);

  switch (id) {
    case 'kenta': {
      // Osaka warm izakaya wood & red chochin lanterns
      px('#281414', 0, 12, W, 62);
      for (let x = 0; x < W; x += 20) px('#1e0e0e', x, 12, 1, 62);
      // Bottle shelf
      px('#47261c', 44, 48, 112, 3);
      for (let i = 0; i < 8; i++) {
        const bx = 50 + i * 13;
        const col = i % 3 === 0 ? '#68b86a' : i % 3 === 1 ? '#d98c3a' : '#d24d4d';
        px(col, bx, 35, 5, 13);
        px('#fff3dc', bx + 1, 38, 3, 4);
      }
      // Swaying red chochin lanterns
      for (let i = 0; i < 3; i++) {
        const sway = Math.round(Math.sin(time * 2.1 + i * 1.4));
        const lx = 22 + i * 52 + sway;
        px('#160d12', lx + 4, 12, 2, 4);
        px('#ffd257', lx + 1, 16, 8, 2);
        px('#e24646', lx, 18, 10, 11);
        px('#ff7a6a', lx + 2, 20, 6, 7);
        px('#ffd257', lx + 1, 29, 8, 2);
      }
      break;
    }
    case 'reiko': {
      // Tokyo Golden Gai: dark mahogany bottles + frosted window with pink/cyan alley neon
      px('#1b1321', 0, 12, W, 62);
      px('#341f2d', 52, 20, 102, 4);
      px('#341f2d', 52, 46, 102, 4);
      for (let i = 0; i < 7; i++) {
        const bx = 56 + i * 14;
        px(i % 2 === 0 ? '#c47b35' : '#6f428c', bx, 28, 5, 18);
        px('#ffd257', bx + 1, 33, 3, 5);
      }
      // Alley neon window on far left
      px('#130c18', 4, 15, 22, 22);
      const pulse = Math.sin(time * 3.2) > 0 ? '#ff5aa8' : '#4ee2ff';
      px(pulse, 7, 19, 16, 2);
      px('#4ee2ff', 9, 25, 12, 2);
      px('#ffd257', 11, 31, 8, 2);
      break;
    }
    case 'kenjiro': {
      // Kyoto Pontocho: warm cedar slats & backlit paper andon lantern
      px('#221712', 0, 12, W, 62);
      for (let x = 4; x < W; x += 6) px('#332219', x, 12, 2, 62);
      // Warm backlit amber whisky recess
      px('#3d2515', 56, 20, 96, 36);
      px('#59371e', 58, 22, 92, 32);
      for (let i = 0; i < 6; i++) {
        const bx = 66 + i * 14;
        px('#d98a2b', bx, 29, 6, 18);
        px('#ffdf8a', bx + 2, 33, 2, 8);
      }
      // Paper andon lantern
      px('#ffe8b6', 12, 16, 12, 16);
      px('#ffd257', 14, 18, 8, 12);
      px('#3e241b', 11, 16, 1, 16);
      px('#3e241b', 24, 16, 1, 16);
      break;
    }
    case 'daiki': {
      // Fukuoka Nakasu yatai: deep indigo sky, noren curtains, warm festival bulbs, steam
      px('#101933', 0, 12, W, 62);
      // Twinkling river lights in background
      for (let i = 0; i < 8; i++) {
        const twinkle = Math.floor(time * 3 + i) % 2 === 0 ? '#ffd257' : '#4aa3ff';
        px(twinkle, 48 + i * 14, 58 + (i % 2) * 3, 4, 2);
      }
      // Navy noren curtains along top
      for (let i = 0; i < 5; i++) {
        const sway = Math.round(Math.sin(time * 2.5 + i) * 0.8);
        const nx = 4 + i * 31 + sway;
        px('#233658', nx, 12, 28, 18);
        px('#fff3dc', nx + 10, 17, 8, 7);
        px('#233658', nx + 12, 19, 4, 3);
      }
      // Yatai festival bulbs
      for (let i = 0; i < 4; i++) {
        px('#ffd257', 18 + i * 38, 32, 4, 4);
      }
      // Gentle rising oden steam
      const steamY = Math.round((time * 8) % 10);
      px('#c7d9ff', 140, 56 - steamY, 2, 4);
      px('#c7d9ff', 145, 52 - steamY, 2, 4);
      break;
    }
    case 'tetsu': {
      // Sapporo Susukino: dark walnut lodge, snowy window, golden bar spotlight
      px('#16141d', 0, 12, W, 62);
      // Frosty paned window on right
      px('#1d2d4a', 102, 16, 50, 34);
      px('#4d3222', 100, 14, 54, 2);
      px('#4d3222', 100, 50, 54, 2);
      px('#4d3222', 126, 16, 2, 34);
      px('#4d3222', 102, 32, 50, 2);
      // Drifting white snow outside window
      for (let s = 0; s < 10; s++) {
        const sx = 104 + ((s * 13 + Math.floor(time * 6)) % 46);
        const sy = 17 + ((s * 9 + Math.floor(time * 10)) % 31);
        px('#e8f4ff', sx, sy, 2, 2);
      }
      // Warm amber bottle shelf
      px('#3b241a', 46, 46, 48, 3);
      for (let i = 0; i < 4; i++) {
        px(i % 2 === 0 ? '#d89a42' : '#4a8f6a', 50 + i * 11, 33, 5, 13);
      }
      break;
    }
    case 'goro': {
      // Shinjuku yakitori izakaya: warm smoked cedar, hanging menu slats, glowing charcoal grill
      px('#241311', 0, 12, W, 62);
      for (let x = 0; x < W; x += 18) px('#190d0c', x, 12, 1, 62);
      // Hanging wooden menu tags
      for (let i = 0; i < 6; i++) {
        px('#d9b683', 48 + i * 14, 18, 8, 16);
        px('#3e241b', 51 + i * 14, 21, 2, 10);
      }
      // Charcoal yakitori grill & rising smoke
      px('#3c3f4a', 44, 56, 56, 16);
      px('#e24646', 48, 59, 48, 5);
      px('#ffd257', 52, 60, 40, 2);
      for (let s = 0; s < 3; s++) {
        const sy = Math.floor((time * 8 + s * 6) % 14);
        px('#c9c4be', 56 + s * 14 + (sy % 2), 53 - sy, 3, 4);
      }
      // Lantern alley doorway on right
      px('#101933', 132, 20, 24, 52);
      px('#e24646', 140, 26, 8, 10);
      px('#ffd257', 142, 28, 4, 6);
      break;
    }
    case 'hana': {
      // Yokohama izakaya: warm timber wall, komodaru sake casks, navy noren, copper oden pot
      px('#251814', 0, 12, W, 62);
      // Upper cask shelf
      px('#4d3022', 42, 34, 88, 3);
      for (let i = 0; i < 3; i++) {
        px('#d9c7a3', 48 + i * 24, 19, 16, 15);
        px('#233658', 53 + i * 24, 24, 6, 6);
      }
      // Navy noren below shelf
      for (let i = 0; i < 4; i++) {
        px('#233658', 46 + i * 20, 37, 17, 13);
        px('#fff3dc', 52 + i * 20, 41, 5, 4);
      }
      // Steaming copper oden pot & warm paper lanterns
      px('#c46a35', 52, 58, 34, 13);
      px('#ffd257', 56, 60, 26, 3);
      const st = Math.floor((time * 6) % 10);
      px('#e8f4ff', 62, 55 - st, 2, 4);
      px('#e8f4ff', 72, 53 - st, 2, 4);
      px('#ff9b42', 18, 18, 10, 12);
      px('#ffd257', 20, 20, 6, 8);
      break;
    }
  }
}

function drawBartender(
  ctx: CanvasRenderingContext2D,
  id: BartenderId,
  mood: Mood,
  time: number,
  baseX = 6,
  baseY = 38,
): void {
  const look = LOOKS[id];
  const px = pixelPainter(ctx);
  const scale = 2;
  const bob = mood === 'laugh' ? Math.round(Math.abs(Math.sin(time * 16)) * -2) : 0;
  const bx = baseX;
  const by = baseY + bob;

  const overrides: Record<string, string> = {
    '@': PALETTE[look.hair] ?? '#251a22',
    S: PALETTE[look.skin] ?? '#f6c89f',
    T: PALETTE[look.shirt] ?? '#fff6e8',
    A: PALETTE[look.apron] ?? '#160d12',
  };

  drawGrid(ctx, BARTENDER_BASE, bx, by, scale, overrides);

  // Accessories
  if (look.headband !== undefined) {
    const col = PALETTE[look.headband] ?? '#e24646';
    px(col, bx + 4, by + 4, 24, 3);
    px('#fff6e8', bx + 13, by + 4, 6, 3);
  }
  if (look.bandana === true) {
    px('#233658', bx + 4, by, 24, 6);
    px('#ffd257', bx + 13, by + 2, 6, 2);
  }
  if (look.bowtie === true) {
    px('#e24646', bx + 12, by + 22, 8, 3);
    px('#ffd257', bx + 15, by + 23, 2, 2);
  }

  // Eyes (2x2 px each) & Eyebrows
  const blink = mood === 'guarded' && (time * 1.3) % 4.5 > 4.35;
  const eyeY = by + 10;
  const leftEyeX = bx + 9;
  const rightEyeX = bx + 20;

  if (mood === 'laugh') {
    // Happy ^ ^ arcs
    px('#160d12', leftEyeX - 1, eyeY + 1, 2, 2);
    px('#160d12', leftEyeX + 1, eyeY - 1, 2, 2);
    px('#160d12', leftEyeX + 3, eyeY + 1, 2, 2);
    px('#160d12', rightEyeX - 1, eyeY + 1, 2, 2);
    px('#160d12', rightEyeX + 1, eyeY - 1, 2, 2);
    px('#160d12', rightEyeX + 3, eyeY + 1, 2, 2);
    // Laugh tears
    px('#4aa3ff', leftEyeX - 3, eyeY + 2, 2, 2);
    px('#4aa3ff', rightEyeX + 4, eyeY + 2, 2, 2);
  } else if (blink) {
    px('#160d12', leftEyeX, eyeY + 1, 4, 1);
    px('#160d12', rightEyeX, eyeY + 1, 4, 1);
  } else {
    px('#160d12', leftEyeX, eyeY, 3, 3);
    px('#160d12', rightEyeX, eyeY, 3, 3);
    px('#fff6e8', leftEyeX, eyeY, 1, 1);
    px('#fff6e8', rightEyeX, eyeY, 1, 1);
  }

  if (look.glasses === true) {
    px('#e85a90', leftEyeX - 2, eyeY - 1, 7, 1);
    px('#e85a90', rightEyeX - 2, eyeY - 1, 7, 1);
    px('#e85a90', leftEyeX + 5, eyeY, 4, 1);
    px('#e85a90', leftEyeX - 2, eyeY + 4, 7, 1);
    px('#e85a90', rightEyeX - 2, eyeY + 4, 7, 1);
  }

  // Eyebrows
  if (mood === 'stern') {
    px('#160d12', leftEyeX - 1, eyeY - 3, 4, 2);
    px('#160d12', rightEyeX, eyeY - 3, 4, 2);
    px('#4aa3ff', bx + 28, by + 5, 2, 5); // chill mark
  } else if (mood === 'confused') {
    px('#160d12', leftEyeX - 1, eyeY - 4, 4, 1);
    px('#160d12', rightEyeX, eyeY - 2, 4, 1);
  } else {
    px('#160d12', leftEyeX - 1, eyeY - 3, 4, 1);
    px('#160d12', rightEyeX, eyeY - 3, 4, 1);
  }

  if (look.mustache === true) {
    px(PALETTE[look.hair] ?? '#9b9fa8', bx + 11, by + 15, 10, 2);
  }

  // Mouth
  const mouthY = by + 17;
  if (mood === 'laugh') {
    px('#160d12', bx + 11, mouthY - 1, 10, 5);
    px('#e24646', bx + 13, mouthY + 1, 6, 3);
    px('#fff6e8', bx + 12, mouthY - 1, 8, 1);
  } else if (mood === 'smirk') {
    px('#160d12', bx + 12, mouthY, 7, 2);
    px('#160d12', bx + 19, mouthY - 1, 2, 2);
  } else if (mood === 'confused') {
    px('#160d12', bx + 14, mouthY, 4, 3);
    px('#e24646', bx + 15, mouthY + 1, 2, 1);
  } else if (mood === 'stern') {
    px('#160d12', bx + 12, mouthY + 1, 8, 2);
  } else {
    px('#160d12', bx + 13, mouthY, 6, 2);
  }
}

function isLoaded(im: HTMLImageElement | undefined): im is HTMLImageElement {
  return im !== undefined && im.complete && im.naturalWidth > 0;
}

function drawSnesFace(
  ctx: CanvasRenderingContext2D,
  faces: HTMLImageElement,
  row: number,
  col: number,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scaled = w !== FACE_W || h !== FACE_H;
  if (scaled) ctx.imageSmoothingEnabled = true;
  ctx.drawImage(
    faces,
    col * FACE_W * SCALE,
    row * FACE_H * SCALE,
    FACE_W * SCALE,
    FACE_H * SCALE,
    Math.round(x),
    Math.round(y),
    w,
    h,
  );
  if (scaled) ctx.imageSmoothingEnabled = false;
}

function drawNoren(ctx: CanvasRenderingContext2D, id: BartenderId): void {
  const px = pixelPainter(ctx);
  const theme = NOREN_THEMES[id];

  // Bamboo hanging rod across top ceiling beam (y = 0..1)
  px('#4e321e', 0, 0, W, 1);
  px(theme.rod, 0, 1, W, 1);
  for (const pegX of [0, 39, 79, 119, 158]) {
    px('#1b100b', pegX, 0, 2, 2);
  }

  // Four split cloth panels with vertical hemp weave & stitched bottom hem
  for (let p = 0; p < 4; p++) {
    const x0 = p * 40;
    const pw = 38;
    px(theme.cloth, x0, 2, pw, 12);
    for (let wx = x0 + 2; wx < x0 + pw; wx += 4) {
      px(theme.weave, wx, 2, 1, 10);
    }
    px(theme.hem, x0, 12, pw, 2);
    px('#120b0d', x0, 14, pw, 1);
    px('rgba(12, 8, 10, 0.45)', x0, 15, pw, 1);
    if (p < 3) {
      px('#110b0e', x0 + pw, 2, 2, 12);
    }
  }
}

function drawBarAtmosphere(ctx: CanvasRenderingContext2D, id: BartenderId, time: number): void {
  const px = pixelPainter(ctx);
  switch (id) {
    case 'kenta': {
      px('rgba(255, 160, 70, 0.05)', 0, 14, W, 58);
      if (Math.sin(time * 3) > 0) {
        px('rgba(255, 224, 130, 0.12)', 38, 20, 6, 12);
      }
      break;
    }
    case 'reiko': {
      px('rgba(255, 220, 150, 0.04)', 0, 14, W, 58);
      break;
    }
    case 'kenjiro': {
      px('rgba(255, 210, 87, 0.06)', 0, 14, W, 58);
      break;
    }
    case 'daiki': {
      px('rgba(255, 145, 55, 0.06)', 0, 14, W, 58);
      for (let i = 0; i < 3; i++) {
        const lift = Math.floor((time * 6 + i * 7) % 14);
        px('rgba(255, 246, 232, 0.25)', 52 + i * 24 + (lift % 2), 64 - lift, 2, 2);
      }
      break;
    }
    case 'tetsu': {
      const glow = 0.04 + 0.02 * Math.sin(time * 5);
      px(`rgba(255, 175, 90, ${glow.toFixed(3)})`, 0, 14, W, 58);
      for (let i = 0; i < 6; i++) {
        const sy = Math.floor((time * 7 + i * 9) % 22);
        const sx = (10 + i * 26 + Math.round(Math.sin(time * 1.4 + i) * 3) + W) % W;
        px('rgba(232, 246, 255, 0.55)', sx, 15 + sy, 1, 1);
      }
      break;
    }
    case 'goro': {
      // Binchotan ember pulse and gentle grill smoke wisps
      const ember = 0.05 + 0.03 * Math.sin(time * 6);
      px(`rgba(255, 110, 45, ${ember.toFixed(3)})`, 34, 50, 54, 22);
      for (let i = 0; i < 3; i++) {
        const sy = Math.floor((time * 7 + i * 6) % 16);
        px('rgba(255, 240, 224, 0.24)', 48 + i * 10 + (sy % 2), 60 - sy, 2, 2);
      }
      break;
    }
    case 'hana': {
      // Warm amber lantern glow and rising oden pot steam
      const glow = 0.05 + 0.02 * Math.sin(time * 3.5);
      px(`rgba(255, 185, 90, ${glow.toFixed(3)})`, 0, 14, W, 58);
      for (let i = 0; i < 3; i++) {
        const lift = Math.floor((time * 5 + i * 5) % 14);
        px('rgba(255, 246, 232, 0.22)', 44 + i * 7 + (lift % 2), 62 - lift, 2, 2);
      }
      break;
    }
  }
}

function drawCounterTopAndDrinks(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const px = pixelPainter(ctx);
  const { bar, drinkSlide, sprites } = state;
  const barAsset = sprites?.bars[bar.spec.id];
  const drinksAsset = sprites?.drinks;
  const barImg = isLoaded(barAsset) ? barAsset : undefined;
  const drinksImg = isLoaded(drinksAsset) ? drinksAsset : undefined;

  if (barImg !== undefined) {
    // Tuck centered host neatly behind the counter rim using each bar's own counter slice
    ctx.drawImage(barImg, 0, 64 * SCALE, W * SCALE, 10 * SCALE, 0, 72, W, 10);
  } else {
    px('#160d12', 0, 71, W, 1);
    px('#8c5332', 0, 72, W, 8);
    px('#b87449', 0, 72, W, 2);
    px('#5a3320', 0, 80, W, 2);
  }

  // Served drinks & dishes centered symmetrically along the counter in front of the host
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

function drawCouplePortraits(
  ctx: CanvasRenderingContext2D,
  state: RenderState,
  time: number,
): void {
  const facesAsset = state.sprites?.faces;
  if (!isLoaded(facesAsset)) return;
  const col = COUPLE_COL[state.coupleMood];
  const arielBob = state.coupleMood === 'cheer' ? (Math.sin(time * 14) > 0 ? -1 : 0) : 0;
  const arielleBob = state.coupleMood === 'cheer' ? (Math.sin(time * 14 + 1.4) > 0 ? -1 : 0) : 0;
  drawSnesFace(ctx, facesAsset, 0, col, 1, 53 + arielBob, COUPLE_W, COUPLE_H);
  drawSnesFace(ctx, facesAsset, 1, col, 128, 53 + arielleBob, COUPLE_W, COUPLE_H);
}

function drawMeters(ctx: CanvasRenderingContext2D, state: RenderState, time: number): void {
  const px = pixelPainter(ctx);
  const txt = textPainter(ctx);
  const { bar, buzz, hearts, displayLaugh, guardFlash } = state;

  // Compact dark lacquered cedar counter-apron fascia (y = 82..100)
  px('#120908', 0, 82, W, 1);
  px('#6f4628', 0, 83, W, 1);
  px('#231610', 0, 84, W, 15);
  px('#1b100c', 0, 92, W, 1);
  px('#100907', 0, 99, W, 1);
  px('#c79445', 1, 84, 2, 2);
  px('#c79445', W - 3, 84, 2, 2);

  // Row 1 (y = 85..91): LAUGH bar, GUARD shields, SETUP/WHIPLASH badge
  const pct = clamp(displayLaugh / Math.max(1, bar.goal), 0, 1);
  const barX = 4;
  const barY = 85;
  const barW = 86;
  const barH = 7;

  px('#12090c', barX, barY, barW, barH);
  px('#321f24', barX + 1, barY + 1, barW - 2, barH - 2);
  const fillW = Math.round((barW - 2) * pct);
  if (fillW > 0) {
    const hot = pct >= 1 || (pct >= 0.8 && Math.sin(time * 8) > 0);
    px(hot ? '#ffd257' : '#55b868', barX + 1, barY + 1, fillW, barH - 2);
    px(hot ? '#fff6e8' : '#96e89e', barX + 1, barY + 1, fillW, 1);
  }
  const laughText = `${String(Math.round(bar.laugh))}/${String(bar.goal)}`;
  txt(laughText, barX + 3, barY + 1, '#fff6e8', 5, 'left');

  // Guard shields (0..3)
  const shieldX = 94;
  const flash = guardFlash > 0 && Math.floor(guardFlash * 18) % 2 === 0;
  for (let i = 0; i < bar.spec.startGuard; i++) {
    const sx = shieldX + i * 7;
    const active = i < bar.guard;
    if (active) {
      drawGrid(ctx, SHIELD_ICON, sx, 86, 1, {
        l: flash ? '#ffd257' : '#4aa3ff',
        w: '#d8f0ff',
      });
    } else {
      px('#3a272a', sx + 1, 87, 3, 3);
    }
  }

  // Setup badge (WHIPLASH ready!)
  const setupX = 119;
  if (bar.setup > 0 && bar.guard === 0) {
    const pulse = Math.sin(time * 9) > 0 ? '#ffd257' : '#ff9b42';
    px('#3b2210', setupX, 85, 37, 7);
    px(pulse, setupX, 85, 37, 1);
    px(pulse, setupX, 91, 37, 1);
    txt(bar.setup >= 2 ? 'x2.4!' : 'x2.0!', setupX + 3, 86, '#ffd257', 5, 'left');
  } else if (bar.setup > 0) {
    px('#2c1c22', setupX, 85, 37, 7);
    txt(bar.setup >= 2 ? 'FURI2' : 'FURI1', setupX + 3, 86, '#9fd8ff', 5, 'left');
  } else {
    px('#1b1014', setupX, 85, 37, 7);
    txt('FURI0', setupX + 3, 86, '#6c5a60', 5, 'left');
  }

  // Row 2 (y = 93..98): BUZZ pips (with 2-3 sweet spot bracket), TURNS left, HEARTS
  txt('BZ', 4, 93, '#c9a68b', 5, 'left');
  px('#55b868', 18 + 1 * 7 - 1, 98, 14, 1);
  for (let i = 0; i < 5; i++) {
    const pxX = 18 + i * 7;
    const filled = i < buzz;
    const col = !filled
      ? '#302026'
      : buzz >= 5
        ? '#e24646'
        : i === 1 || i === 2
          ? '#55b868'
          : '#ff9b42';
    px('#12090c', pxX, 93, 5, 5);
    px(col, pxX + 1, 94, 3, 3);
  }
  const buzzTag = buzz >= 5 ? 'DRUNK' : buzz === 2 || buzz === 3 ? 'SWEET' : '';
  if (buzzTag !== '') {
    txt(buzzTag, 55, 93, buzz >= 5 ? '#ff7a6a' : '#8fd14f', 5, 'left');
  }

  // Turns left pips
  const turnX = 91;
  txt('T', turnX, 93, '#ffd257', 5, 'left');
  for (let i = 0; i < 6; i++) {
    if (i >= bar.turnsLeft) continue;
    px('#ffd257', turnX + 7 + i * 4, 94, 3, 3);
  }

  // Hearts (3 lives)
  for (let i = 0; i < 3; i++) {
    const hx = 138 + i * 7;
    if (i < hearts) {
      drawGrid(ctx, HEART_ICON, hx, 93, 1);
    } else {
      px('#3a2428', hx + 1, 94, 3, 3);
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
    drawBarAtmosphere(ctx, state.bar.spec.id, time);
  } else {
    drawBackdrop(ctx, state.bar.spec.id, time);
  }
  drawNoren(ctx, state.bar.spec.id);

  if (isLoaded(facesAsset)) {
    const laughBob = state.bar.mood === 'laugh' ? (Math.sin(time * 16) > 0 ? -1 : 0) : 0;
    drawSnesFace(
      ctx,
      facesAsset,
      BARTENDER_ROW[state.bar.spec.id],
      MOOD_COL[state.bar.mood],
      60,
      36 + laughBob,
      FACE_W,
      FACE_H,
    );
  } else {
    drawBartender(ctx, state.bar.spec.id, state.bar.mood, time, 64, 34);
  }

  drawCounterTopAndDrinks(ctx, state);
  drawCouplePortraits(ctx, state, time);
  drawMeters(ctx, state, time);

  // Slatted cedar Oshinagaki menu wall behind lower HTML board (y = 100..240)
  px('#261811', 0, 100, W, H - 100);
  for (let x = 0; x < W; x += 10) {
    if ((x / 10) % 2 === 1) {
      px('#2b1c14', x, 100, 10, H - 100);
    }
    px('#180f0a', x, 100, 1, H - 100);
    px('#332117', x + 1, 100, 1, H - 100);
  }
  px('#120a07', 0, 100, W, 2);
  for (const railY of [167, 189, 211]) {
    px('#180e0a', 0, railY, W, 2);
    px('#3d271b', 0, railY + 2, W, 1);
  }

  // Laugh confetti sparks
  for (const s of state.sparks) {
    px(s.color, Math.round(s.x), Math.round(s.y), s.size, s.size);
  }

  // Floating popups
  for (const p of state.popups) {
    txt(p.text, Math.round(p.x), Math.round(p.y), p.color, 5, 'center');
  }

  ctx.restore();
}
