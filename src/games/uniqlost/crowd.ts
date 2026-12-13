// Uniqlost: the crowd's minds: where each shopper heads and which way it turns.
import { itemAt, need } from '../engine/dom';
import { GREETER, BARGAIN_HUNTER, COLS, CART_GUY } from './config';
import type { Shopper, Tile, Direction, RushShopper } from './types';
import { pickOne } from './random';
import { currentHero, game } from './state';
import { distancesTo, DIRS, crowdCanEnter } from './floor';
import { warpFrom } from './walk';

/* ---------- the crowd ----------
   Like the maze-chase classic: each shopper heads for its own target tile, chosen by its character, and at each
   tile centre takes the way on that brings it closest (never turning back unless boxed in). */

/* A shopper's target tile, or null to wander. */
function crowdTarget(shopper: Shopper): Tile | null {
  const player = currentHero();
  const heroX = Math.round(player.x);
  const heroY = Math.round(player.y);
  if (shopper.mode === 'sulk') return [shopper.postX, shopper.postY];
  if (shopper.mode === 'scatter') return itemAt(game.scatterCorners, shopper.kind);
  if (game.heroHidden) return itemAt(game.scatterCorners, shopper.kind);
  switch (shopper.kind) {
    case GREETER:
      return [heroX, heroY]; // right behind him
    case BARGAIN_HUNTER: {
      // the bargain hunter only wants the lucky bags: she races him for the one nearest him. With none left
      // on the shelves, she comes after him like everyone else.
      const spots: Tile[] = game.bags
        .filter((bag) => bag.state === 'shelf')
        .map((bag) => [bag.x, bag.y]);
      if (!spots.length) return [heroX, heroY];
      const fromHim = distancesTo(heroX, heroY);
      let target = itemAt(spots, 0);
      let nearestDistance = 1e9;
      for (const spot of spots) {
        let distance = itemAt(fromHim, spot[1] * COLS + spot[0]);
        if (distance < 0) distance = 999;
        if (distance < nearestDistance) {
          nearestDistance = distance;
          target = spot;
        }
      }
      return target;
    }
    case CART_GUY: {
      // four tiles ahead of him, to cut him off
      const facing = itemAt(DIRS, player.face);
      let aheadX = heroX;
      let aheadY = heroY;
      for (let tiles = 0; tiles < 4; tiles++) {
        if (crowdCanEnter(aheadX + facing[0], aheadY + facing[1])) {
          aheadX += facing[0];
          aheadY += facing[1];
        } else break;
      }
      return [aheadX, aheadY];
    }
    default:
      return shopper.charge > 0 ? [heroX, heroY] : null; // LOST_TOURIST: wanders until he spots him
  }
}
/* Whether a shopper can see him: same row or column, close, nothing in between. */
export function sees(shopper: Shopper): boolean {
  const player = currentHero();
  const shopperX = Math.round(shopper.x);
  const shopperY = Math.round(shopper.y);
  const heroX = Math.round(player.x);
  const heroY = Math.round(player.y);
  if (game.heroHidden || (shopperX !== heroX && shopperY !== heroY)) return false;
  const distance = Math.abs(shopperX - heroX) + Math.abs(shopperY - heroY);
  if (distance > 12) return false;
  const stepX = Math.sign(heroX - shopperX);
  const stepY = Math.sign(heroY - shopperY);
  for (let tiles = 1; tiles < distance; tiles++)
    if (!crowdCanEnter(shopperX + stepX * tiles, shopperY + stepY * tiles)) return false;
  return true;
}
/** A way a shopper could go on from a tile centre, and the tile it leads to. */
interface WayOn {
  way: Direction;
  to: Tile;
}
/* A shopper's choice of way at tile centre (tileX, tileY). */
export function crowdDecide(shopper: Shopper, tileX: number, tileY: number): void {
  if (shopper.mode === 'sulk' && tileX === shopper.postX && tileY === shopper.postY) {
    shopper.mode = 'wait';
    shopper.wait = 1.5;
    shopper.dx = 0;
    shopper.dy = 0;
    return;
  }
  // options: the open ways on (no turning back unless boxed in), plus a warp if it's standing at one
  let options: WayOn[] = [];
  let back: WayOn | null = null;
  const warp = game.warpByTile.get(tileY * COLS + tileX);
  for (const way of DIRS) {
    let to: Tile | null = null;
    if (crowdCanEnter(tileX + way[0], tileY + way[1])) to = [tileX + way[0], tileY + way[1]];
    else if (warp?.dir[0] === way[0] && warp.dir[1] === way[1]) to = warp.to;
    if (!to) continue;
    if (way[0] === -shopper.dx && way[1] === -shopper.dy && (shopper.dx || shopper.dy)) {
      back = { way, to };
      continue;
    }
    options.push({ way, to });
  }
  if (!options.length) {
    if (back) options = [back];
    else {
      shopper.dx = 0;
      shopper.dy = 0;
      return;
    }
  }
  let choice: WayOn | undefined;
  if (shopper.mode === 'scared') {
    // keep away from him, give or take
    const player = currentHero();
    const fromHim = distancesTo(Math.round(player.x), Math.round(player.y));
    let farthest = -1;
    for (const option of options) {
      const distance = itemAt(fromHim, option.to[1] * COLS + option.to[0]) + Math.random() * 3;
      if (distance > farthest) {
        farthest = distance;
        choice = option;
      }
    }
  } else {
    const target = crowdTarget(shopper);
    if (target) {
      // the way that's fewest steps from the target, with a little dither to break ties
      const toTarget = distancesTo(target[0], target[1]);
      let nearest = 1e9;
      for (const option of options) {
        let distance = itemAt(toTarget, option.to[1] * COLS + option.to[0]);
        if (distance < 0) distance = 9999;
        distance += Math.random() * 0.3;
        if (distance < nearest) {
          nearest = distance;
          choice = option;
        }
      }
    } else {
      // wander: mostly straight on
      choice = options.find(
        (option) => option.way[0] === shopper.dx && option.way[1] === shopper.dy,
      );
      if (!choice || Math.random() < 0.4) choice = pickOne(options);
    }
  }
  const chosen = need(choice, 'a way on');
  shopper.dx = chosen.way[0];
  shopper.dy = chosen.way[1];
  if (shopper.dx) shopper.face = shopper.dx;
  if (!crowdCanEnter(tileX + shopper.dx, tileY + shopper.dy))
    warpFrom(shopper, tileX, tileY, chosen.way);
}
/* A rush shopper's choice at a tile centre: mostly toward the flash sale while there is one, otherwise
   wandering. They don't take warps. */
export function rushShopperDecide(shopper: RushShopper, tileX: number, tileY: number): void {
  const options: Direction[] = [];
  for (const way of DIRS) {
    if (
      crowdCanEnter(tileX + way[0], tileY + way[1]) &&
      !(way[0] === -shopper.dx && way[1] === -shopper.dy && (shopper.dx || shopper.dy))
    )
      options.push(way);
  }
  if (!options.length) {
    for (const way of DIRS) if (crowdCanEnter(tileX + way[0], tileY + way[1])) options.push(way);
  }
  if (!options.length) {
    shopper.dx = 0;
    shopper.dy = 0;
    return;
  }
  let choice: Direction | undefined;
  if (game.flash && Math.random() < 0.8) {
    const toSale = distancesTo(game.flash.x, game.flash.y);
    let nearest = 1e9;
    for (const way of options) {
      let distance = itemAt(toSale, (tileY + way[1]) * COLS + tileX + way[0]);
      if (distance < 0) distance = 999;
      distance += Math.random() * 1.5;
      if (distance < nearest) {
        nearest = distance;
        choice = way;
      }
    }
  } else {
    choice = options.find((way) => way[0] === shopper.dx && way[1] === shopper.dy);
    if (!choice || Math.random() < 0.35) choice = pickOne(options);
  }
  const chosen = need(choice, 'a way on');
  shopper.dx = chosen[0];
  shopper.dy = chosen[1];
  if (shopper.dx) shopper.face = shopper.dx;
}
