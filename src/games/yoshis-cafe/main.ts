// yoshis-cafe: game code. Built into one inline script by tools/build-games.mjs.
//
// Yoshi's tiny coffee bar. Customers come in one at a time, each with a secret order (rules.ts).
// You pick a drink, a size, hot or iced and the sugar, Yoshi brews it, they sip and say how close
// it was. Get it before your cups run out or they walk. Regulars come back for "the usual", shy
// customers only nod or shake their heads, and the last customer of the day is Yoshi himself.
// The file runs top to bottom as: config, state, the day, input, per-frame animation, drawing,
// menus.
//
// All the art is drawn in code for now; the art prompts for the real sheets are in the project
// files.
import { beep, initAudio, unlockAudio, muteButton } from '../engine/audio';
import { pixelPainter, textPainter, clamp, lerp, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import type { Level as ArcadeLevel } from '../engine/arcade';
import {
  DRINKS,
  SIZES,
  TEMPS,
  SLOTS,
  MANNERS,
  allRight,
  describe,
  makeDay,
  sameCup,
  stillPossible,
  taste,
  type Customer,
  type Cup,
  type DaySpec,
  type Look,
  type Manner,
  type Mark,
  type Slot,
  type Verdict,
} from './rules';
import { INTRO, introPicture } from './intro';
import { t as tr } from './i18n';

/* ---------- config ---------- */

const W = 160,
  H = 240,
  SCALE = 4,
  MAX_SCORE = 200000;

interface Level extends ArcadeLevel, DaySpec {
  cups: number;
  /** Rule out the options the sips so far can't be, on the buttons. */
  crossOut: boolean;
  notes: boolean;
}

const LEVELS: readonly [Level, Level, Level] = [
  {
    n: tr('NEW HIRE'),
    m: 1,
    cups: 6,
    customers: 8,
    tells: 2,
    shy: false,
    regulars: 1,
    crossOut: true,
    notes: true,
  },
  {
    n: tr('BARISTA'),
    m: 1.5,
    cups: 5,
    customers: 8,
    tells: 1,
    shy: true,
    regulars: 2,
    crossOut: false,
    notes: true,
  },
  {
    n: tr('YOSHI'),
    m: 2,
    cups: 4,
    customers: 8,
    tells: 1,
    shy: true,
    regulars: 2,
    crossOut: false,
    notes: false,
  },
];

const HEARTS = 3;
/** Served within this many cups keeps the combo going. */
const PAR = 3;
const PER_CUP_LEFT = 100,
  SERVED = 100,
  FIRST_CUP = 300,
  YOSHI_BONUS = 1000,
  PER_HEART = 250;

// the scene, in world pixels
const COUNTER_Y = 64,
  FACE_Y = 32,
  GUEST_X = 4,
  YOSHI_X = 128,
  LOG_Y = 76,
  ROW_H = 9;

type Phase =
  'title' | 'intro' | 'walk' | 'order' | 'brew' | 'sip' | 'happy' | 'storm' | 'leave' | 'over';
type Mood = 'calm' | 'joy' | 'meh' | 'cross' | 'sip';

interface Sip {
  cup: Cup;
  verdict: Verdict;
}

interface Popup {
  text: string;
  x: number;
  y: number;
  life: number;
  color: string;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  heart: boolean;
}

interface Served {
  customer: Customer;
  /** True once their order is known: served, or told you as they walked out. */
  known: boolean;
  served: boolean;
  cups: number;
}

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Yoshi's Cafe: missing ${what}`);
  return value;
}
function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}
function buttonById(id: string): HTMLButtonElement {
  const element = byId(id);
  if (!(element instanceof HTMLButtonElement))
    throw new Error(`Yoshi's Cafe: #${id} is not a <button>`);
  return element;
}

const canvasElement = byId('game');
if (!(canvasElement instanceof HTMLCanvasElement))
  throw new Error("Yoshi's Cafe: #game is not a canvas");
const canvas = canvasElement;
const ctx = need(canvas.getContext('2d'), '2d context');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world at 4x
const scoreLabel = byId('score'),
  dayLabel = byId('day'),
  comboLabel = byId('combo'),
  heartsLabel = byId('hearts'),
  sayBox = byId('say'),
  bar = byId('bar'),
  brewButton = buttonById('brew'),
  cupsLeftLabel = byId('cupsleft'),
  notesButton = buttonById('notesbtn'),
  notesOverlay = byId('notes'),
  titleOverlay = byId('title'),
  overOverlay = byId('over'),
  logLabel = byId('log'),
  cutOverlay = byId('cut');
const optionButtons = [...document.querySelectorAll<HTMLButtonElement>('.opt')];
const reduceMotion = prefersReducedMotion();
const paint = pixelPainter(ctx);
const drawText = textPainter(ctx);
const bestStore = bestScore('yoshis-cafe.best');

/* ---------- portraits ---------- */

const OUTLINE = '#1a1018';

/** Head and shoulders, 14 x 16, drawn once into a little canvas of its own. */
function portrait(look: Look, mood: Mood, apron: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 14;
  c.height = 16;
  const g = need(c.getContext('2d'), 'portrait context');
  const px = (colour: string, x: number, y: number, w = 1, h = 1): void => {
    g.fillStyle = colour;
    g.fillRect(x, y, w, h);
  };
  const left = 2,
    right = 11;
  // shoulders
  px(OUTLINE, 0, 11, 14, 5);
  px(look.top, 1, 12, 12, 4);
  if (apron) {
    px('#2a2a30', 4, 12, 6, 4);
    px('#e0a050', 6, 13, 2, 1);
  }
  px(look.skin, 6, 10, 2, 2);
  // head
  px(OUTLINE, left, 1, right - left + 1, 10);
  px(OUTLINE, left + 1, 0, right - left - 1, 1);
  px(look.skin, left + 1, 1, right - left - 1, 9);
  px(look.skin, left, 3, right - left + 1, 5);
  px(OUTLINE, left - 1, 4, 1, 3);
  px(OUTLINE, right + 1, 4, 1, 3);
  px(look.skin, left - 1, 5, 1, 1);
  px(look.skin, right + 1, 5, 1, 1);
  // hair
  const h = look.hair;
  switch (look.style) {
    case 0: // short
      px(h, left, 0, right - left + 1, 3);
      px(h, left, 3, 1, 2);
      px(h, right, 3, 1, 2);
      break;
    case 1: // long
      px(h, left, 0, right - left + 1, 3);
      px(h, left - 1, 2, 2, 9);
      px(h, right, 2, 2, 9);
      break;
    case 2: // bun
      px(h, left, 0, right - left + 1, 3);
      px(OUTLINE, 5, -1, 4, 1);
      px(h, 5, 0, 4, 1);
      g.clearRect(0, 0, 14, 0);
      px(h, 5, 0, 4, 2);
      break;
    case 3: // cap (Yoshi's flat cap, or a baseball cap)
      px(OUTLINE, left - 1, 0, right - left + 3, 3);
      px(h === '#1d1612' ? '#4a3a2a' : h, left, 0, right - left + 1, 2);
      px(h === '#1d1612' ? '#4a3a2a' : h, left - 1, 2, right - left + 3, 1);
      break;
    case 4: // bald, a shine
      px('#ffffff88', left + 2, 1, 3, 1);
      break;
    default: // pigtails
      px(h, left, 0, right - left + 1, 3);
      px(h, left - 2, 3, 2, 3);
      px(h, right + 1, 3, 2, 3);
  }
  // brows and eyes
  const cross = mood === 'cross';
  px(OUTLINE, 4, cross ? 4 : 4, 2, 1);
  px(OUTLINE, 8, 4, 2, 1);
  if (cross) {
    px(OUTLINE, 5, 5, 1, 1);
    px(OUTLINE, 8, 5, 1, 1);
  }
  if (mood === 'joy' || mood === 'sip') {
    px(OUTLINE, 4, 6, 2, 1);
    px(OUTLINE, 8, 6, 2, 1);
  } else {
    px(OUTLINE, 4, 6, 2, 2);
    px(OUTLINE, 8, 6, 2, 2);
    px('#ffffff', 4, 6, 1, 1);
    px('#ffffff', 8, 6, 1, 1);
  }
  if (look.glasses) {
    px('#e8e8f0', 3, 5, 1, 3);
    px('#e8e8f0', 6, 5, 2, 1);
    px('#e8e8f0', 10, 5, 1, 3);
    px('#e8e8f0', 3, 8, 3, 1);
    px('#e8e8f0', 8, 8, 3, 1);
  }
  px('#e88a8a', left + 1, 8, 1, 1);
  px('#e88a8a', right - 1, 8, 1, 1);
  if (mood === 'joy') {
    px(OUTLINE, 5, 8, 4, 1);
    px('#b03a3a', 6, 9, 2, 1);
  } else if (mood === 'cross') {
    px(OUTLINE, 6, 9, 2, 1);
    px(OUTLINE, 5, 10, 1, 1);
    px(OUTLINE, 8, 10, 1, 1);
  } else if (mood === 'meh') px(OUTLINE, 5, 9, 4, 1);
  else if (mood === 'calm') px(OUTLINE, 6, 9, 2, 1);
  return c;
}

const faceCache = new Map<string, HTMLCanvasElement>();
function face(look: Look, mood: Mood, apron = false): HTMLCanvasElement {
  const key = `${JSON.stringify(look)}|${mood}|${String(apron)}`;
  let c = faceCache.get(key);
  if (!c) {
    c = portrait(look, mood, apron);
    faceCache.set(key, c);
  }
  return c;
}

/* ---------- state ---------- */

let level: Level = LEVELS[0];
let phase: Phase = 'title';
let phaseTime = 0;
let day: Customer[] = [];
let at = 0; // which customer is at the counter
let guest: Customer | null = null;
let manner: Manner = MANNERS.open;
let sips: Sip[] = [];
let choice: Partial<Cup> = {};
let mood: Mood = 'calm';
let hearts = HEARTS;
let score = 0; // before the level multiplier
let streak = 0;
let bestStreak = 0;
let servedCount = 0;
let firstCups = 0;
let yoshiServed = false;
let book: Served[] = [];
let bestSoFar = bestStore.read();
let notesOpen = false;
let overTimer = 0;
let walkX = -40;
let cupX = -1; // the cup sliding along the counter, or -1
let steam = 0;
let shake = 0;
let flash = 0;
let popups: Popup[] = [];
let sparks: Spark[] = [];
let clock = 0;
let page = -1; // which page of the opening cutscene is showing, or -1 when it isn't
let cutAge = 0; // seconds this page has been up
let cutLeaving = -1; // counts down to the page turn after a tap
const pictures: string[] = []; // the cutscene pictures, painted the first time each is shown
let introSeen = false; // the cutscene plays once, before the first day

const CUT_WORDS = 8, // seconds a cutscene page's words stay up before they fade
  CUT_BEAT = 1.1; // and how long the bare picture holds after a tap, before the page turns

/* ---------- the day ---------- */

function multiplier(): number {
  return 1 + 0.5 * Math.min(4, Math.max(0, streak - 1));
}

/** The cutscene before the first day: Kyoto, Yoshi, coffee every morning. */
function startIntro(): void {
  initAudio();
  unlockAudio();
  titleOverlay.hidden = true;
  setPhase('intro');
  showCutscene(0);
}

/** A page of the opening cutscene. A tap turns it; the last one opens the cafe. */
function showCutscene(index: number): void {
  const shown = INTRO[index];
  if (shown === undefined) {
    startGame();
    return;
  }
  page = index;
  byId('cut-place').textContent = shown.step;
  byId('cut-name').textContent = shown.name;
  byId('cut-story').textContent = shown.story;
  byId('cut-dots').replaceChildren(
    ...INTRO.map((_, i) => {
      const dot = document.createElement('span');
      dot.textContent = i === index ? '\u25a0 ' : '\u25a1 ';
      if (i === index) dot.className = 'on';
      return dot;
    }),
  );
  const art = byId('cut-art');
  const picture = (pictures[index] ??= introPicture(index));
  art.style.backgroundImage = `url(${picture})`;
  art.style.setProperty('--from', `${String(shown.pan[0])}%`);
  art.style.setProperty('--to', `${String(shown.pan[1])}%`);
  cutOverlay.hidden = true;
  cutOverlay.classList.remove('clear');
  cutOverlay.getBoundingClientRect();
  cutOverlay.hidden = false;
  cutAge = 0;
  cutLeaving = -1;
  sfx.door();
}

/** A tap on the cutscene: the words fade first, so the whole picture shows, then the page turns. */
function turnPage(): void {
  if (phase !== 'intro' || cutLeaving >= 0) return;
  if (cutOverlay.classList.contains('clear')) showCutscene(page + 1);
  else {
    sfx.pick(2);
    cutOverlay.classList.add('clear');
    cutLeaving = CUT_BEAT;
  }
}

function startGame(): void {
  initAudio();
  unlockAudio();
  introSeen = true;
  page = -1;
  cutOverlay.hidden = true;
  day = makeDay(level, Math.random);
  at = -1;
  hearts = HEARTS;
  score = 0;
  streak = 0;
  bestStreak = 0;
  servedCount = 0;
  firstCups = 0;
  yoshiServed = false;
  book = [];
  popups = [];
  sparks = [];
  titleOverlay.hidden = true;
  overOverlay.hidden = true;
  notesButton.hidden = !level.notes;
  sfx.start();
  nextCustomer();
}

function setPhase(next: Phase): void {
  phase = next;
  phaseTime = 0;
  const ordering = next === 'order';
  bar.hidden = next === 'title' || next === 'over' || next === 'intro';
  for (const b of optionButtons) b.disabled = !ordering;
  refreshButtons();
}

function nextCustomer(): void {
  at++;
  let c = day[at];
  if (c === undefined || hearts <= 0) {
    finish();
    return;
  }
  if (c.kind === 'regular') {
    // someone from earlier in the day comes back for the same thing
    const earlier = book.filter((b) => b.served && b.customer.kind !== 'regular');
    const back = earlier[Math.floor(Math.random() * earlier.length)];
    if (back) {
      c = {
        ...back.customer,
        kind: 'regular',
        hello: tr('Hi again! THE USUAL, please.'),
        tells: [],
      };
      day[at] = c;
    } else c = { ...c, kind: 'normal' };
  }
  guest = c;
  manner = c.kind === 'shy' ? MANNERS.shy : c.kind === 'yoshi' ? MANNERS.yoshi : MANNERS.open;
  sips = [];
  choice = {};
  mood = 'calm';
  walkX = -32;
  cupX = -1;
  book.push({ customer: c, known: false, served: false, cups: 0 });
  sayBox.hidden = true;
  setPhase('walk');
  sfx.door();
  updateHud();
}

function cupsFor(c: Customer): number {
  return c.kind === 'yoshi' ? Math.min(6, level.cups + 1) : level.cups;
}

function hello(c: Customer): string {
  let text = `<b>${c.name}</b>`;
  if (c.kind === 'shy') text += ` <i>${tr('(shy: only nods or shakes)')}</i>`;
  if (c.kind === 'regular') text += ` <i>${tr('(regular)')}</i>`;
  if (c.kind === 'yoshi')
    text += tr(
      ' <i>steps round the counter.</i><br />"Now. Make MY coffee." <i>He never says "right kind".</i>',
    );
  // a chatty customer's clues are their hello (it keeps the bubble short on a phone)
  else if (c.tells.length < 3)
    text += `<br />${tr('"{said}"', { said: c.hello.replace(/"/gu, '') })}`;
  for (const tell of c.tells) text += `<span class="tell">${tell}</span>`;
  return text;
}

function setSay(html: string): void {
  sayBox.innerHTML = html;
  sayBox.hidden = false;
}

function pickOption(slot: Slot, i: number): void {
  if (phase !== 'order') return;
  if (choice[slot] === i) return;
  choice = { ...choice, [slot]: i };
  sfx.pick(i);
  refreshButtons();
}

function chosen(): Cup | null {
  const { drink, size, temp, sugar } = choice;
  if (drink === undefined || size === undefined || temp === undefined || sugar === undefined)
    return null;
  return { drink, size, temp, sugar };
}

function refreshButtons(): void {
  const possible = level.crossOut && guest !== null ? stillPossible(sips, manner) : null;
  for (const b of optionButtons) {
    const slot = b.dataset['slot'] as Slot;
    const i = Number(b.dataset['i']);
    b.setAttribute('aria-pressed', String(choice[slot] === i));
    const out = possible !== null && possible[slot][i] === false;
    b.classList.toggle('out', out);
  }
  const cup = chosen();
  const repeat = cup !== null && sips.some((s) => sameCup(s.cup, cup));
  brewButton.disabled = phase !== 'order' || cup === null || repeat;
  brewButton.textContent = repeat && phase === 'order' ? tr('TRIED') : tr('BREW!');
  if (guest) {
    const left = cupsFor(guest) - sips.length;
    cupsLeftLabel.textContent =
      left === 1 ? tr('1 CUP LEFT') : tr('{n} CUPS LEFT', { n: String(left) });
  }
}

function brew(): void {
  const cup = chosen();
  if (phase !== 'order' || cup === null || guest === null) return;
  if (sips.some((s) => sameCup(s.cup, cup))) {
    sfx.no();
    return;
  }
  setPhase('brew');
  steam = 1;
  sfx.brew();
}

function sipIt(): void {
  const cup = chosen();
  if (cup === null || guest === null) return;
  const verdict = taste(cup, guest.want, manner);
  sips.push({ cup, verdict });
  const entry = book[book.length - 1];
  if (entry) entry.cups = sips.length;
  const right = SLOTS.filter((s) => verdict[s] === 'yes').length;
  if (allRight(verdict)) {
    served(entry);
    return;
  }
  mood = right >= 3 ? 'meh' : right >= 1 ? 'meh' : 'cross';
  if (right <= 1) mood = 'cross';
  const out = sips.length >= cupsFor(guest);
  if (out) {
    walkOut(entry);
    return;
  }
  setSay(`<b>${guest.name}</b> ${reaction(verdict)}`);
  logLabel.textContent = tr('Cup {n}: {said}', { n: String(sips.length), said: plain(verdict) });
  sfx.verdict(right);
  setPhase('order');
}

function served(entry: Served | undefined): void {
  if (guest === null) return;
  mood = 'joy';
  const n = sips.length;
  if (n <= PAR) streak++;
  else streak = 0;
  bestStreak = Math.max(bestStreak, streak);
  servedCount++;
  let pts = SERVED + PER_CUP_LEFT * (cupsFor(guest) - n);
  let shout = tr('PERFECT!');
  if (n === 1) {
    pts += FIRST_CUP;
    firstCups++;
    shout = guest.kind === 'regular' ? tr('THE USUAL!') : tr('MIND READER!');
  }
  if (guest.kind === 'yoshi') {
    pts += YOSHI_BONUS;
    yoshiServed = true;
    shout = tr('YOSHI NODS.');
  }
  const mult = multiplier();
  pts = Math.round(pts * mult);
  score += pts;
  if (entry) {
    entry.known = true;
    entry.served = true;
  }
  pop(`+${String(pts)}`, GUEST_X + 14, FACE_Y + 6, '#ffd257');
  pop(shout, 80, COUNTER_Y - 14, '#8fd14f');
  if (mult > 1) pop(tr('COMBO x{n}', { n: String(mult) }), 80, COUNTER_Y - 6, '#ff9a4a');
  hearts_(GUEST_X + 14, FACE_Y + 8);
  flash = 0.25;
  const line =
    guest.kind === 'yoshi'
      ? tr('<b>YOSHI</b> sips. Closes his eyes. Sips again.<br />"...Hm. You can stay."')
      : tr('<b>{name}</b> "That\'s IT! How did you know?"', { name: guest.name });
  setSay(line);
  logLabel.textContent =
    n === 1
      ? tr('Served in 1 cup. Plus {pts}.', { pts: String(pts) })
      : tr('Served in {n} cups. Plus {pts}.', { n: String(n), pts: String(pts) });
  sfx.served();
  setPhase('happy');
  updateHud();
}

function walkOut(entry: Served | undefined): void {
  if (guest === null) return;
  mood = 'cross';
  streak = 0;
  if (guest.kind !== 'yoshi') hearts--;
  if (entry) entry.known = true;
  shake = 0.4;
  const want = `<span class="bad">${describe(guest.want)}</span>`;
  setSay(
    guest.kind === 'yoshi'
      ? tr('<b>YOSHI</b> sighs and makes it himself:<br />{want}', { want })
      : tr('<b>{name}</b> gives up. "I wanted<br />{want}!"', { name: guest.name, want }),
  );
  logLabel.textContent = tr('Out of cups. They wanted {want}.', { want: describe(guest.want) });
  sfx.walkout();
  setPhase('storm');
  updateHud();
}

/** What they say about a cup that isn't quite right. */
function reaction(v: Verdict): string {
  const bits: string[] = [];
  if (manner.kin || manner.arrows) {
    if (v.drink === 'yes') bits.push(`<span class="ok">${tr('Right drink!')}</span>`);
    else if (v.drink === 'kin')
      bits.push(`<span class="kin">${tr('Right KIND, wrong drink.')}</span>`);
    else bits.push(`<span class="bad">${tr('Wrong drink.')}</span>`);
    if (v.size === 'up') bits.push(`<span class="bad">${tr('BIGGER.')}</span>`);
    if (v.size === 'down') bits.push(`<span class="bad">${tr('SMALLER.')}</span>`);
    if (v.size === 'yes') bits.push(`<span class="ok">${tr('Size ok.')}</span>`);
    bits.push(
      v.temp === 'yes'
        ? `<span class="ok">${tr('Temp ok.')}</span>`
        : `<span class="bad">${tr('Not {temp}!', { temp: tr(TEMPS[chosen()?.temp ?? 0] ?? '') })}</span>`,
    );
    if (v.sugar === 'up') bits.push(`<span class="bad">${tr('SWEETER.')}</span>`);
    if (v.sugar === 'down') bits.push(`<span class="bad">${tr('LESS SUGAR.')}</span>`);
    if (v.sugar === 'yes') bits.push(`<span class="ok">${tr('Sugar ok.')}</span>`);
    return tr('"{said}"', { said: bits.join(' ') });
  }
  const word = (m: Mark, what: string): string =>
    m === 'yes'
      ? `<span class="ok">${tr('nods at the {what}', { what: tr(what) })}</span>`
      : `<span class="bad">${tr('shakes at the {what}', { what: tr(what) })}</span>`;
  return `<i>${tr('{said}.', {
    said: [
      word(v.drink, 'drink'),
      word(v.size, 'size'),
      word(v.temp, 'temp'),
      word(v.sugar, 'sugar'),
    ].join(tr(', ')),
  })}</i>`;
}

function plain(v: Verdict): string {
  const say: Record<Mark, string> = {
    yes: tr('right'),
    kin: tr('right kind'),
    no: tr('wrong'),
    up: tr('more'),
    down: tr('less'),
  };
  return SLOTS.map((s) => `${tr(s)} ${say[v[s]]}`).join(tr(', '));
}

function finish(): void {
  setPhase('over');
  overTimer = 1.2;
  sayBox.hidden = true;
  const left = Math.max(0, hearts);
  const base = score + left * PER_HEART;
  const final = Math.min(MAX_SCORE, Math.round(base * level.m));
  reportScore(final);
  if (final > bestSoFar) {
    bestSoFar = final;
    bestStore.save(bestSoFar);
  }
  const closedEarly = hearts <= 0;
  byId('verdict').textContent = closedEarly ? tr('CLOSED EARLY') : tr('CLOSING TIME');
  byId('final').textContent = String(final);
  byId('rank').textContent = rankName(closedEarly);
  byId('story').innerHTML = story(closedEarly);
  byId('stats').innerHTML = tr(
    'SERVED {served}/{all} &middot; FIRST CUP {first} &middot; BEST COMBO {combo} &middot; BEST {best}',
    {
      served: String(servedCount),
      all: String(book.length),
      first: String(firstCups),
      combo: String(bestStreak),
      best: String(bestSoFar),
    },
  );
  byId('mode').textContent = levelLabel(level, base);
  overOverlay.hidden = false;
  score = base;
  updateHud();
  sfx.over(!closedEarly);
}

function rankName(closedEarly: boolean): string {
  if (closedEarly) return tr('YOSHI FLIPS THE SIGN TO CLOSED');
  if (yoshiServed && firstCups >= 4) return tr('COFFEE MIND READER');
  if (yoshiServed) return tr("YOSHI'S APPRENTICE");
  if (servedCount >= 7) return tr('A SOLID BARISTA');
  if (servedCount >= 4) return tr('STILL LEARNING THE MACHINE');
  return tr('MAYBE TRY TEA?');
}

function story(closedEarly: boolean): string {
  if (closedEarly)
    return tr(
      'Three customers walked out in a huff. Yoshi quietly flipped the sign to CLOSED and made himself a cup of the one with the orange in it.',
    );
  if (yoshiServed)
    return tr(
      "Last of all, Yoshi tasted the cup you made him, the way he likes it. He didn't say much. He wrote your name on the staff board.",
    );
  return tr(
    "Yoshi tasted your last cup, shook his head, and made it himself. He says you'll get there. He says that to everyone.",
  );
}

function updateHud(): void {
  scoreLabel.textContent = String(Math.round(score)).padStart(6, '0');
  const total = day.length;
  dayLabel.textContent =
    phase === 'title' ? '' : `${String(Math.min(at + 1, total))}/${String(total)}`;
  comboLabel.textContent = streak >= 2 ? `x${String(multiplier())}` : '';
  heartsLabel.textContent = tr('{n} of {all} lives', { n: String(hearts), all: String(HEARTS) });
}

function openNotes(): void {
  if (!level.notes || phase === 'title' || phase === 'over') return;
  notesOpen = true;
  const list = byId('noteslist');
  list.innerHTML = '';
  for (const entry of book) {
    if (entry.customer.kind === 'yoshi') continue;
    const li = document.createElement('li');
    const name = `<span class="y">${entry.customer.name}</span>`;
    li.innerHTML = entry.known
      ? `${name}: ${describe(entry.customer.want)}${entry.served ? ` <span class="g">${entry.cups === 1 ? tr('(1 cup)') : tr('({n} cups)', { n: String(entry.cups) })}</span>` : ` <span class="r">${tr('(walked out)')}</span>`}`
      : `${name}: <span class="dim">${tr('still ordering...')}</span>`;
    list.appendChild(li);
  }
  notesOverlay.hidden = false;
  buttonById('notesclose').focus();
}

function closeNotes(): void {
  notesOpen = false;
  notesOverlay.hidden = true;
}

/* ---------- input ---------- */

for (const b of optionButtons) {
  b.addEventListener('click', () => {
    pickOption(b.dataset['slot'] as Slot, Number(b.dataset['i']));
  });
}
brewButton.addEventListener('click', brew);

function skip(): void {
  if ((phase === 'happy' || phase === 'storm') && phaseTime > 0.5) {
    setPhase('leave');
  } else if (phase === 'walk' && phaseTime > 0.2) {
    walkX = GUEST_X;
  }
}
canvas.addEventListener('pointerdown', skip);
sayBox.addEventListener('pointerdown', skip);

/* ---------- per-frame ---------- */

function pop(text: string, x: number, y: number, color: string): void {
  popups.push({ text, x, y, life: 1.4, color });
}

function hearts_(x: number, y: number): void {
  if (reduceMotion) return;
  for (let i = 0; i < 10; i++) {
    sparks.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 50,
      vy: -20 - Math.random() * 40,
      life: 1 + Math.random() * 0.5,
      color: ['#ff7a8a', '#ffd257', '#fff3dc'][i % 3] ?? '#fff',
      heart: i % 2 === 0,
    });
  }
}

function update(dt: number): void {
  clock += dt;
  phaseTime += dt;
  if (overTimer > 0) overTimer -= dt;
  shake = Math.max(0, shake - dt);
  flash = Math.max(0, flash - dt);
  steam = Math.max(0, steam - dt * 0.6);
  for (const p of popups) {
    p.life -= dt;
    p.y -= dt * 8;
  }
  popups = popups.filter((p) => p.life > 0);
  for (const s of sparks) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 60 * dt;
  }
  sparks = sparks.filter((s) => s.life > 0);

  switch (phase) {
    case 'intro':
      cutAge += dt;
      if (cutAge > CUT_WORDS) cutOverlay.classList.add('clear');
      if (cutLeaving >= 0) {
        cutLeaving -= dt;
        if (cutLeaving < 0) showCutscene(page + 1);
      }
      break;
    case 'walk':
      walkX = reduceMotion ? GUEST_X : Math.min(GUEST_X, walkX + dt * 70);
      if (walkX >= GUEST_X && guest) {
        setSay(hello(guest));
        logLabel.textContent = sayBox.textContent;
        setPhase('order');
      }
      break;
    case 'brew': {
      // Yoshi pulls the shot, then slides the cup down the counter
      const brewTime = reduceMotion ? 0.3 : 0.9;
      if (phaseTime > brewTime) {
        cupX = lerp(YOSHI_X - 8, GUEST_X + 30, clamp((phaseTime - brewTime) / 0.35, 0, 1));
      }
      if (phaseTime > brewTime + 0.4) {
        setPhase('sip');
        mood = 'sip';
        sfx.sip();
      }
      break;
    }
    case 'sip':
      if (phaseTime > (reduceMotion ? 0.3 : 0.7)) {
        cupX = -1;
        sipIt();
      }
      break;
    case 'happy':
      if (phaseTime > 2.4) setPhase('leave');
      break;
    case 'storm':
      if (phaseTime > 3.4) setPhase('leave');
      break;
    case 'leave':
      walkX -= dt * 90;
      if (reduceMotion || walkX < -32) nextCustomer();
      break;
    case 'order':
    case 'title':
    case 'over':
      break;
  }
}

/* ---------- drawing ---------- */

function draw(): void {
  ctx.save();
  if (shake > 0 && !reduceMotion) ctx.translate(Math.round((Math.random() - 0.5) * 3), 0);
  drawRoom();
  drawPeople();
  drawCounter();
  drawLog();
  drawHearts();
  for (const s of sparks) {
    if (s.heart) {
      paint(s.color, Math.round(s.x) - 1, Math.round(s.y), 1, 1);
      paint(s.color, Math.round(s.x) + 1, Math.round(s.y), 1, 1);
      paint(s.color, Math.round(s.x) - 1, Math.round(s.y) + 1, 3, 1);
      paint(s.color, Math.round(s.x), Math.round(s.y) + 2, 1, 1);
    } else paint(s.color, Math.round(s.x), Math.round(s.y), 1, 1);
  }
  for (const p of popups) {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    drawText(p.text, p.x, p.y, p.color, 6, 'center');
  }
  ctx.globalAlpha = 1;
  if (flash > 0) {
    ctx.globalAlpha = flash * 1.6;
    paint('#fff3dc', 0, 0, W, COUNTER_Y + 10);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawRoom(): void {
  // walls: dark wood panels, a warm lamp glow
  paint('#2a1a12', 0, 0, W, H);
  paint('#3b2618', 0, 0, W, COUNTER_Y);
  for (let x = 0; x < W; x += 16) paint('#33200f', x, 0, 1, COUNTER_Y);
  // a shelf of beans and cups behind Yoshi
  paint('#5a3a24', 96, 22, 64, 2);
  for (let i = 0; i < 6; i++) {
    const x = 100 + i * 10;
    paint(i % 2 === 0 ? '#c8a070' : '#f3e3c3', x, 15, 6, 7);
    paint(OUTLINE, x, 14, 6, 1);
  }
  // the espresso machine
  paint('#1a1018', 136, 40, 24, 24);
  paint('#b8b8c4', 137, 41, 22, 22);
  paint('#8a8a96', 137, 52, 22, 2);
  paint('#d8343c', 140, 44, 3, 3);
  paint('#2a2a30', 146, 54, 6, 4);
  if (steam > 0 && !reduceMotion) {
    for (let i = 0; i < 4; i++) {
      const y = 38 - ((clock * 18 + i * 5) % 18);
      ctx.globalAlpha = steam * 0.7;
      paint('#fff3dc', 146 + Math.round(Math.sin(clock * 6 + i) * 2), y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // a lamp
  paint('#e0a050', 76, 0, 1, 10);
  paint('#ffd257', 72, 10, 9, 4);
  ctx.globalAlpha = 0.08;
  paint('#ffd257', 52, 14, 50, 50);
  ctx.globalAlpha = 1;
}

function drawPeople(): void {
  // Yoshi behind the counter, unless he is the customer today
  const yoshiIsGuest = guest?.kind === 'yoshi';
  if (!yoshiIsGuest || phase === 'walk') {
    const busy = phase === 'brew';
    const yoshiFace = face(day[day.length - 1]?.look ?? fallbackLook, busy ? 'calm' : 'calm', true);
    const x = busy && !reduceMotion ? YOSHI_X + 4 : YOSHI_X;
    if (!(yoshiIsGuest && phase === 'walk' && walkX > GUEST_X + 20))
      ctx.drawImage(yoshiFace, x, FACE_Y, 28, 32);
  }
  if (guest && phase !== 'title' && phase !== 'over') {
    const look = guest.look;
    const shown = phase === 'walk' || phase === 'leave' ? 'calm' : mood;
    const bob =
      phase === 'walk' || phase === 'leave' ? Math.round(Math.abs(Math.sin(clock * 12))) : 0;
    const y = FACE_Y + (look.kid ? 8 : 0) - bob;
    ctx.drawImage(face(look, shown, guest.kind === 'yoshi'), Math.round(walkX), y, 28, 32);
    if (phase === 'sip') {
      // the cup at their mouth
      drawCup(Math.round(walkX) + 20, y + 16, chosen());
    }
  }
}

const fallbackLook: Look = {
  skin: '#e8b896',
  hair: '#1d1612',
  style: 3,
  top: '#5a3a24',
  glasses: true,
  kid: false,
};

function drawCounter(): void {
  paint(OUTLINE, 0, COUNTER_Y - 1, W, 1);
  paint('#8a5a2a', 0, COUNTER_Y, W, 4);
  paint('#a86e34', 0, COUNTER_Y, W, 1);
  paint('#5a3a24', 0, COUNTER_Y + 4, W, 6);
  paint(OUTLINE, 0, COUNTER_Y + 10, W, 1);
  if (cupX >= 0) drawCup(Math.round(cupX), COUNTER_Y - 7, chosen());
}

function drawCup(x: number, y: number, cup: Cup | null): void {
  const iced = cup?.temp === 1;
  const big = cup?.size ?? 1;
  const h = 5 + big;
  const top = y + 7 - h;
  const fam = cup ? DRINKS[cup.drink]?.family : 'black';
  const liquid = fam === 'milky' ? '#e8d2b0' : fam === 'shot' ? '#a8642a' : '#3a2010';
  paint(OUTLINE, x - 1, top - 1, 8, h + 2);
  paint(iced ? '#cfe8f4' : '#f6f0e4', x, top, 6, h);
  paint(liquid, x + 1, top + 1, 4, 2);
  if (iced) {
    paint('#ffffff', x + 1, top + 1, 1, 1);
    paint('#ffffff', x + 3, top + 2, 1, 1);
  } else paint(OUTLINE, x + 6, top + 2, 2, 2);
  if (cup?.drink === 4) paint('#ff9a1a', x + 4, top - 1, 2, 2); // the orange slice
}

/* the cup log: one row per cup, the marks from each sip */

const MARK_COLOUR: Readonly<Record<Mark, string>> = {
  yes: '#5fb04a',
  kin: '#e8b832',
  no: '#d8434c',
  up: '#4a8ad8',
  down: '#4a8ad8',
};

function drawMark(x: number, y: number, mark: Mark): void {
  paint(OUTLINE, x - 1, y - 1, 9, 9);
  paint(MARK_COLOUR[mark], x, y, 7, 7);
  const ink = '#1a1018';
  switch (mark) {
    case 'yes':
      paint(ink, 1 + x, 3 + y, 1, 1);
      paint(ink, 2 + x, 4 + y, 1, 1);
      paint(ink, 3 + x, 3 + y, 1, 1);
      paint(ink, 4 + x, 2 + y, 1, 1);
      paint(ink, 5 + x, 1 + y, 1, 1);
      break;
    case 'kin':
      paint(ink, 1 + x, 3 + y, 1, 1);
      paint(ink, 2 + x, 2 + y, 1, 1);
      paint(ink, 3 + x, 3 + y, 1, 1);
      paint(ink, 4 + x, 4 + y, 1, 1);
      paint(ink, 5 + x, 3 + y, 1, 1);
      break;
    case 'no':
      for (let i = 1; i <= 5; i++) {
        paint(ink, x + i, y + i, 1, 1);
        paint(ink, x + 6 - i, y + i, 1, 1);
      }
      break;
    case 'up':
      paint(ink, 3 + x, 1 + y, 1, 5);
      paint(ink, 2 + x, 2 + y, 3, 1);
      paint(ink, 1 + x, 3 + y, 1, 1);
      paint(ink, 5 + x, 3 + y, 1, 1);
      break;
    case 'down':
      paint(ink, 3 + x, 1 + y, 1, 5);
      paint(ink, 2 + x, 4 + y, 3, 1);
      paint(ink, 1 + x, 3 + y, 1, 1);
      paint(ink, 5 + x, 3 + y, 1, 1);
      break;
  }
}

const COL = {
  n: 3,
  drink: 11,
  dmark: 62,
  size: 75,
  smark: 83,
  temp: 96,
  tmark: 118,
  sugar: 131,
  gmark: 143,
};

function drawLog(): void {
  if (phase === 'title' || phase === 'intro' || guest === null) return;
  const rows = cupsFor(guest);
  paint('#1f140d', 0, LOG_Y - 2, W, 2 + 7 + rows * ROW_H + 2);
  drawText(tr('DRINK'), COL.drink, LOG_Y, '#c9a080', 4);
  drawText(tr('SIZE'), COL.size - 2, LOG_Y, '#c9a080', 4);
  drawText(tr('TEMP'), COL.temp, LOG_Y, '#c9a080', 4);
  drawText(tr('SUGAR'), COL.sugar - 4, LOG_Y, '#c9a080', 4);
  for (let r = 0; r < rows; r++) {
    const y = LOG_Y + 7 + r * ROW_H;
    const sip = sips[r];
    const current = r === sips.length && phase === 'order';
    drawText(String(r + 1), COL.n, y + 1, sip ? '#fff3dc' : '#6a4a34', 5);
    if (sip) {
      const c = sip.cup;
      drawText(DRINKS[c.drink]?.short ?? '', COL.drink, y + 1, '#fff3dc', 5);
      drawMark(COL.dmark, y, sip.verdict.drink);
      drawText(SIZES[c.size] ?? '', COL.size, y + 1, '#fff3dc', 5);
      drawMark(COL.smark, y, sip.verdict.size);
      drawText(tr(TEMPS[c.temp] ?? ''), COL.temp, y + 1, '#fff3dc', 5);
      drawMark(COL.tmark, y, sip.verdict.temp);
      drawText(String(c.sugar), COL.sugar, y + 1, '#fff3dc', 5);
      drawMark(COL.gmark, y, sip.verdict.sugar);
    } else if (current) {
      // what you've picked so far, waiting for BREW
      const blink = Math.floor(clock * 2) % 2 === 0 ? '#ffd257' : '#c9a080';
      const d = choice.drink,
        s = choice.size,
        t = choice.temp,
        g = choice.sugar;
      paint('#3b2618', 0, y - 1, W, ROW_H);
      drawText(d === undefined ? '?' : (DRINKS[d]?.short ?? ''), COL.drink, y + 1, blink, 5);
      drawText(s === undefined ? '?' : (SIZES[s] ?? ''), COL.size, y + 1, blink, 5);
      drawText(t === undefined ? '?' : tr(TEMPS[t] ?? ''), COL.temp, y + 1, blink, 5);
      drawText(g === undefined ? '?' : String(g), COL.sugar, y + 1, blink, 5);
    } else {
      for (let x = COL.drink; x < W - 6; x += 4) paint('#4a3324', x, y + 4, 2, 1);
    }
  }
}

function drawHearts(): void {
  if (phase === 'title' || phase === 'intro') return;
  // under the score: lives, which customer of the day this is, and the combo
  drawText(`${String(Math.min(at + 1, day.length))}/${String(day.length)}`, 3, 23, '#fff3dc', 5);
  if (streak >= 2) drawText(`x${String(multiplier())}`, 21, 24, '#ff9a4a', 4);
  for (let i = 0; i < HEARTS; i++) {
    const x = 4 + i * 9,
      y = 14;
    const c = i < hearts ? '#ff5a7a' : '#4a3324';
    paint(OUTLINE, x - 1, y - 1, 9, 8);
    paint(c, x, y, 3, 2);
    paint(c, x + 4, y, 3, 2);
    paint(c, x, y + 2, 7, 2);
    paint(c, x + 1, y + 4, 5, 1);
    paint(c, x + 2, y + 5, 3, 1);
    paint(OUTLINE, x + 3, y, 1, 1);
  }
}

/* ---------- menus ---------- */

onLevelPick(LEVELS, (picked) => {
  level = picked;
  if (introSeen) startGame();
  else startIntro();
});
byId('levels').addEventListener('click', () => {
  setPhase('title');
  score = 0;
  guest = null;
  day = [];
  overOverlay.hidden = true;
  sayBox.hidden = true;
  notesButton.hidden = true;
  titleOverlay.hidden = false;
  updateHud();
});
byId('again').addEventListener('click', startGame);
cutOverlay.addEventListener('click', turnPage);
notesButton.addEventListener('click', openNotes);
byId('notesclose').addEventListener('click', closeNotes);
const toggleMute = muteButton(byId('mute'));

const KEY_PICKS: Readonly<Record<string, [Slot, number]>> = {
  '1': ['drink', 0],
  '2': ['drink', 1],
  '3': ['drink', 2],
  '4': ['drink', 3],
  '5': ['drink', 4],
  '6': ['drink', 5],
  '7': ['drink', 6],
  s: ['size', 0],
  m: ['size', 1],
  l: ['size', 2],
  h: ['temp', 0],
  i: ['temp', 1],
  q: ['sugar', 0],
  w: ['sugar', 1],
  e: ['sugar', 2],
  r: ['sugar', 3],
};

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if ((key === 'Enter' || key === ' ') && event.target instanceof HTMLButtonElement) return;
  if (key === 'M') toggleMute();
  if (notesOpen) {
    if (key === 'Escape' || key === 'Enter' || key === 'n' || key === 'N') {
      event.preventDefault();
      closeNotes();
    }
    return;
  }
  if (phase === 'intro') {
    if (key === 'Escape') startGame();
    else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      turnPage();
    }
    return;
  }
  if (phase === 'order') {
    const pickKey = KEY_PICKS[key.toLowerCase()];
    if (pickKey) pickOption(pickKey[0], pickKey[1]);
    else if (key === 'n' || key === 'N') openNotes();
    else if (key === 'Enter' || key === 'b' || key === 'B') {
      event.preventDefault();
      brew();
    }
  } else if (phase === 'happy' || phase === 'storm' || phase === 'walk') {
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      skip();
    }
  } else if (key === 'Enter' || key === ' ') {
    if (phase === 'title' || (phase === 'over' && overTimer <= 0)) {
      event.preventDefault();
      startGame();
    }
  }
});

/* ---------- sound effects ---------- */

const sfx = {
  start(): void {
    beep(523, 0.12, 'triangle', 0.05);
    beep(659, 0.12, 'triangle', 0.05, 0, 0.12);
    beep(784, 0.25, 'triangle', 0.05, 0, 0.24);
  },
  door(): void {
    // the little bell over the door
    beep(1568, 0.35, 'sine', 0.04);
    beep(2093, 0.4, 'sine', 0.03, 0, 0.12);
  },
  pick(i: number): void {
    beep(440 + i * 60, 0.05, 'triangle', 0.04, 60);
  },
  no(): void {
    beep(150, 0.14, 'sawtooth', 0.04, -30);
  },
  brew(): void {
    // grind, then the gurgle of the shot
    for (let i = 0; i < 6; i++) beep(90 + (i % 2) * 30, 0.06, 'sawtooth', 0.025, 0, i * 0.06);
    for (let i = 0; i < 5; i++) beep(300 + i * 40, 0.08, 'sine', 0.03, -120, 0.45 + i * 0.08);
  },
  sip(): void {
    beep(800, 0.18, 'sine', 0.025, -500);
  },
  verdict(right: number): void {
    for (let i = 0; i < 4; i++)
      beep(i < right ? 660 : 220, 0.08, i < right ? 'triangle' : 'square', 0.035, 0, i * 0.09);
  },
  served(): void {
    [523, 659, 784, 1047].forEach((f, i) => {
      beep(f, 0.12, 'triangle', 0.06, 0, i * 0.08);
    });
  },
  walkout(): void {
    beep(330, 0.2, 'sawtooth', 0.04, -80);
    beep(220, 0.35, 'sawtooth', 0.04, -60, 0.2);
    beep(1568, 0.3, 'sine', 0.03, 0, 0.7); // the door bell on the way out
  },
  over(good: boolean): void {
    const notes = good ? [523, 659, 784, 1047, 784, 1047, 1319] : [392, 349, 311, 262, 233];
    notes.forEach((f, i) => {
      beep(f, 0.18, 'triangle', 0.06, 0, i * 0.12);
    });
  },
};

/* ---------- start ---------- */

setPhase('title');
updateHud();
startLoop(update, draw);
