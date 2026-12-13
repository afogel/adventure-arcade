// Shibuya Scramble: the camera: developing a photo from the screen, the viewfinder, the polaroid
// and the developed roll.
import { context2d, itemAt } from '../engine/dom';
import { pixelPainter } from '../engine/draw';
import {
  AIM_Y,
  FRAME_H,
  FRAME_W,
  H,
  RETAKE_BTN,
  RETAKE_GRACE,
  SCALE,
  SHOTS,
  SPOT_X,
  W,
} from './config';
import { t } from './i18n';
import { FONT, SHADE, blinkOn, canvas, ctx, paint, shadowText } from './screen';
import { ready, stickerImg } from './sprites';
import { game } from './state';
import type { Photo, Shot } from './state';

/** Develops the requested photo from what is on screen right now, before any overlay. */
export function capturePhoto(shot: Shot): void {
  game.captureShot = false;
  const photo = document.createElement('canvas');
  photo.width = FRAME_W * SCALE;
  photo.height = FRAME_H * SCALE;
  const pen = context2d(photo);
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, photo.width, photo.height);
  try {
    pen.drawImage(
      canvas,
      Math.round((shot.x - FRAME_W / 2) * SCALE),
      Math.round((shot.y - FRAME_H / 2) * SCALE),
      FRAME_W * SCALE,
      FRAME_H * SCALE,
      0,
      0,
      FRAME_W * SCALE,
      FRAME_H * SCALE,
    );
  } catch {
    /* a tainted or lost canvas: the photo stays black */
  }
  if (shot.purikura) decoratePurikura(pen, photo.width, photo.height);
  shot.image = photo;
}

/** Easter egg: a perfect clean shot develops as a photo-booth sticker, all frames and sparkles. */
function decoratePurikura(pen: CanvasRenderingContext2D, width: number, height: number): void {
  const paintPhoto = pixelPainter(pen);
  paintPhoto('#ff9ab8', 0, 0, width, 8);
  paintPhoto('#ff9ab8', 0, height - 8, width, 8);
  paintPhoto('#ff9ab8', 0, 0, 8, height);
  paintPhoto('#ff9ab8', width - 8, 0, 8, height);
  paintPhoto('#fff6e6', 8, 8, width - 16, 2);
  paintPhoto('#fff6e6', 8, height - 10, width - 16, 2);
  for (let dot = 0; dot < 12; dot++)
    paintPhoto(
      dot % 2 !== 0 ? '#ffd84a' : '#fff6e6',
      4 + dot * 14,
      dot % 2 !== 0 ? 2 : height - 6,
      4,
      4,
    );
  // stickers round the edges, kept clear of her in the middle
  if (!ready(stickerImg)) return;
  for (const [sticker, stickerX, stickerY] of PURIKURA_STICKERS)
    pen.drawImage(
      stickerImg,
      sticker * 40,
      0,
      40,
      40,
      stickerX < 0 ? width + stickerX : stickerX,
      stickerY < 0 ? height + stickerY : stickerY,
      40,
      40,
    );
}
/** [sticker, x, y] on the 160x192 photo; negative x/y count from the right/bottom edge. */
const PURIKURA_STICKERS: readonly (readonly [number, number, number])[] = [
  [0, 10, 12], // pink heart
  [2, -50, 10], // gold star
  [5, -48, 60], // bow
  [4, 12, -62], // sparkles
  [7, -50, -54], // cat
  [6, 14, 70], // flower
];

/** The viewfinder: the world dimmed outside it, corner brackets, a crosshair and a REC dot. */
export function drawViewfinder(): void {
  const left = Math.round(game.finderX - FRAME_W / 2),
    top = Math.round(game.finderY - FRAME_H / 2),
    onTarget = Math.abs(game.finderX - SPOT_X) <= 7 && Math.abs(game.finderY - AIM_Y) <= 7,
    colour = onTarget ? '#ffd84a' : '#fff6e6';
  paint(SHADE, 0, 24, W, top - 24);
  paint(SHADE, 0, top + FRAME_H, W, H - top - FRAME_H);
  paint(SHADE, 0, top, left, FRAME_H);
  paint(SHADE, left + FRAME_W, top, W - left - FRAME_W, FRAME_H);
  paint(colour, left, top, 8, 2);
  paint(colour, left, top, 2, 8);
  paint(colour, left + FRAME_W - 8, top, 8, 2);
  paint(colour, left + FRAME_W - 2, top, 2, 8);
  paint(colour, left, top + FRAME_H - 2, 8, 2);
  paint(colour, left, top + FRAME_H - 8, 2, 8);
  paint(colour, left + FRAME_W - 8, top + FRAME_H - 2, 8, 2);
  paint(colour, left + FRAME_W - 2, top + FRAME_H - 8, 2, 8);
  paint(colour, left + FRAME_W / 2 - 2, top + FRAME_H / 2, 5, 1);
  paint(colour, left + FRAME_W / 2, top + FRAME_H / 2 - 2, 1, 5);
  if (blinkOn(2)) paint('#e23b4e', left + 4, top + 4, 2, 2);
}

/** The shot's polaroid slides up, then shows its points and any CLEAN/PHOTOBOMB note. */
export function drawPolaroid(shot: Shot, image: HTMLCanvasElement): void {
  const slide = 1 - Math.min(1, shot.age / 0.25),
    polaroidTop = Math.round(52 + slide * slide * 190);
  paint('rgba(13,10,26,.6)', 0, 24, W, H);
  paint('#000', SPOT_X - 32, polaroidTop + 2, 68, 92);
  paint('#fff6e6', SPOT_X - 34, polaroidTop, 68, 92);
  ctx.drawImage(image, SPOT_X - 30, polaroidTop + 4, 60, 72);
  ctx.fillStyle = shot.base >= 300 ? '#e23b4e' : '#1b1530';
  ctx.fillText(t(shot.grade), SPOT_X + 1, polaroidTop + 88);
  // a weak shot offers a retake, above the polaroid (clear of the notes below it)
  if (shot.retake && shot.age > RETAKE_GRACE) {
    const button = RETAKE_BTN;
    paint('#000', button.x + 1, button.y + 1, button.width, button.height);
    paint(blinkOn(4) ? '#3aff7a' : '#8fd14f', button.x, button.y, button.width, button.height);
    ctx.fillStyle = '#1b1530';
    ctx.fillText(t('RETAKE'), SPOT_X, button.y + button.height - 4);
  }
  if (shot.age > 0.3) {
    shadowText(`+${String(shot.points)}`, SPOT_X, polaroidTop + 106, '#ffd84a');
    // the notes come in one by one
    const shown = Math.min(shot.notes.length, Math.floor((shot.age - 0.3) / 0.2) + 1);
    for (let line = 0; line < shown; line++) {
      const [text, colour] = itemAt(shot.notes, line);
      shadowText(text, SPOT_X, polaroidTop + 118 + line * 11, colour);
    }
  }
}

/* ---------- the developed roll, on the ROLL DONE panel ---------- */

const POLAROID_W = 72,
  POLAROID_H = 92;

const ROLL_W = 232, // the roll canvas in its own pixels (it is 2x)
  ROLL_H = 196,
  ROLL_PITCH_X = 76, // a polaroid and its gap
  ROLL_PITCH_Y = 96;

/**
 * The polaroids in two rows (three and three, or four and three with an extra frame, shrunk to
 * fit and centred); a red-light round shows RED LIGHT instead of a photo.
 */
export function drawRoll(rollCanvas: HTMLCanvasElement, photos: readonly Photo[]): void {
  const pen = context2d(rollCanvas),
    count = Math.max(SHOTS, photos.length),
    perRow = Math.ceil(count / 2),
    shrink = Math.min(1, (ROLL_W - 4) / (perRow * ROLL_PITCH_X)),
    top = (ROLL_H - shrink * (ROLL_PITCH_Y + POLAROID_H)) / 2;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, rollCanvas.width, rollCanvas.height);
  pen.imageSmoothingEnabled = false;
  pen.font = FONT;
  pen.textAlign = 'center';
  for (let index = 0; index < count; index++) {
    const photo = photos[index],
      row = index < perRow ? 0 : 1,
      column = row !== 0 ? index - perRow : index,
      inRow = row !== 0 ? count - perRow : perRow,
      left = (ROLL_W - shrink * ((inRow - 1) * ROLL_PITCH_X + POLAROID_W)) / 2;
    // each polaroid is drawn at full size in its own scaled frame
    pen.setTransform(
      2 * shrink,
      0,
      0,
      2 * shrink,
      2 * (left + column * ROLL_PITCH_X * shrink),
      2 * (top + row * ROLL_PITCH_Y * shrink),
    );
    pen.fillStyle = '#000';
    pen.fillRect(2, 2, POLAROID_W, POLAROID_H);
    pen.fillStyle = '#fff6e6';
    pen.fillRect(0, 0, POLAROID_W, POLAROID_H);
    pen.fillStyle = '#1b1530';
    pen.fillRect(6, 6, 60, 72);
    if (photo?.image) pen.drawImage(photo.image, 6, 6, 60, 72);
    else {
      pen.fillStyle = '#e23b4e';
      pen.fillText(t('RED'), 36, 40);
      pen.fillText(t('LIGHT'), 36, 52);
    }
    pen.fillStyle = photo?.grade === 'PERFECT!' ? '#e23b4e' : '#1b1530';
    pen.fillText(photo ? String(photo.points) : '-', 37, 89);
  }
}
