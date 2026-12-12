// chiongong: game code. Built into one inline script by tools/build-games.mjs.
//
// New Year's Eve at Chion-in. Twenty monks wait in the hall; you pick a crew of five or six and a
// LEAD to swing the log into the great bell. Their PULL and BEAT are on their cards, but each game
// every monk also gets secret traits (see rules.ts) that only come out in a pull or in what they
// say when tapped. Three tries. Ring it and Kyoto starts the year clean; fail and the year's bad
// luck goes back into the city. The file runs top to bottom as: config, state, the night, input,
// per-frame animation, drawing, menus.
//
// All the art is drawn in code for now (pixel portraits, the bell house, Kyoto); the art prompts
// for the real sheets are in the project files.
import { beep, initAudio, unlockAudio, muteButton } from '../engine/audio';
import { pixelPainter, textPainter, clamp, lerp, prefersReducedMotion } from '../engine/draw';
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
  type Look,
  type Pull,
  type Temple,
  type Trait,
} from './rules';
import { t as tr } from './i18n';
import { INTRO, introPicture } from './intro';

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
    share: 0.12,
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
    share: 0.025,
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
    share: 0.006,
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
const BELL_X = 121,
  BELL_TOP = 28,
  BELL_W = 30,
  BELL_H = 40;
const LOG_Y = 54,
  LOG_LEN = 44,
  LOG_REST = BELL_X - BELL_W / 2 - 2; // where the log's striking end hangs at rest
const ROOF_Y = 22;
// the crew on the ropes: the lead first (lying back), then the rest in the order picked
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

const OUTLINE = '#1a1018';

/** A monk's head and shoulders, 14 x 16, drawn once into a little canvas of its own. */
function portrait(face: Look, mood: 'calm' | 'sleep' | 'cross' | 'joy'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 14;
  c.height = 16;
  const g = need(c.getContext('2d'), 'portrait context');
  const px = (colour: string, x: number, y: number, w = 1, h = 1): void => {
    g.fillStyle = colour;
    g.fillRect(x, y, w, h);
  };
  const left = face.round ? 1 : 2,
    right = face.round ? 12 : 11;
  // robe and kesa
  px(OUTLINE, 0, 11, 14, 5);
  px(face.robe, 1, 12, 12, 4);
  px('#c8a03a', 3, 12, 2, 4);
  px('#e6c25a', 3, 12, 1, 4);
  // neck
  px(face.skin, 6, 10, 2, 2);
  // head: outline, then skin, a little rounder at the corners
  px(OUTLINE, left, 1, right - left + 1, 10);
  px(OUTLINE, left + 1, 0, right - left - 1, 1);
  px(face.skin, left + 1, 1, right - left - 1, 9);
  px(face.skin, left, 3, right - left + 1, 5);
  px(OUTLINE, left - 1, 4, 1, 3);
  px(OUTLINE, right + 1, 4, 1, 3);
  px(face.skin, left - 1, 5, 1, 1); // ears
  px(face.skin, right + 1, 5, 1, 1);
  px('#ffffff99', left + 2, 1, 3, 1); // the shine on a shaved head
  px('#ffffff66', left + 1, 2, 2, 1);
  if (face.band) {
    px('#f4f4f4', left, 3, right - left + 1, 1);
    px('#d8343c', left + 1, 3, 1, 1);
  }
  // brows and eyes
  const brow = mood === 'cross' ? 1 : 0;
  px(face.brows, 4, 5 - brow, 2, 1);
  px(face.brows, 8, 5 - brow, 2, 1);
  if (mood === 'cross') {
    px(face.brows, 5, 5, 1, 1);
    px(face.brows, 8, 5, 1, 1);
  }
  if (mood === 'sleep' || mood === 'joy') {
    px(OUTLINE, 4, 6, 2, 1);
    px(OUTLINE, 8, 6, 2, 1);
  } else {
    px(OUTLINE, 4, 6, 2, 2);
    px(OUTLINE, 8, 6, 2, 2);
    px('#ffffff', 4, 6, 1, 1);
    px('#ffffff', 8, 6, 1, 1);
  }
  if (face.glasses) {
    px('#e8e8f0', 3, 5, 1, 3);
    px('#e8e8f0', 6, 5, 2, 1);
    px('#e8e8f0', 10, 5, 1, 3);
    px('#e8e8f0', 3, 8, 3, 1);
    px('#e8e8f0', 8, 8, 3, 1);
  }
  // cheeks and mouth
  px('#e88a8a', left + 1, 8, 1, 1);
  px('#e88a8a', right - 1, 8, 1, 1);
  if (mood === 'joy') {
    px(OUTLINE, 6, 8, 2, 1);
    px('#b03a3a', 6, 9, 2, 1);
  } else if (mood === 'cross') px(OUTLINE, 6, 9, 2, 1);
  else if (mood === 'sleep') px(OUTLINE, 6, 9, 1, 1);
  else px(OUTLINE, 6, 9, 2, 1);
  if (face.beard) {
    px(face.brows, 5, 9, 4, 2);
    px(face.brows, 6, 11, 2, 1);
    px(OUTLINE, 6, 9, 2, 1);
  }
  return c;
}

const FACES = MONKS.map((monk) => ({
  calm: portrait(monk.look, 'calm'),
  sleep: portrait(monk.look, 'sleep'),
  cross: portrait(monk.look, 'cross'),
  joy: portrait(monk.look, 'joy'),
}));

/* ---------- state ---------- */

let level: Level = LEVELS[0];
let phase: Phase = 'title';
let page = -1; // which page of the opening cutscene is showing, or -1 when it isn't
let cutAge = 0; // seconds this page has been up
let cutLeaving = -1; // counts down to the page turn after a tap
const pictures: string[] = []; // the cutscene pictures, painted the first time each is shown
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

function monkName(who: number): string {
  return MONKS[who]?.name ?? '?';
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
    x: 90 + ((i * 23) % 56),
    y: 26 + ((i * 17) % 38),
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
      if (w.x < 88 || w.x > W - 10) w.vx = -w.vx;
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

/** The night sky, the stars and the snow over the bell house. */
function drawSky(bottom: number): void {
  const bands = ['#090b1e', '#0d1026', '#12142e', '#181a38', '#1e1f40'];
  bands.forEach((c, i) => {
    paint(c, 0, Math.floor((i * bottom) / bands.length), W, Math.ceil(bottom / bands.length) + 1);
  });
  for (let i = 0; i < 26; i++) {
    const x = (i * 53 + 11) % W,
      y = (i * 31 + 5) % Math.max(10, bottom - 30);
    const twinkle = reduceMotion ? 1 : 0.5 + 0.5 * Math.sin(clock * 2 + i);
    ctx.globalAlpha = 0.4 + 0.6 * twinkle;
    paint('#fff3dc', x, y, 1, 1);
  }
  ctx.globalAlpha = 1;
  // the moon
  paint('#fff3dc', 68, 10, 6, 6);
  paint('#fff3dc', 67, 11, 8, 4);
  paint('#e8dcc0', 70, 12, 2, 2);
}

function drawFlakes(): void {
  for (const f of flakes) paint('#f4f4ff', Math.round(f.x), Math.round(f.y), 1, 1);
}

function drawScene(): void {
  drawSky(SCENE_H);
  // the stone floor of the bell house, with snow along the edge
  paint('#3d3848', 0, CREW_FEET - 2, W, SCENE_H - CREW_FEET + 2);
  paint('#f4f4ff', 0, CREW_FEET - 2, W, 1);
  paint('#2b2734', 0, SCENE_H - 1, W, 1);
  drawBellHouse();
  drawWisps();
  drawLog();
  drawCrew();
  drawRings(BELL_X, BELL_TOP + BELL_H / 2);
  drawFlakes();
  if (phase === 'pick') drawInfo();
}

/** The roof and posts of the bell house, and the beam the bell hangs from. */
function drawBellHouse(): void {
  // posts
  paint('#2a120c', 88, ROOF_Y, 5, CREW_FEET - ROOF_Y);
  paint('#5a2418', 89, ROOF_Y, 3, CREW_FEET - ROOF_Y);
  paint('#2a120c', 150, ROOF_Y, 5, CREW_FEET - ROOF_Y);
  paint('#5a2418', 151, ROOF_Y, 3, CREW_FEET - ROOF_Y);
  // beam
  paint('#2a120c', 86, BELL_TOP - 6, 72, 4);
  paint('#6b3020', 86, BELL_TOP - 5, 72, 2);
  // the roof: sweeping eaves, dark tiles, snow on top
  for (let row = 0; row < 14; row++) {
    const y = 6 + row,
      spread = row < 4 ? 20 + row * 4 : 36 + (row - 4) * 3;
    const lift = row >= 11 ? (row - 10) * 2 : 0; // the eaves curl up at the ends
    paint(
      row === 13 ? '#14121a' : row % 2 === 0 ? '#3a3440' : '#2e2a36',
      BELL_X - spread,
      y - lift,
      spread * 2,
      1,
    );
  }
  paint('#f4f4ff', BELL_X - 20, 5, 40, 2);
  paint('#f4f4ff', BELL_X - 30, 9, 6, 1);
  paint('#f4f4ff', BELL_X + 22, 10, 8, 1);
  paint('#c8a03a', BELL_X - 2, 3, 4, 3); // the ridge ornament
  // a lantern on the near post
  const glow = reduceMotion ? 0.8 : 0.7 + 0.3 * Math.sin(clock * 3);
  ctx.globalAlpha = glow * 0.35;
  paint('#ffb347', 78, 30, 12, 14);
  ctx.globalAlpha = 1;
  paint('#d8343c', 81, 32, 6, 9);
  paint('#ff9a4a', 82, 33, 4, 7);
  paint('#14121a', 81, 31, 6, 1);
  paint('#14121a', 81, 41, 6, 1);
  drawBell(BELL_X, BELL_TOP, rang && phase !== 'pick' ? Math.sin(clock * 30) * shake * 2 : 0);
}

/** The great bell of Chion-in: bronze with a green patina, bands, and rows of bumps. */
function drawBell(cx: number, top: number, sway: number): void {
  const x0 = Math.round(cx + sway);
  // the dragon hanger
  paint(OUTLINE, x0 - 4, top - 4, 8, 4);
  paint('#4a5a3e', x0 - 3, top - 3, 6, 3);
  for (let r = 0; r < BELL_H; r++) {
    const dome = r < 7 ? Math.sqrt(1 - Math.pow((7 - r) / 7.6, 2)) : 1;
    let half = Math.round((BELL_W / 2) * dome + (r >= 7 ? ((r - 7) / BELL_H) * 2.5 : 0));
    if (r >= BELL_H - 2) half += 1;
    const y = top + r;
    paint(OUTLINE, x0 - half - 1, y, half * 2 + 2, 1);
    paint('#5f7a52', x0 - half, y, half * 2, 1);
    paint('#86a370', x0 - half, y, 3, 1); // light on the left
    paint('#9ab884', x0 - half + 1, y, 1, 1);
    paint('#3e5034', x0 + half - 4, y, 4, 1); // shadow on the right
  }
  paint(OUTLINE, x0 - BELL_W / 2 - 3, top + BELL_H, BELL_W + 6, 1);
  // bands
  for (const r of [9, 22, 30]) paint('#3e5034', x0 - BELL_W / 2, top + r, BELL_W, 1);
  paint('#3e5034', x0 - 1, top + 9, 2, 13);
  // the bumps (chi) on the upper panels
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      paint('#9ab884', x0 - 12 + col * 3, top + 11 + row * 3, 2, 2);
      paint('#9ab884', x0 + 3 + col * 3, top + 11 + row * 3, 2, 2);
    }
  }
  // the lotus striking seat, where the log lands
  paint('#9ab884', x0 - 12, top + 24, 6, 5);
  paint('#c8d8a8', x0 - 11, top + 25, 4, 3);
  paint('#5f7a52', x0 - 10, top + 26, 2, 1);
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
  paint(OUTLINE, back - 1, y - 1, LOG_LEN + 2, 7);
  paint('#8a5a32', back, y, LOG_LEN, 5);
  paint('#b07a46', back, y, LOG_LEN, 2);
  paint('#6a4024', back, y + 4, LOG_LEN, 1);
  paint('#d8b07a', front - 2, y, 2, 5); // the striking end
  paint('#5a3a20', back, y, 2, 5);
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
    const face = FACES[who];
    if (face === undefined) continue;
    const mood = asleep
      ? face.sleep
      : phase === 'pull' && phaseTime > STRIKE_AT
        ? rang
          ? face.joy
          : face.cross
        : face.calm;
    const look = MONKS[who]?.look;
    if (i === 0) {
      // the lead lies flat on his back, head toward the log, holding the main rope
      paint(OUTLINE, x - 1, CREW_FEET - 6, 12, 5);
      paint(look?.robe ?? '#333', x, CREW_FEET - 5, 10, 3);
      paint('#c8a03a', x + 3, CREW_FEET - 5, 2, 3);
      ctx.drawImage(mood, 0, 0, 14, 11, x + 6 - lean, CREW_FEET - 13, 10, 8);
      if (phase === 'pick') drawText(tr('LEAD'), x + 5, CREW_FEET - 22, '#ffd257', 4, 'center');
    } else {
      paint(OUTLINE, x, CREW_FEET - 10, 9, 9);
      paint(look?.robe ?? '#333', x + 1, CREW_FEET - 9, 7, 8);
      paint('#c8a03a', x + 2, CREW_FEET - 9, 1, 8);
      ctx.drawImage(mood, 0, 0, 14, 11, x - lean, CREW_FEET - 19, 10, 8);
    }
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

/** One of the 108 bad-luck spirits: a little purple flame with beady eyes and a grin. */
const WISP = [
  '...t...',
  '..tt...',
  '.oooo..',
  '.ooooo.',
  'ooocooo',
  'oWPoWPo',
  'oocccoo',
  '.oommo.',
  '..ooo..',
];
const WISP_COLOURS: Readonly<Record<string, string>> = {
  t: '#6a2fd0',
  o: '#9b5cff',
  c: '#d8b6ff',
  W: '#fff3dc',
  P: '#1a0630',
  m: '#3a0f6a',
};

function drawWisp(w: Wisp): void {
  const x = Math.round(w.x),
    y = Math.round(w.y + (reduceMotion ? 0 : Math.sin(w.phase * 3) * 1.5));
  ctx.globalAlpha = w.fade > 0 ? clamp(1 - w.fade, 0, 1) : 0.92;
  const sway = reduceMotion ? 0 : Math.floor(w.phase * 6) % 2;
  WISP.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const colour = WISP_COLOURS[row.charAt(c)];
      if (colour !== undefined) paint(colour, x + c + (r < 2 ? sway : 0), y + r, 1, 1);
    }
  });
  ctx.globalAlpha = 1;
}

function drawWisps(): void {
  for (const w of wisps) {
    drawWisp(w);
    if (w.fade > 0 && !reduceMotion && Math.floor(w.fade * 10) % 3 === 0)
      paint('#fff3dc', Math.round(w.x) + 2, Math.round(w.y) - 2, 1, 1);
  }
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
  const monk = MONKS[focus],
    stats = temple?.monks[focus],
    face = FACES[focus];
  if (monk === undefined || stats === undefined || face === undefined) return;
  ctx.drawImage(face.calm, x + 2, y + 3, 14, 16);
  drawText(monk.name, x + 19, y + 3, '#ffd257', 5);
  drawText(monk.epithet, x + 19, y + 10, '#b8aed0', 4);
  pips(x + 19, y + 16, stats.str, '#ff9a4a', tr('PULL'));
  pips(x + 52, y + 16, stats.beat, '#7fd8ff', tr('BEAT'));
  wrap('"' + saying + '"', 19)
    .slice(0, 3)
    .forEach((text, i) => {
      drawText(text, x + 3, y + 22 + i * 5, '#fff3dc', 4);
    });
}

/** Five little squares, `n` of them lit. */
function pips(x: number, y: number, n: number, colour: string, label?: string): void {
  let px = x;
  if (label !== undefined) {
    drawText(label.charAt(0), x, y - 1, colour, 4);
    px += 5;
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
  const monk = MONKS[who],
    stats = temple?.monks[who],
    face = FACES[who];
  if (monk === undefined || stats === undefined || face === undefined) return;
  const picked = crew.includes(who),
    isLead = who === lead;
  const border = isLead ? '#ff7a6a' : picked ? '#ffd257' : who === focus ? '#9b8cc8' : '#3a2d55';
  paint(border, x + 1, y + 1, CARD_W - 2, CARD_H - 2);
  paint(picked ? '#3a2a18' : '#251c36', x + 2, y + 2, CARD_W - 4, CARD_H - 4);
  const found = known[who] ?? new Set<Trait>();
  const marked = found.size > 0;
  const mood = [...found].some((k) => !TRAITS[k].good) ? face.cross : face.calm;
  ctx.drawImage(marked ? mood : face.calm, x + 3, y + 7, 14, 16);
  drawText(monk.name, x + 20, y + 2.5, picked ? '#ffd257' : '#fff3dc', 4, 'center');
  pips(x + 19, y + 9, stats.str, '#ff9a4a');
  pips(x + 19, y + 14, stats.beat, '#7fd8ff');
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

/** The good ending: the bell close up, tolling 108 times, the spirits melting away. */
function drawBlessing(): void {
  drawSky(H);
  // the first light of the year on the horizon
  const dawn = clamp(phaseTime / ENDING_LEN, 0, 1);
  ctx.globalAlpha = dawn * 0.6;
  paint('#ff9a7a', 0, 200, W, 40);
  paint('#ffd2a0', 0, 220, W, 20);
  ctx.globalAlpha = 1;
  drawCity(false);
  ctx.save();
  ctx.translate(80 - BELL_X * 2, 18);
  ctx.scale(2, 2);
  drawBell(BELL_X, BELL_TOP, reduceMotion ? 0 : Math.sin(clock * 20) * 0.6);
  ctx.restore();
  drawRings(80, 90);
  drawWisps();
  drawFlakes();
  drawText(String(Math.max(tolls, phase === 'over' ? BONNO : 0)), 80, 165, '#ffd257', 12, 'center');
  drawText(tr('OF 108 BAD LUCKS RUNG AWAY'), 80, 182, '#fff3dc', 4, 'center');
}

/** The bad ending: the spirits pour down into Kyoto and the lanterns go purple. */
function drawCurse(): void {
  const bands = ['#0c0716', '#130a22', '#1a0e2e', '#22113a'];
  bands.forEach((c, i) => {
    paint(c, 0, i * 60, W, 61);
  });
  drawCity(true);
  for (const w of wisps) drawWisp(w);
  drawFlakes();
  drawText(tr('THE BELL STAYED SILENT'), 80, 24, '#c9b6ff', 5, 'center');
  drawText(tr('BAD LUCK FLOODS BACK'), 80, 36, '#ff7a6a', 5, 'center');
  drawText(tr('INTO KYOTO'), 80, 44, '#ff7a6a', 5, 'center');
}

/** Higashiyama at night: rooftops, the Yasaka pagoda and a street of lanterns. */
function drawCity(cursed: boolean): void {
  const roof = '#0a0810',
    wall = cursed ? '#1d1428' : '#241c2a';
  // the pagoda: five roofs, narrowing as they go up, and the spire
  const px = 112;
  paint(roof, px - 1, 96, 2, 14);
  for (let tier = 0; tier < 5; tier++) {
    const y = 110 + tier * 17,
      half = 10 + tier * 3;
    paint(wall, px - half + 4, y + 3, (half - 4) * 2, 14);
    paint(roof, px - half, y, half * 2, 3);
    paint(roof, px - half - 2, y - 1, 3, 2);
    paint(roof, px + half - 1, y - 1, 3, 2);
  }
  // rooftops of the old streets
  for (let i = 0; i < 9; i++) {
    const x = i * 19 - 6,
      y = 178 + ((i * 7) % 9);
    paint(wall, x + 2, y + 4, 18, 40);
    paint(roof, x, y, 22, 4);
    paint(roof, x - 1, y - 1, 3, 2);
    paint(roof, x + 20, y - 1, 3, 2);
  }
  paint('#0a0810', 0, 214, W, 26);
  // lanterns along the street: warm, or purple where the bad luck has landed
  const lit = cursed ? clamp(phaseTime / (ENDING_LEN - 1), 0, 1) : 0;
  for (let i = 0; i < 8; i++) {
    const x = 8 + i * 20,
      y = 206;
    const turned = cursed && i / 8 < lit;
    ctx.globalAlpha = 0.35;
    paint(turned ? '#9b5cff' : '#ffb347', x - 3, y - 3, 10, 12);
    ctx.globalAlpha = 1;
    paint(turned ? '#6a2fd0' : '#d8343c', x, y, 4, 6);
    paint(turned ? '#c9b6ff' : '#ff9a4a', x + 1, y + 1, 2, 4);
  }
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
