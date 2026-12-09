// sakescade: game code. Built into one inline script by tools/build-games.mjs.
//
// A match-3 about one brewing year at a small sake brewery, as told to Ariel and Arielle at the
// wall of offering barrels at Meiji Jingu on their honeymoon, and played on a rack of little
// straw barrels like that wall. The rules of the board live in
// rules.ts, the seven stages and their story in stages.ts, the stand-in pictures in art.ts; this
// file is the table: it animates what the rules say happened, keeps the goals, moves and score,
// and runs the menus. A move goes:
//   'idle' -> 'swap' -> 'clear' (bursts, staggered) -> 'fall' -> more matches? 'clear' again
//   (a chain) -> back to 'idle', or the stage's finale, or the game-over.
// The file runs top to bottom as: config, state, the stage, a move, effects, update, drawing,
// input, menus, sound.
import { beep, initAudio, unlockAudio, muteButton } from '../engine/audio';
import { pixelPainter, textPainter, clamp, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { Board, COLS, ROWS, CELLS, cellIndex, cellX, cellY } from './rules';
import type { ClearResult, Special, Tile } from './rules';
import { STAGES, LEVELS, COLOR_NAMES, WON, RETELL, GAVE_UP } from './stages';
import type { GoalSpec, Level, Stage } from './stages';
import { TILE, LABELS, tileSprite, offeringSprite, blockSprite, huskSprite } from './art';

/* ---------- config ---------- */

const WIDTH = 320,
  HEIGHT = 480,
  SCALE = 2,
  MAX_SCORE = 200000;
const BOARD_X = 16, // the rack's top-left cell
  BOARD_Y = 86,
  STRIP_Y = 32, // the stage strip: name, goals, moves
  METER_Y = BOARD_Y + ROWS * TILE + 8; // the KANPAI! cup's bar
const KANPAI_FULL = 40, // points of chain and special to fill the cup
  KANPAI_GIFTS = 3;
const POINTS = { tile: 5, block: 20, husk: 15, special: 50, barrel: 300, stage: 1000, spare: 150, batch: 1000 }; // prettier-ignore
const SPARE_BATCHES = 2; // stages that may be spoiled and brewed again
const SWAP_TIME = 0.15,
  BURST_TIME = 0.26,
  HINT_AFTER = 6;
const RANKS = [
  'BUCKET CARRIER',
  'RICE WASHER',
  'KOJI SITTER',
  'YEAST WRANGLER',
  'MASH STIRRER',
  'CELLAR HAND',
  'ROAD TO TOKYO',
  'MASTER BREWER',
] as const;
const SEASONS: Readonly<Record<Stage['season'], { sky: string; low: string; fleck: string }>> = {
  AUTUMN: { sky: '#2a1a24', low: '#3a2220', fleck: '#e8742a' },
  WINTER: { sky: '#141c34', low: '#1c2a48', fleck: '#e8f0ff' },
  SPRING: { sky: '#1c2238', low: '#2a2a44', fleck: '#ffb7d0' },
};

/* ---------- state ---------- */

function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
}
const canvas = byId('game') as HTMLCanvasElement;
const context = canvas.getContext('2d');
if (!context) throw new Error('no canvas');
const ctx = context;
ctx.imageSmoothingEnabled = false;
const px = pixelPainter(ctx);
const txt = textPainter(ctx);
const reduceMotion = prefersReducedMotion();
const best = bestScore('sakescade-best');
const elTitle = byId('title'),
  elCard = byId('card'),
  elOver = byId('over'),
  elCoach = byId('coach'),
  elScore = byId('score'),
  elKanpai = byId('kanpai') as HTMLButtonElement,
  elKanpaiNote = byId('kanpai-note');

type Phase = 'title' | 'story' | 'play' | 'over';
type Step = 'idle' | 'swap' | 'unswap' | 'clear' | 'fall' | 'finale';

/** A goal being worked on: `left` counts down to 0. */
interface Goal {
  spec: GoalSpec;
  left: number;
}

let phase: Phase = 'title';
let step: Step = 'idle';
let level: Level = LEVELS[0];
let board = new Board(Math.random);
let stageIndex = 0;
let stage: Stage = STAGES[0];
let goals: Goal[] = [];
let moves = 0;
let score = 0;
let stageStartScore = 0;
let batches = SPARE_BATCHES; // spare batches left
let shownScore = 0;
let bestSoFar = best.read();
let kanpai = 0;
let timer = 0; // counts down the current step
let chain = 0; // 1 for the move's own match, 2+ for what falls into place after
let bestChain = 0;
let specialsFired = 0;
let yeastCleared = false; // this move
let playerMove = false; // the step under way came from a move (not a KANPAI! round or a finale)
let finale = false; // the stage is won and the spare moves are going off
let spare = 0; // spare moves still to turn into hoops
let spareAt: number[] = [];
let swapped: [number, number] | null = null;
let selected = -1;
let cursor = -1; // keyboard
let idle = 0;
let hint: [number, number] | null = null;
let time = 0;
let shake = 0;
let coachNote = ''; // a passing message over the stage's tip
let coachNoteLeft = 0;
let banner = ''; // big words over the board
let bannerLeft = 0;
let overDelay = 0;

/** A tile that has burst, shrinking away where it stood. */
interface Dying {
  tile: Tile;
  delay: number;
  age: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}
/** A streak along a row or column, a ring, or a bolt from a mallet or tokkuri to its target. */
interface Flash {
  kind: 'row' | 'col' | 'ring' | 'bolt';
  x: number;
  y: number;
  toX: number;
  toY: number;
  delay: number;
  age: number;
  color: string;
}
interface Popup {
  text: string;
  x: number;
  y: number;
  age: number;
  color: string;
  size: number;
}
let dying: Dying[] = [];
let sparks: Spark[] = [];
let flashes: Flash[] = [];
let popups: Popup[] = [];
/** Things to do after a delay within a step (sounds and sparks timed to a blast). */
let later: { at: number; run: () => void }[] = [];
let flecks: { x: number; y: number; drift: number; speed: number }[] = [];

function centre(index: number): { x: number; y: number } {
  return {
    x: BOARD_X + cellX(index) * TILE + TILE / 2,
    y: BOARD_Y + cellY(index) * TILE + TILE / 2,
  };
}

/* ---------- the stage ---------- */

function startGame(): void {
  initAudio();
  unlockAudio();
  score = 0;
  shownScore = 0;
  kanpai = 0;
  bestChain = 0;
  specialsFired = 0;
  stageIndex = 0;
  batches = SPARE_BATCHES;
  elTitle.hidden = true;
  elOver.hidden = true;
  showStory();
}

/** The page of the story before a stage. A tap anywhere on it starts the stage. */
function showStory(spoiled = false): void {
  stage = STAGES[stageIndex] ?? stage;
  phase = 'story';
  elCoach.hidden = true;
  elKanpai.hidden = true;
  stageStartScore = score;
  byId('card-step').textContent = spoiled
    ? `BATCH SPOILED - ${String(batches)} SPARE LEFT`
    : `STAGE ${String(stageIndex + 1)} OF ${String(STAGES.length)} - ${stage.season}`;
  byId('card-name').textContent = stage.name;
  byId('card-story').textContent = spoiled ? stage.lost + RETELL : stage.story;
  byId('go').textContent = spoiled ? 'AGAIN' : 'BREW';
  byId('card-goal').textContent = stage.goalText;
  drawScene();
  elCard.hidden = false;
  setupStage();
}

function counted(need: number): number {
  return Math.round(need * level.goals);
}

function setupStage(): void {
  board = new Board(Math.random);
  board.setup(stage.layout, level.colors);
  moves = Math.max(8, Math.round(stage.moves * level.moves));
  goals = stage.goals.map((spec) => {
    if (spec.type === 'color' || spec.type === 'specials')
      return { spec, left: counted(spec.need) };
    if (spec.type === 'barrel') return { spec, left: spec.need };
    return { spec, left: board.count(spec.type) };
  });
  board.wanted = stage.goals.flatMap((spec) => (spec.type === 'color' ? [spec.color] : []));
  const barrels = stage.goals.find((spec) => spec.type === 'barrel');
  board.barrelsToCome = barrels?.type === 'barrel' ? barrels.need - board.count('barrel') : 0;
  step = 'idle';
  finale = false;
  selected = -1;
  cursor = -1;
  hint = null;
  idle = 0;
  dying = [];
  sparks = [];
  flashes = [];
  popups = [];
  later = [];
  banner = '';
  coachNote = '';
  const season = SEASONS[stage.season];
  flecks = Array.from({ length: reduceMotion ? 0 : 26 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    drift: Math.random() * 6.3,
    speed: (stage.season === 'WINTER' ? 14 : 9) + Math.random() * 10,
  }));
  canvas.style.background = season.sky;
}

function beginStage(): void {
  if (phase !== 'story') return;
  phase = 'play';
  elCard.hidden = true;
  elCoach.hidden = false;
  elKanpai.hidden = false;
  showCoach();
  showKanpai();
  sfx.start();
}

function showCoach(): void {
  elCoach.textContent = coachNoteLeft > 0 ? coachNote : stage.tip;
}
function note(text: string, seconds = 2.5): void {
  coachNote = text;
  coachNoteLeft = seconds;
  showCoach();
}

function showKanpai(): void {
  const ready = kanpai >= KANPAI_FULL;
  elKanpai.disabled = !ready || step !== 'idle' || phase !== 'play';
  elKanpai.classList.toggle('ready', ready && !reduceMotion);
  elKanpaiNote.textContent = ready
    ? `tap: ${String(KANPAI_GIFTS)} free specials`
    : 'chains and specials fill the cup';
}

function goalsDone(): boolean {
  return goals.every((goal) => goal.left <= 0);
}

/** Brings the goals that count what is on the board up to date. */
function recount(): void {
  for (const goal of goals) {
    const type = goal.spec.type;
    if (type === 'husk' || type === 'straw' || type === 'yeast') goal.left = board.count(type);
  }
}

/* ---------- a move ---------- */

function trySwap(a: number, b: number): void {
  if (phase !== 'play' || step !== 'idle') return;
  if (!board.movable(a) || !board.movable(b) || !board.adjacent(a, b)) {
    sfx.nope();
    return;
  }
  selected = -1;
  hint = null;
  idle = 0;
  const works = board.canSwap(a, b);
  board.swap(a, b);
  swapped = [a, b];
  step = works ? 'swap' : 'unswap';
  timer = SWAP_TIME;
  if (works) sfx.swap();
  else sfx.nope();
  showKanpai();
}

function startMove(): void {
  moves--;
  chain = 1;
  yeastCleared = false;
  playerMove = true;
}

/** The swap has landed: clear what it made. */
function swapLanded(): void {
  if (!swapped) return;
  const [a, b] = swapped;
  startMove();
  if (board.isCombo(a, b)) {
    // the two that were swapped together count as fired, though they go off as one
    specialsFired += 2;
    countGoal('specials', 2);
    addKanpai(6);
    applyClear(board.clearCombo(a, b));
  } else applyClear(board.clearMatches(board.matches(), [b, a]));
  swapped = null;
}

/** Sets off the special at `index` where it stands, for a move. */
function fireInPlace(index: number): void {
  if (phase !== 'play' || step !== 'idle') return;
  selected = -1;
  hint = null;
  idle = 0;
  startMove();
  applyClear(board.clearSpecial(index));
}

function countGoal(type: 'specials' | 'barrel' | 'color', by: number, color = -1): void {
  for (const goal of goals) {
    if (goal.spec.type !== type) continue;
    if (goal.spec.type === 'color' && goal.spec.color !== color) continue;
    goal.left = Math.max(0, goal.left - by);
  }
}

function addScore(points: number): void {
  score = Math.min(MAX_SCORE, score + points);
}
function addKanpai(by: number): void {
  if (finale) return;
  const was = kanpai;
  kanpai = Math.min(KANPAI_FULL, kanpai + by);
  if (was < KANPAI_FULL && kanpai >= KANPAI_FULL) {
    sfx.cupFull();
    note('The cup is full! Tap KANPAI! for 3 free specials.', 4);
  }
}

/** Animates and scores what a clear did, and waits for it before anything falls. */
function applyClear(result: ClearResult): void {
  let longest = 0;
  let tiles = 0;
  const multiplier = 1 + (chain - 1) * 0.5;
  let points = 0;
  for (const burst of result.bursts) {
    longest = Math.max(longest, burst.delay);
    const at = centre(burst.index);
    if (burst.tile) {
      tiles++;
      dying.push({ tile: burst.tile, delay: burst.delay, age: 0 });
      points += POINTS.tile;
      if (burst.tile.color >= 0) countGoal('color', 1, burst.tile.color);
      const color = LABELS[burst.tile.color]?.main ?? '#fff3dc';
      later.push({
        at: burst.delay,
        run: () => {
          burstSparks(at.x, at.y, color, 5);
        },
      });
      if (burst.fired !== 'none') {
        specialsFired++;
        countGoal('specials', 1);
        points += POINTS.special;
        addKanpai(3);
      }
    }
    if (burst.husk) {
      points += POINTS.husk;
      later.push({
        at: burst.delay,
        run: () => {
          burstSparks(at.x, at.y, '#e0c88a', 4);
        },
      });
    }
    if (burst.block) {
      points += POINTS.block;
      if (burst.block === 'yeast' && burst.blockGone) yeastCleared = true;
      const kind = burst.block;
      later.push({
        at: burst.delay,
        run: () => {
          burstSparks(at.x, at.y, kind === 'yeast' ? '#a4dc4a' : '#ecd08a', 8);
          sfx.crack();
        },
      });
    }
  }
  for (const shot of result.shots) {
    const from = centre(shot.index);
    const add = (kind: Flash['kind'], to = from, color = '#fff3dc'): void => {
      flashes.push({ kind, x: from.x, y: from.y, toX: to.x, toY: to.y, delay: shot.delay, age: 0, color }); // prettier-ignore
    };
    if (shot.special === 'hoopH') add('row', from, '#d8ffb0');
    else if (shot.special === 'hoopV') add('col', from, '#d8ffb0');
    else if (shot.special === 'masu') add('ring', from, '#ffd257');
    else {
      const color = shot.special === 'mallet' ? '#ff9fbf' : '#9fd8ff';
      const far = shot.special === 'mallet' ? shot.targets : shot.targets.slice(4);
      for (const target of far) add('bolt', centre(target), color);
    }
    const special = shot.special;
    later.push({
      at: shot.delay,
      run: () => {
        sfx.fire(special);
        if (!reduceMotion) shake = Math.max(shake, special === 'masu' || special === 'mallet' ? 5 : 3); // prettier-ignore
      },
    });
  }
  for (const made of result.made) {
    const at = centre(made.index);
    popups.push({ text: specialName(made.special), x: at.x, y: at.y - 8, age: 0, color: '#ffd257', size: 6 }); // prettier-ignore
    later.push({
      at: 0.1,
      run: () => {
        sfx.made();
      },
    });
  }
  points = Math.round(points * multiplier);
  addScore(points);
  if (chain >= 2) addKanpai(2 + chain);
  if (tiles >= 3) addKanpai(Math.floor(tiles / 4));
  bestChain = Math.max(bestChain, chain);
  const first = result.bursts.find((burst) => burst.tile);
  if (first && points > 0) {
    const at = centre(first.index);
    popups.push({ text: `+${String(points)}`, x: at.x, y: at.y, age: 0, color: '#fff3dc', size: 6 }); // prettier-ignore
  }
  if (chain >= 2) {
    banner = chain >= 5 ? 'SAKESCADE!' : `CHAIN x${String(chain)}`;
    bannerLeft = 0.9;
  }
  sfx.clear(chain);
  recount();
  step = 'clear';
  timer = longest + BURST_TIME;
}

function specialName(special: Special): string {
  if (special === 'hoopH' || special === 'hoopV') return 'HOOP';
  return special.toUpperCase();
}

/** Everything has burst: let the board fall. */
function startFall(): void {
  later = [];
  board.settle();
  step = 'fall';
  timer = 0.08;
}

/** Everything has landed: deliver barrels, chain on, or end the move. */
function landed(): void {
  const delivered = board.deliver();
  if (delivered.length) {
    for (const { index, tile } of delivered) {
      const at = centre(index);
      dying.push({ tile, delay: 0, age: 0 });
      burstSparks(at.x, at.y, '#ffd257', 12);
      popups.push({ text: 'DELIVERED!', x: at.x, y: at.y - 10, age: 0, color: '#ffd257', size: 6 }); // prettier-ignore
      addScore(POINTS.barrel);
      countGoal('barrel', 1);
    }
    sfx.deliver();
    step = 'clear';
    timer = BURST_TIME;
    return;
  }
  const found = board.matches();
  if (found.length) {
    chain++;
    applyClear(board.clearMatches(found));
    return;
  }
  endMove();
}

function endMove(): void {
  recount();
  if (finale) {
    if (spare > 0) nextSpare();
    else stageDone();
    return;
  }
  if (playerMove && !yeastCleared && board.count('yeast') > 0) {
    const index = board.spreadYeast();
    if (index >= 0) {
      const at = centre(index);
      burstSparks(at.x, at.y, '#7ab82a', 8);
      sfx.yeast();
      note('The wild yeast spread! Clear some every turn.');
      recount();
    }
  }
  playerMove = false;
  step = 'idle';
  idle = 0;
  if (goalsDone()) {
    startFinale();
    return;
  }
  if (moves <= 0) {
    if (batches > 0) {
      // a spare batch: this stage again, without what it had scored
      batches--;
      score = stageStartScore;
      sfx.over();
      showStory(true);
    } else endGame(false);
    return;
  }
  if (!board.hint()) {
    board.shuffle();
    note('No moves left on the rack: shuffled!');
    sfx.shuffle();
  }
  showKanpai();
}

/* ---------- KANPAI! and the finale ---------- */

function drink(): void {
  if (phase !== 'play' || step !== 'idle' || kanpai < KANPAI_FULL) return;
  kanpai = 0;
  selected = -1;
  hint = null;
  idle = 0;
  for (const index of board.gift(KANPAI_GIFTS)) {
    const at = centre(index);
    burstSparks(at.x, at.y, '#ffd257', 10);
  }
  banner = 'KANPAI!';
  bannerLeft = 1;
  coachNoteLeft = 0;
  showCoach();
  sfx.kanpai();
  showKanpai();
}

/** The stage is won: every spare move becomes a hoop on the rack, and they all go off. */
function startFinale(): void {
  finale = true;
  playerMove = false;
  spare = moves;
  spareAt = [];
  banner = stageIndex === STAGES.length - 1 ? 'OFFERED!' : 'STAGE CLEAR!';
  bannerLeft = 1.4;
  sfx.stage();
  showKanpai();
  elKanpai.disabled = true;
  step = 'finale';
  timer = 0.9;
}

function nextSpare(): void {
  step = 'finale';
  timer = 0.11;
}

/** One tick of the finale: a spare move lands as a hoop, or, when they are all down, they fire. */
function finaleTick(): void {
  // the rack only holds so many: the rest of the spare moves are paid straight out
  if (spare > 0 && spareAt.length < 10) {
    const index = board.gift(1)[0];
    if (index !== undefined) {
      const tile = board.at(index).tile;
      if (tile) tile.special = Math.random() < 0.5 ? 'hoopH' : 'hoopV';
      spareAt.push(index);
      const at = centre(index);
      burstSparks(at.x, at.y, '#d8ffb0', 6);
      popups.push({ text: `+${String(POINTS.spare)}`, x: at.x, y: at.y, age: 0, color: '#d8ffb0', size: 6 }); // prettier-ignore
      sfx.spare(spareAt.length);
    }
    spare--;
    moves--;
    addScore(POINTS.spare);
    timer = 0.11;
    return;
  }
  if (spare > 0) {
    addScore(POINTS.spare * spare);
    moves -= spare;
    spare = 0;
  }
  if (spareAt.length) {
    const start = spareAt.map((index, n) => ({ index, delay: n * 0.05 }));
    spareAt = [];
    chain = 1;
    applyClear(board.clear(start));
    return;
  }
  stageDone();
}

function stageDone(): void {
  addScore(POINTS.stage);
  finale = false;
  step = 'idle';
  stageIndex++;
  if (stageIndex >= STAGES.length) {
    addScore(POINTS.batch * batches);
    endGame(true);
  } else showStory();
}

function endGame(won: boolean): void {
  phase = 'over';
  step = 'idle';
  elCoach.hidden = true;
  elKanpai.hidden = true;
  const final = Math.min(MAX_SCORE, Math.round(score * level.m));
  if (final > bestSoFar) {
    bestSoFar = final;
    best.save(final);
  }
  reportScore(final);
  const cleared = won ? STAGES.length : stageIndex;
  byId('verdict').textContent = won ? 'KANPAI!' : 'OUT OF MOVES';
  byId('final').textContent = String(final);
  byId('rank').textContent =
    (RANKS[cleared] ?? RANKS[0]) +
    (final >= bestSoFar && final > 0 ? ' - NEW BEST!' : ` - BEST ${String(bestSoFar)}`);
  byId('story').textContent = won ? WON : stage.lost + GAVE_UP;
  byId('stats').textContent =
    `${String(cleared)} of ${String(STAGES.length)} stages, ` +
    `${String(specialsFired)} specials, best chain x${String(Math.max(1, bestChain))}` +
    (won && batches > 0
      ? `, ${String(batches)} spare batches +${String(POINTS.batch * batches)}`
      : '');
  byId('mode').textContent = levelLabel(level, score);
  overDelay = 1.2;
  if (won) sfx.win();
  else sfx.over();
}

/* ---------- effects ---------- */

function burstSparks(x: number, y: number, color: string, count: number): void {
  const n = reduceMotion ? Math.min(2, count) : count;
  for (let i = 0; i < n; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 70;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      life: 0.3 + Math.random() * 0.3,
      color,
      size: Math.random() < 0.4 ? 3 : 2,
    });
  }
}

/* ---------- update ---------- */

function settled(): boolean {
  for (const cell of board.cells) {
    const tile = cell.tile;
    if (!tile) continue;
    const index = board.cells.indexOf(cell);
    if (Math.abs(tile.x - cellX(index)) > 0.01 || Math.abs(tile.y - cellY(index)) > 0.01)
      return false;
  }
  return true;
}

/** Eases every tile toward its cell: sideways quickly, downward like something falling. */
function moveTiles(dt: number): void {
  for (let index = 0; index < CELLS; index++) {
    const tile = board.at(index).tile;
    if (!tile) continue;
    const toX = cellX(index),
      toY = cellY(index);
    const dx = toX - tile.x,
      dy = toY - tile.y;
    const sideways = (6 + Math.abs(dx) * 8) * dt;
    tile.x = Math.abs(dx) <= sideways ? toX : tile.x + Math.sign(dx) * sideways;
    const down = (dy > 0 ? 7 + dy * 9 : 6 + Math.abs(dy) * 8) * dt;
    tile.y = Math.abs(dy) <= down ? toY : tile.y + Math.sign(dy) * down;
    if (tile.born >= 0) tile.born += dt;
  }
}

function update(dt: number): void {
  time += dt;
  shownScore += Math.ceil((score - shownScore) * Math.min(1, dt * 10));
  elScore.textContent = String(shownScore).padStart(6, '0');
  if (overDelay > 0) overDelay -= dt;
  if (phase === 'over' && overDelay <= 0) elOver.hidden = false;
  shake = Math.max(0, shake - dt * 18);
  if (bannerLeft > 0) bannerLeft -= dt;
  if (coachNoteLeft > 0) {
    coachNoteLeft -= dt;
    if (coachNoteLeft <= 0) showCoach();
  }
  for (const fleck of flecks) {
    fleck.y += fleck.speed * dt;
    fleck.x += Math.sin(time * 1.3 + fleck.drift) * 8 * dt;
    if (fleck.y > HEIGHT) {
      fleck.y = -4;
      fleck.x = Math.random() * WIDTH;
    }
  }
  for (const spark of sparks) {
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.vy += 220 * dt;
    spark.life -= dt;
  }
  sparks = sparks.filter((spark) => spark.life > 0);
  for (const flash of flashes) {
    if (flash.delay > 0) flash.delay -= dt;
    else flash.age += dt;
  }
  flashes = flashes.filter((flash) => flash.age < 0.3);
  for (const popup of popups) popup.age += dt;
  popups = popups.filter((popup) => popup.age < 0.9);
  for (const d of dying) {
    if (d.delay > 0) d.delay -= dt;
    else d.age += dt;
  }
  dying = dying.filter((d) => d.age < BURST_TIME);
  if (phase !== 'play') return;

  moveTiles(dt);
  if (step === 'clear') {
    const elapsed = dt;
    for (const job of later) job.at -= elapsed;
    const due = later.filter((job) => job.at <= 0);
    later = later.filter((job) => job.at > 0);
    for (const job of due) job.run();
  }
  timer -= dt;
  if (step === 'swap' && timer <= 0) swapLanded();
  else if (step === 'unswap' && timer <= 0 && swapped) {
    // a swap that made nothing goes back
    board.swap(swapped[0], swapped[1]);
    swapped = null;
    step = 'fall';
    timer = SWAP_TIME;
    playerMove = false;
    chain = 0;
  } else if (step === 'clear' && timer <= 0) startFall();
  else if (step === 'fall' && timer <= 0 && settled()) {
    if (chain === 0) {
      step = 'idle';
      showKanpai();
    } else landed();
  } else if (step === 'finale' && timer <= 0) finaleTick();
  else if (step === 'idle') {
    idle += dt;
    if (idle > HINT_AFTER && !hint) hint = board.hint();
  }
}

/* ---------- drawing ---------- */

function draw(): void {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  drawBackdrop();
  if (phase === 'title') return;
  const jolt = shake > 0.5;
  if (jolt)
    ctx.translate(
      Math.round((Math.random() - 0.5) * shake),
      Math.round((Math.random() - 0.5) * shake),
    );
  drawRack();
  drawTiles();
  drawEffects();
  if (jolt) ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  drawStrip();
  drawMeter();
  if (bannerLeft > 0 && banner) {
    const y = BOARD_Y + ROWS * TILE * 0.42 - (1 - Math.min(1, bannerLeft * 3)) * 10;
    const width = banner.length * 14 + 16;
    px('#0d1020', WIDTH / 2 - width / 2, y - 6, width, 26);
    px('#ffd257', WIDTH / 2 - width / 2, y - 6, width, 2);
    px('#ffd257', WIDTH / 2 - width / 2, y + 18, width, 2);
    txt(banner, WIDTH / 2, y, '#ffd257', 14, 'center');
  }
}

/** The night sky of the season, the brewery's roof line, and what drifts down. */
function drawBackdrop(): void {
  const season = SEASONS[stage.season];
  px(season.sky, 0, 0, WIDTH, HEIGHT);
  px(season.low, 0, HEIGHT - 110, WIDTH, 110);
  // the eaves of the shelter over the rack
  px('#0d1020', 0, 0, WIDTH, STRIP_Y - 2);
  for (const fleck of flecks) px(season.fleck, Math.round(fleck.x), Math.round(fleck.y), 2, 2);
}

/** The wooden rack and each cell's floor: husk, and where the offering barrels come out. */
function drawRack(): void {
  const width = COLS * TILE,
    height = ROWS * TILE;
  px('#000', BOARD_X - 3, BOARD_Y - 3, width + 8, height + 8);
  px('#5a3a22', BOARD_X - 4, BOARD_Y - 4, width + 8, height + 8);
  px('#7a5230', BOARD_X - 4, BOARD_Y - 4, width + 8, 2);
  px('#0d1020', BOARD_X, BOARD_Y, width, height);
  const exits = goals.some((goal) => goal.spec.type === 'barrel') ? board.exits() : [];
  for (let index = 0; index < CELLS; index++) {
    const cell = board.at(index);
    const x = BOARD_X + cellX(index) * TILE,
      y = BOARD_Y + cellY(index) * TILE;
    if (cell.hole) {
      px('#5a3a22', x, y, TILE, TILE);
      px('#4a2e1a', x + 3, y + 3, TILE - 6, TILE - 6);
      continue;
    }
    if (cell.husk > 0) ctx.drawImage(huskSprite(cell.husk), x, y);
    else px((cellX(index) + cellY(index)) % 2 ? '#1c2440' : '#222c4c', x, y, TILE, TILE);
    if (exits.includes(index)) {
      // a gold arrow: barrels leave here
      const bob = Math.floor(time * 2) % 2;
      px('#ffd257', x + 12, y + TILE - 6 + bob, 12, 2);
      px('#ffd257', x + 15, y + TILE - 4 + bob, 6, 2);
    }
    if (cell.block)
      ctx.drawImage(
        blockSprite(cell.block.kind, cell.block.hp, Math.floor(time * 2 + index) % 2),
        x,
        y,
      );
  }
}

function spriteOf(tile: Tile): HTMLCanvasElement {
  return tile.barrel ? offeringSprite() : tileSprite(tile.color, tile.special);
}

function drawTiles(): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(BOARD_X, BOARD_Y, COLS * TILE, ROWS * TILE);
  ctx.clip();
  for (let index = 0; index < CELLS; index++) {
    const tile = board.at(index).tile;
    if (!tile) continue;
    let x = BOARD_X + tile.x * TILE,
      y = BOARD_Y + tile.y * TILE;
    if (hint && step === 'idle' && hint.includes(index) && !reduceMotion)
      y += Math.round(Math.sin(time * 10) * 2);
    if (index === selected) y -= 2;
    x = Math.round(x);
    y = Math.round(y);
    const sprite = spriteOf(tile);
    if (tile.born >= 0 && tile.born < 0.25 && !reduceMotion) {
      // a new special pops in
      const grow = 1 + Math.sin((tile.born / 0.25) * Math.PI) * 0.3;
      const size = Math.round(TILE * grow);
      ctx.drawImage(sprite, x - (size - TILE) / 2, y - (size - TILE) / 2, size, size);
    } else ctx.drawImage(sprite, x, y);
    if (tile.special !== 'none' && !reduceMotion) {
      // specials glint
      const beat = Math.floor(time * 6 + tile.id * 3) % 12;
      if (beat < 3) px('#fff', x + 6 + beat * 9, y + 5 + ((tile.id + beat) % 3) * 9, 2, 2);
    }
    if (index === selected || (index === cursor && step === 'idle')) {
      const c = index === selected ? '#ffd257' : '#fff3dc';
      px(c, x, y, TILE, 2);
      px(c, x, y + TILE - 2, TILE, 2);
      px(c, x, y, 2, TILE);
      px(c, x + TILE - 2, y, 2, TILE);
    }
  }
  for (const d of dying) {
    if (d.delay > 0) {
      ctx.drawImage(spriteOf(d.tile), Math.round(BOARD_X + d.tile.x * TILE), Math.round(BOARD_Y + d.tile.y * TILE)); // prettier-ignore
      continue;
    }
    const t = d.age / BURST_TIME;
    const size = Math.round(TILE * (1 + t * 0.25) * (1 - t * t));
    const x = Math.round(BOARD_X + d.tile.x * TILE + (TILE - size) / 2),
      y = Math.round(BOARD_Y + d.tile.y * TILE + (TILE - size) / 2);
    ctx.globalAlpha = 1 - t * 0.5;
    ctx.drawImage(spriteOf(d.tile), x, y, size, size);
    if (t < 0.35) {
      ctx.globalAlpha = 0.7;
      px('#fff', x + 3, y + 3, size - 6, size - 6);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawEffects(): void {
  const left = BOARD_X,
    top = BOARD_Y,
    width = COLS * TILE,
    height = ROWS * TILE;
  for (const flash of flashes) {
    if (flash.delay > 0) continue;
    const t = flash.age / 0.3;
    ctx.globalAlpha = 1 - t;
    if (flash.kind === 'row') {
      const reach = width * Math.min(1, t * 2.5);
      px(flash.color, Math.max(left, flash.x - reach), flash.y - 5, Math.min(width, reach * 2), 10);
      px('#fff', Math.max(left, flash.x - reach), flash.y - 2, Math.min(width, reach * 2), 4);
    } else if (flash.kind === 'col') {
      const reach = height * Math.min(1, t * 2.5);
      px(flash.color, flash.x - 5, Math.max(top, flash.y - reach), 10, Math.min(height, reach * 2));
      px('#fff', flash.x - 2, Math.max(top, flash.y - reach), 4, Math.min(height, reach * 2));
    } else if (flash.kind === 'ring') {
      const r = Math.round(TILE * (0.6 + t * 2.2));
      for (let k = 0; k < 4; k++) {
        px(flash.color, flash.x - r, flash.y - r + (k % 2) * (2 * r - 3), 2 * r, 3);
        px(flash.color, flash.x - r + (k % 2) * (2 * r - 3), flash.y - r, 3, 2 * r);
      }
    } else {
      // a bolt, drawn as a dotted line of chunky pixels
      const dots = 9;
      for (let k = 0; k <= dots; k++) {
        const at = k / dots;
        if (at > t * 3) break;
        px(
          k % 2 ? '#fff' : flash.color,
          Math.round(flash.x + (flash.toX - flash.x) * at) - 2,
          Math.round(flash.y + (flash.toY - flash.y) * at) - 2,
          4,
          4,
        );
      }
    }
    ctx.globalAlpha = 1;
  }
  for (const spark of sparks)
    px(spark.color, Math.round(spark.x), Math.round(spark.y), spark.size, spark.size);
  for (const popup of popups)
    txt(popup.text, Math.round(popup.x), Math.round(popup.y - popup.age * 22), popup.color, popup.size, 'center'); // prettier-ignore
}

/** A goal's picture on the strip, half size. */
function goalIcon(spec: GoalSpec): HTMLCanvasElement {
  if (spec.type === 'color') return tileSprite(spec.color, 'none');
  if (spec.type === 'husk') return huskSprite(2);
  if (spec.type === 'straw') return blockSprite('straw', 1);
  if (spec.type === 'yeast') return blockSprite('yeast', 1);
  if (spec.type === 'barrel') return offeringSprite();
  return tileSprite(4, 'masu');
}
function goalName(spec: GoalSpec): string {
  if (spec.type === 'color') return COLOR_NAMES[spec.color] ?? '';
  if (spec.type === 'specials') return 'SPECIALS';
  return spec.type.toUpperCase();
}

/** The strip over the rack: the stage, the goals with what is left of each, and the moves. */
function drawStrip(): void {
  px('#0d1020', 0, STRIP_Y - 2, WIDTH, BOARD_Y - STRIP_Y - 4);
  px('#fff3dc55', 0, BOARD_Y - 7, WIDTH, 1);
  txt(`${String(stageIndex + 1)}/${String(STAGES.length)} ${stage.season}`, 8, STRIP_Y + 2, '#ffb7a8', 5); // prettier-ignore
  txt(stage.name, 8, STRIP_Y + 12, '#ffd257', 7);
  // spare batches: little flasks beside the name
  for (let k = 0; k < batches; k++)
    ctx.drawImage(tileSprite(1, 'tokkuri'), 232 + k * 12, STRIP_Y + 1, 12, 12);
  // moves, on the right
  const low = moves <= 3 && !finale;
  px(low ? '#c8322f' : '#33405e', WIDTH - 54, STRIP_Y, 46, 44);
  px('#fff3dc', WIDTH - 54, STRIP_Y, 46, 1);
  txt('MOVES', WIDTH - 31, STRIP_Y + 5, '#fff3dc', 5, 'center');
  txt(String(Math.max(0, moves)), WIDTH - 31, STRIP_Y + 18, low && Math.floor(time * 4) % 2 ? '#ffd257' : '#fff3dc', 16, 'center'); // prettier-ignore
  // goals, along the bottom of the strip
  let x = 8;
  for (const goal of goals) {
    ctx.drawImage(goalIcon(goal.spec), x, STRIP_Y + 25, 18, 18);
    const done = goal.left <= 0;
    txt(done ? 'OK' : String(goal.left), x + 21, STRIP_Y + 27, done ? '#8fd14f' : '#fff3dc', 8);
    txt(goalName(goal.spec), x + 21, STRIP_Y + 38, '#fff3dcaa', 5);
    x += 80;
  }
}

/** The KANPAI! cup: a bar that chains and specials fill. */
function drawMeter(): void {
  const width = WIDTH - 16;
  px('#000', 8, METER_Y, width, 10);
  px('#33405e', 9, METER_Y + 1, width - 2, 8);
  const full = kanpai >= KANPAI_FULL;
  const fill = Math.round(((width - 2) * kanpai) / KANPAI_FULL);
  px(full && Math.floor(time * 4) % 2 ? '#fff1a8' : '#ffd257', 9, METER_Y + 1, fill, 8);
  px('#fff1c9', 9, METER_Y + 1, fill, 2);
  for (let k = 1; k < 8; k++) px('#0d1020', 8 + Math.round((width * k) / 8), METER_Y + 1, 1, 8);
}

/** The little picture on a story page: this stage's barrels on the rack, in its season. */
function drawScene(): void {
  const scene = byId('scene') as HTMLCanvasElement;
  const g = scene.getContext('2d');
  if (!g) return;
  const season = SEASONS[stage.season];
  g.imageSmoothingEnabled = false;
  g.fillStyle = season.sky;
  g.fillRect(0, 0, 160, 60);
  g.fillStyle = season.fleck;
  for (let i = 0; i < 24; i++) g.fillRect((i * 37) % 158, (i * 23) % 40, 2, 2);
  g.fillStyle = '#5a3a22';
  g.fillRect(0, 50, 160, 10);
  g.fillStyle = '#7a5230';
  g.fillRect(0, 50, 160, 2);
  const icons = [
    ...stage.goals.map(goalIcon),
    tileSprite(0, 'none'),
    tileSprite(2, 'none'),
    tileSprite(3, 'none'),
  ].slice(0, 3);
  icons.forEach((icon, i) => {
    g.drawImage(icon, 6 + i * 38, 13);
  });
  // Ariel and Arielle, looking at the barrels
  const box = (c: string, x: number, y: number, w: number, h: number): void => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  // Ariel: black beanie, moustache, cream coat, grey scarf
  box('#2b2118', 123, 17, 10, 34);
  box('#1a1a22', 124, 18, 8, 4);
  box('#e8b890', 124, 22, 8, 6);
  box('#2b2118', 125, 26, 6, 1);
  box('#9aa0a8', 124, 28, 8, 3);
  box('#eadfc2', 124, 31, 8, 13);
  box('#33405e', 124, 44, 8, 6);
  // Arielle: grey-pink beanie, long dark wavy hair, navy coat
  box('#2b2118', 137, 19, 12, 32);
  box('#c9a0a8', 139, 20, 8, 4);
  box('#3a2a22', 138, 24, 10, 10);
  box('#e8b890', 140, 24, 6, 6);
  box('#1f2a4a', 139, 31, 8, 14);
  box('#3a2a22', 138, 31, 1, 5);
  box('#3a2a22', 147, 31, 1, 5);
  box('#33405e', 139, 45, 8, 5);
  // holding hands
  box('#e8b890', 133, 38, 5, 2);
}

/* ---------- input ---------- */

function cellAt(event: PointerEvent): number {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * WIDTH - BOARD_X,
    y = ((event.clientY - rect.top) / rect.height) * HEIGHT - BOARD_Y;
  if (x < 0 || y < 0 || x >= COLS * TILE || y >= ROWS * TILE) return -1;
  return cellIndex(Math.floor(x / TILE), Math.floor(y / TILE));
}

let held = -1; // the cell under the finger
let heldAt = { x: 0, y: 0 };

function neighbour(index: number, dx: number, dy: number): number {
  const x = cellX(index) + dx,
    y = cellY(index) + dy;
  return x < 0 || y < 0 || x >= COLS || y >= ROWS ? -1 : cellIndex(x, y);
}

canvas.addEventListener('pointerdown', (event) => {
  unlockAudio();
  if (phase !== 'play' || step !== 'idle') return;
  held = cellAt(event);
  heldAt = { x: event.clientX, y: event.clientY };
  cursor = -1;
});
canvas.addEventListener('pointermove', (event) => {
  if (held < 0) return;
  const rect = canvas.getBoundingClientRect();
  const dx = ((event.clientX - heldAt.x) / rect.width) * WIDTH,
    dy = ((event.clientY - heldAt.y) / rect.height) * HEIGHT;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < TILE * 0.4) return;
  const to =
    Math.abs(dx) > Math.abs(dy)
      ? neighbour(held, Math.sign(dx), 0)
      : neighbour(held, 0, Math.sign(dy));
  const from = held;
  held = -1;
  if (to >= 0) trySwap(from, to);
});
function release(): void {
  const index = held;
  held = -1;
  if (index < 0 || phase !== 'play' || step !== 'idle') return;
  tap(index);
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', () => {
  held = -1;
});

/** A tap on a cell: pick it up, swap it with the one picked up, or set off a picked-up special. */
function tap(index: number): void {
  if (!board.movable(index)) {
    selected = -1;
    return;
  }
  if (selected === index) {
    const tile = board.at(index).tile;
    if (tile && tile.special !== 'none') fireInPlace(index);
    else selected = -1;
  } else if (selected >= 0 && board.adjacent(selected, index)) trySwap(selected, index);
  else {
    selected = index;
    sfx.pick();
    if (board.at(index).tile?.special !== 'none') note('Tap it again to set it off right here.', 2);
  }
}

elKanpai.addEventListener('click', drink);
elKanpai.addEventListener('pointerdown', (event) => {
  event.stopPropagation();
});
elCard.addEventListener('click', beginStage);

const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'm' || key === 'M') {
    toggleMute();
    return;
  }
  if (phase === 'story' && (key === 'Enter' || key === ' ')) {
    event.preventDefault();
    beginStage();
    return;
  }
  if (phase !== 'play' || step !== 'idle') return;
  if (key === 'k' || key === 'K') {
    drink();
    return;
  }
  const arrows: Readonly<Record<string, readonly [number, number]>> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  const arrow = arrows[key];
  if (arrow) {
    event.preventDefault();
    if (cursor < 0) cursor = cellIndex(3, 3);
    const to = neighbour(cursor, arrow[0], arrow[1]);
    if (to < 0) return;
    if (selected === cursor) trySwap(cursor, to);
    cursor = to;
  } else if (key === 'Enter' || key === ' ') {
    event.preventDefault();
    if (cursor >= 0) tap(cursor);
  }
});

/* ---------- menus ---------- */

onLevelPick(LEVELS, (picked) => {
  level = picked;
  startGame();
});
byId('again').addEventListener('click', startGame);
byId('levels').addEventListener('click', () => {
  elOver.hidden = true;
  elTitle.hidden = false;
  phase = 'title';
});
for (const icon of document.querySelectorAll<HTMLCanvasElement>('canvas.ico')) {
  const special = (icon.dataset['ico'] ?? 'masu') as Special;
  icon.getContext('2d')?.drawImage(tileSprite(special === 'hoopH' ? 3 : 2, special), 0, 0);
}

/* ---------- sound ---------- */

const sfx = {
  start(): void {
    beep(392, 0.1, 'triangle', 0.05);
    beep(523, 0.16, 'triangle', 0.05, 0, 0.1);
  },
  pick(): void {
    beep(880, 0.03, 'square', 0.03);
  },
  swap(): void {
    beep(440, 0.05, 'triangle', 0.04, 80);
  },
  nope(): void {
    beep(180, 0.12, 'square', 0.05, -40);
  },
  /** A clear rings higher the longer the chain. */
  clear(n: number): void {
    const base = 523 * Math.pow(1.122, clamp(n - 1, 0, 9) * 2);
    beep(base, 0.08, 'square', 0.04);
    beep(base * 1.5, 0.12, 'square', 0.04, 0, 0.06);
  },
  made(): void {
    [784, 988, 1319].forEach((frequency, index) => {
      beep(frequency, 0.07, 'triangle', 0.05, 0, index * 0.05);
    });
  },
  fire(special: Special): void {
    if (special === 'masu') {
      beep(110, 0.3, 'sawtooth', 0.08, -60);
      beep(70, 0.35, 'square', 0.06, -30, 0.03);
    } else if (special === 'mallet') {
      beep(160, 0.1, 'square', 0.08, -80);
      beep(1047, 0.3, 'triangle', 0.05, 500, 0.06);
    } else if (special === 'tokkuri') beep(700, 0.22, 'sine', 0.06, -400);
    else beep(300, 0.18, 'sawtooth', 0.05, 900);
  },
  crack(): void {
    beep(140, 0.08, 'sawtooth', 0.04, -40);
  },
  yeast(): void {
    beep(200, 0.2, 'sawtooth', 0.05, -90);
  },
  deliver(): void {
    [523, 784, 1047].forEach((frequency, index) => {
      beep(frequency, 0.1, 'square', 0.05, 0, index * 0.07);
    });
  },
  shuffle(): void {
    beep(330, 0.06, 'triangle', 0.04);
    beep(294, 0.06, 'triangle', 0.04, 0, 0.06);
    beep(392, 0.1, 'triangle', 0.04, 0, 0.12);
  },
  cupFull(): void {
    beep(1319, 0.08, 'square', 0.04);
    beep(1568, 0.16, 'square', 0.04, 0, 0.08);
  },
  kanpai(): void {
    [659, 784, 988, 1319].forEach((frequency, index) => {
      beep(frequency, 0.1, 'square', 0.05, 0, index * 0.06);
    });
  },
  spare(n: number): void {
    beep(600 + n * 60, 0.05, 'square', 0.04);
  },
  stage(): void {
    [523, 659, 784, 1047].forEach((frequency, index) => {
      beep(frequency, 0.12, 'square', 0.05, 0, index * 0.09);
    });
  },
  win(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((frequency, index) => {
      beep(frequency, 0.14, 'square', 0.05, 0, index * 0.09);
    });
  },
  over(): void {
    [784, 659, 587, 440, 392].forEach((frequency, index) => {
      beep(frequency, 0.28, 'triangle', 0.07, 0, index * 0.2);
    });
  },
};

/* ---------- start ---------- */

startLoop(update, draw);
