// Tatamystery: a quiet walk through two old merchant houses in Nara, looking for the small things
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
  /** True for the way back to where the player came from, rather than on through a doorway. */
  back?: boolean;
  /** Where across a full-circle room (0..1) the player arrives looking. */
  facing?: number;
}
/** Something in a picture that moves a little: leaves in the air, steam, a leaf coming down. */
interface Alive {
  kind: string;
  u: number;
  v: number;
  r: number;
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
  middle: 'The middle room',
  stove: 'The cooking stoves',
  bath: 'The bath closet',
  detached: 'The garden room',
  tearoom: 'The hearth room',
  loft: 'The storehouse loft',
  sidepath: 'The side path',
  gate: 'The back gate',
  mirror: 'The mirror corner',
  covered: 'The covered passage',
  alley: 'The side alley',
  entry: 'The entry court',
  bkitchen: 'The kitchen',
  chests: 'The kitchen chests',
  longkitchen: 'The long kitchen',
  claystove: 'The clay stove',
  cabinet: 'The shop room',
  kitchenview: 'The kitchen from the house',
  stairs: 'The stair chest',
  ladderb: 'The loft stairs',
  slant: 'The upstairs room',
  eightmat: 'The eight-mat room',
  tpassage: 'The room with the alcove',
  blattice: 'The lattice panel',
  hooks: 'The corner with the hooks',
  great: 'The great room',
  greatback: 'The great room, looking back',
  shelves: 'The staggered shelves',
  greatalcove: 'The great alcove',
  altar: 'The altar room',
  sixmat: 'The six-mat room',
  oldpost: 'The alcove with the old post',
  bcourt: 'The inner courtyard',
  basin: 'The water basin',
  tea: 'The tea room',
  teawindow: 'The tea room hearth',
  bveranda: 'The moss garden',
  flowerwin: 'The flower window',
  hanging: 'The hanging lantern',
  roundroom: 'The round window room',
  darkpass: 'The dim passage',
};
const NOTICED: Readonly<Record<string, string>> = {
  sign: 'A blank wooden signboard by the door.',
  bucket: 'A water bucket, still full.',
  jar: 'A dark jar with its lid tied down.',
  kettle: 'An iron kettle, still on the brazier.',
  flowers: 'White flowers in a blue vase.',
  wreath: 'The street, seen through the lattice.',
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
  pots: 'Iron pots, lids on, over a cold fire.',
  tub: 'A cedar bathtub, bound with hoops.',
  bamboo: 'Young bamboo by the veranda.',
  hearth: 'A kettle on a sunken hearth.',
  twigs: 'Bare twigs in a dark jar.',
  wall: 'An earthen wall, worn by rain.',
  moss: 'Moss on the roof of the gate.',
  glass: 'A round mirror on a red stand.',
  cushions: 'Black cushions set out on a bench.',
  beam: 'A beam still shaped like its tree.',
  ladle: 'A bamboo ladle on a stone basin.',
  stonelamp: 'A small stone lantern by the path.',
  zori: 'Straw sandals left by the step.',
  pull: 'A rope hung from the rafters.',
  ironkettle: 'A black kettle on the earth floor.',
  carving: 'A carved and gilded beam.',
  ring: 'A straw ring in the window.',
  baskets: 'Baskets stacked by the cupboard.',
  drawers: 'Drawers built into the stairs.',
  dark: 'The dark at the top of the stairs.',
  brace: 'A slanted brace across the wall.',
  transom: 'A transom of fine lattice.',
  camellia: 'White flowers in the alcove.',
  panel: 'A little window of old reeds.',
  pegs: 'Brass hooks in a row.',
  lowtable: 'A long low table, polished dark.',
  goldleaf: 'Doors covered in gold leaf.',
  dolls: 'Two dolls, an emperor and an empress.',
  lady: 'A court lady on a blue scroll.',
  shrine: 'A small black altar on gold.',
  ceiling: 'A ceiling of woven squares.',
  post: 'A post left as the tree grew.',
  chain: 'A rain chain from the eaves.',
  spout: 'Water running from a bamboo spout.',
  teascroll: 'One flower under a hanging scroll.',
  pit: 'A hearth cut into the mats.',
  maple: 'Red leaves fallen on the moss.',
  flower: 'A window shaped like a flower.',
  ironlamp: 'An iron lantern on a chain.',
  moon: 'A window as round as the moon.',
  glow: 'One small lamp, far down the passage.',
};

const ways = new Map<string, readonly Way[]>();
const finds = new Map<string, readonly Find[]>();
const shapes = new Map<string, number>();
const turns = new Map<string, { left: string; right: string }>();
/** The stops that are a full circle, which the player turns freely in. */
const rounds = new Set<string>();
const alive = new Map<string, readonly Alive[]>();
const stops: WalkStop[] = STOPS.map((stop) => {
  ways.set(stop.id, stop.ways);
  finds.set(stop.id, stop.finds);
  if ('turns' in stop) turns.set(stop.id, stop.turns);
  if ('ring' in stop) rounds.add(stop.id);
  const moving: readonly Alive[] = 'alive' in stop ? stop.alive : [];
  alive.set(stop.id, moving);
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
    sways: moving.filter((one) => one.kind === 'sway'),
    ...('ring' in stop ? { ring: true } : {}),
  };
});
/** Where a visit begins. A test can begin elsewhere, with #at=<stop> in the address. */
const asked = navigator.webdriver ? /at=(\w+)/.exec(location.hash)?.[1] : undefined;
const FIRST = need(stops.find((stop) => stop.id === asked) ?? stops[0], 'a first stop').id;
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
  // going back is a plain change of view and a shorter walk; going on walks in through the way
  const seconds = way.back === true ? 1.3 : STEP;
  const how = way.back === true ? 'step' : { u: way.u, v: way.v };
  if (!walk.go(way.to, seconds, how, way.facing)) return;
  for (let step = 0; step < Math.round(seconds / 0.55); step++) footfall(0.15 + step * 0.55);
}

/** Turns on the spot to the view on the right (1) or the left (-1), where the room has one. */
function turnTo(side: 1 | -1): boolean {
  const round = turns.get(walk.here);
  if (!round || walk.bound !== null) return false;
  if (!walk.go(side > 0 ? round.right : round.left, 1.1, { turn: side })) return false;
  beep(70, 0.12, 'triangle', 0.035, -20, 0.1);
  pushed = 0;
  return true;
}
/** How far past the edge of the picture the player has dragged (the sign says which way). */
let pushed = 0;

/** The small things drawn over the view that come and go: rings where a finger touched. */
const rings: { x: number; y: number; age: number }[] = [];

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
  for (const ring of rings) ring.age += dt;
  while (rings[0] && rings[0].age > 0.7) rings.shift();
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
    const over = walk.turn(
      (-(event.clientX - held.x) / box.width) * 2.4,
      ((event.clientY - held.y) / box.height) * 2.4,
    );
    // dragging on past the edge of the picture turns to the next view of the room
    pushed = over === 0 || Math.sign(over) !== Math.sign(pushed) ? over : pushed + over;
    if (Math.abs(pushed) > 0.5 && turnTo(pushed > 0 ? 1 : -1)) {
      held = null;
      return;
    }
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
  // in a full-circle room the picture's two ends are the same place: try a tap one turn each way
  const round = rounds.has(walk.here) ? [0, -1, 1] : [0];
  const near = <T extends Spot>(spots: readonly T[]): T | null => {
    for (const turn of round) {
      const hit = spotAt(spots, at.u + turn, at.v, shape);
      if (hit) return hit;
    }
    return null;
  };
  const find = near(waiting);
  const x = (clientX - box.left) / box.width;
  const y = (clientY - box.top) / box.height;
  if (find) {
    notice(find);
    rings.push({ x, y, age: 0 });
    return;
  }
  // the lights at the sides of the view turn to the room's other views
  if (turns.has(walk.here) && Math.abs(y - 0.5) < 0.12 && (x < 0.14 || x > 0.86)) {
    turnTo(x > 0.5 ? 1 : -1);
    return;
  }
  const reach = rounds.has(walk.here) ? 0.035 : 0.13;
  const way = near((ways.get(walk.here) ?? []).map((w) => ({ reach, ...w })));
  if (way) {
    goTo(way);
    return;
  }
  // nothing to find or walk to there, but the house still answers a touch
  rings.push({ x, y, age: 0 });
  const touched = walk.touch(at.u, at.v);
  if (touched === 'lamp') beep(1320, 0.7, 'sine', 0.03, -30);
  else if (touched === 'leaves') {
    for (let i = 0; i < 4; i++) beep(2400 + i * 310, 0.05, 'triangle', 0.012, -600, i * 0.045);
  } else beep(180, 0.05, 'triangle', 0.02, -40);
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
  if (event.key === 'ArrowLeft') {
    if (walk.turn(-0.25, 0) !== 0) turnTo(-1);
  } else if (event.key === 'ArrowRight') {
    if (walk.turn(0.25, 0) !== 0) turnTo(1);
  } else if (event.key === 'ArrowUp') {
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
    if (way.back === true) {
      // the way back: a small mark pointing down, out of the picture
      const arm = unit * 2.2;
      marks.strokeStyle = `rgba(255,240,205,${String((0.4 + breath * 0.2) * show)})`;
      marks.lineWidth = unit * 0.5;
      marks.beginPath();
      marks.moveTo(x - arm, y - arm * 0.5);
      marks.lineTo(x, y + arm * 0.5);
      marks.lineTo(x + arm, y - arm * 0.5);
      marks.stroke();
      continue;
    }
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
  // where the room has more to see to the left and right, a mark at each side of the view
  if (turns.has(walk.here)) {
    const arm = unit * 2.2;
    marks.strokeStyle = `rgba(255,240,205,${String((0.4 + breath * 0.25) * show)})`;
    marks.lineWidth = unit * 0.5;
    for (const side of [-1, 1]) {
      const x = wide / 2 + side * (wide / 2 - unit * 5 - breath * unit * 0.6);
      marks.beginPath();
      marks.moveTo(x - side * arm * 0.5, high / 2 - arm);
      marks.lineTo(x + side * arm * 0.5, high / 2);
      marks.lineTo(x - side * arm * 0.5, high / 2 + arm);
      marks.stroke();
    }
  }
  drawLife(wide, high, unit, show);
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

/** Steam over what is hot, the odd leaf coming down, and a ring wherever a finger touched. */
function drawLife(wide: number, high: number, unit: number, show: number): void {
  for (const ring of rings) {
    const k = ring.age / 0.7;
    marks.strokeStyle = `rgba(255,244,214,${String(0.5 * (1 - k) * show)})`;
    marks.lineWidth = unit * 0.4;
    marks.beginPath();
    marks.arc(ring.x * wide, ring.y * high, unit * (1 + k * 5), 0, Math.PI * 2);
    marks.stroke();
  }
  if (reduceMotion) return;
  for (const [n, one] of (alive.get(walk.here) ?? []).entries()) {
    if (one.kind === 'steam') {
      const at = walk.onScreen(one.u, one.v);
      if (at?.seen !== true) continue;
      // a few wisps, each rising, widening and thinning out, one after another
      for (let wisp = 0; wisp < 5; wisp++) {
        const k = (game.clock * 0.22 + wisp / 5 + n * 0.37) % 1;
        const x =
          at.x * wide + Math.sin(k * 5 + wisp * 2.4 + game.clock * 0.6) * unit * (1 + k * 3);
        const y = at.y * high - k * unit * 16;
        const size = unit * (1.2 + k * 3.2);
        const mist = marks.createRadialGradient(x, y, 0, x, y, size);
        mist.addColorStop(0, `rgba(255,250,240,${String(0.16 * Math.sin(k * Math.PI) * show)})`);
        mist.addColorStop(1, 'rgba(255,250,240,0)');
        marks.fillStyle = mist;
        marks.beginPath();
        marks.arc(x, y, size, 0, Math.PI * 2);
        marks.fill();
      }
    } else if (one.kind === 'ripple') {
      const at = walk.onScreen(one.u, one.v);
      if (at?.seen !== true) continue;
      // water being dripped into: rings widening and fading, flattened as water lies
      for (let ring = 0; ring < 2; ring++) {
        const k = (game.clock * 0.45 + ring / 2 + n * 0.3) % 1;
        marks.strokeStyle = `rgba(235,245,250,${String(0.4 * (1 - k) * show)})`;
        marks.lineWidth = unit * 0.3;
        marks.beginPath();
        marks.ellipse(
          at.x * wide,
          at.y * high,
          unit * (0.6 + k * 3.2),
          unit * (0.25 + k * 1.2),
          0,
          0,
          Math.PI * 2,
        );
        marks.stroke();
      }
    } else if (one.kind === 'leaves') {
      // one or two leaves at a time, rocking as they fall the height of the view
      for (let leaf = 0; leaf < 2; leaf++) {
        const turn = game.clock * 0.085 + leaf * 0.53 + n * 0.21;
        const k = turn % 1;
        const seed = Math.floor(turn) * 7.13 + leaf * 3.7;
        const x = (((Math.sin(seed) + 1) / 2) * 0.8 + 0.1 + Math.sin(k * 9 + seed) * 0.05) * wide;
        const y = (k * 1.2 - 0.1) * high;
        const size = unit * 1.1;
        marks.save();
        marks.translate(Math.round(x), Math.round(y));
        marks.rotate(Math.sin(k * 14 + seed) * 0.9);
        marks.fillStyle = `rgba(${leaf === 0 ? '178,74,44' : '196,150,60'},${String(0.85 * show)})`;
        marks.fillRect(-size, -size * 0.45, size * 2, size * 0.9);
        marks.restore();
      }
    }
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
