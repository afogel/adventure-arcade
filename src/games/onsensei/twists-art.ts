/** Draws the twists: the monkey, the attendant, the bucket, towels, milk, their marks, the sakura. */
import { clamp } from '../engine/draw';
import { t } from './i18n';
import {
  BUCKET,
  TOWEL_SHELF,
  MILK_CRATE,
  WORLD_WIDTH,
  MONKEY_SPOT,
  SCENE_HEIGHT,
  PLACES,
} from './data';
import type { Point } from './data';
import { reduceMotion, px, ctx, loaded, propImg, txt } from './page';
import { game } from './state';
import type { Guest, Tray, Monkey, Attendant } from './state';
import { hint } from './status';
import { SPRITES } from './sprites';
import { ripple, drawSprite, shadow, smallFont } from './paint';

// What draw() sorts back to front by y, where it meets the ground or water.
export type Entity =
  | { y: number; kind: 'guest'; guest: Guest }
  | { y: number; kind: 'walker' }
  | { y: number; kind: 'tray'; tray: Tray }
  | { y: number; kind: 'head' }
  | { y: number; kind: 'drawn'; draw: () => void }; // a twist's draw function
// The blossoms on the sakura branch: [x, y below the branch].
const BLOSSOMS: readonly Point[] = [
  [100, 1],
  [105, 3],
  [111, 7],
  [116, 2],
  [119, 5],
  [123, 1],
  [108, 0],
];
function drawMonkey(shown: Monkey): void {
  if (shown.mode === 'sit') {
    const bob = reduceMotion ? 0 : Math.round(Math.sin(game.now * 2) * 0.5 * 2) / 2;
    ripple(shown.x, shown.y, 7, false);
    drawSprite(SPRITES.monkeySit, shown.x, shown.y + bob);
    px('rgba(150,210,195,.6)', shown.x - 6, shown.y, 12, 1);
    ripple(shown.x, shown.y, 7, true);
    return;
  }
  const stepFrame = Math.floor(shown.age * 8) % 2;
  const flip = shown.dirX > 0;
  shadow(shown.x, shown.y, 6, 1.5);
  const hop = reduceMotion ? 0 : stepFrame * 0.5;
  drawSprite(stepFrame ? SPRITES.monkeyStepB : SPRITES.monkeyStepA, shown.x, shown.y - hop, flip);
  if (shown.holdingTowel) {
    const towelX = shown.x + (flip ? 6 : -6);
    px('#1a1020', towelX - 3.5, shown.y - 6.5 - hop, 7, 4);
    px('#fff6e6', towelX - 3, shown.y - 6 - hop, 6, 3);
    px('#7fc8ff', towelX - 3, shown.y - 5 - hop, 6, 1);
  }
}
function drawAttendant(shown: Attendant): void {
  ctx.globalAlpha = clamp(shown.alpha, 0, 1);
  shadow(shown.x, shown.y, 5, 1.5);
  const bowDip = shown.bowTime > 0 ? 1 : 0;
  drawSprite(
    shown.bowTime > 0 ? SPRITES.attendantHappy : SPRITES.attendant,
    shown.x,
    shown.y + bowDip,
  );
  ctx.globalAlpha = 1;
}
function drawBucket(): void {
  if (game.rinseTime > 0) return; // he is using it
  if (loaded(propImg))
    ctx.drawImage(propImg, 0, 0, 64, 48, BUCKET[0] - 7, BUCKET[1] - 10, 14, 10.5);
  else drawSprite(SPRITES.bucket, BUCKET[0], BUCKET[1]);
}
function drawTowels(): void {
  for (let index = 0; index < game.towels; index++)
    drawSprite(SPRITES.towel, TOWEL_SHELF[0], TOWEL_SHELF[1] - index * 3);
}
function drawMilk(): void {
  drawSprite(SPRITES.crate, MILK_CRATE[0], MILK_CRATE[1]);
  if (game.milk) {
    // it blinks in its last 3 seconds
    const hidden = game.milk.timeLeft < 3 && !reduceMotion && Math.floor(game.now * 6) % 2 === 1;
    if (!hidden) drawSprite(SPRITES.milk, MILK_CRATE[0], MILK_CRATE[1] - 4);
  }
}
// A speech bubble whose tail points down at (x, y), with an optional icon before the text.
function bubble(
  x: number,
  y: number,
  width: number,
  text: string,
  colour: string,
  drawIcon?: (iconX: number, iconY: number) => void,
): void {
  const bubbleX = clamp(Math.round(x - width / 2), 1, WORLD_WIDTH - width - 1);
  const bubbleY = y - 13;
  px('#1a1020', bubbleX - 1, bubbleY - 1, width + 2, 12);
  px('#fff6e6', bubbleX, bubbleY, width, 10);
  px('#1a1020', x - 2, bubbleY + 10, 5, 2);
  px('#fff6e6', x - 1, bubbleY + 10, 3, 1.5);
  px('#1a1020', x - 0.5, bubbleY + 12, 2, 1);
  if (drawIcon) drawIcon(bubbleX + 1, bubbleY + 1);
  smallFont('left');
  ctx.fillStyle = colour;
  ctx.fillText(text, bubbleX + (drawIcon ? 10 : 2), bubbleY + 3);
}
// The little wash pail icon in the attendant's bubble.
function drawPail(x: number, y: number): void {
  if (loaded(propImg)) ctx.drawImage(propImg, 0, 0, 64, 48, x - 1, y - 1, 10, 7.5);
  else drawSprite(SPRITES.bucket, x + 4, y + 6);
}
// A bobbing arrow pointing down at (x, y).
function arrow(x: number, y: number, colour: string): void {
  const bob = reduceMotion ? 0 : Math.floor(game.now * 4) % 2;
  px('#1a1020', x - 3, y - 6 + bob, 7, 4);
  px('#1a1020', x - 2, y - 2 + bob, 5, 2);
  px('#1a1020', x - 1, y + bob, 3, 1);
  px(colour, x - 2, y - 5 + bob, 5, 2);
  px(colour, x - 1, y - 3 + bob, 3, 2);
  px(colour, x - 0.5, y - 1 + bob, 1, 1);
}
// The twists' in-scene cues: speech bubbles, arrows at targets, TAP prompts, the milk's timer.
export function drawTwistMarks(): void {
  if (game.state !== 'play') return;
  const blink = reduceMotion || Math.floor(game.now * 3) % 2 === 1;
  if (game.attendant && game.attendant.mode !== 'out') {
    if (game.attendant.madTime > 0)
      bubble(game.attendant.x, game.attendant.y - 22, 36, t('RINSE!'), '#e03a3a', drawPail);
    else if (game.attendant.bowTime > 0)
      bubble(game.attendant.x, game.attendant.y - 22, 26, t('ARIGATO'), '#2f7a3a');
    else
      bubble(
        game.attendant.x,
        game.attendant.y - 22,
        36,
        game.rinsed ? t('GOOD!') : t('RINSE!'),
        game.rinsed ? '#2f7a3a' : '#3a4ea8',
        drawPail,
      );
    if (!game.rinsed && blink) arrow(BUCKET[0], BUCKET[1] - 12, '#7fc8ff');
  }
  if (game.monkey?.mode === 'go') {
    const [targetX, targetY] =
      game.monkey.goal === 'towel'
        ? [TOWEL_SHELF[0], TOWEL_SHELF[1] - game.towels * 3 - 2]
        : [MONKEY_SPOT[game.monkey.goal][0], MONKEY_SPOT[game.monkey.goal][1] - 4];
    if (blink) arrow(targetX, targetY, '#ff7a8a');
    if (game.monkey.age < 1.6 || blink)
      txt('!', game.monkey.x, game.monkey.y - 18, '#ffd84a', 6, 'center');
  } else if (game.monkey?.mode === 'sit' && blink)
    txt(t('TAP'), game.monkey.x, game.monkey.y - 19, '#ffb7c9', 4, 'center');
  else if (game.monkey && game.monkey.holdingTowel && blink)
    txt(t('TAP'), game.monkey.x, game.monkey.y - 15, '#bfe8ff', 4, 'center');
  if (game.milk) {
    px('#1a1020', MILK_CRATE[0] - 6, MILK_CRATE[1] + 2, 12, 2);
    px(
      '#fff6e6',
      MILK_CRATE[0] - 5.5,
      MILK_CRATE[1] + 2.5,
      (11 * game.milk.timeLeft) / game.milk.lifetime,
      1,
    ); // how long it stays cold
    if (game.milk.timeLeft > game.milk.lifetime - 2 || blink) {
      px('#ffffff', MILK_CRATE[0] + 3, MILK_CRATE[1] - 15, 1, 3);
      px('#ffffff', MILK_CRATE[0] + 2, MILK_CRATE[1] - 14, 3, 1);
    }
  }
}
export function drawPetals(): void {
  if (game.sakura) {
    const strength = Math.min(1, (game.sakura.endAt - game.playTime) / 1.5);
    ctx.fillStyle = 'rgba(255,170,200,' + (0.1 * strength).toFixed(3) + ')';
    ctx.fillRect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
  }
  for (const petal of game.petals) {
    const x = Math.round(petal.x * 2) / 2;
    const y = Math.round(petal.y * 2) / 2;
    const flutter = Math.sin(game.now * 4 + petal.phase) > 0;
    px('#c0406a', x - 0.5, y - 0.5, flutter ? 3 : 2, 2);
    px(petal.colour, x, y, flutter ? 2 : 1, 1);
  }
  if (game.sakura && game.state === 'play') {
    // a blossom branch dips in from the top while it lasts, and he glows x2 while he's in the green
    const dip =
      Math.min(
        1,
        (game.playTime - (game.sakura.endAt - 10)) / 1,
        (game.sakura.endAt - game.playTime) / 1,
      ) *
        8 -
      8;
    ctx.fillStyle = '#4a2a20';
    ctx.fillRect(100, dip, 22, 1.5);
    ctx.fillRect(110, dip + 1, 1.5, 6);
    ctx.fillRect(118, dip + 1, 1.5, 4);
    for (const [blossomX, below] of BLOSSOMS) {
      const blossomY = below + dip;
      px('#c0406a', blossomX - 1.5, blossomY - 1.5, 4, 4);
      px('#ffb7c9', blossomX - 1, blossomY - 1, 3, 3);
      px('#fff0f4', blossomX, blossomY, 1, 1);
    }
    if (hint() === null) {
      const labelX = game.walk
        ? game.walk.x
        : game.spot === 'deck'
          ? PLACES.deck.x
          : PLACES[game.spot].x;
      const labelY = game.walk
        ? game.walk.y - 30
        : game.spot === 'deck'
          ? PLACES.deck.y - 30
          : PLACES[game.spot].y - 20;
      if (reduceMotion || Math.floor(game.now * 2) % 2)
        txt('x2', labelX - 12, labelY, '#ffb7c9', 6, 'center');
    }
  }
}
// The twists' props and characters, for draw()'s back-to-front sort.
export function twistEntities(entities: Entity[]): void {
  entities.push({ y: TOWEL_SHELF[1], kind: 'drawn', draw: drawTowels });
  entities.push({ y: BUCKET[1], kind: 'drawn', draw: drawBucket });
  entities.push({ y: MILK_CRATE[1], kind: 'drawn', draw: drawMilk });
  const shownMonkey = game.monkey;
  if (shownMonkey)
    entities.push({
      y: shownMonkey.y + (shownMonkey.mode === 'sit' ? 0.05 : 0),
      kind: 'drawn',
      draw: () => {
        drawMonkey(shownMonkey);
      },
    });
  const shownAttendant = game.attendant;
  if (shownAttendant)
    entities.push({
      y: shownAttendant.y,
      kind: 'drawn',
      draw: () => {
        drawAttendant(shownAttendant);
      },
    });
}
