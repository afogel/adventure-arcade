// Kirieizan: a continuous misty hike up Mount Hiei toward Enryaku-ji.
// Entry point wiring simulation, FogField interaction, audio, Polaroid snapshots,
// HUD, immersion, and the Keepsake ending screen.

import { bestScore, reportProgress, reportScore } from '../engine/arcade';
import { muteButton, unlockAudio } from '../engine/audio';
import { buttonById, byId, canvasById } from '../engine/dom';
import { clamp, prefersReducedMotion } from '../engine/draw';
import { immersion, wantsHomeScreen } from '../engine/immerse';
import { startLoop } from '../engine/loop';
import { createPause } from '../engine/pause';
import { KEEPSAKE_IMG, TITLE_IMG } from './assets.js';
import { beginAudio, hushAudio, playEvents, syncAudioChapter } from './audio';
import { CHAPTERS, CHAPTER_COUNT, CHAPTER_W, TRAIL_LEN, WORLD_H, WORLD_W } from './config';
import { t } from './i18n';
import { createRenderer } from './render';
import {
  TOTAL_MOMENTS,
  brushFogAt,
  chapterForX,
  computeScore,
  createState,
  momentsFound,
  recordSnapshot,
  startHike,
  stepState,
  tapWorldAt,
  triggerContextAction,
} from './state';
import type { StepInput } from './state';

const BEST_STORE = bestScore('kirieizan.best');
const AUTO_FINISH_WAIT = 12;

const stage = byId('stage');
const canvasEl = canvasById('game');
const placeEl = byId('place');
const whisperEl = byId('whisper');
const howEl = byId('how');
const captionEl = byId('caption');
const dotsEl = byId('dots');
const snapBtn = buttonById('snap');
const snapCountEl = byId('snapCount');
const strollBtn = buttonById('stroll');
const stepBackBtn = buttonById('stepBack');
const walkOnBtn = buttonById('walkOn');
const titleEl = byId('title');
const overEl = byId('over');
const shotsEl = byId('shots');
const tallyEl = byId('tally');
const titleArtEl = byId('titleArt');
const endArtEl = byId('endArt');

if (titleArtEl instanceof HTMLImageElement) titleArtEl.src = TITLE_IMG;
if (endArtEl instanceof HTMLImageElement) endArtEl.src = KEEPSAKE_IMG;
byId('home-hint').hidden = !wantsHomeScreen();

const dotEls: HTMLSpanElement[] = [];
for (let i = 0; i < CHAPTER_COUNT; i++) {
  const dot = document.createElement('span');
  dot.className = 'dot';
  dotsEl.appendChild(dot);
  dotEls.push(dot);
}

const reduceMotion = prefersReducedMotion();
const renderer = createRenderer(canvasEl);
const immerse = immersion(stage, { idle: 5, landscape: true });
const toggleMute = muteButton(buttonById('mute'));

const state = createState();
interface SavedPhoto {
  readonly src: string;
  readonly chapter: number;
  readonly auto: boolean;
}

let best = BEST_STORE.read();
let photos: SavedPhoto[] = [];
const autoMilestones = new Set<string>();

interface ActivePointer {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  downClock: number;
  dragged: boolean;
  onTrail: boolean;
  trailDir: -1 | 1;
}

let pointer: ActivePointer | null = null;
let btnWalk: -1 | 0 | 1 = 0;
let nudgeDir: -1 | 0 | 1 = 0;
let nudgeTimer = 0;
const keys = new Set<string>();
let reportedChapter = 0;
const pause = createPause({
  button: buttonById('pause'),
  overlay: byId('paused'),
  resume: buttonById('resume'),
  leave: buttonById('leave'),
  canPause: () => state.mode === 'hike',
  managePlaying: false,
  onChange: (paused) => {
    if (paused) {
      pointer = null;
      btnWalk = 0;
      nudgeDir = 0;
      nudgeTimer = 0;
      keys.clear();
      hushAudio();
      immerse.leave();
    } else {
      immerse.enter();
      beginAudio(state.chapter);
    }
  },
});

function canFinish(): boolean {
  return (
    state.chapter === CHAPTER_COUNT - 1 && (state.deerPhase !== 'hidden' || state.hikerX >= 3160)
  );
}

/** Maps a pointer client coordinate into 480x270 world pixels, accounting for 90° portrait turn. */
function canvasPoint(clientX: number, clientY: number): { x: number; y: number } {
  const box = canvasEl.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return { x: WORLD_W / 2, y: WORLD_H / 2 };
  const rx = (clientX - box.left) / box.width;
  const ry = (clientY - box.top) / box.height;
  const turned = canvasEl.clientWidth > canvasEl.clientHeight !== box.width > box.height;
  const u = turned ? ry : rx;
  const v = turned ? 1 - rx : ry;
  return { x: clamp(u, 0, 1) * WORLD_W, y: clamp(v, 0, 1) * WORLD_H };
}

function fromButton(event: Event): boolean {
  return event.target instanceof Element && event.target.closest('button') !== null;
}

function takePhoto(silent: boolean): void {
  if (state.mode !== 'hike') return;
  const ch = state.chapter;
  if (silent) {
    if (photos.some((p) => p.chapter === ch)) return;
    if (photos.length >= 4) return;
    photos = [...photos, { src: renderer.capturePolaroid(), chapter: ch, auto: true }];
    syncHud();
    return;
  }
  playEvents(recordSnapshot(state));
  const entry: SavedPhoto = { src: renderer.capturePolaroid(), chapter: ch, auto: false };
  const autoIdx = photos.findIndex((p) => p.auto && p.chapter === ch);
  if (autoIdx !== -1) {
    photos = photos.map((p, idx) => (idx === autoIdx ? entry : p));
  } else if (photos.length < 4) {
    photos = [...photos, entry];
  } else {
    photos = [...photos.slice(1), entry];
  }
  syncHud();
}

function checkAutoMilestones(): void {
  if (state.lanternLit && !autoMilestones.has('lantern')) {
    autoMilestones.add('lantern');
    if (photos.length < 3) takePhoto(true);
  }
  if (state.pagodaRevealed && state.bellRings > 0 && !autoMilestones.has('pagoda')) {
    autoMilestones.add('pagoda');
    if (photos.length < 3) takePhoto(true);
  }
  if (state.fingertipCoin && !autoMilestones.has('monk')) {
    autoMilestones.add('monk');
    if (photos.length < 3) takePhoto(true);
  }
  if (state.deerPhase === 'watching' && !autoMilestones.has('deer')) {
    autoMilestones.add('deer');
    if (photos.length < 4) takePhoto(true);
  }
}

function beginHike(): void {
  unlockAudio();
  startHike(state);
  photos = [];
  autoMilestones.clear();
  reportedChapter = 1;
  btnWalk = 0;
  nudgeDir = 0;
  nudgeTimer = 0;
  pointer = null;

  // Optional #ch=N jump (1..7) for testing or revisiting a spot
  const m = /ch=([1-7])/u.exec(location.hash);
  if (m) {
    const chIdx = Number(m[1]) - 1;
    const ch = CHAPTERS[chIdx];
    if (ch) {
      state.hikerX = ch.stopX - 40;
      state.camX = clamp(chIdx * CHAPTER_W, 0, TRAIL_LEN - WORLD_W);
      state.chapter = chapterForX(state.hikerX);
      state.highestChapter = state.chapter + 1;
      for (let i = 0; i < chIdx; i++) state.pausedStops[i] = true;
    }
  }

  titleEl.hidden = true;
  overEl.hidden = true;
  pause.setAvailable(true);
  immerse.enter();
  beginAudio(state.chapter);
  syncHud();
}

function endHike(): void {
  if (state.mode !== 'hike') return;
  if (photos.length === 0) takePhoto(true);
  state.mode = 'over';
  pause.setAvailable(false);
  pointer = null;
  btnWalk = 0;
  nudgeDir = 0;
  nudgeTimer = 0;
  hushAudio();
  immerse.leave();

  const finalScore = computeScore(state);
  if (finalScore > best) {
    best = finalScore;
    BEST_STORE.save(finalScore);
  }
  reportProgress(CHAPTER_COUNT, CHAPTER_COUNT);
  reportScore(finalScore);

  shotsEl.textContent = '';
  for (const photo of photos.slice(0, 4)) {
    const card = document.createElement('div');
    card.className = 'polaroid';
    const pic = document.createElement('img');
    pic.src = photo.src;
    pic.alt = t('Kirieizan · Mount Hiei in the mist');
    card.appendChild(pic);
    shotsEl.appendChild(card);
  }

  const found = momentsFound(state);
  tallyEl.textContent = `${t('Moments found')} ${String(found)}/${String(TOTAL_MOMENTS)} · ${t('Photos saved')} ${String(photos.length)}/4`;
  overEl.hidden = false;
  syncHud();
}

/* ---------- HUD sync (update DOM only when text/visibility changes) ---------- */

let lastPlace = '';
let lastWhisper = '';
let lastHow = '';
let lastCaption = '';
let lastWalkLabel = '';
let lastSnapText = '';
let lastStrollText = '';

function syncHud(): void {
  const inHike = state.mode === 'hike';
  snapBtn.hidden = !inHike;
  strollBtn.hidden = !inHike;
  dotsEl.hidden = !inHike;
  stepBackBtn.hidden = !inHike || state.hikerX < 96;
  walkOnBtn.hidden = !inHike;

  if (!inHike) {
    whisperEl.hidden = true;
    howEl.hidden = true;
    captionEl.hidden = true;
    const label = t('MT. HIEI');
    if (placeEl.textContent !== label) placeEl.textContent = label;
    return;
  }

  const ch = CHAPTERS[state.chapter] ?? CHAPTERS[0];
  if (ch) {
    const placeText = `${String(ch.index + 1)}/${String(CHAPTER_COUNT)} · ${t(ch.name)}`;
    if (placeText !== lastPlace) {
      lastPlace = placeText;
      placeEl.textContent = placeText;
    }

    const whisperText = `${t(ch.whisper[0])}\n${t(ch.whisper[1])}`;
    if (whisperText !== lastWhisper) {
      lastWhisper = whisperText;
      whisperEl.textContent = '';
      for (const line of whisperText.split('\n')) {
        const span = document.createElement('span');
        span.textContent = line;
        whisperEl.appendChild(span);
      }
    }

    const localX = state.hikerX - ch.index * CHAPTER_W;
    const showWhisper = localX < 260 && state.caption === null;
    whisperEl.hidden = !showWhisper;

    const hintText = t(ch.hint);
    if (hintText !== lastHow) {
      lastHow = hintText;
      howEl.textContent = hintText;
    }
    const quietSinceTouch = state.clock - state.touchedAt;
    howEl.hidden = state.caption !== null || (quietSinceTouch < 8 && localX > 150);
  }

  if (state.caption) {
    const capText = t(state.caption.text);
    if (capText !== lastCaption) {
      lastCaption = capText;
      captionEl.textContent = capText;
    }
    captionEl.hidden = false;
  } else {
    captionEl.hidden = true;
  }

  const snapText = `${String(photos.length)}/4`;
  if (snapText !== lastSnapText) {
    lastSnapText = snapText;
    snapCountEl.textContent = snapText;
  }

  const strollText = t(state.autoStroll ? 'AUTO' : 'STROLL');
  if (strollText !== lastStrollText) {
    lastStrollText = strollText;
    strollBtn.textContent = strollText;
  }
  strollBtn.setAttribute('aria-pressed', state.autoStroll ? 'true' : 'false');

  const readyEnd = canFinish();
  const walkLabel = t(readyEnd ? 'KEEPSAKE ›' : 'HIKE ›');
  if (walkLabel !== lastWalkLabel) {
    lastWalkLabel = walkLabel;
    walkOnBtn.textContent = walkLabel;
  }
  walkOnBtn.classList.toggle('done', readyEnd);

  dotEls.forEach((dot, idx) => {
    dot.classList.toggle('now', idx === state.chapter);
    dot.classList.toggle('seen', idx < state.highestChapter && idx !== state.chapter);
  });
}

/* ---------- Input ---------- */

stage.addEventListener('pointerdown', (event) => {
  if (pause.paused) return;
  unlockAudio();
  immerse.stir();
  if (state.mode === 'hike') beginAudio(state.chapter);
  if (fromButton(event) || state.mode !== 'hike' || pointer !== null) return;

  const p = canvasPoint(event.clientX, event.clientY);
  const onTrail = p.y >= 216;
  const trailDir: -1 | 1 = p.x < state.hikerX - state.camX - 10 ? -1 : 1;
  pointer = {
    id: event.pointerId,
    x: p.x,
    y: p.y,
    startX: p.x,
    startY: p.y,
    downClock: state.clock,
    dragged: false,
    onTrail,
    trailDir,
  };
  state.touchedAt = state.clock;
  try {
    stage.setPointerCapture(event.pointerId);
  } catch {
    /* pointer already gone */
  }
});

stage.addEventListener('pointermove', (event) => {
  if (pause.paused || pointer?.id !== event.pointerId || state.mode !== 'hike') return;
  immerse.stir();
  const coalesced =
    typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
  for (const e of coalesced.length > 0 ? coalesced : [event]) {
    const p = canvasPoint(e.clientX, e.clientY);
    if (pointer.onTrail) {
      pointer.trailDir = p.x < state.hikerX - state.camX - 10 ? -1 : 1;
      pointer.x = p.x;
      pointer.y = p.y;
      continue;
    }
    const dx = p.x - pointer.x;
    const dy = p.y - pointer.y;
    if (Math.hypot(p.x - pointer.startX, p.y - pointer.startY) > 6) {
      pointer.dragged = true;
    }
    if (pointer.dragged) {
      playEvents(brushFogAt(state, state.camX + p.x, p.y, dx, dy));
    }
    pointer.x = p.x;
    pointer.y = p.y;
  }
});

function releasePointer(event: PointerEvent): void {
  if (pause.paused || pointer?.id !== event.pointerId) return;
  const held = state.clock - pointer.downClock;
  if (state.mode === 'hike' && !pointer.onTrail && !pointer.dragged && held < 0.55) {
    playEvents(tapWorldAt(state, state.camX + pointer.x, pointer.y));
  }
  pointer = null;
}

stage.addEventListener('pointerup', releasePointer);
stage.addEventListener('pointercancel', releasePointer);

let walkDownAt = 0;
walkOnBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  unlockAudio();
  immerse.stir();
  walkDownAt = state.clock;
  if (!canFinish()) btnWalk = 1;
});
const clearBtnWalk = (): void => {
  btnWalk = 0;
};
walkOnBtn.addEventListener('pointerup', clearBtnWalk);
walkOnBtn.addEventListener('pointercancel', clearBtnWalk);
walkOnBtn.addEventListener('pointerleave', clearBtnWalk);
walkOnBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (state.mode !== 'hike') return;
  if (canFinish()) {
    endHike();
    return;
  }
  if (state.clock - walkDownAt < 0.35) {
    nudgeDir = 1;
    nudgeTimer = 0.65;
  }
});

let backDownAt = 0;
stepBackBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  unlockAudio();
  immerse.stir();
  backDownAt = state.clock;
  btnWalk = -1;
});
stepBackBtn.addEventListener('pointerup', clearBtnWalk);
stepBackBtn.addEventListener('pointercancel', clearBtnWalk);
stepBackBtn.addEventListener('pointerleave', clearBtnWalk);
stepBackBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (state.mode !== 'hike') return;
  if (state.clock - backDownAt < 0.35) {
    nudgeDir = -1;
    nudgeTimer = 0.55;
  }
});

strollBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (state.mode !== 'hike') return;
  state.autoStroll = !state.autoStroll;
  state.touchedAt = state.clock;
  immerse.stir();
  syncHud();
});

snapBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  unlockAudio();
  immerse.stir();
  takePhoto(false);
});

byId('enter').addEventListener('click', () => {
  beginHike();
});

byId('again').addEventListener('click', () => {
  beginHike();
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (pause.paused) {
    if (k === 'escape') {
      event.preventDefault();
      pause.setPaused(false);
    }
    return;
  }
  keys.add(k);
  if (k === 'm') {
    toggleMute();
    return;
  }
  if (state.mode !== 'hike') {
    if (k === 'enter' && state.mode === 'title') beginHike();
    return;
  }
  if (k === 'escape') {
    event.preventDefault();
    pause.setPaused(true);
    return;
  }
  immerse.stir();
  state.touchedAt = state.clock;
  if (k === 'c') {
    takePhoto(false);
  } else if (k === ' ' && state.chapter !== 3) {
    state.autoStroll = !state.autoStroll;
  } else if (k === 'enter') {
    if (canFinish() && state.deerPhase !== 'hidden') endHike();
    else playEvents(triggerContextAction(state));
  }
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.key.toLowerCase());
});

/* ---------- Frame Loop ---------- */

function resolveInput(dt: number): StepInput {
  if (nudgeTimer > 0) {
    nudgeTimer = Math.max(0, nudgeTimer - dt);
    if (nudgeTimer === 0) nudgeDir = 0;
  }

  let walkDir: -1 | 0 | 1 = 0;
  if (keys.has('arrowright') || keys.has('d')) walkDir = 1;
  else if (keys.has('arrowleft') || keys.has('a')) walkDir = -1;
  else if (btnWalk !== 0) walkDir = btnWalk;
  else if (pointer?.onTrail === true) walkDir = pointer.trailDir;
  else if (nudgeTimer > 0) walkDir = nudgeDir;

  const holdBreath =
    state.chapter === 3 &&
    ((pointer !== null && !pointer.onTrail && !pointer.dragged) || keys.has(' '));

  return { walkDir, holdBreath, reduceMotion };
}

function update(dt: number): void {
  if (pause.paused) return;
  immerse.update(dt);
  const events = stepState(state, dt, resolveInput(dt));
  if (events.length > 0) playEvents(events);

  if (state.mode === 'hike') {
    syncAudioChapter(state.chapter);
    if (state.highestChapter > reportedChapter) {
      reportedChapter = state.highestChapter;
      reportProgress(reportedChapter, CHAPTER_COUNT);
    }
    checkAutoMilestones();
    if (
      state.autoStroll &&
      state.hikerX >= 3255 &&
      state.deerPhase === 'watching' &&
      state.deerTimer >= AUTO_FINISH_WAIT &&
      state.clock - state.touchedAt > 8
    ) {
      endHike();
      return;
    }
  }
  syncHud();
}

function draw(): void {
  renderer.draw(state, reduceMotion);
}

syncHud();
startLoop(update, draw, { pauseWhenHidden: true });
