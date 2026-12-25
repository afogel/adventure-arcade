// Omakasher: swipe the treif away, let the kosher reach you, and be full before the 8 courses of a
// kaiseki run out. The menu, courses and levels are data in menu.ts; this module has, in order:
// the world and table geometry, the rules' numbers, state, the rules (update), input, drawing
// (which only reads the state), sound, and the HTML overlays.
//
// The Easter egg: once a meal, in one of the middle courses, the rabbi from Sumimasprint (it's his
// kosher kitchen) looks in from the far end of the room. Tap him and he checks the table for you:
// every lid comes off and every name shows for a few seconds.
// Built into one inline script by tools/build-games.mjs.
import { reportProgress, reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { t } from './i18n';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { cutscene } from '../engine/cutscene';
import {
  clamp,
  img,
  lerp,
  orDefault,
  pixelPainter,
  prefersReducedMotion,
  textPainter,
} from '../engine/draw';
import { byId, canvasById, context2d, itemAt } from '../engine/dom';
import { worldPoint } from '../engine/input';
import type { Point } from '../engine/input';
import { startLoop } from '../engine/loop';
import { BG_IMG, DISH_IMG, HANDS_IMG, RABBI_IMG } from './assets.js';
import { COURSES, COURSE_LEN, DISHES, GOAL, LEVELS, SAKES, STRIKES, TEAS } from './menu';
import type { Course, Dish, Level } from './menu';
import { INTRO_SLIDES, WIN_PAGE, starWarsIntro } from './scenes';

/* ---------- the world and the table ---------- */

/** The world is 160x240 pixels, drawn at 4x on the 640x960 canvas. */
const WORLD_WIDTH = 160;
const WORLD_HEIGHT = 240;
const SCALE = 4;

/** Where a dish sits at the far end and at your place, and its scale there. */
const FAR_Y = 124;
const EAT_Y = 187;
const FAR_SCALE = 0.4;
const NEAR_SCALE = 1.22;

/** One of the three lanes down the table: left, middle, right. */
type Lane = -1 | 0 | 1;
const LANES: readonly Lane[] = [-1, 0, 1];

/** The y a dish sits at: a touch of perspective, slow far away, quick up close. */
function dishY(progress: number): number {
  return lerp(FAR_Y, EAT_Y, progress * progress * 0.35 + progress * 0.65);
}

function dishScale(progress: number): number {
  return lerp(FAR_SCALE, NEAR_SCALE, progress);
}

/** The x of lane -1, 0 or 1; the lanes fan out as they near you. */
function laneX(lane: Lane, progress: number): number {
  return 80 + lane * lerp(13, 40, progress);
}

/** The middle of a dish's picture (its y is the bottom of the plate). */
function dishCentre(dish: TableDish): Point {
  const scale = dishScale(dish.progress);
  return { x: laneX(dish.lane, dish.progress), y: dishY(dish.progress) - 13 * scale };
}

/** How close a swipe or tap must come to a dish's centre to touch it. */
function hitRadius(dish: TableDish): number {
  return 13 * dishScale(dish.progress) + 3;
}

/** Seconds a swipe trail segment lasts. */
const TRAIL_LIFE = 0.18;
/** Seconds an eaten dish takes to vanish, and a pushed one to fly off. */
const EATEN_LIFE = 0.3;
const FLUNG_LIFE = 1.2;
/** Seconds the red "oy" flash lasts after a treif bite. */
const OY_TIME = 1.6;

/* ---------- rules: the numbers ---------- */

/** The score never goes above this. */
const MAX_SCORE = 200000;
const MAX_COMBO = 8;
/** Points for a treif dish pushed away, before combo and sake. Kosher dishes eaten give 20 per fill. */
const TREIF_PUSH_POINTS = 40;
const EAT_POINTS_PER_FILL = 20;
/** Points lost for pushing away a kosher dish. */
const WASTE_PENALTY = 50;
/** Seconds of slow time a tea gives, and of double points a sake gives. */
const TEA_TIME = 5;
const SAKE_TIME = 7;
/* The rabbi: he comes in one of these courses (indexes into COURSES), this many seconds in, waits
   this long to be tapped, and once tapped checks the table for RABBI_CHECK seconds. */
const RABBI_COURSES: readonly number[] = [3, 4, 5];
const RABBI_ARRIVES = 1.5;
const RABBI_WAITS = 7;
const RABBI_CHECK = 6;
const RABBI_POINTS = 250;
/** Where he stands at the far end of the room (his feet), and how far from there a tap finds him. */
const RABBI_X = 54;
const RABBI_Y = 119;
const RABBI_REACH = 16;
/** Seconds the course banner stays up. */
const BANNER_TIME = 2.4;
/** A swipe has to travel this far (world px) before it pushes; less is a tap. */
const SWIPE_MIN = 6;
/** A tap longer than this (seconds) isn't one. */
const TAP_MAX = 0.4;
/** A win: GOCHISOSAMA bonus, plus per strike left and per second of the meal left. */
const WIN_BONUS = 5000;
const CLEAN_BONUS = 1500;
const TIME_BONUS = 30;

/* ---------- canvas and page ---------- */

const canvas = canvasById('game');
const ctx = context2d(canvas);
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // a 160x240 pixel world at 4x; sprites are stored at 4x
const stage = byId('stage');
const scoreElement = byId('score');
const titleElement = byId('title');
const overElement = byId('over');
const reduceMotion = prefersReducedMotion();
const paintRect = pixelPainter(ctx);
const paintText = textPainter(ctx);
const best = bestScore('omakasher.best');

/* ---------- state ---------- */

type Mode = 'title' | 'intro' | 'play' | 'over';

let introSeen = false;
let introStartsGame = true;
let winSceneShown = false;

/** A dish travelling down the table. */
interface TableDish {
  /** index into DISHES */
  id: number;
  lane: Lane;
  /** 0..1 along the table, from the far end to your place */
  progress: number;
  /** whether it came covered, and how far the lid has lifted (0..1) */
  lid: boolean;
  lidLift: number;
}

/** A dish that reached you and is rising and shrinking away. */
interface EatenDish {
  eaten: true;
  id: number;
  x: number;
  y: number;
  scale: number;
  /** seconds since it left the table */
  age: number;
}

/** A dish swiped off the table, flying and spinning away. */
interface FlungDish {
  eaten: false;
  id: number;
  x: number;
  y: number;
  scale: number;
  /** velocity, in world px per second */
  velocityX: number;
  velocityY: number;
  /** angle and spin, in radians and radians per second */
  rotation: number;
  spin: number;
  /** seconds since it left the table */
  age: number;
  /** whether it still had its lid on */
  lid: boolean;
}

type LeavingDish = EatenDish | FlungDish;

/** The rabbi's visit: the course he comes in, and how it is going. */
interface RabbiVisit {
  course: number;
  /** waiting to come in, in the doorway asking, checking the table, or gone */
  state: 'due' | 'here' | 'checking' | 'gone';
  /** seconds in his current state */
  time: number;
  /** whether he was tapped and checked the table this meal */
  met: boolean;
}

/** Floating text. */
interface Pop {
  x: number;
  y: number;
  text: string;
  colour: string;
  /** seconds left, and seconds it had to start with */
  life: number;
  maxLife: number;
  size: number;
}

interface Spark {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  /** seconds left */
  life: number;
  colour: string;
}

/** One segment of the swipe trail. */
interface TrailSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** seconds left */
  life: number;
}

interface GameState {
  mode: Mode;
  level: Level;
  /** seconds since the page loaded (never reset) */
  clock: number;
  /** seconds of this meal */
  playTime: number;
  /** the shown score (capped) and the running total behind it */
  score: number;
  rawScore: number;
  best: number;
  /** how full you are, 0..GOAL */
  fill: number;
  strikes: number;
  combo: number;
  /** index into COURSES, and seconds into it */
  course: number;
  courseTime: number;
  /** seconds (of service time) to the next dish */
  spawnTimer: number;
  /** dishes on the table */
  dishes: TableDish[];
  /** dishes eaten or pushed away, animating out */
  leaving: LeavingDish[];
  /** floating text */
  pops: Pop[];
  sparks: Spark[];
  /** swipe trail segments */
  trail: TrailSegment[];
  /** "NAME: why" for each treif dish eaten, for the results */
  misses: string[];
  won: boolean;
  /** seconds before the results show */
  overDelay: number;
  /** power-up and effect timers, in seconds */
  teaTime: number;
  sakeTime: number;
  oyTime: number;
  bannerTime: number;
  shakeTime: number;
  /** the last dish served, not to serve it twice in a row */
  lastDishId: number;
  /** dishes served this meal */
  served: number;
  rabbi: RabbiVisit;
  /** seconds left of the rabbi's check (every lid off, every name shown) */
  checkTime: number;
}

const game: GameState = {
  mode: 'title',
  level: itemAt(LEVELS, 0),
  clock: 0,
  playTime: 0,
  score: 0,
  rawScore: 0,
  best: best.read(),
  fill: 0,
  strikes: 0,
  combo: 1,
  course: 0,
  courseTime: 0,
  spawnTimer: 0,
  dishes: [],
  leaving: [],
  pops: [],
  sparks: [],
  trail: [],
  misses: [],
  won: false,
  overDelay: 0,
  teaTime: 0,
  sakeTime: 0,
  oyTime: 0,
  bannerTime: 0,
  shakeTime: 0,
  lastDishId: -1,
  served: 0,
  rabbi: { course: -1, state: 'gone', time: 0, met: false },
  checkTime: 0,
};

/**
 * A second random stream, only for the rabbi's visit, so the kitchen's own sequence (and every
 * replay of it) is unchanged. Seeded from the clock.
 */
let luckSeed = Date.now() >>> 0;
function luck(): number {
  luckSeed = (luckSeed + 0x6d2b79f5) >>> 0;
  let mixed = luckSeed;
  mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
}

/* ---------- small helpers ---------- */

/** A random item of `list`; any but `avoid` when the list holds it and something else. */
function pick<T>(list: readonly T[], avoid?: T): T {
  const avoidIndex = avoid === undefined ? -1 : list.indexOf(avoid);
  if (avoidIndex < 0 || list.length < 2)
    return itemAt(list, Math.floor(Math.random() * list.length));
  // pick among the others: skip over the avoided index
  const otherIndex = Math.floor(Math.random() * (list.length - 1));
  return itemAt(list, otherIndex < avoidIndex ? otherIndex : otherIndex + 1);
}

/** A random number between `low` and `high`. */
function randomBetween(low: number, high: number): number {
  return low + Math.random() * (high - low);
}

function dishById(id: number): Dish {
  return itemAt(DISHES, id);
}

function currentCourse(): Course {
  return itemAt(COURSES, game.course);
}

/** Service speed: the level's, a little faster each course. */
function speed(): number {
  return game.level.speed * (1 + game.course * 0.05);
}

/** Seconds a dish takes from the far end to your place. */
function travelTime(): number {
  return 4.4 / speed();
}

/** Seconds between dishes. */
function spawnGap(): number {
  return Math.max(0.62, 1.55 / speed() - game.course * 0.04);
}

/* ---------- effects ---------- */

/** Floating text at (x, y), kept inside the screen. */
function pop(
  x: number,
  y: number,
  text: string,
  colour: string,
  life?: number,
  size?: number,
): void {
  const textSize = orDefault(size, 6);
  const lifeSeconds = orDefault(life, 1);
  game.pops.push({
    x: clamp(x, 2 + (text.length * textSize) / 2, WORLD_WIDTH - 2 - (text.length * textSize) / 2),
    y,
    text,
    colour,
    life: lifeSeconds,
    maxLife: lifeSeconds,
    size: textSize,
  });
}

/** `count` sparks flying up from (x, y), in colours picked from `colours`. */
function burst(x: number, y: number, count: number, colours: readonly string[]): void {
  for (let index = 0; index < (reduceMotion ? 3 : count); index++)
    game.sparks.push({
      x,
      y,
      velocityX: randomBetween(-50, 50),
      velocityY: -randomBetween(20, 70),
      life: randomBetween(0.4, 0.8),
      colour: pick(colours),
    });
}

/* ---------- the meal ---------- */

function startGame(): void {
  unlockAudio();
  intro.close();
  winScene.close();
  winSceneShown = false;
  const freshMeal: Partial<GameState> = {
    mode: 'play',
    won: false,
    playTime: 0,
    score: 0,
    rawScore: 0,
    fill: 0,
    strikes: 0,
    combo: 1,
    course: 0,
    courseTime: 0,
    spawnTimer: 1.2,
    dishes: [],
    leaving: [],
    pops: [],
    sparks: [],
    trail: [],
    misses: [],
    overDelay: 0,
    teaTime: 0,
    sakeTime: 0,
    oyTime: 0,
    bannerTime: BANNER_TIME,
    shakeTime: 0,
    lastDishId: -1,
    served: 0,
    rabbi: {
      course: itemAt(RABBI_COURSES, Math.floor(luck() * RABBI_COURSES.length)),
      state: 'due',
      time: 0,
      met: false,
    },
    checkTime: 0,
  };
  Object.assign(game, freshMeal);
  resetMusic();
  titleElement.hidden = true;
  overElement.hidden = true;
  showScore();
  sfx.course();
}

/** The next dish's id: the first two are kosher, then 1 in 10 a drink, else by the level's odds. */
function chooseDish(): number {
  const course = currentCourse();
  const roll = Math.random();
  let list = course.kosher;
  let other = course.treif;
  if (game.served < 2)
    other = course.kosher; // a gentle start
  else if (roll < 0.1) {
    const tea = Math.random() < 0.55;
    list = tea ? TEAS : SAKES;
    other = tea ? SAKES : TEAS;
  } else if (
    Math.random() >=
    game.level.kosherOdds * orDefault(course.lean, 1) +
      (course.lean !== undefined && course.lean !== 0 ? 0.12 : 0)
  ) {
    list = course.treif;
    other = course.kosher;
  }
  // never the same dish twice in a row: if it was the list's only dish, one from the other list
  let id = pick(list, game.lastDishId);
  if (id === game.lastDishId) id = pick(other, id);
  game.lastDishId = id;
  game.served++;
  return id;
}

/** Puts a dish at the far end of a lane whose near end is clear; none if all three are busy. */
function serveDish(): void {
  const freeLanes = LANES.filter(
    (lane) => !game.dishes.some((dish) => dish.lane === lane && dish.progress < 0.38),
  );
  if (freeLanes.length === 0) return;
  const id = chooseDish();
  const lane = pick(freeLanes);
  const lid = !dishById(id).drink && Math.random() < game.level.lidOdds;
  // The original also rolled a wobble phase it never used; the roll stays so the random sequence,
  // and with it every replay, is unchanged.
  Math.random();
  game.dishes.push({ id, lane, progress: 0, lid, lidLift: 0 });
}

function nextCourse(): void {
  game.course++;
  reportProgress(Math.min(game.course, COURSES.length), COURSES.length); // for the backoffice analytics
  game.courseTime = 0;
  if (game.course >= COURSES.length) {
    game.course = COURSES.length - 1;
    endMeal();
    return;
  }
  game.bannerTime = BANNER_TIME;
  sfx.course();
}

/** Adds `points` times the combo (and the sake doubling); returns what was added. */
function addPoints(points: number): number {
  const added = points * game.combo * (game.sakeTime > 0 ? 2 : 1);
  game.rawScore += added;
  game.score = Math.min(MAX_SCORE, game.rawScore);
  showScore();
  return added;
}

/** A dish reached your place: you eat it, whatever it is. */
function eat(tableDish: TableDish): void {
  const dish = dishById(tableDish.id);
  const x = laneX(tableDish.lane, 1);
  const y = EAT_Y - 14;
  if (dish.kind === 'tea') {
    game.teaTime = TEA_TIME;
    sfx.tea();
    pop(x, y - 8, t('CALM: SLOW TIME'), '#9fd8ff', 1.4, 5);
  } else if (dish.kind === 'sake') {
    game.sakeTime = SAKE_TIME;
    sfx.sake();
    pop(x, y - 8, t('KANPAI! x2'), '#ffd257', 1.4, 6);
  } else if (dish.kind === 'kosher') {
    const filled = dish.fills * game.level.fillRate;
    game.fill = Math.min(GOAL, game.fill + filled);
    const added = addPoints(EAT_POINTS_PER_FILL * dish.fills);
    game.combo = Math.min(MAX_COMBO, game.combo + 1);
    sfx.eat();
    pop(x, y - 8, t('+{n}% FULL', { n: Math.round(filled) }), '#8fd14f', 1, 5);
    pop(x, y, '+' + String(added), '#fff3dc', 0.9, 5);
    if (game.fill >= GOAL) {
      game.won = true;
      endMeal();
    }
  } else {
    game.strikes++;
    game.combo = 1;
    game.oyTime = OY_TIME;
    game.shakeTime = 0.35;
    sfx.oy();
    game.misses.push(dish.name + ': ' + dish.why);
    pop(80, 96, t('OY! TREIF'), '#ff5a4a', 1.6, 8);
    pop(80, 108, dish.why.toUpperCase(), '#ffb7a8', 1.8, 5);
    if (game.strikes >= STRIKES) endMeal();
  }
  game.leaving.push({ eaten: true, id: tableDish.id, x, y: EAT_Y, scale: dishScale(1), age: 0 });
}

/** A swipe (swipeX, swipeY) hit a dish: it flies off the table. Good for treif, bad for kosher. */
function pushAway(tableDish: TableDish, swipeX: number, swipeY: number): void {
  const dish = dishById(tableDish.id);
  const scale = dishScale(tableDish.progress);
  const x = laneX(tableDish.lane, tableDish.progress);
  const y = dishY(tableDish.progress);
  const swipeLength = orDefault(Math.hypot(swipeX, swipeY), 1);
  game.dishes.splice(game.dishes.indexOf(tableDish), 1);
  game.leaving.push({
    eaten: false,
    id: tableDish.id,
    x,
    y,
    scale,
    velocityX: (swipeX / swipeLength) * 230,
    velocityY: (swipeY / swipeLength) * 230 - 40,
    rotation: 0,
    spin: (swipeX < 0 ? -1 : 1) * randomBetween(6, 11),
    age: 0,
    lid: tableDish.lid && tableDish.lidLift < 1,
  });
  burst(x, y - 10 * scale, 8, ['#fff3dc', '#ffd257', '#c8322f']);
  if (dish.kind === 'treif') {
    const added = addPoints(TREIF_PUSH_POINTS);
    game.combo = Math.min(MAX_COMBO, game.combo + 1);
    sfx.push();
    pop(x, y - 24 * scale, t('TREIF! +{n}', { n: added }), '#ffd257', 0.9, 5);
  } else if (dish.kind === 'kosher') {
    game.combo = 1;
    game.rawScore = Math.max(0, game.rawScore - WASTE_PENALTY);
    game.score = Math.min(MAX_SCORE, game.rawScore);
    showScore();
    sfx.waste();
    pop(x, y - 24 * scale, t('MOTTAINAI!'), '#ff7a6a', 1.1, 5);
    pop(x, y - 16 * scale, t('{dish} WAS KOSHER', { dish: dish.name }), '#ffb7a8', 1.3, 4);
  } else sfx.swish(); // drinks: no harm done
}

/** Full, out of strikes or out of courses: the final score, sound, best, and the results. */
function endMeal(): void {
  if (game.mode !== 'play') return;
  game.mode = 'over';
  game.overDelay = game.won ? 2.2 : 1.2;
  let base = Math.floor(game.rawScore);
  let bonus = '';
  if (game.won) {
    // full before the meal ran out: a win bonus, more for strikes left and courses to spare
    const secondsLeft = Math.max(0, Math.round(COURSES.length * COURSE_LEN - game.playTime));
    const clean = (STRIKES - game.strikes) * CLEAN_BONUS;
    const spare = secondsLeft * TIME_BONUS;
    base += WIN_BONUS + clean + spare;
    bonus = t('GOCHISOSAMA +{win}<br>NO-OY +{clean} &middot; TIME +{spare}', {
      win: WIN_BONUS,
      clean,
      spare,
    });
    sfx.win();
  } else sfx.over();
  game.score = Math.min(MAX_SCORE, Math.round(base * game.level.m));
  reportScore(game.score);
  if (game.score > game.best) {
    game.best = game.score;
    best.save(game.best);
  }
  if (game.rabbi.met)
    bonus += (bonus ? '<br>' : '') + t('THE RABBI CHECKED THE TABLE +{n}', { n: RABBI_POINTS });
  showResults(base, bonus);
  showScore();
}

/* ---------- the rabbi's visit ---------- */

/** He comes in during his course, waits to be tapped, checks the table if he is, then goes. */
function updateRabbi(deltaSeconds: number): void {
  const rabbi = game.rabbi;
  rabbi.time += deltaSeconds;
  if (rabbi.state === 'due' && game.course === rabbi.course && game.courseTime >= RABBI_ARRIVES) {
    rabbi.state = 'here';
    rabbi.time = 0;
    sfx.rabbi();
    pop(RABBI_X, RABBI_Y + 13, t('THE RABBI!'), '#9fd8ff', 1.6, 5);
  } else if (rabbi.state === 'here' && rabbi.time >= RABBI_WAITS) {
    rabbi.state = 'gone';
    rabbi.time = 0;
  } else if (rabbi.state === 'checking' && rabbi.time >= RABBI_CHECK) {
    rabbi.state = 'gone';
    rabbi.time = 0;
  }
}

/** Whether the world point (x, y) is on the rabbi while he is waiting to be asked. */
function onRabbi(x: number, y: number): boolean {
  return (
    game.rabbi.state === 'here' &&
    Math.abs(x - RABBI_X) < RABBI_REACH &&
    y > RABBI_Y - 38 - 6 &&
    y < RABBI_Y + 4
  );
}

/** Tapped: he checks the table. Every lid comes off and every name shows for a while. */
function askRabbi(): void {
  game.rabbi.state = 'checking';
  game.rabbi.time = 0;
  game.rabbi.met = true;
  game.checkTime = RABBI_CHECK;
  const added = addPoints(RABBI_POINTS);
  sfx.hora();
  burst(RABBI_X, RABBI_Y - 30, 10, ['#ffd257', '#fff3dc', '#9fd8ff']);
  pop(80, 92, t('THE RABBI CHECKS!'), '#9fd8ff', 1.8, 7);
  pop(80, 102, t('EVERY LID OFF, EVERY NAME ON'), '#fff3dc', 2, 4);
  pop(RABBI_X, RABBI_Y + 13, '+' + String(added), '#ffd257', 1, 5);
}

/* ---------- update ---------- */

/** Ages the effects; they keep going on the title and results screens. */
function updateEffects(deltaSeconds: number): void {
  for (let index = game.pops.length - 1; index >= 0; index--) {
    const floating = itemAt(game.pops, index);
    floating.life -= deltaSeconds;
    floating.y -= 10 * deltaSeconds;
    if (floating.life <= 0) game.pops.splice(index, 1);
  }
  for (let index = game.sparks.length - 1; index >= 0; index--) {
    const spark = itemAt(game.sparks, index);
    spark.life -= deltaSeconds;
    spark.x += spark.velocityX * deltaSeconds;
    spark.y += spark.velocityY * deltaSeconds;
    spark.velocityY += 160 * deltaSeconds; // gravity
    if (spark.life <= 0) game.sparks.splice(index, 1);
  }
  for (let index = game.leaving.length - 1; index >= 0; index--) {
    const leaving = itemAt(game.leaving, index);
    leaving.age += deltaSeconds;
    if (leaving.eaten) {
      if (leaving.age > EATEN_LIFE) game.leaving.splice(index, 1);
      continue;
    }
    leaving.x += leaving.velocityX * deltaSeconds;
    leaving.y += leaving.velocityY * deltaSeconds;
    leaving.velocityY += 120 * deltaSeconds; // gravity
    leaving.rotation += leaving.spin * deltaSeconds;
    if (
      leaving.age > FLUNG_LIFE ||
      leaving.y > WORLD_HEIGHT + 30 ||
      leaving.y < -40 ||
      leaving.x < -40 ||
      leaving.x > WORLD_WIDTH + 40
    )
      game.leaving.splice(index, 1);
  }
  for (let index = game.trail.length - 1; index >= 0; index--) {
    const segment = itemAt(game.trail, index);
    segment.life -= deltaSeconds;
    if (segment.life <= 0) game.trail.splice(index, 1);
  }
}

function update(deltaSeconds: number): void {
  game.clock += deltaSeconds;
  updateEffects(deltaSeconds);
  if (game.mode === 'intro') {
    intro.update(deltaSeconds);
    return;
  }
  if (winScene.showing) {
    winScene.update(deltaSeconds);
    return;
  }
  if (game.mode === 'over') {
    game.overDelay -= deltaSeconds;
    if (game.overDelay <= 0) {
      if (game.won && !winSceneShown) {
        winSceneShown = true;
        winScene.start();
      } else if (!game.won && overElement.hidden !== false) {
        overElement.hidden = false;
      }
    }
    return;
  }
  if (game.mode !== 'play') return;
  music(deltaSeconds, game.teaTime > 0);
  const pace = game.teaTime > 0 ? 0.5 : 1; // tea slows the whole service (not the clock)
  game.playTime += deltaSeconds;
  game.courseTime += deltaSeconds;
  game.teaTime = Math.max(0, game.teaTime - deltaSeconds);
  game.sakeTime = Math.max(0, game.sakeTime - deltaSeconds);
  game.oyTime = Math.max(0, game.oyTime - deltaSeconds);
  game.bannerTime = Math.max(0, game.bannerTime - deltaSeconds);
  game.shakeTime = Math.max(0, game.shakeTime - deltaSeconds);
  game.checkTime = Math.max(0, game.checkTime - deltaSeconds);
  updateRabbi(deltaSeconds);
  if (game.courseTime >= COURSE_LEN) {
    nextCourse();
    // nextCourse may have ended the meal (it changes game.mode)
    if ((game.mode as Mode) !== 'play') return;
  }
  // the kitchen stops sending dishes 1.2 s before the course ends; from course 4 it may send two
  game.spawnTimer -= deltaSeconds * pace;
  if (game.spawnTimer <= 0 && game.courseTime < COURSE_LEN - 1.2) {
    serveDish();
    game.spawnTimer = spawnGap() * randomBetween(0.75, 1.3);
    if (game.course >= 3 && Math.random() < 0.18) serveDish();
  }
  const advance = (deltaSeconds * pace) / travelTime();
  for (let index = game.dishes.length - 1; index >= 0; index--) {
    const dish = itemAt(game.dishes, index);
    dish.progress += advance;
    // a lid lifts by itself once past .62 of the way, or keeps lifting once tapped (or while the
    // rabbi checks the table)
    if (dish.lid && (dish.progress > 0.62 || dish.lidLift > 0 || game.checkTime > 0))
      dish.lidLift = Math.min(1, dish.lidLift + deltaSeconds * 4);
    if (dish.progress >= 1) {
      game.dishes.splice(index, 1);
      eat(dish);
      // eating may have ended the meal
      if ((game.mode as Mode) !== 'play') return;
    }
  }
}

/* ---------- input: swipe to push, tap a lid to peek ---------- */

/** The pointer being tracked: where it is, where it started, when, and how far it has gone. */
interface Drag {
  x: number;
  y: number;
  startX: number;
  startY: number;
  /** game.clock when it went down */
  startTime: number;
  /** world px travelled so far */
  moved: number;
  pointerId: number;
}

let drag: Drag | null = null;

/** Whether the segment from `start` to `end` passes within `radius` of `centre`. */
function segmentHits(start: Point, end: Point, centre: Point, radius: number): boolean {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  // how far along the segment the closest point to the centre is, 0..1
  const along =
    lengthSquared !== 0
      ? clamp(((centre.x - start.x) * deltaX + (centre.y - start.y) * deltaY) / lengthSquared, 0, 1)
      : 0;
  const offsetX = start.x + deltaX * along - centre.x;
  const offsetY = start.y + deltaY * along - centre.y;
  return offsetX * offsetX + offsetY * offsetY <= radius * radius;
}

stage.addEventListener('pointerdown', (event) => {
  if (game.mode !== 'play') return;
  const world = worldPoint(canvas, event, WORLD_WIDTH, WORLD_HEIGHT);
  drag = {
    x: world.x,
    y: world.y,
    startX: world.x,
    startY: world.y,
    startTime: game.clock,
    moved: 0,
    pointerId: event.pointerId,
  };
  try {
    stage.setPointerCapture(event.pointerId);
  } catch {
    /* the pointer is already gone: the drag just ends early */
  }
});

stage.addEventListener('pointermove', (event) => {
  if (drag?.pointerId !== event.pointerId || game.mode !== 'play') return;
  const world = worldPoint(canvas, event, WORLD_WIDTH, WORLD_HEIGHT);
  const from = { x: drag.x, y: drag.y };
  const deltaX = world.x - from.x;
  const deltaY = world.y - from.y;
  drag.moved += Math.hypot(deltaX, deltaY);
  game.trail.push({ x1: from.x, y1: from.y, x2: world.x, y2: world.y, life: TRAIL_LIFE });
  if (drag.moved > SWIPE_MIN) {
    for (let index = game.dishes.length - 1; index >= 0; index--) {
      const dish = itemAt(game.dishes, index);
      if (segmentHits(from, world, dishCentre(dish), hitRadius(dish)))
        pushAway(dish, orDefault(deltaX, 0.01), deltaY);
    }
  }
  drag.x = world.x;
  drag.y = world.y;
});

/** A tap lifts the lid nearest to it (if close enough). */
function liftLidAt(x: number, y: number): void {
  let nearest: TableDish | null = null;
  let nearestDistance = 1e9;
  for (const dish of game.dishes) {
    if (!dish.lid || dish.lidLift > 0) continue;
    const centre = dishCentre(dish);
    const distance = Math.hypot(centre.x - x, centre.y - y);
    if (distance < hitRadius(dish) + 6 && distance < nearestDistance) {
      nearestDistance = distance;
      nearest = dish;
    }
  }
  if (nearest) {
    nearest.lidLift = 0.01; // starts it lifting (see update)
    sfx.lid();
  }
}

stage.addEventListener('pointerup', (event) => {
  if (drag?.pointerId !== event.pointerId) return;
  if (game.mode === 'play' && drag.moved < SWIPE_MIN && game.clock - drag.startTime < TAP_MAX) {
    if (onRabbi(drag.startX, drag.startY)) askRabbi();
    else liftLidAt(drag.startX, drag.startY);
  }
  drag = null;
});
stage.addEventListener('pointercancel', (event) => {
  if (drag?.pointerId === event.pointerId) drag = null;
});

const toggleMute = muteButton(byId('mute'));

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if ((key === 'Enter' || key === ' ') && event.target instanceof HTMLButtonElement) return;
  if (key === 'm' || key === 'M') {
    toggleMute();
    return;
  }
  if (intro.showing) {
    if (key === 'Escape') intro.skip();
    else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      intro.tap();
    }
    return;
  }
  if (winScene.showing) {
    if (key === 'Escape') winScene.skip();
    else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      winScene.tap();
    }
    return;
  }
  if (key === ' ' || key === 'Enter') {
    if (game.mode === 'title' || (game.mode === 'over' && overElement.hidden === false)) {
      event.preventDefault();
      startGame();
    }
  }
});

/* ---------- drawing (reads the state, never changes it) ---------- */

/* Sprites, built by tools/build_omakasher.py from art/sheets/24-29 and stored at 4x:
   bg 640x960, the private room with an empty table; hands 640x206, the diner's hands and
   chopsticks, drawn from canvas row HANDS_Y over the dishes; dish atlas: ATLAS_COLS columns of
   CELL_W x CELL_H cells, one dish per cell in the order of DISHES, all cut at one scale. */
const dishImg = img(DISH_IMG);
const bgImg = img(BG_IMG);
const handsImg = img(HANDS_IMG);
const rabbiImg = img(RABBI_IMG);
/** The rabbi's frames (36x38 at 4x): waving, asking, cheering. */
const RABBI_W = 144;
const RABBI_H = 152;
const RABBI_WAVE = 0;
const RABBI_ASK = 1;
const RABBI_CHEER = 2;
const CELL_W = 144;
const CELL_H = 128;
const ATLAS_COLS = 8;
const HANDS_Y = 754;

function loaded(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 1;
}

/** One dish from the atlas, standing on (x, y) at `scale`, optionally faded and spun. */
function drawDish(
  id: number,
  x: number,
  y: number,
  scale: number,
  alpha?: number,
  rotation?: number,
): void {
  const width = 36 * scale;
  const height = 32 * scale;
  ctx.save();
  ctx.globalAlpha = alpha ?? 1;
  if (rotation !== undefined && rotation !== 0) {
    // spin about the middle of the dish
    ctx.translate(x, y - height / 2);
    ctx.rotate(rotation);
    ctx.translate(-x, -(y - height / 2));
  }
  if (loaded(dishImg))
    ctx.drawImage(
      dishImg,
      (id % ATLAS_COLS) * CELL_W,
      Math.floor(id / ATLAS_COLS) * CELL_H,
      CELL_W,
      CELL_H,
      x - width / 2,
      y - height + 0.9 * scale,
      width,
      height,
    );
  else {
    ctx.fillStyle = '#eee';
    ctx.beginPath();
    ctx.ellipse(x, y - 6 * scale, 14 * scale, 6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A black-and-red lacquer dome with a gold rim and knob, `lift` (0..1) of the way off. */
function drawLid(x: number, y: number, scale: number, lift: number, alpha?: number): void {
  const radiusX = 15 * scale;
  const radiusY = 12 * scale;
  const top = y - 5 * scale - lift * 14 * scale;
  ctx.save();
  ctx.globalAlpha = (alpha ?? 1) * (1 - lift);
  ctx.fillStyle = '#1a0c0a';
  ctx.beginPath();
  ctx.ellipse(x, top, radiusX + 0.8, radiusY + 0.8, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#8a1c1a';
  ctx.beginPath();
  ctx.ellipse(x, top, radiusX, radiusY, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#b7302a';
  ctx.beginPath();
  ctx.ellipse(
    x - radiusX * 0.35,
    top - radiusY * 0.55,
    radiusX * 0.28,
    radiusY * 0.22,
    -0.4,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  paintRect('#d9a640', x - radiusX, top - 0.8 * scale, radiusX * 2, 1.4 * scale);
  paintRect('#1a0c0a', x - 2.2 * scale, top - radiusY - 2.2 * scale, 4.4 * scale, 2.6 * scale);
  paintRect('#d9a640', x - 1.6 * scale, top - radiusY - 1.8 * scale, 3.2 * scale, 1.8 * scale);
  if (lift === 0 && scale > 0.6)
    paintText(
      '?',
      x,
      top - radiusY * 0.62,
      '#ffd257',
      Math.max(4, Math.round(6 * scale)),
      'center',
    );
  ctx.restore();
}

function showName(dish: TableDish): boolean {
  if (game.checkTime > 0) return true; // the rabbi is reading them out
  const from = game.level.namesFrom;
  return from === 0 || (from < 1 && dish.progress >= from);
}

/** The dishes on the table, far ones first so nearer ones overlap them. */
function drawTable(): void {
  const farFirst = game.dishes.slice().sort((left, right) => left.progress - right.progress);
  const sway = game.sakeTime > 0 && !reduceMotion ? Math.sin(game.clock * 3) : 0;
  for (const tableDish of farFirst) {
    const scale = dishScale(tableDish.progress);
    const x = laneX(tableDish.lane, tableDish.progress) + sway * 2 * scale;
    const y = dishY(tableDish.progress);
    const fade = Math.min(1, tableDish.progress * 6);
    // shadow
    ctx.save();
    ctx.globalAlpha = 0.25 * fade;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(x, y - 0.5, 14 * scale, 3.2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (!tableDish.lid || tableDish.lidLift > 0.15) drawDish(tableDish.id, x, y, scale, fade);
    if (tableDish.lid && tableDish.lidLift < 1) drawLid(x, y, scale, tableDish.lidLift, fade);
    if (
      showName(tableDish) &&
      (!tableDish.lid || tableDish.lidLift >= 1) &&
      tableDish.progress > 0.18
    ) {
      const dish = dishById(tableDish.id);
      paintText(dish.name, x, y + 1, dish.drink ? '#9fd8ff' : '#fff3dc', 4, 'center');
    }
  }
}

/** Dishes leaving the table: eaten ones rise and shrink, pushed ones fly off spinning. */
function drawLeaving(): void {
  for (const leaving of game.leaving) {
    if (leaving.eaten) {
      drawDish(
        leaving.id,
        leaving.x,
        leaving.y - leaving.age * 20,
        leaving.scale * (1 - leaving.age * 2.2),
        1 - leaving.age * 3,
      );
      continue;
    }
    drawDish(
      leaving.id,
      leaving.x,
      leaving.y,
      leaving.scale,
      1 - leaving.age / FLUNG_LIFE,
      leaving.rotation,
    );
    if (leaving.lid) drawLid(leaving.x, leaving.y, leaving.scale, 0, 1 - leaving.age / FLUNG_LIFE);
  }
}

/** The rabbi at the far end of the room: waving and asking while he waits, cheering as he checks. */
function drawRabbi(): void {
  const rabbi = game.rabbi;
  if ((rabbi.state !== 'here' && rabbi.state !== 'checking') || !loaded(rabbiImg)) return;
  // in over 0.4 s, and out over the last 0.6 s of his check (or of his wait)
  const left = (rabbi.state === 'here' ? RABBI_WAITS : RABBI_CHECK) - rabbi.time;
  const alpha = clamp(Math.min(rabbi.time / 0.4, left / 0.6), 0, 1);
  let cell = Math.floor(game.clock * 1.5) % 2 !== 0 ? RABBI_WAVE : RABBI_ASK;
  if (rabbi.state === 'checking') cell = RABBI_CHEER;
  const top = RABBI_Y - RABBI_H / SCALE;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(
    rabbiImg,
    cell * RABBI_W,
    0,
    RABBI_W,
    RABBI_H,
    RABBI_X - RABBI_W / SCALE / 2,
    top,
    RABBI_W / SCALE,
    RABBI_H / SCALE,
  );
  ctx.restore();
  // a blinking "?" over him while he waits to be asked
  if (rabbi.state === 'here' && (reduceMotion || Math.floor(game.clock * 3) % 2 === 0))
    paintText('?', RABBI_X + 9, top - 5, '#ffd257', 6, 'center');
}

function drawTrail(): void {
  for (const segment of game.trail) {
    ctx.strokeStyle = 'rgba(255,243,220,' + String(segment.life / TRAIL_LIFE) + ')';
    ctx.lineWidth = (2.4 * segment.life) / TRAIL_LIFE + 0.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(segment.x1, segment.y1);
    ctx.lineTo(segment.x2, segment.y2);
    ctx.stroke();
  }
}

/** The course card, the belly meter, strikes, combo, power-up timers and the course banner. */
function drawHud(): void {
  const course = currentCourse();
  const courseIndex = game.course;
  // the course card, with a light per course and the course's time bar
  paintRect('#000', 4, 15, 152, 25);
  paintRect('#2a1710', 5, 16, 150, 23);
  paintRect('#d9a640', 5, 16, 150, 1);
  paintText(
    `${String(courseIndex + 1)}/${String(COURSES.length)} ${course.name}`,
    8,
    19,
    '#ffd257',
    6,
  );
  paintText(course.sub.toUpperCase(), 8, 28, '#e8cfa8', 4);
  for (let light = 0; light < COURSES.length; light++)
    paintRect(
      light < courseIndex ? '#d9a640' : light === courseIndex ? '#ffd257' : '#5a3a28',
      115 + light * 5,
      29,
      4,
      4,
    );
  paintRect('#5a3a28', 5, 37, 150, 2);
  paintRect('#ffd257', 5, 37, Math.round(150 * Math.min(1, game.courseTime / COURSE_LEN)), 2);
  // the belly: the goal, in quarters
  paintRect('#000', 4, 43, 152, 13);
  paintRect('#2a1710', 5, 44, 150, 11);
  paintText(t('FULL'), 8, 47, '#e8cfa8', 5);
  const barW = 104;
  const barX = 30;
  paintRect('#120b08', barX, 46, barW, 7);
  paintRect(
    game.fill >= 75 ? '#8fd14f' : '#d9a640',
    barX,
    46,
    Math.round((barW * game.fill) / GOAL),
    7,
  );
  for (let quarter = 1; quarter < 4; quarter++)
    paintRect('#2a1710', barX + Math.round((barW * quarter) / 4), 46, 1, 7);
  paintText(String(Math.floor(game.fill)) + '%', 152, 47, '#fff3dc', 5, 'right');
  // strikes: a red box with a white X per treif bite, "OY" for the ones left
  for (let strike = 0; strike < STRIKES; strike++) {
    const boxX = 8 + strike * 11;
    const used = strike < game.strikes;
    paintRect('#000', boxX, 59, 9, 9);
    paintRect(used ? '#c8322f' : '#3a2418', boxX + 1, 60, 7, 7);
    if (used) {
      paintRect('#fff3dc', boxX + 2, 61, 1, 1);
      paintRect('#fff3dc', boxX + 3, 62, 1, 1);
      paintRect('#fff3dc', boxX + 4, 63, 1, 1);
      paintRect('#fff3dc', boxX + 5, 64, 1, 1);
      paintRect('#fff3dc', boxX + 5, 61, 1, 1);
      paintRect('#fff3dc', boxX + 2, 64, 1, 1);
      paintRect('#fff3dc', boxX + 4, 62, 1, 1);
    } else paintText(t('OY'), boxX + 1, 61.5, '#7a5a48', 3);
  }
  paintText('x' + String(game.combo), 48, 60, game.combo > 1 ? '#ffd257' : '#7a5a48', 6);
  if (game.sakeTime > 0)
    paintText('SAKE x2 ' + String(Math.ceil(game.sakeTime)), 152, 60, '#ffd257', 4, 'right');
  if (game.teaTime > 0)
    paintText(
      t('TEA {n}', { n: Math.ceil(game.teaTime) }),
      152,
      game.sakeTime > 0 ? 66 : 60,
      '#9fd8ff',
      4,
      'right',
    );
  if (game.checkTime > 0)
    paintText(t('RABBI {n}', { n: Math.ceil(game.checkTime) }), 106, 60, '#fff3dc', 4, 'right');
  if (game.bannerTime > 0 && game.mode === 'play') {
    ctx.globalAlpha = Math.min(1, game.bannerTime * 2);
    paintRect('#000', 14, 84, 132, 26);
    paintRect('#8a1c1a', 15, 85, 130, 24);
    paintRect('#d9a640', 15, 85, 130, 1);
    paintRect('#d9a640', 15, 108, 130, 1);
    paintText(t('COURSE {n}', { n: courseIndex + 1 }), 80, 89, '#ffd257', 6, 'center');
    paintText(course.name + ' · ' + course.sub.toUpperCase(), 80, 99, '#fff3dc', 4, 'center');
    ctx.globalAlpha = 1;
  }
}

/** One frame. The shake calls Math.random, between update and the next frame, as it always did. */
function draw(): void {
  ctx.save();
  if (game.shakeTime > 0 && !reduceMotion)
    // jitter by up to 1.5 px sideways and 1 px up and down
    ctx.translate(-1.5 + Math.random() * 3, -1 + Math.random() * 2);
  if (loaded(bgImg)) ctx.drawImage(bgImg, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  else {
    paintRect('#3a2418', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    paintRect('#a8643a', 30, 120, 100, 85);
  }
  drawRabbi();
  drawTable();
  drawLeaving();
  if (loaded(handsImg))
    ctx.drawImage(handsImg, 0, HANDS_Y / SCALE, WORLD_WIDTH, handsImg.naturalHeight / SCALE);
  ctx.restore();
  drawTrail();
  for (const spark of game.sparks)
    paintRect(spark.colour, Math.round(spark.x), Math.round(spark.y), 1, 1);
  // tea tints the room blue; a treif bite flashes it red
  if (game.teaTime > 0) {
    ctx.fillStyle = 'rgba(120,190,255,' + String(0.1 * Math.min(1, game.teaTime)) + ')';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }
  if (game.oyTime > 0) {
    ctx.fillStyle = 'rgba(200,40,30,' + String((0.25 * game.oyTime) / OY_TIME) + ')';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }
  if (game.mode === 'play' || game.mode === 'over') drawHud();
  for (const floating of game.pops) {
    ctx.globalAlpha = Math.min(1, (floating.life / floating.maxLife) * 2);
    paintText(floating.text, floating.x, floating.y, floating.colour, floating.size, 'center');
  }
  ctx.globalAlpha = 1;
}

/* ---------- sound ---------- */

/** Plays `notes` one after another, `gap` seconds apart, each lasting `duration` at `volume`. */
function arpeggio(
  notes: readonly number[],
  duration: number,
  type: OscillatorType,
  volume: number,
  gap: number,
): void {
  notes.forEach((frequency, index) => {
    beep(frequency, duration, type, volume, 0, index * gap);
  });
}

const sfx = {
  /** a drink pushed away */
  swish(): void {
    beep(700, 0.09, 'sawtooth', 0.03, -450);
  },
  /** treif pushed away */
  push(): void {
    beep(330, 0.08, 'square', 0.05, 300);
    beep(880, 0.06, 'triangle', 0.04, 0, 0.05);
  },
  eat(): void {
    beep(660, 0.05, 'triangle', 0.05);
    beep(990, 0.07, 'triangle', 0.05, 0, 0.06);
  },
  /** treif eaten */
  oy(): void {
    beep(220, 0.18, 'square', 0.07, -90);
    beep(150, 0.25, 'square', 0.06, -40, 0.15);
  },
  /** kosher pushed away */
  waste(): void {
    beep(392, 0.1, 'triangle', 0.05, -120);
    beep(294, 0.16, 'triangle', 0.05, -80, 0.1);
  },
  lid(): void {
    beep(1320, 0.04, 'square', 0.04);
    beep(1760, 0.06, 'sine', 0.04, 0, 0.04);
  },
  tea(): void {
    arpeggio([880, 1175, 1480], 0.18, 'sine', 0.05, 0.1);
  },
  sake(): void {
    arpeggio([784, 988, 1175, 1568], 0.09, 'triangle', 0.06, 0.06);
  },
  /** the rabbi looks in */
  rabbi(): void {
    arpeggio([587, 784], 0.12, 'triangle', 0.05, 0.12);
  },
  /** a little hora as he checks the table */
  hora(): void {
    arpeggio([440, 523, 587, 659, 587, 523, 659, 880], 0.1, 'square', 0.04, 0.08);
  },
  course(): void {
    beep(523, 0.12, 'triangle', 0.05);
    beep(784, 0.2, 'triangle', 0.05, 0, 0.12);
  },
  /** soft page turn for cutscenes */
  page(): void {
    beep(523, 0.06, 'triangle', 0.035);
    beep(659, 0.08, 'triangle', 0.03, 0, 0.05);
  },
  /** Star Wars-inspired brassy arcade crawl fanfare */
  fanfare(): void {
    beep(293.66, 0.18, 'square', 0.04, 0, 0);
    beep(440, 0.36, 'square', 0.05, 0, 0.2);
    beep(392, 0.12, 'triangle', 0.045, 0, 0.62);
    beep(349.23, 0.12, 'triangle', 0.045, 0, 0.76);
    beep(329.63, 0.12, 'triangle', 0.045, 0, 0.9);
    beep(587.33, 0.42, 'square', 0.05, 0, 1.04);
    beep(440, 0.3, 'triangle', 0.045, 0, 1.5);
  },
  /** celebratory klezmer flourish for the rabbi's "Yatzata Tzadik!" */
  tzadik(): void {
    arpeggio([440, 466.16, 554.37, 587.33, 659.25, 587.33, 880], 0.13, 'triangle', 0.055, 0.09);
    beep(880, 0.35, 'square', 0.04, 0, 0.65);
  },
  win(): void {
    arpeggio([523, 659, 784, 1047, 784, 1047, 1319], 0.14, 'square', 0.05, 0.09);
  },
  over(): void {
    arpeggio([784, 659, 587, 440, 392], 0.28, 'triangle', 0.07, 0.2);
  },
};

/* A slow shamisen-ish loop on the miyako-bushi scale: TUNE holds indexes into NOTES, -1 a rest. */
const NOTES: readonly number[] = [293.66, 311.13, 392, 440, 466.16, 587.33, 622.25, 783.99];
const TUNE: readonly number[] = [
  5, -1, 4, 3, -1, 2, 3, -1, 4, -1, 5, 7, -1, 6, 5, -1, 3, -1, 2, 1, -1, 0, -1, -1, 2, 3, -1, 4, 3,
  -1, -1, -1,
];
/** Seconds per step, at normal speed and while tea slows time. */
const STEP = 0.28;
const SLOW_STEP = 0.42;

let tuneStep = 0;
let tuneWait = 0;

/** Back to the start of the tune, for a new meal. */
function resetMusic(): void {
  tuneStep = 0;
  tuneWait = 0;
}

/** Advances the tune by `deltaSeconds`; a bass note every 8 steps, alternating every 16. */
function music(deltaSeconds: number, slow: boolean): void {
  tuneWait -= deltaSeconds;
  if (tuneWait > 0) return;
  tuneWait += slow ? SLOW_STEP : STEP;
  const note = itemAt(TUNE, tuneStep % TUNE.length);
  if (note >= 0) beep(itemAt(NOTES, note), 0.22, 'triangle', 0.03, -8);
  if (tuneStep % 8 === 0) beep(tuneStep % 32 < 16 ? 73.4 : 98, 0.8, 'sine', 0.045);
  tuneStep++;
}

/* ---------- overlays and the HTML HUD ---------- */

function showScore(): void {
  scoreElement.textContent = String(Math.floor(game.score)).padStart(6, '0');
}

function setText(id: string, text: string): void {
  byId(id).textContent = text;
}

function setHtml(id: string, html: string): void {
  byId(id).innerHTML = html;
}

function verdict(): string {
  if (game.won) return t('GOCHISO-<br>SAMA!');
  return game.strikes >= STRIKES ? t('TOO MUCH<br>TREIF') : t('STILL<br>HUNGRY');
}

function rank(): string {
  if (game.won) return game.strikes === 0 ? t('MASHGIACH') : t('SATISFIED GUEST');
  if (game.strikes >= STRIKES) return t('OY VEY');
  if (game.fill >= 75) return t('ALMOST FULL');
  return game.fill >= 40 ? t('PECKISH') : t('STARVING');
}

/** Fills in the results panel (it shows once overDelay runs out). */
function showResults(base: number, bonus: string): void {
  setHtml('bonus', bonus);
  setHtml('verdict', verdict());
  setText('mode', levelLabel(game.level, base));
  setText('final', String(game.score));
  setText('rank', rank());
  setText('full', String(Math.floor(game.fill)));
  setText('course', String(game.course + 1));
  setText('best', String(game.best));
  // dish names go in as text, never as HTML
  const missesElement = byId('misses');
  missesElement.textContent = '';
  if (game.misses.length > 0) {
    missesElement.append(t('TREIF YOU ATE:'));
    for (const miss of game.misses) {
      missesElement.appendChild(document.createElement('br'));
      missesElement.append('\u00b7 ' + miss);
    }
  }
}

/* ---------- cutscenes: Star Wars ryokan intro & "Yatzata Tzadik!" win ---------- */

const intro = starWarsIntro({
  slides: INTRO_SLIDES,
  onSlide: (_index, slide) => {
    if (slide.kind === 'crawl') sfx.fanfare();
    else if (slide.kind === 'scene') sfx.page();
  },
  onTap: () => {
    sfx.page();
  },
  onEnd: () => {
    introSeen = true;
    if (introStartsGame) startGame();
    else {
      game.mode = 'title';
      titleElement.hidden = false;
    }
  },
});

const winScene = cutscene({
  pages: [WIN_PAGE],
  label: t('The rabbi celebrating with Ariel and Arielle'),
  onPage: () => {
    sfx.tzadik();
  },
  onTap: () => {
    sfx.page();
  },
  onEnd: () => {
    if (game.mode === 'over') overElement.hidden = false;
  },
});

function startIntro(launchGameAfter: boolean): void {
  unlockAudio();
  winScene.close();
  introStartsGame = launchGameAfter;
  game.mode = 'intro';
  titleElement.hidden = true;
  overElement.hidden = true;
  intro.start();
}

onLevelPick(LEVELS, (level) => {
  game.level = level;
  if (introSeen) startGame();
  else startIntro(true);
});
byId('watch-intro').addEventListener('click', () => {
  startIntro(false);
});
byId('levels').addEventListener('click', () => {
  intro.close();
  winScene.close();
  game.mode = 'title';
  overElement.hidden = true;
  titleElement.hidden = false;
});
byId('again').addEventListener('click', startGame);

showScore();
startLoop(update, draw);
