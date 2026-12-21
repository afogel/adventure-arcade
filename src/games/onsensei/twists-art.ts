/** Draws the twists: monkeys, attendant, bucket, towels, milk crate, sakura branch, yuzu, egg basket, and capybara. */
import { clamp } from '../engine/draw';
import { t } from './i18n';
import {
  BUCKET,
  TOWEL_SHELF,
  MILK_CRATE,
  EGG_SPOT,
  EGG_COOK_TIME,
  WORLD_WIDTH,
  MONKEY_SPOT,
  SCENE_HEIGHT,
  PLACES,
  WAYPOINT,
} from './data';
import {
  reduceMotion,
  px,
  ctx,
  loaded,
  ready,
  propImg,
  monkeyImg,
  attendantImg,
  sakuraBranchImg,
  extrasImg,
  txt,
} from './page';
import { game } from './state';
import type { Guest, Tray, Monkey, Attendant, Capybara } from './state';
import { hint, nextAction } from './status';
import { SPRITES } from './sprites';
import { ripple, drawSprite, shadow, smallFont, fillEllipse } from './paint';

// What draw() sorts back to front by y, where it meets the ground or water.
export type Entity =
  | { y: number; kind: 'guest'; guest: Guest }
  | { y: number; kind: 'walker' }
  | { y: number; kind: 'tray'; tray: Tray }
  | { y: number; kind: 'head' }
  | { y: number; kind: 'drawn'; draw: () => void };

function drawMonkey(shown: Monkey): void {
  if (shown.mode === 'sit') {
    const bob = reduceMotion ? 0 : Math.round(Math.sin(game.now * 2) * 0.5 * 2) / 2;
    if (shown.friendly) {
      // Soft pink/gold cozy aura under Zen Macaque
      ctx.globalAlpha = reduceMotion ? 0.25 : 0.2 + 0.1 * Math.sin(game.now * 3);
      fillEllipse('#ffb7c9', shown.x, shown.y, 10, 4);
      ctx.globalAlpha = 1;
    }
    ripple(shown.x, shown.y, 7, false);
    if (ready(monkeyImg)) {
      ctx.drawImage(monkeyImg, 2 * 56, 0, 56, 56, shown.x - 7, shown.y - 12 + bob, 14, 14);
    } else {
      drawSprite(SPRITES.monkeySit, shown.x, shown.y + bob);
    }
    ripple(shown.x, shown.y, 7, true);
    return;
  }
  const stepFrame = Math.floor(shown.age * 8) % 2;
  const flip = shown.dirX > 0;
  shadow(shown.x, shown.y, 6, 1.5);
  const hop = reduceMotion ? 0 : stepFrame * 0.5;
  if (ready(monkeyImg)) {
    const frame = shown.holdingTowel ? 3 : stepFrame;
    const drawFlip = shown.holdingTowel ? !flip : flip;
    if (drawFlip) {
      ctx.save();
      ctx.translate(shown.x, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(monkeyImg, frame * 56, 0, 56, 56, -7, shown.y - 14 - hop, 14, 14);
      ctx.restore();
    } else {
      ctx.drawImage(monkeyImg, frame * 56, 0, 56, 56, shown.x - 7, shown.y - 14 - hop, 14, 14);
    }
    return;
  }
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
  if (ready(attendantImg)) {
    const frame = shown.madTime > 0 ? 2 : shown.bowTime > 0 ? 1 : 0;
    ctx.drawImage(attendantImg, frame * 56, 0, 56, 88, shown.x - 7, shown.y - 22 + bowDip, 14, 22);
  } else {
    drawSprite(
      shown.bowTime > 0 ? SPRITES.attendantHappy : SPRITES.attendant,
      shown.x,
      shown.y + bowDip,
    );
  }
  ctx.globalAlpha = 1;
}

function drawBucket(): void {
  if (game.rinseTime > 0) return; // using it
  if (loaded(propImg))
    ctx.drawImage(propImg, 0, 0, 64, 48, BUCKET[0] - 7, BUCKET[1] - 10, 14, 10.5);
  else drawSprite(SPRITES.bucket, BUCKET[0], BUCKET[1]);
}

function drawTowels(): void {
  for (let index = 0; index < game.towels; index++)
    drawSprite(SPRITES.towel, TOWEL_SHELF[0], TOWEL_SHELF[1] - index * 3);
}

function drawMilk(): void {
  if (ready(extrasImg)) {
    ctx.drawImage(extrasImg, 5 * 64, 0, 64, 64, MILK_CRATE[0] - 8, MILK_CRATE[1] - 13, 16, 16);
    if (!game.milk) {
      // subtle dim when no fresh cold milk is waiting
      ctx.globalAlpha = 0.4;
      px('#171030', MILK_CRATE[0] - 7, MILK_CRATE[1] - 11, 14, 12);
      ctx.globalAlpha = 1;
    } else if (game.milk.timeLeft < 3 && !reduceMotion && Math.floor(game.now * 6) % 2 === 1) {
      ctx.globalAlpha = 0.45;
      fillEllipse('#fff6e6', MILK_CRATE[0], MILK_CRATE[1] - 6, 8, 6);
      ctx.globalAlpha = 1;
    }
    return;
  }
  drawSprite(SPRITES.crate, MILK_CRATE[0], MILK_CRATE[1]);
  if (game.milk) {
    const hidden = game.milk.timeLeft < 3 && !reduceMotion && Math.floor(game.now * 6) % 2 === 1;
    if (!hidden) drawSprite(SPRITES.milk, MILK_CRATE[0], MILK_CRATE[1] - 4);
  }
}

function drawYuzu(): void {
  if (!game.yuzu) return;
  const bob = reduceMotion ? 0 : Math.sin(game.now * 2.5) * 0.8;
  const cx = PLACES.warm.waterX - 8;
  const cy = PLACES.warm.waterY + 12 + bob;
  const fade = game.yuzu.timeLeft < 2.5 ? Math.max(0.2, game.yuzu.timeLeft / 2.5) : 1;
  ctx.globalAlpha = fade;
  if (ready(extrasImg)) {
    ctx.drawImage(extrasImg, 1 * 64, 0, 64, 64, cx - 7, cy - 7, 14, 14);
  } else {
    fillEllipse('#ffd84a', cx - 3, cy, 2.5, 2.2);
    fillEllipse('#ffd84a', cx + 2, cy + 1, 2.2, 2);
    px('#4f9a3a', cx - 3, cy - 3, 2, 1);
  }
  ctx.globalAlpha = 1;
}

function drawEggBasket(): void {
  const egg = game.egg;
  if (!egg) return;
  const x = EGG_SPOT[0];
  const y = EGG_SPOT[1];
  const sink = egg.state === 'cooking' ? 2.5 : 0;
  if (egg.state === 'ready' && !reduceMotion) {
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(game.now * 6);
    fillEllipse('#ffd84a', x, y - 5, 8, 7);
    ctx.globalAlpha = 1;
  }
  const frame = egg.state === 'ready' ? 3 : egg.state === 'overcooked' ? 4 : 2;
  if (ready(extrasImg)) {
    ctx.drawImage(extrasImg, frame * 64, 0, 64, 64, x - 7, y - 12 + sink, 14, 14);
  } else {
    px('#8a5a2e', x - 5, y - 5 + sink, 10, 5);
    px(
      egg.state === 'ready' ? '#ffd84a' : egg.state === 'overcooked' ? '#7a7078' : '#fff6e6',
      x - 3,
      y - 7 + sink,
      6,
      3,
    );
  }
  if (egg.state === 'cooking') {
    const share = Math.min(1, egg.timer / EGG_COOK_TIME);
    px('#1a1020', x - 6, y + 2, 12, 2);
    px('#ffd84a', x - 5.5, y + 2.5, Math.round(11 * share), 1);
  }
}

function drawCapybara(capy: Capybara): void {
  const spot = PLACES[capy.pool];
  const x = spot.x - (capy.pool === 'hot' ? 11 : -15);
  const y = spot.y + (capy.pool === 'hot' ? 6 : -10);
  const bob = reduceMotion ? 0 : Math.round(Math.sin(game.now * 1.8) * 0.5 * 2) / 2;
  ripple(x, y, 8, false);
  if (ready(extrasImg)) {
    ctx.drawImage(extrasImg, 0, 0, 64, 64, x - 8, y - 13 + bob, 16, 16);
  } else {
    fillEllipse('#9a6a42', x, y - 4 + bob, 6, 5);
    fillEllipse('#ffd84a', x, y - 10 + bob, 2, 2);
  }
  ripple(x, y, 8, true);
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

function drawPail(x: number, y: number): void {
  if (loaded(propImg)) ctx.drawImage(propImg, 0, 0, 64, 48, x - 1, y - 1, 10, 7.5);
  else drawSprite(SPRITES.bucket, x + 4, y + 6);
}

// A bobbing arrow pointing down at (x, y).
export function arrow(x: number, y: number, colour: string): void {
  const bob = reduceMotion ? 0 : Math.floor(game.now * 4) % 2;
  px('#1a1020', x - 3, y - 6 + bob, 7, 4);
  px('#1a1020', x - 2, y - 2 + bob, 5, 2);
  px('#1a1020', x - 1, y + bob, 3, 1);
  px(colour, x - 2, y - 5 + bob, 5, 2);
  px(colour, x - 1, y - 3 + bob, 3, 2);
  px(colour, x - 0.5, y - 1 + bob, 1, 1);
}

// The twists' in-scene cues: speech bubbles, arrows at targets, TAP prompts, milk/egg timers.
export function drawTwistMarks(): void {
  if (game.state !== 'play') return;
  const activeKind = nextAction().kind;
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
    if (!game.rinsed && blink && activeKind !== 'rinse')
      arrow(BUCKET[0], BUCKET[1] - 12, '#7fc8ff');
  }
  if (game.monkey?.mode === 'go') {
    const [targetX, targetY] =
      game.monkey.goal === 'towel'
        ? [TOWEL_SHELF[0], TOWEL_SHELF[1] - game.towels * 3 - 2]
        : [MONKEY_SPOT[game.monkey.goal][0], MONKEY_SPOT[game.monkey.goal][1] - 4];
    if (!game.monkey.friendly && blink) arrow(targetX, targetY, '#ff7a8a');
    if (game.monkey.age < 1.6 || blink)
      txt(
        game.monkey.friendly ? '♥' : '!',
        game.monkey.x,
        game.monkey.y - 18,
        game.monkey.friendly ? '#ffb7c9' : '#ffd84a',
        6,
        'center',
      );
  } else if (game.monkey?.mode === 'sit' && blink) {
    txt(
      game.monkey.friendly ? 'ZEN' : t('TAP'),
      game.monkey.x,
      game.monkey.y - 19,
      game.monkey.friendly ? '#ffd84a' : '#ffb7c9',
      4,
      'center',
    );
  } else if (game.monkey && game.monkey.holdingTowel && blink)
    txt(t('TAP'), game.monkey.x, game.monkey.y - 15, '#bfe8ff', 4, 'center');
  if (game.milk) {
    px('#1a1020', MILK_CRATE[0] - 6, MILK_CRATE[1] + 2, 12, 2);
    px(
      '#fff6e6',
      MILK_CRATE[0] - 5.5,
      MILK_CRATE[1] + 2.5,
      (11 * game.milk.timeLeft) / game.milk.lifetime,
      1,
    );
    if (game.milk.timeLeft > game.milk.lifetime - 2 || blink) {
      px('#ffffff', MILK_CRATE[0] + 3, MILK_CRATE[1] - 15, 1, 3);
      px('#ffffff', MILK_CRATE[0] + 2, MILK_CRATE[1] - 14, 3, 1);
    }
  }
  if (game.egg?.state === 'ready' && blink && activeKind !== 'egg') {
    arrow(EGG_SPOT[0], EGG_SPOT[1] - 14, '#ffd84a');
  } else if (game.egg?.state === 'idle' && blink && !game.seenTips.has('eggDone')) {
    txt(t('EGG'), EGG_SPOT[0], EGG_SPOT[1] - 16, '#ffd84a', 4, 'center');
  }
  if (game.iceAlpha > 0.5 && blink) {
    txt(t('TAP'), WAYPOINT[0], WAYPOINT[1] - 11, '#bfe8ff', 4, 'center');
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
    const dip =
      Math.min(
        1,
        (game.playTime - (game.sakura.endAt - 11)) / 1,
        (game.sakura.endAt - game.playTime) / 1,
      ) *
        20 -
      20;
    if (ready(sakuraBranchImg)) {
      ctx.drawImage(sakuraBranchImg, 96, dip, 45, 30);
    } else {
      ctx.fillStyle = '#4a2a20';
      ctx.fillRect(100, dip + 12, 22, 1.5);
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
  if (game.yuzu) {
    entities.push({ y: PLACES.warm.waterY + 12, kind: 'drawn', draw: drawYuzu });
  }
  if (game.egg) {
    entities.push({ y: EGG_SPOT[1], kind: 'drawn', draw: drawEggBasket });
  }
  const shownCapy = game.capybara;
  if (shownCapy) {
    const spot = PLACES[shownCapy.pool];
    entities.push({
      y: spot.y + (shownCapy.pool === 'hot' ? 6 : -10),
      kind: 'drawn',
      draw: () => {
        drawCapybara(shownCapy);
      },
    });
  }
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
