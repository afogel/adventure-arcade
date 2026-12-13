// Uniqlost: drawing the frame: the floor and all that is on it.
import { itemAt } from '../engine/dom';
import { clamp } from '../engine/draw';
import { t } from './i18n';
import { drawIcon } from './icons';
import { TILE, WORLD_WIDTH, WORLD_HEIGHT, ROWS, COLS, TILE_COUNT, KINDS } from './config';
import type { Shopper, RushShopper, Tile } from './types';
import { currentMap, hasTag, currentHero, game } from './state';
import { reduceMotion, ctx } from './page';
import { BACKGROUNDS, loaded, manImg, herImg } from './sprites';
import { exitOpen, goalTiles, STORE_MAPS, tilesOf, touchingGroups } from './floor';
import { worldText, bubble } from './brush';
import { drawRushShopper, drawShopper, drawPerson } from './people';
import { updateGoalbar, drawTagMark } from './marks';
import { drawMarkTip } from './tips';
import { drawHud } from './hud';

/* A pulsing ring and a bobbing arrow over a goal tile. */
function beacon(x: number, y: number, colour: string): void {
  const centreX = x * TILE + TILE / 2;
  const centreY = y * TILE + TILE / 2;
  const pulse = reduceMotion ? 0.5 : (game.clock * 1.4) % 1;
  ctx.strokeStyle = colour;
  ctx.globalAlpha = 1 - pulse;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(centreX, centreY + 6, 8 + pulse * 16, (8 + pulse * 16) * 0.45, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  const bob = reduceMotion ? 0 : Math.round(Math.sin(game.clock * 5) * 3);
  ctx.fillStyle = '#1a1020';
  ctx.beginPath();
  ctx.moveTo(centreX - 8, centreY - 30 + bob);
  ctx.lineTo(centreX + 8, centreY - 30 + bob);
  ctx.lineTo(centreX, centreY - 20 + bob);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(centreX - 5, centreY - 29 + bob);
  ctx.lineTo(centreX + 5, centreY - 29 + bob);
  ctx.lineTo(centreX, centreY - 23 + bob);
  ctx.fill();
}
/* Where he's walking to: a dotted trail along the route and a ring on the tile, plus a ripple where the finger
   landed. */
function drawRoute(): void {
  if (game.tapMark) {
    game.tapMark.age += 1 / 60;
    if (game.tapMark.age > 0.4) game.tapMark = null;
    else {
      ctx.strokeStyle = `rgba(255,255,255,${String(1 - game.tapMark.age / 0.4)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(game.tapMark.x, game.tapMark.y, 6 + game.tapMark.age * 40, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (!game.hero?.route || game.gameState !== 'play') return;
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  game.hero.route.forEach((tile, index) => {
    if (index % 2) return;
    ctx.fillRect(tile[0] * TILE + TILE / 2 - 2, tile[1] * TILE + TILE / 2 + 8, 4, 4);
  });
  if (game.hero.target) {
    const centreX = game.hero.target[0] * TILE + TILE / 2;
    const centreY = game.hero.target[1] * TILE + TILE / 2 + 10;
    const pulse = reduceMotion ? 0 : Math.sin(game.clock * 8) * 1.5;
    ctx.strokeStyle = '#1a1020';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(centreX, centreY, 11 + pulse, 5 + pulse * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
/* One frame of the floor, drawn back to front in world pixels, then the screen-space overlays and the HUD. */
export function draw(): void {
  ctx.setTransform(game.pixelRatio, 0, 0, game.pixelRatio, 0, 0);
  ctx.fillStyle = '#120d0c';
  ctx.fillRect(0, 0, game.viewWidth, game.viewHeight);
  if (!game.map) {
    drawHud();
    return;
  }
  const worldScale = game.scale * game.pixelRatio;
  ctx.setTransform(worldScale, 0, 0, worldScale, -game.camX * worldScale, -game.camY * worldScale);
  const open = exitOpen();
  const goals = game.gameState === 'play' || game.gameState === 'caught' ? goalTiles() : null;
  drawFloor();
  drawBooths();
  drawWarps();
  drawExits(open);
  drawSaleSigns();
  drawTags();
  drawPickups();
  drawRoute();
  if (goals)
    for (const goal of goals) {
      const isHer =
        game.her !== null && !game.her.found && goal[0] === game.her.x && goal[1] === game.her.y;
      beacon(goal[0], goal[1], open ? '#8fd14f' : isHer ? '#ff9ad8' : '#ffd84a');
    }
  drawActors();
  drawCarried();
  if (game.gameState === 'caught' && game.caughtBy) drawCaught(game.caughtBy);
  drawEffects();
  if (game.gameState === 'play') drawMarkTip();
  // screen space
  ctx.setTransform(game.pixelRatio, 0, 0, game.pixelRatio, 0, 0);
  drawWashes();
  if (goals) drawEdgeArrows(goals, open);
  drawHud();
  updateGoalbar();
}
/* The store map (or, until it loads, a plain floor with the walls blocked in). */
function drawFloor(): void {
  ctx.imageSmoothingEnabled = true;
  const background = itemAt(BACKGROUNDS, STORE_MAPS.indexOf(currentMap()));
  if (loaded(background)) ctx.drawImage(background, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  else {
    ctx.fillStyle = '#e8c896';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++)
        if (game.grid[y]?.[x] === '#') {
          ctx.fillStyle = '#7a5a40';
          ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        }
  }
  ctx.imageSmoothingEnabled = false;
}
/* Used fitting rooms get their curtain drawn (in tile order). */
function drawBooths(): void {
  const booths = [...game.usedBooths].sort((left, right) => left - right);
  for (const booth of booths) {
    const left = (booth % COLS) * TILE;
    const top = Math.floor(booth / COLS) * TILE;
    ctx.fillStyle = '#8a3a4a';
    ctx.fillRect(left + 4, top + 2, TILE - 8, TILE - 6);
    ctx.fillStyle = '#b04a5e';
    for (let fold = 0; fold < 4; fold++) ctx.fillRect(left + 6 + fold * 6, top + 2, 3, TILE - 6);
  }
}
/* Warps: a purple glow and an arrow pointing in, and escalators say so. */
function drawWarps(): void {
  for (const warpEnd of game.warpEnds) {
    const centreX = warpEnd.x * TILE + TILE / 2;
    const centreY = warpEnd.y * TILE + TILE / 2;
    const glow = reduceMotion ? 0.45 : 0.3 + 0.2 * Math.sin(game.clock * 4 + warpEnd.x);
    ctx.fillStyle = `rgba(170,120,255,${String(glow)})`;
    ctx.fillRect(warpEnd.x * TILE + 2, warpEnd.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.save();
    ctx.translate(centreX + warpEnd.dir[0] * 9, centreY + warpEnd.dir[1] * 9);
    ctx.rotate(Math.atan2(warpEnd.dir[1], warpEnd.dir[0]));
    ctx.fillStyle = '#1a1020';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -7);
    ctx.lineTo(-5, 7);
    ctx.fill();
    ctx.fillStyle = '#e0ccff';
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(-3, -4);
    ctx.lineTo(-3, 4);
    ctx.fill();
    ctx.restore();
    if (warpEnd.label)
      worldText(t(warpEnd.label), centreX, centreY + (warpEnd.dir[1] > 0 ? -20 : 22), '#e0ccff', 6);
  }
}
/* The exit: always labelled, red and locked until the stage's goals are met, then flashing green. */
function drawExits(open: boolean): void {
  const exits = tilesOf('E');
  for (const exit of exits) {
    ctx.fillStyle = open
      ? reduceMotion || Math.floor(game.clock * 3) % 2
        ? 'rgba(80,220,120,.55)'
        : 'rgba(80,220,120,.3)'
      : 'rgba(255,90,90,.18)';
    ctx.fillRect(exit[0] * TILE + 1, exit[1] * TILE + 1, TILE - 2, TILE - 2);
  }
  const exitLabel = currentMap().exitLabel;
  for (const group of touchingGroups(exits)) {
    // the label over the middle of the group's top row
    let labelX = 0;
    let labelY = 1e9;
    for (const exit of group) {
      labelX += exit[0];
      labelY = Math.min(labelY, exit[1]);
    }
    labelX /= group.length;
    const textX = labelX * TILE + TILE / 2;
    const textY = labelY * TILE - 4;
    worldText(t(exitLabel), textX, textY, open ? '#8fd14f' : '#ffb0b0', 11);
    if (!open) drawIcon(ctx, 'lock', textX - 9, textY - 30, 18);
  }
}
/* The sale: the flash sale aisle, the tills (lit up while he carries bags) and the rush counting down by the
   entrance. */
function drawSaleSigns(): void {
  if (game.flash) {
    const aisleAlpha = reduceMotion ? 0.3 : 0.22 + 0.12 * Math.sin(game.clock * 8);
    for (const tile of game.flash.tiles) {
      ctx.fillStyle = `rgba(255,90,170,${String(aisleAlpha)})`;
      ctx.fillRect(tile[0] * TILE + 1, tile[1] * TILE + 1, TILE - 2, TILE - 2);
    }
    if (reduceMotion || game.flash.timeLeft > 3 || Math.floor(game.clock * 6) % 2)
      worldText('50% OFF', game.flash.x * TILE + TILE / 2, game.flash.y * TILE - 2, '#ff9ad8', 9);
  }
  for (const till of tilesOf('C')) {
    ctx.fillStyle =
      game.bagsHeld > 0
        ? reduceMotion || Math.floor(game.clock * 3) % 2
          ? 'rgba(140,220,90,.55)'
          : 'rgba(140,220,90,.3)'
        : 'rgba(255,216,74,.14)';
    ctx.fillRect(till[0] * TILE + 2, till[1] * TILE + 2, TILE - 4, TILE - 4);
  }
  if (game.bagsHeld > 0)
    for (const group of touchingGroups(tilesOf('C'))) {
      const first = itemAt(group, 0);
      worldText('PAY', first[0] * TILE + TILE / 2, first[1] * TILE - 4, '#8fd14f', 8);
    }
  if (!game.rushDone && game.rushT < 10) {
    const door = itemAt(tilesOf('E'), 0);
    worldText(
      t('SALE RUSH IN {n}', { n: Math.ceil(game.rushT) }),
      door[0] * TILE + TILE / 2,
      door[1] * TILE + TILE + 12,
      '#ff9ad8',
      9,
    );
  }
}
/* The trail of price tags (pink on the flash sale aisle). */
function drawTags(): void {
  for (let tileIndex = 0; tileIndex < TILE_COUNT; tileIndex++)
    if (hasTag(tileIndex)) {
      const tagX = (tileIndex % COLS) * TILE + TILE / 2;
      const tagY = Math.floor(tileIndex / COLS) * TILE + TILE / 2 + 4;
      const onSale = game.flash?.onAisle.has(tileIndex) === true;
      drawTagMark(ctx, tagX, tagY, 1, onSale);
    }
}
/* Headphones (big blinking pickups), lucky bags on the shelves and the bonus sale item. */
function drawPickups(): void {
  for (const spot of game.headphoneSpots) {
    if (spot.got) continue;
    const centreX = spot.x * TILE + TILE / 2;
    const centreY = spot.y * TILE + TILE / 2;
    const lit = reduceMotion || Math.floor(game.clock * 4) % 2 !== 0;
    ctx.fillStyle = `rgba(127,208,255,${String(lit ? 0.55 : 0.25)})`;
    ctx.beginPath();
    ctx.arc(centreX, centreY + 2, 14, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(ctx, 'phones', centreX - 11, centreY - 10, 22);
  }
  for (const bag of game.bags) {
    if (bag.state !== 'shelf') continue;
    const centreX = bag.x * TILE + TILE / 2;
    const centreY = bag.y * TILE + TILE / 2;
    const bob = reduceMotion ? 0 : Math.round(Math.sin(game.clock * 3 + bag.x) * 2);
    ctx.fillStyle = `rgba(255,216,74,${String(reduceMotion ? 0.35 : 0.25 + 0.15 * Math.sin(game.clock * 5 + bag.y))})`;
    ctx.beginPath();
    ctx.arc(centreX, centreY + 2, 15, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(ctx, 'luck', centreX - 12, centreY - 14 + bob, 24);
  }
  // blinking for its last 2.5 seconds
  if (
    game.bonusItem &&
    (game.bonusItem.timeLeft > 2.5 || reduceMotion || Math.floor(game.clock * 6) % 2)
  ) {
    const centreX = game.bonusItem.x * TILE + TILE / 2;
    const centreY = game.bonusItem.y * TILE + TILE / 2;
    const bob = reduceMotion ? 0 : Math.round(Math.sin(game.clock * 4) * 2);
    ctx.fillStyle = '#1a1020';
    ctx.beginPath();
    ctx.arc(centreX, centreY + bob, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd84a';
    ctx.beginPath();
    ctx.arc(centreX, centreY + bob, 12, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(ctx, game.bonusItem.kind, centreX - 9, centreY - 9 + bob, 18);
  }
}
/** Someone to draw, and how far down the floor they stand. */
type Actor =
  | { y: number; who: 'shopper'; shopper: Shopper }
  | { y: number; who: 'rush'; shopper: RushShopper }
  | { y: number; who: 'hero' }
  | { y: number; who: 'her' };
/* Everyone, back to front (the higher up the floor, the further back). */
function drawActors(): void {
  const actors: Actor[] = game.crowd.map((shopper) => ({ y: shopper.y, who: 'shopper', shopper }));
  for (const shopper of game.rushShoppers) {
    if (shopper.wait <= 0) actors.push({ y: shopper.y, who: 'rush', shopper });
  }
  actors.push({ y: currentHero().y + 0.01, who: 'hero' });
  if (game.her) actors.push({ y: game.her.y, who: 'her' });
  actors.sort((front, back) => front.y - back.y);
  const cheer = game.gameState === 'clear';
  for (const actor of actors) {
    switch (actor.who) {
      case 'hero':
        drawHero(cheer);
        break;
      case 'her':
        drawHer(cheer);
        break;
      case 'rush':
        drawRushShopper(actor.shopper);
        break;
      case 'shopper':
        drawShopper(actor.shopper);
        break;
    }
  }
}
function drawHero(cheer: boolean): void {
  const player = currentHero();
  const blink = game.invulnT > 0 && !reduceMotion && Math.floor(game.clock * 12) % 2 !== 0;
  if (game.heroHidden) {
    worldText('zZ', player.x * TILE + TILE / 2, player.y * TILE - 6, '#c8a8ff', 8);
    return;
  }
  // caught: he spins
  const face =
    game.gameState === 'caught' && !reduceMotion ? Math.floor(game.clock * 10) % 4 : player.face;
  if (!blink)
    drawPerson(
      manImg,
      player.x,
      player.y,
      face,
      player.moving && game.gameState === 'play',
      player.step,
      cheer,
    );
  if (game.headphonesT > 0 && game.gameState === 'play') {
    // headphones on: a ring that shrinks as they run out, and what to do now
    const centreX = player.x * TILE + TILE / 2;
    const footY = player.y * TILE + TILE / 2 + 12;
    const left = game.headphonesT / game.level.power;
    const ending = game.headphonesT < 2 && !reduceMotion && Math.floor(game.clock * 6) % 2 !== 0;
    ctx.strokeStyle = ending ? '#ffffff' : '#7fd0ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(centreX, footY - 1, 10 + 14 * left, (10 + 14 * left) * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawIcon(ctx, 'phones', centreX - 9, player.y * TILE - 26, 18);
    worldText(
      ending ? t('ALMOST OVER!') : t('BUMP THEM!'),
      centreX,
      player.y * TILE - 36,
      ending ? '#ffffff' : '#7fd0ff',
      8,
    );
  }
}
function drawHer(cheer: boolean): void {
  if (!game.her) return;
  // until found she waves (cheering on and off) under a blinking heart
  drawPerson(
    herImg,
    game.her.x,
    game.her.y,
    game.her.found ? game.her.face : 2,
    game.her.found && currentHero().moving,
    game.her.step,
    cheer || (!game.her.found && Math.floor(game.clock * 1.5) % 2 === 0),
  );
  if (!game.her.found && (reduceMotion || Math.floor(game.clock * 2) % 2))
    drawIcon(ctx, 'heart', game.her.x * TILE + TILE / 2 - 8, game.her.y * TILE - 28, 16);
}
/* What he's carrying, and how he feels about it. */
function drawCarried(): void {
  if (game.gameState === 'clear') return;
  const player = currentHero();
  const centreX = player.x * TILE + TILE / 2;
  const centreY = player.y * TILE + TILE / 2;
  for (let index = 0; index < game.bagsHeld; index++)
    drawIcon(ctx, 'luck', centreX + 10 + index * 7, centreY - 4 - index * 3, 14);
  if (game.sweaterT > 0) {
    drawIcon(ctx, 'knit', centreX - 24, centreY - 30, 14);
    worldText('XL', centreX - 17, centreY - 34, '#ffb0b0', 6);
  }
  if (game.sneakersT > 0) drawIcon(ctx, 'shoes', centreX - 24, centreY - 30, 14);
}
/* Caught: what the shopper says, and stars round his head. */
function drawCaught(shopper: Shopper): void {
  bubble(
    itemAt(KINDS, shopper.kind).line,
    shopper.x * TILE + TILE / 2,
    shopper.y * TILE - 22,
    '#1a1020',
  );
  const player = currentHero();
  for (let index = 0; index < 3; index++) {
    const angle = game.clock * 5 + index * 2.1;
    worldText(
      '*',
      player.x * TILE + TILE / 2 + Math.cos(angle) * 12,
      player.y * TILE - 20 + Math.sin(angle) * 4,
      '#ffd84a',
      8,
    );
  }
}
/* Particles, then the floating text (kept on screen sideways). */
function drawEffects(): void {
  for (const particle of game.particles) {
    ctx.globalAlpha = 1 - particle.age / particle.life;
    ctx.fillStyle = particle.colour;
    ctx.fillRect(particle.x * TILE + TILE / 2 - 1.5, particle.y * TILE + TILE / 2 - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
  for (const popup of game.popups) {
    ctx.globalAlpha = Math.min(1, (popup.life - popup.age) * 3);
    worldText(
      popup.text,
      clamp(
        popup.x * TILE + TILE / 2,
        game.camX + 70,
        game.camX + game.viewWidth / game.scale - 70,
      ),
      popup.y * TILE + TILE / 2 - popup.age * 18,
      popup.colour,
      9,
    );
  }
  ctx.globalAlpha = 1;
}
/* Screen space: a blue wash while the headphones are on (flickering as they run out), a green one as the exit
   opens. */
function drawWashes(): void {
  if (game.headphonesT > 0 && game.gameState === 'play') {
    const flicker = game.headphonesT < 2 && !reduceMotion && Math.floor(game.clock * 6) % 2 !== 0;
    ctx.fillStyle = `rgba(60,110,255,${String(flicker ? 0.04 : 0.1)})`;
    ctx.fillRect(0, 0, game.viewWidth, game.viewHeight);
  }
  if (game.exitFlashT > 0 && !reduceMotion) {
    ctx.fillStyle = `rgba(120,255,150,${String((game.exitFlashT / 2.5) * 0.25)})`;
    ctx.fillRect(0, 0, game.viewWidth, game.viewHeight);
  }
}
/** Something worth an arrow at the edge of the screen when it's out of view. */
interface Pointee {
  x: number;
  y: number;
  colour: string;
  goal: boolean;
}
/* Arrows at the edge of the screen toward goals and shoppers out of view. */
function drawEdgeArrows(goals: readonly Tile[], open: boolean): void {
  const pointees: Pointee[] = goals.map((goal) => ({
    x: goal[0],
    y: goal[1],
    colour: open ? '#8fd14f' : '#ffd84a',
    goal: true,
  }));
  if (game.bonusItem)
    pointees.push({ x: game.bonusItem.x, y: game.bonusItem.y, colour: '#ffd84a', goal: true });
  for (const shopper of game.crowd) {
    if (shopper.mode !== 'sulk')
      pointees.push({
        x: shopper.x,
        y: shopper.y,
        colour: shopper.mode === 'scared' ? '#3a6aff' : itemAt(KINDS, shopper.kind).colour,
        goal: false,
      });
  }
  for (const pointee of pointees) {
    edgeArrow(
      (pointee.x * TILE + TILE / 2 - game.camX) * game.scale,
      (pointee.y * TILE + TILE / 2 - game.camY) * game.scale,
      pointee.colour,
      pointee.goal,
    );
  }
}
/* An arrow at the edge of the screen pointing at screen point (screenX, screenY), if that's off screen. */
function edgeArrow(screenX: number, screenY: number, colour: string, goal: boolean): void {
  const margin = 14;
  if (screenX >= 0 && screenX <= game.viewWidth && screenY >= 0 && screenY <= game.viewHeight)
    return;
  const centreX = game.viewWidth / 2;
  const centreY = game.viewHeight / 2;
  const offsetX = screenX - centreX;
  const offsetY = screenY - centreY;
  // how far along the line from the centre the edge (less the margin) comes
  const reach = Math.min(
    (game.viewWidth / 2 - margin) / Math.abs(offsetX || 1e-6),
    (game.viewHeight / 2 - margin) / Math.abs(offsetY || 1e-6),
  );
  const arrowX = centreX + offsetX * reach;
  const arrowY = centreY + offsetY * reach;
  const angle = Math.atan2(offsetY, offsetX);
  const size = goal ? 11 : 8;
  ctx.save();
  ctx.translate(arrowX, arrowY);
  ctx.rotate(angle);
  ctx.fillStyle = '#1a1020';
  ctx.beginPath();
  ctx.moveTo(size + 3, 0);
  ctx.lineTo(-size, -size - 2);
  ctx.lineTo(-size, size + 2);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size + 2, -size + 1);
  ctx.lineTo(-size + 2, size - 1);
  ctx.fill();
  ctx.restore();
}
