// shikattacku: game code. Built into one inline script by tools/build-games.mjs.
//
// A turn-based walk up a Nara Park path: every step, bow or cracker handed out is one turn, after
// which every deer near the couple takes its turn (see playerTurn and deerTurn). The file runs
// top to bottom as: config, state, game rules, per-frame animation, rendering, input, menus.
import { beep, initAudio, unlockAudio, muteButton } from '../engine/audio';
import { pixelPainter, textPainter, clamp, lerp, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import {
  DEER_FRAMES,
  PERSON_FRAMES,
  SCENERY_W,
  SCENERY_H,
  scenery,
  loaded,
  spriteArtist,
} from './sprites';

/* ---------- config ---------- */

const W = 160,
  H = 240,
  SCALE = 4,
  MAX_SCORE = 200000;
const PATH = 30, // stones to the torii
  STALL_STONE = 15, // the senbei stall's stone
  HEARTS = 4,
  STALL_SENBEI = 3; // crackers the stall sells you
const GROUND_Y = 176, // the feet line
  COUPLE_X = 50, // the couple's screen x
  STONE_PX = 30; // world px per stone

/* Deer types.
   patience: turns of patience (it falls by one each turn the deer is following you).  bows: how many bows it accepts.
   leash: how many stones from its own patch it will follow you before giving up.  notice: how close you must come.
   dmg: hearts a charge costs.
   Patience shows in the scene: bowing (polite) -> looking and stamping -> the swear bubble -> rearing -> the charge. */
const TYPES = {
  fawn: { patience: 6, bows: 3, leash: 2, notice: 1, dmg: 1 },
  doe: { patience: 4, bows: 2, leash: 3, notice: 2, dmg: 1 },
  buck: { patience: 3, bows: 1, leash: 4, notice: 2, dmg: 2 },
};
/* How each type looks, in world px above its feet: where its speech bubble and its "senbei?" ask
   sit, how tall a tap on it may land, plus its shadow's half width and its dot on the path map. */
const LOOKS = {
  fawn: { bubble: 30, ask: 28, reach: 28, shadow: 9, map: '#f0c896' },
  doe: { bubble: 35, ask: 33, reach: 33, shadow: 13, map: '#d9a066' },
  buck: { bubble: 42, ask: 39, reach: 40, shadow: 13, map: '#c07a3a' },
};
const SWEAR = 'fuckin shite give me my crackersu';
/* Where a following deer stands around the couple, in stones: in front, behind, further in front, further behind...
   Positive slots are on his side (in front), negative on hers. */
const SLOTS = [1.15, -1.1, 1.75, -1.7, 2.3, -2.2, 2.8, -2.7];
// difficulty levels: fewer crackers, more deer and more bucks, and a bigger multiplier on the final score
const LEVELS = [
  { n: 'FAWN', m: 1, senbei: 6, deer: 12, buck: 0.18 },
  { n: 'DOE', m: 1.5, senbei: 5, deer: 14, buck: 0.28 },
  { n: 'BUCK', m: 2, senbei: 4, deer: 16, buck: 0.4 },
];
// how long the game is busy (input ignored) after each kind of turn, in seconds
const BUSY_FEED = 0.55,
  BUSY_BOW = 0.5,
  BUSY_STEP = 0.32,
  BUSY_HIT = 1.45;
const HIT_TIME = 1.4; // the knock-back animation
const SULK_TURNS = 3; // turns a deer that gave up (or charged an empty bag) keeps away

/* ---------- canvas, DOM and drawing helpers ---------- */

const cv = document.getElementById('game'),
  ctx = cv.getContext('2d');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world at 4x; sprites are stored at 4x
const elScore = document.getElementById('score'),
  elTitle = document.getElementById('title'),
  elOver = document.getElementById('over');
const elPad = document.getElementById('pad'),
  elStep = document.getElementById('step'),
  elBow = document.getElementById('bow');
const reduceMotion = prefersReducedMotion();
const px = pixelPainter(ctx);
const txt = textPainter(ctx);
const { drawDeer, drawPerson, drawShadow } = spriteArtist(ctx);
const best = bestScore('shikattacku.best');

function pick(a) {
  return a[Math.floor(Math.random() * a.length)];
}

/* ---------- state ---------- */

let level = LEVELS[0];
let phase = 'title', // 'title' | 'play' | 'over'
  clock = 0, // seconds since load, drives every animation cycle
  bestSoFar = best.read(),
  score = 0;
let stone = 0, // the couple's stone (0..PATH)
  camera = 0, // the stone the view is centred on; trails `stone`
  senbei = 0,
  hearts = HEARTS,
  turns = 0,
  fedCount = 0,
  hits = 0,
  stallUsed = false,
  won = false,
  overT = 0, // countdown until the game-over panel shows
  loseT = 0; // countdown from the last heart lost to the game ending
let deer = [],
  popups = [], // floating text
  sparks = [], // the burst of a charge
  crumbs = []; // bits of a hand-fed cracker
let busy = 0, // input is ignored while > 0
  bowT = 0, // the couple's bow animation
  stepT = 0, // the couple's walk animation
  hitT = 0, // counts down from HIT_TIME through the knock-back
  hitWho = { him: false, her: false }, // who the last charge hit (one or both of them)
  knockFrom = 0, // the stone the couple was knocked back from
  lastHit = { him: false, her: false }; // who to show dazed now and then once hurt

/* ---------- game rules ---------- */

function dist(d) {
  return Math.abs(d.home - stone);
}
/** Following the couple and wanting a cracker (rearing deer charge next turn). */
function hungry(d) {
  return d.state === 'hungry' || d.state === 'rear';
}
function feedable(d) {
  return d.state !== 'fed' && (hungry(d) || dist(d) <= 1);
}
function freeSlot() {
  const used = {};
  deer.forEach(function (d) {
    if (hungry(d)) used[d.slot] = 1;
  });
  for (let i = 0; i < SLOTS.length; i++) if (!used[i]) return i;
  return -1; // every place around the couple is taken
}
function slotX(d) {
  return stone + SLOTS[d.slot];
}
/** A deer starts following the couple, if there is room around them; false if there is not, and
    it stays where it is until a place frees up. */
function engage(d) {
  const slot = freeSlot();
  if (slot < 0) return false;
  d.state = 'hungry';
  d.patience = TYPES[d.type].patience;
  d.slot = slot;
  d.bubble = '';
  sfx.notice();
  return true;
}
/** Speech bubble; `life` 0 (or none) keeps it up until replaced. */
function say(d, text, life) {
  d.bubble = text;
  d.bubbleT = life || 0;
}

function newDeer(type, home, mom) {
  const t = TYPES[type],
    d = {
      type: type,
      home: home, // its patch, in stones
      x: home + (Math.random() * 0.5 - 0.25), // where it stands now, in stones
      lane: Math.random() < 0.5 ? -1 : 1, // in front of (+1) or behind (-1) the path
      state: 'idle', // idle | rest | hungry | rear | fed | sulk
      patience: t.patience,
      bows: t.bows,
      mom: mom || null,
      slot: -1, // index into SLOTS while hungry
      sulk: 0, // turns left keeping away
      bubble: '',
      bubbleT: 0,
      chargeT: 0,
      eatT: 0,
      stamp: Math.random() * 2, // phase of the impatient stamping hop
      face: -1,
      bowT: 0,
    };
  if (type !== 'buck' && Math.random() < 0.28) d.state = 'rest';
  return d;
}

/* The path: groups of one to three deer spread along stones 3..PATH-2, two of them by the stall.
   A fawn usually stands next to its mother. Some does and fawns are lying down and only wake when you
   reach their stone, or when they smell a cracker being handed out. */
function layout() {
  deer = [];
  let total = level.deer;
  function add(type, home, mom) {
    const d = newDeer(type, home, mom);
    deer.push(d);
    return d;
  }
  function randomType() {
    const r = Math.random();
    return r < level.buck ? 'buck' : r < level.buck + (1 - level.buck) * 0.55 ? 'doe' : 'fawn';
  }
  // the stall always draws a crowd of two (added last); the rest come in groups of one to three
  const groups = [];
  while (total > 2) {
    const g = Math.min(total - 2, Math.random() < 0.35 ? 1 : Math.random() < 0.7 ? 2 : 3);
    groups.push(g);
    total -= g;
  }
  const room = PATH - 5 - 3,
    gap = room / groups.length;
  const spots = [];
  for (let i = 0; i < groups.length; i++) {
    let s = Math.round(3 + i * gap + Math.random() * Math.max(0, gap - groups[i]));
    if (Math.abs(s - STALL_STONE) <= 1) s = STALL_STONE + 2;
    spots.push([s, groups[i]]);
  }
  spots.forEach(function (spot) {
    let at = spot[0],
      n = spot[1];
    if (n >= 2 && Math.random() < 0.55) {
      // a doe with her fawn on the other side of the path; when she lies down, so does her fawn
      const mom = add('doe', at);
      const kid = add('fawn', at + (Math.random() < 0.5 ? 0 : 1), mom);
      kid.lane = -mom.lane;
      if (mom.state === 'rest') kid.state = 'rest';
      n -= 2;
      at++;
    }
    while (n-- > 0) {
      add(randomType(), at);
      at += Math.random() < 0.5 ? 0 : 1;
    }
  });
  // at the stall: a doe and a buck (or a second doe on the easiest level)
  add('doe', STALL_STONE - 1).state = 'idle';
  add(level.buck > 0.2 ? 'buck' : 'doe', STALL_STONE + 1).state = 'idle';
  deer.forEach(function (d) {
    d.home = Math.min(PATH - 2, d.home);
    d.x = d.home + (d.x - Math.round(d.x));
  });
}

function startGame() {
  unlockAudio();
  phase = 'play';
  won = false;
  stone = 0;
  camera = 0;
  senbei = level.senbei;
  hearts = HEARTS;
  turns = 0;
  fedCount = 0;
  hits = 0;
  stallUsed = false;
  score = 0;
  popups = [];
  sparks = [];
  crumbs = [];
  busy = 0;
  bowT = 0;
  stepT = 0;
  hitT = 0;
  loseT = 0;
  lastHit = { him: false, her: false };
  layout();
  elTitle.hidden = true;
  elOver.hidden = true;
  elPad.hidden = false;
  showScore();
  updateButtons();
}

/* ---------- a turn ----------
   The player acts (step, bow, or feed one deer), then every deer acts in turn order:
   a rearing deer charges; a following deer gives up if you have left its patch, or loses a turn of patience;
   an idle deer notices you if you are close enough. */
function playerTurn(kind, target) {
  if (phase !== 'play' || busy > 0) return;
  initAudio();
  if (kind === 'feed') {
    if (senbei <= 0) {
      pop('NO SENBEI LEFT!', 80, 120, '#ff7a6a', 1.2, 5);
      sfx.nope();
      return;
    }
    senbei--;
    feed(target, true);
    // the smell of a cracker: lying and idle deer close by get up and come over
    deer.forEach(function (d) {
      if ((d.state === 'idle' || d.state === 'rest') && dist(d) <= 3 && d.sulk <= 0 && engage(d))
        say(d, 'senbei?!', 1.2);
    });
    busy = BUSY_FEED;
  } else if (kind === 'bow') {
    bowT = 0.7;
    busy = BUSY_BOW;
    // every following deer with a bow left bows back and gets two turns of patience back
    let any = false,
      refused = false;
    deer.forEach(function (d) {
      if (!hungry(d)) return;
      if (d.bows > 0) {
        d.bows--;
        d.patience = Math.min(TYPES[d.type].patience, d.patience + 2);
        if (d.state === 'rear') d.state = 'hungry';
        d.bowT = 0.8;
        any = true;
        say(d, d.bows > 0 ? '*bows back*' : 'last bow...', 1.1);
      } else {
        refused = true;
        say(d, 'bow shmow', 1.1);
      }
    });
    if (any) sfx.bow();
    else {
      sfx.nope();
      if (!refused) pop('NOBODY TO BOW TO', 80, 120, '#fff3dc', 1, 5);
    }
  } else {
    stone++;
    stepT = 0.3;
    busy = BUSY_STEP;
    sfx.step();
    if (stone === STALL_STONE && !stallUsed) {
      stallUsed = true;
      senbei += STALL_SENBEI;
      sfx.stall();
      pop('+' + STALL_SENBEI + ' SENBEI', COUPLE_X, 120, '#ffd257', 1.4, 6);
    }
  }
  turns++;
  if (stone >= PATH) {
    win();
    return;
  }
  deerTurn(kind === 'feed' ? target : null);
  updateButtons();
}
/** A deer eats: by hand (the player fed it) or a cracker that spilled in a charge. Feeding a fawn feeds its mom too. */
function feed(d, byHand) {
  d.state = 'fed';
  d.eatT = byHand ? 1.4 : 1.6;
  d.hand = byHand;
  d.bubble = '';
  fedCount++;
  sfx.feed();
  pop('ARIGATO', screenX(d.x), GROUND_Y - 44, '#8fd14f', 1.1, 5);
  if (byHand)
    for (let i = 0; i < 6; i++)
      crumbs.push({
        x: screenX(d.x),
        y: GROUND_Y - 20,
        vx: Math.random() * 30 - 15,
        vy: -Math.random() * 30,
        life: 0.7,
      });
  if (d.type === 'fawn' && d.mom && d.mom.state !== 'fed') {
    const m = d.mom;
    m.state = 'fed';
    m.eatT = 0;
    m.bubble = '';
    say(m, 'my baby ate! thank you', 1.6);
    fedCount++;
  }
}
function deerTurn(justFed) {
  const chargers = [];
  deer.forEach(function (d) {
    if (d === justFed) return;
    if (d.sulk > 0) {
      d.sulk--;
      if (d.sulk === 0 && d.state === 'sulk') d.state = 'idle';
      return;
    }
    if (hungry(d)) {
      if (dist(d) > TYPES[d.type].leash) {
        d.state = 'sulk';
        d.sulk = SULK_TURNS;
        say(d, 'hmph', 1);
        sfx.giveup();
        return;
      }
      if (d.state === 'rear') {
        chargers.push(d);
        return;
      }
      d.patience--;
      if (d.patience <= 0) {
        d.state = 'rear';
        say(d, SWEAR);
        sfx.rear();
      } else if (d.patience === 1) {
        say(d, SWEAR);
        sfx.angry();
      }
      return;
    }
    if (d.state === 'idle' && dist(d) <= TYPES[d.type].notice) engage(d);
    else if (d.state === 'rest' && d.home === stone && engage(d)) say(d, 'senbei?', 1);
  });
  if (chargers.length) charge(chargers);
}
/* A charge: "attacku!", a heart or two gone, knocked back two stones, and a cracker spills out of the bag;
   the charger eats it off the ground and is done with you. With no crackers left it just stomps off for a while. */
function charge(list) {
  let dmg = 0;
  hitWho = { him: false, her: false };
  list.forEach(function (d) {
    dmg += TYPES[d.type].dmg;
    d.chargeT = 0.42;
    say(d, 'attacku!', 1.8);
    hitWho[SLOTS[d.slot] > 0 ? 'him' : 'her'] = true;
    if (senbei > 0) {
      senbei--;
      d.state = 'fed';
      d.eatT = 2.2;
      d.hand = false;
      d.spill = true;
      pop('-1 SENBEI', COUPLE_X, GROUND_Y - 60, '#ff7a6a', 1.4, 5);
    } else {
      d.state = 'sulk';
      d.sulk = SULK_TURNS;
    }
  });
  hits += list.length;
  lastHit = hitWho;
  hearts = Math.max(0, hearts - dmg);
  knockFrom = stone;
  stone = Math.max(0, stone - 2);
  hitT = HIT_TIME;
  busy = BUSY_HIT;
  sfx.hit();
  ['him', 'her'].forEach(function (who) {
    if (!hitWho[who]) return;
    for (let i = 0; i < 10; i++)
      sparks.push({
        x: COUPLE_X + (who === 'him' ? 6 : -6),
        y: GROUND_Y - 24,
        vx: Math.random() * 80 - 40,
        vy: -Math.random() * 60 - 10,
        life: 0.6,
        c: pick(['#fff3dc', '#ffd257', '#ff9a4a']),
      });
  });
  if (hearts <= 0) loseT = 0.9;
}

/* ---------- the end: scoring and the game-over panel ---------- */

function win() {
  won = true;
  phase = 'over';
  overT = 2;
  elPad.hidden = true;
  sfx.win();
  const left = senbei * 1500,
    hp = hearts * 1500,
    pace = Math.max(0, 60 - turns) * 80,
    clean = hits === 0 ? 3000 : 0;
  const base = 5000 + left + hp + pace + clean + fedCount * 200;
  finish(
    base,
    'SHRINE +5000<br>SENBEI LEFT +' +
      left +
      ' &middot; HEARTS +' +
      hp +
      '<br>PACE +' +
      pace +
      (clean ? ' &middot; NO CHARGES +' + clean : '') +
      ' &middot; FED +' +
      fedCount * 200,
  );
}
function lose() {
  if (phase !== 'play') return;
  won = false;
  phase = 'over';
  overT = 1.6;
  elPad.hidden = true;
  sfx.over();
  finish(stone * 150 + fedCount * 100, 'STONES ' + stone + '/' + PATH);
}
function rank() {
  if (won) {
    if (hits === 0) return senbei > 0 ? 'DEER WHISPERER' : 'GRACIOUS GUEST';
    return 'BRUISED PILGRIM';
  }
  if (stone >= PATH * 0.66) return 'SO CLOSE';
  return stone >= PATH / 3 ? 'DEER CHOW' : 'TRAMPLED AT THE GATE';
}
function finish(base, bonus) {
  score = Math.min(MAX_SCORE, Math.round(base * level.m));
  reportScore(score);
  if (score > bestSoFar) {
    bestSoFar = score;
    best.save(bestSoFar);
  }
  document.getElementById('verdict').innerHTML = won ? 'MADE IT TO<br>THE SHRINE!' : "ATTACKU'D";
  document.getElementById('final').textContent = String(score);
  document.getElementById('rank').textContent = rank();
  document.getElementById('stats').innerHTML =
    'TURNS ' +
    turns +
    ' &middot; FED ' +
    fedCount +
    ' &middot; CHARGED ' +
    hits +
    '<br>BEST ' +
    bestSoFar;
  document.getElementById('bonus').innerHTML = bonus;
  document.getElementById('mode').textContent = levelLabel(level, base);
  showScore();
}

/* ---------- HUD ---------- */

function showScore() {
  elScore.textContent = String(Math.floor(score)).padStart(6, '0');
}
function updateButtons() {
  const on = phase === 'play';
  elStep.disabled = !on;
  elBow.disabled = !on;
}
/** Floating text at a screen position that drifts up and fades over `life` seconds. */
function pop(text, x, y, c, life, size) {
  popups.push({
    txt: text,
    x: x,
    y: y,
    c: c || '#fff3dc',
    life: life || 1,
    max: life || 1,
    s: size || 5,
  });
}

/* ---------- per-frame animation ---------- */

/** A position in stones to a screen x, relative to the camera. */
function screenX(at) {
  return COUPLE_X + (at - camera) * STONE_PX;
}
function update(dt) {
  clock += dt;
  for (let i = popups.length - 1; i >= 0; i--) {
    popups[i].life -= dt;
    popups[i].y -= 8 * dt;
    if (popups[i].life <= 0) popups.splice(i, 1);
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const q = sparks[i];
    q.life -= dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.vy += 160 * dt;
    if (q.life <= 0) sparks.splice(i, 1);
  }
  for (let i = crumbs.length - 1; i >= 0; i--) {
    const c = crumbs[i];
    c.life -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 120 * dt;
    if (c.life <= 0) crumbs.splice(i, 1);
  }
  if (busy > 0) {
    busy -= dt;
    if (busy <= 0) updateButtons();
  }
  bowT = Math.max(0, bowT - dt);
  stepT = Math.max(0, stepT - dt);
  if (hitT > 0) hitT = Math.max(0, hitT - dt);
  if (loseT > 0) {
    loseT -= dt;
    if (loseT <= 0) lose();
  }
  // the camera follows the couple; during a hit it waits for the impact, then flies back with them
  const target = hitT > 1.15 ? knockFrom : stone;
  const rate = hitT > 0 ? 5 : 9;
  camera += (target - camera) * Math.min(1, dt * rate);
  if (Math.abs(target - camera) < 0.002) camera = target;
  deer.forEach(updateDeer);
  if (phase === 'over') {
    overT -= dt;
    if (overT <= 0 && elOver.hidden) elOver.hidden = false;
  }

  function updateDeer(d) {
    if (d.bubbleT > 0) {
      d.bubbleT -= dt;
      if (d.bubbleT <= 0) {
        d.bubbleT = 0;
        d.bubble = hungry(d) && d.patience <= 1 ? SWEAR : '';
      }
    }
    d.bowT = Math.max(0, d.bowT - dt);
    d.eatT = Math.max(0, d.eatT - dt);
    d.stamp += dt;
    // where it walks to: its patch, its slot by the couple, the couple (charging, or eating from a hand)
    let tx = d.home + (d.lane > 0 ? 0.12 : -0.12),
      speed = 3;
    if (hungry(d)) tx = slotX(d);
    if (d.chargeT > 0) {
      d.chargeT -= dt;
      tx = knockFrom + (SLOTS[d.slot] > 0 ? 0.45 : -0.45);
      speed = 16;
    } else if (d.state === 'fed' && d.eatT > 0) tx = d.x;
    if (d.state === 'fed' && d.hand && d.eatT > 0) tx = stone + (d.x > stone ? 0.7 : -0.7);
    d.moving = Math.abs(tx - d.x) > 0.06;
    d.x += (tx - d.x) * Math.min(1, dt * speed);
    const watching =
      hungry(d) || d.chargeT > 0 || (d.state === 'idle' && Math.abs(d.home - stone) <= 3);
    if (d.moving) d.face = tx > d.x ? 1 : -1;
    else if (watching) d.face = camera > d.x ? 1 : -1;
  }
}

/* ---------- rendering ---------- */

function draw() {
  ctx.save();
  if (hitT > 1.1 && !reduceMotion)
    ctx.translate(Math.round(Math.random() * 2 - 1), Math.round(Math.random() * 2 - 1)); // screen shake
  drawBg();
  if (phase === 'title') {
    ctx.restore();
    return;
  }
  drawStones();
  // figures back to front by their feet line
  const list = coupleFigures();
  deer.forEach(function (d) {
    const x = screenX(d.x);
    if (x < -30 || x > W + 30) return;
    const y = deerY(d),
      f = deerFrame(d),
      hop = stampHop(d),
      rear = d.state === 'rear';
    list.push({
      y: y,
      draw: function () {
        drawShadow(x, y, LOOKS[d.type].shadow);
        const rx = rear ? x + Math.sin(clock * 30) * 0.6 : x; // a rearing deer trembles
        drawDeer(f, rx, y + hop, d.face < 0);
        if (d.spill && d.eatT > 0) drawCracker(Math.round(x + (d.face < 0 ? -12 : 12)), y - 1);
      },
    });
  });
  list.sort(function (a, b) {
    return a.y - b.y;
  });
  list.forEach(function (e) {
    e.draw();
  });
  for (const c of crumbs) px('#d99a52', Math.round(c.x), Math.round(c.y), 1, 1);
  for (const q of sparks) {
    ctx.globalAlpha = Math.min(1, q.life * 2);
    px(q.c, Math.round(q.x), Math.round(q.y), 2, 2);
  }
  ctx.globalAlpha = 1;
  drawBubbles();
  drawAsks();
  for (const q of popups) {
    ctx.globalAlpha = Math.min(1, (q.life / q.max) * 2);
    txt(q.txt, q.x, q.y, q.c, q.s, 'center');
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawTop();
}

function drawBg() {
  // the torii sits at about (480,300) in the scenery; walking the path zooms in on it
  let t = clamp(camera / PATH, 0, 1);
  t = t * t * (3 - 2 * t); // smoothstep
  if (!loaded(scenery)) {
    px('#24361a', 0, 0, W, H);
    return;
  }
  const sh = lerp(SCENERY_H, 360, t),
    sw = (sh * W) / H,
    cx = lerp(470, 482, t),
    cy = lerp(384, 318, t);
  const x0 = clamp(cx - sw / 2, 0, SCENERY_W - sw),
    y0 = clamp(cy - sh / 2, 0, SCENERY_H - sh);
  ctx.drawImage(scenery, x0, y0, sw, sh, 0, 0, W, H);
  // a soft band of path for the stones and figures
  ctx.fillStyle = 'rgba(30,20,10,.18)';
  ctx.fillRect(0, GROUND_Y - 14, W, 26);
}
function drawStones() {
  for (let s = Math.floor(camera) - 3; s <= Math.ceil(camera) + 6; s++) {
    if (s < 0 || s > PATH) continue;
    const x = screenX(s);
    if (x < -12 || x > W + 12) continue;
    const last = s === PATH;
    ctx.fillStyle = last ? '#b8302a' : 'rgba(150,150,140,.85)';
    ctx.beginPath();
    ctx.ellipse(Math.round(x), GROUND_Y + 4, 8, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = last ? '#e05a48' : 'rgba(200,200,190,.9)';
    ctx.fillRect(Math.round(x) - 5, GROUND_Y + 2, 9, 1);
    if (s === STALL_STONE) drawStall(x);
    if (last) drawGate(x);
  }
}
function drawStall(x) {
  const X = Math.round(x) - 14,
    Y = GROUND_Y - 34;
  px('#000', X - 1, Y + 10, 30, 19);
  px('#7a4a28', X, Y + 11, 28, 17);
  px('#9a6234', X, Y + 11, 28, 3); // counter
  for (let i = 0; i < 7; i++) px(i % 2 ? '#fff3dc' : '#c8322f', X - 2 + i * 4.6, Y, 5, 7); // awning
  px('#000', X - 2, Y + 7, 32, 1);
  px('#5a3418', X + 1, Y + 7, 2, 4);
  px('#5a3418', X + 25, Y + 7, 2, 4);
  // senbei stacks, sold out once used
  for (let k = 0; k < 4; k++) {
    px('#000', X + 3 + k * 6, Y + 14, 5, 4);
    px(stallUsed ? '#7a5a3a' : '#e0a85a', X + 4 + k * 6, Y + 15, 3, 2);
  }
  txt('SENBEI', X + 14, Y + 22, '#ffd257', 3, 'center');
}
function drawGate(x) {
  const X = Math.round(x);
  px('#000', X - 17, GROUND_Y - 47, 34, 5);
  px('#c8322f', X - 16, GROUND_Y - 46, 32, 3);
  px('#000', X - 14, GROUND_Y - 40, 28, 3);
  px('#c8322f', X - 13, GROUND_Y - 39, 26, 1);
  px('#000', X - 12, GROUND_Y - 43, 4, 46);
  px('#c8322f', X - 11, GROUND_Y - 43, 2, 45);
  px('#000', X + 8, GROUND_Y - 43, 4, 46);
  px('#c8322f', X + 9, GROUND_Y - 43, 2, 45);
}
function deerFrame(d) {
  const F = DEER_FRAMES[d.type];
  if (d.chargeT > 0) return F.charge[Math.floor(clock * 6) % 2];
  if (d.state === 'fed') {
    if (d.eatT > 0) return d.hand ? F.hand : F.eat[Math.floor(clock * 3) % 2];
    return d.type === 'buck' ? F.idle : F.rest;
  }
  if (d.state === 'rear') return F.rear;
  if (d.moving) return F.walk[Math.floor(clock * 8) % F.walk.length];
  if (d.state === 'rest') return F.rest;
  if (d.bowT > 0) return F.bow;
  if (d.state === 'hungry') {
    const calm = d.patience / TYPES[d.type].patience;
    if (calm > 0.55) return F.bow2 && Math.floor(clock * 1.5) % 2 ? F.bow2 : F.bow; // bowing politely for a cracker
    return F.look; // staring at you, stamping
  }
  return Math.floor(clock / 3 + d.home) % 2 ? F.idle2 : F.idle;
}
/** The deer's feet line: by the couple it stands on its slot's side, otherwise in its lane. */
function deerY(d) {
  if (hungry(d) || d.chargeT > 0) return GROUND_Y + (SLOTS[d.slot] > 0 ? 6 : -5);
  return GROUND_Y + d.lane * 6;
}
/** The top of a deer's speech bubble's tail. */
function bubbleTop(d) {
  return deerY(d) - LOOKS[d.type].bubble - (d.state === 'rear' ? 6 : 0);
}
/** An impatient deer stamps: a little hop, faster when it is about to blow. */
function stampHop(d) {
  if (d.state !== 'hungry' || d.moving || d.chargeT > 0) return 0;
  const calm = d.patience / TYPES[d.type].patience;
  if (calm > 0.55) return 0;
  const rate = d.patience <= 1 ? 7 : 4;
  return Math.floor(d.stamp * rate) % 3 === 0 ? -1.5 : 0;
}
/** The couple as two depth-sorted figures, her a little behind him; their posture is their health. */
function coupleFigures() {
  const list = [];
  const dazed = hearts <= 1,
    hurt = hearts <= HEARTS - 2;
  ['her', 'him'].forEach(function (who) {
    const F = PERSON_FRAMES[who],
      x = COUPLE_X + (who === 'him' ? 7 : -8),
      y = GROUND_Y + (who === 'him' ? 1 : -1);
    let f = F.stand,
      rot = 0,
      dy = 0;
    if (phase === 'over' && !won && hearts <= 0) f = F.down;
    else if (hitT > 0) {
      // the knock-back: hit, flung through the air (the other one runs after), tumble, dazed
      const e = HIT_TIME - hitT,
        me = hitWho[who];
      if (e < 0.25) f = me ? F.hit : F.stand;
      else if (e < 0.85) {
        f = me ? F.knock : F.run;
        dy = me ? -Math.sin(((e - 0.25) / 0.6) * Math.PI) * 14 : 0;
      } else if (e < 1.1) f = me ? F.tumble : F.stand;
      else f = me ? F.dazed : F.stand;
    } else if (stepT > 0 || (phase === 'over' && won))
      f = Math.floor(clock * 8) % 2 ? F.run : F.stand;
    else if (dazed) f = Math.floor(clock * 2) % 2 ? F.dizzy : F.dazed;
    else if (hurt && lastHit[who] && Math.floor(clock / 2.5) % 3 === 0) f = F.dazed;
    if (bowT > 0 && hitT <= 0) {
      // tip forward over 0.2 s, hold, straighten up over the last 0.2 s
      rot =
        Math.sin((Math.min(1, (0.7 - bowT) / 0.2) * Math.PI) / 2) *
        0.38 *
        (bowT < 0.2 ? bowT / 0.2 : 1);
    }
    // having won, they walk off to the right
    const wx = phase === 'over' && won ? x + Math.min(80, (2 - overT) * 40) : x;
    list.push({
      y: y,
      draw: function () {
        drawShadow(wx, y, 9);
        drawPerson(f, wx, y + dy, rot);
      },
    });
  });
  return list;
}
/** Speech bubbles on top of everything; the swearing ones last so they read. */
function drawBubbles() {
  const bubs = deer.filter(function (d) {
    const x = screenX(d.x);
    return d.bubble && x > -20 && x < W + 20;
  });
  bubs.sort(function (a, b) {
    return (a.bubble === SWEAR ? 1 : 0) - (b.bubble === SWEAR ? 1 : 0);
  });
  // several deer swearing at once would bury the scene in text: they take turns saying it in full,
  // and the rest show a short red "!!!" or "grr" until it's their turn
  const swearing = bubs.filter(function (d) {
    return d.bubble === SWEAR;
  });
  let speaker = null;
  if (swearing.length > 1) {
    const apart =
      swearing.length === 2 && Math.abs(screenX(swearing[0].x) - screenX(swearing[1].x)) > 64;
    if (!apart) speaker = swearing[Math.floor(clock / 1.8) % swearing.length];
  }
  bubs.forEach(function (d) {
    let t = d.bubble;
    if (speaker && t === SWEAR && d !== speaker) t = d.state === 'rear' ? '!!!' : 'grr';
    drawBubble(
      t,
      screenX(d.x),
      bubbleTop(d),
      t === SWEAR || t === 'attacku!' || t === '!!!' || t === 'grr',
    );
  });
  // the speaker's bubble again, so it sits over everyone else's
  if (speaker) drawBubble(SWEAR, screenX(speaker.x), bubbleTop(speaker), true);
}
function drawBubble(text, x, y, angry) {
  const size = 4,
    maxChars = angry ? 12 : 14,
    lines = [];
  let cur = '';
  text.split(' ').forEach(function (w) {
    if ((cur + ' ' + w).trim().length > maxChars) {
      lines.push(cur.trim());
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  });
  if (cur) lines.push(cur);
  let wpx = 0;
  lines.forEach(function (l) {
    wpx = Math.max(wpx, l.length * size);
  });
  const bw = wpx + 6,
    bh = lines.length * (size + 2) + 4,
    bx = clamp(Math.round(x - bw / 2), 2, W - bw - 2),
    by = Math.round(y - bh - 4);
  const fill = angry ? '#ffe2dc' : '#fffaf0',
    ink = angry ? '#b0201c' : '#2a1a10';
  px('#000', bx - 1, by - 1, bw + 2, bh + 2);
  px(fill, bx, by, bw, bh);
  // the tail
  const tx = clamp(Math.round(x), bx + 3, bx + bw - 4);
  px('#000', tx - 2, by + bh, 5, 1);
  px(fill, tx - 1, by + bh, 3, 1);
  px('#000', tx - 1, by + bh + 1, 3, 1);
  px(fill, tx, by + bh, 1, 2);
  px('#000', tx, by + bh + 2, 1, 1);
  // plain text, no shadow (so not txt())
  ctx.font = size + 'px "Press Start 2P",monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ink;
  lines.forEach(function (l, i) {
    ctx.fillText(l, bx + 3, by + 3 + i * (size + 2));
  });
}
/** A polite deer's ask: a little senbei over its head, no words. */
function drawAsks() {
  deer.forEach(function (d) {
    if (d.state !== 'hungry' || d.bubble) return;
    const x = screenX(d.x);
    if (x < -10 || x > W + 10) return;
    const top = deerY(d) - LOOKS[d.type].ask;
    px('#000', Math.round(x) - 5, top - 9, 11, 9);
    px('#fffaf0', Math.round(x) - 4, top - 8, 9, 7);
    px('#000', Math.round(x), top, 1, 2);
    drawCracker(Math.round(x), top - 5);
  });
}
function drawCracker(x, y) {
  px('#000', x - 2, y - 2, 5, 5);
  px('#d99a52', x - 1, y - 1, 3, 3);
  px('#8a5a2a', x, y, 1, 1);
}
/* Up top: hearts and crackers in the bag, then the whole path at a glance (every deer on it, the stall, the torii),
   so you can plan the next few stones. */
function drawTop() {
  const y = 22;
  px('rgba(0,0,0,.55)', 0, y - 2, W, 26);
  for (let k = 0; k < HEARTS; k++) drawHeart(4 + k * 9, y, k < hearts);
  for (let k = 0; k < senbei; k++) {
    const cx = W - 6 - k * 7;
    if (cx < 46) break;
    drawCracker(cx, y + 4);
  }
  if (senbei === 0) txt('NO SENBEI', W - 4, y + 2, '#ff7a6a', 4, 'right');
  drawPathMap(y + 16);
  // what you can do right now
  if (phase === 'play' && busy <= 0) {
    const near = deer.some(function (d) {
      return feedable(d) && screenX(d.x) > -10 && screenX(d.x) < W + 10;
    });
    if (near && senbei > 0)
      txt('TAP A DEER TO FEED IT', W / 2, GROUND_Y + 12, '#fff3dc', 4, 'center');
  }
}
function drawHeart(x, y, full) {
  const c = full ? '#e8384a' : '#4a2a2a';
  px('#000', x, y + 1, 7, 5);
  px('#000', x + 1, y + 6, 5, 1);
  px('#000', x + 2, y + 7, 3, 1);
  px(c, x + 1, y + 1, 2, 2);
  px(c, x + 4, y + 1, 2, 2);
  px(c, x + 1, y + 3, 5, 2);
  px(c, x + 2, y + 5, 3, 1);
}
/** The whole path on one line at height `my`: the stall, the torii, every deer by its mood, and you. */
function drawPathMap(my) {
  const x0 = 8,
    x1 = 150;
  function mx(s) {
    return Math.round(x0 + ((x1 - x0) * s) / PATH);
  }
  px('#5a4a30', x0, my, x1 - x0, 1);
  px('#000', mx(STALL_STONE) - 2, my - 3, 5, 4);
  px('#c8322f', mx(STALL_STONE) - 1, my - 2, 3, 2);
  px('#c8322f', x1 - 2, my - 5, 6, 1);
  px('#c8322f', x1 - 1, my - 4, 1, 5);
  px('#c8322f', x1 + 2, my - 4, 1, 5);
  deer.forEach(function (d) {
    let c;
    if (d.state === 'fed') c = '#5f8f3a';
    else if (hungry(d)) c = d.state === 'rear' || d.patience <= 1 ? '#ff4a3a' : '#ffd257';
    else c = LOOKS[d.type].map;
    const X = mx(d.home),
      Y = my - 1 - (d.lane > 0 ? 0 : 2);
    if (d.type === 'fawn') px(c, X, Y + 1, 1, 1);
    else px(c, X, Y, 2, 2);
    if (d.type === 'buck' && d.state !== 'fed') {
      // antlers
      px(c, X - 1, Y - 2, 1, 2);
      px(c, X + 2, Y - 2, 1, 2);
    }
    if (d.state === 'rest') px('#9fd8ff', X + 1, Y - 2, 1, 1); // asleep
  });
  const you = mx(camera);
  px('#000', you - 2, my - 2, 5, 5);
  px('#fff3dc', you - 1, my - 1, 3, 3);
}

/* ---------- input ---------- */

/** The feedable deer under a tap at world (wx, wy), nearest its body centre. */
function deerAt(wx, wy) {
  let found = null,
    nearest = 1e9;
  deer.forEach(function (d) {
    if (!feedable(d)) return;
    const x = screenX(d.x),
      y = deerY(d),
      h = LOOKS[d.type].reach;
    if (wx < x - 18 || wx > x + 18 || wy < y - h - 4 || wy > y + 6) return;
    const dd = Math.abs(wx - x) + Math.abs(wy - (y - h / 2)) * 0.5;
    if (dd < nearest) {
      nearest = dd;
      found = d;
    }
  });
  return found;
}
cv.addEventListener('pointerdown', function (e) {
  if (phase !== 'play') return;
  const r = cv.getBoundingClientRect(),
    wx = ((e.clientX - r.left) / r.width) * W,
    wy = ((e.clientY - r.top) / r.height) * H;
  const d = deerAt(wx, wy);
  if (d) {
    playerTurn('feed', d);
    return;
  }
  // a deer further off: say why nothing happened
  const far = deer.some(function (q) {
    const x = screenX(q.x),
      y = deerY(q);
    return q.state !== 'fed' && Math.abs(wx - x) < 15 && wy > y - 32 && wy < y + 6;
  });
  if (far && busy <= 0) pop('TOO FAR AWAY', wx, wy - 10, '#fff3dc', 0.9, 4);
});
elStep.addEventListener('click', function () {
  playerTurn('step');
});
elBow.addEventListener('click', function () {
  playerTurn('bow');
});
const toggleMute = muteButton(document.getElementById('mute'));
window.addEventListener('keydown', function (e) {
  const k = e.key;
  if (phase === 'play') {
    if (k === 'ArrowRight' || k === ' ') {
      e.preventDefault();
      playerTurn('step');
    } else if (k === 'ArrowDown' || k === 'b' || k === 'B') {
      e.preventDefault();
      playerTurn('bow');
    }
  } else if (k === 'Enter' || k === ' ') {
    if (phase === 'title' || (phase === 'over' && overT <= 0)) {
      e.preventDefault();
      startGame();
    }
  }
  if (k === 'm' || k === 'M') toggleMute();
});

/* ---------- menus ---------- */

onLevelPick(LEVELS, function (picked) {
  level = picked;
  startGame();
});
document.getElementById('levels').addEventListener('click', function () {
  phase = 'title';
  elOver.hidden = true;
  elPad.hidden = true;
  elTitle.hidden = false;
});
document.getElementById('again').addEventListener('click', startGame);

/* ---------- sound effects ---------- */

const sfx = {
  step: function () {
    beep(220, 0.05, 'triangle', 0.05, -60);
  },
  bow: function () {
    beep(523, 0.1, 'sine', 0.05);
    beep(392, 0.16, 'sine', 0.05, 0, 0.1);
  },
  nope: function () {
    beep(180, 0.12, 'square', 0.05, -40);
  },
  feed: function () {
    beep(660, 0.05, 'triangle', 0.05);
    beep(880, 0.05, 'triangle', 0.05, 0, 0.06);
    beep(1175, 0.08, 'triangle', 0.05, 0, 0.12);
  },
  notice: function () {
    beep(988, 0.04, 'square', 0.03);
  },
  angry: function () {
    beep(140, 0.16, 'sawtooth', 0.05, -30);
  },
  rear: function () {
    beep(300, 0.12, 'sawtooth', 0.06, 300);
  },
  hit: function () {
    beep(110, 0.2, 'square', 0.09, -60);
    beep(70, 0.3, 'sawtooth', 0.07, -30, 0.08);
  },
  stall: function () {
    [784, 988, 1175].forEach(function (f, i) {
      beep(f, 0.1, 'triangle', 0.05, 0, i * 0.08);
    });
  },
  giveup: function () {
    beep(330, 0.1, 'triangle', 0.04, -120);
  },
  win: function () {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) {
      beep(f, 0.14, 'square', 0.05, 0, i * 0.09);
    });
  },
  over: function () {
    [784, 659, 587, 440, 392].forEach(function (f, i) {
      beep(f, 0.28, 'triangle', 0.07, 0, i * 0.2);
    });
  },
};

/* ---------- start ---------- */

showScore();
startLoop(update, draw);
