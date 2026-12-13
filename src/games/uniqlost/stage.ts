// Uniqlost: a stage from its start to its end, and the run from stage to stage.
import { reportProgress } from '../engine/arcade';
import { itemAt } from '../engine/dom';
import { initAudio } from '../engine/audio';
import { t } from './i18n';
import {
  STAGE_MAPS,
  COLS,
  ROWS,
  TILE_COUNT,
  LAST_STAGE,
  FLASH_FIRST,
  RUSH_AT,
  LEVELS,
  BAGS_PER_STAGE,
  PHASES,
  BAG_KINDS,
  PAR_TIME,
  STAR_TIME,
  STARS,
  STAR_POINTS,
  MAX_HEARTS,
} from './config';
import type { BagKind } from './config';
import type { WarpEnd, Tile } from './types';
import { pickOne } from './random';
import { hasTag, currentHero, game } from './state';
import { titleScreen, overScreen } from './page';
import { sfx } from './sfx';
import { STORE_MAPS, tilesOf, DIR_BY_LETTER, crowdCanEnter } from './floor';
import { addScore, sparkle, floatText } from './effects';
import { snapCam } from './camera';
import { showCard, gameOver } from './screens';

/* ---------- a stage ---------- */
function startStage(): void {
  const stageMap = itemAt(STORE_MAPS, pickOne(itemAt(STAGE_MAPS, game.stage)));
  game.map = stageMap;
  game.grid = stageMap.grid;
  game.distanceCache = new Map();
  game.usedBooths = new Set();
  game.tilesOfCache = new Map();
  const start = itemAt(tilesOf('S'), 0);
  game.hero = {
    x: start[0],
    y: start[1],
    dx: 0,
    dy: 0,
    want: null,
    face: 2,
    moving: false,
    step: 0,
    startX: start[0],
    startY: start[1],
    trail: [],
    lastTile: start[1] * COLS + start[0],
    booth: -1,
    route: null,
    target: null,
  };
  game.warpEnds = [];
  game.warpByTile = new Map();
  for (const rawWarp of stageMap.warps ?? []) {
    const [rawStart, rawEnd, label] = rawWarp;
    const startEnd: WarpEnd = {
      x: rawStart[0],
      y: rawStart[1],
      dir: DIR_BY_LETTER[rawStart[2]],
      label,
    };
    const endEnd: WarpEnd = { x: rawEnd[0], y: rawEnd[1], dir: DIR_BY_LETTER[rawEnd[2]], label };
    game.warpEnds.push(startEnd, endEnd);
    game.warpByTile.set(startEnd.y * COLS + startEnd.x, {
      dir: startEnd.dir,
      to: [endEnd.x, endEnd.y],
      out: endEnd.dir,
    });
    game.warpByTile.set(endEnd.y * COLS + endEnd.x, {
      dir: endEnd.dir,
      to: [startEnd.x, startEnd.y],
      out: startEnd.dir,
    });
  }
  // each shopper's corner for scatter: the open tile nearest each corner of the floor
  const floorCorners: Tile[] = [
    [COLS - 1, 0],
    [0, 0],
    [COLS - 1, ROWS - 1],
    [0, ROWS - 1],
  ];
  game.scatterCorners = floorCorners.map((corner) => {
    let nearest: Tile | null = null;
    let nearestDistance = 1e9;
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++)
        if (crowdCanEnter(x, y)) {
          const distance = Math.hypot(x - corner[0], y - corner[1]);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = [x, y];
          }
        }
    return nearest;
  });
  // a price tag on every open tile but the start: clearing them all opens the exit
  game.tags = new Uint8Array(TILE_COUNT);
  game.tagCount = 0;
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const tile = game.grid[y]?.[x];
      if ((tile === '.' || tile === 'C') && !(x === start[0] && y === start[1])) {
        game.tags[y * COLS + x] = 1;
        game.tagCount++;
      }
    }
  // pickups, Arielle and lucky bags take the place of a tag
  game.headphoneSpots = stageMap.power.map((spot) => {
    untag(spot[0], spot[1]);
    return { x: spot[0], y: spot[1], got: false };
  });
  game.her = null;
  game.bonusItem = null;
  game.tagsTaken = 0;
  if (game.stage === LAST_STAGE) {
    const waitingSpot = pickOne(tilesOf('A'));
    game.her = { x: waitingSpot[0], y: waitingSpot[1], found: false, face: 2, step: 0 };
    untag(waitingSpot[0], waitingSpot[1]);
  }
  game.bags = [];
  game.bagsHeld = 0;
  game.bagsPaid = 0;
  game.rushShoppers = [];
  game.flash = null;
  game.nextFlashT = FLASH_FIRST;
  game.sneakersT = 0;
  game.sweaterT = 0;
  game.hitThisStage = false;
  game.rushDone = game.stage === LAST_STAGE;
  game.rushT = itemAt(RUSH_AT, LEVELS.indexOf(game.level));
  // lucky bags: three per store floor, by the shelves, away from the start and from each other
  if (game.stage < LAST_STAGE) {
    const pool = stageMap.shelves.filter(
      (shelf) =>
        Math.abs(shelf.at[0] - start[0]) + Math.abs(shelf.at[1] - start[1]) > 6 &&
        crowdCanEnter(shelf.at[0], shelf.at[1]),
    );
    let guard = 0;
    while (game.bags.length < BAGS_PER_STAGE && pool.length && guard++ < 200) {
      const farFromOtherBags = pool.filter(
        (shelf) =>
          !game.bags.some(
            (bag) => Math.abs(bag.x - shelf.at[0]) + Math.abs(bag.y - shelf.at[1]) < 10,
          ),
      );
      const shelf = pickOne(farFromOtherBags.length ? farFromOtherBags : pool);
      pool.splice(pool.indexOf(shelf), 1);
      game.bags.push({
        x: shelf.at[0],
        y: shelf.at[1],
        state: 'shelf',
        content: drawLuckyBagContent(),
      });
    }
    for (const bag of game.bags) untag(bag.x, bag.y);
  }
  game.tagTotal = game.tagCount;
  // the crowd starts at its posts and joins in a few seconds apart
  game.crowd = [];
  const crowdSize = itemAt(game.level.crowd, game.stage);
  const joinAfter = [1, 3, 5, 7];
  for (let kind = 0; kind < crowdSize; kind++) {
    const post = itemAt(stageMap.staff, kind);
    game.crowd.push({
      kind,
      x: post[0],
      y: post[1],
      postX: post[0],
      postY: post[1],
      dx: 0,
      dy: 0,
      mode: 'wait',
      wait: itemAt(joinAfter, kind),
      face: 1,
      step: 0,
      charge: 0,
    });
  }
  game.phaseIndex = 0;
  game.phaseT = itemAt(PHASES, 0).seconds;
  game.headphonesT = 0;
  game.bumpChain = 0;
  game.caughtT = 0;
  game.invulnT = 0;
  game.hideTime = 0;
  game.heroHidden = false;
  game.popups = [];
  game.particles = [];
  game.stageTime = 0;
  game.exitFlashT = 0;
  snapCam();
  showCard();
}
/* Takes a tag off tile (x, y), if there is one there, without scoring it. */
function untag(x: number, y: number): void {
  const tileIndex = y * COLS + x;
  if (hasTag(tileIndex)) {
    game.tags[tileIndex] = 0;
    game.tagCount--;
  }
}
/* What's in a lucky bag: one of BAG_KINDS by its odds. */
function drawLuckyBagContent(): BagKind {
  let totalWeight = 0;
  for (const kind of BAG_KINDS) totalWeight += kind.weight;
  let roll = Math.random() * totalWeight;
  for (const kind of BAG_KINDS) {
    roll -= kind.weight;
    if (roll <= 0) return kind;
  }
  return itemAt(BAG_KINDS, 0);
}
/* After he's caught: everyone back to the start of the stage, the tags as they are. */
export function resetPositions(): void {
  const player = currentHero();
  player.x = player.startX;
  player.y = player.startY;
  player.dx = 0;
  player.dy = 0;
  player.want = null;
  player.trail = [];
  player.lastTile = player.startY * COLS + player.startX;
  game.heroHidden = false;
  game.hideTime = 0;
  const joinAfter = [1, 2.5, 4, 5.5];
  game.crowd.forEach((shopper, index) => {
    shopper.x = shopper.postX;
    shopper.y = shopper.postY;
    shopper.dx = 0;
    shopper.dy = 0;
    shopper.mode = 'wait';
    shopper.wait = itemAt(joinAfter, index);
    shopper.charge = 0;
  });
  if (game.her?.found === true) {
    game.her.x = player.x;
    game.her.y = player.y;
  }
  game.headphonesT = 0;
  game.invulnT = 1.5;
  game.phaseIndex = 0;
  game.phaseT = itemAt(PHASES, 0).seconds;
}

/* ---------- from stage to stage ---------- */
/* He's out: the stage's points, its star, and on the street the win. The next stage follows in clearT. */
export function stageClear(): void {
  game.gameState = 'clear';
  game.clearT = 3.2;
  const stagePoints = 1000 * (game.stage + 1);
  const timePoints = Math.max(0, Math.round((PAR_TIME - game.stageTime) * 20));
  addScore(stagePoints + timePoints);
  game.stageTally = t('STAGE {n} CLEAR +{stage}<br>TIME BONUS +{time}', {
    n: game.stage + 1,
    stage: stagePoints,
    time: timePoints,
  });
  // stage 2's star is for paying for every bag, stage 3's for its time, the others' for not getting caught
  const star =
    game.stage === 1
      ? game.bagsPaid >= BAGS_PER_STAGE
      : game.stage === 2
        ? game.stageTime < STAR_TIME
        : !game.hitThisStage;
  game.stars.push(star);
  const starText = itemAt(STARS, game.stage);
  if (star) {
    addScore(STAR_POINTS);
    game.stageTally += `<br>&#9733; ${starText} +${String(STAR_POINTS)}`;
  } else game.stageTally += t('<br>NO STAR ({star})', { star: starText });
  sfx.clear();
  const player = currentHero();
  sparkle(player.x, player.y - 0.5, 30);
  floatText(
    player.x,
    player.y - 2,
    game.stage === LAST_STAGE ? t('HOME FREE!') : t('STAGE CLEAR!'),
    '#ffd84a',
    3,
  );
  if (game.stage === LAST_STAGE) {
    const heartPoints = game.hearts * 1000;
    addScore(5000 + heartPoints);
    game.stageTally += t('<br>WIN +5000 &middot; HEARTS +{n}', { n: heartPoints });
  }
}
export function nextStage(): void {
  // Stages count from 0, so the one just cleared is the (stage + 1)th of LAST_STAGE + 1.
  reportProgress(game.stage + 1, LAST_STAGE + 1);
  if (game.stage >= LAST_STAGE) {
    gameOver(true);
    return;
  }
  game.stage++;
  startStage();
}
export function startGame(): void {
  initAudio();
  titleScreen.hidden = true;
  overScreen.hidden = true;
  game.stage = 0;
  game.score = 0;
  game.hearts = MAX_HEARTS;
  game.runTime = 0;
  game.stageTally = '';
  game.bonusFinds = [];
  game.bagsOpened = [];
  game.stars = [];
  game.seenMarks = new Set();
  game.markTip = null;
  startStage();
}
