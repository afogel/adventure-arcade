// Shibuya Scramble: drawing the backdrop: the skyline and its big screen, the bridge and its
// train, the crossing. (The shot requests ask it where the train and the ads are.)
import { itemAt } from '../engine/dom';
import { SCALE, W } from './config';
import { FONT, blink, blinkOn, ctx, paint } from './screen';
import { HEART, NIGIRI, adsImg, dogImg, ready } from './sprites';
import { game } from './state';

const ROUND_TOWER = ['#6a6a84', '#9a9ab4', '#d0d0e2', '#f0f0fa', '#d0d0e2', '#9a9ab4', '#6a6a84'];
const COLOUR_BARS = ['#ffd84a', '#4aa3ff', '#8fd14f', '#ff8fae', '#e23b4e', '#fff6e6'];
// the neon signs' glow on the asphalt: [x, colour]
const NEON_GLOW: readonly (readonly [number, string])[] = [
  [21, 'rgba(255,74,122,.07)'],
  [78, 'rgba(58,255,122,.05)'],
  [104, 'rgba(74,163,255,.07)'],
  [40, 'rgba(255,216,74,.05)'],
];
const ZEBRA = '#cfcfe0',
  ZEBRA_DARK = '#9494ac',
  ZEBRA_LIGHT = '#eeeef8';

/** A tower block from y down to the bridge, with a scatter of lit windows. */
function tower(x: number, y: number, width: number, colour: string): void {
  paint(colour, x, y, width, 88 - y);
  for (let windowY = y + 4; windowY < 82; windowY += 6)
    for (let windowX = x + 3; windowX < x + width - 3; windowX += 5)
      paint(
        (windowX * 7 + windowY * 13) % 5 < 2
          ? '#ffd84a'
          : (windowX * 3 + windowY * 5) % 7 < 2
            ? '#8fd8ff'
            : '#3a3160',
        windowX,
        windowY,
        2,
        3,
      );
}

/** A vertical neon sign with `marks` glyph-ish marks; it flickers white now and then. */
function neon(x: number, y: number, height: number, colour: string, marks: number): void {
  paint(Math.floor(game.time * 3 + x) % 7 !== 0 ? colour : '#fff6e6', x, y, 7, height);
  for (let mark = 0; mark < marks; mark++) {
    paint('#1b1530', x + 2, y + 3 + mark * 7, 3, 2);
    paint('#1b1530', x + 2 + (mark % 2) * 2, y + 5 + mark * 7, 2, 2);
  }
}

/** A pedestrian light; green blinks in the last three seconds of a round. */
function signal(x: number, green: boolean): void {
  paint('#55556a', x + 4, 72, 2, 18);
  paint('#0d0a1a', x, 60, 10, 13);
  paint(green ? '#3a2030' : '#ff4a5e', x + 3, 62, 4, 4);
  paint(
    green && (game.timeLeft > 3 || game.screen !== 'play' || blinkOn(6)) ? '#3aff7a' : '#1e3a2a',
    x + 3,
    67,
    4,
    4,
  );
}

/** One zebra stripe, with a lit top edge, a shaded bottom edge and a scuff. */
function zebraBar(x: number, y: number, width: number, height: number): void {
  paint(ZEBRA, x, y, width, height);
  paint(ZEBRA_LIGHT, x, y, width, 0.25);
  paint(ZEBRA_DARK, x, y + height - 0.5, width, 0.5);
  paint(
    ZEBRA_DARK,
    x + ((x * 3 + y) % Math.max(2, width - 2)),
    y + ((x + y * 2) % Math.max(2, height - 1)),
    Math.min(2, width / 3),
    0.25,
  );
}

/** The big screen's ads, 2.5 s each. The heart comes round a third of the time. */
export const AD = { SUSHI: 0, HEART: 1, BARS: 2, MASCOT: 3, RAMEN: 4, IDOL: 5, DRINK: 6 };
const AD_CYCLE = [
  AD.SUSHI,
  AD.HEART,
  AD.MASCOT,
  AD.RAMEN,
  AD.HEART,
  AD.IDOL,
  AD.DRINK,
  AD.HEART,
  AD.BARS,
];

/** Which ad (one of AD) the big screen shows at `time`. */
export function bigScreenAdAt(time: number): number {
  return itemAt(AD_CYCLE, Math.floor(time / 2.5) % AD_CYCLE.length);
}

/** Which ad the big screen shows now. */
export function bigScreenAd(): number {
  return bigScreenAdAt(game.time);
}

/** The skyline: stars, towers, the round tower, the big screen and the ticker. */
export function drawSkyline(): void {
  paint('#0d0a1a', 0, 0, W, 90);
  for (let star = 0; star < 9; star++)
    paint('#5a5a8a', (star * 47 + 13) % W, ((star * 29) % 24) + 2);
  tower(0, 36, 30, '#231b3e');
  tower(30, 26, 44, '#2c2350');
  tower(74, 40, 40, '#1f1836');
  tower(114, 28, 46, '#2a2148');
  // the round tower on the corner, with its red "109" band
  for (const [column, colour] of ROUND_TOWER.entries()) paint(colour, 127 + column * 3, 12, 3, 18);
  paint('#e23b4e', 127, 14, 21, 5);
  paint('#fff6e6', 131, 15, 1, 3);
  paint('#fff6e6', 134, 15, 3, 1);
  paint('#fff6e6', 134, 17, 3, 1);
  paint('#fff6e6', 134, 15, 1, 3);
  paint('#fff6e6', 136, 15, 1, 3);
  paint('#fff6e6', 139, 15, 3, 1);
  paint('#fff6e6', 139, 16, 1, 1);
  paint('#fff6e6', 141, 16, 1, 2);
  paint('#fff6e6', 139, 17, 3, 1);
  paint('#4a4560', 136, 9, 2, 3);
  // the big screen cycles every 2.5 s through its ads (see AD_CYCLE)
  paint('#0d0a1a', 33, 30, 38, 26);
  const ad = bigScreenAd();
  if (game.replay > 0 && game.replayImage) {
    // Easter egg: a great photo goes up on the big screen, live
    ctx.drawImage(game.replayImage, 0, 24, 160, 107, 34, 31, 36, 24);
    if (blinkOn(2)) paint('#e23b4e', 36, 33, 2, 2);
  } else if (ad >= AD.MASCOT) {
    if (ready(adsImg))
      ctx.drawImage(
        adsImg,
        (ad - AD.MASCOT) * 36 * SCALE,
        0,
        36 * SCALE,
        24 * SCALE,
        34,
        31,
        36,
        24,
      );
  } else if (ad === AD.SUSHI) {
    paint('#e23b4e', 34, 31, 36, 24);
    ctx.drawImage(NIGIRI, 36, 33 + blink(3), 32, 20);
  } else if (ad === AD.HEART) {
    paint('#1b1530', 34, 31, 36, 24);
    const size = blinkOn(4) ? 2 : 1;
    ctx.drawImage(HEART, 52 - 4.5 * size, 43 - 4 * size, 9 * size, 8 * size);
  } else
    for (let bar = 0; bar < 6; bar++)
      paint(itemAt(COLOUR_BARS, (bar + Math.floor(game.time * 4)) % 6), 34 + bar * 6, 31, 6, 24);
  // a ticker on the right-hand tower
  paint('#0d0a1a', 117, 33, 40, 12);
  ctx.save();
  ctx.beginPath();
  ctx.rect(118, 34, 38, 10);
  ctx.clip();
  ctx.font = FONT;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fd14f';
  ctx.fillText('WELCOME TO TOKYO', 156 - (Math.floor(game.time * 26) % 190), 43);
  ctx.restore();
}

/** The left end of the train (five 50px cars) at `time`: some of it shows between -250 and W. */
function trainPosAt(time: number): number {
  return Math.floor((time * 70) % 900) - 260;
}

function trainPos(): number {
  return trainPosAt(game.time);
}

/** True while some of the train is on the bridge at `time`. */
export function trainInViewAt(time: number): boolean {
  const trainX = trainPosAt(time);
  return trainX > -250 && trainX < W;
}

/** True while some of the train is on the bridge. */
export function trainInView(): boolean {
  return trainInViewAt(game.time);
}

/** The railway bridge, and the green-striped train that rumbles over it every ~13 s. */
export function drawBridge(): void {
  paint('#3a3550', 0, 66, W, 2);
  paint('#55556a', 0, 74, W, 3);
  for (let x = 3; x < W; x += 14) paint('#3a3550', x, 68, 2, 6);
  const trainX = trainPos();
  if (trainX < W) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 67, W, 7);
    ctx.clip();
    for (let car = 0; car < 5; car++) {
      const x = trainX + car * 50;
      paint('#c8ccd8', x, 67, 48, 7);
      paint('#3fa34d', x, 71, 48, 1.5);
      paint('#e8ecf4', x, 67, 48, 0.5);
      for (let window = 0; window < 5; window++) paint('#9fd8ff', x + 3 + window * 9, 68, 6, 2.5);
      paint('#55556a', x + 48, 69, 2, 4);
    }
    ctx.restore();
  }
}

/** Neon signs, the station sign, the kerb and the two pedestrian lights. */
export function drawStreetFront(): void {
  const green = game.screen !== 'play' || game.phase === 'cross' || game.phase === 'aim';
  neon(21, 42, 31, '#ff4a7a', 4);
  neon(78, 46, 24, '#3aff7a', 3);
  neon(104, 44, 31, '#4aa3ff', 4);
  neon(148, 50, 24, '#ffd84a', 3);
  paint('#ffd84a', 84, 32, 24, 8);
  paint('#e23b4e', 86, 34, 20, 4);
  paint('#1e5a30', 51, 77, 58, 11);
  paint('#2f8f4a', 52, 78, 56, 9);
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e6';
  ctx.fillText('SHIBUYA', 80, 87);
  paint('#4a4560', 0, 88, W, 4);
  paint('#8a8aa0', 0, 91, W, 1);
  signal(8, green);
  signal(142, green);
}

/** The scramble itself: asphalt, zebra on all four sides and the famous diagonal. */
export function drawCrossing(): void {
  paint('#262633', 0, 92, W, 116);
  for (const [glowX, glowColour] of NEON_GLOW) paint(glowColour, glowX, 92, 10, 116);
  // worn asphalt: fine speckles at the canvas's real resolution
  for (let speck = 0; speck < 170; speck++)
    paint(
      speck % 3 !== 0 ? '#2e2e3d' : '#1e1e29',
      ((speck * 37) % W) + (speck % 4) * 0.25,
      92 + ((speck * 53) % 116) + (speck % 2) * 0.5,
      0.5,
      0.25,
    );
  for (let x = 22; x < 138; x += 8) {
    zebraBar(x, 94, 5, 13);
    zebraBar(x, 193, 5, 13);
  }
  for (let y = 110; y < 190; y += 7) {
    zebraBar(2, y, 15, 4);
    zebraBar(143, y, 15, 4);
  }
  for (let stripe = 0; stripe < 19; stripe++)
    zebraBar(Math.round(28 + stripe * 5.6) - 9, 186 - stripe * 4, 18, 2.5);
  // stop lines where the traffic waits
  paint(ZEBRA, 19, 108, 1.5, 83);
  paint(ZEBRA, 139.5, 108, 1.5, 83);
}

/** The near pavement, with its tactile paving, and the faithful dog by the station. */
export function drawPavement(): void {
  paint('#4a4560', 0, 208, W, 32);
  paint('#8a8aa0', 0, 208, W, 1);
  paint('#b4b4c8', 0, 208, W, 0.25);
  paint('#2c2940', 0, 209, W, 0.5);
  paint('#c79a20', 0, 212, W, 2);
  paint('#e8c040', 0, 212, W, 0.5);
  for (let x = 1; x < W; x += 3) paint('#a07a10', x, 213, 1, 0.5); // tactile paving studs
  for (let x = 4; x < W; x += 12) paint('#3a3550', x, 216, 1, 24);
  paint('#3a3550', 0, 226, W, 1);
  // the dog's plinth...
  paint('#2c2940', 2, 238, 16, 2);
  paint('#8a8aa0', 4, 229, 12, 10);
  paint('#b4b4c8', 4, 229, 12, 1);
  paint('#6a6a84', 4, 238, 12, 1);
  paint('#55556a', 6, 232, 8, 1);
  paint('#55556a', 6, 234, 6, 1);
  // ...and the dog, waiting as ever: now and then he tilts his head, and a perfect shot gets
  // his tail going
  const dogFrame =
    game.hachiko > 0
      ? 2 + blink(8)
      : game.time % 7 > 6.2
        ? 4 + blink(3)
        : game.time % 4 > 3.8
          ? 1
          : 0;
  if (ready(dogImg))
    ctx.drawImage(dogImg, dogFrame * 16 * SCALE, 0, 16 * SCALE, 17 * SCALE, 2, 213, 16, 17);
}
