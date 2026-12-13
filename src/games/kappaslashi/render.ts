// Kappaslashi's drawing: reads the state and paints the frame.
import { clamp, lerp } from '../engine/draw';
import { byId } from '../engine/dom';
import { RESPECT, TESTS_PER_SESSION } from './data';
import type { KnifeId, Shop } from './data';
import { centroid } from './geometry';
import { t } from './i18n';
import type { Pt } from './geometry';
import { HAND_ART, OBJECT_ART, PEANUT_ART } from './assets.js';
import {
  DONE_TIME,
  HINT_TIME,
  HURRY,
  MAX_SCORE,
  OBJ_X,
  OBJ_Y,
  PEANUT_SCALE,
  TAP_MAX,
  TRAIL_LIFE,
  WORLD_H,
  WORLD_W,
} from './world';
import { ctx, reduceMotion, txt } from './screen';
import { game } from './state';
import type { Outcome, Piece, Pose, Test } from './state';
import { hhmm, whyText } from './helpers';
import { blit, pics, ready } from './pictures';
import { bladeLine, shareOf, toWorldPt } from './cuts';

/* ---------- drawing: your hand ---------- */

/** Your sleeve's colour, to carry the forearm on from the hand picture to the edge of the screen. */
const SLEEVE = '#1d2440';

/**
 * Your own hand holding the knife (from the hand sheet), the heel of the blade at (x, y), the
 * edge running along `ang` and scaled so the blade is `len` px long. The sleeve is carried on off
 * the screen from where the picture's cuff ends.
 */
function drawHand(id: KnifeId, pose: Pose): void {
  const { x, y, ang, len } = pose;
  const art = HAND_ART[id];
  const scale = len / (art.tip - art.heel);
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  // keep your arm on your side of the blade: mirror when the blade points back at you
  const flip = cos < 0 ? -1 : 1;
  const toWorld = (artX: number, artY: number): Pt => {
    const fromHeelX = (artX - art.heel) * scale;
    const fromEdgeY = (artY - art.edge) * scale * flip;
    return { x: x + fromHeelX * cos - fromEdgeY * sin, y: y + fromHeelX * sin + fromEdgeY * cos };
  };
  const [cuffX = 0, cuffY = 0] = art.cuff;
  // the sleeve: from just inside the cuff, on away from the hand
  const cuff = toWorld(cuffX + 14, cuffY - 10);
  const knuckle = toWorld(art.heel * 0.55, art.edge - 25);
  const dx = cuff.x - knuckle.x;
  const dy = cuff.y - knuckle.y;
  const length = Math.hypot(dx, dy) || 1;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = SLEEVE;
  ctx.lineWidth = 62 * scale;
  ctx.beginPath();
  ctx.moveTo(cuff.x, cuff.y);
  ctx.lineTo(cuff.x + (dx / length) * 600, cuff.y + (dy / length) * 600);
  ctx.stroke();
  ctx.restore();
  const image = pics.hands.get(id);
  if (!ready(image)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.scale(1, flip);
  ctx.drawImage(image, -art.heel * scale, -art.edge * scale, art.w * scale, art.h * scale);
  ctx.restore();
}

/* ---------- drawing: places ---------- */

function drawStreet(): void {
  blit(pics.street, 0, 0, WORLD_W, WORLD_H);
}

/** Which picture of the shopkeeper: 0 neutral, 1 presenting, 2 unimpressed, 3 showing you out. */
function keeperPose(shop: Shop): number {
  if (game.mode === 'door') return 3;
  const respect = game.respect[shop.id];
  if (respect >= RESPECT.backRoom) return 1;
  if (respect <= 30) return 2;
  return 0;
}

/** Where the shopkeeper stands behind the counter (world px), and how big they are. */
const KEEPER_X = 160;
const KEEPER_FOOT = 335;
const KEEPER_W = 150;

function drawShopInside(): void {
  blit(pics.shop, 0, 0, WORLD_W, WORLD_H);
  const shop = game.shop;
  if (!shop) return;
  const image = pics.keepers.get(shop.id)?.[keeperPose(shop)];
  if (!ready(image)) return;
  const height = (KEEPER_W * image.naturalHeight) / image.naturalWidth;
  // a gentle breath, so they're not a cardboard cut-out
  const breathe = reduceMotion ? 0 : Math.sin(game.clock * 1.6) * 0.8;
  ctx.drawImage(
    image,
    KEEPER_X - KEEPER_W / 2,
    KEEPER_FOOT - height + breathe,
    KEEPER_W,
    height - breathe,
  );
}

/* ---------- drawing: the pieces ---------- */

function tracePoly(poly: readonly Pt[]): void {
  ctx.beginPath();
  poly.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
}

/** A peanut piece (inside its clip): Ariel's picture, turned to match its outline. */
function drawPeanut(piece: Piece): void {
  const look = piece.look;
  const art = look ? PEANUT_ART[look.art] : undefined;
  const picture = look ? pics.peanuts[look.art] : undefined;
  if (!look || !art || !ready(picture)) {
    drawFoam(piece);
    return;
  }
  ctx.save();
  ctx.rotate(look.turn);
  const width = art.w * PEANUT_SCALE;
  const height = art.h * PEANUT_SCALE;
  ctx.drawImage(picture, -width / 2, -height / 2, width, height);
  ctx.restore();
}

/** Styrofoam drawn in code, while the picture loads: off-white, lit from the top left. */
function drawFoam(piece: Piece): void {
  ctx.fillStyle = '#d9d2bd';
  ctx.fill();
  const centre = centroid(piece.poly);
  ctx.save();
  ctx.translate(-1.5, -1.5);
  tracePoly(piece.poly);
  ctx.fillStyle = '#f6f2e6';
  ctx.fill();
  ctx.restore();
  // the little bubbly dimples of expanded foam
  ctx.fillStyle = '#e4ddc8';
  for (let index = 0; index < 5; index++) {
    const angle = index * 2.4 + centre.x * 0.37;
    ctx.fillRect(
      centre.x + Math.cos(angle) * (3 + index),
      centre.y + Math.sin(angle) * (2 + index * 0.6),
      1.5,
      1.5,
    );
  }
}

function drawPieces(test: Test): void {
  const shape = test.obj.shape;
  const art = shape === 'peanut' ? null : OBJECT_ART[shape];
  const picture = shape === 'peanut' ? undefined : pics.objects.get(shape);
  ctx.save();
  ctx.translate(OBJ_X, OBJ_Y);
  ctx.rotate(test.angle);
  const place = (piece: Piece, shadow: boolean): void => {
    const centre = centroid(piece.poly);
    const hop = Math.sin(piece.bounce * Math.PI) * 4 * piece.bounce;
    ctx.translate(
      piece.shownX + centre.x + (shadow ? 3 : 0),
      piece.shownY + centre.y - (shadow ? -4 : hop),
    );
    ctx.rotate(piece.wobble);
    const squash = 1 + piece.bounce * 0.05;
    ctx.scale(squash, 1 / squash);
    ctx.translate(-centre.x, -centre.y);
  };
  for (const piece of test.pieces) {
    ctx.save();
    place(piece, true);
    tracePoly(piece.poly);
    ctx.fillStyle = '#00000033';
    ctx.fill();
    ctx.restore();
  }
  for (const piece of test.pieces) {
    ctx.save();
    place(piece, false);
    tracePoly(piece.poly);
    ctx.save();
    ctx.clip();
    if (art && picture) blit(picture, -art.w / 2, -art.h / 2, art.w, art.h);
    else drawPeanut(piece);
    ctx.restore();
    tracePoly(piece.poly);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#3a3a42';
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** The shopkeeper watching you: their respect meter and what they just muttered. */
function drawRespect(): void {
  const shop = game.shop;
  if (!shop) return;
  const respect = game.shownRespect;
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 100, WORLD_W, 16);
  // their face, watching
  const face = pics.keepers.get(shop.id)?.[keeperPose(shop)];
  ctx.fillStyle = shop.color;
  ctx.fillRect(4, 101, 15, 15);
  if (ready(face)) {
    const faceWidth = face.naturalWidth;
    ctx.drawImage(face, faceWidth * 0.3, 0, faceWidth * 0.4, faceWidth * 0.4, 5, 102, 13, 13);
  }
  txt(t('RESPECT'), 22, 105, '#c3ced8', 6);
  ctx.fillStyle = '#34445a';
  ctx.fillRect(70, 105, 120, 6);
  const real = game.respect[shop.id];
  // the part you just lost lingers red for a moment before the bar catches up
  if (real < respect) {
    ctx.fillStyle = '#ff7a6a';
    ctx.fillRect(70, 105, 1.2 * respect, 6);
  }
  ctx.fillStyle = real >= RESPECT.backRoom ? '#ffd257' : real > 30 ? '#8fd14f' : '#ff7a6a';
  ctx.fillRect(70, 105, 1.2 * Math.min(respect, real), 6);
  if (real > respect) {
    ctx.fillStyle = '#ffffffaa';
    ctx.fillRect(70 + 1.2 * respect, 105, 1.2 * (real - respect), 6);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(70 + 1.2 * RESPECT.door, 103, 1, 10);
  ctx.fillRect(70 + 1.2 * RESPECT.backRoom, 103, 1, 10);
  const remark = game.remark;
  if (remark) {
    ctx.save();
    ctx.globalAlpha = clamp(remark.timeLeft * 2, 0, 1);
    const sign = remark.delta > 0 ? '+' : '';
    if (remark.delta !== 0)
      txt(
        `${sign}${String(remark.delta)}`,
        WORLD_W - 8,
        105,
        remark.good ? '#8fd14f' : '#ff7a6a',
        6,
        'right',
      );
    // the bubble drops in from the meter
    const age = remark.life - remark.timeLeft;
    const drop = reduceMotion ? 0 : (1 - clamp(age / 0.15, 0, 1)) * -8;
    ctx.translate(0, drop);
    ctx.fillStyle = '#ffffffee';
    ctx.fillRect(8, 120, WORLD_W - 16, 16);
    ctx.fillRect(14, 117, 6, 3);
    txt(`"${remark.text}"`, WORLD_W / 2, 125, '#1a2230', 6, 'center');
    ctx.restore();
  } else {
    txt(shop.name, WORLD_W - 8, 105, '#c3ced8', 6, 'right');
  }
}

/** Text that pops: scaled about its centre by `s`. */
function popText(
  text: string,
  x: number,
  y: number,
  colour: string,
  size: number,
  scale: number,
  align: CanvasTextAlign = 'center',
): void {
  ctx.save();
  ctx.translate(x, y + size / 2);
  ctx.scale(scale, scale);
  txt(text, 0, -size / 2, colour, size, align);
  ctx.restore();
}

/* ---------- drawing: the frame ---------- */

function drawTrail(test: Test): void {
  if (!test.drag || test.drag.trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const outlinePoints = test.drag.trail;
  for (let index = 1; index < outlinePoints.length; index++) {
    const point = outlinePoints[index];
    const previous = outlinePoints[index - 1];
    if (!point || !previous) continue;
    const life = clamp(1 - (game.clock - point.time) / TRAIL_LIFE, 0, 1);
    ctx.strokeStyle = `rgba(255,255,255,${String(0.5 * life)})`;
    ctx.lineWidth = 1 + 3 * life;
    ctx.beginPath();
    ctx.moveTo(previous.x, previous.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  }
  ctx.restore();
}

/** A ring where your finger went down, so a tap always shows it landed. */
function drawTouch(): void {
  const touch = game.touch;
  if (!touch) return;
  const progress = 1 - touch.timeLeft / 0.3;
  ctx.save();
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(touch.x, touch.y, 5 + progress * 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The how-to ghost: a finger that swipes straight across the thing (or taps down on it). */
function drawHint(test: Test): void {
  const hint = game.hint;
  if (!hint || test.done) return;
  // aim at the piece nearest where they tapped
  let best: Pt = { x: OBJ_X, y: OBJ_Y };
  let bestD = Infinity;
  for (const piece of test.pieces) {
    const centre = toWorldPt(test, centroid(piece.poly), piece);
    const distance = Math.hypot(centre.x - hint.x, centre.y - hint.y);
    if (distance < bestD) {
      bestD = distance;
      best = centre;
    }
  }
  const half = HINT_TIME / 2;
  const phase = 1 - (hint.timeLeft % half) / half;
  const top = { x: best.x, y: best.y - 70 };
  const bottom = { x: best.x, y: best.y + 70 };
  const progress = reduceMotion ? 1 : clamp(phase * 1.4, 0, 1);
  const fingertip = { x: lerp(top.x, bottom.x, progress), y: lerp(top.y, bottom.y, progress) };
  ctx.save();
  ctx.globalAlpha = clamp(hint.timeLeft * 2, 0, 1) * 0.9;
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = '#ffd257';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(fingertip.x, fingertip.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // the arrowhead and the ghost fingertip
  ctx.fillStyle = '#ffd257';
  ctx.beginPath();
  ctx.moveTo(bottom.x, bottom.y + 6);
  ctx.lineTo(bottom.x - 5, bottom.y - 2);
  ctx.lineTo(bottom.x + 5, bottom.y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffffcc';
  ctx.beginPath();
  ctx.arc(fingertip.x, fingertip.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCut(test: Test): void {
  blit(pics.board, 0, 0, WORLD_W, WORLD_H);
  drawPieces(test);
  for (const crumb of game.crumbs) {
    ctx.fillStyle = crumb.colour;
    ctx.fillRect(crumb.x, crumb.y, crumb.size, crumb.size);
  }
  // the cut flash: a bright line with a soft glow
  if (game.flash) {
    const flash = game.flash;
    ctx.save();
    ctx.globalAlpha = clamp(flash.timeLeft / 0.25, 0, 1);
    ctx.lineCap = 'round';
    if (flash.hit) {
      ctx.strokeStyle = '#ffffff55';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(flash.start.x, flash.start.y);
      ctx.lineTo(flash.end.x, flash.end.y);
      ctx.stroke();
    }
    ctx.strokeStyle = flash.hit ? '#ffffff' : '#ffffff88';
    ctx.lineWidth = flash.hit ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(flash.start.x, flash.start.y);
    ctx.lineTo(flash.end.x, flash.end.y);
    ctx.stroke();
    ctx.restore();
  }
  // where the blade will go: the dashed line, running on past your finger by the carry
  const knife = game.knife;
  if (test.drag && !test.done) {
    const dragLen = Math.hypot(
      test.drag.end.x - test.drag.start.x,
      test.drag.end.y - test.drag.start.y,
    );
    if (dragLen >= TAP_MAX) {
      const line = bladeLine(test.drag.start, test.drag.end);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -game.clock * 30;
      ctx.strokeStyle = '#ffd257';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(line.start.x, line.start.y);
      ctx.lineTo(line.end.x, line.end.y);
      ctx.stroke();
      ctx.restore();
    }
  }
  drawTrail(test);
  drawTouch();
  drawHint(test);
  drawHand(knife.id, game.hand);

  // the brief: how many pieces, what of, and the clock
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 34, WORLD_W, 66);
  const testNumber = Math.min(game.session.length + 1, TESTS_PER_SESSION);
  txt(t('TEST {n}/{of}', { n: testNumber, of: TESTS_PER_SESSION }), 8, 40, '#9fd8ff', 7);
  txt(knife.name, WORLD_W - 8, 40, '#9fd8ff', 7, 'right');
  txt(t('CUT INTO {n}', { n: test.target }), WORLD_W / 2, 54, '#ffd257', 14, 'center');
  const how = t(knife.chop ? 'SWIPE ACROSS, OR TAP TO CHOP' : 'SWIPE ACROSS TO CUT');
  txt(
    `${t(test.obj.mat === 'daikon' ? 'DAIKON' : 'PACKING PEANUT')} · ${how}`,
    WORLD_W / 2,
    74,
    '#f4f1ea',
    6,
    'center',
  );
  const timeShare = test.time / test.timeMax;
  const hurry = test.time <= HURRY && !test.done;
  const pulse = hurry && !reduceMotion ? 0.5 + 0.5 * Math.sin(game.clock * 18) : 0;
  ctx.fillStyle = '#34445a';
  ctx.fillRect(10, 88, WORLD_W - 20, 6);
  ctx.fillStyle = timeShare > 0.3 ? '#8fd14f' : '#ff7a6a';
  ctx.fillRect(10, 88 - pulse, (WORLD_W - 20) * timeShare, 6 + pulse * 2);
  drawRespect();
  // the count, which pops when it changes
  const count = test.pieces.length;
  const over = count > test.target;
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 450, 200, 30);
  const colour = over ? '#ff7a6a' : count === test.target ? '#8fd14f' : '#f4f1ea';
  const toGo = test.target - count;
  const label = `${t('PIECES {n}/{of}', { n: count, of: test.target })}${toGo > 0 ? t('  {n} TO GO', { n: toGo }) : ''}`;
  const scale = 1 + Math.sin(game.countPop * Math.PI) * 0.25;
  ctx.save();
  ctx.translate(8, 459);
  ctx.scale(scale, scale);
  txt(label, 0, -4, colour, 8);
  ctx.restore();
  txt(t('CUTS {cuts} PAR {par}', { cuts: test.cuts, par: test.par }), 8, 468, '#c3ced8', 6);
  if (test.done) drawReview(test, test.done);
}

/** Splits `text` into lines of at most `width` letters, at spaces. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  // Japanese and Korean copy is spaced with narrow spaces; Japanese runs on with none at all
  const gap = text.includes('\u2005') ? '\u2005' : ' ';
  for (let word of text.split(gap)) {
    while (word.length > width) {
      if (line !== '') lines.push(line);
      line = '';
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    if (line !== '' && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line === '' ? word : `${line}${gap}${word}`;
  }
  if (line !== '') lines.push(line);
  return lines;
}

/**
 * The review after a test: where even cuts would have gone, each piece's share of its whole,
 * the verdict, what the keeper thought of each thing you did, and one tip to do better.
 */
function drawReview(test: Test, outcome: Outcome): void {
  const age = DONE_TIME - test.doneTime;
  // where even cuts go (daikon): dashed lines across it
  if (test.evenCuts.length > 0) {
    ctx.save();
    ctx.translate(OBJ_X, OBJ_Y);
    ctx.rotate(test.angle);
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = '#ffffffcc';
    ctx.lineWidth = 1;
    for (const x of test.evenCuts) {
      ctx.beginPath();
      ctx.moveTo(x, -62);
      ctx.lineTo(x, 62);
      ctx.stroke();
    }
    ctx.restore();
    txt(t('- - - EVEN CUTS'), OBJ_X, OBJ_Y - 76, '#ffffff', 6, 'center');
  }
  // each piece's share of its whole: green near an even share, red when far off
  const ideal = 100 / Math.max(1, test.pieces.length);
  for (const piece of test.pieces) {
    const where = toWorldPt(test, centroid(piece.poly), piece);
    const share = shareOf(test, piece);
    const close = Math.abs(share - ideal) <= ideal * 0.25;
    ctx.fillStyle = '#0e1116cc';
    ctx.fillRect(where.x - 13, where.y - 5, 26, 10);
    txt(`${String(share)}%`, where.x, where.y - 3, close ? '#8fd14f' : '#ff7a6a', 6, 'center');
  }
  // the card: verdict, the respect tally, the tip
  const tally = new Map<string, number>();
  for (const judgement of test.judged)
    tally.set(judgement.label, (tally.get(judgement.label) ?? 0) + judgement.delta);
  const tallyText = [...tally]
    .map(([label, delta]) => `${label.toUpperCase()} ${delta > 0 ? '+' : ''}${String(delta)}`)
    .join('  ');
  const tipLines = wrap(outcome.tip, 44);
  const tallyLines = wrap(`${t('RESPECT')}  ${tallyText}`, 50);
  const top = 352 - (tallyLines.length - 1) * 8;
  const height = 34 + tipLines.length * 9 + (tallyLines.length - 1) * 8;
  const slide = reduceMotion ? 0 : Math.max(0, 1 - age * 5) * 20;
  ctx.save();
  ctx.translate(0, slide);
  ctx.fillStyle = outcome.ok ? '#123a1cee' : '#4a1515ee';
  ctx.fillRect(8, top, WORLD_W - 16, height);
  ctx.strokeStyle = outcome.ok ? '#8fd14f' : '#ff7a6a';
  ctx.lineWidth = 1;
  ctx.strokeRect(8.5, top + 0.5, WORLD_W - 17, height - 1);
  const stamp = reduceMotion ? 1 : 1 + Math.max(0, 0.5 - age * 3);
  popText(
    outcome.ok ? t('EXACT!') : whyText(outcome.why),
    16,
    top + 5,
    outcome.ok ? '#8fd14f' : '#ff7a6a',
    9,
    stamp,
    'left',
  );
  if (outcome.ok) txt(`+${String(outcome.points)}`, WORLD_W - 16, top + 6, '#ffd257', 8, 'right');
  tallyLines.forEach((line, index) => {
    txt(line, 16, top + 19 + index * 8, '#c3ced8', 6);
  });
  const tipTop = top + 30 + (tallyLines.length - 1) * 8;
  tipLines.forEach((line, index) => {
    txt(line, 16, tipTop + index * 9, '#f4f1ea', 6);
  });
  ctx.restore();
  if (age > 0.6) txt(t('TAP TO GO ON'), WORLD_W / 2, top + height + 4, '#ffffffaa', 6, 'center');
}

export function draw(): void {
  ctx.save();
  if (game.shake > 0) ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
  const test = game.test;
  if (game.mode === 'cut' && test) drawCut(test);
  else if (game.mode === 'result' && test) drawCut(test);
  else if (game.mode === 'shop' || game.mode === 'door' || game.mode === 'result') drawShopInside();
  else drawStreet();
  for (const popup of game.pops) {
    ctx.globalAlpha = clamp(popup.timeLeft * 2, 0, 1);
    popText(
      popup.text,
      popup.x,
      popup.y,
      popup.colour,
      7,
      1 + Math.max(0, popup.timeLeft - (popup.life - 0.15)) * 3,
    );
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawHud();
}

let hudText = '';
function drawHud(): void {
  const score = String(Math.min(MAX_SCORE, Math.round(game.testPoints))).padStart(6, '0');
  const clock = game.mode === 'title' ? '' : hhmm(game.minutes);
  const next = `${score}|${clock}`;
  if (next === hudText) return;
  hudText = next;
  byId('score').textContent = score;
  byId('clock').textContent = clock;
}
