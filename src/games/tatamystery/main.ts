// Tatamystery: a quiet walk through an old merchant house in Nara, looking for the small things
// in each room. You stand where the photographs were taken, look around by dragging, and walk
// by tapping the soft lights that mark the ways on. The house itself is drawn by the engine's
// walkthrough view (engine/walk.ts) from the stops in assets.js, which
// tools/build_tatamystery.py writes from tools/tatamystery_stops.json.
//
// This module has, in order: the house (its stops, ways and finds), the visit (state and
// frame), input, the marks drawn over the view, and the HTML around it.
import { bestScore, reportProgress, reportScore } from '../engine/arcade';
import { beep, muteButton, unlockAudio } from '../engine/audio';
import { buttonById, byId, canvasById, context2d, need } from '../engine/dom';
import { prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { walkView } from '../engine/walk';
import type { Colour, WalkLamp, WalkStop } from '../engine/walk';
import { spotAt } from '../engine/walk-math';
import type { Spot, Vec3 } from '../engine/walk-math';
import { DEPTHS, PICTURES, STOPS } from './assets.js';
import { t } from './i18n';

/* ---------- the house ---------- */

/** A way on from a stop: where it is in the picture, and where it leads. */
interface Way extends Spot {
  to: string;
}
/** A thing to notice in a stop's picture. */
interface Find extends Spot {
  id: string;
}

const three = (list: readonly number[]): Vec3 => [list[0] ?? 0, list[1] ?? 0, list[2] ?? 0];

/** What each room is called, and what is said when its small thing is noticed. */
const ROOMS: Readonly<Record<string, string>> = {
  street: 'The street front',
  entrance: 'The entrance hall',
  passage: 'The earth-floor passage',
  front: 'The front room',
  brazier: 'The brazier room',
  lattice: 'The street lattice',
  boxstairs: 'The box-stair room',
  upstairs: 'The foot of the stairs',
  landing: 'The upstairs landing',
  upperhall: 'The upper hall',
  downstairs: 'The head of the stairs',
  backroom: 'The back room',
  alcove: 'The alcove',
  courtyard: 'The courtyard',
  veranda: 'The veranda corner',
  pine: 'The courtyard pine',
  steps: 'The storehouse steps',
  storehouse: 'The storehouse',
  driftwood: 'The driftwood corner',
  ladder: 'The storehouse ladder',
  garden: 'The back garden',
  wellcourt: 'The well court',
  kitchen: 'The kitchen passage',
};
const NOTICED: Readonly<Record<string, string>> = {
  sign: 'A blank wooden signboard by the door.',
  bucket: 'A water bucket, still full.',
  jar: 'A dark jar with its lid tied down.',
  kettle: 'An iron kettle, still on the brazier.',
  flowers: 'Winter flowers on an old chest.',
  wreath: 'A straw wreath for the new year.',
  crest: 'Brass corners on the stair drawers.',
  paperlamp: 'A paper lamp at the top of the stairs.',
  walllamp: 'A wall lamp of wood and paper.',
  models: 'A row of tiny model townhouses.',
  scroll: 'A scroll with nothing painted on it.',
  table: 'A round table of red lacquer.',
  vase: 'Red berries in a slim white vase.',
  door: 'A low door under its own little roof.',
  sandals: 'Wooden sandals with red straps.',
  fern: 'A fern in a clay pot.',
  leaves: 'The last red leaves of the year.',
  rope: 'Coils of straw rope on a shelf.',
  lantern: 'A small iron lantern on the floor.',
  branches: 'Bare branches laid across the mats.',
  gardenhouse: 'A garden house among the pines.',
  well: 'An old stone well.',
  range: 'The black cooking range and its pots.',
};

const ways = new Map<string, readonly Way[]>();
const finds = new Map<string, readonly Find[]>();
const shapes = new Map<string, number>();
const stops: WalkStop[] = STOPS.map((stop) => {
  ways.set(stop.id, stop.ways);
  finds.set(stop.id, stop.finds);
  const lamps: WalkLamp[] = stop.lamps.map((lamp) => ({ ...lamp, colour: three(lamp.colour) }));
  const pictures: Readonly<Record<string, string>> = PICTURES;
  const depths: Readonly<Record<string, string>> = DEPTHS;
  const ambient: Colour = three(stop.ambient);
  return {
    id: stop.id,
    picture: pictures[stop.id] ?? '',
    depth: depths[stop.id] ?? '',
    fov: stop.fov,
    near: stop.near,
    far: stop.far,
    at: three(stop.at),
    yaw: stop.yaw,
    ambient,
    lamps,
    ...('sun' in stop ? { sun: stop.sun } : {}),
  };
});
const FIRST = need(stops[0], 'a first stop').id;
const TOTAL = [...finds.values()].reduce((sum, list) => sum + list.length, 0);

/* ---------- the visit ---------- */

/** Points for each thing noticed, and for doing it all without dawdling. */
const PER_FIND = 20000;
const QUICK = 100000;
const QUICK_LOSS_PER_SECOND = 250;
/** Seconds a walk from one stop to the next takes. */
const STEP = 2.2;
/** Seconds a line of words stays up. */
const SAY = 3.2;

const canvasEl = canvasById('game');
const marksEl = canvasById('marks');
const marks = context2d(marksEl);
const reduceMotion = prefersReducedMotion();
/**
 * Automated browsers get the flat view, so the replay test's pixels don't depend on a graphics
 * card; #gpu in the address turns the real one on there too.
 */
const automated = navigator.webdriver && !location.hash.includes('gpu');
const walk = need(
  walkView(canvasEl, stops, { flat: automated, still: reduceMotion }),
  'a canvas to draw the house on',
);
const best = bestScore('tatamystery.best');

const game = {
  mode: 'title' as 'title' | 'walk' | 'done',
  clock: 0,
  /** Seconds since the visit began. */
  spent: 0,
  noticed: new Set<string>(),
  /** Seconds the words on screen have left. */
  saying: 0,
  /** 1 = black, easing to 0 as the house comes up out of the dark. */
  dark: 1,
  /** The stop the player was at last frame, to tell an arrival. */
  was: '',
};

const sayEl = byId('say');
function say(words: string): void {
  sayEl.textContent = t(words);
  sayEl.classList.add('on');
  game.saying = SAY;
}

function begin(): void {
  game.mode = 'walk';
  game.spent = 0;
  game.noticed.clear();
  game.dark = 1;
  game.was = '';
  walk.place(FIRST);
  byId('title').hidden = true;
  byId('done').hidden = true;
  byId('found').textContent = '0';
}

function finish(): void {
  game.mode = 'done';
  const score = Math.round(
    game.noticed.size * PER_FIND + Math.max(0, QUICK - game.spent * QUICK_LOSS_PER_SECOND),
  );
  if (score > best.read()) best.save(score);
  byId('final').textContent = String(score);
  byId('best').textContent = String(best.read());
  byId('done').hidden = false;
  reportScore(score);
}

/** The soft sound of a sock on tatami. */
function footfall(delay: number): void {
  beep(90, 0.09, 'triangle', 0.05, -40, delay);
}

function goTo(way: Way): void {
  // a way at the foot of the picture turns round and goes back: a shorter walk
  const seconds = way.v > 0.9 ? 1.5 : STEP;
  if (!walk.go(way.to, seconds, { u: way.u, v: way.v })) return;
  for (let step = 0; step < Math.round(seconds / 0.55); step++) footfall(0.15 + step * 0.55);
}

function notice(find: Find): void {
  game.noticed.add(find.id);
  byId('found').textContent = String(game.noticed.size);
  say(NOTICED[find.id] ?? '');
  beep(660, 0.5, 'sine', 0.06);
  beep(990, 0.9, 'sine', 0.04, 0, 0.12);
  reportProgress(game.noticed.size, TOTAL);
  if (game.noticed.size === TOTAL) finishSoon = 2.4;
}
/** Seconds until the visit ends, once everything is noticed (0 = not yet). */
let finishSoon = 0;

function update(dt: number): void {
  game.clock += dt;
  walk.update(dt);
  if (game.saying > 0) {
    game.saying -= dt;
    if (game.saying <= 0) sayEl.classList.remove('on');
  }
  if (game.mode !== 'walk') return;
  game.spent += dt;
  game.dark = Math.max(0, game.dark - dt / 1.8);
  if (walk.bound === null && walk.here !== game.was) {
    game.was = walk.here;
    say(ROOMS[walk.here] ?? '');
  }
  if (finishSoon > 0) {
    finishSoon -= dt;
    if (finishSoon <= 0) {
      finishSoon = 0;
      finish();
    }
  }
}

/* ---------- input ---------- */

/** A finger that is down: where it went down and where it is now, in CSS pixels. */
let held: {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
} | null = null;

canvasEl.addEventListener('pointerdown', (event) => {
  unlockAudio();
  if (game.mode !== 'walk') return;
  held = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    startX: event.clientX,
    startY: event.clientY,
    moved: false,
  };
  canvasEl.setPointerCapture(event.pointerId);
});

canvasEl.addEventListener('pointermove', (event) => {
  if (held?.id !== event.pointerId) return;
  const box = canvasEl.getBoundingClientRect();
  if (Math.hypot(event.clientX - held.startX, event.clientY - held.startY) > 8) held.moved = true;
  // the picture follows the finger: drag it right to see what is on the left
  if (held.moved) {
    walk.turn(
      (-(event.clientX - held.x) / box.width) * 2.4,
      ((event.clientY - held.y) / box.height) * 2.4,
    );
  }
  held.x = event.clientX;
  held.y = event.clientY;
});

function tap(clientX: number, clientY: number): void {
  if (walk.bound !== null) return;
  const box = canvasEl.getBoundingClientRect();
  const at = walk.inPicture((clientX - box.left) / box.width, (clientY - box.top) / box.height);
  if (!at) return;
  const shape = shapes.get(walk.here) ?? 1.33;
  const waiting = (finds.get(walk.here) ?? []).filter((find) => !game.noticed.has(find.id));
  const find = spotAt(waiting, at.u, at.v, shape);
  if (find) {
    notice(find);
    return;
  }
  const way = spotAt(
    (ways.get(walk.here) ?? []).map((w) => ({ reach: 0.13, ...w })),
    at.u,
    at.v,
    shape,
  );
  if (way) goTo(way);
}

const release = (event: PointerEvent): void => {
  if (held?.id !== event.pointerId) return;
  const wasTap = !held.moved && event.type === 'pointerup';
  held = null;
  if (wasTap && game.mode === 'walk') tap(event.clientX, event.clientY);
};
canvasEl.addEventListener('pointerup', release);
canvasEl.addEventListener('pointercancel', release);

addEventListener('keydown', (event) => {
  if (game.mode !== 'walk') {
    if (event.key === 'Enter' || event.key === ' ') begin();
    return;
  }
  if (event.key === 'ArrowLeft') walk.turn(-0.25, 0);
  else if (event.key === 'ArrowRight') walk.turn(0.25, 0);
  else if (event.key === 'ArrowUp') {
    const way = (ways.get(walk.here) ?? [])[0];
    if (way && walk.bound === null) goTo(way);
  } else if (event.key === 'ArrowDown') {
    const way = (ways.get(walk.here) ?? [])[1];
    if (way && walk.bound === null) goTo(way);
  }
});

/* ---------- the marks over the view ---------- */

/** Draws the ways on as soft breathing lights, and a glint on each thing not yet noticed. */
function drawMarks(): void {
  const wide = marksEl.clientWidth;
  const high = marksEl.clientHeight;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  if (marksEl.width !== Math.round(wide * ratio) || marksEl.height !== Math.round(high * ratio)) {
    marksEl.width = Math.round(wide * ratio);
    marksEl.height = Math.round(high * ratio);
  }
  marks.setTransform(ratio, 0, 0, ratio, 0, 0);
  marks.clearRect(0, 0, wide, high);
  if (game.mode !== 'walk' || walk.bound !== null) return;
  const unit = Math.min(wide, high) / 100;
  const breath = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(game.clock * 2.2);
  const show = 1 - game.dark;
  for (const way of ways.get(walk.here) ?? []) {
    const at = walk.onScreen(way.u, way.v);
    if (at?.seen !== true) continue;
    const x = at.x * wide;
    const y = at.y * high;
    const size = unit * (3.2 + breath * 0.8);
    const glow = marks.createRadialGradient(x, y, 0, x, y, size * 2.4);
    glow.addColorStop(0, `rgba(255,236,190,${String(0.5 * show)})`);
    glow.addColorStop(0.35, `rgba(255,214,150,${String(0.2 * show)})`);
    glow.addColorStop(1, 'rgba(255,214,150,0)');
    marks.fillStyle = glow;
    marks.beginPath();
    marks.arc(x, y, size * 2.4, 0, Math.PI * 2);
    marks.fill();
    marks.strokeStyle = `rgba(255,240,205,${String((0.55 + breath * 0.3) * show)})`;
    marks.lineWidth = unit * 0.45;
    marks.beginPath();
    marks.arc(x, y, size, 0, Math.PI * 2);
    marks.stroke();
  }
  // something in the room catches the light now and then
  for (const find of finds.get(walk.here) ?? []) {
    if (game.noticed.has(find.id)) continue;
    const at = walk.onScreen(find.u, find.v);
    if (at?.seen !== true) continue;
    const glint = reduceMotion ? 0.4 : Math.max(0, Math.sin(game.clock * 1.3 + find.u * 20)) ** 12;
    if (glint < 0.02) continue;
    const x = at.x * wide;
    const y = at.y * high;
    const arm = unit * 2.6 * glint;
    marks.strokeStyle = `rgba(255,255,240,${String(0.9 * glint * show)})`;
    marks.lineWidth = unit * 0.35;
    marks.beginPath();
    marks.moveTo(x - arm, y);
    marks.lineTo(x + arm, y);
    marks.moveTo(x, y - arm);
    marks.lineTo(x, y + arm);
    marks.stroke();
  }
}

function draw(): void {
  walk.draw(game.clock, { dark: game.mode === 'title' ? 0.55 : game.dark, bloom: 0.7 });
  drawMarks();
}

/* ---------- the page ---------- */

byId('of').textContent = String(TOTAL);
muteButton(byId('mute'));
buttonById('enter').addEventListener('click', () => {
  unlockAudio();
  begin();
});
buttonById('again').addEventListener('click', begin);
void walk.ready.then(() => {
  for (const stop of stops) {
    const image = new Image();
    image.src = stop.picture;
    void image.decode().then(() => {
      shapes.set(stop.id, image.naturalWidth / Math.max(1, image.naturalHeight));
    });
  }
});
startLoop(update, draw, { pauseWhenHidden: true });
