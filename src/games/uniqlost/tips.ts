// Uniqlost: first sightings: naming each kind of thing the first time it comes on screen.
import { TILE, TILE_COUNT, COLS, LAST_STAGE } from './config';
import type { Tile, MarkKind } from './types';
import { currentHero, hasTag, game } from './state';
import { reduceMotion, ctx } from './page';
import { tilesOf } from './floor';
import { bubble } from './brush';
import { MARK_KINDS, MARKS } from './marks';

/* First sightings: the first time each kind of marker is on screen in a run, it's ringed and named for a few
   seconds, one at a time. */
function onScreen(x: number, y: number): boolean {
  const screenX = (x * TILE + TILE / 2 - game.camX) * game.scale;
  const screenY = (y * TILE + TILE / 2 - game.camY) * game.scale;
  return (
    screenX > 24 && screenX < game.viewWidth - 24 && screenY > 40 && screenY < game.viewHeight - 24
  );
}
/* The first of `tiles` on screen, or null. */
function firstOnScreen(tiles: readonly Tile[]): Tile | null {
  for (const tile of tiles) if (onScreen(tile[0], tile[1])) return tile;
  return null;
}
/* Where a marker of this kind is on screen to be named, if anywhere. */
function markSpot(kind: MarkKind): Tile | null {
  if (kind === 'tag') {
    // the nearest tag to him on screen, but not under his feet
    const player = currentHero();
    let nearestTag: Tile | null = null;
    let nearestDistance = 1e9;
    for (let tileIndex = 0; tileIndex < TILE_COUNT; tileIndex++) {
      if (!hasTag(tileIndex)) continue;
      const x = tileIndex % COLS;
      const y = Math.floor(tileIndex / COLS);
      const distance = Math.abs(x - player.x) + Math.abs(y - player.y);
      if (distance > 0.5 && distance < nearestDistance && onScreen(x, y)) {
        nearestDistance = distance;
        nearestTag = [x, y];
      }
    }
    return nearestTag;
  }
  if (kind === 'her')
    return game.her && !game.her.found ? firstOnScreen([[game.her.x, game.her.y]]) : null;
  if (kind === 'exit') return firstOnScreen(tilesOf('E'));
  if (kind === 'phones')
    return firstOnScreen(
      game.headphoneSpots.filter((spot) => !spot.got).map((spot): Tile => [spot.x, spot.y]),
    );
  if (kind === 'luck')
    return firstOnScreen(
      game.bags.filter((bag) => bag.state === 'shelf').map((bag): Tile => [bag.x, bag.y]),
    );
  if (kind === 'till') return game.stage < LAST_STAGE ? firstOnScreen(tilesOf('C')) : null;
  if (kind === 'warp')
    return firstOnScreen(game.warpEnds.map((warpEnd): Tile => [warpEnd.x, warpEnd.y]));
  return game.bonusItem ? firstOnScreen([[game.bonusItem.x, game.bonusItem.y]]) : null;
}
export function updateMarkTip(deltaSeconds: number): void {
  if (game.markTip) {
    game.markTip.timeLeft -= deltaSeconds;
    // a tag picked up while it's named: that's the point made
    if (game.markTip.kind === 'tag' && !hasTag(game.markTip.y * COLS + game.markTip.x))
      game.markTip.timeLeft = Math.min(game.markTip.timeLeft, 0.4);
    if (game.markTip.timeLeft <= 0) {
      game.markTip = null;
      game.markTipGap = 0.6;
    }
    return;
  }
  if (game.markTipGap > 0) {
    game.markTipGap -= deltaSeconds;
    return;
  }
  for (const kind of MARK_KINDS) {
    if (game.seenMarks.has(kind)) continue;
    const spot = markSpot(kind);
    if (!spot) continue;
    game.seenMarks.add(kind);
    game.markTip = { kind, x: spot[0], y: spot[1], timeLeft: 3 };
    return;
  }
}
export function drawMarkTip(): void {
  if (!game.markTip) return;
  const mark = MARKS[game.markTip.kind];
  const centreX = game.markTip.x * TILE + TILE / 2;
  const centreY = game.markTip.y * TILE + TILE / 2;
  const radius = 17 + (reduceMotion ? 0 : 3 * Math.sin(game.clock * 8));
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1a1020';
  ctx.beginPath();
  ctx.arc(centreX, centreY, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#fff6e6';
  ctx.stroke();
  bubble(
    mark.tip ? mark.tip() : mark.label.toUpperCase(),
    centreX,
    centreY - radius + 4,
    '#1a1020',
  );
}
