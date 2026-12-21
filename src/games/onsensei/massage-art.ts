/** Draws the secret massage cutscene: four letterboxed shots with speech bubbles. */
import { clamp } from '../engine/draw';
import { t } from './i18n';
import {
  WORLD_WIDTH,
  SCENE_HEIGHT,
  WORLD_HEIGHT,
  SCENE_PX_WIDTH,
  MASSAGE_PANELS,
  MASSAGE_SKIP,
} from './data';
import {
  ready,
  ladiesImg,
  ctx,
  px,
  massageRoomImg,
  loaded,
  headImg,
  coupleImg,
  txt,
  reduceMotion,
  portraitImg,
  portraitHerImg,
  massagePanelsImg,
} from './page';
import { game } from './state';
import type { Massage } from './state';
import { massagePanel } from './status';
import { LADY_SPRITES } from './sprites';
import type { LadyPose } from './sprites';
import { shadow, drawSpriteScaled, drawLayer, fillEllipse, ease, flatText } from './paint';

/* Staged like Sumimasprint's candle-lighting cutscene: letterbox bars, each shot opening from black,
   a caption typed into the bottom bar. Four shots (see MASSAGE_PANELS): the hotel room door opening
   on two kindly old ladies in white; the couple face-down on their hotel bed in navy samue, lost in
   translation; the massage; the payoff card.

   There is no art for it yet, so everything is drawn here as stand-ins. Real art can be dropped in
   later through optional exports of assets.js (see page.ts). */
const MASSAGE_BAR = 26; // letterbox bar height
const SHOT_TOP = 34; // the 160x172 shot sits between the bars
// Where the couple lie on the bed (world pixels of the shot): his and her centre lines, their pillow.
const HIM_X = 61;
const HER_X = 99;
const PILLOW_Y = 64;
const LADY_FEET = 128;
const LADY_A_X = 28;
const LADY_B_X = 132;
// LADIES_IMG frame for a lady and pose (see the comment at the top of this section).
function ladyFrame(lady: 'a' | 'b', pose: LadyPose, handsDown: boolean): number {
  const base = lady === 'a' ? 0 : 4;
  if (pose === 'laugh') return lady === 'a' ? 0 : 8;
  if (pose === 'bow') return base + 1;
  if (pose === 'knead') return base + (handsDown ? 3 : 2);
  return base;
}
// A lady, feet at (x, feetY), `scale` 2 for the bed shots (24x44 world).
function drawLady(
  lady: 'a' | 'b',
  pose: LadyPose,
  x: number,
  feetY: number,
  scale: number,
  handsDown = false,
): void {
  shadow(x, feetY + scale, 6 * scale, 1.2 * scale);
  if (ready(ladiesImg)) {
    const width = 12 * scale;
    const height = 20 * scale;
    ctx.drawImage(
      ladiesImg,
      ladyFrame(lady, pose, handsDown) * 96,
      0,
      96,
      160,
      x - width / 2,
      feetY + scale - height,
      width,
      height,
    );
    return;
  }
  drawSpriteScaled(LADY_SPRITES[lady][pose], x, feetY, scale);
}
/** A rectangle: colour, x, y, width, height. */
type Block = readonly [colour: string, x: number, y: number, width: number, height: number];
// Blocks with the dark ink outline round the whole shape (all the ink first, then the fills).
function inkedBlocks(blocks: readonly Block[]): void {
  for (const [, x, y, width, height] of blocks) px('#1a1020', x - 1, y - 1, width + 2, height + 2);
  for (const [colour, x, y, width, height] of blocks) px(colour, x, y, width, height);
}
// A chunky arm (white sleeve, a hand at the end) from (fromX, fromY) to (toX, toY).
function ladyArm(fromX: number, fromY: number, toX: number, toY: number): void {
  const steps = Math.ceil(Math.hypot(toX - fromX, toY - fromY));
  for (const [colour, size] of [
    ['#1a1020', 5],
    ['#fbf8f2', 3],
  ] as const)
    for (let step = 0; step <= steps; step++) {
      const share = step / Math.max(1, steps);
      px(
        colour,
        Math.round(fromX + (toX - fromX) * share - size / 2),
        Math.round(fromY + (toY - fromY) * share - size / 2),
        size,
        size,
      );
    }
  inkedBlocks([['#f2c8a0', Math.round(toX - 2), Math.round(toY - 2), 4, 4]]);
}
// The hotel room, from the foot of the bed: the wall with its night window, the carpet, the bed.
function drawRoom(): void {
  if (ready(massageRoomImg)) {
    drawLayer(massageRoomImg);
    return;
  }
  px('#e6d6b8', 0, 0, WORLD_WIDTH, 54);
  for (let stripe = 4; stripe < WORLD_WIDTH; stripe += 10) px('#dccaa8', stripe, 0, 2, 54);
  px('#8c6e5c', 0, 54, WORLD_WIDTH, SCENE_HEIGHT - 54);
  for (let row = 0; row < 6; row++)
    for (let column = 0; column < 12; column++)
      px('#7c5e4e', column * 14 + (row % 2) * 7 + 3, 60 + row * 19, 2, 2);
  px('#5a3a2c', 0, 54, WORLD_WIDTH, 1);
  // the window: the city at night, with curtains
  inkedBlocks([['#5a3a24', 52, 4, 56, 38]]);
  px('#1c2350', 55, 7, 50, 32);
  px('#2a3266', 55, 27, 50, 12);
  for (const [lightX, lightY] of [
    [58, 30],
    [63, 33],
    [68, 29],
    [74, 34],
    [80, 31],
    [86, 28],
    [91, 33],
    [97, 30],
    [101, 35],
    [61, 36],
    [84, 36],
  ] as const)
    px('#ffd84a', lightX, lightY, 1, 1);
  px('#2a3266', 62, 22, 6, 17);
  px('#2a3266', 88, 18, 7, 21);
  px('#fff6c0', 96, 10, 4, 4); // the moon
  px('#1c2350', 98, 10, 2, 2);
  px('#5a3a24', 79, 7, 2, 32);
  inkedBlocks([
    ['#a83a4a', 44, 3, 10, 42],
    ['#a83a4a', 106, 3, 10, 42],
  ]);
  px('#c8505e', 46, 3, 2, 42);
  px('#c8505e', 108, 3, 2, 42);
  // a lamp on a bedside table
  inkedBlocks([
    ['#7a4a28', 124, 44, 18, 12],
    ['#fff0b0', 128, 30, 10, 8],
    ['#b08a50', 132, 38, 2, 6],
  ]);
  ctx.globalAlpha = 0.25;
  fillEllipse('#fff0b0', 133, 34, 12, 9);
  ctx.globalAlpha = 1;
  // the bed
  inkedBlocks([
    ['#6a4228', 38, 48, 84, 12],
    ['#f4f0e8', 38, 58, 84, 92],
  ]);
  px('#7a5234', 40, 50, 80, 2);
  px('#e0dacd', 38, 146, 84, 4);
  px('#d8e0f0', 38, 134, 84, 12); // the duvet folded at the foot
  px('#b8c4dc', 38, 134, 84, 1);
  inkedBlocks([
    ['#ffffff', 44, 60, 32, 11],
    ['#ffffff', 84, 60, 32, 11],
  ]);
  px('#e4e8f0', 44, 69, 32, 2);
  px('#e4e8f0', 84, 69, 32, 2);
}
type Mood = 'confused' | 'bliss';
// One of them face-down on the bed in navy samue, head resting on folded arms and turned to us;
// the duvet (see drawCouple) covers the legs. `pressed`: a lady is leaning on that back right now.
function drawLyingPerson(centreX: number, who: 'him' | 'her', mood: Mood, pressed: boolean): void {
  const top = PILLOW_Y;
  const squash = pressed ? 1 : 0;
  px('rgba(60,60,100,.2)', centreX + 12, top + 8, 3, 34); // its shadow on the sheet
  inkedBlocks([
    ['#2a3566', centreX - 13, top + 1, 26, 6], // the folded forearms under the head
    ['#2a3566', centreX - 15, top + 3, 5, 10], // the upper arms
    ['#2a3566', centreX + 10, top + 3, 5, 10],
    ['#2a3566', centreX - 11 - squash, top + 8 + squash, 22 + squash * 2, 40 - squash],
  ]);
  px('#f2c8a0', centreX - 13, top + 2, 2, 4); // fingers peeking out
  px('#f2c8a0', centreX + 11, top + 2, 2, 4);
  px('#3d4c8a', centreX - 13, top + 1, 26, 1);
  px('#3d4c8a', centreX - 10 - squash, top + 9 + squash, 1, 30); // light along the shoulder
  px('#1e2850', centreX - 0.5, top + 12, 1, 18); // the back seam
  px('#1a2244', centreX - 11 - squash, top + 29, 22 + squash * 2, 2); // the waist tie
  px('#3d4c8a', centreX + 4, top + 28, 3, 4);
  if (pressed) {
    // squash lines
    px('#6a7ab8', centreX - 7, top + 18, 4, 1);
    px('#6a7ab8', centreX + 3, top + 22, 4, 1);
  }
  if (who === 'him') drawHisHead(centreX, top, mood);
  else drawHerHead(centreX, top, mood);
}
// The duvet over both of them from the waist down, their feet poking out at the end.
function drawDuvet(): void {
  const top = PILLOW_Y + 46;
  inkedBlocks([['#d8e0f0', 38, top, 84, 146 - top]]);
  px('#eef2fa', 38, top, 84, 3); // the turned-down edge
  px('#b8c4dc', 38, top + 3, 84, 1);
  for (const centreX of [HIM_X, HER_X]) {
    px('#c4cfe4', centreX - 9, top + 10, 18, 1); // the shape of the legs underneath
    px('#c4cfe4', centreX - 0.5, top + 12, 1, 18);
    inkedBlocks([
      ['#f2c8a0', centreX - 8, 145, 6, 3],
      ['#f2c8a0', centreX + 2, 145, 6, 3],
    ]);
  }
}
function drawHisHead(centreX: number, top: number, mood: Mood): void {
  if (loaded(headImg))
    // the relaxed head from the soak strip, a little bigger for the close shot
    ctx.drawImage(headImg, 0, 0, 64, 42, centreX - 12, top - 11, 24, 15.75);
  else {
    inkedBlocks([
      ['#ffd2b0', centreX - 5, top - 4, 10, 9],
      ['#c89a40', centreX - 6, top - 6, 12, 3],
    ]);
    px('#1a1020', centreX - 4, top - 6, 8, 1);
    px('#7a4a20', centreX - 3, top + 2, 6, 1);
    px('#1a1020', centreX - 3, top - 1, 2, 1);
    px('#1a1020', centreX + 1, top - 1, 2, 1);
  }
  if (mood === 'bliss') {
    px('#f49a9a', centreX - 6, top, 2, 1);
    px('#f49a9a', centreX + 3, top, 2, 1);
  }
  inkedBlocks([['#2a3566', centreX - 7, top + 5, 14, 4]]); // the samue's collar
  px('#4a5a98', centreX - 2, top + 5, 4, 2);
}
function drawHerHead(centreX: number, top: number, mood: Mood): void {
  inkedBlocks([
    ['#2a1a22', centreX - 3, top - 9, 6, 4], // the bun
    ['#2a1a22', centreX - 6, top - 5, 12, 6],
    ['#f2c8a0', centreX - 5, top, 10, 5],
  ]);
  px('#4a2a36', centreX - 2, top - 8, 2, 1);
  px('#2a1a22', centreX - 5, top, 2, 2);
  px('#2a1a22', centreX + 3, top, 2, 2);
  if (mood === 'bliss') {
    px('#1a1020', centreX - 3, top + 2, 2, 0.5);
    px('#1a1020', centreX + 1, top + 2, 2, 0.5);
    px('#f49a9a', centreX - 4, top + 3, 1, 1);
    px('#f49a9a', centreX + 3, top + 3, 1, 1);
  } else {
    px('#1a1020', centreX - 3, top + 1.5, 1, 1.5);
    px('#1a1020', centreX + 2, top + 1.5, 1, 1.5);
    px('#b04050', centreX - 0.5, top + 3.5, 1.5, 1); // a little "o"
  }
  inkedBlocks([['#2a3566', centreX - 7, top + 6, 14, 4]]);
  px('#4a5a98', centreX - 2, top + 6, 4, 2);
}
function drawCouple(mood: Mood, himPressed: boolean, herPressed: boolean): void {
  if (ready(coupleImg)) {
    const frame = mood === 'confused' ? 0 : himPressed || herPressed ? 2 : 1;
    ctx.drawImage(coupleImg, frame * 320, 0, 320, 320, 40, 56, 80, 80);
    return;
  }
  drawLyingPerson(HIM_X, 'him', mood, himPressed);
  drawLyingPerson(HER_X, 'her', mood, herPressed);
  drawDuvet();
}
// How much of `text` has been typed `elapsed` seconds after it appeared.
function typed(text: string, elapsed: number, rate = 22): string {
  return text.slice(0, Math.max(0, Math.floor(elapsed * rate)));
}
// A comic speech bubble, centred on centreX with its top at `top`, its tail pointing at (tailX, tailY).
// `since`: seconds since it appeared (it types its lines in); nothing shows before 0.
function speech(
  lines: readonly string[],
  centreX: number,
  top: number,
  tailX: number,
  tailY: number,
  colour: string,
  since: number,
  size = 6,
): void {
  if (since < 0) return;
  const longest = Math.max(...lines.map((line) => line.length));
  const width = longest * size + 6;
  const height = lines.length * (size + 2) + 4;
  const x = clamp(Math.round(centreX - width / 2), 2, WORLD_WIDTH - width - 2);
  const bottom = top + height;
  const baseX = clamp(tailX, x + 5, x + width - 5);
  const below = tailY > bottom;
  const tailPath = (): void => {
    ctx.beginPath();
    ctx.moveTo(baseX - 3, below ? bottom - 1 : top + 1);
    ctx.lineTo(baseX + 3, below ? bottom - 1 : top + 1);
    ctx.lineTo(tailX, tailY);
    ctx.closePath();
  };
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1a1020';
  tailPath();
  ctx.stroke();
  px('#1a1020', x - 1, top - 1, width + 2, height + 2);
  px('#fff6e6', x, top, width, height);
  ctx.fillStyle = '#fff6e6';
  tailPath();
  ctx.fill();
  let typedSoFar = since * 22;
  ctx.font = `${String(size)}px "Press Start 2P",monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = colour;
  for (const [index, line] of lines.entries()) {
    const shown = line.slice(0, Math.max(0, Math.floor(typedSoFar)));
    typedSoFar -= line.length;
    const lineX = x + 3 + ((longest - line.length) * size) / 2;
    ctx.fillText(shown, lineX, top + 3 + index * (size + 2));
  }
}
// A pixel heart, its top-left at (x, y).
function heart(x: number, y: number): void {
  px('#1a1020', x - 1, y - 1, 7, 6);
  px('#ff6a8a', x, y, 2, 2);
  px('#ff6a8a', x + 3, y, 2, 2);
  px('#ff6a8a', x, y + 1, 5, 2);
  px('#ff6a8a', x + 1, y + 3, 3, 1);
  px('#ffc0d0', x, y, 1, 1);
}
// A four-point twinkle at (x, y), `size` 0..1.
function twinkle(x: number, y: number, size: number, colour: string): void {
  const arm = Math.round(size * 3);
  px(colour, x - 0.5, y - arm, 1, arm * 2 + 1);
  px(colour, x - arm, y - 0.5, arm * 2 + 1, 1);
  px('#ffffff', x - 0.5, y - 0.5, 1, 1);
}

/* the shots: `art` is true when MASSAGE_PANELS_IMG has drawn the panel already */
function drawDoorShot(elapsed: number, art: boolean): void {
  const open = ease(elapsed / 0.9 - 0.25);
  const bowing = elapsed > 1.2 && elapsed < 2.6;
  if (!art) {
    px('#e6d6b8', 0, 0, WORLD_WIDTH, 142);
    for (let stripe = 4; stripe < WORLD_WIDTH; stripe += 10) px('#dccaa8', stripe, 0, 2, 142);
    px('#7a5444', 0, 142, WORLD_WIDTH, SCENE_HEIGHT - 142);
    px('#5a3a2c', 0, 142, WORLD_WIDTH, 1);
    // the door frame and the lit corridor behind it
    inkedBlocks([['#5a3a24', 34, 14, 92, 129]]);
    px('#fff0c8', 38, 18, 84, 124);
    px('#e8d8a8', 38, 18, 84, 2);
    px('#c8a070', 38, 116, 84, 26);
    px('#b08858', 38, 116, 84, 1);
    // the room number beside the door
    inkedBlocks([['#c8a050', 134, 56, 20, 10]]);
    flatText('802', 144, 59, '#3a2410', 4);
    if (open > 0.2) {
      const pose: LadyPose = bowing ? 'bow' : 'stand';
      drawLady('a', pose, 62, 139, 3);
      drawLady('b', pose, 98, 139, 3);
    }
    // the door swings open toward us on its left hinge
    const leaf = Math.round(84 * (1 - open));
    if (leaf > 2) {
      inkedBlocks([['#8a5a34', 38, 18, leaf, 124]]);
      if (leaf > 10) {
        px('#7a4a28', 42, 24, leaf - 8, 50);
        px('#7a4a28', 42, 80, leaf - 8, 56);
        px('#f0c050', 38 + leaf - 7, 80, 3, 3); // the handle
      }
    }
  }
  if (elapsed < 1)
    txt(t('KON KON!'), 80 + (Math.floor(elapsed * 8) % 2), art ? 18 : 40, '#e23b4e', 8, 'center');
  if (art) speech([t('MASSAAJI?')], 110, 14, 118, 66, '#3a4ea8', elapsed - 1.4);
  else speech([t('MASSAAJI?')], 80, 44, 80, 70, '#3a4ea8', elapsed - 1.4);
  if (bowing && !reduceMotion) {
    twinkle(44, 84, 0.5 + 0.5 * Math.sin(game.now * 6), '#ffd84a');
    twinkle(118, 90, 0.5 + 0.5 * Math.cos(game.now * 6), '#ffd84a');
  }
}
function drawBedShot(elapsed: number, art: boolean): void {
  const laughing = elapsed > 2.6 && elapsed < 4.2;
  if (!art) {
    drawRoom();
    drawCouple('confused', false, false);
    drawLady('a', 'stand', LADY_A_X, LADY_FEET, 2);
    const jiggle = laughing && !reduceMotion ? Math.floor(game.now * 10) % 2 : 0;
    drawLady('b', laughing ? 'laugh' : 'stand', LADY_B_X, LADY_FEET - jiggle, 2);
  }
  if (art) {
    speech([t('ITAI'), t('DESU KA?')], 126, 12, 124, 62, '#3a4ea8', elapsed - 0.3);
    speech([t('...YES? NO?'), t('ARIGATO?')], 48, 12, 48, 86, '#1b1530', elapsed - 1.5);
    speech([t('HOHOHO')], 130, 136, 132, 108, '#e23b4e', elapsed - 2.7);
    if (elapsed > 3.5) {
      speech(['?!'], 86, 136, 88, 106, '#e23b4e', elapsed - 3.5, 8);
    }
  } else {
    speech([t('ITAI'), t('DESU KA?')], 26, 64, LADY_A_X + 2, 82, '#3a4ea8', elapsed - 0.3);
    speech(
      [t('...YES? NO?'), t('ARIGATO?')],
      54,
      12,
      HIM_X - 2,
      PILLOW_Y - 13,
      '#1b1530',
      elapsed - 1.5,
    );
    speech([t('HOHOHO')], 134, 66, LADY_B_X - 2, 82, '#e23b4e', elapsed - 2.7);
    if (elapsed > 3.5) {
      speech(['?!'], 118, 26, HER_X + 4, PILLOW_Y - 12, '#e23b4e', elapsed - 3.5, 8);
      px('#7fc8ff', HER_X + 8, PILLOW_Y - 8, 2, 3); // a sweat drop
    }
    if (elapsed > 1.5 && (reduceMotion || Math.floor(game.now * 3) % 2))
      txt('?', HIM_X + 11, PILLOW_Y - 14, '#ffd84a', 6, 'center');
    if (elapsed > 3.6 && (reduceMotion || Math.floor(game.now * 3 + 1) % 2))
      txt('?', HER_X - 12, PILLOW_Y - 12, '#ffd84a', 6, 'center');
  }
}
function drawMassageShot(elapsed: number, art: boolean): void {
  const beat = reduceMotion ? 0 : Math.sin(elapsed * 9);
  const handsDown = beat > 0;
  const otherDown = beat < 0;
  if (!art) {
    drawRoom();
    drawCouple('bliss', handsDown, otherDown);
    drawLady('a', 'knead', LADY_A_X, LADY_FEET, 2, handsDown);
    drawLady('b', 'knead', LADY_B_X, LADY_FEET, 2, otherDown);
    if (!ready(ladiesImg)) {
      const pushA = handsDown ? 2 : 0;
      const pushB = otherDown ? 2 : 0;
      ladyArm(LADY_A_X + 9, LADY_FEET - 20, HIM_X - 7, PILLOW_Y + 16 + pushA);
      ladyArm(LADY_A_X + 9, LADY_FEET - 17, HIM_X - 4, PILLOW_Y + 25 + pushA);
      ladyArm(LADY_B_X - 9, LADY_FEET - 20, HER_X + 7, PILLOW_Y + 16 + pushB);
      ladyArm(LADY_B_X - 9, LADY_FEET - 17, HER_X + 4, PILLOW_Y + 25 + pushB);
    }
  }
  // steam off them, they are so relaxed
  for (let wisp = 0; wisp < 10; wisp++) {
    const rise = (game.now * 0.45 + wisp / 10) % 1;
    const wispX =
      (wisp % 2 ? HER_X : HIM_X) + Math.sin(wisp * 1.7) * 9 + Math.sin(game.now * 2 + wisp) * 1.5;
    ctx.globalAlpha = Math.sin(rise * Math.PI) * 0.75;
    px('#ffffff', Math.round(wispX * 2) / 2, Math.round((PILLOW_Y + 26 - rise * 34) * 2) / 2, 1, 2);
  }
  ctx.globalAlpha = 1;
  // relaxation lines beside his head, and twinkles
  const wave = reduceMotion ? 0 : Math.floor(game.now * 4) % 2;
  for (let line = 0; line < 3; line++)
    for (let column = 0; column < 6; column++)
      px('#8fd14f', HIM_X - 24 + column, PILLOW_Y - 10 + line * 4 + ((column + wave) % 2), 1, 1);
  for (let star = 0; star < 4; star++) {
    const phase = (game.now * 1.2 + star * 0.25) % 1;
    twinkle(
      HIM_X - 10 + star * 14,
      PILLOW_Y - 12 - (star % 2) * 6,
      Math.sin(phase * Math.PI),
      '#ffd84a',
    );
  }
  if (elapsed > 1.2)
    heart(HER_X + 8, PILLOW_Y - 16 - (reduceMotion ? 0 : Math.floor(game.now * 2) % 2));
  if (art) {
    speech([t('MOMI'), t('MOMI')], 34, 12, 46, 66, '#3a4ea8', elapsed - 0.3);
    speech([t('AAAAH...')], 56, 136, 68, 108, '#2f7a3a', elapsed - 0.9);
    speech([t('HOHO')], 128, 136, 114, 98, '#e23b4e', elapsed - 2.2);
  } else {
    speech([t('MOMI'), t('MOMI')], 20, 62, LADY_A_X + 2, 82, '#3a4ea8', elapsed - 0.3);
    speech([t('AAAAH...')], 52, 22, HIM_X - 4, PILLOW_Y - 13, '#2f7a3a', elapsed - 0.9);
    speech([t('HOHO')], 140, 68, LADY_B_X - 2, 82, '#e23b4e', elapsed - 2.2);
  }
  // close-up: pure bliss
  if (elapsed > 1.6) {
    inkedBlocks([['#fff6e6', 110, 3, 48, 44]]);
    const blissSheet =
      game.bather === 'her' && ready(portraitHerImg) ? portraitHerImg : portraitImg;
    if (loaded(blissSheet)) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(111, 4, 46, 34);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(blissSheet, 30, 4, 160, 118, 111, 4, 46, 34);
      ctx.imageSmoothingEnabled = false;
      ctx.restore();
    } else {
      px('#ffd2b0', 124, 10, 22, 22);
      px('#c89a40', 122, 7, 26, 6);
      px('#1a1020', 128, 19, 5, 1);
      px('#1a1020', 137, 19, 5, 1);
      px('#7a4a20', 130, 25, 10, 2);
    }
    flatText(t('BLISS'), 134, 40, '#e23b4e', 4);
  }
}
function drawCardShot(elapsed: number, art: boolean, bonus: number): void {
  if (!art) drawMassageShot(1.9, false);
  ctx.fillStyle = art ? 'rgba(13,10,26,.38)' : 'rgba(13,10,26,.72)';
  ctx.fillRect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
  const slide = ease(elapsed / 0.45);
  const top = Math.round(22 + (1 - slide) * 170);
  inkedBlocks([['#fff6e6', 16, top, 128, 128]]);
  px('#ffd84a', 18, top + 2, 124, 1);
  px('#ffd84a', 18, top + 125, 124, 1);
  flatText(t('SECRET:'), 80, top + 9, '#e23b4e', 6);
  flatText(t('TOTALLY'), 80, top + 21, '#1b1530', 8);
  flatText(t('REFRESHED'), 80, top + 33, '#1b1530', 8);
  px('#d8cdb8', 28, top + 47, 104, 1);
  const rows: readonly (readonly [string, string, number])[] = [
    [t('ZEN 100'), '#2f8a4a', 0.5],
    [t('PRUNE 0'), '#8a40b0', 0.8],
    [t('HEAT 50'), '#d06020', 1.1],
  ];
  for (const [index, [label, colour, at]] of rows.entries())
    if (elapsed > at) flatText(label, 80, top + 54 + index * 12, colour, 6);
  if (elapsed > 1.4) {
    flatText('+' + String(bonus), 80, top + 94, '#b07800', 8);
    flatText(t('POINTS'), 80, top + 106, '#b07800', 4);
  }
  if (!reduceMotion)
    for (let star = 0; star < 4; star++)
      twinkle(
        star % 2 ? 136 : 24,
        top + (star < 2 ? 10 : 118),
        Math.abs(Math.sin(game.now * 3 + star)),
        '#ffd84a',
      );
}
export function drawMassage(playing: Massage): void {
  const panel = massagePanel(playing.panel);
  const elapsed = playing.elapsed;
  ctx.save();
  px('#000', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  // the shot, between the bars
  ctx.save();
  ctx.translate(0, SHOT_TOP);
  ctx.beginPath();
  ctx.rect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
  ctx.clip();
  const panels = massagePanelsImg; // a local name, so the check below narrows it
  const art = ready(panels);
  if (art) {
    // Fit the full landscape Flow panel cleanly centered inside the letterbox frame
    const panelH =
      panels.naturalHeight > 0
        ? Math.round((WORLD_WIDTH * panels.naturalHeight) / (panels.naturalWidth / 4))
        : SCENE_HEIGHT;
    const drawY = Math.round((SCENE_HEIGHT - panelH) / 2);
    ctx.drawImage(
      panels,
      playing.panel * SCENE_PX_WIDTH,
      0,
      SCENE_PX_WIDTH,
      panels.naturalHeight,
      0,
      drawY,
      WORLD_WIDTH,
      panelH,
    );
  }
  if (panel.shot === 'door') drawDoorShot(elapsed, art);
  else if (panel.shot === 'bed') drawBedShot(elapsed, art);
  else if (panel.shot === 'massage') drawMassageShot(elapsed, art);
  else drawCardShot(elapsed, art, playing.bonus);
  ctx.restore();
  // every shot opens from black; the letterbox bars slide in
  if (elapsed < 0.25) {
    ctx.fillStyle = `rgba(0,0,0,${(1 - elapsed / 0.25).toFixed(2)})`;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }
  const bars = Math.min(1, playing.total / 0.3) * MASSAGE_BAR;
  px('#000', 0, 0, WORLD_WIDTH, bars);
  px('#000', 0, WORLD_HEIGHT - bars, WORLD_WIDTH, bars);
  // the caption in the bottom bar, then the panel dots, TAP and SKIP
  txt(
    typed(panel.caption, elapsed - 0.2),
    80,
    WORLD_HEIGHT - 23,
    panel.shot === 'card' ? '#ffd84a' : '#fff6e6',
    6,
    'center',
  );
  for (let dot = 0; dot < MASSAGE_PANELS.length; dot++)
    px(dot === playing.panel ? '#ffd84a' : '#4a4266', 4 + dot * 6, MASSAGE_SKIP.y + 3, 4, 4);
  txt(t('TAP: NEXT'), 30, MASSAGE_SKIP.y + 3, 'rgba(255,246,230,.6)', 4);
  const skip = MASSAGE_SKIP;
  px('#fff6e6', skip.x - 1, skip.y - 1, skip.width + 2, skip.height + 2);
  px('#2a2244', skip.x, skip.y, skip.width, skip.height);
  flatText(t('SKIP >>'), skip.x + skip.width / 2, skip.y + 3, '#fff6e6', 4);
  ctx.restore();
}
