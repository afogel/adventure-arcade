// Sumimasprint: drawing a frame. Reads `game`, never changes the rules.
import { clamp, orDefault } from '../engine/draw';
import {
  STAMINA,
  STOP_TO_BUY,
  STRIP_HEIGHT,
  SCALE,
  TAXI_HEIGHT,
  TAXI_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config';
import { drawScene } from './cutscene';
import { t } from './i18n';
import { ctx, paintRect, paintText } from './screen';
import {
  HER_FRAME,
  HER_HEIGHT,
  HER_WIDTH,
  PED_FRAMES,
  PED_HEIGHT,
  PED_WIDTH,
  crowdImg,
  drawFrame,
  drawSprite,
  ready,
  runnerImg,
  taxiImg,
  tileImgs,
} from './sprites';
import { blink, camera, game, lightOf, multiplier, nextCrossing, screenY } from './state';
import type { Chabad, Light, Pedestrian, Prop } from './state';

function drawStreet(): void {
  const tiles = tileImgs[game.level.tiles];
  if (tiles === undefined || !ready(tiles)) {
    paintRect('#55525e', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    return;
  }
  const cameraAlong = camera();
  const firstStrip = Math.max(0, Math.floor(cameraAlong / STRIP_HEIGHT));
  const lastStrip = Math.min(
    game.street.kinds.length - 1,
    Math.floor((cameraAlong + WORLD_HEIGHT) / STRIP_HEIGHT),
  );
  for (let stripIndex = firstStrip; stripIndex <= lastStrip; stripIndex++) {
    const y = Math.round(screenY((stripIndex + 1) * STRIP_HEIGHT) * SCALE) / SCALE;
    const kind = game.street.kinds[stripIndex];
    if (kind === undefined) continue;
    // a hair of overlap hides the seam between strips
    ctx.drawImage(
      tiles,
      0,
      kind * STRIP_HEIGHT * SCALE,
      WORLD_WIDTH * SCALE,
      STRIP_HEIGHT * SCALE,
      0,
      y,
      WORLD_WIDTH,
      STRIP_HEIGHT + 0.25,
    );
  }
}

/** A walk signal on a pole beside the kerb at street position `along`, facing her. */
function drawSignal(along: number, light: Light): void {
  const y = screenY(along);
  if (y < -10 || y > WORLD_HEIGHT + 40) return;
  // flashing green alternates between the plain green figure and the one with the flash rays
  let name = light.state === 'red' ? 'signal_red' : 'signal_green';
  if (light.state === 'flash' && blink(4)) name = 'signal_flash';
  drawSprite(name, 144, y, false);
}

/** Something drawn in depth order with the people: who or what it is, and its feet's screen y. */
type Drawable =
  | { y: number; what: 'ped'; ped: Pedestrian }
  | { y: number; what: 'her' }
  | { y: number; what: 'prop'; prop: Prop }
  | { y: number; what: 'rabbi'; chabad: Chabad };

/** Every pedestrian and her, nearest last, so feet further down the screen draw on top. */
function drawPeople(): void {
  const list: Drawable[] = game.peds.map(function (ped): Drawable {
    return { y: screenY(ped.along), what: 'ped', ped };
  });
  list.push({ y: screenY(game.along), what: 'her' });
  for (const prop of game.props) list.push({ y: screenY(prop.along), what: 'prop', prop });
  if (game.chabad)
    list.push({ y: screenY(game.chabad.rabbi.along), what: 'rabbi', chabad: game.chabad });
  list.sort(function (left, right) {
    return left.y - right.y;
  });
  for (const entry of list) {
    if (entry.y < -10 || entry.y > WORLD_HEIGHT + 30) continue;
    switch (entry.what) {
      case 'her':
        drawHer(entry.y);
        break;
      case 'prop':
        drawProp(entry.prop, entry.y);
        break;
      case 'rabbi':
        drawRabbi(entry.chabad, entry.y);
        break;
      case 'ped':
        drawPed(entry.ped, entry.y);
        break;
    }
  }
}

function drawProp(prop: Prop, y: number): void {
  drawSprite(prop.type, prop.x, y + 1, prop.flip === true);
  const hold = prop.hold ?? 0;
  if (prop.type === 'vending' && hold > 0) {
    // the progress bar while she buys a drink
    const share = hold / STOP_TO_BUY;
    paintRect('rgba(13,10,26,.7)', prop.x - 8, y - 34, 16, 3);
    paintRect('#5aff8a', prop.x - 7, y - 33, 14 * share, 1);
  }
}

function drawRabbi(chabad: Chabad, y: number): void {
  // waving her over, then asking; shrugging or cheering once she's met him
  let name = Math.floor(game.time * 1.5) % 2 !== 0 ? 'rabbi_wave' : 'rabbi_ask';
  if (chabad.met === 'lit') name = 'rabbi_cheer';
  else if (chabad.met === 'passed') name = 'rabbi_sad';
  drawSprite(name, chabad.rabbi.x, y + 1, false);
  if (chabad.met === null && blink(2))
    paintText('?', chabad.rabbi.x + 7, y - 27, '#ffd84a', 6, 'center');
}

/** Up half a pixel at the middle of each step, `steps` counting steps: the bounce of a walk. */
function stepBob(steps: number): number {
  return Math.sin((steps % 1) * Math.PI) * 0.5;
}

function drawPed(ped: Pedestrian, y: number): void {
  const moving = ped.speed !== 0 && !ped.held;
  const pace = Math.abs(ped.speed) < 10 ? 3 : Math.abs(ped.speed) > 30 ? 8 : 5;
  const step = Math.floor(game.time * pace + ped.phase) % 2;
  let frame = ped.speed < 0 ? 2 + step : step;
  if (!moving) frame = 4; // standing: waiting at a light, or lost
  if (ped.bumped > 0) frame = 5;
  // a two-frame walk reads as a walk with a little bounce on each step
  const bob = moving && ped.bumped <= 0 ? stepBob(game.time * pace + ped.phase) : 0;
  drawFrame(
    crowdImg,
    ped.kind * PED_FRAMES + frame,
    PED_WIDTH,
    PED_HEIGHT,
    ped.x,
    y + 1 - bob,
    false,
  );
  if (ped.lost) {
    // a lost tourist's question, in a little bubble
    paintRect('#fff6e6', ped.x + 3, y - PED_HEIGHT - 6, 7, 7);
    paintText('?', ped.x + 6.5, y - PED_HEIGHT - 5, '#1b1530', 5, 'center');
  }
}

function drawHer(y: number): void {
  let x = game.x;
  if (game.stunned > 0) x += Math.sin(game.time * 60) * 1.2;
  let frame = HER_FRAME.stand;
  if (game.bowPose > 0) frame = HER_FRAME.bow;
  else if (game.stunned > 0) frame = HER_FRAME.stumble;
  else if (game.screen === 'over') frame = HER_FRAME.stand;
  else if (game.waiting) frame = HER_FRAME.tap + (Math.floor(game.time * 3) % 2);
  else if (game.dashing)
    frame = Math.floor(game.time * 10) % 2 !== 0 ? HER_FRAME.dash : HER_FRAME.run + 1;
  // (the sheet's third and fourth running frames turn her side on, so the run is the first two)
  else if (game.screen === 'play') frame = HER_FRAME.run + (Math.floor(game.time * 8) % 2);
  let bob = 0;
  if (frame === HER_FRAME.run || frame === HER_FRAME.run + 1) bob = stepBob(game.time * 8);
  if (game.glow > 0) {
    // a warm glow round her while lit candles double her points
    ctx.fillStyle = `rgba(255,200,80,${String(0.18 + 0.08 * Math.sin(game.time * 6))})`;
    ctx.beginPath();
    ctx.ellipse(x, y - 12, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawFrame(runnerImg(), frame, HER_WIDTH, HER_HEIGHT, x, y + 1 - bob, false);
  if (game.drafting) paintText(t('DRAFT'), x, y - HER_HEIGHT - 2, '#4aa3ff', 5, 'center');
  if (game.card) drawSprite('card', x + 9, y - HER_HEIGHT + 6, false);
  if (game.bowWindow > 0 && blink(6))
    paintText(t('BOW!'), x, y - HER_HEIGHT - 9, '#ffd84a', 6, 'center');
}

function drawCars(): void {
  for (const car of game.cars) {
    const y = screenY(car.along);
    if (y < -10 || y > WORLD_HEIGHT + 20) continue;
    drawFrame(
      taxiImg,
      car.kind,
      TAXI_WIDTH,
      TAXI_HEIGHT,
      car.x,
      y + TAXI_HEIGHT / 2,
      car.speed < 0,
    );
  }
}

function drawItems(): void {
  for (const item of game.items) {
    const y = screenY(item.along);
    if (y < -6 || y > WORLD_HEIGHT + 14) continue;
    // (the icons have their own shadows)
    const bob = Math.sin(game.time * 4 + item.along) * 0.7;
    drawSprite(item.type, item.x, y + bob, false);
  }
}

function drawPopups(): void {
  for (const popup of game.popups)
    paintText(popup.text, popup.x, popup.y, popup.color, orDefault(popup.size, 6), 'center');
  for (const particle of game.particles)
    paintRect(particle.color, particle.x, particle.y, 1.5, 1.5);
}

function drawHud(): void {
  // the train clock
  const seconds = Math.max(0, Math.ceil(game.timeLeft));
  const clockText = `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
  const low = seconds <= 10;
  // (under the score, which the page draws in the top left corner)
  paintRect('rgba(13,10,26,.7)', 2, 15, 60, 10);
  paintText(
    t('TRAIN {clock}', { clock: clockText }),
    4,
    17,
    low && blink(4) ? '#ff4a4a' : '#fff6e6',
    6,
  );
  // the combo multiplier
  const mult = multiplier();
  if (mult > 1) drawSprite(`x${String(mult)}`, 10, 41, false);
  if (game.combo > 0)
    paintText(
      t('COMBO {n}', { n: game.combo }),
      mult > 1 ? 18 : 4,
      30,
      mult >= 3 ? '#ffd84a' : '#8fd14f',
      5,
    );
  if (game.glow > 0)
    paintText(
      t('GLOW x2 {n}', { n: Math.ceil(game.glow) }),
      4,
      mult > 1 ? 45 : 38,
      blink(3) ? '#ffd84a' : '#ffb84a',
      5,
    );
  if (game.freeDash > 0) paintText(t('FREE DASH!'), 4, WORLD_HEIGHT - 18, '#5aff8a', 5);
  // dash stamina
  paintRect('rgba(13,10,26,.7)', 3, WORLD_HEIGHT - 8, 34, 5);
  const full = game.freeDash > 0 ? 1 : game.stamina / STAMINA;
  paintRect(
    game.freeDash > 0 ? '#5aff8a' : game.dashing ? '#ffd84a' : '#4aa3ff',
    4,
    WORLD_HEIGHT - 7,
    32 * full,
    3,
  );
  paintText(t('DASH'), 40, WORLD_HEIGHT - 9, '#fff6e6', 5);
  // how far to the station
  const share = clamp(game.along / game.street.finish, 0, 1);
  paintRect('rgba(13,10,26,.7)', WORLD_WIDTH - 6, 30, 4, 150);
  paintRect('#ff7a8a', WORLD_WIDTH - 5, 31 + 148 * (1 - share), 2, 148 * share);
  paintRect('#ffd84a', WORLD_WIDTH - 7, 27, 6, 3);
  // the next light, while she's waiting at it
  const crossing = nextCrossing();
  if (crossing !== undefined && game.waiting) {
    const light = lightOf(crossing);
    paintText(t('WAIT {n}', { n: Math.ceil(light.left) }), 80, 34, '#ff4a4a', 6, 'center');
    paintText('or DASH', 80, 43, '#ffd84a', 5, 'center');
  }
}

export function draw(): void {
  ctx.save();
  if (game.shake > 0)
    ctx.translate(Math.round((Math.random() - 0.5) * 3), Math.round((Math.random() - 0.5) * 3));
  drawStreet();
  for (const crossing of game.street.crossings) {
    const light = lightOf(crossing);
    drawSignal(crossing.from - 2, light);
    drawSignal(crossing.to + 6, light);
  }
  drawItems();
  drawPeople();
  drawCars();
  if (game.level.rain) drawRain();
  drawPopups();
  ctx.restore();
  if (game.screen === 'play') drawHud();
  if (game.scene) drawScene();
}

/** Shinjuku's rain: thin streaks slanting across, the same few dozen falling on a loop. */
function drawRain(): void {
  ctx.fillStyle = 'rgba(180,200,255,.35)';
  for (let streak = 0; streak < 46; streak++) {
    const x = ((streak * 37 + game.time * 40) % (WORLD_WIDTH + 20)) - 10;
    const y = ((streak * 53 + game.time * 260) % (WORLD_HEIGHT + 20)) - 10;
    ctx.fillRect(x, y, 0.5, 5);
  }
}
