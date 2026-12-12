// golden-gaiden: game code. Built into one inline script by tools/build-games.mjs.
//
// A board game about a year of running a tiny bar in Golden Gai. The rules live in rules.ts;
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
import { t } from './i18n';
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
import * as rules from './rules';
import type { CardOption, Ending, Fx, GameLevel, Kind, UpgradeKey, Who } from './rules';

/* ---------- config ---------- */

const WIDTH = 320,
  HEIGHT = 480,
  SCALE = 2,
  MAX_SCORE = 200000;
const SQUARE = 42, // a board square, world px
  BOARD_X = 13, // the board's top-left corner
  BOARD_Y = 60,
  STEPS_Y = BOARD_Y + 7 * SQUARE + 4; // the ROLL / MOVE / DEAL / CLOSE strip under the board
const BAR_LEFT = BOARD_X + SQUARE, // the bar, inside the ring
  BAR_TOP = BOARD_Y + SQUARE,
  BAR_RIGHT = BOARD_X + 6 * SQUARE,
  BAR_BOTTOM = BOARD_Y + 6 * SQUARE;
const STEP_TIME = 0.17, // the pawn's hop from one square to the next
  ROLL_TIME = 0.75;
// Costs (rent, drift, a drama's price) are routine bookkeeping: soft amber, never alarm red.
// Red is kept for real danger: shortfalls, ORDER WILD, game over.
const COST_COLOR = '#f0c27a';
const MONTH_NAMES = [
  t('JAN'),
  t('FEB'),
  t('MAR'),
  t('APR'),
  t('MAY'),
  t('JUN'),
  t('JUL'),
  t('AUG'),
  t('SEP'),
  t('OCT'),
  t('NOV'),
  t('DEC'),
];

/** The short name of month `index` (0 = January). */
function monthName(index: number): string {
  return MONTH_NAMES[index] ?? '';
}

/* Who brought each kind of trouble: frames of the cast atlas, drawn side by side. */
const VISITORS: Readonly<Record<Who, readonly string[]>> = {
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

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Golden Gaiden: missing ${what}`);
  return value;
}

function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}

const canvasElement = byId('game');
if (!(canvasElement instanceof HTMLCanvasElement))
  throw new Error('Golden Gaiden: #game is not a canvas');
const canvas = canvasElement,
  ctx = need(canvas.getContext('2d'), '2d context');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
const elTitle = byId('title'),
  elOver = byId('over'),
  elPad = byId('pad'),
  elCard = byId('card'),
  elCoach = byId('coach');
const reduceMotion = prefersReducedMotion();
/** A solid rectangle in world px: (colour, x, y, width, height). */
const fillBox = pixelPainter(ctx);
/** Pixel-font text with a shadow: (text, x, y, colour, size, align). */
const drawText = textPainter(ctx);
const barImg = img(BAR_IMG),
  hiroImg = img(HIRO_IMG),
  guestsImg = img(GUESTS_IMG),
  castImg = img(CAST_IMG),
  iconsImg = img(ICONS_IMG);
const best = bestScore('golden-gaiden.best');

/** A frame of a sprite atlas: where it sits in the atlas image, and its size. */
type Rect = readonly [x: number, y: number, width: number, height: number];

/** An atlas's frames by name (assets.js stores them as plain [x, y, width, height] arrays). */
function frameTable(raw: Readonly<Record<string, readonly number[]>>): ReadonlyMap<string, Rect> {
  return new Map(
    Object.entries(raw).map(([name, [x = 0, y = 0, width = 0, height = 0]]) => [
      name,
      [x, y, width, height] as const,
    ]),
  );
}
const hiroFrames = frameTable(HIRO_FRAMES),
  guestFrames = frameTable(GUESTS_FRAMES),
  castFrames = frameTable(CAST_FRAMES),
  iconFrames = frameTable(ICONS_FRAMES);

/** True once an atlas image has loaded and can be drawn. */
function isLoaded(atlas: HTMLImageElement): boolean {
  return atlas.complete && atlas.naturalWidth > 1;
}

/* ---------- state ---------- */

/** Where the month (or the game) is: see the top of the file. */
type Phase = 'title' | 'roll' | 'rolling' | 'choose' | 'moving' | 'card' | 'close' | 'over';

interface Point {
  x: number;
  y: number;
}

/** A move you can pick this roll, and the square it lands on. */
interface MoveOption {
  label: string;
  steps: number;
  to: number;
}

/** A word floating up and fading out. */
interface Popup {
  text: string;
  x: number;
  y: number;
  color: string;
  age: number;
  life: number;
}

/** A spark flying out of a square, falling under gravity. */
interface Spark {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  age: number;
  color: string;
}

/** A number (or a coin) flying into the HUD. */
interface Flyer {
  text: string;
  color: string;
  startX: number;
  startY: number;
  to: Point;
  /** Seconds since it set off: negative while it waits to start. */
  age: number;
  duration: number;
  coin: boolean;
}

/** The colour class of a ledger line: green gain, amber cost, gold, or plain. */
type LogClass = 'g' | 'c' | 'y' | '';
/** A line of the month's ledger: label, value, colour class. */
type LogLine = readonly [label: string, value: string, logClass: LogClass];

let level: GameLevel = rules.LEVELS[0];
let game = rules.newGame(level, Math.random); // the game's rules state (rules.ts)
let phase: Phase = 'title',
  clock = 0,
  bestSoFar = best.read();
let dice: [number, number] = [1, 1],
  rollTimeLeft = 0, // counts down through the dice tumbling
  moveOptions: MoveOption[] = [], // this roll's moves
  hopPath: number[] = [], // squares still to hop through
  hopProgress = 0, // the current hop's progress (0..1)
  pawnFrom = 0, // the square the pawn is hopping from
  visitor: Who | null = null, // who is at the counter
  stress = 0, // Hiro (and his guests) panic while > 0
  joy = 0, // ... cheer while > 0 (money came in)
  strict = 0, // ... Hiro points at the house rules while > 0 (ORDER went up)
  monthLog: LogLine[] = [], // this month's lines for the closing card
  popups: Popup[] = [],
  sparks: Spark[] = [],
  wildFlash = new Map<number, number>(), // square -> seconds left of its flip flash
  wildCountBefore = 0, // wild squares before the last change, to spot new ones
  moneyShown = 0, // the money in the HUD, counting toward game.money
  overDelay = 0, // seconds before the game-over screen appears
  flyers: Flyer[] = [], // numbers and coins flying into the HUD
  moneyPulse = 0, // the money box flashes as something lands in it
  orderPulse = 0,
  shakeTime = 0, // the screen shakes while > 0
  shakeAmplitude = 0,
  orderHit = 0, // the bar flickers red after ORDER drops
  orderSeen = 0, // ORDER last frame, to spot a drop
  landFlash = new Map<number, number>(), // square -> seconds left of the pawn's landing flash
  squash = 0, // the pawn squashes as it lands
  usedDice: readonly [boolean, boolean] | null = null, // the dice the chosen move used
  usedDiceTime = 0,
  rollFromX = 0; // where the dice were thrown from (world x)
let tipsShown = new Set<string>(); // coach tips already shown this game

// where things land in the HUD
const MONEY_AT: Point = { x: 40, y: 18 },
  ORDER_AT: Point = { x: 90, y: 40 };

function formatMoney(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return sign + '¥' + String(Math.abs(Math.round(amount))) + 'k';
}
/** "+2 ORDER", "-1 ORDER". */
function orderText(amount: number): string {
  return t('{n} ORDER', { n: (amount > 0 ? '+' : '') + String(amount) });
}
function signedMoney(amount: number): string {
  return (amount > 0 ? '+' : amount < 0 ? '-' : '') + '¥' + String(Math.abs(Math.round(amount))) + 'k';
} // prettier-ignore
function squareCentre(square: number): Point {
  const gridCell = rules.cell(square);
  return {
    x: BOARD_X + gridCell.x * SQUARE + SQUARE / 2,
    y: BOARD_Y + gridCell.y * SQUARE + SQUARE / 2,
  };
}
function popText(text: string, x: number, y: number, color?: string, life?: number): void {
  popups.push({ text: text, x: x, y: y, color: color ?? '#fff3dc', age: 0, life: life ?? 1.4 });
}
function burst(x: number, y: number, color: string, count?: number): void {
  for (let index = 0; index < (count ?? 10); index++) {
    const angle = Math.random() * Math.PI * 2,
      speed = 30 + Math.random() * 50;
    sparks.push({ x: x, y: y, velocityX: Math.cos(angle) * speed, velocityY: Math.sin(angle) * speed - 30, age: 0, color: color }); // prettier-ignore
  }
}
/** Sends a number (or a coin) flying from (x, y) into the HUD; it lands after `delay` + its duration. */
function fly(text: string, color: string, x: number, y: number, to: Point, delay: number, coin?: boolean): void {
  flyers.push({ text: text, color: color, startX: x, startY: y, to: to, age: -delay, duration: 0.55, coin: coin === true });
} // prettier-ignore
function shake(amplitude: number, seconds: number): void {
  if (reduceMotion) return;
  shakeAmplitude = Math.max(shakeAmplitude, amplitude);
  shakeTime = Math.max(shakeTime, seconds);
}
/** Where the pawn is now, for things that fly out of it. */
function pawnAt(): Point {
  const centre = squareCentre(game.pos);
  return { x: centre.x, y: centre.y - 8 };
}

function makeElement<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className?: string,
  html?: string,
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  if (className !== undefined && className !== '') element.className = className;
  if (html !== undefined) element.innerHTML = html;
  return element;
}

/** "+¥20k  -2 ORDER" for an fx, as HTML (green gains, amber costs: costs are routine, not alarms). */
function fxHtml(fx: Fx): string {
  if (fx.chance) {
    const percent = Math.round(fx.chance.probability * 100);
    const win = fxHtml(fx.chance.win) || t('nothing');
    const lose = fxHtml(fx.chance.lose) || t('nothing');
    return String(percent) + '%: ' + win + '<br>' + String(100 - percent) + '%: ' + lose;
  }
  if (fx.inspect === true) return t('ORDER 5+: <span class="g">+1 ORDER</span><br>else <span class="c">-¥30k</span>');
  const parts: string[] = [];
  if (fx.money !== undefined && fx.money !== 0) parts.push('<span class="' + (fx.money > 0 ? 'g' : 'c') + '">' + signedMoney(fx.money) + '</span>');
  if (fx.order !== undefined && fx.order !== 0) parts.push('<span class="' + (fx.order > 0 ? 'g' : 'c') + '">' + orderText(fx.order) + '</span>');
  if (fx.rent !== undefined && fx.rent !== 0) parts.push('<span class="c">' + t('RENT +{n}k/mo', { n: fx.rent }) + '</span>');
  if (fx.rent === 0) parts.push('<span class="g">' + t('lease: no rise') + '</span>');
  if (fx.iou !== undefined && fx.iou !== 0) parts.push('<span class="p">' + t('owes you {n}k', { n: fx.iou }) + '</span>');
  return parts.join(' ');
} // prettier-ignore
/** A one-line plain description of a resolved fx, for the closing card. */
function fxText(fx: Fx): string {
  const parts: string[] = [];
  if (fx.money !== undefined && fx.money !== 0) parts.push(signedMoney(fx.money));
  if (fx.order !== undefined && fx.order !== 0) parts.push(orderText(fx.order)); // prettier-ignore
  if (fx.rent !== undefined && fx.rent !== 0) parts.push(t('rent +{n}k', { n: fx.rent }));
  if (fx.iou !== undefined && fx.iou !== 0) parts.push(t('IOU {n}k', { n: fx.iou }));
  return parts.length > 0 ? parts.join(' ') : t('no change');
}
/** Floats an fx's numbers up from the HUD. */
function popFx(fx: Fx): void {
  if ((fx.money ?? 0) > 0) joy = 1.6;
  if ((fx.order ?? 0) > 0) strict = 1.6;
  const from = pawnAt();
  if (fx.money !== undefined && fx.money !== 0) fly(signedMoney(fx.money), fx.money > 0 ? '#7fe08a' : COST_COLOR, from.x, from.y, MONEY_AT, 0);
  if (fx.order !== undefined && fx.order !== 0) fly(orderText(fx.order), fx.order > 0 ? '#7fe08a' : COST_COLOR, from.x, from.y + 10, ORDER_AT, 0.15);
  if (fx.rent !== undefined && fx.rent !== 0) popText(t('RENT +{n}k', { n: fx.rent }), 250, 52, COST_COLOR, 1.8);
} // prettier-ignore

/* ---------- the month ---------- */

function startGame(): void {
  initAudio();
  unlockAudio();
  game = rules.newGame(level, Math.random);
  tipsShown = new Set();
  popups = [];
  sparks = [];
  wildFlash = new Map();
  wildCountBefore = rules.wildCount(game);
  moneyShown = game.money;
  visitor = null;
  stress = 0;
  joy = 0;
  strict = 0;
  overDelay = 0;
  flyers = [];
  landFlash = new Map();
  usedDice = null;
  orderSeen = game.order;
  elTitle.hidden = true;
  elOver.hidden = true;
  startMonth();
}

function startMonth(): void {
  coachTip = '';
  monthLog = [];
  visitor = null;
  phase = 'roll';
  hideCard();
  setPad([
    {
      id: 'roll',
      html:
        t('ROLL') +
        '<small>' +
        t('{month}: month {n} of 12', { month: monthName(game.month - 1), n: game.month }) +
        '</small>',
      onPick: roll,
    },
  ]);
  coach();
}

function roll(): void {
  if (phase !== 'roll') return;
  phase = 'rolling';
  rollTimeLeft = ROLL_TIME;
  rollFromX = BAR_LEFT + 8;
  usedDice = null;
  dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
  elPad.hidden = true;
  sfx.roll();
  coach();
}

function offerMoves(): void {
  phase = 'choose';
  coachTip = '';
  moveOptions = rules.moves(dice[0], dice[1]).map(function (option) {
    return { label: option.label, steps: option.steps, to: (game.pos + option.steps) % rules.SQUARE_COUNT };
  }); // prettier-ignore
  setPad(
    moveOptions.map(function (option): PadButton {
      const kind = rules.kindAt(game, option.to);
      return {
        id: 'move' + option.label,
        kind: kind,
        html:
          '<span style="font-size:3.2cqw">' + t('MOVE {label}', { label: option.label }) + '</span><small>' + t('to {square}', { square: rules.KINDS[kind].name }) + '<br>' +
          squarePreview(kind, option) + '</small>',
        onPick: function () {
          move(option);
        },
      };
    }),
  ); // prettier-ignore
  coach();
}

/** What a square will do, in a few words, for the move buttons. */
function squarePreview(kind: Kind, option: MoveOption): string {
  const passes = game.pos + option.steps > rules.SQUARE_COUNT && option.to !== 0;
  const extra = passes ? t('<br>+pass bar') : '';
  switch (kind) {
    case 'bar':
      return t('+{n}k +1 ORDER', { n: rules.barPay(game) });
    case 'reg':
      return '+' + String(rules.regularsPay(game)) + 'k' + extra;
    case 'trb':
      return t('trouble, +1 story') + extra;
    case 'shop':
      return t('upgrades') + extra;
    case 'assoc':
      return t('+2 ORDER') + extra;
    case 'tab':
      return (
        (game.ious.length > 0 ? t('{n} owe you', { n: game.ious.length }) : t('nobody owes')) +
        extra
      );
    case 'luck':
      return t('a surprise') + extra;
    default:
      return '';
  }
}

function move(option: MoveOption): void {
  if (phase !== 'choose') return;
  phase = 'moving';
  usedDice = option.label.includes('+')
    ? [true, true]
    : option.steps === dice[0]
      ? [true, false]
      : [false, true];
  usedDiceTime = 0.9;
  elPad.hidden = true;
  hopPath = [];
  for (let step = 1; step <= option.steps; step++)
    hopPath.push((game.pos + step) % rules.SQUARE_COUNT);
  pawnFrom = game.pos;
  hopProgress = 0;
  coachTip = '';
  coach();
}

/** Called each time the pawn lands on a square during a move. */
function hopped(square: number): void {
  game.pos = square;
  sfx.step();
  if (square === 0 && hopPath.length > 0) {
    // passing your bar (landing on it is handled as its square)
    game.money += rules.barPay(game);
    monthLog.push([t('Passed HOME: bottle fees'), '+' + String(rules.barPay(game)) + 'k', 'g']);
    const homeCentre = squareCentre(0);
    fly('+' + String(rules.barPay(game)) + 'k', '#ffd257', homeCentre.x, homeCentre.y - 14, MONEY_AT, 0);
    sfx.coin();
    tip('passbar', t('Passed <span class="y">HOME</span>: regulars pay to keep their bottles on your shelf, +{n}k. Passing it pays every lap.', { n: rules.barPay(game) }));
  } // prettier-ignore
}

function arrived(): void {
  const kind = rules.kindAt(game, game.pos);
  const centre = squareCentre(game.pos);
  burst(centre.x, centre.y, rules.KINDS[kind].color, 8);
  switch (kind) {
    case 'bar':
      autoSquare(t('HOME'), t('Home. You tidy up, and regulars pay to keep their bottles on your shelf.'), { money: rules.barPay(game), order: 1 }, 'bar');
      break;
    case 'reg':
      autoSquare(t('CASH: REGULARS'), t('Your regulars bring their friends: {n} stools x 7k, more when ORDER is high.', { n: game.seats }), { money: rules.regularsPay(game) }, 'reg');
      break;
    case 'assoc':
      autoSquare(t('RULES: ALLEY MEETING'), t('The bar owners of the alley meet and agree on the rules again. Dues: 5k.'), { money: -5, order: 2 }, 'assoc');
      break;
    case 'luck': {
      const lucky = need(rules.LUCKY[Math.floor(Math.random() * rules.LUCKY.length)], 'lucky event');
      autoSquare(t('LUCKY: {title}', { title: lucky.title }), lucky.text, lucky.fx, 'luck');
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
function autoSquare(title: string, text: string, fx: Fx, kind: Kind): void {
  phase = 'card';
  const applied = rules.apply(game, fx, Math.random);
  popFx(applied.fx);
  monthLog.push([title, fxText(applied.fx), (applied.fx.money ?? 0) < 0 || (applied.fx.order ?? 0) < 0 ? 'c' : 'g']); // prettier-ignore
  if ((applied.fx.money ?? 0) > 0) sfx.coin();
  if ((applied.fx.order ?? 0) > 0) sfx.calm();
  showCard({
    title: title,
    color: rules.KINDS[kind].color,
    text: text,
    lines: [['', fxHtml(applied.fx)]],
    buttons: [{ html: t('OK'), go: true, onPick: closeMonth }],
  });
  tip('sq-' + kind, SQUARE_TIPS[kind]);
}

const SQUARE_TIPS: Readonly<Record<Kind, string>> = {
  bar: t('<span class="y">HOME</span>: your own bar. Regulars pay to keep their bottles here, and you get +1 <span class="g">ORDER</span>.'),
  reg: t('<span class="b">CASH</span> pay more the more stools you have and the higher your <span class="g">ORDER</span>.'),
  assoc: t('The green <span class="g">RULES</span> square is how you win back <span class="g">ORDER</span>. Aim for it when ORDER drops.'),
  luck: t('<span class="y">LUCKY</span> squares are a surprise, nearly always a good one.'),
  tab: t('<span class="p">IOUS</span>: everyone who owes you money (an IOU) pays you back x1.5, or skips town (4 in 10 do).'),
  shop: t('Upgrades last all year: the sooner you buy, the more they pay. Keep enough for the rent!'),
  trb: t('<span class="d">DRAMA</span>: pick how to deal with it. Cash now, or <span class="g">ORDER</span> for later? Each choice shows its cost, but every drama becomes an alley <span class="y">story</span> that adds to your sales for the rest of the year. An <span class="p">IOU</span> is money owed to you: collect it on <span class="p">IOUS</span> squares.'),
}; // prettier-ignore

function tabSquare(): void {
  phase = 'card';
  if (game.ious.length === 0) {
    autoSquare(
      t('IOUS'),
      t('Nobody owes you anything. A regular settles his bill early anyway.'),
      { money: 10 },
      'tab',
    );
    return;
  }
  const results = rules.collectTabs(game, Math.random);
  const lines = results.map(function (tab): CardLine {
    return [
      t('IOU of {n}k', { n: tab.owed }),
      tab.paid
        ? '<span class="g">' + t('paid +{n}k', { n: tab.got }) + '</span>'
        : '<span class="c">' + t('skipped town') + '</span>',
    ];
  });
  const got = results.reduce(function (total, tab) {
    return total + tab.got;
  }, 0);
  if (got > 0) {
    fly(signedMoney(got), '#7fe08a', pawnAt().x, pawnAt().y, MONEY_AT, 0);
    sfx.coin();
  } else sfx.nope();
  monthLog.push([
    t('IOUs collected'),
    got > 0 ? '+' + String(got) + 'k' : t('nothing'),
    got > 0 ? 'g' : 'c',
  ]);
  showCard({
    title: t('IOUS'),
    color: rules.KINDS.tab.color,
    text: t('You go round the alleys collecting what people owe.'),
    lines: lines,
    buttons: [{ html: t('OK'), go: true, onPick: closeMonth }],
  });
  tip('sq-tab', SQUARE_TIPS.tab);
}

function shopSquare(): void {
  phase = 'card';
  const offers = rules.shopOffers(game, Math.random);
  const buttons = offers.map(function (key, index): CardButton {
    const upgrade = rules.UPGRADES[key];
    const afford = game.money >= upgrade.cost;
    return {
      html:
        '<span class="k">' + String(index + 1) + '</span><span class="l">' + upgrade.name + '<br><span style="font-size:2.2cqw">' +
        upgrade.text + '</span></span><span class="fx"><span class="c">-¥' + String(upgrade.cost) + 'k</span>' +
        (afford && game.money - upgrade.cost < game.rent ? '<br><span class="r">' + t('rent!') + '</span>' : '') + '</span>',
      disabled: !afford,
      icon: key,
      onPick: function () {
        if (!rules.buy(game, key)) return;
        sfx.buy();
        popText('-' + String(upgrade.cost) + 'k', MONEY_AT.x + 50, MONEY_AT.y + 4, COST_COLOR);
        monthLog.push([t('Bought: {name}', { name: upgrade.name }), '-' + String(upgrade.cost) + 'k', 'y']);
        joy = 1.2;
        stampThen(t('BOUGHT!'), 'good', closeMonth);
      },
    };
  }); // prettier-ignore
  buttons.push({
    html:
      '<span class="k">' +
      String(buttons.length + 1) +
      '</span><span class="l">' +
      t('Save my money') +
      '</span>',
    onPick: function () {
      monthLog.push([t('Shop: bought nothing'), '', '']);
      closeMonth();
    },
  });
  showCard({
    title: t('SHOP'),
    color: rules.KINDS.shop.color,
    text: t('You have {money}. Rent is {rent}k a month. Buy one?', {
      money: formatMoney(game.money),
      rent: game.rent,
    }),
    buttons: buttons,
  });
  tip('sq-shop', SQUARE_TIPS.shop);
}

function troubleSquare(): void {
  phase = 'card';
  const card = rules.drawCard(game, Math.random);
  visitor = card.who;
  stress = 99;
  sfx.trouble();
  const wild = rules.isWild(game, game.pos);
  let choices: readonly CardOption[] = card.opts;
  if (card.landlord === true && game.owned.lease === true) choices = [{ label: t('Show him your lease'), fx: {} }];
  const buttons = choices.map(function (choice, index): CardButton {
    const fx = rules.adjusted(game, choice.fx, true);
    return {
      html:
        '<span class="k">' + String(index + 1) + '</span><span class="l">' + choice.label + '</span><span class="fx">' +
        (fxHtml(fx) || t('nothing')) + '</span>',
      onPick: function () {
        const applied = rules.apply(game, fx, Math.random);
        popFx(applied.fx);
        const bad = (applied.fx.money ?? 0) < 0 || (applied.fx.order ?? 0) < 0 || (applied.fx.rent ?? 0) > 0;
        if (applied.won === true) sfx.win1();
        else if (applied.won === false || bad) sfx.nope();
        else sfx.calm();
        const luck = applied.won === null ? '' : applied.won ? t(' (lucky!)') : t(' (unlucky)');
        monthLog.push([card.title + ': ' + choice.label + luck, fxText(applied.fx), bad ? 'c' : 'g']);
        stress = 0.6;
        monthLog.push([t('A new alley story'), t('+{n}k sales/mo', { n: rules.STORY_PAY }), 'y']);
        fly(t('+1 STORY'), '#ffd257', BAR_LEFT + 105, BAR_TOP + 90, { x: BAR_LEFT + 30, y: BAR_TOP + 8 }, 0.2);
        stampThen((fxHtml(applied.fx) || t('NO CHANGE')) + '<br><span class="y">' + t('+1 STORY') + '</span>', 'story', closeMonth);
      },
    };
  }); // prettier-ignore
  showCard({
    title: t(wild ? 'WILD DRAMA: {title}' : 'DRAMA: {title}', { title: card.title }),
    portrait: card.who,
    color: rules.KINDS.trb.color,
    text: card.text + '<br><span class="y">' + t('Whatever you pick: +1 story, +{n}k sales every month.', { n: rules.STORY_PAY }) + '</span>',
    buttons: buttons,
  });
  if (wild) tip('wild-land', t('That square went <span class="r">wild</span> because <span class="g">ORDER</span> is under 6. Raise ORDER and it turns back.'));
  else tip('sq-trb', SQUARE_TIPS.trb);
} // prettier-ignore

/** Closing time: takings, rent, ORDER slips; the card shows the month's ledger. */
function closeMonth(): void {
  if (rules.isOver(game)) {
    // the police came during the square (ORDER hit 0)
    endGame();
    return;
  }
  phase = 'close';
  visitor = null;
  const factor = rules.orderFactor(game).toFixed(1),
    orderNow = game.order;
  const ledger = rules.closeMonth(game);
  // the till: a coin off every stool, the takings, then the rent going out
  const stoolXs = [23, 77, 135, 190];
  for (let stool = 0; stool < Math.min(8, game.seats); stool++) {
    fly('', '#ffd257', BAR_LEFT + (stoolXs[stool % 4] ?? 0) + (stool >= 4 ? 8 : 0), BAR_TOP + 186, MONEY_AT, stool * 0.07, true);
  }
  fly('+' + String(ledger.takings) + 'k', '#7fe08a', BAR_LEFT + 105, BAR_TOP + 170, MONEY_AT, 0.35);
  fly('-' + String(ledger.rent) + 'k', COST_COLOR, MONEY_AT.x, MONEY_AT.y + 6, { x: WIDTH + 30, y: MONEY_AT.y - 10 }, 1.0);
  if (ledger.drift) fly(orderText(-ledger.drift), COST_COLOR, BAR_LEFT + 105, BAR_TOP + 120, ORDER_AT, 0.6);
  sfx.close();
  const lines = monthLog.map(function (line): CardLine {
    return [line[0], line[2] ? '<span class="' + line[2] + '">' + line[1] + '</span>' : line[1]];
  });
  lines.push([t('Sales: {n} stools x16k', { n: game.seats }) + (game.stories ? t(game.stories === 1 ? ' + {n} story x{pay}k' : ' + {n} stories x{pay}k', { n: game.stories, pay: rules.STORY_PAY }) : '') + t(', ORDER {n} (x{f})', { n: orderNow, f: factor }) + (game.owned.karaoke === true ? ' x1.3' : ''), '<span class="g">+' + String(ledger.takings) + 'k</span>']);
  lines.push([t('Rent'), '<span class="c">-' + String(ledger.rent) + 'k</span>']);
  if (ledger.drift) lines.push([t(game.owned.karaoke === true && game.owned.rules !== true ? 'ORDER slips (and the karaoke)' : game.owned.karaoke === true ? 'The karaoke wears on ORDER' : 'ORDER slips: the alley never sleeps'), '<span class="c">' + orderText(-ledger.drift) + '</span>']);
  lines.push(['<span class="y">' + t('Money') + '</span>', '<span class="y">' + formatMoney(game.money) + '</span>']);
  // what next month's closing would leave you with, if nothing else happens
  const shortfall = game.money + rules.takings(game) - game.rent;
  if (game.over === null && shortfall < 0) lines.push(['<span class="r">' + t('Next month you are {n}k short of rent! Find money.', { n: -shortfall }) + '</span>', '']);
  const last = game.over !== null;
  // the month that just closed (closeMonth has already moved on to the next, unless it was the last)
  let title = t('CLOSING TIME: {month}', { month: monthName(Math.min(11, game.month - (last ? 1 : 2))) });
  if (last && game.over === 'year') title = t('CLOSING TIME: {month}', { month: t('DEC') });
  showCard({
    title: title,
    color: '#ffd257',
    lines: lines,
    buttons: [{ html: t(!last ? 'NEXT MONTH' : game.over === 'year' ? 'SEE THE YEAR' : 'GAME OVER'), go: true, onPick: last ? endGame : startMonth }],
  });
  tip('close', t('Every month ends like this: each stool earns about <span class="y">16k</span>, more when <span class="g">ORDER</span> is high, less when low. You pay rent, and ORDER slips by 1 on its own.'));
} // prettier-ignore

function endGame(): void {
  phase = 'over';
  hideCard();
  elPad.hidden = true;
  elCoach.hidden = true;
  const base = rules.baseScore(game);
  const score = Math.min(MAX_SCORE, Math.round(base * level.m));
  if (score > bestSoFar) {
    bestSoFar = score;
    best.save(score);
  }
  reportScore(score);
  const verdicts: Readonly<Record<Ending, string>> = {
    year: game.order >= 8 ? t('BAR OF THE YEAR') : t('MADE IT'),
    shut: t('SHUT DOWN'),
    evicted: t('EVICTED'),
  };
  byId('verdict').textContent = game.over === null ? t('CLOSED') : verdicts[game.over];
  byId('final').textContent = String(score);
  byId('rank').textContent =
    score >= bestSoFar && score > 0 ? t('NEW BEST!') : t('BEST {n}', { n: bestSoFar });
  const story: Readonly<Record<Ending, string>> = {
    year:
      t('A whole year in Golden Gai. You finish with {money} and ORDER {order} (+{bonus}k bonus).', { money: formatMoney(game.money), order: game.order, bonus: game.order * rules.ORDER_BONUS }),
    shut:
      t('ORDER hit 0: the alley turned into Sodom and Gomorrah and the police padlocked your door in {month}. They confiscate half your money.', { month: monthName(game.month - 1) }),
    evicted:
      t('You could not make rent in {month}. The landlord changes the locks. Keep enough for the rent next time!', { month: monthName(game.month - 1) }),
  }; // prettier-ignore
  byId('story').textContent = game.over === null ? '' : story[game.over];
  byId('stats').textContent =
    t('{seats} stools, {upgrades} upgrades, {troubles} troubles, rent {rent}k, sales {sales}k', {
      seats: game.seats, upgrades: Object.keys(game.owned).length, troubles: game.stats.troubles,
      rent: game.rent, sales: game.stats.takings,
    }); // prettier-ignore
  byId('mode').textContent = levelLabel(level, base);
  overDelay = 1.2;
  if (game.over === 'year') sfx.win();
  else sfx.over();
}

/* ---------- cards and buttons ---------- */

/** A big button on the pad under the board (ROLL, or a move). */
interface PadButton {
  id: string;
  html: string;
  /** Tints the button with this square kind's colour. */
  kind?: Kind;
  onPick: () => void;
}

/** A choice on a card. */
interface CardButton {
  html: string;
  /** The main "carry on" button, styled to stand out. */
  go?: boolean;
  disabled?: boolean;
  /** Shows this upgrade's icon on the button. */
  icon?: UpgradeKey;
  onPick: () => void;
}

/** A line of a card's list: label and value (both HTML). */
type CardLine = readonly [label: string, value: string];

/** What a card shows. */
interface CardSpec {
  title: string;
  color: string;
  text?: string;
  /** Whoever brought the trouble, drawn beside the title. */
  portrait?: Who;
  lines?: CardLine[];
  buttons: CardButton[];
}

let cardButtons: CardButton[] = [];

function setPad(list: readonly PadButton[]): void {
  elPad.innerHTML = '';
  list.forEach(function (padButton) {
    const button = makeElement('button', 'act', padButton.html);
    button.type = 'button';
    if (padButton.kind !== undefined) button.style.background = rules.KINDS[padButton.kind].color;
    button.addEventListener('click', function () {
      padButton.onPick();
    });
    elPad.appendChild(button);
  });
  elPad.hidden = false;
}

/** A little canvas with atlas frames side by side, at `scale` of their stored size, each
    overlapping the one before by `overlap` px. */
function framesCanvas(atlas: HTMLImageElement, rects: readonly (Rect | undefined)[], scale: number, overlap?: number): HTMLCanvasElement {
  const strip = document.createElement('canvas');
  const list = rects.filter(function (rect): rect is Rect { return rect !== undefined; });
  const gap = overlap ?? 4;
  strip.width = Math.max(1, list.reduce(function (total, rect) { return total + Math.round(rect[2] * scale) - gap; }, gap));
  strip.height = Math.max(1, Math.max(...list.map(function (rect) { return Math.round(rect[3] * scale); }), 1));
  const stripCtx = need(strip.getContext('2d'), '2d context');
  stripCtx.imageSmoothingEnabled = false;
  let x = 0;
  list.forEach(function (rect) {
    const width = Math.round(rect[2] * scale),
      height = Math.round(rect[3] * scale);
    if (isLoaded(atlas)) stripCtx.drawImage(atlas, rect[0], rect[1], rect[2], rect[3], x, strip.height - height, width, height);
    x += width - gap;
  });
  return strip;
} // prettier-ignore

function showCard(spec: CardSpec): void {
  elCard.innerHTML = '';
  if (spec.portrait !== undefined) {
    // whoever brought the trouble, beside the title
    const who = VISITORS[spec.portrait].map(function (name) {
      return castFrames.get(name);
    });
    // stored at 4 screen px per art pixel, which is about what the card shows them at
    const picture = framesCanvas(castImg, who, 1, 16);
    picture.className = 'portrait';
    picture.style.imageRendering = 'auto'; // detailed, not pixel art: let the browser filter it
    elCard.appendChild(picture);
  }
  const heading = makeElement('h2', '', spec.title);
  heading.style.color = spec.color;
  elCard.appendChild(heading);
  if (spec.text !== undefined && spec.text !== '')
    elCard.appendChild(makeElement('p', 'text', spec.text));
  if (spec.lines !== undefined && spec.lines.length > 0) {
    const list = makeElement('ul', 'lines');
    spec.lines.forEach(function (line) {
      const item = makeElement('li');
      item.appendChild(makeElement('span', '', line[0]));
      item.appendChild(makeElement('span', '', line[1]));
      list.appendChild(item);
    });
    elCard.appendChild(list);
  }
  const box = makeElement('div', 'choices');
  cardButtons = spec.buttons;
  spec.buttons.forEach(function (cardButton) {
    const button = makeElement('button', 'opt' + (cardButton.go === true ? ' go' : ''), cardButton.html);
    button.type = 'button';
    const iconRect = cardButton.icon === undefined ? undefined : iconFrames.get(cardButton.icon);
    if (iconRect !== undefined) {
      const icon = framesCanvas(iconsImg, [iconRect], 0.5);
      icon.className = 'ic';
      button.insertBefore(icon, button.firstChild);
    }
    button.disabled = cardButton.disabled === true;
    button.addEventListener('click', function () {
      if (button.disabled) return;
      sfx.tap();
      cardButton.onPick();
    });
    box.appendChild(button);
  }); // prettier-ignore
  elCard.appendChild(box);
  elCard.hidden = false;
  // slide up from the bottom (reading offsetWidth forces a reflow, so the animation restarts)
  elCard.classList.remove('in');
  forceReflow(elCard);
  elCard.classList.add('in');
  elPad.hidden = true;
  elCoach.hidden = true;
}
/** Stamps what a choice did across the card, then moves on: the result sinks in before the
    closing card replaces it. */
function stampThen(html: string, kind: 'good' | 'story', next: () => void): void {
  cardButtons = [];
  elCard.querySelectorAll('button').forEach(function (button) {
    button.disabled = true;
  });
  elCard.appendChild(makeElement('div', 'stamp ' + kind, html));
  setTimeout(next, 750);
}

/** Reads the element's layout, which makes the browser apply pending style changes now. */
function forceReflow(element: HTMLElement): number {
  return element.offsetWidth;
}

function hideCard(): void {
  elCard.hidden = true;
  cardButtons = [];
}

/* ---------- coach ----------
   Under the board, one line always says what to do right now; a tip (each shown once a game)
   explains something new under it. While a card is open the tip goes on the card instead. */

let coachTip = '';

/** Shows a tip once a game; returns true if it was shown now. */
function tip(key: string, html: string): boolean {
  if (tipsShown.has(key)) return false;
  tipsShown.add(key);
  if (elCard.hidden === false) {
    elCard.insertBefore(makeElement('p', 'tip', html), elCard.querySelector('.choices'));
  } else {
    coachTip = html;
    coach();
  }
  return true;
}

/** The line that says what to do now, plus the latest tip. */
function coach(): void {
  let now = '';
  if (phase === 'roll') {
    if (game.month === 1) tip('start', t('You are <span class="y">Hiro</span>. Make money for 12 months, pay rent, keep <span class="g">ORDER</span> above 0.'));
    else if (game.order < rules.ORDER_CALM) tip('wild', t('<span class="g">ORDER</span> under 6: cracked squares turned into <span class="d">DRAMA</span>. Raise ORDER to fix.'));
    if (game.order <= 2) tip('danger', t('<span class="r">ORDER {n}!</span> At 0 the police close you down. Aim for green <span class="g">RULES</span> squares.', { n: game.order }));
    if (game.money + rules.takings(game) < game.rent) tip('broke', t('<span class="r">Rent danger:</span> aim for blue <span class="b">CASH</span> squares.'));
    now = t('<b>TAP ROLL</b> to roll two dice.');
  } else if (phase === 'rolling') {
    now = t('<b>ROLLING...</b>');
  } else if (phase === 'choose') {
    now = t('<b>PICK A DIE</b> to move Hiro.');
  } else if (phase === 'moving') {
    now = t('<b>WALKING...</b>');
  }
  elCoach.innerHTML = '<span class="now">' + now + '</span>' + (coachTip ? '<span class="tipline">' + coachTip + '</span>' : '');
  elCoach.hidden = now === '';
} // prettier-ignore

/* ---------- update ---------- */

/** Counts each square's flash down by `deltaSeconds`, dropping those that have run out. */
function tickFlashes(flashes: Map<number, number>, deltaSeconds: number): void {
  for (const [square, secondsLeft] of flashes) {
    const remaining = secondsLeft - deltaSeconds;
    if (remaining > 0) flashes.set(square, remaining);
    else flashes.delete(square);
  }
}

function update(deltaSeconds: number): void {
  clock += deltaSeconds;
  if (rollTimeLeft > 0) {
    rollTimeLeft -= deltaSeconds;
    if (Math.random() < 0.5 && rollTimeLeft > 0.12) sfx.rattle();
    if (rollTimeLeft <= 0 && phase === 'rolling') {
      sfx.land();
      shake(2, 0.18);
      offerMoves();
    }
  }
  if (phase === 'moving') {
    hopProgress += deltaSeconds / STEP_TIME;
    if (hopProgress >= 1) {
      const square = hopPath.shift();
      if (square !== undefined) {
        pawnFrom = square;
        hopProgress = 0;
        hopped(square);
        squash = 0.12;
        if (hopPath.length === 0) {
          landFlash.set(square, 0.5);
          squash = 0.22;
          shake(1.5, 0.15);
          sfx.thud();
          arrived();
        }
      }
    }
  }
  if (stress > 0 && stress < 90) stress -= deltaSeconds;
  if (joy > 0) joy -= deltaSeconds;
  if (strict > 0) strict -= deltaSeconds;
  if (shakeTime > 0) shakeTime -= deltaSeconds;
  else shakeAmplitude = 0;
  if (orderHit > 0) orderHit -= deltaSeconds;
  if (moneyPulse > 0) moneyPulse -= deltaSeconds;
  if (orderPulse > 0) orderPulse -= deltaSeconds;
  if (squash > 0) squash -= deltaSeconds;
  if (usedDiceTime > 0) usedDiceTime -= deltaSeconds;
  tickFlashes(landFlash, deltaSeconds);
  // ORDER dropping: the bar flickers red, the screen jolts, a phone buzzes
  if (phase !== 'title' && game.order < orderSeen) {
    orderHit = 0.9;
    shake(2.5, 0.25);
    try {
      if ('vibrate' in navigator) navigator.vibrate(game.order <= 2 ? [60, 40, 60] : 40);
    } catch {
      /* no vibration */
    }
  }
  orderSeen = game.order;
  flyers = flyers.filter(function (flyer) {
    flyer.age += deltaSeconds;
    if (flyer.age >= flyer.duration) {
      if (flyer.to === MONEY_AT) {
        moneyPulse = 0.25;
        if (flyer.coin) sfx.clink();
      } else if (flyer.to === ORDER_AT) orderPulse = 0.25;
      return false;
    }
    return true;
  });
  // squares going wild (or tame) flash as they flip
  const wildNow = rules.wildCount(game);
  if (wildNow !== wildCountBefore) {
    const low = Math.min(wildNow, wildCountBefore),
      high = Math.max(wildNow, wildCountBefore);
    for (let rank = low; rank < high; rank++) {
      const square = game.wildOrder[rank];
      if (square !== undefined && rules.printedKind(square) !== 'trb') wildFlash.set(square, 0.9);
    }
    if (wildNow > wildCountBefore) sfx.crack();
    wildCountBefore = wildNow;
  }
  tickFlashes(wildFlash, deltaSeconds);
  moneyShown += (game.money - moneyShown) * Math.min(1, deltaSeconds * 6);
  if (Math.abs(game.money - moneyShown) < 0.5) moneyShown = game.money;
  popups = popups.filter(function (popup) {
    popup.age += deltaSeconds;
    return popup.age < popup.life;
  });
  sparks = sparks.filter(function (spark) {
    spark.age += deltaSeconds;
    spark.x += spark.velocityX * deltaSeconds;
    spark.y += spark.velocityY * deltaSeconds;
    spark.velocityY += 120 * deltaSeconds;
    return spark.age < 0.7;
  });
  if (overDelay > 0) overDelay -= deltaSeconds;
  if (phase === 'over' && overDelay <= 0 && elOver.hidden !== false) elOver.hidden = false;
}

/* ---------- drawing ---------- */

function draw(): void {
  ctx.save();
  if (shakeTime > 0)
    ctx.translate(
      Math.round(Math.sin(clock * 83) * shakeAmplitude),
      Math.round(Math.cos(clock * 71) * shakeAmplitude),
    );
  fillBox('#120c1c', -8, -8, WIDTH + 16, HEIGHT + 16);
  drawHud();
  drawBoard();
  drawBar();
  drawDice();
  drawPawn();
  drawSteps();
  drawFlyers();
  sparks.forEach(function (spark) {
    fillBox(spark.color, Math.round(spark.x), Math.round(spark.y), 2, 2);
  });
  popups.forEach(function (popup) {
    const fade = 1 - popup.age / popup.life;
    ctx.globalAlpha = clamp(fade * 2, 0, 1);
    drawText(
      popup.text,
      Math.round(popup.x),
      Math.round(popup.y - (reduceMotion ? 0 : popup.age * 14)),
      popup.color,
      8,
      'center',
    );
    ctx.globalAlpha = 1;
  });
  ctx.restore();
}

/** Numbers and coins on their way into the HUD, on a little arc. */
function drawFlyers(): void {
  flyers.forEach(function (flyer) {
    if (flyer.age < 0) return;
    const progress = clamp(flyer.age / flyer.duration, 0, 1),
      eased = progress * progress * (3 - 2 * progress); // smoothstep
    const x = lerp(flyer.startX, flyer.to.x, eased),
      y = lerp(flyer.startY, flyer.to.y, eased) - (reduceMotion ? 0 : Math.sin(progress * Math.PI) * 24);
    if (flyer.coin) {
      fillBox('#000', Math.round(x) - 3, Math.round(y) - 3, 7, 7);
      fillBox('#ffd257', Math.round(x) - 2, Math.round(y) - 2, 5, 5);
      fillBox('#fff3dc', Math.round(x) - 1, Math.round(y) - 1, 1, 2);
    } else drawText(flyer.text, Math.round(x), Math.round(y) - 4, flyer.color, 8, 'center');
  }); // prettier-ignore
}

/* Up top: MONEY (it flashes as money lands in it), the year as 12 pips, ORDER as ten lanterns
   with its state in a word (CALM from 6, ROWDY under 6 where squares go wild, WILD at 2 and
   under), and MONTH END: what closing time will bring, sales minus rent. */
function drawHud(): void {
  fillBox('#0a0612', -8, -8, WIDTH + 16, BOARD_Y + 4);
  const money = Math.round(moneyShown);
  drawText(t('MONEY'), 6, 4, '#c8b8d8', 6);
  const owed = game.ious.reduce(function (total, iou) { return total + iou; }, 0);
  if (owed > 0) drawText(t('+{n}k OWED', { n: owed }), 46, 4, '#c58bff', 6);
  if (moneyPulse > 0) fillBox('#ffd25733', 2, 10, 120, 22);
  drawText(formatMoney(money), 6, 13, moneyPulse > 0 ? '#fff3dc' : money < game.rent ? '#ff7a8a' : '#ffd257', 16);
  // the year
  const month = clamp(game.month, 1, 12);
  drawText(monthName(month - 1) + '  ' + String(month) + '/12', 150, 4, '#ff6fae', 6);
  for (let pip = 0; pip < 12; pip++) {
    const x = 150 + pip * 9,
      now = pip === month - 1 && phase !== 'title';
    fillBox('#000', x, 13, 8, 12);
    fillBox(pip < month - 1 ? '#ff6fae' : now ? (Math.floor(clock * 3) % 2 || reduceMotion ? '#ffd257' : '#ff6fae') : '#2a1e30', x + 1, 14, 6, 10);
  }
  // ORDER
  drawText(t('ORDER'), 6, 38, orderPulse > 0 ? '#fff3dc' : '#c8b8d8', 6);
  const orderState = game.order >= rules.ORDER_CALM ? { word: t('CALM'), color: '#7fe08a' } : game.order > 2 ? { word: t('ROWDY'), color: '#ffb03a' } : { word: t('WILD'), color: '#ff4a5a' };
  for (let lantern = 0; lantern < rules.ORDER_MAX; lantern++) {
    const x = 40 + lantern * 10,
      lit = lantern < game.order;
    // the lantern that just went out flickers red
    const flick = orderHit > 0 && lantern === game.order && Math.floor(clock * 16) % 2 === 0;
    fillBox('#000', x, 34, 9, 14);
    fillBox(lit ? orderState.color : flick ? '#ff4a5a' : '#2a1e30', x + 1, 35, 7, 12);
    if (lit) fillBox('#ffffff55', x + 2, 36, 2, 9);
    if (lantern === rules.ORDER_CALM - 1) {
      fillBox('#fff3dc', x + 9, 31, 1, 20);
      drawText('6', x + 10, 50, '#9a8aaa', 4);
    }
  }
  drawText(orderState.word, 143, 38, orderState.color, 6);
  // this month
  const net = rules.takings(game) - game.rent;
  drawText(t('MONTH END {n}k', { n: (net >= 0 ? '+' : '') + String(net) }), 190, 32, net >= 0 ? '#7fe08a' : COST_COLOR, 6);
  drawText(t('sales {sales} rent {rent}', { sales: rules.takings(game), rent: game.rent }), 190, 42, '#c8b8d8', 6);
} // prettier-ignore

/** Which of the four steps of a month each phase belongs to. */
const PHASE_STEP: Readonly<Record<Exclude<Phase, 'title' | 'over'>, number>> = {
  roll: 0,
  rolling: 0,
  choose: 1,
  moving: 1,
  card: 2,
  close: 3,
};

/* Under the board: the four steps of a month, the current one lit. */
function drawSteps(): void {
  if (phase === 'title' || phase === 'over') return;
  const step = PHASE_STEP[phase];
  [t('ROLL'), t('MOVE'), t('DEAL'), t('CLOSE')].forEach(function (name, index) {
    const width = 72,
      x = BOARD_X + index * (width + 2),
      on = index === step;
    fillBox('#000', x, STEPS_Y, width, 13);
    fillBox(on ? '#ffd257' : index < step ? '#3a2a4e' : '#22162e', x + 1, STEPS_Y + 1, width - 2, 11);
    ctx.font = '6px "Press Start 2P",monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = on ? '#1d1208' : index < step ? '#9a8aaa' : '#c8b8d8';
    ctx.fillText(String(index + 1) + ' ' + name, x + width / 2, STEPS_Y + 4);
  }); // prettier-ignore
}

function drawBoard(): void {
  // the alley between the squares
  fillBox('#1c1428', BOARD_X - 3, BOARD_Y - 3, SQUARE * 7 + 6, SQUARE * 7 + 6);
  const targets = phase === 'choose' ? moveOptions : [];
  for (let square = 0; square < rules.SQUARE_COUNT; square++) {
    const gridCell = rules.cell(square),
      x = BOARD_X + gridCell.x * SQUARE,
      y = BOARD_Y + gridCell.y * SQUARE;
    drawSquare(square, x, y);
    // while you choose, every square you can't reach fades back
    if (
      targets.length > 0 &&
      !targets.some(function (option) {
        return option.to === square;
      })
    )
      fillBox('#120c1cb0', x, y, SQUARE, SQUARE);
  }
  targets.forEach(function (option) {
    const gridCell = rules.cell(option.to),
      x = BOARD_X + gridCell.x * SQUARE,
      y = BOARD_Y + gridCell.y * SQUARE;
    const on = reduceMotion || Math.floor(clock * 4) % 2 === 0;
    const outline = on ? '#fff3dc' : '#ffd257';
    fillBox(outline, x, y, SQUARE, 2);
    fillBox(outline, x, y + SQUARE - 2, SQUARE, 2);
    fillBox(outline, x, y, 2, SQUARE);
    fillBox(outline, x + SQUARE - 2, y, 2, SQUARE);
    // the tag: how many steps
    const tagWidth = option.label.length * 8 + 6; // prettier-ignore
    const tagX = clamp(x + SQUARE / 2 - tagWidth / 2, 2, WIDTH - tagWidth - 2),
      tagY = gridCell.y === 0 ? y - 2 : y - 10;
    fillBox('#000', tagX - 1, tagY - 1, tagWidth + 2, 14);
    fillBox('#ffd257', tagX, tagY, tagWidth, 12);
    ctx.font = '8px "Press Start 2P",monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1d1208';
    ctx.fillText(option.label, tagX + 3, tagY + 2);
  });
}

function drawSquare(square: number, x: number, y: number): void {
  const kind = rules.kindAt(game, square),
    wild = rules.isWild(game, square),
    kindInfo = rules.KINDS[kind];
  const flashLeft = wildFlash.get(square);
  const flash = flashLeft !== undefined && Math.floor(flashLeft * 10) % 2 === 0;
  fillBox('#000', x + 1, y + 1, SQUARE - 2, SQUARE - 2);
  fillBox(wild ? '#3a1018' : '#2a2034', x + 2, y + 2, SQUARE - 4, SQUARE - 4);
  fillBox(flash ? '#ffffff' : kindInfo.color, x + 2, y + 2, SQUARE - 4, 5); // colour band
  if (wild) {
    // cracks over a wild square
    fillBox('#ff4a5a66', x + 6, y + 12, 1, 9);
    fillBox('#ff4a5a66', x + 7, y + 20, 6, 1);
    fillBox('#ff4a5a66', x + 30, y + 30, 1, 8);
    fillBox('#ff4a5a66', x + 31, y + 30, 6, 1);
  }
  drawFrame(iconsImg, iconFrames.get(kind), x + SQUARE / 2, y + 33, 0.5);
  if (wild) {
    // a square that has just gone wild cracks open
    const grow = flashLeft !== undefined && !reduceMotion ? 1 - clamp(flashLeft / 0.9, 0, 1) : 1;
    const iconScale = 0.5 * (0.3 + 0.7 * grow);
    const wildRect = iconFrames.get('wild');
    if (wildRect) drawFrame(iconsImg, wildRect, x + SQUARE / 2, y + 33 - (wildRect[3] * (0.5 - iconScale)) / 2, iconScale); // prettier-ignore
  }
  const landLeft = landFlash.get(square);
  if (landLeft !== undefined) {
    ctx.globalAlpha = clamp(landLeft / 0.5, 0, 1) * 0.6;
    fillBox('#fff3dc', x + 2, y + 2, SQUARE - 4, SQUARE - 4);
    ctx.globalAlpha = 1;
  }
  const label = wild ? t('WILD!') : kindInfo.short;
  ctx.font = '6px "Press Start 2P",monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = wild ? '#ff7a8a' : '#fff3dc';
  ctx.fillText(label, x + SQUARE / 2, y + SQUARE - 8);
  if (square === 0) {
    // home star
    fillBox('#ffd257', x + SQUARE - 8, y + 9, 3, 3);
  }
}

/** A soft oval shadow on the floor under someone standing (or sitting) at (centreX, bottom). */
function shadow(centreX: number, bottom: number, width: number): void {
  fillBox('#00000055', Math.round(centreX - width / 2), Math.round(bottom - 3), Math.round(width), 4);
  fillBox('#00000033', Math.round(centreX - width / 2) + 3, Math.round(bottom + 1), Math.round(width) - 6, 2);
} // prettier-ignore

/** Draws an atlas frame at `scale`, anchored at the middle of its bottom edge. */
function drawFrame(atlas: HTMLImageElement, rect: Rect | undefined, centreX: number, bottom: number, scale: number): void {
  if (!rect || !isLoaded(atlas)) return;
  const width = rect[2] * scale,
    height = rect[3] * scale;
  ctx.drawImage(atlas, rect[0], rect[1], rect[2], rect[3], Math.round(centreX - width / 2), Math.round(bottom - height), width, height);
} // prettier-ignore

/* The bar, inside the ring: Hiro behind his counter, Ariel and Arielle on the two front stools,
   and whoever brought tonight's trouble standing at the right. They all react: panic while
   trouble is at the counter, cheer when money comes in; Hiro points at the house rules when
   ORDER goes up, and fans his grill the rest of the time. */
function drawBar(): void {
  const left = BAR_LEFT,
    top = BAR_TOP,
    width = BAR_RIGHT - BAR_LEFT,
    height = BAR_BOTTOM - BAR_TOP;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width, height);
  ctx.clip();
  fillBox('#2a1810', left, top, width, height);
  if (isLoaded(barImg)) ctx.drawImage(barImg, left, top, width, height);
  // when the alley goes wild, the light goes a little red
  if (game.order < rules.ORDER_CALM && phase !== 'title') fillBox(game.order <= 2 ? '#ff20302e' : '#ff40401a', left, top, width, height);
  // ORDER just dropped: the lights flicker red
  if (orderHit > 0 && !reduceMotion && Math.floor(clock * 14) % 2 === 0) fillBox('#ff203040', left, top, width, height);
  // 0 or 1, flipping 2.5 times a second: the two frames of each animation
  const beat = reduceMotion ? 0 : Math.floor(clock * 2.5) % 2;
  let pose = beat ? 'fan1' : 'fan2';
  if (stress > 0) pose = beat ? 'panic' : 'panic2';
  else if (joy > 0) pose = 'cheer';
  else if (strict > 0) pose = 'rules';
  else if (phase === 'over' && game.over === 'year') pose = 'bow';
  else if (phase === 'title' || phase === 'roll') pose = Math.floor(clock * 0.5) % 4 === 0 ? 'idle2' : 'idle';
  drawFrame(hiroImg, hiroFrames.get(pose), left + HIRO_AT.x, top + HIRO_AT.y, SPRITE_SCALE);
  let mood = 'idle';
  if (stress > 0) mood = 'shock';
  else if (joy > 0) mood = beat ? 'toast' : 'laugh';
  shadow(left + HIM_AT.x, top + HIM_AT.y, 34);
  shadow(left + HER_AT.x, top + HER_AT.y, 34);
  drawFrame(guestsImg, guestFrames.get('him_' + mood), left + HIM_AT.x, top + HIM_AT.y, SPRITE_SCALE);
  drawFrame(guestsImg, guestFrames.get('her_' + (mood === 'laugh' ? 'giggle' : mood)), left + HER_AT.x, top + HER_AT.y, SPRITE_SCALE);
  if (visitor !== null) {
    const who = VISITORS[visitor];
    const sway = reduceMotion ? 0 : Math.round(Math.sin(clock * 3) * 1.5);
    who.forEach(function (name, index) {
      // lined up from the right edge, every other one swaying the other way
      const visitorX = left + width - 30 - (who.length - 1 - index) * 26 + (index % 2 ? -sway : sway);
      shadow(visitorX, top + height - 1, 30);
      drawFrame(castImg, castFrames.get(name), visitorX, top + height - 1, SPRITE_SCALE);
    });
  }
  // every DRAMA dealt with is a story the alley tells: each one adds to the month's sales
  if (game.stories > 0 && phase !== 'title') {
    const label = t('STORIES {n} +{pay}k/mo', { n: game.stories, pay: game.stories * rules.STORY_PAY });
    fillBox('#000000b0', left + 2, top + 2, label.length * 6 + 6, 11);
    drawText(label, left + 5, top + 4, '#ffd257', 6);
  }
  ctx.restore();
} // prettier-ignore

const DIE_INDEXES = [0, 1] as const;

/* The two dice, tumbling while they roll, then waiting over the bar until you choose. */
function drawDice(): void {
  const show = phase === 'rolling' || phase === 'choose' || (phase === 'moving' && usedDiceTime > 0);
  if (!show) return;
  const tumbling = phase === 'rolling';
  const centreX = (BAR_LEFT + BAR_RIGHT) / 2,
    centreY = BAR_TOP + 30;
  const thrown = tumbling ? 1 - clamp(rollTimeLeft / ROLL_TIME, 0, 1) : 1; // how far the throw has got
  DIE_INDEXES.forEach(function (dieIndex) {
    const face = tumbling ? 1 + Math.floor((clock * 17 + dieIndex * 3) % 6) : dice[dieIndex];
    const restX = centreX - 30 + dieIndex * 36;
    const x = tumbling && !reduceMotion ? lerp(rollFromX + dieIndex * 20, restX, thrown * (2 - thrown)) : restX;
    const jump = tumbling && !reduceMotion ? Math.abs(Math.sin(thrown * Math.PI * 3 + dieIndex)) * (1 - thrown) * 26 : 0;
    const used = usedDice ? usedDice[dieIndex] : true;
    ctx.save();
    if (!used) ctx.globalAlpha = 0.35;
    if (tumbling && !reduceMotion) {
      // spin the die about its own centre
      ctx.translate(x + 12, centreY - jump + 12);
      ctx.rotate((1 - thrown) * (dieIndex ? -7 : 9));
      ctx.translate(-x - 12, -(centreY - jump) - 12);
    }
    if (usedDice && used) {
      // the dice the move used glow
      fillBox('#ffd257', Math.round(x) - 4, Math.round(centreY) - 4, 32, 32);
    }
    drawDie(x, centreY - jump, face, dieIndex === 0 ? '#fff3dc' : '#ffd8e8');
    ctx.restore();
  });
} // prettier-ignore

/** Where each face's pips sit, in steps of 7 px from the die's centre. */
const DIE_PIPS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
}; // prettier-ignore

function drawDie(x: number, y: number, face: number, color: string): void {
  const left = Math.round(x),
    top = Math.round(y);
  fillBox('#000', left - 1, top - 1, 26, 26);
  fillBox(color, left, top, 24, 24);
  fillBox('#00000022', left, top + 20, 24, 4);
  const pip = function (stepX: number, stepY: number): void {
    fillBox(face === 1 ? '#e8384a' : '#1a1018', left + 12 + stepX * 7 - 2, top + 12 + stepY * 7 - 2, 5, 5);
  }; // prettier-ignore
  (DIE_PIPS[face] ?? []).forEach(function (pipAt) {
    pip(pipAt[0], pipAt[1]);
  });
}

/* You on the board: Hiro's head (from his idle frame), hopping from square to square with a
   squash as he lands. */
function drawPawn(): void {
  if (phase === 'title') return;
  let at = squareCentre(game.pos),
    lift = 0,
    scaleX = 1,
    scaleY = 1;
  const nextSquare = hopPath[0];
  if (phase === 'moving' && nextSquare !== undefined) {
    const fromCentre = squareCentre(pawnFrom),
      toCentre = squareCentre(nextSquare);
    at = { x: lerp(fromCentre.x, toCentre.x, hopProgress), y: lerp(fromCentre.y, toCentre.y, hopProgress) };
    lift = reduceMotion ? 0 : Math.sin(hopProgress * Math.PI) * 12;
    if (!reduceMotion) {
      // stretch tall in the air
      scaleY = 1 + Math.sin(hopProgress * Math.PI) * 0.15;
      scaleX = 2 - scaleY;
    }
  }
  if (squash > 0 && !reduceMotion) {
    scaleY = 1 - squash * 1.4;
    scaleX = 1 + squash * 1.4;
  }
  fillBox('#00000088', Math.round(at.x - 9 + lift / 6), Math.round(at.y + 10), Math.round(18 - lift / 3), 3);
  const idleRect = hiroFrames.get('idle');
  if (!idleRect || !isLoaded(hiroImg)) return;
  const headRows = PAWN_HEAD,
    width = idleRect[2] * PAWN_SCALE * scaleX,
    height = headRows * PAWN_SCALE * scaleY;
  // a gold ring so you can always find him
  fillBox('#000', Math.round(at.x - width / 2) - 2, Math.round(at.y + 11 - lift - height) - 2, Math.round(width) + 4, Math.round(height) + 4);
  fillBox('#ffd257', Math.round(at.x - width / 2) - 1, Math.round(at.y + 11 - lift - height) - 1, Math.round(width) + 2, Math.round(height) + 2);
  // drawn smaller than stored: filtered, not dropped pixels
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(hiroImg, idleRect[0], idleRect[1], idleRect[2], headRows, Math.round(at.x - width / 2), Math.round(at.y + 11 - lift - height), width, height);
  ctx.imageSmoothingEnabled = false;
} // prettier-ignore

/* ---------- input ---------- */

/** The square under world point (worldX, worldY), or -1. */
function squareAt(worldX: number, worldY: number): number {
  const column = Math.floor((worldX - BOARD_X) / SQUARE),
    row = Math.floor((worldY - BOARD_Y) / SQUARE);
  if (column < 0 || column > 6 || row < 0 || row > 6) return -1;
  for (let square = 0; square < rules.SQUARE_COUNT; square++) {
    const gridCell = rules.cell(square);
    if (gridCell.x === column && gridCell.y === row) return square;
  }
  return -1;
}
canvas.addEventListener('pointerdown', function (event) {
  const bounds = canvas.getBoundingClientRect(),
    worldX = ((event.clientX - bounds.left) / bounds.width) * WIDTH,
    worldY = ((event.clientY - bounds.top) / bounds.height) * HEIGHT;
  if (phase === 'choose') {
    const square = squareAt(worldX, worldY);
    const option = moveOptions.find(function (candidate) {
      return candidate.to === square;
    });
    if (option) move(option);
  } else if (phase === 'roll') {
    const square = squareAt(worldX, worldY);
    if (square === -1 && worldX > BAR_LEFT && worldX < BAR_RIGHT && worldY > BAR_TOP && worldY < BAR_BOTTOM) roll(); // tapping the bar rolls too
  } // prettier-ignore
});
const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', function (event) {
  const key = event.key;
  if ((key === 'Enter' || key === ' ') && event.target instanceof HTMLButtonElement) return;
  if (key === 'm' || key === 'M') {
    toggleMute();
    return;
  }
  const digit = Number(key);
  if (phase === 'roll' && (key === ' ' || key === 'Enter' || key === 'r' || key === 'R')) {
    event.preventDefault();
    roll();
  } else if (phase === 'choose' && digit >= 1 && digit <= moveOptions.length) {
    const option = moveOptions[digit - 1];
    if (option) move(option);
  } else if ((phase === 'card' || phase === 'close') && cardButtons.length > 0) {
    let chosen: CardButton | undefined;
    if (digit >= 1 && digit <= cardButtons.length) chosen = cardButtons[digit - 1];
    else if ((key === ' ' || key === 'Enter') && cardButtons.length === 1) chosen = cardButtons[0];
    if (chosen && chosen.disabled !== true) {
      event.preventDefault();
      sfx.tap();
      chosen.onPick();
    }
  } else if (
    (key === 'Enter' || key === ' ') &&
    (phase === 'title' || (phase === 'over' && overDelay <= 0))
  ) {
    event.preventDefault();
    startGame();
  }
});

/* ---------- menus ---------- */

onLevelPick(rules.LEVELS, function (chosenLevel) {
  level = chosenLevel;
  startGame();
});
byId('levels').addEventListener('click', function () {
  phase = 'title';
  elOver.hidden = true;
  elPad.hidden = true;
  elCoach.hidden = true;
  hideCard();
  elTitle.hidden = false;
});
byId('again').addEventListener('click', startGame);

/* ---------- sound effects ---------- */

const sfx = {
  tap(): void {
    beep(660, 0.04, 'square', 0.03);
  },
  roll(): void {
    beep(300, 0.05, 'square', 0.04, 200);
  },
  rattle(): void {
    beep(500 + Math.random() * 400, 0.02, 'square', 0.02);
  },
  land(): void {
    beep(220, 0.08, 'triangle', 0.06);
    beep(330, 0.08, 'triangle', 0.06, 0, 0.07);
  },
  step(): void {
    beep(440, 0.04, 'triangle', 0.04, 60);
  },
  thud(): void {
    beep(110, 0.08, 'square', 0.06, -40);
  },
  clink(): void {
    beep(1568, 0.03, 'square', 0.03);
  },
  coin(): void {
    beep(988, 0.06, 'square', 0.04);
    beep(1319, 0.12, 'square', 0.04, 0, 0.06);
  },
  calm(): void {
    beep(523, 0.1, 'sine', 0.05);
    beep(659, 0.16, 'sine', 0.05, 0, 0.1);
  },
  nope(): void {
    beep(180, 0.14, 'square', 0.05, -40);
  },
  trouble(): void {
    beep(160, 0.12, 'sawtooth', 0.06, 40);
    beep(120, 0.2, 'sawtooth', 0.06, -30, 0.12);
  },
  crack(): void {
    beep(90, 0.18, 'sawtooth', 0.06, -30);
  },
  buy(): void {
    [659, 784, 1047].forEach(function (frequency, index) {
      beep(frequency, 0.08, 'triangle', 0.05, 0, index * 0.07);
    });
  },
  win1(): void {
    beep(784, 0.08, 'square', 0.04);
    beep(1047, 0.14, 'square', 0.04, 0, 0.08);
  },
  close(): void {
    beep(392, 0.12, 'triangle', 0.05);
    beep(523, 0.18, 'triangle', 0.05, 0, 0.12);
  },
  win(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (frequency, index) {
      beep(frequency, 0.14, 'square', 0.05, 0, index * 0.09);
    });
  },
  over(): void {
    [784, 659, 587, 440, 392].forEach(function (frequency, index) {
      beep(frequency, 0.28, 'triangle', 0.07, 0, index * 0.2);
    });
  },
};

/* ---------- start ---------- */

startLoop(update, draw);
