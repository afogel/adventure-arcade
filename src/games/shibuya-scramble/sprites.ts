// Shibuya Scramble: the sprite sheets. The two leads are cut from the art sheets (assets.js);
// everything else (the crowd, the cars, the big-screen ads) is drawn here once, at load, into
// small canvases.
import { context2d, itemAt } from '../engine/dom';
import { img } from '../engine/draw';
import {
  ADS_IMG,
  BOMBER_IMG,
  BURN_IMG,
  CHARM_IMG,
  CROW_IMG,
  DOG_IMG,
  HER2_IMG,
  HER_IMG,
  HIM2_IMG,
  HIM_IMG,
  PED_IMG,
  STICKER_IMG,
  TAXI_IMG,
} from './assets.js';
import { SCALE } from './config';

/** A canvas painted from rows of palette keys, one character per pixel ('.' is transparent). */
function sprite(
  rows: readonly string[],
  palette: Readonly<Record<string, string>>,
): HTMLCanvasElement {
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = itemAt(rows, 0).length;
  spriteCanvas.height = rows.length;
  const pen = context2d(spriteCanvas);
  for (let y = 0; y < rows.length; y++) {
    const row = itemAt(rows, y);
    for (let x = 0; x < row.length; x++) {
      const key = row.charAt(x);
      const colour = palette[key];
      if (key === '.' || colour === undefined || colour === '') continue;
      pen.fillStyle = colour;
      pen.fillRect(x, y, 1, 1);
    }
  }
  return spriteCanvas;
}

/* ---------- the big screen's ads ---------- */

/** A cameo on the big screen: the salmon nigiri from Kaiten Chomp. */
export const NIGIRI = sprite(
  [
    '....OOOOOOOOO...',
    '..OOoOOOoOOOoOO.',
    '.OOoOOOoOOOoOOOO',
    'OOoOOOoOOOoOOOOd',
    '.dddddddddddddd.',
    '.WWWWWWWWWWWWWW.',
    'WWWwWWWWWwWWWWWW',
    'WWWWWWwWWWWWwWWW',
    'wWWWWWWWWWWWWWWw',
    '.wwwwwwwwwwwwww.',
  ],
  { W: '#fff6e6', w: '#d9cdb8', O: '#ff7a45', o: '#ffd0b0', d: '#d9552a' },
);
export const HEART = sprite(
  [
    '.XX...XX.',
    'XXXX.XXXX',
    'XXXXXXXXX',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XXXXX..',
    '...XXX...',
    '....X....',
  ],
  { X: '#ff4a7a' },
);

/* ---------- the leads ---------- */

/* Her: 26x40 frames = facing us, mid-step, walking away, cheering (see HER_FRAME), and 32x40
   poses = peace sign, stumbling (2), running, holding up the omamori, looking up, eyes shut
   (see HER_POSE). Him: 34x36 frames = watching, thrilled (HIM_FRAME), and with the camera =
   watching, camera to his eye, checking the screen, "!?", annoyed (HIM_CAM).
   All sheets are stored at 4x (the canvas's real resolution) and built by
   tools/build_shibuya_scramble.py from art/sheets/. */
export const herImg = img(HER_IMG);
export const himImg = img(HIM_IMG);
export const herPoseImg = img(HER2_IMG);
export const himCamImg = img(HIM2_IMG);
export const HER_FRAME = { FRONT: 0, STEP: 1, AWAY: 2, CHEER: 3 };
export const HER_POSE = { PEACE: 0, STUMBLE: 1, RUN: 3, CHARM: 4, LOOK_UP: 5, BLINK: 6 };
export const HIM_FRAME = { WATCH: 0, THRILLED: 1 };
export const HIM_CAM = { WATCH: 0, AIM: 1, CHECK: 2, SURPRISED: 3, ANNOYED: 4 };

/** True once a sheet has loaded and can be drawn. */
export function ready(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth !== 0;
}

/* ---------- the crowd: little walkers, two frames each ---------- */

/* PED_IMG: seven kinds of walker, two 16x23 frames each, facing right: a salaryman, a gyaru, a
   tourist with a selfie stick, a high-schooler, a knight cosplayer, a magical-girl cosplayer and
   a delivery rider. Walkers heading left use a mirrored copy, made once the sheet has loaded. */
export const pedImg = img(PED_IMG);
const PED_KINDS = 7;
export const PED_FRAMES = PED_KINDS * 2;
export const PED_FRAME_W = 16 * SCALE;
export const PED_FRAME_H = 23 * SCALE;
export const PED_COSPLAY = [false, false, false, false, true, true, false];
/** 28 slots, so the crowd mix is weighted: plenty of salarymen, a few of everyone else. */
export const PEDS = [
  0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6,
];
let pedImgLeft: HTMLCanvasElement | null = null;

/** The walker sheet mirrored (frame i ends up at PED_FRAMES - 1 - i), or null until it loads. */
export function pedSheetLeft(): HTMLCanvasElement | null {
  if (!pedImgLeft && ready(pedImg)) {
    const mirrored = document.createElement('canvas');
    mirrored.width = pedImg.naturalWidth;
    mirrored.height = pedImg.naturalHeight;
    const pen = context2d(mirrored);
    pen.translate(mirrored.width, 0);
    pen.scale(-1, 1);
    pen.drawImage(pedImg, 0, 0);
    pedImgLeft = mirrored;
  }
  return pedImgLeft;
}

/* ---------- photo Easter eggs ---------- */

/* CROW_IMG: 15x15 frames facing right (feet on the bottom row when perched): perched (2),
   cawing (2), taking off (2), wings up (2), wings down (2), gliding (2). */
const crowImg = img(CROW_IMG);
export const CROW_SIZE = 15;
let crowRimmed: HTMLCanvasElement | null = null;

/**
 * The crow sheet with a pale rim round each bird, made once it loads: a black crow on a dark
 * night skyline (or a dark crowd) is otherwise very hard to spot. Null until then.
 */
export function crowSheet(): HTMLCanvasElement | null {
  if (!crowRimmed && ready(crowImg)) {
    const rimmed = document.createElement('canvas');
    rimmed.width = crowImg.naturalWidth;
    rimmed.height = crowImg.naturalHeight;
    const pen = context2d(rimmed);
    // the bird stamped 3px off in each direction, filled pale: the rim
    for (const [offsetX, offsetY] of [
      [-3, 0],
      [3, 0],
      [0, -3],
      [0, 3],
    ] as const)
      pen.drawImage(crowImg, offsetX, offsetY);
    pen.globalCompositeOperation = 'source-in';
    pen.fillStyle = '#a8a8c8';
    pen.fillRect(0, 0, rimmed.width, rimmed.height);
    pen.globalCompositeOperation = 'source-over';
    pen.drawImage(crowImg, 0, 0);
    crowRimmed = rimmed;
  }
  return crowRimmed;
}
export const CROW_FRAME = { PERCH: 0, CAW: 2, TAKEOFF: 4, FLAP: 6, GLIDE: 10 };
/* CHARM_IMG: the omamori lying in the road, 10x12, six frames of a glint. BURN_IMG: 16x18, six
   frames of it going up in flames when it's used, then six of it crumbling to ash. */
export const charmImg = img(CHARM_IMG);
export const burnImg = img(BURN_IMG);
export const BURN_FRAMES = 12;
export const BURN_TIME = 1; // seconds for the whole burn
/* BOMBER_IMG: the photobomber rising behind her shoulder with a peace sign, 17x12, three frames. */
export const bomberImg = img(BOMBER_IMG);
/* STICKER_IMG: purikura stickers, 10x10 (40x40 on the 4x photo): pink heart, red heart, gold
   star, blue star, sparkles, pink bow, flower, white cat. */
export const stickerImg = img(STICKER_IMG);
/* DOG_IMG: Hachiko, 16x17: sitting (2), wagging his tail (2), tilting his head (2). */
export const dogImg = img(DOG_IMG);
/* ADS_IMG: four big-screen ads, 36x24: a mascot, ramen, an idol, a fizzy drink. */
export const adsImg = img(ADS_IMG);

/* ---------- traffic ---------- */

export const CAR_W = 44;
export const CAR_H = 18;
/* TAXI_IMG: a yellow taxi, a green one and a black cab, 44x18, facing right. */
export const taxiImg = img(TAXI_IMG);
export const CARS = [0, 1, 2] as const;
