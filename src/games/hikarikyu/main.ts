// Hikarikyu: a slow night walk through the light show in Hama-rikyu Gardens, in the rain.
// Seven scenes, one after another, each with one soothing thing to do and nothing to lose:
//   1 the egg field (push an egg: its colour washes across the whole field)
//   2 the forest (draw light across the leaves)
//   3 the tidal pond (turn the lit trees to new colours; ring the water that mirrors them)
//   4 the glass eggs (play eight notes; the forest sings them back)
//   5 the net of light (touch it and it ripples like water)
//   6 the old tree (covered in flowers; trace it and more bloom, fade and fall)
//   7 the pillars of wind (hold to breathe in, let go to breathe out)
// There are no levels, no clock and no goals on screen: it is a place to be in. WALK ON appears
// after a few moments in each scene; stay as long as you like.
//
// This module has, in order: the world, the rain, the walk (state and frame), input, drawing and
// the HTML around the canvas. Each scene is its own scene-*.ts; what they share is world.ts; the
// music is music.ts. Built into one inline script by tools/build-games.mjs.
import { reportProgress, reportScore, bestScore } from '../engine/arcade';
import { unlockAudio, muteButton } from '../engine/audio';
import { byId, canvasById, context2d, need } from '../engine/dom';
import { clamp, prefersReducedMotion, textPainter } from '../engine/draw';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import { lightPass } from '../engine/shade';
import { CUTS, STORY_ARRIVE, STORY_GATE } from './assets.js';
import { foreground } from './foreground';
import { startMusic, tickMusic } from './music';
import { eggField } from './scene-eggs';
import { forest } from './scene-forest';
import { glassEggs } from './scene-glass';
import { netOfLight } from './scene-net';
import { oldTree } from './scene-flowers';
import { windPillars } from './scene-pillars';
import { pond } from './scene-pond';
import { BEATS, crowd, drawPair, interlude } from './story';
import { t } from './i18n';
import { touchLayer } from './touch';
import { WORLD_H, WORLD_W, breathe, canvasOf, seeded } from './world';
import type { Scene, World } from './world';

/* ---------- the world ---------- */

const SCALE = 2;
/** The light is drawn at half the world's resolution, so glows come out in chunky 16-bit steps. */
const GLOW_DIV = 2;
/** Seconds to fade out of one scene and into the next. */
const FADE = 1.4;
/** A bonus for walking the whole garden. */
/** Seconds in a scene before WALK ON appears. There is nothing to finish first. */
const LINGER = 4;
/** Seconds a scene stays before the walk carries on by itself, if nobody has touched it lately. */
const STAY = 42;
/** Seconds without a touch before a scene starts to play by itself. */
const REST = 9;
const MAX_SCORE = 200000;

const canvasEl = canvasById('game');
const screen = context2d(canvasEl);
const stage = byId('stage');
/** Everything is drawn here first, at world size, then blown up 2x. */
const [worldCanvas, ctx] = canvasOf(WORLD_W, WORLD_H);
const [glowCanvas, glow] = canvasOf(WORLD_W / GLOW_DIV, WORLD_H / GLOW_DIV);
/** The glow again, tiny and drawn back smooth: the wide soft haze light makes in wet air. */
const [hazeCanvas, haze] = canvasOf(WORLD_W / 16, WORLD_H / 16);
/** The picture before the things in front of the lights are drawn, for the shading pass. */
const [behindCanvas, behind] = canvasOf(WORLD_W, WORLD_H);
haze.imageSmoothingEnabled = true;
/**
 * Where the browser can, the picture is shaded on the GPU (engine/shade.ts) and shown on #lit,
 * over the plain canvas. Automated browsers keep the plain picture, so the replay test's pixels
 * don't depend on a graphics card; #shade in the address turns the shading on there too.
 */
const litEl = byId('lit');
const automated = navigator.webdriver && !location.hash.includes('shade');
let shading = litEl instanceof HTMLCanvasElement && !automated ? lightPass(litEl) : null;
/** Frames the shading has been timed over, and how many of them were slow. */
const pace = { last: 0, frames: 0, slow: 0 };
litEl.hidden = shading === null;
const txt = textPainter(ctx);
const reduceMotion = prefersReducedMotion();
const best = bestScore('hikarikyu.best');

const world: World = {
  ctx,
  glow,
  glowDiv: GLOW_DIV,
  clock: 0,
  press: 0,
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
    // the rain leans a little more, then a little less, as the wind comes and goes
    d.x -= d.speed * (0.16 + 0.05 * Math.sin(world.clock * 0.21)) * dt;
    if (d.y >= d.floor) {
      if (splashes.length < 40) splashes.push({ x: d.x, y: d.y, age: 0 });
      d.x = rnd() * (WORLD_W + 60);
      d.y = -10 - rnd() * 40;
      d.floor = 200 + rnd() * (WORLD_H - 200);
    }
  }
  for (const s of splashes) s.age += dt;
  while (splashes.length > 0 && (splashes[0]?.age ?? 0) > 0.6) splashes.shift();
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
  for (const s of splashes) {
    // each drop lands with a fleck that hops up, and a tiny ring that opens flat on the ground
    const t = s.age / 0.6;
    if (s.age < 0.2) {
      ctx.fillStyle = 'rgba(210,215,255,0.3)';
      const hop = Math.round(Math.sin((s.age / 0.2) * Math.PI) * 2);
      ctx.fillRect(Math.round(s.x - 1), Math.round(s.y) - hop, 1, 1);
      ctx.fillRect(Math.round(s.x + 1), Math.round(s.y - 1) - hop, 1, 1);
    }
    ctx.strokeStyle = `rgba(210,215,255,${String(Math.round(0.22 * (1 - t) * 100) / 100)})`;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 1, 1 + 4 * t, 0.5 + 1.4 * t, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

const touch = touchLayer(world);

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
  /** the cutscene on the way to the next scene is playing */
  cut: boolean;
  /** when (on the world's clock) it was last touched, and where */
  touched: number;
  /** the instructions stay up until this moment on the clock */
  howUntil: number;
  touchX: number;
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
  cut: false,
  touched: -100,
  howUntil: 0,
  touchX: WORLD_W / 2,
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
  // For the backoffice analytics: the scenes already walked through.
  if (index > 0) reportProgress(index, scenes.length);
  game.time = 0;
  game.ready = false;
  game.pointer = null;
  scene.enter();
  visitors.gather(index);
  syncBar();
}

const near = foreground(world);
const visitors = crowd(world);
const path = interlude(
  world,
  // the words are on the page itself now, over the painting (see showCut)
  () => undefined,
  visitors,
);

const cutEl = byId('cut');

/** Puts cutscene `index`'s painting and words on the page, whole and at its own sharpness. */
function showCut(index: number): void {
  const src = CUTS[index % CUTS.length] ?? '';
  const art = byId('cutArt');
  if (art instanceof HTMLImageElement) art.src = src;
  byId('cutGlow').style.backgroundImage = `url(${src})`;
  const words = byId('cutWords');
  words.textContent = '';
  (BEATS[index % BEATS.length] ?? []).forEach((line, i) => {
    const span = document.createElement('span');
    span.textContent = line;
    span.style.opacity = '0';
    if (i === 2) span.style.marginTop = '1.2em';
    words.appendChild(span);
  });
  cutEl.style.opacity = '0';
  cutEl.hidden = false;
}

/** Begins the cutscene of the walk to scene `index`. */
function startCut(index: number): void {
  game.cut = true;
  game.next = index;
  game.time = 0;
  game.ready = false;
  game.pointer = null;
  path.begin(index);
  showCut(index);
  visitors.gather(index + 20);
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
  game.cut = false;
  game.touched = world.clock;
  enterScene(clamp(Number(skip?.[1] ?? 1) - 1, 0, scenes.length - 1));
  // the walk in from the gate comes first (#cut=N plays the cutscene before scene N)
  const cut = /cut=(\d)/u.exec(location.hash);
  if (cut) startCut(clamp(Number(cut[1]) - 1, 0, BEATS.length - 1));
  else if (!skip) startCut(0);
  showOnly(null);
}

/** Walks on past the cutscene that is playing, once it has faded in. */
function skipCut(): void {
  if (game.mode !== 'walk' || !game.cut || game.going === 1 || game.dark > 0) return;
  game.going = 1;
  syncBar();
}

function walkOn(): void {
  if (game.mode !== 'walk' || game.going === 1 || game.cut) return;
  game.scene.up();
  game.pointer = null;
  game.going = 1;
  game.next = game.index + 1;
  syncBar();
}

function endWalk(): void {
  // nothing is scored on screen; the arcade still gets a quiet tally of what you touched
  const score = Math.min(MAX_SCORE, totalPoints());
  game.mode = 'over';
  cutEl.hidden = true;
  if (score > game.best) {
    game.best = score;
    best.save(score);
  }
  reportProgress(scenes.length, scenes.length);
  reportScore(score);
  byId('story').textContent = t(
    'Behind you the lights go on breathing in the rain. You walk out through the gate together, past the tall city lights, both still glowing a little.',
  );
  showOnly('over');
  syncBar();
}

function update(dt: number): void {
  world.clock += dt;
  tickMusic();
  updateRain(dt);
  touch.update(dt);
  near.update(dt, game.pointer === null ? WORLD_W / 2 : game.touchX);
  world.press = reduceMotion ? 0 : touch.press();
  visitors.update(dt);
  game.time += dt;
  // the fade between scenes
  if (game.going === 1) {
    game.dark = Math.min(1, game.dark + dt / FADE);
    if (game.dark >= 1) {
      game.going = 0;
      const next = game.next;
      game.next = null;
      if (next !== null && game.cut) {
        game.cut = false;
        cutEl.hidden = true;
        enterScene(next);
      } else if (next !== null && next < scenes.length) startCut(next);
      else if (next !== null) endWalk();
    }
  } else if (game.dark > 0) {
    game.dark = Math.max(0, game.dark - dt / FADE);
  }
  if (game.cut) {
    path.update(dt);
    // the painting comes and goes with the same slow fade as the scenes
    cutEl.style.opacity = String(Math.round((1 - game.dark) * 100) / 100);
    // each line comes up slowly out of the dark, well after the one before
    Array.from(byId('cutWords').children).forEach((line, i) => {
      if (!(line instanceof HTMLElement)) return;
      const shown = clamp((path.time() - 0.8 - i * 1.7) / 1.8, 0, 1);
      line.style.opacity = String(Math.round(shown * 100) / 100);
    });
    // the cutscene ends by itself
    if (game.going === 0 && game.dark <= 0 && path.time() >= path.length) game.going = 1;
    syncBar(); // the SKIP button comes up once the painting has faded in
    syncHud();
    return;
  }
  // left alone for a little while, a scene plays by itself; a touch takes it back
  const resting = world.clock - game.touched > REST;
  game.scene.update(dt, game.mode !== 'walk' || resting);
  // nothing to finish: after a few moments you can walk on whenever you like
  if (game.mode === 'walk' && !game.ready && game.time >= LINGER) {
    game.ready = true;
    syncBar();
  }
  // and nothing to press: left alone, the walk carries on by itself
  if (game.mode === 'walk' && game.going === 0 && game.time >= STAY && resting) walkOn();
  syncHud();
}

/* ---------- input ---------- */

function fromButton(event: Event): boolean {
  return event.target instanceof Element && event.target.closest('button') !== null;
}

stage.addEventListener('pointerdown', (event) => {
  unlockAudio();
  // if the first try at the music was refused, any later touch starts it
  if (game.mode === 'walk') startMusic();
  if (fromButton(event) || game.mode !== 'walk' || game.going === 1 || game.pointer !== null)
    return;
  const p = worldPoint(canvasEl, event, WORLD_W, WORLD_H);
  if (game.cut) {
    // a touch walks on past the cutscene, once it has had a moment
    if (path.time() > 2.5) skipCut();
    return;
  }
  game.pointer = event.pointerId;
  game.touched = world.clock;
  game.touchX = p.x;
  touch.down(p.x, p.y);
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
    const p = worldPoint(canvasEl, e, WORLD_W, WORLD_H);
    game.touched = world.clock;
    game.touchX = p.x;
    touch.move(p.x, p.y);
    game.scene.move(p.x, p.y);
  }
});

function release(event: PointerEvent): void {
  if (game.pointer !== event.pointerId) return;
  game.pointer = null;
  touch.up();
  game.scene.up();
}
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);

const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') toggleMute();
  else if (game.cut && (k === 'enter' || k === 'arrowright' || k === 'escape')) skipCut();
  else if ((k === 'enter' || k === 'arrowright') && game.ready) walkOn();
});

/* ---------- drawing ---------- */

function centered(text: string, y: number, colour: string, size = 8): void {
  txt(text, WORLD_W / 2, y, colour, size, 'center');
}

function drawWords(): void {
  if (game.mode !== 'walk' || game.cut) return;
  const scene = game.scene;
  // the scene's name fades in and out as you arrive
  const t = game.time;
  const nameA = t < 5 ? clamp(Math.min(t / 1.2, (5 - t) / 1.2), 0, 1) : 0;
  if (nameA > 0) {
    ctx.globalAlpha = nameA;
    const title = scene.name.toUpperCase();
    centered(title, 30, '#ffe6f6', 8);
    // (in Japanese the name already is the sign's)
    if (!title.includes(scene.jp)) centered(scene.jp, 43, '#c9b8ff', 8);
    ctx.globalAlpha = 1;
  }
}

const howEl = byId('how');
let shownHow = '';
let shownHowAlpha = -1;

/**
 * How to play this scene, in plain words on the page: it comes up as you arrive, stays until a
 * few seconds after your first touch, and comes back if you leave the scene alone for a while.
 */
function syncHow(): void {
  let alpha = 0;
  let text = shownHow;
  if (game.mode === 'walk' && !game.cut && game.going === 0) {
    const scene = game.scene;
    const arriving = clamp((game.time - 1.5) / 1.5, 0, 1);
    const since = world.clock - game.touched;
    const untouched = scene.idle() || since > 18;
    if (untouched) game.howUntil = world.clock + 3.5;
    alpha = arriving * (untouched ? 1 : clamp((game.howUntil - world.clock) / 1.2, 0, 1));
    // the first scene also says what holding does, and that nothing has to be done at all
    text =
      game.index === 0
        ? `${scene.hint()}\n${t('Hold anywhere to swell the light. Walk on when you like.')}`
        : game.index === scenes.length - 1
          ? scene.hint()
          : `${scene.hint()}\n${t('Hold anywhere to swell the light.')}`;
  }
  if (text !== shownHow) {
    shownHow = text;
    howEl.textContent = '';
    text.split('\n').forEach((line) => {
      const row = document.createElement('span');
      row.textContent = line;
      howEl.appendChild(row);
    });
  }
  const rounded = Math.round(alpha * 20) / 20;
  if (rounded !== shownHowAlpha) {
    shownHowAlpha = rounded;
    howEl.style.opacity = String(rounded);
    howEl.hidden = rounded <= 0;
  }
}

/**
 * The two of them and the other visitors, small along the front of every scene. They come up
 * softly out of the dark as it opens; she points at what you touch.
 */
function drawWatchers(): void {
  if (game.mode !== 'walk' || game.cut) return;
  const arrived = clamp((game.time - 0.6) / 3, 0, 1);
  const recently = world.clock - game.touched < 5;
  ctx.save();
  ctx.globalAlpha = arrived * arrived * (3 - 2 * arrived) * 0.92;
  visitors.front(474, 1, 0, recently ? game.touchX : null);
  // in the egg field the two of them are in among the eggs instead
  if (game.index !== 0) {
    drawPair(ctx, 30, 456, 1, {
      time: game.time,
      walking: false,
      look: recently ? clamp((game.touchX - 30) / 60, -1, 1) : Math.sin(world.clock * 0.17) * 0.9,
      rim: [200, 180, 255],
      wind: Math.sin(world.clock * 0.4),
      // now and then they lean together, or he takes a picture
      act: recently
        ? 1
        : Math.sin(world.clock * 0.07) > 0.8
          ? 3
          : Math.sin(world.clock * 0.05 + 2) > 0.5
            ? 2
            : 0,
    });
  }
  ctx.restore();
}

function draw(): void {
  const scene = game.cut ? path : game.scene;
  scene.back();
  glow.globalCompositeOperation = 'source-over';
  glow.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
  glow.globalCompositeOperation = 'lighter';
  scene.light();
  touch.light();
  if (game.mode === 'walk' && !game.cut) visitors.light(474, 1, 0);
  glow.globalCompositeOperation = 'source-over';
  // all the light breathes by itself, and swells under a held finger
  const swell = reduceMotion ? 1 : (0.78 + 0.22 * breathe(world.clock)) * (1 + 0.45 * world.press);
  if (shading && !location.hash.includes('shade')) {
    // a phone that can't keep the shading smooth is better off with the plain picture
    const now = performance.now();
    if (pace.last > 0 && pace.frames < 240) {
      pace.frames++;
      if (now - pace.last > 40) pace.slow++;
      if (pace.frames === 240 && pace.slow > 120) {
        shading = null;
        litEl.hidden = true;
      }
    }
    pace.last = now;
  }
  if (shading) {
    // the shader does the lighting: it gets the picture with no light on it, and the lights
    behind.drawImage(worldCanvas, 0, 0);
    scene.front();
    drawWatchers();
    if (!game.cut) near.draw(scenes.indexOf(game.scene));
    touch.front();
    drawRain();
    drawWords();
    shading.render(
      worldCanvas,
      glowCanvas,
      {
        time: reduceMotion ? 0 : world.clock,
        swell,
        dark: game.dark,
        ripple: reduceMotion ? null : touch.ripple(),
      },
      behindCanvas,
    );
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // all the light in the garden swells and sinks together, very slowly
  ctx.globalAlpha = swell;
  ctx.drawImage(glowCanvas, 0, 0, WORLD_W, WORLD_H);
  haze.clearRect(0, 0, hazeCanvas.width, hazeCanvas.height);
  haze.drawImage(glowCanvas, 0, 0, hazeCanvas.width, hazeCanvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.42 * swell;
  ctx.drawImage(hazeCanvas, 0, 0, WORLD_W, WORLD_H);
  ctx.restore();
  scene.front();
  drawWatchers();
  if (!game.cut) near.draw(scenes.indexOf(game.scene));
  touch.front();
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
  // in a scene the button walks on; over a cutscene it skips to the scene the walk leads to
  const button = byId('walkOn');
  const can = game.cut ? game.dark <= 0 : game.ready;
  const hidden = !(game.mode === 'walk' && game.going === 0 && can);
  let label = t(game.index >= scenes.length - 1 ? 'GOODNIGHT ›' : 'WALK ON ›');
  if (game.cut) label = t('SKIP ›');
  if (button.hidden !== hidden) button.hidden = hidden;
  if (button.textContent !== label) button.textContent = label;
}

let shownPlace = '';
function syncHud(): void {
  const place =
    game.mode === 'walk' ? `${String(game.index + 1)}/${String(scenes.length)}` : t('HAMA-RIKYU');
  if (place !== shownPlace) {
    shownPlace = place;
    byId('clock').textContent = place;
  }
  syncHow();
}

byId('enter').addEventListener('click', () => {
  unlockAudio();
  startWalk();
});
byId('walkOn').addEventListener('click', () => {
  if (game.cut) skipCut();
  else walkOn();
});
byId('again').addEventListener('click', () => {
  startWalk();
});

for (const [id, src] of [
  ['titleArt', STORY_ARRIVE],
  ['endArt', STORY_GATE],
] as const) {
  const picture = byId(id);
  if (picture instanceof HTMLImageElement) picture.src = src;
}
firstScene.enter();
syncBar();
startLoop(update, draw, { pauseWhenHidden: true });
