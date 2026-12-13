// Uniqlost: drawing him, her and the shoppers.
import { itemAt } from '../engine/dom';
import { drawIcon } from './icons';
import { TILE, KINDS, LOST_TOURIST } from './config';
import type { Shopper, RushShopper } from './types';
import { game } from './state';
import { reduceMotion, ctx } from './page';
import {
  FRAME_STEP,
  FRAME_FRONT,
  FRAME_BACK,
  FRAME_RIGHT,
  FRAME_LEFT,
  loaded,
  FRAME_CHEER,
  FRAME_WIDTH,
  FRAME_HEIGHT,
  tinted,
  crowdImg,
  CROWD_FRAME_WIDTH,
  CROWD_FRAME_HEIGHT,
} from './sprites';
import { shadow, worldText } from './brush';

/** Which sprite frame to draw, mirrored or not, and how far it bobs up. */
interface PersonPose {
  frame: number;
  flip: boolean;
  bob: number;
}
/* Which frame of him or her to draw for a facing (up, left, down, right), with a step for walking: the front
   frame alternates with the step frame, the back frame flips, and the side frames bob. */
function personFrame(face: number, moving: boolean, step: number): PersonPose {
  const stepPhase = moving && !reduceMotion ? Math.floor(step * 7) % 2 : 0;
  if (face === 2) return { frame: stepPhase ? FRAME_STEP : FRAME_FRONT, flip: false, bob: 0 };
  if (face === 0) return { frame: FRAME_BACK, flip: !!stepPhase, bob: 0 };
  return { frame: face === 3 ? FRAME_RIGHT : FRAME_LEFT, flip: false, bob: stepPhase ? -1 : 0 };
}
/* Him or her (from sprite sheet `image`) standing on tile (x, y). */
export function drawPerson(
  image: HTMLImageElement,
  x: number,
  y: number,
  face: number,
  moving: boolean,
  step: number,
  cheer: boolean,
): void {
  const footX = x * TILE + TILE / 2;
  const footY = y * TILE + TILE / 2 + 12;
  const width = 30;
  const height = 46;
  shadow(footX, footY - 1, 11);
  if (!loaded(image)) {
    ctx.fillStyle = '#2f3f78';
    ctx.fillRect(footX - 8, footY - 30, 16, 30);
    return;
  }
  const pose = cheer
    ? { frame: FRAME_CHEER, flip: false, bob: 0 }
    : personFrame(face, moving, step);
  ctx.save();
  if (pose.flip) {
    ctx.translate(footX, 0);
    ctx.scale(-1, 1);
    ctx.translate(-footX, 0);
  }
  ctx.drawImage(
    image,
    pose.frame * FRAME_WIDTH,
    0,
    FRAME_WIDTH,
    FRAME_HEIGHT,
    footX - width / 2,
    footY - height + pose.bob,
    width,
    height,
  );
  ctx.restore();
}
/* One of the crowd: a ring in their colour, blue and wobbling while scared (white as the headphones run out). */
export function drawShopper(shopper: Shopper): void {
  const footX = shopper.x * TILE + TILE / 2;
  const footY = shopper.y * TILE + TILE / 2 + 12;
  const kind = itemAt(KINDS, shopper.kind);
  if (shopper.mode === 'sulk') {
    // bumped away: just a shopping bag hurrying back to his post
    const bob = reduceMotion ? 0 : Math.round(Math.sin(game.clock * 14) * 2);
    ctx.globalAlpha = 0.85;
    drawIcon(ctx, 'bag', footX - 10, footY - 26 + bob, 20);
    ctx.globalAlpha = 1;
    worldText('HMPH', footX, footY - 32, '#fff6e6', 6);
    return;
  }
  const scared = shopper.mode === 'scared';
  // the headphones running out: blinking white
  const ending =
    scared && game.headphonesT < 2 && !reduceMotion && Math.floor(game.clock * 6) % 2 !== 0;
  const bob =
    !reduceMotion && shopper.mode !== 'wait' ? (Math.floor(shopper.step * 7) % 2 ? -1 : 0) : 0;
  // a coloured ring on the floor says who's who
  const ring = scared ? (ending ? '#ffffff' : '#3a6aff') : kind.colour;
  ctx.strokeStyle = ring;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(footX, footY - 1, 13, 4.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  shadow(footX, footY - 1, 10);
  const sprites = scared
    ? ending
      ? tinted(crowdImg, 'white', 'rgba(255,255,255,.75)')
      : tinted(crowdImg, 'blue', 'rgba(40,80,255,.72)')
    : crowdImg;
  if (!loaded(crowdImg)) {
    ctx.fillStyle = scared ? '#3a6aff' : kind.colour;
    ctx.fillRect(footX - 8, footY - 34, 16, 34);
  } else {
    const flip = kind.face !== 0 && shopper.face !== kind.face;
    const width = 44;
    const height = 52;
    const wobble = scared && !reduceMotion ? Math.sin(game.clock * 20) * 0.08 : 0;
    ctx.save();
    ctx.translate(footX, footY);
    ctx.rotate(wobble);
    if (flip) ctx.scale(-1, 1);
    ctx.translate(-footX, -footY);
    ctx.drawImage(
      sprites,
      shopper.kind * CROWD_FRAME_WIDTH,
      0,
      CROWD_FRAME_WIDTH,
      CROWD_FRAME_HEIGHT,
      footX - width / 2,
      footY - height + bob + 1,
      width,
      height,
    );
    ctx.restore();
  }
  if (scared) worldText('?', footX + 13, footY - 50, ending ? '#ffffff' : '#7fd0ff', 11);
  else if (shopper.mode === 'wait') worldText('...', footX, footY - 56, '#fff6e6', 7);
  else if (shopper.kind === LOST_TOURIST && shopper.charge > 0)
    worldText('!', footX + 12, footY - 50, '#5ac8ff', 12);
}
/* Sale shoppers: washed out, no ring; they don't chase, they just get in the way. */
export function drawRushShopper(shopper: RushShopper): void {
  const footX = shopper.x * TILE + TILE / 2;
  const footY = shopper.y * TILE + TILE / 2 + 12;
  const bob = !reduceMotion ? (Math.floor(shopper.step * 6) % 2 ? -1 : 0) : 0;
  const kind = itemAt(KINDS, shopper.look);
  shadow(footX, footY - 1, 9);
  if (!loaded(crowdImg)) {
    ctx.fillStyle = '#a08070';
    ctx.fillRect(footX - 7, footY - 30, 14, 30);
    return;
  }
  const flip = kind.face !== 0 && shopper.face !== kind.face;
  ctx.save();
  ctx.globalAlpha = 0.85;
  if (flip) {
    ctx.translate(footX, 0);
    ctx.scale(-1, 1);
    ctx.translate(-footX, 0);
  }
  ctx.drawImage(
    tinted(crowdImg, 'sale', 'rgba(255,240,220,.35)'),
    shopper.look * CROWD_FRAME_WIDTH,
    0,
    CROWD_FRAME_WIDTH,
    CROWD_FRAME_HEIGHT,
    footX - 19,
    footY - 45 + bob,
    38,
    45,
  );
  ctx.restore();
  drawIcon(ctx, 'luck', footX + 6, footY - 22, 10);
}
