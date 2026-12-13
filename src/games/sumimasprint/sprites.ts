// Sumimasprint: the sprite sheets, and drawing a frame or an atlas sprite from them.
import {
  TILES1_IMG,
  TILES2_IMG,
  TILES3_IMG,
  HER_IMG,
  HIM_IMG,
  CROWD_IMG,
  ATLAS_IMG,
  ATLAS,
  SCENE_HER1_IMG,
  SCENE_HER2_IMG,
  SCENE_HER3_IMG,
  SCENE_HER4_IMG,
  SCENE_HIM1_IMG,
  SCENE_HIM2_IMG,
  SCENE_HIM3_IMG,
  SCENE_HIM4_IMG,
  SCENE_TOGETHER_IMG,
} from './assets.js';
import { TAXI_IMG } from '../shibuya-scramble/assets.js';
import { img, orDefault } from '../engine/draw';
import { SCALE } from './config';
import { ctx } from './screen';
import { game } from './state';
import type { Runner } from './state';

type FourPanels = readonly [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];

export const tileImgs = [img(TILES1_IMG), img(TILES2_IMG), img(TILES3_IMG)];
/* The cutscene's four panels for each runner: the wide shot, passing the candle, the wick
   catching, and the two of them behind the lit menorah. */
export const sceneImgs: Record<Runner, FourPanels> = {
  her: [img(SCENE_HER1_IMG), img(SCENE_HER2_IMG), img(SCENE_HER3_IMG), img(SCENE_HER4_IMG)],
  him: [img(SCENE_HIM1_IMG), img(SCENE_HIM2_IMG), img(SCENE_HIM3_IMG), img(SCENE_HIM4_IMG)],
};
export const togetherImg = img(SCENE_TOGETHER_IMG);
/* HER_IMG: her from behind, 20x28 frames: running x4, standing, tapping her foot x2, stumbling,
   dashing, bowing. */
const herImg = img(HER_IMG);
/* HIM_IMG: him from behind, in the same ten slots (his back view from the walk sheet, until his
   own running sheet is drawn). */
const himImg = img(HIM_IMG);
export function runnerImg(): HTMLImageElement {
  return game.runner === 'him' ? himImg : herImg;
}
export const HER_WIDTH = 20;
export const HER_HEIGHT = 28;
export const HER_FRAME = { run: 0, stand: 4, tap: 5, stumble: 7, dash: 8, bow: 9 };
/* CROWD_IMG: twelve kinds of walker, six 24x24 frames each: walking away x2, walking towards x2,
   standing (each their own idle: the watch, the phone, the map...), bumped. */
export const crowdImg = img(CROWD_IMG);
export const PED_WIDTH = 24;
export const PED_HEIGHT = 24;
export const PED_FRAMES = 6;
/* ATLAS_IMG: icons, street props and the Chabad mobile; ATLAS says where each is (4x pixels):
   [x, y, width, height] in the sheet. */
const atlasImg = img(ATLAS_IMG);
const atlas: Readonly<Record<string, readonly number[]>> = ATLAS;

/** Draws atlas sprite `name` at world size with its bottom centre at (x, y). */
export function drawSprite(
  name: string,
  x: number,
  y: number,
  flip: boolean,
  alpha?: number,
  scale?: number,
): void {
  const cell = atlas[name];
  if (cell === undefined || !ready(atlasImg)) return;
  const [sourceX = 0, sourceY = 0, sourceWidth = 0, sourceHeight = 0] = cell;
  const width = (sourceWidth / SCALE) * orDefault(scale, 1),
    height = (sourceHeight / SCALE) * orDefault(scale, 1);
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.translate(Math.round(x * SCALE) / SCALE, Math.round(y * SCALE) / SCALE);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(
    atlasImg,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    -width / 2,
    -height,
    width,
    height,
  );
  ctx.restore();
}

/* TAXI_IMG: three 44x18 taxis facing right. */
export const taxiImg = img(TAXI_IMG);

/** True once an image has loaded and can be drawn. */
export function ready(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth !== 0;
}

/**
 * Draws frame `frame` of a strip of `frameWidth`x`frameHeight` frames (world size) with its feet
 * at (x, y), optionally drawn at `drawWidth`x`drawHeight` instead.
 */
export function drawFrame(
  image: HTMLImageElement,
  frame: number,
  frameWidth: number,
  frameHeight: number,
  x: number,
  y: number,
  flip: boolean,
  drawWidth?: number,
  drawHeight?: number,
): void {
  if (!ready(image)) return;
  const outWidth = orDefault(drawWidth, frameWidth),
    outHeight = orDefault(drawHeight, frameHeight);
  ctx.save();
  ctx.translate(Math.round(x * SCALE) / SCALE, Math.round(y * SCALE) / SCALE);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(
    image,
    frame * frameWidth * SCALE,
    0,
    frameWidth * SCALE,
    frameHeight * SCALE,
    -outWidth / 2,
    -outHeight,
    outWidth,
    outHeight,
  );
  ctx.restore();
}
