// shikattacku: game code. Built into one inline script by tools/build-games.mjs.
import { DEER_IMG, PPL_IMG, BG_IMG } from './assets.js';

var W = 160,
  H = 240,
  SC = 4,
  MAXSCORE = 200000;
var PATH = 30,
  VEND = 15,
  HEARTS = 4,
  STALL = 3; // stones to the torii, the senbei stall's stone, hearts, crackers the stall sells
var GY = 176,
  PX = 50,
  SP = 30; // feet line, the couple's x, world px per stone
var cv = document.getElementById('game'),
  ctx = cv.getContext('2d');
ctx.setTransform(SC, 0, 0, SC, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world at 4x; sprites are stored at 4x
var elScore = document.getElementById('score'),
  elTitle = document.getElementById('title'),
  elOver = document.getElementById('over');
var elPad = document.getElementById('pad'),
  elStep = document.getElementById('step'),
  elBow = document.getElementById('bow');
var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
function px(c, x, y, w, h) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w || 1, h || 1);
}
function pick(a) {
  return a[Math.floor(Math.random() * a.length)];
}
function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function txt(s, x, y, c, size, align) {
  ctx.font = (size || 6) + 'px "Press Start 2P",monospace';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#000';
  ctx.fillText(s, x + 0.5, y + 0.5);
  ctx.fillStyle = c;
  ctx.fillText(s, x, y);
}

/* ---------- sprites ----------
   Built by tools/build_shikattacku.py from art/sheets/40-44, stored at 4x.
   deer atlas: 8 columns of 192x160 cells, all facing right, feet 4px above the cell bottom (see DF below).
   people atlas: 8 columns of 224x176 cells, him 0-7 then her 8-15 (see PF).  bg: the forest path, 1376x768. */
function img(src) {
  var i = new Image();
  i.src = src;
  return i;
}
function ok(i) {
  return i.complete && i.naturalWidth > 1;
}
var deerImg = img(DEER_IMG);
var pplImg = img(PPL_IMG);
var bgImg = img(BG_IMG);
var DCW = 192,
  DCH = 160,
  PCW = 224,
  PCH = 176;
var DF = {
  buck: {
    idle: 0,
    idle2: 1,
    bow: 2,
    walk: [3, 4],
    eat: [5, 6],
    rear: 7,
    charge: [8, 9],
    look: 1,
    rest: 0,
    hand: 31,
  },
  doe: {
    idle: 10,
    idle2: 10,
    look: 11,
    bow: 12,
    bow2: 13,
    walk: [14, 15, 16, 17],
    eat: [18, 19],
    rear: 20,
    charge: [21, 22],
    rest: 23,
    hand: 32,
  },
  fawn: {
    idle: 24,
    idle2: 25,
    look: 25,
    bow: 26,
    walk: [29, 24],
    eat: [27, 28],
    rear: 29,
    charge: [29, 24],
    rest: 30,
    hand: 33,
  },
};
var PF = {
  him: { stand: 0, run: 1, hit: 2, knock: 3, tumble: 4, dizzy: 5, dazed: 6, down: 7 },
  her: { stand: 8, run: 9, hit: 10, knock: 11, tumble: 12, dizzy: 13, dazed: 14, down: 15 },
};
function drawDeer(f, x, y, flip, alpha) {
  if (!ok(deerImg)) return;
  var sx = (f % 8) * DCW,
    sy = Math.floor(f / 8) * DCH;
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(deerImg, sx, sy, DCW, DCH, -30, -49, 60, 50);
  ctx.restore();
}
function drawPerson(f, x, y, flip, rot) {
  if (!ok(pplImg)) return;
  var sx = (f % 8) * PCW,
    sy = Math.floor(f / 8) * PCH;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(pplImg, sx, sy, PCW, PCH, -35, -54, 70, 55);
  ctx.restore();
}
function shadow(x, y, w) {
  ctx.fillStyle = 'rgba(10,16,6,.38)';
  ctx.beginPath();
  ctx.ellipse(Math.round(x), y + 0.5, w, w * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
}

/* ---------- deer ----------
   pat: turns of patience left (it falls by one each turn the deer is following you).  bows: how many bows it still accepts.
   leash: how many stones from its own patch it will follow you before giving up.  notice: how close you must come.
   Patience shows in the scene: bowing (polite) -> looking and stamping -> the swear bubble -> rearing -> the charge. */
var TYPES = {
  fawn: { pat: 6, bows: 3, leash: 2, notice: 1, dmg: 1 },
  doe: { pat: 4, bows: 2, leash: 3, notice: 2, dmg: 1 },
  buck: { pat: 3, bows: 1, leash: 4, notice: 2, dmg: 2 },
};
var SWEAR = 'fuckin shite give me my crackersu';
// difficulty levels: fewer crackers, more deer and more bucks, and a bigger multiplier on the final score
var LEVELS = [
    { n: 'FAWN', m: 1, senbei: 6, deer: 12, buck: 0.18 },
    { n: 'DOE', m: 1.5, senbei: 5, deer: 14, buck: 0.28 },
    { n: 'BUCK', m: 2, senbei: 4, deer: 16, buck: 0.4 },
  ],
  LV = LEVELS[0];

/* ---------- sound ---------- */
var ac = null,
  muted = false;
function initAudio() {
  if (ac) return;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) {
    ac = null;
  }
}
function beep(f, d, type, v, slide, delay) {
  if (!ac || muted) return;
  try {
    var t = ac.currentTime + (delay || 0),
      o = ac.createOscillator(),
      g = ac.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    g.gain.setValueAtTime(v || 0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + d + 0.03);
  } catch (e) {}
}
var sfx = {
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

/* ---------- state ---------- */
var state = 'title',
  T = 0,
  best = 0,
  score = 0;
var p = 0,
  cam = 0,
  senbei = 0,
  hearts = HEARTS,
  turns = 0,
  fedN = 0,
  hits = 0,
  stallUsed = false,
  won = false,
  overT = 0;
var deer = [],
  pops = [],
  parts = [],
  crumbs = [];
var busy = 0,
  bowT = 0,
  stepT = 0,
  hitT = 0,
  hitWho = 'him',
  knockFrom = 0,
  lastHit = '';
try {
  best = +localStorage.getItem('shikattacku.best') || 0;
} catch (e) {}
function hud() {
  var s = String(Math.floor(score));
  while (s.length < 6) s = '0' + s;
  elScore.textContent = s;
}
function pop(t, x, y, c, life, size) {
  pops.push({
    txt: t,
    x: x,
    y: y,
    c: c || '#fff3dc',
    life: life || 1,
    max: life || 1,
    s: size || 5,
  });
}

/* The path: groups of one to three deer spread along stones 3..PATH-2, two of them by the stall.
   A fawn usually stands next to its mother. Some does and fawns are lying down and only wake when you
   reach their stone, or when they smell a cracker being handed out. */
function layout() {
  deer = [];
  var total = LV.deer,
    spots = [],
    s = 3;
  function add(type, step, mom) {
    var t = TYPES[type],
      d = {
        type: type,
        home: step,
        x: step + (Math.random() * 0.5 - 0.25),
        lane: Math.random() < 0.5 ? -1 : 1,
        state: 'idle',
        pat: t.pat,
        bows: t.bows,
        mom: mom || null,
        slot: -1,
        sulk: 0,
        bubble: '',
        bubT: 0,
        chargeT: 0,
        eatT: 0,
        stamp: Math.random() * 2,
        face: -1,
        bowT: 0,
      };
    if (type !== 'buck' && Math.random() < 0.28) d.state = 'rest';
    deer.push(d);
    return d;
  }
  function typ() {
    var r = Math.random();
    return r < LV.buck ? 'buck' : r < LV.buck + (1 - LV.buck) * 0.55 ? 'doe' : 'fawn';
  }
  // the stall always draws a crowd: a doe and a buck (or a second doe on the easiest level)
  var groups = [];
  while (total > 2) {
    var g = Math.min(total - 2, Math.random() < 0.35 ? 1 : Math.random() < 0.7 ? 2 : 3);
    groups.push(g);
    total -= g;
  }
  var room = PATH - 5 - 3,
    gap = room / groups.length;
  for (var i = 0; i < groups.length; i++) {
    s = Math.round(3 + i * gap + Math.random() * Math.max(0, gap - groups[i]));
    if (Math.abs(s - VEND) <= 1) s = VEND + 2;
    spots.push([s, groups[i]]);
  }
  spots.forEach(function (sp) {
    var st = sp[0],
      n = sp[1];
    if (n >= 2 && Math.random() < 0.55) {
      var mom = add('doe', st);
      mom.state = 'idle';
      var kid = add('fawn', st + (Math.random() < 0.5 ? 0 : 1), mom);
      kid.lane = -mom.lane;
      kid.state = mom.state === 'rest' ? 'rest' : kid.state;
      n -= 2;
      st++;
    }
    while (n-- > 0) {
      add(typ(), st);
      st += Math.random() < 0.5 ? 0 : 1;
    }
  });
  add('doe', VEND - 1).state = 'idle';
  add(LV.buck > 0.2 ? 'buck' : 'doe', VEND + 1).state = 'idle';
  deer.forEach(function (d) {
    d.home = Math.min(PATH - 2, d.home);
    d.x = d.home + (d.x - Math.round(d.x));
  });
}

function startGame() {
  initAudio();
  if (ac && ac.state === 'suspended') {
    try {
      ac.resume();
    } catch (e) {}
  }
  state = 'play';
  won = false;
  p = 0;
  cam = 0;
  senbei = LV.senbei;
  hearts = HEARTS;
  turns = 0;
  fedN = 0;
  hits = 0;
  stallUsed = false;
  score = 0;
  pops = [];
  parts = [];
  crumbs = [];
  busy = 0;
  bowT = 0;
  stepT = 0;
  hitT = 0;
  lastHit = '';
  layout();
  elTitle.hidden = true;
  elOver.hidden = true;
  elPad.hidden = false;
  hud();
  buttons();
}

function dist(d) {
  return Math.abs(d.home - p);
}
function hungry(d) {
  return d.state === 'hungry' || d.state === 'rear';
}
function freeSlot() {
  var used = {};
  deer.forEach(function (d) {
    if (hungry(d)) used[d.slot] = 1;
  });
  for (var i = 0; i < 8; i++) if (!used[i]) return i;
  return 7;
}
// where a following deer stands around the couple, in stones: in front, behind, further in front, further behind...
var SLOTS = [1.15, -1.1, 1.75, -1.7, 2.3, -2.2, 2.8, -2.7];
function slotX(d) {
  return p + SLOTS[d.slot];
}
function engage(d) {
  d.state = 'hungry';
  d.pat = TYPES[d.type].pat;
  d.slot = freeSlot();
  d.bubble = '';
  sfx.notice();
}
function feedable(d) {
  return d.state !== 'fed' && d.state !== 'gone' && (hungry(d) || dist(d) <= 1);
}
function say(d, t, life) {
  d.bubble = t;
  d.bubT = life || 0;
}

/* ---------- a turn ----------
   The player acts (step, bow, or feed one deer), then every deer acts in turn order:
   a rearing deer charges; a following deer gives up if you have left its patch, or loses a turn of patience;
   an idle deer notices you if you are close enough. */
function act(kind, target) {
  if (state !== 'play' || busy > 0) return;
  initAudio();
  var bowed = [];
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
      if ((d.state === 'idle' || d.state === 'rest') && dist(d) <= 3 && d.sulk <= 0) {
        engage(d);
        say(d, 'senbei?!', 1.2);
      }
    });
    busy = 0.55;
  } else if (kind === 'bow') {
    bowT = 0.7;
    busy = 0.5;
    var any = false,
      refused = false;
    deer.forEach(function (d) {
      if (!hungry(d)) return;
      if (d.bows > 0) {
        d.bows--;
        d.pat = Math.min(TYPES[d.type].pat, d.pat + 2);
        if (d.state === 'rear') d.state = 'hungry';
        d.bowT = 0.8;
        bowed.push(d);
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
    p++;
    stepT = 0.3;
    busy = 0.32;
    sfx.step();
    if (p === VEND && !stallUsed) {
      stallUsed = true;
      senbei += STALL;
      sfx.stall();
      pop('+' + STALL + ' SENBEI', PX, 120, '#ffd257', 1.4, 6);
    }
  }
  turns++;
  if (p >= PATH) {
    win();
    return;
  }
  deerTurn(kind === 'feed' ? target : null);
  buttons();
}
function feed(d, byHand) {
  d.state = 'fed';
  d.eatT = byHand ? 1.4 : 1.6;
  d.hand = byHand;
  d.bubble = '';
  fedN++;
  sfx.feed();
  pop('ARIGATO', screenX(d.x), GY - 44, '#8fd14f', 1.1, 5);
  if (byHand)
    for (var i = 0; i < 6; i++)
      crumbs.push({
        x: screenX(d.x),
        y: GY - 20,
        vx: Math.random() * 30 - 15,
        vy: -Math.random() * 30,
        life: 0.7,
      });
  if (d.type === 'fawn' && d.mom && d.mom.state !== 'fed') {
    var m = d.mom;
    m.state = 'fed';
    m.eatT = 0;
    m.bubble = '';
    say(m, 'my baby ate! thank you', 1.6);
    fedN++;
  }
}
function deerTurn(justFed) {
  var chargers = [];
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
        d.sulk = 3;
        say(d, 'hmph', 1);
        sfx.giveup();
        return;
      }
      if (d.state === 'rear') {
        chargers.push(d);
        return;
      }
      d.pat--;
      if (d.pat <= 0) {
        d.state = 'rear';
        say(d, SWEAR);
        sfx.rear();
      } else if (d.pat === 1) {
        say(d, SWEAR);
        sfx.angry();
      }
      return;
    }
    if (d.state === 'idle' && dist(d) <= TYPES[d.type].notice) engage(d);
    else if (d.state === 'rest' && d.home === p) {
      engage(d);
      say(d, 'senbei?', 1);
    }
  });
  if (chargers.length) charge(chargers);
}
/* A charge: "attacku!", a heart or two gone, knocked back two stones, and a cracker spills out of the bag;
   the charger eats it off the ground and is done with you. With no crackers left it just stomps off for a while. */
function charge(list) {
  var dmg = 0;
  list.forEach(function (d) {
    dmg += TYPES[d.type].dmg;
    d.chargeT = 0.42;
    say(d, 'attacku!', 1.8);
    hitWho = SLOTS[d.slot] > 0 ? 'him' : 'her';
    if (senbei > 0) {
      senbei--;
      d.state = 'fed';
      d.eatT = 2.2;
      d.hand = false;
      d.spill = true;
      pop('-1 SENBEI', PX, GY - 60, '#ff7a6a', 1.4, 5);
    } else {
      d.state = 'sulk';
      d.sulk = 3;
    }
  });
  hits += list.length;
  lastHit = hitWho;
  hearts = Math.max(0, hearts - dmg);
  knockFrom = p;
  p = Math.max(0, p - 2);
  hitT = 1.4;
  busy = 1.45;
  sfx.hit();
  for (var i = 0; i < 10; i++)
    parts.push({
      x: PX + (hitWho === 'him' ? 6 : -6),
      y: GY - 24,
      vx: Math.random() * 80 - 40,
      vy: -Math.random() * 60 - 10,
      life: 0.6,
      c: pick(['#fff3dc', '#ffd257', '#ff9a4a']),
    });
  if (hearts <= 0) {
    setTimeout(lose, 900);
  }
}

function win() {
  won = true;
  state = 'over';
  overT = 2;
  elPad.hidden = true;
  sfx.win();
  var left = senbei * 1500,
    hp = hearts * 1500,
    pace = Math.max(0, 60 - turns) * 80,
    clean = hits === 0 ? 3000 : 0;
  var base = 5000 + left + hp + pace + clean + fedN * 200;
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
      fedN * 200,
  );
}
function lose() {
  if (state !== 'play') return;
  won = false;
  state = 'over';
  overT = 1.6;
  elPad.hidden = true;
  sfx.over();
  finish(p * 150 + fedN * 100, 'STONES ' + p + '/' + PATH);
}
function finish(base, bonus) {
  score = Math.min(MAXSCORE, Math.round(base * LV.m));
  try {
    window.parent.postMessage({ type: 'arcade:score', score: score }, location.origin);
  } catch (e) {} // report to the arcade shell
  if (score > best) {
    best = score;
    try {
      localStorage.setItem('shikattacku.best', String(best));
    } catch (e) {}
  }
  document.getElementById('verdict').innerHTML = won ? 'MADE IT TO<br>THE SHRINE!' : "ATTACKU'D";
  document.getElementById('final').textContent = String(score);
  document.getElementById('rank').textContent = won
    ? hits === 0 && senbei > 0
      ? 'DEER WHISPERER'
      : hits === 0
        ? 'GRACIOUS GUEST'
        : 'BRUISED PILGRIM'
    : p >= PATH * 0.66
      ? 'SO CLOSE'
      : p >= PATH / 3
        ? 'DEER CHOW'
        : 'TRAMPLED AT THE GATE';
  document.getElementById('stats').innerHTML =
    'TURNS ' + turns + ' &middot; FED ' + fedN + ' &middot; CHARGED ' + hits + '<br>BEST ' + best;
  document.getElementById('bonus').innerHTML = bonus;
  document.getElementById('mode').textContent =
    LV.n + ' x' + LV.m + (LV.m > 1 ? ' (' + base + ' x ' + LV.m + ')' : '');
  hud();
}
function buttons() {
  var on = state === 'play';
  elStep.disabled = !on;
  elBow.disabled = !on;
}

/* ---------- update ---------- */
function screenX(sx) {
  return PX + (sx - cam) * SP;
}
function update(dt) {
  T += dt;
  var i;
  for (i = pops.length - 1; i >= 0; i--) {
    pops[i].life -= dt;
    pops[i].y -= 8 * dt;
    if (pops[i].life <= 0) pops.splice(i, 1);
  }
  for (i = parts.length - 1; i >= 0; i--) {
    var q = parts[i];
    q.life -= dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.vy += 160 * dt;
    if (q.life <= 0) parts.splice(i, 1);
  }
  for (i = crumbs.length - 1; i >= 0; i--) {
    var c = crumbs[i];
    c.life -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 120 * dt;
    if (c.life <= 0) crumbs.splice(i, 1);
  }
  if (busy > 0) {
    busy -= dt;
    if (busy <= 0) buttons();
  }
  bowT = Math.max(0, bowT - dt);
  stepT = Math.max(0, stepT - dt);
  if (hitT > 0) hitT = Math.max(0, hitT - dt);
  // the camera follows the couple; during a hit it waits for the impact, then flies back with them
  var target = p;
  if (hitT > 1.15) target = knockFrom;
  var rate = hitT > 0 ? 5 : 9;
  cam += (target - cam) * Math.min(1, dt * rate);
  if (Math.abs(target - cam) < 0.002) cam = target;
  deer.forEach(function (d) {
    if (d.bubT > 0) {
      d.bubT -= dt;
      if (d.bubT <= 0) {
        d.bubT = 0;
        d.bubble = hungry(d) && d.pat <= 1 ? SWEAR : '';
      }
    }
    d.bowT = Math.max(0, d.bowT - dt);
    d.eatT = Math.max(0, d.eatT - dt);
    d.stamp += dt;
    var tx = d.home + (d.lane > 0 ? 0.12 : -0.12),
      sp = 3;
    if (hungry(d)) tx = slotX(d);
    if (d.chargeT > 0) {
      d.chargeT -= dt;
      tx = knockFrom + (SLOTS[d.slot] > 0 ? 0.45 : -0.45);
      sp = 16;
    } else if (d.state === 'fed' && d.eatT > 0) tx = d.x;
    if (d.state === 'fed' && d.hand && d.eatT > 0) tx = p + (d.x > p ? 0.7 : -0.7);
    d.moving = Math.abs(tx - d.x) > 0.06;
    d.x += (tx - d.x) * Math.min(1, dt * sp);
    var lookAt =
      hungry(d) || d.chargeT > 0 || (d.state === 'idle' && Math.abs(d.home - p) <= 3) ? cam : null;
    if (d.moving) d.face = tx > d.x ? 1 : -1;
    else if (lookAt !== null) d.face = lookAt > d.x ? 1 : -1;
  });
  if (state === 'over') {
    overT -= dt;
    if (overT <= 0 && elOver.hidden) elOver.hidden = false;
  }
}

/* ---------- draw ---------- */
function drawBg() {
  // the torii sits at about (480,300) in the scenery; walking the path zooms in on it
  var t = clamp(cam / PATH, 0, 1);
  t = t * t * (3 - 2 * t);
  if (!ok(bgImg)) {
    px('#24361a', 0, 0, W, H);
    return;
  }
  var sh = lerp(768, 360, t),
    sw = (sh * W) / H,
    cx = lerp(470, 482, t),
    cy = lerp(384, 318, t);
  var x0 = clamp(cx - sw / 2, 0, 1376 - sw),
    y0 = clamp(cy - sh / 2, 0, 768 - sh);
  ctx.drawImage(bgImg, x0, y0, sw, sh, 0, 0, W, H);
  // a soft band of path for the stones and figures
  ctx.fillStyle = 'rgba(30,20,10,.18)';
  ctx.fillRect(0, GY - 14, W, 26);
}
function drawStones() {
  for (var s = Math.floor(cam) - 3; s <= Math.ceil(cam) + 6; s++) {
    if (s < 0 || s > PATH) continue;
    var x = screenX(s);
    if (x < -12 || x > W + 12) continue;
    var last = s === PATH;
    ctx.fillStyle = last ? '#b8302a' : 'rgba(150,150,140,.85)';
    ctx.beginPath();
    ctx.ellipse(Math.round(x), GY + 4, 8, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = last ? '#e05a48' : 'rgba(200,200,190,.9)';
    ctx.fillRect(Math.round(x) - 5, GY + 2, 9, 1);
    if (s === VEND) drawStall(x);
    if (last) drawGate(x);
  }
}
function drawStall(x) {
  var X = Math.round(x) - 14,
    Y = GY - 34;
  px('#000', X - 1, Y + 10, 30, 19);
  px('#7a4a28', X, Y + 11, 28, 17);
  px('#9a6234', X, Y + 11, 28, 3); // counter
  for (var i = 0; i < 7; i++) px(i % 2 ? '#fff3dc' : '#c8322f', X - 2 + i * 4.6, Y, 5, 7); // awning
  px('#000', X - 2, Y + 7, 32, 1);
  px('#5a3418', X + 1, Y + 7, 2, 4);
  px('#5a3418', X + 25, Y + 7, 2, 4);
  for (var k = 0; k < 4; k++) {
    px('#000', X + 3 + k * 6, Y + 14, 5, 4);
    px(stallUsed ? '#7a5a3a' : '#e0a85a', X + 4 + k * 6, Y + 15, 3, 2);
  } // senbei stacks
  txt('SENBEI', X + 14, Y + 22, '#ffd257', 3, 'center');
}
function drawGate(x) {
  var X = Math.round(x);
  px('#000', X - 17, GY - 47, 34, 5);
  px('#c8322f', X - 16, GY - 46, 32, 3);
  px('#000', X - 14, GY - 40, 28, 3);
  px('#c8322f', X - 13, GY - 39, 26, 1);
  px('#000', X - 12, GY - 43, 4, 46);
  px('#c8322f', X - 11, GY - 43, 2, 45);
  px('#000', X + 8, GY - 43, 4, 46);
  px('#c8322f', X + 9, GY - 43, 2, 45);
}
function deerFrame(d) {
  var F = DF[d.type],
    w = Math.floor(T * 6);
  if (d.chargeT > 0) return F.charge[w % 2];
  if (d.state === 'fed') {
    if (d.eatT > 0) return d.hand ? F.hand : F.eat[Math.floor(T * 3) % 2];
    return d.type === 'buck' ? F.idle : F.rest;
  }
  if (d.state === 'rear') return F.rear;
  if (d.moving) return F.walk[Math.floor(T * 8) % F.walk.length];
  if (d.state === 'rest') return F.rest;
  if (d.bowT > 0) return F.bow;
  if (d.state === 'hungry') {
    var calm = d.pat / TYPES[d.type].pat;
    if (calm > 0.55) return F.bow2 && Math.floor(T * 1.5) % 2 ? F.bow2 : F.bow; // bowing politely for a cracker
    return F.look; // staring at you, stamping
  }
  return Math.floor(T / 3 + d.home) % 2 ? F.idle2 : F.idle;
}
function deerY(d) {
  if (hungry(d) || d.chargeT > 0) return GY + (SLOTS[d.slot] > 0 ? 6 : -5);
  return GY + d.lane * 6;
}
function stampHop(d) {
  if (d.state !== 'hungry' || d.moving || d.chargeT > 0) return 0;
  var calm = d.pat / TYPES[d.type].pat;
  if (calm > 0.55) return 0;
  var rate = d.pat <= 1 ? 7 : 4;
  return Math.floor(d.stamp * rate) % 3 === 0 ? -1.5 : 0;
}
function couple() {
  // two figures, her a little behind him; their posture is their health
  var list = [];
  var dazed = hearts <= 1,
    hurt = hearts <= HEARTS - 2;
  ['her', 'him'].forEach(function (who) {
    var F = PF[who],
      f = F.stand,
      rot = 0,
      dy = 0,
      x = PX + (who === 'him' ? 7 : -8);
    if (state === 'over' && !won && hearts <= 0) f = F.down;
    else if (hitT > 0) {
      var e = 1.4 - hitT,
        me = who === hitWho;
      if (e < 0.25) f = me ? F.hit : F.stand;
      else if (e < 0.85) {
        f = me ? F.knock : F.run;
        dy = me ? -Math.sin(((e - 0.25) / 0.6) * Math.PI) * 14 : 0;
      } else if (e < 1.1) f = me ? F.tumble : F.stand;
      else f = me ? F.dazed : F.stand;
      if (!me && e >= 0.25 && e < 0.85) f = F.run;
    } else if (stepT > 0 || (state === 'over' && won)) f = Math.floor(T * 8) % 2 ? F.run : F.stand;
    else if (dazed) f = Math.floor(T * 2) % 2 ? F.dizzy : F.dazed;
    else if (hurt && who === lastHit && Math.floor(T / 2.5) % 3 === 0) f = F.dazed;
    if (bowT > 0 && hitT <= 0) {
      rot =
        Math.sin((Math.min(1, (0.7 - bowT) / 0.2) * Math.PI) / 2) *
        0.38 *
        (bowT < 0.2 ? bowT / 0.2 : 1);
    }
    var wx = x;
    if (state === 'over' && won) wx = x + Math.min(80, (2 - overT) * 40);
    list.push({
      y: GY + (who === 'him' ? 1 : -1),
      draw: function () {
        shadow(wx, GY + (who === 'him' ? 1 : -1), 9);
        drawPerson(f, wx, GY + (who === 'him' ? 1 : -1) + dy, false, rot);
      },
    });
  });
  return list;
}
function bubble(text, x, y, angry) {
  var size = 4,
    maxc = angry ? 12 : 14,
    words = text.split(' '),
    lines = [],
    cur = '';
  words.forEach(function (w) {
    if ((cur + ' ' + w).trim().length > maxc) {
      lines.push(cur.trim());
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  });
  if (cur) lines.push(cur);
  var wpx = 0;
  lines.forEach(function (l) {
    wpx = Math.max(wpx, l.length * size);
  });
  var bw = wpx + 6,
    bh = lines.length * (size + 2) + 4,
    bx = clamp(Math.round(x - bw / 2), 2, W - bw - 2),
    by = Math.round(y - bh - 4);
  var fill = angry ? '#ffe2dc' : '#fffaf0',
    ink = angry ? '#b0201c' : '#2a1a10';
  px('#000', bx - 1, by - 1, bw + 2, bh + 2);
  px(fill, bx, by, bw, bh);
  var tx = clamp(Math.round(x), bx + 3, bx + bw - 4);
  px('#000', tx - 2, by + bh, 5, 1);
  px(fill, tx - 1, by + bh, 3, 1);
  px('#000', tx - 1, by + bh + 1, 3, 1);
  px(fill, tx, by + bh, 1, 2);
  px('#000', tx, by + bh + 2, 1, 1);
  ctx.font = size + 'px "Press Start 2P",monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ink;
  lines.forEach(function (l, i) {
    ctx.fillText(l, bx + 3, by + 3 + i * (size + 2));
  });
}
function cracker(x, y) {
  px('#000', x - 2, y - 2, 5, 5);
  px('#d99a52', x - 1, y - 1, 3, 3);
  px('#8a5a2a', x, y, 1, 1);
}
function draw() {
  ctx.save();
  if (hitT > 1.1 && !reduceMotion)
    ctx.translate(Math.round(Math.random() * 2 - 1), Math.round(Math.random() * 2 - 1));
  drawBg();
  if (state === 'title') {
    ctx.restore();
    return;
  }
  drawStones();
  var list = couple();
  deer.forEach(function (d) {
    var x = screenX(d.x);
    if (x < -30 || x > W + 30) return;
    var y = deerY(d),
      f = deerFrame(d),
      hop = stampHop(d),
      rear = d.state === 'rear';
    list.push({
      y: y,
      draw: function () {
        shadow(x, y, d.type === 'fawn' ? 9 : 13);
        var rx = rear ? x + Math.sin(T * 30) * 0.6 : x;
        drawDeer(f, rx, y + hop, d.face < 0);
        if (d.spill && d.eatT > 0) cracker(Math.round(x + (d.face < 0 ? -12 : 12)), y - 1);
      },
    });
  });
  list.sort(function (a, b) {
    return a.y - b.y;
  });
  list.forEach(function (e) {
    e.draw();
  });
  for (var i = 0; i < crumbs.length; i++)
    px('#d99a52', Math.round(crumbs[i].x), Math.round(crumbs[i].y), 1, 1);
  for (i = 0; i < parts.length; i++) {
    ctx.globalAlpha = Math.min(1, parts[i].life * 2);
    px(parts[i].c, Math.round(parts[i].x), Math.round(parts[i].y), 2, 2);
  }
  ctx.globalAlpha = 1;
  // bubbles on top of everything: the swearing ones last so they read
  var bubs = deer.filter(function (d) {
    var x = screenX(d.x);
    return d.bubble && x > -20 && x < W + 20;
  });
  bubs.sort(function (a, b) {
    return (a.bubble === SWEAR ? 1 : 0) - (b.bubble === SWEAR ? 1 : 0);
  });
  // several deer swearing at once would bury the scene in text: they take turns saying it in full,
  // and the rest show a short red "!!" until it's their turn
  var swear = bubs.filter(function (d) {
      return d.bubble === SWEAR;
    }),
    speaker = null;
  if (swear.length > 1) {
    var apart = swear.length === 2 && Math.abs(screenX(swear[0].x) - screenX(swear[1].x)) > 64;
    if (!apart) speaker = swear[Math.floor(T / 1.8) % swear.length];
  }
  bubs.forEach(function (d) {
    var x = screenX(d.x),
      top = deerY(d) - (d.type === 'buck' ? 42 : d.type === 'doe' ? 35 : 30);
    if (d.state === 'rear') top -= 6;
    var t = d.bubble;
    if (speaker && t === SWEAR && d !== speaker) t = d.state === 'rear' ? '!!!' : 'grr';
    bubble(t, x, top, t === SWEAR || t === 'attacku!' || t === '!!!' || t === 'grr');
  });
  if (speaker) {
    var sx = screenX(speaker.x),
      st =
        deerY(speaker) -
        (speaker.type === 'buck' ? 42 : speaker.type === 'doe' ? 35 : 30) -
        (speaker.state === 'rear' ? 6 : 0);
    bubble(SWEAR, sx, st, true);
  }
  // a polite deer's ask: a little senbei over its head, no words
  deer.forEach(function (d) {
    if (d.state !== 'hungry' || d.bubble) return;
    var x = screenX(d.x);
    if (x < -10 || x > W + 10) return;
    var top = deerY(d) - (d.type === 'buck' ? 39 : d.type === 'doe' ? 33 : 28);
    px('#000', Math.round(x) - 5, top - 9, 11, 9);
    px('#fffaf0', Math.round(x) - 4, top - 8, 9, 7);
    px('#000', Math.round(x), top, 1, 2);
    cracker(Math.round(x), top - 5);
  });
  for (i = 0; i < pops.length; i++) {
    var q = pops[i];
    ctx.globalAlpha = Math.min(1, (q.life / q.max) * 2);
    txt(q.txt, q.x, q.y, q.c, q.s, 'center');
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawTop();
}
/* Up top: hearts and crackers in the bag, then the whole path at a glance (every deer on it, the stall, the torii),
   so you can plan the next few stones. */
function drawTop() {
  var y = 22;
  px('rgba(0,0,0,.55)', 0, y - 2, W, 26);
  for (var k = 0; k < HEARTS; k++) {
    var hx = 4 + k * 9,
      full = k < hearts;
    px('#000', hx, y + 1, 7, 5);
    px('#000', hx + 1, y + 6, 5, 1);
    px('#000', hx + 2, y + 7, 3, 1);
    px(full ? '#e8384a' : '#4a2a2a', hx + 1, y + 1, 2, 2);
    px(full ? '#e8384a' : '#4a2a2a', hx + 4, y + 1, 2, 2);
    px(full ? '#e8384a' : '#4a2a2a', hx + 1, y + 3, 5, 2);
    px(full ? '#e8384a' : '#4a2a2a', hx + 2, y + 5, 3, 1);
  }
  for (k = 0; k < senbei; k++) {
    var cx = W - 6 - k * 7;
    if (cx < 46) break;
    cracker(cx, y + 4);
  }
  if (senbei === 0) txt('NO SENBEI', W - 4, y + 2, '#ff7a6a', 4, 'right');
  // the path map
  var x0 = 8,
    x1 = 150,
    my = y + 16;
  function mx(s) {
    return Math.round(x0 + ((x1 - x0) * s) / PATH);
  }
  px('#5a4a30', x0, my, x1 - x0, 1);
  px('#000', mx(VEND) - 2, my - 3, 5, 4);
  px('#c8322f', mx(VEND) - 1, my - 2, 3, 2);
  px('#c8322f', x1 - 2, my - 5, 6, 1);
  px('#c8322f', x1 - 1, my - 4, 1, 5);
  px('#c8322f', x1 + 2, my - 4, 1, 5);
  deer.forEach(function (d) {
    var c =
      d.state === 'fed'
        ? '#5f8f3a'
        : hungry(d)
          ? d.state === 'rear' || d.pat <= 1
            ? '#ff4a3a'
            : '#ffd257'
          : d.type === 'buck'
            ? '#c07a3a'
            : d.type === 'doe'
              ? '#d9a066'
              : '#f0c896';
    var X = mx(d.home),
      Y = my - 1 - (d.lane > 0 ? 0 : 2);
    if (d.type === 'fawn') px(c, X, Y + 1, 1, 1);
    else px(c, X, Y, 2, 2);
    if (d.type === 'buck' && d.state !== 'fed') {
      px(c, X - 1, Y - 2, 1, 2);
      px(c, X + 2, Y - 2, 1, 2);
    }
    if (d.state === 'rest') px('#9fd8ff', X + 1, Y - 2, 1, 1);
  });
  var pxm = mx(cam);
  px('#000', pxm - 2, my - 2, 5, 5);
  px('#fff3dc', pxm - 1, my - 1, 3, 3);
  // what you can do right now
  if (state === 'play' && busy <= 0) {
    var near = deer.some(function (d) {
      return feedable(d) && screenX(d.x) > -10 && screenX(d.x) < W + 10;
    });
    if (near && senbei > 0) txt('TAP A DEER TO FEED IT', W / 2, GY + 12, '#fff3dc', 4, 'center');
  }
}

/* ---------- input ---------- */
function deerAt(wx, wy) {
  var best = null,
    bd = 1e9;
  deer.forEach(function (d) {
    if (!feedable(d)) return;
    var x = screenX(d.x),
      y = deerY(d),
      h = d.type === 'buck' ? 40 : d.type === 'doe' ? 33 : 28;
    if (wx < x - 18 || wx > x + 18 || wy < y - h - 4 || wy > y + 6) return;
    var dd = Math.abs(wx - x) + Math.abs(wy - (y - h / 2)) * 0.5;
    if (dd < bd) {
      bd = dd;
      best = d;
    }
  });
  return best;
}
cv.addEventListener('pointerdown', function (e) {
  if (state !== 'play') return;
  var r = cv.getBoundingClientRect(),
    wx = ((e.clientX - r.left) / r.width) * W,
    wy = ((e.clientY - r.top) / r.height) * H;
  var d = deerAt(wx, wy);
  if (d) {
    act('feed', d);
    return;
  }
  // a deer further off: say why nothing happened
  var far = deer.some(function (q) {
    var x = screenX(q.x),
      y = deerY(q);
    return q.state !== 'fed' && Math.abs(wx - x) < 15 && wy > y - 32 && wy < y + 6;
  });
  if (far && busy <= 0) pop('TOO FAR AWAY', wx, wy - 10, '#fff3dc', 0.9, 4);
});
elStep.addEventListener('click', function () {
  act('step');
});
elBow.addEventListener('click', function () {
  act('bow');
});

/* ---------- loop ---------- */
var last = 0;
function frame(ts) {
  var dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
window.addEventListener('keydown', function (e) {
  var k = e.key;
  if (state === 'play') {
    if (k === 'ArrowRight' || k === ' ') {
      e.preventDefault();
      act('step');
    } else if (k === 'ArrowDown' || k === 'b' || k === 'B') {
      e.preventDefault();
      act('bow');
    }
  } else if (k === 'Enter' || k === ' ') {
    if (state === 'title' || (state === 'over' && overT <= 0)) {
      e.preventDefault();
      startGame();
    }
  }
  if (k === 'm' || k === 'M') toggleMute();
});
var elMute = document.getElementById('mute');
function toggleMute() {
  muted = !muted;
  elMute.textContent = muted ? 'OFF' : 'SND';
}
elMute.addEventListener('click', function (e) {
  e.stopPropagation();
  toggleMute();
  elMute.blur();
});
elMute.addEventListener('pointerdown', function (e) {
  e.stopPropagation();
});
Array.prototype.forEach.call(document.querySelectorAll('.lvl'), function (b) {
  b.addEventListener('click', function () {
    LV = LEVELS[+b.getAttribute('data-level')] || LEVELS[0];
    startGame();
  });
});
document.getElementById('levels').addEventListener('click', function () {
  state = 'title';
  elOver.hidden = true;
  elPad.hidden = true;
  elTitle.hidden = false;
});
document.getElementById('again').addEventListener('click', startGame);
hud();
requestAnimationFrame(frame);
