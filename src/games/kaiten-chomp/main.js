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

/* ---------- constants ---------- */

// The world is 160x240 pixels, drawn at 3x so the photo sprites keep their detail.
var W = 160,
  H = 240,
  SCALE = 3;

// The belt is one loop: right along the top (past the chef), down the right side, then back left
// along the bottom (past her). Plates enter and leave 12 px off the left edge.
var BELT_TOP_Y = 88,
  BELT_BOTTOM_Y = 158,
  BELT_TURN_X = 142,
  BELT_ENTRY = 12,
  TOP_RUN = BELT_TURN_X + BELT_ENTRY,
  SIDE_RUN = BELT_BOTTOM_Y - BELT_TOP_Y,
  BELT_LENGTH = TOP_RUN + SIDE_RUN + BELT_TURN_X + BELT_ENTRY;

// Her sprite sheet frames (52x54 each), and where she sits.
var HER_W = 52,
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
var CHEF_W = 36,
  CHEF_H = 48;
var FLOOR_Y = 226;

// Rules and timings (seconds).
var MAX_TIME = 60,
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
// d: head start on the difficulty ramp, t: seconds on the clock.
var LEVELS = [
  { n: 'MILD', m: 1, d: 0, t: 40 },
  { n: 'SPICY', m: 1.5, d: 0.4, t: 35 },
  { n: 'WASABI', m: 2, d: 0.8, t: 30 },
];

// Like a real kaiten bar, the plate colour is the price. weight: how common, out of 100.
var PLATES = [
  { top: '#f4f4ff', rim: '#b0b0c8', points: 10, weight: 34 },
  { top: '#8fd14f', rim: '#5a9a2a', points: 15, weight: 26 },
  { top: '#4aa3ff', rim: '#2b6fb8', points: 20, weight: 20 },
  { top: '#ffd84a', rim: '#c79a20', points: 30, weight: 12 },
  { top: '#e23b4e', rim: '#a02536', points: 40, weight: 8 },
];

// Chances when a plate is put on the belt (see rollFood).
var EMPTY_CHANCE = 0.06,
  TEA_CHANCE = 0.04,
  GOLD_CHANCE = 0.04,
  CRAVED_CHANCE = 0.3, // how often the plate carries what she is craving
  SHRIMP_CRAVE_CHANCE = 0.45;

// Final score -> title on the results screen.
var RANKS = [
  [500, 'TOURIST'],
  [1100, 'REGULAR'],
  [1800, 'FOODIE'],
  [2800, 'SUSHI MASTER'],
];
var TOP_RANK = 'KAITEN LEGEND';

/* ---------- canvas + page ---------- */

var cv = document.getElementById('game'),
  ctx = cv.getContext('2d');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
var px = pixelPainter(ctx);
var stage = document.getElementById('stage');
var elScore = document.getElementById('score'),
  elStatus = document.getElementById('status');
var elTitle = document.getElementById('title'),
  elOver = document.getElementById('over');
var reduceMotion = prefersReducedMotion();

/* ---------- sprites ---------- */

/** A canvas painted from rows of palette letters ('.' or an unknown letter is transparent). */
function sprite(rows, palette) {
  var c = document.createElement('canvas');
  c.width = rows[0].length;
  c.height = rows.length;
  var g = c.getContext('2d');
  for (var r = 0; r < rows.length; r++)
    for (var i = 0; i < rows[r].length; i++) {
      var ch = rows[r][i];
      if (ch === '.' || !palette[ch]) continue;
      g.fillStyle = palette[ch];
      g.fillRect(i, r, 1, 1);
    }
  return c;
}

// Sushi: salmon nigiri, shrimp (ebi) nigiri with its red fan tail, tamago with a nori belt,
// cut maki roll. SNEAK is salmon with a line of wasabi under the fish.
var SALMON = [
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
var SNEAK = [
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
var EBI = [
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
var TAMAGO = [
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
var MAKI = [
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
var WASABI = [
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
var TEA = [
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
function withRice(colours) {
  var p = { W: '#fff6e6', w: '#d9cdb8' };
  for (var k in colours) p[k] = colours[k];
  return p;
}
var FOOD = {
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
var SUSHI = ['salmon', 'ebi', 'tamago', 'maki'];

// The characters: sprite sheets cut from photos by tools/build_kaiten_chomp.py, stored at 3x.
var herImg = img(HER_IMG),
  chefImg = img(HIM_IMG);

/* ---------- state ---------- */

var level = LEVELS[0];
var best = bestScore('kaitenchomp.best');
var state = 'title', // 'title' | 'play' | 'over'
  clock = 0, // seconds since the page opened (animations)
  playTime = 0, // seconds into this round (difficulty ramp)
  timeLeft = level.t,
  score = 0,
  bestSoFar = best.read(),
  eaten = 0, // plates eaten this round
  sets = 0, // tray sets completed this round
  lastSec = 0; // the clock's last whole second, for the countdown ticks
var items = [], // plates on the belt: { dist, type, plate }; type null once empty
  flights = [], // plates hopping to her mouth: { type, plate, x0, y0, t, done }
  particles = [],
  popups = [],
  plateStack = [], // the plates she has finished, piled on the counter
  gapLeft = 0, // belt distance until the next plate is put on
  beltOffset = 0, // scrolls the belt's slats
  shakeLeft = 0,
  overDelay = 0, // the results panel shows after this
  chewLeft = 0,
  chewTime = CHEW_TIME, // how long the current chew takes, for the chew bar
  stunLeft = 0;
var loveLeft = 0, // the shrimp swoon
  flashLeft = 0, // the pink screen flash that goes with it
  tray = [], // her last bites, up to three: sets of three score a bonus
  trayFlash = 0, // > 0 just scored a set, < 0 just missed one; fades back to 0
  queued = null, // the belt item to launch as her next bite
  craving = null, // the sushi type she wants right now
  craveDelay = 0, // until her next craving
  cravingLeft = 0, // until she gives up on this one
  feverMeter = 0,
  feverLeft = 0, // during a fever everything scores double and wasabi is harmless
  teaLeft = 0; // green tea: she chews faster
var musicStep = 0,
  musicWait = 0;

/* ---------- game rules ---------- */

/** 0 at the start of a round, rising to 1 over a minute, plus the level's head start. */
function difficulty() {
  return state === 'play' ? Math.min(1, playTime / 60) + level.d : 0;
}

function startGame() {
  unlockAudio();
  state = 'play';
  playTime = 0;
  timeLeft = level.t;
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
  lastSec = 0;
  items = [];
  flights = [];
  particles = [];
  popups = [];
  plateStack = [];
  gapLeft = 0;
  musicStep = 0;
  musicWait = 0;
  chewLeft = stunLeft = 0;
  elTitle.hidden = true;
  elOver.hidden = true;
  updateHud();
}

function gameOver() {
  state = 'over';
  overDelay = 0.9;
  flights = [];
  sfx.over();
  var base = score;
  score = Math.round(score * level.m);
  reportScore(score);
  if (score > bestSoFar) {
    bestSoFar = score;
    best.save(bestSoFar);
  }
  showResults(base);
}

/** Where a plate `dist` along the belt is: [x, y] of its centre-bottom. */
function beltPos(dist) {
  if (dist < TOP_RUN) return [dist - BELT_ENTRY, BELT_TOP_Y];
  if (dist < TOP_RUN + SIDE_RUN) return [BELT_TURN_X, BELT_TOP_Y + (dist - TOP_RUN)];
  return [BELT_TURN_X - (dist - TOP_RUN - SIDE_RUN), BELT_BOTTOM_Y];
}

function pickPlate() {
  var r = Math.random() * 100;
  for (var plate of PLATES) {
    r -= plate.weight;
    if (r < 0) return plate;
  }
  return PLATES[0];
}

function randomSushi() {
  return SUSHI[Math.floor(Math.random() * SUSHI.length)];
}

/** What the next plate carries (null: an empty plate). Outside a round, only plain sushi. */
function rollFood(d) {
  var r = Math.random();
  if (state !== 'play') return randomSushi();
  var calm = feverLeft > 0, // no wasabi during a fever
    wasabiChance = 0.13 + 0.12 * d,
    sneakChance = playTime > 15 ? 0.04 + 0.08 * d : 0;
  if (!calm && r < wasabiChance) return 'wasabi';
  if (!calm && r < wasabiChance + sneakChance) return 'sneak'; // nigiri hiding wasabi
  if (r < wasabiChance + sneakChance + EMPTY_CHANCE) return null;
  if (Math.random() < TEA_CHANCE) return 'tea';
  if (playTime > 8 && Math.random() < GOLD_CHANCE) return 'gold';
  if (craving && Math.random() < CRAVED_CHANCE) return craving;
  return randomSushi();
}

function spawnPlate() {
  items.push({ dist: 0, type: rollFood(difficulty()), plate: pickPlate() });
  gapLeft = 32 + Math.random() * 12;
}

/** Crumbs flying out of her mouth. */
function burst(x, y, colours, n, up) {
  for (var i = 0; i < n; i++)
    particles.push({
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 70,
      vy: -Math.random() * (up || 60) - 10,
      life: 0.5 + Math.random() * 0.3,
      colour: colours[i % colours.length],
    });
}

/** Little hearts that float up slowly. */
function hearts(x, y, n) {
  for (var i = 0; i < n; i++)
    particles.push({
      x: x + (Math.random() - 0.5) * 36,
      y: y + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 24,
      vy: -25 - Math.random() * 35,
      life: 0.9 + Math.random() * 0.5,
      colour: i % 2 ? '#ff4a7a' : '#ff9ab8',
      heart: 1,
    });
}

/** A floating score text. */
function popup(x, y, text, colour) {
  popups.push({ x: clamp(x, 18, W - 18), y: y, text: text, colour: colour, life: 0.8 });
}

/* She eats one bite at a time. Tap while she is busy and that plate is lined up as her next bite. */
function busy() {
  return flights.length > 0 || chewLeft > 0;
}

function launch(item) {
  var p = beltPos(item.dist);
  flights.push({ type: item.type, plate: item.plate, x0: p[0], y0: p[1] - 4, t: 0 });
  item.type = null;
  sfx.grab();
}

/** A tap at world (x, y): pick the nearest full plate within reach. */
function grab(x, y) {
  if (state !== 'play') return;
  if (stunLeft > 0) {
    sfx.nope();
    return;
  }
  var nearest = null,
    nearestD2 = TAP_REACH * TAP_REACH;
  for (var item of items) {
    if (!item.type) continue;
    var p = beltPos(item.dist),
      dx = p[0] - x,
      dy = p[1] - FOOD_LIFT - y,
      d2 = dx * dx + dy * dy;
    if (d2 < nearestD2) {
      nearestD2 = d2;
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
function grabNearestToMouth() {
  var nearest = null,
    nearestD = 1e9;
  for (var item of items) {
    if (!item.type) continue;
    var p = beltPos(item.dist);
    if (p[1] !== BELT_BOTTOM_Y) continue;
    var d = Math.abs(p[0] - MOUTH_X);
    if (d < nearestD) {
      nearestD = d;
      nearest = p;
    }
  }
  if (nearest && nearestD < KEY_REACH) grab(nearest[0], nearest[1] - FOOD_LIFT);
}

function addTime(n) {
  timeLeft = clamp(timeLeft + n, 0, MAX_TIME);
}

function addFever(n) {
  if (feverLeft > 0) return;
  feverMeter += n;
  if (feverMeter >= FEVER_FILL) {
    feverMeter = 0;
    feverLeft = FEVER_TIME;
    popup(W / 2, 130, 'FEVER!', '#ff8fae');
  }
}

function startChew(time) {
  chewLeft = chewTime = time;
}

/** A plate has reached her mouth. */
function eat(flight) {
  var type = flight.type,
    bad = type === 'wasabi' || type === 'sneak',
    popY = HER_Y - 4,
    chew = feverLeft > 0 ? CHEW_TIME_FEVER : teaLeft > 0 ? CHEW_TIME_TEA : CHEW_TIME;
  if (bad && feverLeft <= 0) {
    // wasabi: stunned, loses her tray and fever meter and 3 seconds
    stunLeft = STUN_TIME;
    tray = [];
    feverMeter = 0;
    queued = null;
    addTime(-3);
    sfx.hurt();
    if (!reduceMotion) shakeLeft = 0.25;
    burst(MOUTH_X, MOUTH_Y - 6, ['#fff', '#ffb0a0'], 10, 100);
    popup(MOUTH_X, popY, type === 'sneak' ? 'SNEAKY! -3s' : 'HOT! -3s', '#8fd14f');
  } else if (bad) {
    // in a fever she shrugs wasabi off
    score += 5;
    startChew(chew);
    sfx.eat(1);
    popup(MOUTH_X, popY, 'SPICY! +5', '#8fd14f');
  } else if (type === 'tea') {
    teaLeft = TEA_TIME;
    startChew(CHEW_TIME_DRINK);
    sfx.gold();
    popup(MOUTH_X, popY, 'FAST CHEW', '#8fd14f');
    burst(MOUTH_X, MOUTH_Y, ['#fff', '#8fd14f'], 8, 80);
  } else if (type === 'gold') {
    score += 100 * (feverLeft > 0 ? 2 : 1);
    eaten++;
    startChew(chew);
    addTime(5);
    plateStack.push(flight.plate);
    sfx.gold();
    burst(MOUTH_X, MOUTH_Y, ['#ffd84a', '#fff8c0'], 12, 90);
    popup(MOUTH_X, popY, '+100 +5s', '#ffd84a');
  } else {
    eatSushi(type, flight.plate, popY, chew);
  }
  updateHud();
}

/** Plain sushi: the plate's price, x2 for shrimp, x3 if she was craving it; then the tray. */
function eatSushi(type, plate, popY, chew) {
  var pts = plate.points * (feverLeft > 0 ? 2 : 1),
    craved = type === craving,
    shrimp = type === 'ebi';
  if (shrimp) {
    pts *= 2;
    addTime(1);
    loveLeft = LOVE_TIME;
    if (!reduceMotion) flashLeft = 0.18;
    hearts(MOUTH_X, HER_Y + 20, 9);
  }
  if (craved) {
    pts *= 3;
    addTime(3);
    craving = null;
    craveDelay = CRAVE_DELAY;
  }
  score += pts;
  eaten++;
  startChew(chew);
  plateStack.push(plate);
  if (shrimp) {
    sfx.love();
    popup(MOUTH_X, popY, (craved ? 'SHRIMP YUM! +' : 'SHRIMP! +') + pts, '#ff4a7a');
  } else if (craved) {
    sfx.gold();
    burst(MOUTH_X, MOUTH_Y, ['#ff8fae', '#fff6e6'], 10, 80);
    popup(MOUTH_X, popY, 'YUM! +' + pts, '#ff8fae');
  } else {
    sfx.eat(1);
    burst(MOUTH_X, MOUTH_Y, ['#fff6e6', '#ffd84a'], 5, 50);
    popup(MOUTH_X, popY, '+' + pts, '#fff6e6');
  }
  addToTray(type);
}

/** Sets of three: all the same, or all different, score a bonus. */
function addToTray(type) {
  if (tray.length >= 3) tray = [];
  tray.push(type);
  if (tray.length < 3) return;
  var same = tray[0] === tray[1] && tray[1] === tray[2],
    allDifferent = tray[0] !== tray[1] && tray[1] !== tray[2] && tray[0] !== tray[2];
  if (same) {
    score += 100;
    addTime(3);
    sets++;
    addFever(2);
    trayFlash = 1;
    popup(W / 2, 118, 'TRIPLE! +100', '#ffd84a');
    sfx.gold();
  } else if (allDifferent) {
    score += 40;
    addTime(1);
    sets++;
    addFever(1);
    trayFlash = 1;
    popup(W / 2, 118, 'VARIETY! +40', '#8fd14f');
    sfx.gold();
  } else {
    trayFlash = -1;
  }
}

/** Her cravings come and go; a missed one costs 2 seconds. */
function updateCraving(dt, d) {
  if (!craving) {
    craveDelay -= dt;
    if (craveDelay <= 0) {
      craving = Math.random() < SHRIMP_CRAVE_CHANCE ? 'ebi' : randomSushi();
      cravingLeft = 9 - 3 * d;
    }
  } else {
    cravingLeft -= dt;
    if (cravingLeft <= 0) {
      craving = null;
      craveDelay = CRAVE_DELAY;
      addTime(-2);
      sfx.nope();
      popup(MOUTH_X + 24, HER_Y - 2, 'HANGRY -2s', '#ff7a8a');
    }
  }
}

/** True when a shrimp plate is about to pass her (she perks up). */
function shrimpNearMouth() {
  var near = false;
  if (state === 'play')
    for (var item of items) {
      if (item.type === 'ebi') {
        var p = beltPos(item.dist);
        if (p[1] === BELT_BOTTOM_Y && Math.abs(p[0] - MOUTH_X) < 34) near = true;
      }
    }
  return near;
}

/* ---------- update ---------- */

function update(dt) {
  clock += dt;
  var d = difficulty(),
    beltSpeed = state === 'play' ? 32 + 22 * d : 28;
  if (state === 'play') updateRound(dt, d);
  if (state === 'over' && overDelay > 0) {
    overDelay -= dt;
    if (overDelay <= 0) elOver.hidden = false;
  }
  updateBelt(dt, beltSpeed);
  updateFlights(dt);
  trayFlash =
    trayFlash > 0 ? Math.max(0, trayFlash - dt) : trayFlash < 0 ? Math.min(0, trayFlash + dt) : 0;
  loveLeft = Math.max(0, loveLeft - dt);
  flashLeft = Math.max(0, flashLeft - dt);
  chewLeft = Math.max(0, chewLeft - dt);
  stunLeft = Math.max(0, stunLeft - dt);
  shakeLeft = Math.max(0, shakeLeft - dt);
  updateEffects(dt);
}

/** The round's clock, music, fever, tea and cravings. */
function updateRound(dt, d) {
  playTime += dt;
  timeLeft -= dt;
  music(dt, d + (feverLeft > 0 ? 0.6 : 0));
  if (feverLeft > 0) {
    feverLeft -= dt;
    if (feverLeft <= 0) {
      feverLeft = 0;
      updateHud();
    }
  }
  if (teaLeft > 0) {
    teaLeft -= dt;
    if (teaLeft <= 0) {
      teaLeft = 0;
      updateHud();
    }
  }
  updateCraving(dt, d);
  var sec = Math.ceil(timeLeft);
  if (sec !== lastSec) {
    lastSec = sec;
    if (sec <= 5 && sec > 0) sfx.tick();
  }
  if (timeLeft <= 0) {
    timeLeft = 0;
    gameOver();
  }
}

/** Plates ride the belt (it keeps turning on the title and results screens too). */
function updateBelt(dt, beltSpeed) {
  beltOffset = (beltOffset + beltSpeed * dt) % 8;
  gapLeft -= beltSpeed * dt;
  if (gapLeft <= 0) spawnPlate();
  for (var item of items) item.dist += beltSpeed * dt;
  items = items.filter(function (item) {
    return item.dist < BELT_LENGTH;
  });
}

/** Plates in the air land in her mouth; a queued plate goes once she is free. */
function updateFlights(dt) {
  for (var flight of flights) {
    flight.t += dt / FLIGHT_TIME;
    if (flight.t >= 1) {
      if (state === 'play') eat(flight);
      flight.done = true;
    }
  }
  flights = flights.filter(function (f) {
    return !f.done;
  });
  if (queued) {
    if (state !== 'play' || items.indexOf(queued) < 0 || !queued.type) queued = null;
    else if (!busy() && stunLeft <= 0) {
      launch(queued);
      queued = null;
    }
  }
}

function updateEffects(dt) {
  for (var p of particles) {
    p.vy += (p.heart ? 20 : 260) * dt; // hearts barely fall
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  particles = particles.filter(function (p) {
    return p.life > 0;
  });
  for (var label of popups) {
    label.y -= 22 * dt;
    label.life -= dt;
  }
  popups = popups.filter(function (p) {
    return p.life > 0;
  });
}

/* ---------- rendering ---------- */

var LANTERN_XS = [14, W - 14];
var FEVER_RAIL = ['#ff8fae', '#ffd84a', '#8fd14f', '#4aa3ff'];

function draw() {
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
    ctx.fillStyle = 'rgba(255,74,122,' + (flashLeft * 1.4).toFixed(2) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  drawPopups();
  if (feverLeft > 0) {
    ctx.fillStyle = 'rgba(255,143,174,' + (0.07 + 0.04 * Math.sin(clock * 12)) + ')';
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

function drawBackground() {
  px('#1b1530', 0, 0, W, H);
  for (var y = 108; y < FLOOR_Y; y += 16)
    for (var x = ((y >> 4) % 2) * 8; x < W; x += 16) px('#251d42', x, y, 2, 2);
  px('#241b40', 0, 0, W, BELT_TOP_Y);
  for (var sx = 6; sx < W; sx += 12) px('#2e2350', sx, 26, 2, BELT_TOP_Y - 26);
  // window onto Mt. Fuji at dusk, framed by the belt loop
  ctx.save();
  ctx.translate(-13, 5);
  px('#5a3520', 46, 100, 68, 48);
  px('#3a2a6a', 49, 103, 62, 42);
  px('#6a3a7a', 49, 125, 62, 10);
  px('#c8587a', 49, 135, 62, 10);
  px('#ff5a6a', 92, 108, 10, 10);
  px('#ff5a6a', 94, 106, 6, 14);
  px('#ff5a6a', 90, 110, 14, 6);
  for (var f = 0; f < 19; f++)
    px(
      f < 5 ? '#fff6e6' : '#4a5a9a',
      (80 - 4 - f * 1.4) | 0,
      (117 + f * 1.5) | 0,
      (8 + f * 2.8) | 0,
      2,
    );
  px('#fff6e6', 74, 124, 3, 2);
  px('#fff6e6', 80, 124, 3, 3);
  px('#fff6e6', 86, 124, 3, 2);
  ctx.restore();
  // noren curtain + lanterns
  px('#5a3520', 0, 0, W, 3);
  for (var n = 0; n < 5; n++) {
    px('#b82c40', n * 32 + 1, 3, 30, 20);
    px('#e23b4e', n * 32 + 1, 3, 28, 18);
    px('#fff6e6', n * 32 + 12, 9, 6, 6);
    px('#e23b4e', n * 32 + 14, 11, 2, 2);
  }
  var glow = Math.floor(clock * 3) % 2;
  for (var lx of LANTERN_XS) {
    px('#3a2340', lx - 9, 29, 18, 20);
    px('#5a3520', lx - 1, 24, 2, 4);
    px('#ffd84a', lx - 4, 28, 8, 2);
    px(glow ? '#ff5a6a' : '#e23b4e', lx - 6, 30, 12, 14);
    px('#ff8a7a', lx - 4, 32, 2, 10);
    px('#ffd84a', lx - 4, 44, 8, 2);
    px('#b82c40', lx + 4, 30, 2, 14);
  }
}

function drawChef() {
  var cx = Math.round(W / 2 - 8 + Math.sin(clock * 0.5) * 18) - 18,
    cy = 41 + (trayFlash > 0 ? -2 : Math.floor(clock * 2) % 2);
  var frame = stunLeft > 0 || trayFlash > 0 ? 1 : 0; // he laughs when she scores a set, and at her wasabi face
  if (chefImg.complete && chefImg.naturalWidth)
    ctx.drawImage(
      chefImg,
      frame * CHEF_W * SCALE,
      0,
      CHEF_W * SCALE,
      CHEF_H * SCALE,
      cx,
      cy,
      CHEF_W,
      CHEF_H,
    );
}

/** One straight run of belt; dir 1 moves right, -1 left. */
function drawLane(y, dir) {
  px(
    feverLeft > 0 ? FEVER_RAIL[Math.floor(clock * 8) % 4] : '#8a8aa0',
    0,
    y + 1,
    BELT_TURN_X + 9,
    1,
  );
  px('#2c2c3a', 0, y + 2, BELT_TURN_X + 9, 9);
  for (var x = -8 + (dir > 0 ? beltOffset : 8 - beltOffset); x < BELT_TURN_X + 9; x += 8)
    px('#44445a', Math.round(x), y + 2, 1, 9);
  px('#15151f', 0, y + 11, BELT_TURN_X + 9, 1);
  px('#5a3520', 0, y + 12, BELT_TURN_X + 9, 3);
  px('#7a4a2a', 0, y + 12, BELT_TURN_X + 9, 1);
}

function drawBelt() {
  var top = BELT_TOP_Y,
    bottom = BELT_BOTTOM_Y,
    turn = BELT_TURN_X;
  drawLane(top, 1);
  drawLane(bottom, -1);
  // the hatch where plates leave
  px('#15151f', 0, bottom - 5, 9, 17);
  px('#55556a', 0, bottom - 4, 8, 15);
  px('#8a8aa0', 0, bottom - 6, 10, 2);
  px('#2c2c3a', 2, bottom - 1, 1, 9);
  px('#2c2c3a', 5, bottom - 1, 1, 9);
  // the side run
  px('#2c2c3a', turn - 9, top + 2, 18, SIDE_RUN + 9);
  for (var y = top - 6 + beltOffset; y < bottom + 10; y += 8)
    if (y > top + 2) px('#44445a', turn - 9, Math.round(y), 18, 1);
  px('#8a8aa0', turn - 9, top + 11, 1, SIDE_RUN - 9);
  px('#8a8aa0', turn + 9, top + 1, 1, SIDE_RUN + 11);
  px('#15151f', turn + 10, top + 1, 1, SIDE_RUN + 14);
}

/** A food sprite standing on (x, y); gold sushi sparkles. */
function drawFood(type, x, y) {
  var s = FOOD[type];
  ctx.drawImage(s, Math.round(x - s.width / 2), Math.round(y - s.height));
  if (type === 'gold' && Math.floor(clock * 8) % 2) {
    px('#fff', Math.round(x) - 7, Math.round(y) - 9);
    px('#fff', Math.round(x) + 6, Math.round(y) - 4);
  }
}

function drawItems() {
  for (var item of items) {
    var p = beltPos(item.dist),
      x = Math.round(p[0]),
      y = Math.round(p[1]);
    px(item.plate.top, x - 10, y, 20, 2);
    px(item.plate.rim, x - 8, y + 2, 16, 1);
    if (item.type) drawFood(item.type, x, y);
    if (item === queued && Math.floor(clock * 6) % 3) drawQueuedMarker(x, y);
  }
}

/** Blinking corner brackets around the plate lined up as her next bite. */
function drawQueuedMarker(x, y) {
  var c = '#ffd84a';
  px(c, x - 12, y - 14, 4, 1);
  px(c, x - 12, y - 14, 1, 4);
  px(c, x + 8, y - 14, 4, 1);
  px(c, x + 11, y - 14, 1, 4);
  px(c, x - 12, y + 4, 4, 1);
  px(c, x - 12, y + 1, 1, 4);
  px(c, x + 8, y + 4, 4, 1);
  px(c, x + 11, y + 1, 1, 4);
}

/** Drifting sakura petals. */
function drawPetals() {
  for (var i = 0; i < 7; i++) {
    var fall = (clock * (9 + i * 2) + i * 37) % 120,
      x = (i * 53 + Math.sin(clock * 0.8 + i) * 10 + fall * 0.3) % W;
    px(i % 2 ? '#ffb7c9' : '#ff8fae', Math.round(x), Math.round(104 + fall), 2, 1);
  }
}

function herFrame() {
  if (stunLeft > 0) return HER_WASABI;
  if (flights.length) return HER_OPEN;
  if (loveLeft > 0) return HER_CHEER;
  if (chewLeft > 0) return HER_CHEW;
  if (shrimpNearMouth()) return HER_CHEER;
  return Math.floor(clock * 2.5) % 2 ? HER_IDLE_2 : HER_IDLE;
}

function drawHer() {
  var frame = herFrame();
  var y = HER_Y + (frame === HER_CHEW ? Math.floor(clock * 10) % 2 : 0);
  if (herImg.complete && herImg.naturalWidth)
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
function drawCraving() {
  if (state !== 'play' || !craving || (cravingLeft <= 2 && !(Math.floor(clock * 6) % 2))) return;
  var bx = HER_X + HER_W + 1,
    by = HER_Y;
  px('#1b1530', bx - 1, by - 1, 26, 19);
  px('#fff6e6', bx, by, 24, 17);
  px('#fff6e6', bx - 3, by + 11, 3, 2);
  px('#fff6e6', bx - 5, by + 13, 2, 2);
  px('#ff8fae', bx + 19, by + 1, 1, 1);
  px('#ff8fae', bx + 21, by + 1, 1, 1);
  px('#ff8fae', bx + 19, by + 2, 3, 1);
  px('#ff8fae', bx + 20, by + 3, 1, 1);
  drawFood(craving, bx + 10, by + 15);
}

/** The counter, with her finished plates piled in columns of 14 either side of her. */
function drawCounter() {
  px('#7a4a2a', 0, FLOOR_Y, W, H - FLOOR_Y);
  px('#a86a3c', 0, FLOOR_Y, W, 2);
  px('#5a3520', 0, FLOOR_Y + 8, W, 1);
  for (var i = 0; i < plateStack.length; i++) {
    var col = Math.floor(i / 14),
      sx = col % 2 ? W - 22 - (col >> 1) * 18 : 6 + (col >> 1) * 18,
      sy = FLOOR_Y - 2 - (i % 14) * 2;
    if (sx < HER_X - 18 || sx > HER_X + HER_W + 2) {
      px(plateStack[i].top, sx, sy, 16, 1);
      px(plateStack[i].rim, sx + 1, sy + 1, 14, 1);
    }
  }
}

/** Plates hop to her mouth in an arc. */
function drawFlights() {
  for (var f of flights) {
    var u = f.t,
      x = lerp(f.x0, MOUTH_X, u),
      y = lerp(f.y0, MOUTH_Y + 3, u) - Math.sin(Math.PI * u) * 22;
    drawFood(f.type, x, y);
  }
}

function drawParticles() {
  for (var q of particles) {
    var x = Math.round(q.x),
      y = Math.round(q.y);
    if (q.heart) {
      px(q.colour, x, y, 2, 1);
      px(q.colour, x + 3, y, 2, 1);
      px(q.colour, x, y + 1, 5, 2);
      px(q.colour, x + 1, y + 3, 3, 1);
      px(q.colour, x + 2, y + 4, 1, 1);
    } else px(q.colour, x, y, 2, 2);
  }
}

/** Text with a one-pixel black shadow, in the current font and alignment. */
function shadowText(s, x, y, colour) {
  ctx.fillStyle = '#000';
  ctx.fillText(s, x + 1, y + 1);
  ctx.fillStyle = colour;
  ctx.fillText(s, x, y);
}

// Sets the 8px font that drawTimer uses too.
function drawPopups() {
  ctx.font = '8px "Press Start 2P",monospace';
  ctx.textAlign = 'center';
  for (var p of popups) {
    shadowText(p.text, Math.round(p.x), Math.round(p.y), p.colour);
  }
}

/** The chew bar over her head (hidden in a fever, when chewing is near instant). */
function drawChewBar() {
  if (state !== 'play' || chewLeft <= 0 || feverLeft > 0) return;
  px('#000', HER_X + 7, HER_Y - 6, 26, 4);
  px('#8fd14f', HER_X + 8, HER_Y - 5, Math.round(24 * (1 - Math.min(1, chewLeft / chewTime))), 2);
}

/** The tray of her last three bites, top left; flashes gold for a set, red for a dud. */
function drawTray() {
  var full = tray.length === 3,
    frameColour = trayFlash > 0 && full ? '#ffd84a' : trayFlash < 0 && full ? '#ff4a5e' : '#000';
  for (var i = 0; i < 3; i++) {
    px(frameColour, 1 + i * 19, 12, 18, 15);
    px('#241b40', 2 + i * 19, 13, 16, 13);
    if (tray[i]) {
      var s = FOOD[tray[i]];
      ctx.drawImage(s, Math.round(10 + i * 19 - s.width / 2), Math.round(25 - s.height));
    }
  }
}

/** The time bar and seconds left, with the fever meter under it. */
function drawTimer() {
  var low = timeLeft < 10;
  px('#000', 61, 6, 40, 8);
  px('#fff6e6', 62, 7, 38, 6);
  px('#1b1530', 63, 8, 36, 4);
  px(
    low && Math.floor(clock * 6) % 2 ? '#ff4a5e' : low ? '#ff7a45' : '#ffd84a',
    63,
    8,
    Math.round(36 * (timeLeft / MAX_TIME)),
    4,
  );
  ctx.textAlign = 'left';
  shadowText(String(Math.ceil(timeLeft)), 104, 14, low ? '#ff7a8a' : '#fff6e6');
  px('#000', 61, 15, 40, 4);
  px('#1b1530', 62, 16, 38, 2);
  px(
    '#ff8fae',
    62,
    16,
    Math.round(38 * (feverLeft > 0 ? feverLeft / FEVER_TIME : feverMeter / FEVER_FILL)),
    2,
  );
}

/* ---------- sound ---------- */

var sfx = {
  eat: function (m) {
    beep(520 + m * 60, 0.07);
    beep(780 + m * 60, 0.09, 'square', 0.07, 0, 0.06);
  },
  gold: function () {
    [660, 880, 1100, 1320].forEach(function (f, i) {
      beep(f, 0.09, 'square', 0.07, 0, i * 0.06);
    });
  },
  hurt: function () {
    beep(140, 0.35, 'sawtooth', 0.09, -90);
    beep(90, 0.35, 'square', 0.06, -40, 0.05);
  },
  grab: function () {
    beep(900, 0.04, 'triangle', 0.05, 300);
  },
  nope: function () {
    beep(110, 0.08, 'square', 0.05);
  },
  tick: function () {
    beep(1200, 0.04, 'square', 0.04);
  },
  love: function () {
    [784, 988, 1175, 1568, 1175, 1568].forEach(function (f, i) {
      beep(f, 0.08, 'square', 0.06, 0, i * 0.055);
    });
  },
  over: function () {
    [392, 330, 262, 196].forEach(function (f, i) {
      beep(f, 0.22, 'square', 0.08, 0, i * 0.2);
    });
  },
};

// A pentatonic-ish tune over a bass every 4 steps; -1 is a rest. It speeds up with difficulty.
var SCALE_HZ = [293.66, 329.63, 392, 440, 493.88, 587.33, 659.25];
var TUNE = [
  0, 2, 3, 2, 5, 3, 2, -1, 3, 5, 6, 5, 3, 2, 0, -1, 0, 2, 3, 5, 6, 5, 3, -1, 5, 3, 2, 3, 2, 0, 0,
  -1,
];
function music(dt, d) {
  musicWait -= dt;
  if (musicWait > 0) return;
  musicWait += Math.max(0.09, 0.2 - 0.07 * d);
  var note = TUNE[musicStep % TUNE.length];
  if (note >= 0) beep(SCALE_HZ[note], 0.14, 'triangle', 0.045);
  if (musicStep % 4 === 0) beep(musicStep % 16 < 8 ? 73.42 : 98, 0.16, 'square', 0.035);
  musicStep++;
}

/* ---------- HUD + overlays ---------- */

function updateHud() {
  elScore.textContent = String(score).padStart(6, '0');
  elStatus.textContent = feverLeft > 0 ? 'FEVER x2' : teaLeft > 0 ? 'TEA' : '';
}

function rankFor(finalScore) {
  for (var rank of RANKS) if (finalScore < rank[0]) return rank[1];
  return TOP_RANK;
}

/** Fills in the results panel (it appears after overDelay). */
function showResults(base) {
  document.getElementById('mode').textContent = levelLabel(level, base);
  document.getElementById('final').textContent = score;
  document.getElementById('plates').textContent = eaten;
  document.getElementById('sets').textContent = sets;
  document.getElementById('rank').textContent = rankFor(score);
  document.getElementById('best').textContent = bestSoFar;
}

/* ---------- input ---------- */

stage.addEventListener('pointerdown', function (e) {
  var r = stage.getBoundingClientRect();
  grab(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
});
var toggleMute = muteButton(document.getElementById('mute'));
window.addEventListener('keydown', function (e) {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (state === 'title' || (state === 'over' && overDelay <= 0)) startGame();
    else if (state === 'play') grabNearestToMouth();
  } else if (e.key === 'm' || e.key === 'M') toggleMute();
});
onLevelPick(LEVELS, function (picked) {
  level = picked;
  startGame();
});
document.getElementById('levels').addEventListener('click', function () {
  state = 'title';
  elOver.hidden = true;
  elTitle.hidden = false;
});
document.getElementById('again').addEventListener('click', startGame);

updateHud();
startLoop(update, draw);
