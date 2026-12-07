// Hikarikyu: a slow night walk through the light show in Hama-rikyu Gardens, in the rain.
// Seven scenes, one after another, each with one soothing thing to do and nothing to lose:
//   1 the egg field (push an egg: its colour washes across the whole field)
//   2 the forest (draw light across the leaves)
//   3 the tidal pond (turn the lit trees to new colours; ring the water that mirrors them)
//   4 the glass eggs (play eight notes; the forest sings them back)
//   5 the net of light (touch it and it ripples like water)
//   6 the old tree (covered in flowers; trace it and more bloom, fade and fall)
//   7 the pillars of wind (hold to breathe in, let go to breathe out)
// There are no levels and no clock. When a scene has had enough, WALK ON appears; stay as long
// as you like.
//
// This module has, in order: the world, the rain, the walk (state and frame), input, drawing and
// the HTML around the canvas. Each scene is its own scene-*.ts; what they share is world.ts; the
// music is music.ts. Built into one inline script by tools/build-games.mjs.
import { reportScore, bestScore } from '../engine/arcade';
import { unlockAudio, muteButton } from '../engine/audio';
import { clamp, prefersReducedMotion, textPainter } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { STORY_ARRIVE, STORY_RIBBONS } from './assets.js';
import { bloomTones, startMusic, tickMusic } from './music';
import { eggField } from './scene-eggs';
import { forest } from './scene-forest';
import { glassEggs } from './scene-glass';
import { netOfLight } from './scene-net';
import { oldTree } from './scene-flowers';
import { windPillars } from './scene-pillars';
import { pond } from './scene-pond';
import { WORLD_H, WORLD_W, canvasOf, need, seeded } from './world';
import type { Scene, World } from './world';

/* ---------- the world ---------- */

const SCALE = 2;
/** The light is drawn at half the world's resolution, so glows come out in chunky 16-bit steps. */
const GLOW_DIV = 2;
/** Seconds to fade out of one scene and into the next. */
const FADE = 1.4;
/** A bonus for walking the whole garden. */
const WALK_POINTS = 1000;
const MAX_SCORE = 200000;

function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}

const canvasEl = byId('game');
if (!(canvasEl instanceof HTMLCanvasElement)) throw new Error('Hikarikyu: #game is not a canvas');
const screen = need(canvasEl.getContext('2d'), '2d context');
const stage = byId('stage');
/** Everything is drawn here first, at world size, then blown up 2x. */
const [worldCanvas, ctx] = canvasOf(WORLD_W, WORLD_H);
const [glowCanvas, glow] = canvasOf(WORLD_W / GLOW_DIV, WORLD_H / GLOW_DIV);
/** The glow again, tiny and drawn back smooth: the wide soft haze light makes in wet air. */
const [hazeCanvas, haze] = canvasOf(WORLD_W / 16, WORLD_H / 16);
haze.imageSmoothingEnabled = true;
const txt = textPainter(ctx);
const reduceMotion = prefersReducedMotion();
const best = bestScore('hikarikyu.best');

const world: World = {
  ctx,
  glow,
  glowDiv: GLOW_DIV,
  clock: 0,
  reduceMotion,
  blob: (x, y, r, colour, alpha, squash = 1) => {
    if (alpha <= 0.01 || r <= 0) return;
    const d = GLOW_DIV;
    glow.save();
    glow.translate(x / d, y / d);
    glow.scale(1, squash);
    const grad = glow.createRadialGradient(0, 0, 0, 0, 0, r / d);
    const [cr = 0, cg = 0, cb = 0] = colour;
    const rgb = `${String(Math.round(cr))},${String(Math.round(cg))},${String(Math.round(cb))}`;
    grad.addColorStop(0, `rgba(${rgb},${String(alpha)})`);
    grad.addColorStop(0.45, `rgba(${rgb},${String(alpha * 0.45)})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    glow.fillStyle = grad;
    glow.fillRect(-r / d, -r / d, (2 * r) / d, (2 * r) / d);
    glow.restore();
  },
};

/* ---------- the rain: gentle, everywhere ---------- */

interface Drop {
  x: number;
  y: number;
  floor: number;
  speed: number;
}

const rnd = seeded(77);
const drops: Drop[] = [];
const splashes: { x: number; y: number; age: number }[] = [];

function updateRain(dt: number): void {
  const want = reduceMotion ? 30 : 90;
  while (drops.length < want) {
    drops.push({
      x: rnd() * (WORLD_W + 60),
      y: -rnd() * WORLD_H,
      floor: 200 + rnd() * (WORLD_H - 200),
      speed: 230 + rnd() * 90,
    });
  }
  for (const d of drops) {
    d.y += d.speed * dt;
    d.x -= d.speed * 0.16 * dt;
    if (d.y >= d.floor) {
      if (splashes.length < 40) splashes.push({ x: d.x, y: d.y, age: 0 });
      d.x = rnd() * (WORLD_W + 60);
      d.y = -10 - rnd() * 40;
      d.floor = 200 + rnd() * (WORLD_H - 200);
    }
  }
  for (const s of splashes) s.age += dt;
  while (splashes.length > 0 && (splashes[0]?.age ?? 0) > 0.25) splashes.shift();
}

function drawRain(): void {
  ctx.strokeStyle = 'rgba(200,205,255,0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const d of drops) {
    ctx.moveTo(Math.round(d.x) + 0.5, Math.round(d.y));
    ctx.lineTo(Math.round(d.x + 1.3) + 0.5, Math.round(d.y - 7));
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(210,215,255,0.3)';
  for (const s of splashes) {
    if (s.age > 0.25) continue;
    ctx.fillRect(Math.round(s.x - 1), Math.round(s.y), 1, 1);
    ctx.fillRect(Math.round(s.x + 1), Math.round(s.y - 1), 1, 1);
  }
}

/* ---------- the walk ---------- */

type Mode = 'title' | 'walk' | 'over';

const scenes: readonly Scene[] = [
  eggField(world),
  forest(world),
  pond(world),
  glassEggs(world),
  netOfLight(world),
  oldTree(world),
  windPillars(world),
];

interface Game {
  mode: Mode;
  index: number;
  scene: Scene;
  /** seconds in this scene */
  time: number;
  /** 0 = clear, 1 = dark; `going` is where it's heading, `next` the scene to switch to in the dark */
  dark: number;
  going: 0 | 1;
  next: number | null;
  /** this scene has had enough: WALK ON is showing */
  ready: boolean;
  pointer: number | null;
  best: number;
}

const firstScene = need(scenes[0], 'a scene');
const game: Game = {
  mode: 'title',
  index: 0,
  scene: firstScene,
  time: 0,
  dark: 0,
  going: 0,
  next: null,
  ready: false,
  pointer: null,
  best: best.read(),
};

function totalPoints(): number {
  let sum = 0;
  for (const scene of scenes) sum += scene.points();
  return sum;
}

function enterScene(index: number): void {
  const scene = need(scenes[index], `scene ${String(index)}`);
  game.index = index;
  game.scene = scene;
  game.time = 0;
  game.ready = false;
  game.pointer = null;
  scene.enter();
  syncBar();
}

function startWalk(): void {
  startMusic();
  for (const scene of scenes) scene.enter();
  // #scene=N in the address starts at that scene (for trying one out)
  const skip = /scene=(\d)/u.exec(location.hash);
  game.mode = 'walk';
  game.dark = 1;
  game.going = 0;
  enterScene(clamp(Number(skip?.[1] ?? 1) - 1, 0, scenes.length - 1));
  showOnly(null);
}

function walkOn(): void {
  if (game.mode !== 'walk' || game.going === 1) return;
  game.scene.up();
  game.pointer = null;
  game.going = 1;
  game.next = game.index + 1;
  syncBar();
}

function endWalk(): void {
  const walked = scenes.every((scene) => scene.progress() >= 1);
  const score = Math.min(MAX_SCORE, totalPoints() + (walked ? WALK_POINTS : 0));
  game.mode = 'over';
  if (score > game.best) {
    game.best = score;
    best.save(score);
  }
  reportScore(score);
  byId('story').textContent =
    'The eggs fade to white behind you. You walk out into the rain, past the tall city lights, still glowing a little.';
  byId('final').textContent = String(score);
  byId('stats').textContent = scenes
    .map((scene) => `${scene.short} ${String(scene.points())}`)
    .join(' · ');
  byId('mode').textContent = `BEST ${String(game.best)}`;
  showOnly('over');
  syncBar();
}

function update(dt: number): void {
  world.clock += dt;
  tickMusic();
  updateRain(dt);
  game.time += dt;
  // the fade between scenes
  if (game.going === 1) {
    game.dark = Math.min(1, game.dark + dt / FADE);
    if (game.dark >= 1) {
      game.going = 0;
      const next = game.next;
      game.next = null;
      if (next !== null && next < scenes.length) enterScene(next);
      else if (next !== null) endWalk();
    }
  } else if (game.dark > 0) {
    game.dark = Math.max(0, game.dark - dt / FADE);
  }
  game.scene.update(dt, game.mode !== 'walk');
  if (game.mode === 'walk' && !game.ready && game.scene.progress() >= 1) {
    game.ready = true;
    bloomTones();
    syncBar();
  }
  syncHud();
}

/* ---------- input ---------- */

function worldPoint(event: PointerEvent): { x: number; y: number } {
  const rect = canvasEl.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WORLD_W,
    y: ((event.clientY - rect.top) / rect.height) * WORLD_H,
  };
}

function fromButton(event: Event): boolean {
  return event.target instanceof Element && event.target.closest('button') !== null;
}

stage.addEventListener('pointerdown', (event) => {
  unlockAudio();
  if (fromButton(event) || game.mode !== 'walk' || game.going === 1 || game.pointer !== null)
    return;
  const p = worldPoint(event);
  game.pointer = event.pointerId;
  game.scene.down(p.x, p.y);
  try {
    stage.setPointerCapture(event.pointerId);
  } catch {
    /* the pointer is already gone */
  }
});

stage.addEventListener('pointermove', (event) => {
  if (game.pointer !== event.pointerId || game.mode !== 'walk') return;
  const many = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
  for (const e of many.length > 0 ? many : [event]) {
    const p = worldPoint(e);
    game.scene.move(p.x, p.y);
  }
});

function release(event: PointerEvent): void {
  if (game.pointer !== event.pointerId) return;
  game.pointer = null;
  game.scene.up();
}
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);

const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') toggleMute();
  else if ((k === 'enter' || k === 'arrowright') && game.ready) walkOn();
});

/* ---------- drawing ---------- */

function centered(text: string, y: number, colour: string, size = 8): void {
  txt(text, WORLD_W / 2, y, colour, size, 'center');
}

function drawWords(): void {
  if (game.mode !== 'walk') return;
  const scene = game.scene;
  // the scene's name fades in and out as you arrive
  const t = game.time;
  const nameA = t < 5 ? clamp(Math.min(t / 1.2, (5 - t) / 1.2), 0, 1) : 0;
  if (nameA > 0) {
    ctx.globalAlpha = nameA;
    centered(scene.name.toUpperCase(), 30, '#ffe6f6', 8);
    centered(scene.jp, 43, '#c9b8ff', 8);
    ctx.globalAlpha = 1;
  }
  // one quiet line at the bottom: what to do, then how it's going
  const line = game.ready || !scene.idle() ? scene.tally() : scene.hint();
  ctx.globalAlpha = 0.9;
  txt(line, 8, 456, game.ready ? '#ffe6a8' : '#e8dcff', 8);
  ctx.globalAlpha = 1;
  // a thin thread of light that fills as the scene does
  const p = clamp(scene.progress(), 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(8, 470, 150, 2);
  ctx.fillStyle = game.ready ? '#ffe6a8' : '#d9b8ff';
  ctx.fillRect(8, 470, Math.round(150 * p), 2);
}

function draw(): void {
  const scene = game.scene;
  scene.back();
  glow.globalCompositeOperation = 'source-over';
  glow.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
  glow.globalCompositeOperation = 'lighter';
  scene.light();
  glow.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(glowCanvas, 0, 0, WORLD_W, WORLD_H);
  haze.clearRect(0, 0, hazeCanvas.width, hazeCanvas.height);
  haze.drawImage(glowCanvas, 0, 0, hazeCanvas.width, hazeCanvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.42;
  ctx.drawImage(hazeCanvas, 0, 0, WORLD_W, WORLD_H);
  ctx.restore();
  scene.front();
  // and a little of it over everything, so bright things bleed into the air in front of them
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.2;
  ctx.drawImage(hazeCanvas, 0, 0, WORLD_W, WORLD_H);
  ctx.restore();
  drawRain();
  drawWords();
  if (game.dark > 0) {
    ctx.fillStyle = `rgba(5,4,12,${String(Math.round(game.dark * 100) / 100)})`;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }
  screen.imageSmoothingEnabled = false;
  screen.drawImage(worldCanvas, 0, 0, WORLD_W * SCALE, WORLD_H * SCALE);
}

/* ---------- the HTML around the canvas ---------- */

const OVERLAYS = ['title', 'over'] as const;
type Overlay = (typeof OVERLAYS)[number];

function showOnly(which: Overlay | null): void {
  for (const id of OVERLAYS) byId(id).hidden = id !== which;
}

function syncBar(): void {
  const button = byId('walkOn');
  button.hidden = !(game.mode === 'walk' && game.ready && game.going === 0);
  button.textContent = game.index >= scenes.length - 1 ? 'GOODNIGHT ›' : 'WALK ON ›';
}

let shownScore = -1;
let shownPlace = '';
function syncHud(): void {
  const score = game.mode === 'title' ? 0 : totalPoints();
  if (score !== shownScore) {
    shownScore = score;
    byId('score').textContent = String(score).padStart(6, '0');
  }
  const place =
    game.mode === 'walk' ? `${String(game.index + 1)}/${String(scenes.length)}` : 'HAMA-RIKYU';
  if (place !== shownPlace) {
    shownPlace = place;
    byId('clock').textContent = place;
  }
}

byId('enter').addEventListener('click', () => {
  unlockAudio();
  startWalk();
});
byId('walkOn').addEventListener('click', () => {
  walkOn();
});
byId('again').addEventListener('click', () => {
  startWalk();
});

for (const [id, src] of [
  ['titleArt', STORY_ARRIVE],
  ['endArt', STORY_RIBBONS],
] as const) {
  const picture = byId(id);
  if (picture instanceof HTMLImageElement) picture.src = src;
}
firstScene.enter();
syncBar();
startLoop(update, draw, { pauseWhenHidden: true });
