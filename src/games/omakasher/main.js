// Omakasher: swipe the treif away, let the kosher reach you, and be full before the 8 courses of a
// kaiseki run out. The menu, courses and levels are data in menu.js; this module has, in order:
// the world and table geometry, the rules' numbers, state, the rules (update), input, drawing
// (which only reads the state), sound, and the HTML overlays.
// Built into one inline script by tools/build-games.mjs.
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp, img, lerp, pixelPainter, prefersReducedMotion, textPainter } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { BG_IMG, DISH_IMG, HANDS_IMG } from './assets.js';
import { COURSES, COURSE_LEN, DISHES, GOAL, LEVELS, SAKES, STRIKES, TEAS } from './menu.js';

/* ---------- the world and the table ---------- */

/** The world is 160x240 pixels, drawn at 4x on the 640x960 canvas. */
const W = 160;
const H = 240;
const SCALE = 4;

/** Where a dish sits at the far end and at your place, and its scale there. */
const FAR_Y = 124;
const EAT_Y = 187;
const FAR_S = 0.4;
const NEAR_S = 1.22;

/** The y a dish sits at: a touch of perspective, slow far away, quick up close. */
function dishY(p) {
  return lerp(FAR_Y, EAT_Y, p * p * 0.35 + p * 0.65);
}

function dishScale(p) {
  return lerp(FAR_S, NEAR_S, p);
}

/** The x of lane -1, 0 or 1; the lanes fan out as they near you. */
function laneX(lane, p) {
  return 80 + lane * lerp(13, 40, p);
}

/** The middle of a dish's picture (its y is the bottom of the plate). */
function dishCentre(d) {
  const s = dishScale(d.p);
  return { x: laneX(d.lane, d.p), y: dishY(d.p) - 13 * s };
}

/** How close a swipe or tap must come to a dish's centre to touch it. */
function hitRadius(d) {
  return 13 * dishScale(d.p) + 3;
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

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // a 160x240 pixel world at 4x; sprites are stored at 4x
const stage = document.getElementById('stage');
const elScore = document.getElementById('score');
const elTitle = document.getElementById('title');
const elOver = document.getElementById('over');
const reduceMotion = prefersReducedMotion();
const px = pixelPainter(ctx);
const txt = textPainter(ctx);
const best = bestScore('omakasher.best');

/* ---------- state ---------- */

const game = {
  /** 'title' | 'play' | 'over' */
  mode: 'title',
  level: LEVELS[0],
  /** seconds since the page loaded (never reset) */
  clock: 0,
  /** seconds of this meal */
  playTime: 0,
  /** the shown score (capped) and the running total behind it */
  score: 0,
  rawScore: 0,
  best: best.read(),
  /** how full you are, 0..GOAL */
  fill: 0,
  strikes: 0,
  combo: 1,
  /** index into COURSES, and seconds into it */
  course: 0,
  courseTime: 0,
  /** seconds (of service time) to the next dish */
  spawnTimer: 0,
  /** dishes on the table: { id, lane: -1|0|1, p: 0..1 along the table, lid, lidLift: 0..1 } */
  dishes: [],
  /** dishes eaten or pushed away, animating out */
  leaving: [],
  /** floating text */
  pops: [],
  sparks: [],
  /** swipe trail segments */
  trail: [],
  /** "NAME: why" for each treif dish eaten, for the results */
  misses: [],
  won: false,
  /** seconds before the results show */
  overDelay: 0,
  /** power-up and effect timers, in seconds */
  teaTime: 0,
  sakeTime: 0,
  oyTime: 0,
  bannerTime: 0,
  shakeTime: 0,
  /** the last dish served, not to serve it twice in a row */
  lastDishId: -1,
  /** dishes served this meal */
  served: 0,
};

/* ---------- small helpers ---------- */

/** A random item of `list`; any but `avoid` when the list holds it and something else. */
function pick(list, avoid) {
  const i = list.indexOf(avoid);
  if (i < 0 || list.length < 2) return list[Math.floor(Math.random() * list.length)];
  const j = Math.floor(Math.random() * (list.length - 1));
  return list[j < i ? j : j + 1];
}

function rnd(a, b) {
  return a + Math.random() * (b - a);
}

/** Service speed: the level's, a little faster each course. */
function speed() {
  return game.level.speed * (1 + game.course * 0.05);
}

/** Seconds a dish takes from the far end to your place. */
function travelTime() {
  return 4.4 / speed();
}

/** Seconds between dishes. */
function spawnGap() {
  return Math.max(0.62, 1.55 / speed() - game.course * 0.04);
}

/* ---------- effects ---------- */

/** Floating text at (x, y), kept inside the screen. */
function pop(x, y, text, c, life, size) {
  const sz = size || 6;
  game.pops.push({
    x: clamp(x, 2 + (text.length * sz) / 2, W - 2 - (text.length * sz) / 2),
    y,
    text,
    c,
    life: life || 1,
    max: life || 1,
    s: sz,
  });
}

/** n sparks flying up from (x, y), in colours picked from `colours`. */
function burst(x, y, n, colours) {
  for (let i = 0; i < (reduceMotion ? 3 : n); i++)
    game.sparks.push({
      x,
      y,
      vx: rnd(-50, 50),
      vy: -rnd(20, 70),
      life: rnd(0.4, 0.8),
      c: pick(colours),
    });
}

/* ---------- the meal ---------- */

function startGame() {
  unlockAudio();
  Object.assign(game, {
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
  });
  resetMusic();
  elTitle.hidden = true;
  elOver.hidden = true;
  showScore();
  sfx.course();
}

/** The next dish's id: the first two are kosher, then 1 in 10 a drink, else by the level's odds. */
function chooseDish() {
  const course = COURSES[game.course];
  const r = Math.random();
  let list = course.kosher;
  let other = course.treif;
  if (game.served < 2)
    other = course.kosher; // a gentle start
  else if (r < 0.1) {
    const tea = Math.random() < 0.55;
    list = tea ? TEAS : SAKES;
    other = tea ? SAKES : TEAS;
  } else if (
    Math.random() >=
    game.level.kosherOdds * (course.lean || 1) + (course.lean ? 0.12 : 0)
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
function serveDish() {
  const free = [-1, 0, 1].filter((lane) => !game.dishes.some((d) => d.lane === lane && d.p < 0.38));
  if (!free.length) return;
  const id = chooseDish();
  const lane = pick(free);
  const lid = !DISHES[id].drink && Math.random() < game.level.lidOdds;
  // The original also rolled a wobble phase it never used; the roll stays so the random sequence,
  // and with it every replay, is unchanged.
  Math.random();
  game.dishes.push({ id, lane, p: 0, lid, lidLift: 0 });
}

function nextCourse() {
  game.course++;
  game.courseTime = 0;
  if (game.course >= COURSES.length) {
    game.course = COURSES.length - 1;
    endMeal();
    return;
  }
  game.bannerTime = BANNER_TIME;
  sfx.course();
}

/** Adds n points times the combo (and the sake doubling); returns what was added. */
function addPoints(n) {
  const v = n * game.combo * (game.sakeTime > 0 ? 2 : 1);
  game.rawScore += v;
  game.score = Math.min(MAX_SCORE, game.rawScore);
  showScore();
  return v;
}

/** A dish reached your place: you eat it, whatever it is. */
function eat(d) {
  const dish = DISHES[d.id];
  const x = laneX(d.lane, 1);
  const y = EAT_Y - 14;
  if (dish.kind === 'tea') {
    game.teaTime = TEA_TIME;
    sfx.tea();
    pop(x, y - 8, 'CALM: SLOW TIME', '#9fd8ff', 1.4, 5);
  } else if (dish.kind === 'sake') {
    game.sakeTime = SAKE_TIME;
    sfx.sake();
    pop(x, y - 8, 'KANPAI! x2', '#ffd257', 1.4, 6);
  } else if (dish.kind === 'kosher') {
    const got = dish.fills * game.level.fillRate;
    game.fill = Math.min(GOAL, game.fill + got);
    const v = addPoints(EAT_POINTS_PER_FILL * dish.fills);
    game.combo = Math.min(MAX_COMBO, game.combo + 1);
    sfx.eat();
    pop(x, y - 8, '+' + Math.round(got) + '% FULL', '#8fd14f', 1, 5);
    pop(x, y, '+' + v, '#fff3dc', 0.9, 5);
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
    pop(80, 96, 'OY! TREIF', '#ff5a4a', 1.6, 8);
    pop(80, 108, dish.why.toUpperCase(), '#ffb7a8', 1.8, 5);
    if (game.strikes >= STRIKES) endMeal();
  }
  game.leaving.push({ id: d.id, x, y: EAT_Y, s: dishScale(1), t: 0, eaten: true });
}

/** A swipe (dx, dy) hit dish d: it flies off the table. Good for treif, bad for kosher. */
function pushAway(d, dx, dy) {
  const dish = DISHES[d.id];
  const s = dishScale(d.p);
  const x = laneX(d.lane, d.p);
  const y = dishY(d.p);
  const m = Math.hypot(dx, dy) || 1;
  game.dishes.splice(game.dishes.indexOf(d), 1);
  game.leaving.push({
    id: d.id,
    x,
    y,
    s,
    vx: (dx / m) * 230,
    vy: (dy / m) * 230 - 40,
    rot: 0,
    vr: (dx < 0 ? -1 : 1) * rnd(6, 11),
    t: 0,
    lid: d.lid && d.lidLift < 1,
  });
  burst(x, y - 10 * s, 8, ['#fff3dc', '#ffd257', '#c8322f']);
  if (dish.kind === 'treif') {
    const v = addPoints(TREIF_PUSH_POINTS);
    game.combo = Math.min(MAX_COMBO, game.combo + 1);
    sfx.push();
    pop(x, y - 24 * s, 'TREIF! +' + v, '#ffd257', 0.9, 5);
  } else if (dish.kind === 'kosher') {
    game.combo = 1;
    game.rawScore = Math.max(0, game.rawScore - WASTE_PENALTY);
    game.score = Math.min(MAX_SCORE, game.rawScore);
    showScore();
    sfx.waste();
    pop(x, y - 24 * s, 'MOTTAINAI!', '#ff7a6a', 1.1, 5);
    pop(x, y - 16 * s, dish.name + ' WAS KOSHER', '#ffb7a8', 1.3, 4);
  } else sfx.swish(); // drinks: no harm done
}

/** Full, out of strikes or out of courses: the final score, sound, best, and the results. */
function endMeal() {
  if (game.mode !== 'play') return;
  game.mode = 'over';
  game.overDelay = game.won ? 2.2 : 1.2;
  let base = Math.floor(game.rawScore);
  let bonus = '';
  if (game.won) {
    // full before the meal ran out: a win bonus, more for strikes left and courses to spare
    const left = Math.max(0, Math.round(COURSES.length * COURSE_LEN - game.playTime));
    const clean = (STRIKES - game.strikes) * CLEAN_BONUS;
    const spare = left * TIME_BONUS;
    base += WIN_BONUS + clean + spare;
    bonus = `GOCHISOSAMA +${WIN_BONUS}<br>NO-OY +${clean} &middot; TIME +${spare}`;
    sfx.win();
  } else sfx.over();
  game.score = Math.min(MAX_SCORE, Math.round(base * game.level.m));
  reportScore(game.score);
  if (game.score > game.best) {
    game.best = game.score;
    best.save(game.best);
  }
  showResults(base, bonus);
  showScore();
}

/* ---------- update ---------- */

/** Ages the effects; they keep going on the title and results screens. */
function updateEffects(dt) {
  for (let i = game.pops.length - 1; i >= 0; i--) {
    const p = game.pops[i];
    p.life -= dt;
    p.y -= 10 * dt;
    if (p.life <= 0) game.pops.splice(i, 1);
  }
  for (let i = game.sparks.length - 1; i >= 0; i--) {
    const q = game.sparks[i];
    q.life -= dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.vy += 160 * dt;
    if (q.life <= 0) game.sparks.splice(i, 1);
  }
  for (let i = game.leaving.length - 1; i >= 0; i--) {
    const g = game.leaving[i];
    g.t += dt;
    if (g.eaten) {
      if (g.t > EATEN_LIFE) game.leaving.splice(i, 1);
      continue;
    }
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.vy += 120 * dt;
    g.rot += g.vr * dt;
    if (g.t > FLUNG_LIFE || g.y > H + 30 || g.y < -40 || g.x < -40 || g.x > W + 40)
      game.leaving.splice(i, 1);
  }
  for (let i = game.trail.length - 1; i >= 0; i--) {
    game.trail[i].t -= dt;
    if (game.trail[i].t <= 0) game.trail.splice(i, 1);
  }
}

function update(dt) {
  game.clock += dt;
  updateEffects(dt);
  if (game.mode === 'over') {
    game.overDelay -= dt;
    if (game.overDelay <= 0 && elOver.hidden) elOver.hidden = false;
    return;
  }
  if (game.mode !== 'play') return;
  music(dt, game.teaTime > 0);
  const pace = game.teaTime > 0 ? 0.5 : 1; // tea slows the whole service (not the clock)
  game.playTime += dt;
  game.courseTime += dt;
  game.teaTime = Math.max(0, game.teaTime - dt);
  game.sakeTime = Math.max(0, game.sakeTime - dt);
  game.oyTime = Math.max(0, game.oyTime - dt);
  game.bannerTime = Math.max(0, game.bannerTime - dt);
  game.shakeTime = Math.max(0, game.shakeTime - dt);
  if (game.courseTime >= COURSE_LEN) {
    nextCourse();
    if (game.mode !== 'play') return;
  }
  // the kitchen stops sending dishes 1.2 s before the course ends; from course 4 it may send two
  game.spawnTimer -= dt * pace;
  if (game.spawnTimer <= 0 && game.courseTime < COURSE_LEN - 1.2) {
    serveDish();
    game.spawnTimer = spawnGap() * rnd(0.75, 1.3);
    if (game.course >= 3 && Math.random() < 0.18) serveDish();
  }
  const advance = (dt * pace) / travelTime();
  for (let i = game.dishes.length - 1; i >= 0; i--) {
    const d = game.dishes[i];
    d.p += advance;
    // a lid lifts by itself once past .62 of the way, or keeps lifting once tapped
    if (d.lid && (d.p > 0.62 || d.lidLift > 0)) d.lidLift = Math.min(1, d.lidLift + dt * 4);
    if (d.p >= 1) {
      game.dishes.splice(i, 1);
      eat(d);
      if (game.mode !== 'play') return;
    }
  }
}

/* ---------- input: swipe to push, tap a lid to peek ---------- */

/** The pointer being tracked: where it is, where it started, when, and how far it has gone. */
let drag = null;

function toWorld(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

/** Whether segment a-b passes within r of point c. */
function segmentHits(a, b, c, r) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = dx * dx + dy * dy;
  const t = l ? clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / l, 0, 1) : 0;
  const x = a.x + dx * t - c.x;
  const y = a.y + dy * t - c.y;
  return x * x + y * y <= r * r;
}

stage.addEventListener('pointerdown', (e) => {
  if (game.mode !== 'play') return;
  const w = toWorld(e);
  drag = { x: w.x, y: w.y, sx: w.x, sy: w.y, t: game.clock, moved: 0, id: e.pointerId };
  try {
    stage.setPointerCapture(e.pointerId);
  } catch {
    /* the pointer is already gone: the drag just ends early */
  }
});

stage.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id || game.mode !== 'play') return;
  const w = toWorld(e);
  const a = { x: drag.x, y: drag.y };
  const dx = w.x - a.x;
  const dy = w.y - a.y;
  drag.moved += Math.hypot(dx, dy);
  game.trail.push({ x1: a.x, y1: a.y, x2: w.x, y2: w.y, t: TRAIL_LIFE });
  if (drag.moved > SWIPE_MIN) {
    for (let i = game.dishes.length - 1; i >= 0; i--) {
      const d = game.dishes[i];
      if (segmentHits(a, w, dishCentre(d), hitRadius(d))) pushAway(d, dx || 0.01, dy);
    }
  }
  drag.x = w.x;
  drag.y = w.y;
});

/** A tap lifts the lid nearest to it (if close enough). */
function liftLidAt(x, y) {
  let nearest = null;
  let nearestDist = 1e9;
  game.dishes.forEach((d) => {
    if (!d.lid || d.lidLift > 0) return;
    const c = dishCentre(d);
    const dist = Math.hypot(c.x - x, c.y - y);
    if (dist < hitRadius(d) + 6 && dist < nearestDist) {
      nearestDist = dist;
      nearest = d;
    }
  });
  if (nearest) {
    nearest.lidLift = 0.01; // starts it lifting (see update)
    sfx.lid();
  }
}

stage.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (game.mode === 'play' && drag.moved < SWIPE_MIN && game.clock - drag.t < TAP_MAX)
    liftLidAt(drag.sx, drag.sy);
  drag = null;
});
stage.addEventListener('pointercancel', (e) => {
  if (drag && e.pointerId === drag.id) drag = null;
});

const toggleMute = muteButton(document.getElementById('mute'));

window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === ' ' || k === 'Enter') {
    if (game.mode === 'title' || (game.mode === 'over' && game.overDelay <= 0)) {
      e.preventDefault();
      startGame();
    }
  } else if (k === 'm' || k === 'M') toggleMute();
});

/* ---------- drawing (reads the state, never changes it) ---------- */

/* Sprites, built by tools/build_omakasher.py from art/sheets/24-29 and stored at 4x:
   bg 640x960, the private room with an empty table; hands 640x206, the diner's hands and
   chopsticks, drawn from canvas row HANDS_Y over the dishes; dish atlas: ATLAS_COLS columns of
   CELL_W x CELL_H cells, one dish per cell in the order of DISHES, all cut at one scale. */
const dishImg = img(DISH_IMG);
const bgImg = img(BG_IMG);
const handsImg = img(HANDS_IMG);
const CELL_W = 144;
const CELL_H = 128;
const ATLAS_COLS = 8;
const HANDS_Y = 754;

function loaded(i) {
  return i.complete && i.naturalWidth > 1;
}

/** One dish from the atlas, standing on (x, y) at scale s, optionally faded and spun. */
function drawDish(id, x, y, s, alpha, rot) {
  const w = 36 * s;
  const h = 32 * s;
  ctx.save();
  ctx.globalAlpha = alpha ?? 1;
  if (rot) {
    // spin about the middle of the dish
    ctx.translate(x, y - h / 2);
    ctx.rotate(rot);
    ctx.translate(-x, -(y - h / 2));
  }
  if (loaded(dishImg))
    ctx.drawImage(
      dishImg,
      (id % ATLAS_COLS) * CELL_W,
      Math.floor(id / ATLAS_COLS) * CELL_H,
      CELL_W,
      CELL_H,
      x - w / 2,
      y - h + 0.9 * s,
      w,
      h,
    );
  else {
    ctx.fillStyle = '#eee';
    ctx.beginPath();
    ctx.ellipse(x, y - 6 * s, 14 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A black-and-red lacquer dome with a gold rim and knob, `lift` (0..1) of the way off. */
function drawLid(x, y, s, lift, alpha) {
  const w = 15 * s;
  const h = 12 * s;
  const top = y - 5 * s - lift * 14 * s;
  ctx.save();
  ctx.globalAlpha = (alpha ?? 1) * (1 - lift);
  ctx.fillStyle = '#1a0c0a';
  ctx.beginPath();
  ctx.ellipse(x, top, w + 0.8, h + 0.8, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#8a1c1a';
  ctx.beginPath();
  ctx.ellipse(x, top, w, h, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#b7302a';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.35, top - h * 0.55, w * 0.28, h * 0.22, -0.4, 0, Math.PI * 2);
  ctx.fill();
  px('#d9a640', x - w, top - 0.8 * s, w * 2, 1.4 * s);
  px('#1a0c0a', x - 2.2 * s, top - h - 2.2 * s, 4.4 * s, 2.6 * s);
  px('#d9a640', x - 1.6 * s, top - h - 1.8 * s, 3.2 * s, 1.8 * s);
  if (lift === 0 && s > 0.6)
    txt('?', x, top - h * 0.62, '#ffd257', Math.max(4, Math.round(6 * s)), 'center');
  ctx.restore();
}

function showName(d) {
  const from = game.level.namesFrom;
  return from === 0 || (from < 1 && d.p >= from);
}

/** The dishes on the table, far ones first so nearer ones overlap them. */
function drawTable() {
  const list = game.dishes.slice().sort((a, b) => a.p - b.p);
  const sway = game.sakeTime > 0 && !reduceMotion ? Math.sin(game.clock * 3) : 0;
  for (const d of list) {
    const s = dishScale(d.p);
    const x = laneX(d.lane, d.p) + sway * 2 * s;
    const y = dishY(d.p);
    const fade = Math.min(1, d.p * 6);
    // shadow
    ctx.save();
    ctx.globalAlpha = 0.25 * fade;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(x, y - 0.5, 14 * s, 3.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (!d.lid || d.lidLift > 0.15) drawDish(d.id, x, y, s, fade);
    if (d.lid && d.lidLift < 1) drawLid(x, y, s, d.lidLift, fade);
    if (showName(d) && (!d.lid || d.lidLift >= 1) && d.p > 0.18) {
      const dish = DISHES[d.id];
      txt(dish.name, x, y + 1, dish.drink ? '#9fd8ff' : '#fff3dc', 4, 'center');
    }
  }
}

/** Dishes leaving the table: eaten ones rise and shrink, pushed ones fly off spinning. */
function drawLeaving() {
  for (const g of game.leaving) {
    if (g.eaten) {
      drawDish(g.id, g.x, g.y - g.t * 20, g.s * (1 - g.t * 2.2), 1 - g.t * 3);
      continue;
    }
    drawDish(g.id, g.x, g.y, g.s, 1 - g.t / FLUNG_LIFE, g.rot);
    if (g.lid) drawLid(g.x, g.y, g.s, 0, 1 - g.t / FLUNG_LIFE);
  }
}

function drawTrail() {
  for (const t of game.trail) {
    ctx.strokeStyle = 'rgba(255,243,220,' + t.t / TRAIL_LIFE + ')';
    ctx.lineWidth = (2.4 * t.t) / TRAIL_LIFE + 0.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
  }
}

/** The course card, the belly meter, strikes, combo, power-up timers and the course banner. */
function drawHud() {
  const course = COURSES[game.course];
  const n = game.course;
  // the course card, with a light per course and the course's time bar
  px('#000', 4, 15, 152, 25);
  px('#2a1710', 5, 16, 150, 23);
  px('#d9a640', 5, 16, 150, 1);
  txt(`${n + 1}/${COURSES.length} ${course.name}`, 8, 19, '#ffd257', 6);
  txt(course.sub.toUpperCase(), 8, 28, '#e8cfa8', 4);
  for (let k = 0; k < COURSES.length; k++)
    px(k < n ? '#d9a640' : k === n ? '#ffd257' : '#5a3a28', 115 + k * 5, 29, 4, 4);
  px('#5a3a28', 5, 37, 150, 2);
  px('#ffd257', 5, 37, Math.round(150 * Math.min(1, game.courseTime / COURSE_LEN)), 2);
  // the belly: the goal, in quarters
  px('#000', 4, 43, 152, 13);
  px('#2a1710', 5, 44, 150, 11);
  txt('FULL', 8, 47, '#e8cfa8', 5);
  const barW = 104;
  const barX = 30;
  px('#120b08', barX, 46, barW, 7);
  px(game.fill >= 75 ? '#8fd14f' : '#d9a640', barX, 46, Math.round((barW * game.fill) / GOAL), 7);
  for (let k = 1; k < 4; k++) px('#2a1710', barX + Math.round((barW * k) / 4), 46, 1, 7);
  txt(Math.floor(game.fill) + '%', 152, 47, '#fff3dc', 5, 'right');
  // strikes: a red box with a white X per treif bite, "OY" for the ones left
  for (let k = 0; k < STRIKES; k++) {
    const sx = 8 + k * 11;
    const used = k < game.strikes;
    px('#000', sx, 59, 9, 9);
    px(used ? '#c8322f' : '#3a2418', sx + 1, 60, 7, 7);
    if (used) {
      px('#fff3dc', sx + 2, 61, 1, 1);
      px('#fff3dc', sx + 3, 62, 1, 1);
      px('#fff3dc', sx + 4, 63, 1, 1);
      px('#fff3dc', sx + 5, 64, 1, 1);
      px('#fff3dc', sx + 5, 61, 1, 1);
      px('#fff3dc', sx + 2, 64, 1, 1);
      px('#fff3dc', sx + 4, 62, 1, 1);
    } else txt('OY', sx + 1, 61.5, '#7a5a48', 3);
  }
  txt('x' + game.combo, 48, 60, game.combo > 1 ? '#ffd257' : '#7a5a48', 6);
  if (game.sakeTime > 0) txt('SAKE x2 ' + Math.ceil(game.sakeTime), 152, 60, '#ffd257', 4, 'right');
  if (game.teaTime > 0)
    txt('TEA ' + Math.ceil(game.teaTime), 152, game.sakeTime > 0 ? 66 : 60, '#9fd8ff', 4, 'right');
  if (game.bannerTime > 0 && game.mode === 'play') {
    ctx.globalAlpha = Math.min(1, game.bannerTime * 2);
    px('#000', 14, 84, 132, 26);
    px('#8a1c1a', 15, 85, 130, 24);
    px('#d9a640', 15, 85, 130, 1);
    px('#d9a640', 15, 108, 130, 1);
    txt('COURSE ' + (n + 1), 80, 89, '#ffd257', 6, 'center');
    txt(course.name + ' · ' + course.sub.toUpperCase(), 80, 99, '#fff3dc', 4, 'center');
    ctx.globalAlpha = 1;
  }
}

/** One frame. The shake calls Math.random, between update and the next frame, as it always did. */
function draw() {
  ctx.save();
  if (game.shakeTime > 0 && !reduceMotion)
    // jitter by up to 1.5 px sideways and 1 px up and down
    ctx.translate(-1.5 + Math.random() * 3, -1 + Math.random() * 2);
  if (loaded(bgImg)) ctx.drawImage(bgImg, 0, 0, W, H);
  else {
    px('#3a2418', 0, 0, W, H);
    px('#a8643a', 30, 120, 100, 85);
  }
  drawTable();
  drawLeaving();
  if (loaded(handsImg))
    ctx.drawImage(handsImg, 0, HANDS_Y / SCALE, W, handsImg.naturalHeight / SCALE);
  ctx.restore();
  drawTrail();
  for (const q of game.sparks) px(q.c, Math.round(q.x), Math.round(q.y), 1, 1);
  // tea tints the room blue; a treif bite flashes it red
  if (game.teaTime > 0) {
    ctx.fillStyle = 'rgba(120,190,255,' + 0.1 * Math.min(1, game.teaTime) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (game.oyTime > 0) {
    ctx.fillStyle = 'rgba(200,40,30,' + (0.25 * game.oyTime) / OY_TIME + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (game.mode === 'play' || game.mode === 'over') drawHud();
  for (const p of game.pops) {
    ctx.globalAlpha = Math.min(1, (p.life / p.max) * 2);
    txt(p.text, p.x, p.y, p.c, p.s, 'center');
  }
  ctx.globalAlpha = 1;
}

/* ---------- sound ---------- */

/** Plays `notes` one after another, `gap` seconds apart. */
function arpeggio(notes, d, type, v, gap) {
  notes.forEach((f, i) => {
    beep(f, d, type, v, 0, i * gap);
  });
}

const sfx = {
  /** a drink pushed away */
  swish() {
    beep(700, 0.09, 'sawtooth', 0.03, -450);
  },
  /** treif pushed away */
  push() {
    beep(330, 0.08, 'square', 0.05, 300);
    beep(880, 0.06, 'triangle', 0.04, 0, 0.05);
  },
  eat() {
    beep(660, 0.05, 'triangle', 0.05);
    beep(990, 0.07, 'triangle', 0.05, 0, 0.06);
  },
  /** treif eaten */
  oy() {
    beep(220, 0.18, 'square', 0.07, -90);
    beep(150, 0.25, 'square', 0.06, -40, 0.15);
  },
  /** kosher pushed away */
  waste() {
    beep(392, 0.1, 'triangle', 0.05, -120);
    beep(294, 0.16, 'triangle', 0.05, -80, 0.1);
  },
  lid() {
    beep(1320, 0.04, 'square', 0.04);
    beep(1760, 0.06, 'sine', 0.04, 0, 0.04);
  },
  tea() {
    arpeggio([880, 1175, 1480], 0.18, 'sine', 0.05, 0.1);
  },
  sake() {
    arpeggio([784, 988, 1175, 1568], 0.09, 'triangle', 0.06, 0.06);
  },
  course() {
    beep(523, 0.12, 'triangle', 0.05);
    beep(784, 0.2, 'triangle', 0.05, 0, 0.12);
  },
  win() {
    arpeggio([523, 659, 784, 1047, 784, 1047, 1319], 0.14, 'square', 0.05, 0.09);
  },
  over() {
    arpeggio([784, 659, 587, 440, 392], 0.28, 'triangle', 0.07, 0.2);
  },
};

/* A slow shamisen-ish loop on the miyako-bushi scale: TUNE holds indexes into NOTES, -1 a rest. */
const NOTES = [293.66, 311.13, 392, 440, 466.16, 587.33, 622.25, 783.99];
const TUNE = [
  5, -1, 4, 3, -1, 2, 3, -1, 4, -1, 5, 7, -1, 6, 5, -1, 3, -1, 2, 1, -1, 0, -1, -1, 2, 3, -1, 4, 3,
  -1, -1, -1,
];
/** Seconds per step, at normal speed and while tea slows time. */
const STEP = 0.28;
const SLOW_STEP = 0.42;

let tuneStep = 0;
let tuneWait = 0;

/** Back to the start of the tune, for a new meal. */
function resetMusic() {
  tuneStep = 0;
  tuneWait = 0;
}

/** Advances the tune by `dt` seconds; a bass note every 8 steps, alternating every 16. */
function music(dt, slow) {
  tuneWait -= dt;
  if (tuneWait > 0) return;
  tuneWait += slow ? SLOW_STEP : STEP;
  const note = TUNE[tuneStep % TUNE.length];
  if (note >= 0) beep(NOTES[note], 0.22, 'triangle', 0.03, -8);
  if (tuneStep % 8 === 0) beep(tuneStep % 32 < 16 ? 73.4 : 98, 0.8, 'sine', 0.045);
  tuneStep++;
}

/* ---------- overlays and the HTML HUD ---------- */

function showScore() {
  elScore.textContent = String(Math.floor(game.score)).padStart(6, '0');
}

function setText(id, text) {
  document.getElementById(id).textContent = text;
}

function setHtml(id, html) {
  document.getElementById(id).innerHTML = html;
}

function verdict() {
  if (game.won) return 'GOCHISO-<br>SAMA!';
  return game.strikes >= STRIKES ? 'TOO MUCH<br>TREIF' : 'STILL<br>HUNGRY';
}

function rank() {
  if (game.won) return game.strikes === 0 ? 'MASHGIACH' : 'SATISFIED GUEST';
  if (game.strikes >= STRIKES) return 'OY VEY';
  if (game.fill >= 75) return 'ALMOST FULL';
  return game.fill >= 40 ? 'PECKISH' : 'STARVING';
}

/** Fills in the results panel (it shows once overDelay runs out). */
function showResults(base, bonus) {
  setHtml('bonus', bonus);
  setHtml('verdict', verdict());
  setText('mode', levelLabel(game.level, base));
  setText('final', String(game.score));
  setText('rank', rank());
  setText('full', String(Math.floor(game.fill)));
  setText('course', String(game.course + 1));
  setText('best', String(game.best));
  // dish names go in as text, never as HTML
  const el = document.getElementById('misses');
  el.textContent = '';
  if (game.misses.length) {
    el.append('TREIF YOU ATE:');
    for (const m of game.misses) el.append(document.createElement('br'), '\u00b7 ' + m);
  }
}

onLevelPick(LEVELS, (level) => {
  game.level = level;
  startGame();
});
document.getElementById('levels').addEventListener('click', () => {
  game.mode = 'title';
  elOver.hidden = true;
  elTitle.hidden = false;
});
document.getElementById('again').addEventListener('click', startGame);

showScore();
startLoop(update, draw);
