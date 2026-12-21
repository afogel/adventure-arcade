/** draw(): the characters in the scene, his in-scene status, and everything else in its order. */
import { clamp } from '../engine/draw';
import { t } from './i18n';
import {
  FREEZING,
  SCALDING,
  PRUNY_AT,
  PLACES,
  WORLD_WIDTH,
  GOAL,
  EVENT_NAME,
  SCENE_HEIGHT,
  MAX_MULTIPLIER,
  ACTION_STRIP,
} from './data';
import {
  loaded,
  ready,
  headImg,
  headHerImg,
  ctx,
  reduceMotion,
  px,
  guestImg,
  walkImg,
  walkHerImg,
  propImg,
  txt,
  cheerImg,
  cheerHerImg,
  milkHimImg,
  milkHerImg,
} from './page';
import { game } from './state';
import type { Guest, Tray, Banner, Partner } from './state';
import {
  glow,
  jitter,
  chill,
  hotness,
  trayLeaving,
  bandFloor,
  himPosition,
  towelCue,
  stepNow,
  tagYieldsTo,
  busy,
  monkeyIn,
  cycleStepAt,
  cookPoof,
  dumplePoof,
  UNPOOF_TIME,
  hint,
  dwelling,
  withPartner,
  nextAction,
} from './status';
import type { NextAction } from './status';
import { rimGlow, drawScene, drawNoren, drawSteam, drawWeather } from './scene';
import { SPRITES } from './sprites';
import {
  ripple,
  frameTint,
  headTints,
  shadow,
  walkTints,
  drawSprite,
  fillEllipse,
  drawLayer,
  smallFont,
  eventIcon,
} from './paint';
import { twistEntities, drawPetals, drawTwistMarks, arrow } from './twists-art';
import type { Entity } from './twists-art';
import { drawMassage } from './massage-art';
import { drawCooked, drawDumpled, drawCookedSteam, dumpledHim, drawUnpoof } from './dumpling';
import { drawPanel } from './panel';

const headHerTints = new Map<string, HTMLCanvasElement>();
const walkHerTints = new Map<string, HTMLCanvasElement>();

// head frames: relaxed, towel, chilly, frozen, hot, overheated
function headFrame(): number {
  if (game.towelTime > 0) return 1;
  if (game.heat < FREEZING) return 3;
  if (game.heat < game.bandLo && !glow()) return 2;
  if (game.heat > SCALDING) return 5;
  return game.heat > game.bandHi ? 4 : 0;
}
// His/her head and shoulders in a pool, (headX, headY) on the waterline.
function drawHead(headX: number, headY: number, frame: number): void {
  const x = Math.round((headX + jitter()) * 4) / 4;
  const y = Math.round(headY * 4) / 4;
  const sheet = game.bather === 'her' && ready(headHerImg) ? headHerImg : headImg;
  const tintCache = sheet === headImg ? headTints : headHerTints;
  ripple(x, y, 9, false);
  if (loaded(sheet)) {
    ctx.drawImage(sheet, frame * 64, 0, 64, 56, x - 8, y - 14, 16, 14);
    if (game.state === 'play' && game.prune >= PRUNY_AT) {
      ctx.globalAlpha = reduceMotion ? 0.35 : 0.25 + 0.15 * Math.sin(game.now * 6);
      ctx.drawImage(frameTint(sheet, tintCache, frame, 64, 56, '#b050ff'), x - 8, y - 14, 16, 14);
      ctx.globalAlpha = 1;
    }
  } else {
    const skin =
      frame === 2
        ? '#d8a8e0'
        : frame === 3
          ? '#9fc8ff'
          : frame === 4
            ? '#ff9a8a'
            : frame === 5
              ? '#ff6a5a'
              : '#ffd2b0';
    px('#2f6a3a', x - 7, y - 4, 14, 4);
    px(skin, x - 5, y - 12, 10, 9);
    px('#f0d060', x - 6, y - 14, 12, 4);
    px('#1a1020', x - 4, y - 14, 8, 1);
    px('#7a4a20', x - 3, y - 6, 6, 1);
    px('#1a1020', x - 3, y - 9, 2, 1);
    px('#1a1020', x + 1, y - 9, 2, 1);
    if (frame === 1) {
      px('#fff6e6', x - 6, y - 16, 12, 3);
      px('#d9cdb8', x - 6, y - 14, 12, 1);
    }
  }
  px('rgba(150,210,195,.55)', x - 7, y - 1, 14, 1); // the waterline across chest
  ripple(x, y, 9, true); // the ring passes in front
}
function drawPartner(partner: Partner): void {
  const spot = PLACES[partner.pool];
  const bob = reduceMotion ? 0 : Math.round(Math.sin(game.now * 1.8 + partner.phase) * 0.5 * 2) / 2;
  const x = spot.x + (partner.pool === 'cold' ? -13 : 12);
  const y = spot.y + 4 + bob;
  const oppositeIsHer = game.bather === 'him';
  const sheet = oppositeIsHer && ready(headHerImg) ? headHerImg : headImg;
  ripple(x, y, 8, false);
  if (loaded(sheet)) {
    ctx.drawImage(sheet, 0, 0, 64, 56, x - 7.5, y - 13, 15, 13);
  } else {
    px('#ffd8b8', x - 4, y - 9, 8, 8);
    px(oppositeIsHer ? '#2a1a22' : '#c89a40', x - 5, y - 11, 10, 4);
  }
  px('rgba(150,210,195,.55)', x - 6, y - 1, 12, 1);
  ripple(x, y, 8, true);
  if (withPartner() && !reduceMotion) {
    const float = (game.now * 1.4) % 1;
    txt('♥', x, y - 16 - float * 6, '#ff9ab8', 5, 'center');
  } else if (Math.floor(game.now * 2) % 2 === 0 || reduceMotion) {
    txt('♥', x, y - 17, '#ffb7c9', 4, 'center');
  }
}
const GUEST_HAIR = ['#1a1420', '#3a2418', '#6a6a70', '#1a1420', '#5a3a20', '#2a1a22'];
function drawGuest(guest: Guest): void {
  const bob = reduceMotion ? 0 : Math.round(Math.sin(game.now * 1.6 + guest.phase) * 0.5 * 2) / 2;
  const x = Math.round(guest.x);
  const y = guest.y + bob;
  ripple(x, y, 7, false);
  const faceCount = loaded(guestImg) ? Math.floor(guestImg.naturalWidth / 48) : 0;
  if (faceCount > 0)
    ctx.drawImage(guestImg, (guest.face % faceCount) * 48, 0, 48, 48, x - 6, y - 12, 12, 12);
  else {
    const hair = GUEST_HAIR[guest.face % 6] ?? '#1a1420';
    px('#ffd8b8', x - 4, y - 9, 8, 8);
    px(hair, x - 5, y - 11, 10, 4);
    px('#1a1020', x - 2, y - 6, 1, 1);
    px('#1a1020', x + 1, y - 6, 1, 1);
    px('#e8a090', x - 4, y - 2, 8, 2);
  }
  px('rgba(150,210,195,.55)', x - 5, y - 1, 10, 1);
  ripple(x, y, 7, true);
}
// Him/her on foot: walking, or standing on the deck.
function drawWalker(): void {
  const current = game.walk;
  let x = current ? current.x : PLACES.deck.x;
  let y = current ? current.y : PLACES.deck.y;
  if (!current && game.drinkTime > 0) {
    const vignette = game.bather === 'her' ? milkHerImg : milkHimImg;
    if (ready(vignette)) {
      const popScale = Math.min(1, 0.75 + (1.6 - game.drinkTime) * 1.5);
      const size = Math.round(26 * popScale);
      shadow(x, y, 9, 2);
      ctx.drawImage(vignette, Math.round(x - size / 2), Math.round(y - size + 1), size, size);
      return;
    }
  }
  const stepPhase = current ? Math.floor(current.time * 8) % 2 : 0;
  const bob = current && !reduceMotion ? stepPhase : 0;
  let frame = current ? (current.dirY < -0.75 ? 3 : 0) : 4;
  const flip = current !== null && frame === 0 && current.dirX < 0;
  const step = current && !reduceMotion ? (stepPhase ? 0.5 : -0.5) * (flip ? -1 : 1) : 0;
  x = Math.round((x + step + jitter()) * 4) / 4;
  y = Math.round(y * 4) / 4;
  shadow(x, y, 6, 1.8);
  // walk frames: right, bucket, wave, back, front+towel
  if (game.state === 'over' && !current) frame = 2;
  if (!current && game.rinseTime > 0) frame = 1;
  else if (!current && game.drinkTime > 0) frame = 2;
  const tilt = current !== null && current.pauseTime > 0 && !reduceMotion;
  if (tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(game.now * 18) * 0.25);
    ctx.translate(-x, -y);
  }
  const sheet = game.bather === 'her' && ready(walkHerImg) ? walkHerImg : walkImg;
  const tintCache = sheet === walkImg ? walkTints : walkHerTints;
  if (loaded(sheet)) {
    const tintColour = chill() ? '#4a8aff' : hotness() ? '#ff3a2a' : null;
    const tintAlpha = chill() > 1 || hotness() > 1 ? 0.34 : 0.22;
    const tint = tintColour
      ? frameTint(sheet, tintCache, flip ? 0 : frame, 72, 104, tintColour)
      : null;
    if (flip) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet, 0, 0, 72, 104, -9, y - 26 - bob, 18, 26);
      if (tint) {
        ctx.globalAlpha = tintAlpha;
        ctx.drawImage(tint, -9, y - 26 - bob, 18, 26);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    } else {
      ctx.drawImage(sheet, frame * 72, 0, 72, 104, x - 9, y - 26 - bob, 18, 26);
      if (tint) {
        ctx.globalAlpha = tintAlpha;
        ctx.drawImage(tint, x - 9, y - 26 - bob, 18, 26);
        ctx.globalAlpha = 1;
      }
    }
  } else {
    const bobbedY = y - bob;
    px('#2f8a4a', x - 5, bobbedY - 17, 10, 14);
    px('#1e5a30', x - 5, bobbedY - 9, 10, 1);
    px('#ffd2b0', x - 4, bobbedY - 25, 8, 8);
    px('#f0d060', x - 5, bobbedY - 26, 10, 3);
    px('#1a1020', x - 3, bobbedY - 4, 2, 4);
    px('#1a1020', x + 1, bobbedY - 4, 2, 4);
    if (frame !== 3) {
      px('#1a1020', x - 2, bobbedY - 21, 1, 1);
      px('#1a1020', x + 1, bobbedY - 21, 1, 1);
      px('#7a4a20', x - 2, bobbedY - 19, 4, 1);
    }
  }
  if (!current && game.drinkTime > 0) drawSprite(SPRITES.milk, x + 7, y - 17);
  if (tilt) ctx.restore();
}
function drawTray(floating: Tray): void {
  const alpha = trayLeaving(floating)
    ? Math.max(0, 1 - (floating.fade - 0.2) / 1.4)
    : floating.fade;
  const x = Math.round(floating.x * 4) / 4;
  const y = floating.y + (reduceMotion ? 0 : Math.round(Math.sin(game.now * 3) * 2) / 4);
  if (alpha <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ripple(x, y + 1, 8, false);
  if (loaded(propImg)) {
    ctx.drawImage(propImg, 64, 0, 64, 48, x - 8, y - 10, 16, 12);
    ctx.drawImage(propImg, 128, 0, 64, 48, x - 8, y - 15, 16, 12);
  } else {
    px('#6a3a1a', x - 8, y - 3, 16, 3);
    px('#9a6030', x - 7, y - 4, 14, 1);
    px('#fff6e6', x - 4, y - 11, 4, 7);
    px('#4aa3ff', x - 4, y - 8, 4, 1);
    px('#fff6e6', x + 2, y - 6, 3, 2);
  }
  ripple(x, y + 1, 8, true);
  // a gentle marker so little players notice it
  if (!floating.taken && !floating.lost && Math.floor(game.now * 3) % 2)
    px('#ffd84a', x - 1, y - 19, 2, 2);
  ctx.globalAlpha = 1;
}

/* ---------- in-scene status: his state is readable from him and the scene, so eyes can stay on the onsen ----------
   a little thermometer (+ prune bar) that follows him; his head shivers / sweats / wrinkles / sparkles;
   the zen level as a reddening vignette; the next totonou step glowing on its pool; goal lanterns and the forecast up top. */
let thermoSide = -1; // which side of him the thermometer stands: -1 left, 1 right
const HEAT_OK_COLOUR = '#8fd14f';
function heatColour(): string {
  if (game.heat > SCALDING) return '#ff3a3a';
  if (game.heat > game.bandHi) return '#ff8a3a';
  if (game.heat < FREEZING) return '#9fd8ff';
  if (game.heat < bandFloor()) return '#5aa8ff';
  return HEAT_OK_COLOUR;
}
function drawBodyEffects(): void {
  for (const effect of game.bodyEffects) {
    const progress = 1 - effect.life / effect.maxLife;
    const x = Math.round(effect.x * 2) / 2;
    const y = Math.round(effect.y * 2) / 2;
    if (effect.kind === 'breath') {
      const radius = 0.5 + progress * 1.6;
      ctx.globalAlpha = 0.85 * (1 - progress);
      fillEllipse('#ffffff', x, y, radius + 0.5, radius);
      fillEllipse('#ffffff', x + radius, y - radius * 0.6, radius * 0.7, radius * 0.6);
    } else if (effect.kind === 'sweat') {
      ctx.globalAlpha = 1;
      px('#1a5a9a', x - 0.5, y - 0.5, 2, 2.5);
      px('#bfe8ff', x, y, 1, 1.5);
    } else if (effect.kind === 'steam') {
      ctx.globalAlpha = Math.sin((1 - progress) * Math.PI) * 0.8;
      px(
        '#ffffff',
        Math.round((effect.x + Math.sin(effect.life * 6 + (effect.phase ?? 0)) * 1.2) * 2) / 2,
        y,
        1,
        1.5,
      );
    } else {
      const twinkle = Math.sin(progress * Math.PI);
      ctx.globalAlpha = 1;
      px('#ffd84a', x - 0.5, y - 1.5 * twinkle, 1, 3 * twinkle);
      px('#ffd84a', x - 1.5 * twinkle, y - 0.5, 3 * twinkle, 1);
      px('#fff6e6', x - 0.5, y - 0.5, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  if (game.state === 'play') drawWrinkles();
}
// Wavy purple lines beside his head as the prune builds (on the side away from the thermometer).
function drawWrinkles(): void {
  const position = himPosition();
  const x = position.x + jitter();
  const y = position.y;
  const onFoot = position.onFoot;
  if (game.prune >= 50 && !towelCue()) {
    const lineCount = game.prune >= PRUNY_AT ? 2 : 1;
    const wavePhase = reduceMotion ? 0 : Math.floor(game.now * 4) % 2;
    const colour = game.prune >= PRUNY_AT ? '#e080ff' : '#c0a0f0';
    const side = -thermoSide;
    if (game.prune < PRUNY_AT || reduceMotion || Math.floor(game.now * 3) % 3)
      for (let line = 0; line < lineCount; line++) {
        const lineX = Math.round(x + side * 12 - (side < 0 ? 5 : 0));
        const lineY = Math.round(onFoot ? y - 24 : y - 13) + line * 4;
        for (let column = 0; column < 5; column++) {
          const up = (column + wavePhase) % 2 ? 0 : 1;
          px('#2a1030', lineX + column + 0.5, lineY + up + 0.5, 1, 1);
          px(colour, lineX + column, lineY + up, 1, 1);
        }
      }
  }
}

/* ---------- the next totonou step: its place glows, and a tag on it fills while he dwells there ---------- */
// Under the characters: the next place's rim pulses.
function drawStepGlow(): void {
  const step = stepNow();
  if (!step) return;
  const here = !game.walk && game.spot === step.place;
  const pulse = reduceMotion ? 0.7 : 0.55 + 0.45 * Math.sin(game.now * 4);
  const alpha = (game.cycleStep === 0 ? 0.55 : 0.85) * (here ? 0.6 : pulse);
  ctx.globalAlpha = alpha;
  if (step.place === 'deck') {
    ctx.lineWidth = 1;
    ctx.strokeStyle = step.colour;
    ctx.beginPath();
    ctx.ellipse(PLACES.deck.x, PLACES.deck.y, 9, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else drawLayer(rimGlow(step.place, step.colour));
  ctx.globalAlpha = 1;
}
// Over everything: a little tag on that place, which fills while he dwells there.
function drawStepTag(): void {
  const step = stepNow();
  if (!step) return;
  const here = !game.walk && game.spot === step.place;
  const filledShare = here ? Math.min(1, game.cycleTime / step.need) : 0;
  const bob = reduceMotion || here ? 0 : Math.floor(game.now * 2.5) % 2;
  const anchorX = here
    ? step.place === 'deck'
      ? PLACES.deck.x + 2
      : PLACES[step.place].x - thermoSide * 5
    : step.tag[0];
  const anchorY = here
    ? step.place === 'deck'
      ? PLACES.deck.y + 12
      : PLACES[step.place].y - 17
    : step.tag[1];
  const tail = !(here && step.place === 'deck'); // on the deck it sits at his feet, clear of the towels and the points
  if (here && tagYieldsTo()) return;
  const label = here
    ? `${step.label} ${String(Math.max(1, Math.ceil(step.need - game.cycleTime)))}s`
    : step.label;
  const width = label.length * 4 + 5;
  const x = clamp(Math.round(anchorX - width / 2), 1, WORLD_WIDTH - width - 1);
  const y = anchorY - 9 - bob;
  const tailX = clamp(here ? PLACES[step.place].x : anchorX, x + 3, x + width - 3);
  const shut = !here && step.place !== 'deck' && (busy(step.place) || monkeyIn(step.place));
  const tagColour = shut ? '#7a7096' : step.colour; // greyed while a bus tour or the monkey has that pool
  px('#1a1020', x - 1, y - 1, width + 2, 9);
  px('#2a2244', x, y, width, 7);
  px(tagColour, x, y, Math.round(width * (here ? filledShare : 1)), 7);
  if (tail) {
    px('#1a1020', tailX - 2, y + 8, 5, 1);
    px('#1a1020', tailX - 1, y + 9, 3, 1);
    px(here && filledShare < 1 ? '#2a2244' : tagColour, tailX - 1, y + 7, 3, 1.5);
    px(here && filledShare < 1 ? '#2a2244' : tagColour, tailX - 0.5, y + 8, 1, 1);
  }
  smallFont('left');
  const filledWidth = Math.round(width * (here ? filledShare : 1));
  if (filledWidth < width) {
    ctx.fillStyle = '#fff6e6';
    ctx.fillText(label, x + 3, y + 1.5);
  }
  if (filledWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, filledWidth, 7);
    ctx.clip();
    ctx.fillStyle = '#1a1020';
    ctx.fillText(label, x + 3, y + 1.5);
    ctx.restore();
  }
}

// Pulsing target ring, marching guide dots, and bouncing arrow on the single active target.
function drawActionSpotlight(action: NextAction, himX: number, himY: number): void {
  if (game.state !== 'play' || action.target === null || action.kind === 'towel') return;
  const [targetX, targetY] = action.target;
  const breath = reduceMotion ? 0 : Math.sin(game.now * (action.urgent === true ? 8 : 5));
  const rx = 11.5 + breath * 2.5;
  const ry = 6.5 + breath * 1.5;

  // Marching guide dots from the bather toward destination pool/deck
  const showDots =
    (action.kind === 'step-go' ||
      action.kind === 'cool' ||
      action.kind === 'warm' ||
      action.kind === 'dry') &&
    (game.totonouCount === 0 || Boolean(action.urgent) || game.offStepTime > 1.5);
  if (showDots) {
    const startX = himX;
    const startY = himY - 8;
    const dx = targetX - startX;
    const dy = targetY - startY;
    const dist = Math.hypot(dx, dy);
    if (dist > 18) {
      const count = Math.min(8, Math.max(3, Math.floor(dist / 12)));
      const phase = reduceMotion ? 0.5 : (game.now * 1.4) % 1;
      for (let i = 0; i < count; i++) {
        const frac = ((i + phase) / count) * 0.85 + 0.08;
        const dotX = Math.round(startX + dx * frac);
        const dotY = Math.round(startY + dy * frac);
        px('#1a1020', dotX - 1, dotY - 1, 3, 3);
        px(action.colour, dotX, dotY, 1.5, 1.5);
      }
    }
  }

  // Concentric pulsing ring on target
  ctx.save();
  ctx.globalAlpha = action.urgent === true ? 0.95 : 0.85;
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1a1020';
  ctx.beginPath();
  ctx.ellipse(targetX, targetY, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = action.colour;
  ctx.beginPath();
  ctx.ellipse(targetX, targetY, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Bouncing arrow directly above target (aligned above step.tag on step-go to avoid overlap)
  const step = stepNow();
  if (action.kind === 'step-go' && step) {
    arrow(step.tag[0], step.tag[1] - 11, action.colour);
  } else {
    arrow(targetX, targetY - 12, action.colour);
  }
}

// Prominent tappable banner across the bottom of the scene showing the single next action.
function drawActionStrip(action: NextAction): void {
  if (game.state !== 'play' || game.banner || action.banner === '') return;
  const { x, y, width, height } = ACTION_STRIP;
  const blink = Boolean(action.urgent) && !reduceMotion && Math.floor(game.now * 6) % 2 === 1;
  const borderColour = blink ? '#fff6e6' : action.colour;

  // Outer shadow border and dark panel backdrop
  px('#0d0a1a', x - 1, y - 1, width + 2, height + 2);
  px('rgba(17,12,36,0.92)', x, y, width, height);

  // Translucent progress fill for walking / dwelling states
  if (action.progress !== undefined) {
    const fillW = Math.round((width - 2) * clamp(action.progress, 0, 1));
    if (fillW > 0) {
      ctx.globalAlpha = 0.32;
      px(action.colour, x + 1, y + 1, fillW, height - 2);
      ctx.globalAlpha = 1;
    }
  }

  // Crisp 1px border in action colour + left accent bar
  px(borderColour, x, y, width, 1);
  px(borderColour, x, y + height - 1, width, 1);
  px(borderColour, x, y, 1, height);
  px(borderColour, x + width - 1, y, 1, height);
  px(action.colour, x + 1, y + 1, 3, height - 2);

  // Left marker icon: ! urgent, ✓ stay/dwelling, > tappable
  const marker = action.urgent === true ? '!' : action.kind === 'step-stay' ? '✓' : '>';
  txt(marker, x + 8, y + 4.5, action.colour, 5, 'center');

  // Centered high-contrast 5px action text
  txt(action.banner, Math.round(WORLD_WIDTH / 2) + 3, y + 4.5, '#fff6e6', 5, 'center');
}
// A thermometer at x (its top at `top`) would not cover a bus tour guest or the monkey.
function thermoClear(x: number, top: number): boolean {
  if (x < 2 || x > WORLD_WIDTH - 7) return false;
  for (const guest of game.guests)
    if (Math.abs(guest.x - x - 2) < 9 && guest.y > top - 2 && guest.y - 12 < top + 26) return false;
  if (
    game.monkey &&
    Math.abs(game.monkey.x - x - 2) < 10 &&
    game.monkey.y > top &&
    game.monkey.y - 12 < top + 26
  )
    return false;
  return true;
}
// The thermometer beside him: his heat against the green band, and his prune once it matters.
function drawThermo(): void {
  if (game.state !== 'play') return;
  const position = himPosition();
  const himX = position.x;
  const himY = position.y;
  const top = position.onFoot ? himY - 26 : himY - 18;
  let side = -1;
  const wide = game.dumpleTime >= 0 ? 2 : 0; // the dumpling is wider than he is
  // stand on whichever side of him is clear of other guests and the monkey (left by default)
  let x = Math.round(himX - 15 - wide + jitter());
  if (!thermoClear(x, top)) {
    const rightX = Math.round(himX + 11 + wide);
    if (thermoClear(rightX, top)) {
      x = rightX;
      side = 1;
    }
  }
  x = clamp(x, 2, WORLD_WIDTH - 7);
  thermoSide = side;
  const TUBE_HEIGHT = 20;
  const floor = bandFloor();
  const colour = heatColour();
  const outOfBand = colour !== HEAT_OK_COLOUR;
  const bulbBlink = outOfBand && !reduceMotion && Math.floor(game.now * 4) % 2 === 1;
  const tubeBottom = top + TUBE_HEIGHT;
  const level = Math.round((game.heat / 100) * TUBE_HEIGHT * 2) / 2;
  const bandLowY = tubeBottom - Math.round((floor / 100) * TUBE_HEIGHT * 2) / 2;
  const bandHighY = tubeBottom - Math.round((game.bandHi / 100) * TUBE_HEIGHT * 2) / 2;
  // the tube: dark ink, a dim scale with the green band, filled to his heat
  px('#1a1020', x, top - 1, 5, TUBE_HEIGHT + 2);
  px('#1a1020', x - 1, top, 7, TUBE_HEIGHT);
  px('#2a2244', x + 1, top, 3, TUBE_HEIGHT);
  px('#1f4a2a', x + 1, bandHighY, 3, bandLowY - bandHighY);
  px(colour, x + 1, tubeBottom - level, 3, level);
  px('rgba(255,255,255,.55)', x + 1, tubeBottom - level, 1, level);
  px('#8fd14f', x - 1, bandHighY, 1, bandLowY - bandHighY);
  px('#8fd14f', x + 5, bandHighY, 1, bandLowY - bandHighY); // the green band, bracketed outside the tube
  px('#fff6e6', x, tubeBottom - level - 0.5, 5, 1); // the level line
  // the bulb
  fillEllipse('#1a1020', x + 2.5, tubeBottom + 3, 4, 4);
  fillEllipse(bulbBlink ? '#fff6e6' : colour, x + 2.5, tubeBottom + 3, 3, 3);
  px('rgba(255,255,255,.7)', x + 1.5, tubeBottom + 1.5, 1, 1);
  // prune: a thin purple bar on the outside, once it starts to matter, with the PRUNY line at 70
  if (game.prune >= 20) {
    const barX = side < 0 ? x - 4 : x + 7;
    const pruneLevel = Math.round((game.prune / 100) * TUBE_HEIGHT * 2) / 2;
    const pruneColour =
      game.prune >= PRUNY_AT
        ? reduceMotion || Math.floor(game.now * 4) % 2
          ? '#e080ff'
          : '#8a40b0'
        : '#b090e0';
    px('#1a1020', barX - 0.5, top - 0.5, 3, TUBE_HEIGHT + 1);
    px('#2a2244', barX, top, 2, TUBE_HEIGHT);
    px(pruneColour, barX, tubeBottom - pruneLevel, 2, pruneLevel);
    px('#ff7a8a', barX - 0.5, tubeBottom - Math.round((PRUNY_AT / 100) * TUBE_HEIGHT), 3, 0.5);
  }
  // too hot with a towel in hand: a blinking towel says "tap him"
  if (towelCue() && (reduceMotion || Math.floor(game.now * 3) % 2)) {
    const towelX = side < 0 ? himX + 16 : himX - 16;
    drawSprite(SPRITES.towel, towelX, himY - 5);
    smallFont('center');
    ctx.fillStyle = '#1a1020';
    ctx.fillText(t('TAP'), towelX + 0.5, himY - 14.5);
    ctx.fillStyle = '#bfe8ff';
    ctx.fillText(t('TAP'), towelX, himY - 15);
  }
}
// Five paper lanterns on a string up top; the next one fills a third per totonou step.
function drawGoal(): void {
  if (game.state !== 'play') return;
  px('#1a1020', 63, 2, 42, 1);
  px('#6a5040', 63, 1.5, 42, 0.5);
  for (let lantern = 0; lantern < GOAL; lantern++) {
    const x = 65 + lantern * 8;
    const y = 3;
    const lit = lantern < game.totonouCount;
    const isNext = lantern === game.totonouCount;
    if (lit) {
      ctx.globalAlpha = reduceMotion ? 0.35 : 0.3 + 0.1 * Math.sin(game.now * 3 + lantern);
      fillEllipse('#ffd84a', x + 3, y + 5, 6, 6);
      ctx.globalAlpha = 1;
    }
    px('#1a1020', x + 1, y, 4, 1);
    px('#1a1020', x, y + 1, 6, 8);
    px('#1a1020', x + 1, y + 9, 4, 1);
    px(lit ? '#ffb43a' : '#7a3444', x + 1, y + 2, 4, 6);
    if (isNext && game.cycleStep > 0)
      px(
        cycleStepAt(game.cycleStep - 1).colour,
        x + 1,
        y + 8 - game.cycleStep * 2,
        4,
        game.cycleStep * 2,
      );
    if (lit) {
      px('#fff0b0', x + 2, y + 3, 2, 3);
      px('#e05a2a', x + 1, y + 4, 4, 0.5);
      px('#e05a2a', x + 1, y + 6.5, 4, 0.5);
    } else {
      px('#4a1a28', x + 1, y + 4, 4, 0.5);
      px('#4a1a28', x + 1, y + 6.5, 4, 0.5);
    }
    px('#a07040', x + 2, y + 1, 2, 1);
    px('#a07040', x + 2, y + 8, 2, 1);
  }
}
// The event to come (or now) as a chip under the lanterns, with a countdown or the time left.
function drawForecast(): void {
  if (game.state !== 'play') return;
  const event = game.curEvent ?? game.nextEvent;
  const soon = game.nextEvent && !game.curEvent ? game.nextEvent.startAt - game.playTime : 0;
  if (!event || (!game.curEvent && soon > 8)) return;
  const label =
    event.type === 'surge'
      ? t('SURGE {pool}', { pool: PLACES[event.pool].name })
      : event.type === 'bus'
        ? t('BUS {pool}', { pool: PLACES[event.pool].name })
        : EVENT_NAME[event.type];
  const colour =
    event.type === 'snow'
      ? '#e8fbff'
      : event.type === 'sun'
        ? '#ffd84a'
        : event.type === 'surge'
          ? '#ff9a5a'
          : '#ffb7c9';
  const width = 12 + label.length * 4 + (game.curEvent ? 2 : 10);
  const x = Math.round(91 - width / 2);
  const y = 14;
  px('#1a1020', x - 1, y - 1, width + 2, 13);
  px('#221a40', x, y, width, 11);
  if (game.curEvent || soon > 3 || reduceMotion || Math.floor(game.now * 3) % 2)
    eventIcon(event.type, x + 1, y + 1);
  smallFont('left');
  ctx.fillStyle = game.curEvent ? colour : '#bfb8d8';
  ctx.fillText(label, x + 11, y + 3.5);
  if (game.curEvent)
    px(
      colour,
      x,
      y + 10,
      Math.round(
        (width * Math.max(0, game.curEvent.endAt - game.playTime)) / game.curEvent.duration,
      ),
      1,
    );
  else
    txt(
      String(Math.ceil(soon)),
      x + width - 1,
      y + 2.5,
      soon <= 3 ? '#ff7a8a' : '#ffd84a',
      6,
      'right',
    );
}
// Zen drains as the edges of the world go dark red; a heartbeat when it's critical.
function drawVignette(): void {
  if (game.state !== 'play' && game.state !== 'over') return;
  const shownZen = game.state === 'over' && !game.won ? 0 : game.zen;
  if (shownZen >= 55) return;
  const strength = (55 - shownZen) / 55;
  let beat = 0;
  if (shownZen < 25 && !reduceMotion) {
    const phase = (game.now * 1.25) % 1;
    beat =
      Math.max(0, Math.sin((phase * Math.PI * 2) / 0.25)) * (phase < 0.25 ? 1 : 0) +
      Math.max(0, Math.sin(((phase - 0.3) * Math.PI * 2) / 0.25)) *
        (phase > 0.3 && phase < 0.55 ? 0.6 : 0);
  }
  const alpha = Math.min(0.95, 0.3 + 0.55 * strength + 0.25 * beat);
  const gradient = ctx.createRadialGradient(
    WORLD_WIDTH / 2,
    SCENE_HEIGHT * 0.5,
    SCENE_HEIGHT * (0.36 - 0.14 * strength - 0.04 * beat),
    WORLD_WIDTH / 2,
    SCENE_HEIGHT * 0.5,
    SCENE_HEIGHT * 0.62,
  );
  gradient.addColorStop(0, 'rgba(140,0,30,0)');
  gradient.addColorStop(0.55, 'rgba(140,0,30,' + (alpha * 0.45).toFixed(3) + ')');
  gradient.addColorStop(1, 'rgba(110,0,25,' + alpha.toFixed(3) + ')');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
}
export function draw(): void {
  if (game.massage) {
    drawMassage(game.massage);
    return;
  }
  ctx.save();
  drawScene();
  drawNoren();
  drawStepGlow();
  // everyone sorted back to front by where they meet the ground or the water
  const entities: Entity[] = [];
  let himX: number;
  let himY: number;
  for (const guest of game.guests) entities.push({ y: guest.y, kind: 'guest', guest });
  if (game.tray) entities.push({ y: game.tray.y, kind: 'tray', tray: game.tray });
  const shownPartner = game.partner;
  if (shownPartner) {
    const spot = PLACES[shownPartner.pool];
    entities.push({
      y: spot.y + 4,
      kind: 'drawn',
      draw: () => {
        drawPartner(shownPartner);
      },
    });
  }
  twistEntities(entities);
  const cooking = game.cooked;
  if (cooking) {
    himX = cooking.x;
    himY = cooking.y;
    entities.push({
      y: himY + 0.1,
      kind: 'drawn',
      draw: () => {
        drawCooked(cooking);
      },
    });
  } else if (game.dumpleTime >= 0) {
    const at = himPosition();
    himX = at.x;
    himY = at.y;
    entities.push({ y: himY + 0.1, kind: 'drawn', draw: drawDumpled });
  } else if (game.walk || game.spot === 'deck') {
    himX = game.walk ? game.walk.x : PLACES.deck.x;
    himY = game.walk ? game.walk.y : PLACES.deck.y;
    entities.push({ y: himY + 0.1, kind: 'walker' });
  } else {
    himX = PLACES[game.spot].x;
    himY = PLACES[game.spot].y;
    entities.push({ y: himY + 0.1, kind: 'head' });
  }
  entities.sort((left, right) => left.y - right.y);
  for (const entity of entities) {
    switch (entity.kind) {
      case 'guest':
        drawGuest(entity.guest);
        break;
      case 'walker':
        drawWalker();
        break;
      case 'tray':
        drawTray(entity.tray);
        break;
      case 'drawn':
        entity.draw();
        break;
      case 'head':
        drawHead(himX, himY, headFrame());
        break;
    }
  }
  drawSteam();
  if (cooking) drawCookedSteam(cooking, cookPoof());
  else if (game.dumpleTime >= 0) drawCookedSteam(dumpledHim(), dumplePoof());
  else if (game.undumpleTime < UNPOOF_TIME) drawUnpoof(game.undumpleTime / UNPOOF_TIME);
  drawWeather();
  drawPetals();
  drawTwistMarks();
  for (const particle of game.particles)
    px(particle.colour, Math.round(particle.x * 2) / 2, Math.round(particle.y * 2) / 2, 1, 1);
  drawBodyEffects();
  drawVignette();
  drawStepTag();
  const action = nextAction();
  drawActionSpotlight(action, himX, himY);
  drawThermo();
  drawGoal();
  drawForecast();
  // the danger hint
  let danger = hint();
  const top = game.walk || game.spot === 'deck' ? himY - 34 : himY - 25;
  if (danger && dwelling() && !tagYieldsTo()) danger = null;
  if (danger && (reduceMotion || Math.floor(game.now * 3) % 3))
    txt(
      danger.text,
      clamp(himX, danger.text.length * 3 + 2, WORLD_WIDTH - danger.text.length * 3 - 2),
      top,
      danger.colour,
      6,
      'center',
    );
  for (const popup of game.popups) {
    ctx.globalAlpha = Math.min(1, (popup.life / popup.maxLife) * 2.5);
    txt(popup.text, popup.x, popup.y, popup.colour, popup.size, 'center');
  }
  ctx.globalAlpha = 1;
  drawActionStrip(action);
  if (game.banner) drawBanner(game.banner);
  ctx.restore();
  drawPanel();
}
// The TOTONOU! banner, sliding in from above.
function drawBanner(shown: Banner): void {
  const slideIn = Math.min(1, shown.age / 0.25);
  const y = Math.round(72 + (1 - slideIn) * -30);
  const alpha = shown.age > 2 ? 1 - (shown.age - 2) / 0.4 : 1;
  ctx.globalAlpha = clamp(alpha, 0, 1);
  px('rgba(13,10,26,.88)', 8, y, 144, 70);
  px(shown.perfect ? '#fff0a0' : '#ffd84a', 8, y, 144, 1);
  px(shown.perfect ? '#fff0a0' : '#ffd84a', 8, y + 69, 144, 1);
  const cheer = game.bather === 'her' && ready(cheerHerImg) ? cheerHerImg : cheerImg;
  if (loaded(cheer)) ctx.drawImage(cheer, 0, 0, 160, 160, 12, y + 15, 40, 40);
  else {
    px('#2f8a4a', 24, y + 32, 14, 20);
    px('#ffd2b0', 25, y + 22, 12, 10);
    px('#f0d060', 24, y + 20, 14, 3);
    px('#ffd2b0', 20, y + 24, 3, 8);
    px('#ffd2b0', 39, y + 24, 3, 8);
  }
  const wobble = reduceMotion ? 0 : Math.round(Math.sin(shown.age * 10) * 1);
  txt(
    shown.perfect ? t('PERFECT TOTONOU!') : t('TOTONOU!'),
    100,
    y + 12 + wobble,
    shown.perfect ? '#fff0a0' : '#ffd84a',
    shown.perfect ? 6 : 8,
    'center',
  );
  txt('+' + String(shown.points), 100, y + 30, '#fff6e6', 6, 'center');
  if (shown.win) {
    txt(t('PERFECT'), 100, y + 42, '#8fd14f', 6, 'center');
    txt(t('RELAXATION'), 100, y + 54, '#8fd14f', 6, 'center');
  } else {
    txt(
      t('{done}/{goal} NOW x{m}', {
        done: game.totonouCount,
        goal: GOAL,
        m: Math.min(MAX_MULTIPLIER, shown.multiplier + 1),
      }),
      100,
      y + 42,
      '#8fd14f',
      6,
      'center',
    );
    txt(t('+1 TOWEL'), 100, y + 54, '#bfe8ff', 6, 'center');
  }
  ctx.globalAlpha = 1;
}
