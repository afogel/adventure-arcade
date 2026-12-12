// Kaiten Chomp: feed her from the conveyor belt before the clock runs out.
// Built into one inline script by tools/build-games.mjs.
//
// Sections: constants, sprites, state, game rules, update, rendering, sound, input + UI.
// Game rules only change state; rendering only reads it.
import { HER_IMG, HIM_IMG } from './assets.js';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { img, pixelPainter, clamp, lerp, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import type { Level } from '../engine/arcade';
import { t } from './i18n';

/* ---------- types ---------- */

/** Which screen is up: the title (level pick), a round in play, or the results. */
type Screen = 'title' | 'play' | 'over';

/** The four plain sushi she eats and craves. */
type SushiType = 'salmon' | 'ebi' | 'tamago' | 'maki';

/** Everything that can ride the belt: plain sushi, gold sushi, wasabi, wasabi hidden in a nigiri, tea. */
type FoodType = SushiType | 'gold' | 'sneak' | 'wasabi' | 'tea';

/** A difficulty level: the engine's name + multiplier, plus a head start and the round's length. */
interface KaitenLevel extends Level {
  /** head start on the difficulty ramp */
  rampStart: number;
  /** seconds on the clock */
  seconds: number;
}

/** A plate colour, which (like a real kaiten bar) is its price. */
interface Plate {
  top: string;
  rim: string;
  points: number;
  /** how common, out of 100 */
  weight: number;
}

/** A plate riding the belt. */
interface BeltItem {
  /** how far along the belt it is */
  distance: number;
  /** what it carries; null once empty */
  food: FoodType | null;
  plate: Plate;
}

/** A plate hopping from the belt to her mouth. */
interface Flight {
  food: FoodType;
  plate: Plate;
  startX: number;
  startY: number;
  /** 0 when it leaves the belt, 1 when it reaches her mouth */
  progress: number;
  done: boolean;
}

/** A crumb or heart flying about. */
interface Particle {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  /** seconds left */
  life: number;
  colour: string;
  /** hearts float and are drawn as little hearts; crumbs fall */
  heart: boolean;
}

/** A floating score text. */
interface Popup {
  x: number;
  y: number;
  text: string;
  colour: string;
  /** seconds left */
  life: number;
}

/** A final score below `below` earns `title` on the results screen. */
type Rank = readonly [below: number, title: string];

/** Rows of palette letters, one letter per pixel. */
type SpriteRows = readonly string[];

/** Palette letter -> colour. */
type Palette = Readonly<Record<string, string>>;

/* ---------- constants ---------- */

// The world is 160x240 pixels, drawn at 3x so the photo sprites keep their detail.
const W = 160,
  H = 240,
  SCALE = 3;

// The belt is one loop: right along the top (past the chef), down the right side, then back left
// along the bottom (past her). Plates enter and leave 12 px off the left edge.
const BELT_TOP_Y = 88,
  BELT_BOTTOM_Y = 158,
  BELT_TURN_X = 142,
  BELT_ENTRY = 12,
  TOP_RUN = BELT_TURN_X + BELT_ENTRY,
  SIDE_RUN = BELT_BOTTOM_Y - BELT_TOP_Y,
  BELT_LENGTH = TOP_RUN + SIDE_RUN + BELT_TURN_X + BELT_ENTRY;

// Her sprite sheet frames (52x54 each), and where she sits.
const HER_W = 52,
  HER_H = 54,
  HER_X = W / 2 - 30,
  HER_Y = 175,
  MOUTH_X = W / 2,
  MOUTH_Y = HER_Y + 33,
  HER_IDLE = 0,
  HER_OPEN = 1,
  HER_CHEW = 2,
  HER_WASABI = 3,
  HER_IDLE_2 = 4,
  HER_CHEER = 5;
// The chef's sheet: 36x48 frames, at ease then laughing.
const CHEF_W = 36,
  CHEF_H = 48;
const FLOOR_Y = 226;

// Rules and timings (seconds).
const MAX_TIME = 60,
  FLIGHT_TIME = 0.3, // a plate's hop from the belt to her mouth
  CHEW_TIME = 0.85,
  CHEW_TIME_TEA = 0.4,
  CHEW_TIME_FEVER = 0.12,
  CHEW_TIME_DRINK = 0.3,
  STUN_TIME = 1.2, // after biting wasabi she refuses everything for this long
  TEA_TIME = 7,
  FEVER_TIME = 5,
  FEVER_FILL = 3, // fever meter points that trigger a fever (a triple gives 2, a variety set 1)
  LOVE_TIME = 1.1,
  CRAVE_DELAY = 1, // pause between cravings
  TAP_REACH = 15, // how close (world px) a tap must land to a plate's food
  KEY_REACH = 24, // how close to her mouth a plate must be for Space/Enter
  FOOD_LIFT = 5; // the food sits this far above its plate

// Difficulty levels: harder play, bigger multiplier on the final score.
// n: name, m: score multiplier (the engine's names for them).
const LEVELS: readonly [KaitenLevel, ...KaitenLevel[]] = [
  { n: t('MILD'), m: 1, rampStart: 0, seconds: 40 },
  { n: t('SPICY'), m: 1.5, rampStart: 0.4, seconds: 35 },
  { n: t('WASABI'), m: 2, rampStart: 0.8, seconds: 30 },
];

// Like a real kaiten bar, the plate colour is the price. weight: how common, out of 100.
const PLATES: readonly [Plate, ...Plate[]] = [
  { top: '#f4f4ff', rim: '#b0b0c8', points: 10, weight: 34 },
  { top: '#8fd14f', rim: '#5a9a2a', points: 15, weight: 26 },
  { top: '#4aa3ff', rim: '#2b6fb8', points: 20, weight: 20 },
  { top: '#ffd84a', rim: '#c79a20', points: 30, weight: 12 },
  { top: '#e23b4e', rim: '#a02536', points: 40, weight: 8 },
];

// Chances when a plate is put on the belt (see rollFood).
const EMPTY_CHANCE = 0.06,
  TEA_CHANCE = 0.04,
  GOLD_CHANCE = 0.04,
  CRAVED_CHANCE = 0.3, // how often the plate carries what she is craving
  SHRIMP_CRAVE_CHANCE = 0.45;

// Final score -> title on the results screen.
const RANKS: readonly Rank[] = [
  [500, t('TOURIST')],
  [1100, t('REGULAR')],
  [1800, t('FOODIE')],
  [2800, t('SUSHI MASTER')],
];
const TOP_RANK = t('KAITEN LEGEND');

/* ---------- canvas + page ---------- */

/** Fails loudly if the page is missing something the game needs. */
function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Kaiten Chomp: missing ${what}`);
  return value;
}

function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}

const canvasElement = byId('game');
if (!(canvasElement instanceof HTMLCanvasElement))
  throw new Error('Kaiten Chomp: #game is not a canvas');
const canvas = canvasElement;
const ctx = need(canvas.getContext('2d'), '2d context');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
/** `paint(colour, x, y, width = 1, height = 1)`: a solid rectangle in world pixels. */
const paint = pixelPainter(ctx);
const stage = byId('stage');
const scoreElement = byId('score'),
  statusElement = byId('status');
const titleElement = byId('title'),
  overElement = byId('over');
const reduceMotion = prefersReducedMotion();

/* ---------- sprites ---------- */

/** A canvas painted from rows of palette letters ('.' or an unknown letter is transparent). */
function sprite(rows: SpriteRows, palette: Palette): HTMLCanvasElement {
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = rows[0]?.length ?? 0;
  spriteCanvas.height = rows.length;
  const spriteContext = need(spriteCanvas.getContext('2d'), 'sprite 2d context');
  for (const [rowIndex, row] of rows.entries())
    for (let column = 0; column < row.length; column++) {
      const letter = row.charAt(column);
      const colour = palette[letter];
      if (letter === '.' || colour === undefined || colour === '') continue;
      spriteContext.fillStyle = colour;
      spriteContext.fillRect(column, rowIndex, 1, 1);
    }
  return spriteCanvas;
}

// Sushi: salmon nigiri, shrimp (ebi) nigiri with its red fan tail, tamago with a nori belt,
// cut maki roll. SNEAK is salmon with a line of wasabi under the fish.
const SALMON: SpriteRows = [
  '....OOOOOOOOO...',
  '..OOoOOOoOOOoOO.',
  '.OOoOOOoOOOoOOOO',
  'OOoOOOoOOOoOOOOd',
  '.dddddddddddddd.',
  '.WWWWWWWWWWWWWW.',
  'WWWwWWWWWwWWWWWW',
  'WWWWWWwWWWWWwWWW',
  'wWWWWWWWWWWWWWWw',
  '.wwwwwwwwwwwwww.',
];
const SNEAK: SpriteRows = [
  '....OOOOOOOOO...',
  '..OOoOOOoOOOoOO.',
  '.OOoOOOoOOOoOOOO',
  'OOoOOOoOOOoOOOOd',
  '.gGGgGGGgGGGgGg.',
  '.WWWWWWWWWWWWWW.',
  'WWWwWWWWWwWWWWWW',
  'WWWWWWwWWWWWwWWW',
  'wWWWWWWWWWWWWWWw',
  '.wwwwwwwwwwwwww.',
];
const EBI: SpriteRows = [
  '..............RR',
  '...PPPPPPPPP.RRr',
  '.PPRPPRPPRPPRRR.',
  'PPRPPRPPRPPRRRr.',
  'PpRppRppRppRr...',
  '.WWWWWWWWWWWWW..',
  'WWWwWWWWWwWWWWW.',
  'WWWWWWwWWWWWwWW.',
  'wWWWWWWWWWWWWWw.',
  '.wwwwwwwwwwwww..',
];
const TAMAGO: SpriteRows = [
  '..YYYYYNNYYYYY..',
  '.YYYYYYNNYYYYYY.',
  '.YyyyyyNNyyyyyY.',
  '.YYYYYYNNYYYYYY.',
  '.yyyyyyNNyyyyyy.',
  '.WWWWWWNNWWWWWW.',
  'WWWwWWWNNWWWwWWW',
  'WWWWWwWNNWwWWWWW',
  'wWWWWWWNNWWWWWWw',
  '.wwwwwwNNwwwwww.',
];
const MAKI: SpriteRows = [
  '....NNNNNN....',
  '..NNWWWWWWNN..',
  '.NWWWWWWWWWWN.',
  '.NWWWwWWWWWWN.',
  'NWWWWPPPGWWWWN',
  'NWWWPPPPGGWWWN',
  'NWWWPPPPGGWwWN',
  'NWWWWPPGGWWWWN',
  '.NWWWWWWWWWWN.',
  '.NWWwWWWWWWWN.',
  '..NNWWWWWWNN..',
  '....NNNNNN....',
];
const WASABI: SpriteRows = [
  '....gggg....',
  '...gGGGGg...',
  '..gGGGGGGg..',
  '.gGGEGGEGGg.',
  '.gGGEGGEGGg.',
  'gGGGGGGGGGGg',
  'gGGGddddGGGg',
  'gGGGGGGGGGGg',
  '.gggggggggg.',
];
const TEA: SpriteRows = [
  '.s..s...',
  '..s..s..',
  'cCCCCCCc',
  'CTTTTTTC',
  'CCCCCCCC',
  'CCCwwCCC',
  '.CCCCCC.',
  '..cccc..',
];
/** The rice colours every nigiri shares, plus its own. */
function withRice(colours: Palette): Palette {
  return { W: '#fff6e6', w: '#d9cdb8', ...colours };
}
const FOOD: Readonly<Record<FoodType, HTMLCanvasElement>> = {
  salmon: sprite(SALMON, withRice({ O: '#ff7a45', o: '#ffd0b0', d: '#d9552a' })),
  ebi: sprite(EBI, withRice({ P: '#ffe6d6', p: '#f5c0a8', R: '#ff5a3c', r: '#c8321e' })),
  tamago: sprite(TAMAGO, withRice({ Y: '#ffd84a', y: '#e8a820', N: '#1e2b24' })),
  maki: sprite(MAKI, withRice({ N: '#1e2b24', G: '#6fc04a', P: '#ff6a70' })),
  gold: sprite(SALMON, withRice({ O: '#ffd84a', o: '#fff8c0', d: '#c79a20' })),
  sneak: sprite(
    SNEAK,
    withRice({ O: '#ff7a45', o: '#ffd0b0', d: '#d9552a', g: '#4c9a2a', G: '#8fd14f' }),
  ),
  wasabi: sprite(WASABI, { g: '#4c9a2a', G: '#8fd14f', E: '#1a1020', d: '#2f6a1a' }),
  tea: sprite(TEA, { s: '#ffffff', C: '#4aa3ff', c: '#2b6fb8', T: '#8fd14f', w: '#fff6e6' }),
};
const SUSHI: readonly [SushiType, ...SushiType[]] = ['salmon', 'ebi', 'tamago', 'maki'];

// The characters: sprite sheets cut from photos by tools/build_kaiten_chomp.py, stored at 3x.
const herImg = img(HER_IMG),
  chefImg = img(HIM_IMG);

/* ---------- state ---------- */

let level: KaitenLevel = LEVELS[0];
const bestStore = bestScore('kaitenchomp.best');
let state: Screen = 'title',
  clock = 0, // seconds since the page opened (animations)
  playTime = 0, // seconds into this round (difficulty ramp)
  timeLeft = level.seconds,
  score = 0,
  bestSoFar = bestStore.read(),
  eaten = 0, // plates eaten this round
  sets = 0, // tray sets completed this round
  lastWholeSecond = 0; // the clock's last whole second, for the countdown ticks
let items: BeltItem[] = [], // plates on the belt
  flights: Flight[] = [], // plates hopping to her mouth
  particles: Particle[] = [],
  popups: Popup[] = [],
  plateStack: Plate[] = [], // the plates she has finished, piled on the counter
  gapLeft = 0, // belt distance until the next plate is put on
  beltOffset = 0, // scrolls the belt's slats
  shakeLeft = 0,
  overDelay = 0, // the results panel shows after this
  chewLeft = 0,
  chewTime = CHEW_TIME, // how long the current chew takes, for the chew bar
  stunLeft = 0;
let loveLeft = 0, // the shrimp swoon
  flashLeft = 0, // the pink screen flash that goes with it
  tray: SushiType[] = [], // her last bites, up to three: sets of three score a bonus
  trayFlash = 0, // > 0 just scored a set, < 0 just missed one; fades back to 0
  queued: BeltItem | null = null, // the belt item to launch as her next bite
  craving: SushiType | null = null, // the sushi type she wants right now
  craveDelay = 0, // until her next craving
  cravingLeft = 0, // until she gives up on this one
  feverMeter = 0,
  feverLeft = 0, // during a fever everything scores double and wasabi is harmless
  teaLeft = 0; // green tea: she chews faster
let musicStep = 0,
  musicWait = 0;

/* ---------- game rules ---------- */

/** 0 at the start of a round, rising to 1 over a minute, plus the level's head start. */
function difficulty(): number {
  return state === 'play' ? Math.min(1, playTime / 60) + level.rampStart : 0;
}

function startGame(): void {
  unlockAudio();
  state = 'play';
  playTime = 0;
  timeLeft = level.seconds;
  loveLeft = 0;
  flashLeft = 0;
  sets = 0;
  tray = [];
  trayFlash = 0;
  queued = null;
  craving = null;
  craveDelay = 1.5;
  cravingLeft = 0;
  feverMeter = 0;
  feverLeft = 0;
  teaLeft = 0;
  score = 0;
  eaten = 0;
  lastWholeSecond = 0;
  items = [];
  flights = [];
  particles = [];
  popups = [];
  plateStack = [];
  gapLeft = 0;
  musicStep = 0;
  musicWait = 0;
  chewLeft = 0;
  stunLeft = 0;
  titleElement.hidden = true;
  overElement.hidden = true;
  updateHud();
}

function gameOver(): void {
  state = 'over';
  overDelay = 0.9;
  flights = [];
  sfx.over();
  const baseScore = score;
  score = Math.round(score * level.m);
  reportScore(score);
  if (score > bestSoFar) {
    bestSoFar = score;
    bestStore.save(bestSoFar);
  }
  showResults(baseScore);
}

/** Where a plate `distance` along the belt is: [x, y] of its centre-bottom. */
function beltPos(distance: number): [x: number, y: number] {
  if (distance < TOP_RUN) return [distance - BELT_ENTRY, BELT_TOP_Y];
  if (distance < TOP_RUN + SIDE_RUN) return [BELT_TURN_X, BELT_TOP_Y + (distance - TOP_RUN)];
  return [BELT_TURN_X - (distance - TOP_RUN - SIDE_RUN), BELT_BOTTOM_Y];
}

/** A weighted random plate colour. */
function pickPlate(): Plate {
  let roll = Math.random() * 100;
  for (const plate of PLATES) {
    roll -= plate.weight;
    if (roll < 0) return plate;
  }
  return PLATES[0];
}

function randomSushi(): SushiType {
  return SUSHI[Math.floor(Math.random() * SUSHI.length)] ?? SUSHI[0];
}

/** What the next plate carries (null: an empty plate). Outside a round, only plain sushi. */
function rollFood(difficultyLevel: number): FoodType | null {
  const roll = Math.random();
  if (state !== 'play') return randomSushi();
  const calm = feverLeft > 0, // no wasabi during a fever
    wasabiChance = 0.13 + 0.12 * difficultyLevel,
    sneakChance = playTime > 15 ? 0.04 + 0.08 * difficultyLevel : 0;
  if (!calm && roll < wasabiChance) return 'wasabi';
  if (!calm && roll < wasabiChance + sneakChance) return 'sneak'; // nigiri hiding wasabi
  if (roll < wasabiChance + sneakChance + EMPTY_CHANCE) return null;
  if (Math.random() < TEA_CHANCE) return 'tea';
  if (playTime > 8 && Math.random() < GOLD_CHANCE) return 'gold';
  if (craving !== null && Math.random() < CRAVED_CHANCE) return craving;
  return randomSushi();
}

function spawnPlate(): void {
  items.push({ distance: 0, food: rollFood(difficulty()), plate: pickPlate() });
  gapLeft = 32 + Math.random() * 12;
}

/** Crumbs flying out of her mouth. */
function burst(
  x: number,
  y: number,
  colours: readonly string[],
  count: number,
  upwardSpeed: number,
): void {
  for (let index = 0; index < count; index++)
    particles.push({
      x: x,
      y: y,
      velocityX: (Math.random() - 0.5) * 70,
      velocityY: -Math.random() * upwardSpeed - 10,
      life: 0.5 + Math.random() * 0.3,
      colour: colours[index % colours.length] ?? '#fff',
      heart: false,
    });
}

/** Little hearts that float up slowly. */
function hearts(x: number, y: number, count: number): void {
  for (let index = 0; index < count; index++)
    particles.push({
      x: x + (Math.random() - 0.5) * 36,
      y: y + (Math.random() - 0.5) * 14,
      velocityX: (Math.random() - 0.5) * 24,
      velocityY: -25 - Math.random() * 35,
      life: 0.9 + Math.random() * 0.5,
      colour: index % 2 === 1 ? '#ff4a7a' : '#ff9ab8',
      heart: true,
    });
}

/** A floating score text. */
function popup(x: number, y: number, text: string, colour: string): void {
  popups.push({ x: clamp(x, 18, W - 18), y: y, text: text, colour: colour, life: 0.8 });
}

/* She eats one bite at a time. Tap while she is busy and that plate is lined up as her next bite. */
function busy(): boolean {
  return flights.length > 0 || chewLeft > 0;
}

/** Sends a full plate's food hopping from the belt to her mouth, leaving the plate empty. */
function launch(item: BeltItem): void {
  if (item.food === null) return;
  const [beltX, beltY] = beltPos(item.distance);
  flights.push({
    food: item.food,
    plate: item.plate,
    startX: beltX,
    startY: beltY - 4,
    progress: 0,
    done: false,
  });
  item.food = null;
  sfx.grab();
}

/** A tap at world (x, y): pick the nearest full plate within reach. */
function grab(x: number, y: number): void {
  if (state !== 'play') return;
  if (stunLeft > 0) {
    sfx.nope();
    return;
  }
  let nearest: BeltItem | null = null,
    nearestDistanceSquared = TAP_REACH * TAP_REACH;
  for (const item of items) {
    if (item.food === null) continue;
    const [beltX, beltY] = beltPos(item.distance),
      offsetX = beltX - x,
      offsetY = beltY - FOOD_LIFT - y,
      distanceSquared = offsetX * offsetX + offsetY * offsetY;
    if (distanceSquared < nearestDistanceSquared) {
      nearestDistanceSquared = distanceSquared;
      nearest = item;
    }
  }
  if (!nearest) return;
  if (busy()) {
    queued = nearest;
    sfx.tick();
  } else launch(nearest);
}

/** Space/Enter: eat whatever full plate is passing right in front of her. */
function grabNearestToMouth(): void {
  let nearest: [x: number, y: number] | null = null,
    nearestDistance = 1e9;
  for (const item of items) {
    if (item.food === null) continue;
    const position = beltPos(item.distance);
    if (position[1] !== BELT_BOTTOM_Y) continue;
    const distance = Math.abs(position[0] - MOUTH_X);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = position;
    }
  }
  if (nearest && nearestDistance < KEY_REACH) grab(nearest[0], nearest[1] - FOOD_LIFT);
}

function addTime(seconds: number): void {
  timeLeft = clamp(timeLeft + seconds, 0, MAX_TIME);
}

function addFever(points: number): void {
  if (feverLeft > 0) return;
  feverMeter += points;
  if (feverMeter >= FEVER_FILL) {
    feverMeter = 0;
    feverLeft = FEVER_TIME;
    popup(W / 2, 130, t('FEVER!'), '#ff8fae');
  }
}

function startChew(seconds: number): void {
  chewLeft = chewTime = seconds;
}

/** A plate has reached her mouth. */
function eat(flight: Flight): void {
  const food = flight.food,
    popY = HER_Y - 4,
    chew = feverLeft > 0 ? CHEW_TIME_FEVER : teaLeft > 0 ? CHEW_TIME_TEA : CHEW_TIME;
  if (food === 'wasabi' || food === 'sneak') {
    if (feverLeft <= 0) {
      // wasabi: stunned, loses her tray and fever meter and 3 seconds
      stunLeft = STUN_TIME;
      tray = [];
      feverMeter = 0;
      queued = null;
      addTime(-3);
      sfx.hurt();
      if (!reduceMotion) shakeLeft = 0.25;
      burst(MOUTH_X, MOUTH_Y - 6, ['#fff', '#ffb0a0'], 10, 100);
      popup(MOUTH_X, popY, t(food === 'sneak' ? 'SNEAKY! -3s' : 'HOT! -3s'), '#8fd14f');
    } else {
      // in a fever she shrugs wasabi off
      score += 5;
      startChew(chew);
      sfx.eat(1);
      popup(MOUTH_X, popY, t('SPICY! +5'), '#8fd14f');
    }
  } else if (food === 'tea') {
    teaLeft = TEA_TIME;
    startChew(CHEW_TIME_DRINK);
    sfx.gold();
    popup(MOUTH_X, popY, t('FAST CHEW'), '#8fd14f');
    burst(MOUTH_X, MOUTH_Y, ['#fff', '#8fd14f'], 8, 80);
  } else if (food === 'gold') {
    score += 100 * (feverLeft > 0 ? 2 : 1);
    eaten++;
    startChew(chew);
    addTime(5);
    plateStack.push(flight.plate);
    sfx.gold();
    burst(MOUTH_X, MOUTH_Y, ['#ffd84a', '#fff8c0'], 12, 90);
    popup(MOUTH_X, popY, '+100 +5s', '#ffd84a');
  } else {
    eatSushi(food, flight.plate, popY, chew);
  }
  updateHud();
}

/** Plain sushi: the plate's price, x2 for shrimp, x3 if she was craving it; then the tray. */
function eatSushi(sushi: SushiType, plate: Plate, popY: number, chew: number): void {
  let points = plate.points * (feverLeft > 0 ? 2 : 1);
  const craved = sushi === craving,
    shrimp = sushi === 'ebi';
  if (shrimp) {
    points *= 2;
    addTime(1);
    loveLeft = LOVE_TIME;
    if (!reduceMotion) flashLeft = 0.18;
    hearts(MOUTH_X, HER_Y + 20, 9);
  }
  if (craved) {
    points *= 3;
    addTime(3);
    craving = null;
    craveDelay = CRAVE_DELAY;
  }
  score += points;
  eaten++;
  startChew(chew);
  plateStack.push(plate);
  if (shrimp) {
    sfx.love();
    popup(MOUTH_X, popY, t(craved ? 'SHRIMP YUM! +{n}' : 'SHRIMP! +{n}', { n: points }), '#ff4a7a');
  } else if (craved) {
    sfx.gold();
    burst(MOUTH_X, MOUTH_Y, ['#ff8fae', '#fff6e6'], 10, 80);
    popup(MOUTH_X, popY, t('YUM! +{n}', { n: points }), '#ff8fae');
  } else {
    sfx.eat(1);
    burst(MOUTH_X, MOUTH_Y, ['#fff6e6', '#ffd84a'], 5, 50);
    popup(MOUTH_X, popY, `+${String(points)}`, '#fff6e6');
  }
  addToTray(sushi);
}

/** Sets of three: all the same, or all different, score a bonus. */
function addToTray(sushi: SushiType): void {
  if (tray.length >= 3) tray = [];
  tray.push(sushi);
  if (tray.length < 3) return;
  const [first, second, third] = tray;
  const same = first === second && second === third,
    allDifferent = first !== second && second !== third && first !== third;
  if (same) {
    score += 100;
    addTime(3);
    sets++;
    addFever(2);
    trayFlash = 1;
    popup(W / 2, 118, t('TRIPLE! +100'), '#ffd84a');
    sfx.gold();
  } else if (allDifferent) {
    score += 40;
    addTime(1);
    sets++;
    addFever(1);
    trayFlash = 1;
    popup(W / 2, 118, t('VARIETY! +40'), '#8fd14f');
    sfx.gold();
  } else {
    trayFlash = -1;
  }
}

/** Her cravings come and go; a missed one costs 2 seconds. */
function updateCraving(deltaSeconds: number, difficultyLevel: number): void {
  if (craving === null) {
    craveDelay -= deltaSeconds;
    if (craveDelay <= 0) {
      craving = Math.random() < SHRIMP_CRAVE_CHANCE ? 'ebi' : randomSushi();
      cravingLeft = 9 - 3 * difficultyLevel;
    }
  } else {
    cravingLeft -= deltaSeconds;
    if (cravingLeft <= 0) {
      craving = null;
      craveDelay = CRAVE_DELAY;
      addTime(-2);
      sfx.nope();
      popup(MOUTH_X + 24, HER_Y - 2, t('HANGRY -2s'), '#ff7a8a');
    }
  }
}

/** True when a shrimp plate is about to pass her (she perks up). */
function shrimpNearMouth(): boolean {
  let near = false;
  if (state === 'play')
    for (const item of items) {
      if (item.food === 'ebi') {
        const [beltX, beltY] = beltPos(item.distance);
        if (beltY === BELT_BOTTOM_Y && Math.abs(beltX - MOUTH_X) < 34) near = true;
      }
    }
  return near;
}

/* ---------- update ---------- */

function update(deltaSeconds: number): void {
  clock += deltaSeconds;
  const difficultyLevel = difficulty(),
    beltSpeed = state === 'play' ? 32 + 22 * difficultyLevel : 28;
  if (state === 'play') updateRound(deltaSeconds, difficultyLevel);
  if (state === 'over' && overDelay > 0) {
    overDelay -= deltaSeconds;
    if (overDelay <= 0) overElement.hidden = false;
  }
  updateBelt(deltaSeconds, beltSpeed);
  updateFlights(deltaSeconds);
  trayFlash =
    trayFlash > 0
      ? Math.max(0, trayFlash - deltaSeconds)
      : trayFlash < 0
        ? Math.min(0, trayFlash + deltaSeconds)
        : 0;
  loveLeft = Math.max(0, loveLeft - deltaSeconds);
  flashLeft = Math.max(0, flashLeft - deltaSeconds);
  chewLeft = Math.max(0, chewLeft - deltaSeconds);
  stunLeft = Math.max(0, stunLeft - deltaSeconds);
  shakeLeft = Math.max(0, shakeLeft - deltaSeconds);
  updateEffects(deltaSeconds);
}

/** The round's clock, music, fever, tea and cravings. */
function updateRound(deltaSeconds: number, difficultyLevel: number): void {
  playTime += deltaSeconds;
  timeLeft -= deltaSeconds;
  music(deltaSeconds, difficultyLevel + (feverLeft > 0 ? 0.6 : 0));
  if (feverLeft > 0) {
    feverLeft -= deltaSeconds;
    if (feverLeft <= 0) {
      feverLeft = 0;
      updateHud();
    }
  }
  if (teaLeft > 0) {
    teaLeft -= deltaSeconds;
    if (teaLeft <= 0) {
      teaLeft = 0;
      updateHud();
    }
  }
  updateCraving(deltaSeconds, difficultyLevel);
  const wholeSecond = Math.ceil(timeLeft);
  if (wholeSecond !== lastWholeSecond) {
    lastWholeSecond = wholeSecond;
    if (wholeSecond <= 5 && wholeSecond > 0) sfx.tick();
  }
  if (timeLeft <= 0) {
    timeLeft = 0;
    gameOver();
  }
}

/** Plates ride the belt (it keeps turning on the title and results screens too). */
function updateBelt(deltaSeconds: number, beltSpeed: number): void {
  beltOffset = (beltOffset + beltSpeed * deltaSeconds) % 8;
  gapLeft -= beltSpeed * deltaSeconds;
  if (gapLeft <= 0) spawnPlate();
  for (const item of items) item.distance += beltSpeed * deltaSeconds;
  items = items.filter((item) => item.distance < BELT_LENGTH);
}

/** Plates in the air land in her mouth; a queued plate goes once she is free. */
function updateFlights(deltaSeconds: number): void {
  for (const flight of flights) {
    flight.progress += deltaSeconds / FLIGHT_TIME;
    if (flight.progress >= 1) {
      if (state === 'play') eat(flight);
      flight.done = true;
    }
  }
  flights = flights.filter((flight) => !flight.done);
  if (queued) {
    if (state !== 'play' || !items.includes(queued) || queued.food === null) queued = null;
    else if (!busy() && stunLeft <= 0) {
      launch(queued);
      queued = null;
    }
  }
}

function updateEffects(deltaSeconds: number): void {
  for (const particle of particles) {
    particle.velocityY += (particle.heart ? 20 : 260) * deltaSeconds; // hearts barely fall
    particle.x += particle.velocityX * deltaSeconds;
    particle.y += particle.velocityY * deltaSeconds;
    particle.life -= deltaSeconds;
  }
  particles = particles.filter((particle) => particle.life > 0);
  for (const label of popups) {
    label.y -= 22 * deltaSeconds;
    label.life -= deltaSeconds;
  }
  popups = popups.filter((label) => label.life > 0);
}

/* ---------- rendering ---------- */

const LANTERN_XS = [14, W - 14];
const FEVER_RAIL = ['#ff8fae', '#ffd84a', '#8fd14f', '#4aa3ff'];

function draw(): void {
  ctx.save();
  if (shakeLeft > 0)
    ctx.translate(Math.round((Math.random() - 0.5) * 4), Math.round((Math.random() - 0.5) * 4));
  drawBackground();
  drawChef();
  drawBelt();
  drawItems();
  drawPetals();
  drawHer();
  drawCraving();
  drawCounter();
  drawFlights();
  drawParticles();
  if (flashLeft > 0) {
    ctx.fillStyle = `rgba(255,74,122,${(flashLeft * 1.4).toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);
  }
  drawPopups();
  if (feverLeft > 0) {
    ctx.fillStyle = `rgba(255,143,174,${String(0.07 + 0.04 * Math.sin(clock * 12))})`;
    ctx.fillRect(0, 24, W, H);
  } else if (teaLeft > 0) {
    ctx.fillStyle = 'rgba(74,163,255,.09)';
    ctx.fillRect(0, 24, W, H);
  }
  drawChewBar();
  if (state !== 'title') {
    drawTray();
    drawTimer();
  }
  ctx.restore();
}

function drawBackground(): void {
  paint('#1b1530', 0, 0, W, H);
  // a dotted wallpaper, every other row shifted half a step
  for (let y = 108; y < FLOOR_Y; y += 16)
    for (let x = ((y >> 4) % 2) * 8; x < W; x += 16) paint('#251d42', x, y, 2, 2);
  paint('#241b40', 0, 0, W, BELT_TOP_Y);
  for (let stripeX = 6; stripeX < W; stripeX += 12)
    paint('#2e2350', stripeX, 26, 2, BELT_TOP_Y - 26);
  // window onto Mt. Fuji at dusk, framed by the belt loop
  ctx.save();
  ctx.translate(-13, 5);
  paint('#5a3520', 46, 100, 68, 48);
  paint('#3a2a6a', 49, 103, 62, 42);
  paint('#6a3a7a', 49, 125, 62, 10);
  paint('#c8587a', 49, 135, 62, 10);
  paint('#ff5a6a', 92, 108, 10, 10);
  paint('#ff5a6a', 94, 106, 6, 14);
  paint('#ff5a6a', 90, 110, 14, 6);
  // the mountain, one widening row at a time; the top 5 rows are snow
  for (let mountainRow = 0; mountainRow < 19; mountainRow++)
    paint(
      mountainRow < 5 ? '#fff6e6' : '#4a5a9a',
      (80 - 4 - mountainRow * 1.4) | 0,
      (117 + mountainRow * 1.5) | 0,
      (8 + mountainRow * 2.8) | 0,
      2,
    );
  paint('#fff6e6', 74, 124, 3, 2);
  paint('#fff6e6', 80, 124, 3, 3);
  paint('#fff6e6', 86, 124, 3, 2);
  ctx.restore();
  // noren curtain + lanterns
  paint('#5a3520', 0, 0, W, 3);
  for (let panel = 0; panel < 5; panel++) {
    paint('#b82c40', panel * 32 + 1, 3, 30, 20);
    paint('#e23b4e', panel * 32 + 1, 3, 28, 18);
    paint('#fff6e6', panel * 32 + 12, 9, 6, 6);
    paint('#e23b4e', panel * 32 + 14, 11, 2, 2);
  }
  const glow = Math.floor(clock * 3) % 2 === 1;
  for (const lanternX of LANTERN_XS) {
    paint('#3a2340', lanternX - 9, 29, 18, 20);
    paint('#5a3520', lanternX - 1, 24, 2, 4);
    paint('#ffd84a', lanternX - 4, 28, 8, 2);
    paint(glow ? '#ff5a6a' : '#e23b4e', lanternX - 6, 30, 12, 14);
    paint('#ff8a7a', lanternX - 4, 32, 2, 10);
    paint('#ffd84a', lanternX - 4, 44, 8, 2);
    paint('#b82c40', lanternX + 4, 30, 2, 14);
  }
}

function drawChef(): void {
  const chefX = Math.round(W / 2 - 8 + Math.sin(clock * 0.5) * 18) - 18,
    chefY = 41 + (trayFlash > 0 ? -2 : Math.floor(clock * 2) % 2);
  const frame = stunLeft > 0 || trayFlash > 0 ? 1 : 0; // he laughs when she scores a set, and at her wasabi face
  if (chefImg.complete && chefImg.naturalWidth > 0)
    ctx.drawImage(
      chefImg,
      frame * CHEF_W * SCALE,
      0,
      CHEF_W * SCALE,
      CHEF_H * SCALE,
      chefX,
      chefY,
      CHEF_W,
      CHEF_H,
    );
}

/** One straight run of belt; direction 1 moves right, -1 left. */
function drawLane(y: number, direction: number): void {
  paint(
    feverLeft > 0 ? (FEVER_RAIL[Math.floor(clock * 8) % 4] ?? '#8a8aa0') : '#8a8aa0',
    0,
    y + 1,
    BELT_TURN_X + 9,
    1,
  );
  paint('#2c2c3a', 0, y + 2, BELT_TURN_X + 9, 9);
  for (
    let slatX = -8 + (direction > 0 ? beltOffset : 8 - beltOffset);
    slatX < BELT_TURN_X + 9;
    slatX += 8
  )
    paint('#44445a', Math.round(slatX), y + 2, 1, 9);
  paint('#15151f', 0, y + 11, BELT_TURN_X + 9, 1);
  paint('#5a3520', 0, y + 12, BELT_TURN_X + 9, 3);
  paint('#7a4a2a', 0, y + 12, BELT_TURN_X + 9, 1);
}

function drawBelt(): void {
  const top = BELT_TOP_Y,
    bottom = BELT_BOTTOM_Y,
    turn = BELT_TURN_X;
  drawLane(top, 1);
  drawLane(bottom, -1);
  // the hatch where plates leave
  paint('#15151f', 0, bottom - 5, 9, 17);
  paint('#55556a', 0, bottom - 4, 8, 15);
  paint('#8a8aa0', 0, bottom - 6, 10, 2);
  paint('#2c2c3a', 2, bottom - 1, 1, 9);
  paint('#2c2c3a', 5, bottom - 1, 1, 9);
  // the side run
  paint('#2c2c3a', turn - 9, top + 2, 18, SIDE_RUN + 9);
  for (let slatY = top - 6 + beltOffset; slatY < bottom + 10; slatY += 8)
    if (slatY > top + 2) paint('#44445a', turn - 9, Math.round(slatY), 18, 1);
  paint('#8a8aa0', turn - 9, top + 11, 1, SIDE_RUN - 9);
  paint('#8a8aa0', turn + 9, top + 1, 1, SIDE_RUN + 11);
  paint('#15151f', turn + 10, top + 1, 1, SIDE_RUN + 14);
}

/** A food sprite standing on (x, y); gold sushi sparkles. */
function drawFood(food: FoodType, x: number, y: number): void {
  const foodSprite = FOOD[food];
  ctx.drawImage(
    foodSprite,
    Math.round(x - foodSprite.width / 2),
    Math.round(y - foodSprite.height),
  );
  if (food === 'gold' && Math.floor(clock * 8) % 2 === 1) {
    paint('#fff', Math.round(x) - 7, Math.round(y) - 9);
    paint('#fff', Math.round(x) + 6, Math.round(y) - 4);
  }
}

function drawItems(): void {
  for (const item of items) {
    const [beltX, beltY] = beltPos(item.distance),
      x = Math.round(beltX),
      y = Math.round(beltY);
    paint(item.plate.top, x - 10, y, 20, 2);
    paint(item.plate.rim, x - 8, y + 2, 16, 1);
    if (item.food !== null) drawFood(item.food, x, y);
    if (item === queued && Math.floor(clock * 6) % 3 !== 0) drawQueuedMarker(x, y);
  }
}

/** Blinking corner brackets around the plate lined up as her next bite. */
function drawQueuedMarker(x: number, y: number): void {
  const colour = '#ffd84a';
  paint(colour, x - 12, y - 14, 4, 1);
  paint(colour, x - 12, y - 14, 1, 4);
  paint(colour, x + 8, y - 14, 4, 1);
  paint(colour, x + 11, y - 14, 1, 4);
  paint(colour, x - 12, y + 4, 4, 1);
  paint(colour, x - 12, y + 1, 1, 4);
  paint(colour, x + 8, y + 4, 4, 1);
  paint(colour, x + 11, y + 1, 1, 4);
}

/** Drifting sakura petals. */
function drawPetals(): void {
  for (let petal = 0; petal < 7; petal++) {
    const fall = (clock * (9 + petal * 2) + petal * 37) % 120,
      x = (petal * 53 + Math.sin(clock * 0.8 + petal) * 10 + fall * 0.3) % W;
    paint(petal % 2 === 1 ? '#ffb7c9' : '#ff8fae', Math.round(x), Math.round(104 + fall), 2, 1);
  }
}

function herFrame(): number {
  if (stunLeft > 0) return HER_WASABI;
  if (flights.length > 0) return HER_OPEN;
  if (loveLeft > 0) return HER_CHEER;
  if (chewLeft > 0) return HER_CHEW;
  if (shrimpNearMouth()) return HER_CHEER;
  return Math.floor(clock * 2.5) % 2 === 1 ? HER_IDLE_2 : HER_IDLE;
}

function drawHer(): void {
  const frame = herFrame();
  const y = HER_Y + (frame === HER_CHEW ? Math.floor(clock * 10) % 2 : 0);
  if (herImg.complete && herImg.naturalWidth > 0)
    ctx.drawImage(
      herImg,
      frame * HER_W * SCALE,
      0,
      HER_W * SCALE,
      HER_H * SCALE,
      HER_X,
      y,
      HER_W,
      HER_H,
    );
}

/** Her craving, in a speech bubble with a heart (blinks for its last 2 seconds). */
function drawCraving(): void {
  if (state !== 'play' || craving === null) return;
  if (cravingLeft <= 2 && Math.floor(clock * 6) % 2 === 0) return;
  const bubbleX = HER_X + HER_W + 1,
    bubbleY = HER_Y;
  paint('#1b1530', bubbleX - 1, bubbleY - 1, 26, 19);
  paint('#fff6e6', bubbleX, bubbleY, 24, 17);
  paint('#fff6e6', bubbleX - 3, bubbleY + 11, 3, 2);
  paint('#fff6e6', bubbleX - 5, bubbleY + 13, 2, 2);
  paint('#ff8fae', bubbleX + 19, bubbleY + 1, 1, 1);
  paint('#ff8fae', bubbleX + 21, bubbleY + 1, 1, 1);
  paint('#ff8fae', bubbleX + 19, bubbleY + 2, 3, 1);
  paint('#ff8fae', bubbleX + 20, bubbleY + 3, 1, 1);
  drawFood(craving, bubbleX + 10, bubbleY + 15);
}

/** The counter, with her finished plates piled in columns of 14 either side of her. */
function drawCounter(): void {
  paint('#7a4a2a', 0, FLOOR_Y, W, H - FLOOR_Y);
  paint('#a86a3c', 0, FLOOR_Y, W, 2);
  paint('#5a3520', 0, FLOOR_Y + 8, W, 1);
  for (const [index, plate] of plateStack.entries()) {
    // columns alternate left and right, working outward from the edges
    const column = Math.floor(index / 14),
      stackX = column % 2 === 1 ? W - 22 - (column >> 1) * 18 : 6 + (column >> 1) * 18,
      stackY = FLOOR_Y - 2 - (index % 14) * 2;
    if (stackX < HER_X - 18 || stackX > HER_X + HER_W + 2) {
      paint(plate.top, stackX, stackY, 16, 1);
      paint(plate.rim, stackX + 1, stackY + 1, 14, 1);
    }
  }
}

/** Plates hop to her mouth in an arc. */
function drawFlights(): void {
  for (const flight of flights) {
    const progress = flight.progress,
      x = lerp(flight.startX, MOUTH_X, progress),
      y = lerp(flight.startY, MOUTH_Y + 3, progress) - Math.sin(Math.PI * progress) * 22;
    drawFood(flight.food, x, y);
  }
}

function drawParticles(): void {
  for (const particle of particles) {
    const x = Math.round(particle.x),
      y = Math.round(particle.y);
    if (particle.heart) {
      paint(particle.colour, x, y, 2, 1);
      paint(particle.colour, x + 3, y, 2, 1);
      paint(particle.colour, x, y + 1, 5, 2);
      paint(particle.colour, x + 1, y + 3, 3, 1);
      paint(particle.colour, x + 2, y + 4, 1, 1);
    } else paint(particle.colour, x, y, 2, 2);
  }
}

/** Text with a one-pixel black shadow, in the current font and alignment. */
function shadowText(text: string, x: number, y: number, colour: string): void {
  ctx.fillStyle = '#000';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

// Sets the 8px font that drawTimer uses too.
function drawPopups(): void {
  ctx.font = '8px "Press Start 2P",monospace';
  ctx.textAlign = 'center';
  for (const label of popups) {
    shadowText(label.text, Math.round(label.x), Math.round(label.y), label.colour);
  }
}

/** The chew bar over her head (hidden in a fever, when chewing is near instant). */
function drawChewBar(): void {
  if (state !== 'play' || chewLeft <= 0 || feverLeft > 0) return;
  paint('#000', HER_X + 7, HER_Y - 6, 26, 4);
  paint(
    '#8fd14f',
    HER_X + 8,
    HER_Y - 5,
    Math.round(24 * (1 - Math.min(1, chewLeft / chewTime))),
    2,
  );
}

/** The tray of her last three bites, top left; flashes gold for a set, red for a dud. */
function drawTray(): void {
  const full = tray.length === 3,
    frameColour = trayFlash > 0 && full ? '#ffd84a' : trayFlash < 0 && full ? '#ff4a5e' : '#000';
  for (let slot = 0; slot < 3; slot++) {
    paint(frameColour, 1 + slot * 19, 12, 18, 15);
    paint('#241b40', 2 + slot * 19, 13, 16, 13);
    const bite = tray[slot];
    if (bite !== undefined) {
      const biteSprite = FOOD[bite];
      ctx.drawImage(
        biteSprite,
        Math.round(10 + slot * 19 - biteSprite.width / 2),
        Math.round(25 - biteSprite.height),
      );
    }
  }
}

/** The time bar and seconds left, with the fever meter under it. */
function drawTimer(): void {
  const low = timeLeft < 10;
  paint('#000', 61, 6, 40, 8);
  paint('#fff6e6', 62, 7, 38, 6);
  paint('#1b1530', 63, 8, 36, 4);
  paint(
    low && Math.floor(clock * 6) % 2 === 1 ? '#ff4a5e' : low ? '#ff7a45' : '#ffd84a',
    63,
    8,
    Math.round(36 * (timeLeft / MAX_TIME)),
    4,
  );
  ctx.textAlign = 'left';
  shadowText(String(Math.ceil(timeLeft)), 104, 14, low ? '#ff7a8a' : '#fff6e6');
  paint('#000', 61, 15, 40, 4);
  paint('#1b1530', 62, 16, 38, 2);
  paint(
    '#ff8fae',
    62,
    16,
    Math.round(38 * (feverLeft > 0 ? feverLeft / FEVER_TIME : feverMeter / FEVER_FILL)),
    2,
  );
}

/* ---------- sound ---------- */

const sfx = {
  eat: (pitchStep: number): void => {
    beep(520 + pitchStep * 60, 0.07);
    beep(780 + pitchStep * 60, 0.09, 'square', 0.07, 0, 0.06);
  },
  gold: (): void => {
    [660, 880, 1100, 1320].forEach((frequency, index) => {
      beep(frequency, 0.09, 'square', 0.07, 0, index * 0.06);
    });
  },
  hurt: (): void => {
    beep(140, 0.35, 'sawtooth', 0.09, -90);
    beep(90, 0.35, 'square', 0.06, -40, 0.05);
  },
  grab: (): void => {
    beep(900, 0.04, 'triangle', 0.05, 300);
  },
  nope: (): void => {
    beep(110, 0.08, 'square', 0.05);
  },
  tick: (): void => {
    beep(1200, 0.04, 'square', 0.04);
  },
  love: (): void => {
    [784, 988, 1175, 1568, 1175, 1568].forEach((frequency, index) => {
      beep(frequency, 0.08, 'square', 0.06, 0, index * 0.055);
    });
  },
  over: (): void => {
    [392, 330, 262, 196].forEach((frequency, index) => {
      beep(frequency, 0.22, 'square', 0.08, 0, index * 0.2);
    });
  },
};

// A pentatonic-ish tune over a bass every 4 steps; -1 is a rest. It speeds up with difficulty.
const SCALE_HZ = [293.66, 329.63, 392, 440, 493.88, 587.33, 659.25];
const TUNE = [
  0, 2, 3, 2, 5, 3, 2, -1, 3, 5, 6, 5, 3, 2, 0, -1, 0, 2, 3, 5, 6, 5, 3, -1, 5, 3, 2, 3, 2, 0, 0,
  -1,
];
function music(deltaSeconds: number, tempo: number): void {
  musicWait -= deltaSeconds;
  if (musicWait > 0) return;
  musicWait += Math.max(0.09, 0.2 - 0.07 * tempo);
  const note = TUNE[musicStep % TUNE.length] ?? -1;
  const frequency = SCALE_HZ[note];
  if (note >= 0 && frequency !== undefined) beep(frequency, 0.14, 'triangle', 0.045);
  if (musicStep % 4 === 0) beep(musicStep % 16 < 8 ? 73.42 : 98, 0.16, 'square', 0.035);
  musicStep++;
}

/* ---------- HUD + overlays ---------- */

function updateHud(): void {
  scoreElement.textContent = String(score).padStart(6, '0');
  statusElement.textContent = feverLeft > 0 ? t('FEVER x2') : teaLeft > 0 ? t('TEA') : '';
}

function rankFor(finalScore: number): string {
  for (const [below, title] of RANKS) if (finalScore < below) return title;
  return TOP_RANK;
}

/** Fills in the results panel (it appears after overDelay). */
function showResults(baseScore: number): void {
  byId('mode').textContent = levelLabel(level, baseScore);
  byId('final').textContent = String(score);
  byId('plates').textContent = String(eaten);
  byId('sets').textContent = String(sets);
  byId('rank').textContent = rankFor(score);
  byId('best').textContent = String(bestSoFar);
}

/* ---------- input ---------- */

stage.addEventListener('pointerdown', (event) => {
  const bounds = stage.getBoundingClientRect();
  grab(
    ((event.clientX - bounds.left) / bounds.width) * W,
    ((event.clientY - bounds.top) / bounds.height) * H,
  );
});
const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    if (state === 'title' || (state === 'over' && overDelay <= 0)) startGame();
    else if (state === 'play') grabNearestToMouth();
  } else if (event.key === 'm' || event.key === 'M') toggleMute();
});
onLevelPick(LEVELS, (picked) => {
  level = picked;
  startGame();
});
byId('levels').addEventListener('click', () => {
  state = 'title';
  overElement.hidden = true;
  titleElement.hidden = false;
});
byId('again').addEventListener('click', startGame);

updateHud();
startLoop(update, draw);
