// Uniqlost: the page: its canvases and the screens laid over them.
import { canvasById, context2d, byId } from '../engine/dom';
import { prefersReducedMotion } from '../engine/draw';

export const gameCanvas = canvasById('game');
export const ctx = context2d(gameCanvas);
export const hudCanvas = canvasById('hud');
export const hudCtx = context2d(hudCanvas);
export const view = byId('view');
export const pad = byId('pad');
export const titleScreen = byId('title');
export const stageCard = byId('card');
export const overScreen = byId('over');
export const reduceMotion = prefersReducedMotion();
export const FONT = '"Press Start 2P",monospace';

// the goal bar: what to do next, in words (see marks.ts)
export const goalbar = byId('goalbar');
