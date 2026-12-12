// chiongong: game code. Built into one inline script by tools/build-games.mjs.
//
// New Year's Eve at Chion-in. Twenty monks wait in the hall; you pick a crew of five or six and a
// LEAD to swing the log into the great bell. Their PULL and BEAT are on their cards, but each game
// every monk also gets secret traits (see rules.ts) that only come out in a pull or in what they
// say when tapped. Three tries. Ring it and Kyoto starts the year clean; fail and the year's bad
// luck goes back into the city. The file runs top to bottom as: config, state, the night, input,
// per-frame animation, drawing, menus.
//
// The pictures (the monks' faces, the bell house, the log, the spirits, Kyoto) are cut from the
// art sheets by tools/build_chiongong.py into assets.js. The crew's bodies, the ropes and the
// cards are still drawn in code.
import { beep, initAudio, unlockAudio, muteButton } from '../engine/audio';
import { img, pixelPainter, textPainter, clamp, lerp, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import type { Level as ArcadeLevel } from '../engine/arcade';
import {
  MONKS,
  TRAITS,
  MIN_CREW,
  MAX_CREW,
  makeTemple,
  pull,
  type LevelSpec,
  type MonkBase,
  type Pull,
  type Temple,
  type Trait,
} from './rules';
import { t as tr } from './i18n';
import { INTRO } from './intro';
import {
  FACES_IMG,
  FACE_W,
  FACE_H,
  SCENE_IMG,
  LOG_IMG,
  BODIES_IMG,
  BODY_SIZE,
  BODY_HEADS,
  SPIRITS_IMG,
  SPIRIT_SIZE,
  BLESSED_IMG,
  CURSED_IMG,
} from './assets.js';

/* ---------- config ---------- */

const W = 160,
  H = 240,
  SCALE = 4,
  MAX_SCORE = 200000;
const TRIES = 3;

interface Level extends ArcadeLevel, LevelSpec {
  /** How many times the abbot whispers a secret after a failed try. */
  whispers: number;
  /** How many secrets are already in the notes when the night starts. */
  head: number;
}

// difficulty levels: more monks to choose from, fewer helpful ones, more troublesome ones, and a bell fewer crews can ring
const LEVELS: readonly [Level, Level, Level] = [
  {
    n: tr('NOVICE'),
    m: 1,
    roster: 8,
    travellers: 0,
    share: 0.05,
    whispers: 2,
    head: 1,
    traits: {
      mighty: 1,
      chanter: 1,
      buddies: 1,
      feeble: 2,
      sleepy: 1,
      badback: 1,
      feud: 1,
      sneezy: 1,
    },
  },
  {
    n: tr('MONK'),
    m: 1.5,
    roster: 12,
    travellers: 2,
    share: 0.06,
    whispers: 1,
    head: 0,
    traits: {
      mighty: 1,
      chanter: 1,
      anchor: 1,
      buddies: 1,
      feeble: 2,
      sleepy: 1,
      offbeat: 1,
      badback: 1,
      feud: 1,
      sneezy: 1,
      shy: 1,
      bossy: 1,
    },
  },
  {
    n: tr('ABBOT'),
    m: 2,
    roster: 20,
    travellers: 2,
    share: 0.008,
    whispers: 0,
    head: 0,
    traits: {
      mighty: 2,
      chanter: 1,
      anchor: 1,
      buddies: 1,
      feeble: 3,
      sleepy: 3,
      offbeat: 2,
      badback: 2,
      feud: 2,
      sneezy: 2,
      shy: 1,
      bossy: 1,
    },
  },
];

// points
const RANG_ON = [5000, 3000, 1800],
  PER_OVERSHOOT = 4000, // for each whole bell's need of swing to spare (up to half of one)
  PER_SECRET = 100,
  PER_COMBO = 400, // for each combo in the pull that rang it
  PER_PERCENT = 10; // of the best swing, when the bell never rings

// the scene, in world pixels
const SCENE_H = 84;
// where the bell hangs in the picture of the bell house, and where the log swings
const BELL_X = 105,
  BELL_TOP = 44,
  BELL_W = 25,
  BELL_H = 30;
const LOG_Y = 61,
  LOG_LEN = 44,
  LOG_REST = BELL_X - Math.ceil(BELL_W / 2) - 1; // where the log's striking end hangs at rest
const ROOF_Y = 36; // the beam the log's ropes hang from
const CREW_X0 = 5,
  CREW_DX = 11,
  CREW_FEET = 82;
// the hall: a 4 x 5 grid of monk cards
const CARD_W = 40,
  CARD_H = 25,
  CARD_Y0 = 86;
// the pull, in seconds
const HEAVE_END = 1.8,
  STRIKE_AT = 2.1,
  PULL_END = 3.6,
  ENDING_LEN = 5,
  CUT_WORDS = 8, // seconds a cutscene page's words stay up before they fade
  CUT_BEAT = 1.1; // and how long the bare picture holds after a tap, before the page turns
const BONNO = 108;

type Phase = 'title' | 'intro' | 'pick' | 'pull' | 'report' | 'ending' | 'over';

interface Popup {
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

/** A bad-luck spirit (one of the 108 bonno) drifting about. */
interface Wisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  /** Fading out (rung away) when above 0. */
  fade: number;
}

interface Flake {
  x: number;
  y: number;
  speed: number;
}

interface Attempt {
  crew: number[];
  lead: number;
  ratio: number;
}

/* ---------- canvas, DOM and drawing helpers ---------- */

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Chiongong: missing ${what}`);
  return value;
}
function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}
function buttonById(id: string): HTMLButtonElement {
  const element = byId(id);
  if (!(element instanceof HTMLButtonElement))
    throw new Error(`Chiongong: #${id} is not a <button>`);
  return element;
}

const canvasElement = byId('game');
if (!(canvasElement instanceof HTMLCanvasElement))
  throw new Error('Chiongong: #game is not a canvas');
const canvas = canvasElement;
const ctx = need(canvas.getContext('2d'), '2d context');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world at 4x
const scoreLabel = byId('score'),
  clockLabel = byId('clock'),
  titleOverlay = byId('title'),
  overOverlay = byId('over'),
  notesOverlay = byId('notes'),
  reportOverlay = byId('report'),
  pad = byId('pad'),
  ringButton = buttonById('ring'),
  notesButton = buttonById('notesbtn'),
  reportNext = buttonById('reportnext'),
  cutOverlay = byId('cut');
const reduceMotion = prefersReducedMotion();
const paint = pixelPainter(ctx);
const drawText = textPainter(ctx);
const bestStore = bestScore('chiongong.best');

/* ---------- portraits ---------- */

type Mood = 'calm' | 'sleep' | 'cross' | 'joy';
const MOOD_ROW: Readonly<Record<Mood, number>> = { calm: 0, sleep: 1, cross: 2, joy: 3 };
const facesImage = img(FACES_IMG),
  sceneImage = img(SCENE_IMG),
  logImage = img(LOG_IMG),
  bodiesImage = img(BODIES_IMG),
  spiritsImage = img(SPIRITS_IMG),
  blessedImage = img(BLESSED_IMG),
  cursedImage = img(CURSED_IMG);

/**
 * A monk's portrait (head and shoulders on its night-blue card) at `x`, `y`, `w` wide. `share` is
 * how much of the portrait's height to show, from the top: 1 for all of it, less for just the head.
 */
function drawFace(who: number, mood: Mood, x: number, y: number, w: number, share = 1): void {
  if (!facesImage.complete) return;
  const h = (w * FACE_H * share) / FACE_W;
  // the portraits are one screen pixel per pixel at 14 wide; smaller ones are smoothed
  ctx.imageSmoothingEnabled = w !== FACE_W / SCALE;
  ctx.drawImage(
    facesImage,
    (temple?.monks[who]?.face ?? who) * FACE_W,
    MOOD_ROW[mood] * FACE_H,
    FACE_W,
    FACE_H * share,
    x,
    y,
    w,
    h,
  );
  ctx.imageSmoothingEnabled = false;
}

/* ---------- state ---------- */

let level: Level = LEVELS[0];
let phase: Phase = 'title';
let page = -1; // which page of the opening cutscene is showing, or -1 when it isn't
let cutAge = 0; // seconds this page has been up
let cutLeaving = -1; // counts down to the page turn after a tap
let introSeen = false; // the cutscene plays once, before the first night
let temple: Temple | null = null;
let attempt = 0; // 1..3 once a night starts
let crew: number[] = []; // picked monks, in the order picked
let lead = -1;
let focus = -1; // the monk whose card is open in the info panel
let saying = ''; // what he said when tapped
let hintTurn: number[] = []; // which of his sayings comes next
let known: Set<Trait>[] = []; // the secrets found out so far, per monk
let history: Attempt[] = [];
let lastPull: Pull | null = null;
let lastRatio = 0;
let bestRatio = 0;
let rang = false;
let combos: string[] = []; // the combos in the last pull
let whispered = 0; // secrets the abbot has given away this night
let phaseTime = 0;
let clock = 0;
let score = 0;
let bestSoFar = bestStore.read();
let notesOpen = false;
let overTimer = 0;
let shake = 0;
let flash = 0;
let rings: { r: number; life: number }[] = [];
let popups: Popup[] = [];
let sparks: Spark[] = [];
let wisps: Wisp[] = [];
const flakes: Flake[] = [];
let struck = false; // the log has hit (or stopped short of) the bell this pull
let tolls = 0; // bell strokes counted in the happy ending
// per-monk trouble in the current pull, for the animation
let pullMarks = new Map<number, Trait[]>();

/* ---------- small helpers ---------- */

/** Who the monk in place `who` of tonight's roster is. */
function base(who: number): MonkBase | undefined {
  return MONKS[temple?.monks[who]?.face ?? -1];
}

function monkName(who: number): string {
  return base(who)?.name ?? '?';
}

/** A travelling monk's PULL and BEAT are hidden until he has pulled once. */
function numbersHidden(who: number): boolean {
  return base(who)?.kind === 'traveller' && !history.some((a) => a.crew.includes(who));
}

/** The crew in rope order: the lead first, then the others as picked. */
function ropeOrder(): number[] {
  return lead >= 0 ? [lead, ...crew.filter((who) => who !== lead)] : crew.slice();
}

function secretsFound(): number {
  return known.reduce((sum, set) => sum + set.size, 0);
}
function secretsTotal(): number {
  return temple === null ? 0 : temple.monks.reduce((sum, monk) => sum + monk.traits.length, 0);
}

/* ---------- the night ---------- */

/** The cutscene before the first night: the day's walk across Kyoto as far as Chion-in. */
function startIntro(): void {
  unlockAudio();
  titleOverlay.hidden = true;
  setPhase('intro');
  updateHud();
  showCutscene(0);
}

/** A page of the opening cutscene. A tap turns it; the last one goes on to the hall of monks. */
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
    ...INTRO.map((_, at) => {
      const dot = document.createElement('span');
      dot.textContent = at === index ? '\u25a0 ' : '\u25a1 ';
      if (at === index) dot.className = 'on';
      return dot;
    }),
  );
  // a new picture, and its drift and the words' fade start over
  const art = byId('cut-art');
  art.style.backgroundImage = `url(${shown.picture})`;
  art.style.setProperty('--from', `${String(shown.pan[0])}%`);
  art.style.setProperty('--to', `${String(shown.pan[1])}%`);
  cutOverlay.hidden = true;
  cutOverlay.classList.remove('clear');
  cutOverlay.getBoundingClientRect();
  cutOverlay.hidden = false;
  cutAge = 0;
  cutLeaving = -1;
  sfx.page();
}

/** A tap on the cutscene: the words fade first, so the whole picture shows, then the page turns. */
function turnPage(): void {
  if (phase !== 'intro' || cutLeaving >= 0) return;
  if (cutOverlay.classList.contains('clear')) showCutscene(page + 1);
  else {
    sfx.pick();
    cutOverlay.classList.add('clear');
    cutLeaving = CUT_BEAT;
  }
}

function startGame(): void {
  unlockAudio();
  introSeen = true;
  page = -1;
  cutOverlay.hidden = true;
  temple = makeTemple(level, Math.random);
  attempt = 1;
  crew = [];
  lead = -1;
  focus = -1;
  saying = '';
  hintTurn = Array.from({ length: level.roster }, () => 0);
  known = Array.from({ length: level.roster }, () => new Set<Trait>());
  history = [];
  lastPull = null;
  bestRatio = 0;
  rang = false;
  combos = [];
  for (let n = 0; n < level.head; n++) whisper();
  whispered = 0;
  score = 0;
  popups = [];
  sparks = [];
  rings = [];
  tolls = 0;
  wisps = Array.from({ length: 5 }, (_, i) => newWisp(i));
  titleOverlay.hidden = true;
  overOverlay.hidden = true;
  notesOverlay.hidden = true;
  reportOverlay.hidden = true;
  notesOpen = false;
  pad.hidden = false;
  setPhase('pick');
  sfx.start();
  updateHud();
}

function newWisp(i: number): Wisp {
  return {
    x: 60 + ((i * 23) % 84),
    y: 6 + ((i * 17) % 44),
    vx: (i % 2 === 0 ? 1 : -1) * (3 + (i % 3)),
    vy: 0,
    phase: i * 1.7,
    fade: 0,
  };
}

function setPhase(next: Phase): void {
  phase = next;
  phaseTime = 0;
}

/** Tapping a card: in the crew or out of it, and he says something. */
function toggle(who: number): void {
  if (temple === null) return;
  const lines = temple.hints[who] ?? [];
  const turn = hintTurn[who] ?? 0;
  saying = lines.length > 0 ? (lines[turn % lines.length] ?? '') : '';
  hintTurn[who] = turn + 1;
  focus = who;
  if (crew.includes(who)) {
    crew = crew.filter((w) => w !== who);
    if (lead === who) lead = crew[0] ?? -1;
    sfx.unpick();
  } else if (crew.length >= MAX_CREW) {
    pop(tr('CREW IS FULL'), W / 2, CARD_Y0 - 10, '#ff7a6a');
    sfx.no();
  } else {
    crew.push(who);
    if (lead < 0) lead = who;
    sfx.pick();
  }
  updateHud();
}

function makeLead(who: number): void {
  if (!crew.includes(who) || lead === who) return;
  lead = who;
  focus = who;
  saying = tr('I WILL LEAD. LIE BACK AND PULL!');
  pop(tr('NEW LEAD'), 30, 50, '#ffd257');
  sfx.lead();
}

function ring(): void {
  if (phase !== 'pick' || temple === null || notesOpen) return;
  if (crew.length < MIN_CREW) {
    pop(tr('PICK 5 OR 6 MONKS'), W / 2, CARD_Y0 - 10, '#ff7a6a');
    sfx.no();
    return;
  }
  const order = ropeOrder();
  lastPull = pull(temple.monks, order, lead, true);
  lastRatio = lastPull.swing / temple.need;
  bestRatio = Math.max(bestRatio, lastRatio);
  rang = lastRatio >= 1;
  history.push({ crew: order, lead, ratio: lastRatio });
  pullMarks = new Map();
  for (const event of lastPull.events) {
    pullMarks.set(event.who, [...(pullMarks.get(event.who) ?? []), event.trait]);
  }
  struck = false;
  focus = -1;
  setPhase('pull');
  pad.hidden = true;
  updateHud();
}

/** Secrets that work together make a combo: named on the report, and worth points when it rings. */
function combosIn(result: Pull): string[] {
  const found: string[] = [];
  const count = (trait: Trait): number => result.events.filter((e) => e.trait === trait).length;
  if (result.events.some((e) => e.trait === 'sleepy' && e.said.includes('WOKE')))
    found.push(tr('WAKE-UP CHANT'));
  if (count('buddies') >= 2) found.push(tr('OLD FRIENDS'));
  if (count('mighty') >= 2) found.push(tr('TWO OXEN'));
  if (result.events.some((e) => e.trait === 'anchor' && e.said.includes('BOULDER'))) {
    found.push(tr(count('chanter') > 0 ? 'ROCK AND CHANT' : 'BOULDER LEAD'));
  }
  return found;
}

/**
 * The abbot takes pity after a failed try and gives one secret away: a monk the bell wants if he
 * still has one you don't know, otherwise a troublemaker.
 */
function whisper(): string {
  if (temple === null) return '';
  const t = temple;
  const unknown = (who: number): Trait | undefined =>
    t.monks[who]?.traits.find((trait) => known[who]?.has(trait) !== true);
  const order = [...t.best.crew, ...t.monks.map((_, who) => who)];
  for (const who of order) {
    const trait = unknown(who);
    if (trait === undefined) continue;
    known[who]?.add(trait);
    const partner = t.monks[who]?.partner ?? -1;
    if ((trait === 'feud' || trait === 'buddies') && partner >= 0) known[partner]?.add(trait);
    whispered++;
    return (
      monkName(who) +
      (trait === 'feud' || trait === 'buddies' ? tr(' AND ') + monkName(partner) : '') +
      ': ' +
      TRAITS[trait].tag
    );
  }
  return '';
}

/** After the pull: what happened, and what goes in the notes. */
function showReport(): void {
  if (lastPull === null || temple === null) return;
  const fresh: string[] = [];
  for (const event of lastPull.events) {
    const monk = temple.monks[event.who];
    const learn = (who: number): void => {
      const set = known[who];
      if (set === undefined || set.has(event.trait)) return;
      set.add(event.trait);
      fresh.push(monkName(who) + ': ' + TRAITS[event.trait].tag);
    };
    learn(event.who);
    // a feud or a friendship gives away both halves of the pair
    if ((event.trait === 'feud' || event.trait === 'buddies') && monk !== undefined)
      learn(monk.partner);
  }
  const pct = Math.round(lastRatio * 100);
  byId('reporttitle').textContent = tr(
    rang
      ? 'BONNNG!'
      : lastRatio >= 0.9
        ? 'SO CLOSE...'
        : lastRatio >= 0.6
          ? 'NOT QUITE'
          : 'BARELY A WOBBLE',
  );
  byId('reportswing').textContent = tr(
    rang ? 'SWING {n}% OF WHAT THE BELL NEEDS!' : 'SWING {n}% OF WHAT THE BELL NEEDS',
    { n: pct },
  );
  // the bar runs to 125%; the gold mark is the bell's need
  const bar = byId('meterbar');
  bar.style.width = String(clamp(lastRatio / 1.25, 0, 1) * 100) + '%';
  bar.classList.toggle('ok', rang);
  byId('meterneed').style.left = String(100 / 1.25) + '%';
  const lines: string[] = lastPull.events.map(
    (event) => '<li class="' + (event.good ? 'g' : 'r') + '">&middot; ' + event.text + '</li>',
  );
  if (lines.length === 0)
    lines.push('<li>&middot; ' + tr('NOBODY DID ANYTHING SURPRISING.') + '</li>');
  combos = combosIn(lastPull);
  for (const combo of combos)
    lines.push(
      '<li class="y">' + tr('COMBO! ') + combo + (rang ? ' +' + String(PER_COMBO) : '') + '</li>',
    );
  if (fresh.length > 0)
    lines.push('<li class="b">' + tr('NEW IN YOUR NOTES: ') + fresh.join(', ') + '</li>');
  if (!rang && attempt < TRIES && whispered < level.whispers) {
    const secret = whisper();
    if (secret.length > 0)
      lines.push('<li class="b">' + tr('THE ABBOT WHISPERS A SECRET: ') + secret + '</li>');
  }
  if (!rang) {
    const left = TRIES - attempt;
    lines.push(
      left > 0
        ? '<li class="p">' +
            tr(
              left === 1
                ? 'THE BAD LUCK CREEPS CLOSER TO KYOTO. {n} TRY LEFT.'
                : 'THE BAD LUCK CREEPS CLOSER TO KYOTO. {n} TRIES LEFT.',
              { n: left },
            ) +
            '</li>'
        : '<li class="p">' + tr('THAT WAS THE LAST TRY.') + '</li>',
    );
  }
  byId('reportlist').innerHTML = lines.join('');
  reportNext.textContent = rang
    ? tr('RING IN THE NEW YEAR')
    : attempt < TRIES
      ? tr('TRY AGAIN ({n} LEFT)', { n: TRIES - attempt })
      : tr('SEE KYOTO');
  reportOverlay.hidden = false;
  setPhase('report');
  updateHud();
}

function afterReport(): void {
  if (phase !== 'report') return;
  reportOverlay.hidden = true;
  if (rang || attempt >= TRIES) {
    setPhase('ending');
    updateHud();
    tolls = 0;
    if (rang) {
      for (const w of wisps) w.fade = 0.01;
    } else {
      // every last one of the 108 heads down into the city
      wisps = Array.from({ length: 40 }, (_, i) => ({
        x: (i * 37) % W,
        y: -10 - ((i * 23) % 120),
        vx: ((i % 5) - 2) * 3,
        vy: 30 + (i % 4) * 6,
        phase: i,
        fade: 0,
      }));
      sfx.curse();
    }
    return;
  }
  attempt++;
  setPhase('pick');
  pad.hidden = false;
  updateHud();
}

function finish(): void {
  if (temple === null) return;
  setPhase('over');
  overTimer = 1.2;
  pad.hidden = true;
  overOverlay.hidden = false;
  const found = secretsFound();
  let base: number;
  if (rang) {
    base =
      (RANG_ON[attempt - 1] ?? 0) +
      Math.round(Math.min(0.5, lastRatio - 1) * PER_OVERSHOOT) +
      found * PER_SECRET +
      combos.length * PER_COMBO;
  } else base = Math.round(bestRatio * 100) * PER_PERCENT + found * PER_SECRET;
  const final = Math.min(MAX_SCORE, Math.round(base * level.m));
  reportScore(final);
  if (final > bestSoFar) {
    bestSoFar = final;
    bestStore.save(bestSoFar);
  }
  byId('verdict').textContent = tr(rang ? 'BONNNG!' : 'KYOTO IS CURSED');
  byId('final').textContent = String(final);
  byId('rank').textContent = rankName();
  byId('story').innerHTML = story();
  byId('stats').innerHTML = tr(
    'BEST SWING {swing}% &middot; SECRETS FOUND {found}/{all} &middot; BEST {best}',
    { swing: Math.round(bestRatio * 100), found, all: secretsTotal(), best: bestSoFar },
  );
  byId('mode').textContent = levelLabel(level, base);
  score = final;
  updateHud();
  sfx.over(rang);
}

function rankName(): string {
  if (rang && attempt === 1) return tr('BLESSED BY AMIDA HIMSELF');
  if (rang && attempt === 2) return tr('MASTER OF THE GREAT BELL');
  if (rang) return tr('RANG IT IN THE NICK OF TIME');
  if (bestRatio >= 0.9) return tr('SO CLOSE. KYOTO SIGHS.');
  if (bestRatio >= 0.6) return tr('A BUMPY YEAR FOR KYOTO');
  return tr('THE ONI THANK YOU');
}

function crewLine(order: readonly number[], leader: number): string {
  return order.map((who) => monkName(who) + (who === leader ? tr(' (LEAD)') : '')).join(', ');
}

/** How the night went, and on a bad night, the crew that would have rung it. */
function story(): string {
  if (temple === null) return '';
  const t = temple;
  const parts: string[] = [];
  const last = history[history.length - 1];
  if (rang && last !== undefined) {
    parts.push(
      '<span class="g">' +
        tr('THE CREW THAT RANG IT') +
        '</span><br>' +
        crewLine(last.crew, last.lead),
    );
    parts.push(
      tr(
        'ALL 108 STROKES RANG OUT OVER HIGASHIYAMA, AND THE BAD LUCK SCATTERED LIKE SNOW. A CLEAN NEW YEAR FOR KYOTO.',
      ),
    );
  } else {
    parts.push(
      tr(
        '<span class="p">THE CURSES AND BAD LUCK WENT BACK INTO KYOTO.</span> EXPECT LOST UMBRELLAS, MISSED BUSES AND COLD TEA ALL YEAR.',
      ),
    );
    const best = [t.best.lead, ...t.best.crew.filter((w) => w !== t.best.lead)];
    parts.push(
      '<span class="y">' +
        tr('THE BELL WANTED') +
        '</span><br>' +
        crewLine(best, t.best.lead) +
        '<br>' +
        best
          .map((who) => {
            const traits = t.monks[who]?.traits ?? [];
            return traits.length === 0
              ? ''
              : '&middot; ' + monkName(who) + ': ' + traits.map((k) => TRAITS[k].tag).join(', ');
          })
          .filter((line) => line.length > 0)
          .join('<br>'),
    );
  }
  return parts.join('<br><br>');
}

function updateHud(): void {
  scoreLabel.textContent = String(score).padStart(6, '0');
  if (phase === 'title' || phase === 'intro' || phase === 'over' || phase === 'ending')
    clockLabel.textContent = '';
  else clockLabel.textContent = tr('TRY {n}/{of}', { n: attempt, of: TRIES });
  clockLabel.classList.toggle('late', attempt === TRIES && phase === 'pick');
  const small = (button: HTMLButtonElement): HTMLElement =>
    need(button.querySelector('small'), 'button caption');
  small(ringButton).textContent =
    crew.length < MIN_CREW
      ? tr('PICK {n} MORE', { n: MIN_CREW - crew.length })
      : tr('{n} MONKS', { n: crew.length });
  ringButton.classList.toggle('off', crew.length < MIN_CREW);
  small(notesButton).textContent = tr('{n} FOUND', { n: secretsFound() });
}

function openNotes(): void {
  if (phase !== 'pick' || temple === null) return;
  const t = temple;
  notesOpen = true;
  byId('notessub').textContent = tr('SECRETS FOUND {n} OF {of}', {
    n: secretsFound(),
    of: secretsTotal(),
  });
  const items: string[] = [];
  history.forEach((h, i) => {
    items.push(
      '<li><span class="y">' +
        tr('TRY {n}: {pct}%', { n: i + 1, pct: Math.round(h.ratio * 100) }) +
        '</span> ' +
        crewLine(h.crew, h.lead) +
        '</li>',
    );
  });
  known.forEach((set, who) => {
    for (const trait of set) {
      const info = TRAITS[trait];
      const partner = t.monks[who]?.partner ?? -1;
      const withWho =
        (trait === 'feud' || trait === 'buddies') && partner >= 0
          ? ' (' + monkName(partner) + ')'
          : '';
      items.push(
        '<li class="' +
          (info.good ? 'g' : 'r') +
          '">' +
          monkName(who) +
          withWho +
          ' &middot; ' +
          info.note +
          '</li>',
      );
    }
  });
  if (items.length === 0)
    items.push(
      '<li>' +
        tr('NOTHING YET. TAP MONKS TO HEAR THEM TALK, AND PULL TO SEE WHAT THEY REALLY DO.') +
        '</li>',
    );
  byId('noteslist').innerHTML = items.join('');
  notesOverlay.hidden = false;
  sfx.page();
}

function closeNotes(): void {
  notesOpen = false;
  notesOverlay.hidden = true;
  sfx.page();
}

/* ---------- input ---------- */

function worldPoint(event: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

/** Where the first row of cards starts: a smaller roster sits in the middle of the hall. */
function cardsTop(): number {
  return CARD_Y0 + Math.floor(((5 - Math.ceil(level.roster / 4)) * CARD_H) / 2);
}

function cardAt(x: number, y: number): number {
  const top = cardsTop();
  if (y < top || x < 0 || x >= W) return -1;
  const col = Math.floor(x / CARD_W),
    row = Math.floor((y - top) / CARD_H);
  const who = row * 4 + col;
  return row >= 0 && who < level.roster ? who : -1;
}

function crewAt(x: number, y: number): number {
  if (y < CREW_FEET - 22 || y > CREW_FEET + 2) return -1;
  const order = ropeOrder();
  for (let i = 0; i < order.length; i++) {
    const sx = CREW_X0 + i * CREW_DX;
    if (x >= sx - 2 && x < sx + CREW_DX - 1) return order[i] ?? -1;
  }
  return -1;
}

canvas.addEventListener('pointerdown', (event) => {
  initAudio();
  if (phase === 'ending') {
    if (phaseTime > 1.5) finish();
    return;
  }
  if (phase !== 'pick' || notesOpen) return;
  const at = worldPoint(event);
  const card = cardAt(at.x, at.y);
  if (card >= 0) {
    toggle(card);
    return;
  }
  const onRope = crewAt(at.x, at.y);
  if (onRope >= 0) makeLead(onRope);
});

/* ---------- per-frame animation ---------- */

function pop(text: string, x: number, y: number, color: string): void {
  popups.push({ text, x, y, color, life: 1.4, maxLife: 1.4 });
}

function burst(x: number, y: number, color: string, n: number): void {
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * 22,
      vy: Math.sin(angle) * 22 - 8,
      life: 0.7,
      color,
    });
  }
}

/** How far back the log is from its resting place (negative: pulled back toward the crew). */
let logBack = 0;

function heaveAmount(): number {
  return Math.min(28, 8 + 18 * Math.min(lastRatio, 1.1));
}

function update(dt: number): void {
  clock += dt;
  phaseTime += dt;
  if (overTimer > 0) overTimer -= dt;
  if (shake > 0) shake = Math.max(0, shake - dt);
  if (flash > 0) flash = Math.max(0, flash - dt * 2);
  if (phase === 'intro') {
    // the words clear by themselves once there has been time to read them
    cutAge += dt;
    if (cutAge > CUT_WORDS) cutOverlay.classList.add('clear');
    if (cutLeaving >= 0) {
      cutLeaving -= dt;
      if (cutLeaving < 0) showCutscene(page + 1);
    }
  } else if (phase === 'pull') updatePull();
  else if (phase === 'ending') updateEnding();
  else logBack = lerp(logBack, 0, Math.min(1, dt * 4));

  // snow, everywhere in the scene (and the whole screen in the ending)
  const bottom = phase === 'ending' ? H : SCENE_H;
  if (flakes.length < 40)
    flakes.push({ x: Math.random() * W, y: -2, speed: 6 + Math.random() * 8 });
  for (const f of flakes) {
    f.y += f.speed * dt * (reduceMotion ? 0.4 : 1);
    f.x += Math.sin(clock + f.speed) * dt * 3;
    if (f.y > bottom) {
      f.y = -2;
      f.x = Math.random() * W;
    }
  }
  for (const w of wisps) {
    w.phase += dt;
    if (w.fade > 0) w.fade += dt;
    if (phase === 'ending' && !rang) {
      w.x += w.vx * dt;
      w.y += w.vy * dt;
      if (w.y > 200) {
        w.y = -10;
        w.x = Math.random() * W;
      }
    } else {
      w.x += w.vx * dt;
      if (w.x < 56 || w.x > W - 12) w.vx = -w.vx;
      w.y += Math.sin(w.phase * 2) * dt * 4;
    }
  }
  wisps = wisps.filter((w) => w.fade < 1);
  rings = rings.filter((r) => {
    r.life -= dt;
    r.r += dt * 60;
    return r.life > 0;
  });
  popups = popups.filter((p) => {
    p.life -= dt;
    p.y -= dt * 8;
    return p.life > 0;
  });
  sparks = sparks.filter((s) => {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 40 * dt;
    return s.life > 0;
  });
}

function updatePull(): void {
  const t = phaseTime,
    amp = heaveAmount();
  if (t < HEAVE_END) {
    // three heaves, each drawing the log further back
    const beat = Math.floor(t / 0.6);
    const within = (t % 0.6) / 0.6;
    const reach = (amp * (beat + 1)) / 3;
    logBack = -lerp((amp * beat) / 3, reach, Math.sin(within * Math.PI * 0.5));
    if (within < 0.05 && Math.floor((t - 1 / 60) / 0.6) !== beat) sfx.heave(beat);
    // the troublemakers show themselves on the second heave
    if (beat === 1 && within < 0.05 && Math.floor((t - 1 / 60) / 0.6) !== beat) markTrouble();
  } else if (t < STRIKE_AT) {
    const k = (t - HEAVE_END) / (STRIKE_AT - HEAVE_END);
    // let go: it swings toward the bell, all the way if the crew was strong enough
    const end = rang ? 0 : -Math.max(3, (1 - lastRatio) * 34);
    logBack = lerp(-amp, end, k * k);
  } else {
    if (!struck) {
      struck = true;
      if (rang) {
        sfx.bong();
        shake = reduceMotion ? 0 : 0.6;
        flash = reduceMotion ? 0 : 0.8;
        rings.push({ r: 4, life: 1.4 }, { r: 0, life: 1.6 });
        for (const w of wisps) w.fade = 0.01;
        burst(BELL_X, BELL_TOP + 20, '#ffd257', 14);
      } else {
        sfx.thud(lastRatio);
        pop(tr(lastRatio >= 0.9 ? 'SO CLOSE!' : 'NOT EVEN CLOSE'), 60, 40, '#ff7a6a');
        // the spirits laugh, and a few more turn up
        for (let i = 0; i < 3 && wisps.length < 14; i++)
          wisps.push(newWisp(wisps.length + i * 3 + attempt));
        sfx.laugh();
      }
    }
    const k = Math.min(1, (t - STRIKE_AT) / 1.2);
    const from = rang ? 0 : -Math.max(3, (1 - lastRatio) * 34);
    logBack = lerp(from, rang ? -6 : -2, Math.sin(k * Math.PI));
    if (t >= PULL_END) showReport();
  }
}

/** Popups over each monk whose secret showed itself in this pull. */
function markTrouble(): void {
  const order = ropeOrder();
  pullMarks.forEach((traits, who) => {
    const i = order.indexOf(who);
    if (i < 0) return;
    const trait = traits[0];
    if (trait === undefined) return;
    const words: Record<Trait, string> = {
      mighty: tr('HNNG!'),
      chanter: tr('NAMU!'),
      anchor: tr('THUD'),
      buddies: tr('PAL!'),
      feeble: tr('OOF'),
      sleepy: 'ZZZ',
      offbeat: '?!',
      badback: tr('CRICK'),
      feud: tr('GRR'),
      sneezy: tr('ACHOO'),
      shy: '...',
      bossy: tr('HMPH'),
      buddha: 'OM',
    };
    pop(
      words[trait],
      CREW_X0 + i * CREW_DX + 4,
      CREW_FEET - 26 - (i % 3) * 7,
      TRAITS[trait].good ? '#8fd14f' : '#ff7a6a',
    );
  });
}

function updateEnding(): void {
  if (rang) {
    // 108 strokes, quick at first then slowing to a steady toll
    const target = Math.min(BONNO, Math.floor(BONNO * Math.min(1, phaseTime / (ENDING_LEN - 1.2))));
    while (tolls < target) {
      tolls++;
      if (tolls % 12 === 0 || tolls === BONNO) {
        rings.push({ r: 6, life: 1.2 });
        sfx.toll(tolls === BONNO);
      }
      if (!reduceMotion && tolls % 3 === 0)
        sparks.push({
          x: 20 + ((tolls * 37) % 120),
          y: 150 + ((tolls * 13) % 40),
          vx: 0,
          vy: -18,
          life: 1,
          color: '#e9dcff',
        });
    }
  }
  if (phaseTime >= ENDING_LEN) finish();
}

/* ---------- drawing ---------- */

function draw(): void {
  ctx.save();
  if (shake > 0) ctx.translate(Math.round(Math.sin(clock * 60) * shake * 3), 0);
  if (phase === 'ending' || (phase === 'over' && !rang && temple !== null)) {
    if (rang) drawBlessing();
    else drawCurse();
  } else if (phase === 'over' && rang) drawBlessing();
  else {
    drawScene();
    drawHall();
  }
  for (const s of sparks) {
    ctx.globalAlpha = clamp(s.life * 2, 0, 1);
    paint(s.color, Math.round(s.x), Math.round(s.y), 2, 2);
  }
  ctx.globalAlpha = 1;
  for (const p of popups) {
    ctx.globalAlpha = clamp((p.life / p.maxLife) * 2, 0, 1);
    drawText(p.text, Math.round(p.x), Math.round(p.y), p.color, 5, 'center');
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (flash > 0) {
    ctx.globalAlpha = clamp(flash, 0, 0.7);
    paint('#fff3dc', 0, 0, W, H);
    ctx.globalAlpha = 1;
  }
}

function drawFlakes(): void {
  for (const f of flakes) paint('#f4f4ff', Math.round(f.x), Math.round(f.y), 1, 1);
}

function drawScene(): void {
  paint('#12142e', 0, 0, W, SCENE_H);
  if (sceneImage.complete) ctx.drawImage(sceneImage, 0, 0, W, SCENE_H);
  drawWisps();
  drawLog();
  drawCrew();
  drawRings(BELL_X, BELL_TOP + BELL_H / 2);
  drawFlakes();
  if (phase === 'pick') drawInfo();
}

/** The log (shumoku) on its two ropes from the roof, and the crew's ropes off its tail. */
function drawLog(): void {
  const front = LOG_REST + Math.round(logBack),
    back = front - LOG_LEN;
  // a swinging log rises a little as it goes back
  const y = LOG_Y - Math.round(Math.max(0, -logBack) * 0.12);
  for (const hang of [back + 8, front - 8]) {
    const topX = hang - Math.round(logBack * 0.5);
    line(topX, ROOF_Y + 2, hang, y, '#c8b07a');
  }
  if (logImage.complete) ctx.drawImage(logImage, back, y - 1, LOG_LEN, 6);
  // ropes to each monk's hands
  const order = ropeOrder();
  order.forEach((_, i) => {
    const hx = CREW_X0 + i * CREW_DX + (i === 0 ? 6 : 5),
      hy = CREW_FEET - (i === 0 ? 6 : 12);
    line(back + 2, y + 3, hx, hy, i === 0 ? '#e6c25a' : '#c8b07a');
  });
}

/** A one-pixel line, drawn as little squares (no anti-aliasing). */
function line(x0: number, y0: number, x1: number, y1: number, colour: string): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    paint(colour, Math.round(lerp(x0, x1, i / steps)), Math.round(lerp(y0, y1, i / steps)), 1, 1);
  }
}

/** The crew on the ropes: the lead lying back on the floor, the rest heaving. */
function drawCrew(): void {
  const order = ropeOrder();
  const heaving = phase === 'pull' && phaseTime < STRIKE_AT;
  for (let i = 0; i < MAX_CREW; i++) {
    const who = order[i] ?? -1,
      x = CREW_X0 + i * CREW_DX;
    if (who < 0) {
      // an empty place on the rope
      if (phase === 'pick') {
        const on = Math.floor(clock * 2) % 2 === 0 || reduceMotion;
        paint(on ? '#6a6f7a' : '#4a4552', x, CREW_FEET - 3, 8, 1);
        if (i < MIN_CREW) drawText('?', x + 4, CREW_FEET - 12, '#6a6f7a', 5, 'center');
      }
      continue;
    }
    const marks = pullMarks.get(who) ?? [];
    const asleep = phase !== 'pick' && marks.includes('sleepy') && !hasChanter();
    const offbeat = phase !== 'pick' && (marks.includes('offbeat') || marks.includes('bossy'));
    const t = heaving ? phaseTime + (offbeat ? 0.3 : 0) : 0;
    const lean = heaving && !asleep ? Math.round(Math.sin((t / 0.6) * Math.PI) * 2) : 0;
    const mood: Mood = asleep
      ? 'sleep'
      : phase === 'pull' && phaseTime > STRIKE_AT
        ? rang
          ? 'joy'
          : 'cross'
        : 'calm';
    // a body from the sheet (heaving back, heaving forward, or the lead flat on his back), with
    // the monk's own face over its head
    const pose = i === 0 ? 2 : lean > 0 ? 1 : 0;
    const bx = x - 4,
      by = CREW_FEET - 16;
    if (bodiesImage.complete)
      ctx.drawImage(bodiesImage, pose * BODY_SIZE, 0, BODY_SIZE, BODY_SIZE, bx, by, 16, 16);
    const head = BODY_HEADS[pose] ?? [0, 0];
    drawFace(
      who,
      mood,
      bx + (head[0] ?? 0) / SCALE - 3.5,
      by + (head[1] ?? 0) / SCALE - 3.5,
      7,
      0.8,
    );
    if (i === 0 && phase === 'pick')
      drawText(tr('LEAD'), x + 5, CREW_FEET - 22, '#ffd257', 4, 'center');
    if (asleep && !reduceMotion && Math.floor(clock * 2) % 2 === 0)
      drawText('Z', x + 9, CREW_FEET - 24, '#9fd8ff', 4);
    if (who === focus && phase === 'pick') paint('#ffd257', x, CREW_FEET - 1, 9, 1);
  }
}

function hasChanter(): boolean {
  return (
    temple !== null && crew.some((who) => temple?.monks[who]?.traits.includes('chanter') === true)
  );
}

function drawRings(cx: number, cy: number): void {
  for (const r of rings) {
    ctx.globalAlpha = clamp(r.life, 0, 1);
    ctx.strokeStyle = '#ffd257';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r.r, r.r * 0.7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** One of the 108 bad-luck spirits: a little purple flame with a grin. It bursts when rung away. */
function drawWisp(w: Wisp): void {
  if (!spiritsImage.complete) return;
  const x = Math.round(w.x) - 3,
    y = Math.round(w.y + (reduceMotion ? 0 : Math.sin(w.phase * 3) * 1.5)) - 3;
  const frame =
    w.fade > 0
      ? 4 + Math.min(2, Math.floor(w.fade * 3))
      : reduceMotion
        ? 0
        : Math.floor(w.phase * 6) % 4;
  ctx.drawImage(spiritsImage, frame * SPIRIT_SIZE, 0, SPIRIT_SIZE, SPIRIT_SIZE, x, y, 14, 14);
}

function drawWisps(): void {
  for (const w of wisps) drawWisp(w);
}

/** The open card in the sky: who he is, his numbers, and what he just said. */
function drawInfo(): void {
  const x = 2,
    y = 15,
    w = 82,
    h = 38;
  ctx.globalAlpha = 0.88;
  paint('#0b0a1a', x, y, w, h);
  ctx.globalAlpha = 1;
  paint('#3a2d55', x, y, w, 1);
  paint('#3a2d55', x, y + h - 1, w, 1);
  if (focus < 0) {
    const lines =
      crew.length < MIN_CREW
        ? [
            tr('TAP MONKS BELOW'),
            tr('TO PICK A CREW'),
            tr('OF 5 OR 6.'),
            '',
            tr('TAP ONE ON THE'),
            tr('ROPE TO MAKE'),
            tr('HIM LEAD.'),
          ]
        : [
            tr('READY? PRESS'),
            tr('RING!'),
            '',
            tr('TAP A MONK ON'),
            tr('THE ROPE TO'),
            tr('CHANGE LEAD.'),
          ];
    lines.forEach((text, i) => {
      drawText(text, x + 3, y + 3 + i * 5, i === 0 ? '#ffd257' : '#fff3dc', 4);
    });
    return;
  }
  const monk = base(focus),
    stats = temple?.monks[focus];
  if (monk === undefined || stats === undefined) return;
  drawFace(focus, 'calm', x + 2, y + 3, 14);
  drawText(monk.name, x + 19, y + 3, '#ffd257', 5);
  drawText(monk.epithet, x + 19, y + 10, '#b8aed0', 4);
  const hidden = numbersHidden(focus);
  pips(x + 19, y + 16, hidden ? -1 : stats.str, '#ff9a4a', tr('PULL'));
  pips(x + 52, y + 16, hidden ? -1 : stats.beat, '#7fd8ff', tr('BEAT'));
  wrap('"' + saying + '"', 19)
    .slice(0, 3)
    .forEach((text, i) => {
      drawText(text, x + 3, y + 22 + i * 5, '#fff3dc', 4);
    });
}

/** Five little squares, `n` of them lit; a row of question marks when `n` is below zero. */
function pips(x: number, y: number, n: number, colour: string, label?: string): void {
  let px = x;
  if (label !== undefined) {
    drawText(label.charAt(0), x, y - 1, colour, 4);
    px += 5;
  }
  if (n < 0) {
    drawText('???', px, y - 1, colour, 4);
    return;
  }
  for (let i = 0; i < 5; i++) paint(i < n ? colour : '#3a3348', px + i * 4, y, 3, 3);
}

/** The hall: the monks on their cards. */
function drawHall(): void {
  paint('#1a1426', 0, SCENE_H, W, H - SCENE_H);
  // tatami seams
  for (let y = SCENE_H + 6; y < H; y += 25) paint('#221a30', 0, y, W, 1);
  for (let who = 0; who < level.roster; who++) drawCard(who);
}

function drawCard(who: number): void {
  const col = who % 4,
    row = Math.floor(who / 4),
    x = col * CARD_W,
    y = cardsTop() + row * CARD_H;
  const monk = base(who),
    stats = temple?.monks[who];
  if (monk === undefined || stats === undefined) return;
  const picked = crew.includes(who),
    isLead = who === lead;
  const border = isLead ? '#ff7a6a' : picked ? '#ffd257' : who === focus ? '#9b8cc8' : '#3a2d55';
  paint(border, x + 1, y + 1, CARD_W - 2, CARD_H - 2);
  paint(picked ? '#3a2a18' : '#251c36', x + 2, y + 2, CARD_W - 4, CARD_H - 4);
  const found = known[who] ?? new Set<Trait>();
  const marked = found.size > 0;
  const mood: Mood = marked && [...found].some((k) => !TRAITS[k].good) ? 'cross' : 'calm';
  drawFace(who, mood, x + 3, y + 7, 14);
  drawText(monk.name, x + 20, y + 2.5, picked ? '#ffd257' : '#fff3dc', 4, 'center');
  const hidden = numbersHidden(who);
  pips(x + 19, y + 9, hidden ? -1 : stats.str, '#ff9a4a');
  pips(x + 19, y + 14, hidden ? -1 : stats.beat, '#7fd8ff');
  // what's been found out about him: a green or red tag
  let tx = x + 19;
  for (const trait of found) {
    const info = TRAITS[trait];
    const label = info.tag.slice(0, 3);
    drawText(label, tx, y + 18.5, info.good ? '#8fd14f' : '#ff7a6a', 4);
    tx += 13;
    if (tx > x + CARD_W - 6) break;
  }
}

/** The count of bad lucks and the lines under it, on a dark band so they read over the picture. */
function drawBanner(y: number, h: number): void {
  ctx.globalAlpha = 0.6;
  paint('#0b0a1a', 0, y, W, h);
  ctx.globalAlpha = 1;
}

/** The good ending: Kyoto at first light, the bell tolling 108 times, the spirits melting away. */
function drawBlessing(): void {
  paint('#12142e', 0, 0, W, H);
  if (blessedImage.complete) ctx.drawImage(blessedImage, 0, 0, W, H);
  drawRings(80, 34);
  drawWisps();
  drawFlakes();
  drawBanner(18, 36);
  drawText(String(Math.max(tolls, phase === 'over' ? BONNO : 0)), 80, 22, '#ffd257', 12, 'center');
  drawText(tr('OF 108 BAD LUCKS RUNG AWAY'), 80, 44, '#fff3dc', 4, 'center');
}

/** The bad ending: the spirits pour down into Kyoto and the lanterns go purple. */
function drawCurse(): void {
  paint('#130a22', 0, 0, W, H);
  if (blessedImage.complete) ctx.drawImage(blessedImage, 0, 0, W, H);
  if (cursedImage.complete) {
    ctx.globalAlpha = phase === 'over' ? 1 : clamp(phaseTime / (ENDING_LEN - 1.5), 0, 1);
    ctx.drawImage(cursedImage, 0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  for (const w of wisps) drawWisp(w);
  drawFlakes();
  drawBanner(18, 36);
  drawText(tr('THE BELL STAYED SILENT'), 80, 23, '#c9b6ff', 5, 'center');
  drawText(tr('BAD LUCK FLOODS BACK'), 80, 34, '#ff7a6a', 5, 'center');
  drawText(tr('INTO KYOTO'), 80, 43, '#ff7a6a', 5, 'center');
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  // Japanese and Korean copy is spaced with narrow spaces; Japanese runs on with none at all
  const gap = text.includes('\u2005') ? '\u2005' : ' ';
  for (let word of text.split(gap)) {
    while (word.length > width) {
      if (line.length > 0) lines.push(line);
      line = '';
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    if (line.length > 0 && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line.length > 0 ? line + gap + word : word;
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

/* ---------- menus and keys ---------- */

onLevelPick(LEVELS, (picked) => {
  level = picked;
  if (introSeen) startGame();
  else startIntro();
});
byId('levels').addEventListener('click', () => {
  setPhase('title');
  score = 0;
  temple = null;
  overOverlay.hidden = true;
  pad.hidden = true;
  titleOverlay.hidden = false;
  updateHud();
});
byId('again').addEventListener('click', startGame);
ringButton.addEventListener('click', ring);
notesButton.addEventListener('click', openNotes);
byId('notesclose').addEventListener('click', closeNotes);
reportNext.addEventListener('click', afterReport);
cutOverlay.addEventListener('click', turnPage);
const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  const key = event.key;
  if ((key === 'Enter' || key === ' ') && event.target instanceof HTMLButtonElement) return;
  if (key === 'm' || key === 'M') toggleMute();
  if (notesOpen) {
    if (key === 'Escape' || key === 'Enter' || key === ' ' || key === 'n' || key === 'N') {
      event.preventDefault();
      closeNotes();
    }
    return;
  }
  if (phase === 'pick') {
    if (key === 'n' || key === 'N') openNotes();
    else if (key === 'Enter') {
      event.preventDefault();
      ring();
    }
  } else if (phase === 'report') {
    if ((key === 'Enter' || key === ' ') && phaseTime > 0.6) {
      event.preventDefault();
      afterReport();
    }
  } else if (phase === 'intro') {
    if (key === 'Escape') startGame();
    else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      turnPage();
    }
  } else if (phase === 'ending') {
    if ((key === 'Enter' || key === ' ') && phaseTime > 1.5) {
      event.preventDefault();
      finish();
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
    beep(392, 0.5, 'sine', 0.05);
    beep(587, 0.6, 'sine', 0.04, 0, 0.25);
  },
  pick(): void {
    beep(523, 0.05, 'triangle', 0.045, 80);
  },
  unpick(): void {
    beep(392, 0.05, 'triangle', 0.04, -80);
  },
  lead(): void {
    beep(523, 0.06, 'square', 0.035);
    beep(784, 0.08, 'square', 0.035, 0, 0.07);
  },
  no(): void {
    beep(150, 0.14, 'sawtooth', 0.04, -30);
  },
  page(): void {
    beep(500, 0.04, 'triangle', 0.03, 200);
  },
  heave(n: number): void {
    // "yoisho!": a grunt on each heave, a little higher each time
    beep(140 + n * 30, 0.16, 'sawtooth', 0.05, -40);
    beep(70, 0.2, 'triangle', 0.05, -20);
  },
  bong(): void {
    // the great bell: a deep hum with slow-dying overtones
    beep(98, 3.2, 'sine', 0.16);
    beep(196, 2.6, 'sine', 0.07);
    beep(247, 2.2, 'sine', 0.035);
    beep(294, 1.8, 'triangle', 0.03);
    beep(523, 0.9, 'sine', 0.02);
  },
  toll(last: boolean): void {
    beep(98, last ? 3 : 1.2, 'sine', 0.1);
    beep(196, last ? 2.4 : 1, 'sine', 0.04);
  },
  thud(ratio: number): void {
    if (ratio >= 0.9) {
      beep(120, 0.25, 'triangle', 0.06, -30);
      return;
    }
    beep(90, 0.3, 'triangle', 0.04, -40);
  },
  laugh(): void {
    // the spirits snicker
    [660, 620, 680, 600].forEach((f, i) => {
      beep(f, 0.07, 'square', 0.025, -60, 0.35 + i * 0.09);
    });
  },
  curse(): void {
    [392, 370, 311, 277, 233, 196].forEach((f, i) => {
      beep(f, 0.35, 'sawtooth', 0.035, -20, i * 0.22);
    });
  },
  over(good: boolean): void {
    const notes = good ? [523, 659, 784, 1047, 784, 1047, 1319] : [392, 349, 311, 262, 233];
    notes.forEach((f, i) => {
      beep(f, 0.18, 'triangle', 0.06, 0, i * 0.12);
    });
  },
};

/* ---------- start ---------- */

updateHud();
startLoop(update, draw);
