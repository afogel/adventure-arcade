// uniqlost: game code. Built into one inline script by tools/build-games.mjs.
//
// A maze chase through a Uniqlo store in the New Year sale: he clears the price tags off each floor while the
// crowd hunts him, then runs for the exit; on the street he also has to find Arielle. Here: the state, the
// rules (stage setup, movement, the crowd's minds, pickups, the frame update), the screens between stages,
// then drawing and input. The numbers and names the rules use are in config.js, the pixel icons in icons.ts,
// and the generated images and store maps in assets.js (tools/build_uniqlost.py).
import { beep, initAudio, muteButton } from '../engine/audio';
import { clamp, img, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { bestScore, levelLabel, onLevelPick, reportScore } from '../engine/arcade';
import {
  MAN_IMG,
  HER_IMG,
  CROWD_IMG,
  BG0_IMG,
  BG1_IMG,
  BG2_IMG,
  BG3_IMG,
  BG4_IMG,
  BG5_IMG,
  MAPS,
} from './assets.js';
import { drawIcon } from './icons';
import {
  TILE,
  COLS,
  ROWS,
  WORLD_W,
  WORLD_H,
  TILE_COUNT,
  STAGE_MAPS,
  LAST_STAGE,
  STAGE_SUBTITLES,
  MAX_SCORE,
  MAX_HEARTS,
  PAR_TIME,
  STARS,
  STAR_TIME,
  STAR_POINTS,
  LEVELS,
  HERO_SPEED,
  KINDS,
  GREETER,
  BARGAIN_HUNTER,
  CART_GUY,
  LOST_TOURIST,
  PHASES,
  BONUS_AT,
  BONUS_POINTS,
  ITEM_NAMES,
  BAG_KINDS,
  BAGS_PER_STAGE,
  BAG_PAY,
  RUSH_AT,
  RUSH_SIZE,
  FLASH_FIRST,
  FLASH_EVERY,
  FLASH_LEN,
} from './config.js';

/* ---------- the page ---------- */
var gameCanvas = document.getElementById('game'),
  ctx = gameCanvas.getContext('2d');
var hudCanvas = document.getElementById('hud'),
  hudCtx = hudCanvas.getContext('2d');
var view = document.getElementById('view'),
  pad = document.getElementById('pad');
var elTitle = document.getElementById('title'),
  elCard = document.getElementById('card'),
  elOver = document.getElementById('over');
var reduceMotion = prefersReducedMotion();
var FONT = '"Press Start 2P",monospace';
/* sprites (built by tools/build_uniqlost.py from art/sheets/): man and her 60x92 frames at 2x: front, step, right,
   left, back, cheer;  crowd 68x80 at the map's own scale: greeter, bargain hunter, cart guy, lost tourist */
var manImg = img(MAN_IMG),
  herImg = img(HER_IMG),
  crowdImg = img(CROWD_IMG);
var FRAME_W = 60, // a frame of him or her
  FRAME_H = 92,
  FRAME_FRONT = 0,
  FRAME_STEP = 1,
  FRAME_RIGHT = 2,
  FRAME_LEFT = 3,
  FRAME_BACK = 4,
  FRAME_CHEER = 5,
  CROWD_W = 68, // a frame of a shopper
  CROWD_H = 80;
// the store maps' floors, one per map in MAPS order
var BGS = [BG0_IMG, BG1_IMG, BG2_IMG, BG3_IMG, BG4_IMG, BG5_IMG].map(img);
/* Whether image i is ready to draw (until then the game draws stand-ins). */
function loaded(i) {
  return i.complete && i.naturalWidth > 1;
}

function pickOne(a) {
  return a[Math.floor(Math.random() * a.length)];
}
function randomBetween(a, b) {
  return a + Math.random() * (b - a);
}

/* ---------- state ----------
   Positions are in tiles: (3,5) is the centre of column 3, row 5. Timers named ...T count down in seconds
   unless noted. */
// the run
var gameState = 'title', // title, card (stage intro), play, caught, clear (stage won), over
  level = LEVELS[0],
  stage = 0,
  score = 0,
  hearts = MAX_HEARTS,
  runTime = 0, // counts up
  bagsOpened = [], // what every lucky bag held, for the end tally
  bonusFinds = [], // bonus items picked up
  stars = [], // one per stage cleared
  stageTally = ''; // the last stage's points, for the next card and the end screen
var bestStore = bestScore('uniqlost.best'),
  best = bestStore.read();

// the stage: its map and what is left on the floor
var map = null,
  grid = null,
  stageTime = 0, // counts up
  tags = null, // 1 where a price tag still lies, by tile index
  tagCount = 0,
  tagTotal = 0,
  tagsTaken = 0, // tags picked up
  headphoneSpots = [], // the headphones
  bonusItem = null, // a bonus sale item while it lasts
  her = null, // Arielle, on the street
  usedBooths = {}, // fitting-room booths he has used, by tile index
  warpEnds = [], // both ends of every warp, for drawing
  warpByTile = {}, // warps by the tile you step into them from
  scatterCorners = []; // each shopper's scatter corner

// the New Year sale
var bags = [],
  bagsHeld = 0, // bags he carries, unpaid
  bagsPaid = 0, // this stage, for its star
  rushT = 0, // to the sale rush
  rushDone = false,
  rushShoppers = [], // the rush's shoppers
  flash = null, // the flash sale on, if any
  nextFlashT = 0,
  sneakersT = 0, // faster (a lucky bag's sneakers)
  sweaterT = 0, // slower (a lucky bag's XL sweater)
  clogCooldownT = 0, // between "SUMIMASEN!"s
  hitThisStage = false; // caught this stage: no star for stages 1 and 4

// the people
var hero = null,
  crowd = [],
  hideTime = 0, // counts up while he hides in a booth
  heroHidden = false,
  phaseIndex = 0, // into PHASES
  phaseT = 0,
  headphonesT = 0, // headphones on
  bumpChain = 0, // shoppers bumped on one pair of headphones
  caughtT = 0, // the caught scene
  caughtBy = null,
  invulnT = 0, // safe (blinking) after being caught
  sayCooldownT = 0, // between "say"s
  clearT = 0, // the stage-clear scene
  exitFlashT = 0; // the green flash when the exit opens

// effects and view
var popups = [], // floating text
  particles = [],
  clock = 0, // the clock for animation, counts up
  camX = 0, // the view's top left in world pixels
  camY = 0,
  scale = 1, // CSS pixels per world pixel
  viewW = 1, // the view in CSS pixels
  viewH = 1,
  dpr = 1;

/* ---------- sound effects ---------- */
var tagSoundCooldownT = 0, // tags picked up in a run tick at most this often
  tagHigh = 0, // and alternate between a high and a low tick
  sirenCooldownT = 0;
/** Every sound in the game, by event. Counted down in update(). */
var sfx = {
  tag: function () {
    if (tagSoundCooldownT > 0) return;
    tagSoundCooldownT = 0.09;
    tagHigh ^= 1;
    beep(tagHigh ? 520 : 400, 0.06, 'triangle', 0.05, tagHigh ? 160 : -120);
  },
  item: function () {
    [880, 1175, 1568].forEach(function (f, i) {
      beep(f, 0.09, 'square', 0.05, 0, i * 0.07);
    });
  },
  power: function () {
    [392, 523, 659, 784, 1047].forEach(function (f, i) {
      beep(f, 0.08, 'triangle', 0.06, 0, i * 0.05);
    });
  },
  bump: function (n) {
    beep(660 + n * 160, 0.1, 'square', 0.05, 500);
    beep(1500 + n * 200, 0.12, 'triangle', 0.04, -600, 0.08);
  },
  caught: function () {
    beep(440, 0.15, 'square', 0.06, -200);
    beep(330, 0.25, 'square', 0.06, -150, 0.15);
    beep(220, 0.35, 'triangle', 0.06, -100, 0.38);
  },
  open: function () {
    beep(1568, 0.06, 'square', 0.05);
    beep(2093, 0.18, 'triangle', 0.06, 0, 0.07);
    beep(2637, 0.25, 'sine', 0.04, 0, 0.16);
  },
  clear: function () {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) {
      beep(f, 0.12, 'square', 0.05, 0, i * 0.09);
    });
  },
  nope: function () {
    beep(180, 0.12, 'square', 0.05, -40);
  },
  hide: function () {
    beep(300, 0.08, 'triangle', 0.05, 200);
  },
  warp: function () {
    beep(300, 0.18, 'sine', 0.05, 900);
  },
  bonus: function () {
    beep(1047, 0.08, 'triangle', 0.05);
    beep(1319, 0.1, 'triangle', 0.05, 0, 0.08);
  },
  her: function () {
    [784, 988, 1175, 1568].forEach(function (f, i) {
      beep(f, 0.1, 'triangle', 0.06, 0, i * 0.08);
    });
  },
  // the crowd's hum, quicker and higher while they're scared off
  siren: function (scared) {
    if (sirenCooldownT > 0) return;
    sirenCooldownT = scared ? 0.22 : 0.42;
    if (scared) {
      beep(240, 0.18, 'triangle', 0.018, 120);
    } else {
      beep(330, 0.36, 'sine', 0.012, 110);
    }
  },
};

/* ---------- the floor: what is where, and who can walk there ----------
   Grid legend (tools/uniqlost_maps.json): '#' blocked, '.' floor, 'S' start, 'E' exit, 'C' till (plain floor
   to walk on), 'H' fitting-room booth (only he fits), 'A' where Arielle may wait (street). A map's warps are
   pairs of tiles joined by an escalator or a passage through the edge of the floor: each end names the way you
   walk to go in ('U', 'L', 'D', 'R'), and you come out of the other end. Tiles are indexed y * COLS + x. */
function tileAt(x, y) {
  return x < 0 || y < 0 || x >= COLS || y >= ROWS ? '#' : grid[y][x];
}
function heroCanEnter(x, y) {
  var c = tileAt(x, y);
  return c !== '#' && !usedBooths[y * COLS + x];
}
function crowdCanEnter(x, y) {
  var c = tileAt(x, y);
  return c !== '#' && c !== 'H';
}
// up, left, down, right: the order of a walker's `face`
var DIRS = [
    [0, -1],
    [-1, 0],
    [0, 1],
    [1, 0],
  ],
  DIR_BY_LETTER = { U: [0, -1], L: [-1, 0], D: [0, 1], R: [1, 0] };
/* Steps from every tile to (tx, ty) over the crowd's walkable floor, warps included (-1: no way there), by
   tile index. Breadth-first; kept for the rest of the frame, as the floor and the warps don't change. */
var distanceCache = {};
function distancesTo(tx, ty) {
  var key = tx + ',' + ty;
  if (distanceCache[key]) return distanceCache[key];
  var steps = new Int16Array(TILE_COUNT).fill(-1),
    queue = new Int16Array(TILE_COUNT * 2), // x, y pairs
    head = 0,
    tail = 0;
  steps[ty * COLS + tx] = 0;
  queue[tail++] = tx;
  queue[tail++] = ty;
  while (head < tail) {
    var x = queue[head++],
      y = queue[head++],
      here = steps[y * COLS + x],
      k,
      nx,
      ny,
      i;
    for (k = 0; k < 5; k++) {
      // the four neighbours, then the warp out of this tile, if any
      if (k < 4) {
        nx = x + DIRS[k][0];
        ny = y + DIRS[k][1];
      } else {
        var w = warpByTile[y * COLS + x];
        if (!w) break;
        nx = w.to[0];
        ny = w.to[1];
      }
      if (!crowdCanEnter(nx, ny)) continue;
      i = ny * COLS + nx;
      if (steps[i] >= 0) continue;
      steps[i] = here + 1;
      queue[tail++] = nx;
      queue[tail++] = ny;
    }
  }
  return (distanceCache[key] = steps);
}
/* Every tile of one kind ('E', 'C', ...) as [x, y], kept for the stage. */
var tilesOfCache = {};
function tilesOf(ch) {
  if (tilesOfCache[ch]) return tilesOfCache[ch];
  var out = (tilesOfCache[ch] = []);
  for (var y = 0; y < ROWS; y++)
    for (var x = 0; x < COLS; x++) if (grid[y][x] === ch) out.push([x, y]);
  return out;
}
/* Tiles split into groups that touch, for one label per exit or row of tills. */
function touchingGroups(tiles) {
  var out = [],
    seen = {};
  tiles.forEach(function (t) {
    var k = t[0] + ',' + t[1];
    if (seen[k]) return;
    var group = [],
      queue = [t];
    seen[k] = 1;
    while (queue.length) {
      var u = queue.pop();
      group.push(u);
      tiles.forEach(function (v) {
        var kv = v[0] + ',' + v[1];
        if (!seen[kv] && Math.abs(v[0] - u[0]) + Math.abs(v[1] - u[1]) === 1) {
          seen[kv] = 1;
          queue.push(v);
        }
      });
    }
    out.push(group);
  });
  return out;
}
/* his goal: clear the tags (and, outside, find Arielle), then reach the exit */
function exitOpen() {
  return tagCount === 0 && (!her || her.found);
}
/* Where to point him: the exit once it's open; until then Arielle, the tills while he has bags to pay for,
   and the last few stragglers of tags. */
function goalTiles() {
  if (exitOpen()) return tilesOf('E');
  var out = [];
  if (her && !her.found) out.push([her.x, her.y]);
  if (bagsHeld > 0)
    touchingGroups(tilesOf('C')).forEach(function (group) {
      out.push(group[0]);
    });
  if (tagCount > 0 && tagCount <= 12)
    for (var i = 0; i < TILE_COUNT; i++) if (tags[i]) out.push([i % COLS, Math.floor(i / COLS)]);
  return out;
}

/* ---------- a stage ---------- */
function startStage() {
  map = MAPS[pickOne(STAGE_MAPS[stage])];
  grid = map.grid;
  distanceCache = {};
  usedBooths = {};
  tilesOfCache = {};
  var start = tilesOf('S')[0];
  hero = {
    x: start[0],
    y: start[1],
    dx: 0,
    dy: 0,
    want: null, // the way the player last asked for, taken at the next chance
    face: 2, // up, left, down, right (see DIRS)
    moving: false,
    step: 0, // walking time, for the walk cycle
    startX: start[0],
    startY: start[1],
    trail: [], // where he has been, [x, y, face]: she follows it
    lastTile: start[1] * COLS + start[0],
    booth: -1, // the booth he hides in
  };
  warpEnds = [];
  warpByTile = {};
  (map.warps || []).forEach(function (w) {
    var a = { x: w[0][0], y: w[0][1], dir: DIR_BY_LETTER[w[0][2]], label: w[2] },
      b = { x: w[1][0], y: w[1][1], dir: DIR_BY_LETTER[w[1][2]], label: w[2] };
    warpEnds.push(a, b);
    warpByTile[a.y * COLS + a.x] = { dir: a.dir, to: [b.x, b.y], out: b.dir };
    warpByTile[b.y * COLS + b.x] = { dir: b.dir, to: [a.x, a.y], out: a.dir };
  });
  // each shopper's corner for scatter: the open tile nearest each corner of the floor
  scatterCorners = [
    [COLS - 1, 0],
    [0, 0],
    [COLS - 1, ROWS - 1],
    [0, ROWS - 1],
  ].map(function (c) {
    var nearest = null,
      nearestD = 1e9;
    for (var y = 0; y < ROWS; y++)
      for (var x = 0; x < COLS; x++)
        if (crowdCanEnter(x, y)) {
          var d = Math.hypot(x - c[0], y - c[1]);
          if (d < nearestD) {
            nearestD = d;
            nearest = [x, y];
          }
        }
    return nearest;
  });
  // a price tag on every open tile but the start: clearing them all opens the exit
  tags = new Uint8Array(TILE_COUNT);
  tagCount = 0;
  for (var y = 0; y < ROWS; y++)
    for (var x = 0; x < COLS; x++) {
      var c = grid[y][x];
      if ((c === '.' || c === 'C') && !(x === start[0] && y === start[1])) {
        tags[y * COLS + x] = 1;
        tagCount++;
      }
    }
  // pickups, Arielle and lucky bags take the place of a tag
  headphoneSpots = map.power.map(function (p) {
    untag(p[0], p[1]);
    return { x: p[0], y: p[1], got: false };
  });
  her = null;
  bonusItem = null;
  tagsTaken = 0;
  if (stage === LAST_STAGE) {
    var a = pickOne(tilesOf('A'));
    her = { x: a[0], y: a[1], found: false, face: 2, step: 0 };
    untag(a[0], a[1]);
  }
  bags = [];
  bagsHeld = 0;
  bagsPaid = 0;
  rushShoppers = [];
  flash = null;
  nextFlashT = FLASH_FIRST;
  sneakersT = 0;
  sweaterT = 0;
  hitThisStage = false;
  rushDone = stage === LAST_STAGE;
  rushT = RUSH_AT[LEVELS.indexOf(level)];
  // lucky bags: three per store floor, by the shelves, away from the start and from each other
  if (stage < LAST_STAGE) {
    var pool = map.shelves.filter(function (sh) {
        return (
          Math.abs(sh.at[0] - start[0]) + Math.abs(sh.at[1] - start[1]) > 6 &&
          crowdCanEnter(sh.at[0], sh.at[1])
        );
      }),
      guard = 0;
    while (bags.length < BAGS_PER_STAGE && pool.length && guard++ < 200) {
      var far = pool.filter(function (sh) {
        return !bags.some(function (b) {
          return Math.abs(b.x - sh.at[0]) + Math.abs(b.y - sh.at[1]) < 10;
        });
      });
      var sh = pickOne(far.length ? far : pool);
      pool.splice(pool.indexOf(sh), 1);
      // state: shelf, held (by him), gone (to the bargain hunter)
      bags.push({ x: sh.at[0], y: sh.at[1], state: 'shelf', content: drawLuckyBagContent() });
    }
    bags.forEach(function (b) {
      untag(b.x, b.y);
    });
  }
  tagTotal = tagCount;
  // the crowd starts at its posts and joins in a few seconds apart
  crowd = [];
  var n = level.crowd[stage],
    joinAfter = [1, 3, 5, 7];
  for (var k = 0; k < n; k++) {
    var post = map.staff[k];
    crowd.push({
      kind: k, // index into KINDS
      x: post[0],
      y: post[1],
      postX: post[0],
      postY: post[1],
      dx: 0,
      dy: 0,
      mode: 'wait', // wait (at the post), scatter, chase, scared (headphones), sulk (bumped: back to the post)
      wait: joinAfter[k],
      face: 1, // the way the sprite looks: -1 left, 1 right
      step: 0,
      charge: 0, // the lost tourist: seconds left charging at him
    });
  }
  phaseIndex = 0;
  phaseT = PHASES[0][1];
  headphonesT = 0;
  bumpChain = 0;
  caughtT = 0;
  invulnT = 0;
  hideTime = 0;
  heroHidden = false;
  popups = [];
  particles = [];
  stageTime = 0;
  exitFlashT = 0;
  snapCam();
  showCard();
}
/* Takes a tag off tile (x, y), if there is one there, without scoring it. */
function untag(x, y) {
  var i = y * COLS + x;
  if (tags[i]) {
    tags[i] = 0;
    tagCount--;
  }
}
/* What's in a lucky bag: one of BAG_KINDS by its odds. */
function drawLuckyBagContent() {
  var tot = 0,
    i;
  for (i = 0; i < BAG_KINDS.length; i++) tot += BAG_KINDS[i].w;
  var r = Math.random() * tot;
  for (i = 0; i < BAG_KINDS.length; i++) {
    r -= BAG_KINDS[i].w;
    if (r <= 0) return BAG_KINDS[i];
  }
  return BAG_KINDS[0];
}
/* After he's caught: everyone back to the start of the stage, the tags as they are. */
function resetPositions() {
  hero.x = hero.startX;
  hero.y = hero.startY;
  hero.dx = hero.dy = 0;
  hero.want = null;
  hero.trail = [];
  hero.lastTile = hero.startY * COLS + hero.startX;
  heroHidden = false;
  hideTime = 0;
  var joinAfter = [1, 2.5, 4, 5.5];
  crowd.forEach(function (c, k) {
    c.x = c.postX;
    c.y = c.postY;
    c.dx = c.dy = 0;
    c.mode = 'wait';
    c.wait = joinAfter[k];
    c.charge = 0;
  });
  if (her && her.found) {
    her.x = hero.x;
    her.y = hero.y;
  }
  headphonesT = 0;
  invulnT = 1.5;
  phaseIndex = 0;
  phaseT = PHASES[0][1];
}
/* ---------- movement on the grid ----------
   Everything walks from tile centre to tile centre and turns at centres. He may reverse at any time, and a turn
   asked for just before or after a centre is taken there (the corner is cut a little, so turns feel quick). */

/* Moves walker m (anything with x, y, dx, dy) `distance` tiles along its way. At each tile centre it reaches,
   decide(m, x, y) picks the way on (dx, dy); zero means it stops there. */
function advance(m, distance, decide) {
  var left = distance,
    guard = 0;
  while (left > 1e-6 && guard++ < 8) {
    var cx = Math.round(m.x),
      cy = Math.round(m.y);
    if (Math.abs(m.x - cx) < 1e-6 && Math.abs(m.y - cy) < 1e-6) {
      m.x = cx;
      m.y = cy;
      decide(m, cx, cy);
      if (!m.dx && !m.dy) return;
    }
    // the next tile centre along the way
    var tx = m.dx > 0 ? Math.floor(m.x + 1e-6) + 1 : m.dx < 0 ? Math.ceil(m.x - 1e-6) - 1 : m.x;
    var ty = m.dy > 0 ? Math.floor(m.y + 1e-6) + 1 : m.dy < 0 ? Math.ceil(m.y - 1e-6) - 1 : m.y;
    var toCentre = Math.abs(tx - m.x) + Math.abs(ty - m.y),
      step = Math.min(toCentre, left);
    m.x += m.dx * step;
    m.y += m.dy * step;
    left -= step;
    if (step >= toCentre - 1e-6) {
      m.x = tx;
      m.y = ty;
    }
  }
}
/* Stepping into an escalator or an edge passage from tile (cx, cy) going `dir`: out of the other end, walking
   on if the way is open. False if there's no warp that way. */
function warpFrom(m, cx, cy, dir) {
  var w = warpByTile[cy * COLS + cx];
  if (!w || !dir || dir[0] !== w.dir[0] || dir[1] !== w.dir[1]) return false;
  m.x = w.to[0];
  m.y = w.to[1];
  var ox = -w.out[0],
    oy = -w.out[1],
    can = m === hero ? heroCanEnter : crowdCanEnter;
  if (can(m.x + ox, m.y + oy)) {
    m.dx = ox;
    m.dy = oy;
  } else {
    m.dx = 0;
    m.dy = 0;
  }
  return true;
}
/* His choice at a tile centre: arriving there first (pickups, the exit), then a warp, the way the player asked
   for if it's open, or on the way he was going until a wall stops him. */
function heroDecide(m, cx, cy) {
  var ti = cy * COLS + cx;
  if (ti !== m.lastTile) {
    m.lastTile = ti;
    arriveAt(cx, cy);
    if (gameState !== 'play') return;
  }
  if (m.route && steerAlongRoute(m, cx, cy)) {
    // there: he stops
    m.dx = 0;
    m.dy = 0;
    return;
  }
  var w = m.want;
  if (warpFrom(m, cx, cy, w && !heroCanEnter(cx + w[0], cy + w[1]) ? w : [m.dx, m.dy])) {
    sfx.warp();
    sparkle(cx, cy, 8, ['#c8a8ff', '#fff6e6']);
    m.lastTile = m.y * COLS + m.x;
    arriveAt(m.x, m.y);
    snapCam();
    return;
  }
  if (w && heroCanEnter(cx + w[0], cy + w[1])) {
    m.dx = w[0];
    m.dy = w[1];
  } else if (!heroCanEnter(cx + m.dx, cy + m.dy)) {
    m.dx = 0;
    m.dy = 0;
  }
}
/* Tap to walk: at each tile centre, the next step of the route he was given becomes the way he wants to go.
   A step to a tile that isn't next door is a warp: he walks into it. At the end of the route he stops. */
function steerAlongRoute(m, cx, cy) {
  var r = m.route;
  while (r.length && r[0][0] === cx && r[0][1] === cy) r.shift();
  if (!r.length) {
    m.route = null;
    m.target = null;
    m.want = null;
    return true;
  }
  var nx = r[0][0],
    ny = r[0][1];
  if (Math.abs(nx - cx) + Math.abs(ny - cy) === 1) m.want = [nx - cx, ny - cy];
  else {
    var w = warpByTile[cy * COLS + cx];
    m.want = w ? w.dir : null;
    if (!w) m.route = null;
  }
  return false;
}
/* The hero's shortest walk from (sx,sy) to every tile, warps included: [steps, previous tile] per tile. */
function heroRoutesFrom(sx, sy) {
  var dist = new Int16Array(TILE_COUNT).fill(-1),
    prev = new Int32Array(TILE_COUNT).fill(-1),
    queue = [sx, sy],
    head = 0;
  dist[sy * COLS + sx] = 0;
  while (head < queue.length) {
    var x = queue[head++],
      y = queue[head++],
      i = y * COLS + x;
    var next = DIRS.map(function (d) {
      return [x + d[0], y + d[1]];
    });
    var w = warpByTile[i];
    if (w) next.push(w.to);
    for (var step of next) {
      var nx = step[0],
        ny = step[1];
      if (!heroCanEnter(nx, ny)) continue;
      var j = ny * COLS + nx;
      if (dist[j] >= 0) continue;
      dist[j] = dist[i] + 1;
      prev[j] = i;
      queue.push(nx, ny);
    }
  }
  return { dist: dist, prev: prev };
}
function routeTo(routes, ti) {
  var out = [];
  for (var i = ti; i >= 0 && routes.dist[i] > 0; i = routes.prev[i])
    out.unshift([i % COLS, Math.floor(i / COLS)]);
  return out;
}
/* A tap on tile (tx,ty): send him there, or to the reachable tile nearest it. If he's between two tiles, the
   route starts from whichever end is quicker, turning him round if that's the one behind him. */
function walkTo(tx, ty) {
  var h = hero,
    cx = Math.round(h.x),
    cy = Math.round(h.y),
    starts = [[cx, cy, Math.abs(h.x - cx) + Math.abs(h.y - cy)]];
  if (h.dx || h.dy) {
    var ax = h.dx > 0 ? Math.floor(h.x + 1e-6) : h.dx < 0 ? Math.ceil(h.x - 1e-6) : cx,
      ay = h.dy > 0 ? Math.floor(h.y + 1e-6) : h.dy < 0 ? Math.ceil(h.y - 1e-6) : cy;
    starts = [
      [ax, ay, Math.abs(h.x - ax) + Math.abs(h.y - ay)],
      [ax + h.dx, ay + h.dy, Math.abs(h.x - ax - h.dx) + Math.abs(h.y - ay - h.dy)],
    ];
  }
  var best = null;
  starts.forEach(function (st) {
    if (!heroCanEnter(st[0], st[1])) return;
    var routes = heroRoutesFrom(st[0], st[1]),
      goal = -1,
      goalScore = 1e9;
    for (var i = 0; i < TILE_COUNT; i++) {
      if (routes.dist[i] < 0) continue;
      // nearest reachable tile to the tap, then the shortest walk
      var score = Math.hypot((i % COLS) - tx, Math.floor(i / COLS) - ty) * 1000 + routes.dist[i];
      if (score < goalScore) {
        goalScore = score;
        goal = i;
      }
    }
    if (goal < 0) return;
    var cost = st[2] + routes.dist[goal];
    if (!best || cost < best.cost)
      best = { cost: cost, start: st, route: routeTo(routes, goal), goal: goal };
  });
  if (!best) return;
  var s0 = best.start;
  // head for the route's first tile: turn round if it's behind him
  var bx = s0[0] - h.x,
    by = s0[1] - h.y;
  if (Math.abs(bx) + Math.abs(by) > 1e-6) {
    h.dx = Math.sign(bx);
    h.dy = Math.sign(by);
  }
  h.route = [[s0[0], s0[1]]].concat(best.route);
  h.target = [best.goal % COLS, Math.floor(best.goal / COLS)];
  h.want = null;
  if (h.dx === 0 && h.dy === 0 && steerAlongRoute(h, cx, cy)) h.want = null;
}
/* The way a move faces: 0 up, 1 left, 2 down, 3 right (as DIRS). */
function faceOf(dx, dy) {
  return dy < 0 ? 0 : dx < 0 ? 1 : dy > 0 ? 2 : 3;
}

/* ---------- the crowd ----------
   Like the maze-chase classic: each shopper heads for its own target tile, chosen by its character, and at each
   tile centre takes the way on that brings it closest (never turning back unless boxed in). */

/* Shopper c's target tile, or null to wander. */
function crowdTarget(c) {
  var hx = Math.round(hero.x),
    hy = Math.round(hero.y);
  if (c.mode === 'sulk') return [c.postX, c.postY];
  if (c.mode === 'scatter') return scatterCorners[c.kind];
  if (heroHidden) return scatterCorners[c.kind];
  switch (c.kind) {
    case GREETER:
      return [hx, hy]; // right behind him
    case BARGAIN_HUNTER: {
      // the bargain hunter only wants the lucky bags: she races him for the one nearest him. With none left
      // on the shelves, she comes after him like everyone else.
      var spots = bags
        .filter(function (b) {
          return b.state === 'shelf';
        })
        .map(function (b) {
          return [b.x, b.y];
        });
      if (!spots.length) return [hx, hy];
      var fromHim = distancesTo(hx, hy),
        target = spots[0],
        nearestD = 1e9;
      spots.forEach(function (spot) {
        var d = fromHim[spot[1] * COLS + spot[0]];
        if (d < 0) d = 999;
        if (d < nearestD) {
          nearestD = d;
          target = spot;
        }
      });
      return target;
    }
    case CART_GUY: {
      // four tiles ahead of him, to cut him off
      var f = DIRS[hero.face],
        ax = hx,
        ay = hy;
      for (var i = 0; i < 4; i++) {
        if (crowdCanEnter(ax + f[0], ay + f[1])) {
          ax += f[0];
          ay += f[1];
        } else break;
      }
      return [ax, ay];
    }
    default:
      return c.charge > 0 ? [hx, hy] : null; // LOST_TOURIST: wanders until he spots him
  }
}
/* Whether shopper c can see him: same row or column, close, nothing in between. */
function sees(c) {
  var cx = Math.round(c.x),
    cy = Math.round(c.y),
    hx = Math.round(hero.x),
    hy = Math.round(hero.y);
  if (heroHidden || (cx !== hx && cy !== hy)) return false;
  var d = Math.abs(cx - hx) + Math.abs(cy - hy);
  if (d > 12) return false;
  var sx = Math.sign(hx - cx),
    sy = Math.sign(hy - cy);
  for (var i = 1; i < d; i++) if (!crowdCanEnter(cx + sx * i, cy + sy * i)) return false;
  return true;
}
/* Shopper c's choice of way at tile centre (cx, cy). */
function crowdDecide(c, cx, cy) {
  if (c.mode === 'sulk' && cx === c.postX && cy === c.postY) {
    c.mode = 'wait';
    c.wait = 1.5;
    c.dx = c.dy = 0;
    return;
  }
  // options: the open ways on (no turning back unless boxed in), plus a warp if it's standing at one
  var opts = [],
    back = null,
    w = warpByTile[cy * COLS + cx];
  for (var k = 0; k < 4; k++) {
    var d = DIRS[k],
      to = null;
    if (crowdCanEnter(cx + d[0], cy + d[1])) to = [cx + d[0], cy + d[1]];
    else if (w && d[0] === w.dir[0] && d[1] === w.dir[1]) to = w.to;
    if (!to) continue;
    if (d[0] === -c.dx && d[1] === -c.dy && (c.dx || c.dy)) {
      back = { d: d, to: to };
      continue;
    }
    opts.push({ d: d, to: to });
  }
  if (!opts.length) {
    if (back) opts = [back];
    else {
      c.dx = c.dy = 0;
      return;
    }
  }
  var choice = null;
  if (c.mode === 'scared') {
    // keep away from him, give or take
    var fromHim = distancesTo(Math.round(hero.x), Math.round(hero.y)),
      farthest = -1;
    opts.forEach(function (o) {
      var d = fromHim[o.to[1] * COLS + o.to[0]] + Math.random() * 3;
      if (d > farthest) {
        farthest = d;
        choice = o;
      }
    });
  } else {
    var target = crowdTarget(c);
    if (target) {
      // the way that's fewest steps from the target, with a little dither to break ties
      var toTarget = distancesTo(target[0], target[1]),
        nearest = 1e9;
      opts.forEach(function (o) {
        var d = toTarget[o.to[1] * COLS + o.to[0]];
        if (d < 0) d = 9999;
        d += Math.random() * 0.3;
        if (d < nearest) {
          nearest = d;
          choice = o;
        }
      });
    } else {
      // wander: mostly straight on
      choice = opts.find(function (o) {
        return o.d[0] === c.dx && o.d[1] === c.dy;
      });
      if (!choice || Math.random() < 0.4) choice = pickOne(opts);
    }
  }
  c.dx = choice.d[0];
  c.dy = choice.d[1];
  if (c.dx) c.face = c.dx;
  if (!crowdCanEnter(cx + c.dx, cy + c.dy)) warpFrom(c, cx, cy, choice.d);
}
/* A rush shopper's choice at a tile centre: mostly toward the flash sale while there is one, otherwise
   wandering. They don't take warps. */
function rushShopperDecide(c, cx, cy) {
  var opts = [];
  for (var k = 0; k < 4; k++) {
    var d = DIRS[k];
    if (
      crowdCanEnter(cx + d[0], cy + d[1]) &&
      !(d[0] === -c.dx && d[1] === -c.dy && (c.dx || c.dy))
    )
      opts.push(d);
  }
  if (!opts.length) {
    for (k = 0; k < 4; k++) if (crowdCanEnter(cx + DIRS[k][0], cy + DIRS[k][1])) opts.push(DIRS[k]);
  }
  if (!opts.length) {
    c.dx = c.dy = 0;
    return;
  }
  var choice = null;
  if (flash && Math.random() < 0.8) {
    var toSale = distancesTo(flash.x, flash.y),
      nearest = 1e9;
    opts.forEach(function (d) {
      var v = toSale[(cy + d[1]) * COLS + cx + d[0]];
      if (v < 0) v = 999;
      v += Math.random() * 1.5;
      if (v < nearest) {
        nearest = v;
        choice = d;
      }
    });
  } else {
    choice = opts.find(function (d) {
      return d[0] === c.dx && d[1] === c.dy;
    });
    if (!choice || Math.random() < 0.35) choice = pickOne(opts);
  }
  c.dx = choice[0];
  c.dy = choice[1];
  if (c.dx) c.face = c.dx;
}

/* ---------- things that happen ---------- */
/* Points, with `text` floating up from (x, y) if given. */
function addScore(p, x, y, col, text) {
  score = Math.min(MAX_SCORE, score + p);
  if (text !== undefined) pop(x, y, text, col || '#fff6e6');
}
/* Floating text at tile (x, y), rising and fading over `life` seconds. */
function pop(x, y, text, col, life) {
  popups.push({ x: x, y: y, text: text, col: col, t: 0, life: life || 1.1 });
}
/* A burst of n particles in random colours from `cols` (fewer with reduced motion). */
function sparkle(x, y, n, cols) {
  for (var i = 0; i < (reduceMotion ? 4 : n); i++)
    particles.push({
      x: x,
      y: y,
      vx: randomBetween(-3, 3),
      vy: randomBetween(-4, -1),
      life: randomBetween(0.4, 0.8),
      t: 0,
      c: pickOne(cols || ['#ffd84a', '#fff6e6', '#ff9ab8', '#8fd14f']),
    });
}
/* Him grumbling (no more than once every 1.6 s). */
function say(text, col) {
  if (sayCooldownT > 0) return;
  sayCooldownT = 1.6;
  pop(hero.x, hero.y - 1.6, text, col || '#ffb7c9', 1.4);
  sfx.nope();
}
function announceExitOpen(x, y) {
  exitFlashT = 2.5;
  sfx.open();
  pop(x, y - 2, map.exitLabel + ' IS OPEN!', '#8fd14f', 2.2);
}
/* He reached tile (x, y): whatever is on it happens. */
function arriveAt(x, y) {
  var i = y * COLS + x;
  if (tags[i]) {
    tags[i] = 0;
    tagCount--;
    tagsTaken++;
    addScore(flash && flash.set[i] ? 20 : 10);
    sfx.tag();
    if (BONUS_AT.indexOf(tagsTaken) >= 0) spawnBonus();
    if (tagCount === 0) {
      addScore(1000, x, y - 1, '#ffd84a', 'EVERY TAG! +1000');
      if (exitOpen()) announceExitOpen(x, y);
      else pop(x, y - 2, 'NOW FIND ARIELLE!', '#ff9ad8', 2);
    }
  }
  headphoneSpots.forEach(function (p) {
    if (!p.got && p.x === x && p.y === y) {
      p.got = true;
      addScore(50);
      putOnHeadphones(x, y);
    }
  });
  bags.forEach(function (b) {
    if (b.state === 'shelf' && b.x === x && b.y === y) {
      b.state = 'held';
      bagsHeld++;
      bagsOpened.push(b.content.k);
      addScore(100);
      sfx.bonus();
      sparkle(x, y, 16, ['#e23b4e', '#ffd84a', '#fff6e6']);
      pop(
        x,
        y - 1.2,
        'LUCKY BAG: ' + b.content.name,
        b.content.k === 'dud' ? '#ffb0b0' : '#ffd84a',
        1.8,
      );
      if (b.content.k === 'phones') putOnHeadphones(x, y);
      else if (b.content.k === 'speed') sneakersT = 7;
      else if (b.content.k === 'heart') {
        if (hearts < MAX_HEARTS) hearts++;
        else addScore(500, x, y - 2.2, '#ffd84a', 'FULL HEARTS +500');
      } else sweaterT = 5;
      if (bagsHeld === 1) pop(x, y - 2.4, 'PAY AT A TILL!', '#8fd14f', 1.8);
    }
  });
  if (bagsHeld > 0 && tileAt(x, y) === 'C') {
    var pay = BAG_PAY * bagsHeld;
    bagsPaid += bagsHeld;
    addScore(
      pay,
      x,
      y - 1,
      '#8fd14f',
      'PAID FOR ' + bagsHeld + ' BAG' + (bagsHeld > 1 ? 'S' : '') + ' +' + pay,
    );
    bagsHeld = 0;
    sfx.open();
    sparkle(x, y, 16, ['#ffd84a', '#fff6e6']);
  }
  if (bonusItem && bonusItem.x === x && bonusItem.y === y) {
    var bonusPoints = BONUS_POINTS[stage];
    addScore(bonusPoints, x, y - 1, '#ffd84a', ITEM_NAMES[bonusItem.kind] + ' +' + bonusPoints);
    sfx.item();
    sparkle(x, y, 14);
    bonusFinds.push(bonusItem.kind);
    bonusItem = null;
  }
  var c = tileAt(x, y);
  if (c === 'E') {
    if (exitOpen()) {
      if (bagsHeld > 0) {
        pop(x, y - 2.6, 'BEEP! UNPAID BAGS STAY HERE', '#ff7a8a', 2.4);
        bagsHeld = 0;
      }
      stageClear();
    } else say(tagCount > 0 ? tagCount + ' TAGS LEFT!' : 'FIND ARIELLE!', '#ff7a8a');
  }
  if (her && !her.found && her.x === x && her.y === y) {
    her.found = true;
    addScore(500, x, y - 1, '#ff9ad8', 'FOUND HER! +500');
    sfx.her();
    sparkle(x, y, 20, ['#ff9ad8', '#ffd84a', '#fff6e6']);
    hero.trail = [];
    if (exitOpen()) announceExitOpen(x, y);
    else pop(x, y - 2, 'NOW CLEAR THE TAGS!', '#ffd84a', 2);
  }
  if (c === 'H' && !usedBooths[i]) {
    heroHidden = true;
    hideTime = 0;
    hero.booth = i;
    sfx.hide();
    pop(x, y - 1.4, 'HIDING...', '#c8a8ff', 1);
  }
}
/* Headphones on: he can't hear the crowd, and they're scared of him (turning around). */
function putOnHeadphones(x, y) {
  headphonesT = level.power;
  bumpChain = 0;
  sfx.power();
  pop(x, y - 1.2, "CAN'T HEAR YOU!", '#7fd0ff', 1.4);
  crowd.forEach(function (c) {
    if (c.mode !== 'sulk') {
      if (c.mode === 'chase' || c.mode === 'scatter') {
        c.dx = -c.dx;
        c.dy = -c.dy;
      }
      c.mode = c.mode === 'wait' ? 'wait' : 'scared';
    }
  });
}
/* A flash sale on one aisle: its tags count double, and the rush heads for it. The aisle is the best of a
   dozen tries: a run of up to nine open tiles across or down through a random tag, with the most tags on it. */
function startFlashSale() {
  var tagged = [];
  for (var i = 0; i < TILE_COUNT; i++) if (tags[i]) tagged.push(i);
  if (tagged.length < 6) return;
  var aisle = null,
    aisleTags = 0;
  for (var t = 0; t < 12; t++) {
    var o = pickOne(tagged),
      ox = o % COLS,
      oy = Math.floor(o / COLS);
    [
      [1, 0],
      [0, 1],
    ].forEach(function (d) {
      var run = [[ox, oy]],
        k,
        cx,
        cy;
      for (k = 1; k <= 4; k++) {
        cx = ox + d[0] * k;
        cy = oy + d[1] * k;
        if (tileAt(cx, cy) === '#') break;
        run.push([cx, cy]);
      }
      for (k = 1; k <= 4; k++) {
        cx = ox - d[0] * k;
        cy = oy - d[1] * k;
        if (tileAt(cx, cy) === '#') break;
        run.unshift([cx, cy]);
      }
      var n = run.filter(function (r) {
        return tags[r[1] * COLS + r[0]];
      }).length;
      if (n > aisleTags) {
        aisleTags = n;
        aisle = run;
      }
    });
  }
  if (!aisle) return;
  var set = {}; // the aisle's tiles by index
  aisle.forEach(function (r) {
    set[r[1] * COLS + r[0]] = 1;
  });
  var mid = aisle[Math.floor(aisle.length / 2)];
  flash = { set: set, tiles: aisle, x: mid[0], y: mid[1], t: FLASH_LEN };
  pop(mid[0], mid[1] - 1.5, 'FLASH SALE! 50% OFF', '#ff7ad0', 2);
  sfx.bonus();
}
/* Doors open: a crowd of sale shoppers pours in at the entrance, one after another. */
function startRush() {
  rushDone = true;
  var ex = tilesOf('E'),
    n = RUSH_SIZE[LEVELS.indexOf(level)];
  for (var i = 0; i < n; i++) {
    var e = ex[i % ex.length];
    rushShoppers.push({
      x: e[0],
      y: e[1],
      dx: 0,
      dy: 0,
      look: i % 4, // which crowd sprite they borrow
      face: 1,
      step: 0,
      wait: i * 0.9,
    });
  }
  pop(ex[0][0], ex[0][1] - 2, 'DOORS OPEN! SALE RUSH!', '#ff7ad0', 2.4);
  sfx.caught();
}
/* Like a bonus fruit: a sale item turns up by a shelf, away from him, for ten seconds. */
function spawnBonus() {
  var hx = Math.round(hero.x),
    hy = Math.round(hero.y);
  var spots = map.shelves.filter(function (sh) {
    return (
      Math.abs(sh.at[0] - hx) + Math.abs(sh.at[1] - hy) > 5 && crowdCanEnter(sh.at[0], sh.at[1])
    );
  });
  if (!spots.length) return;
  var sh = pickOne(spots);
  bonusItem = { x: sh.at[0], y: sh.at[1], kind: sh.kind, t: 10 };
  pop(sh.at[0], sh.at[1] - 1.4, 'SALE!', '#ffd84a', 1.6);
  sfx.bonus();
}
/* Out of the booth onto the open floor beside it, trying down, right, up, left. Never into another booth
   (standing in one he didn't walk into wouldn't hide him): with only booths around he stays put. */
function kickOutOfBooth() {
  var cx = Math.round(hero.x),
    cy = Math.round(hero.y);
  for (var k = 0; k < 4; k++) {
    var d = DIRS[(k + 2) % 4],
      x = cx + d[0],
      y = cy + d[1];
    if (heroCanEnter(x, y) && tileAt(x, y) !== 'H') {
      hero.x = x;
      hero.y = y;
      hero.dx = hero.dy = 0;
      hero.lastTile = y * COLS + x;
      return;
    }
  }
}
/* Shopper c caught him: a heart gone, and his bags and power-ups with it. */
function caught(c) {
  gameState = 'caught';
  caughtT = 1.8;
  caughtBy = c;
  hearts--;
  hitThisStage = true;
  sfx.caught();
  hero.dx = hero.dy = 0;
  if (bagsHeld > 0) {
    pop(hero.x, hero.y - 2.4, 'DROPPED THE LUCKY BAGS!', '#ff7a8a', 1.8);
    bagsHeld = 0;
  }
  sweaterT = 0;
  sneakersT = 0;
}

/* ---------- the loop ---------- */
function update(dt) {
  clock += dt;
  tickEffects(dt);
  if (gameState === 'play') updateMarkTip(dt);
  if (gameState === 'caught') {
    caughtT -= dt;
    if (caughtT <= 0) {
      if (hearts <= 0) gameOver(false);
      else {
        resetPositions();
        gameState = 'play';
      }
    }
    return;
  }
  if (gameState === 'clear') {
    clearT -= dt;
    if (clearT <= 0) nextStage();
    return;
  }
  if (gameState !== 'play') return;
  stageTime += dt;
  runTime += dt;
  distanceCache = {}; // everyone moves: last frame's distances are stale
  tickStageTimers(dt);
  tickCrowdPhase(dt);
  if (!moveHero(dt)) return; // he made it out of the open exit
  moveHer(dt);
  moveCrowd(dt);
  moveRushShoppers(dt);
  bargainHunterGrabsBags();
  if (!checkRunIns()) return;
  followCam(dt);
}
/* Cooldowns, floating text and particles: these run on every screen. */
function tickEffects(dt) {
  if (tagSoundCooldownT > 0) tagSoundCooldownT -= dt;
  if (sirenCooldownT > 0) sirenCooldownT -= dt;
  if (sayCooldownT > 0) sayCooldownT -= dt;
  if (exitFlashT > 0) exitFlashT -= dt;
  for (var i = popups.length - 1; i >= 0; i--) {
    popups[i].t += dt;
    if (popups[i].t > popups[i].life) popups.splice(i, 1);
  }
  for (i = particles.length - 1; i >= 0; i--) {
    var p = particles[i];
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 9 * dt; // gravity, in tiles/s²
    if (p.t > p.life) particles.splice(i, 1);
  }
  glintBags(dt);
}
/* A glint now and then rising off each lucky bag still on its shelf: about 2.4 a second per bag. */
function glintBags(dt) {
  if (reduceMotion || !map) return; // only where the floor is drawn
  bags.forEach(function (b) {
    if (b.state === 'shelf' && Math.random() < 2.4 * dt)
      particles.push({
        x: b.x + randomBetween(-0.4, 0.4),
        y: b.y - 0.4,
        vx: 0,
        vy: -1,
        life: 0.5,
        t: 0,
        c: '#ffd84a',
      });
  });
}
/* The stage's clocks: power-ups running out, the sale rush, flash sales. */
function tickStageTimers(dt) {
  if (invulnT > 0) invulnT -= dt;
  if (bonusItem) {
    bonusItem.t -= dt;
    if (bonusItem.t <= 0) bonusItem = null;
  }
  if (sneakersT > 0) sneakersT -= dt;
  if (sweaterT > 0) sweaterT -= dt;
  if (clogCooldownT > 0) clogCooldownT -= dt;
  if (!rushDone) {
    rushT -= dt;
    if (rushT <= 0) startRush();
  }
  if (stage < LAST_STAGE) {
    if (flash) {
      flash.t -= dt;
      if (flash.t <= 0) flash = null;
    } else {
      nextFlashT -= dt;
      if (nextFlashT <= 0) {
        nextFlashT = FLASH_EVERY;
        startFlashSale();
      }
    }
  }
}
/* The headphones running out, and the scatter/chase rhythm, which pauses while they're on. Changing phase turns
   everyone around, so the player can see it happen. */
function tickCrowdPhase(dt) {
  sfx.siren(headphonesT > 0);
  if (headphonesT > 0) {
    headphonesT -= dt;
    if (headphonesT <= 0)
      crowd.forEach(function (c) {
        if (c.mode === 'scared') c.mode = PHASES[phaseIndex][0];
      });
  } else {
    phaseT -= dt;
    if (phaseT <= 0 && phaseIndex < PHASES.length - 1) {
      phaseIndex++;
      phaseT = PHASES[phaseIndex][1];
      crowd.forEach(function (c) {
        if (c.mode === 'chase' || c.mode === 'scatter') {
          c.mode = PHASES[phaseIndex][0];
          if (c.dx || c.dy) {
            c.dx = -c.dx;
            c.dy = -c.dy;
          }
        }
      });
    }
  }
}
/* Him, for one frame. False if the stage stopped being played on the way (he reached the open exit). */
function moveHero(dt) {
  var h = hero,
    x0 = h.x,
    y0 = h.y,
    w = h.want;
  if (w && w[0] === -h.dx && w[1] === -h.dy && (h.dx || h.dy)) {
    // turning back: at once
    h.dx = w[0];
    h.dy = w[1];
  } else if (w && (h.dx || h.dy) && (w[0] !== h.dx || w[1] !== h.dy)) {
    // cornering: a turn asked for within a third of a tile of a centre snaps him to it, to turn below
    var cx = Math.round(h.x),
      cy = Math.round(h.y);
    if (Math.abs(h.x - cx) + Math.abs(h.y - cy) < 0.34 && heroCanEnter(cx + w[0], cy + w[1])) {
      h.x = cx;
      h.y = cy;
      h.dx = 0;
      h.dy = 0;
    }
  }
  if (!h.dx && !h.dy && (w || h.route)) {
    // standing still with somewhere to go: decide now
    var sx = Math.round(h.x),
      sy = Math.round(h.y);
    h.x = sx;
    h.y = sy;
    heroDecide(h, sx, sy);
    if (gameState !== 'play') return false;
  }
  if (heroHidden) {
    // a booth hides him until he steps out, or for four seconds
    hideTime += dt;
    var bx = h.booth % COLS,
      by = Math.floor(h.booth / COLS);
    if (Math.abs(h.x - bx) + Math.abs(h.y - by) > 0.4) {
      heroHidden = false;
      usedBooths[h.booth] = true;
    } else if (hideTime > 4) {
      pop(h.x, h.y - 1.4, 'ALL DONE IN THERE?', '#c8a8ff', 1.3);
      heroHidden = false;
      usedBooths[h.booth] = true;
      kickOutOfBooth();
    }
  }
  // the rush's shoppers get in his way
  var clog = rushShoppers.some(function (c) {
    return c.wait <= 0 && Math.abs(c.x - h.x) < 0.7 && Math.abs(c.y - h.y) < 0.7;
  });
  if (clog && clogCooldownT <= 0) {
    clogCooldownT = 2;
    pop(h.x, h.y - 1.5, 'SUMIMASEN!', '#fff6e6', 0.9);
  }
  var speed =
    HERO_SPEED *
    (sneakersT > 0 ? 1.35 : 1) *
    (sweaterT > 0 ? 0.7 : 1) *
    (1 - 0.06 * bagsHeld) *
    (clog ? 0.55 : 1);
  if (sneakersT > 0 && h.moving && !reduceMotion && Math.random() < 0.5)
    particles.push({
      x: h.x - h.dx * 0.4,
      y: h.y + 0.3,
      vx: -h.dx * 2,
      vy: -0.5,
      life: 0.3,
      t: 0,
      c: '#fff6e6',
    });
  advance(h, speed * dt, heroDecide);
  if (gameState !== 'play') return false;
  h.moving = Math.abs(h.x - x0) + Math.abs(h.y - y0) > 1e-4;
  if (h.moving) {
    // face the way he moved (a warp jumps far: then the way he's going)
    var mx = h.x - x0,
      my = h.y - y0;
    if (Math.abs(mx) + Math.abs(my) < 1.5) h.face = faceOf(mx, my);
    else h.face = faceOf(h.dx, h.dy);
    h.step += dt;
    var last = h.trail[h.trail.length - 1];
    if (!last || Math.abs(last[0] - h.x) + Math.abs(last[1] - h.y) >= 0.1) {
      h.trail.push([h.x, h.y, h.face]);
      if (h.trail.length > 40) h.trail.shift();
    }
  }
  return true;
}
/* Her, once found: a dozen trail points behind him. */
function moveHer(dt) {
  if (!her || !her.found) return;
  var k = hero.trail.length - 12;
  if (k < 0) return;
  var spot = hero.trail[k];
  if (Math.abs(spot[0] - her.x) + Math.abs(spot[1] - her.y) > 1e-4) {
    her.step += dt;
    her.face = spot[2];
  }
  her.x = spot[0];
  her.y = spot[1];
}
/* The crowd. The greeter gets pushier as the tags run out; the lost tourist charges when he sees him. */
function moveCrowd(dt) {
  var speed = level.speed + 0.2 * stage,
    tagsLeft = tagCount / Math.max(1, tagTotal);
  crowd.forEach(function (c) {
    if (c.mode === 'wait') {
      c.wait -= dt;
      c.step += dt * 0.3;
      if (c.wait <= 0) c.mode = headphonesT > 0 ? 'scared' : PHASES[phaseIndex][0];
      return;
    }
    if (c.kind === LOST_TOURIST) {
      if (sees(c)) {
        if (c.charge <= 0) pop(c.x, c.y - 1.6, '!', '#5ac8ff', 0.8);
        c.charge = 1.5;
      } else if (c.charge > 0) c.charge -= dt;
    }
    var v = c.mode === 'scared' ? 2.4 : c.mode === 'sulk' ? 9 : speed;
    if (c.kind === GREETER && c.mode !== 'scared' && c.mode !== 'sulk') {
      if (tagsLeft < 0.1) {
        v *= 1.15;
        if (c.mode === 'scatter') c.mode = 'chase';
      } else if (tagsLeft < 0.25) v *= 1.07;
    }
    if (c.kind === LOST_TOURIST && c.charge > 0 && c.mode === 'chase') v *= 1.3;
    var x0 = c.x,
      y0 = c.y;
    advance(c, v * dt, crowdDecide);
    if (Math.abs(c.x - x0) + Math.abs(c.y - y0) > 1e-4) c.step += dt;
  });
}
function moveRushShoppers(dt) {
  rushShoppers.forEach(function (c) {
    if (c.wait > 0) {
      c.wait -= dt;
      return;
    }
    var x0 = c.x,
      y0 = c.y;
    advance(c, 2.6 * dt, rushShopperDecide);
    if (Math.abs(c.x - x0) + Math.abs(c.y - y0) > 1e-4) c.step += dt;
  });
}
/* The bargain hunter beats him to a bag: it's gone. */
function bargainHunterGrabsBags() {
  crowd.forEach(function (c) {
    if (c.kind !== BARGAIN_HUNTER || c.mode === 'sulk' || c.mode === 'scared') return;
    bags.forEach(function (b) {
      if (b.state === 'shelf' && Math.abs(c.x - b.x) + Math.abs(c.y - b.y) < 0.3) {
        b.state = 'gone';
        pop(b.x, b.y - 1.4, 'SOLD OUT!', '#ff7ad0', 1.6);
        sfx.nope();
      }
    });
  });
}
/* Run-ins with the crowd: a scared shopper bumped away scores (doubling along a chain), anyone else catches
   him. False if he was caught. */
function checkRunIns() {
  for (var c of crowd) {
    if (c.mode === 'sulk') continue;
    if (Math.abs(c.x - hero.x) < 0.6 && Math.abs(c.y - hero.y) < 0.6) {
      if (c.mode === 'scared') {
        bumpChain++;
        var points = 200 * Math.pow(2, Math.min(3, bumpChain - 1));
        c.mode = 'sulk';
        addScore(points, c.x, c.y - 1.4, '#7fd0ff', 'NO THANKS! +' + points);
        sfx.bump(bumpChain);
        sparkle(c.x, c.y - 0.5, 10, ['#7fd0ff', '#fff6e6']);
      } else if (invulnT <= 0 && !heroHidden) {
        caught(c);
        return false;
      }
    }
  }
  return true;
}

/* ---------- from stage to stage ---------- */
/* He's out: the stage's points, its star, and on the street the win. The next stage follows in clearT. */
function stageClear() {
  gameState = 'clear';
  clearT = 3.2;
  var stagePoints = 1000 * (stage + 1),
    timePoints = Math.max(0, Math.round((PAR_TIME - stageTime) * 20));
  addScore(stagePoints + timePoints);
  stageTally = 'STAGE ' + (stage + 1) + ' CLEAR +' + stagePoints + '<br>TIME BONUS +' + timePoints;
  // stage 2's star is for paying for every bag, stage 3's for its time, the others' for not getting caught
  var star =
    stage === 1 ? bagsPaid >= BAGS_PER_STAGE : stage === 2 ? stageTime < STAR_TIME : !hitThisStage;
  stars.push(star);
  if (star) {
    addScore(STAR_POINTS);
    stageTally += '<br>&#9733; ' + STARS[stage] + ' +' + STAR_POINTS;
  } else stageTally += '<br>NO STAR (' + STARS[stage] + ')';
  sfx.clear();
  sparkle(hero.x, hero.y - 0.5, 30);
  pop(hero.x, hero.y - 2, stage === LAST_STAGE ? 'HOME FREE!' : 'STAGE CLEAR!', '#ffd84a', 3);
  if (stage === LAST_STAGE) {
    var heartPoints = hearts * 1000;
    addScore(5000 + heartPoints);
    stageTally += '<br>WIN +5000 &middot; HEARTS +' + heartPoints;
  }
}
function nextStage() {
  if (stage >= LAST_STAGE) {
    gameOver(true);
    return;
  }
  stage++;
  startStage();
}
function startGame() {
  initAudio();
  elTitle.hidden = true;
  elOver.hidden = true;
  stage = 0;
  score = 0;
  hearts = MAX_HEARTS;
  runTime = 0;
  stageTally = '';
  bonusFinds = [];
  bagsOpened = [];
  stars = [];
  seenMarks = {};
  markTip = null;
  startStage();
}
/* A change of screen: the arrow pad shows only while playing, which changes the layout. */
function setState(st) {
  gameState = st;
  padLayout();
}
/* The card before each stage: last stage's tally, then what this one asks of him. */
function showCard() {
  setState('card');
  document.getElementById('cardTitle').textContent = 'STAGE ' + (stage + 1) + ' OF 4';
  document.getElementById('cardSub').textContent = STAGE_SUBTITLES[stage];
  var txt =
    stage < LAST_STAGE
      ? 'Clear all ' + tagTotal + ' price tags.<br>Then the ' + map.exitLabel + ' opens: run!'
      : 'Find Arielle and clear all ' +
        tagTotal +
        ' tags.<br>Then catch the ' +
        map.exitLabel +
        '!';
  if (stage < LAST_STAGE) txt += '<br><span class="r">3 lucky bags</span>: pay at a till!';
  if (stage === 0) txt += '<br>Tap anywhere to walk there, or use the arrows.';
  txt += '<br><span class="y">&#9733; ' + STARS[stage] + '</span>';
  if (stageTally) txt = '<span class="g">' + stageTally + '</span><br><br>' + txt;
  document.getElementById('cardText').innerHTML = txt;
  var kinds = ['tag'];
  if (her) kinds.push('her');
  kinds.push('exit', 'phones');
  if (stage < LAST_STAGE) kinds.push('luck', 'till');
  if (warpEnds.length) kinds.push('warp');
  document.getElementById('cardKey').innerHTML = keyHtml(kinds);
  drawGoals(document.getElementById('cardGoals').getContext('2d'), 600, 80, 2);
  elCard.hidden = false;
}
/* GO: from the card into the stage. */
function dismissCard() {
  if (gameState !== 'card') return;
  initAudio();
  elCard.hidden = true;
  setState('play');
}
/* The run is over: the level's multiplier, the arcade and the best score are told, and the end screen shows. */
function gameOver(won) {
  setState('over');
  score = Math.min(MAX_SCORE, Math.round(score * level.m));
  reportScore(score);
  if (score > best) {
    best = score;
    bestStore.save(best);
  }
  showOverScreen(won);
}
function showOverScreen(won) {
  document.getElementById('verdict').innerHTML = won ? 'HOME<br>FREE!' : 'STILL<br>SHOPPING';
  var finds = bonusFinds.length ? '<br>SALE FINDS: ' + bonusFinds.length : '';
  if (bagsOpened.length) {
    var count = {};
    bagsOpened.forEach(function (k) {
      count[k] = (count[k] || 0) + 1;
    });
    finds +=
      '<br>LUCKY BAGS HELD: ' +
      BAG_KINDS.filter(function (b) {
        return count[b.k];
      })
        .map(function (b) {
          return count[b.k] + ' ' + b.short;
        })
        .join(', ');
  }
  if (stars.length)
    finds +=
      '<br>STARS ' +
      stars
        .map(function (x) {
          return x ? '&#9733;' : '&#9734;';
        })
        .join('');
  document.getElementById('bonus').innerHTML =
    (won ? stageTally : 'Made it to stage ' + (stage + 1) + ' of 4') + finds;
  document.getElementById('mode').textContent = levelLabel(level);
  document.getElementById('final').textContent = score;
  document.getElementById('best').textContent = best;
  document.getElementById('rank').textContent = won
    ? runTime < 480
      ? 'SPEED SHOPPER'
      : 'FOUND THE WAY'
    : stage >= 2
      ? 'ALMOST OUT'
      : stage >= 1
        ? 'WINDOW SHOPPER'
        : 'LOST IN HEATTECH';
  // him standing there, or the two of them cheering
  var art = document.getElementById('overArt').getContext('2d');
  art.clearRect(0, 0, 160, 72);
  art.imageSmoothingEnabled = false;
  if (loaded(manImg)) {
    var frame = won ? FRAME_CHEER : FRAME_FRONT;
    art.drawImage(manImg, frame * FRAME_W, 0, FRAME_W, FRAME_H, won ? 36 : 56, 2, 44, 68);
    if (won && loaded(herImg))
      art.drawImage(herImg, FRAME_CHEER * FRAME_W, 0, FRAME_W, FRAME_H, 82, 2, 44, 68);
  }
  elOver.hidden = false;
}

/* ---------- camera and layout ---------- */
function layout() {
  var r = view.getBoundingClientRect();
  viewW = Math.max(1, r.width);
  viewH = Math.max(1, r.height);
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  gameCanvas.width = Math.round(viewW * dpr);
  gameCanvas.height = Math.round(viewH * dpr);
  var whole = Math.min(viewW / WORLD_W, viewH / WORLD_H);
  // the whole floor when it fits at a readable size; otherwise fill the height (at least 12 tiles across), following him
  scale = whole >= 0.5 ? whole : Math.min(viewH / WORLD_H, viewW / (12 * TILE));
  var hr = hudCanvas.getBoundingClientRect();
  hudCanvas.width = Math.round(hr.width * dpr);
  hudCanvas.height = Math.round(hr.height * dpr);
  snapCam();
}
function camTarget() {
  var w = viewW / scale,
    h = viewH / scale,
    px = hero ? hero.x * TILE + TILE / 2 : WORLD_W / 2,
    py = hero ? hero.y * TILE : WORLD_H / 2;
  return [
    w >= WORLD_W ? (WORLD_W - w) / 2 : clamp(px - w / 2, 0, WORLD_W - w),
    h >= WORLD_H ? (WORLD_H - h) / 2 : clamp(py - h / 2, 0, WORLD_H - h),
  ];
}
function snapCam() {
  var c = camTarget();
  camX = c[0];
  camY = c[1];
}
function followCam(dt) {
  var c = camTarget(),
    k = Math.min(1, dt * 6);
  camX += (c[0] - camX) * k;
  camY += (c[1] - camY) * k;
}
function padLayout() {
  elGoalbar.classList.toggle('on', !!map && gameState !== 'title' && gameState !== 'over');
  var coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  pad.classList.toggle(
    'on',
    !!coarse &&
      window.innerHeight > window.innerWidth &&
      gameState !== 'title' &&
      gameState !== 'card' &&
      gameState !== 'over',
  );
  layout();
}

/* ---------- drawing ---------- */
/* A copy of a sprite sheet washed over with colour `col` (deep blue while they can't get his attention), made
   once it has loaded and kept under `key`. */
var tintCache = {};
function tinted(im, key, col) {
  if (tintCache[key]) return tintCache[key];
  if (!loaded(im)) return im;
  var c = document.createElement('canvas');
  c.width = im.naturalWidth;
  c.height = im.naturalHeight;
  var x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = col;
  x.fillRect(0, 0, c.width, c.height);
  return (tintCache[key] = c);
}
/* A soft shadow on the floor under someone, in world pixels. */
function shadow(x, y, w) {
  ctx.fillStyle = 'rgba(30,15,10,.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, w, w * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
}
/* Text on the floor, outlined in ink so it reads on any tile; centred on (x, y) unless `align` says. */
function worldText(s, x, y, col, size, align) {
  ctx.font = size + 'px ' + FONT;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2.5, size * 0.4);
  ctx.strokeStyle = '#1a1020';
  ctx.lineJoin = 'round';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = col;
  ctx.fillText(s, x, y);
}
/* A speech bubble pointing down at (x, y), kept on screen sideways. */
function bubble(s, x, y, col) {
  ctx.font = '8px ' + FONT;
  var w = ctx.measureText(s).width + 12;
  var bx = clamp(x - w / 2, camX + 4, camX + viewW / scale - w - 4),
    by = y - 22;
  ctx.fillStyle = '#1a1020';
  ctx.fillRect(bx - 2, by - 2, w + 4, 20);
  ctx.fillStyle = '#fff6e6';
  ctx.fillRect(bx, by, w, 16);
  ctx.fillStyle = '#fff6e6';
  ctx.beginPath();
  ctx.moveTo(x - 4, by + 16);
  ctx.lineTo(x + 4, by + 16);
  ctx.lineTo(x, by + 22);
  ctx.fill();
  ctx.fillStyle = col || '#1a1020';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, bx + 6, by + 8.5);
}
/* Which frame of him or her to draw for a facing (up, left, down, right), with a step for walking: the front
   frame alternates with the step frame, the back frame flips, and the side frames bob. */
function personFrame(face, moving, step) {
  var ph = moving && !reduceMotion ? Math.floor(step * 7) % 2 : 0;
  if (face === 2) return { f: ph ? FRAME_STEP : FRAME_FRONT, flip: false, bob: 0 };
  if (face === 0) return { f: FRAME_BACK, flip: !!ph, bob: 0 };
  return { f: face === 3 ? FRAME_RIGHT : FRAME_LEFT, flip: false, bob: ph ? -1 : 0 };
}
/* Him or her (sprite sheet im) standing on tile (x, y). */
function drawPerson(im, x, y, face, moving, step, cheer) {
  var px = x * TILE + TILE / 2,
    py = y * TILE + TILE / 2 + 12,
    w = 30,
    hh = 46;
  shadow(px, py - 1, 11);
  if (!loaded(im)) {
    ctx.fillStyle = '#2f3f78';
    ctx.fillRect(px - 8, py - 30, 16, 30);
    return;
  }
  var fr = cheer ? { f: FRAME_CHEER, flip: false, bob: 0 } : personFrame(face, moving, step);
  ctx.save();
  if (fr.flip) {
    ctx.translate(px, 0);
    ctx.scale(-1, 1);
    ctx.translate(-px, 0);
  }
  ctx.drawImage(im, fr.f * FRAME_W, 0, FRAME_W, FRAME_H, px - w / 2, py - hh + fr.bob, w, hh);
  ctx.restore();
}
/* One of the crowd: a ring in their colour, blue and wobbling while scared (white as the headphones run out). */
function drawShopper(c) {
  var px = c.x * TILE + TILE / 2,
    py = c.y * TILE + TILE / 2 + 12,
    k = KINDS[c.kind];
  if (c.mode === 'sulk') {
    // bumped away: just a shopping bag hurrying back to his post
    var b = reduceMotion ? 0 : Math.round(Math.sin(clock * 14) * 2);
    ctx.globalAlpha = 0.85;
    drawIcon(ctx, 'bag', px - 10, py - 26 + b, 20);
    ctx.globalAlpha = 1;
    worldText('HMPH', px, py - 32, '#fff6e6', 6);
    return;
  }
  var scared = c.mode === 'scared',
    ending = scared && headphonesT < 2 && !reduceMotion && Math.floor(clock * 6) % 2;
  var bob = !reduceMotion && c.mode !== 'wait' ? (Math.floor(c.step * 7) % 2 ? -1 : 0) : 0;
  // a coloured ring on the floor says who's who
  var ring = scared ? (ending ? '#ffffff' : '#3a6aff') : k.col;
  ctx.strokeStyle = ring;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(px, py - 1, 13, 4.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  shadow(px, py - 1, 10);
  var im = scared
    ? ending
      ? tinted(crowdImg, 'white', 'rgba(255,255,255,.75)')
      : tinted(crowdImg, 'blue', 'rgba(40,80,255,.72)')
    : crowdImg;
  if (!loaded(crowdImg)) {
    ctx.fillStyle = scared ? '#3a6aff' : k.col;
    ctx.fillRect(px - 8, py - 34, 16, 34);
  } else {
    var flip = k.face !== 0 && c.face !== k.face,
      w = 44,
      hh = 52,
      wob = scared && !reduceMotion ? Math.sin(clock * 20) * 0.08 : 0;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(wob);
    if (flip) ctx.scale(-1, 1);
    ctx.translate(-px, -py);
    ctx.drawImage(im, c.kind * CROWD_W, 0, CROWD_W, CROWD_H, px - w / 2, py - hh + bob + 1, w, hh);
    ctx.restore();
  }
  if (scared) worldText('?', px + 13, py - 50, ending ? '#ffffff' : '#7fd0ff', 11);
  else if (c.mode === 'wait') worldText('...', px, py - 56, '#fff6e6', 7);
  else if (c.kind === LOST_TOURIST && c.charge > 0) worldText('!', px + 12, py - 50, '#5ac8ff', 12);
}
/* Sale shoppers: washed out, no ring; they don't chase, they just get in the way. */
function drawRushShopper(c) {
  var px = c.x * TILE + TILE / 2,
    py = c.y * TILE + TILE / 2 + 12,
    bob = !reduceMotion ? (Math.floor(c.step * 6) % 2 ? -1 : 0) : 0,
    k = KINDS[c.look];
  shadow(px, py - 1, 9);
  if (!loaded(crowdImg)) {
    ctx.fillStyle = '#a08070';
    ctx.fillRect(px - 7, py - 30, 14, 30);
    return;
  }
  var flip = k.face !== 0 && c.face !== k.face;
  ctx.save();
  ctx.globalAlpha = 0.85;
  if (flip) {
    ctx.translate(px, 0);
    ctx.scale(-1, 1);
    ctx.translate(-px, 0);
  }
  ctx.drawImage(
    tinted(crowdImg, 'sale', 'rgba(255,240,220,.35)'),
    c.look * CROWD_W,
    0,
    CROWD_W,
    CROWD_H,
    px - 19,
    py - 45 + bob,
    38,
    45,
  );
  ctx.restore();
  drawIcon(ctx, 'luck', px + 6, py - 22, 10);
}
/* A pulsing ring and a bobbing arrow over a goal tile. */
function beacon(x, y, col) {
  var px = x * TILE + TILE / 2,
    py = y * TILE + TILE / 2,
    ph = reduceMotion ? 0.5 : (clock * 1.4) % 1;
  ctx.strokeStyle = col;
  ctx.globalAlpha = 1 - ph;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(px, py + 6, 8 + ph * 16, (8 + ph * 16) * 0.45, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  var b = reduceMotion ? 0 : Math.round(Math.sin(clock * 5) * 3);
  ctx.fillStyle = '#1a1020';
  ctx.beginPath();
  ctx.moveTo(px - 8, py - 30 + b);
  ctx.lineTo(px + 8, py - 30 + b);
  ctx.lineTo(px, py - 20 + b);
  ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(px - 5, py - 29 + b);
  ctx.lineTo(px + 5, py - 29 + b);
  ctx.lineTo(px, py - 23 + b);
  ctx.fill();
}
/* Where he's walking to: a dotted trail along the route and a ring on the tile, plus a ripple where the finger
   landed. */
function drawRoute() {
  if (tapMark) {
    tapMark.t += 1 / 60;
    if (tapMark.t > 0.4) tapMark = null;
    else {
      ctx.strokeStyle = 'rgba(255,255,255,' + (1 - tapMark.t / 0.4) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tapMark.x, tapMark.y, 6 + tapMark.t * 40, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (!hero || !hero.route || gameState !== 'play') return;
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  hero.route.forEach(function (t, k) {
    if (k % 2) return;
    ctx.fillRect(t[0] * TILE + TILE / 2 - 2, t[1] * TILE + TILE / 2 + 8, 4, 4);
  });
  if (hero.target) {
    var px = hero.target[0] * TILE + TILE / 2,
      py = hero.target[1] * TILE + TILE / 2 + 10,
      ph = reduceMotion ? 0 : Math.sin(clock * 8) * 1.5;
    ctx.strokeStyle = '#1a1020';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(px, py, 11 + ph, 5 + ph * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
/* One frame of the floor, drawn back to front in world pixels, then the screen-space overlays and the HUD. */
function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#120d0c';
  ctx.fillRect(0, 0, viewW, viewH);
  if (!map) {
    drawHud();
    return;
  }
  var sx = scale * dpr;
  ctx.setTransform(sx, 0, 0, sx, -camX * sx, -camY * sx);
  var open = exitOpen(),
    goals = gameState === 'play' || gameState === 'caught' ? goalTiles() : null;
  drawFloor();
  drawBooths();
  drawWarps();
  drawExits(open);
  drawSaleSigns();
  drawTags();
  drawPickups();
  drawRoute();
  if (goals)
    goals.forEach(function (t) {
      var isHer = her && !her.found && t[0] === her.x && t[1] === her.y;
      beacon(t[0], t[1], open ? '#8fd14f' : isHer ? '#ff9ad8' : '#ffd84a');
    });
  drawActors();
  drawCarried();
  if (gameState === 'caught' && caughtBy) drawCaught();
  drawEffects();
  if (gameState === 'play') drawMarkTip();
  // screen space
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawWashes();
  if (goals) drawEdgeArrows(goals, open);
  drawHud();
  updateGoalbar();
}
/* The store map (or, until it loads, a plain floor with the walls blocked in). */
function drawFloor() {
  ctx.imageSmoothingEnabled = true;
  var bg = BGS[MAPS.indexOf(map)];
  if (loaded(bg)) ctx.drawImage(bg, 0, 0, WORLD_W, WORLD_H);
  else {
    ctx.fillStyle = '#e8c896';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    for (var y = 0; y < ROWS; y++)
      for (var x = 0; x < COLS; x++)
        if (grid[y][x] === '#') {
          ctx.fillStyle = '#7a5a40';
          ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        }
  }
  ctx.imageSmoothingEnabled = false;
}
/* Used fitting rooms get their curtain drawn. */
function drawBooths() {
  for (var key in usedBooths) {
    var bx = (key % COLS) * TILE,
      by = Math.floor(key / COLS) * TILE;
    ctx.fillStyle = '#8a3a4a';
    ctx.fillRect(bx + 4, by + 2, TILE - 8, TILE - 6);
    ctx.fillStyle = '#b04a5e';
    for (var i = 0; i < 4; i++) ctx.fillRect(bx + 6 + i * 6, by + 2, 3, TILE - 6);
  }
}
/* Warps: a purple glow and an arrow pointing in, and escalators say so. */
function drawWarps() {
  warpEnds.forEach(function (w) {
    var px = w.x * TILE + TILE / 2,
      py = w.y * TILE + TILE / 2,
      a = reduceMotion ? 0.45 : 0.3 + 0.2 * Math.sin(clock * 4 + w.x);
    ctx.fillStyle = 'rgba(170,120,255,' + a + ')';
    ctx.fillRect(w.x * TILE + 2, w.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.save();
    ctx.translate(px + w.dir[0] * 9, py + w.dir[1] * 9);
    ctx.rotate(Math.atan2(w.dir[1], w.dir[0]));
    ctx.fillStyle = '#1a1020';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -7);
    ctx.lineTo(-5, 7);
    ctx.fill();
    ctx.fillStyle = '#e0ccff';
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(-3, -4);
    ctx.lineTo(-3, 4);
    ctx.fill();
    ctx.restore();
    if (w.label) worldText(w.label, px, py + (w.dir[1] > 0 ? -20 : 22), '#e0ccff', 6);
  });
}
/* The exit: always labelled, red and locked until the stage's goals are met, then flashing green. */
function drawExits(open) {
  var exits = tilesOf('E');
  exits.forEach(function (e) {
    ctx.fillStyle = open
      ? reduceMotion || Math.floor(clock * 3) % 2
        ? 'rgba(80,220,120,.55)'
        : 'rgba(80,220,120,.3)'
      : 'rgba(255,90,90,.18)';
    ctx.fillRect(e[0] * TILE + 1, e[1] * TILE + 1, TILE - 2, TILE - 2);
  });
  touchingGroups(exits).forEach(function (group) {
    // the label over the middle of the group's top row
    var lx = 0,
      ly = 1e9;
    group.forEach(function (e) {
      lx += e[0];
      ly = Math.min(ly, e[1]);
    });
    lx /= group.length;
    var px = lx * TILE + TILE / 2,
      py = ly * TILE - 4;
    worldText(map.exitLabel, px, py, open ? '#8fd14f' : '#ffb0b0', 11);
    if (!open) drawIcon(ctx, 'lock', px - 9, py - 30, 18);
  });
}
/* The sale: the flash sale aisle, the tills (lit up while he carries bags) and the rush counting down by the
   entrance. */
function drawSaleSigns() {
  if (flash) {
    var fa = reduceMotion ? 0.3 : 0.22 + 0.12 * Math.sin(clock * 8);
    flash.tiles.forEach(function (t) {
      ctx.fillStyle = 'rgba(255,90,170,' + fa + ')';
      ctx.fillRect(t[0] * TILE + 1, t[1] * TILE + 1, TILE - 2, TILE - 2);
    });
    if (reduceMotion || flash.t > 3 || Math.floor(clock * 6) % 2)
      worldText('50% OFF', flash.x * TILE + TILE / 2, flash.y * TILE - 2, '#ff9ad8', 9);
  }
  tilesOf('C').forEach(function (c) {
    ctx.fillStyle =
      bagsHeld > 0
        ? reduceMotion || Math.floor(clock * 3) % 2
          ? 'rgba(140,220,90,.55)'
          : 'rgba(140,220,90,.3)'
        : 'rgba(255,216,74,.14)';
    ctx.fillRect(c[0] * TILE + 2, c[1] * TILE + 2, TILE - 4, TILE - 4);
  });
  if (bagsHeld > 0)
    touchingGroups(tilesOf('C')).forEach(function (group) {
      worldText('PAY', group[0][0] * TILE + TILE / 2, group[0][1] * TILE - 4, '#8fd14f', 8);
    });
  if (!rushDone && rushT < 10) {
    var door = tilesOf('E')[0];
    worldText(
      'SALE RUSH IN ' + Math.ceil(rushT),
      door[0] * TILE + TILE / 2,
      door[1] * TILE + TILE + 12,
      '#ff9ad8',
      9,
    );
  }
}
/* The trail of price tags (pink on the flash sale aisle). */
function drawTags() {
  for (var i = 0; i < TILE_COUNT; i++)
    if (tags[i]) {
      var tx = (i % COLS) * TILE + TILE / 2,
        ty = Math.floor(i / COLS) * TILE + TILE / 2 + 4,
        hot = flash && flash.set[i];
      drawTagMark(ctx, tx, ty, 1, hot);
    }
}
/* Headphones (big blinking pickups), lucky bags on the shelves and the bonus sale item. */
function drawPickups() {
  headphoneSpots.forEach(function (p) {
    if (p.got) return;
    var px = p.x * TILE + TILE / 2,
      py = p.y * TILE + TILE / 2,
      on = reduceMotion || Math.floor(clock * 4) % 2;
    ctx.fillStyle = 'rgba(127,208,255,' + (on ? 0.55 : 0.25) + ')';
    ctx.beginPath();
    ctx.arc(px, py + 2, 14, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(ctx, 'phones', px - 11, py - 10, 22);
  });
  bags.forEach(function (b) {
    if (b.state !== 'shelf') return;
    var px = b.x * TILE + TILE / 2,
      py = b.y * TILE + TILE / 2,
      bob = reduceMotion ? 0 : Math.round(Math.sin(clock * 3 + b.x) * 2);
    ctx.fillStyle =
      'rgba(255,216,74,' + (reduceMotion ? 0.35 : 0.25 + 0.15 * Math.sin(clock * 5 + b.y)) + ')';
    ctx.beginPath();
    ctx.arc(px, py + 2, 15, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(ctx, 'luck', px - 12, py - 14 + bob, 24);
  });
  // blinking for its last 2.5 seconds
  if (bonusItem && (bonusItem.t > 2.5 || reduceMotion || Math.floor(clock * 6) % 2)) {
    var px = bonusItem.x * TILE + TILE / 2,
      py = bonusItem.y * TILE + TILE / 2,
      bob = reduceMotion ? 0 : Math.round(Math.sin(clock * 4) * 2);
    ctx.fillStyle = '#1a1020';
    ctx.beginPath();
    ctx.arc(px, py + bob, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd84a';
    ctx.beginPath();
    ctx.arc(px, py + bob, 12, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(ctx, bonusItem.kind, px - 9, py - 9 + bob, 18);
  }
}
/* Everyone, back to front (the higher up the floor, the further back). */
function drawActors() {
  var actors = crowd.map(function (c) {
    return { y: c.y, c: c };
  });
  rushShoppers.forEach(function (c) {
    if (c.wait <= 0) actors.push({ y: c.y, w: c });
  });
  actors.push({ y: hero.y + 0.01, me: true });
  if (her) actors.push({ y: her.y, her: true });
  actors.sort(function (a, b) {
    return a.y - b.y;
  });
  var cheer = gameState === 'clear';
  actors.forEach(function (a) {
    if (a.me) drawHero(cheer);
    else if (a.her) drawHer(cheer);
    else if (a.w) drawRushShopper(a.w);
    else drawShopper(a.c);
  });
}
function drawHero(cheer) {
  var blink = invulnT > 0 && !reduceMotion && Math.floor(clock * 12) % 2;
  if (heroHidden) {
    worldText('zZ', hero.x * TILE + TILE / 2, hero.y * TILE - 6, '#c8a8ff', 8);
    return;
  }
  // caught: he spins
  var face = gameState === 'caught' && !reduceMotion ? Math.floor(clock * 10) % 4 : hero.face;
  if (!blink)
    drawPerson(manImg, hero.x, hero.y, face, hero.moving && gameState === 'play', hero.step, cheer);
  if (headphonesT > 0 && gameState === 'play') {
    // headphones on: a ring that shrinks as they run out, and what to do now
    var hpx = hero.x * TILE + TILE / 2,
      hpy = hero.y * TILE + TILE / 2 + 12,
      left = headphonesT / level.power,
      ending = headphonesT < 2 && !reduceMotion && Math.floor(clock * 6) % 2;
    ctx.strokeStyle = ending ? '#ffffff' : '#7fd0ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(hpx, hpy - 1, 10 + 14 * left, (10 + 14 * left) * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawIcon(ctx, 'phones', hpx - 9, hero.y * TILE - 26, 18);
    worldText(
      ending ? 'ALMOST OVER!' : 'BUMP THEM!',
      hpx,
      hero.y * TILE - 36,
      ending ? '#ffffff' : '#7fd0ff',
      8,
    );
  }
}
function drawHer(cheer) {
  // until found she waves (cheering on and off) under a blinking heart
  drawPerson(
    herImg,
    her.x,
    her.y,
    her.found ? her.face : 2,
    her.found && hero.moving,
    her.step,
    cheer || (!her.found && Math.floor(clock * 1.5) % 2 === 0),
  );
  if (!her.found && (reduceMotion || Math.floor(clock * 2) % 2))
    drawIcon(ctx, 'heart', her.x * TILE + TILE / 2 - 8, her.y * TILE - 28, 16);
}
/* What he's carrying, and how he feels about it. */
function drawCarried() {
  if (gameState === 'clear') return;
  var px = hero.x * TILE + TILE / 2,
    py = hero.y * TILE + TILE / 2;
  for (var i = 0; i < bagsHeld; i++) drawIcon(ctx, 'luck', px + 10 + i * 7, py - 4 - i * 3, 14);
  if (sweaterT > 0) {
    drawIcon(ctx, 'knit', px - 24, py - 30, 14);
    worldText('XL', px - 17, py - 34, '#ffb0b0', 6);
  }
  if (sneakersT > 0) drawIcon(ctx, 'shoes', px - 24, py - 30, 14);
}
/* Caught: what the shopper says, and stars round his head. */
function drawCaught() {
  bubble(
    KINDS[caughtBy.kind].line,
    caughtBy.x * TILE + TILE / 2,
    caughtBy.y * TILE - 22,
    '#1a1020',
  );
  for (var i = 0; i < 3; i++) {
    var an = clock * 5 + i * 2.1;
    worldText(
      '*',
      hero.x * TILE + TILE / 2 + Math.cos(an) * 12,
      hero.y * TILE - 20 + Math.sin(an) * 4,
      '#ffd84a',
      8,
    );
  }
}
/* Particles, then the floating text (kept on screen sideways). */
function drawEffects() {
  particles.forEach(function (p) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x * TILE + TILE / 2 - 1.5, p.y * TILE + TILE / 2 - 1.5, 3, 3);
  });
  ctx.globalAlpha = 1;
  popups.forEach(function (p) {
    ctx.globalAlpha = Math.min(1, (p.life - p.t) * 3);
    worldText(
      p.text,
      clamp(p.x * TILE + TILE / 2, camX + 70, camX + viewW / scale - 70),
      p.y * TILE + TILE / 2 - p.t * 18,
      p.col,
      9,
    );
  });
  ctx.globalAlpha = 1;
}
/* Screen space: a blue wash while the headphones are on (flickering as they run out), a green one as the exit
   opens. */
function drawWashes() {
  if (headphonesT > 0 && gameState === 'play') {
    ctx.fillStyle =
      'rgba(60,110,255,' +
      (headphonesT < 2 && !reduceMotion && Math.floor(clock * 6) % 2 ? 0.04 : 0.1) +
      ')';
    ctx.fillRect(0, 0, viewW, viewH);
  }
  if (exitFlashT > 0 && !reduceMotion) {
    ctx.fillStyle = 'rgba(120,255,150,' + (exitFlashT / 2.5) * 0.25 + ')';
    ctx.fillRect(0, 0, viewW, viewH);
  }
}
/* Arrows at the edge of the screen toward goals and shoppers out of view. */
function drawEdgeArrows(goals, open) {
  var pts = goals.map(function (t) {
    return { x: t[0], y: t[1], c: open ? '#8fd14f' : '#ffd84a', goal: true };
  });
  if (bonusItem) pts.push({ x: bonusItem.x, y: bonusItem.y, c: '#ffd84a', goal: true });
  crowd.forEach(function (c) {
    if (c.mode !== 'sulk')
      pts.push({ x: c.x, y: c.y, c: c.mode === 'scared' ? '#3a6aff' : KINDS[c.kind].col });
  });
  pts.forEach(function (p) {
    edgeArrow(
      (p.x * TILE + TILE / 2 - camX) * scale,
      (p.y * TILE + TILE / 2 - camY) * scale,
      p.c,
      p.goal,
    );
  });
}
/* An arrow at the edge of the screen pointing at screen point (sx, sy), if that's off screen. */
function edgeArrow(sx, sy, col, goal) {
  var m = 14; // margin
  if (sx >= 0 && sx <= viewW && sy >= 0 && sy <= viewH) return;
  var cx = viewW / 2,
    cy = viewH / 2,
    dx = sx - cx,
    dy = sy - cy,
    k = Math.min((viewW / 2 - m) / Math.abs(dx || 1e-6), (viewH / 2 - m) / Math.abs(dy || 1e-6)),
    ax = cx + dx * k,
    ay = cy + dy * k,
    an = Math.atan2(dy, dx),
    s = goal ? 11 : 8;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(an);
  ctx.fillStyle = '#1a1020';
  ctx.beginPath();
  ctx.moveTo(s + 3, 0);
  ctx.lineTo(-s, -s - 2);
  ctx.lineTo(-s, s + 2);
  ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(s, 0);
  ctx.lineTo(-s + 2, -s + 1);
  ctx.lineTo(-s + 2, s - 1);
  ctx.fill();
  ctx.restore();
}
/* The stage's goals as a strip, centred on a w x h canvas at u device pixels per pixel: tags left (counting
   down), Arielle on the street, then the exit. For the HUD and the stage card. */
function drawGoals(g, w, h, u) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.imageSmoothingEnabled = false;
  var s = Math.min(24 * u, h - 12 * u),
    gap = s * 0.45,
    list = [],
    open = exitOpen(),
    blink = reduceMotion || Math.floor(clock * 3) % 2;
  list.push({ k: 'tag', done: tagCount === 0, now: tagCount > 0, count: tagCount });
  if (her) list.push({ k: 'heart', done: her.found, now: !her.found });
  list.push({ arrow: 1 });
  list.push({ k: open ? 'exit' : 'lock', done: false, now: open });
  g.font = Math.round(10 * u) + 'px ' + FONT;
  var width = 0;
  list.forEach(function (l) {
    width += l.arrow
      ? gap + 4 * u
      : s + gap + (l.count ? g.measureText(String(l.count)).width + 4 * u : 0);
  });
  var x = (w - width) / 2,
    y = (h - s) / 2;
  list.forEach(function (l) {
    if (l.arrow) {
      g.fillStyle = '#8a7a70';
      g.beginPath();
      g.moveTo(x, y + s / 2 - 4 * u);
      g.lineTo(x + gap, y + s / 2);
      g.lineTo(x, y + s / 2 + 4 * u);
      g.fill();
      x += gap + 4 * u;
      return;
    }
    g.fillStyle = l.now && blink ? '#ffd84a' : '#000';
    g.fillRect(x - 2 * u, y - 2 * u, s + 4 * u, s + 4 * u);
    g.fillStyle = l.done ? '#3a5a2a' : '#3a2622';
    g.fillRect(x, y, s, s);
    g.globalAlpha = l.done ? 0.55 : 1;
    if (l.k === 'tag') drawTagMark(g, x + s / 2, y + s / 2, s / 10, false);
    else drawIcon(g, l.k, x + 2 * u, y + 2 * u, s - 4 * u);
    g.globalAlpha = 1;
    if (l.done) {
      g.strokeStyle = '#8fd14f';
      g.lineWidth = 3 * u;
      g.beginPath();
      g.moveTo(x + 4 * u, y + s * 0.55);
      g.lineTo(x + s * 0.42, y + s - 5 * u);
      g.lineTo(x + s - 3 * u, y + 4 * u);
      g.stroke();
    }
    x += s + gap;
    if (l.count) {
      g.fillStyle = '#ffd84a';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(String(l.count), x - gap + 4 * u, y + s / 2);
      x += g.measureText(String(l.count)).width + 4 * u;
    }
  });
}
/* The HUD bar: stage, hearts, the goals strip (drawn at full resolution on a scratch canvas) and the score. */
var scratch = document.createElement('canvas');
function drawHud() {
  var w = hudCanvas.width,
    h = hudCanvas.height,
    g = hudCtx;
  if (!w || !h) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  if (gameState === 'title' || !map) return;
  var u = dpr,
    W = w / u,
    H = h / u;
  g.setTransform(u, 0, 0, u, 0, 0);
  g.textBaseline = 'middle';
  var small = W < 520,
    fs = small ? 8 : 10;
  g.font = fs + 'px ' + FONT;
  g.textAlign = 'left';
  g.fillStyle = '#ffd84a';
  g.fillText(
    small ? 'ST' + (stage + 1) : 'STAGE ' + (stage + 1) + '/4',
    8,
    H / 2 - (small ? 8 : 0),
  );
  for (var i = 0; i < MAX_HEARTS; i++) {
    g.globalAlpha = i < hearts ? 1 : 0.25;
    drawIcon(g, 'heart', (small ? 6 : 110) + i * 15, small ? H / 2 + 2 : H / 2 - 8, 16);
  }
  g.globalAlpha = 1;
  g.textAlign = 'right';
  g.fillStyle = '#fff6e6';
  g.font = (small ? 9 : 12) + 'px ' + FONT;
  g.fillText(String(score).padStart(6, '0'), W - 52, H / 2);
  var left = small ? 56 : 164,
    right = W - (small ? 114 : 140),
    gw = right - left;
  var cw = Math.max(1, Math.round(gw * u)),
    ch = Math.round(H * u);
  if (scratch.width !== cw) scratch.width = cw;
  if (scratch.height !== ch) scratch.height = ch;
  drawGoals(scratch.getContext('2d'), cw, ch, u);
  g.drawImage(scratch, left, 0, gw, H);
}

/* ---------- what's what ----------
   Every marker on the floor has a picture (drawn as in the game) and a few words: in the key on the title
   screen and stage cards, in the goal bar, and floating over it the first time it comes into view in a run. */
var elGoalbar = document.getElementById('goalbar');
/* A price tag as on the floor, centred on (cx, cy), u pixels per floor pixel. */
function drawTagMark(g, cx, cy, u, hot) {
  g.fillStyle = '#1a1020';
  g.fillRect(cx - 3 * u, cy - 3 * u, 6 * u, 6 * u);
  g.fillStyle = hot ? '#ff5aa0' : '#ffd84a';
  g.fillRect(cx - 2 * u, cy - 2 * u, 4 * u, 4 * u);
  g.fillStyle = '#fff6c0';
  g.fillRect(cx - 2 * u, cy - 2 * u, 2 * u, 2 * u);
}
/* A tile of floor with a tint, for the key's pictures. */
function keyTile(g, tint) {
  g.fillStyle = '#e8c896';
  g.fillRect(0, 0, TILE, TILE);
  g.fillStyle = '#d8b480';
  g.fillRect(0, TILE - 2, TILE, 2);
  g.fillRect(TILE - 2, 0, 2, TILE);
  if (tint) {
    g.fillStyle = tint;
    g.fillRect(2, 2, TILE - 4, TILE - 4);
  }
}
function keyGlow(g, col) {
  g.fillStyle = col;
  g.beginPath();
  g.arc(16, 17, 14, 0, Math.PI * 2);
  g.fill();
}
var MARKS = {
  tag: {
    label: 'PRICE TAG: pick up all',
    draw: function (g) {
      keyTile(g);
      drawTagMark(g, 16, 16, 2.4, false);
    },
  },
  her: {
    label: 'ARIELLE: find her',
    draw: function (g) {
      keyTile(g);
      drawIcon(g, 'heart', 5, 5, 22);
    },
  },
  exit: {
    label: 'EXIT: opens once tags are gone',
    tip: function () {
      return map.exitLabel + (exitOpen() ? ' IS OPEN: GO!' : ': OPENS ONCE TAGS ARE GONE');
    },
    draw: function (g) {
      keyTile(g, 'rgba(255,90,90,.45)');
      drawIcon(g, 'lock', 7, 6, 18);
    },
  },
  phones: {
    label: 'HEADPHONES: scare shoppers',
    draw: function (g) {
      keyTile(g);
      keyGlow(g, 'rgba(127,208,255,.6)');
      drawIcon(g, 'phones', 5, 6, 22);
    },
  },
  luck: {
    label: 'LUCKY BAG: grab, then pay',
    draw: function (g) {
      keyTile(g);
      keyGlow(g, 'rgba(255,216,74,.45)');
      drawIcon(g, 'luck', 4, 3, 24);
    },
  },
  till: {
    label: 'TILL: pay for bags here',
    draw: function (g) {
      keyTile(g, 'rgba(140,220,90,.6)');
      drawIcon(g, 'coin', 7, 7, 18);
    },
  },
  warp: {
    label: 'SHORTCUT: step in',
    draw: function (g) {
      keyTile(g, 'rgba(170,120,255,.5)');
      g.fillStyle = '#1a1020';
      g.beginPath();
      g.moveTo(26, 16);
      g.lineTo(10, 6);
      g.lineTo(10, 26);
      g.fill();
      g.fillStyle = '#e0ccff';
      g.beginPath();
      g.moveTo(22, 16);
      g.lineTo(12, 10);
      g.lineTo(12, 22);
      g.fill();
    },
  },
  bonus: {
    label: 'BONUS ITEM: grab it fast',
    draw: function (g) {
      keyTile(g);
      g.fillStyle = '#1a1020';
      g.beginPath();
      g.arc(16, 16, 14, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffd84a';
      g.beginPath();
      g.arc(16, 16, 12, 0, Math.PI * 2);
      g.fill();
      drawIcon(g, 'tee', 7, 7, 18);
    },
  },
};
// pictures that aren't markers of their own: the exit once it's open
var EXTRA_PICS = {
  exitOpen: function (g) {
    keyTile(g, 'rgba(80,220,120,.6)');
    drawIcon(g, 'exit', 5, 5, 22);
  },
};
var markPics = {};
/* Marker k's picture, as an image URL. */
function markPic(k) {
  if (!markPics[k]) {
    var c = document.createElement('canvas');
    c.width = c.height = TILE * 2;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.scale(2, 2);
    if (MARKS[k]) MARKS[k].draw(g);
    else EXTRA_PICS[k](g);
    markPics[k] = c.toDataURL();
  }
  return markPics[k];
}
function markImg(k) {
  return '<img alt="" src="' + markPic(k) + '">';
}
function keyHtml(kinds) {
  return kinds
    .map(function (k) {
      return '<div>' + markImg(k) + '<span>' + MARKS[k].label + '</span></div>';
    })
    .join('');
}
document.getElementById('titleKey').innerHTML = keyHtml([
  'tag',
  'exit',
  'phones',
  'luck',
  'till',
  'warp',
  'bonus',
  'her',
]);

/* The goal bar: what to do next, in words. */
var goalbarHtml = '';
function updateGoalbar() {
  if (!map || gameState === 'title' || gameState === 'over') return;
  var open = exitOpen(),
    html;
  if (open) html = markImg('exitOpen') + '<span>' + map.exitLabel + ' OPEN: RUN!</span>';
  else {
    var parts = [];
    if (tagCount)
      parts.push(
        markImg('tag') + '<span>' + tagCount + ' TAG' + (tagCount === 1 ? '' : 'S') + '</span>',
      );
    if (her && !her.found) parts.push(markImg('her') + '<span>FIND ARIELLE</span>');
    html =
      parts.join('<span>+</span>') +
      '<span>THEN</span>' +
      markImg('exit') +
      '<span>' +
      map.exitLabel +
      '</span>';
  }
  if (bagsHeld)
    html +=
      '<span class="bags">' +
      markImg('till') +
      ' PAY: ' +
      bagsHeld +
      ' BAG' +
      (bagsHeld === 1 ? '' : 'S') +
      '</span>';
  if (html === goalbarHtml) return;
  goalbarHtml = html;
  elGoalbar.innerHTML = html;
  elGoalbar.classList.toggle('open', open);
}

/* First sightings: the first time each kind of marker is on screen in a run, it's ringed and named for a few
   seconds, one at a time. */
var seenMarks = {},
  markTip = null, // { k, x, y, t } while one is named
  markTipGap = 0; // seconds before the next
function onScreen(x, y) {
  var px = (x * TILE + TILE / 2 - camX) * scale,
    py = (y * TILE + TILE / 2 - camY) * scale;
  return px > 24 && px < viewW - 24 && py > 40 && py < viewH - 24;
}
/* The first of tiles ts on screen, or null. */
function firstOnScreen(ts) {
  for (var t of ts) if (onScreen(t[0], t[1])) return t;
  return null;
}
function markSpot(k) {
  if (k === 'tag') {
    var best = null,
      bd = 1e9;
    for (var i = 0; i < TILE_COUNT; i++) {
      if (!tags[i]) continue;
      var x = i % COLS,
        y = Math.floor(i / COLS),
        d = Math.abs(x - hero.x) + Math.abs(y - hero.y);
      if (d > 0.5 && d < bd && onScreen(x, y)) {
        bd = d;
        best = [x, y];
      }
    }
    return best;
  }
  if (k === 'her') return her && !her.found ? firstOnScreen([[her.x, her.y]]) : null;
  if (k === 'exit') return firstOnScreen(tilesOf('E'));
  if (k === 'phones')
    return firstOnScreen(
      headphoneSpots
        .filter(function (p) {
          return !p.got;
        })
        .map(function (p) {
          return [p.x, p.y];
        }),
    );
  if (k === 'luck')
    return firstOnScreen(
      bags
        .filter(function (b) {
          return b.state === 'shelf';
        })
        .map(function (b) {
          return [b.x, b.y];
        }),
    );
  if (k === 'till') return stage < LAST_STAGE ? firstOnScreen(tilesOf('C')) : null;
  if (k === 'warp')
    return firstOnScreen(
      warpEnds.map(function (w) {
        return [w.x, w.y];
      }),
    );
  return bonusItem ? firstOnScreen([[bonusItem.x, bonusItem.y]]) : null;
}
function updateMarkTip(dt) {
  if (markTip) {
    markTip.t -= dt;
    // a tag picked up while it's named: that's the point made
    if (markTip.k === 'tag' && !tags[markTip.y * COLS + markTip.x])
      markTip.t = Math.min(markTip.t, 0.4);
    if (markTip.t <= 0) {
      markTip = null;
      markTipGap = 0.6;
    }
    return;
  }
  if (markTipGap > 0) {
    markTipGap -= dt;
    return;
  }
  for (var k in MARKS) {
    if (seenMarks[k]) continue;
    var at = markSpot(k);
    if (!at) continue;
    seenMarks[k] = true;
    markTip = { k: k, x: at[0], y: at[1], t: 3 };
    return;
  }
}
function drawMarkTip() {
  if (!markTip) return;
  var m = MARKS[markTip.k],
    px = markTip.x * TILE + TILE / 2,
    py = markTip.y * TILE + TILE / 2,
    r = 17 + (reduceMotion ? 0 : 3 * Math.sin(clock * 8));
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1a1020';
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#fff6e6';
  ctx.stroke();
  bubble(m.tip ? m.tip() : m.label.toUpperCase(), px, py - r + 4, '#1a1020');
}

/* ---------- input ----------
   Tap or click where he should go: he walks there along the shortest way. The arrow pad and the arrow keys
   say which way he should go next, as in the maze-chase classic, and drop any tapped route. */
var tapMark = null; // where the last tap landed, for a little ripple
function setWant(dx, dy) {
  if (!hero) return;
  hero.route = null;
  hero.target = null;
  hero.want = [dx, dy];
}
view.addEventListener('pointerdown', function (e) {
  if (gameState === 'card') {
    dismissCard();
    return;
  }
  if (gameState !== 'play' || !hero) return;
  initAudio();
  var r = view.getBoundingClientRect(),
    wx = (e.clientX - r.left) / scale + camX,
    wy = (e.clientY - r.top) / scale + camY;
  // his sprite stands a little above his tile: aim at the tile under the finger
  walkTo(Math.floor(wx / TILE), Math.floor(wy / TILE));
  tapMark = { x: wx, y: wy, t: 0 };
});
/* The arrow pad: anywhere on it (gaps and margin included) counts, by the angle from its centre, and sliding
   the thumb round it turns him, as on a real d-pad. Its touches never reach the floor behind it. */
var padButtons = {};
Array.prototype.forEach.call(pad.querySelectorAll('button'), function (b) {
  padButtons[b.getAttribute('data-d')] = b;
});
var padPointer = null, // the finger on the pad
  padDir = null; // the arrow it's on, as 'dx,dy'
function padAt(e) {
  var r = pad.getBoundingClientRect(),
    dx = e.clientX - (r.left + r.width / 2),
    dy = e.clientY - (r.top + r.height / 2);
  if (Math.abs(dx) + Math.abs(dy) < r.width * 0.08) return; // dead centre: keep the last arrow
  var d = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)],
    key = d.join(',');
  if (key === padDir) return;
  if (padDir) padButtons[padDir].classList.remove('down');
  padDir = key;
  padButtons[key].classList.add('down');
  setWant(d[0], d[1]);
}
function padRelease() {
  if (padDir) padButtons[padDir].classList.remove('down');
  padPointer = null;
  padDir = null;
}
pad.addEventListener('pointerdown', function (e) {
  e.preventDefault();
  e.stopPropagation();
  initAudio();
  if (gameState === 'card') {
    dismissCard();
    return;
  }
  if (gameState !== 'play') return;
  padRelease();
  padPointer = e.pointerId;
  try {
    pad.setPointerCapture(e.pointerId);
  } catch {
    /* the finger is already gone: this press is all there is */
  }
  padAt(e);
});
pad.addEventListener('pointermove', function (e) {
  if (e.pointerId === padPointer) padAt(e);
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) {
  pad.addEventListener(ev, function (e) {
    if (e.pointerId === padPointer) padRelease();
  });
});
// arrows and WASD
var KEYS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  W: [0, -1],
  S: [0, 1],
  A: [-1, 0],
  D: [1, 0],
};
window.addEventListener('keydown', function (e) {
  var k = e.key;
  if (KEYS[k]) {
    e.preventDefault();
    if (gameState === 'card') {
      dismissCard();
      return;
    }
    setWant(KEYS[k][0], KEYS[k][1]);
    return;
  }
  if (k === ' ' || k === 'Enter') {
    e.preventDefault();
    if (e.repeat) return;
    if (gameState === 'title') startGame();
    else if (gameState === 'card') dismissCard();
    else if (gameState === 'over') startGame();
  } else if (k === 'm' || k === 'M') toggleMute();
});

/* ---------- buttons, and off we go ---------- */
// M toggles the sound too (see keydown above)
var toggleMute = muteButton(document.getElementById('mute'));
onLevelPick(LEVELS, function (picked) {
  level = picked;
  startGame();
});
document.getElementById('go').addEventListener('click', function (e) {
  e.stopPropagation();
  dismissCard();
});
document.getElementById('levels').addEventListener('click', function () {
  map = null;
  setState('title');
  elOver.hidden = true;
  elTitle.hidden = false;
});
document.getElementById('again').addEventListener('click', startGame);
window.addEventListener('resize', padLayout);
padLayout();
startLoop(update, draw, { pauseWhenHidden: true });
