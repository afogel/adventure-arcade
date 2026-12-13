// Uniqlost: game code. Built into one inline script by tools/build-games.mjs.
//
// A maze chase through a Uniqlo store in the New Year sale: he clears the price tags off each floor while the
// crowd hunts him, then runs for the exit; on the street he also has to find Arielle. Here: the frame update
// (who moves, and what they run into) and the input. The rest is in the modules beside this one: the state in
// state.ts; the rules in floor.ts, walk.ts, routes.ts, crowd.ts, events.ts and stage.ts; the screens between
// stages in screens.ts; the drawing in render.ts, people.ts, hud.ts, marks.ts and tips.ts. The numbers and
// names the rules use are in config.ts, the pixel icons in icons.ts, and the generated images and store maps
// in assets.js (tools/build_uniqlost.py).
import { itemAt, byId } from '../engine/dom';
import { initAudio, muteButton } from '../engine/audio';
import { startLoop } from '../engine/loop';
import { onLevelPick } from '../engine/arcade';
import { t } from './i18n';
import {
  COLS,
  LAST_STAGE,
  FLASH_EVERY,
  PHASES,
  HERO_SPEED,
  LOST_TOURIST,
  GREETER,
  BARGAIN_HUNTER,
  TILE,
  LEVELS,
} from './config';
import type { Hero, Direction } from './types';
import { randomBetween } from './random';
import { currentHero, game } from './state';
import { reduceMotion, view, pad, overScreen, titleScreen } from './page';
import { sfx } from './sfx';
import { heroCanEnter } from './floor';
import { warpFrom, advance, faceOf } from './walk';
import { steerAlongRoute, walkTo } from './routes';
import { sees, crowdDecide, rushShopperDecide } from './crowd';
import { sparkle, floatText, addScore } from './effects';
import { snapCam, followCam, padLayout } from './camera';
import { updateMarkTip } from './tips';
import { draw } from './render';
import { gameOver, dismissCard, setState } from './screens';
import { resetPositions, nextStage, startGame } from './stage';
import { arriveAt, startRush, startFlashSale, kickOutOfBooth, caughtBySomeone } from './events';

/* His choice at a tile centre: arriving there first (pickups, the exit), then a warp, the way the player asked
   for if it's open, or on the way he was going until a wall stops him. */
function heroDecide(player: Hero, tileX: number, tileY: number): void {
  const tileIndex = tileY * COLS + tileX;
  if (tileIndex !== player.lastTile) {
    player.lastTile = tileIndex;
    arriveAt(tileX, tileY);
    if (game.gameState !== 'play') return;
  }
  if (player.route && steerAlongRoute(player, tileX, tileY)) {
    // there: he stops
    player.dx = 0;
    player.dy = 0;
    return;
  }
  const want = player.want;
  const way: Direction =
    want && !heroCanEnter(tileX + want[0], tileY + want[1]) ? want : [player.dx, player.dy];
  if (warpFrom(player, tileX, tileY, way)) {
    sfx.warp();
    sparkle(tileX, tileY, 8, ['#c8a8ff', '#fff6e6']);
    player.lastTile = player.y * COLS + player.x;
    arriveAt(player.x, player.y);
    snapCam();
    return;
  }
  if (want && heroCanEnter(tileX + want[0], tileY + want[1])) {
    player.dx = want[0];
    player.dy = want[1];
  } else if (!heroCanEnter(tileX + player.dx, tileY + player.dy)) {
    player.dx = 0;
    player.dy = 0;
  }
}

/* ---------- the loop ---------- */
function update(deltaSeconds: number): void {
  game.clock += deltaSeconds;
  tickEffects(deltaSeconds);
  if (game.gameState === 'play') updateMarkTip(deltaSeconds);
  if (game.gameState === 'caught') {
    game.caughtT -= deltaSeconds;
    if (game.caughtT <= 0) {
      if (game.hearts <= 0) gameOver(false);
      else {
        resetPositions();
        game.gameState = 'play';
      }
    }
    return;
  }
  if (game.gameState === 'clear') {
    game.clearT -= deltaSeconds;
    if (game.clearT <= 0) nextStage();
    return;
  }
  if (game.gameState !== 'play') return;
  game.stageTime += deltaSeconds;
  game.runTime += deltaSeconds;
  game.distanceCache = new Map(); // everyone moves: last frame's distances are stale
  tickStageTimers(deltaSeconds);
  tickCrowdPhase(deltaSeconds);
  if (!moveHero(deltaSeconds)) return; // he made it out of the open exit
  moveHer(deltaSeconds);
  moveCrowd(deltaSeconds);
  moveRushShoppers(deltaSeconds);
  bargainHunterGrabsBags();
  if (!checkRunIns()) return;
  followCam(deltaSeconds);
}
/* Cooldowns, floating text and particles: these run on every screen. */
function tickEffects(deltaSeconds: number): void {
  if (game.tagSoundCooldownT > 0) game.tagSoundCooldownT -= deltaSeconds;
  if (game.sirenCooldownT > 0) game.sirenCooldownT -= deltaSeconds;
  if (game.sayCooldownT > 0) game.sayCooldownT -= deltaSeconds;
  if (game.exitFlashT > 0) game.exitFlashT -= deltaSeconds;
  for (let index = game.popups.length - 1; index >= 0; index--) {
    const popup = itemAt(game.popups, index);
    popup.age += deltaSeconds;
    if (popup.age > popup.life) game.popups.splice(index, 1);
  }
  for (let index = game.particles.length - 1; index >= 0; index--) {
    const particle = itemAt(game.particles, index);
    particle.age += deltaSeconds;
    particle.x += particle.velocityX * deltaSeconds;
    particle.y += particle.velocityY * deltaSeconds;
    particle.velocityY += 9 * deltaSeconds; // gravity, in tiles/s²
    if (particle.age > particle.life) game.particles.splice(index, 1);
  }
  glintBags(deltaSeconds);
}
/* A glint now and then rising off each lucky bag still on its shelf: about 2.4 a second per bag. */
function glintBags(deltaSeconds: number): void {
  if (reduceMotion || !game.map) return; // only where the floor is drawn
  for (const bag of game.bags) {
    if (bag.state === 'shelf' && Math.random() < 2.4 * deltaSeconds)
      game.particles.push({
        x: bag.x + randomBetween(-0.4, 0.4),
        y: bag.y - 0.4,
        velocityX: 0,
        velocityY: -1,
        life: 0.5,
        age: 0,
        colour: '#ffd84a',
      });
  }
}
/* The stage's clocks: power-ups running out, the sale rush, flash sales. */
function tickStageTimers(deltaSeconds: number): void {
  if (game.invulnT > 0) game.invulnT -= deltaSeconds;
  if (game.bonusItem) {
    game.bonusItem.timeLeft -= deltaSeconds;
    if (game.bonusItem.timeLeft <= 0) game.bonusItem = null;
  }
  if (game.sneakersT > 0) game.sneakersT -= deltaSeconds;
  if (game.sweaterT > 0) game.sweaterT -= deltaSeconds;
  if (game.clogCooldownT > 0) game.clogCooldownT -= deltaSeconds;
  if (!game.rushDone) {
    game.rushT -= deltaSeconds;
    if (game.rushT <= 0) startRush();
  }
  if (game.stage < LAST_STAGE) {
    if (game.flash) {
      game.flash.timeLeft -= deltaSeconds;
      if (game.flash.timeLeft <= 0) game.flash = null;
    } else {
      game.nextFlashT -= deltaSeconds;
      if (game.nextFlashT <= 0) {
        game.nextFlashT = FLASH_EVERY;
        startFlashSale();
      }
    }
  }
}
/* The headphones running out, and the scatter/chase rhythm, which pauses while they're on. Changing phase turns
   everyone around, so the player can see it happen. */
function tickCrowdPhase(deltaSeconds: number): void {
  sfx.siren(game.headphonesT > 0);
  if (game.headphonesT > 0) {
    game.headphonesT -= deltaSeconds;
    if (game.headphonesT <= 0)
      for (const shopper of game.crowd) {
        if (shopper.mode === 'scared') shopper.mode = itemAt(PHASES, game.phaseIndex).mode;
      }
  } else {
    game.phaseT -= deltaSeconds;
    if (game.phaseT <= 0 && game.phaseIndex < PHASES.length - 1) {
      game.phaseIndex++;
      game.phaseT = itemAt(PHASES, game.phaseIndex).seconds;
      for (const shopper of game.crowd) {
        if (shopper.mode === 'chase' || shopper.mode === 'scatter') {
          shopper.mode = itemAt(PHASES, game.phaseIndex).mode;
          if (shopper.dx || shopper.dy) {
            shopper.dx = -shopper.dx;
            shopper.dy = -shopper.dy;
          }
        }
      }
    }
  }
}
/* Him, for one frame. False if the stage stopped being played on the way (he reached the open exit). */
function moveHero(deltaSeconds: number): boolean {
  const player = currentHero();
  const startX = player.x;
  const startY = player.y;
  const want = player.want;
  if (want?.[0] === -player.dx && want[1] === -player.dy && (player.dx || player.dy)) {
    // turning back: at once
    player.dx = want[0];
    player.dy = want[1];
  } else if (want && (player.dx || player.dy) && (want[0] !== player.dx || want[1] !== player.dy)) {
    // cornering: a turn asked for within a third of a tile of a centre snaps him to it, to turn below
    const centreX = Math.round(player.x);
    const centreY = Math.round(player.y);
    if (
      Math.abs(player.x - centreX) + Math.abs(player.y - centreY) < 0.34 &&
      heroCanEnter(centreX + want[0], centreY + want[1])
    ) {
      player.x = centreX;
      player.y = centreY;
      player.dx = 0;
      player.dy = 0;
    }
  }
  if (!player.dx && !player.dy && (want || player.route)) {
    // standing still with somewhere to go: decide now
    const centreX = Math.round(player.x);
    const centreY = Math.round(player.y);
    player.x = centreX;
    player.y = centreY;
    heroDecide(player, centreX, centreY);
    if (game.gameState !== 'play') return false;
  }
  if (game.heroHidden) {
    // a booth hides him until he steps out, or for four seconds
    game.hideTime += deltaSeconds;
    const boothX = player.booth % COLS;
    const boothY = Math.floor(player.booth / COLS);
    if (Math.abs(player.x - boothX) + Math.abs(player.y - boothY) > 0.4) {
      game.heroHidden = false;
      game.usedBooths.add(player.booth);
    } else if (game.hideTime > 4) {
      floatText(player.x, player.y - 1.4, t('ALL DONE IN THERE?'), '#c8a8ff', 1.3);
      game.heroHidden = false;
      game.usedBooths.add(player.booth);
      kickOutOfBooth();
    }
  }
  // the rush's shoppers get in his way
  const clog = game.rushShoppers.some(
    (shopper) =>
      shopper.wait <= 0 &&
      Math.abs(shopper.x - player.x) < 0.7 &&
      Math.abs(shopper.y - player.y) < 0.7,
  );
  if (clog && game.clogCooldownT <= 0) {
    game.clogCooldownT = 2;
    floatText(player.x, player.y - 1.5, t('SUMIMASEN!'), '#fff6e6', 0.9);
  }
  const speed =
    HERO_SPEED *
    (game.sneakersT > 0 ? 1.35 : 1) *
    (game.sweaterT > 0 ? 0.7 : 1) *
    (1 - 0.06 * game.bagsHeld) *
    (clog ? 0.55 : 1);
  if (game.sneakersT > 0 && player.moving && !reduceMotion && Math.random() < 0.5)
    game.particles.push({
      x: player.x - player.dx * 0.4,
      y: player.y + 0.3,
      velocityX: -player.dx * 2,
      velocityY: -0.5,
      life: 0.3,
      age: 0,
      colour: '#fff6e6',
    });
  advance(player, speed * deltaSeconds, heroDecide);
  if (game.gameState !== 'play') return false;
  player.moving = Math.abs(player.x - startX) + Math.abs(player.y - startY) > 1e-4;
  if (player.moving) {
    // face the way he moved (a warp jumps far: then the way he's going)
    const movedX = player.x - startX;
    const movedY = player.y - startY;
    if (Math.abs(movedX) + Math.abs(movedY) < 1.5) player.face = faceOf(movedX, movedY);
    else player.face = faceOf(player.dx, player.dy);
    player.step += deltaSeconds;
    const last = player.trail[player.trail.length - 1];
    if (!last || Math.abs(last[0] - player.x) + Math.abs(last[1] - player.y) >= 0.1) {
      player.trail.push([player.x, player.y, player.face]);
      if (player.trail.length > 40) player.trail.shift();
    }
  }
  return true;
}
/* Her, once found: a dozen trail points behind him. */
function moveHer(deltaSeconds: number): void {
  if (game.her?.found !== true) return;
  const trail = currentHero().trail;
  const trailIndex = trail.length - 12;
  if (trailIndex < 0) return;
  const spot = itemAt(trail, trailIndex);
  if (Math.abs(spot[0] - game.her.x) + Math.abs(spot[1] - game.her.y) > 1e-4) {
    game.her.step += deltaSeconds;
    game.her.face = spot[2];
  }
  game.her.x = spot[0];
  game.her.y = spot[1];
}
/* The crowd. The greeter gets pushier as the tags run out; the lost tourist charges when he sees him. */
function moveCrowd(deltaSeconds: number): void {
  const speed = game.level.speed + 0.2 * game.stage;
  const tagsLeft = game.tagCount / Math.max(1, game.tagTotal);
  for (const shopper of game.crowd) {
    if (shopper.mode === 'wait') {
      shopper.wait -= deltaSeconds;
      shopper.step += deltaSeconds * 0.3;
      if (shopper.wait <= 0)
        shopper.mode = game.headphonesT > 0 ? 'scared' : itemAt(PHASES, game.phaseIndex).mode;
      continue;
    }
    if (shopper.kind === LOST_TOURIST) {
      if (sees(shopper)) {
        if (shopper.charge <= 0) floatText(shopper.x, shopper.y - 1.6, '!', '#5ac8ff', 0.8);
        shopper.charge = 1.5;
      } else if (shopper.charge > 0) shopper.charge -= deltaSeconds;
    }
    let shopperSpeed = shopper.mode === 'scared' ? 2.4 : shopper.mode === 'sulk' ? 9 : speed;
    if (shopper.kind === GREETER && shopper.mode !== 'scared' && shopper.mode !== 'sulk') {
      if (tagsLeft < 0.1) {
        shopperSpeed *= 1.15;
        if (shopper.mode === 'scatter') shopper.mode = 'chase';
      } else if (tagsLeft < 0.25) shopperSpeed *= 1.07;
    }
    if (shopper.kind === LOST_TOURIST && shopper.charge > 0 && shopper.mode === 'chase')
      shopperSpeed *= 1.3;
    const startX = shopper.x;
    const startY = shopper.y;
    advance(shopper, shopperSpeed * deltaSeconds, crowdDecide);
    if (Math.abs(shopper.x - startX) + Math.abs(shopper.y - startY) > 1e-4)
      shopper.step += deltaSeconds;
  }
}
function moveRushShoppers(deltaSeconds: number): void {
  for (const shopper of game.rushShoppers) {
    if (shopper.wait > 0) {
      shopper.wait -= deltaSeconds;
      continue;
    }
    const startX = shopper.x;
    const startY = shopper.y;
    advance(shopper, 2.6 * deltaSeconds, rushShopperDecide);
    if (Math.abs(shopper.x - startX) + Math.abs(shopper.y - startY) > 1e-4)
      shopper.step += deltaSeconds;
  }
}
/* The bargain hunter beats him to a bag: it's gone. */
function bargainHunterGrabsBags(): void {
  for (const shopper of game.crowd) {
    if (shopper.kind !== BARGAIN_HUNTER || shopper.mode === 'sulk' || shopper.mode === 'scared')
      continue;
    for (const bag of game.bags) {
      if (
        bag.state === 'shelf' &&
        Math.abs(shopper.x - bag.x) + Math.abs(shopper.y - bag.y) < 0.3
      ) {
        bag.state = 'gone';
        floatText(bag.x, bag.y - 1.4, t('SOLD OUT!'), '#ff7ad0', 1.6);
        sfx.nope();
      }
    }
  }
}
/* Run-ins with the crowd: a scared shopper bumped away scores (doubling along a chain), anyone else catches
   him. False if he was caught. */
function checkRunIns(): boolean {
  const player = currentHero();
  for (const shopper of game.crowd) {
    if (shopper.mode === 'sulk') continue;
    if (Math.abs(shopper.x - player.x) < 0.6 && Math.abs(shopper.y - player.y) < 0.6) {
      if (shopper.mode === 'scared') {
        game.bumpChain++;
        const points = 200 * Math.pow(2, Math.min(3, game.bumpChain - 1));
        shopper.mode = 'sulk';
        addScore(
          points,
          shopper.x,
          shopper.y - 1.4,
          '#7fd0ff',
          t('NO THANKS! +{n}', { n: points }),
        );
        sfx.bump(game.bumpChain);
        sparkle(shopper.x, shopper.y - 0.5, 10, ['#7fd0ff', '#fff6e6']);
      } else if (game.invulnT <= 0 && !game.heroHidden) {
        caughtBySomeone(shopper);
        return false;
      }
    }
  }
  return true;
}
/* ---------- input ----------
   Tap or click where he should go: he walks there along the shortest way. The arrow pad and the arrow keys
   say which way he should go next, as in the maze-chase classic, and drop any tapped route. */
function setWant(dx: number, dy: number): void {
  if (!game.hero) return;
  game.hero.route = null;
  game.hero.target = null;
  game.hero.want = [dx, dy];
}
view.addEventListener('pointerdown', (event) => {
  if (game.gameState === 'card') {
    dismissCard();
    return;
  }
  if (game.gameState !== 'play' || !game.hero) return;
  initAudio();
  const viewRect = view.getBoundingClientRect();
  const worldX = (event.clientX - viewRect.left) / game.scale + game.camX;
  const worldY = (event.clientY - viewRect.top) / game.scale + game.camY;
  // his sprite stands a little above his tile: aim at the tile under the finger
  walkTo(Math.floor(worldX / TILE), Math.floor(worldY / TILE));
  game.tapMark = { x: worldX, y: worldY, age: 0 };
});
/* The arrow pad: anywhere on it (gaps and margin included) counts, by the angle from its centre, and sliding
   the thumb round it turns him, as on a real d-pad. Its touches never reach the floor behind it. */
const padButtons = new Map<string, HTMLButtonElement>(); // by their 'dx,dy'
for (const button of pad.querySelectorAll('button')) {
  const way = button.getAttribute('data-d');
  if (way !== null) padButtons.set(way, button);
}
let padPointer: number | null = null; // the finger on the pad
let padDir: string | null = null; // the arrow it's on, as 'dx,dy'
function padAt(event: PointerEvent): void {
  const padRect = pad.getBoundingClientRect();
  const offsetX = event.clientX - (padRect.left + padRect.width / 2);
  const offsetY = event.clientY - (padRect.top + padRect.height / 2);
  if (Math.abs(offsetX) + Math.abs(offsetY) < padRect.width * 0.08) return; // dead centre: keep the last arrow
  const way =
    Math.abs(offsetX) > Math.abs(offsetY) ? [Math.sign(offsetX), 0] : [0, Math.sign(offsetY)];
  const key = way.join(',');
  if (key === padDir) return;
  if (padDir !== null) padButtons.get(padDir)?.classList.remove('down');
  padDir = key;
  padButtons.get(key)?.classList.add('down');
  setWant(itemAt(way, 0), itemAt(way, 1));
}
function padRelease(): void {
  if (padDir !== null) padButtons.get(padDir)?.classList.remove('down');
  padPointer = null;
  padDir = null;
}
pad.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  event.stopPropagation();
  initAudio();
  if (game.gameState === 'card') {
    dismissCard();
    return;
  }
  if (game.gameState !== 'play') return;
  padRelease();
  padPointer = event.pointerId;
  try {
    pad.setPointerCapture(event.pointerId);
  } catch {
    /* the finger is already gone: this press is all there is */
  }
  padAt(event);
});
pad.addEventListener('pointermove', (event) => {
  if (event.pointerId === padPointer) padAt(event);
});
for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
  pad.addEventListener(eventName, (event) => {
    if (event.pointerId === padPointer) padRelease();
  });
}
// arrows and WASD
const KEYS: Readonly<Record<string, Direction>> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  W: [0, -1],
  S: [0, 1],
  A: [-1, 0],
  D: [1, 0],
};
window.addEventListener('keydown', (event) => {
  const key = event.key;
  const way = KEYS[key];
  if (way) {
    event.preventDefault();
    if (game.gameState === 'card') {
      dismissCard();
      return;
    }
    setWant(way[0], way[1]);
    return;
  }
  if (key === ' ' || key === 'Enter') {
    event.preventDefault();
    if (event.repeat) return;
    if (game.gameState === 'title') startGame();
    else if (game.gameState === 'card') dismissCard();
    else if (game.gameState === 'over') startGame();
  } else if (key === 'm' || key === 'M') toggleMute();
});

/* ---------- buttons, and off we go ---------- */
// M toggles the sound too (see keydown above)
const toggleMute = muteButton(byId('mute'));
onLevelPick(LEVELS, (picked) => {
  game.level = picked;
  startGame();
});
byId('go').addEventListener('click', (event) => {
  event.stopPropagation();
  dismissCard();
});
byId('levels').addEventListener('click', () => {
  game.map = null;
  setState('title');
  overScreen.hidden = true;
  titleScreen.hidden = false;
});
byId('again').addEventListener('click', startGame);
window.addEventListener('resize', padLayout);
padLayout();
startLoop(update, draw, { pauseWhenHidden: true });
