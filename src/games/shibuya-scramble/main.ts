// Shibuya Scramble. Built into one inline script by tools/build-games.mjs.
//
// Each round she crosses five lanes of crowd one tap at a time (a walker in her lane knocks her
// back a step), turns round on the photo spot, and he snaps her with a sweeping viewfinder. The
// walk signal runs out into a red light that wastes the shot. Six shots make the roll (seven
// once a streak of three earns an extra frame). Now and then a crow perches on a signal and
// then flies through the frame, and an omamori charm lies in one of the lanes (she can carry
// two, and each one left at the end of the roll scores). A weak shot can be retaken while the
// light lasts, and later rounds sometimes ask for two things in one shot (a combo request).
//
// The modules: config.ts (fixed numbers), state.ts (the one mutable `game` object), sprites.ts
// (the leads, the crowd, the cars), sfx.ts, screen.ts, backdrop.ts, people.ts, photos.ts and
// render.ts (drawing: they read `game`, never change the rules), scoring.ts (the scoring tables
// and the shot requests), and this file: the rules, input and menus (the only code that changes
// `game`, apart from the photo capture).
import { bestScore, levelLabel, onLevelPick, reportProgress, reportScore } from '../engine/arcade';
import { muteButton, unlockAudio } from '../engine/audio';
import { byId, canvasById, itemAt } from '../engine/dom';
import { clamp, lerp, prefersReducedMotion } from '../engine/draw';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import {
  AIM_Y,
  BACK_LANE_Y,
  CHARM_BANK,
  CHARM_CHANCE,
  CHARM_MAX,
  CHARM_SAFE,
  CROW_CHANCE,
  CROW_DIVE,
  CROW_PERCH,
  CROW_PERCH_Y,
  CROW_SPEED,
  EXTRA_STREAK,
  FRAME_H,
  FRAME_W,
  H,
  LANE_Y,
  LEVELS,
  RETAKE_BTN,
  RETAKE_GRACE,
  RETAKE_MIN,
  SHOTS,
  SPOT_STEP,
  SPOT_X,
  SPOT_Y,
  START_X,
  START_Y,
  SWEEP,
  W,
} from './config';
import type { Level } from './config';
import { t } from './i18n';
import { drawRoll } from './photos';
import { draw } from './render';
import {
  CLEAN_BONUS,
  COMBO_BONUS,
  CROW_BONUS,
  GRADES,
  MISSED,
  REQUEST_BONUS,
  SECOND_BONUS,
  STREAK_BONUS,
  STREAK_GRADE,
  liveClean,
  pickRequest,
  rankFor,
  requestMet,
} from './scoring';
import { canvas } from './screen';
import { music, resetMusic, sfx } from './sfx';
import { BURN_TIME, CARS, CROW_SIZE, PEDS, PED_COSPLAY } from './sprites';
import { game, isMoving, luck } from './state';
import type { Crow, Lane, Note, Pedestrian, Shot } from './state';

/* ================= rules, input and menus ================= */

const stage = byId('stage');
const elScore = byId('score');
const elTitle = byId('title');
const elOver = byId('over');
const reduceMotion = prefersReducedMotion();
const bestStore = bestScore('shibuya-scramble.best', ['shibuyascramble.best']);

let best = bestStore.read();
let level: Level = itemAt(LEVELS, 0);

/** A random element of `list`. */
function pick<T>(list: readonly T[]): T {
  return itemAt(list, Math.floor(Math.random() * list.length));
}

/* ---------- effects: floating text and particles ---------- */

/** Floating text, kept inside the screen (8px text is ~4px per character either side). */
function pop(x: number, y: number, text: string, color: string, life?: number): void {
  const half = 4 + text.length * 4;
  game.popups.push({
    // text too wide to fit is centred rather than clamped past the far edge
    x: half * 2 > W ? W / 2 : Math.max(half, Math.min(W - half, x)),
    y: y,
    text: text,
    color: color,
    life: life ?? 0.9,
  });
}

/** `count` sparks thrown up from (x, y), coloured in turn from `colors`. */
function burst(x: number, y: number, colors: readonly string[], count: number, up?: number): void {
  for (let index = 0; index < count; index++)
    game.particles.push({
      x: x,
      y: y,
      velocityX: (Math.random() - 0.5) * 70,
      velocityY: -Math.random() * (up ?? 60) - 10,
      life: 0.5 + Math.random() * 0.3,
      color: itemAt(colors, index % colors.length),
    });
}

/** `count` little hearts that float up around (x, y). */
function hearts(x: number, y: number, count: number): void {
  for (let index = 0; index < count; index++)
    game.particles.push({
      x: x + (Math.random() - 0.5) * 36,
      y: y + (Math.random() - 0.5) * 14,
      velocityX: (Math.random() - 0.5) * 24,
      velocityY: -25 - Math.random() * 35,
      life: 0.9 + Math.random() * 0.5,
      color: index % 2 !== 0 ? '#ff4a7a' : '#ff9ab8',
      heart: true,
    });
}

/* ---------- the crowd ---------- */

/** Distance to the next walker in a lane: the lanes she crosses get busier each round. */
function gapFor(lane: Lane): number {
  return lane.near
    ? (Math.max(34, 54 - 3 * game.round) + Math.random() * 44) * level.gaps
    : 26 + Math.random() * 34;
}

function newPed(x: number): Pedestrian {
  const kind = pick(PEDS);
  return { x: x, kind: kind, stride: Math.random() * 2, cosplay: itemAt(PED_COSPLAY, kind) };
}

/** Fresh lanes, already full of walkers. Lanes alternate direction. */
function fillLanes(): void {
  const speeds = [22, 17, 26, 15, 20],
    backSpeeds = [12, 16, 11];
  game.lanes = [];
  game.backLanes = [];
  for (const [index, laneY] of LANE_Y.entries())
    game.lanes.push({
      y: laneY,
      direction: index % 2 !== 0 ? -1 : 1,
      speed: itemAt(speeds, index),
      peds: [],
      gap: 0,
      near: true,
    });
  for (const [index, laneY] of BACK_LANE_Y.entries())
    game.backLanes.push({
      y: laneY,
      direction: index % 2 !== 0 ? 1 : -1,
      speed: itemAt(backSpeeds, index),
      peds: [],
      gap: 0,
      near: false,
    });
  for (const lane of game.lanes.concat(game.backLanes)) {
    for (let x = -10 + Math.random() * 30; x < W + 10; x += gapFor(lane)) lane.peds.push(newPed(x));
    lane.gap = gapFor(lane) * Math.random();
  }
}

/** Walks a lane on at `speedFactor` times its speed; drops walkers off screen and, if `spawn`, adds new ones. */
function updateLane(lane: Lane, deltaSeconds: number, speedFactor: number, spawn: boolean): void {
  const distance = lane.speed * speedFactor * deltaSeconds;
  for (const ped of lane.peds) ped.x += lane.direction * distance;
  lane.peds = lane.peds.filter(function (ped) {
    return ped.x > -12 && ped.x < W + 12;
  });
  if (spawn) {
    lane.gap -= distance;
    if (lane.gap <= 0) {
      lane.peds.push(newPed(lane.direction > 0 ? -10 : W + 10));
      lane.gap = gapFor(lane);
    }
  }
}

/* ---------- her walk ---------- */

/** Where she stands after `step` steps: the kerb, a point in lane `step`, or the photo spot. */
function stepPos(step: number): [number, number] {
  return step <= 0
    ? [START_X, START_Y]
    : step >= SPOT_STEP
      ? [SPOT_X, SPOT_Y]
      : [START_X + ((SPOT_X - START_X) * step) / SPOT_STEP, itemAt(LANE_Y, step - 1)];
}

/** Starts a straight walk to `to` taking `duration` seconds. */
function moveTo(to: [number, number], duration: number): void {
  game.move = {
    fromX: game.herX,
    fromY: game.herY,
    toX: to[0],
    toY: to[1],
    elapsed: 0,
    duration: duration,
  };
}

function stepOn(): void {
  game.stepIndex++;
  moveTo(stepPos(game.stepIndex), 0.11);
  sfx.step(game.stepIndex);
}

/** True if a walker in the lane she's standing in is close enough to bump her. */
function bumped(): boolean {
  const step = game.stepIndex;
  if (step < 1 || step > LANE_Y.length || game.invincible > 0) return false;
  for (const ped of itemAt(game.lanes, step - 1).peds)
    if (Math.abs(ped.x - game.herX) < 6.5) return true;
  return false;
}

/** Knocked back a step: briefly stunned, then briefly safe. */
function knockBack(): void {
  game.stepIndex--;
  moveTo(stepPos(game.stepIndex), 0.15);
  game.stunned = 0.35;
  game.invincible = 1.2;
  game.queuedTap = false;
  sfx.bump();
  if (!reduceMotion) game.shake = 0.15;
  pop(game.herX, game.herY - 42, t('SUMIMASEN!'), '#ff7a8a');
  burst(game.herX, game.herY - 14, ['#fff', '#ffb0a0'], 6, 70);
}

/* ---------- the omamori charm ---------- */

/** A few gold sparks in a fixed ring (no Math.random: the crowd's sequence stays as it was). */
function charmSparkle(x: number, y: number): void {
  for (let spark = 0; spark < 6; spark++)
    game.particles.push({
      x: x,
      y: y,
      velocityX: Math.cos(spark * 1.047) * 40,
      velocityY: Math.sin(spark * 1.047) * 30 - 40,
      life: 0.6,
      color: spark % 2 !== 0 ? '#ffd84a' : '#fff6e6',
    });
}

/** She steps onto the charm and keeps it for a bump or photobomb (or the end of the roll). */
function collectCharm(): void {
  game.charm++;
  game.charmStep = 0;
  game.charmPose = 0.6;
  sfx.chime();
  pop(game.herX, game.herY - 42, t('OMAMORI!'), '#ffd84a');
  charmSparkle(game.herX, game.herY - 10);
}

/** The charm takes a bump for her: she keeps her step and is briefly safe. */
function charmSavesBump(): void {
  game.charm--;
  burnCharm();
  game.invincible = CHARM_SAFE;
  sfx.chime();
  pop(game.herX, game.herY - 42, t('SAVED!'), '#ffd84a');
  charmSparkle(game.herX, game.herY - 20);
}

/** The used charm goes up in flames beside her. */
function burnCharm(): void {
  game.burn = { x: game.herX + 10, y: game.herY - 14, elapsed: 0 };
}

/* ---------- the crow ---------- */

/** A crow for this round: it lands on either signal after 1-4 s (sooner on a short light). */
function newCrow(): Crow {
  const right = luck() < 0.5;
  return {
    state: 'wait',
    elapsed: 0,
    waitSeconds: 1 + luck() * clamp(game.lightTime - 6, 0, 3),
    direction: right ? -1 : 1, // it flies away from its signal, across the frame
    x: right ? 140 : 6, // on top of the signal boxes (see drawStreetFront)
    y: CROW_PERCH_Y,
    perchY: CROW_PERCH_Y,
    flightY: AIM_Y - 26 + luck() * 6, // its frame's top on its flight line, through the viewfinder band
  };
}

/**
 * The crow waits and perches only while the light is green, then hops off with a caw, swoops down
 * to its flight line and flies off the far side of the screen. It doesn't come back that round.
 */
function updateCrow(deltaSeconds: number): void {
  const crow = game.crow;
  if (!crow || (crow.state !== 'fly' && game.phase !== 'cross' && game.phase !== 'aim')) return;
  crow.elapsed += deltaSeconds;
  if (crow.state === 'wait') {
    if (crow.elapsed >= crow.waitSeconds) {
      crow.state = 'perch';
      crow.elapsed = 0;
    }
  } else if (crow.state === 'perch') {
    if (crow.elapsed >= CROW_PERCH) {
      crow.state = 'fly';
      crow.elapsed = 0;
      sfx.caw();
      pop(crow.x + CROW_SIZE / 2, crow.perchY + 4, t('KAA!'), '#c8ccd8');
    }
  } else {
    // a little hop up off the signal, then a swoop down to the flight line
    const progress = Math.min(1, crow.elapsed / CROW_DIVE);
    crow.x += crow.direction * CROW_SPEED * deltaSeconds;
    crow.y =
      crow.perchY +
      (crow.flightY - crow.perchY) * progress * progress -
      8 * progress * (1 - progress);
    if (crow.x < -CROW_SIZE - 2 || crow.x > W + 2) game.crow = null;
  }
}

const CROW_MARGIN = 4;

/**
 * True if the flying crow is well inside a viewfinder centred at (frameX, frameY): its middle at
 * least CROW_MARGIN px in from every edge, so most of it is in the photo even after the one frame
 * it flies on between the snap and the capture.
 */
function crowInFrame(frameX: number, frameY: number): boolean {
  const crow = game.crow;
  return (
    !!crow &&
    crow.state === 'fly' &&
    Math.abs(crow.x + CROW_SIZE / 2 - frameX) <= FRAME_W / 2 - CROW_MARGIN &&
    Math.abs(crow.y + CROW_SIZE / 2 - frameY) <= FRAME_H / 2 - CROW_MARGIN
  );
}

/* ---------- the viewfinder ---------- */

/** The viewfinder's sweep speed in px/s: faster each round and on harder levels. */
function finderSpeed(): number {
  return (48 + 8 * game.round) * level.aim;
}

function startAiming(): void {
  game.phase = 'aim';
  // start a quarter-period before the sweep's left end, so it first swings in from the left
  game.aimTime = (0.75 * 4 * SWEEP) / finderSpeed();
  game.queuedTap = false;
  pop(SPOT_X, SPOT_Y + 14, t('TAP TO SNAP!'), '#ffd84a', 1.1);
}

/** Sweeps the viewfinder side to side (a triangle wave); from round 5 it also bobs up and down. */
function updateAim(deltaSeconds: number): void {
  game.aimTime += deltaSeconds;
  // how far through one full swing (0..1), and the triangle wave it makes (-1..1)
  const cycle = ((game.aimTime * finderSpeed()) / (4 * SWEEP)) % 1,
    triangle = cycle < 0.25 ? 4 * cycle : cycle < 0.75 ? 2 - 4 * cycle : 4 * cycle - 4;
  game.finderX = SPOT_X + SWEEP * triangle;
  game.finderY =
    AIM_Y + (game.round >= 4 ? Math.sin(game.aimTime * 1.3) * (1.5 + 1.5 * (game.round - 3)) : 0);
}

/** Takes the photo: grade it on framing, then the crowd, then the time left. */
function snap(): void {
  const frameX = game.finderX,
    frameY = game.finderY,
    offCentre = Math.sqrt(
      (frameX - SPOT_X) * (frameX - SPOT_X) + (frameY - AIM_Y) * (frameY - AIM_Y),
    ),
    request = game.request;
  const { base, grade } = GRADES.find((entry) => offCentre <= entry.within) ?? MISSED;
  // the two lanes nearest the spot are in the picture: a walker right in front of her photobombs,
  // and any walker inside the frame spoils a clean shot
  let bomb = false,
    points = base;
  for (const lane of [itemAt(game.lanes, 3), itemAt(game.lanes, 4)])
    for (const ped of lane.peds) if (Math.abs(ped.x - SPOT_X) < 6) bomb = true;
  // a charm she carries wards off the photobomb (and is used up)
  const charmed = bomb && base > 0 && game.charm > 0; // (refunded if the shot is retaken)
  if (charmed) {
    bomb = false;
    burnCharm();
    game.charm--;
  }
  const clean = liveClean(frameX),
    notes: Note[] = [],
    gotRequest = base > 0 && request !== null && requestMet(request, frameX, clean && !bomb),
    gotCrow = base > 0 && crowInFrame(frameX, frameY);
  if (base !== 0) {
    if (bomb) points = Math.round(points / 2);
    else if (clean) points += CLEAN_BONUS;
    points += Math.ceil(game.timeLeft) * SECOND_BONUS;
  }
  if (charmed) notes.push([t('CHARM SAVED IT'), '#ffd84a']);
  else if (bomb && base !== 0) notes.push([t('PHOTOBOMB!'), '#ff7a8a']);
  else if (clean && base !== 0) notes.push([t('CLEAN SHOT'), '#8fd14f']);
  if (gotRequest) {
    const bonus = 'parts' in request ? COMBO_BONUS : REQUEST_BONUS;
    points += bonus;
    notes.push([`${request.short}! +${String(bonus)}`, '#4aa3ff']);
  }
  if (gotCrow) {
    points += CROW_BONUS;
    notes.push([t('KAA-MEO! +{n}', { n: CROW_BONUS }), '#c8ccd8']);
    pop(frameX, frameY - 26, t('KAA!'), '#c8ccd8');
    sfx.caw();
  }
  // the streak: NICE or better without a photobomb, shot after shot
  const streakBefore = game.streak,
    shotsBefore = game.shots;
  if (base >= STREAK_GRADE && !bomb) {
    game.streak++;
    if (game.streak > 1) {
      points += STREAK_BONUS * (game.streak - 1);
      notes.push([
        t('STREAK x{n} +{bonus}', { n: game.streak, bonus: STREAK_BONUS * (game.streak - 1) }),
        '#ff9ab8',
      ]);
    }
    // the first long enough streak on the roll earns one more shot
    if (game.streak >= EXTRA_STREAK && game.shots === SHOTS) {
      game.shots = SHOTS + 1;
      notes.push([t('EXTRA FRAME!'), '#3aff7a']);
      pop(W / 2, 48, t('EXTRA FRAME!'), '#3aff7a', 1); // above the polaroid
    }
  } else {
    if (game.streak > 1) notes.push([t('STREAK LOST'), '#8a8aa0']);
    game.streak = 0;
  }
  game.score += points;
  const shot: Shot = {
    x: frameX,
    y: frameY,
    grade: grade,
    points: points,
    bomb: bomb && base > 0,
    clean: clean && !bomb && base > 0,
    base: base,
    age: 0, // seconds since the snap
    image: null, // filled in by capturePhoto on the next frame
    purikura: base >= 300 && clean && !bomb,
    notes: notes,
    // a weak shot can be thrown away (see retake) once a round, with enough light left
    retake: (base < STREAK_GRADE || bomb) && game.timeLeft >= RETAKE_MIN && !game.retaken,
    streakBefore: streakBefore, // what a retake puts back
    charmed: charmed,
    crow: gotCrow,
    shotsBefore: shotsBefore,
  };
  game.shot = shot;
  photoEggs(shot);
  game.photos.push(shot);
  game.captureShot = true;
  game.phase = 'result';
  if (!reduceMotion) game.flash = 0.3;
  sfx.shutter();
  if (base >= 300 && !bomb) {
    sfx.perfect();
    hearts(SPOT_X, SPOT_Y - 24, 10);
  } else if (base >= 100 && !bomb) sfx.good();
  else sfx.meh();
  updateHud();
}

/**
 * Throws the weak shot away: its points, its place on the roll and its effect on the streak are
 * undone (a charm it used stays used), and he aims again with the light running on from where it
 * stopped. Only once a round.
 */
function retake(): void {
  const shot = game.shot;
  if (!shot) return;
  game.score -= shot.points;
  game.photos.pop();
  game.streak = shot.streakBefore;
  game.shots = shot.shotsBefore;
  if (shot.charmed) game.charm++; // the charm went on a shot that's being thrown away
  game.retaken = true;
  game.shot = null;
  game.captureShot = false;
  game.peace = 0; // the stranger's peace sign was for the discarded shot
  game.flash = 0;
  game.popups = []; // the discarded shot's KAA! and friends
  game.phase = 'aim';
  game.queuedTap = false;
  sfx.retake();
  pop(SPOT_X, SPOT_Y + 14, t('RETAKE!'), '#3aff7a', 1.1);
  updateHud();
}

/**
 * The photo Easter eggs, decided at the snap so they're in the picture: a stranger's peace sign,
 * a photo-booth sticker frame, and the dog statue wagging its tail. They never change the score.
 * (The luck draw always happens, to keep the stream simple.)
 */
function photoEggs(shot: Shot): void {
  const peaceRoll = luck(),
    framed = shot.base > 0 && !shot.bomb;
  if (framed && peaceRoll < 0.2) {
    game.peace = 1.6;
    shot.notes.push([t('PEACE!'), '#ffd84a']);
  }
  if (shot.purikura) shot.notes.push([t('PURIKURA!'), '#ff9ab8']);
  if (shot.base >= 300 && !shot.bomb) {
    game.hachiko = 1.6;
    pop(10, 206, t('WAN!'), '#ffd84a', 1.2);
    hearts(10, 204, 1);
  }
}

/* ---------- rounds ---------- */

function startGame(): void {
  unlockAudio();
  game.screen = 'play';
  game.score = 0;
  game.round = 0;
  game.shots = SHOTS;
  game.photos = [];
  game.popups = [];
  game.particles = [];
  game.cars = [];
  resetMusic();
  game.flash = 0;
  game.shot = null;
  game.herX = START_X;
  game.herY = START_Y;
  game.move = null;
  game.streak = 0;
  game.lastRequest = null;
  game.crow = null;
  game.charmStep = 0;
  game.charm = 0;
  game.charmPose = 0;
  game.burn = null;
  game.peace = 0;
  game.hachiko = 0;
  game.replay = 0;
  game.replayImage = null;
  elTitle.hidden = true;
  elOver.hidden = true;
  fillLanes();
  startRound();
  updateHud();
}

function startRound(): void {
  game.phase = 'cross';
  game.stepIndex = 0;
  game.queuedTap = false;
  game.stunned = 0;
  game.invincible = 0;
  game.shot = null;
  game.retaken = false;
  game.cars = [];
  // (never under 5 s, even for the extra frame on the hardest level)
  game.lightTime = Math.max(5, 14 - game.round - level.lightCut);
  game.timeLeft = game.lightTime;
  game.lastSec = 0;
  if (game.herX !== START_X || game.herY !== START_Y) moveTo(stepPos(0), 0.25);
  pickRequest();
  // after the first round, maybe a crow, and maybe a charm in one of the lanes
  game.crow = game.round > 0 && luck() < CROW_CHANCE ? newCrow() : null;
  game.charmStep =
    game.round > 0 && game.charm < CHARM_MAX && luck() < CHARM_CHANCE
      ? 1 + Math.floor(luck() * LANE_Y.length)
      : 0;
  pop(W / 2, 120, t('SHOT {n}/{of}', { n: game.round + 1, of: game.shots }), '#fff6e6', 1.2);
}

function nextRound(): void {
  const wasRed = game.phase === 'red',
    shot = game.shot;
  // Easter egg: a GREAT or PERFECT photo goes up on the big screen for a few seconds
  if (shot?.image && shot.base >= 200 && !shot.bomb) {
    game.replay = 3;
    game.replayImage = shot.image;
  }
  game.round++;
  reportProgress(game.round, game.shots);
  game.crow = null;
  if (game.round >= game.shots) {
    gameOver();
    return;
  }
  if (wasRed) fillLanes(); // the traffic scattered the crowd
  startRound();
}

/** The walk signal ran out: she runs back to the kerb, the shot is wasted, taxis race through. */
function redLight(): void {
  game.phase = 'red';
  game.redTime = 2.8;
  game.stepIndex = 0;
  game.queuedTap = false;
  game.photos.push({ image: null, points: 0, grade: 'RED' });
  game.streak = 0;
  game.crow = null; // scared off by the traffic
  game.charmStep = 0;
  moveTo(stepPos(0), 0.35);
  sfx.honk();
  if (!reduceMotion) game.shake = 0.3;
  pop(W / 2, 128, t('RED LIGHT!'), '#ff4a5e', 1.6);
  pop(W / 2, 140, t('SHOT WASTED'), '#ff7a8a', 1.6);
  game.cars = [
    { x: -380, y: 136, velocity: 320, sprite: CARS[0] },
    { x: -520, y: 150, velocity: 320, sprite: CARS[2] },
    { x: W + 420, y: 184, velocity: -320, sprite: CARS[1] },
    { x: W + 590, y: 198, velocity: -320, sprite: CARS[0] },
  ];
}

function gameOver(): void {
  game.screen = 'over';
  game.overDelay = 0.5;
  sfx.over();
  // each charm still carried is banked, before the level multiplier
  const bank = game.charm * CHARM_BANK;
  game.score += bank;
  const base = game.score;
  game.score = Math.round(game.score * level.m);
  updateHud();
  byId('bank').textContent =
    bank !== 0 ? t('OMAMORI x{n} +{bonus}', { n: game.charm, bonus: bank }) : '';
  elOver.classList.toggle('banked', bank > 0);
  byId('mode').textContent = levelLabel(level, base);
  reportScore(game.score);
  if (game.score > best) {
    best = game.score;
    bestStore.save(best);
  }
  byId('final').textContent = String(game.score);
  byId('rank').textContent = rankFor(game.score);
  byId('best').textContent = String(best);
  drawRoll(canvasById('roll'), game.photos);
}

/* ---------- update ---------- */

function updateCrowd(deltaSeconds: number): void {
  const playing = game.screen === 'play',
    clearing = playing && game.phase === 'red', // walkers hurry off the road
    speedFactor = clearing ? 8 : playing ? (1 + 0.06 * game.round) * level.crowd : 1;
  for (const lane of game.lanes) updateLane(lane, deltaSeconds, speedFactor, !clearing);
  for (const lane of game.backLanes) updateLane(lane, deltaSeconds, clearing ? 8 : 1, !clearing);
}

function updateWalk(deltaSeconds: number): void {
  const move = game.move;
  if (!move) return;
  move.elapsed = Math.min(move.duration, move.elapsed + deltaSeconds);
  const progress = move.elapsed / move.duration;
  game.herX = lerp(move.fromX, move.toX, progress);
  game.herY = lerp(move.fromY, move.toY, progress);
  if (progress >= 1) game.move = null;
}

/** The round's rules, while playing: the signal, the crossing, the aim, the result. */
function updateRound(deltaSeconds: number): void {
  music(deltaSeconds, game.round);
  if (game.phase === 'cross' || game.phase === 'aim') {
    game.timeLeft -= deltaSeconds;
    const wholeSeconds = Math.ceil(game.timeLeft);
    if (wholeSeconds !== game.lastSec) {
      game.lastSec = wholeSeconds;
      if (wholeSeconds <= 3 && wholeSeconds > 0) sfx.tick();
    }
    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      redLight();
    }
  }
  // she's only checked between steps
  if (game.phase === 'cross' && !isMoving()) {
    if (bumped()) {
      if (game.charm !== 0) charmSavesBump();
      else knockBack();
    } else {
      if (game.charmStep !== 0 && game.stepIndex === game.charmStep) collectCharm();
      if (game.stepIndex >= SPOT_STEP) startAiming();
      else if (game.queuedTap && game.stunned <= 0) {
        game.queuedTap = false;
        stepOn();
      }
    }
  }
  if (game.phase === 'aim') updateAim(deltaSeconds);
  updateCrow(deltaSeconds);
  if (game.phase === 'result' && game.shot) {
    game.shot.age += deltaSeconds;
    if (game.shot.age > 2.4) nextRound();
  } else if (game.phase === 'red') {
    game.redTime -= deltaSeconds;
    if (game.redTime <= 0) nextRound();
  }
}

function updateEffects(deltaSeconds: number): void {
  for (const car of game.cars) car.x += car.velocity * deltaSeconds;
  game.stunned = Math.max(0, game.stunned - deltaSeconds);
  game.invincible = Math.max(0, game.invincible - deltaSeconds);
  game.flash = Math.max(0, game.flash - deltaSeconds);
  game.shake = Math.max(0, game.shake - deltaSeconds);
  game.peace = Math.max(0, game.peace - deltaSeconds);
  game.charmPose = Math.max(0, game.charmPose - deltaSeconds);
  if (game.burn) {
    game.burn.elapsed += deltaSeconds;
    if (game.burn.elapsed >= BURN_TIME) game.burn = null;
  }
  game.hachiko = Math.max(0, game.hachiko - deltaSeconds);
  game.replay = Math.max(0, game.replay - deltaSeconds);
  for (const particle of game.particles) {
    particle.velocityY += (particle.heart === true ? 20 : 260) * deltaSeconds; // hearts float, sparks fall
    particle.x += particle.velocityX * deltaSeconds;
    particle.y += particle.velocityY * deltaSeconds;
    particle.life -= deltaSeconds;
  }
  game.particles = game.particles.filter(function (particle) {
    return particle.life > 0;
  });
  for (const popup of game.popups) {
    popup.y -= 14 * deltaSeconds;
    popup.life -= deltaSeconds;
  }
  game.popups = game.popups.filter(function (popup) {
    return popup.life > 0;
  });
}

function update(deltaSeconds: number): void {
  game.time += deltaSeconds;
  updateCrowd(deltaSeconds);
  updateWalk(deltaSeconds);
  if (game.screen === 'play') updateRound(deltaSeconds);
  if (game.screen === 'over' && game.overDelay > 0) {
    game.overDelay -= deltaSeconds;
    if (game.overDelay <= 0) elOver.hidden = false;
  }
  updateEffects(deltaSeconds);
}

/* ---------- input and menus ---------- */

function updateHud(): void {
  elScore.textContent = String(game.score).padStart(6, '0');
}

/** True if the world point (x, y) is on the RETAKE button, while it's showing. */
function onRetakeButton(x: number, y: number): boolean {
  const shot = game.shot,
    button = RETAKE_BTN;
  return (
    game.phase === 'result' &&
    !!shot &&
    shot.retake &&
    shot.age > RETAKE_GRACE &&
    x >= button.x &&
    x <= button.x + button.width &&
    y >= button.y - 2 &&
    y <= button.y + button.height + 2
  );
}

/** One tap: step, snap, or move on from the result, depending on the phase. */
function tap(): void {
  if (game.screen !== 'play') return;
  if (game.phase === 'cross') {
    if (game.stunned > 0) {
      sfx.nope();
      return;
    }
    if (isMoving()) {
      game.queuedTap = true;
      return;
    }
    if (game.stepIndex < SPOT_STEP) stepOn();
  } else if (game.phase === 'aim') snap();
  else if (game.phase === 'result' && game.shot) {
    if (game.shot.age > 0.7) nextRound();
  }
}

const toggleMute = muteButton(byId('mute'));
stage.addEventListener('pointerdown', function (event) {
  // the RETAKE button takes a deliberate tap on it; a tap anywhere else keeps the shot
  const at = worldPoint(canvas, event, W, H);
  if (onRetakeButton(at.x, at.y)) retake();
  else tap();
});
window.addEventListener('keydown', function (event) {
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    if (event.repeat) return;
    if (game.screen === 'title' || (game.screen === 'over' && game.overDelay <= 0)) startGame();
    else tap();
  } else if (event.key === 'm' || event.key === 'M') toggleMute();
  else if ((event.key === 'r' || event.key === 'R') && onRetakeButton(RETAKE_BTN.x, RETAKE_BTN.y))
    retake();
});
onLevelPick(LEVELS, function (picked) {
  level = picked;
  startGame();
});
byId('levels').addEventListener('click', function () {
  game.screen = 'title';
  elOver.hidden = true;
  elTitle.hidden = false;
});
byId('again').addEventListener('click', startGame);

fillLanes();
updateHud();
startLoop(update, draw);
