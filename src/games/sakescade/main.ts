// sakescade: game code. Built into one inline script by tools/build-games.mjs.
//
// A match-3 about one brewing year of sake, played on a rack of little straw barrels like the
// wall of offering barrels at Meiji Jingu. It opens with a cutscene of Ariel and Arielle on their
// honeymoon: the water basin, a wedding procession, then that wall. The rules of the board live in
// rules.ts, the seven stages and their story in stages.ts, the pictures in art.ts, the numbers in
// config.ts, the wall you fill over many runs in wall.ts, the sounds in sfx.ts; this
// file is the table: it animates what the rules say happened, keeps the goals, moves and score,
// and runs the menus. A move rolls a whole row or column of barrels (they come back on at the
// other end), and goes:
//   'idle' -> 'roll' (a shelf rolled into place) -> 'clear' (bursts, staggered) -> 'fall' -> more matches? 'clear' again
//   (a chain) -> back to 'idle', or the stage's finale, or the game-over.
// The file runs top to bottom as: state, the stage, a move, effects, update, drawing,
// input, menus.
import { initAudio, unlockAudio, muteButton } from '../engine/audio';
import { cutscene } from '../engine/cutscene';
import { byId, buttonById, canvasById, context2d } from '../engine/dom';
import { pixelPainter, textPainter, prefersReducedMotion } from '../engine/draw';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import { reportScore, reportProgress, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { Board, COLS, ROWS, CELLS, cellIndex, cellX, cellY } from './rules';
import type { Axis, ClearResult, Roll, Special, Tile } from './rules';
import { STAGES, LEVELS, COLOR_NAMES, INTRO, WON, RETELL } from './stages';
import { t } from './i18n';
import type { GoalSpec, Level, Page, Stage } from './stages';
import {
  TILE,
  LABELS,
  CUTSCENE_SRC,
  WATER_SRC,
  PROCESSION_SRC,
  BANNER_SRC,
  stamp,
  drawTile,
  drawBlock,
  drawHusk,
  drawRackBackdrop,
  whenArtReady,
} from './art';
import {
  WIDTH,
  HEIGHT,
  SCALE,
  MAX_SCORE,
  BOARD_X,
  BOARD_Y,
  STRIP_Y,
  METER_Y,
  KANPAI_FULL,
  KANPAI_GIFTS,
  POINTS,
  SPARE_BATCHES,
  CHAIN_NAMES,
  CHAIN_GIFT,
  CHAIN_MALLET,
  BIG_MOVE,
  BURST_TIME,
  HINT_AFTER,
  RANKS,
  SEASONS,
} from './config';
import { sfx } from './sfx';
import { GOLD, addToWall, drawWall, startWallRun, wallLine, wallStarted } from './wall';

/* ---------- state ---------- */

const canvas = canvasById('game');
const ctx = context2d(canvas);
ctx.imageSmoothingEnabled = false;
const px = pixelPainter(ctx);
const txt = textPainter(ctx);
const reduceMotion = prefersReducedMotion();
const best = bestScore('sakescade.best', ['sakescade-best']);

const elTitle = byId('title'),
  elCard = byId('card'),
  elOver = byId('over'),
  elCoach = byId('coach'),
  elScore = byId('score'),
  elKanpai = buttonById('kanpai'),
  elKanpaiNote = byId('kanpai-note');

type Phase = 'title' | 'story' | 'play' | 'over';
type Step = 'idle' | 'roll' | 'unroll' | 'clear' | 'fall' | 'finale';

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
const SCENES: Record<Page['art'], string> = {
  water: WATER_SRC,
  wedding: PROCESSION_SRC,
  wall: CUTSCENE_SRC,
};
let finale = false; // the stage is won and the spare moves are going off
let spare = 0; // spare moves still to turn into hoops
let spareAt: number[] = [];
/** A shelf being rolled: under the finger, on its way into place, or on its way back. */
interface Rolling {
  axis: Axis;
  n: number;
  /** The cells of the shelf whose barrels roll (see Board.line). */
  cells: number[];
  /** How far it is drawn from where the board has it, in places. */
  f: number;
  /** The whole places it would roll if let go now, and whether that lines anything up. */
  by: number;
  ok: boolean;
}
let rolling: Rolling | null = null;
let stageColors: number[] = []; // barrels burst this stage, by label
let selected = -1;
let cursor = -1; // keyboard
let idle = 0;
let hint: Roll | null = null;
let hintCells: number[] = [];
let time = 0;
let shake = 0;
let coachNote = ''; // a passing message over the stage's tip
let coachNoteLeft = 0;
let banner = ''; // big words over the board
let bannerLeft = 0;
let bannerSize = 14;
let bannerFor = 0.9; // how long the banner was put up for
let bannerColor = '#ffd257';
let flashLeft = 0; // a white flash over the rack on a big blast
let hitStop = 0; // the board holds still for a beat on a big blast
let moveBurst = 0; // barrels burst so far this move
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
/** A picture from the atlas that pops up and fades: a splash of sake, a puff of straw, the mallet. */
interface Puff {
  name: string;
  x: number;
  y: number;
  delay: number;
  age: number;
}
const PUFF_TIME = 0.4;
let puffs: Puff[] = [];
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
  startWallRun();
  kanpai = 0;
  bestChain = 0;
  specialsFired = 0;
  stageIndex = 0;
  batches = SPARE_BATCHES;
  elTitle.hidden = true;
  elOver.hidden = true;
  showStory(); // sets the first board up behind the pages
  elCard.hidden = true;
  intro.start();
}

/** The page of the story before a stage. A tap anywhere on it starts the stage. */
function showStory(spoiled = false): void {
  stage = STAGES[stageIndex] ?? stage;
  phase = 'story';
  elCoach.hidden = true;
  elKanpai.hidden = true;
  stageStartScore = score;
  byId('card-step').textContent = spoiled
    ? t('BATCH SPOILED - {n} SPARE LEFT', { n: batches })
    : t('STAGE {n} OF {all} - {season}', {
        n: stageIndex + 1,
        all: STAGES.length,
        season: t(stage.season),
      });
  byId('card-name').textContent = stage.name;
  byId('card-story').textContent = spoiled ? stage.lost + RETELL : stage.story;
  byId('go').textContent = t(spoiled ? 'AGAIN' : 'BREW');
  byId('card-goal').textContent = stage.goalText;
  byId('card-goal-box').hidden = false;
  elCard.hidden = false;
  setupStage();
}

/** The opening cutscene. A tap turns a page; the last one goes on to the first stage. */
const intro = cutscene({
  pages: INTRO.map((p) => ({
    place: p.step,
    name: p.name,
    story: p.story,
    picture: SCENES[p.art],
    pan: p.pan,
  })),
  label: t('Ariel and Arielle at Meiji Jingu'),
  taps: false, // a click on it goes through beginStage, like the Enter and Space keys
  onTap: () => {
    sfx.pick();
  },
  onEnd: () => {
    showStory();
  },
});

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
  rolling = null;
  stageColors = new Array<number>(6).fill(0);
  hint = null;
  idle = 0;
  dying = [];
  puffs = [];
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
  if (intro.showing) {
    intro.tap();
    return;
  }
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
    ? t('tap: {n} free specials', { n: KANPAI_GIFTS })
    : t('chains and specials fill the cup');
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

/** Picks a shelf up to roll it: the row or column through `index`. */
function grabShelf(index: number, axis: Axis): Rolling | null {
  const n = axis === 'row' ? cellY(index) : cellX(index);
  const cells = board.line(axis, n);
  if (!board.movable(index) || cells.length < 2) return null;
  selected = -1;
  hint = null;
  idle = 0;
  return { axis, n, cells, f: 0, by: 0, ok: false };
}

/** Moves the shelf in hand to `f` places from where it started. */
function slideShelf(f: number): void {
  if (!rolling) return;
  rolling.f = f;
  const by = Math.round(f);
  if (by === rolling.by) return;
  rolling.by = by;
  rolling.ok = board.canRoll(rolling.axis, rolling.n, by);
  if (rolling.ok) sfx.pick();
}

/** Lets the shelf go: it stays where it is if that lines something up, and rolls back if not. */
function dropShelf(): void {
  if (!rolling) return;
  if (phase !== 'play' || step !== 'idle') {
    rolling = null;
    return;
  }
  if (rolling.ok) {
    board.roll(rolling.axis, rolling.n, rolling.by);
    // the barrels are drawn from the roll now, so their own places can jump to their new cells
    for (const index of rolling.cells) {
      const tile = board.at(index).tile;
      if (!tile) continue;
      tile.x = cellX(index);
      tile.y = cellY(index);
    }
    rolling.f -= rolling.by;
    step = 'roll';
    sfx.swap();
  } else {
    step = 'unroll';
    if (rolling.by !== 0) sfx.nope();
  }
  showKanpai();
}

function startMove(): void {
  moves--;
  moveBurst = 0;
  chain = 1;
  yeastCleared = false;
  playerMove = true;
}

/** The shelf has rolled into place: clear what it lined up. */
function rollLanded(cells: readonly number[]): void {
  startMove();
  applyClear(board.clearMatches(board.matches(), cells));
}

/** What two specials set off together are called. */
/** What two specials swapped together are called. */
function comboName(a: Special | undefined, b: Special | undefined): string {
  const pair = [a ?? 'none', b ?? 'none'];
  const has = (special: Special): number => pair.filter((s) => s === special).length;
  const hoops = has('hoopH') + has('hoopV');
  if (has('mallet') === 2) return t('KAGAMI BIRAKI!');
  if (has('mallet') === 1) return t(has('none') ? 'LID BREAKER!' : 'GRAND OPENING!');
  if (has('tokkuri') === 2) return t('FLOOD!');
  if (has('tokkuri') === 1) return t('DOUBLE POUR!');
  if (has('masu') === 2) return t('MEGA MASU!');
  return t(hoops === 2 ? 'CROSS HOOPS!' : 'TRIPLE CROSS!');
}

/** Big words over the rack. */
function announce(text: string, size = 14, color = '#ffd257', seconds = 0.9): void {
  banner = text;
  bannerSize = size;
  bannerColor = color;
  bannerLeft = seconds;
  bannerFor = seconds;
}

/** A big blast: the screen jolts and flashes, and the board holds its breath for a beat. */
function bigBlast(jolt: number): void {
  if (reduceMotion) return;
  shake = Math.max(shake, jolt);
  flashLeft = 0.18;
  hitStop = 0.07;
}

/** Sets off the special at `index` where it stands, for a move. One beside it goes off with it. */
function fireInPlace(index: number): void {
  if (phase !== 'play' || step !== 'idle') return;
  selected = -1;
  hint = null;
  idle = 0;
  startMove();
  const partner = board.partner(index);
  if (partner < 0) {
    applyClear(board.clearSpecial(index));
    return;
  }
  announce(
    comboName(board.at(partner).tile?.special, board.at(index).tile?.special),
    18,
    '#ff9fbf',
    1.2,
  );
  bigBlast(9);
  // the two count as fired, though they go off as one
  specialsFired += 2;
  countGoal('specials', 2);
  addKanpai(6);
  applyClear(board.clearCombo(partner, index));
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
    note(t('The cup is full! Tap KANPAI! for 3 free specials.'), 4);
  }
}

/** Animates and scores what a clear did, and waits for it before anything falls. */
function applyClear(result: ClearResult): void {
  let longest = 0;
  let tiles = 0;
  const multiplier = chain; // the second match of a move scores double, the third triple
  let points = 0;
  for (const burst of result.bursts) {
    longest = Math.max(longest, burst.delay);
    const at = centre(burst.index);
    if (burst.tile) {
      tiles++;
      dying.push({ tile: burst.tile, delay: burst.delay, age: 0 });
      points += POINTS.tile;
      if (burst.tile.color >= 0) {
        countGoal('color', 1, burst.tile.color);
        stageColors[burst.tile.color] = (stageColors[burst.tile.color] ?? 0) + 1;
      }
      const color = LABELS[burst.tile.color] ?? '#fff3dc';
      later.push({
        at: burst.delay,
        run: () => {
          burstSparks(at.x, at.y, color, 5 + Math.min(4, chain));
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
      if (burst.block === 'straw') puffs.push({ name: 'burst', x: at.x, y: at.y, delay: burst.delay, age: 0 }); // prettier-ignore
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
      for (const target of far) {
        const to = centre(target);
        add('bolt', to, color);
        if (shot.special === 'tokkuri') puffs.push({ name: 'splash', x: to.x, y: to.y, delay: shot.delay + 0.1, age: 0 }); // prettier-ignore
      }
      if (shot.special === 'mallet') puffs.push({ name: 'swing', x: from.x, y: from.y - 6, delay: shot.delay, age: 0 }); // prettier-ignore
    }
    const special = shot.special;
    later.push({
      at: shot.delay,
      run: () => {
        sfx.fire(special);
        if (special === 'masu' || special === 'mallet') bigBlast(6);
        else if (!reduceMotion) shake = Math.max(shake, 3);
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
  moveBurst += tiles;
  if (chain >= 2 && !finale) {
    const name = CHAIN_NAMES[Math.min(chain, CHAIN_NAMES.length + 1) - 2] ?? '';
    announce(
      `${name} x${String(chain)}`,
      Math.min(20, 12 + chain * 2),
      chain >= 4 ? '#ff9fbf' : '#ffd257',
      1,
    );
    if (chain >= 3) bigBlast(2 + chain);
  }
  sfx.clear(chain);
  recount();
  step = 'clear';
  timer = longest + BURST_TIME;
}

function specialName(special: Special): string {
  if (special === 'hoopH' || special === 'hoopV') return t('HOOP');
  return t(special.toUpperCase());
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
      popups.push({ text: t('DELIVERED!'), x: at.x, y: at.y - 10, age: 0, color: '#ffd257', size: 6 }); // prettier-ignore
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
    if (!finale && chain >= CHAIN_GIFT) chainGift();
    return;
  }
  endMove();
}

/** A long chain drops a bonus special on the rack, so long chains get longer. */
function chainGift(): void {
  const index = board.gift(1)[0];
  if (index === undefined) return;
  const tile = board.at(index).tile;
  if (tile && chain === CHAIN_MALLET) {
    tile.special = 'mallet';
    tile.color = -1;
  }
  const at = centre(index);
  burstSparks(at.x, at.y, '#ffd257', 12);
  popups.push({ text: t('BONUS!'), x: at.x, y: at.y - 10, age: 0, color: '#ffd257', size: 6 });
  sfx.made();
}

function endMove(): void {
  recount();
  if (playerMove && moveBurst >= BIG_MOVE) {
    // a count-up bonus for a move that burst a lot of barrels
    const bonus = moveBurst * 10;
    addScore(bonus);
    popups.push({ text: t('{n} BARRELS! +{bonus}', { n: moveBurst, bonus }), x: WIDTH / 2, y: BOARD_Y + ROWS * TILE * 0.62, age: -0.6, color: '#8fd14f', size: 8 }); // prettier-ignore
    sfx.kanpai();
  }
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
      note(t('The wild yeast spread! Clear some every turn.'));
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
    note(t('No moves left on the rack: shuffled!'));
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
  announce(t('KANPAI!'), 18, '#ffd257', 1);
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
  announce(t(stageIndex === STAGES.length - 1 ? 'OFFERED!' : 'STAGE CLEAR!'), 14, '#8fd14f', 1.4);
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
  addToWall(
    stageIndex === STAGES.length - 1 ? GOLD : stageColors.indexOf(Math.max(...stageColors)),
  );
  finale = false;
  step = 'idle';
  stageIndex++;
  reportProgress(stageIndex, STAGES.length);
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
  byId('verdict').textContent = t(won ? 'KANPAI!' : 'OUT OF MOVES');
  byId('final').textContent = String(final);
  byId('rank').textContent =
    (RANKS[cleared] ?? RANKS[0]) +
    (final >= bestSoFar && final > 0 ? t(' - NEW BEST!') : t(' - BEST {n}', { n: bestSoFar }));
  byId('story').textContent = won ? WON : stage.lost;
  drawWall(canvasById('wall'));
  byId('wall-count').textContent = wallLine();
  byId('stats').textContent =
    t('{cleared} of {all} stages, {specials} specials, best chain x{chain}', {
      cleared,
      all: STAGES.length,
      specials: specialsFired,
      chain: Math.max(1, bestChain),
    }) +
    (won && batches > 0
      ? t(', {n} spare batches +{points}', { n: batches, points: POINTS.batch * batches })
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
  intro.update(dt);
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
  for (const puff of puffs) {
    if (puff.delay > 0) puff.delay -= dt;
    else puff.age += dt;
  }
  puffs = puffs.filter((puff) => puff.age < PUFF_TIME);
  for (const popup of popups) popup.age += dt;
  popups = popups.filter((popup) => popup.age < 0.9);
  for (const d of dying) {
    if (d.delay > 0) d.delay -= dt;
    else d.age += dt;
  }
  dying = dying.filter((d) => d.age < BURST_TIME);
  if (flashLeft > 0) flashLeft -= dt;
  if (phase !== 'play') return;
  if (hitStop > 0) {
    hitStop -= dt;
    return;
  }

  moveTiles(dt);
  if (step === 'clear') {
    const elapsed = dt;
    for (const job of later) job.at -= elapsed;
    const due = later.filter((job) => job.at <= 0);
    later = later.filter((job) => job.at > 0);
    for (const job of due) job.run();
  }
  timer -= dt;
  if (rolling && (step === 'roll' || step === 'unroll')) {
    // the shelf eases the rest of the way: into its new place, or back to where it was
    rolling.f *= Math.max(0, 1 - dt * 22);
    if (Math.abs(rolling.f) < 0.03) {
      const cells = rolling.cells;
      const made = step === 'roll';
      rolling = null;
      if (made) rollLanded(cells);
      else step = 'idle';
    }
  } else if (step === 'clear' && timer <= 0) startFall();
  else if (step === 'fall' && timer <= 0 && settled()) {
    if (chain === 0) {
      step = 'idle';
      showKanpai();
    } else landed();
  } else if (step === 'finale' && timer <= 0) finaleTick();
  else if (step === 'idle') {
    idle += dt;
    if (rolling) idle = 0;
    if (idle > HINT_AFTER && !hint) {
      hint = board.hint();
      hintCells = hint ? board.line(hint.axis, hint.n) : [];
    }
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
  if (flashLeft > 0) {
    ctx.globalAlpha = Math.min(0.5, flashLeft * 3);
    px('#fff', BOARD_X, BOARD_Y, COLS * TILE, ROWS * TILE);
    ctx.globalAlpha = 1;
  }
  if (bannerLeft > 0 && banner) {
    // the words punch in a little too big and settle
    const punch = reduceMotion ? 0 : Math.max(0, bannerLeft - (bannerFor - 0.12)) * 30;
    const size = Math.round(bannerSize + punch);
    const y = BOARD_Y + ROWS * TILE * 0.42 - size / 2;
    const width = Math.min(WIDTH, banner.length * size + 16);
    px('#0d1020', WIDTH / 2 - width / 2, y - 6, width, size + 12);
    px(bannerColor, WIDTH / 2 - width / 2, y - 6, width, 2);
    px(bannerColor, WIDTH / 2 - width / 2, y + size + 4, width, 2);
    txt(banner, WIDTH / 2, y, bannerColor, Math.min(size, Math.floor((WIDTH - 8) / banner.length)), 'center'); // prettier-ignore
  }
}

/** The shelter at night with its lanterns, and what the season sends drifting down. */
function drawBackdrop(): void {
  const season = SEASONS[stage.season];
  if (!drawRackBackdrop(ctx, WIDTH, HEIGHT)) px(season.sky, 0, 0, WIDTH, HEIGHT);
  for (const fleck of flecks) px(season.fleck, Math.round(fleck.x), Math.round(fleck.y), 2, 2);
}

/** The wooden rack and each cell's floor: husk, and where the offering barrels come out. */
function drawRack(): void {
  const width = COLS * TILE,
    height = ROWS * TILE;
  // the rack is the shelter's own back wall, darkened a little so the barrels stand out
  px('#0d102066', BOARD_X - 4, BOARD_Y - 4, width + 8, height + 8);
  const exits = goals.some((goal) => goal.spec.type === 'barrel') ? board.exits() : [];
  for (let index = 0; index < CELLS; index++) {
    const cell = board.at(index);
    const x = BOARD_X + cellX(index) * TILE,
      y = BOARD_Y + cellY(index) * TILE;
    if (cell.hole) {
      stamp(ctx, 'slats', x, y);
      continue;
    }
    if (cell.husk > 0) drawHusk(ctx, cell.husk, x, y);
    else px((cellX(index) + cellY(index)) % 2 ? '#0d102055' : '#0d102022', x, y, TILE, TILE);
    if (exits.includes(index)) {
      // a gold arrow: barrels leave here
      const bob = Math.floor(time * 2) % 2;
      px('#ffd257', x + 12, y + TILE - 6 + bob, 12, 2);
      px('#ffd257', x + 15, y + TILE - 4 + bob, 6, 2);
    }
    if (cell.block)
      drawBlock(ctx, cell.block.kind, cell.block.hp, Math.floor(time * 2 + index) % 2, x, y);
  }
}

function paint(tile: Tile, x: number, y: number, size = TILE): void {
  drawTile(ctx, tile.color, tile.special, tile.barrel, x, y, size);
}

/**
 * Where the barrel in `slot` of a rolling shelf is drawn, in cells. A barrel going round the end
 * is in two places at once: leaving at one end and arriving at the other.
 */
function rolledPlaces(roll: Rolling, slot: number): { x: number; y: number }[] {
  const count = roll.cells.length;
  const place = (((slot + roll.f) % count) + count) % count;
  const from = Math.floor(place) % count,
    to = (from + 1) % count,
    t = place - Math.floor(place);
  const a = roll.cells[from] ?? 0,
    b = roll.cells[to] ?? 0;
  const ax = cellX(a),
    ay = cellY(a),
    bx = cellX(b),
    by = cellY(b);
  if (t < 0.001) return [{ x: ax, y: ay }];
  if (to !== 0) return [{ x: ax + (bx - ax) * t, y: ay + (by - ay) * t }];
  const dx = roll.axis === 'row' ? 1 : 0,
    dy = 1 - dx;
  return [
    { x: ax + dx * t, y: ay + dy * t },
    { x: bx - dx * (1 - t), y: by - dy * (1 - t) },
  ];
}

/** A frame round the shelf in hand: gold when letting go would line something up. */
function drawShelfFrame(): void {
  if (!rolling || step !== 'idle') return;
  const c = rolling.ok ? '#ffd257' : 'rgba(255,243,220,0.35)';
  const row = rolling.axis === 'row';
  const x = BOARD_X + (row ? 0 : rolling.n * TILE),
    y = BOARD_Y + (row ? rolling.n * TILE : 0),
    w = row ? COLS * TILE : TILE,
    h = row ? TILE : ROWS * TILE;
  px(c, x, y, w, 2);
  px(c, x, y + h - 2, w, 2);
  px(c, x, y, 2, h);
  px(c, x + w - 2, y, 2, h);
}

function drawTiles(): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(BOARD_X, BOARD_Y, COLS * TILE, ROWS * TILE);
  ctx.clip();
  for (let index = 0; index < CELLS; index++) {
    const tile = board.at(index).tile;
    if (!tile) continue;
    const slot = rolling ? rolling.cells.indexOf(index) : -1;
    const places = rolling && slot >= 0 ? rolledPlaces(rolling, slot) : null;
    if (places?.[1]) {
      // rolling off one end: it is already coming back on at the other
      paint(
        tile,
        Math.round(BOARD_X + places[1].x * TILE),
        Math.round(BOARD_Y + places[1].y * TILE),
      );
    }
    let x = BOARD_X + (places?.[0]?.x ?? tile.x) * TILE,
      y = BOARD_Y + (places?.[0]?.y ?? tile.y) * TILE;
    if (hint && step === 'idle' && hintCells.includes(index) && !reduceMotion) {
      // the hinted shelf nudges the way it should roll
      const nudge = Math.round(Math.max(0, Math.sin(time * 6)) * 3) * Math.sign(hint.by);
      if (hint.axis === 'row') x += nudge;
      else y += nudge;
    }
    if (index === selected) y -= 2;
    x = Math.round(x);
    y = Math.round(y);
    if (tile.born >= 0 && tile.born < 0.25 && !reduceMotion) {
      // a new special pops in
      const grow = 1 + Math.sin((tile.born / 0.25) * Math.PI) * 0.3;
      const size = Math.round(TILE * grow);
      paint(tile, x - (size - TILE) / 2, y - (size - TILE) / 2, size);
    } else paint(tile, x, y);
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
  drawShelfFrame();
  for (const d of dying) {
    if (d.delay > 0) {
      paint(d.tile, Math.round(BOARD_X + d.tile.x * TILE), Math.round(BOARD_Y + d.tile.y * TILE));
      continue;
    }
    const t = d.age / BURST_TIME;
    const size = Math.round(TILE * (1 + t * 0.25) * (1 - t * t));
    const x = Math.round(BOARD_X + d.tile.x * TILE + (TILE - size) / 2),
      y = Math.round(BOARD_Y + d.tile.y * TILE + (TILE - size) / 2);
    ctx.globalAlpha = 1 - t * 0.5;
    paint(d.tile, x, y, size);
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
  for (const puff of puffs) {
    if (puff.delay > 0) continue;
    const t = puff.age / PUFF_TIME;
    const size = Math.round(TILE * (0.9 + t * 0.6));
    ctx.globalAlpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
    stamp(ctx, puff.name, Math.round(puff.x - size / 2), Math.round(puff.y - size / 2), size);
    ctx.globalAlpha = 1;
  }
  for (const spark of sparks)
    px(spark.color, Math.round(spark.x), Math.round(spark.y), spark.size, spark.size);
  for (const popup of popups)
    txt(popup.text, Math.round(popup.x), Math.round(popup.y - Math.max(0, popup.age) * 22), popup.color, popup.size, 'center'); // prettier-ignore
}

/** A goal's picture on the strip, half size. */
function goalIcon(spec: GoalSpec, x: number, y: number, size: number): void {
  if (spec.type === 'color') drawTile(ctx, spec.color, 'none', false, x, y, size);
  else if (spec.type === 'husk') drawHusk(ctx, 2, x, y, size);
  else if (spec.type === 'straw') drawBlock(ctx, 'straw', 1, 0, x, y, size);
  else if (spec.type === 'yeast') drawBlock(ctx, 'yeast', 1, 0, x, y, size);
  else if (spec.type === 'barrel') drawTile(ctx, -1, 'none', true, x, y, size);
  else drawTile(ctx, 4, 'masu', false, x, y, size);
}
function goalName(spec: GoalSpec): string {
  if (spec.type === 'color') return COLOR_NAMES[spec.color] ?? '';
  if (spec.type === 'specials') return t('SPECIALS');
  return t(spec.type.toUpperCase());
}

/** The strip over the rack: the stage, the goals with what is left of each, and the moves. */
function drawStrip(): void {
  px('#0d1020', 0, 0, WIDTH, STRIP_Y - 2);
  px('#0d1020cc', 0, STRIP_Y - 2, WIDTH, BOARD_Y - STRIP_Y - 4);
  px('#fff3dc55', 0, BOARD_Y - 7, WIDTH, 1);
  txt(`${String(stageIndex + 1)}/${String(STAGES.length)} ${t(stage.season)}`, 8, STRIP_Y + 2, '#ffb7a8', 5); // prettier-ignore
  txt(stage.name, 8, STRIP_Y + 12, '#ffd257', 7);
  // spare batches: little flasks beside the name
  for (let k = 0; k < batches; k++) stamp(ctx, 'tokkuri1', 230 + k * 14, STRIP_Y, 14);
  // moves, on the right
  const low = moves <= 3 && !finale;
  px(low ? '#c8322f' : '#33405e', WIDTH - 54, STRIP_Y, 46, 44);
  px('#fff3dc', WIDTH - 54, STRIP_Y, 46, 1);
  txt(t('MOVES'), WIDTH - 31, STRIP_Y + 5, '#fff3dc', 5, 'center');
  txt(String(Math.max(0, moves)), WIDTH - 31, STRIP_Y + 18, low && Math.floor(time * 4) % 2 ? '#ffd257' : '#fff3dc', 16, 'center'); // prettier-ignore
  // goals, along the bottom of the strip
  let x = 8;
  for (const goal of goals) {
    goalIcon(goal.spec, x, STRIP_Y + 24, 20);
    const done = goal.left <= 0;
    txt(done ? 'OK' : String(goal.left), x + 23, STRIP_Y + 27, done ? '#8fd14f' : '#fff3dc', 8);
    txt(goalName(goal.spec), x + 23, STRIP_Y + 38, '#fff3dcaa', 5);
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

/* ---------- input ---------- */

function cellAt(event: PointerEvent): number {
  const at = worldPoint(canvas, event, WIDTH, HEIGHT);
  const x = at.x - BOARD_X,
    y = at.y - BOARD_Y;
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
  if (phase !== 'play' || step !== 'idle' || rolling) return;
  held = cellAt(event);
  heldAt = { x: event.clientX, y: event.clientY };
  cursor = -1;
  if (held >= 0) canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (held < 0 || phase !== 'play' || step !== 'idle') return;
  const rect = canvas.getBoundingClientRect();
  const dx = ((event.clientX - heldAt.x) / rect.width) * WIDTH,
    dy = ((event.clientY - heldAt.y) / rect.height) * HEIGHT;
  if (!rolling) {
    // the first little way of a drag says which way the shelf rolls
    if (Math.max(Math.abs(dx), Math.abs(dy)) < TILE * 0.25) return;
    rolling = grabShelf(held, Math.abs(dx) > Math.abs(dy) ? 'row' : 'col');
    if (!rolling) {
      held = -1;
      sfx.nope();
      return;
    }
  }
  slideShelf((rolling.axis === 'row' ? dx : dy) / TILE);
});
function release(): void {
  const index = held;
  held = -1;
  if (rolling) {
    dropShelf();
    return;
  }
  if (index < 0 || phase !== 'play' || step !== 'idle') return;
  tap(index);
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', () => {
  held = -1;
  if (rolling && step === 'idle') step = 'unroll';
});

/** A tap on a cell: pick it up, put it down, or set off a picked-up special. */
function tap(index: number): void {
  if (!board.movable(index)) {
    selected = -1;
    return;
  }
  if (selected === index) {
    const tile = board.at(index).tile;
    if (tile && tile.special !== 'none') fireInPlace(index);
    else selected = -1;
  } else {
    selected = index;
    sfx.pick();
    note(
      board.at(index).tile?.special !== 'none'
        ? t('Tap it again to set it off right here.')
        : t('Drag a barrel to roll its whole shelf.'),
      2,
    );
  }
}

elKanpai.addEventListener('click', drink);
elKanpai.addEventListener('pointerdown', (event) => {
  event.stopPropagation();
});
elCard.addEventListener('click', beginStage);
byId('cut').addEventListener('click', beginStage);

const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'm' || key === 'M') {
    toggleMute();
    return;
  }
  if (key === 'Escape' && intro.showing) {
    intro.skip();
    return;
  }
  if (phase === 'story' && (key === 'Enter' || key === ' ')) {
    event.preventDefault();
    beginStage();
    return;
  }
  if (phase !== 'play' || step !== 'idle' || held >= 0) return;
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
    const axis: Axis = arrow[0] !== 0 ? 'row' : 'col';
    if (rolling || selected === cursor) {
      // with a barrel picked up, the arrows roll its shelf a place at a time; Enter lets it go
      const from = selected >= 0 ? selected : cursor;
      if (rolling?.axis !== axis) rolling = grabShelf(from, axis);
      if (!rolling) return;
      slideShelf(rolling.by + arrow[0] + arrow[1]);
      if (rolling.by % rolling.cells.length === 0) rolling = null;
      return;
    }
    const to = neighbour(cursor, arrow[0], arrow[1]);
    if (to >= 0) cursor = to;
  } else if (key === 'Enter' || key === ' ') {
    event.preventDefault();
    if (rolling) dropShelf();
    else if (cursor >= 0) tap(cursor);
  } else if (key === 'Escape') {
    if (rolling) step = 'unroll';
    selected = -1;
  }
});

/* ---------- menus ---------- */

onLevelPick(LEVELS, (picked) => {
  level = picked;
  startGame();
});
byId('again').addEventListener('click', startGame);
byId('levels').addEventListener('click', () => {
  showWallLine();
  elOver.hidden = true;
  elTitle.hidden = false;
  phase = 'title';
});
for (const icon of document.querySelectorAll<HTMLCanvasElement>('canvas.ico')) {
  const special = (icon.dataset['ico'] ?? 'masu') as Special;
  const g = icon.getContext('2d');
  if (g)
    whenArtReady(() => {
      drawTile(g, special === 'hoopH' ? 3 : 2, special, false, 0, 0, icon.width);
    });
}
(byId('banner') as HTMLImageElement).src = BANNER_SRC;
function showWallLine(): void {
  if (wallStarted()) byId('wall-line').textContent = wallLine();
}
showWallLine();

/* ---------- start ---------- */

startLoop(update, draw);
