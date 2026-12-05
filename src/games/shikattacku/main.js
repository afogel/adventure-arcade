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
const GROUND_Y = 160, // the feet line
  COUPLE_X = 58, // the couple's screen x
  STONE_PX = 30; // world px per stone

/* Deer types.
   patience: turns of patience (it falls by one each turn the deer is following you).  bows: how many bows it accepts.
   leash: how many stones from its own patch it will follow you before giving up.  notice: how close you must come.
   dmg: hearts a charge costs.
   Patience shows in the scene: bowing (polite) -> looking and stamping -> the swear bubble -> rearing -> the charge. */
const TYPES = {
  fawn: { patience: 6, bows: 2, leash: 2, notice: 1, dmg: 1 },
  doe: { patience: 4, bows: 1, leash: 3, notice: 2, dmg: 1 },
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
/* Where a following deer stands around the couple: x in stones (positive in front, on his side; negative
   behind, on hers) and depth (+1 in front of the path, -1 behind it). The first deer to follow you gets the
   first slot; slots are handed out again every turn, so they close up when a deer leaves. All of them stay
   on screen, so every deer that can charge can be seen and tapped. */
const SLOTS = [
  { x: 1.1, depth: 1 },
  { x: -1.05, depth: -1 },
  { x: 1.75, depth: -1 },
  { x: -1.6, depth: 1 },
  { x: 2.3, depth: 1 },
  { x: 2.75, depth: -1 },
  { x: 3.15, depth: 1 },
  { x: -0.55, depth: -1 },
];
const BOW_PATIENCE = 2; // turns of patience a bow gives back (and a bowed-to deer loses none that turn)
// difficulty levels: fewer crackers, more deer and more bucks, and a bigger multiplier on the final score
const LEVELS = [
  { n: 'FAWN', m: 1, senbei: 6, deer: 12, buck: 0.18 },
  { n: 'DOE', m: 1.5, senbei: 4, deer: 14, buck: 0.28 },
  { n: 'BUCK', m: 2, senbei: 3, deer: 16, buck: 0.4 },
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
  elBow = document.getElementById('bow'),
  elFeed = document.getElementById('feed'),
  elCoach = document.getElementById('coach');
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
  loseT = 0; // countdown from the last heart going to the game-over
let deer = [],
  popups = [], // floating text
  sparks = [], // the burst of a charge
  crumbs = [], // bits of a hand-fed cracker
  flying = []; // crackers flying out of the bag (to a deer's mouth, or to the ground in a charge)
let busy = 0, // input is ignored while > 0 (one tap is kept for when it ends)
  queued = null, // that tap: { kind, target }
  bowT = 0, // the couple's bow animation
  stepT = 0, // the couple's walk animation
  hitT = 0, // counts down from HIT_TIME through the knock-back
  hitWho = 'him', // who the last charge hit
  knockFrom = 0, // the stone the couple was knocked back from
  lastHit = '', // who to show dazed now and then once hurt
  bagFlash = 0, // the senbei count flashes when it changes
  emptyT = 0, // the "bag empty" banner
  engagedTurn = 0, // turn counter, to keep the order deer started following you
  lastDrawn = 0; // deer the last cracker handed out drew over
/* What happened to the crackers and the hearts, for the game-over panel: so a player can see why
   they ran out. */
let ledger = { start: 0, stall: 0, fed: 0, dropped: 0, moms: 0 },
  charges = []; // [{ type, dmg, stone, dropped }]
let seen = {}; // coach tips already shown this game

/* ---------- game rules ---------- */

function dist(d) {
  return Math.abs(d.home - stone);
}
/** Following the couple and wanting a cracker (rearing deer charge next turn). */
function hungry(d) {
  return d.state === 'hungry' || d.state === 'rear';
}
/** Close enough to hand a cracker to: following you, or standing within a stone. */
function feedable(d) {
  return d.state !== 'fed' && (hungry(d) || dist(d) <= 1);
}
/** Stones you still have to walk before this following deer gives up (leaves its patch behind). */
function stonesToLose(d) {
  return Math.max(0, TYPES[d.type].leash - (stone - d.home)) + 1;
}
/** Turns until this following deer charges if nothing is done: it rears when patience runs out, then charges. */
function turnsToCharge(d) {
  return d.state === 'rear' ? 1 : d.patience + 1;
}
/** Hand out the slots around the couple again, in the order the deer started following. */
function packSlots() {
  deer
    .filter(hungry)
    .sort(function (a, b) {
      return a.since - b.since;
    })
    .forEach(function (d, i) {
      d.slot = Math.min(i, SLOTS.length - 1);
    });
}
function slotX(d) {
  return stone + SLOTS[d.slot].x;
}
/** A deer starts following the couple, if there is room around them; false if there is not, and
    it stays where it is until a place frees up. */
function engage(d) {
  if (deer.filter(hungry).length >= SLOTS.length) return false;
  d.state = 'hungry';
  d.patience = TYPES[d.type].patience;
  d.since = engagedTurn++;
  d.engagedOn = turns; // it loses no patience on the turn it starts following
  d.bubble = '';
  packSlots();
  sfx.notice();
  return true;
}
/** Speech bubble; `life` 0 (or none) keeps it up until replaced. */
function say(d, text, life) {
  d.bubble = text;
  d.bubbleT = life || 0;
}
function name(d) {
  return d.type.toUpperCase();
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
      slot: 0, // index into SLOTS while hungry
      since: 0,
      engagedOn: -1,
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
  flying = [];
  busy = 0;
  queued = null;
  bowT = 0;
  stepT = 0;
  hitT = 0;
  loseT = 0;
  lastHit = '';
  bagFlash = 0;
  emptyT = 0;
  engagedTurn = 0;
  lastDrawn = 0;
  ledger = { start: senbei, stall: 0, fed: 0, dropped: 0, moms: 0 };
  charges = [];
  seen = {};
  layout();
  elTitle.hidden = true;
  elOver.hidden = true;
  elPad.hidden = false;
  elCoach.hidden = false;
  showScore();
  updateButtons();
}

/** Which following deer is the bigger danger: the one that charges sooner, then the harder hitter,
    then the one that has followed longest. Charges, the FEED button and the coach all use this order. */
function byDanger(a, b) {
  return (
    turnsToCharge(a) - turnsToCharge(b) ||
    TYPES[b.type].dmg - TYPES[a.type].dmg ||
    a.since - b.since
  );
}
/** The following deer, most dangerous first. */
function followersByDanger() {
  return deer.filter(hungry).sort(byDanger);
}
/** The deer the FEED button feeds: the most dangerous one following you, else one standing by you. */
function feedTarget() {
  const f = followersByDanger();
  if (f.length) return f[0];
  return (
    deer.find(function (d) {
      return feedable(d);
    }) || null
  );
}

/* ---------- a turn ----------
   The player acts (step, bow, or feed one deer), then every deer acts in turn order:
   a rearing deer charges; a following deer gives up if you have left its patch, or loses a turn of patience;
   an idle deer notices you if you are close enough. */
function playerTurn(kind, target) {
  if (phase !== 'play' || loseT > 0) return;
  if (busy > 0) {
    queued = { kind: kind, target: target }; // one tap waits for the animation instead of being lost
    return;
  }
  initAudio();
  const followers = deer.filter(hungry);
  let fedNow = null,
    drawn = 0;
  const bowed = [];
  if (kind === 'feed') {
    const d = target || feedTarget();
    if (senbei <= 0) {
      pop('BAG IS EMPTY', 80, 110, '#ff7a6a', 1.2, 5);
      sfx.nope();
      return;
    }
    if (!d) {
      pop('NO DEER CLOSE ENOUGH', 80, 110, '#fff3dc', 1.2, 5);
      sfx.nope();
      return;
    }
    senbei--;
    ledger.fed++;
    bagFlash = 0.6;
    toss(d, false);
    feed(d, true);
    // the smell of a cracker: lying and idle deer close by get up and come over (if they'd follow that far)
    deer.forEach(function (q) {
      if (
        (q.state === 'idle' || q.state === 'rest') &&
        q.sulk <= 0 &&
        dist(q) <= Math.min(3, TYPES[q.type].leash) &&
        engage(q)
      ) {
        say(q, 'senbei?!', 1.2);
        drawn++;
      }
    });
    busy = BUSY_FEED;
    fedNow = d;
  } else if (kind === 'bow') {
    if (!followers.length) {
      pop('NO DEER TO BOW TO', 80, 110, '#fff3dc', 1, 5);
      sfx.nope();
      return; // costs no turn
    }
    bowT = 0.7;
    busy = BUSY_BOW;
    // every following deer with a bow left bows back and gets patience back; the rest won't have it
    followers.forEach(function (d) {
      if (d.bows > 0) {
        d.bows--;
        d.patience += BOW_PATIENCE;
        if (d.state === 'rear') d.state = 'hungry';
        d.bowT = 0.8;
        bowed.push(d);
      } else say(d, 'no more bows', 1.1);
    });
    if (bowed.length) {
      sfx.bow();
      pop(
        '+' + BOW_PATIENCE + ' TURNS' + (bowed.length > 1 ? ' x' + bowed.length : ''),
        COUPLE_X,
        92,
        '#ffb7a8',
        1.1,
        5,
      );
    } else sfx.nope();
  } else {
    stone++;
    stepT = 0.3;
    busy = BUSY_STEP;
    sfx.step();
    if (stone === STALL_STONE && !stallUsed) {
      stallUsed = true;
      senbei += STALL_SENBEI;
      ledger.stall += STALL_SENBEI;
      bagFlash = 0.8;
      sfx.stall();
      pop('SENBEI STALL: +' + STALL_SENBEI, 80, 84, '#ffd257', 1.8, 6, true);
    }
  }
  turns++;
  if (stone >= PATH) {
    win();
    return;
  }
  lastDrawn = drawn;
  deerTurn(fedNow, bowed);
  if (senbei === 0 && (kind === 'feed' || hitT > 0)) emptyT = 2.2;
  updateButtons();
}
/** A cracker flies from the bag to a deer's mouth, or (`spill`) out of the bag onto the ground by it. */
function toss(d, spill) {
  flying.push({ fromX: W - 12, fromY: 26, to: d, spill: spill, t: 0 });
}
/** A deer eats: by hand (the player fed it) or a cracker that spilled in a charge. Feeding a fawn feeds its mom too. */
function feed(d, byHand) {
  d.state = 'fed';
  d.eatT = byHand ? 1.4 : 2.2;
  d.hand = byHand;
  d.spill = !byHand;
  d.bubble = '';
  fedCount++;
  if (byHand) {
    sfx.feed();
    pop('ARIGATO', screenX(d.x), GROUND_Y - 44, '#8fd14f', 1.1, 5);
    for (let i = 0; i < 6; i++)
      crumbs.push({
        x: screenX(d.x),
        y: GROUND_Y - 20,
        vx: Math.random() * 30 - 15,
        vy: -Math.random() * 30,
        life: 0.7,
      });
  }
  if (d.type === 'fawn' && d.mom && d.mom.state !== 'fed') {
    const m = d.mom;
    m.state = 'fed';
    m.eatT = 0;
    say(m, 'my baby ate! thank you', 1.6);
    fedCount++;
    ledger.moms++;
  }
  packSlots();
}
function deerTurn(justFed, bowed) {
  const rearing = [];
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
        rearing.push(d);
        return;
      }
      if (d.engagedOn === turns || bowed.indexOf(d) >= 0) return; // just started following, or just bowed to
      d.patience--;
      if (d.patience <= 0) {
        d.state = 'rear';
        say(d, SWEAR);
        sfx.rear();
      } else if (d.patience === 1) {
        say(d, 'grrr...', 1.2);
        sfx.angry();
      }
      return;
    }
    if (d.state === 'idle' && dist(d) <= TYPES[d.type].notice) engage(d);
    else if (d.state === 'rest' && d.home === stone && engage(d)) say(d, 'senbei?', 1);
  });
  packSlots();
  // one charge a turn: the hardest hitter goes first, the others keep rearing and go on later turns
  if (rearing.length) {
    rearing.sort(byDanger);
    charge(rearing[0]);
  }
}
/* A charge: "attacku!", a heart or two gone, knocked back two stones, and a cracker spills out of the bag;
   the charger eats it off the ground and is done with you. With no crackers left it just stomps off for a while. */
function charge(d) {
  const dmg = TYPES[d.type].dmg;
  d.chargeT = 0.42;
  d.chargeFrom = SLOTS[d.slot].x > 0 ? 1 : -1;
  hitWho = d.chargeFrom > 0 ? 'him' : 'her';
  let dropped = false;
  if (senbei > 0) {
    senbei--;
    ledger.dropped++;
    bagFlash = 0.8;
    dropped = true;
    toss(d, true);
    feed(d, false);
  } else {
    d.state = 'sulk';
    d.sulk = SULK_TURNS;
  }
  say(d, 'attacku!', 1.8);
  pop(
    '-' + dmg + (dmg > 1 ? ' HEARTS' : ' HEART') + (dropped ? ' -1 SENBEI' : ''),
    80,
    84,
    '#ff7a6a',
    1.8,
    5,
    true,
  );
  hits++;
  charges.push({ type: d.type, dmg: dmg, stone: stone, dropped: dropped });
  lastHit = hitWho;
  hearts = Math.max(0, hearts - dmg);
  knockFrom = stone;
  stone = Math.max(0, stone - 2);
  hitT = HIT_TIME;
  busy = BUSY_HIT;
  sfx.hit();
  for (let i = 0; i < 10; i++)
    sparks.push({
      x: COUPLE_X + (hitWho === 'him' ? 6 : -6),
      y: GROUND_Y - 24,
      vx: Math.random() * 80 - 40,
      vy: -Math.random() * 60 - 10,
      life: 0.6,
      c: pick(['#fff3dc', '#ffd257', '#ff9a4a']),
    });
  if (hearts <= 0) loseT = 0.9;
}

/* ---------- the end: scoring and the game-over panel ---------- */

function win() {
  won = true;
  phase = 'over';
  overT = 2;
  elPad.hidden = true;
  elCoach.hidden = true;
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
  elCoach.hidden = true;
  sfx.over();
  finish(knockFrom * 150 + fedCount * 100, 'GOT TO STONE ' + knockFrom + ' OF ' + PATH);
}
function rank() {
  if (won) {
    if (hits === 0) return senbei > 0 ? 'DEER WHISPERER' : 'GRACIOUS GUEST';
    return 'BRUISED PILGRIM';
  }
  if (knockFrom >= PATH * 0.66) return 'SO CLOSE';
  return knockFrom >= PATH / 3 ? 'DEER CHOW' : 'TRAMPLED AT THE GATE';
}
/** Where the crackers went and who charged you: the "why" of the game. */
function story() {
  const bits = [
    'SENBEI: ' +
      ledger.start +
      ' IN THE BAG' +
      (ledger.stall ? ' +' + ledger.stall + ' FROM THE STALL' : '') +
      '<br>' +
      ledger.fed +
      ' HANDED OUT' +
      (ledger.moms
        ? ' (+' + ledger.moms + (ledger.moms > 1 ? ' MOMS' : ' MOM') + ' FED VIA A FAWN)'
        : '') +
      ' &middot; ' +
      ledger.dropped +
      ' DROPPED IN CHARGES &middot; ' +
      senbei +
      ' LEFT',
  ];
  if (charges.length) {
    const list = charges.map(function (c) {
      return (
        'A ' +
        c.type.toUpperCase() +
        ' NEAR STONE ' +
        c.stone +
        ' (-' +
        c.dmg +
        (c.dmg > 1 ? ' HEARTS' : ' HEART') +
        (c.dropped ? ', -1 SENBEI' : '') +
        ')'
      );
    });
    bits.push('CHARGED BY:<br>' + list.join('<br>'));
  } else bits.push('NEVER CHARGED');
  return bits.join('<br><br>');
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
  document.getElementById('story').innerHTML = story();
  document.getElementById('stats').innerHTML =
    'TURNS ' + turns + ' &middot; DEER FED ' + fedCount + ' &middot; BEST ' + bestSoFar;
  document.getElementById('bonus').innerHTML = bonus;
  document.getElementById('mode').textContent = levelLabel(level, base);
  showScore();
}

/* ---------- HUD: the stone counter, the three buttons and the coach line ---------- */

function showScore() {
  elScore.textContent =
    phase === 'play' ? 'STONE ' + stone + '/' + PATH : String(Math.floor(score)).padStart(6, '0');
}
function setButton(el, label, sub, on) {
  el.innerHTML = label + '<small>' + sub + '</small>';
  el.classList.toggle('off', !on);
  el.setAttribute('aria-disabled', on ? 'false' : 'true');
}
/** Each button says what it will do this turn, and what it costs. */
function updateButtons() {
  const on = phase === 'play';
  elStep.disabled = elBow.disabled = elFeed.disabled = !on;
  showScore();
  if (!on) return;
  const followers = followersByDanger(),
    next = followers[0],
    bowable = followers.filter(function (d) {
      return d.bows > 0;
    }),
    escapes = followers.filter(function (d) {
      return Math.abs(stone + 1 - d.home) > TYPES[d.type].leash;
    }),
    target = feedTarget();
  let bowSub;
  if (!followers.length) bowSub = 'no deer to bow to';
  else if (!bowable.length) bowSub = 'no bows left';
  else if (next && next.state === 'rear' && next.bows === 0) bowSub = "won't stop the " + next.type;
  else
    bowSub =
      '+' +
      BOW_PATIENCE +
      ' turns, ' +
      (bowable.length === followers.length ? 'all ' : bowable.length + ' of ') +
      followers.length +
      (followers.length > 1 ? ' deer' : ' deer');
  setButton(elBow, 'BOW', bowSub, bowable.length > 0);
  setButton(
    elFeed,
    'FEED',
    senbei <= 0
      ? 'bag empty'
      : target
        ? 'the ' + target.type + ', -1 senbei (have ' + senbei + ')'
        : 'no deer close',
    senbei > 0 && !!target,
  );
  setButton(
    elStep,
    'STEP',
    escapes.length
      ? 'lose ' +
          escapes.length +
          (escapes.length > 1 ? ' deer' : ' deer') +
          ', stone ' +
          (stone + 1)
      : stone + 1 >= PATH
        ? 'into the torii!'
        : 'to stone ' + (stone + 1),
    true,
  );
  coach();
}
function plural(n, word) {
  return n + ' ' + word + (n === 1 ? '' : 's');
}
/* The coach: one or two plain lines over the buttons saying what matters this turn and what each
   choice would do. It always talks about the deer with the arrow over it: the one that will hurt you
   first. Tips about how things work are shown the first time they come up. */
function coach() {
  const followers = followersByDanger(),
    next = followers[0];
  let line;
  if (stone === 0 && turns === 0)
    line =
      'Walk to the <b class="r">TORII</b>, ' +
      PATH +
      ' stones away. Deer on the path want your <b class="y">SENBEI</b>, and you have ' +
      senbei +
      '. Tap <b class="y">STEP</b>.';
  else if (next && next.state === 'rear') {
    const others = followers.filter(function (d) {
        return d !== next && d.state === 'rear';
      }),
      ways = [];
    if (senbei > 0) ways.push('<b class="y">FEED</b> it');
    if (next.bows > 0) ways.push('<b class="p">BOW</b>');
    if (Math.abs(stone + 1 - next.home) > TYPES[next.type].leash)
      ways.push('<b class="y">STEP</b> away (it gives up)');
    line =
      '<b class="r">THE ' +
      name(next) +
      ' WITH THE ARROW CHARGES NEXT TURN</b>: -' +
      plural(TYPES[next.type].dmg, 'heart') +
      (senbei > 0 ? ' and a senbei' : '') +
      '. ' +
      (ways.length ? 'Stop it: ' + ways.join(', or ') + '.' : 'Nothing can stop it now. Brace!') +
      (others.length
        ? ' Then the ' + others.map(name).join(' and the ') + ' (one charge a turn).'
        : '');
  } else if (lastDrawn > 0)
    line =
      'Your senbei drew <b class="r">' +
      plural(lastDrawn, 'more deer').replace('deers', 'deer') +
      '</b> over: deer close by smell it. Feed where few deer are around.';
  else if (next && !seen.follow) {
    seen.follow = true;
    line =
      'A deer wants senbei and follows you. Its tag counts the <b class="y">turns until it charges</b>; the <b class="p">pink</b> part is how many bows it will still accept.';
  } else if (next) {
    const n = turnsToCharge(next),
      away = stonesToLose(next);
    line =
      'The ' +
      name(next) +
      ' with the arrow charges in <b class="r">' +
      plural(n, 'turn') +
      '</b>. ' +
      (senbei > 0 ? '<b class="y">FEED</b> it, ' : '') +
      (next.bows > 0 ? '<b class="p">BOW</b> (+' + BOW_PATIENCE + ' turns), ' : '') +
      'or walk <b class="y">' +
      plural(away, 'stone') +
      '</b> and it gives up.';
  } else if (senbei === 0)
    line =
      'Bag empty. From here on: <b class="p">BOW</b> to buy time and keep walking to leave deer behind.';
  else if (!stallUsed && STALL_STONE - stone > 0 && STALL_STONE - stone <= 3)
    line =
      'The <b class="y">SENBEI STALL</b> is ' +
      plural(STALL_STONE - stone, 'stone') +
      ' ahead: reach it for +' +
      STALL_SENBEI +
      ' senbei. Deer hang around it.';
  else {
    const ahead = deer.filter(function (d) {
      return d.state !== 'fed' && d.home > stone && d.home <= stone + 3;
    });
    line = ahead.length
      ? plural(ahead.length, 'deer').replace('deers', 'deer') +
        ' just ahead (dots on the map up top). Bucks hit twice as hard; fawns are patient, and feeding one feeds its mom.'
      : 'No deer close. <b class="y">STEP</b> on: ' +
        plural(PATH - stone, 'stone') +
        ' to the torii.';
  }
  elCoach.innerHTML = '<span>' + line + '</span>';
}
/** Floating text at a screen position that drifts up and fades over `life` seconds. */
function pop(text, x, y, c, life, size, boxed) {
  popups.push({
    boxed: !!boxed,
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
    if (busy <= 0) {
      busy = 0;
      updateButtons();
      if (queued) {
        const q = queued;
        queued = null;
        playerTurn(q.kind, q.target);
      }
    }
  }
  if (loseT > 0) {
    loseT -= dt;
    if (loseT <= 0) lose();
  }
  bagFlash = Math.max(0, bagFlash - dt);
  emptyT = Math.max(0, emptyT - dt);
  for (let i = flying.length - 1; i >= 0; i--) {
    flying[i].t += dt / 0.45;
    if (flying[i].t >= 1) flying.splice(i, 1);
  }
  bowT = Math.max(0, bowT - dt);
  stepT = Math.max(0, stepT - dt);
  if (hitT > 0) hitT = Math.max(0, hitT - dt);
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
      tx = knockFrom + d.chargeFrom * 0.45;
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
  const tags = layoutTags();
  drawBubbles(tags);
  drawTags(tags);
  drawFlying();
  for (const q of popups) {
    ctx.globalAlpha = Math.min(1, (q.life / q.max) * 2);
    if (q.boxed) {
      // the ones that matter (a charge, the stall) on a dark plate so they read over the forest
      const w = q.txt.length * q.s + 8;
      px('#000', Math.round(q.x - w / 2) - 1, Math.round(q.y) - 4, w + 2, q.s + 8);
      px('#3a120e', Math.round(q.x - w / 2), Math.round(q.y) - 3, w, q.s + 6);
    }
    txt(q.txt, q.x, q.y, q.c, q.s, 'center');
  }
  ctx.globalAlpha = 1;
  if (emptyT > 0 && phase === 'play') {
    ctx.globalAlpha = Math.min(1, emptyT * 2);
    px('#000', 22, 70, 116, 22);
    px('#5a1a14', 23, 71, 114, 20);
    txt('BAG EMPTY!', 80, 74, '#ffd257', 6, 'center');
    txt('bow and walk on', 80, 83, '#fff3dc', 4, 'center');
    ctx.globalAlpha = 1;
  }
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
  const X = Math.round(x) + 6, // beside its stone, so the couple standing on it doesn't cover it
    Y = GROUND_Y - 36;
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
  if (hungry(d)) return GROUND_Y + (SLOTS[d.slot].depth > 0 ? 6 : -5);
  if (d.chargeT > 0) return GROUND_Y + (d.chargeFrom > 0 ? 6 : -5);
  return GROUND_Y + d.lane * 6;
}
/** The top of a deer's speech bubble's tail. */
function bubbleTop(d) {
  if (hungry(d) && d.chargeT <= 0) return deerY(d) - LOOKS[d.type].ask - 17; // over its tag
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
        me = who === hitWho;
      if (e < 0.25) f = me ? F.hit : F.stand;
      else if (e < 0.85) {
        f = me ? F.knock : F.run;
        dy = me ? -Math.sin(((e - 0.25) / 0.6) * Math.PI) * 14 : 0;
      } else if (e < 1.1) f = me ? F.tumble : F.stand;
      else f = me ? F.dazed : F.stand;
    } else if (stepT > 0 || (phase === 'over' && won))
      f = Math.floor(clock * 8) % 2 ? F.run : F.stand;
    else if (dazed) f = Math.floor(clock * 2) % 2 ? F.dizzy : F.dazed;
    else if (hurt && who === lastHit && Math.floor(clock / 2.5) % 3 === 0) f = F.dazed;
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
function drawBubbles(tags) {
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
  // lay them out first, then nudge any that would overlap upwards so every one reads
  const placed = tags.map(function (t) {
    return { x: t.x, y: t.y - 7, w: t.w, h: t.h + 7 }; // a tag and the arrow over it
  });
  function place(d, t) {
    const box = bubbleBox(t, screenX(d.x), bubbleTop(d));
    for (let pass = 0; pass < 6; pass++) {
      const hit = placed.find(function (o) {
        return (
          box.x < o.x + o.w + 2 &&
          o.x < box.x + box.w + 2 &&
          box.y < o.y + o.h + 3 &&
          o.y < box.y + box.h + 3
        );
      });
      if (!hit) break;
      box.y = hit.y - box.h - 4;
    }
    placed.push(box);
    drawBubble(
      t,
      screenX(d.x),
      box,
      t === SWEAR || t === 'attacku!' || t === '!!!' || t === 'grrr...',
    );
  }
  if (speaker) place(speaker, SWEAR);
  bubs.forEach(function (d) {
    if (d === speaker) return;
    let t = d.bubble;
    if (speaker && t === SWEAR) t = '!!!';
    place(d, t);
  });
}
/** Where a bubble with `text` goes: its lines and its box, centred over x with its tail ending at y. */
function bubbleBox(text, x, y) {
  const angry = text === SWEAR,
    size = 4,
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
  const w = wpx + 6,
    h = lines.length * (size + 2) + 4;
  return {
    lines: lines,
    w: w,
    h: h,
    x: clamp(Math.round(x - w / 2), 2, W - w - 2),
    y: Math.round(y - h - 4),
    tail: y,
  };
}
function drawBubble(text, x, box, angry) {
  const size = 4,
    bx = box.x,
    by = box.y,
    bw = box.w,
    bh = box.h;
  const fill = angry ? '#ffe2dc' : '#fffaf0',
    ink = angry ? '#b0201c' : '#2a1a10';
  px('#000', bx - 1, by - 1, bw + 2, bh + 2);
  px(fill, bx, by, bw, bh);
  // the tail (only when the bubble still sits over its deer)
  if (box.tail - (by + bh) < 8) {
    const tx = clamp(Math.round(x), bx + 3, bx + bw - 4);
    px('#000', tx - 2, by + bh, 5, 1);
    px(fill, tx - 1, by + bh, 3, 1);
    px('#000', tx - 1, by + bh + 1, 3, 1);
    px(fill, tx, by + bh, 1, 2);
    px('#000', tx, by + bh + 2, 1, 1);
  }
  // plain text, no shadow (so not txt())
  ctx.font = size + 'px "Press Start 2P",monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ink;
  box.lines.forEach(function (l, i) {
    ctx.fillText(l, bx + 3, by + 3 + i * (size + 2));
  });
}
/* Over every deer that is following you, a tag: a senbei and the turns until it charges (white, yellow
   at 2, red at 1, "!" when it charges next turn), then in pink a bowing figure and the bows it will still
   accept. Tags that would overlap stack upwards; none leaves the screen. */
function layoutTags() {
  const out = [];
  deer
    .filter(function (d) {
      return hungry(d) && d.chargeT <= 0;
    })
    .sort(function (a, b) {
      return a.x - b.x;
    })
    .forEach(function (d) {
      const w = d.bows > 0 ? 27 : 16,
        h = 9;
      const cx = Math.round(screenX(d.x));
      if (cx < -12 || cx > W + 12) return;
      const box = {
        d: d,
        w: w,
        h: h,
        x: clamp(cx - 8, 1, W - w - 1),
        y: deerY(d) - LOOKS[d.type].ask - 9,
      };
      for (let pass = 0; pass < 6; pass++) {
        const hit = out.find(function (o) {
          return (
            box.x < o.x + o.w + 1 &&
            o.x < box.x + box.w + 1 &&
            box.y < o.y + o.h + 1 &&
            o.y < box.y + box.h + 1
          );
        });
        if (!hit) break;
        box.y = hit.y - h - 2;
      }
      out.push(box);
    });
  return out;
}
function drawTags(tags) {
  const marked =
    phase === 'play' ? followersByDanger()[0] || (senbei > 0 ? feedTarget() : null) : null;
  tags.forEach(function (t) {
    const d = t.d,
      n = turnsToCharge(d),
      c = n <= 1 ? '#ff4a3a' : n === 2 ? '#ffd257' : '#fffaf0';
    px('#000', t.x - 1, t.y - 1, t.w + 2, t.h + 2);
    px(c, t.x, t.y, 15, t.h);
    drawCracker(t.x + 4, t.y + 4);
    ctx.font = '5px "Press Start 2P",monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#2a1a10';
    ctx.fillText(d.state === 'rear' ? '!' : String(Math.min(9, n)), t.x + 9, t.y + 2);
    if (d.bows > 0) {
      // pink: a little bowing figure and the bows left
      px('#ff9fbf', t.x + 15, t.y, 12, t.h);
      px('#2a1a10', t.x + 16, t.y + 2, 2, 2); // head
      px('#2a1a10', t.x + 18, t.y + 3, 2, 1); // back, bent over
      px('#2a1a10', t.x + 19, t.y + 4, 1, 4); // legs
      ctx.fillStyle = '#2a1a10';
      ctx.fillText(String(d.bows), t.x + 21, t.y + 2);
    }
    if (d === marked) drawArrow(t.x + 7, t.y - 2);
  });
  // the deer FEED would reach while none is following: just the arrow over it
  if (marked && !hungry(marked)) {
    const x = clamp(Math.round(screenX(marked.x)), 4, W - 4);
    drawArrow(x, deerY(marked) - LOOKS[marked.type].ask);
  }
}
/** The bouncing yellow arrow over the deer the coach is talking about (and FEED would feed), tip at (x, y). */
function drawArrow(x, y) {
  const bob = Math.floor(clock * 4) % 2;
  px('#000', x - 4, y - 6 - bob, 9, 4);
  px('#000', x - 2, y - 2 - bob, 5, 2);
  px('#ffd257', x - 3, y - 5 - bob, 7, 2);
  px('#ffd257', x - 2, y - 3 - bob, 5, 1);
  px('#ffd257', x - 1, y - 2 - bob, 3, 1);
  px('#ffd257', x, y - 1 - bob, 1, 1);
}
/** Crackers in the air: from the bag up top to a deer's mouth (fed), or arcing to the ground (dropped in a charge). */
function drawFlying() {
  flying.forEach(function (f) {
    const tx = screenX(f.to.x),
      ty = f.spill ? deerY(f.to) - 2 : deerY(f.to) - 24,
      t = f.t;
    const x = lerp(f.fromX, tx, t),
      y = lerp(f.fromY, ty, t) - Math.sin(t * Math.PI) * 18;
    drawCracker(Math.round(x), Math.round(y));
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
  // the bag: SENBEI and how many, then one cracker per senbei; it flashes when the count changes
  const flash = bagFlash > 0 && Math.floor(bagFlash * 10) % 2 === 0;
  txt('SENBEI', 46, y + 1, flash ? '#fff3dc' : '#ffd257', 4);
  txt(String(senbei), 72, y, senbei === 0 ? '#ff7a6a' : flash ? '#fff3dc' : '#ffd257', 6);
  for (let k = 0; k < senbei; k++) {
    const cx = W - 6 - k * 7;
    if (cx < 86) break;
    drawCracker(cx, y + 4);
  }
  drawPathMap(y + 16);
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
elFeed.addEventListener('click', function () {
  playerTurn('feed');
});
const toggleMute = muteButton(document.getElementById('mute'));
window.addEventListener('keydown', function (e) {
  const k = e.key;
  // a focused button handles its own Enter and Space (a level button starts that level)
  if ((k === 'Enter' || k === ' ') && e.target instanceof HTMLButtonElement) return;
  if (phase === 'play') {
    if (k === 'ArrowRight' || k === ' ') {
      e.preventDefault();
      playerTurn('step');
    } else if (k === 'ArrowDown' || k === 'b' || k === 'B') {
      e.preventDefault();
      playerTurn('bow');
    } else if (k === 'f' || k === 'F' || k === 'ArrowUp') {
      e.preventDefault();
      playerTurn('feed');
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
  score = 0;
  showScore();
  elOver.hidden = true;
  elPad.hidden = true;
  elCoach.hidden = true;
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
