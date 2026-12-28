// hanoitori: Omoide Yokocho live widescreen binchotan yakitori counter orchestrator.
//
// Stand behind the charcoal grill facing Ariel & Arielle. Break down the bird on the Marudori
// cutting board, fire cuts with distinct cook times across Medium, White-Hot, and safe Rest Rail
// thermal zones, flip halfway, risk a 2x Tare Pot re-sear, and serve in rhythm as plates clear!
import {
  bestScore,
  levelLabel,
  onLevelPick,
  reportPlaying,
  reportProgress,
  reportScore,
} from '../engine/arcade';
import { muteButton, unlockAudio } from '../engine/audio';
import { buttonById, byId, canvasById, context2d } from '../engine/dom';
import { clamp, lerp, pixelPainter, prefersReducedMotion, textPainter } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { createPause } from '../engine/pause';
import {
  backdropImg,
  coverUri,
  cutAtlasPos,
  drawCast,
  drawCut,
  drawSprite,
  ICON_POS,
  spriteIconUri,
  type CastKey,
} from './art';
import {
  CUT_MAP,
  CUTS,
  FAN_FULL,
  HEIGHT,
  LEVELS,
  MAX_SCORE,
  RANKS,
  RECT,
  SCALE,
  SLOTS,
  WAVES,
  WIDTH,
  ZONES,
  type CutId,
  type Level,
  type SlotLayout,
} from './config';
import { t } from './i18n';
import {
  BIRD_STOCK_PER_CUT,
  YakitoriGrill,
  type ActionResult,
  type GrillEvent,
  type Guest,
  type GuestId,
  type Skewer,
} from './rules';
import { sfx } from './sfx';

/* ---------- DOM & canvas setup ---------- */

const canvas = canvasById('game');
const ctx = context2d(canvas);
ctx.scale(SCALE, SCALE);
ctx.imageSmoothingEnabled = false;

const px = pixelPainter(ctx);
const txt = textPainter(ctx);
const reduceMotion = prefersReducedMotion();

const UI_FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * Crisp high-contrast bold sans-serif UI text (renders at native 1280x720 canvas resolution
 * so every cut name, cook time, order ticket, and action pill is effortlessly legible even on phones).
 */
function uiTxt(
  s: string,
  x: number,
  y: number,
  color: string,
  size = 9,
  align: CanvasTextAlign = 'left',
  shadow = true,
): void {
  ctx.font = `800 ${String(size)}px ${UI_FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  if (shadow) {
    ctx.fillStyle = '#000000cc';
    ctx.fillText(s, x + 0.7, y + 0.9);
  }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** Maps a pointer client coordinate into 640x360 world pixels, accounting for 90° portrait turn. */
function canvasPoint(e: { readonly clientX: number; readonly clientY: number }): {
  x: number;
  y: number;
} {
  const box = canvas.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return { x: WIDTH / 2, y: HEIGHT / 2 };
  const rx = (e.clientX - box.left) / box.width;
  const ry = (e.clientY - box.top) / box.height;
  const turned = canvas.clientWidth > canvas.clientHeight !== box.width > box.height;
  const u = turned ? ry : rx;
  const v = turned ? 1 - rx : ry;
  return { x: u * WIDTH, y: v * HEIGHT };
}

function imgById(id: string): HTMLImageElement {
  const el = byId(id);
  if (!(el instanceof HTMLImageElement)) throw new Error(`#${id} is not an <img>`);
  return el;
}

const elScore = byId('score');
const elTitle = byId('title');
const elBanner = imgById('banner');
const elOver = byId('over');
const elOverTitle = byId('over-title');
const elRank = byId('rank');
const elFinal = byId('final');
const elBestLine = byId('bestline');
const elBreakdown = byId('breakdown');
const elStory = byId('story');
const elAgain = buttonById('again');
const elMenu = buttonById('menu');
const elMute = buttonById('mute');
const elPause = buttonById('pause');
const elPauseOverlay = byId('pause-overlay');
const elResume = buttonById('resume-btn');
const elLeave = buttonById('leave-btn');

const best = bestScore('hanoitori.best');
muteButton(elMute);
elBanner.src = coverUri;

function wireTitleIcons(): void {
  const pairs: readonly [string, CutId][] = [
    ['ico-shishito', 'shishito'],
    ['ico-hatsu', 'hatsu'],
    ['ico-momo', 'momo'],
    ['ico-tsukune', 'tsukune'],
    ['ico-tebasaki', 'tebasaki'],
    ['ico-kawa', 'kawa'],
  ];
  for (const [id, cut] of pairs) {
    const [col, row] = cutAtlasPos(cut);
    const uri = spriteIconUri(col, row);
    if (uri) imgById(id).src = uri;
  }
}
if (document.readyState === 'complete') wireTitleIcons();
window.addEventListener('load', wireTitleIcons);

/* ---------- layout helpers ---------- */

interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function hitRect(wx: number, wy: number, r: RectBox): boolean {
  return wx >= r.x && wx <= r.x + r.w && wy >= r.y && wy <= r.y + r.h;
}

/** Hitbox for each of the 6 cuts on the left Marudori cutting board (2 cols x 3 rows). */
function prepCardRect(index: number): RectBox {
  const col = index % 2;
  const row = Math.floor(index / 2);
  const w = 68;
  const h = 62;
  const x = RECT.prepBoard.x + 5 + col * (w + 4);
  const y = RECT.prepBoard.y + 32 + row * (h + 4);
  return { x, y, w, h };
}

function slotCenter(slot: number): { x: number; y: number } {
  const s = SLOTS[slot] ?? SLOTS[0];
  if (!s) return { x: RECT.grill.x + RECT.grill.w / 2, y: RECT.grill.y + RECT.grill.h / 2 };
  return { x: s.x + s.w / 2, y: s.y + s.h / 2 };
}

function guestPlateCenter(guest: GuestId): { x: number; y: number } {
  return guest === 'ariel' ? { x: 183, y: 61 } : { x: 457, y: 61 };
}

function stickCupCenter(): { x: number; y: number } {
  return { x: 392, y: 81 };
}

/* ---------- game & VFX state ---------- */

type Phase = 'title' | 'play' | 'over';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  life: number;
  gravity: number;
}

interface Popup {
  text: string;
  x: number;
  y: number;
  color: string;
  size: number;
  age: number;
  life: number;
}

interface Banner {
  text: string;
  sub: string;
  color: string;
  age: number;
  life: number;
}

interface FlyingSkewer {
  cut: CutId;
  glazed: boolean;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  age: number;
  life: number;
}

interface FlyingStick {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  age: number;
  life: number;
}

interface Ember {
  x: number;
  y: number;
  vy: number;
  phase: number;
  size: number;
  hot: boolean;
}

interface DragState {
  kind: 'cut' | 'slot';
  cut: CutId;
  fromSlot: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
}

const grill = new YakitoriGrill(() => Math.random());

let phase: Phase = 'title';
let level: Level = LEVELS[0];
let clock = 0;
let shake = 0;
let flashLeft = 0;
let selectedSlot = -1;
let drag: DragState | null = null;
let toastText = '';
let toastTimer = 0;
let cupBounce = 0;
let tareBounce = 0;
let fanWaveX = -100;

const particles: Particle[] = [];
const popups: Popup[] = [];
const flyingSkewers: FlyingSkewer[] = [];
const flyingSticks: FlyingStick[] = [];
let banner: Banner | null = null;

const embers: Ember[] = Array.from({ length: 28 }, (_, i) => {
  const hot = i % 2 === 0;
  return {
    x: (hot ? 294 : 172) + ((i * 29) % 108),
    y: 162 + ((i * 31) % 175),
    vy: (hot ? 22 : 12) + (i % 4) * 5,
    phase: i * 0.85,
    size: hot ? 2 : 1.5,
    hot,
  };
});

const pause = createPause({
  button: elPause,
  overlay: elPauseOverlay,
  resume: elResume,
  leave: elLeave,
  canPause: () => phase === 'play',
});

/* ---------- VFX & event handling ---------- */

function setToast(text: string, seconds = 2.0): void {
  toastText = text;
  toastTimer = seconds;
}

function addPopup(text: string, x: number, y: number, color = '#fff4df', size = 10): void {
  popups.push({ text, x, y, color, size, age: 0, life: 0.95 });
}

function announce(text: string, sub = '', color = '#ffd257', life = 1.65): void {
  banner = { text, sub, color, age: 0, life };
}

function spawnParticles(x: number, y: number, color: string, count: number, gravity = 110): void {
  if (reduceMotion) return;
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 22 + Math.random() * 72;
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 20,
      color,
      size: 1.5 + Math.random() * 2,
      age: 0,
      life: 0.32 + Math.random() * 0.28,
      gravity,
    });
  }
}

function handleEvents(events: readonly GrillEvent[]): void {
  elScore.textContent = String(grill.score);

  for (const ev of events) {
    switch (ev.type) {
      case 'fired': {
        sfx.fire();
        const c = slotCenter(ev.slot);
        spawnParticles(c.x, c.y + 8, '#ff9a3c', 8, 60);
        break;
      }
      case 'moved': {
        sfx.move();
        const c = slotCenter(ev.to);
        spawnParticles(c.x, c.y, '#ffd257', 5, 40);
        break;
      }
      case 'flipped': {
        sfx.flip(ev.perfect);
        const c = slotCenter(ev.slot);
        addPopup(
          ev.perfect ? `PERFECT FLIP +${String(ev.points)}` : `FLIP +${String(ev.points)}`,
          c.x,
          c.y - 16,
          ev.perfect ? '#b8ff85' : '#ffd257',
          10,
        );
        spawnParticles(c.x, c.y, '#ffe066', ev.perfect ? 12 : 6, 90);
        break;
      }
      case 'golden': {
        sfx.golden(ev.glazed);
        const c = slotCenter(ev.slot);
        addPopup(
          ev.glazed ? 'DOUBLE GLAZED 2x!' : 'GOLDEN!',
          c.x,
          c.y - 18,
          ev.glazed ? '#ffae33' : '#ffd257',
          10.5,
        );
        spawnParticles(c.x, c.y, ev.glazed ? '#ff922b' : '#ffd257', 12, 50);
        break;
      }
      case 'dipped': {
        sfx.dip();
        tareBounce = 1;
        const c = slotCenter(ev.slot);
        addPopup('TARE DIP!', c.x, c.y - 16, '#ffb84d', 10.5);
        spawnParticles(
          RECT.tarePot.x + RECT.tarePot.w / 2,
          RECT.tarePot.y + 42,
          '#c86a1b',
          14,
          140,
        );
        break;
      }
      case 'charred': {
        sfx.char();
        const c = slotCenter(ev.slot);
        addPopup('CHARRED!', c.x, c.y - 14, '#ff6b57', 10.5);
        spawnParticles(c.x, c.y, '#6e655f', 14, -20);
        if (!reduceMotion) shake = Math.max(shake, 3.5);
        break;
      }
      case 'tossed': {
        sfx.toss();
        const c = slotCenter(ev.slot);
        spawnParticles(c.x, c.y, '#8a817c', 8, 80);
        break;
      }
      case 'served': {
        sfx.serve(ev.streak, ev.perfectRhythm, ev.glazed);
        const from = slotCenter(ev.slot);
        const to = guestPlateCenter(ev.guest);
        flyingSkewers.push({
          cut: ev.cut,
          glazed: ev.glazed,
          fromX: from.x,
          fromY: from.y,
          toX: to.x,
          toY: to.y,
          age: 0,
          life: 0.28,
        });
        const label = ev.tareMatch
          ? `TARE 2x! +${String(ev.points)}`
          : ev.perfectRhythm
            ? `RHYTHM! +${String(ev.points)}`
            : `+${String(ev.points)}`;
        addPopup(label, to.x, to.y - 16, ev.perfectRhythm ? '#b8ff85' : '#ffd257', 10.5);
        spawnParticles(
          to.x,
          to.y,
          ev.glazed ? '#ffae33' : '#ffd257',
          ev.perfectRhythm ? 14 : 8,
          90,
        );
        if (ev.perfectRhythm && ev.streak >= 3 && !reduceMotion) {
          shake = Math.max(shake, 3);
        }
        break;
      }
      case 'stick_added': {
        sfx.stick();
        const from = guestPlateCenter(ev.guest);
        const to = stickCupCenter();
        flyingSticks.push({
          fromX: from.x,
          fromY: from.y,
          toX: to.x,
          toY: to.y,
          age: 0,
          life: 0.34,
        });
        cupBounce = 1;
        reportProgress(Math.min(ev.total, level.goalSticks), level.goalSticks);
        break;
      }
      case 'marudori': {
        sfx.marudori();
        announce(
          `${t('MARUDORI!')} +${String(ev.bonus)}`,
          `WHOLE BIRD #${String(ev.birdNumber)} ZERO WASTE!`,
          '#b8ff85',
          2.0,
        );
        if (!reduceMotion) {
          shake = Math.max(shake, 4.5);
          flashLeft = Math.max(flashLeft, 0.16);
        }
        spawnParticles(RECT.prepBoard.x + 75, RECT.prepBoard.y + 110, '#ffd257', 22, 80);
        break;
      }
      case 'fan_ready': {
        sfx.fanReady();
        setToast('UCHIWA FAN READY! Tap the Fan or press SPACE for Coal Surge!', 3.2);
        break;
      }
      case 'fan_surge': {
        sfx.fanSurge();
        fanWaveX = RECT.grill.x + RECT.grill.w;
        announce(t('FAN SURGE!'), 'COALS ROARING • NO BURN 4s!', '#ff9a3c', 1.5);
        if (!reduceMotion) {
          shake = Math.max(shake, 4);
          flashLeft = Math.max(flashLeft, 0.14);
        }
        for (const sl of SLOTS) {
          spawnParticles(sl.x + sl.w / 2, sl.y + sl.h / 2, '#ffd257', 7, -30);
        }
        break;
      }
      case 'wave': {
        sfx.wave();
        announce(
          ev.name,
          ev.wave === 2 ? 'KAWA & TEBASAKI UNLOCKED!' : 'FINAL RUSH BEFORE LAST TRAIN!',
          '#ffd257',
          2.0,
        );
        break;
      }
      case 'goal_met': {
        sfx.marudori();
        announce(
          `${t('GOAL MET!')} +${String(ev.bonus)}`,
          'LAST ORDER ENCORE — KEEP SERVING FOR BONUS!',
          '#b8ff85',
          2.2,
        );
        if (!reduceMotion) flashLeft = Math.max(flashLeft, 0.2);
        break;
      }
      case 'order_expired': {
        sfx.nope();
        const c = guestPlateCenter(ev.guest);
        addPopup('NEW ORDER', c.x, c.y - 12, '#ff8e7a', 9.5);
        break;
      }
      case 'shift_end': {
        finishShift(ev.won);
        break;
      }
    }
  }
}

function applyAction(res: ActionResult): void {
  if (res.events.length > 0) handleEvents(res.events);
  if (!res.ok && res.reason !== undefined) {
    sfx.nope();
    setToast(res.reason, 1.8);
  }
}

/* ---------- game lifecycle ---------- */

function startShift(picked: Level): void {
  unlockAudio();
  level = picked;
  grill.reset(picked);
  phase = 'play';
  selectedSlot = -1;
  drag = null;
  toastText = '';
  toastTimer = 0;
  banner = null;
  particles.length = 0;
  popups.length = 0;
  flyingSkewers.length = 0;
  flyingSticks.length = 0;
  elScore.textContent = '0';
  elTitle.hidden = true;
  elOver.hidden = true;
  pause.setAvailable(true);
  reportPlaying(true);
  reportProgress(0, level.goalSticks);
  wireTitleIcons();
  sfx.start();
  announce(
    WAVES[0].name,
    `GOAL: FILL CUP WITH ${String(level.goalSticks)} SKEWERS`,
    '#ffd257',
    1.9,
  );
}

function finishShift(won: boolean): void {
  phase = 'over';
  pause.setAvailable(false);
  reportPlaying(false);
  selectedSlot = -1;
  drag = null;

  if (won) sfx.win();
  else sfx.over();

  const finalScore = Math.min(MAX_SCORE, Math.round(grill.score * level.m));
  const prevBest = best.read();
  const isNewBest = finalScore > prevBest;
  if (isNewBest) best.save(finalScore);
  reportScore(finalScore);

  const ratio = grill.sticksServed / Math.max(1, level.goalSticks);
  const rankIdx = clamp(Math.floor(ratio * (RANKS.length - 1)), 0, RANKS.length - 1);
  elOverTitle.textContent = won ? t('OMAKASE COMPLETE!') : t('LAST TRAIN BELL!');
  elRank.textContent = RANKS[rankIdx] ?? RANKS[0];
  elFinal.textContent = String(finalScore);
  elBestLine.textContent =
    levelLabel(level, grill.score) +
    (isNewBest ? t(' - NEW BEST!') : prevBest > 0 ? t(' - BEST {n}', { n: prevBest }) : '');
  elBreakdown.textContent = t(
    '{sticks}/{goal} skewers • best rhythm x{streak} • {marudori} whole birds',
    {
      sticks: grill.sticksServed,
      goal: level.goalSticks,
      streak: Math.max(1, grill.bestStreak),
      marudori: grill.marudoriClears,
    },
  );
  elStory.textContent = won
    ? t('Ariel & Arielle raise a frosty mug beside a full cup of bamboo sticks. KANPAI!')
    : t(
        'The last Yamanote train bell rings across Omoide Yokocho. Fresh binchotan awaits tomorrow!',
      );
  elOver.hidden = false;
}

/* ---------- smart slot interaction ---------- */

/** Finds the first golden unglazed skewer on the grill (prefers selectedSlot if golden). */
function findGoldenToDip(): number {
  if (selectedSlot >= 0) {
    const s = grill.slots[selectedSlot];
    if (s && grill.canDipTare(s)) return selectedSlot;
  }
  for (let i = 0; i < grill.slots.length; i++) {
    const s = grill.slots[i];
    if (s && grill.canDipTare(s)) return i;
  }
  return -1;
}

/** Smart single-tap behavior on grill slot `idx`: flip, serve, toss, or select/move. */
function tapGrillSlot(idx: number): void {
  const sk = grill.slots[idx];

  // If another slot was already selected for moving, move/swap it here!
  if (selectedSlot >= 0 && selectedSlot !== idx) {
    const from = selectedSlot;
    selectedSlot = -1;
    applyAction(grill.moveSkewer(from, idx));
    return;
  }

  if (!sk) {
    selectedSlot = -1;
    return;
  }

  // 1. Charred -> toss immediately
  if (sk.state === 'charred') {
    selectedSlot = -1;
    applyAction(grill.tossCharred(idx));
    return;
  }

  // 2. Flip window -> flip immediately!
  if (grill.canFlip(sk)) {
    selectedSlot = -1;
    applyAction(grill.flipSkewer(idx));
    return;
  }

  // 3. Golden or Double-Glazed -> serve immediately if either guest wants it!
  if (grill.isReadyToServe(sk)) {
    const target = grill.bestGuestFor(sk.cut, sk.glazed);
    if (target !== null) {
      selectedSlot = -1;
      applyAction(grill.serveSkewer(idx, target));
      return;
    }
    // Not currently requested: if on hot/medium coals and Rest Rail has space, slide to Rest Rail!
    if (grill.zoneOf(idx) !== 'warm') {
      const restSlot = grill.slots[4] === null ? 4 : grill.slots[5] === null ? 5 : -1;
      if (restSlot >= 0) {
        selectedSlot = -1;
        applyAction(grill.moveSkewer(idx, restSlot));
        setToast('Parked on SAFE REST RAIL until ordered!', 1.8);
        return;
      }
    }
  }

  // 4. Otherwise toggle selection so player can tap another thermal zone slot to move/swap
  if (selectedSlot === idx) {
    selectedSlot = -1;
  } else {
    selectedSlot = idx;
    sfx.pick();
  }
}

/* ---------- pointer & keyboard controls ---------- */

function slotAt(wx: number, wy: number): number {
  for (const s of SLOTS) {
    if (hitRect(wx, wy, s)) return s.index;
  }
  return -1;
}

function cutIndexAt(wx: number, wy: number): number {
  for (let i = 0; i < CUTS.length; i++) {
    if (hitRect(wx, wy, prepCardRect(i))) return i;
  }
  return -1;
}

canvas.addEventListener('pointerdown', (e) => {
  if (phase !== 'play' || pause.paused) return;
  unlockAudio();
  const pt = canvasPoint(e);

  // 1. Bamboo Fan Overdrive button
  if (hitRect(pt.x, pt.y, RECT.fanBtn)) {
    selectedSlot = -1;
    applyAction(grill.triggerFan());
    return;
  }

  // 2. Tare Pot quick-dip (dips selected or first golden skewer!)
  if (hitRect(pt.x, pt.y, RECT.tarePot)) {
    const target = findGoldenToDip();
    selectedSlot = -1;
    if (target >= 0) {
      applyAction(grill.dipTare(target));
    } else {
      sfx.nope();
      setToast('Wait for a GOLDEN skewer to dip in Tare!', 1.8);
    }
    return;
  }

  // 3. Tapping Ariel or Arielle directly serves selected (or matching ready) skewer to them!
  const tappedGuest: GuestId | null = hitRect(pt.x, pt.y, RECT.arielSeat)
    ? 'ariel'
    : hitRect(pt.x, pt.y, RECT.arielleSeat)
      ? 'arielle'
      : null;
  if (tappedGuest !== null) {
    const wantedCut = grill.guests[tappedGuest].order.cut;
    const selectedSk = selectedSlot >= 0 ? grill.slots[selectedSlot] : null;
    const candidate =
      selectedSk?.cut === wantedCut && grill.isReadyToServe(selectedSk)
        ? selectedSlot
        : grill.slots.findIndex(
            (s) => s !== null && s.cut === wantedCut && grill.isReadyToServe(s),
          );
    selectedSlot = -1;
    if (candidate >= 0) {
      applyAction(grill.serveSkewer(candidate, tappedGuest));
    } else {
      sfx.nope();
      setToast(`${grill.guests[tappedGuest].name} wants GOLDEN ${CUT_MAP[wantedCut].name}!`, 1.8);
    }
    return;
  }

  // 4. Cutting board cut -> begin drag (or quick-fire on tap release)
  const ci = cutIndexAt(pt.x, pt.y);
  if (ci >= 0) {
    const cutDef = CUTS[ci];
    if (cutDef) {
      selectedSlot = -1;
      drag = {
        kind: 'cut',
        cut: cutDef.id,
        fromSlot: -1,
        startX: pt.x,
        startY: pt.y,
        x: pt.x,
        y: pt.y,
        moved: false,
      };
      canvas.setPointerCapture(e.pointerId);
    }
    return;
  }

  // 5. Grill slot -> begin drag if occupied (or handle tap on release)
  const si = slotAt(pt.x, pt.y);
  if (si >= 0) {
    const sk = grill.slots[si];
    if (sk && selectedSlot < 0) {
      drag = {
        kind: 'slot',
        cut: sk.cut,
        fromSlot: si,
        startX: pt.x,
        startY: pt.y,
        x: pt.x,
        y: pt.y,
        moved: false,
      };
      canvas.setPointerCapture(e.pointerId);
    } else {
      tapGrillSlot(si);
    }
  } else {
    selectedSlot = -1;
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!drag || phase !== 'play' || pause.paused) return;
  const pt = canvasPoint(e);
  drag.x = pt.x;
  drag.y = pt.y;
  if (Math.hypot(pt.x - drag.startX, pt.y - drag.startY) > 10) {
    drag.moved = true;
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const current = drag;
  drag = null;
  if (phase !== 'play' || pause.paused) return;

  const pt = canvasPoint(e);

  if (current.kind === 'cut') {
    if (current.moved) {
      const targetSlot = slotAt(pt.x, pt.y);
      if (targetSlot >= 0) {
        applyAction(grill.fireCut(current.cut, targetSlot));
        return;
      }
    }
    // Simple click/tap on cutting board -> quick-fire onto smartest open coal slot!
    applyAction(grill.fireCut(current.cut, -1));
    return;
  }

  // Dragged a skewer from grill slot
  if (!current.moved) {
    tapGrillSlot(current.fromSlot);
    return;
  }

  if (hitRect(pt.x, pt.y, RECT.tarePot)) {
    applyAction(grill.dipTare(current.fromSlot));
    return;
  }
  if (hitRect(pt.x, pt.y, RECT.arielSeat)) {
    applyAction(grill.serveSkewer(current.fromSlot, 'ariel'));
    return;
  }
  if (hitRect(pt.x, pt.y, RECT.arielleSeat)) {
    applyAction(grill.serveSkewer(current.fromSlot, 'arielle'));
    return;
  }
  const dstSlot = slotAt(pt.x, pt.y);
  if (dstSlot >= 0 && dstSlot !== current.fromSlot) {
    applyAction(grill.moveSkewer(current.fromSlot, dstSlot));
  }
});

canvas.addEventListener('pointercancel', () => {
  drag = null;
});

const SLOT_KEYS: Readonly<Record<string, number>> = {
  q: 0,
  a: 1,
  w: 2,
  s: 3,
  e: 4,
  d: 5,
};

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    if (phase === 'play') pause.toggle();
    return;
  }
  if (phase !== 'play' || pause.paused) return;
  const k = e.key.toLowerCase();

  if (k >= '1' && k <= '6') {
    const cut = CUTS[Number(k) - 1];
    if (cut) applyAction(grill.fireCut(cut.id, -1));
    return;
  }
  const slotIdx = SLOT_KEYS[k];
  if (slotIdx !== undefined) {
    tapGrillSlot(slotIdx);
    return;
  }
  if (k === 't') {
    const target = findGoldenToDip();
    if (target >= 0) applyAction(grill.dipTare(target));
    else sfx.nope();
    return;
  }
  if (k === ' ' || k === 'f') {
    e.preventDefault();
    applyAction(grill.triggerFan());
  }
});

elAgain.addEventListener('click', () => {
  startShift(level);
});
elMenu.addEventListener('click', () => {
  elOver.hidden = true;
  elTitle.hidden = false;
  phase = 'title';
});
onLevelPick(LEVELS, startShift);

/* ---------- update loop ---------- */

function update(dt: number): void {
  if (pause.paused) return;
  clock += dt;

  // Ambient rising binchotan embers
  for (const em of embers) {
    em.y -= em.vy * dt * (grill.fanSurge > 0 ? 2.4 : 1);
    if (em.y < 148) {
      em.y = 342;
      em.x = (em.hot ? 294 : 172) + Math.random() * 108;
    }
  }

  if (shake > 0) shake = Math.max(0, shake - dt * 16);
  if (flashLeft > 0) flashLeft = Math.max(0, flashLeft - dt);
  if (toastTimer > 0) toastTimer = Math.max(0, toastTimer - dt);
  if (cupBounce > 0) cupBounce = Math.max(0, cupBounce - dt * 4);
  if (tareBounce > 0) tareBounce = Math.max(0, tareBounce - dt * 4);
  if (fanWaveX > RECT.grill.x - 40) fanWaveX -= dt * 520;

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    if (!p) continue;
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    if (p.age >= p.life) particles.splice(i, 1);
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    if (!p) continue;
    p.age += dt;
    p.y -= 20 * dt;
    if (p.age >= p.life) popups.splice(i, 1);
  }
  for (let i = flyingSkewers.length - 1; i >= 0; i--) {
    const f = flyingSkewers[i];
    if (!f) continue;
    f.age += dt;
    if (f.age >= f.life) flyingSkewers.splice(i, 1);
  }
  for (let i = flyingSticks.length - 1; i >= 0; i--) {
    const f = flyingSticks[i];
    if (!f) continue;
    f.age += dt;
    if (f.age >= f.life) flyingSticks.splice(i, 1);
  }
  if (banner) {
    banner.age += dt;
    if (banner.age >= banner.life) banner = null;
  }

  if (phase !== 'play') return;

  const events = grill.tick(dt);
  if (events.length > 0) handleEvents(events);
}

/* ---------- rendering helpers ---------- */

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m)}:${r < 10 ? '0' : ''}${String(r)}`;
}

/** Draws a complete horizontal yakitori skewer centered at (cx, cy) with live doneness tinting. */
function drawHorizontalSkewer(
  cut: CutId,
  cx: number,
  cy: number,
  state: Skewer['state'],
  cook: number,
  glazed: boolean,
  flipAnim: number,
  scale = 1,
): void {
  const sy = flipAnim > 0 ? Math.max(0.2, Math.abs(Math.cos(flipAnim * Math.PI))) : 1;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale * sy);

  // Subtle glow aura for Golden / Double-Glazed skewers
  if (state === 'golden' || state === 'glazed_golden') {
    const pulse = 0.28 + Math.sin(clock * 9) * 0.12;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = state === 'glazed_golden' ? '#ff9922' : '#ffd257';
    ctx.fillRect(-44, -14, 88, 28);
    ctx.restore();
  }

  // Horizontal bamboo skewer shaft across the grill (pointed right tip, flat left handle!)
  px('#3d220e', -44, -2, 88, 5);
  px('#f0cf92', -43, -1, 86, 3);
  px('#fff6d6', -42, -1, 80, 1);
  // Flat yakitori grip paddle on left
  px('#4a2910', -46, -4, 9, 9);
  px('#e0b672', -45, -3, 7, 7);

  // Draw the cut pieces along the horizontal bamboo shaft
  const preSkewered = cut === 'kawa' || cut === 'hatsu' || cut === 'tebasaki';
  if (preSkewered) {
    ctx.save();
    ctx.rotate(0.68);
    drawCut(ctx, cut, 2, 0, 56, 56);
    ctx.restore();
  } else {
    const offsets = [-19, 3, 25];
    for (const ox of offsets) {
      drawCut(ctx, cut, ox, -1, 28, 28);
    }
  }

  // Live thermal doneness visual overlay: raw pale -> warm sear -> glossy tare -> charred soot
  if (state === 'cooking' && cook < 0.45) {
    ctx.save();
    ctx.globalAlpha = clamp((0.45 - cook) * 0.65, 0, 0.34);
    px('#ffd6d6', -34, -15, 72, 30);
    ctx.restore();
  } else if (state === 'glazing' || state === 'glazed_golden' || glazed) {
    ctx.save();
    ctx.globalAlpha = state === 'glazed_golden' ? 0.34 : 0.24;
    px('#d9680c', -34, -13, 70, 26);
    ctx.restore();
    px('#fff4c4cc', -16, -8, 9, 2);
    px('#fff4c4cc', 8, -7, 10, 2);
  } else if (state === 'charred') {
    ctx.save();
    ctx.globalAlpha = 0.72;
    px('#161210', -36, -15, 74, 30);
    ctx.restore();
  }

  ctx.restore();
}

function drawGuestSeat(g: Guest, box: RectBox, portraitOnLeft: boolean): void {
  const ready = g.eating <= 0 && g.cadenceWindow > 0;
  const urgent = g.eating <= 0 && g.order.wait >= g.order.maxWait * 0.7;

  // Cedar counter card
  px('#1c0e09f0', box.x, box.y, box.w, box.h);
  px(ready ? '#8fd14f' : urgent ? '#ff5c42' : '#d9a45baa', box.x, box.y, box.w, 2);
  px('#6e4427aa', box.x, box.y + box.h - 1.5, box.w, 1.5);

  const portX = portraitOnLeft ? box.x + 5 : box.x + box.w - 57;
  const portY = box.y + 20;
  const bounce =
    g.moodTimer > 0 && (g.mood === 'happy' || g.mood === 'excited')
      ? Math.abs(Math.sin(clock * 10)) * 2.5
      : 0;
  const castKey: CastKey = grill.streak >= 4 && g.mood === 'excited' ? 'couple' : g.id;

  // Portrait frame + crisp bold name
  px('#2e1810', portX - 1, portY - 1 - bounce, 54, 54);
  px(ready ? '#b8ff85' : '#ffd257', portX - 1, portY - 1 - bounce, 54, 1.5);
  drawCast(ctx, castKey, portX, portY - bounce, 52, 52);
  uiTxt(g.name, portX + 26, box.y + 5, '#ffd257', 9.5, 'center');

  // Wooden hanging fuda order ticket
  const fudaX = portraitOnLeft ? box.x + 64 : box.x + 66;
  const fudaY = box.y + 5;
  const fudaW = 74;
  const fudaH = 74;
  const def = CUT_MAP[g.order.cut];

  px('#382012', fudaX, fudaY, fudaW, fudaH);
  px('#e6bf83', fudaX + 1.5, fudaY + 1.5, fudaW - 3, fudaH - 3);
  px('#26140c', fudaX + 3, fudaY + 3, fudaW - 6, fudaH - 6);

  // Order style ribbon at top of fuda (TARE 2x vs SHIO)
  const isTare = g.order.style === 'tare';
  px(isTare ? '#c95c14' : '#2d5c7a', fudaX + 4, fudaY + 4, fudaW - 8, 14);
  uiTxt(isTare ? 'TARE 2x' : 'SHIO', fudaX + fudaW / 2, fudaY + 6, '#fff8e6', 9, 'center');

  // Requested cut sprite + big crisp cut name & cook time
  drawCut(ctx, g.order.cut, fudaX + fudaW / 2, fudaY + 31, 26, 26);
  uiTxt(def.name, fudaX + fudaW / 2, fudaY + 44, '#fff8e6', 9.5, 'center');
  uiTxt(def.speedTag, fudaX + fudaW / 2, fudaY + 54.5, def.accent, 8.5, 'center');

  // Patience bar along bottom of fuda
  const patPct = clamp(1 - g.order.wait / Math.max(1, g.order.maxWait), 0, 1);
  px('#120705', fudaX + 5, fudaY + 65, fudaW - 10, 5);
  px(
    patPct > 0.45 ? '#8fd14f' : patPct > 0.22 ? '#ffd257' : '#ff4d38',
    fudaX + 5,
    fudaY + 65,
    Math.round((fudaW - 10) * patPct),
    5,
  );

  // Ceramic eating plate + Rhythm Cadence ring!
  const plateC = guestPlateCenter(g.id);
  ctx.save();
  ctx.fillStyle = '#332520';
  ctx.beginPath();
  ctx.arc(plateC.x, plateC.y, 23, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5ecd9';
  ctx.beginPath();
  ctx.arc(plateC.x, plateC.y, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dfd2b8';
  ctx.beginPath();
  ctx.arc(plateC.x, plateC.y, 15, 0, Math.PI * 2);
  ctx.fill();

  if (g.eating > 0 && g.eatingCut !== null) {
    const remain = clamp(g.eating / Math.max(0.1, g.eatTotal), 0, 1);
    drawCut(
      ctx,
      g.eatingCut,
      plateC.x,
      plateC.y,
      22 * (0.55 + remain * 0.45),
      22 * (0.55 + remain * 0.45),
    );
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(plateC.x, plateC.y, 21.5, -Math.PI / 2, -Math.PI / 2 + remain * Math.PI * 2);
    ctx.stroke();
    uiTxt('EATING', plateC.x, plateC.y + 26, '#ffc59e', 8.5, 'center');
  } else if (ready) {
    const frac = clamp(g.cadenceWindow / Math.max(0.1, g.cadenceMax), 0, 1);
    const pulse = 0.65 + Math.sin(clock * 12) * 0.35;
    ctx.strokeStyle = `rgba(143, 209, 79, ${String(pulse)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(plateC.x, plateC.y, 21.5, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    uiTxt('READY!', plateC.x, plateC.y - 5, '#193b10', 9, 'center', false);
    uiTxt('RHYTHM!', plateC.x, plateC.y + 26, '#b8ff85', 8.5, 'center');
  } else {
    uiTxt('WAITING', plateC.x, plateC.y + 26, urgent ? '#ff6b57' : '#e0ccb0', 8.5, 'center');
  }
  ctx.restore();

  // Crisp speech reaction bubble
  if (g.bubbleTimer > 0 && g.bubble) {
    const bx = portX + 26;
    const by = box.y + 72;
    px('#fff8e6', bx - 36, by - 7, 72, 14);
    px('#1b0d08', bx - 35, by - 6, 70, 12);
    uiTxt(g.bubble, bx, by - 4.5, '#ffd257', 8, 'center', false);
  }
}

function drawCenterBoard(): void {
  const b = RECT.centerBoard;
  px('#1b0d08f2', b.x, b.y, b.w, b.h);
  px('#ffd257cc', b.x, b.y, b.w, 2);
  px('#ffd25766', b.x, b.y + b.h - 1.5, b.w, 1.5);

  // Top row: Wave name + big crisp Shift Countdown Clock
  const waveDef = WAVES[grill.wave - 1] ?? WAVES[0];
  uiTxt(waveDef.name, b.x + 8, b.y + 6, '#ffc59e', 9.5, 'left');
  const timeUrgent = grill.timeLeft <= 20;
  const clockCol = timeUrgent && Math.floor(clock * 5) % 2 === 0 ? '#ff553d' : '#fff8e6';
  uiTxt(formatClock(grill.timeLeft), b.x + b.w - 8, b.y + 4, clockCol, 12, 'right');

  // Middle row: Tall high-contrast GOAL stick cup progress bar
  const barX = b.x + 8;
  const barY = b.y + 22;
  const barW = b.w - 16;
  const pct = clamp(grill.sticksServed / Math.max(1, level.goalSticks), 0, 1);
  px('#331a12', barX, barY, barW, 19);
  if (pct > 0) {
    px(grill.goalMet ? '#4ba836' : '#cc7b1d', barX + 1, barY + 1, Math.round((barW - 2) * pct), 17);
  }
  px(grill.goalMet ? '#b8ff85' : '#ffd257', barX, barY, barW, 1.5);
  px(grill.goalMet ? '#b8ff85' : '#ffd25788', barX, barY + 17.5, barW, 1.5);

  uiTxt(grill.goalMet ? 'ENCORE!' : t('GOAL'), barX + 6, barY + 4.5, '#fff8e6', 9.5, 'left');
  uiTxt(
    `${String(grill.sticksServed)}/${String(level.goalSticks)} STICKS`,
    barX + barW - 6,
    barY + 4.5,
    grill.goalMet ? '#d8ffad' : '#ffd257',
    9.5,
    'right',
  );

  // Bottom-left: Rhythm Streak & Multiplier
  const fever = grill.streak >= 4;
  px(fever ? '#592012' : '#2a150e', b.x + 8, b.y + 46, 126, 32);
  px(fever ? '#ffd257' : '#ffffff38', b.x + 8, b.y + 46, 126, 1);
  uiTxt('RHYTHM STREAK', b.x + 14, b.y + 49, '#ffc59e', 8, 'left');
  const multStr = `${grill.streakMultiplier().toFixed(1)}x`;
  uiTxt(
    grill.streak > 0
      ? fever
        ? `FEVER! ${multStr}`
        : `x${String(grill.streak)} (${multStr})`
      : 'SERVE ON READY!',
    b.x + 14,
    b.y + 61,
    fever ? '#ffe854' : grill.streak > 0 ? '#b8ff85' : '#e6d3b8',
    9.5,
    'left',
  );

  // Bottom-right: Ceramic Kushi-ire (Bamboo Stick Cup) filling up with eaten sticks!
  const cup = stickCupCenter();
  const bounce = Math.sin(cupBounce * Math.PI) * 3;
  const visibleSticks = Math.min(28, grill.sticksServed);
  for (let i = 0; i < visibleSticks; i++) {
    const spread = ((i * 7) % 13) - 6;
    const tilt = spread * 0.9;
    const stickH = 18 + (i % 4) * 3;
    ctx.save();
    ctx.strokeStyle = i % 2 === 0 ? '#f0cf92' : '#d6ae6c';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(cup.x + spread * 1.4, cup.y - bounce);
    ctx.lineTo(cup.x + spread * 2.1 + tilt, cup.y - stickH - bounce);
    ctx.stroke();
    ctx.restore();
  }
  px('#1f120c', cup.x - 18, cup.y - 7 - bounce, 36, 25);
  px('#7a3e24', cup.x - 16, cup.y - 5 - bounce, 32, 21);
  px('#a85b35', cup.x - 14, cup.y - 3 - bounce, 9, 17);
  px('#d9a45b', cup.x - 18, cup.y - 7 - bounce, 36, 3);
  uiTxt(String(grill.sticksServed), cup.x, cup.y + 1 - bounce, '#fff8e6', 11, 'center');
}

function drawMarudoriBoard(): void {
  const b = RECT.prepBoard;
  px('#22130cf0', b.x, b.y, b.w, b.h);
  px('#e5ba7daa', b.x, b.y, b.w, 2);
  px('#754a29', b.x, b.y + b.h - 2, b.w, 2);

  // Clean bold Whole-bird Marudori progress header
  const totalBird = CUTS.length * BIRD_STOCK_PER_CUT;
  const left = grill.birdRemaining();
  const used = totalBird - left;
  uiTxt(`BIRD #${String(grill.birdNumber)}`, b.x + 7, b.y + 5, '#ffd257', 10, 'left');
  uiTxt(`${String(used)}/${String(totalBird)}`, b.x + b.w - 7, b.y + 5, '#b8ff85', 10, 'right');

  px('#120806', b.x + 6, b.y + 20, b.w - 12, 7);
  px('#6bc447', b.x + 7, b.y + 21, Math.round((b.w - 14) * (used / totalBird)), 5);

  const arielWant = grill.guests.ariel.order.cut;
  const arielleWant = grill.guests.arielle.order.cut;
  const firstGuide = grill.sticksServed === 0 && grill.slots.every((s) => s === null);

  for (let i = 0; i < CUTS.length; i++) {
    const c = CUTS[i];
    if (!c) continue;
    const r = prepCardRect(i);
    const stock = grill.birdStock[c.id];
    const wantedByAriel = arielWant === c.id;
    const wantedByArielle = arielleWant === c.id;
    const wanted = wantedByAriel || wantedByArielle;
    const empty = stock <= 0 && !wanted;

    // Card surface
    px(empty ? '#160c09' : wanted ? '#3f2214' : '#2a1710', r.x, r.y, r.w, r.h);
    if (wanted) {
      const glow = 0.65 + Math.sin(clock * 7 + i) * 0.35;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 210, 87, ${String(glow)})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      ctx.restore();
    } else {
      px('#ffffff28', r.x, r.y, r.w, 1);
    }

    // Requested guest tag (top-left) + bold Stock count (top-right)
    if (wanted) {
      const tag = wantedByAriel && wantedByArielle ? 'BOTH' : wantedByAriel ? 'ARIEL' : 'ARIELLE';
      px('#ffd257', r.x + 2, r.y + 2, 42, 12);
      uiTxt(tag, r.x + 23, r.y + 3.5, '#1a0b05', 8, 'center', false);
    }
    uiTxt(
      `x${String(stock)}`,
      r.x + r.w - 4,
      r.y + 3,
      stock > 0 ? '#fff4df' : '#ff6b57',
      8.5,
      'right',
    );

    // Cut sprite
    ctx.save();
    if (empty) ctx.globalAlpha = 0.35;
    drawCut(ctx, c.id, r.x + r.w / 2, r.y + 27, 26, 26);
    ctx.restore();

    // Big crisp Name + Cook Time
    uiTxt(c.name, r.x + r.w / 2, r.y + 40, empty ? '#9c8b7a' : '#fff8e6', 8.5, 'center');
    uiTxt(c.speedTag, r.x + r.w / 2, r.y + 50, c.accent, 8.5, 'center');

    // Guided Turn-1 spotlight on Shishito!
    if (firstGuide && c.id === 'shishito') {
      const bob = Math.sin(clock * 8) * 2;
      px('#8fd14f', r.x + 3, r.y + r.h - 14 + bob, r.w - 6, 13);
      uiTxt('TAP FIRE!', r.x + r.w / 2, r.y + r.h - 12 + bob, '#112408', 8.5, 'center', false);
    }
  }
}

function drawGrillSlot(sl: SlotLayout): void {
  const zone = ZONES[sl.zone];
  const sk = grill.slots[sl.index];
  const isSelected = selectedSlot === sl.index;
  const surge = grill.fanSurge > 0;

  // Slot thermal bed
  const bg =
    sl.zone === 'hot'
      ? surge
        ? '#54210c'
        : '#3d150aec'
      : sl.zone === 'medium'
        ? '#29120cec'
        : '#1e252dec';
  px(bg, sl.x, sl.y, sl.w, sl.h);

  // Glowing binchotan coals underneath Medium & White-Hot; brushed steel rails on Rest Rail
  if (sl.zone === 'warm') {
    px('#495663', sl.x + 5, sl.y + 25, sl.w - 10, 3);
    px('#9db0c4', sl.x + 5, sl.y + 25, sl.w - 10, 1);
    px('#495663', sl.x + 5, sl.y + 54, sl.w - 10, 3);
    px('#9db0c4', sl.x + 5, sl.y + 54, sl.w - 10, 1);
  } else {
    const glow =
      (sl.zone === 'hot' ? 0.55 : 0.32) +
      Math.sin(clock * (sl.zone === 'hot' ? 6 : 3.5) + sl.index) * 0.12 +
      (surge ? 0.22 : 0);
    ctx.save();
    ctx.globalAlpha = clamp(glow, 0.15, 0.9);
    const coalCol = sl.zone === 'hot' ? '#ff8b2b' : '#c93a1a';
    px(coalCol, sl.x + 6, sl.y + 18, sl.w - 12, 42);
    if (sl.zone === 'hot') {
      px('#ffe07d', sl.x + 16, sl.y + 26, sl.w - 32, 24);
    }
    ctx.restore();
    for (let gy = sl.y + 20; gy <= sl.y + 58; gy += 9) {
      px('#221816cc', sl.x + 4, gy, sl.w - 8, 2);
    }
  }

  // Slot border / drop-target highlight
  const highlightDrop =
    drag !== null &&
    drag.moved &&
    ((drag.kind === 'cut' && sk === null) || (drag.kind === 'slot' && drag.fromSlot !== sl.index));
  const borderCol = isSelected
    ? '#ffe854'
    : highlightDrop
      ? '#b8ff85'
      : sl.zone === 'hot'
        ? '#ffaa44aa'
        : sl.zone === 'warm'
          ? '#8ca0b599'
          : '#d96b3d77';
  ctx.save();
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = isSelected || highlightDrop ? 2.2 : 1.2;
  ctx.strokeRect(sl.x + 0.5, sl.y + 0.5, sl.w - 1, sl.h - 1);
  ctx.restore();

  if (!sk) return;

  // Hide seated skewer slightly while dragging it
  const beingDragged =
    drag !== null && drag.kind === 'slot' && drag.moved && drag.fromSlot === sl.index;
  const cx = sl.x + sl.w / 2;
  const cy = sl.y + 42;
  const bornScale = sk.born > 0 ? 1 + Math.sin(sk.born * Math.PI) * 0.16 : 1;

  ctx.save();
  if (beingDragged) ctx.globalAlpha = 0.28;
  drawHorizontalSkewer(sk.cut, cx, cy, sk.state, sk.cook, sk.glazed, sk.flipAnim, bornScale);
  ctx.restore();

  // Crisp cut name top-left of slot
  const def = CUT_MAP[sk.cut];
  uiTxt(def.name, sl.x + 6, sl.y + 4, '#fff8e6', 8.5, 'left');

  // High-contrast action pill above/right of skewer
  const wanted = grill.bestGuestFor(sk.cut, sk.glazed) !== null;
  if (sk.state === 'charred') {
    px('#701a14', cx - 32, sl.y + 15, 64, 15);
    uiTxt('TAP TOSS', cx, sl.y + 17.5, '#ffd4cc', 9.5, 'center');
  } else if (grill.canFlip(sk)) {
    const bob = Math.sin(clock * 11) * 1.8;
    px('#ffd257', cx - 28, sl.y + 14 + bob, 56, 16);
    uiTxt('FLIP!', cx, sl.y + 16.5 + bob, '#1a0b05', 10.5, 'center', false);
  } else if (sk.state === 'golden' || sk.state === 'glazed_golden') {
    const bob = Math.sin(clock * 10) * 1.5;
    if (wanted) {
      px(sk.state === 'glazed_golden' ? '#ff9a2e' : '#7ad64b', cx - 35, sl.y + 14 + bob, 70, 16);
      uiTxt(
        sk.state === 'glazed_golden' ? 'SERVE 2x!' : 'SERVE!',
        cx,
        sl.y + 16.5 + bob,
        '#141008',
        10,
        'center',
        false,
      );
    } else if (sl.zone === 'warm') {
      px('#3b556e', cx - 35, sl.y + 15, 70, 14);
      uiTxt('SAFE HOLD', cx, sl.y + 17, '#e6f3ff', 8.5, 'center');
    } else {
      px('#e89426', cx - 36, sl.y + 15, 72, 14);
      uiTxt('TO RAIL', cx, sl.y + 17, '#1a0b05', 9, 'center', false);
    }
  } else if (sk.state === 'glazing') {
    px('#b54b0c', cx - 36, sl.y + 15, 72, 14);
    uiTxt('GLAZING 2x', cx, sl.y + 17, '#fff2bd', 8.5, 'center');
  } else if (sk.flipped) {
    uiTxt('FLIPPED', sl.x + sl.w - 6, sl.y + 4, '#b8ff85', 8, 'right');
  }

  // Tall, ultra-readable Cooking / Burn Progress Bar at bottom of slot
  const barX = sl.x + 6;
  const barY = sl.y + sl.h - 19;
  const barW = sl.w - 12;
  const barH = 14;
  px('#100705', barX, barY, barW, barH);

  if (sk.state === 'cooking') {
    const fw = Math.round((barW - 2) * clamp(sk.cook, 0, 1));
    const fillCol = sk.cook < 0.45 ? '#c46c3b' : sk.flipped ? '#d99b1e' : '#cc6424';
    px(fillCol, barX + 1, barY + 1, fw, barH - 2);
    if (!sk.flipped) {
      px('#fff8e6', barX + Math.round(barW * 0.5), barY - 1, 2, barH + 2);
    }
    uiTxt(`${String(Math.round(sk.cook * 100))}%`, cx, barY + 2, '#fff8e6', 9.5, 'center');
  } else if (sk.state === 'glazing') {
    const fw = Math.round((barW - 2) * clamp(sk.glazeCook, 0, 1));
    px('#d9680c', barX + 1, barY + 1, fw, barH - 2);
    uiTxt('TARE SEAR', cx, barY + 2, '#fff8e6', 9, 'center');
  } else if (sk.state === 'golden' || sk.state === 'glazed_golden') {
    if (zone.burnMult === 0 || surge) {
      px('#3f6b8f', barX + 1, barY + 1, barW - 2, barH - 2);
      uiTxt(surge ? 'NO BURN!' : 'HOLDING HOT', cx, barY + 2, '#fff8e6', 9, 'center');
    } else {
      const safeLeft = clamp(1 - sk.burn / Math.max(0.1, sk.burnLimit), 0, 1);
      const col = safeLeft > 0.4 ? '#d99e1e' : safeLeft > 0.2 ? '#d95a1e' : '#c92a1e';
      px(col, barX + 1, barY + 1, Math.round((barW - 2) * safeLeft), barH - 2);
      uiTxt(safeLeft < 0.3 ? 'BURNING!' : 'GOLDEN!', cx, barY + 2, '#fff8e6', 9.5, 'center');
    }
  } else {
    px('#423834', barX + 1, barY + 1, barW - 2, barH - 2);
    uiTxt('BURNT', cx, barY + 2, '#ffb5a8', 9.5, 'center');
  }
}

function drawGrillAndTools(): void {
  const g = RECT.grill;
  px('#160a07e6', g.x, g.y, g.w, g.h);
  px('#d97a3aaa', g.x, g.y, g.w, 2);
  px('#522c1b', g.x, g.y + g.h - 2, g.w, 2);

  // Crisp bold thermal column headers (MEDIUM 1x | WHITE-HOT 1.7x | REST RAIL SAFE)
  const headers: readonly { col: number; zone: 'medium' | 'hot' | 'warm' }[] = [
    { col: 0, zone: 'medium' },
    { col: 1, zone: 'hot' },
    { col: 2, zone: 'warm' },
  ];
  for (const h of headers) {
    const sl = SLOTS[h.col * 2];
    if (!sl) continue;
    const z = ZONES[h.zone];
    px(
      h.zone === 'hot' ? '#63220a' : h.zone === 'warm' ? '#273747' : '#3d1b0e',
      sl.x,
      g.y + 4,
      sl.w,
      26,
    );
    px(z.border, sl.x, g.y + 4, sl.w, 2);
    uiTxt(z.label, sl.x + sl.w / 2, g.y + 7, '#fff8e6', 9.5, 'center');
    uiTxt(
      h.zone === 'warm' ? 'SAFE • NO BURN' : `${z.rateLabel} HEAT`,
      sl.x + sl.w / 2,
      g.y + 18.5,
      z.border,
      8,
      'center',
    );
  }

  for (const sl of SLOTS) drawGrillSlot(sl);

  // Rising binchotan embers
  for (const em of embers) {
    ctx.save();
    ctx.globalAlpha = clamp((em.y - 148) / 180, 0, 0.72);
    px(
      em.hot ? '#ffe066' : '#ff6b2b',
      em.x + Math.sin(clock * 4 + em.phase) * 2.5,
      em.y,
      em.size,
      em.size,
    );
    ctx.restore();
  }

  // Sweeping Fan Wind Wave effect
  if (fanWaveX > g.x - 40 && fanWaveX < g.x + g.w + 20) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    px('#ffe699', fanWaveX, g.y + 28, 18, g.h - 32);
    ctx.restore();
  }

  // Right Tool 1: TARE POT (Push-Your-Luck 2x Glaze!)
  const tp = RECT.tarePot;
  const hasGolden = findGoldenToDip() >= 0;
  const tBounce = Math.sin(tareBounce * Math.PI) * 3;
  px(hasGolden ? '#40200cf0' : '#20110cf0', tp.x, tp.y, tp.w, tp.h);
  px(hasGolden ? '#ffb84d' : '#85533099', tp.x, tp.y, tp.w, 2);
  if (hasGolden) {
    const glow = 0.55 + Math.sin(clock * 8) * 0.35;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 190, 70, ${String(glow)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(tp.x + 1, tp.y + 1, tp.w - 2, tp.h - 2);
    ctx.restore();
  }
  uiTxt('TARE POT', tp.x + tp.w / 2, tp.y + 6, '#ffd257', 10, 'center');
  drawSprite(
    ctx,
    ICON_POS.tarePot[0],
    ICON_POS.tarePot[1],
    tp.x + tp.w / 2,
    tp.y + 47 - tBounce,
    50,
    50,
  );
  uiTxt('2x RE-SEAR', tp.x + tp.w / 2, tp.y + 75, '#ffc59e', 8.5, 'center');
  px(hasGolden ? '#ff9f2e' : '#361f16', tp.x + 6, tp.y + 89, tp.w - 12, 17);
  uiTxt(
    hasGolden ? 'DIP NOW!' : 'NEED GOLD',
    tp.x + tp.w / 2,
    tp.y + 92,
    hasGolden ? '#1a0b05' : '#d4b89e',
    9,
    'center',
    !hasGolden,
  );

  // Right Tool 2: BAMBOO UCHIWA FAN (Coal Surge Overdrive!)
  const fb = RECT.fanBtn;
  const fanReady = grill.fanCharge >= FAN_FULL;
  const surge = grill.fanSurge > 0;
  px(fanReady || surge ? '#4d1c0df0' : '#20110cf0', fb.x, fb.y, fb.w, fb.h);
  px(fanReady || surge ? '#ffe066' : '#85533099', fb.x, fb.y, fb.w, 2);
  if (fanReady) {
    const glow = 0.55 + Math.sin(clock * 10) * 0.4;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 224, 102, ${String(glow)})`;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(fb.x + 1, fb.y + 1, fb.w - 2, fb.h - 2);
    ctx.restore();
  }
  uiTxt('UCHIWA FAN', fb.x + fb.w / 2, fb.y + 6, '#ffd257', 9.5, 'center');
  ctx.save();
  ctx.translate(fb.x + fb.w / 2, fb.y + 45);
  if (surge || fanReady) ctx.rotate(Math.sin(clock * (surge ? 20 : 8)) * 0.22);
  drawSprite(ctx, ICON_POS.fan[0], ICON_POS.fan[1], 0, 0, 46, 46);
  ctx.restore();

  // Fan charge bar
  const fBarX = fb.x + 6;
  const fBarY = fb.y + 73;
  const fBarW = fb.w - 12;
  px('#100705', fBarX, fBarY, fBarW, 11);
  const fPct = surge ? clamp(grill.fanSurge / 4, 0, 1) : clamp(grill.fanCharge / FAN_FULL, 0, 1);
  px(
    surge ? '#ff6a2b' : fanReady ? '#ffe854' : '#e0862b',
    fBarX + 1,
    fBarY + 1,
    Math.round((fBarW - 2) * fPct),
    9,
  );

  px(fanReady ? '#ffd257' : surge ? '#ff5e2b' : '#361f16', fb.x + 6, fb.y + 89, fb.w - 12, 18);
  uiTxt(
    surge
      ? `SURGE ${grill.fanSurge.toFixed(1)}s`
      : fanReady
        ? 'FAN NOW!'
        : `${String(Math.round(grill.fanCharge))}%`,
    fb.x + fb.w / 2,
    fb.y + 92.5,
    fanReady ? '#1a0b05' : '#fff8e6',
    9.5,
    'center',
    !fanReady,
  );
}

function drawFxAndOverlay(): void {
  // Flying served skewers arcing from grill -> Ariel/Arielle's ceramic plate
  for (const f of flyingSkewers) {
    const p = clamp(f.age / f.life, 0, 1);
    const x = lerp(f.fromX, f.toX, p);
    const y = lerp(f.fromY, f.toY, p) - Math.sin(p * Math.PI) * 38;
    drawHorizontalSkewer(f.cut, x, y, f.glazed ? 'glazed_golden' : 'golden', 1, f.glazed, 0, 0.72);
  }

  // Flying eaten bamboo sticks arcing from plate -> kushi-ire cup
  for (const f of flyingSticks) {
    const p = clamp(f.age / f.life, 0, 1);
    const x = lerp(f.fromX, f.toX, p);
    const y = lerp(f.fromY, f.toY, p) - Math.sin(p * Math.PI) * 28;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p * 3.5);
    px('#f0cf92', -14, -1.5, 28, 3);
    ctx.restore();
  }

  // Dragged skewer or cut following pointer
  if (drag?.moved === true) {
    if (drag.kind === 'cut') {
      drawHorizontalSkewer(drag.cut, drag.x, drag.y - 8, 'cooking', 0.2, false, 0, 0.9);
    } else {
      const sk = grill.slots[drag.fromSlot];
      if (sk) {
        drawHorizontalSkewer(sk.cut, drag.x, drag.y - 8, sk.state, sk.cook, sk.glazed, 0, 0.95);
      }
    }
  }

  // Particles
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    px(p.color, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }

  // Floating popups with crisp dark pill backing
  for (const p of popups) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    const pw = Math.max(52, p.text.length * p.size * 0.65 + 14);
    px('#120806dd', p.x - pw / 2, p.y - 3, pw, p.size + 6);
    uiTxt(p.text, p.x, p.y, p.color, p.size, 'center');
    ctx.restore();
  }

  // Brief toast bar along bottom of grill when needed
  if (toastTimer > 0 && toastText) {
    ctx.save();
    ctx.globalAlpha = clamp(toastTimer * 1.4, 0, 1);
    px('#140806f0', 170, 326, 356, 22);
    px('#ffd257cc', 170, 326, 356, 1.5);
    uiTxt(toastText, 348, 331, '#fff8e6', 9.5, 'center');
    ctx.restore();
  }

  // Center celebratory announcement banner
  if (banner) {
    const p = clamp(banner.age / banner.life, 0, 1);
    const alpha = p < 0.14 ? p / 0.14 : p > 0.75 ? (1 - p) / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    px('#160906e8', 135, 146, 370, 52);
    px(banner.color, 135, 146, 370, 2);
    px(banner.color, 135, 196, 370, 2);
    txt(banner.text, WIDTH / 2, 156, banner.color, 11, 'center');
    if (banner.sub) uiTxt(banner.sub, WIDTH / 2, 177, '#fff8e6', 10, 'center');
    ctx.restore();
  }
}

function draw(): void {
  ctx.save();
  if (shake > 0) {
    ctx.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2);
  }

  // Widescreen Omoide Yokocho yakitori counter backdrop
  if (backdropImg.complete && backdropImg.naturalWidth > 0) {
    ctx.drawImage(backdropImg, 0, 0, WIDTH, HEIGHT);
  } else {
    px('#140b08', 0, 0, WIDTH, HEIGHT);
  }

  // Subtle warm atmospheric scrim so all counter panels and skewers read with razor contrast
  px('#0e060466', 0, 0, WIDTH, HEIGHT);

  if (phase === 'play' || phase === 'over') {
    drawGuestSeat(grill.guests.ariel, RECT.arielSeat, true);
    drawCenterBoard();
    drawGuestSeat(grill.guests.arielle, RECT.arielleSeat, false);
    drawMarudoriBoard();
    drawGrillAndTools();
    drawFxAndOverlay();
  }

  if (flashLeft > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(flashLeft / 0.2, 0, 0.36);
    px('#ffe6a8', 0, 0, WIDTH, HEIGHT);
    ctx.restore();
  }

  ctx.restore();
}

startLoop(update, draw);
