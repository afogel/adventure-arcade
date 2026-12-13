// Kappaslashi's pictures: the images from assets.js, and the outlines traced from them.
import { img } from '../engine/draw';
import { need } from '../engine/dom';
import { KNIVES, SHOPS } from './data';
import type { Pt } from './geometry';
import {
  BOARD_IMG,
  HAND_ART,
  KEEPER_ART,
  OBJECT_ART,
  PEANUT_ART,
  SHOP_IMG,
  STREET_IMG,
} from './assets.js';
import { PEANUT_SCALE } from './world';
import { ctx, reduceMotion } from './screen';
import type { PeanutLook, Piece } from './state';

/** The daikon shapes in OBJECT_ART (peanuts have their own pictures: PEANUT_ART). */
const SHAPES = ['log'] as const;
type ArtShape = (typeof SHAPES)[number];

export const pics = {
  street: img(STREET_IMG),
  shop: img(SHOP_IMG),
  board: img(BOARD_IMG),
  objects: new Map(SHAPES.map((shape) => [shape, img(OBJECT_ART[shape].src)])),
  hands: new Map(KNIVES.map((knife) => [knife.id, img(HAND_ART[knife.id].src)])),
  peanuts: PEANUT_ART.map((art) => img(art.src)),
  keepers: new Map(SHOPS.map((shop) => [shop.id, KEEPER_ART[shop.id].map((src) => img(src))])),
};

export function ready(image: HTMLImageElement | undefined): image is HTMLImageElement {
  return image !== undefined && image.complete && image.naturalWidth > 0;
}

/** Draws `image` at x, y, w, h once it has loaded. */
export function blit(
  image: HTMLImageElement | undefined,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  if (ready(image)) ctx.drawImage(image, x, y, width, height);
}

/** The outline of a thing you cut, traced from its picture, in its own coordinates. */
export function outline(shape: ArtShape): Pt[] {
  return OBJECT_ART[shape].poly.map(([x, y]) => ({ x: x ?? 0, y: y ?? 0 }));
}

/** One big packing peanut, dropped in the middle of the board. */
export function onePeanut(): Piece {
  const look = { art: Math.floor(Math.random() * PEANUT_ART.length), turn: 0 };
  return {
    poly: peanutOutline(look),
    look,
    family: 0,
    offsetX: 0,
    offsetY: 0,
    shownX: 0,
    shownY: reduceMotion ? 0 : -30,
    wobble: 0,
    bounce: 0.6,
  };
}

/** A peanut picture's traced outline, turned the way the picture is turned. */
function peanutOutline(look: PeanutLook): Pt[] {
  const art = need(PEANUT_ART[look.art], 'peanut art');
  const cos = Math.cos(look.turn);
  const sin = Math.sin(look.turn);
  return art.poly.map(([x = 0, y = 0]) => ({
    x: (x * cos - y * sin) * PEANUT_SCALE,
    y: (x * sin + y * cos) * PEANUT_SCALE,
  }));
}
