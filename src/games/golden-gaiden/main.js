// golden-gaiden: game code. Built into one inline script by tools/build-games.mjs.
//
// A board game about a year of running a tiny bar in Golden Gai. The rules live in rules.js;
// this file is the table: the board and the bar drawn on the canvas, the dice, the pawn walking
// round the alleys, and the cards and buttons in the DOM. A month goes:
//   'roll' (ROLL) -> 'rolling' -> 'choose' (one die or both) -> 'moving' -> 'card' (the square)
//   -> 'close' (closing time: takings and rent) -> the next month's 'roll', or the game-over.
// The file runs top to bottom as: config, state, helpers, the month, coach tips, update,
// drawing, input, menus, sound.
import { beep, initAudio, unlockAudio, muteButton } from '../engine/audio';
import { img, pixelPainter, textPainter, clamp, lerp, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { PPL_IMG } from './assets.js';
import * as R from './rules.js';

/* ---------- config ---------- */

const W = 320,
  H = 480,
  SCALE = 2,
  MAX_SCORE = 200000;
const SQ = 42, // a board square, world px
  BX = 13, // the board's top-left corner
  BY = 60,
  STEPS_Y = BY + 7 * SQ + 4; // the ROLL / MOVE / DEAL / CLOSE strip under the board
const IN_X0 = BX + SQ, // the bar, inside the ring
  IN_Y0 = BY + SQ,
  IN_X1 = BX + 6 * SQ,
  IN_Y1 = BY + 6 * SQ;
const COUNTER_Y = 212; // the counter top, in the bar
const STEP_TIME = 0.17, // the pawn's hop from one square to the next
  ROLL_TIME = 0.75;
// people atlas: 96x124 cells, him_stand, him_dizzy2, her_stand, her_dizzy2; feet 4 px above the bottom
const CELL_W = 96,
  CELL_H = 124,
  FRAME = { him: 0, himHold: 1, her: 2, herHold: 3 };
const MONTH_NAMES = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

/* How each trouble-maker looks when they walk up to the counter (see drawFigure). */
const LOOKS = {
  salaryman: { skin: '#f0c49a', hair: '#1a1410', style: 'short', top: '#5a6070', bottom: '#3a3e48', tie: '#c8322f', flush: true },
  broke: { skin: '#e8b88a', hair: '#3a2a1a', style: 'messy', top: '#8a7a5a', bottom: '#4a4038', flush: true },
  students: { skin: '#f2caa0', hair: '#141018', style: 'short', top: '#202a48', bottom: '#202a48', flush: true },
  landlord: { skin: '#e2b48c', hair: '#d8d8d0', style: 'bald', top: '#6a4a2a', bottom: '#4a3a2a', glasses: true, prop: 'cane' },
  neighbour: { skin: '#f0c49a', hair: '#ff6fae', style: 'spiky', top: '#1a1a1a', bottom: '#2a2a3a', prop: 'mic' },
  mama: { skin: '#f6d2b0', hair: '#2a1a20', style: 'big', top: '#b0306a', bottom: '#b0306a', prop: 'fan', lips: true },
  tourist: { skin: '#f6d0b8', hair: '#d8a040', style: 'cap', top: '#3ac0a0', bottom: '#d8c8a0', prop: 'camera' },
  brawler: { skin: '#e0a880', hair: '#101010', style: 'short', top: '#e8e8e0', bottom: '#2a3a6a', flush: true },
  suits: { skin: '#e8bc94', hair: '#101010', style: 'slick', top: '#7a3ab0', bottom: '#5a2a80', shades: true },
  singer: { skin: '#f0c49a', hair: '#5a3a20', style: 'short', top: '#c86a2a', bottom: '#3a3a48', flush: true, prop: 'mic' },
  inspector: { skin: '#f0c8a0', hair: '#1a1410', style: 'cap', top: '#e8ecf0', bottom: '#3a4a5a', glasses: true, prop: 'clip' },
}; // prettier-ignore
/* Hiro, the proprietor: indigo samue jacket, white hachimaki headband, a fan for the grill. */
const HIRO = {
  skin: '#eebc90',
  hair: '#1a1410',
  style: 'hachimaki',
  top: '#2a3a6a',
  bottom: '#2a2a3a',
  prop: 'uchiwa',
};
/* Who sits on the stools (seen from behind): hair and jacket colours. */
const CROWD = [
  ['#1a1410', '#4a5468'],
  ['#3a2414', '#8a2a30'],
  ['#c8c0b0', '#3a4a3a'],
  ['#141018', '#d8b040'],
  ['#5a3a20', '#2a3a6a'],
  ['#1a1410', '#6a4a7a'],
  ['#2a1a10', '#c86a2a'],
  ['#d8a040', '#3ac0a0'],
  ['#101010', '#e8e8e0'],
];

/* ---------- canvas, DOM and drawing helpers ---------- */

const cv = document.getElementById('game'),
  ctx = cv.getContext('2d');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
const elTitle = document.getElementById('title'),
  elOver = document.getElementById('over'),
  elPad = document.getElementById('pad'),
  elCard = document.getElementById('card'),
  elCoach = document.getElementById('coach');
const reduceMotion = prefersReducedMotion();
const px = pixelPainter(ctx);
const txt = textPainter(ctx);
const people = img(PPL_IMG);
const best = bestScore('golden-gaiden.best');

/* ---------- state ---------- */

let level = R.LEVELS[0];
let s = R.newGame(level, Math.random); // the game's rules state (rules.js)
let phase = 'title', // 'title' | 'roll' | 'rolling' | 'choose' | 'moving' | 'card' | 'close' | 'over'
  clock = 0,
  bestSoFar = best.read();
let dice = [1, 1],
  rollT = 0, // counts down through the dice tumbling
  options = [], // this roll's moves: [{ label, steps, to }]
  path = [], // squares still to hop through
  hopT = 0, // the current hop's progress (0..1)
  pawnFrom = 0, // the square the pawn is hopping from
  visitor = null, // who is at the counter: a LOOKS key
  stress = 0, // Hiro (and his guests) hold their heads while > 0
  monthLog = [], // this month's lines for the closing card: [label, value, colour]
  popups = [],
  sparks = [],
  wildFlash = {}, // square -> seconds left of its flip flash
  wildBefore = 0, // wild squares before the last change, to spot new ones
  moneyShown = 0, // the money in the HUD, counting toward s.money
  overT = 0;
let seen = {}; // coach tips already shown this game

function fmt(k) {
  const sign = k < 0 ? '-' : '';
  return sign + '¥' + String(Math.abs(Math.round(k))) + 'k';
}
function signed(k) {
  return (k > 0 ? '+' : k < 0 ? '-' : '') + '¥' + String(Math.abs(Math.round(k))) + 'k';
}
function centre(i) {
  const c = R.cell(i);
  return { x: BX + c.x * SQ + SQ / 2, y: BY + c.y * SQ + SQ / 2 };
}
function pop(text, x, y, color, life) {
  popups.push({ text: text, x: x, y: y, color: color || '#fff3dc', t: 0, life: life || 1.4 });
}
function burst(x, y, color, n) {
  for (let k = 0; k < (n || 10); k++) {
    const a = Math.random() * Math.PI * 2,
      v = 30 + Math.random() * 50;
    sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, t: 0, c: color });
  }
}
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

/** "+¥20k  -2 ORDER" for an fx, as HTML (green good, red bad). */
function fxHtml(fx) {
  if (!fx) return '';
  if (fx.chance) {
    const p = Math.round(fx.chance.p * 100);
    const win = fxHtml(fx.chance.win) || 'nothing';
    const lose = fxHtml(fx.chance.lose) || 'nothing';
    return String(p) + '%: ' + win + '<br>' + String(100 - p) + '%: ' + lose;
  }
  if (fx.inspect) return 'ORDER 5+: <span class="g">+1 ORDER</span><br>else <span class="r">-¥30k</span>';
  const parts = [];
  if (fx.money) parts.push('<span class="' + (fx.money > 0 ? 'g' : 'r') + '">' + signed(fx.money) + '</span>');
  if (fx.order) parts.push('<span class="' + (fx.order > 0 ? 'g' : 'r') + '">' + (fx.order > 0 ? '+' : '') + String(fx.order) + ' ORDER</span>');
  if (fx.rent) parts.push('<span class="r">RENT +' + String(fx.rent) + 'k/mo</span>');
  if (fx.rent === 0) parts.push('<span class="g">lease: no rise</span>');
  if (fx.iou) parts.push('<span class="p">TAB ' + String(fx.iou) + 'k</span>');
  return parts.join(' ');
} // prettier-ignore
/** A one-line plain description of a resolved fx, for the closing card. */
function fxText(fx) {
  const parts = [];
  if (fx.money) parts.push(signed(fx.money));
  if (fx.order) parts.push((fx.order > 0 ? '+' : '') + String(fx.order) + ' ORDER');
  if (fx.rent) parts.push('rent +' + String(fx.rent) + 'k');
  if (fx.iou) parts.push('tab ' + String(fx.iou) + 'k');
  return parts.length ? parts.join(' ') : 'no change';
}
/** Floats an fx's numbers up from the HUD. */
function popFx(fx) {
  if (fx.money) pop(signed(fx.money), 150, 26, fx.money > 0 ? '#7fe08a' : '#ff7a8a');
  if (fx.order) pop((fx.order > 0 ? '+' : '') + String(fx.order) + ' ORDER', 60, 40, fx.order > 0 ? '#7fe08a' : '#ff7a8a');
  if (fx.rent) pop('RENT +' + String(fx.rent) + 'k', 250, 40, '#ff7a8a');
} // prettier-ignore

/* ---------- the month ---------- */

function startGame() {
  initAudio();
  unlockAudio();
  s = R.newGame(level, Math.random);
  seen = {};
  popups = [];
  sparks = [];
  wildFlash = {};
  wildBefore = R.wildCount(s);
  moneyShown = s.money;
  visitor = null;
  stress = 0;
  overT = 0;
  elTitle.hidden = true;
  elOver.hidden = true;
  startMonth();
}

function startMonth() {
  coachTip = '';
  monthLog = [];
  visitor = null;
  phase = 'roll';
  hideCard();
  setPad([
    {
      id: 'roll',
      html:
        'ROLL<small>' + MONTH_NAMES[s.month - 1] + ': month ' + String(s.month) + ' of 12</small>',
      onPick: roll,
    },
  ]);
  coach();
}

function roll() {
  if (phase !== 'roll') return;
  phase = 'rolling';
  rollT = ROLL_TIME;
  dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
  elPad.hidden = true;
  sfx.roll();
  coach();
}

function offerMoves() {
  phase = 'choose';
  coachTip = '';
  options = R.moves(dice[0], dice[1]).map(function (m) {
    return { label: m.label, steps: m.steps, to: (s.pos + m.steps) % R.N };
  });
  setPad(
    options.map(function (m) {
      const kind = R.kindAt(s, m.to);
      return {
        id: 'move' + m.label,
        kind: kind,
        html:
          '<span style="font-size:3.2cqw">MOVE ' + m.label + '</span><small>to ' + R.KINDS[kind].name + '<br>' +
          preview(kind, m) + '</small>',
        onPick: function () {
          move(m);
        },
      };
    }),
  ); // prettier-ignore
  coach();
}

/** What a square will do, in a few words, for the move buttons. */
function preview(kind, m) {
  const passes = s.pos + m.steps > R.N && m.to !== 0;
  const extra = passes ? '<br>+pass bar' : '';
  switch (kind) {
    case 'bar':
      return '+' + String(R.barPay(s)) + 'k +1 ORDER';
    case 'reg':
      return '+' + String(R.regularsPay(s)) + 'k' + extra;
    case 'trb':
      return 'a problem!' + extra;
    case 'shop':
      return 'upgrades' + extra;
    case 'assoc':
      return '+2 ORDER' + extra;
    case 'tab':
      return (s.ious.length ? String(s.ious.length) + ' owe you' : 'no tabs') + extra;
    case 'luck':
      return 'a surprise' + extra;
    default:
      return '';
  }
}

function move(m) {
  if (phase !== 'choose') return;
  phase = 'moving';
  elPad.hidden = true;
  path = [];
  for (let k = 1; k <= m.steps; k++) path.push((s.pos + k) % R.N);
  pawnFrom = s.pos;
  hopT = 0;
  coachTip = '';
  coach();
}

/** Called each time the pawn lands on a square during a move. */
function hopped(i) {
  s.pos = i;
  sfx.step();
  if (i === 0 && path.length > 0) {
    // passing your bar (landing on it is handled as its square)
    s.money += R.barPay(s);
    monthLog.push(['Passed your bar: bottle-keep fees', '+' + String(R.barPay(s)) + 'k', 'g']);
    const c = centre(0);
    pop('+' + String(R.barPay(s)) + 'k', c.x, c.y - 14, '#ffd257');
    sfx.coin();
    tip('passbar', 'Passed <span class="y">HOME</span>: the bottle-keep fees, +' + String(R.barPay(s)) + 'k. Passing it pays every lap.');
  } // prettier-ignore
}

function arrived() {
  const kind = R.kindAt(s, s.pos);
  const c = centre(s.pos);
  burst(c.x, c.y, R.KINDS[kind].color, 8);
  switch (kind) {
    case 'bar':
      autoSquare('HOME', 'Home. You tidy up and collect the bottle-keep fees.', { money: R.barPay(s), order: 1 }, 'bar');
      break;
    case 'reg':
      autoSquare('CASH: REGULARS', 'Your regulars bring their friends: ' + String(s.seats) + ' stools x 7k x ORDER.', { money: R.regularsPay(s) }, 'reg');
      break;
    case 'assoc':
      autoSquare('RULES: THE ASSOCIATION', 'The Golden Gai association meets. Everyone agrees on the rules again. Dues: 5k.', { money: -5, order: 2 }, 'assoc');
      break;
    case 'luck': {
      const l = R.LUCKY[Math.floor(Math.random() * R.LUCKY.length)];
      autoSquare('LUCKY: ' + l.title, l.text, l.fx, 'luck');
      break;
    }
    case 'tab':
      tabSquare();
      break;
    case 'shop':
      shopSquare();
      break;
    case 'trb':
      troubleSquare();
      break;
    default:
      break;
  }
} // prettier-ignore

/** A square that just happens: show it, apply it, OK goes to closing time. */
function autoSquare(title, text, fx, kind) {
  phase = 'card';
  const r = R.apply(s, fx, Math.random);
  popFx(r.fx);
  monthLog.push([title, fxText(r.fx), r.fx.money < 0 || r.fx.order < 0 ? 'r' : 'g']);
  if (r.fx.money > 0) sfx.coin();
  if (r.fx.order > 0) sfx.calm();
  showCard({
    title: title,
    color: R.KINDS[kind].color,
    text: text,
    lines: [['', fxHtml(r.fx)]],
    buttons: [{ html: 'OK', go: true, onPick: closeMonth }],
  });
  tip('sq-' + kind, SQUARE_TIPS[kind]);
}

const SQUARE_TIPS = {
  bar: '<span class="y">HOME</span>: landing here pays the bottle-keep fees and +1 <span class="g">ORDER</span>.',
  reg: '<span class="b">CASH</span> pay more the more stools you have and the higher your <span class="g">ORDER</span>.',
  assoc: 'The green <span class="g">RULES</span> square is how you win back <span class="g">ORDER</span>. Aim for it when ORDER drops.',
  luck: '<span class="y">LUCKY</span> squares are a surprise, nearly always a good one.',
  tab: '<span class="p">TABS</span>: everyone who ran a tab pays you back x1.5, or skips town (4 in 10 do).',
  shop: 'Upgrades last all year: the sooner you buy, the more they pay. Keep enough for the rent!',
  trb: '<span class="r">DRAMA</span>: pick how to deal with it. Cash now, or <span class="g">ORDER</span> for later? Each choice shows exactly what it costs.',
}; // prettier-ignore

function tabSquare() {
  phase = 'card';
  if (s.ious.length === 0) {
    autoSquare(
      'TABS',
      'Nobody owes you anything. A regular settles his bill early anyway.',
      { money: 10 },
      'tab',
    );
    return;
  }
  const results = R.collectTabs(s, Math.random);
  const lines = results.map(function (t) {
    return [
      'Tab of ' + String(t.owed) + 'k',
      t.paid
        ? '<span class="g">paid +' + String(t.got) + 'k</span>'
        : '<span class="r">skipped town</span>',
    ];
  });
  const got = results.reduce(function (a, t) {
    return a + t.got;
  }, 0);
  if (got > 0) {
    pop(signed(got), 150, 26, '#7fe08a');
    sfx.coin();
  } else sfx.nope();
  monthLog.push([
    'Tabs collected',
    got > 0 ? '+' + String(got) + 'k' : 'nothing',
    got > 0 ? 'g' : 'r',
  ]);
  showCard({
    title: 'TABS',
    color: R.KINDS.tab.color,
    text: 'You go round the alleys collecting what people owe.',
    lines: lines,
    buttons: [{ html: 'OK', go: true, onPick: closeMonth }],
  });
  tip('sq-tab', SQUARE_TIPS.tab);
}

function shopSquare() {
  phase = 'card';
  const offers = R.shopOffers(s, Math.random);
  const buttons = offers.map(function (key, i) {
    const u = R.UPGRADES[key];
    const afford = s.money >= u.cost;
    return {
      html:
        '<span class="k">' + String(i + 1) + '</span><span class="l">' + u.name + '<br><span style="font-size:2.2cqw">' +
        u.text + '</span></span><span class="fx"><span class="r">-¥' + String(u.cost) + 'k</span>' +
        (afford && s.money - u.cost < s.rent ? '<br><span class="r">rent!</span>' : '') + '</span>',
      disabled: !afford,
      onPick: function () {
        if (!R.buy(s, key)) return;
        sfx.buy();
        pop('-' + String(u.cost) + 'k', 150, 26, '#ff7a8a');
        monthLog.push(['Bought: ' + u.name, '-' + String(u.cost) + 'k', 'y']);
        closeMonth();
      },
    };
  }); // prettier-ignore
  buttons.push({
    html:
      '<span class="k">' +
      String(buttons.length + 1) +
      '</span><span class="l">Save my money</span>',
    onPick: function () {
      monthLog.push(['Shop: bought nothing', '', '']);
      closeMonth();
    },
  });
  showCard({
    title: 'SHOP',
    color: R.KINDS.shop.color,
    text: 'You have ' + fmt(s.money) + '. Rent is ' + String(s.rent) + 'k a month. Buy one?',
    buttons: buttons,
  });
  tip('sq-shop', SQUARE_TIPS.shop);
}

function troubleSquare() {
  phase = 'card';
  const card = R.drawCard(s, Math.random);
  visitor = card.who;
  stress = 99;
  sfx.trouble();
  const wild = R.isWild(s, s.pos);
  let opts = card.opts;
  if (card.landlord && s.owned.lease) opts = [{ label: 'Show him your lease', fx: {} }];
  const buttons = opts.map(function (o, i) {
    const fx = R.adjusted(s, o.fx, true);
    return {
      html:
        '<span class="k">' + String(i + 1) + '</span><span class="l">' + o.label + '</span><span class="fx">' +
        (fxHtml(fx) || 'nothing') + '</span>',
      onPick: function () {
        const r = R.apply(s, fx, Math.random);
        popFx(r.fx);
        const bad = (r.fx.money || 0) < 0 || (r.fx.order || 0) < 0 || (r.fx.rent || 0) > 0;
        if (r.won === true) sfx.win1();
        else if (r.won === false || bad) sfx.nope();
        else sfx.calm();
        const luck = r.won === null ? '' : r.won ? ' (lucky!)' : ' (unlucky)';
        monthLog.push([card.title + ': ' + o.label + luck, fxText(r.fx), bad ? 'r' : 'g']);
        stress = 0.6;
        closeMonth();
      },
    };
  }); // prettier-ignore
  showCard({
    title: (wild ? 'WILD DRAMA: ' : 'DRAMA: ') + card.title,
    color: R.KINDS.trb.color,
    text: card.text,
    buttons: buttons,
  });
  if (wild) tip('wild-land', 'That square went <span class="r">wild</span> because <span class="g">ORDER</span> is under 6. Raise ORDER and it turns back.');
  else tip('sq-trb', SQUARE_TIPS.trb);
} // prettier-ignore

/** Closing time: takings, rent, ORDER slips; the card shows the month's ledger. */
function closeMonth() {
  if (s.over) {
    // the police came during the square (ORDER hit 0)
    endGame();
    return;
  }
  phase = 'close';
  visitor = null;
  const factor = R.orderFactor(s).toFixed(1);
  const res = R.closeMonth(s);
  pop('+' + String(res.takings) + 'k', 120, 26, '#7fe08a');
  pop('-' + String(res.rent) + 'k', 180, 26, '#ff7a8a', 1.8);
  if (res.drift) pop('-' + String(res.drift) + ' ORDER', 60, 40, '#ff7a8a', 1.8);
  sfx.close();
  const lines = monthLog.map(function (l) {
    return [l[0], l[2] ? '<span class="' + l[2] + '">' + l[1] + '</span>' : l[1]];
  });
  lines.push(['Takings (' + String(s.seats) + ' stools x16k x' + factor + (s.owned.karaoke ? ' x1.3' : '') + ')', '<span class="g">+' + String(res.takings) + 'k</span>']);
  lines.push(['Rent', '<span class="r">-' + String(res.rent) + 'k</span>']);
  if (res.drift) lines.push([s.owned.karaoke && !s.owned.rules ? 'ORDER slips (and the karaoke)' : s.owned.karaoke ? 'The karaoke wears on ORDER' : 'ORDER slips: the alley never sleeps', '<span class="r">-' + String(res.drift) + ' ORDER</span>']);
  lines.push(['<span class="y">Money</span>', '<span class="y">' + fmt(s.money) + '</span>']);
  const short = s.money + R.takings(s) - s.rent;
  if (!s.over && short < 0) lines.push(['<span class="r">Next month you are ' + String(-short) + 'k short of rent! Find money.</span>', '']);
  const last = s.over !== null;
  let title = 'CLOSING TIME: ' + MONTH_NAMES[Math.min(11, s.month - (last ? 1 : 2))];
  if (last && s.over === 'year') title = 'CLOSING TIME: DEC';
  showCard({
    title: title,
    color: '#ffd257',
    lines: lines,
    buttons: [{ html: !last ? 'NEXT MONTH' : s.over === 'year' ? 'SEE THE YEAR' : 'GAME OVER', go: true, onPick: last ? endGame : startMonth }],
  });
  tip('close', 'Every month ends like this: each stool earns <span class="y">16k x ORDER</span>, you pay rent, and <span class="g">ORDER</span> slips by 1 on its own.');
} // prettier-ignore

function endGame() {
  phase = 'over';
  hideCard();
  elPad.hidden = true;
  elCoach.hidden = true;
  const base = R.baseScore(s);
  const score = Math.min(MAX_SCORE, Math.round(base * level.m));
  if (score > bestSoFar) {
    bestSoFar = score;
    best.save(score);
  }
  reportScore(score);
  const V = {
    year: s.order >= 8 ? 'BAR OF THE YEAR' : 'MADE IT',
    shut: 'SHUT DOWN',
    evicted: 'EVICTED',
  };
  document.getElementById('verdict').textContent = V[s.over] || 'CLOSED';
  document.getElementById('final').textContent = String(score);
  document.getElementById('rank').textContent =
    score >= bestSoFar && score > 0 ? 'NEW BEST!' : 'BEST ' + String(bestSoFar);
  const story = {
    year:
      'A whole year in Golden Gai. You finish with ' + fmt(s.money) + ' and ORDER ' + String(s.order) +
      ' (+' + String(s.order * R.ORDER_BONUS) + 'k bonus).',
    shut:
      'ORDER hit 0: the alley turned into Sodom and Gomorrah and the police padlocked your door in ' +
      MONTH_NAMES[s.month - 1] + '. They confiscate half your money.',
    evicted:
      'You could not make rent in ' + MONTH_NAMES[s.month - 1] + '. The landlord changes the locks. Keep enough for the rent next time!',
  }; // prettier-ignore
  document.getElementById('story').textContent = story[s.over] || '';
  document.getElementById('stats').textContent =
    String(s.seats) + ' stools, ' + String(Object.keys(s.owned).length) + ' upgrades, ' +
    String(s.stats.troubles) + ' troubles, rent ' + String(s.rent) + 'k, takings ' +
    String(s.stats.takings) + 'k'; // prettier-ignore
  document.getElementById('mode').textContent = levelLabel(level, base);
  overT = 1.2;
  if (s.over === 'year') sfx.win();
  else sfx.over();
}

/* ---------- cards and buttons ---------- */

let cardButtons = [];

function setPad(list) {
  elPad.innerHTML = '';
  list.forEach(function (b) {
    const e = el('button', 'act', b.html);
    e.type = 'button';
    if (b.kind) e.style.background = R.KINDS[b.kind].color;
    e.addEventListener('click', function () {
      b.onPick();
    });
    elPad.appendChild(e);
  });
  elPad.hidden = false;
}

function showCard(c) {
  elCard.innerHTML = '';
  const h = el('h2', '', c.title);
  h.style.color = c.color;
  elCard.appendChild(h);
  if (c.text) elCard.appendChild(el('p', 'text', c.text));
  if (c.lines && c.lines.length) {
    const ul = el('ul', 'lines');
    c.lines.forEach(function (l) {
      const li = el('li');
      li.appendChild(el('span', '', l[0]));
      li.appendChild(el('span', '', l[1]));
      ul.appendChild(li);
    });
    elCard.appendChild(ul);
  }
  const box = el('div', 'choices');
  cardButtons = c.buttons;
  c.buttons.forEach(function (b) {
    const e = el('button', 'opt' + (b.go ? ' go' : ''), b.html);
    e.type = 'button';
    e.disabled = b.disabled === true;
    e.addEventListener('click', function () {
      if (e.disabled) return;
      sfx.tap();
      b.onPick();
    });
    box.appendChild(e);
  });
  elCard.appendChild(box);
  elCard.hidden = false;
  elPad.hidden = true;
  elCoach.hidden = true;
}
function hideCard() {
  elCard.hidden = true;
  cardButtons = [];
}

/* ---------- coach ----------
   Under the board, one line always says what to do right now; a tip (each shown once a game)
   explains something new under it. While a card is open the tip goes on the card instead. */

let coachTip = '';

/** Shows a tip once a game; returns true if it was shown now. */
function tip(key, html) {
  if (seen[key]) return false;
  seen[key] = true;
  if (!elCard.hidden) {
    elCard.insertBefore(el('p', 'tip', html), elCard.querySelector('.choices'));
  } else {
    coachTip = html;
    coach();
  }
  return true;
}

/** The line that says what to do now, plus the latest tip. */
function coach() {
  let now = '';
  if (phase === 'roll') {
    if (s.month === 1) tip('start', 'You are <span class="y">Hiro</span>. Make money for 12 months, pay rent, keep <span class="g">ORDER</span> above 0.');
    else if (s.order < R.ORDER_CALM) tip('wild', '<span class="g">ORDER</span> under 6: cracked squares turned into <span class="r">DRAMA</span>. Raise ORDER to fix.');
    if (s.order <= 2) tip('danger', '<span class="r">ORDER ' + String(s.order) + '!</span> At 0 the police close you down. Aim for green <span class="g">RULES</span> squares.');
    if (s.money + R.takings(s) < s.rent) tip('broke', '<span class="r">Rent danger:</span> aim for blue <span class="b">CASH</span> squares.');
    now = '<b>TAP ROLL</b> to roll two dice.';
  } else if (phase === 'rolling') {
    now = '<b>ROLLING...</b>';
  } else if (phase === 'choose') {
    now = '<b>PICK A DIE</b> to move Hiro.';
      } else if (phase === 'moving') {
    now = '<b>WALKING...</b>';
  }
  elCoach.innerHTML = '<span class="now">' + now + '</span>' + (coachTip ? '<span class="tipline">' + coachTip + '</span>' : '');
  elCoach.hidden = now === '';
} // prettier-ignore

/* ---------- update ---------- */

function update(dt) {
  clock += dt;
  if (rollT > 0) {
    rollT -= dt;
    if (Math.random() < 0.5 && rollT > 0.12) sfx.rattle();
    if (rollT <= 0 && phase === 'rolling') {
      sfx.land();
      offerMoves();
    }
  }
  if (phase === 'moving') {
    hopT += dt / STEP_TIME;
    if (hopT >= 1) {
      const i = path.shift();
      pawnFrom = i;
      hopT = 0;
      hopped(i);
      if (path.length === 0) arrived();
    }
  }
  if (stress > 0 && stress < 90) stress -= dt;
  // squares going wild (or tame) flash as they flip
  const wc = R.wildCount(s);
  if (wc !== wildBefore) {
    const lo = Math.min(wc, wildBefore),
      hi = Math.max(wc, wildBefore);
    for (let k = lo; k < hi; k++) {
      if (BOARD_KIND(s.wildOrder[k]) !== 'trb') wildFlash[s.wildOrder[k]] = 0.9;
    }
    if (wc > wildBefore) sfx.crack();
    wildBefore = wc;
  }
  Object.keys(wildFlash).forEach(function (k) {
    wildFlash[k] -= dt;
  });
  wildFlash = Object.fromEntries(
    Object.entries(wildFlash).filter(function (e) {
      return e[1] > 0;
    }),
  );
  moneyShown += (s.money - moneyShown) * Math.min(1, dt * 6);
  if (Math.abs(s.money - moneyShown) < 0.5) moneyShown = s.money;
  popups = popups.filter(function (p) {
    p.t += dt;
    return p.t < p.life;
  });
  sparks = sparks.filter(function (p) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
    return p.t < 0.7;
  });
  if (overT > 0) overT -= dt;
  if (phase === 'over' && overT <= 0 && elOver.hidden) elOver.hidden = false;
}
function BOARD_KIND(i) {
  return R.BOARD[i];
}

/* ---------- drawing ---------- */

function draw() {
  px('#120c1c', 0, 0, W, H);
  drawHud();
  drawBoard();
  drawBar();
  drawDice();
  drawPawn();
  drawSteps();
  sparks.forEach(function (p) {
    px(p.c, Math.round(p.x), Math.round(p.y), 2, 2);
  });
  popups.forEach(function (p) {
    const a = 1 - p.t / p.life;
    ctx.globalAlpha = clamp(a * 2, 0, 1);
    txt(
      p.text,
      Math.round(p.x),
      Math.round(p.y - (reduceMotion ? 0 : p.t * 14)),
      p.color,
      8,
      'center',
    );
    ctx.globalAlpha = 1;
  });
}

/* Up top, in three labelled blocks: MONEY, MONTH, and ORDER (ten lanterns; the white line marks
   6, under which squares go wild). Under them, what this month will bring: EARN and RENT. */
function drawHud() {
  px('#0a0612', 0, 0, W, BY - 4);
  const money = Math.round(moneyShown);
  txt('MONEY', 6, 4, '#c8b8d8', 6);
  txt(fmt(money), 6, 13, money < s.rent ? '#ff7a8a' : '#ffd257', 16);
  txt('MONTH', 150, 4, '#c8b8d8', 6);
  txt(
    MONTH_NAMES[clamp(s.month, 1, 12) - 1] + ' ' + String(s.month) + '/12',
    150,
    15,
    '#ff6fae',
    8,
  );
  txt('ORDER', 6, 38, '#c8b8d8', 6);
  for (let k = 0; k < R.ORDER_MAX; k++) {
    const x = 40 + k * 10,
      lit = k < s.order;
    const c = !lit
      ? '#2a1e30'
      : s.order <= 2
        ? '#ff4a5a'
        : s.order < R.ORDER_CALM
          ? '#ffb03a'
          : '#7fe08a';
    px('#000', x, 34, 9, 14);
    px(c, x + 1, 35, 7, 12);
    if (lit) px('#ffffff55', x + 2, 36, 2, 9);
    if (k === R.ORDER_CALM - 1) px('#fff3dc', x + 9, 32, 1, 18);
  }
  txt(String(s.order), 144, 37, s.order <= 2 ? '#ff4a5a' : '#fff3dc', 8);
  txt('EARN +' + String(R.takings(s)) + 'k', 172, 34, '#7fe08a', 6);
  txt('RENT -' + String(s.rent) + 'k', 172, 44, '#ff9aa8', 6);
  const owed = s.ious.reduce(function (a, b) {
    return a + b;
  }, 0);
  if (owed) txt('TABS ' + String(owed) + 'k', W - 4, 44, '#d4a8ff', 6, 'right');
}

/* Under the board: the four steps of a month, the current one lit. */
function drawSteps() {
  if (phase === 'title' || phase === 'over') return;
  const step = { roll: 0, rolling: 0, choose: 1, moving: 1, card: 2, close: 3 }[phase];
  ['ROLL', 'MOVE', 'DEAL', 'CLOSE'].forEach(function (name, k) {
    const w = 72,
      x = BX + k * (w + 2),
      on = k === step;
    px('#000', x, STEPS_Y, w, 13);
    px(on ? '#ffd257' : k < step ? '#3a2a4e' : '#22162e', x + 1, STEPS_Y + 1, w - 2, 11);
    ctx.font = '6px "Press Start 2P",monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = on ? '#1d1208' : k < step ? '#9a8aaa' : '#c8b8d8';
    ctx.fillText(String(k + 1) + ' ' + name, x + w / 2, STEPS_Y + 4);
  });
}

function drawBoard() {
  // the alley between the squares
  px('#1c1428', BX - 3, BY - 3, SQ * 7 + 6, SQ * 7 + 6);
  const targets = phase === 'choose' ? options : [];
  for (let i = 0; i < R.N; i++) {
    const c = R.cell(i),
      x = BX + c.x * SQ,
      y = BY + c.y * SQ;
    drawSquare(i, x, y);
    // while you choose, every square you can't reach fades back
    if (
      targets.length &&
      !targets.some(function (m) {
        return m.to === i;
      })
    )
      px('#120c1cb0', x, y, SQ, SQ);
  }
  targets.forEach(function (m) {
    const c = R.cell(m.to),
      x = BX + c.x * SQ,
      y = BY + c.y * SQ;
    const on = reduceMotion || Math.floor(clock * 4) % 2 === 0;
    const col = on ? '#fff3dc' : '#ffd257';
    px(col, x, y, SQ, 2);
    px(col, x, y + SQ - 2, SQ, 2);
    px(col, x, y, 2, SQ);
    px(col, x + SQ - 2, y, 2, SQ);
    // the tag: how many steps
    const w = m.label.length * 8 + 6; // prettier-ignore
    const tx = clamp(x + SQ / 2 - w / 2, 2, W - w - 2),
      ty = c.y === 0 ? y - 2 : y - 10;
    px('#000', tx - 1, ty - 1, w + 2, 14);
    px('#ffd257', tx, ty, w, 12);
    ctx.font = '8px "Press Start 2P",monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1d1208';
    ctx.fillText(m.label, tx + 3, ty + 2);
  });
}

function drawSquare(i, x, y) {
  const kind = R.kindAt(s, i),
    wild = R.isWild(s, i),
    K = R.KINDS[kind];
  const flash = wildFlash[i] !== undefined && Math.floor(wildFlash[i] * 10) % 2 === 0;
  px('#000', x + 1, y + 1, SQ - 2, SQ - 2);
  px(wild ? '#3a1018' : '#2a2034', x + 2, y + 2, SQ - 4, SQ - 4);
  px(flash ? '#ffffff' : K.color, x + 2, y + 2, SQ - 4, 5); // colour band
  if (wild) {
    // cracks over a wild square
    px('#ff4a5a66', x + 6, y + 12, 1, 9);
    px('#ff4a5a66', x + 7, y + 20, 6, 1);
    px('#ff4a5a66', x + 30, y + 30, 1, 8);
    px('#ff4a5a66', x + 31, y + 30, 6, 1);
  }
  drawIcon(kind, x + SQ / 2, y + 19);
  const label = wild ? 'WILD!' : K.short;
  ctx.font = '6px "Press Start 2P",monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = wild ? '#ff7a8a' : '#fff3dc';
  ctx.fillText(label, x + SQ / 2, y + SQ - 9);
  if (i === 0) {
    // home star
    px('#ffd257', x + SQ - 8, y + 9, 3, 3);
  }
}

/** A 16x14 pixel icon for each kind of square, centred on (cx, cy). */
function drawIcon(kind, cx, cy) {
  const x = Math.round(cx - 8),
    y = Math.round(cy - 8);
  switch (kind) {
    case 'bar': // noren curtain over a door
      px('#000', x + 1, y + 1, 14, 14);
      px('#c8322f', x + 2, y + 2, 12, 6);
      px('#000', x + 5, y + 2, 1, 6);
      px('#000', x + 10, y + 2, 1, 6);
      px('#ffcf7a', x + 3, y + 8, 10, 6);
      px('#fff3dc', x + 7, y + 4, 2, 2);
      break;
    case 'reg': // sake flask and cup
      px('#000', x + 3, y, 6, 15);
      px('#e8ecf0', x + 4, y + 1, 4, 3);
      px('#e8ecf0', x + 3, y + 4, 6, 10);
      px('#4aa3ff', x + 4, y + 7, 4, 3);
      px('#000', x + 10, y + 9, 6, 6);
      px('#e8ecf0', x + 11, y + 10, 4, 4);
      px('#4aa3ff', x + 11, y + 10, 4, 1);
      break;
    case 'trb': // a jagged burst with "!"
      px('#000', x + 1, y + 2, 14, 12);
      px('#000', x + 5, y, 6, 16);
      px('#ff4a5a', x + 2, y + 3, 12, 10);
      px('#ff4a5a', x + 6, y + 1, 4, 14);
      px('#ffd257', x + 7, y + 3, 2, 6);
      px('#ffd257', x + 7, y + 11, 2, 2);
      break;
    case 'shop': // a striped paper lantern
      px('#000', x + 3, y, 10, 16);
      px('#000', x + 2, y + 3, 12, 10);
      px('#ffb03a', x + 3, y + 3, 10, 10);
      px('#ffb03a', x + 4, y + 1, 8, 14);
      px('#c8322f', x + 3, y + 6, 10, 1);
      px('#c8322f', x + 3, y + 10, 10, 1);
      px('#1a1410', x + 5, y, 6, 1);
      px('#1a1410', x + 5, y + 15, 6, 1);
      break;
    case 'assoc': // a rules scroll with a stamp
      px('#000', x + 1, y + 1, 14, 14);
      px('#fff3dc', x + 2, y + 2, 12, 12);
      px('#8a7a6a', x + 4, y + 4, 8, 1);
      px('#8a7a6a', x + 4, y + 6, 8, 1);
      px('#8a7a6a', x + 4, y + 8, 5, 1);
      px('#5fd16f', x + 9, y + 9, 4, 4);
      px('#2a8a3a', x + 10, y + 10, 2, 2);
      break;
    case 'tab': // a ledger with a yen sign
      px('#000', x + 2, y, 12, 16);
      px('#c58bff', x + 3, y + 1, 10, 14);
      px('#5a3a8a', x + 3, y + 1, 2, 14);
      px('#fff3dc', x + 7, y + 4, 1, 2);
      px('#fff3dc', x + 11, y + 4, 1, 2);
      px('#fff3dc', x + 8, y + 6, 3, 1);
      px('#fff3dc', x + 7, y + 8, 5, 1);
      px('#fff3dc', x + 9, y + 7, 1, 6);
      break;
    case 'luck': // a star
      px('#000', x + 6, y, 4, 16);
      px('#000', x, y + 5, 16, 5);
      px('#000', x + 2, y + 9, 12, 5);
      px('#ffd257', x + 7, y + 1, 2, 14);
      px('#ffd257', x + 1, y + 6, 14, 3);
      px('#ffd257', x + 3, y + 9, 10, 2);
      px('#ffd257', x + 3, y + 11, 3, 2);
      px('#ffd257', x + 10, y + 11, 3, 2);
      break;
    default:
      break;
  }
}

/* The bar, inside the ring: shelves, the two of you behind the counter, the stools in front.
   The crowd gets rowdier as ORDER falls; whoever brought tonight's trouble stands at the end. */
function drawBar() {
  const x0 = IN_X0,
    y0 = IN_Y0,
    w = IN_X1 - IN_X0,
    h = IN_Y1 - IN_Y0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  // back wall and shelves
  px('#2a1810', x0, y0, w, h);
  px('#3a2418', x0, y0, w, 120);
  const wild = s.order < R.ORDER_CALM;
  // a neon sign: BAR, flickering when the alley is wild
  const neonOn = !wild || reduceMotion || Math.floor(clock * 7) % 5 !== 0;
  px('#120a10', x0 + 71, y0 + 6, 68, 18);
  txt('HIRO', x0 + 105, y0 + 10, neonOn ? '#ff6fae' : '#5a2a40', 8, 'center');
  for (let row = 0; row < 2; row++) {
    const sy = y0 + 46 + row * 30;
    px('#5a3a22', x0 + 4, sy, w - 8, 3);
    for (let k = 0; k < 14; k++) {
      const bx = x0 + 8 + k * 15,
        tall = 10 + ((k * 7 + row * 3) % 5) * 2;
      const c = ['#3a7a3a', '#8a4a1a', '#c8c0a0', '#2a4a6a', '#a02a2a', '#d8a040'][
        (k + row * 2) % 6
      ];
      px('#000', bx - 1, sy - tall - 1, 7, tall + 1);
      px(c, bx, sy - tall, 5, tall);
      px(c, bx + 1, sy - tall - 4, 3, 4);
      px('#ffffff44', bx + 1, sy - tall + 2, 1, tall - 4);
    }
  }
  // Hiro behind the counter, fanning the grill; he holds his head while trouble is at the counter
  const hold = stress > 0;
  ctx.save();
  ctx.translate(x0 + 112, COUNTER_Y + 24);
  ctx.scale(1.5, 1.5); // the star of the show, a size up from everyone else
  drawFigure(0, 0, HIRO, hold);
  ctx.restore();
  // the counter
  px('#000', x0, COUNTER_Y - 1, w, 1);
  px('#a8703a', x0, COUNTER_Y, w, 7);
  px('#c8904a', x0, COUNTER_Y, w, 2);
  px('#5a3418', x0, COUNTER_Y + 7, w, 30);
  px('#4a2a12', x0, COUNTER_Y + 20, w, 1);
  // glasses on the counter
  for (let k = 0; k < s.seats; k++) {
    const gx = stoolX(k);
    px('#000', gx - 2, COUNTER_Y - 6, 5, 6);
    px('#e8f4ff', gx - 1, COUNTER_Y - 5, 3, 5);
    px(k % 2 ? '#d8a040' : '#fff3dc', gx - 1, COUNTER_Y - 3, 3, 3);
  }
  drawGrill(x0 + 84, COUNTER_Y);
  // floor
  px('#3a2418', x0, COUNTER_Y + 37, w, h);
  for (let k = 0; k < 6; k++) px('#2e1c12', x0, COUNTER_Y + 44 + k * 12, w, 1);
  // stools and the crowd on them
  const full = Math.min(
    s.seats,
    Math.max(1, Math.round(s.seats * clamp(R.orderFactor(s), 0.5, 1))),
  );
  for (let k = 0; k < s.seats; k++) {
    const sx = stoolX(k);
    px('#000', sx - 1, COUNTER_Y + 50, 3, 22);
    px('#8a8a90', sx, COUNTER_Y + 50, 1, 22);
    px('#000', sx - 8, COUNTER_Y + 46, 17, 6);
    px('#c8322f', sx - 7, COUNTER_Y + 47, 15, 4);
    if (k < full) drawCustomer(k, sx, COUNTER_Y + 46, wild);
  }
  // the guests at the end of the counter: Ariel and Arielle (they flinch at trouble too)
  drawPerson(
    hold ? FRAME.herHold : FRAME.her,
    x0 + 20,
    COUNTER_Y + 48,
    hold ? 0 : Math.sin(clock * 2) * 0.6,
  );
  drawPerson(
    hold ? FRAME.himHold : FRAME.him,
    x0 + 46,
    COUNTER_Y + 50,
    hold ? 0 : Math.sin(clock * 2 + 1) * 0.6,
  );
  if (visitor) drawVisitor(visitor);
  ctx.restore();
}
function stoolX(k) {
  const left = IN_X0 + 66,
    span = IN_X1 - 6 - left;
  return Math.round(left + (span * (k + 0.5)) / s.seats);
}

/** Hiro's charcoal grill on the counter: glowing coals, a row of skewers, a little smoke. */
function drawGrill(x, top) {
  px('#000', x - 1, top - 9, 58, 10);
  px('#3a3a40', x, top - 8, 56, 8);
  for (let k = 0; k < 9; k++) {
    const glow = reduceMotion ? 0 : Math.floor(clock * 6 + k * 1.7) % 3;
    px(glow === 0 ? '#ffb03a' : glow === 1 ? '#ff6a2a' : '#c8322f', x + 2 + k * 6, top - 4, 5, 3);
  }
  for (let k = 0; k < 6; k++) {
    const sx = x + 4 + k * 9;
    px('#d8c8a0', sx, top - 11, 8, 1); // the skewer
    px('#000', sx + 1, top - 13, 6, 4);
    px(k % 2 ? '#a8602a' : '#c87a3a', sx + 2, top - 12, 4, 2); // chicken, nicely charred
  }
  if (!reduceMotion) {
    for (let k = 0; k < 4; k++) {
      const p = (clock * 0.6 + k * 0.25) % 1;
      px(
        '#d8d0e055',
        Math.round(x + 10 + k * 12 + Math.sin(p * 6 + k) * 3),
        Math.round(top - 16 - p * 30),
        3,
        3,
      );
    }
  }
}

/** One of the couple from the atlas, drawn at half size, feet at (cx, feetY). */
function drawPerson(frame, cx, feetY, bob) {
  if (!(people.complete && people.naturalWidth > 1)) return;
  const dw = CELL_W / 2,
    dh = CELL_H / 2;
  ctx.drawImage(people, frame * CELL_W, 0, CELL_W, CELL_H, Math.round(cx - dw / 2), Math.round(feetY - dh + 2 + (reduceMotion ? 0 : bob)), dw, dh);
} // prettier-ignore

/** A customer on a stool, from behind: back, shoulders, head; rowdy ones wave a bottle. */
function drawCustomer(k, x, seatY, wild) {
  const look = CROWD[(k * 5 + s.month) % CROWD.length];
  const rowdy = wild && (k + s.month) % 3 !== 0;
  const bob = reduceMotion
    ? 0
    : rowdy
      ? Math.round(Math.sin(clock * 9 + k) * 1.5)
      : Math.round(Math.sin(clock * 1.5 + k));
  const y = seatY + bob;
  px('#000', x - 8, y - 20, 17, 21);
  px(look[1], x - 7, y - 19, 15, 20); // back
  px('#000', x - 5, y - 32, 11, 13);
  px(look[0], x - 4, y - 31, 9, 11); // back of the head
  if (rowdy) {
    // an arm up with a bottle, and a "!"
    const side = k % 2 ? 1 : -1;
    const ax = x + side * 9;
    px('#000', ax - 2, y - 34, 4, 16);
    px(look[1], ax - 1, y - 33, 2, 14);
    px('#3a7a3a', ax - 1, y - 42, 3, 8);
    if (Math.floor(clock * 3 + k) % 2 === 0) txt('!', x, y - 46, '#ff4a5a', 8, 'center');
  } else if (s.order >= 8 && Math.floor(clock * 0.7 + k) % 4 === 0) {
    // a happy note
    px('#7fe08a', x + 6, y - 46, 1, 7);
    px('#7fe08a', x + 6, y - 46, 3, 1);
    px('#7fe08a', x + 4, y - 40, 3, 2);
  }
}

/** Whoever brought tonight's trouble, standing in front of the counter at the right. */
function drawVisitor(who) {
  const L = LOOKS[who];
  const sway = reduceMotion ? 0 : Math.round(Math.sin(clock * 3) * 1.5);
  const feet = COUNTER_Y + 44;
  if (who === 'students' || who === 'brawler' || who === 'suits') {
    drawFigure(IN_X1 - 56 - sway, feet - 2, L);
    drawFigure(IN_X1 - 30 + sway, feet, L);
  } else drawFigure(IN_X1 - 34 + sway, feet, L);
  // the speech bubble: "!!"
  const bx = IN_X1 - 50,
    by = feet - 74;
  px('#000', bx - 1, by - 1, 26, 14);
  px('#fff3dc', bx, by, 24, 12);
  px('#fff3dc', bx + 14, by + 12, 3, 3);
  txt('!!', bx + 12, by + 2, '#e8384a', 8, 'center');
}

/** A standing pixel person facing you, ~20x60, feet at (cx, feetY); `hold`: hands on head. */
function drawFigure(cx, feetY, L, hold) {
  const x = Math.round(cx),
    y = Math.round(feetY);
  // shadow
  px('#00000066', x - 10, y - 1, 21, 3);
  // legs and shoes
  px('#000', x - 7, y - 20, 15, 20);
  px(L.bottom, x - 6, y - 19, 6, 17);
  px(L.bottom, x + 1, y - 19, 6, 17);
  px('#1a1018', x - 7, y - 3, 7, 3);
  px('#1a1018', x + 1, y - 3, 7, 3);
  // body and arms
  px('#000', x - 11, y - 40, 23, 22);
  px(L.top, x - 10, y - 39, 21, 20);
  px('#00000033', x - 10, y - 39, 3, 20);
  if (!hold) {
    px(L.skin, x - 10, y - 21, 3, 3); // hands
    px(L.skin, x + 8, y - 21, 3, 3);
  }
  if (L.tie) {
    px('#fff3dc', x - 2, y - 39, 5, 4);
    px(L.tie, x - 1, y - 37, 3, 12);
  }
  if (L.top === L.bottom) px('#00000044', x - 10, y - 26, 21, 2); // a sash or a belt
  // head
  px('#000', x - 8, y - 56, 17, 17);
  px(L.skin, x - 7, y - 55, 15, 15);
  px('#1a1018', x - 4, y - 49, 2, 2); // eyes
  px('#1a1018', x + 3, y - 49, 2, 2);
  px(L.lips ? '#c8322f' : '#8a4a3a', x - 1, y - 44, 4, 1);
  if (L.flush) {
    px('#ff6a6a', x - 6, y - 46, 3, 2);
    px('#ff6a6a', x + 4, y - 46, 3, 2);
  }
  if (L.glasses) {
    px('#1a1018', x - 6, y - 50, 5, 4);
    px('#1a1018', x + 2, y - 50, 5, 4);
    px('#cfe8ff', x - 5, y - 49, 3, 2);
    px('#cfe8ff', x + 3, y - 49, 3, 2);
  }
  if (L.shades) px('#000', x - 6, y - 50, 13, 3);
  // hair
  switch (L.style) {
    case 'short':
      px(L.hair, x - 7, y - 56, 15, 5);
      px(L.hair, x - 8, y - 53, 2, 5);
      px(L.hair, x + 7, y - 53, 2, 5);
      break;
    case 'messy':
      px(L.hair, x - 8, y - 58, 17, 6);
      px(L.hair, x - 9, y - 55, 3, 7);
      px(L.hair, x + 7, y - 56, 3, 8);
      px(L.hair, x - 3, y - 60, 3, 2);
      px(L.hair, x + 3, y - 60, 2, 2);
      break;
    case 'bald':
      px(L.hair, x - 8, y - 52, 2, 6);
      px(L.hair, x + 7, y - 52, 2, 6);
      px('#ffffff55', x - 3, y - 54, 4, 2);
      break;
    case 'spiky':
      for (let k = 0; k < 5; k++) px(L.hair, x - 8 + k * 4, y - 61 + (k % 2) * 2, 3, 7);
      px(L.hair, x - 7, y - 56, 15, 3);
      break;
    case 'big':
      px(L.hair, x - 10, y - 64, 21, 12);
      px(L.hair, x - 10, y - 54, 3, 10);
      px(L.hair, x + 8, y - 54, 3, 10);
      px('#ffd257', x + 5, y - 62, 3, 3); // a hairpin
      break;
    case 'slick':
      px(L.hair, x - 7, y - 57, 15, 4);
      px('#ffffff66', x - 3, y - 56, 6, 1);
      break;
    case 'hachimaki':
      px(L.hair, x - 7, y - 57, 15, 4);
      px('#fff3dc', x - 8, y - 54, 17, 3);
      px('#c8322f', x - 1, y - 54, 3, 3); // the red rising sun on the band
      px('#fff3dc', x + 9, y - 55, 3, 2); // the knot's tails
      px('#fff3dc', x + 10, y - 53, 3, 2);
      break;
    case 'cap':
      px(L.hair, x - 7, y - 54, 15, 2);
      px(L.top === '#e8ecf0' ? '#2a3a5a' : '#e8384a', x - 8, y - 59, 17, 5);
      px(L.top === '#e8ecf0' ? '#2a3a5a' : '#e8384a', x - 10, y - 55, 8, 2);
      break;
    default:
      break;
  }
  if (hold) {
    // arms up, hands on the head, a bead of sweat
    px('#000', x - 14, y - 56, 5, 18);
    px('#000', x + 10, y - 56, 5, 18);
    px(L.top, x - 13, y - 50, 3, 12);
    px(L.top, x + 11, y - 50, 3, 12);
    px(L.skin, x - 13, y - 55, 4, 5);
    px(L.skin, x + 10, y - 55, 4, 5);
    px('#9fd8ff', x + 6, y - 60, 2, 3);
    return;
  }
  // props, in the right hand
  switch (L.prop) {
    case 'uchiwa': {
      // fanning the grill
      const f = reduceMotion ? 0 : Math.round(Math.sin(clock * 10) * 2);
      px('#000', x + 9, y - 28 + f, 11, 10);
      px('#e8384a', x + 10, y - 27 + f, 9, 8);
      px('#fff3dc', x + 13, y - 25 + f, 3, 3);
      px('#8a5a2a', x + 9, y - 19 + f, 2, 3);
      break;
    }
    case 'mic':
      px('#000', x + 9, y - 30, 4, 10);
      px('#c0c0c8', x + 10, y - 29, 2, 8);
      px('#3a3a40', x + 9, y - 33, 4, 4);
      break;
    case 'fan':
      px('#000', x + 7, y - 34, 12, 8);
      px('#ff6fae', x + 8, y - 33, 10, 6);
      px('#fff3dc', x + 10, y - 31, 6, 1);
      break;
    case 'cane':
      px('#5a3418', x + 11, y - 22, 2, 22);
      px('#5a3418', x + 8, y - 23, 5, 2);
      break;
    case 'camera':
      px('#000', x - 4, y - 36, 9, 6);
      px('#3a3a40', x - 3, y - 35, 7, 4);
      px('#9fd8ff', x, y - 34, 2, 2);
      break;
    case 'clip':
      px('#000', x + 7, y - 32, 9, 12);
      px('#c8a070', x + 8, y - 31, 7, 10);
      px('#fff3dc', x + 9, y - 29, 5, 7);
      break;
    default:
      break;
  }
}

/* The two dice, tumbling while they roll, then waiting over the bar until you choose. */
function drawDice() {
  if (phase !== 'rolling' && phase !== 'choose') return;
  const tumbling = phase === 'rolling';
  const cx = (IN_X0 + IN_X1) / 2,
    cy = IN_Y0 + 30;
  [0, 1].forEach(function (k) {
    const face = tumbling ? 1 + Math.floor((clock * 17 + k * 3) % 6) : dice[k];
    const jump = tumbling && !reduceMotion ? Math.abs(Math.sin(clock * 14 + k)) * 10 : 0;
    drawDie(cx - 30 + k * 36, cy - jump, face, k === 0 ? '#fff3dc' : '#ffd8e8');
  });
}
function drawDie(x, y, face, color) {
  const X = Math.round(x),
    Y = Math.round(y);
  px('#000', X - 1, Y - 1, 26, 26);
  px(color, X, Y, 24, 24);
  px('#00000022', X, Y + 20, 24, 4);
  const dot = function (dx, dy) {
    px(face === 1 ? '#e8384a' : '#1a1018', X + 12 + dx * 7 - 2, Y + 12 + dy * 7 - 2, 5, 5);
  };
  const P = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  }; // prettier-ignore
  P[face].forEach(function (d) {
    dot(d[0], d[1]);
  });
}

/* You on the board: a little gold lantern that hops from square to square. */
function drawPawn() {
  if (phase === 'title') return;
  let p = centre(s.pos),
    lift = 0;
  if (phase === 'moving' && path.length) {
    const a = centre(pawnFrom),
      b = centre(path[0]);
    p = { x: lerp(a.x, b.x, hopT), y: lerp(a.y, b.y, hopT) };
    lift = reduceMotion ? 0 : Math.sin(hopT * Math.PI) * 10;
  }
  const x = Math.round(p.x),
    y = Math.round(p.y - 4 - lift);
  px('#00000088', x - 7, Math.round(p.y + 9), 15, 3);
  px('#000', x - 7, y - 9, 15, 19);
  px('#000', x - 4, y - 12, 9, 25);
  px('#e8384a', x - 6, y - 8, 13, 17);
  px('#e8384a', x - 3, y - 11, 7, 23);
  px('#ff8a7a', x - 4, y - 6, 3, 10);
  px('#1a1018', x - 6, y - 3, 13, 1);
  px('#1a1018', x - 6, y + 3, 13, 1);
  px('#ffd257', x - 3, y - 13, 7, 2);
  px('#ffd257', x - 3, y + 11, 7, 2);
}

/* ---------- input ---------- */

/** The square under world point (wx, wy), or -1. */
function squareAt(wx, wy) {
  const gx = Math.floor((wx - BX) / SQ),
    gy = Math.floor((wy - BY) / SQ);
  if (gx < 0 || gx > 6 || gy < 0 || gy > 6) return -1;
  for (let i = 0; i < R.N; i++) {
    const c = R.cell(i);
    if (c.x === gx && c.y === gy) return i;
  }
  return -1;
}
cv.addEventListener('pointerdown', function (e) {
  const r = cv.getBoundingClientRect(),
    wx = ((e.clientX - r.left) / r.width) * W,
    wy = ((e.clientY - r.top) / r.height) * H;
  if (phase === 'choose') {
    const i = squareAt(wx, wy);
    const m = options.find(function (o) {
      return o.to === i;
    });
    if (m) move(m);
  } else if (phase === 'roll') {
    const i = squareAt(wx, wy);
    if (i === -1 && wx > IN_X0 && wx < IN_X1 && wy > IN_Y0 && wy < IN_Y1) roll(); // tapping the bar rolls too
  }
});
const toggleMute = muteButton(document.getElementById('mute'));
window.addEventListener('keydown', function (e) {
  const k = e.key;
  if ((k === 'Enter' || k === ' ') && e.target instanceof HTMLButtonElement) return;
  if (k === 'm' || k === 'M') {
    toggleMute();
    return;
  }
  const n = Number(k);
  if (phase === 'roll' && (k === ' ' || k === 'Enter' || k === 'r' || k === 'R')) {
    e.preventDefault();
    roll();
  } else if (phase === 'choose' && n >= 1 && n <= options.length) {
    move(options[n - 1]);
  } else if ((phase === 'card' || phase === 'close') && cardButtons.length) {
    let b = null;
    if (n >= 1 && n <= cardButtons.length) b = cardButtons[n - 1];
    else if ((k === ' ' || k === 'Enter') && cardButtons.length === 1) b = cardButtons[0];
    if (b && !b.disabled) {
      e.preventDefault();
      sfx.tap();
      b.onPick();
    }
  } else if (
    (k === 'Enter' || k === ' ') &&
    (phase === 'title' || (phase === 'over' && overT <= 0))
  ) {
    e.preventDefault();
    startGame();
  }
});

/* ---------- menus ---------- */

onLevelPick(R.LEVELS, function (picked) {
  level = picked;
  startGame();
});
document.getElementById('levels').addEventListener('click', function () {
  phase = 'title';
  elOver.hidden = true;
  elPad.hidden = true;
  elCoach.hidden = true;
  hideCard();
  elTitle.hidden = false;
});
document.getElementById('again').addEventListener('click', startGame);

/* ---------- sound effects ---------- */

const sfx = {
  tap: function () {
    beep(660, 0.04, 'square', 0.03);
  },
  roll: function () {
    beep(300, 0.05, 'square', 0.04, 200);
  },
  rattle: function () {
    beep(500 + Math.random() * 400, 0.02, 'square', 0.02);
  },
  land: function () {
    beep(220, 0.08, 'triangle', 0.06);
    beep(330, 0.08, 'triangle', 0.06, 0, 0.07);
  },
  step: function () {
    beep(440, 0.04, 'triangle', 0.04, 60);
  },
  coin: function () {
    beep(988, 0.06, 'square', 0.04);
    beep(1319, 0.12, 'square', 0.04, 0, 0.06);
  },
  calm: function () {
    beep(523, 0.1, 'sine', 0.05);
    beep(659, 0.16, 'sine', 0.05, 0, 0.1);
  },
  nope: function () {
    beep(180, 0.14, 'square', 0.05, -40);
  },
  trouble: function () {
    beep(160, 0.12, 'sawtooth', 0.06, 40);
    beep(120, 0.2, 'sawtooth', 0.06, -30, 0.12);
  },
  crack: function () {
    beep(90, 0.18, 'sawtooth', 0.06, -30);
  },
  buy: function () {
    [659, 784, 1047].forEach(function (f, i) {
      beep(f, 0.08, 'triangle', 0.05, 0, i * 0.07);
    });
  },
  win1: function () {
    beep(784, 0.08, 'square', 0.04);
    beep(1047, 0.14, 'square', 0.04, 0, 0.08);
  },
  close: function () {
    beep(392, 0.12, 'triangle', 0.05);
    beep(523, 0.18, 'triangle', 0.05, 0, 0.12);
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

startLoop(update, draw);
