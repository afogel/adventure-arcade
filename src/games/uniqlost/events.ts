// Uniqlost: things that happen on the floor: pickups, the sale, being caught.
import { itemAt } from '../engine/dom';
import { t } from './i18n';
import {
  COLS,
  BONUS_AT,
  MAX_HEARTS,
  BAG_PAY,
  BONUS_POINTS,
  ITEM_NAMES,
  TILE_COUNT,
  FLASH_LEN,
  RUSH_SIZE,
  LEVELS,
} from './config';
import type { Tile, Direction, Shopper } from './types';
import { pickOne } from './random';
import { currentMap, hasTag, currentHero, game } from './state';
import { sfx } from './sfx';
import { exitOpen, tileAt, tilesOf, crowdCanEnter, DIRS, heroCanEnter } from './floor';
import { floatText, addScore, sparkle, say } from './effects';
import { stageClear } from './stage';

function announceExitOpen(x: number, y: number): void {
  game.exitFlashT = 2.5;
  sfx.open();
  floatText(x, y - 2, t('{exit} IS OPEN!', { exit: t(currentMap().exitLabel) }), '#8fd14f', 2.2);
}
/* He reached tile (x, y): whatever is on it happens. */
export function arriveAt(x: number, y: number): void {
  const tileIndex = y * COLS + x;
  if (hasTag(tileIndex)) {
    game.tags[tileIndex] = 0;
    game.tagCount--;
    game.tagsTaken++;
    addScore(game.flash?.onAisle.has(tileIndex) === true ? 20 : 10);
    sfx.tag();
    if (BONUS_AT.includes(game.tagsTaken)) spawnBonus();
    if (game.tagCount === 0) {
      addScore(1000, x, y - 1, '#ffd84a', t('EVERY TAG! +1000'));
      if (exitOpen()) announceExitOpen(x, y);
      else floatText(x, y - 2, t('NOW FIND ARIELLE!'), '#ff9ad8', 2);
    }
  }
  for (const spot of game.headphoneSpots) {
    if (!spot.got && spot.x === x && spot.y === y) {
      spot.got = true;
      addScore(50);
      putOnHeadphones(x, y);
    }
  }
  for (const bag of game.bags) {
    if (bag.state === 'shelf' && bag.x === x && bag.y === y) {
      bag.state = 'held';
      game.bagsHeld++;
      game.bagsOpened.push(bag.content.id);
      addScore(100);
      sfx.bonus();
      sparkle(x, y, 16, ['#e23b4e', '#ffd84a', '#fff6e6']);
      floatText(
        x,
        y - 1.2,
        t('LUCKY BAG: {item}', { item: bag.content.name }),
        bag.content.id === 'dud' ? '#ffb0b0' : '#ffd84a',
        1.8,
      );
      if (bag.content.id === 'phones') putOnHeadphones(x, y);
      else if (bag.content.id === 'speed') game.sneakersT = 7;
      else if (bag.content.id === 'heart') {
        if (game.hearts < MAX_HEARTS) game.hearts++;
        else addScore(500, x, y - 2.2, '#ffd84a', t('FULL HEARTS +500'));
      } else game.sweaterT = 5;
      if (game.bagsHeld === 1) floatText(x, y - 2.4, t('PAY AT A TILL!'), '#8fd14f', 1.8);
    }
  }
  if (game.bagsHeld > 0 && tileAt(x, y) === 'C') {
    const pay = BAG_PAY * game.bagsHeld;
    game.bagsPaid += game.bagsHeld;
    addScore(
      pay,
      x,
      y - 1,
      '#8fd14f',
      t(game.bagsHeld > 1 ? 'PAID FOR {n} BAGS +{pay}' : 'PAID FOR {n} BAG +{pay}', {
        n: game.bagsHeld,
        pay,
      }),
    );
    game.bagsHeld = 0;
    sfx.open();
    sparkle(x, y, 16, ['#ffd84a', '#fff6e6']);
  }
  if (game.bonusItem?.x === x && game.bonusItem.y === y) {
    const bonusPoints = itemAt(BONUS_POINTS, game.stage);
    addScore(
      bonusPoints,
      x,
      y - 1,
      '#ffd84a',
      `${ITEM_NAMES[game.bonusItem.kind]} +${String(bonusPoints)}`,
    );
    sfx.item();
    sparkle(x, y, 14);
    game.bonusFinds.push(game.bonusItem.kind);
    game.bonusItem = null;
  }
  const tile = tileAt(x, y);
  if (tile === 'E') {
    if (exitOpen()) {
      if (game.bagsHeld > 0) {
        floatText(x, y - 2.6, t('BEEP! UNPAID BAGS STAY HERE'), '#ff7a8a', 2.4);
        game.bagsHeld = 0;
      }
      stageClear();
    } else
      say(
        game.tagCount > 0 ? t('{n} TAGS LEFT!', { n: game.tagCount }) : t('FIND ARIELLE!'),
        '#ff7a8a',
      );
  }
  if (game.her && !game.her.found && game.her.x === x && game.her.y === y) {
    game.her.found = true;
    addScore(500, x, y - 1, '#ff9ad8', t('FOUND HER! +500'));
    sfx.her();
    sparkle(x, y, 20, ['#ff9ad8', '#ffd84a', '#fff6e6']);
    currentHero().trail = [];
    if (exitOpen()) announceExitOpen(x, y);
    else floatText(x, y - 2, t('NOW CLEAR THE TAGS!'), '#ffd84a', 2);
  }
  if (tile === 'H' && !game.usedBooths.has(tileIndex)) {
    game.heroHidden = true;
    game.hideTime = 0;
    currentHero().booth = tileIndex;
    sfx.hide();
    floatText(x, y - 1.4, t('HIDING...'), '#c8a8ff', 1);
  }
}
/* Headphones on: he can't hear the crowd, and they're scared of him (turning around). */
function putOnHeadphones(x: number, y: number): void {
  game.headphonesT = game.level.power;
  game.bumpChain = 0;
  sfx.power();
  floatText(x, y - 1.2, t("CAN'T HEAR YOU!"), '#7fd0ff', 1.4);
  for (const shopper of game.crowd) {
    if (shopper.mode !== 'sulk') {
      if (shopper.mode === 'chase' || shopper.mode === 'scatter') {
        shopper.dx = -shopper.dx;
        shopper.dy = -shopper.dy;
      }
      shopper.mode = shopper.mode === 'wait' ? 'wait' : 'scared';
    }
  }
}
/* A flash sale on one aisle: its tags count double, and the rush heads for it. The aisle is the best of a
   dozen tries: a run of up to nine open tiles across or down through a random tag, with the most tags on it. */
export function startFlashSale(): void {
  const tagged: number[] = [];
  for (let tileIndex = 0; tileIndex < TILE_COUNT; tileIndex++)
    if (hasTag(tileIndex)) tagged.push(tileIndex);
  if (tagged.length < 6) return;
  let aisle: Tile[] | null = null;
  let aisleTags = 0;
  const acrossAndDown: Direction[] = [
    [1, 0],
    [0, 1],
  ];
  for (let attempt = 0; attempt < 12; attempt++) {
    const origin = pickOne(tagged);
    const originX = origin % COLS;
    const originY = Math.floor(origin / COLS);
    for (const direction of acrossAndDown) {
      const run: Tile[] = [[originX, originY]];
      for (let offset = 1; offset <= 4; offset++) {
        const x = originX + direction[0] * offset;
        const y = originY + direction[1] * offset;
        if (tileAt(x, y) === '#') break;
        run.push([x, y]);
      }
      for (let offset = 1; offset <= 4; offset++) {
        const x = originX - direction[0] * offset;
        const y = originY - direction[1] * offset;
        if (tileAt(x, y) === '#') break;
        run.unshift([x, y]);
      }
      const tagsOnRun = run.filter((tile) => hasTag(tile[1] * COLS + tile[0])).length;
      if (tagsOnRun > aisleTags) {
        aisleTags = tagsOnRun;
        aisle = run;
      }
    }
  }
  if (!aisle) return;
  const onAisle = new Set<number>();
  for (const tile of aisle) onAisle.add(tile[1] * COLS + tile[0]);
  const middle = itemAt(aisle, Math.floor(aisle.length / 2));
  game.flash = { onAisle, tiles: aisle, x: middle[0], y: middle[1], timeLeft: FLASH_LEN };
  floatText(middle[0], middle[1] - 1.5, t('FLASH SALE! 50% OFF'), '#ff7ad0', 2);
  sfx.bonus();
}
/* Doors open: a crowd of sale shoppers pours in at the entrance, one after another. */
export function startRush(): void {
  game.rushDone = true;
  const entrances = tilesOf('E');
  const count = itemAt(RUSH_SIZE, LEVELS.indexOf(game.level));
  for (let index = 0; index < count; index++) {
    const entrance = itemAt(entrances, index % entrances.length);
    game.rushShoppers.push({
      x: entrance[0],
      y: entrance[1],
      dx: 0,
      dy: 0,
      look: index % 4,
      face: 1,
      step: 0,
      wait: index * 0.9,
    });
  }
  const door = itemAt(entrances, 0);
  floatText(door[0], door[1] - 2, t('DOORS OPEN! SALE RUSH!'), '#ff7ad0', 2.4);
  sfx.caught();
}
/* Like a bonus fruit: a sale item turns up by a shelf, away from him, for ten seconds. */
function spawnBonus(): void {
  const player = currentHero();
  const heroX = Math.round(player.x);
  const heroY = Math.round(player.y);
  const spots = currentMap().shelves.filter(
    (shelf) =>
      Math.abs(shelf.at[0] - heroX) + Math.abs(shelf.at[1] - heroY) > 5 &&
      crowdCanEnter(shelf.at[0], shelf.at[1]),
  );
  if (!spots.length) return;
  const shelf = pickOne(spots);
  game.bonusItem = { x: shelf.at[0], y: shelf.at[1], kind: shelf.kind, timeLeft: 10 };
  floatText(shelf.at[0], shelf.at[1] - 1.4, t('SALE!'), '#ffd84a', 1.6);
  sfx.bonus();
}
/* Out of the booth onto the open floor beside it, trying down, right, up, left. Never into another booth
   (standing in one he didn't walk into wouldn't hide him): with only booths around he stays put. */
export function kickOutOfBooth(): void {
  const player = currentHero();
  const centreX = Math.round(player.x);
  const centreY = Math.round(player.y);
  for (let attempt = 0; attempt < 4; attempt++) {
    const direction = itemAt(DIRS, (attempt + 2) % 4);
    const x = centreX + direction[0];
    const y = centreY + direction[1];
    if (heroCanEnter(x, y) && tileAt(x, y) !== 'H') {
      player.x = x;
      player.y = y;
      player.dx = 0;
      player.dy = 0;
      player.lastTile = y * COLS + x;
      return;
    }
  }
}
/* A shopper caught him: a heart gone, and his bags and power-ups with it. */
export function caughtBySomeone(shopper: Shopper): void {
  game.gameState = 'caught';
  game.caughtT = 1.8;
  game.caughtBy = shopper;
  game.hearts--;
  game.hitThisStage = true;
  sfx.caught();
  const player = currentHero();
  player.dx = 0;
  player.dy = 0;
  if (game.bagsHeld > 0) {
    floatText(player.x, player.y - 2.4, t('DROPPED THE LUCKY BAGS!'), '#ff7a8a', 1.8);
    game.bagsHeld = 0;
  }
  game.sweaterT = 0;
  game.sneakersT = 0;
}
