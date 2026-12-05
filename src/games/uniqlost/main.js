// uniqlost: game code. Built into one inline script by tools/build-games.mjs.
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
} from './assets.js';

/* ---------- the world ----------
   A 38x20 grid of 32px tiles laid over the store map's own floor tiles. Positions are in tiles: (3,5) is the centre
   of column 3, row 5. Grid legend (tools/uniqlost_maps.json): '#' blocked, '.' floor, 'S' start, 'E' exit, 'C' till
   (plain floor here), 'H' fitting-room booth (only he fits), 'A' where Arielle may wait (street).
   warps: pairs of tiles joined by an escalator or a passage through the edge of the floor. Each end names the way
   you walk to go in; you come out of the other end. */
var T = 32,
  COLS = 38,
  ROWS = 20,
  WW = COLS * T,
  WH = ROWS * T,
  N = COLS * ROWS,
  MAXSCORE = 200000,
  PAR = 150;
/*MAPS*/ var MAPS = [
  {
    id: 's1',
    exitLabel: 'EXIT',
    grid: [
      '######################################',
      '######################################',
      '####.S...........................#####',
      '####..###.###..###..###..###.###.#####',
      '####..###.###..###..###..###.###.#####',
      '..CC...............................H.H',
      '.........#.##.......###..###.#.###....',
      '#.....##.#.##..###..###..###.#.#######',
      '#....###.#.##..###..###..###.#.#######',
      '.....###..............................',
      '.....###.#.##..###..###..####..#......',
      '.....###.#.##..###..###..####..#.#....',
      '#...####.#.##..###..###..####..#.#####',
      '##..####.#.##..###..###..####..#..####',
      '##..####.#.##..###..###..####..#..####',
      '#####.............................####',
      '..###.#..#.##.####..####..#.##.#.C####',
      '..###.#..#.##.####..####..#.##.#.C####',
      '#.###.#..#.##.####EE####..#.##.#..####',
      '#.............####EE####..........####',
    ],
    staff: [
      [13, 9],
      [30, 5],
      [8, 15],
      [30, 15],
    ],
    power: [
      [1, 6],
      [36, 9],
      [1, 19],
      [32, 19],
    ],
    shelves: [
      { at: [7, 5], kind: 'knit' },
      { at: [11, 5], kind: 'jacket' },
      { at: [18, 3], kind: 'tee' },
      { at: [24, 4], kind: 'ut' },
      { at: [32, 3], kind: 'jeans' },
      { at: [24, 7], kind: 'knit' },
      { at: [13, 12], kind: 'jacket' },
      { at: [16, 9], kind: 'tee' },
      { at: [29, 12], kind: 'socks' },
      { at: [5, 17], kind: 'kids' },
      { at: [27, 17], kind: 'jacket' },
      { at: [36, 10], kind: 'bag' },
    ],
    warps: [[[0, 9, 'L'], [37, 9, 'R'], '']],
  },
  {
    id: 's2a',
    exitLabel: 'ELEVATOR',
    grid: [
      '######################################',
      '######################################',
      '##########...............##H#H#HH#####',
      '##########.###.###..###..#........####',
      '##########.###.###..###..#........#H#H',
      '.........#.................##.###.....',
      '..##..##.#.##.......###.............##',
      '#.##..##.#.##..###..###.#########.####',
      '#........#.##..###..###.#########.####',
      '....####................#########.....',
      '....####...##..###..###.#########.....',
      '....####.#.##..###..###.###.EE.##.....',
      '#........#.##..###..###.###....##....#',
      '#...####.#.##..###..###.##.....##.####',
      '....####.#.##..###..###...........####',
      '.S.......................########.####',
      '..CC..C..C..C.####..#############....#',
      '####.###########......###......##.##.#',
      '####.#############..#####..##..##.##.#',
      '..............####..#####..##........#',
    ],
    staff: [
      [14, 2],
      [33, 6],
      [13, 13],
      [29, 13],
    ],
    power: [
      [1, 5],
      [37, 9],
      [0, 19],
      [36, 19],
    ],
    shelves: [
      { at: [4, 5], kind: 'ut' },
      { at: [14, 3], kind: 'jacket' },
      { at: [23, 3], kind: 'tee' },
      { at: [13, 7], kind: 'knit' },
      { at: [8, 10], kind: 'knit' },
      { at: [3, 13], kind: 'tee' },
      { at: [18, 11], kind: 'jacket' },
      { at: [23, 12], kind: 'jeans' },
      { at: [26, 17], kind: 'tee' },
      { at: [36, 16], kind: 'kids' },
      { at: [29, 18], kind: 'kids' },
    ],
    warps: [
      [[24, 6, 'D'], [24, 14, 'U'], 'ESCALATOR'],
      [[31, 6, 'D'], [31, 14, 'U'], 'ESCALATOR'],
      [[0, 9, 'L'], [37, 9, 'R'], ''],
    ],
  },
  {
    id: 's2b',
    exitLabel: 'EXIT',
    grid: [
      '######################################',
      '######################################',
      '####......##################......####',
      '####..###...###########..###.###.S####',
      '####..###...###########..###.###..####',
      '............###########..............#',
      '...........#...CC.CC..#..###.###..##.#',
      '#..........##########.#..###.###..##.#',
      '###.####.....................###.....#',
      '.....#...........................#####',
      '.....#....###..###..###..#####...#####',
      '.....#....###..###..###..#####...#####',
      '#..#.###.................#####...#####',
      '#.........###..###..###...............',
      '########..###..###..###..###########..',
      '########.................###########..',
      '########........#....#...#####.##.##..',
      '########..###...#....#...#####.##.##..',
      '#H#H##H##.###..##EEEE##..#####.##.##.#',
      '...............##EEEE##..............#',
    ],
    staff: [
      [9, 3],
      [24, 8],
      [9, 15],
      [33, 17],
    ],
    power: [
      [4, 2],
      [36, 8],
      [1, 11],
      [37, 17],
    ],
    shelves: [
      { at: [9, 4], kind: 'tee' },
      { at: [28, 2], kind: 'jacket' },
      { at: [32, 4], kind: 'knit' },
      { at: [24, 7], kind: 'tee' },
      { at: [28, 6], kind: 'ut' },
      { at: [13, 10], kind: 'knit' },
      { at: [18, 13], kind: 'jeans' },
      { at: [23, 10], kind: 'jacket' },
      { at: [32, 11], kind: 'shoes' },
      { at: [30, 17], kind: 'jeans' },
      { at: [9, 17], kind: 'jacket' },
      { at: [36, 15], kind: 'jacket' },
    ],
    warps: [[[0, 5, 'L'], [37, 13, 'R'], '']],
  },
  {
    id: 's3a',
    exitLabel: 'ELEVATOR',
    grid: [
      '######################################',
      '######################################',
      '##########...............#############',
      '##########.###.###..###..########.####',
      '##########.###.###..###..#.##..##.##.#',
      '...#######...............#.##..##.##.#',
      '...#######.##.......###..............#',
      '#..#######.##..###..###.##############',
      '#..#H#H#H#.##..###..###.##############',
      '........................##############',
      '...##.###..##..###..###.##..EE.##..##.',
      '..########.##..###..###.###.#####..##.',
      '##########.##..###..###.###.#####.....',
      '##########.##..###..###.##..#####.####',
      '#####H#H##.##..###..###...........####',
      '...##....#...............########.####',
      '...C..C..C..C.###....############.####',
      '####.###########.....####......##.##C#',
      '####.###########.....####..##..##.##.#',
      '..............####..#####..##.....S..#',
    ],
    staff: [
      [10, 5],
      [10, 15],
      [30, 6],
      [26, 14],
    ],
    power: [
      [2, 5],
      [36, 4],
      [2, 19],
      [37, 12],
    ],
    shelves: [
      { at: [10, 3], kind: 'jacket' },
      { at: [14, 4], kind: 'tee' },
      { at: [10, 12], kind: 'tee' },
      { at: [14, 11], kind: 'knit' },
      { at: [19, 12], kind: 'jeans' },
      { at: [23, 11], kind: 'jacket' },
      { at: [29, 5], kind: 'kids' },
      { at: [34, 11], kind: 'ut' },
      { at: [27, 14], kind: 'socks' },
      { at: [29, 17], kind: 'tee' },
      { at: [36, 18], kind: 'kids' },
    ],
    warps: [
      [[24, 6, 'D'], [24, 14, 'U'], 'ESCALATOR'],
      [[31, 6, 'D'], [31, 14, 'U'], 'ESCALATOR'],
      [[0, 10, 'L'], [37, 10, 'R'], ''],
    ],
  },
  {
    id: 's3b',
    exitLabel: 'ESCALATOR',
    grid: [
      '######################################',
      '######################################',
      '####......############################',
      '#####.###.#############..E############',
      '#####.###.#############..E############',
      '#.###.....#############...........###.',
      '#.###.###.#############..###.###..###.',
      '#.###.###.##.........##..###.###..###.',
      '#............................###......',
      '#.###.##.........................#####',
      '#.###.##..###..###..###..####....#####',
      '#.###.##..###..###..###..####....#####',
      '..............#CCC.####..####....#####',
      '..........###..###..###...............',
      '########..###..###..###..############.',
      '########.................############.',
      '########........#....#...#####.##.##..',
      '#...S.....###...#....#...#####.##.##..',
      '#.#..#..#.###..##....##..#####.##.##.#',
      '#.#..#..#......##....##..............#',
    ],
    staff: [
      [9, 3],
      [33, 7],
      [14, 15],
      [30, 19],
    ],
    power: [
      [5, 2],
      [37, 5],
      [1, 12],
      [36, 19],
    ],
    shelves: [
      { at: [5, 3], kind: 'tee' },
      { at: [5, 6], kind: 'ut' },
      { at: [9, 10], kind: 'knit' },
      { at: [6, 17], kind: 'kids' },
      { at: [11, 16], kind: 'jacket' },
      { at: [33, 16], kind: 'jeans' },
      { at: [36, 16], kind: 'jacket' },
      { at: [28, 7], kind: 'knit' },
      { at: [27, 13], kind: 'tee' },
      { at: [32, 11], kind: 'bag' },
      { at: [32, 7], kind: 'jacket' },
      { at: [23, 11], kind: 'knit' },
    ],
    warps: [[[0, 13, 'L'], [37, 13, 'R'], '']],
  },
  {
    id: 's4',
    exitLabel: 'METRO / BUS',
    grid: [
      '######################################',
      '######################################',
      '######################################',
      '######################################',
      '######################################',
      '#.........#...S...#####.....##########',
      '#.###.###...........###.....##########',
      '#.###.###...................##########',
      '#.###A###...............#......#######',
      '##........########......##############',
      '##################.......#############',
      '##################.......#############',
      '############............##########.###',
      '###################.....#.EEE.#...A..#',
      '###################.............######',
      '########........A..............EE.....',
      '########..............#.....#.###.....',
      '################......################',
      '######################################',
      '######################################',
    ],
    staff: [
      [6, 9],
      [27, 6],
      [9, 16],
      [36, 15],
    ],
    power: [
      [1, 8],
      [30, 8],
      [8, 15],
      [37, 16],
    ],
    shelves: [
      { at: [1, 5], kind: 'ut' },
      { at: [5, 7], kind: 'bag' },
      { at: [12, 8], kind: 'tee' },
      { at: [16, 8], kind: 'bag' },
      { at: [13, 12], kind: 'tee' },
      { at: [16, 12], kind: 'shoes' },
      { at: [21, 7], kind: 'ut' },
      { at: [23, 6], kind: 'ut' },
      { at: [35, 13], kind: 'shoes' },
      { at: [11, 15], kind: 'bag' },
    ],
    warps: [[[1, 5, 'U'], [37, 16, 'R'], '']],
  },
]; /*END MAPS*/
var STAGE_MAPS = [[0], [1, 2], [3, 4], [5]]; // stages 2 and 3 have two layouts each: one is picked per run

function img(src) {
  var i = new Image();
  i.src = src;
  return i;
}
function ok(i) {
  return i.complete && i.naturalWidth > 1;
}
/* sprites (built by tools/build_uniqlost.py from art/sheets/): man and her 60x92 frames at 2x: front, step, right,
   left, back, cheer;  crowd 68x80 at the map's own scale: greeter, bargain hunter, cart guy, lost tourist */
var manImg = img(MAN_IMG),
  herImg = img(HER_IMG),
  crowdImg = img(CROWD_IMG);
var bg0Img = img(BG0_IMG),
  bg1Img = img(BG1_IMG),
  bg2Img = img(BG2_IMG),
  bg3Img = img(BG3_IMG),
  bg4Img = img(BG4_IMG),
  bg5Img = img(BG5_IMG);
var BGS = [bg0Img, bg1Img, bg2Img, bg3Img, bg4Img, bg5Img];

var cv = document.getElementById('game'),
  ctx = cv.getContext('2d');
var hudCv = document.getElementById('hud'),
  hx = hudCv.getContext('2d');
var view = document.getElementById('view'),
  pad = document.getElementById('pad');
var elTitle = document.getElementById('title'),
  elCard = document.getElementById('card'),
  elOver = document.getElementById('over');
var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
function pick(a) {
  return a[Math.floor(Math.random() * a.length)];
}
function rnd(a, b) {
  return a + Math.random() * (b - a);
}
function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
var FONT = '"Press Start 2P",monospace';

/* ---------- pixel icons ---------- */
var ICONS = {
  tee: [
    '.kk....kk.',
    'kmmk..kmmk',
    'kmmmkkmmmk',
    'kmmmmmmmmk',
    '.kkmmmmkk.',
    '..kmmmmk..',
    '..kmmmmk..',
    '..kmmmmk..',
    '..kmmmmk..',
    '..kkkkkk..',
  ],
  ut: [
    '.kk....kk.',
    'kmmk..kmmk',
    'kmmmkkmmmk',
    'kmmmmmmmmk',
    '.kkmrrmkk.',
    '..krwwrk..',
    '..kmrrmk..',
    '..kmmmmk..',
    '..kmmmmk..',
    '..kkkkkk..',
  ],
  knit: [
    '.kkk..kkk.',
    'kmmmkkmmmk',
    'kmmmmmmmmk',
    'kmddddddmk',
    'kmkmmmmkmk',
    'kmkddddkmk',
    'kmkmmmmkmk',
    'kdkmmmmkdk',
    'kkkddddkkk',
    '..kkkkkk..',
  ],
  jacket: [
    '..kkkkkk..',
    '.kmmwwmmk.',
    'kmmmwmmmmk',
    'kddmwmmddk',
    'kmmmwmmmmk',
    'kddmwmmddk',
    'kmmmwmmmmk',
    'kddmwmmddk',
    'kmmmwmmmmk',
    'kkkkkkkkkk',
  ],
  jeans: [
    '.kkkkkkkk.',
    '.kmmmmmmk.',
    '.kmwmmwmk.',
    '.kmmmmmmk.',
    '.kmmkkmmk.',
    '.kmmkkmmk.',
    '.kmmkkmmk.',
    '.kmmkkmmk.',
    '.kddkkddk.',
    '.kkkkkkkk.',
  ],
  socks: [
    '.kkk......',
    '.kwk......',
    '.kmk..kkk.',
    '.kmk..kwk.',
    '.kmk..kmk.',
    'kmmk..kmk.',
    'kmdk.kmmk.',
    'kkk..kmdk.',
    '.....kkk..',
    '..........',
  ],
  kids: [
    '..........',
    '..kk..kk..',
    '.kmmkkmmk.',
    '.kmmmmmmk.',
    '..kmwwmk..',
    '..kmmmmk..',
    '..kmmmmk..',
    '..kmkkmk..',
    '..kk..kk..',
    '..........',
  ],
  bag: [
    '...kkkk...',
    '..k....k..',
    '..k....k..',
    '.kkkkkkkk.',
    '.kmmmmmmk.',
    '.kmrrrrmk.',
    '.kmrwwrmk.',
    '.kmrrrrmk.',
    '.kmmmmmmk.',
    '.kkkkkkkk.',
  ],
  shoes: [
    '..........',
    '..........',
    '.kkk......',
    '.kmmk.....',
    '.kmmmkkk..',
    '.kmmmmmmk.',
    'kmmwwmmmmk',
    'krrrrrrrrk',
    'kkkkkkkkkk',
    '..........',
  ],
  phones: [
    '..kkkkkk..',
    '.kmmmmmmk.',
    'km......mk',
    'k........k',
    'k........k',
    'kkk....kkk',
    'krrk..krrk',
    'krrk..krrk',
    'kkkk..kkkk',
    '..........',
  ],
  coin: [
    '..........',
    '...kkkk...',
    '..kyyyyk..',
    '.kywyyyyk.',
    '.kywyyyyk.',
    '.kyyyyyyk.',
    '.kyyyyyyk.',
    '..kyyyyk..',
    '...kkkk...',
    '..........',
  ],
  exit: [
    'kkkkkkkk..',
    'kmmmmmmk..',
    'kmmmmmmk..',
    'kmmmmmmkk.',
    'kmmmwmmmwk',
    'kmmmmmmkk.',
    'kmmmmmmk..',
    'kmmmmmmk..',
    'kmmmmmmk..',
    'kkkkkkkk..',
  ],
  heart: [
    '..........',
    '.kk...kk..',
    'krrk.krrk.',
    'krwrkrrrk.',
    'krrrrrrrk.',
    '.krrrrrk..',
    '..krrrk...',
    '...krk....',
    '....k.....',
    '..........',
  ],
  luck: [
    '...kkkk...',
    '..kyyyyk..',
    '.kkkkkkkk.',
    'krrrrrrrrk',
    'krrwwwwrrk',
    'krrwrrwrrk',
    'krrwwwwrrk',
    'krrrrrrrrk',
    'krrrrrrrrk',
    'kkkkkkkkkk',
  ],
  star: [
    '....kk....',
    '...kyyk...',
    'kkkkyykkkk',
    'kyyyyyyyyk',
    '.kyyyyyyk.',
    '..kyyyyk..',
    '.kyykkyyk.',
    '.kyk..kyk.',
    '.kk....kk.',
    '..........',
  ],
  lock: [
    '...kkkk...',
    '..k....k..',
    '..k....k..',
    '.kkkkkkkk.',
    '.kyyyyyyk.',
    '.kyykkyyk.',
    '.kyykkyyk.',
    '.kyyyyyyk.',
    '.kkkkkkkk.',
    '..........',
  ],
};
var ICOL = {
  tee: '#7fc8ff',
  ut: '#ffffff',
  knit: '#e23b4e',
  jacket: '#3a4c90',
  jeans: '#4a78c8',
  socks: '#c8c8d0',
  kids: '#ffd84a',
  bag: '#e8d2a8',
  shoes: '#ffffff',
  phones: '#ffffff',
  coin: '#ffd84a',
  exit: '#4fbf6f',
  heart: '#ff5a7a',
  lock: '#ffd84a',
  luck: '#e23b4e',
  star: '#ffd84a',
};
var INAME = {
  tee: 'AIRISM TEE',
  ut: 'UT TEE',
  knit: 'HEATTECH',
  jacket: 'PUFFER',
  jeans: 'JEANS',
  socks: 'SOCKS',
  kids: 'KIDS TEE',
  bag: 'TOTE BAG',
  shoes: 'SNEAKERS',
};
var iconCache = {};
function shade(hex, f) {
  var n = parseInt(hex.slice(1), 16),
    r = n >> 16,
    g = (n >> 8) & 255,
    b = n & 255;
  return 'rgb(' + Math.round(r * f) + ',' + Math.round(g * f) + ',' + Math.round(b * f) + ')';
}
function icon(k) {
  if (iconCache[k]) return iconCache[k];
  var c = document.createElement('canvas');
  c.width = 10;
  c.height = 10;
  var x = c.getContext('2d'),
    rows = ICONS[k],
    m = ICOL[k];
  var pal = {
    k: '#1a1020',
    m: m,
    d: shade(m, 0.68),
    w: '#ffffff',
    r: '#e23b4e',
    g: '#7f8a96',
    y: '#ffd84a',
  };
  for (var j = 0; j < 10; j++)
    for (var i = 0; i < 10; i++) {
      var ch = rows[j][i];
      if (ch !== '.') {
        x.fillStyle = pal[ch];
        x.fillRect(i, j, 1, 1);
      }
    }
  return (iconCache[k] = c);
}
function drawIcon(g, k, x, y, s) {
  g.imageSmoothingEnabled = false;
  g.drawImage(icon(k), x, y, s, s);
}

/* ---------- audio ---------- */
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
var tickT = 0,
  tagFlip = 0,
  sirenT = 0;
var sfx = {
  tag: function () {
    if (tickT > 0) return;
    tickT = 0.09;
    tagFlip ^= 1;
    beep(tagFlip ? 520 : 400, 0.06, 'triangle', 0.05, tagFlip ? 160 : -120);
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
  siren: function (scared) {
    if (sirenT > 0) return;
    sirenT = scared ? 0.22 : 0.42;
    if (scared) {
      beep(240, 0.18, 'triangle', 0.018, 120);
    } else {
      beep(330, 0.36, 'sine', 0.012, 110);
    }
  },
};

/* ---------- levels ----------
   chasers per stage, their speed (tiles/s, +0.2 each stage), how long the headphones last */
var LEVELS = [
    { n: 'WEEKDAY', m: 1, crowd: [2, 3, 4, 4], speed: 3.4, power: 8 },
    { n: 'WEEKEND', m: 1.5, crowd: [3, 4, 4, 4], speed: 3.9, power: 6.5 },
    { n: 'SALE DAY', m: 2, crowd: [4, 4, 4, 4], speed: 4.4, power: 5 },
  ],
  LV = LEVELS[0];
var HERO_SPEED = 5.4;
var KINDS = [
  { name: 'GREETER', col: '#ff4a5a', line: 'Irasshaimase! Try this on!', face: -1 },
  { name: 'BARGAIN HUNTER', col: '#ff7ad0', line: 'Those headphones are MINE!', face: 0 },
  { name: 'CART GUY', col: '#ffa030', line: 'Coming through!', face: 1 },
  { name: 'LOST TOURIST', col: '#5ac8ff', line: 'Sumimasen! Which way is out?', face: 1 },
];
// scatter and chase: every so often the crowd drifts off to its own corner of the floor, then hunts again
var PHASES = [
  ['scatter', 6],
  ['chase', 20],
  ['scatter', 6],
  ['chase', 20],
  ['scatter', 4],
  ['chase', 1e9],
];
var BONUS_AT = [70, 170],
  BONUS_PTS = [500, 800, 1200, 2000];
/* the New Year sale: sealed lucky bags (fukubukuro) with a surprise inside, a rush of shoppers when the doors open,
   and flash sales on one aisle at a time */
var BAG_KINDS = [
  { k: 'phones', name: 'HEADPHONES!', w: 3 },
  { k: 'speed', name: 'SNEAKERS! ZOOM', w: 2.5 },
  { k: 'heart', name: 'SPARE HEART!', w: 1.5 },
  { k: 'dud', name: 'XL SWEATER... HEAVY', w: 3 },
];
var BAG_PAY = 800,
  RUSH_AT = [30, 25, 20],
  RUSH_N = [4, 5, 6],
  FLASH_FIRST = 22,
  FLASH_EVERY = 32,
  FLASH_LEN = 12;
var STARS = ['NO HITS', 'PAY FOR ALL 3 LUCKY BAGS', 'CLEAR IN UNDER 2:30', 'NO HITS'];

/* ---------- state ---------- */
var state = 'title',
  stageI = 0,
  map = null,
  grid = null,
  score = 0,
  hearts = 3,
  best = 0,
  stageT = 0,
  runT = 0;
var bags = [],
  held = 0,
  paidStage = 0,
  bagLog = [],
  rushT = 0,
  rushed = false,
  walkers = [],
  flash = null,
  flashT = 0,
  speedT = 0,
  slowT = 0,
  hitStage = false,
  stars = [],
  clogT = 0;
var tags = null,
  tagCount = 0,
  tagTotal = 0,
  eaten = 0,
  powers = [],
  bonus = null,
  bonusGot = [],
  her = null,
  closed = {},
  hideT = 0,
  hidden = false,
  warps = [],
  warpAt = {},
  corners = [];
var hero = null,
  crowd = [],
  pops = [],
  parts = [],
  phaseI = 0,
  phaseT = 0,
  powerT = 0,
  chain = 0,
  caughtT = 0,
  caughtBy = null,
  invuln = 0,
  msgT = 0,
  clearT = 0,
  tm = 0,
  openT = 0;
var camX = 0,
  camY = 0,
  scale = 1,
  vw = 1,
  vh = 1,
  dpr = 1,
  lastTally = '';
try {
  best = +localStorage.getItem('uniqlost.best') || 0;
} catch (e) {}
function setLevel(i) {
  LV = LEVELS[i] || LEVELS[0];
}

function cell(x, y) {
  return x < 0 || y < 0 || x >= COLS || y >= ROWS ? '#' : grid[y][x];
}
function heroCan(x, y) {
  var c = cell(x, y);
  return c !== '#' && !closed[y * COLS + x];
}
function crowdCan(x, y) {
  var c = cell(x, y);
  return c !== '#' && c !== 'H';
}
var DIRS = [
    [0, -1],
    [-1, 0],
    [0, 1],
    [1, 0],
  ],
  DIRK = { U: [0, -1], L: [-1, 0], D: [0, 1], R: [1, 0] };

/* breadth-first distances from a tile over the crowd's walkable floor, warps included */
var bfsCache = {};
function dist(tx, ty) {
  var key = tx + ',' + ty;
  if (bfsCache[key]) return bfsCache[key];
  var d = new Int16Array(N).fill(-1),
    q = new Int16Array(N * 2),
    h = 0,
    t = 0;
  d[ty * COLS + tx] = 0;
  q[t++] = tx;
  q[t++] = ty;
  while (h < t) {
    var x = q[h++],
      y = q[h++],
      v = d[y * COLS + x],
      k,
      nx,
      ny,
      i;
    for (k = 0; k < 5; k++) {
      if (k < 4) {
        nx = x + DIRS[k][0];
        ny = y + DIRS[k][1];
      } else {
        var w = warpAt[y * COLS + x];
        if (!w) break;
        nx = w.to[0];
        ny = w.to[1];
      }
      if (!crowdCan(nx, ny)) continue;
      i = ny * COLS + nx;
      if (d[i] >= 0) continue;
      d[i] = v + 1;
      q[t++] = nx;
      q[t++] = ny;
    }
  }
  return (bfsCache[key] = d);
}

/* ---------- a stage ---------- */
var findCache = {};
function find(ch) {
  if (findCache[ch]) return findCache[ch];
  var out = (findCache[ch] = []);
  for (var y = 0; y < ROWS; y++)
    for (var x = 0; x < COLS; x++) if (grid[y][x] === ch) out.push([x, y]);
  return out;
}
function startStage() {
  map = MAPS[pick(STAGE_MAPS[stageI])];
  grid = map.grid;
  bfsCache = {};
  closed = {};
  findCache = {};
  var s = find('S')[0];
  hero = {
    x: s[0],
    y: s[1],
    dx: 0,
    dy: 0,
    want: null,
    face: 2,
    moving: false,
    step: 0,
    sx: s[0],
    sy: s[1],
    trail: [],
    lastTile: s[1] * COLS + s[0],
    booth: -1,
  };
  // warps, keyed by the tile you step into them from
  warps = [];
  warpAt = {};
  (map.warps || []).forEach(function (w) {
    var a = { x: w[0][0], y: w[0][1], dir: DIRK[w[0][2]], label: w[2] },
      b = { x: w[1][0], y: w[1][1], dir: DIRK[w[1][2]], label: w[2] };
    warps.push(a, b);
    warpAt[a.y * COLS + a.x] = { dir: a.dir, to: [b.x, b.y], out: b.dir };
    warpAt[b.y * COLS + b.x] = { dir: b.dir, to: [a.x, a.y], out: a.dir };
  });
  // each shopper's corner for scatter: the open tile nearest each corner of the floor
  corners = [
    [COLS - 1, 0],
    [0, 0],
    [COLS - 1, ROWS - 1],
    [0, ROWS - 1],
  ].map(function (c) {
    var bestC = null,
      bd = 1e9;
    for (var y = 0; y < ROWS; y++)
      for (var x = 0; x < COLS; x++)
        if (crowdCan(x, y)) {
          var d = Math.hypot(x - c[0], y - c[1]);
          if (d < bd) {
            bd = d;
            bestC = [x, y];
          }
        }
    return bestC;
  });
  // a price tag on every open tile but the start: clearing them all opens the exit
  tags = new Uint8Array(N);
  tagCount = 0;
  for (var y = 0; y < ROWS; y++)
    for (var x = 0; x < COLS; x++) {
      var c = grid[y][x];
      if ((c === '.' || c === 'C') && !(x === s[0] && y === s[1])) {
        tags[y * COLS + x] = 1;
        tagCount++;
      }
    }
  powers = map.power.map(function (p) {
    var i = p[1] * COLS + p[0];
    if (tags[i]) {
      tags[i] = 0;
      tagCount--;
    }
    return { x: p[0], y: p[1], got: false };
  });
  her = null;
  bonus = null;
  eaten = 0;
  if (stageI === 3) {
    var a = pick(find('A'));
    her = { x: a[0], y: a[1], found: false, face: 2, step: 0 };
    var ai = a[1] * COLS + a[0];
    if (tags[ai]) {
      tags[ai] = 0;
      tagCount--;
    }
  }
  // lucky bags: three per store floor, spread out, by the shelves
  bags = [];
  held = 0;
  paidStage = 0;
  walkers = [];
  flash = null;
  flashT = FLASH_FIRST;
  speedT = 0;
  slowT = 0;
  hitStage = false;
  rushed = stageI === 3;
  rushT = RUSH_AT[LEVELS.indexOf(LV)];
  if (stageI < 3) {
    var pool = map.shelves.filter(function (sh) {
        return (
          Math.abs(sh.at[0] - s[0]) + Math.abs(sh.at[1] - s[1]) > 6 && crowdCan(sh.at[0], sh.at[1])
        );
      }),
      guard = 0;
    while (bags.length < 3 && pool.length && guard++ < 200) {
      var far = pool.filter(function (sh) {
        return !bags.some(function (b) {
          return Math.abs(b.x - sh.at[0]) + Math.abs(b.y - sh.at[1]) < 10;
        });
      });
      var sh = pick(far.length ? far : pool);
      pool.splice(pool.indexOf(sh), 1);
      bags.push({ x: sh.at[0], y: sh.at[1], state: 'shelf', content: luckyDraw() });
    }
    bags.forEach(function (b) {
      var bi = b.y * COLS + b.x;
      if (tags[bi]) {
        tags[bi] = 0;
        tagCount--;
      }
    });
  }
  tagTotal = tagCount;
  // the crowd starts at its posts and joins in a few seconds apart
  crowd = [];
  var n = LV.crowd[stageI],
    rel = [1, 3, 5, 7];
  for (var k = 0; k < n; k++) {
    var h = map.staff[k];
    crowd.push({
      kind: k,
      x: h[0],
      y: h[1],
      hx: h[0],
      hy: h[1],
      dx: 0,
      dy: 0,
      mode: 'wait',
      wait: rel[k],
      face: 1,
      step: 0,
      charge: 0,
    });
  }
  phaseI = 0;
  phaseT = PHASES[0][1];
  powerT = 0;
  chain = 0;
  caughtT = 0;
  invuln = 0;
  hideT = 0;
  hidden = false;
  pops = [];
  parts = [];
  stageT = 0;
  openT = 0;
  snapCam();
  showCard();
}
function luckyDraw() {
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
function resetPositions() {
  hero.x = hero.sx;
  hero.y = hero.sy;
  hero.dx = hero.dy = 0;
  hero.want = null;
  hero.trail = [];
  hero.lastTile = hero.sy * COLS + hero.sx;
  hidden = false;
  hideT = 0;
  var rel = [1, 2.5, 4, 5.5];
  crowd.forEach(function (c, k) {
    c.x = c.hx;
    c.y = c.hy;
    c.dx = c.dy = 0;
    c.mode = 'wait';
    c.wait = rel[k];
    c.charge = 0;
  });
  if (her && her.found) {
    her.x = hero.x;
    her.y = hero.y;
  }
  powerT = 0;
  invuln = 1.5;
  phaseI = 0;
  phaseT = PHASES[0][1];
}

/* his goal: clear the tags (and, outside, find Arielle), then reach the exit */
function exitOpen() {
  return tagCount === 0 && (!her || her.found);
}
function goalTiles() {
  if (exitOpen()) return find('E');
  var out = [];
  if (her && !her.found) out.push([her.x, her.y]);
  if (held > 0)
    groups(find('C')).forEach(function (gr) {
      out.push(gr[0]);
    });
  if (tagCount > 0 && tagCount <= 12)
    for (var i = 0; i < N; i++) if (tags[i]) out.push([i % COLS, Math.floor(i / COLS)]); // the last few stragglers get pointers
  return out;
}

/* ---------- movement on the grid ----------
   Everything walks from tile centre to tile centre and turns at centres. He may reverse at any time, and a turn
   asked for just before or after a centre is taken there (the corner is cut a little, so turns feel quick). */
function advance(m, distance, decide) {
  var guard = 0;
  while (distance > 1e-6 && guard++ < 8) {
    var cx = Math.round(m.x),
      cy = Math.round(m.y);
    if (Math.abs(m.x - cx) < 1e-6 && Math.abs(m.y - cy) < 1e-6) {
      m.x = cx;
      m.y = cy;
      decide(m, cx, cy);
      if (!m.dx && !m.dy) return;
      cx = Math.round(m.x);
      cy = Math.round(m.y);
    }
    var tx = m.dx > 0 ? Math.floor(m.x + 1e-6) + 1 : m.dx < 0 ? Math.ceil(m.x - 1e-6) - 1 : m.x;
    var ty = m.dy > 0 ? Math.floor(m.y + 1e-6) + 1 : m.dy < 0 ? Math.ceil(m.y - 1e-6) - 1 : m.y;
    var rem = Math.abs(tx - m.x) + Math.abs(ty - m.y),
      mv = Math.min(rem, distance);
    m.x += m.dx * mv;
    m.y += m.dy * mv;
    distance -= mv;
    if (mv >= rem - 1e-6) {
      m.x = tx;
      m.y = ty;
    }
  }
}
function warpFrom(m, cx, cy, dir) {
  // stepping into an escalator or an edge passage: out of the other end
  var w = warpAt[cy * COLS + cx];
  if (!w || !dir || dir[0] !== w.dir[0] || dir[1] !== w.dir[1]) return false;
  m.x = w.to[0];
  m.y = w.to[1];
  var ox = -w.out[0],
    oy = -w.out[1],
    can = m === hero ? heroCan : crowdCan;
  if (can(m.x + ox, m.y + oy)) {
    m.dx = ox;
    m.dy = oy;
  } else {
    m.dx = 0;
    m.dy = 0;
  }
  return true;
}
function heroDecide(m, cx, cy) {
  var ti = cy * COLS + cx;
  if (ti !== m.lastTile) {
    m.lastTile = ti;
    arrive(cx, cy);
    if (state !== 'play') return;
  }
  var w = m.want;
  if (warpFrom(m, cx, cy, w && !heroCan(cx + w[0], cy + w[1]) ? w : [m.dx, m.dy])) {
    sfx.warp();
    sparkle(cx, cy, 8, ['#c8a8ff', '#fff6e6']);
    m.lastTile = m.y * COLS + m.x;
    arrive(m.x, m.y);
    snapCam();
    return;
  }
  if (w && heroCan(cx + w[0], cy + w[1])) {
    m.dx = w[0];
    m.dy = w[1];
  } else if (!heroCan(cx + m.dx, cy + m.dy)) {
    m.dx = 0;
    m.dy = 0;
  }
}
function faceOf(dx, dy) {
  return dy < 0 ? 0 : dx < 0 ? 1 : dy > 0 ? 2 : 3;
} // up, left, down, right

function crowdTarget(c) {
  var hx = Math.round(hero.x),
    hy = Math.round(hero.y);
  if (c.mode === 'sulk') return [c.hx, c.hy];
  if (c.mode === 'scatter') return corners[c.kind];
  if (hidden) return corners[c.kind];
  switch (c.kind) {
    case 0:
      return [hx, hy]; // the greeter: right behind him
    case 1: {
      // the bargain hunter: races him for the lucky bags, then camps on the headphones, until he comes close
      var near = Math.abs(c.x - hero.x) + Math.abs(c.y - hero.y) < 5;
      var spots = bags
        .filter(function (b) {
          return b.state === 'shelf';
        })
        .map(function (b) {
          return [b.x, b.y];
        });
      if (spots.length) near = false;
      else {
        spots = powers
          .filter(function (p) {
            return !p.got;
          })
          .map(function (p) {
            return [p.x, p.y];
          });
        if (bonus) spots.push([bonus.x, bonus.y]);
      }
      if (near || !spots.length) return [hx, hy];
      var hd = dist(hx, hy),
        bestT = spots[0],
        bd = 1e9;
      spots.forEach(function (g) {
        var v = hd[g[1] * COLS + g[0]];
        if (v < 0) v = 999;
        if (v < bd) {
          bd = v;
          bestT = g;
        }
      });
      return bestT;
    }
    case 2: {
      // the cart guy: four tiles ahead of him
      var f = DIRS[hero.face],
        ax = hx,
        ay = hy;
      for (var i = 0; i < 4; i++) {
        if (crowdCan(ax + f[0], ay + f[1])) {
          ax += f[0];
          ay += f[1];
        } else break;
      }
      return [ax, ay];
    }
    default:
      return c.charge > 0 ? [hx, hy] : null; // the lost tourist wanders until he spots him
  }
}
function sees(c) {
  // same row or column, close, nothing in between
  var cx = Math.round(c.x),
    cy = Math.round(c.y),
    hx = Math.round(hero.x),
    hy = Math.round(hero.y);
  if (hidden || (cx !== hx && cy !== hy)) return false;
  var d = Math.abs(cx - hx) + Math.abs(cy - hy);
  if (d > 12) return false;
  var sx = Math.sign(hx - cx),
    sy = Math.sign(hy - cy);
  for (var i = 1; i < d; i++) if (!crowdCan(cx + sx * i, cy + sy * i)) return false;
  return true;
}
function crowdDecide(c, cx, cy) {
  if (c.mode === 'sulk' && cx === c.hx && cy === c.hy) {
    c.mode = 'wait';
    c.wait = 1.5;
    c.dx = c.dy = 0;
    return;
  }
  // options: the open ways on (no turning back unless boxed in), plus a warp if he is standing at one
  var opts = [],
    rev = null,
    w = warpAt[cy * COLS + cx];
  for (var k = 0; k < 4; k++) {
    var d = DIRS[k],
      to = null;
    if (crowdCan(cx + d[0], cy + d[1])) to = [cx + d[0], cy + d[1]];
    else if (w && d[0] === w.dir[0] && d[1] === w.dir[1]) to = w.to;
    if (!to) continue;
    if (d[0] === -c.dx && d[1] === -c.dy && (c.dx || c.dy)) {
      rev = { d: d, to: to };
      continue;
    }
    opts.push({ d: d, to: to });
  }
  if (!opts.length) {
    if (rev) opts = [rev];
    else {
      c.dx = c.dy = 0;
      return;
    }
  }
  var choice = null;
  if (c.mode === 'scared') {
    // keep away from him
    var hd = dist(Math.round(hero.x), Math.round(hero.y)),
      bd = -1;
    opts.forEach(function (o) {
      var v = hd[o.to[1] * COLS + o.to[0]] + Math.random() * 3;
      if (v > bd) {
        bd = v;
        choice = o;
      }
    });
  } else {
    var tg = crowdTarget(c);
    if (tg) {
      var td = dist(tg[0], tg[1]),
        best2 = 1e9;
      opts.forEach(function (o) {
        var v = td[o.to[1] * COLS + o.to[0]];
        if (v < 0) v = 9999;
        v += Math.random() * 0.3;
        if (v < best2) {
          best2 = v;
          choice = o;
        }
      });
    } else {
      choice = opts.find(function (o) {
        return o.d[0] === c.dx && o.d[1] === c.dy;
      });
      if (!choice || Math.random() < 0.4) choice = pick(opts);
    }
  }
  c.dx = choice.d[0];
  c.dy = choice.d[1];
  if (c.dx) c.face = c.dx;
  if (!crowdCan(cx + c.dx, cy + c.dy)) warpFrom(c, cx, cy, choice.d);
}

/* ---------- arriving on a tile: pickups and goals ---------- */
function addScore(p, x, y, col, text) {
  score = Math.min(MAXSCORE, score + p);
  if (text !== undefined) pop(x, y, text, col || '#fff6e6');
}
function pop(x, y, text, col, life) {
  pops.push({ x: x, y: y, text: text, col: col, t: 0, life: life || 1.1 });
}
function sparkle(x, y, n, cols) {
  for (var i = 0; i < (reduceMotion ? 4 : n); i++)
    parts.push({
      x: x,
      y: y,
      vx: rnd(-3, 3),
      vy: rnd(-4, -1),
      life: rnd(0.4, 0.8),
      t: 0,
      c: pick(cols || ['#ffd84a', '#fff6e6', '#ff9ab8', '#8fd14f']),
    });
}
function say(text, col) {
  if (msgT > 0) return;
  msgT = 1.6;
  pop(hero.x, hero.y - 1.6, text, col || '#ffb7c9', 1.4);
  sfx.nope();
}
function opened(x, y) {
  openT = 2.5;
  sfx.open();
  pop(x, y - 2, map.exitLabel + ' IS OPEN!', '#8fd14f', 2.2);
}
function arrive(x, y) {
  var i = y * COLS + x;
  if (tags[i]) {
    tags[i] = 0;
    tagCount--;
    eaten++;
    addScore(flash && flash.set[i] ? 20 : 10);
    sfx.tag();
    if (BONUS_AT.indexOf(eaten) >= 0) spawnBonus();
    if (tagCount === 0) {
      addScore(1000, x, y - 1, '#ffd84a', 'EVERY TAG! +1000');
      if (exitOpen()) opened(x, y);
      else pop(x, y - 2, 'NOW FIND ARIELLE!', '#ff9ad8', 2);
    }
  }
  powers.forEach(function (p) {
    if (!p.got && p.x === x && p.y === y) {
      p.got = true;
      addScore(50);
      headphones(x, y);
    }
  });
  bags.forEach(function (b) {
    if (b.state === 'shelf' && b.x === x && b.y === y) {
      b.state = 'held';
      held++;
      bagLog.push(b.content.k);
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
      if (b.content.k === 'phones') headphones(x, y);
      else if (b.content.k === 'speed') speedT = 7;
      else if (b.content.k === 'heart') {
        if (hearts < 3) hearts++;
        else addScore(500, x, y - 2.2, '#ffd84a', 'FULL HEARTS +500');
      } else slowT = 5;
      if (held === 1) pop(x, y - 2.4, 'PAY AT A TILL!', '#8fd14f', 1.8);
    }
  });
  if (held > 0 && cell(x, y) === 'C') {
    var pay = BAG_PAY * held;
    paidStage += held;
    addScore(
      pay,
      x,
      y - 1,
      '#8fd14f',
      'PAID FOR ' + held + ' BAG' + (held > 1 ? 'S' : '') + ' +' + pay,
    );
    held = 0;
    sfx.open();
    sparkle(x, y, 16, ['#ffd84a', '#fff6e6']);
  }
  if (bonus && bonus.x === x && bonus.y === y) {
    var bp = BONUS_PTS[stageI];
    addScore(bp, x, y - 1, '#ffd84a', INAME[bonus.kind] + ' +' + bp);
    sfx.item();
    sparkle(x, y, 14);
    bonusGot.push(bonus.kind);
    bonus = null;
  }
  var c = cell(x, y);
  if (c === 'E') {
    if (exitOpen()) {
      if (held > 0) {
        pop(x, y - 2.6, 'BEEP! UNPAID BAGS STAY HERE', '#ff7a8a', 2.4);
        held = 0;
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
    if (exitOpen()) opened(x, y);
    else pop(x, y - 2, 'NOW CLEAR THE TAGS!', '#ffd84a', 2);
  }
  if (c === 'H' && !closed[i]) {
    hidden = true;
    hideT = 0;
    hero.booth = i;
    sfx.hide();
    pop(x, y - 1.4, 'HIDING...', '#c8a8ff', 1);
  }
}
function headphones(x, y) {
  powerT = LV.power;
  chain = 0;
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
function startFlash() {
  // a flash sale on one aisle: its tags count double, and the crowd heads for it
  var opts = [];
  for (var i = 0; i < N; i++) if (tags[i]) opts.push(i);
  if (opts.length < 6) return;
  var best3 = null,
    bn = 0;
  for (var t = 0; t < 12; t++) {
    var o = pick(opts),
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
        if (cell(cx, cy) === '#') break;
        run.push([cx, cy]);
      }
      for (k = 1; k <= 4; k++) {
        cx = ox - d[0] * k;
        cy = oy - d[1] * k;
        if (cell(cx, cy) === '#') break;
        run.unshift([cx, cy]);
      }
      var n = run.filter(function (r) {
        return tags[r[1] * COLS + r[0]];
      }).length;
      if (n > bn) {
        bn = n;
        best3 = run;
      }
    });
  }
  if (!best3) return;
  var set = {};
  best3.forEach(function (r) {
    set[r[1] * COLS + r[0]] = 1;
  });
  var mid = best3[Math.floor(best3.length / 2)];
  flash = { set: set, tiles: best3, x: mid[0], y: mid[1], t: FLASH_LEN };
  pop(mid[0], mid[1] - 1.5, 'FLASH SALE! 50% OFF', '#ff7ad0', 2);
  sfx.bonus();
}
function startRush() {
  // doors open: a crowd of sale shoppers pours in at the entrance
  rushed = true;
  var ex = find('E'),
    n = RUSH_N[LEVELS.indexOf(LV)];
  for (var i = 0; i < n; i++) {
    var e = ex[i % ex.length];
    walkers.push({ x: e[0], y: e[1], dx: 0, dy: 0, look: i % 4, face: 1, step: 0, wait: i * 0.9 });
  }
  pop(ex[0][0], ex[0][1] - 2, 'DOORS OPEN! SALE RUSH!', '#ff7ad0', 2.4);
  sfx.caught();
}
function walkerDecide(c, cx, cy) {
  var opts = [];
  for (var k = 0; k < 4; k++) {
    var d = DIRS[k];
    if (crowdCan(cx + d[0], cy + d[1]) && !(d[0] === -c.dx && d[1] === -c.dy && (c.dx || c.dy)))
      opts.push(d);
  }
  if (!opts.length) {
    for (k = 0; k < 4; k++) if (crowdCan(cx + DIRS[k][0], cy + DIRS[k][1])) opts.push(DIRS[k]);
  }
  if (!opts.length) {
    c.dx = c.dy = 0;
    return;
  }
  var ch = null;
  if (flash && Math.random() < 0.8) {
    var td = dist(flash.x, flash.y),
      bd = 1e9;
    opts.forEach(function (d) {
      var v = td[(cy + d[1]) * COLS + cx + d[0]];
      if (v < 0) v = 999;
      v += Math.random() * 1.5;
      if (v < bd) {
        bd = v;
        ch = d;
      }
    });
  } else {
    ch = opts.find(function (d) {
      return d[0] === c.dx && d[1] === c.dy;
    });
    if (!ch || Math.random() < 0.35) ch = pick(opts);
  }
  c.dx = ch[0];
  c.dy = ch[1];
  if (c.dx) c.face = c.dx;
}
function spawnBonus() {
  // like a bonus fruit: a sale item turns up by a shelf for a little while
  var hx = Math.round(hero.x),
    hy = Math.round(hero.y);
  var spots = map.shelves.filter(function (sh) {
    return Math.abs(sh.at[0] - hx) + Math.abs(sh.at[1] - hy) > 5 && crowdCan(sh.at[0], sh.at[1]);
  });
  if (!spots.length) return;
  var sh = pick(spots);
  bonus = { x: sh.at[0], y: sh.at[1], kind: sh.kind, t: 10 };
  pop(sh.at[0], sh.at[1] - 1.4, 'SALE!', '#ffd84a', 1.6);
  sfx.bonus();
}

/* ---------- the loop ---------- */
function update(dt) {
  tm += dt;
  if (tickT > 0) tickT -= dt;
  if (sirenT > 0) sirenT -= dt;
  if (msgT > 0) msgT -= dt;
  if (openT > 0) openT -= dt;
  for (var i = pops.length - 1; i >= 0; i--) {
    pops[i].t += dt;
    if (pops[i].t > pops[i].life) pops.splice(i, 1);
  }
  for (i = parts.length - 1; i >= 0; i--) {
    var p = parts[i];
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 9 * dt;
    if (p.t > p.life) parts.splice(i, 1);
  }
  if (state === 'caught') {
    caughtT -= dt;
    if (caughtT <= 0) {
      if (hearts <= 0) gameOver(false);
      else {
        resetPositions();
        state = 'play';
      }
    }
    return;
  }
  if (state === 'clear') {
    clearT -= dt;
    if (clearT <= 0) nextStage();
    return;
  }
  if (state !== 'play') return;
  stageT += dt;
  runT += dt;
  bfsCache = {};
  if (invuln > 0) invuln -= dt;
  if (bonus) {
    bonus.t -= dt;
    if (bonus.t <= 0) bonus = null;
  }
  if (speedT > 0) speedT -= dt;
  if (slowT > 0) slowT -= dt;
  if (clogT > 0) clogT -= dt;
  if (!rushed) {
    rushT -= dt;
    if (rushT <= 0) startRush();
  }
  if (stageI < 3) {
    if (flash) {
      flash.t -= dt;
      if (flash.t <= 0) flash = null;
    } else {
      flashT -= dt;
      if (flashT <= 0) {
        flashT = FLASH_EVERY;
        startFlash();
      }
    }
  }
  sfx.siren(powerT > 0);
  // the scatter/chase rhythm pauses while the headphones are on
  if (powerT > 0) {
    powerT -= dt;
    if (powerT <= 0)
      crowd.forEach(function (c) {
        if (c.mode === 'scared') c.mode = PHASES[phaseI][0];
      });
  } else {
    phaseT -= dt;
    if (phaseT <= 0 && phaseI < PHASES.length - 1) {
      phaseI++;
      phaseT = PHASES[phaseI][1];
      crowd.forEach(function (c) {
        if (c.mode === 'chase' || c.mode === 'scatter') {
          c.mode = PHASES[phaseI][0];
          if (c.dx || c.dy) {
            c.dx = -c.dx;
            c.dy = -c.dy;
          }
        }
      });
    }
  }
  // him
  var hx0 = hero.x,
    hy0 = hero.y,
    h = hero,
    w = h.want;
  if (w && w[0] === -h.dx && w[1] === -h.dy && (h.dx || h.dy)) {
    h.dx = w[0];
    h.dy = w[1];
  } else if (w && (h.dx || h.dy) && (w[0] !== h.dx || w[1] !== h.dy)) {
    // cornering: a turn asked for within a third of a tile of a centre
    var cx = Math.round(h.x),
      cy = Math.round(h.y);
    if (Math.abs(h.x - cx) + Math.abs(h.y - cy) < 0.34 && heroCan(cx + w[0], cy + w[1])) {
      h.x = cx;
      h.y = cy;
      h.dx = 0;
      h.dy = 0;
    }
  }
  if (!h.dx && !h.dy && w) {
    var cx2 = Math.round(h.x),
      cy2 = Math.round(h.y);
    h.x = cx2;
    h.y = cy2;
    heroDecide(h, cx2, cy2);
    if (state !== 'play') return;
  }
  if (hidden) {
    hideT += dt;
    var bx = h.booth % COLS,
      by = Math.floor(h.booth / COLS);
    if (Math.abs(h.x - bx) + Math.abs(h.y - by) > 0.4) {
      hidden = false;
      closed[h.booth] = true;
    } else if (hideT > 4) {
      pop(h.x, h.y - 1.4, 'ALL DONE IN THERE?', '#c8a8ff', 1.3);
      hidden = false;
      closed[h.booth] = true;
      kickOut();
    }
  }
  var clog = walkers.some(function (c) {
    return c.wait <= 0 && Math.abs(c.x - h.x) < 0.7 && Math.abs(c.y - h.y) < 0.7;
  });
  if (clog && clogT <= 0) {
    clogT = 2;
    pop(h.x, h.y - 1.5, 'SUMIMASEN!', '#fff6e6', 0.9);
  }
  var hs =
    HERO_SPEED *
    (speedT > 0 ? 1.35 : 1) *
    (slowT > 0 ? 0.7 : 1) *
    (1 - 0.06 * held) *
    (clog ? 0.55 : 1);
  if (speedT > 0 && h.moving && !reduceMotion && Math.random() < 0.5)
    parts.push({
      x: h.x - h.dx * 0.4,
      y: h.y + 0.3,
      vx: -h.dx * 2,
      vy: -0.5,
      life: 0.3,
      t: 0,
      c: '#fff6e6',
    });
  advance(h, hs * dt, heroDecide);
  if (state !== 'play') return;
  h.moving = Math.abs(h.x - hx0) + Math.abs(h.y - hy0) > 1e-4;
  if (h.moving) {
    var mx = h.x - hx0,
      my = h.y - hy0;
    if (Math.abs(mx) + Math.abs(my) < 1.5) h.face = faceOf(mx, my);
    else h.face = faceOf(h.dx, h.dy);
    h.step += dt;
    var lt = h.trail[h.trail.length - 1];
    if (!lt || Math.abs(lt[0] - h.x) + Math.abs(lt[1] - h.y) >= 0.1) {
      h.trail.push([h.x, h.y, h.face]);
      if (h.trail.length > 40) h.trail.shift();
    }
  }
  // her, a little behind him once found
  if (her && her.found) {
    var k2 = h.trail.length - 12;
    if (k2 >= 0) {
      var tp = h.trail[k2];
      var mv = Math.abs(tp[0] - her.x) + Math.abs(tp[1] - her.y) > 1e-4;
      if (mv) {
        her.step += dt;
        her.face = tp[2];
      }
      her.x = tp[0];
      her.y = tp[1];
    }
  }
  // the crowd. The greeter gets pushier as the tags run out.
  var spd = LV.speed + 0.2 * stageI,
    left = tagCount / Math.max(1, tagTotal);
  crowd.forEach(function (c) {
    if (c.mode === 'wait') {
      c.wait -= dt;
      c.step += dt * 0.3;
      if (c.wait <= 0) c.mode = powerT > 0 ? 'scared' : PHASES[phaseI][0];
      return;
    }
    if (c.kind === 3) {
      if (sees(c)) {
        if (c.charge <= 0) pop(c.x, c.y - 1.6, '!', '#5ac8ff', 0.8);
        c.charge = 1.5;
      } else if (c.charge > 0) c.charge -= dt;
    }
    var v = c.mode === 'scared' ? 2.4 : c.mode === 'sulk' ? 9 : spd;
    if (c.kind === 0 && c.mode !== 'scared' && c.mode !== 'sulk') {
      if (left < 0.1) {
        v *= 1.15;
        if (c.mode === 'scatter') c.mode = 'chase';
      } else if (left < 0.25) v *= 1.07;
    }
    if (c.kind === 3 && c.charge > 0 && c.mode === 'chase') v *= 1.3;
    var x0 = c.x,
      y0 = c.y;
    advance(c, v * dt, crowdDecide);
    if (Math.abs(c.x - x0) + Math.abs(c.y - y0) > 1e-4) c.step += dt;
  });
  walkers.forEach(function (c) {
    if (c.wait > 0) {
      c.wait -= dt;
      return;
    }
    var x0 = c.x,
      y0 = c.y;
    advance(c, 2.6 * dt, walkerDecide);
    if (Math.abs(c.x - x0) + Math.abs(c.y - y0) > 1e-4) c.step += dt;
  });
  // the bargain hunter beats him to a bag
  crowd.forEach(function (c) {
    if (c.kind !== 1 || c.mode === 'sulk' || c.mode === 'scared') return;
    bags.forEach(function (b) {
      if (b.state === 'shelf' && Math.abs(c.x - b.x) + Math.abs(c.y - b.y) < 0.3) {
        b.state = 'gone';
        pop(b.x, b.y - 1.4, 'SOLD OUT!', '#ff7ad0', 1.6);
        sfx.nope();
      }
    });
  });
  // run-ins
  for (var j = 0; j < crowd.length; j++) {
    var c = crowd[j];
    if (c.mode === 'sulk') continue;
    if (Math.abs(c.x - h.x) < 0.6 && Math.abs(c.y - h.y) < 0.6) {
      if (c.mode === 'scared') {
        chain++;
        var pts = 200 * Math.pow(2, Math.min(3, chain - 1));
        c.mode = 'sulk';
        addScore(pts, c.x, c.y - 1.4, '#7fd0ff', 'NO THANKS! +' + pts);
        sfx.bump(chain);
        sparkle(c.x, c.y - 0.5, 10, ['#7fd0ff', '#fff6e6']);
      } else if (invuln <= 0 && !hidden) {
        caught(c);
        return;
      }
    }
  }
  followCam(dt);
}
function kickOut() {
  // out of the booth onto the open floor beside it
  var cx = Math.round(hero.x),
    cy = Math.round(hero.y);
  for (var k = 0; k < 4; k++) {
    var d = DIRS[(k + 2) % 4];
    if (cell(cx + d[0], cy + d[1]) !== '#' && !closed[(cy + d[1]) * COLS + cx + d[0]]) {
      hero.x = cx + d[0];
      hero.y = cy + d[1];
      hero.dx = hero.dy = 0;
      hero.lastTile = hero.y * COLS + hero.x;
      return;
    }
  }
}
function caught(c) {
  state = 'caught';
  caughtT = 1.8;
  caughtBy = c;
  hearts--;
  hitStage = true;
  sfx.caught();
  hero.dx = hero.dy = 0;
  if (held > 0) {
    pop(hero.x, hero.y - 2.4, 'DROPPED THE LUCKY BAGS!', '#ff7a8a', 1.8);
    held = 0;
  }
  slowT = 0;
  speedT = 0;
}
function stageClear() {
  state = 'clear';
  clearT = 3.2;
  var stage = 1000 * (stageI + 1),
    time = Math.max(0, Math.round((PAR - stageT) * 20));
  addScore(stage + time);
  lastTally = 'STAGE ' + (stageI + 1) + ' CLEAR +' + stage + '<br>TIME BONUS +' + time;
  var star = stageI === 1 ? paidStage >= 3 : stageI === 2 ? stageT < 150 : !hitStage;
  stars.push(star);
  if (star) {
    addScore(2000);
    lastTally += '<br>&#9733; ' + STARS[stageI] + ' +2000';
  } else lastTally += '<br>NO STAR (' + STARS[stageI] + ')';
  sfx.clear();
  sparkle(hero.x, hero.y - 0.5, 30);
  pop(hero.x, hero.y - 2, stageI === 3 ? 'HOME FREE!' : 'STAGE CLEAR!', '#ffd84a', 3);
  if (stageI === 3) {
    var hp = hearts * 1000;
    addScore(5000 + hp);
    lastTally += '<br>WIN +5000 &middot; HEARTS +' + hp;
  }
}
function nextStage() {
  if (stageI >= 3) {
    gameOver(true);
    return;
  }
  stageI++;
  startStage();
}
function startGame() {
  initAudio();
  elTitle.hidden = true;
  elOver.hidden = true;
  stageI = 0;
  score = 0;
  hearts = 3;
  runT = 0;
  lastTally = '';
  bonusGot = [];
  bagLog = [];
  stars = [];
  startStage();
}
function setState(st) {
  state = st;
  padLayout();
}
function showCard() {
  setState('card');
  var sub = [
    'FLOOR 3 · HE TOOK A WRONG TURN',
    'FLOOR 2 · STILL LOST',
    'FLOOR 1 · ALMOST THERE',
    'OUTSIDE · WHERE DID SHE GO?',
  ][stageI];
  document.getElementById('cardTitle').textContent = 'STAGE ' + (stageI + 1) + ' OF 4';
  document.getElementById('cardSub').textContent = sub;
  var txt =
    stageI < 3
      ? 'Clear all ' + tagTotal + ' price tags.<br>Then the ' + map.exitLabel + ' opens: run!'
      : 'Find Arielle and clear all ' +
        tagTotal +
        ' tags.<br>Then catch the ' +
        map.exitLabel +
        '!';
  if (stageI < 3) txt += '<br><span class="r">3 lucky bags</span>: pay at a till!';
  txt += '<br><span class="y">&#9733; ' + STARS[stageI] + '</span>';
  if (
    warps.some(function (w) {
      return w.label;
    })
  )
    txt += '<br><span class="b">Escalators are shortcuts.</span>';
  else if (warps.length) txt += '<br><span class="b">Purple doorways are shortcuts.</span>';
  if (lastTally) txt = '<span class="g">' + lastTally + '</span><br><br>' + txt;
  document.getElementById('cardText').innerHTML = txt;
  drawGoals(document.getElementById('cardGoals').getContext('2d'), 600, 80, true, 2);
  elCard.hidden = false;
}
function go() {
  if (state !== 'card') return;
  initAudio();
  elCard.hidden = true;
  state = 'play';
}
function gameOver(won) {
  setState('over');
  var base = score;
  score = Math.min(MAXSCORE, Math.round(base * LV.m));
  document.getElementById('verdict').innerHTML = won ? 'HOME<br>FREE!' : 'STILL<br>SHOPPING';
  var got = bonusGot.length ? '<br>SALE FINDS: ' + bonusGot.length : '';
  if (bagLog.length) {
    var cnt = {};
    bagLog.forEach(function (k) {
      cnt[k] = (cnt[k] || 0) + 1;
    });
    got +=
      '<br>LUCKY BAGS HELD: ' +
      BAG_KINDS.filter(function (b) {
        return cnt[b.k];
      })
        .map(function (b) {
          return (
            cnt[b.k] +
            ' ' +
            { phones: 'HEADPHONES', speed: 'SNEAKERS', heart: 'HEART', dud: 'XL SWEATER' }[b.k]
          );
        })
        .join(', ');
  }
  if (stars.length)
    got +=
      '<br>STARS ' +
      stars
        .map(function (x) {
          return x ? '&#9733;' : '&#9734;';
        })
        .join('');
  document.getElementById('bonus').innerHTML =
    (won ? lastTally : 'Made it to stage ' + (stageI + 1) + ' of 4') + got;
  document.getElementById('mode').textContent = LV.n + ' x' + LV.m;
  try {
    window.parent.postMessage({ type: 'arcade:score', score: score }, location.origin);
  } catch (e) {} // report to the arcade shell
  if (score > best) {
    best = score;
    try {
      localStorage.setItem('uniqlost.best', best);
    } catch (e) {}
  }
  document.getElementById('final').textContent = score;
  document.getElementById('best').textContent = best;
  document.getElementById('rank').textContent = won
    ? runT < 480
      ? 'SPEED SHOPPER'
      : 'FOUND THE WAY'
    : stageI >= 2
      ? 'ALMOST OUT'
      : stageI >= 1
        ? 'WINDOW SHOPPER'
        : 'LOST IN HEATTECH';
  var oc = document.getElementById('overArt').getContext('2d');
  oc.clearRect(0, 0, 160, 72);
  oc.imageSmoothingEnabled = false;
  if (ok(manImg)) {
    oc.drawImage(manImg, (won ? 5 : 0) * 60, 0, 60, 92, won ? 36 : 56, 2, 44, 68);
    if (won && ok(herImg)) oc.drawImage(herImg, 5 * 60, 0, 60, 92, 82, 2, 44, 68);
  }
  elOver.hidden = false;
}

/* ---------- camera and layout ---------- */
function layout() {
  var r = view.getBoundingClientRect();
  vw = Math.max(1, r.width);
  vh = Math.max(1, r.height);
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(vw * dpr);
  cv.height = Math.round(vh * dpr);
  var whole = Math.min(vw / WW, vh / WH);
  // the whole floor when it fits at a readable size; otherwise at least 18 tiles across, following him
  scale = whole >= 0.5 ? whole : Math.min(vh / WH, vw / (18 * T));
  var hr = hudCv.getBoundingClientRect();
  hudCv.width = Math.round(hr.width * dpr);
  hudCv.height = Math.round(hr.height * dpr);
  snapCam();
}
function camTarget() {
  var w = vw / scale,
    h = vh / scale,
    px = hero ? hero.x * T + T / 2 : WW / 2,
    py = hero ? hero.y * T : WH / 2;
  return [
    w >= WW ? (WW - w) / 2 : clamp(px - w / 2, 0, WW - w),
    h >= WH ? (WH - h) / 2 : clamp(py - h / 2, 0, WH - h),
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
  var coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  pad.classList.toggle(
    'on',
    !!coarse && window.innerHeight > window.innerWidth && state !== 'title' && state !== 'over',
  );
  layout();
}

/* ---------- drawing ---------- */
var tintCache = {};
function tinted(im, key, col) {
  // a washed copy of a sprite sheet: deep blue while they can't get his attention
  if (tintCache[key]) return tintCache[key];
  if (!ok(im)) return im;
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
function shadow(x, y, w) {
  ctx.fillStyle = 'rgba(30,15,10,.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, w, w * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
}
function wtxt(s, x, y, col, size, align) {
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
function bubble(s, x, y, col) {
  ctx.font = '8px ' + FONT;
  var w = ctx.measureText(s).width + 12;
  var bx = clamp(x - w / 2, camX + 4, camX + vw / scale - w - 4),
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
function walkerFrame(face, moving, step) {
  // up, left, down, right -> sheet frames, with a step for walking
  var ph = moving && !reduceMotion ? Math.floor(step * 7) % 2 : 0;
  if (face === 2) return { f: ph ? 1 : 0, flip: false, bob: 0 };
  if (face === 0) return { f: 4, flip: !!ph, bob: 0 };
  return { f: face === 3 ? 2 : 3, flip: false, bob: ph ? -1 : 0 };
}
function drawWalker(im, x, y, face, moving, step, cheer) {
  var px = x * T + T / 2,
    py = y * T + T / 2 + 12,
    w = 30,
    hh = 46;
  shadow(px, py - 1, 11);
  if (!ok(im)) {
    ctx.fillStyle = '#2f3f78';
    ctx.fillRect(px - 8, py - 30, 16, 30);
    return;
  }
  var fr = cheer ? { f: 5, flip: false, bob: 0 } : walkerFrame(face, moving, step);
  ctx.save();
  if (fr.flip) {
    ctx.translate(px, 0);
    ctx.scale(-1, 1);
    ctx.translate(-px, 0);
  }
  ctx.drawImage(im, fr.f * 60, 0, 60, 92, px - w / 2, py - hh + fr.bob, w, hh);
  ctx.restore();
}
function drawShopper(c) {
  var px = c.x * T + T / 2,
    py = c.y * T + T / 2 + 12,
    k = KINDS[c.kind];
  if (c.mode === 'sulk') {
    // bumped away: just a shopping bag hurrying back to his post
    var b = reduceMotion ? 0 : Math.round(Math.sin(tm * 14) * 2);
    ctx.globalAlpha = 0.85;
    drawIcon(ctx, 'bag', px - 10, py - 26 + b, 20);
    ctx.globalAlpha = 1;
    wtxt('HMPH', px, py - 32, '#fff6e6', 6);
    return;
  }
  var scared = c.mode === 'scared',
    ending = scared && powerT < 2 && !reduceMotion && Math.floor(tm * 6) % 2;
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
  if (!ok(crowdImg)) {
    ctx.fillStyle = scared ? '#3a6aff' : k.col;
    ctx.fillRect(px - 8, py - 34, 16, 34);
  } else {
    var flip = k.face !== 0 && c.face !== k.face,
      w = 44,
      hh = 52,
      wob = scared && !reduceMotion ? Math.sin(tm * 20) * 0.08 : 0;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(wob);
    if (flip) ctx.scale(-1, 1);
    ctx.translate(-px, -py);
    ctx.drawImage(im, c.kind * 68, 0, 68, 80, px - w / 2, py - hh + bob + 1, w, hh);
    ctx.restore();
  }
  if (scared) wtxt('?', px + 13, py - 50, ending ? '#ffffff' : '#7fd0ff', 11);
  else if (c.mode === 'wait') wtxt('...', px, py - 56, '#fff6e6', 7);
  else if (c.kind === 3 && c.charge > 0) wtxt('!', px + 12, py - 50, '#5ac8ff', 12);
}
function drawWalkerShopper(c) {
  // sale shoppers: no ring, they don't chase, they just get in the way
  var px = c.x * T + T / 2,
    py = c.y * T + T / 2 + 12,
    bob = !reduceMotion ? (Math.floor(c.step * 6) % 2 ? -1 : 0) : 0,
    k = KINDS[c.look];
  shadow(px, py - 1, 9);
  if (!ok(crowdImg)) {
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
    c.look * 68,
    0,
    68,
    80,
    px - 19,
    py - 45 + bob,
    38,
    45,
  );
  ctx.restore();
  drawIcon(ctx, 'luck', px + 6, py - 22, 10);
}
function beacon(x, y, col) {
  // a pulsing ring and a bobbing arrow over a goal tile
  var px = x * T + T / 2,
    py = y * T + T / 2,
    ph = reduceMotion ? 0.5 : (tm * 1.4) % 1;
  ctx.strokeStyle = col;
  ctx.globalAlpha = 1 - ph;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(px, py + 6, 8 + ph * 16, (8 + ph * 16) * 0.45, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  var b = reduceMotion ? 0 : Math.round(Math.sin(tm * 5) * 3);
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
function groups(tiles) {
  // touching tiles together, for one label per exit
  var out = [],
    seen = {};
  tiles.forEach(function (t) {
    var k = t[0] + ',' + t[1];
    if (seen[k]) return;
    var gr = [],
      q = [t];
    seen[k] = 1;
    while (q.length) {
      var u = q.pop();
      gr.push(u);
      tiles.forEach(function (v) {
        var kv = v[0] + ',' + v[1];
        if (!seen[kv] && Math.abs(v[0] - u[0]) + Math.abs(v[1] - u[1]) === 1) {
          seen[kv] = 1;
          q.push(v);
        }
      });
    }
    out.push(gr);
  });
  return out;
}
function draw() {
  var g = ctx;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#120d0c';
  g.fillRect(0, 0, vw, vh);
  if (!map) {
    drawHud();
    return;
  }
  var sx = scale * dpr;
  g.setTransform(sx, 0, 0, sx, -camX * sx, -camY * sx);
  g.imageSmoothingEnabled = true;
  var bg = BGS[MAPS.indexOf(map)],
    i,
    x,
    y;
  if (ok(bg)) g.drawImage(bg, 0, 0, WW, WH);
  else {
    g.fillStyle = '#e8c896';
    g.fillRect(0, 0, WW, WH);
    for (y = 0; y < ROWS; y++)
      for (x = 0; x < COLS; x++)
        if (grid[y][x] === '#') {
          g.fillStyle = '#7a5a40';
          g.fillRect(x * T, y * T, T, T);
        }
  }
  g.imageSmoothingEnabled = false;
  var open = exitOpen();
  // closed fitting rooms get their curtain drawn
  for (var key in closed) {
    var cx = key % COLS,
      cy = Math.floor(key / COLS);
    g.fillStyle = '#8a3a4a';
    g.fillRect(cx * T + 4, cy * T + 2, T - 8, T - 6);
    g.fillStyle = '#b04a5e';
    for (i = 0; i < 4; i++) g.fillRect(cx * T + 6 + i * 6, cy * T + 2, 3, T - 6);
  }
  // warps: a purple glow and an arrow pointing in
  warps.forEach(function (w) {
    var px = w.x * T + T / 2,
      py = w.y * T + T / 2,
      a = reduceMotion ? 0.45 : 0.3 + 0.2 * Math.sin(tm * 4 + w.x);
    g.fillStyle = 'rgba(170,120,255,' + a + ')';
    g.fillRect(w.x * T + 2, w.y * T + 2, T - 4, T - 4);
    g.save();
    g.translate(px + w.dir[0] * 9, py + w.dir[1] * 9);
    g.rotate(Math.atan2(w.dir[1], w.dir[0]));
    g.fillStyle = '#1a1020';
    g.beginPath();
    g.moveTo(8, 0);
    g.lineTo(-5, -7);
    g.lineTo(-5, 7);
    g.fill();
    g.fillStyle = '#e0ccff';
    g.beginPath();
    g.moveTo(5, 0);
    g.lineTo(-3, -4);
    g.lineTo(-3, 4);
    g.fill();
    g.restore();
    if (w.label) wtxt(w.label, px, py + (w.dir[1] > 0 ? -20 : 22), '#e0ccff', 6);
  });
  // exit: always labelled, locked until the tags are cleared
  var ex = find('E');
  ex.forEach(function (e) {
    g.fillStyle = open
      ? reduceMotion || Math.floor(tm * 3) % 2
        ? 'rgba(80,220,120,.55)'
        : 'rgba(80,220,120,.3)'
      : 'rgba(255,90,90,.18)';
    g.fillRect(e[0] * T + 1, e[1] * T + 1, T - 2, T - 2);
  });
  groups(ex).forEach(function (gr) {
    var lx = 0,
      ly = 1e9;
    gr.forEach(function (e) {
      lx += e[0];
      ly = Math.min(ly, e[1]);
    });
    lx /= gr.length;
    var px = lx * T + T / 2,
      py = ly * T - 4;
    wtxt(map.exitLabel, px, py, open ? '#8fd14f' : '#ffb0b0', 11);
    if (!open) drawIcon(g, 'lock', px - 9, py - 30, 18);
  });
  // flash sale aisle
  if (flash) {
    var fa = reduceMotion ? 0.3 : 0.22 + 0.12 * Math.sin(tm * 8);
    flash.tiles.forEach(function (t) {
      g.fillStyle = 'rgba(255,90,170,' + fa + ')';
      g.fillRect(t[0] * T + 1, t[1] * T + 1, T - 2, T - 2);
    });
    if (reduceMotion || flash.t > 3 || Math.floor(tm * 6) % 2)
      wtxt('50% OFF', flash.x * T + T / 2, flash.y * T - 2, '#ff9ad8', 9);
  }
  // tills: lit up while he carries bags
  find('C').forEach(function (c) {
    g.fillStyle =
      held > 0
        ? reduceMotion || Math.floor(tm * 3) % 2
          ? 'rgba(140,220,90,.55)'
          : 'rgba(140,220,90,.3)'
        : 'rgba(255,216,74,.14)';
    g.fillRect(c[0] * T + 2, c[1] * T + 2, T - 4, T - 4);
  });
  if (held > 0)
    groups(find('C')).forEach(function (gr) {
      wtxt('PAY', gr[0][0] * T + T / 2, gr[0][1] * T - 4, '#8fd14f', 8);
    });
  // the rush, counting down by the entrance
  if (!rushed && rushT < 10) {
    var e0 = ex[0];
    wtxt('SALE RUSH IN ' + Math.ceil(rushT), e0[0] * T + T / 2, e0[1] * T + T + 12, '#ff9ad8', 9);
  }
  // the trail of price tags
  for (i = 0; i < N; i++)
    if (tags[i]) {
      var tx = (i % COLS) * T + T / 2,
        ty = Math.floor(i / COLS) * T + T / 2 + 4,
        hot = flash && flash.set[i];
      g.fillStyle = '#1a1020';
      g.fillRect(tx - 3, ty - 3, 6, 6);
      g.fillStyle = hot ? '#ff5aa0' : '#ffd84a';
      g.fillRect(tx - 2, ty - 2, 4, 4);
      g.fillStyle = '#fff6c0';
      g.fillRect(tx - 2, ty - 2, 2, 2);
    }
  // headphones: big blinking pickups
  powers.forEach(function (p) {
    if (p.got) return;
    var px = p.x * T + T / 2,
      py = p.y * T + T / 2,
      on = reduceMotion || Math.floor(tm * 4) % 2;
    g.fillStyle = 'rgba(127,208,255,' + (on ? 0.55 : 0.25) + ')';
    g.beginPath();
    g.arc(px, py + 2, 14, 0, Math.PI * 2);
    g.fill();
    drawIcon(g, 'phones', px - 11, py - 10, 22);
  });
  // lucky bags on the shelves
  bags.forEach(function (b) {
    if (b.state !== 'shelf') return;
    var px = b.x * T + T / 2,
      py = b.y * T + T / 2,
      bb = reduceMotion ? 0 : Math.round(Math.sin(tm * 3 + b.x) * 2);
    g.fillStyle =
      'rgba(255,216,74,' + (reduceMotion ? 0.35 : 0.25 + 0.15 * Math.sin(tm * 5 + b.y)) + ')';
    g.beginPath();
    g.arc(px, py + 2, 15, 0, Math.PI * 2);
    g.fill();
    drawIcon(g, 'luck', px - 12, py - 14 + bb, 24);
    if (!reduceMotion && Math.random() < 0.04)
      parts.push({
        x: b.x + rnd(-0.4, 0.4),
        y: b.y - 0.4,
        vx: 0,
        vy: -1,
        life: 0.5,
        t: 0,
        c: '#ffd84a',
      });
  });
  // the bonus sale item
  if (bonus && (bonus.t > 2.5 || reduceMotion || Math.floor(tm * 6) % 2)) {
    var bpx = bonus.x * T + T / 2,
      bpy = bonus.y * T + T / 2,
      bb = reduceMotion ? 0 : Math.round(Math.sin(tm * 4) * 2);
    g.fillStyle = '#1a1020';
    g.beginPath();
    g.arc(bpx, bpy + bb, 14, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffd84a';
    g.beginPath();
    g.arc(bpx, bpy + bb, 12, 0, Math.PI * 2);
    g.fill();
    drawIcon(g, bonus.kind, bpx - 9, bpy - 9 + bb, 18);
  }
  if (state === 'play' || state === 'caught')
    goalTiles().forEach(function (t) {
      beacon(
        t[0],
        t[1],
        open
          ? '#8fd14f'
          : her && !her.found && t[0] === her.x && t[1] === her.y
            ? '#ff9ad8'
            : '#ffd84a',
      );
    });
  // characters, back to front
  var actors = crowd.map(function (c) {
    return { y: c.y, c: c };
  });
  walkers.forEach(function (c) {
    if (c.wait <= 0) actors.push({ y: c.y, w: c });
  });
  actors.push({ y: hero.y + 0.01, me: true });
  if (her) actors.push({ y: her.y, her: true });
  actors.sort(function (a, b) {
    return a.y - b.y;
  });
  var cheer = state === 'clear';
  actors.forEach(function (a) {
    if (a.me) {
      var blink = invuln > 0 && !reduceMotion && Math.floor(tm * 12) % 2;
      if (hidden) {
        wtxt('zZ', hero.x * T + T / 2, hero.y * T - 6, '#c8a8ff', 8);
        return;
      }
      var face = state === 'caught' && !reduceMotion ? Math.floor(tm * 10) % 4 : hero.face; // caught: he spins
      if (!blink)
        drawWalker(manImg, hero.x, hero.y, face, hero.moving && state === 'play', hero.step, cheer);
      if (powerT > 0 && state === 'play')
        drawIcon(g, 'phones', hero.x * T + T / 2 - 9, hero.y * T - 26, 18);
    } else if (a.her) {
      drawWalker(
        herImg,
        her.x,
        her.y,
        her.found ? her.face : 2,
        her.found && hero.moving,
        her.step,
        cheer || (!her.found && Math.floor(tm * 1.5) % 2 === 0),
      );
      if (!her.found && (reduceMotion || Math.floor(tm * 2) % 2))
        drawIcon(g, 'heart', her.x * T + T / 2 - 8, her.y * T - 28, 16);
    } else if (a.w) drawWalkerShopper(a.w);
    else drawShopper(a.c);
  });
  // what he's carrying, and how he feels about it
  if (state !== 'clear') {
    var hpx = hero.x * T + T / 2,
      hpy = hero.y * T + T / 2;
    for (i = 0; i < held; i++) drawIcon(g, 'luck', hpx + 10 + i * 7, hpy - 4 - i * 3, 14);
    if (slowT > 0) {
      drawIcon(g, 'knit', hpx - 24, hpy - 30, 14);
      wtxt('XL', hpx - 17, hpy - 34, '#ffb0b0', 6);
    }
    if (speedT > 0) drawIcon(g, 'shoes', hpx - 24, hpy - 30, 14);
  }
  if (state === 'caught' && caughtBy) {
    bubble(KINDS[caughtBy.kind].line, caughtBy.x * T + T / 2, caughtBy.y * T - 22, '#1a1020');
    for (i = 0; i < 3; i++) {
      var an = tm * 5 + i * 2.1;
      wtxt(
        '*',
        hero.x * T + T / 2 + Math.cos(an) * 12,
        hero.y * T - 20 + Math.sin(an) * 4,
        '#ffd84a',
        8,
      );
    }
  }
  parts.forEach(function (p) {
    g.globalAlpha = 1 - p.t / p.life;
    g.fillStyle = p.c;
    g.fillRect(p.x * T + T / 2 - 1.5, p.y * T + T / 2 - 1.5, 3, 3);
  });
  g.globalAlpha = 1;
  pops.forEach(function (p) {
    g.globalAlpha = Math.min(1, (p.life - p.t) * 3);
    wtxt(
      p.text,
      clamp(p.x * T + T / 2, camX + 70, camX + vw / scale - 70),
      p.y * T + T / 2 - p.t * 18,
      p.col,
      9,
    );
  });
  g.globalAlpha = 1;
  // screen space: a blue wash while the headphones are on, and off-screen pointers
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (powerT > 0 && state === 'play') {
    g.fillStyle =
      'rgba(60,110,255,' +
      (powerT < 2 && !reduceMotion && Math.floor(tm * 6) % 2 ? 0.04 : 0.1) +
      ')';
    g.fillRect(0, 0, vw, vh);
  }
  if (openT > 0 && !reduceMotion) {
    g.fillStyle = 'rgba(120,255,150,' + (openT / 2.5) * 0.25 + ')';
    g.fillRect(0, 0, vw, vh);
  }
  if (state === 'play' || state === 'caught') {
    var pts = goalTiles().map(function (t) {
      return { x: t[0], y: t[1], c: open ? '#8fd14f' : '#ffd84a', goal: true };
    });
    if (bonus) pts.push({ x: bonus.x, y: bonus.y, c: '#ffd84a', goal: true });
    crowd.forEach(function (c) {
      if (c.mode !== 'sulk')
        pts.push({ x: c.x, y: c.y, c: c.mode === 'scared' ? '#3a6aff' : KINDS[c.kind].col });
    });
    pts.forEach(function (p) {
      edgeArrow((p.x * T + T / 2 - camX) * scale, (p.y * T + T / 2 - camY) * scale, p.c, p.goal);
    });
  }
  drawHud();
}
function edgeArrow(sx, sy, col, goal) {
  var m = 14;
  if (sx >= 0 && sx <= vw && sy >= 0 && sy <= vh) return;
  var cx = vw / 2,
    cy = vh / 2,
    dx = sx - cx,
    dy = sy - cy,
    k = Math.min((vw / 2 - m) / Math.abs(dx || 1e-6), (vh / 2 - m) / Math.abs(dy || 1e-6)),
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
/* the goal as a strip: tags left (counting down), Arielle on the street, then the exit */
function drawGoals(g, w, h, center, u) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.imageSmoothingEnabled = false;
  var s = Math.min(24 * u, h - 12 * u),
    gap = s * 0.45,
    list = [],
    open = exitOpen(),
    blink = reduceMotion || Math.floor(tm * 3) % 2;
  list.push({ k: 'coin', done: tagCount === 0, now: tagCount > 0, count: tagCount });
  if (her) list.push({ k: 'heart', done: her.found, now: !her.found });
  list.push({ arrow: 1 });
  list.push({ k: 'exit', done: false, now: open });
  g.font = Math.round(10 * u) + 'px ' + FONT;
  var tw = 0;
  list.forEach(function (l) {
    tw += l.arrow
      ? gap + 4 * u
      : s + gap + (l.count ? g.measureText(String(l.count)).width + 4 * u : 0);
  });
  var x = center ? (w - tw) / 2 : 0,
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
    g.fillStyle = l.now && blink && !l.count ? '#ffd84a' : '#000';
    g.fillRect(x - 2 * u, y - 2 * u, s + 4 * u, s + 4 * u);
    g.fillStyle = l.done ? '#3a5a2a' : '#3a2622';
    g.fillRect(x, y, s, s);
    g.globalAlpha = l.done ? 0.55 : 1;
    drawIcon(g, l.k, x + 2 * u, y + 2 * u, s - 4 * u);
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
  return tw;
}
var scratch = document.createElement('canvas');
function drawHud() {
  var w = hudCv.width,
    h = hudCv.height,
    g = hx;
  if (!w || !h) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  if (state === 'title' || !map) return;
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
    small ? 'ST' + (stageI + 1) : 'STAGE ' + (stageI + 1) + '/4',
    8,
    H / 2 - (small ? 8 : 0),
  );
  for (var i = 0; i < 3; i++) {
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
  drawGoals(scratch.getContext('2d'), cw, ch, true, u);
  g.drawImage(scratch, left, 0, gw, H);
}

/* ---------- loop + input ---------- */
var last = 0;
function frame(ts) {
  var dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  if (!document.hidden) update(dt);
  draw();
  requestAnimationFrame(frame);
}
function setWant(dx, dy) {
  if (!hero) return;
  hero.want = [dx, dy];
}
var sw = null;
view.addEventListener('pointerdown', function (e) {
  if (state === 'card') {
    go();
    return;
  }
  if (state !== 'play') return;
  sw = { x: e.clientX, y: e.clientY, moved: false };
  try {
    view.setPointerCapture(e.pointerId);
  } catch (err) {}
});
view.addEventListener('pointermove', function (e) {
  if (!sw) return;
  var dx = e.clientX - sw.x,
    dy = e.clientY - sw.y;
  if (Math.abs(dx) + Math.abs(dy) > 18) {
    if (Math.abs(dx) > Math.abs(dy)) setWant(Math.sign(dx), 0);
    else setWant(0, Math.sign(dy));
    sw.x = e.clientX;
    sw.y = e.clientY;
    sw.moved = true;
  }
});
view.addEventListener('pointerup', function (e) {
  if (!sw) return;
  if (!sw.moved && hero) {
    // a tap: head toward where he tapped
    var r = view.getBoundingClientRect(),
      px = (hero.x * T + T / 2 - camX) * scale,
      py = (hero.y * T + T / 2 - camY) * scale,
      dx = e.clientX - r.left - px,
      dy = e.clientY - r.top - py;
    if (Math.abs(dx) + Math.abs(dy) > 10) {
      if (Math.abs(dx) > Math.abs(dy)) setWant(Math.sign(dx), 0);
      else setWant(0, Math.sign(dy));
    }
  }
  sw = null;
});
view.addEventListener('pointercancel', function () {
  sw = null;
});
Array.prototype.forEach.call(document.querySelectorAll('.dpad button'), function (b) {
  var d = b.getAttribute('data-d').split(',').map(Number);
  b.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    initAudio();
    if (state === 'card') {
      go();
      return;
    }
    setWant(d[0], d[1]);
    b.classList.add('down');
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
    b.addEventListener(ev, function () {
      b.classList.remove('down');
    });
  });
});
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
    if (state === 'card') {
      go();
      return;
    }
    setWant(KEYS[k][0], KEYS[k][1]);
    return;
  }
  if (k === ' ' || k === 'Enter') {
    e.preventDefault();
    if (e.repeat) return;
    if (state === 'title') startGame();
    else if (state === 'card') go();
    else if (state === 'over') startGame();
  } else if (k === 'm' || k === 'M') toggleMute();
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
Array.prototype.forEach.call(document.querySelectorAll('.lvl'), function (b) {
  b.addEventListener('click', function () {
    setLevel(+b.getAttribute('data-level'));
    startGame();
  });
});
document.getElementById('go').addEventListener('click', function (e) {
  e.stopPropagation();
  go();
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
requestAnimationFrame(frame);
