// Uniqlost: the camera, and fitting the view and the arrow pad to the window.
import { clamp } from '../engine/draw';
import { WORLD_WIDTH, WORLD_HEIGHT, TILE } from './config';
import { game } from './state';
import { view, gameCanvas, hudCanvas, goalbar, pad } from './page';

function layout(): void {
  const viewRect = view.getBoundingClientRect();
  game.viewWidth = Math.max(1, viewRect.width);
  game.viewHeight = Math.max(1, viewRect.height);
  game.pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);
  gameCanvas.width = Math.round(game.viewWidth * game.pixelRatio);
  gameCanvas.height = Math.round(game.viewHeight * game.pixelRatio);
  const whole = Math.min(game.viewWidth / WORLD_WIDTH, game.viewHeight / WORLD_HEIGHT);
  // the whole floor when it fits at a readable size; otherwise fill the height (at least 12 tiles across), following him
  game.scale =
    whole >= 0.5 ? whole : Math.min(game.viewHeight / WORLD_HEIGHT, game.viewWidth / (12 * TILE));
  const hudRect = hudCanvas.getBoundingClientRect();
  hudCanvas.width = Math.round(hudRect.width * game.pixelRatio);
  hudCanvas.height = Math.round(hudRect.height * game.pixelRatio);
  snapCam();
}
/* Where the view's top left should be: centred on him, kept inside the floor. */
function camTarget(): readonly [x: number, y: number] {
  const width = game.viewWidth / game.scale;
  const height = game.viewHeight / game.scale;
  const focusX = game.hero ? game.hero.x * TILE + TILE / 2 : WORLD_WIDTH / 2;
  const focusY = game.hero ? game.hero.y * TILE : WORLD_HEIGHT / 2;
  return [
    width >= WORLD_WIDTH
      ? (WORLD_WIDTH - width) / 2
      : clamp(focusX - width / 2, 0, WORLD_WIDTH - width),
    height >= WORLD_HEIGHT
      ? (WORLD_HEIGHT - height) / 2
      : clamp(focusY - height / 2, 0, WORLD_HEIGHT - height),
  ];
}
export function snapCam(): void {
  const target = camTarget();
  game.camX = target[0];
  game.camY = target[1];
}
export function followCam(deltaSeconds: number): void {
  const target = camTarget();
  const ease = Math.min(1, deltaSeconds * 6);
  game.camX += (target[0] - game.camX) * ease;
  game.camY += (target[1] - game.camY) * ease;
}
export function padLayout(): void {
  goalbar.classList.toggle(
    'on',
    !!game.map && game.gameState !== 'title' && game.gameState !== 'over',
  );
  const coarse = window.matchMedia('(pointer:coarse)').matches;
  pad.classList.toggle(
    'on',
    coarse &&
      window.innerHeight > window.innerWidth &&
      game.gameState !== 'title' &&
      game.gameState !== 'card' &&
      game.gameState !== 'over',
  );
  layout();
}
