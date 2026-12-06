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
import {
  BAR_IMG,
  HIRO_IMG,
  HIRO_FRAMES,
  GUESTS_IMG,
  GUESTS_FRAMES,
  CAST_IMG,
  CAST_FRAMES,
  ICONS_IMG,
  ICONS_FRAMES,
} from './assets.js';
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
const STEP_TIME = 0.17, // the pawn's hop from one square to the next
  ROLL_TIME = 0.75;
// Costs (rent, drift, a drama's price) are routine bookkeeping: soft amber, never alarm red.
// Red is kept for real danger: shortfalls, ORDER WILD, game over.
const COST = '#f0c27a';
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

/* Who brought each kind of trouble: frames of the cast atlas, drawn side by side. */
const VISITORS = {
  salaryman: ['salaryman'],
  broke: ['broke'],
  students: ['studentA', 'studentB', 'studentC'],
  landlord: ['landlord'],
  neighbour: ['punk'],
  mama: ['mama'],
  tourist: ['tourist'],
  brawler: ['argueA', 'argueB'],
  suits: ['suitA', 'suitB'],
  singer: ['singer'],
  inspector: ['inspector'],
};
// Where things stand in the bar picture (the inner square of the board), in world px from its
// top-left corner: the back counter Hiro stands behind, and the two stools the guests sit on.
const HIRO_AT = { x: 132, y: 128 },
  HIM_AT = { x: 32, y: 209 },
  HER_AT = { x: 86, y: 209 };
// Sprites are stored at the screen size they are drawn at (Hiro and the trouble-makers 2 world
// px per art pixel, the seated guests 1.5; see tools/build_golden_gaiden.py), so they are drawn
// one stored pixel per screen pixel: half a world px. Icons are stored at 2x.
const SPRITE_SCALE = 1 / SCALE;
// Hiro's pawn on the board is his head at half the size he has in the bar: the top PAWN_HEAD
// stored rows of his idle frame.
const PAWN_SCALE = SPRITE_SCALE / 2,
  PAWN_HEAD = 76;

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
const barImg = img(BAR_IMG),
  hiroImg = img(HIRO_IMG),
  guestsImg = img(GUESTS_IMG),
  castImg = img(CAST_IMG),
  iconsImg = img(ICONS_IMG);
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
  visitor = null, // who is at the counter: a VISITORS key
  stress = 0, // Hiro (and his guests) panic while > 0
  joy = 0, // ... cheer while > 0 (money came in)
  strict = 0, // ... Hiro points at the house rules while > 0 (ORDER went up)
  monthLog = [], // this month's lines for the closing card: [label, value, colour]
  popups = [],
  sparks = [],
  wildFlash = {}, // square -> seconds left of its flip flash
  wildBefore = 0, // wild squares before the last change, to spot new ones
  moneyShown = 0, // the money in the HUD, counting toward s.money
  overT = 0,
  flyers = [], // numbers and coins flying into the HUD
  moneyPulse = 0, // the money box flashes as something lands in it
  orderPulse = 0,
  shakeT = 0, // the screen shakes while > 0
  shakeAmp = 0,
  orderHit = 0, // the bar flickers red after ORDER drops
  orderSeen = 0, // ORDER last frame, to spot a drop
  landFlash = {}, // square -> seconds left of the pawn's landing flash
  squash = 0, // the pawn squashes as it lands
  picked = null, // the dice the chosen move used: [bool, bool]
  pickedT = 0,
  rollFrom = 0; // where the dice were thrown from (world x)
let seen = {}; // coach tips already shown this game

// where things land in the HUD
const MONEY_AT = { x: 40, y: 18 },
  ORDER_AT = { x: 90, y: 40 };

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
/** Sends a number (or a coin) flying from (x, y) into the HUD; it lands after `delay` + `dur`. */
function fly(text, color, x, y, to, delay, coin) {
  flyers.push({ text: text, color: color, x0: x, y0: y, to: to, t: -(delay || 0), dur: 0.55, coin: coin === true });
} // prettier-ignore
function shake(amp, time) {
  if (reduceMotion) return;
  shakeAmp = Math.max(shakeAmp, amp);
  shakeT = Math.max(shakeT, time);
}
/** Where the pawn is now, for things that fly out of it. */
function pawnAt() {
  const c = centre(s.pos);
  return { x: c.x, y: c.y - 8 };
}

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

/** "+¥20k  -2 ORDER" for an fx, as HTML (green gains, amber costs: costs are routine, not alarms). */
function fxHtml(fx) {
  if (!fx) return '';
  if (fx.chance) {
    const p = Math.round(fx.chance.p * 100);
    const win = fxHtml(fx.chance.win) || 'nothing';
    const lose = fxHtml(fx.chance.lose) || 'nothing';
    return String(p) + '%: ' + win + '<br>' + String(100 - p) + '%: ' + lose;
  }
  if (fx.inspect) return 'ORDER 5+: <span class="g">+1 ORDER</span><br>else <span class="c">-¥30k</span>';
  const parts = [];
  if (fx.money) parts.push('<span class="' + (fx.money > 0 ? 'g' : 'c') + '">' + signed(fx.money) + '</span>');
  if (fx.order) parts.push('<span class="' + (fx.order > 0 ? 'g' : 'c') + '">' + (fx.order > 0 ? '+' : '') + String(fx.order) + ' ORDER</span>');
  if (fx.rent) parts.push('<span class="c">RENT +' + String(fx.rent) + 'k/mo</span>');
  if (fx.rent === 0) parts.push('<span class="g">lease: no rise</span>');
  if (fx.iou) parts.push('<span class="p">owes you ' + String(fx.iou) + 'k</span>');
  return parts.join(' ');
} // prettier-ignore
/** A one-line plain description of a resolved fx, for the closing card. */
function fxText(fx) {
  const parts = [];
  if (fx.money) parts.push(signed(fx.money));
  if (fx.order) parts.push((fx.order > 0 ? '+' : '') + String(fx.order) + ' ORDER');
  if (fx.rent) parts.push('rent +' + String(fx.rent) + 'k');
  if (fx.iou) parts.push('IOU ' + String(fx.iou) + 'k');
  return parts.length ? parts.join(' ') : 'no change';
}
/** Floats an fx's numbers up from the HUD. */
function popFx(fx) {
  if (fx.money > 0) joy = 1.6;
  if (fx.order > 0) strict = 1.6;
  const p = pawnAt();
  if (fx.money) fly(signed(fx.money), fx.money > 0 ? '#7fe08a' : COST, p.x, p.y, MONEY_AT, 0);
  if (fx.order) fly((fx.order > 0 ? '+' : '') + String(fx.order) + ' ORDER', fx.order > 0 ? '#7fe08a' : COST, p.x, p.y + 10, ORDER_AT, 0.15);
  if (fx.rent) pop('RENT +' + String(fx.rent) + 'k', 250, 52, COST, 1.8);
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
  joy = 0;
  strict = 0;
  overT = 0;
  flyers = [];
  landFlash = {};
  picked = null;
  orderSeen = s.order;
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
  rollFrom = IN_X0 + 8;
  picked = null;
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
      return 'trouble, +1 story' + extra;
    case 'shop':
      return 'upgrades' + extra;
    case 'assoc':
      return '+2 ORDER' + extra;
    case 'tab':
      return (s.ious.length ? String(s.ious.length) + ' owe you' : 'nobody owes') + extra;
    case 'luck':
      return 'a surprise' + extra;
    default:
      return '';
  }
}

function move(m) {
  if (phase !== 'choose') return;
  phase = 'moving';
  picked =
    m.label.indexOf('+') !== -1
      ? [true, true]
      : m.steps === dice[0]
        ? [true, false]
        : [false, true];
  pickedT = 0.9;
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
    monthLog.push(['Passed HOME: bottle fees', '+' + String(R.barPay(s)) + 'k', 'g']);
    const c = centre(0);
    fly('+' + String(R.barPay(s)) + 'k', '#ffd257', c.x, c.y - 14, MONEY_AT, 0);
    sfx.coin();
    tip('passbar', 'Passed <span class="y">HOME</span>: regulars pay to keep their bottles on your shelf, +' + String(R.barPay(s)) + 'k. Passing it pays every lap.');
  } // prettier-ignore
}

function arrived() {
  const kind = R.kindAt(s, s.pos);
  const c = centre(s.pos);
  burst(c.x, c.y, R.KINDS[kind].color, 8);
  switch (kind) {
    case 'bar':
      autoSquare('HOME', 'Home. You tidy up, and regulars pay to keep their bottles on your shelf.', { money: R.barPay(s), order: 1 }, 'bar');
      break;
    case 'reg':
      autoSquare('CASH: REGULARS', 'Your regulars bring their friends: ' + String(s.seats) + ' stools x 7k, more when ORDER is high.', { money: R.regularsPay(s) }, 'reg');
      break;
    case 'assoc':
      autoSquare('RULES: ALLEY MEETING', 'The bar owners of the alley meet and agree on the rules again. Dues: 5k.', { money: -5, order: 2 }, 'assoc');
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
  monthLog.push([title, fxText(r.fx), r.fx.money < 0 || r.fx.order < 0 ? 'c' : 'g']);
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
  bar: '<span class="y">HOME</span>: your own bar. Regulars pay to keep their bottles here, and you get +1 <span class="g">ORDER</span>.',
  reg: '<span class="b">CASH</span> pay more the more stools you have and the higher your <span class="g">ORDER</span>.',
  assoc: 'The green <span class="g">RULES</span> square is how you win back <span class="g">ORDER</span>. Aim for it when ORDER drops.',
  luck: '<span class="y">LUCKY</span> squares are a surprise, nearly always a good one.',
  tab: '<span class="p">IOUS</span>: everyone who owes you money (an IOU) pays you back x1.5, or skips town (4 in 10 do).',
  shop: 'Upgrades last all year: the sooner you buy, the more they pay. Keep enough for the rent!',
  trb: '<span class="d">DRAMA</span>: pick how to deal with it. Cash now, or <span class="g">ORDER</span> for later? Each choice shows its cost, but every drama becomes an alley <span class="y">story</span> that adds to your sales for the rest of the year. An <span class="p">IOU</span> is money owed to you: collect it on <span class="p">IOUS</span> squares.',
}; // prettier-ignore

function tabSquare() {
  phase = 'card';
  if (s.ious.length === 0) {
    autoSquare(
      'IOUS',
      'Nobody owes you anything. A regular settles his bill early anyway.',
      { money: 10 },
      'tab',
    );
    return;
  }
  const results = R.collectTabs(s, Math.random);
  const lines = results.map(function (t) {
    return [
      'IOU of ' + String(t.owed) + 'k',
      t.paid
        ? '<span class="g">paid +' + String(t.got) + 'k</span>'
        : '<span class="c">skipped town</span>',
    ];
  });
  const got = results.reduce(function (a, t) {
    return a + t.got;
  }, 0);
  if (got > 0) {
    fly(signed(got), '#7fe08a', pawnAt().x, pawnAt().y, MONEY_AT, 0);
    sfx.coin();
  } else sfx.nope();
  monthLog.push([
    'IOUs collected',
    got > 0 ? '+' + String(got) + 'k' : 'nothing',
    got > 0 ? 'g' : 'c',
  ]);
  showCard({
    title: 'IOUS',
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
        u.text + '</span></span><span class="fx"><span class="c">-¥' + String(u.cost) + 'k</span>' +
        (afford && s.money - u.cost < s.rent ? '<br><span class="r">rent!</span>' : '') + '</span>',
      disabled: !afford,
      icon: key,
      onPick: function () {
        if (!R.buy(s, key)) return;
        sfx.buy();
        pop('-' + String(u.cost) + 'k', MONEY_AT.x + 50, MONEY_AT.y + 4, COST);
        monthLog.push(['Bought: ' + u.name, '-' + String(u.cost) + 'k', 'y']);
        joy = 1.2;
        stampThen('BOUGHT!', 'good', closeMonth);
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
        monthLog.push([card.title + ': ' + o.label + luck, fxText(r.fx), bad ? 'c' : 'g']);
        stress = 0.6;
        monthLog.push(['A new alley story', '+' + String(R.STORY_PAY) + 'k sales/mo', 'y']);
        fly('+1 STORY', '#ffd257', IN_X0 + 105, IN_Y0 + 90, { x: IN_X0 + 30, y: IN_Y0 + 8 }, 0.2);
        stampThen((fxHtml(r.fx) || 'NO CHANGE') + '<br><span class="y">+1 STORY</span>', 'story', closeMonth);
      },
    };
  }); // prettier-ignore
  showCard({
    title: (wild ? 'WILD DRAMA: ' : 'DRAMA: ') + card.title,
    portrait: card.who,
    color: R.KINDS.trb.color,
    text: card.text + '<br><span class="y">Whatever you pick: +1 story, +' + String(R.STORY_PAY) + 'k sales every month.</span>',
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
  const factor = R.orderFactor(s).toFixed(1),
    orderNow = s.order;
  const res = R.closeMonth(s);
  // the till: a coin off every stool, the takings, then the rent going out
  const stools = [23, 77, 135, 190];
  for (let k = 0; k < Math.min(8, s.seats); k++) {
    fly('', '#ffd257', IN_X0 + stools[k % 4] + (k >= 4 ? 8 : 0), IN_Y0 + 186, MONEY_AT, k * 0.07, true);
  }
  fly('+' + String(res.takings) + 'k', '#7fe08a', IN_X0 + 105, IN_Y0 + 170, MONEY_AT, 0.35);
  fly('-' + String(res.rent) + 'k', COST, MONEY_AT.x, MONEY_AT.y + 6, { x: W + 30, y: MONEY_AT.y - 10 }, 1.0);
  if (res.drift) fly('-' + String(res.drift) + ' ORDER', COST, IN_X0 + 105, IN_Y0 + 120, ORDER_AT, 0.6);
  sfx.close();
  const lines = monthLog.map(function (l) {
    return [l[0], l[2] ? '<span class="' + l[2] + '">' + l[1] + '</span>' : l[1]];
  });
  lines.push(['Sales: ' + String(s.seats) + ' stools x16k' + (s.stories ? ' + ' + String(s.stories) + (s.stories === 1 ? ' story x' : ' stories x') + String(R.STORY_PAY) + 'k' : '') + ', ORDER ' + String(orderNow) + ' (x' + factor + ')' + (s.owned.karaoke ? ' x1.3' : ''), '<span class="g">+' + String(res.takings) + 'k</span>']);
  lines.push(['Rent', '<span class="c">-' + String(res.rent) + 'k</span>']);
  if (res.drift) lines.push([s.owned.karaoke && !s.owned.rules ? 'ORDER slips (and the karaoke)' : s.owned.karaoke ? 'The karaoke wears on ORDER' : 'ORDER slips: the alley never sleeps', '<span class="c">-' + String(res.drift) + ' ORDER</span>']);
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
  tip('close', 'Every month ends like this: each stool earns about <span class="y">16k</span>, more when <span class="g">ORDER</span> is high, less when low. You pay rent, and ORDER slips by 1 on its own.');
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
    String(s.stats.troubles) + ' troubles, rent ' + String(s.rent) + 'k, sales ' +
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

/** A little canvas with atlas frames side by side, at `scale` of their stored size, each
    overlapping the one before by `overlap` px. */
function framesCanvas(atlas, rects, scale, overlap) {
  const c = document.createElement('canvas');
  const list = rects.filter(Boolean);
  const ov = overlap === undefined ? 4 : overlap;
  c.width = Math.max(1, list.reduce(function (a, r) { return a + Math.round(r[2] * scale) - ov; }, ov));
  c.height = Math.max(1, Math.max.apply(null, list.map(function (r) { return Math.round(r[3] * scale); }).concat([1])));
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  let x = 0;
  list.forEach(function (r) {
    const w = Math.round(r[2] * scale),
      hh = Math.round(r[3] * scale);
    if (atlas.complete && atlas.naturalWidth > 1) g.drawImage(atlas, r[0], r[1], r[2], r[3], x, c.height - hh, w, hh);
    x += w - ov;
  });
  return c;
} // prettier-ignore

function showCard(c) {
  elCard.innerHTML = '';
  if (c.portrait) {
    // whoever brought the trouble, beside the title
    const who = (VISITORS[c.portrait] || []).map(function (n) {
      return CAST_FRAMES[n];
    });
    // stored at 4 screen px per art pixel, which is about what the card shows them at
    const pic = framesCanvas(castImg, who, 1, 16);
    pic.className = 'portrait';
    pic.style.imageRendering = 'auto'; // detailed, not pixel art: let the browser filter it
    elCard.appendChild(pic);
  }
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
    if (b.icon && ICONS_FRAMES[b.icon]) {
      const ic = framesCanvas(iconsImg, [ICONS_FRAMES[b.icon]], 0.5);
      ic.className = 'ic';
      e.insertBefore(ic, e.firstChild);
    }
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
  // slide up from the bottom
  elCard.classList.remove('in');
  void elCard.offsetWidth;
  elCard.classList.add('in');
  elPad.hidden = true;
  elCoach.hidden = true;
}
/** Stamps what a choice did across the card, then moves on: the result sinks in before the
    closing card replaces it. */
function stampThen(html, kind, next) {
  cardButtons = [];
  elCard.querySelectorAll('button').forEach(function (b) {
    b.disabled = true;
  });
  elCard.appendChild(el('div', 'stamp ' + kind, html));
  setTimeout(next, 750);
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
    else if (s.order < R.ORDER_CALM) tip('wild', '<span class="g">ORDER</span> under 6: cracked squares turned into <span class="d">DRAMA</span>. Raise ORDER to fix.');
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
      shake(2, 0.18);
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
      squash = 0.12;
      if (path.length === 0) {
        landFlash[i] = 0.5;
        squash = 0.22;
        shake(1.5, 0.15);
        sfx.thud();
        arrived();
      }
    }
  }
  if (stress > 0 && stress < 90) stress -= dt;
  if (joy > 0) joy -= dt;
  if (strict > 0) strict -= dt;
  if (shakeT > 0) shakeT -= dt;
  else shakeAmp = 0;
  if (orderHit > 0) orderHit -= dt;
  if (moneyPulse > 0) moneyPulse -= dt;
  if (orderPulse > 0) orderPulse -= dt;
  if (squash > 0) squash -= dt;
  if (pickedT > 0) pickedT -= dt;
  Object.keys(landFlash).forEach(function (k) {
    landFlash[k] -= dt;
  });
  landFlash = Object.fromEntries(
    Object.entries(landFlash).filter(function (e) {
      return e[1] > 0;
    }),
  );
  // ORDER dropping: the bar flickers red, the screen jolts, a phone buzzes
  if (phase !== 'title' && s.order < orderSeen) {
    orderHit = 0.9;
    shake(2.5, 0.25);
    try {
      if (navigator.vibrate) navigator.vibrate(s.order <= 2 ? [60, 40, 60] : 40);
    } catch {
      /* no vibration */
    }
  }
  orderSeen = s.order;
  flyers = flyers.filter(function (f) {
    f.t += dt;
    if (f.t >= f.dur) {
      if (f.to === MONEY_AT) {
        moneyPulse = 0.25;
        if (f.coin) sfx.clink();
      } else if (f.to === ORDER_AT) orderPulse = 0.25;
      return false;
    }
    return true;
  });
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
  ctx.save();
  if (shakeT > 0)
    ctx.translate(
      Math.round(Math.sin(clock * 83) * shakeAmp),
      Math.round(Math.cos(clock * 71) * shakeAmp),
    );
  px('#120c1c', -8, -8, W + 16, H + 16);
  drawHud();
  drawBoard();
  drawBar();
  drawDice();
  drawPawn();
  drawSteps();
  drawFlyers();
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
  ctx.restore();
}

/** Numbers and coins on their way into the HUD, on a little arc. */
function drawFlyers() {
  flyers.forEach(function (f) {
    if (f.t < 0) return;
    const k = clamp(f.t / f.dur, 0, 1),
      e = k * k * (3 - 2 * k);
    const x = lerp(f.x0, f.to.x, e),
      y = lerp(f.y0, f.to.y, e) - (reduceMotion ? 0 : Math.sin(k * Math.PI) * 24);
    if (f.coin) {
      px('#000', Math.round(x) - 3, Math.round(y) - 3, 7, 7);
      px('#ffd257', Math.round(x) - 2, Math.round(y) - 2, 5, 5);
      px('#fff3dc', Math.round(x) - 1, Math.round(y) - 1, 1, 2);
    } else txt(f.text, Math.round(x), Math.round(y) - 4, f.color, 8, 'center');
  });
}

/* Up top: MONEY (it flashes as money lands in it), the year as 12 pips, ORDER as ten lanterns
   with its state in a word (CALM from 6, ROWDY under 6 where squares go wild, WILD at 2 and
   under), and MONTH END: what closing time will bring, sales minus rent. */
function drawHud() {
  px('#0a0612', -8, -8, W + 16, BY + 4);
  const money = Math.round(moneyShown);
  txt('MONEY', 6, 4, '#c8b8d8', 6);
  const owed = s.ious.reduce(function (a, b) { return a + b; }, 0);
  if (owed > 0) txt('+' + String(owed) + 'k OWED', 46, 4, '#c58bff', 6);
  if (moneyPulse > 0) px('#ffd25733', 2, 10, 120, 22);
  txt(fmt(money), 6, 13, moneyPulse > 0 ? '#fff3dc' : money < s.rent ? '#ff7a8a' : '#ffd257', 16);
  // the year
  const m = clamp(s.month, 1, 12);
  txt(MONTH_NAMES[m - 1] + '  ' + String(m) + '/12', 150, 4, '#ff6fae', 6);
  for (let k = 0; k < 12; k++) {
    const x = 150 + k * 9,
      now = k === m - 1 && phase !== 'title';
    px('#000', x, 13, 8, 12);
    px(k < m - 1 ? '#ff6fae' : now ? (Math.floor(clock * 3) % 2 || reduceMotion ? '#ffd257' : '#ff6fae') : '#2a1e30', x + 1, 14, 6, 10);
  }
  // ORDER
  txt('ORDER', 6, 38, orderPulse > 0 ? '#fff3dc' : '#c8b8d8', 6);
  const state = s.order >= R.ORDER_CALM ? ['CALM', '#7fe08a'] : s.order > 2 ? ['ROWDY', '#ffb03a'] : ['WILD', '#ff4a5a'];
  for (let k = 0; k < R.ORDER_MAX; k++) {
    const x = 40 + k * 10,
      lit = k < s.order;
    const flick = orderHit > 0 && k === s.order && Math.floor(clock * 16) % 2 === 0;
    px('#000', x, 34, 9, 14);
    px(lit ? state[1] : flick ? '#ff4a5a' : '#2a1e30', x + 1, 35, 7, 12);
    if (lit) px('#ffffff55', x + 2, 36, 2, 9);
    if (k === R.ORDER_CALM - 1) {
      px('#fff3dc', x + 9, 31, 1, 20);
      txt('6', x + 10, 50, '#9a8aaa', 4);
    }
  }
  txt(state[0], 143, 38, state[1], 6);
  // this month
  const net = R.takings(s) - s.rent;
  txt('MONTH END ' + (net >= 0 ? '+' : '') + String(net) + 'k', 190, 32, net >= 0 ? '#7fe08a' : COST, 6);
  txt('sales ' + String(R.takings(s)) + ' rent ' + String(s.rent), 190, 42, '#c8b8d8', 6);
} // prettier-ignore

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
  drawFrame(iconsImg, ICONS_FRAMES[kind], x + SQ / 2, y + 33, 0.5);
  if (wild) {
    // a square that has just gone wild cracks open
    const grow =
      wildFlash[i] !== undefined && !reduceMotion ? 1 - clamp(wildFlash[i] / 0.9, 0, 1) : 1;
    const g = 0.5 * (0.3 + 0.7 * grow);
    const r = ICONS_FRAMES.wild;
    if (r) drawFrame(iconsImg, r, x + SQ / 2, y + 33 - (r[3] * (0.5 - g)) / 2, g);
  }
  if (landFlash[i] !== undefined) {
    ctx.globalAlpha = clamp(landFlash[i] / 0.5, 0, 1) * 0.6;
    px('#fff3dc', x + 2, y + 2, SQ - 4, SQ - 4);
    ctx.globalAlpha = 1;
  }
  const label = wild ? 'WILD!' : K.short;
  ctx.font = '6px "Press Start 2P",monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = wild ? '#ff7a8a' : '#fff3dc';
  ctx.fillText(label, x + SQ / 2, y + SQ - 8);
  if (i === 0) {
    // home star
    px('#ffd257', x + SQ - 8, y + 9, 3, 3);
  }
}

/** A soft oval shadow on the floor under someone standing (or sitting) at (cx, bottom). */
function shadow(cx, bottom, w) {
  px('#00000055', Math.round(cx - w / 2), Math.round(bottom - 3), Math.round(w), 4);
  px('#00000033', Math.round(cx - w / 2) + 3, Math.round(bottom + 1), Math.round(w) - 6, 2);
}

/** Draws atlas frame [x, y, w, h] at `scale`, anchored at the middle of its bottom edge. */
function drawFrame(atlas, rect, cx, bottom, scale) {
  if (!rect || !(atlas.complete && atlas.naturalWidth > 1)) return;
  const w = rect[2] * scale,
    h = rect[3] * scale;
  ctx.drawImage(atlas, rect[0], rect[1], rect[2], rect[3], Math.round(cx - w / 2), Math.round(bottom - h), w, h);
} // prettier-ignore

/* The bar, inside the ring: Hiro behind his counter, Ariel and Arielle on the two front stools,
   and whoever brought tonight's trouble standing at the right. They all react: panic while
   trouble is at the counter, cheer when money comes in; Hiro points at the house rules when
   ORDER goes up, and fans his grill the rest of the time. */
function drawBar() {
  const x0 = IN_X0,
    y0 = IN_Y0,
    w = IN_X1 - IN_X0,
    h = IN_Y1 - IN_Y0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  px('#2a1810', x0, y0, w, h);
  if (barImg.complete && barImg.naturalWidth > 1) ctx.drawImage(barImg, x0, y0, w, h);
  // when the alley goes wild, the light goes a little red
  if (s.order < R.ORDER_CALM && phase !== 'title') px(s.order <= 2 ? '#ff20302e' : '#ff40401a', x0, y0, w, h);
  // ORDER just dropped: the lights flicker red
  if (orderHit > 0 && !reduceMotion && Math.floor(clock * 14) % 2 === 0) px('#ff203040', x0, y0, w, h);
  const beat = reduceMotion ? 0 : Math.floor(clock * 2.5) % 2;
  let pose = beat ? 'fan1' : 'fan2';
  if (stress > 0) pose = beat ? 'panic' : 'panic2';
  else if (joy > 0) pose = 'cheer';
  else if (strict > 0) pose = 'rules';
  else if (phase === 'over' && s.over === 'year') pose = 'bow';
  else if (phase === 'title' || phase === 'roll') pose = Math.floor(clock * 0.5) % 4 === 0 ? 'idle2' : 'idle';
  drawFrame(hiroImg, HIRO_FRAMES[pose], x0 + HIRO_AT.x, y0 + HIRO_AT.y, SPRITE_SCALE);
  let mood = 'idle';
  if (stress > 0) mood = 'shock';
  else if (joy > 0) mood = beat ? 'toast' : 'laugh';
  shadow(x0 + HIM_AT.x, y0 + HIM_AT.y, 34);
  shadow(x0 + HER_AT.x, y0 + HER_AT.y, 34);
  drawFrame(guestsImg, GUESTS_FRAMES['him_' + mood], x0 + HIM_AT.x, y0 + HIM_AT.y, SPRITE_SCALE);
  drawFrame(guestsImg, GUESTS_FRAMES['her_' + (mood === 'laugh' ? 'giggle' : mood)], x0 + HER_AT.x, y0 + HER_AT.y, SPRITE_SCALE);
  if (visitor) {
    const who = VISITORS[visitor] || [];
    const sway = reduceMotion ? 0 : Math.round(Math.sin(clock * 3) * 1.5);
    who.forEach(function (name, k) {
      const vx = x0 + w - 30 - (who.length - 1 - k) * 26 + (k % 2 ? -sway : sway);
      shadow(vx, y0 + h - 1, 30);
      drawFrame(castImg, CAST_FRAMES[name], vx, y0 + h - 1, SPRITE_SCALE);
    });
  }
  // every DRAMA dealt with is a story the alley tells: each one adds to the month's sales
  if (s.stories > 0 && phase !== 'title') {
    const label = 'STORIES ' + String(s.stories) + ' +' + String(s.stories * R.STORY_PAY) + 'k/mo';
    px('#000000b0', x0 + 2, y0 + 2, label.length * 6 + 6, 11);
    txt(label, x0 + 5, y0 + 4, '#ffd257', 6);
  }
  ctx.restore();
} // prettier-ignore

/* The two dice, tumbling while they roll, then waiting over the bar until you choose. */
function drawDice() {
  const show = phase === 'rolling' || phase === 'choose' || (phase === 'moving' && pickedT > 0);
  if (!show) return;
  const tumbling = phase === 'rolling';
  const cx = (IN_X0 + IN_X1) / 2,
    cy = IN_Y0 + 30;
  const k0 = tumbling ? 1 - clamp(rollT / ROLL_TIME, 0, 1) : 1; // how far the throw has got
  [0, 1].forEach(function (k) {
    const face = tumbling ? 1 + Math.floor((clock * 17 + k * 3) % 6) : dice[k];
    const tx = cx - 30 + k * 36;
    const x = tumbling && !reduceMotion ? lerp(rollFrom + k * 20, tx, k0 * (2 - k0)) : tx;
    const jump = tumbling && !reduceMotion ? Math.abs(Math.sin(k0 * Math.PI * 3 + k)) * (1 - k0) * 26 : 0;
    const used = picked ? picked[k] : true;
    ctx.save();
    if (!used) ctx.globalAlpha = 0.35;
    if (tumbling && !reduceMotion) {
      ctx.translate(x + 12, cy - jump + 12);
      ctx.rotate((1 - k0) * (k ? -7 : 9));
      ctx.translate(-x - 12, -(cy - jump) - 12);
    }
    if (picked && used) {
      // the dice the move used glow
      px('#ffd257', Math.round(x) - 4, Math.round(cy) - 4, 32, 32);
    }
    drawDie(x, cy - jump, face, k === 0 ? '#fff3dc' : '#ffd8e8');
    ctx.restore();
  });
} // prettier-ignore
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

/* You on the board: Hiro's head (from his idle frame), hopping from square to square with a
   squash as he lands. */
function drawPawn() {
  if (phase === 'title') return;
  let p = centre(s.pos),
    lift = 0,
    sx = 1,
    sy = 1;
  if (phase === 'moving' && path.length) {
    const a = centre(pawnFrom),
      b = centre(path[0]);
    p = { x: lerp(a.x, b.x, hopT), y: lerp(a.y, b.y, hopT) };
    lift = reduceMotion ? 0 : Math.sin(hopT * Math.PI) * 12;
    if (!reduceMotion) {
      sy = 1 + Math.sin(hopT * Math.PI) * 0.15;
      sx = 2 - sy;
    }
  }
  if (squash > 0 && !reduceMotion) {
    sy = 1 - squash * 1.4;
    sx = 1 + squash * 1.4;
  }
  px('#00000088', Math.round(p.x - 9 + lift / 6), Math.round(p.y + 10), Math.round(18 - lift / 3), 3);
  const r = HIRO_FRAMES.idle;
  if (!r || !(hiroImg.complete && hiroImg.naturalWidth > 1)) return;
  const hh = PAWN_HEAD,
    w = r[2] * PAWN_SCALE * sx,
    h = hh * PAWN_SCALE * sy;
  // a gold ring so you can always find him
  px('#000', Math.round(p.x - w / 2) - 2, Math.round(p.y + 11 - lift - h) - 2, Math.round(w) + 4, Math.round(h) + 4);
  px('#ffd257', Math.round(p.x - w / 2) - 1, Math.round(p.y + 11 - lift - h) - 1, Math.round(w) + 2, Math.round(h) + 2);
  // drawn smaller than stored: filtered, not dropped pixels
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(hiroImg, r[0], r[1], r[2], hh, Math.round(p.x - w / 2), Math.round(p.y + 11 - lift - h), w, h);
  ctx.imageSmoothingEnabled = false;
} // prettier-ignore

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
  thud: function () {
    beep(110, 0.08, 'square', 0.06, -40);
  },
  clink: function () {
    beep(1568, 0.03, 'square', 0.03);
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
