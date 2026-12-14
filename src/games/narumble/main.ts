// Narumble!: the Nara tournament. A cute one-on-one fighter held sideways like a handheld
// console: a pad on the left, A and B on the right. It opens with Shikattacku's cutscenes (the
// two races at the station, Ariel's bark, the vendor and his broom), then you pick a fighter and
// beat the others one at a time, best of three rounds each, on the way to the Great Buddha.
//
// The match itself is in fight.ts, the fighters and their looks in data.ts and figures.ts, the
// places in stages.ts, the finishing moves in finish.ts. This file is the screens around them:
// title, fighter select, versus, the fight's picture and its speech bubbles, the tally, the end.
import { initAudio, unlockAudio, muteButton } from '../engine/audio';
import { byId, canvasById, context2d } from '../engine/dom';
import { clamp, img, lerp, textPainter } from '../engine/draw';
import { FRAME, WATCHING, drawFrame, drawWatching } from './people';
import { isDeer } from './deer';
import { FX, drawFx, drawRibbon } from './effects';
import { cutscene } from '../engine/cutscene';
import { startLoop } from '../engine/loop';
import {
  leaveGame,
  reportPlaying,
  reportProgress,
  reportScore,
  bestScore,
  onLevelPick,
  levelLabel,
} from '../engine/arcade';
import { INTRO_PAGES, LOSE_PAGE, WIN_PAGE } from './scenes';
import {
  DEER,
  GROUND,
  H,
  HEROES,
  LADDERS,
  LEVELS,
  MAX_METER,
  MAX_SCORE,
  RIGHT,
  ROSTER,
  SCALE,
  W,
  type FighterDef,
  type FightLevel,
} from './data';
import {
  BORIS_SLAP,
  STALE_AFTER,
  crackOf,
  linkName,
  newMatch,
  noPad,
  specialOf,
  stepMatch,
  type Fighter,
  type Match,
  type Pad,
  type Secret,
  type Shot,
} from './fight';
import {
  deerSize,
  drawBoris,
  drawFighter,
  drawPortrait,
  drawRunningDeer,
  drawShadow,
  headHeight,
  type Stance,
  type View,
} from './figures';
import { drawFinish, staging } from './finish';
import { t } from './i18n';
import { BARKS, GLAD, HER_GLAD, HER_OOPS, LINES, pick } from './lines';
import { drawRunners, resetRunners, updateRunners } from './runners';
import { duckMusic, setTune, tickMusic } from './music';
import { sfx } from './sfx';
import { stageIsPicture, stagePicture } from './stages';
import { BOARD_BG, VERSUS_BG } from './assets.js';

const BOARD_PICTURE = img(BOARD_BG),
  VERSUS_PICTURE = img(VERSUS_BG);

const canvas = canvasById('game');
const stage = byId('stage'),
  stick = byId('stick'),
  stickBase = byId('stick-base'),
  knob = byId('knob');
const ctx = context2d(canvas);

/** How much wider than W the picture may get, on the longest of phones. */
const WIDEST = 404;
/** What a long screen shows beyond the W of the game, at each side. */
let pad = 0;

/**
 * The picture is as wide as the screen it is on: a phone is longer than 16:9, and the game fills
 * it to both ends as a film would. Everything is still drawn on the same W in the middle; only
 * the backgrounds reach out over the extra at the sides.
 */
function fitView(): void {
  const shape = stage.clientHeight > 0 ? stage.clientWidth / stage.clientHeight : W / H;
  const wide = clamp(Math.round((H * shape) / 2) * 2, W, WIDEST);
  if (canvas.width !== wide * SCALE) canvas.width = wide * SCALE;
  pad = (wide - W) / 2;
  ctx.setTransform(SCALE, 0, 0, SCALE, pad * SCALE, 0);
  ctx.imageSmoothingEnabled = false;
}
fitView();
window.addEventListener('resize', fitView);
new ResizeObserver(fitView).observe(stage);
const drawText = textPainter(ctx);
const INK = '#1a1210';

const titleOverlay = byId('title'),
  selectOverlay = byId('select'),
  overOverlay = byId('over'),
  scoreLabel = byId('score');

/* ---------- the game's state ---------- */

type Phase = 'title' | 'intro' | 'select' | 'versus' | 'fight' | 'tally' | 'ending' | 'over';
let phase: Phase = 'title';
let level: FightLevel = LEVELS[0];
let introSeen = false;
/** Seconds since the page loaded, for everything that loops. */
let clock = 0;
/** Seconds in this phase. */
let phaseTime = 0;
let score = 0;
const bestStore = bestScore('narumble.best');
let bestSoFar = bestStore.read();

let hero: FighterDef = HEROES[0] ?? fail();
/** Who stands in the way, in order; the last one guards the hall. */
let ladder: FighterDef[] = [];
let rung = 0;
let match: Match | null = null;
let fightsWon = 0,
  finishers = 0;
/** Who the last match unlocked, for the tally. */
let newcomers: FighterDef[] = [];
/** Seconds the cracked-up banner still shows. */
let crackBanner = 0;
/** The player's hits in a row and how long the count still shows, and a word that pops up. */
let streak = 0,
  streakClock = 0;
let pop: { words: string; left: number } | null = null;
/** How stale the player's quick hits were a frame ago, to tell them the moment it happens. */
let staleBefore = 0;
/** What flashes up when the player finds one of the moves nobody is told about. */
const SECRET_NAMES: Record<Secret, string> = {
  slide: t('SLIDE!'),
  launch: t('LAUNCHER!'),
  break: t('GUARD BREAK!'),
  dive: t('DIVE!'),
};
/** What the last match was worth, line by line, for the tally. */
let tally: { label: string; points: number }[] = [];

function fail(): never {
  throw new Error('no fighters');
}

/* ---------- speech bubbles, ringside and other things on top of a fight ---------- */

interface Bubble {
  /** 0 and 1 are the fighters, 2 is Ariel at ringside and 3 is Arielle beside him. */
  who: 0 | 1 | 2 | 3;
  words: string;
  left: number;
}
let bubbles: Bubble[] = [];
/** Seconds Ariel and Arielle still cheer or wince. */
let cheer = 0,
  wince = 0;
/** Arielle's senbei on its way to the player's fighter: seconds flown, or -1. */
let snack = -1;
const SNACK_SECONDS = 0.8;
const ARIEL_X = W / 2 - 15,
  ARIELLE_X = W / 2 + 17,
  RINGSIDE_Y = GROUND - 15;

/** How many lines have been said, so the next one is a different one of its list. */
let said = 0;
/** Seconds of fighting since somebody last said something in the middle of a round. */
let quiet = 0;
const TAUNT_EVERY = 6.5;

/** One of a fighter's lines for a moment: the one in data.ts, or one of the extras. */
function line(def: FighterDef, when: 'hello' | 'win'): string {
  said += 1;
  return pick([def.says[when], ...(LINES[def.id]?.[when] ?? [])], said + rung);
}

function say(who: Bubble['who'], words: string, seconds = 1.6): void {
  bubbles = bubbles.filter((each) => each.who !== who);
  bubbles.push({ who, words, left: seconds });
}

/* ---------- the pad ---------- */

const held: Pad = noPad();
/** A and B pressed since the last frame, and "go on" (A, B, Enter or a tap on the screen). */
let pressedA = false,
  pressedB = false,
  pressedGo = false;

function press(key: keyof Pad, down: boolean): void {
  if (down && (key === 'a' || key === 'b')) {
    if (!held[key]) {
      if (key === 'a') pressedA = true;
      else pressedB = true;
      pressedGo = true;
    }
  }
  held[key] = down;
  if (key === 'a' || key === 'b') byId(key).classList.toggle('held', down);
  else stick.toggleAttribute(`data-${key}`, down);
}

/* ---------- haptics ---------- */

// Android browsers can buzz the phone. iOS cannot, but toggling a switch checkbox through its
// label gives the system's own light tick, which is all a web page can ask of an iPhone.
let ticker: HTMLLabelElement | null = null;
function tick(): void {
  if (ticker === null) {
    ticker = document.createElement('label');
    ticker.ariaHidden = 'true';
    ticker.style.display = 'none';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.setAttribute('switch', '');
    ticker.appendChild(box);
    document.head.appendChild(ticker);
  }
  ticker.click();
}
const touch = matchMedia('(pointer: coarse)').matches;
/** A short buzz. `pressed` says a finger is going down right now, which the iOS tick needs. */
function buzz(ms: number, pressed: boolean): void {
  if (!touch) return;
  if ('vibrate' in navigator) navigator.vibrate(ms);
  else if (pressed) tick();
}

/* ---------- starting things ---------- */

/** The phases where thumbs are on the buttons, so nothing else on the page should take a tap. */
function busy(at: Phase): boolean {
  return at !== 'title' && at !== 'select' && at !== 'over';
}

/** The joystick and the buttons float over the screen only while there is somebody to fight. */
function showControls(at: Phase): void {
  stage.toggleAttribute('data-fight', at === 'fight' && !paused);
}

/** The game is held still, with the way out showing. */
let paused = false;

/**
 * Stops everything where it is, or lets it go on. Paused, the arcade is told no round is on, so
 * its own buttons come back and one back is enough to leave.
 */
function setPaused(now: boolean): void {
  if (now === paused || (now && !busy(phase))) return;
  paused = now;
  byId('paused').hidden = !now;
  showControls(phase);
  for (const key of ['left', 'right', 'up', 'down', 'a', 'b'] as const) press(key, false);
  pressedA = false;
  pressedB = false;
  pressedGo = false;
  reportPlaying(!now);
  if (now) byId('resume').focus();
}

function setPhase(next: Phase): void {
  if (busy(next) !== busy(phase)) reportPlaying(busy(next));
  byId('pause').hidden = !busy(next);
  showControls(next);
  phase = next;
  phaseTime = 0;
  pressedGo = false;
  titleOverlay.hidden = next !== 'title';
  selectOverlay.hidden = next !== 'select';
  if (next === 'select') refreshSelect();
  overOverlay.hidden = next !== 'over';
}

function showScore(): void {
  scoreLabel.textContent = String(Math.floor(score)).padStart(6, '0');
}

/* ---------- how long a fight is ---------- */

const ROUNDS_KEY = 'narumble.rounds';
/** One round a fight unless best of three was asked for: a quick game is the usual one. */
let oneRound = true;
try {
  oneRound = localStorage.getItem(ROUNDS_KEY) !== '3';
} catch {
  // no storage: the quick game
}
const roundsButton = byId('rounds');
function showRounds(): void {
  roundsButton.textContent = oneRound ? t('1 ROUND') : t('BEST OF 3');
  roundsButton.setAttribute('aria-pressed', String(!oneRound));
}
roundsButton.addEventListener('click', () => {
  oneRound = !oneRound;
  sfx.pick();
  showRounds();
  try {
    localStorage.setItem(ROUNDS_KEY, oneRound ? '1' : '3');
  } catch {
    // it holds for this visit
  }
});
showRounds();

/* ---------- who can be picked ---------- */

const UNLOCK_KEY = 'narumble.unlocked';
/** The ids of the people won so far. #unlock in the address opens everyone, for testing. */
const unlocked = new Set<string>();
try {
  const kept: unknown = JSON.parse(localStorage.getItem(UNLOCK_KEY) ?? '[]');
  if (Array.isArray(kept)) for (const id of kept) if (typeof id === 'string') unlocked.add(id);
} catch {
  // no storage, or nonsense in it: start from the three everyone has
}
function canPick(def: FighterDef): boolean {
  return def.unlock === undefined || unlocked.has(def.id) || location.hash.includes('unlock');
}
/** Who beating this deer on this level opens up. */
const PRIZES: Record<string, string> = { twins: 'junior', oyabun: 'senbeimaru' };
function prizesFor(beaten: FighterDef): FighterDef[] {
  const ids: string[] = [];
  const prize = PRIZES[beaten.id];
  if (prize !== undefined) ids.push(prize);
  if (beaten.boss === true) {
    ids.push('svetlana');
    if (level === LEVELS[2]) ids.push('monk');
  }
  const won = HEROES.filter((each) => ids.includes(each.id) && !unlocked.has(each.id));
  for (const each of won) unlocked.add(each.id);
  if (won.length > 0) {
    try {
      localStorage.setItem(UNLOCK_KEY, JSON.stringify([...unlocked]));
    } catch {
      // they stay unlocked until the page is closed
    }
  }
  return won;
}

function pickFighter(def: FighterDef): void {
  fillScreen();
  hero = def;
  const stops = LADDERS[LEVELS.indexOf(level)] ?? LADDERS[0] ?? [];
  ladder = DEER.filter((each) => stops.includes(each.id));
  rung = 0;
  score = 0;
  fightsWon = 0;
  finishers = 0;
  showScore();
  sfx.pick();
  setPhase('versus');
}

function startFight(): void {
  const foe = ladder[rung] ?? hero;
  const climb = ladder.length > 1 ? rung / (ladder.length - 1) : 1;
  match = newMatch(hero, foe, level.skill + climb * 0.3, level.bite, oneRound ? 1 : 2);
  bubbles = [];
  cheer = 0;
  wince = 0;
  snack = -1;
  crackBanner = 0;
  streak = 0;
  streakClock = 0;
  pop = null;
  resetRunners();
  setPhase('fight');
}

/* ---------- a fight, frame by frame ---------- */

function hear(game: Match): void {
  const [player, cpu] = game.f;
  for (const event of game.events) {
    switch (event.type) {
      case 'round':
        sfx.round();
        if (game.round === 1) {
          say(0, line(player.def, 'hello'), 1.7);
          say(1, line(cpu.def, 'hello'), 1.7);
        } else snack = 0; // Arielle tosses the player's fighter a senbei between rounds
        break;
      case 'fight':
        sfx.fight();
        break;
      case 'swing':
        sfx.swing();
        break;
      case 'jump':
        sfx.jump();
        break;
      case 'guard':
        sfx.guard();
        break;
      case 'hit':
      case 'down':
        if (event.type === 'hit') sfx.hit();
        else sfx.down();
        if (event.side === 1) {
          cheer = 0.6;
          streak += 1;
          streakClock = 1.2;
        } else {
          wince = 0.6;
          streak = 0;
          // the player feels the ones that land on them
          buzz(event.type === 'down' ? 60 : 25, false);
        }
        break;
      case 'perfect':
        if (event.side === 0) pop = { words: t('PERFECT GUARD!'), left: 0.9 };
        break;
      case 'counter':
        if (event.side === 0) pop = { words: t('COUNTER!'), left: 0.9 };
        break;
      case 'link':
        if (event.side === 0) {
          if (event.name === 'heavy') pop = { words: t('HEAVY HIT!'), left: 0.9 };
          else if (event.name === 'juggle') pop = { words: t('JUGGLE!'), left: 0.9 };
          else if (event.name === 'upper') pop = { words: t('UPPERCUT!'), left: 0.9 };
          else if (event.name === 'slam') pop = { words: t('SLAM!'), left: 1.1 };
          else pop = { words: t('SWEEP!'), left: 0.9 };
          buzz(event.name === 'slam' ? 40 : 24, false);
        }
        break;
      case 'secret':
        if (event.side === 0) {
          pop = { words: SECRET_NAMES[event.move], left: 1.1 };
          buzz(30, false);
        }
        break;
      case 'special': {
        sfx.special();
        const by = event.side === 0 ? player : cpu;
        say(event.side, by.alt ? specialOf(by).name : by.def.says.shout, 1.1);
        break;
      }
      case 'finisher':
        sfx.finisher();
        break;
      case 'crack':
        // the cracker kicks in
        sfx.special();
        crackBanner = 1.8;
        say(1, cpu.def.crack?.say ?? '', 1.6);
        break;
      case 'crash':
        sfx.down();
        say(1, cpu.def.crack?.kind === 'always' ? cpu.def.crack.say : t('...ugh.'), 1.4);
        cheer = 0.8;
        break;
      case 'tag':
        say(1, t('MY TURN!'), 1.2);
        cheer = 0.8;
        break;
      case 'ko':
      case 'time': {
        sfx.ko();
        const won = game.roundWinner === 0 ? player : cpu;
        say(won.side, line(won.def, 'win'), 2.2);
        // Ariel's opinion of deer remains unchanged
        said += 1;
        // the two of them take it in turns to have the last word
        const hers = said % 2 === 0;
        if (won.side === 1) {
          say(2, pick(BARKS, said), 1.4);
          sfx.woof();
          if (hers) say(3, pick(HER_OOPS, said >> 1), 2);
        } else if (hers) say(3, pick(HER_GLAD, said >> 1), 1.8);
        else say(2, pick(GLAD, said >> 1), 1.6);
        break;
      }
    }
  }
  game.events.length = 0;
}

function endMatch(game: Match): void {
  const [player, cpu] = game.f;
  if (game.winner !== 0) {
    sfx.over();
    setPhase('ending');
    loseScene.start();
    return;
  }
  fightsWon += 1;
  reportProgress(fightsWon, ladder.length);
  const finished = game.finished;
  if (finished) finishers += 1;
  tally = [
    { label: t('MATCH WON'), points: 250 },
    {
      label: t('ENERGY LEFT'),
      points: Math.round((player.hp / player.def.energy) * 300),
    },
    { label: t('TIME LEFT'), points: Math.round(game.clock) * 5 },
  ];
  if (cpu.wins === 0) tally.push({ label: t('STRAIGHT ROUNDS'), points: 200 });
  if (finished) tally.push({ label: player.def.finisher.name, points: 300 });
  for (const line of tally) score += line.points;
  newcomers = prizesFor(cpu.def);
  if (newcomers.length > 0) sfx.pick();
  showScore();
  setPhase('tally');
}

function afterTally(): void {
  rung += 1;
  if (rung < ladder.length) setPhase('versus');
  else {
    sfx.win();
    setPhase('ending');
    winScene.start();
  }
}

function update(dt: number): void {
  // the fights have their tune, the last one has its own, and everything else has the calm one
  const fighting = phase === 'versus' || phase === 'fight' || phase === 'tally';
  setTune(fighting ? (ladder[rung]?.boss === true ? 'boss' : 'fight') : 'menu');
  duckMusic(paused);
  tickMusic();
  if (paused) return;
  clock += dt;
  phaseTime += dt;
  intro.update(dt);
  winScene.update(dt);
  loseScene.update(dt);
  for (const each of bubbles) each.left -= dt;
  bubbles = bubbles.filter((each) => each.left > 0);
  cheer = Math.max(0, cheer - dt);
  crackBanner = Math.max(0, crackBanner - dt);
  streakClock = Math.max(0, streakClock - dt);
  if (streakClock <= 0) streak = 0;
  if (pop !== null) {
    pop.left -= dt;
    if (pop.left <= 0) pop = null;
  }
  // the deer has seen the same quick hits once too often: say so, the moment it has
  const stale = phase === 'fight' && match !== null ? match.f[0].stale : 0;
  if (stale > STALE_AFTER && staleBefore <= STALE_AFTER)
    pop = { words: t('MIX IT UP!'), left: 1.3 };
  staleBefore = stale;
  updateRunners(dt, phase === 'fight' && match !== null && match.phase === 'fight');
  wince = Math.max(0, wince - dt);
  if (phase === 'versus') {
    if ((pressedGo && phaseTime > 0.4) || phaseTime > 3) startFight();
  } else if (phase === 'fight' && match !== null) {
    const pad: Pad = { ...held, a: pressedA, b: pressedB };
    stepMatch(match, pad, dt);
    hear(match);
    // now and then, in a quiet moment, one of them has something to say
    quiet = match.phase === 'fight' && bubbles.length === 0 ? quiet + dt : 0;
    if (quiet >= TAUNT_EVERY) {
      quiet = 0;
      said += 1;
      const who = said % 2 === 0 ? 0 : 1;
      const taunts = LINES[match.f[who].def.id]?.taunt ?? [];
      if (taunts.length > 0) say(who, pick(taunts, said >> 1), 1.5);
    }
    if (snack >= 0) {
      snack += dt;
      if (snack >= SNACK_SECONDS) {
        snack = -1;
        const [player] = match.f;
        player.meter = Math.min(MAX_METER, player.meter + 1);
        sfx.snack();
      }
    }
    if (match.phase === 'end') endMatch(match);
  } else if (phase === 'tally') {
    if ((pressedGo && phaseTime > 0.6) || phaseTime > (newcomers.length > 0 ? 5 : 3.2))
      afterTally();
  }
  pressedA = false;
  pressedB = false;
  pressedGo = false;
}

/* ---------- drawing ---------- */

function box(colour: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = INK;
  ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, Math.round(w) + 2, Math.round(h) + 2);
  ctx.fillStyle = colour;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function senbei(x: number, y: number, full: boolean): void {
  drawFx(ctx, FX.senbei, x, y, 8, full ? 1 : 0.3);
}

/** Words in a speech bubble, in at most two lines, with its tail at (x, y). */
function bubble(words: string, x: number, y: number): void {
  const size = 5;
  ctx.font = `${String(size)}px "Press Start 2P",monospace`;
  let lines = [words];
  if (ctx.measureText(words).width > 96) {
    const parts = words.split(' ');
    let best = 1,
      gap = Infinity;
    for (let cut = 1; cut < parts.length; cut++) {
      const lean = Math.abs(
        parts.slice(0, cut).join(' ').length - parts.slice(cut).join(' ').length,
      );
      if (lean < gap) {
        gap = lean;
        best = cut;
      }
    }
    if (parts.length > 1) lines = [parts.slice(0, best).join(' '), parts.slice(best).join(' ')];
  }
  const wide = Math.ceil(Math.max(...lines.map((line) => ctx.measureText(line).width))) + 8;
  const tall = lines.length * (size + 3) + 5;
  const left = clamp(Math.round(x - wide / 2), 2, W - wide - 2);
  const top = Math.max(30, Math.round(y - tall - 5));
  box('#fffdf4', left, top, wide, tall);
  ctx.fillStyle = INK;
  ctx.fillRect(Math.round(x) - 2, top + tall, 5, 3);
  ctx.fillStyle = '#fffdf4';
  ctx.fillRect(Math.round(x) - 1, top + tall - 1, 3, 3);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = INK;
  lines.forEach((line, at) => {
    ctx.fillText(line, left + 4, top + 4 + at * (size + 3));
  });
}

/** How much bigger the fight is drawn than the world is, and the height that stays put. */
const ZOOM = 1.25,
  ZOOM_Y = GROUND + 14;
/** Fills the screen with a picture painted for a narrower one, losing a little top and bottom. */
function drawCover(picture: HTMLImageElement): void {
  const wide = W + pad * 2;
  const tall = (picture.naturalWidth * H) / wide;
  ctx.drawImage(
    picture,
    0,
    (picture.naturalHeight - tall) / 2,
    picture.naturalWidth,
    tall,
    -pad,
    0,
    wide,
    H,
  );
}

/**
 * A painted place, made to reach both ends of a long screen. It grows about the line the feet
 * stand on, so the floor stays under them and only some sky is lost.
 */
function drawPlace(picture: CanvasImageSource): void {
  const grow = (W + pad * 2) / W,
    floor = zoomY(GROUND);
  ctx.drawImage(picture, -pad, floor - floor * grow, W * grow, H * grow);
}

const zoomX = (x: number): number => (x - W / 2) * ZOOM + W / 2;
/** How far down the screen the whole fight is moved on a place with a finished picture. */
const PICTURE_DROP = 12;
let drop = 0;
const zoomY = (y: number): number => (y - ZOOM_Y) * ZOOM + ZOOM_Y + drop;

function viewOf(me: Fighter): View {
  return {
    def: me.def,
    x: me.x,
    y: GROUND - me.y,
    face: me.face,
    pose: me.state,
    t: me.t,
    clock,
    front: me.armor > 0,
    air: me.air >= 0 && me.t < me.air + 0.25,
    chain: me.chain,
    move: me.move,
    riposte: me.riposte,
    link: linkName(me),
    dashing: me.dash > 0,
    perfect: me.state === 'guard' && me.counter > 0,
    lift: me.y,
    cracked: crackOf(me),
    special: specialOf(me),
  };
}

/** How long the name of a move stays big after it is called. */
const POP_SETTLED = 0.72;
const CALM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const HEAVY_GOLD = '#ffd257',
  HOT = '#ff7a4a',
  COOL = '#9fe8ff';

/** How far the picture is knocked about just now, by the big hits that have just landed. */
function shaking(game: Match): [number, number] {
  if (CALM) return [0, 0];
  let most = 0;
  for (const spark of game.sparks) {
    if (spark.big === undefined || spark.t > 0.3) continue;
    const hard = spark.big === 'slam' || spark.big === 'break' || spark.big === 'dive' ? 5 : 3;
    most = Math.max(most, hard * (1 - spark.t / 0.3));
  }
  return [Math.sin(clock * 97) * most, Math.cos(clock * 131) * most * 0.7];
}

/** Lines flying out from where a big hit landed, between the angles `from` and `to`. */
function rays(
  x: number,
  y: number,
  grow: number,
  colour: string,
  count: number,
  from: number,
  to: number,
  far: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = colour;
  ctx.globalAlpha = clamp(1.2 - grow, 0, 1);
  for (let each = 0; each < count; each++) {
    const turn = from + ((to - from) * (each + 0.5)) / count + Math.sin(each * 7.3) * 0.12;
    const long = far * (0.55 + 0.45 * Math.abs(Math.sin(each * 3.1)));
    ctx.save();
    ctx.rotate(turn);
    ctx.fillRect(6 + grow * long * 0.7, -1, long * (0.35 + grow * 0.4), each % 2 === 0 ? 2 : 1);
    ctx.restore();
  }
  ctx.restore();
}

/** The show a named hit or a secret move puts on where it lands: each has its own. */
function drawImpact(
  spark: Match['sparks'][number],
  big: NonNullable<Match['sparks'][number]['big']>,
): void {
  const grow = clamp(spark.t / 0.5, 0, 1),
    fade = 1 - grow,
    way = spark.way ?? 1,
    x = spark.x,
    y = GROUND - spark.y;
  // a blink of white over everything, on the frame it lands
  if (spark.t < 0.07 && !CALM) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-80, -40, W + 160, H + 80);
  }
  switch (big) {
    case 'heavy':
    case 'break':
      // a shock ring, and lines thrown the way the blow went
      drawFx(ctx, FX.shock, x, y, 34 + grow * 40, fade, way);
      rays(x, y, grow, big === 'break' ? COOL : HEAVY_GOLD, 9, -0.9, 0.9, 46 * way);
      drawFx(ctx, FX.star + 2, x + way * 6, y, 26 + grow * 14, fade);
      break;
    case 'upper':
    case 'launch':
    case 'juggle':
      // a pillar of strokes going up, with stars rising off it
      for (let each = 0; each < 3; each++)
        drawFx(
          ctx,
          FX.rising,
          x + (each - 1) * 9,
          y - 8 - grow * (26 + each * 12),
          30 + each * 8,
          fade,
          way,
        );
      rays(x, y, grow, big === 'juggle' ? COOL : HEAVY_GOLD, 7, -2.3, -0.85, 52);
      for (let each = 0; each < 3; each++)
        drawFx(
          ctx,
          FX.star + (each % 3),
          x + (each - 1) * 14,
          y - 14 - grow * (30 + each * 10),
          12,
          fade,
        );
      break;
    case 'slam':
    case 'dive':
      // down into the floor: a ring of dust thrown out, a cross, and lines along the ground
      drawFx(ctx, FX.landing, x, GROUND - 4, 46 + grow * 60, fade);
      drawFx(ctx, FX.cross, x, y, 40 + grow * 20, fade, way);
      rays(x, GROUND - 3, grow, HOT, 6, -0.35, 0.05, 60);
      rays(x, GROUND - 3, grow, HOT, 6, Math.PI - 0.05, Math.PI + 0.35, 60);
      drawFx(ctx, FX.star + 2, x, y, 30 + grow * 20, fade);
      break;
    case 'sweep':
    case 'slide':
      // low and along the ground: dust kicked up in a row, and a long flat slash
      for (let each = 0; each < 4; each++)
        drawFx(
          ctx,
          FX.dust + Math.min(2, Math.floor(grow * 3)),
          x - way * (each * 11 - grow * 10),
          GROUND - 6 - each * 1.5 * grow,
          20 + each * 3,
          fade,
        );
      drawFx(ctx, FX.slash, x, GROUND - 10, 44 + grow * 16, fade, way);
      rays(x, GROUND - 8, grow, HEAVY_GOLD, 5, -0.5, 0.1, 44 * way);
      break;
  }
  ctx.globalAlpha = 1;
}

/** The white stroke in front of a person's second and third hits, counter and secret moves. */
function drawStroke(view: View): void {
  if (view.def.sheet === undefined) return;
  const { t, face, x, y } = view;
  const draw = (at: number, from: number, dx: number, dy: number, size: number): void => {
    const grow = (t - from) / 0.2;
    if (grow >= 0 && grow < 1) drawFx(ctx, at, x + face * dx, y - dy, size, 1 - grow * grow, face);
  };
  if (view.pose === 'jump' && view.move === 'dive') {
    drawFx(ctx, FX.falling, x - face * 8, y - 30, 30, 0.8, face);
    return;
  }
  if (view.pose !== 'hit') return;
  if (view.move === 'launch') draw(FX.rising, 0.08, 14, 26, 36);
  else if (view.move === 'break') draw(FX.shock, 0.22, 22, 20, 30);
  else if (view.move === 'slide') return;
  else if (view.riposte === true) draw(FX.cross, 0.08, 20, 22, 30);
  else if (view.link === 'heavy') draw(FX.shock, 0.12, 22, 20, 30);
  else if (view.link === 'upper' || view.link === 'juggle') draw(FX.rising, 0.08, 14, 26, 36);
  else if (view.link === 'slam') draw(FX.cross, 0.12, 22, 26, 40);
  else if (view.link === 'sweep') draw(FX.dust, 0.06, 16, 6, 30);
  else if (view.chain === 1) draw(FX.slash, 0.06, 18, 20, 28);
  else if (view.chain === 2) draw(FX.cross, 0.08, 22, 22, 34);
}

/** Three senbei going round a dizzy head. */
function dizzyRing(x: number, y: number): void {
  drawFx(ctx, FX.dizzy + (Math.floor(clock * 8) % 4), x, y, 26);
}

function drawShot(each: Shot): void {
  const y = GROUND - each.y;
  switch (each.kind) {
    case 'cracker':
      senbei(Math.round(each.x), Math.round(y), true);
      break;
    case 'fur':
      drawFx(ctx, FX.fur, each.x, y + Math.sin(each.t * 6) * 2, 22 + Math.sin(each.t * 9) * 2);
      break;
    case 'ring':
      for (let wave = 0; wave < 3; wave++) {
        const x = Math.round(each.x - Math.sign(each.vx) * wave * 5);
        ctx.fillStyle = wave === 0 ? '#ffd257' : '#ffe9a0';
        ctx.fillRect(x, GROUND - 12 + wave * 3, 2, 12 - wave * 3);
      }
      break;
    case 'mate': {
      // one of the pack, galloping through
      const def = each.owner === 1 ? match?.f[1].def : undefined;
      drawShadow(ctx, each.x, GROUND, 13);
      drawRunningDeer(
        ctx,
        def !== undefined && isDeer(def.id) ? def.id : 'doe',
        each.x,
        GROUND,
        each.face,
        clock,
      );
      if (each.t < 0.5 && Math.floor(clock * 10) % 2 === 0)
        drawText('!', each.face === 1 ? 36 : W - 36, GROUND - 44, '#ff7a6a', 8, 'center');
      break;
    }
    case 'boris': {
      const slapping = each.t >= BORIS_SLAP - 0.08 && each.t < BORIS_SLAP + 0.3;
      ctx.globalAlpha = clamp(Math.min(each.t / 0.15, (each.life - each.t) / 0.15), 0, 1);
      drawShadow(ctx, each.x, GROUND, 12);
      drawBoris(ctx, each.x, GROUND, each.face, slapping);
      ctx.globalAlpha = 1;
      if (each.t < BORIS_SLAP && Math.floor(clock * 10) % 2 === 0)
        drawText('!', each.x, GROUND - 78, '#ff7a6a', 8, 'center');
      break;
    }
  }
}

function drawRingside(game: Match): void {
  const beat = Math.floor(clock * 6) % 2 === 0;
  const hop = cheer > 0 && beat ? 2 : 0;
  const woofing = bubbles.some((each) => each.who === 2);
  let him: number = WATCHING.watch,
    her: number = WATCHING.watch;
  if (woofing) {
    him = WATCHING.woof;
    her = WATCHING.woof;
  } else if (wince > 0) {
    him = WATCHING.wince;
    her = WATCHING.wince;
  } else if (cheer > 0) {
    him = beat ? WATCHING.cheer : WATCHING.clap;
    her = beat ? WATCHING.clap : WATCHING.cheer;
  } else if (snack >= 0) her = WATCHING.cheer;
  else if (game.phase === 'finisher') {
    him = WATCHING.amazed;
    her = WATCHING.amazed;
  }
  drawWatching(ctx, 0, him, ARIEL_X, RINGSIDE_Y - hop);
  drawWatching(ctx, 1, her, ARIELLE_X, RINGSIDE_Y - (cheer > 0 ? 2 - hop : 0));
  // a low fence they lean on, which is also where the picture of them stops
  const left = ARIEL_X - 26,
    wide = ARIELLE_X - ARIEL_X + 52;
  box('#3a2414', left - 1, RINGSIDE_Y - 5, wide + 2, 13);
  box('#a8703a', left, RINGSIDE_Y - 4, wide, 4);
  box('#8a5a2c', left, RINGSIDE_Y + 1, wide, 6);
  box('#c98a48', left, RINGSIDE_Y - 4, wide, 1);
  for (const post of [left + 2, left + wide / 2 - 2, left + wide - 6]) {
    box('#3a2414', post - 1, RINGSIDE_Y - 7, 6, 21);
    box('#a8703a', post, RINGSIDE_Y - 6, 4, 19);
  }
  if (snack >= 0) {
    const [player] = game.f;
    const along = clamp(snack / SNACK_SECONDS, 0, 1);
    senbei(
      Math.round(lerp(ARIELLE_X, player.x, along)),
      Math.round(lerp(RINGSIDE_Y - 30, GROUND - 24, along) - Math.sin(along * Math.PI) * 26),
      true,
    );
  }
}

function drawBars(game: Match): void {
  const wide = 106;
  for (const me of game.f) {
    const part = clamp(me.hp / me.def.energy, 0, 1);
    const left = me.side === 0 ? 8 : W - 8 - wide;
    box('#3a2a20', left, 6, wide, 7);
    const fill = Math.round(wide * part);
    if (fill > 0) {
      ctx.fillStyle = part > 0.3 ? '#ffd257' : '#ff7a6a';
      ctx.fillRect(me.side === 0 ? left : left + wide - fill, 6, fill, 7);
      ctx.fillStyle = '#ffffff66';
      ctx.fillRect(me.side === 0 ? left : left + wide - fill, 6, fill, 2);
    }
    drawText(
      me.def.name,
      me.side === 0 ? 8 : W - 8,
      16,
      '#fff3dc',
      6,
      me.side === 0 ? 'left' : 'right',
    );
    for (let each = 0; each < MAX_METER; each++)
      senbei(me.side === 0 ? 11 + each * 8 : W - 11 - each * 8, 30, me.meter >= each + 1);
    for (let each = 0; each < game.toWin; each++) {
      const x = me.side === 0 ? 121 - each * 8 : W - 121 + each * 8;
      drawFx(ctx, me.wins > each ? FX.coin : FX.coinEmpty, x, 19, 7);
    }
  }
  const [, deer] = game.f;
  // the rest of the pack, as hoof pips, and what the deer is cracked up on
  const pack = deer.def.pack ?? 1;
  for (let each = 1; each < pack; each++)
    box(deer.mates > each ? '#9fe07a' : '#3a2a20', W - 40 - each * 7, 28, 4, 4);
  const kind = crackOf(deer);
  if (kind !== null && deer.def.crack !== undefined && Math.floor(clock * 4) % 2 === 0)
    drawText(deer.def.crack.name, W - 8, 37, '#ff7a6a', 5, 'right');
  drawText(String(Math.ceil(game.clock)).padStart(2, '0'), W / 2, 5, '#fff3dc', 8, 'center');
}

function banner(words: string, y: number, colour: string, size: number): void {
  drawText(words, W / 2, y, colour, size, 'center');
}

function drawFight(game: Match): void {
  const [player, cpu] = game.f;
  // the fight is seen from close up: everything in the scene is drawn ZOOM times its size
  // a finished background fills the screen as painted, with the fight lower down on its floor
  const painted = stageIsPicture(cpu.def.stage);
  drop = painted ? PICTURE_DROP : 0;
  if (painted) drawPlace(stagePicture(cpu.def.stage));
  ctx.save();
  const [shakeX, shakeY] = shaking(game);
  ctx.translate(W / 2 + shakeX, ZOOM_Y + drop + shakeY);
  ctx.scale(ZOOM, ZOOM);
  ctx.translate(-W / 2, -ZOOM_Y);
  if (!painted) ctx.drawImage(stagePicture(cpu.def.stage), 0, 0, W, H);
  drawRingside(game);

  let views: [View, View] = [viewOf(player), viewOf(cpu)];
  let hidden: [boolean, boolean] = [player.gone, cpu.gone];
  const won = game.roundWinner === 1 ? cpu : player,
    lost = game.roundWinner === 1 ? player : cpu;
  if (game.phase === 'finisher') {
    const s = staging(won.def.finisher.kind, game.t, won.x, lost.x);
    const a: View = { ...viewOf(won), x: s.ax, pose: s.apose, face: s.aface, t: game.t };
    const v: View = {
      ...viewOf(lost),
      x: s.vx,
      y: GROUND - s.vlift,
      pose: s.vpose,
      face: s.vface,
      t: game.t,
    };
    views = won.side === 0 ? [a, v] : [v, a];
    hidden = won.side === 0 ? [false, s.vhidden] : [s.vhidden, false];
  }
  // the rest of a pack waits its turn at the edge, behind
  if (game.phase !== 'finisher')
    for (let each = 1; each < cpu.mates; each++) {
      const x = RIGHT + 10 - each * 12;
      drawShadow(ctx, x, GROUND - 5, 12);
      drawFighter(ctx, {
        def: cpu.def,
        x,
        y: GROUND - 5,
        face: -1,
        pose: 'idle',
        t: 0,
        clock: clock + each * 0.3,
        // the gang's other two have a look of their own: the tall one and the round one
        ...(cpu.def.id === 'gang' ? { look: 9 + each } : {}),
      });
    }
  // whoever is swinging is drawn on top
  const order: (0 | 1)[] = cpu.state === 'hit' || cpu.state === 'special' ? [0, 1] : [1, 0];
  for (const side of order) {
    const view = views[side];
    if (hidden[side]) continue;
    drawShadow(ctx, view.x, GROUND, view.def.body === 'human' ? 10 : 15 * deerSize(view.def));
    drawFighter(ctx, view);
    if (view.pose === 'dizzy') dizzyRing(view.x, view.y - headHeight(view.def) - 4);
  }
  for (const each of game.shots) drawShot(each);
  // a ring light switched on: its burst, over whoever is in front of it
  for (const each of game.f) {
    const lit = each.t - each.def.special.startup;
    if (each.state !== 'special' || each.def.special.kind !== 'dazzle' || lit < 0 || lit > 0.4)
      continue;
    ctx.globalAlpha = clamp(1 - lit / 0.4, 0, 1);
    drawFrame(ctx, 'isabelle', FRAME.glare, each.x + each.face * 26, GROUND, each.face, 0.9);
    ctx.globalAlpha = 1;
  }
  for (const spark of game.sparks) {
    const grow = spark.t / 0.4;
    const y = GROUND - spark.y;
    if (spark.big !== undefined) drawImpact(spark, spark.big);
    if (spark.kind === 'star')
      drawFx(ctx, FX.star + Math.min(2, Math.floor(grow * 3)), spark.x, y, 12 + grow * 12);
    else if (spark.kind === 'sneeze') {
      const r = 3 + grow * 7;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(spark.x - r), Math.round(y) - 1, Math.round(r * 2), 2);
      ctx.fillRect(Math.round(spark.x) - 1, Math.round(y - r), 2, Math.round(r * 2));
    } else if (spark.kind === 'guard')
      drawFx(ctx, FX.shield, spark.x, y, 14 + grow * 6, 1 - grow * 0.5);
    else if (spark.kind === 'flash') drawFx(ctx, FX.flash, spark.x, y, 20 + grow * 16, 1 - grow);
    else
      drawFx(
        ctx,
        FX.dust + Math.min(2, Math.floor(grow * 3)),
        spark.x,
        y - 5 - grow * 3,
        22 + grow * 10,
        1 - grow * 0.6,
      );
  }
  for (const side of order) if (!hidden[side]) drawStroke(views[side]);
  if (game.phase === 'finisher')
    drawFinish(ctx, won.def.finisher.kind, game.t, won.x, lost.x, clock, won.def);
  ctx.restore();

  // the marathon passes between the fight and the camera
  drawRunners(ctx);
  drawBars(game);
  for (const each of bubbles) {
    if (each.who === 2) bubble(each.words, zoomX(ARIEL_X - 4), zoomY(RINGSIDE_Y - 50));
    else if (each.who === 3) bubble(each.words, zoomX(ARIELLE_X + 6), zoomY(RINGSIDE_Y - 62));
    else {
      const view = views[each.who];
      if (!hidden[each.who])
        bubble(
          each.words,
          zoomX(view.x),
          zoomY(view.y - headHeight(view.def)) - (each.who === 1 ? 16 : 2),
        );
    }
  }

  const blink = Math.floor(clock * 4) % 2 === 0;
  switch (game.phase) {
    case 'intro':
      if (game.t < 1.05) {
        drawRibbon(ctx, 0, W / 2, 49, 150);
        banner(t('ROUND {n}', { n: game.round }), 42, '#ffd257', 12);
      } else banner(t('FIGHT!'), 40, '#ff7a6a', 16);
      break;
    case 'dizzy':
      banner(t('FINISH IT!'), 54, '#ff7a6a', 12);
      if (won.side === 0 && blink) banner(t('PRESS B'), 72, '#ffd257', 8);
      break;
    case 'finisher':
      banner(won.def.finisher.name, 46, '#ffd257', 10);
      break;
    case 'ko':
      if (game.clock <= 0) banner(t('TIME!'), 54, '#ffd257', 14);
      else if (!game.finished) banner(t('DOWN!'), 54, '#ffd257', 14);
      banner(
        won.side === 0
          ? t('YOU WIN THE ROUND')
          : t('{name} WINS THE ROUND', { name: won.def.name }),
        76,
        '#fff3dc',
        6,
      );
      break;
    case 'fight':
      if (streak >= 2) drawText(t('{n} HITS!', { n: streak }), 8, 46, '#ffd257', 8, 'left');
      if (pop !== null) {
        // the name of the move slams in big, then settles and blinks out
        const fresh = pop.left > POP_SETTLED;
        if (fresh || pop.left > 0.25 || Math.floor(clock * 14) % 2 === 0) {
          drawText(pop.words, W / 2 + 1, fresh ? 53 : 59, INK, fresh ? 16 : 11, 'center');
          drawText(
            pop.words,
            W / 2,
            fresh ? 52 : 58,
            fresh ? '#ffffff' : '#ffd257',
            fresh ? 16 : 11,
            'center',
          );
        }
      }
      if (crackBanner > 0 && cpu.def.crack !== undefined) {
        banner(t('CRACKED UP!'), 46, '#ff7a6a', 10);
        banner(cpu.def.crack.name, 62, '#ffd257', 8);
      }
      break;
    case 'end':
      break;
  }
}

function drawBig(def: FighterDef, x: number, face: 1 | -1, pose: Stance, look?: number): void {
  ctx.save();
  ctx.translate(x, 140);
  ctx.scale(1.8, 1.8);
  drawShadow(ctx, 0, 0, 14);
  drawFighter(ctx, {
    def,
    x: 0,
    y: 0,
    face,
    pose,
    t: 0,
    clock,
    ...(look === undefined ? {} : { look }),
  });
  ctx.restore();
}

function drawVersus(): void {
  const foe = ladder[rung] ?? hero;
  drawCover(VERSUS_PICTURE);
  const slide = clamp(phaseTime / 0.35, 0, 1);
  drawBig(hero, lerp(-40, 66, slide), 1, 'idle');
  for (let each = (foe.pack ?? 1) - 1; each >= 0; each--)
    drawBig(
      foe,
      lerp(W + 40, W - 66, slide) + each * 22 - ((foe.pack ?? 1) - 1) * 8,
      -1,
      'idle',
      foe.id === 'gang' && each > 0 ? 9 + each : undefined,
    );
  box('#1c2a14', -pad, 0, W + pad * 2, 24);
  drawText(
    rung === ladder.length - 1
      ? t('THE FINAL BOSS')
      : t('FIGHT {n} OF {of}', { n: rung + 1, of: ladder.length }),
    W / 2,
    4,
    '#ffd257',
    7,
    'center',
  );
  drawText(foe.stageName, W / 2, 14, '#fff3dc', 5, 'center');
  box('#1c2a14', -pad, 146, W + pad * 2, 34);
  drawText(hero.name, 8, 152, '#ffd257', 7, 'left');
  drawText(
    foe.pack === undefined ? foe.name : `${foe.name} x${String(foe.pack)}`,
    W - 8,
    152,
    '#ffd257',
    7,
    'right',
  );
  drawText(hero.special.name, 8, 165, '#fff3dc', 5, 'left');
  drawText(foe.crack?.name ?? foe.special.name, W - 8, 165, '#fff3dc', 5, 'right');
}

function drawTally(): void {
  if (match !== null) drawFight(match);
  ctx.fillStyle = '#0b1408cc';
  ctx.fillRect(40, 36, W - 80, 118);
  drawText(t('YOU WIN!'), W / 2, 44, '#ffd257', 12, 'center');
  tally.forEach((line, at) => {
    if (phaseTime < 0.3 + at * 0.25) return;
    drawText(line.label, 52, 66 + at * 12, '#fff3dc', 5, 'left');
    drawText(`+${String(line.points)}`, W - 52, 66 + at * 12, '#ffd257', 5, 'right');
  });
  if (newcomers.length > 0) {
    drawFx(ctx, FX.rosette, 30, 126, 22);
    drawFx(ctx, FX.rosette, W - 30, 126, 22);
  }
  if (newcomers.length > 0 && Math.floor(clock * 4) % 2 === 0)
    drawText(
      t('NEW FIGHTER: {name}!', { name: newcomers.map((each) => each.name).join(' + ') }),
      W / 2,
      124,
      '#9fe07a',
      6,
      'center',
    );
  drawText(
    rung === ladder.length - 1
      ? t('TO THE GREAT BUDDHA!')
      : t('NEXT: {name}', { name: (ladder[rung + 1] ?? hero).name }),
    W / 2,
    136,
    '#ffb7a8',
    6,
    'center',
  );
}

/** Everyone in every pose, at #cast in the address: for checking the drawings. */
const CAST: readonly Stance[] = [
  'idle',
  'walk',
  'guard',
  'hit',
  'hurt',
  'down',
  'dizzy',
  'win',
  'special',
];
function drawCast(): void {
  ctx.fillStyle = '#8a94a8';
  ctx.fillRect(-pad, 0, W + pad * 2, H);
  const page = Number(/\d/.exec(location.hash)?.[0] ?? '1') - 1;
  ROSTER.slice(page * 5, page * 5 + 5).forEach((def, row) => {
    CAST.forEach((pose, column) => {
      drawFighter(ctx, {
        def,
        x: 16 + column * 30,
        y: 34 + row * 36,
        face: 1,
        pose,
        t: 0.12,
        clock,
      });
    });
  });
}

function draw(): void {
  if (location.hash.startsWith('#cast')) {
    drawCast();
    return;
  }
  if (phase === 'versus') drawVersus();
  else if (phase === 'tally') drawTally();
  else if (match !== null && (phase === 'fight' || phase === 'ending' || phase === 'over'))
    drawFight(match);
  else {
    // behind the title and the fighter-select screen: the tournament board
    drawCover(BOARD_PICTURE);
  }
  if (phase === 'select') drawPortraits();
}

/* ---------- the fighter-select screen ---------- */

const portraits: { def: FighterDef; ctx: CanvasRenderingContext2D }[] = [];
const PORTRAIT_W = 64,
  PORTRAIT_H = 60;

const HINT = t('Everyone has one special and one silly finishing move.');
const cards: { def: FighterDef; name: HTMLElement; move: HTMLElement; button: HTMLElement }[] = [];

function buildSelect(): void {
  const grid = byId('fighters'),
    about = byId('about');
  for (const def of HEROES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fighter';
    const picture = document.createElement('canvas');
    picture.width = PORTRAIT_W * SCALE;
    picture.height = PORTRAIT_H * SCALE;
    const pictureCtx = context2d(picture);
    pictureCtx.imageSmoothingEnabled = false;
    pictureCtx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    portraits.push({ def, ctx: pictureCtx });
    const name = document.createElement('span');
    const move = document.createElement('small');
    for (const piece of [picture, name, move]) button.appendChild(piece);
    cards.push({ def, name, move, button });
    const tell = (): void => {
      about.textContent = canPick(def) ? def.about : t('LOCKED. {how}.', { how: def.unlock ?? '' });
    };
    button.addEventListener('pointerenter', tell);
    button.addEventListener('focus', tell);
    button.addEventListener('click', () => {
      if (phase !== 'select') return;
      if (canPick(def)) pickFighter(def);
      else {
        tell();
        sfx.guard();
      }
    });
    grid.appendChild(button);
  }
  about.textContent = HINT;
}

/** Shows who is still locked, each time the fighter-select screen comes up. */
function refreshSelect(): void {
  for (const { def, name, move, button } of cards) {
    const open = canPick(def);
    button.classList.toggle('locked', !open);
    name.textContent = open ? def.name : '???';
    move.textContent = open ? def.special.name : (def.unlock ?? '');
  }
  byId('about').textContent = HINT;
}

function drawPortraits(): void {
  for (const { def, ctx: pictureCtx } of portraits) {
    pictureCtx.globalCompositeOperation = 'source-over';
    pictureCtx.clearRect(0, 0, PORTRAIT_W, PORTRAIT_H);
    drawPortrait(pictureCtx, def, PORTRAIT_W / 2, PORTRAIT_H - 2, clock);
    if (canPick(def)) continue;
    // someone still to be won: only their shape
    pictureCtx.globalCompositeOperation = 'source-atop';
    pictureCtx.fillStyle = '#0b1408';
    pictureCtx.fillRect(0, 0, PORTRAIT_W, PORTRAIT_H);
  }
}

/* ---------- the end: the cutscenes and the game-over panel ---------- */

function rank(won: boolean): string {
  if (won) return finishers === ladder.length ? t('GRAND CHAMPION OF NARA') : t('CHAMPION OF NARA');
  if (fightsWon === 0) return t('OUT IN THE FIRST ROUND');
  return t('SO CLOSE TO THE BUDDHA');
}

function showPanel(won: boolean): void {
  const base = score;
  score = Math.min(MAX_SCORE, Math.round(base * level.m));
  reportScore(score);
  if (score > bestSoFar) {
    bestSoFar = score;
    bestStore.save(bestSoFar);
  }
  byId('verdict').innerHTML = won ? t('PURIFIED AT<br>TODAIJI!') : t('KNOCKED OUT!');
  byId('final').textContent = String(score);
  byId('rank').textContent = rank(won);
  byId('stats').innerHTML = t(
    'FIGHTS WON {won} OF {of} &middot; FINISHING MOVES {moves} &middot; BEST {best}',
    { won: fightsWon, of: ladder.length, moves: finishers, best: bestSoFar },
  );
  byId('mode').textContent = levelLabel(level, base);
  showScore();
  setPhase('over');
}

const intro = cutscene({
  pages: INTRO_PAGES,
  label: t('Ariel and Arielle in Nara'),
  onPage: () => {
    sfx.page();
  },
  onEnd: () => {
    introSeen = true;
    setPhase('select');
  },
});
const winScene = cutscene({
  pages: [WIN_PAGE],
  label: t('Ariel and Arielle at Todaiji'),
  onPage: () => {
    sfx.page();
  },
  onEnd: () => {
    showPanel(true);
  },
});
const loseScene = cutscene({
  pages: [LOSE_PAGE],
  label: t('Ariel and Arielle, out of senbei'),
  onPage: () => {
    sfx.page();
  },
  onEnd: () => {
    showPanel(false);
  },
});

/* ---------- input ---------- */

// Thumbs hammering the console must not zoom the page, open a menu or start a drag: a second
// finger landing is a pinch to iOS, a held thumb is a long press to everything.
for (const type of ['gesturestart', 'gesturechange', 'contextmenu', 'dragstart', 'selectstart'])
  document.addEventListener(type, (event) => {
    event.preventDefault();
  });
document.addEventListener(
  'touchmove',
  (event) => {
    if (busy(phase)) event.preventDefault();
  },
  { passive: false },
);

for (const key of ['a', 'b'] as const) {
  const button = byId(key);
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    unlockAudio();
    buzz(key === 'a' ? 12 : 22, true);
    press(key, true);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const)
    button.addEventListener(type, () => {
      press(key, false);
    });
}

// The joystick. A thumb anywhere on the left-hand side steers at once, by where it is from the
// middle of the base: no drag is needed to start moving, and the smallest lean past the dead
// middle counts. It is read on every pointer event, not once a frame, and left or right also
// answers a little off the straight line, so a diagonal is both at once.
/** How far from the middle nothing happens, as a share of the base's radius, and how far the
 * knob travels, as a percentage of its own width. */
const STICK_DEAD = 0.16,
  STICK_THROW = 68;
let steering: number | null = null;

function steer(event: PointerEvent | null): void {
  let x = 0,
    y = 0;
  if (event !== null) {
    const base = stickBase.getBoundingClientRect();
    const radius = Math.max(1, Math.min(base.width, base.height) / 2);
    const dx = (event.clientX - (base.left + base.width / 2)) / radius,
      dy = (event.clientY - (base.top + base.height / 2)) / radius;
    // an upright phone has the console turned a quarter turn (index.html)
    const frame = stage.getBoundingClientRect();
    const turned = frame.height > frame.width;
    x = turned ? dy : dx;
    y = turned ? -dx : dy;
  }
  const far = Math.hypot(x, y);
  const live = far > STICK_DEAD;
  // sideways counts within 68 degrees of level, up and down within 50 of upright
  press('left', live && x / far < -0.37);
  press('right', live && x / far > 0.37);
  press('up', live && y / far < -0.64);
  press('down', live && y / far > 0.64);
  const lean = far > 1 ? 1 / far : 1;
  knob.style.transform =
    event === null
      ? ''
      : `translate(${String(x * lean * STICK_THROW)}%, ${String(y * lean * STICK_THROW)}%)`;
}
stick.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  unlockAudio();
  // the stick lies over the screen now, and a tap on the screen means "go on"
  pressedGo = true;
  steering = event.pointerId;
  stick.setPointerCapture(event.pointerId);
  steer(event);
});
stick.addEventListener('pointermove', (event) => {
  if (event.pointerId === steering) steer(event);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
  stick.addEventListener(type, (event) => {
    if (event.pointerId !== steering) return;
    steering = null;
    steer(null);
  });
canvas.addEventListener('pointerdown', () => {
  unlockAudio();
  pressedGo = true;
});

const KEYS: Record<string, keyof Pad> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  d: 'right',
  w: 'up',
  s: 'down',
  ' ': 'a',
  z: 'a',
  j: 'a',
  x: 'b',
  b: 'b',
  k: 'b',
};
const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // a focused button handles its own Enter and Space (a level button starts that level)
  if ((key === 'Enter' || key === ' ') && event.target instanceof HTMLButtonElement) return;
  if (key === 'm') toggleMute();
  if (key === 'p' || (key === 'Escape' && paused)) {
    setPaused(!paused);
    return;
  }
  if (paused) return;
  const scene = [intro, winScene, loseScene].find((each) => each.showing);
  if (scene !== undefined) {
    if (key === 'Escape') {
      scene.close();
      if (scene === intro) {
        introSeen = true;
        setPhase('select');
      } else showPanel(scene === winScene);
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      scene.tap();
    }
    return;
  }
  if (key === 'Enter') pressedGo = true;
  const button = KEYS[key];
  if (button !== undefined && !event.repeat) {
    event.preventDefault();
    press(button, true);
  }
});
window.addEventListener('keyup', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const button = KEYS[key];
  if (button !== undefined) press(button, false);
});
// The pause button sits above the joystick. It only stops the game: leaving takes a second,
// deliberate press on the screen it brings up.
byId('pause').addEventListener('click', () => {
  setPaused(true);
});
byId('resume').addEventListener('click', () => {
  setPaused(false);
});
byId('leave').addEventListener('click', () => {
  leaveGame();
});
// put down, or another tab or app in front: nobody is at the controls
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setPaused(true);
});
window.addEventListener('blur', () => {
  for (const key of ['left', 'right', 'up', 'down', 'a', 'b'] as const) press(key, false);
});

/* ---------- menus ---------- */

/**
 * On a phone, takes the whole screen and turns it sideways, where the browser allows it (it has
 * to be asked for from a tap). Where it does not, the page still gives the game all the room
 * there is, and an upright phone gets the console turned (see index.html).
 */
function fillScreen(): void {
  if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement !== null) return;
  const root = document.documentElement;
  // an iPhone has no full screen for a page: only the Home Screen app gives it one
  if (!('requestFullscreen' in root)) return;
  const turn = screen.orientation as unknown as { lock?: (way: string) => Promise<void> };
  root
    .requestFullscreen({ navigationUI: 'hide' })
    .then(() => turn.lock?.('landscape'))
    .catch(() => undefined);
}

// An iPhone's browser keeps its bars, where a thumb finds the tabs. Opened from the Home Screen
// there are none, so say so on the title, to the players it is true for.
{
  const installed =
    matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  byId('home-hint').hidden =
    installed ||
    !matchMedia('(pointer: coarse)').matches ||
    'requestFullscreen' in document.documentElement;
}

onLevelPick(LEVELS, (picked) => {
  level = picked;
  fillScreen();
  initAudio();
  unlockAudio();
  if (introSeen) setPhase('select');
  else {
    setPhase('intro');
    intro.start();
  }
});
byId('levels').addEventListener('click', () => {
  score = 0;
  match = null;
  showScore();
  setPhase('title');
});
byId('again').addEventListener('click', () => {
  match = null;
  setPhase('select');
});

/* ---------- start ---------- */

buildSelect();
showScore();
startLoop(update, draw);
