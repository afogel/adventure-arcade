/** Draws him as a steamed dumpling: boiling over in play, and the cooked ending. */
import { context2d } from '../engine/dom';
import { WORLD_WIDTH } from './data';
import {
  ctx,
  ready,
  dumplingImg,
  loaded,
  headImg,
  headHerImg,
  px,
  walkImg,
  walkHerImg,
  reduceMotion,
} from './page';
import { game } from './state';
import type { Cooked, Walk } from './state';
import { hopHeight, cookPoof, himPosition, dumplePoof } from './status';
import { DUMPLING, SPRITES } from './sprites';
import { ripple, frameTint, headTints, shadow, walkTints, drawSprite, fillEllipse } from './paint';

const headHerBoilTints = new Map<string, HTMLCanvasElement>();
const walkHerBoilTints = new Map<string, HTMLCanvasElement>();

/* Lost by overheating (see "the cooked-dumpling ending" in main.ts): he reddens and swells as
   steam billows round him, POOF, and a plump steamed dumpling sits where he was, his sunglasses
   perched on its twist and his moustache under its blush, steaming and bouncing. The panel then
   says YOU'RE COOKED, DUMPLING!
   The same dumpling shows in play while he is scalding (see "a dumpling while scalding" in
   main.ts), after a quicker build-up (DUMPLE_POOF): it sits in the pool or on the deck and hops
   along the path. */
const DUMPLING_FRAME = 96;
const DUMPLING_SINK = 3; // in a pool, the bottom DUMPLING_SINK world px are under the water
const HOP_LIFT = 4; // world px at the top of a hop along the path
// Draws an image (all of it, or a frame of a strip) centred on centreX with its bottom at `bottom`,
// scaled about that point; in a pool only what is above the waterline shows.
function drawCookedImage(
  image: CanvasImageSource,
  frameX: number,
  frameWidth: number,
  frameHeight: number,
  cooking: Cooked,
  bottom: number,
  scaleX: number,
  scaleY: number,
): void {
  const width = (frameWidth / 4) * scaleX;
  const height = (frameHeight / 4) * scaleY;
  ctx.save();
  if (cooking.inPool) {
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_WIDTH, cooking.y);
    ctx.clip();
  }
  const x = Math.round((cooking.x - width / 2) * 4) / 4;
  const y = Math.round((bottom - height) * 4) / 4;
  ctx.drawImage(image, frameX, 0, frameWidth, frameHeight, x, y, width, height);
  ctx.restore();
}
// Him/her before the poof: boiling red, shaking and swelling (progress 0..1).
function drawBoiling(cooking: Cooked, progress: number): void {
  const shake = Math.round(Math.sin(game.now * 45) * 0.6 * progress * 4) / 4;
  const swell = 1 + 0.18 * progress * progress;
  const redness = 0.25 + 0.55 * progress;
  const { x, y } = cooking;
  if (cooking.inPool) ripple(x, y, 9, false);
  if (ready(dumplingImg)) {
    const frame = Math.min(3, Math.floor(progress * 4));
    const bottom = y + (cooking.inPool ? DUMPLING_SINK : 2);
    const moved = { ...cooking, x: x + shake };
    drawCookedImage(
      dumplingImg,
      frame * DUMPLING_FRAME,
      DUMPLING_FRAME,
      DUMPLING_FRAME,
      moved,
      bottom,
      1,
      1,
    );
    return;
  }
  const headSheet = game.bather === 'her' && ready(headHerImg) ? headHerImg : headImg;
  const hCache = headSheet === headImg ? headTints : headHerBoilTints;
  const walkSheet = game.bather === 'her' && ready(walkHerImg) ? walkHerImg : walkImg;
  const wCache = walkSheet === walkImg ? walkTints : walkHerBoilTints;
  ctx.save();
  // swell about where he/she meets the water or the ground
  ctx.translate(x + shake, y);
  ctx.scale(swell, swell);
  ctx.translate(-x, -y);
  if (cooking.inPool) {
    if (loaded(headSheet)) {
      ctx.drawImage(headSheet, 5 * 64, 0, 64, 56, x - 8, y - 14, 16, 14);
      ctx.globalAlpha = redness;
      ctx.drawImage(frameTint(headSheet, hCache, 5, 64, 56, '#ff3a2a'), x - 8, y - 14, 16, 14);
      ctx.globalAlpha = 1;
    } else {
      px('#ff5a4a', x - 5, y - 12, 10, 9);
      px('#7a4a20', x - 3, y - 6, 6, 1);
    }
  } else {
    shadow(x, y, 6, 1.8);
    if (loaded(walkSheet)) {
      ctx.drawImage(walkSheet, 4 * 72, 0, 72, 104, x - 9, y - 26, 18, 26);
      ctx.globalAlpha = redness;
      ctx.drawImage(frameTint(walkSheet, wCache, 4, 72, 104, '#ff3a2a'), x - 9, y - 26, 18, 26);
      ctx.globalAlpha = 1;
    } else {
      px('#ff5a4a', x - 5, y - 25, 10, 22);
    }
  }
  ctx.restore();
  if (cooking.inPool) {
    px('rgba(150,210,195,.55)', x - 7, y - 1, 14, 1);
    ripple(x, y, 9, true);
  }
}
// The dumpling, `since` seconds after the poof: it pops in with a wobble, then hops (on foot) or
// bobs (in a pool) now and then. Walking (`hopping`), it hops along with a squash and stretch.
function drawDumpling(cooking: Cooked, since: number, hopping: Walk | null = null): void {
  let scaleX = 1;
  let scaleY = 1;
  let lift = 0;
  let inAir = false;
  const air = hopHeight(hopping);
  if (hopping && !reduceMotion) {
    const grow = Math.min(1, 0.4 + since / 0.15);
    lift = Math.round(air * HOP_LIFT * 2) / 2;
    // squashed flat where it lands and takes off, stretched tall at the top
    scaleY = grow * (0.84 + 0.26 * air);
    scaleX = grow * (1.14 - 0.2 * air);
    inAir = air > 0.55;
  } else if (!reduceMotion) {
    const grow = Math.min(1, 0.4 + since / 0.15);
    const wobble = Math.sin(since * 16) * Math.exp(-since * 4.5) * 0.3;
    scaleX = grow * (1 - wobble * 0.6);
    scaleY = grow * (1 + wobble);
    const beat = (since + 0.6) % 1.5;
    if (since > 0.9 && beat < 0.36) {
      const hop = Math.sin((beat / 0.36) * Math.PI);
      lift = Math.round(hop * (cooking.inPool ? 1 : 3) * 2) / 2;
      // squash a touch as it lands and takes off
      scaleY *= 1 - 0.06 * (1 - hop);
      scaleX *= 1 + 0.06 * (1 - hop);
    }
  }
  const bottom = cooking.y + (cooking.inPool ? DUMPLING_SINK : 2) - lift;
  if (cooking.inPool) ripple(cooking.x, cooking.y, 12, false);
  else shadow(cooking.x, cooking.y, 9 - lift, 2);
  if (ready(dumplingImg)) {
    const hopFrame = inAir && dumplingImg.naturalWidth >= 7 * DUMPLING_FRAME;
    const frame = hopFrame ? 6 : 4 + (Math.floor(since / 0.5) % 2);
    drawCookedImage(
      dumplingImg,
      frame * DUMPLING_FRAME,
      DUMPLING_FRAME,
      DUMPLING_FRAME,
      cooking,
      bottom,
      scaleX,
      scaleY,
    );
  } else {
    const sprite = inAir
      ? DUMPLING.hop
      : since < 0.8 && !reduceMotion
        ? DUMPLING.dazed
        : DUMPLING.happy;
    // makeSprite adds a cell of ink all round: the fill's bottom row sits one cell above the canvas edge
    drawCookedImage(sprite, 0, sprite.width, sprite.height, cooking, bottom + 1, scaleX, scaleY);
  }
  if (cooking.inPool) ripple(cooking.x, cooking.y, 12, true);
}
// The dumpling as a picture for the results panel (a data URI), which covers the scene.
export function dumplingPicture(): string {
  if (!ready(dumplingImg)) return DUMPLING.happy.toDataURL();
  const picture = document.createElement('canvas');
  picture.width = DUMPLING_FRAME;
  picture.height = DUMPLING_FRAME;
  context2d(picture).drawImage(
    dumplingImg,
    4 * DUMPLING_FRAME,
    0,
    DUMPLING_FRAME,
    DUMPLING_FRAME,
    0,
    0,
    DUMPLING_FRAME,
    DUMPLING_FRAME,
  );
  return picture.toDataURL();
}
export function drawCooked(cooking: Cooked): void {
  const poof = cookPoof();
  if (cooking.time < poof) drawBoiling(cooking, cooking.time / poof);
  else drawDumpling(cooking, cooking.time - poof);
}
// Him as a dumpling in play, where he is now (time: dumpleTime).
export function dumpledHim(): Cooked {
  const { x, y, onFoot } = himPosition();
  return { x, y, inPool: !onFoot, time: game.dumpleTime };
}
export function drawDumpled(): void {
  const him = dumpledHim();
  const poof = dumplePoof();
  if (him.time < poof) {
    drawBoiling(him, him.time / poof);
    return;
  }
  drawDumpling(him, him.time - poof, game.walk);
  const { x, y } = him;
  if (game.towelTime > 0 && him.inPool) {
    // the cold towel folded over its twist
    const top = y - 13;
    px('#1a1020', x - 6, top - 1, 12, 5);
    px('#fff6e6', x - 5, top, 10, 3);
    px('#7fc8ff', x - 5, top + 1, 10, 1);
  }
  if (!game.walk && game.spot === 'deck' && game.drinkTime > 0) drawSprite(SPRITES.milk, x + 13, y);
}
// The little cloud as he pops back out of the dumpling (progress 0..1).
export function drawUnpoof(progress: number): void {
  if (reduceMotion) return;
  const { x, y, onFoot } = himPosition();
  const middle = y - (onFoot ? 13 : 7);
  for (let index = 0; index < 6; index++) {
    const angle = (index / 6) * Math.PI * 2;
    const reach = 5 + progress * 9;
    steamPuff(
      x + Math.cos(angle) * reach,
      middle + Math.sin(angle) * reach * 0.6,
      3 - progress * 1.5,
      0.9 * (1 - progress),
    );
  }
  steamPuff(x, middle, 6 * (1 - progress), 0.9 * (1 - progress));
}
// A soft round puff of steam, alpha 0..1.
function steamPuff(x: number, y: number, radius: number, alpha: number): void {
  if (alpha <= 0 || radius <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  fillEllipse('#ffffff', Math.round(x * 2) / 2, Math.round(y * 2) / 2, radius, radius * 0.85);
  ctx.globalAlpha = 1;
}
// Over everything: the steam billowing up round him, the poof cloud, then the dumpling's wisps.
// `poof`: when the poof comes (COOK_POOF, or DUMPLE_POOF in play).
export function drawCookedSteam(cooking: Cooked, poof: number): void {
  const { x, y, time } = cooking;
  const middle = y - (cooking.inPool ? 6 : 12);
  if (time < poof) {
    const progress = time / poof;
    // puffs rise from him faster and faster, then gather into a cloud that hides him
    const count = 10;
    for (let index = 0; index < count; index++) {
      const cycle = (time * (0.9 + progress * 1.6) + index / count) % 1;
      const side = index % 2 ? 1 : -1;
      const puffX = x + side * (2 + (index % 4) * 1.5) + Math.sin(time * 5 + index) * 2;
      const puffY = middle - cycle * 22;
      steamPuff(
        puffX,
        puffY,
        1.2 + cycle * 3 + progress * 1.5,
        (1 - cycle) * (0.35 + 0.5 * progress),
      );
    }
    const gather = Math.max(0, (progress - 0.55) / 0.45);
    for (let index = 0; index < 7; index++) {
      const angle = (index / 7) * Math.PI * 2 + time * 3;
      const reach = 7 * (1 - gather * 0.4);
      steamPuff(
        x + Math.cos(angle) * reach,
        middle + Math.sin(angle) * reach * 0.6,
        2 + gather * 4.5,
        gather * 0.95,
      );
    }
    steamPuff(x, middle, gather * 8, gather * 0.9);
    return;
  }
  const since = time - poof;
  if (!reduceMotion && since < 0.45) {
    // the poof: the cloud bursts outward and thins away
    const burst = since / 0.45;
    for (let index = 0; index < 8; index++) {
      const angle = (index / 8) * Math.PI * 2;
      const reach = 6 + burst * 14;
      steamPuff(
        x + Math.cos(angle) * reach,
        middle + Math.sin(angle) * reach * 0.6,
        4.5 - burst * 2,
        1 - burst,
      );
    }
    steamPuff(x, middle, 9 * (1 - burst), 1 - burst);
  }
  // wisps of steam curl up off the dumpling's top
  const top =
    cooking.y - (cooking.inPool ? 15 : 16) - hopHeight(game.cooked ? null : game.walk) * HOP_LIFT;
  for (let index = 0; index < 3; index++) {
    const cycle = reduceMotion ? 0.35 + index * 0.2 : (since * 0.7 + index / 3) % 1;
    const wispX = x + (index - 1) * 5 + Math.sin(cycle * 6 + index * 2) * 1.5;
    const wispY = top - cycle * 14;
    ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.8;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(wispX * 2) / 2, Math.round(wispY * 2) / 2, 1, 2.5);
    ctx.fillRect(
      Math.round((wispX + Math.sin(cycle * 6 + 1.5)) * 2) / 2,
      Math.round((wispY - 2.5) * 2) / 2,
      1,
      2,
    );
  }
  ctx.globalAlpha = 1;
}
