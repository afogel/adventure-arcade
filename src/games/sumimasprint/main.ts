// Sumimasprint. Built into one inline script by tools/build-games.mjs.
//
// A top-down street runner: she walks up the pavement on her own, and the player steers her
// through the crowd to the station before the train leaves. People walking towards her bump
// her (a quick bow keeps half the combo); slow walkers ahead hold her up until she gets round
// them; brushing past someone without touching builds the combo multiplier. At each crossing
// the walk signal decides: wait at the kerb with everyone else, or dash across through the
// taxis (unless the police box is watching). Reaching a crossing just as it turns green is a
// GREEN WAVE. Coins, onigiri (a full dash) and clocks (+5 s) lie about; parked bikes, poles,
// roadworks and vending machines (stop at one for a drink and maybe a free one) are in the way.
//
// The Easter egg: sometimes a Chabad mobile is parked by a side alley. Walk into the rabbi and
// the game pauses for him to ask whether you lit candles. Lighting costs 4 s of clock and pays
// 500 points and 15 s of GLOW, which doubles every point.
//
// The street is a column of 160x37 strips cut from the stage's tile sheet, and she and the crowd
// are cut from their own sheets (see tools/build_sumimasprint.py). The taxis are Shibuya
// Scramble's.
//
// Every position "along" the street is measured in world pixels up from the start line.
//
// The modules: config.ts (the numbers and the stages), state.ts (the one mutable `game` object,
// the held input, and the questions asked of them), screen.ts (the canvas), sprites.ts, sfx.ts,
// render.ts and cutscene.ts (drawing: they read `game`, never change the rules), crowd.ts (the
// walkers), and this file: the rules, input and menus.
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { byId, need } from '../engine/dom';
import { clamp, orDefault } from '../engine/draw';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import {
  reportProgress,
  reportScore,
  bestScore,
  onLevelPick,
  levelLabel,
  stored,
} from '../engine/arcade';
import { t } from './i18n';
import {
  ATARI,
  BOW_WINDOW,
  BUMP_BACK,
  BUMP_STUN,
  CANDLE_COST,
  CAR_STUN,
  CHABAD_CHANCE,
  CLOCK_BONUS,
  COMBO_STEP,
  DASH,
  DEED_BONUS,
  DRAFT_GAP,
  DRAFT_SPEED,
  FREE_DASH,
  GLOW,
  HELP_TIME,
  LEFT,
  LEVELS,
  MENSCH,
  PASS_CLOSE,
  PASS_NEAR,
  POINTS,
  RIGHT,
  SAFE,
  STAMINA,
  STAMINA_BACK,
  STEER,
  STOP_TO_BUY,
  STRIP,
  STRIP_HEIGHT,
  TAXI_SPEED,
  TAXI_WIDTH,
  WALK,
  WAVE_WINDOW,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config';
import { fillCrowd, spawnCrossingCrowd, updateCrowd } from './crowd';
import { AFTER, CHOICES, SCENE, candlesLit, isBeat } from './cutscene';
import { draw } from './render';
import { canvas } from './screen';
import { sfx } from './sfx';
import {
  RUNNER_KEY,
  game,
  input,
  layout,
  lightOf,
  multiplier,
  nextCrossing,
  roadAt,
  screenY,
} from './state';
import type { Choice, Game, HeldKey, Item, Pedestrian, Prop } from './state';

const BEST_KEY = 'sumimasprint.best';

/* ================= rules, input and menus ================= */

const stage = byId('stage');
const scoreElement = byId('score');
const titleElement = byId('title');
const overElement = byId('over');
const bestStore = bestScore(BEST_KEY);
let best = bestStore.read();

/** Points for something worth `base`: times the combo, and doubled while she glows. */
function gain(base: number): number {
  return base * multiplier() * (game.glow > 0 ? 2 : 1);
}

function addPoints(points: number): void {
  game.score += points;
  updateHud();
}

/** A floating message at (x, y), kept on screen, for `life` seconds. */
function pop(
  x: number,
  y: number,
  text: string,
  color: string,
  life?: number,
  size?: number,
): void {
  const half = text.length * 2.5 + 2;
  game.popups.push({
    x: clamp(x, half, WORLD_WIDTH - half),
    y,
    text,
    color,
    life: orDefault(life, 0.9),
    size,
  });
}

/** `count` sparks thrown up from (x, y), in the given colours by turn. */
function burst(x: number, y: number, colors: readonly string[], count: number): void {
  for (let index = 0; index < count; index++)
    game.particles.push({
      x,
      y,
      velocityX: (Math.random() - 0.5) * 60,
      velocityY: -Math.random() * 50 - 10,
      life: 0.4 + Math.random() * 0.3,
      color: need(colors[index % colors.length], 'colour'),
    });
}

/* ---------- traffic ---------- */

function updateTraffic(deltaSeconds: number): void {
  for (const crossing of game.street.crossings) {
    const light = lightOf(crossing);
    const near = Math.abs(crossing.from - game.along) < WORLD_HEIGHT;
    // taxis run while the walkers wait, in two lanes, one each way
    if (near && light.state === 'red' && light.since > 0.8) {
      crossing.untilCar = crossing.untilCar - deltaSeconds;
      if (crossing.untilCar <= 0) {
        crossing.untilCar = 0.9 + Math.random() * 1.1;
        const east = Math.random() < 0.5;
        const span = crossing.to - crossing.from;
        game.cars.push({
          along: crossing.from + span * (east ? 0.3 : 0.7),
          x: east ? -TAXI_WIDTH : WORLD_WIDTH + TAXI_WIDTH,
          speed: east ? TAXI_SPEED : -TAXI_SPEED,
          kind: Math.floor(Math.random() * 3),
        });
      }
    }
    // the crowd across the road crosses on green (the moment the light's green time restarts)
    if (
      near &&
      light.state === 'green' &&
      crossing.lastSince !== undefined &&
      light.since < crossing.lastSince
    )
      spawnCrossingCrowd(crossing);
    if (near && light.state === 'green' && light.since < 0.1 && (crossing.lastSince ?? 0) > 0.1)
      sfx.chirp();
    crossing.lastSince = light.state === 'green' ? light.since : 99;
  }
  for (const car of game.cars) car.x += car.speed * deltaSeconds;
  game.cars = game.cars.filter(function (car) {
    return car.x > -TAXI_WIDTH * 2 && car.x < WORLD_WIDTH + TAXI_WIDTH * 2;
  });
}

/* ---------- her ---------- */

function bump(by: 'car' | 'ped'): void {
  sfx.bump();
  game.bumps++;
  game.shake = 0.15;
  game.stunned = by === 'car' ? CAR_STUN : BUMP_STUN;
  game.safe = SAFE + game.stunned;
  game.savedCombo = Math.floor(game.combo / 2);
  game.bowWindow = game.combo >= 2 && by !== 'car' ? BOW_WINDOW : 0;
  if (game.combo > 0) pop(game.x, screenY(game.along) - 36, t('COMBO LOST'), '#ff7a8a');
  game.combo = 0;
  if (by === 'car') {
    sfx.honk();
    const road = roadAt(game.along);
    if (road !== undefined) game.along = road.from - 3; // back to the kerb
    pop(game.x, screenY(game.along) - 44, t('HONK!'), '#ff4a4a', 1.1, 8);
  } else game.along = Math.max(0, game.along - BUMP_BACK);
  burst(game.x, screenY(game.along) - 14, ['#fff6e6', '#ff7a8a'], 6);
}

/** A bow straight after a bump: "sumimasen!" keeps half the combo. */
function bow(): void {
  if (game.bowWindow <= 0) return;
  sfx.bow();
  game.bows++;
  game.combo = game.savedCombo;
  game.bowWindow = 0;
  game.bowPose = 0.35;
  addPoints(POINTS.bow);
  pop(game.x, screenY(game.along) - 40, t('SUMIMASEN!'), '#ffd84a', 1);
}

/** Feet boxes overlap: close enough sideways and in depth. */
function touching(ped: Pedestrian): boolean {
  return Math.abs(ped.x - game.x) < (ped.wide + 7) / 2 && Math.abs(ped.along - game.along) < 4;
}

function isProp(obstacle: Pedestrian | Prop): obstacle is Prop {
  return 'type' in obstacle;
}

function updateHer(deltaSeconds: number): void {
  game.stunned = Math.max(0, game.stunned - deltaSeconds);
  game.safe = Math.max(0, game.safe - deltaSeconds);
  game.bowWindow = Math.max(0, game.bowWindow - deltaSeconds);
  game.bowPose = Math.max(0, game.bowPose - deltaSeconds);
  game.helping = Math.max(0, game.helping - deltaSeconds);
  if (game.stunned > 0 || game.helping > 0) return;

  // steering: the finger's x, or the arrow keys
  let steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (input.pointer !== null) {
    const gap = input.pointer.x - game.x;
    steer = Math.abs(gap) < 1.5 ? 0 : clamp(gap / 6, -1, 1);
  }
  const previousX = game.x;
  game.x = clamp(game.x + steer * STEER * deltaSeconds, LEFT, RIGHT);
  // props are solid: she can't sidestep into one she's level with
  for (const prop of game.props) {
    if (Math.abs(prop.along - game.along) < 3 && Math.abs(prop.x - game.x) < (prop.wide + 7) / 2) {
      game.x = previousX;
      break;
    }
  }

  // dashing, while stamina lasts (or for free after a lucky vending machine)
  game.freeDash = Math.max(0, game.freeDash - deltaSeconds);
  const wantDash = input.up || input.pointer?.dash === true;
  game.dashing = wantDash && (game.stamina > 0 || game.freeDash > 0);
  if (game.dashing && game.freeDash <= 0) game.stamina = Math.max(0, game.stamina - deltaSeconds);
  else if (!game.dashing)
    game.stamina = Math.min(STAMINA, game.stamina + STAMINA_BACK * deltaSeconds);
  let speed = game.dashing ? DASH : WALK;

  // a slow walker (or a prop) right in front holds her up
  let ahead: Pedestrian | Prop | null = null;
  for (const obstacle of [...game.peds, ...game.props]) {
    if (
      obstacle.speed >= 0 &&
      obstacle.along > game.along &&
      obstacle.along - game.along < 6 &&
      Math.abs(obstacle.x - game.x) < (obstacle.wide + 7) / 2
    ) {
      if (ahead === null || obstacle.along < ahead.along) ahead = obstacle;
    }
  }
  // drafting: right behind a guide walking her way
  game.drafting = game.peds.some(function (ped) {
    return (
      ped.guide &&
      ped.along > game.along &&
      ped.along - game.along < DRAFT_GAP &&
      Math.abs(ped.x - game.x) < 9
    );
  });
  if (game.drafting) speed = Math.min(speed, DRAFT_SPEED + 2);
  let next = game.along + speed * deltaSeconds;
  if (ahead !== null) next = Math.min(next, Math.max(game.along, ahead.along - 5));
  updateVending(ahead, deltaSeconds);
  // a lost tourist she walks up to gets directions
  if (ahead !== null && !isProp(ahead) && ahead.lost) {
    ahead.lost = false;
    ahead.speed = -12;
    ahead.touched = true;
    game.helping = HELP_TIME;
    game.deeds++;
    const points = gain(POINTS.help);
    addPoints(points);
    sfx.pickup();
    pop(game.x, screenY(game.along) - 40, t('THIS WAY! +{n}', { n: points }), '#5aff8a', 1.2, 6);
  }

  // the kerb: on red she waits, unless she dashes across
  const crossing = nextCrossing();
  game.waiting = false;
  if (crossing !== undefined && game.along <= crossing.from - 2 && next > crossing.from - 2) {
    const light = lightOf(crossing);
    if (light.state === 'green' && game.wavedAt !== game.street.crossings.indexOf(crossing)) {
      // a green wave: she walked up to it as it turned green, without waiting
      const index = game.street.crossings.indexOf(crossing);
      if (light.since < WAVE_WINDOW && game.waitedAt !== index) {
        game.wavedAt = index;
        game.waves++;
        sfx.wave();
        addPoints(gain(POINTS.wave));
        pop(
          game.x,
          screenY(game.along) - 40,
          t('GREEN WAVE! +{n}', { n: gain(POINTS.wave) }),
          '#5aff8a',
          1.3,
        );
      }
    } else if (light.state !== 'green' && !game.dashing) {
      next = crossing.from - 2;
      game.waiting = true;
      game.waitedAt = game.street.crossings.indexOf(crossing);
    } else if (light.state !== 'green' && crossing.koban) {
      // jaywalking right in front of the police box
      sfx.whistle();
      game.whistles++;
      game.combo = 0;
      game.shake = 0.1;
      pop(game.x, screenY(game.along) - 40, t('PWEEEE! NO JAYWALKING'), '#ff4a4a', 1.4);
    }
  }
  if (game.waiting) game.dashing = false;
  const moved = next - game.along;
  game.along = next;
  if (moved > 0) addPoints(0); // the HUD refreshes with the score
  game.distance = game.distance + Math.max(0, moved);

  // footsteps
  const steps = Math.floor(game.along / 9);
  if (steps !== game.steps) {
    game.steps = steps;
    sfx.step(steps);
  }

  // pickups
  for (const item of game.items) {
    if (
      item.taken !== true &&
      Math.abs(item.x - game.x) < 8 &&
      Math.abs(item.along - game.along) < 6
    ) {
      item.taken = true;
      collect(item);
    }
  }
  game.items = game.items.filter(function (item) {
    return item.taken !== true;
  });

  // the rabbi
  const chabad = game.chabad;
  if (
    chabad !== null &&
    chabad.met === null &&
    Math.abs(chabad.rabbi.x - game.x) < 10 &&
    Math.abs(chabad.rabbi.along - game.along) < 6
  ) {
    game.scene = { phase: 'arrive', elapsed: 0, total: 0, points: 0 };
    game.dashing = false;
    input.pointer = null;
    beep(880, 0.08, 'triangle', 0.06);
  }
}

function collect(item: Item): void {
  const y = screenY(item.along) - 14;
  if (item.type === 'coin') {
    game.coins++;
    sfx.coin();
    const points = gain(POINTS.coin);
    addPoints(points);
    pop(item.x, y, `+${String(points)}`, '#ffd84a', 0.7, 5);
  } else if (item.type === 'card') {
    sfx.pickup();
    game.card = true;
    pop(item.x, y, t('TRANSIT CARD! TAP AT THE GATES'), '#4aa3ff', 1.4, 5);
  } else if (item.type === 'onigiri') {
    sfx.pickup();
    game.stamina = STAMINA;
    pop(item.x, y, t('ONIGIRI! FULL DASH'), '#5aff8a', 0.9, 5);
  } else {
    sfx.pickup();
    game.timeLeft += CLOCK_BONUS;
    pop(item.x, y, `+${String(CLOCK_BONUS)}s`, '#4aa3ff', 0.9, 6);
  }
}

/** Held up at a vending machine for a moment, she buys a drink: full dash, and maybe ATARI. */
function updateVending(ahead: Pedestrian | Prop | null, deltaSeconds: number): void {
  for (const prop of game.props) if (prop !== ahead) prop.hold = 0;
  if (ahead === null || !isProp(ahead) || ahead.type !== 'vending' || ahead.used === true) return;
  ahead.hold = (ahead.hold ?? 0) + deltaSeconds;
  if (ahead.hold < STOP_TO_BUY) return;
  ahead.used = true;
  ahead.hold = 0;
  game.drinks++;
  game.stamina = STAMINA;
  sfx.clunk();
  const y = screenY(ahead.along) - 36;
  if (Math.random() < ATARI) {
    // the lottery machines in Japan sometimes give you a second drink
    game.freeDash = FREE_DASH;
    sfx.atari();
    pop(ahead.x + 10, y, t('ATARI! FREE DASH'), '#5aff8a', 1.3, 6);
  } else pop(ahead.x + 10, y, t('GULP! FULL DASH'), '#4aa3ff', 1, 5);
}

/* ---------- the candle-lighting cutscene ---------- */

/** The runner's answer to the rabbi. */
function answer(choice: Choice): void {
  const scene = game.scene;
  if (scene?.phase !== 'ask' || scene.elapsed < 1.2) return;
  scene.elapsed = 0;
  if (choice === 'light') {
    scene.phase = 'light';
    game.timeLeft = Math.max(1, game.timeLeft - CANDLE_COST);
    sfx.candles();
  } else {
    scene.phase = 'sad';
    if (game.chabad !== null) game.chabad.met = 'passed';
    sfx.shrug();
  }
}

function updateScene(deltaSeconds: number): void {
  const scene = game.scene;
  if (scene === null) return;
  const litBefore = scene.phase === 'light' ? candlesLit(scene.elapsed) : 0;
  scene.elapsed += deltaSeconds;
  scene.total = scene.total + deltaSeconds;
  // a ting as each candle catches
  if (scene.phase === 'light' && candlesLit(scene.elapsed) !== litBefore)
    beep(1200 + candlesLit(scene.elapsed) * 90, 0.06, 'triangle', 0.05);
  if (scene.phase === 'arrive' && scene.elapsed > SCENE.arrive) {
    scene.phase = 'ask';
    scene.elapsed = 0;
  } else if (scene.phase === 'light' && scene.elapsed > SCENE.light) {
    scene.phase = 'cheer';
    scene.elapsed = 0;
    scene.points = POINTS.candles * multiplier();
    addPoints(scene.points);
    game.candles = 1;
    game.deeds++;
    game.glow = GLOW;
    if (game.chabad !== null) game.chabad.met = 'lit';
    sfx.wave();
  } else if (isBeat(scene.phase) && scene.elapsed > SCENE[scene.phase]) {
    scene.phase = AFTER[scene.phase];
    scene.elapsed = 0;
    if (scene.phase === 'card') beep(880, 0.08, 'square', 0.04);
  } else if (
    (scene.phase === 'bless' && scene.elapsed > SCENE.bless) ||
    (scene.phase === 'sad' && scene.elapsed > SCENE.sad)
  )
    game.scene = null;
}

/**
 * A tap or a key skips ahead: past the van pulling up, past the candles being lit (they still
 * count), and from each beat after the candles to the next.
 */
function skipBeat(): boolean {
  const scene = game.scene;
  if (scene === null || scene.elapsed < 0.6) return false;
  if (scene.phase === 'arrive' || scene.phase === 'light') {
    scene.elapsed = SCENE[scene.phase] + 1;
    return true;
  }
  if (isBeat(scene.phase)) {
    scene.elapsed = SCENE[scene.phase] + 1;
    return true;
  }
  if (scene.phase === 'bless') {
    scene.elapsed = SCENE.bless + 1;
    return true;
  }
  return false;
}

/* ---------- the street's props ---------- */

/** Props for the plain strips, the Chabad mobile at a side alley, the police box at a crossing. */
function furnish(): void {
  const props: Prop[] = [];
  const plain = [STRIP.PLAIN, STRIP.TACTILE, STRIP.DRAIN];
  const lastStrip = game.street.kinds.length - 3;
  game.street.kinds.forEach(function (kind, stripIndex) {
    if (stripIndex < 3 || stripIndex > lastStrip || !plain.includes(kind) || Math.random() > 0.35)
      return;
    const along = stripIndex * STRIP_HEIGHT + 8 + Math.random() * 20;
    const roll = Math.random();
    if (roll < 0.3) {
      const onLeft = Math.random() < 0.5;
      props.push({
        along,
        x: onLeft ? 42 : 131,
        type: Math.random() < 0.5 ? 'pole1' : 'pole2',
        wide: 6,
        speed: 0,
      });
    } else if (roll < 0.52) props.push({ along, x: 47, type: 'vending', wide: 16, speed: 0 });
    else if (roll < 0.76) {
      const onLeft = Math.random() < 0.5;
      props.push({ along, x: onLeft ? 56 : 116, type: 'bikes', wide: 32, flip: !onLeft, speed: 0 });
    } else props.push({ along, x: 60 + Math.random() * 40, type: 'works', wide: 28, speed: 0 });
  });
  // the police box watches the second crossing (or the only one) from beside its far kerb
  const watched = game.street.crossings[Math.min(1, game.street.crossings.length - 1)];
  if (watched !== undefined) {
    watched.koban = true;
    props.push({ along: watched.to + 14, x: 146, type: 'koban', wide: 8, speed: 0 });
  }
  game.props = props;
  // one transit card per run, tucked against a shopfront somewhere in the middle of the street
  const middle = Math.floor(game.street.kinds.length * (0.35 + Math.random() * 0.3));
  const cardAlong = middle * STRIP_HEIGHT + 18;
  if (roadAt(cardAlong) === undefined)
    game.items.push({
      along: cardAlong,
      x: Math.random() < 0.5 ? LEFT + 2 : RIGHT - 2,
      type: 'card',
    });
  // the Chabad mobile, parked across a side alley (not the first), on some runs
  const alleys: number[] = [];
  game.street.kinds.forEach(function (kind, stripIndex) {
    if (kind === STRIP.ALLEY && stripIndex > 3) alleys.push(stripIndex);
  });
  game.chabad = null;
  if (alleys.length > 0 && Math.random() < CHABAD_CHANCE) {
    const alleyStrip = need(alleys[Math.floor(Math.random() * alleys.length)], 'alley');
    const along = alleyStrip * STRIP_HEIGHT + 10;
    const right = game.level.alley === 'right';
    game.chabad = { along, rabbi: { along: along - 3, x: right ? 102 : 58 }, met: null };
    props.push({ along, x: right ? 136 : 24, type: 'van', wide: 50, speed: 0, flip: right });
  }
}

/** Bumps, and passes counted once someone is behind her. */
function updateContacts(): void {
  for (const ped of game.peds) {
    if (touching(ped)) {
      ped.touched = true;
      // only walkers coming at her (or ones she steers into side-on) knock her
      const knocks = ped.speed < 0 || Math.abs(ped.along - game.along) < 2.5;
      if (game.safe <= 0 && game.stunned <= 0 && !game.drafting && !ped.lost && knocks) {
        ped.bumped = 0.6;
        bump('ped');
      }
    }
    if (!ped.passed && ped.along < game.along - 4) {
      ped.passed = true;
      const gap = Math.abs(ped.x - game.x);
      if (!ped.touched && gap < PASS_NEAR && game.stunned <= 0) {
        game.combo++;
        game.passes++;
        game.bestCombo = Math.max(game.bestCombo, game.combo);
        const close = gap < PASS_CLOSE;
        const points = gain(close ? POINTS.close : POINTS.pass);
        addPoints(points);
        if (close) sfx.close(multiplier());
        else sfx.pass(multiplier());
        if (game.combo % COMBO_STEP === 0 && multiplier() > 1)
          pop(game.x, screenY(game.along) - 40, `x${String(multiplier())}!`, '#ffd84a', 1, 8);
        else
          pop(
            ped.x,
            screenY(ped.along) - 26,
            close ? t('CLOSE +{n}', { n: points }) : `+${String(points)}`,
            close ? '#ffd84a' : '#8fd14f',
            0.6,
            5,
          );
      }
    }
  }
  for (const car of game.cars) {
    if (
      game.safe <= 0 &&
      Math.abs(car.along - game.along) < 6 &&
      Math.abs(car.x - game.x) < TAXI_WIDTH / 2 + 3
    )
      bump('car');
  }
}

function updateEffects(deltaSeconds: number): void {
  game.shake = Math.max(0, game.shake - deltaSeconds);
  for (const particle of game.particles) {
    particle.velocityY += 200 * deltaSeconds;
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

/* ---------- a run ---------- */

/** Tenths of the street reported to the arcade this run, for the backoffice analytics. */
let progressShown = 0;

function startGame(): void {
  unlockAudio();
  progressShown = 0;
  game.street = layout(game.level);
  Object.assign(game, {
    screen: 'play',
    clock: 0,
    timeLeft: game.level.time,
    score: 0,
    combo: 0,
    bestCombo: 0,
    passes: 0,
    bumps: 0,
    bows: 0,
    waves: 0,
    coins: 0,
    won: false,
    x: 86,
    along: 4,
    distance: 0,
    stamina: STAMINA,
    dashing: false,
    stunned: 0,
    safe: 0,
    bowWindow: 0,
    bowPose: 0,
    waiting: false,
    waitedAt: -1,
    wavedAt: -1,
    peds: [],
    cars: [],
    items: [],
    scene: null,
    glow: 0,
    freeDash: 0,
    candles: 0,
    drinks: 0,
    whistles: 0,
    deeds: 0,
    helping: 0,
    drafting: false,
    card: false,
    spawnAlong: 70,
    popups: [],
    particles: [],
    overDelay: 0,
  } satisfies Partial<Game>);
  furnish();
  titleElement.hidden = true;
  overElement.hidden = true;
  fillCrowd();
  updateHud();
}

function rankFor(won: boolean, score: number): string {
  if (!won) return t('The doors closed in your face.');
  if (score >= 3500) return t('Tokyo local. Nobody saw you coming.');
  if (score >= 2500) return t('Smooth operator.');
  if (score >= 1600) return t('Made it, a bit sweaty.');
  return t('Made it. Just.');
}

function endRun(won: boolean): void {
  game.screen = 'over';
  game.won = won;
  game.overDelay = 1.2;
  game.dashing = false;
  // the transit card taps her through the gates: double the time bonus
  const timeBonus = won ? Math.ceil(game.timeLeft) * POINTS.timeLeft * (game.card ? 2 : 1) : 0;
  // good deeds pay at the station, double for a real mensch
  const deedBonus = game.deeds * DEED_BONUS * (game.deeds >= MENSCH ? 2 : 1);
  game.score += timeBonus + deedBonus;
  const base = game.score;
  game.score = Math.round(game.score * game.level.m);
  if (won) {
    sfx.win();
    pop(game.x, screenY(game.along) - 40, t('MADE IT!'), '#ffd84a', 2, 8);
  } else sfx.lose();
  updateHud();
  reportScore(game.score);
  if (game.score > best) {
    best = game.score;
    bestStore.save(best);
  }
  byId('verdict').textContent = t(won ? 'MADE IT!' : 'MISSED IT!');
  byId('final').textContent = String(game.score);
  byId('rank').textContent = rankFor(won, game.score);
  byId('best').textContent = String(best);
  byId('mode').textContent = levelLabel(game.level, base);
  const lines: [string, string][] = [
    [t('TIME LEFT'), won ? `+${String(timeBonus)}${game.card ? t(' (CARD x2)') : ''}` : t('none')],
    [
      t('GOOD DEEDS'),
      String(game.deeds) +
        (deedBonus !== 0 ? ` +${String(deedBonus)}` : '') +
        (game.deeds >= MENSCH ? t(' MENSCH!') : ''),
    ],
    [t('PASSES'), String(game.passes)],
    [t('BEST COMBO'), String(game.bestCombo)],
    [t('GREEN WAVES'), String(game.waves)],
    [t('CANDLES LIT'), game.candles !== 0 ? t('YES') : game.chabad !== null ? t('NO') : '-'],
    [t('BUMPS'), String(game.bumps) + (game.bows !== 0 ? t(' ({n} BOWED)', { n: game.bows }) : '')],
  ];
  const tally = byId('tally');
  tally.replaceChildren();
  lines.forEach(function ([label, value], index) {
    if (index > 0) tally.appendChild(document.createElement('br'));
    tally.append(`${label} ${value}`);
  });
}

function update(deltaSeconds: number): void {
  game.time += deltaSeconds;
  if (game.screen !== 'play' || game.scene === null) {
    updateTraffic(deltaSeconds);
    updateCrowd(deltaSeconds);
  }
  if (game.screen === 'play' && game.scene !== null) {
    // the street holds still while he talks to her
    updateScene(deltaSeconds);
    updateEffects(deltaSeconds);
    return;
  }
  if (game.screen === 'play') {
    game.clock += deltaSeconds;
    game.glow = Math.max(0, game.glow - deltaSeconds);
    const before = Math.ceil(game.timeLeft);
    game.timeLeft -= deltaSeconds;
    if (Math.ceil(game.timeLeft) !== before && before <= 10 && before > 0) sfx.tick();
    updateHer(deltaSeconds);
    updateContacts();
    fillCrowd();
    const tenths = Math.min(10, Math.floor((game.along / game.street.finish) * 10));
    if (tenths > progressShown) {
      progressShown = tenths;
      reportProgress(tenths, 10);
    }
    if (game.along >= game.street.finish) endRun(true);
    else if (game.timeLeft <= 0) endRun(false);
  } else if (game.screen === 'title') {
    // the title screen's street: the lights keep cycling and the crowd keeps walking
    game.clock += deltaSeconds;
    fillCrowd();
  }
  if (game.screen === 'over' && game.overDelay > 0) {
    game.overDelay -= deltaSeconds;
    if (game.overDelay <= 0) overElement.hidden = false;
  }
  updateEffects(deltaSeconds);
}

/* ---------- input and menus ---------- */

function updateHud(): void {
  scoreElement.textContent = String(game.score).padStart(6, '0');
}

const toggleMute = muteButton(byId('mute'));
stage.addEventListener('pointerdown', function (event) {
  if (game.screen !== 'play') return;
  const point = worldPoint(canvas, event, WORLD_WIDTH, WORLD_HEIGHT);
  if (game.scene) {
    if (skipBeat()) return;
    for (const choice of CHOICES)
      if (
        point.x >= choice.x &&
        point.x <= choice.x + choice.width &&
        point.y >= choice.y - 3 &&
        point.y <= choice.y + choice.height + 3
      )
        answer(choice.pick);
    return;
  }
  input.pointer = {
    x: point.x,
    startY: point.y,
    start: game.time,
    dash: false,
    id: event.pointerId,
  };
  // a tap is a bow, if there's a bump to apologise for
  bow();
});
stage.addEventListener('pointermove', function (event) {
  if (input.pointer?.id !== event.pointerId) return;
  const point = worldPoint(canvas, event, WORLD_WIDTH, WORLD_HEIGHT);
  input.pointer.x = point.x;
  // dragging up past the start point dashes, until the finger comes back down
  input.pointer.dash = point.y < input.pointer.startY - 14;
});
function release(event: PointerEvent): void {
  if (input.pointer !== null && input.pointer.id === event.pointerId) input.pointer = null;
}
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);

const KEYS: Record<string, HeldKey> = {
  ArrowLeft: 'left',
  a: 'left',
  A: 'left',
  ArrowRight: 'right',
  d: 'right',
  D: 'right',
  ArrowUp: 'up',
  w: 'up',
  W: 'up',
};
window.addEventListener('keydown', function (event) {
  if (game.scene) {
    // a held key doesn't skip: the arrow that was steering her would skip the van pulling up
    if (!event.repeat) skipBeat();
    // at the Chabad mobile: L or left lights, K or right keeps going
    if (event.key === 'l' || event.key === 'L' || event.key === 'ArrowLeft') answer('light');
    else if (event.key === 'k' || event.key === 'K' || event.key === 'ArrowRight') answer('pass');
    event.preventDefault();
    return;
  }
  const held = KEYS[event.key];
  if (held !== undefined) {
    event.preventDefault();
    input[held] = true;
  } else if (event.key === ' ' || event.key === 'Enter' || event.key === 'b' || event.key === 'B') {
    event.preventDefault();
    if (event.repeat) return;
    if (game.screen === 'title' || (game.screen === 'over' && game.overDelay <= 0)) {
      if (event.key !== 'b' && event.key !== 'B') startGame();
    } else bow();
  } else if (event.key === 'm' || event.key === 'M') toggleMute();
});
window.addEventListener('keyup', function (event) {
  const held = KEYS[event.key];
  if (held !== undefined) input[held] = false;
});
/** The runner buttons on the title card: HER or HIM. */
function showRunner(): void {
  for (const button of document.querySelectorAll<HTMLElement>('.who'))
    button.classList.toggle('on', button.dataset['who'] === game.runner);
}
for (const button of document.querySelectorAll<HTMLElement>('.who'))
  button.addEventListener('click', function () {
    game.runner = button.dataset['who'] === 'him' ? 'him' : 'her';
    stored(RUNNER_KEY).save(game.runner); // (private mode: kept for this visit only)
    showRunner();
  });
showRunner();
onLevelPick(LEVELS, function (picked) {
  game.level = picked;
  startGame();
});
byId('levels').addEventListener('click', function () {
  game.screen = 'title';
  overElement.hidden = true;
  titleElement.hidden = false;
});
byId('again').addEventListener('click', startGame);

game.spawnAlong = 70;
fillCrowd();
updateHud();
startLoop(update, draw);
