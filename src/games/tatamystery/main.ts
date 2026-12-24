// Tatamystery: a quiet walk through two old merchant houses in Nara, looking for the small things
// in each room. You stand where the pictures were painted, look around by dragging, and walk
// by tapping the soft lights that mark the ways on.
//
// It is one of the engine's exploring games. The houses are a world (world.ts here, read by
// engine/world.ts) and engine/explore.ts joins it to the walk view that draws the rooms, to
// fingers, to the sound of each room and the music, to the save and to the full screen. So a
// visit can be put down and carried on later, on this device or another, with the same things
// found. What is here is what is Tatamystery's own: the glint on a thing not yet noticed, the
// steam and falling leaves over the view, the score, and the page around it all.
import { bestScore, leaveGame, reportScore } from '../engine/arcade';
import { beep, muteButton, unlockAudio } from '../engine/audio';
import { buttonById, byId, canvasById, need } from '../engine/dom';
import { explore } from '../engine/explore';
import type { MarksFrame } from '../engine/explore';
import { wantsHomeScreen } from '../engine/immerse';
import { startLoop } from '../engine/loop';
import { MOODS } from '../engine/music-score';
import type { Mood } from '../engine/music-score';
import { t } from './i18n';
import {
  ALIVE,
  DETAILS,
  FINDS,
  LANTERNS,
  NOTICED,
  NOTES,
  PUZZLE_ROOMS,
  ROOMS,
  HOUSE_ONE_TOTAL,
  isHouseOne,
  STOPS,
  TOTAL,
  WORLD,
} from './world';
import type { Detail } from './world';
import { discoveredPlans, drawPlan, facing, groundOf, planOf, roomOf } from './plan';
import type { PlanId, PlanRoomRect, PlanShortcutRect } from './plan';

/** Points for each observation and milestone — unhurried, centering the mystery over speed. */
const PER_FIND = 100;
const GATE_BONUS = 1000;
const SEAL_BONUS = 2500;
const TEA_BONUS = 500;
const SPRING_TEA_BONUS = 250;
const PREFS_KEY = 'tatamystery.prefs';
const SCOPE_KEY = 'tatamystery.scope';

type HouseScope = 'full' | 'house1';

let scope: HouseScope = (() => {
  try {
    return localStorage.getItem(SCOPE_KEY) === 'house1' ? 'house1' : 'full';
  } catch {
    return 'full';
  }
})();

const isHouseOneMode = (): boolean => scope === 'house1';

function saveScope(next: HouseScope): void {
  scope = next;
  try {
    localStorage.setItem(SCOPE_KEY, next);
  } catch {
    // a browser that keeps nothing
  }
}

interface Prefs {
  glints: boolean;
  music: boolean;
  ambience: boolean;
}

const prefs: Prefs = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<Prefs> | null;
    return {
      glints: raw?.glints !== false,
      music: raw?.music !== false,
      ambience: raw?.ambience !== false,
    };
  } catch {
    return { glints: true, music: true, ambience: true };
  }
})();

function savePrefs(): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // a browser that keeps nothing
  }
}

function haptic(ms: number): void {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const nav = navigator as Navigator & { vibrate?: (pattern: number) => boolean };
    if (typeof nav.vibrate === 'function') nav.vibrate(ms);
  } catch {
    // haptic feedback unavailable
  }
}

/** The houses' music: quiet variations for House 1, House 2, upstairs/lofts, and the gardens. */
const HOUSE_MOODS: Readonly<Record<string, Mood>> = {
  house: { ...MOODS.shrine, bellEvery: 0, flute: 0.45, seed: 41 },
  house2: {
    ...MOODS.shrine,
    scale: 'ritsu',
    root: 52,
    bellEvery: 0,
    flute: 0.4,
    koto: 0.55,
    shade: 0.35,
    seed: 73,
  },
  loft: {
    ...MOODS.shrine,
    scale: 'in',
    root: 47,
    phrase: 22,
    flute: 0.25,
    koto: 0.3,
    bellEvery: 0,
    shade: 0.72,
    seed: 89,
  },
  garden: { ...MOODS.garden, scale: 'hirajoshi', phrase: 20, shade: 0.45, seed: 19 },
};

const PLAN_LABELS: Readonly<Record<PlanId, string>> = {
  one: 'House 1 · 1F',
  'one-up': 'House 1 · 2F',
  two: 'House 2 · 1F',
  'two-up': 'House 2 · 2F',
};

const DUSK_OUTDOOR = new Set([
  'garden',
  'gate',
  'alley',
  'bveranda',
  'hanging',
  'bcourt',
  'darkpass',
]);

const puffs: { u: number; v: number; age: number }[] = [];
const splashes: { u: number; v: number; age: number }[] = [];
const inspectRings: { u: number; v: number; age: number; kind: 'flavor' | 'clue' }[] = [];
let tapCycle = 0;
const lampPowers = new Map<string, number>();
for (const [id, spec] of Object.entries(LANTERNS)) lampPowers.set(id, spec.off);
const puzzleDigits = [0, 0, 0];
const shrineDigits = [0, 0, 0];
let teaStep = 0;
let teaWhisks = 0;

const ITEM_DESCRIPTIONS: Readonly<Record<string, string>> = {
  'gate-key': 'A worn brass key shaped for the garden gate bolt.',
  'storehouse-key': 'A heavy iron key with a gourd-shaped bow.',
  incense: 'A twine-tied bundle of winter cedar incense.',
  'spring-water': 'Cold, clear spring water from the mossy stone well.',
  'seal-half': 'Left half of a split cedar crest, cut cleanly along the grain.',
  'seal-half-right': 'Right half of a split cedar crest, notched to meet its twin.',
  'family-seal': 'Both cedar halves locked cleanly into one complete family seal.',
};

function shakeDials(id: string): void {
  const el = byId(id);
  el.classList.remove('shake');
  el.getBoundingClientRect();
  el.classList.add('shake');
}

function renderPuzzleClues(): void {
  const rows: readonly [string, boolean, string, string][] = [
    [
      'puzzle-clue-0',
      world.state.seen.includes('brazier'),
      'I. Four corners of the warm iron brazier',
      'I. — Visit the hearth room to count its corners',
    ],
    [
      'puzzle-clue-1',
      world.fact('read-models') === true ||
        world.state.seen.includes('upperhall') ||
        world.state.seen.includes('alley'),
      'II. Two merchant roofs linked by one alley',
      'II. — Look closely upstairs or at the roofs',
    ],
    [
      'puzzle-clue-2',
      world.state.seen.includes('boxstairs'),
      'III. Seven oak treads climbing beside the stair chest',
      'III. — Count the stair treads beside the chest',
    ],
  ];
  for (const [id, unlocked, foundText, hintText] of rows) {
    byId(id).textContent = t(unlocked ? foundText : hintText);
  }
}

function renderShrineClues(): void {
  const rows: readonly [string, boolean, string, string][] = [
    [
      'shrine-clue-0',
      world.fact('seen-empty-peg') === true,
      'I. Empty pegs along the entrance tool wall',
      'I. — Undiscovered sign on the tool wall',
    ],
    [
      'shrine-clue-1',
      world.fact('seen-scroll-birds') === true,
      'II. Ink birds crossing the alcove pine',
      'II. — Undiscovered sign on the alcove scroll',
    ],
    [
      'shrine-clue-2',
      world.fact('seen-maple-leaf') === true,
      'III. Red maple leaves adrift in the brimming garden basin',
      'III. — Undiscovered sign in the garden basin',
    ],
  ];
  for (const [id, unlocked, foundText, hintText] of rows) {
    byId(id).textContent = t(unlocked ? foundText : hintText);
  }
}

function setCluesOpen(toggleId: string, listId: string, open: boolean): void {
  const btn = buttonById(toggleId);
  const list = byId(listId);
  list.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  btn.textContent = t(open ? 'Hide clues' : 'Recall clues');
}

function renderPuzzleDials(): void {
  for (let i = 0; i < 3; i++) {
    byId(`dial-${String(i)}`).textContent = String(puzzleDigits[i] ?? 0);
  }
}

function renderShrineDials(): void {
  for (let i = 0; i < 3; i++) {
    byId(`shrine-dial-${String(i)}`).textContent = String(shrineDigits[i] ?? 0);
  }
}

function renderTeaCeremony(): void {
  const hasSpring = world.state.items.includes('spring-water');
  byId('tea-water-note').textContent = t(
    hasSpring
      ? 'Cold spring water from the stone well stands beside the kettle.'
      : 'Warm water simmers softly in the iron kettle.',
  );
  const liquid = byId('tea-liquid');
  liquid.classList.toggle('water', teaStep === 1);
  liquid.classList.toggle('matcha', teaStep >= 2);
  const foam = byId('tea-foam');
  foam.style.opacity = teaStep < 2 ? '0' : String(teaStep === 2 ? teaWhisks * 0.17 : 0.94);
  foam.style.transform =
    teaStep < 2 ? 'scale(0.72)' : `scale(${String(teaStep === 2 ? 0.72 + teaWhisks * 0.056 : 1)})`;
  byId('tea-steam').classList.toggle('on', teaStep >= 1);
  const btn = buttonById('tea-act');
  if (teaStep === 0) btn.textContent = t('LADLE WATER');
  else if (teaStep === 1) btn.textContent = t('SCOOP MATCHA');
  else if (teaStep === 2) btn.textContent = t('WHISK BOWL');
  else btn.textContent = t('SERVE MATCHA');
}

function openPuzzle(): void {
  if (!game.exploring || world.fact('box-solved') === true) return;
  puzzleDigits[0] = 0;
  puzzleDigits[1] = 0;
  puzzleDigits[2] = 0;
  renderPuzzleDials();
  renderPuzzleClues();
  setCluesOpen('puzzle-clues-toggle', 'puzzle-clues-list', false);
  byId('mapbook').hidden = true;
  byId('letterbook').hidden = true;
  byId('optsbook').hidden = true;
  byId('shrinelock').hidden = true;
  byId('teaceremony').hidden = true;
  byId('puzzlebox').hidden = false;
}

function openShrineLock(): void {
  if (!game.exploring || world.fact('shrine-unlocked') === true) return;
  shrineDigits[0] = 0;
  shrineDigits[1] = 0;
  shrineDigits[2] = 0;
  renderShrineDials();
  renderShrineClues();
  setCluesOpen('shrine-clues-toggle', 'shrine-clues-list', false);
  byId('mapbook').hidden = true;
  byId('letterbook').hidden = true;
  byId('optsbook').hidden = true;
  byId('puzzlebox').hidden = true;
  byId('teaceremony').hidden = true;
  byId('shrinelock').hidden = false;
}

function openTeaCeremony(): void {
  if (!game.exploring || world.fact('tea-prepared') === true) return;
  teaStep = 0;
  teaWhisks = 0;
  renderTeaCeremony();
  byId('mapbook').hidden = true;
  byId('letterbook').hidden = true;
  byId('optsbook').hidden = true;
  byId('puzzlebox').hidden = true;
  byId('shrinelock').hidden = true;
  byId('teaceremony').hidden = false;
}

function stepSound(from: string, to: string, turn: boolean, seconds: number): boolean {
  const ground = groundOf(to) ?? groundOf(from) ?? 'boards';
  const stairs = planOf(from) !== planOf(to);
  const count = turn ? 1 : Math.max(1, Math.floor(seconds / 0.42));
  for (let i = 0; i < count; i++) {
    const at = turn ? 0.08 : 0.1 + i * 0.36;
    if (ground === 'mats') {
      beep(68 + (i % 2) * 6, 0.08, 'sine', turn ? 0.022 : 0.032, -16, at);
    } else if (ground === 'earth') {
      beep(155 - (i % 2) * 12, 0.06, 'triangle', turn ? 0.026 : 0.036, -65, at);
    } else if (ground === 'garden') {
      beep(270 + (i % 2) * 35, 0.05, 'triangle', turn ? 0.018 : 0.025, -110, at);
      beep(140, 0.06, 'sine', 0.02, -45, at + 0.015);
    } else {
      beep(
        115 + (i % 2) * 14 + (stairs ? i * 18 : 0),
        0.08,
        'triangle',
        turn ? 0.028 : 0.04,
        -35,
        at,
      );
      beep(195, 0.04, 'sine', 0.015, -45, at + 0.01);
    }
  }
  return true;
}

function detailSound(kind: Detail['sound']): void {
  const shift = 1 + ((tapCycle++ % 5) - 2) * 0.02;
  if (kind === 'wood') {
    beep(170 * shift, 0.06, 'triangle', 0.04, -30);
    beep(240 * shift, 0.04, 'triangle', 0.025, -40, 0.04);
  } else if (kind === 'stone') {
    beep(420 * shift, 0.05, 'sine', 0.035, -80);
  } else if (kind === 'metal') {
    beep(880 * shift, 0.35, 'sine', 0.035, -15);
    beep(1320 * shift, 0.25, 'sine', 0.02, -20, 0.03);
  } else if (kind === 'ceramic') {
    beep(1120 * shift, 0.14, 'sine', 0.032, -45);
    beep(1680 * shift, 0.09, 'sine', 0.018, -60, 0.025);
  } else if (kind === 'water') {
    beep(640 * shift, 0.09, 'sine', 0.03, 180);
    beep(880 * shift, 0.12, 'sine', 0.022, -160, 0.055);
  } else {
    beep(310 * shift, 0.06, 'triangle', 0.02, -60);
  }
}

function currentDusk(): number {
  const progress = Math.min(1, Math.max(0, (Number(world.fact('found')) || 0) / TOTAL));
  const sealBonus = world.fact('seal-complete') === true ? 0.2 : 0;
  const lampAnswer = isHouseOneMode()
    ? world.fact('brazier-lamp-answered') === true
      ? 0.06
      : 0
    : world.fact('flowerwin-lamp-answered') === true
      ? 0.08
      : 0;
  const placeBonus = DUSK_OUTDOOR.has(roomOf(world.state.at)) ? 0.12 : 0;
  return Math.min(0.92, Math.max(0, progress * 0.72 + sealBonus + lampAnswer + placeBonus));
}

const best = bestScore('tatamystery.best');
const bestHouse1 = bestScore('tatamystery.best.house1');
const game = need(
  explore({
    slug: 'tatamystery',
    world: WORLD,
    stops: STOPS,
    stage: byId('stage'),
    landscape: true,
    canvas: canvasById('game'),
    marks: canvasById('marks'),
    say: byId('say'),
    bag: byId('bag'),
    t,
    // the ways on are always lit: the houses are a walk, not a maze
    hints: 'always',
    walk: { detail: 1080, smooth: true },
    layers: {
      wind: 'wind',
      leaves: 'leaves',
      birds: 'birds',
      crickets: 'crickets',
      water: { kind: 'water', pan: 0.3 },
      drips: 'drips',
      room: { kind: 'hum', tone: 0.8 },
    },
    moods: HOUSE_MOODS,
    sounds: {
      noticed: () => {
        haptic(12);
        beep(660, 0.5, 'sine', 0.06);
        beep(990, 0.9, 'sine', 0.04, 0, 0.12);
      },
      // wood running in a wooden groove, and the soft stop at the end
      slide: () => {
        haptic(10);
        for (let rub = 0; rub < 6; rub++)
          beep(120 + rub * 6, 0.09, 'triangle', 0.03, -10, rub * 0.09);
        beep(80, 0.1, 'triangle', 0.05, -30, 0.6);
      },
      // drawn back shut again along the same wooden groove
      shut: () => {
        haptic(10);
        for (let rub = 0; rub < 6; rub++)
          beep(150 - rub * 6, 0.09, 'triangle', 0.03, -10, rub * 0.09);
        beep(95, 0.1, 'triangle', 0.05, -30, 0.6);
      },
      // cast-iron lid lifted or set quietly back down
      lid: () => {
        haptic(10);
        beep(520, 0.14, 'sine', 0.035, -35);
        beep(780, 0.1, 'sine', 0.02, -40, 0.02);
      },
      // paper slip or scroll margin rustled open
      cloth: () => {
        detailSound('cloth');
      },
      wood: () => {
        detailSound('wood');
      },
      water: () => {
        haptic(10);
        beep(420, 0.08, 'sine', 0.03, 180);
        beep(620, 0.12, 'sine', 0.025, -140, 0.06);
        beep(520, 0.1, 'sine', 0.02, -90, 0.14);
      },
      puzzlebox: () => {
        detailSound('wood');
        openPuzzle();
      },
      shrinelock: () => {
        detailSound('wood');
        openShrineLock();
      },
      teaceremony: () => {
        haptic(10);
        beep(440, 0.14, 'sine', 0.035, -30);
        openTeaCeremony();
      },
      unlock: () => {
        haptic(18);
        beep(330, 0.08, 'triangle', 0.04, 40);
        beep(520, 0.14, 'sine', 0.045, 0, 0.06);
        beep(660, 0.28, 'sine', 0.03, 0, 0.14);
      },
      lantern: () => {
        haptic(10);
        beep(880, 0.04, 'triangle', 0.025, 160);
        beep(240, 0.35, 'sine', 0.035, 20, 0.04);
      },
      chime: () => {
        haptic(18);
        beep(392, 0.7, 'sine', 0.045);
        beep(587.3, 0.9, 'sine', 0.035, 0, 0.12);
        beep(784, 1.1, 'sine', 0.025, 0, 0.24);
      },
    },
    frame: () => {
      const dusk = currentDusk();
      return { dusk, bloom: 0.55 + dusk * 0.25, dust: 0.5 };
    },
    onMarks: drawLife,
    onTouch: handleRoomTouch,
    canTouch: canTouchRoom,
    onStep: ({ from, to, turn, seconds }) => stepSound(from, to, turn, seconds),
    onInspectItem: (itemId) => {
      const desc = ITEM_DESCRIPTIONS[itemId];
      if (desc !== undefined) game.say(desc);
    },
    onEvents: (events) => {
      if (events.some((event) => event.type === 'noted')) unreadNotes = true;
      let dirty = false;
      syncSeen();
      showFound();
      if (
        !isHouseOneMode() &&
        events.some(
          (event) =>
            event.type === 'fact' && event.name === 'seal-complete' && event.value === true,
        ) &&
        world.fact('story-shown') !== true
      ) {
        world.set('story-shown', true);
        dirty = true;
        storySoon = 2.6;
      }
      if (isHouseOneMode()) {
        if (
          events.some(
            (event) => event.type === 'fact' && event.name === 'gate-open' && event.value === true,
          ) &&
          world.fact('house1-gate-shown') !== true
        ) {
          world.set('house1-gate-shown', true);
          dirty = true;
          house1Reason = 'gate';
          house1Soon = 2.0;
        } else if (foundHouse1() >= HOUSE_ONE_TOTAL && world.fact('house1-seen-shown') !== true) {
          world.set('house1-seen-shown', true);
          dirty = true;
          house1Reason = 'house1';
          house1Soon = 2.0;
        }
      }
      if (world.fact('alcove-shrine') === true) {
        if (
          !isHouseOneMode() &&
          world.fact('lit-flowerwin') === true &&
          world.fact('flowerwin-lamp-answered') !== true
        ) {
          world.set('flowerwin-lamp-answered', true);
          dirty = true;
          haptic(14);
          beep(392, 0.85, 'sine', 0.04);
          beep(587.3, 1.0, 'sine', 0.032, 0, 0.14);
          game.say(
            'The window lamp catches the evening mist. Beneath the quiet eaves, both houses seem to exhale together.',
          );
        } else if (
          isHouseOneMode() &&
          world.fact('lit-brazier') === true &&
          world.fact('brazier-lamp-answered') !== true
        ) {
          world.set('brazier-lamp-answered', true);
          dirty = true;
          haptic(12);
          beep(392, 0.75, 'sine', 0.036);
          beep(587.3, 0.9, 'sine', 0.028, 0, 0.14);
          game.say(
            'The brazier lamp warms the alcove ivory slip. Evening settles gently over the lattice house.',
          );
        }
      }
      if (dirty) game.save();
      if (!isHouseOneMode() && events.some((event) => event.type === 'ended')) finishSoon = 2.4;
    },
    onSaveFound: () => {
      syncSeen();
      showTitle();
    },
  }),
  'a canvas to draw the house on',
);
const { world, walk } = game;

/** A test can begin elsewhere, with #at=<stop> in the address. */
const asked = navigator.webdriver ? /at=(\w+)/u.exec(location.hash)?.[1] : undefined;

/** Seconds until the visit's last panel comes up, once everything is noticed (0 = not yet). */
let finishSoon = 0;
/** Seconds until the House 1 chapter-complete panel opens (0 = not yet). */
let house1Soon = 0;
let house1Reason: 'gate' | 'house1' = 'gate';
/** Seconds until the family-seal finale panel opens (0 = not yet). */
let storySoon = 0;

const found = (): number => Number(world.fact('found')) || 0;
const foundHouse1 = (): number => {
  let count = 0;
  for (const stop of STOPS) {
    if (!isHouseOne(stop.id)) continue;
    for (const find of FINDS.get(stop.id) ?? []) {
      if (world.fact(`found-${find.id}`) === true) count++;
    }
  }
  return count;
};
const activeFound = (): number => (isHouseOneMode() ? foundHouse1() : found());
const activeTotal = (): number => (isHouseOneMode() ? HOUSE_ONE_TOTAL : TOTAL);

function syncScope(): void {
  const one = isHouseOneMode();
  world.set('scope-house1', one);
  const fullBtn = buttonById('scope-full');
  const oneBtn = buttonById('scope-one');
  fullBtn.classList.toggle('active', !one);
  oneBtn.classList.toggle('active', one);
  fullBtn.setAttribute('aria-pressed', String(!one));
  oneBtn.setAttribute('aria-pressed', String(one));
  byId('title-tagline').textContent = t(
    one
      ? 'An Edo-era lattice house stands quiet at dusk in Naramachi. Uncover its hidden keys, stair chest, and garden gate.'
      : 'Two Edo-era merchant houses stand quiet at dusk in Naramachi. Reunite a split family seal hidden across both roofs.',
  );
  byId('of').textContent = String(activeTotal());
}

function roomDist(ring: boolean, at: { u: number; v: number }, u: number, v: number): number {
  const wrapped = ring ? at.u - Math.floor(at.u) : at.u;
  const da = Math.abs(u - wrapped);
  const du = ring ? Math.min(da, 1 - da) : da;
  return Math.hypot(du, (v - at.v) / (ring ? 2.8 : 1.77));
}

function canTouchRoom(at: { u: number; v: number }): boolean {
  const stop = STOPS.find((one) => one.id === walk.here);
  const ring = stop?.ring === true;
  for (const find of FINDS.get(walk.here) ?? []) {
    if (world.fact(`found-${find.id}`) !== true) continue;
    if (roomDist(ring, at, find.u, find.v) <= (ring ? 0.04 : 0.09)) return true;
  }
  for (const one of ALIVE.get(walk.here) ?? []) {
    if (
      (one.kind === 'steam' || one.kind === 'ripple') &&
      roomDist(ring, at, one.u, one.v) <= Math.max(0.05, one.r)
    ) {
      return true;
    }
  }
  const wrapped = ring ? at.u - Math.floor(at.u) : at.u;
  const walkAway = (u: number, v: number): number => {
    const da = Math.abs(u - wrapped);
    const du = ring ? Math.min(da, 1 - da) * 2.5 : da;
    return Math.hypot(du, v - at.v);
  };
  if ((stop?.lamps ?? []).some((lamp) => walkAway(lamp.u, lamp.v) < 0.09)) return true;
  if ((stop?.sways ?? []).some((sway) => walkAway(sway.u, sway.v) < sway.r)) return true;
  const details = DETAILS.get(walk.here);
  if (details !== undefined) {
    for (const detail of details) {
      if (detail.when !== undefined && !world.holds(detail.when)) continue;
      if (roomDist(ring, at, detail.u, detail.v) <= detail.reach) return true;
    }
  }
  return false;
}

function handleRoomTouch(at: { u: number; v: number }): boolean {
  const stop = STOPS.find((one) => one.id === walk.here);
  const ring = stop?.ring === true;
  const dist = (u: number, v: number): number => roomDist(ring, at, u, v);

  for (const find of FINDS.get(walk.here) ?? []) {
    if (world.fact(`found-${find.id}`) !== true) continue;
    if (dist(find.u, find.v) <= (ring ? 0.04 : 0.09)) {
      inspectRings.push({ u: at.u, v: at.v, age: 0, kind: 'clue' });
      haptic(6);
      beep(660, 0.25, 'sine', 0.03);
      game.say(NOTICED[find.id] ?? '');
      return true;
    }
  }
  for (const one of ALIVE.get(walk.here) ?? []) {
    if (one.kind === 'steam' && dist(one.u, one.v) <= Math.max(0.05, one.r)) {
      inspectRings.push({ u: at.u, v: at.v, age: 0, kind: 'clue' });
      puffs.push({ u: one.u, v: one.v, age: 0 });
      haptic(6);
      beep(220, 0.35, 'triangle', 0.025, -40);
      game.say('Warm steam rises into the cool air.');
      return true;
    }
    if (one.kind === 'ripple' && dist(one.u, one.v) <= Math.max(0.05, one.r)) {
      inspectRings.push({ u: at.u, v: at.v, age: 0, kind: 'clue' });
      splashes.push({ u: one.u, v: one.v, age: 0 });
      haptic(6);
      beep(780, 0.2, 'sine', 0.035, -180);
      beep(920, 0.25, 'sine', 0.02, -120, 0.07);
      game.say('Cold water trembles in the stone.');
      return true;
    }
  }
  const details = DETAILS.get(walk.here);
  if (details !== undefined) {
    for (const detail of details) {
      if (detail.when !== undefined && !world.holds(detail.when)) continue;
      if (dist(detail.u, detail.v) <= detail.reach) {
        inspectRings.push({ u: at.u, v: at.v, age: 0, kind: 'flavor' });
        haptic(6);
        detailSound(detail.sound);
        game.say(detail.say);
        return true;
      }
    }
  }
  return false;
}

let unreadNotes = false;
let journalTab: 'letters' | 'notes' = 'letters';

function renderObservations(): void {
  const houses: { title: string; rows: { stopId: string; text: string }[] }[] = [
    { title: t('House 1'), rows: [] },
    { title: t('House 2'), rows: [] },
  ];
  for (const stop of STOPS) {
    const isTwo = planOf(stop.id)?.startsWith('two') === true;
    if (isHouseOneMode() && isTwo) continue;
    const target = isTwo ? houses[1] : houses[0];
    if (!target) continue;
    for (const find of FINDS.get(stop.id) ?? []) {
      if (world.fact(`found-${find.id}`) !== true) continue;
      const roomTitle = t(ROOMS[stop.id] ?? stop.id);
      const desc = t(NOTICED[find.id] ?? find.id);
      target.rows.push({ stopId: stop.id, text: `${roomTitle} — ${desc}` });
    }
  }
  const list = byId('observations-list');
  const sections: HTMLElement[] = [];
  for (const house of houses) {
    if (house.rows.length === 0) continue;
    const heading = document.createElement('h2');
    heading.textContent = house.title;
    sections.push(heading);
    const ul = document.createElement('ul');
    for (const row of house.rows) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'obs-row';
      const label = document.createElement('span');
      label.textContent = row.text;
      const arrow = document.createElement('span');
      arrow.className = 'obs-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '›';
      btn.replaceChildren(label, arrow);
      btn.addEventListener('click', () => {
        if (row.stopId === world.state.at || game.travel(row.stopId)) {
          byId('letterbook').hidden = true;
          showFound();
        }
      });
      li.appendChild(btn);
      ul.appendChild(li);
    }
    sections.push(ul);
  }
  if (sections.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'dim';
    empty.textContent = t('Nothing noted yet.');
    sections.push(empty);
  }
  list.replaceChildren(...sections);
}

function showJournalTab(tab: 'letters' | 'notes'): void {
  journalTab = tab;
  const lettersActive = tab === 'letters';
  byId('journal-letters').hidden = !lettersActive;
  byId('journal-observations').hidden = lettersActive;
  const tabLetters = buttonById('tab-letters');
  const tabNotes = buttonById('tab-notes');
  tabLetters.classList.toggle('active', lettersActive);
  tabNotes.classList.toggle('active', !lettersActive);
  tabLetters.setAttribute('aria-pressed', String(lettersActive));
  tabNotes.setAttribute('aria-pressed', String(!lettersActive));
}

function isHouseTwoNote(note: string): boolean {
  return (
    note.includes('(House 2)') ||
    note.startsWith('Altar sanctuary') ||
    note.startsWith('Household shrine') ||
    note.startsWith('Garden water basin') ||
    note.startsWith('Tea room hearth') ||
    note.startsWith('Kitchen tansu') ||
    note.startsWith('Note by the altar')
  );
}

function isHouseNote(note: string): boolean {
  return (
    note.startsWith('Brazier room chest') ||
    note.startsWith('Kitchen tansu') ||
    note.startsWith('Storehouse loft trunk')
  );
}

function renderJournalNotes(): void {
  const unique = [...new Set(world.state.notes)].filter(
    (note) => !isHouseOneMode() || !isHouseTwoNote(note),
  );
  const clues: string[] = [];
  const houseNotes: string[] = [];
  for (const note of unique) {
    if (isHouseNote(note)) houseNotes.push(note);
    else clues.push(note);
  }
  const toItems = (list: readonly string[]): HTMLLIElement[] =>
    list.map((note) => {
      const li = document.createElement('li');
      li.textContent = t(note);
      return li;
    });
  byId('notebook').replaceChildren(...toItems(clues));
  byId('house-notes').replaceChildren(...toItems(houseNotes));
  byId('clues-heading').hidden = clues.length === 0;
  byId('notes-heading').hidden = houseNotes.length === 0;
  byId('notebook-empty').hidden = unique.length > 0;
}

function showFound(): void {
  byId('found').textContent = String(activeFound());
  byId('of').textContent = String(activeTotal());
  byId('room-name').textContent = t(ROOMS[world.state.at] ?? '');
  byId('letters').classList.toggle('unread', unreadNotes);
  renderJournalNotes();
  renderObservations();
}

function applyPrefs(): void {
  game.music.volume(prefs.music ? 1 : 0, 0.4);
  game.ambience.volume(prefs.ambience ? 1 : 0, 0.4);
  const rows: readonly (readonly [string, boolean])[] = [
    ['opt-glints', prefs.glints],
    ['opt-music', prefs.music],
    ['opt-ambience', prefs.ambience],
  ];
  for (const [id, on] of rows) {
    const btn = buttonById(id);
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = t(on ? 'ON' : 'OFF');
  }
}

function openOptions(): void {
  if (!game.exploring) return;
  applyPrefs();
  byId('mapbook').hidden = true;
  byId('letterbook').hidden = true;
  byId('puzzlebox').hidden = true;
  byId('shrinelock').hidden = true;
  byId('teaceremony').hidden = true;
  byId('optsbook').hidden = false;
}

function showTitle(): void {
  syncScope();
  byId('resume').hidden = !game.canResume;
  buttonById('enter').textContent = t(game.canResume ? 'BEGIN AGAIN' : 'STEP INSIDE');
  showFound();
}

function syncLanternsNow(): void {
  for (const [id, spec] of Object.entries(LANTERNS)) {
    const power = world.fact(`lit-${id}`) === true ? spec.lit : spec.off;
    lampPowers.set(id, power);
    walk.lamp(id, spec.index, power);
  }
}

function begin(fresh: boolean): void {
  unlockAudio();
  byId('title').hidden = true;
  byId('done').hidden = true;
  byId('letterbook').hidden = true;
  byId('mapbook').hidden = true;
  byId('puzzlebox').hidden = true;
  byId('shrinelock').hidden = true;
  byId('teaceremony').hidden = true;
  byId('optsbook').hidden = true;
  finishSoon = 0;
  house1Soon = 0;
  storySoon = 0;
  puffs.length = 0;
  splashes.length = 0;
  inspectRings.length = 0;
  if (fresh && asked === undefined) {
    seen.clear();
    try {
      localStorage.removeItem(SEEN_KEY);
    } catch {
      // a browser that keeps nothing
    }
    unreadNotes = false;
    journalTab = 'letters';
  }
  if (fresh && asked !== undefined) world.restore({ at: asked });
  if (!fresh && isHouseOneMode() && !isHouseOne(world.state.at)) {
    world.restore({ ...world.snapshot(), at: 'street' });
  }
  game.begin(fresh && asked === undefined);
  syncScope();
  syncSeen();
  syncLanternsNow();
  applyPrefs();
  showFound();
}

function pause(): void {
  game.pause();
  byId('mapbook').hidden = true;
  byId('letterbook').hidden = true;
  byId('puzzlebox').hidden = true;
  byId('shrinelock').hidden = true;
  byId('teaceremony').hidden = true;
  byId('optsbook').hidden = true;
  byId('leave').hidden = false;
  showTitle();
  byId('title').hidden = false;
}

function finish(reason: 'seal' | 'seen' | 'gate' | 'house1' = 'seen'): void {
  if (reason === 'seen') storySoon = 0;
  const chapterOne = reason === 'gate' || reason === 'house1';
  const teaDone =
    world.fact('tea-completed') === true ||
    world.fact('noted-tea-ceremony') === true ||
    world.fact('tea-prepared') === true;
  const gateBonus = world.fact('gate-open') === true ? GATE_BONUS : 0;
  const sealBonus = !chapterOne && world.fact('seal-complete') === true ? SEAL_BONUS : 0;
  const teaBonus =
    !chapterOne && teaDone
      ? TEA_BONUS + (world.fact('tea-spring-water') === true ? SPRING_TEA_BONUS : 0)
      : 0;
  const score = activeFound() * PER_FIND + gateBonus + sealBonus + teaBonus;
  const scoreStore = chapterOne ? bestHouse1 : best;
  if (score > scoreStore.read()) scoreStore.save(score);
  byId('done-title').textContent = t(
    chapterOne
      ? 'LATTICE HOUSE COMPLETE'
      : reason === 'seal'
        ? 'THE FAMILY SEAL RESTORED'
        : 'EVERY ROOM SEEN',
  );
  byId('continue-house2').hidden = !chapterOne;
  byId('keep-exploring').hidden = !(reason === 'seal' || chapterOne);
  byId('epilogue').textContent = t(
    reason === 'gate'
      ? 'The brass key turns and the garden gate opens onto the alley. Continue across to the lantern house whenever you are ready, or stay a while longer in the lattice house.'
      : reason === 'house1'
        ? 'Every corner of the lattice house has been noticed in the winter light. Step across the alley into the second house whenever you are ready.'
        : reason === 'seal'
          ? world.fact('tea-spring-water') === true
            ? 'Both cedar halves lock together over glowing embers and winter incense. A bowl of matcha whisked with spring water rests warm in memory across the houses.'
            : teaDone
              ? 'Both cedar halves lock together over winter incense beside a freshly whisked bowl of matcha. Warm lantern light settles peacefully over Naramachi.'
              : 'Both cedar halves lock together into the family seal beneath the golden shrine. Every quiet lamp in Naramachi answers with a steady ember.'
          : world.fact('seal-complete') === true
            ? 'Both roofs of Naramachi stand quiet at dusk. With the family seal joined beside the altar, the winter houses rest warm in memory.'
            : 'Both merchant houses stand quiet in the falling dusk. Every corner has been noticed, though the cedar seal still waits by the altar.',
  );
  byId('final').textContent = String(score);
  byId('best').textContent = String(scoreStore.read());
  byId('done').hidden = false;
  if (!chapterOne) reportScore(score);
}

let panTimer = 0;
function panLayer(name: string, targetU: number, hereU: number, ring: boolean): void {
  const raw = targetU - hereU;
  const delta = ring ? ((raw + 1.5) % 1) - 0.5 : raw;
  const side = ring
    ? Math.sin(delta * Math.PI * 2) * 0.85
    : Math.max(-0.75, Math.min(0.75, delta * 2.2));
  game.ambience.pan(name, side);
}

function updateSpatialAudio(dt: number): void {
  if (!game.exploring || walk.bound !== null) return;
  panTimer -= dt;
  if (panTimer > 0) return;
  panTimer = 0.18;
  const center = walk.inPicture(0.5, 0.5);
  if (!center) return;
  const stop = STOPS.find((one) => one.id === walk.here);
  const ring = stop?.ring === true;
  const alive = ALIVE.get(walk.here) ?? [];
  const ripple = alive.find((one) => one.kind === 'ripple');
  if (ripple) {
    panLayer('water', ripple.u, center.u, ring);
    panLayer('drips', ripple.u, center.u, ring);
  } else {
    game.ambience.pan('water', 0);
    game.ambience.pan('drips', 0);
  }
  const breeze = alive.find((one) => one.kind === 'leaves' || one.kind === 'sway') ?? stop?.sun;
  if (breeze) {
    panLayer('leaves', breeze.u, center.u, ring);
    panLayer('birds', breeze.u, center.u, ring);
  } else {
    game.ambience.pan('leaves', 0);
    game.ambience.pan('birds', 0);
  }
}

function update(dt: number): void {
  game.update(dt);
  updateSpatialAudio(dt);
  for (const [id, spec] of Object.entries(LANTERNS)) {
    const target = world.fact(`lit-${id}`) === true ? spec.lit : spec.off;
    const prev = lampPowers.get(id) ?? spec.off;
    const next = prev + (target - prev) * Math.min(1, dt * 4.5);
    lampPowers.set(id, next);
    walk.lamp(id, spec.index, next);
  }
  const planTarget = byId('stage').classList.contains('quiet') ? 0.42 : 1;
  planAlpha += (planTarget - planAlpha) * Math.min(1, dt * 3);
  for (const puff of puffs) puff.age += dt;
  while (puffs[0] && puffs[0].age > 1.4) puffs.shift();
  for (const splash of splashes) splash.age += dt;
  while (splashes[0] && splashes[0].age > 1.0) splashes.shift();
  for (const ring of inspectRings) ring.age += dt;
  for (let i = inspectRings.length - 1; i >= 0; i--) {
    const ring = inspectRings[i];
    if (ring && ring.age > (ring.kind === 'flavor' ? 0.45 : 0.58)) inspectRings.splice(i, 1);
  }
  if (storySoon > 0 && finishSoon === 0) {
    storySoon -= dt;
    if (storySoon <= 0) {
      storySoon = 0;
      if (byId('done').hidden === true) finish('seal');
    }
  }
  if (house1Soon > 0 && finishSoon === 0) {
    house1Soon -= dt;
    if (house1Soon <= 0) {
      house1Soon = 0;
      if (byId('done').hidden === true) finish(house1Reason);
    }
  }
  if (finishSoon > 0) {
    finishSoon -= dt;
    if (finishSoon <= 0) {
      finishSoon = 0;
      finish('seen');
    }
  }
}

/* ---------- the marks over the view ---------- */

/** The rooms walked through so far, kept between visits: the plan fills in as the house is seen. */
const SEEN_KEY = 'tatamystery.seen';
const seen = new Set<string>(
  (() => {
    try {
      return (localStorage.getItem(SEEN_KEY) ?? '').split(',').filter(Boolean);
    } catch {
      return [];
    }
  })(),
);

const planBtn = buttonById('plan-btn');
let lastPlanBox = '';
let mapPlan: PlanId = 'one';
let lastMapRects: readonly PlanRoomRect[] = [];
let lastMapShortcuts: readonly PlanShortcutRect[] = [];
let selectedRoom: string | null = null;
let planAlpha = 1;

function syncSeen(): void {
  let added = false;
  for (const stopId of world.state.seen) {
    const r = roomOf(stopId);
    if (!seen.has(r)) {
      seen.add(r);
      added = true;
    }
  }
  if (added) {
    try {
      localStorage.setItem(SEEN_KEY, [...seen].join(','));
    } catch {
      // a browser that keeps nothing
    }
  }
}

function pendingRooms(): { glints: Set<string>; puzzles: Set<string> } {
  const glints = new Set<string>();
  const puzzles = new Set<string>();
  for (const stop of STOPS) {
    if (isHouseOneMode() && !isHouseOne(stop.id)) continue;
    const room = roomOf(stop.id);
    if (!seen.has(room)) continue;
    const puzzleFact = PUZZLE_ROOMS[stop.id];
    if (puzzleFact !== undefined && world.fact(puzzleFact) !== true) {
      puzzles.add(room);
    }
    const hasFind = (FINDS.get(stop.id) ?? []).some(
      (item) => world.fact(`found-${item.id}`) !== true,
    );
    if (hasFind) {
      glints.add(room);
      continue;
    }
    const place = WORLD.places.find((one) => one.id === stop.id);
    const hasNote = (NOTES.get(stop.id) ?? []).some((entry) => {
      const hotspot = place?.hotspots.find((one) => one.id === entry.id);
      return hotspot !== undefined && world.holds(hotspot.when);
    });
    if (hasNote) glints.add(room);
  }
  return { glints, puzzles };
}

function resolveVisitedStop(roomId: string): string | null {
  if (world.state.seen.includes(roomId)) return roomId;
  return world.state.seen.find((stopId) => roomOf(stopId) === roomId) ?? null;
}

function renderMap(): void {
  const mapTabs = byId('map-tabs');
  const mapCanvas = canvasById('map-canvas');
  const plans = discoveredPlans(seen).filter((id) => !isHouseOneMode() || id.startsWith('one'));
  const at = world.state.at;
  const current = planOf(at);
  const rawList = current !== undefined && !plans.includes(current) ? [current, ...plans] : plans;
  const list = rawList.filter((id) => !isHouseOneMode() || id.startsWith('one'));
  if (!list.includes(mapPlan)) mapPlan = list[0] ?? 'one';
  mapTabs.replaceChildren(
    ...list.map((id) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-tab${id === mapPlan ? ' active' : ''}`;
      btn.textContent = t(PLAN_LABELS[id]);
      btn.setAttribute('aria-pressed', String(id === mapPlan));
      btn.addEventListener('click', () => {
        mapPlan = id;
        selectedRoom = null;
        renderMap();
      });
      return btn;
    }),
  );
  const wide = mapCanvas.clientWidth || 560;
  const high = mapCanvas.clientHeight || 210;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  mapCanvas.width = Math.round(wide * ratio);
  mapCanvas.height = Math.round(high * ratio);
  const ctx = mapCanvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, wide, high);
  const looking = walk.inPicture(0.5, 0.5);
  const pending = pendingRooms();
  lastMapShortcuts = [];
  lastMapRects = drawPlan(
    ctx,
    [10, 10, wide - 20, high - 20],
    at,
    facing(at, looking?.u ?? 0.5),
    seen,
    {
      plan: mapPlan,
      detailed: true,
      pendingRooms: pending.glints,
      puzzleRooms: pending.puzzles,
      selected: selectedRoom,
      ...(isHouseOneMode() ? {} : { crossLabels: { gate: t('H2'), alley: t('H1') } }),
      streetLabel: t(mapPlan.startsWith('one') ? 'Street' : 'Alley'),
      onShortcuts: (shortcuts) => {
        lastMapShortcuts = shortcuts;
      },
      label: (id) =>
        t(ROOMS[id] ?? id).replace(/^The ([a-z])/u, (_m, ch: string) => ch.toUpperCase()),
    },
  );
  const mapInfo = byId('map-info');
  const mapGo = buttonById('map-go');
  if (selectedRoom === null) {
    mapInfo.textContent = t('Tap a room to walk back.');
    mapGo.hidden = true;
  } else {
    const label = t(ROOMS[selectedRoom] ?? selectedRoom).replace(
      /^The ([a-z])/u,
      (_m, ch: string) => ch.toUpperCase(),
    );
    const status = pending.puzzles.has(selectedRoom)
      ? t('A mechanism here still waits.')
      : pending.glints.has(selectedRoom)
        ? t('Something small is still waiting here.')
        : t('Everything here noticed.');
    mapInfo.textContent = `${label} · ${status}`;
    const dest = selectedRoom === roomOf(at) ? null : resolveVisitedStop(selectedRoom);
    mapGo.hidden = dest === null;
  }
}

function openMap(): void {
  if (!game.exploring) return;
  syncSeen();
  selectedRoom = null;
  mapPlan = planOf(world.state.at) ?? discoveredPlans(seen)[0] ?? 'one';
  byId('letterbook').hidden = true;
  byId('optsbook').hidden = true;
  byId('puzzlebox').hidden = true;
  byId('shrinelock').hidden = true;
  byId('teaceremony').hidden = true;
  byId('mapbook').hidden = false;
  renderMap();
}

/** Safe-area insets in CSS pixels, read from :root when available. */
let safeL = 0;
let safeB = 0;
const refreshSafe = (): void => {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;left:var(--safe-l,0px);bottom:var(--safe-b,0px);width:0;height:0;pointer-events:none;visibility:hidden';
  document.body.appendChild(probe);
  const style = getComputedStyle(probe);
  safeL = Number.parseFloat(style.left) || 0;
  safeB = Number.parseFloat(style.bottom) || 0;
  probe.remove();
};
refreshSafe();
addEventListener('resize', refreshSafe);

/** The plan of the floor, small in the bottom left corner, clear of the words in the middle. */
function showPlan(marks: CanvasRenderingContext2D, frame: MarksFrame): void {
  const { high, unit } = frame;
  const room = roomOf(walk.here);
  if (!seen.has(room)) {
    seen.add(room);
    try {
      localStorage.setItem(SEEN_KEY, [...seen].join(','));
    } catch {
      // a browser that keeps nothing: the plan fills in for this visit only
    }
  }
  const looking = walk.inPicture(0.5, 0.5);
  const tall = unit * 36;
  const insetL = Math.max(unit * 4, safeL);
  const insetB = Math.max(unit * 4, safeB);
  const box: readonly [number, number, number, number] = [
    insetL,
    high - tall - insetB,
    unit * 20,
    tall,
  ];
  const herePlan = planOf(walk.here);
  const floorLabel = t(herePlan?.endsWith('-up') === true ? '2F' : '1F');
  const floorTag = isHouseOneMode()
    ? floorLabel
    : `${herePlan?.startsWith('two') === true ? 'H2' : 'H1'} · ${floorLabel}`;
  const pending = pendingRooms();
  drawPlan(marks, box, walk.here, facing(walk.here, looking?.u ?? 0.5), seen, {
    floorTag,
    puzzleRooms: pending.puzzles,
    alpha: planAlpha,
  });
  const rectKey = `${String(Math.round(box[0]))},${String(Math.round(box[1]))},${String(Math.round(box[2]))},${String(Math.round(box[3]))}`;
  if (rectKey !== lastPlanBox) {
    lastPlanBox = rectKey;
    planBtn.style.left = `${String(box[0] - unit)}px`;
    planBtn.style.top = `${String(box[1] - unit)}px`;
    planBtn.style.width = `${String(box[2] + unit * 2)}px`;
    planBtn.style.height = `${String(box[3] + unit * 2)}px`;
  }
}

/**
 * A glint on the thing not yet noticed, steam over what is hot, rings on water being dripped
 * into and the odd leaf coming down. Drawn over the view after the engine's own marks.
 */
function drawLife(marks: CanvasRenderingContext2D, frame: MarksFrame): void {
  const { wide, high, unit, clock, clear, still, walking } = frame;
  const modalOpen =
    byId('title').hidden === false ||
    byId('letterbook').hidden === false ||
    byId('mapbook').hidden === false ||
    byId('puzzlebox').hidden === false ||
    byId('shrinelock').hidden === false ||
    byId('teaceremony').hidden === false ||
    byId('optsbook').hidden === false ||
    byId('done').hidden === false;
  planBtn.hidden = !game.exploring || modalOpen;
  const zoomBtn = buttonById('zoom-reset');
  const zoomVisible = game.exploring && !modalOpen && walk.zoom > 1.06;
  zoomBtn.hidden = !zoomVisible;
  if (zoomVisible) zoomBtn.textContent = `${walk.zoom.toFixed(1)}× · ${t('Reset')}`;
  if (!game.exploring) return;
  showPlan(marks, frame);
  if (walking) return;
  const lantern = LANTERNS[walk.here];
  if (lantern !== undefined && world.fact(`lit-${walk.here}`) === true) {
    const at = walk.onScreen(lantern.u, lantern.v);
    if (at?.seen === true) {
      const pulse = still ? 1 : 0.9 + 0.1 * Math.sin(clock * 4.2);
      const size = unit * 11 * pulse;
      const halo = marks.createRadialGradient(
        at.x * wide,
        at.y * high,
        0,
        at.x * wide,
        at.y * high,
        size,
      );
      halo.addColorStop(0, `rgba(255,214,132,${String(0.28 * clear)})`);
      halo.addColorStop(1, 'rgba(255,214,132,0)');
      marks.fillStyle = halo;
      marks.beginPath();
      marks.arc(at.x * wide, at.y * high, size, 0, Math.PI * 2);
      marks.fill();
    }
  }
  if (prefs.glints) {
    // something in the room catches the light now and then
    for (const find of FINDS.get(walk.here) ?? []) {
      if (world.fact(`found-${find.id}`) === true) continue;
      const at = walk.onScreen(find.u, find.v);
      if (at?.seen !== true) continue;
      const glint = still
        ? 0.5
        : 0.22 + 0.78 * Math.max(0, Math.sin(clock * 1.6 + find.u * 20)) ** 4;
      if (glint < 0.02) continue;
      const x = at.x * wide;
      const y = at.y * high;
      const arm = unit * 2.6 * glint;
      marks.strokeStyle = `rgba(255,255,240,${String(0.9 * glint * clear)})`;
      marks.lineWidth = unit * 0.35;
      marks.beginPath();
      marks.moveTo(x - arm, y);
      marks.lineTo(x + arm, y);
      marks.moveTo(x, y - arm);
      marks.lineTo(x, y + arm);
      marks.stroke();
    }
  }
  if (still) return;
  const duskNow = currentDusk();
  const roomAlive = ALIVE.get(walk.here) ?? [];
  if (
    duskNow > 0.25 &&
    (DUSK_OUTDOOR.has(roomOf(walk.here)) || roomAlive.some((one) => one.kind === 'leaves'))
  ) {
    const haze = Math.min(1, (duskNow - 0.25) / 0.6) * clear;
    for (let f = 0; f < 4; f++) {
      const fx = ((Math.sin(clock * (0.28 + f * 0.07) + f * 2.1) + 1) * 0.38 + 0.12) * wide;
      const fy = ((Math.cos(clock * (0.22 + f * 0.05) + f * 1.7) + 1) * 0.32 + 0.22) * high;
      const shimmer = 0.25 + 0.75 * Math.max(0, Math.sin(clock * 2.1 + f * 1.9)) ** 2;
      const rad = unit * (0.65 + 0.45 * shimmer);
      marks.fillStyle = `rgba(246,226,136,${String(0.62 * shimmer * haze)})`;
      marks.beginPath();
      marks.arc(fx, fy, rad, 0, Math.PI * 2);
      marks.fill();
    }
  }
  const smokeAt =
    world.fact('incense-lit') === true
      ? walk.here === 'altar'
        ? { u: 0.351, v: 0.575 }
        : walk.here === 'altarclose' || walk.here === 'altarclose-complete'
          ? { u: 0.5, v: 0.56 }
          : null
      : null;
  if (smokeAt !== null) {
    const at = walk.onScreen(smokeAt.u, smokeAt.v);
    if (at?.seen === true) {
      for (let wisp = 0; wisp < 5; wisp++) {
        const k = (clock * 0.18 + wisp / 5) % 1;
        const x = at.x * wide + Math.sin(k * 6 + wisp * 2.1 + clock * 0.5) * unit * (0.8 + k * 2.4);
        const y = at.y * high - k * unit * 15;
        const size = unit * (0.9 + k * 2.6);
        const mist = marks.createRadialGradient(x, y, 0, x, y, size);
        mist.addColorStop(0, `rgba(242,236,248,${String(0.2 * Math.sin(k * Math.PI) * clear)})`);
        mist.addColorStop(1, 'rgba(242,236,248,0)');
        marks.fillStyle = mist;
        marks.beginPath();
        marks.arc(x, y, size, 0, Math.PI * 2);
        marks.fill();
      }
    }
  }
  for (const [n, one] of roomAlive.entries()) {
    if (one.kind === 'steam') {
      const at = walk.onScreen(one.u, one.v);
      if (at?.seen !== true) continue;
      // a few wisps, each rising, widening and thinning out, one after another
      for (let wisp = 0; wisp < 5; wisp++) {
        const k = (clock * 0.22 + wisp / 5 + n * 0.37) % 1;
        const x = at.x * wide + Math.sin(k * 5 + wisp * 2.4 + clock * 0.6) * unit * (1 + k * 3);
        const y = at.y * high - k * unit * 16;
        const size = unit * (1.2 + k * 3.2);
        const mist = marks.createRadialGradient(x, y, 0, x, y, size);
        mist.addColorStop(0, `rgba(255,250,240,${String(0.16 * Math.sin(k * Math.PI) * clear)})`);
        mist.addColorStop(1, 'rgba(255,250,240,0)');
        marks.fillStyle = mist;
        marks.beginPath();
        marks.arc(x, y, size, 0, Math.PI * 2);
        marks.fill();
      }
    } else if (one.kind === 'ripple') {
      const at = walk.onScreen(one.u, one.v);
      if (at?.seen !== true) continue;
      // water being dripped into: rings widening and fading, flattened as water lies
      for (let ring = 0; ring < 2; ring++) {
        const k = (clock * 0.45 + ring / 2 + n * 0.3) % 1;
        marks.strokeStyle = `rgba(235,245,250,${String(0.4 * (1 - k) * clear)})`;
        marks.lineWidth = unit * 0.3;
        marks.beginPath();
        marks.ellipse(
          at.x * wide,
          at.y * high,
          unit * (0.6 + k * 3.2),
          unit * (0.25 + k * 1.2),
          0,
          0,
          Math.PI * 2,
        );
        marks.stroke();
      }
    } else if (one.kind === 'leaves') {
      // one or two leaves at a time, rocking as they fall the height of the view
      for (let leaf = 0; leaf < 2; leaf++) {
        const turn = clock * 0.085 + leaf * 0.53 + n * 0.21;
        const k = turn % 1;
        const seed = Math.floor(turn) * 7.13 + leaf * 3.7;
        const x = (((Math.sin(seed) + 1) / 2) * 0.8 + 0.1 + Math.sin(k * 9 + seed) * 0.05) * wide;
        const y = (k * 1.2 - 0.1) * high;
        const size = unit * 1.1;
        marks.save();
        marks.translate(Math.round(x), Math.round(y));
        marks.rotate(Math.sin(k * 14 + seed) * 0.9);
        marks.fillStyle = `rgba(${leaf === 0 ? '178,74,44' : '196,150,60'},${String(0.85 * clear)})`;
        marks.fillRect(-size, -size * 0.45, size * 2, size * 0.9);
        marks.restore();
      }
    }
  }
  for (const puff of puffs) {
    const at = walk.onScreen(puff.u, puff.v);
    if (at?.seen !== true) continue;
    const k = puff.age / 1.4;
    for (let wisp = 0; wisp < 3; wisp++) {
      const x = at.x * wide + (wisp - 1) * unit * 2.5 * (0.5 + k);
      const y = at.y * high - k * unit * 18;
      const size = unit * (1.8 + k * 4.5);
      const mist = marks.createRadialGradient(x, y, 0, x, y, size);
      mist.addColorStop(0, `rgba(255,250,240,${String(0.28 * (1 - k) * clear)})`);
      mist.addColorStop(1, 'rgba(255,250,240,0)');
      marks.fillStyle = mist;
      marks.beginPath();
      marks.arc(x, y, size, 0, Math.PI * 2);
      marks.fill();
    }
  }
  for (const splash of splashes) {
    const at = walk.onScreen(splash.u, splash.v);
    if (at?.seen !== true) continue;
    const k = splash.age / 1.0;
    marks.strokeStyle = `rgba(240,248,255,${String(0.65 * (1 - k) * clear)})`;
    marks.lineWidth = unit * 0.4;
    marks.beginPath();
    marks.ellipse(
      at.x * wide,
      at.y * high,
      unit * (1 + k * 6),
      unit * (0.4 + k * 2.4),
      0,
      0,
      Math.PI * 2,
    );
    marks.stroke();
  }
  for (const ring of inspectRings) {
    const at = walk.onScreen(ring.u, ring.v);
    if (at?.seen !== true) continue;
    if (ring.kind === 'flavor') {
      const k = ring.age / 0.45;
      const radius = unit * (0.9 + k * 2.8);
      marks.strokeStyle = `rgba(244,238,224,${String(0.42 * (1 - k) * clear)})`;
      marks.lineWidth = unit * (0.28 * (1 - k * 0.45));
      marks.beginPath();
      marks.arc(at.x * wide, at.y * high, radius, 0, Math.PI * 2);
      marks.stroke();
    } else {
      const k = ring.age / 0.58;
      const radius = unit * (1.2 + k * 4.8);
      marks.strokeStyle = `rgba(255,222,148,${String(0.78 * (1 - k) * clear)})`;
      marks.lineWidth = unit * (0.48 * (1 - k * 0.5));
      marks.beginPath();
      marks.arc(at.x * wide, at.y * high, radius, 0, Math.PI * 2);
      marks.stroke();
    }
  }
}

/* ---------- the page ---------- */

byId('of').textContent = String(activeTotal());
muteButton(byId('mute'));
byId('home-hint').hidden = !wantsHomeScreen();
buttonById('scope-full').addEventListener('click', () => {
  saveScope('full');
  syncScope();
  showFound();
});
buttonById('scope-one').addEventListener('click', () => {
  saveScope('house1');
  syncScope();
  showFound();
});
buttonById('enter').addEventListener('click', () => {
  begin(true);
});
buttonById('resume').addEventListener('click', () => {
  begin(false);
});
buttonById('again').addEventListener('click', () => {
  begin(true);
});
buttonById('continue-house2').addEventListener('click', () => {
  saveScope('full');
  syncScope();
  byId('done').hidden = true;
  showFound();
});
buttonById('keep-exploring').addEventListener('click', () => {
  byId('done').hidden = true;
});
buttonById('leave').addEventListener('click', leaveGame);
buttonById('pause').addEventListener('click', pause);
buttonById('letters').addEventListener('click', () => {
  unreadNotes = false;
  byId('letters').classList.remove('unread');
  showJournalTab(journalTab);
  showFound();
  byId('optsbook').hidden = true;
  byId('mapbook').hidden = true;
  byId('puzzlebox').hidden = true;
  byId('shrinelock').hidden = true;
  byId('teaceremony').hidden = true;
  byId('letterbook').hidden = false;
});
buttonById('opts-btn').addEventListener('click', openOptions);
buttonById('opt-glints').addEventListener('click', () => {
  prefs.glints = !prefs.glints;
  savePrefs();
  applyPrefs();
});
buttonById('opt-music').addEventListener('click', () => {
  prefs.music = !prefs.music;
  savePrefs();
  applyPrefs();
});
buttonById('opt-ambience').addEventListener('click', () => {
  prefs.ambience = !prefs.ambience;
  savePrefs();
  applyPrefs();
});
buttonById('opts-close').addEventListener('click', () => {
  byId('optsbook').hidden = true;
});
buttonById('zoom-reset').addEventListener('pointerdown', (event) => {
  event.stopPropagation();
});
buttonById('zoom-reset').addEventListener('click', (event) => {
  event.stopPropagation();
  walk.setZoom(1);
});
buttonById('tab-letters').addEventListener('click', () => {
  showJournalTab('letters');
});
buttonById('tab-notes').addEventListener('click', () => {
  showJournalTab('notes');
});
buttonById('fold').addEventListener('click', () => {
  byId('letterbook').hidden = true;
});
planBtn.addEventListener('pointerdown', (event) => {
  event.stopPropagation();
});
planBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  openMap();
});
canvasById('map-canvas').addEventListener('click', (event) => {
  const mapCanvas = canvasById('map-canvas');
  const rect = mapCanvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const rx = (event.clientX - rect.left) / rect.width;
  const ry = (event.clientY - rect.top) / rect.height;
  const turned = mapCanvas.clientWidth > mapCanvas.clientHeight !== rect.width > rect.height;
  const x = (turned ? ry : rx) * mapCanvas.clientWidth;
  const y = (turned ? 1 - rx : ry) * mapCanvas.clientHeight;
  const plans = discoveredPlans(seen).filter((id) => !isHouseOneMode() || id.startsWith('one'));
  const shortcut = lastMapShortcuts.find(
    (one) =>
      x >= one.x &&
      x <= one.x + one.w &&
      y >= one.y &&
      y <= one.y + one.h &&
      plans.includes(one.targetPlan),
  );
  if (shortcut) {
    mapPlan = shortcut.targetPlan;
    selectedRoom = null;
    beep(480, 0.06, 'sine', 0.03);
    renderMap();
    return;
  }
  const hit = lastMapRects.find(
    (one) =>
      x >= one.x && x <= one.x + one.w && y >= one.y && y <= one.y + one.h && seen.has(one.id),
  );
  if (!hit) return;
  selectedRoom = hit.id;
  renderMap();
});
buttonById('map-go').addEventListener('click', () => {
  if (selectedRoom === null) return;
  const stop = resolveVisitedStop(selectedRoom);
  if (stop === null) return;
  if (game.travel(stop)) {
    byId('mapbook').hidden = true;
    showFound();
  }
});
buttonById('map-close').addEventListener('click', () => {
  byId('mapbook').hidden = true;
});
for (const stepBtn of document.querySelectorAll<HTMLButtonElement>(
  '#puzzlebox .dial-step:not(.shrine-step)',
)) {
  stepBtn.addEventListener('click', () => {
    const idx = Number(stepBtn.dataset.dial ?? -1);
    const dir = Number(stepBtn.dataset.dir ?? 0);
    if (idx < 0 || idx > 2) return;
    puzzleDigits[idx] = ((puzzleDigits[idx] ?? 0) + dir + 10) % 10;
    renderPuzzleDials();
    beep(360 + (puzzleDigits[idx] ?? 0) * 28, 0.05, 'triangle', 0.03, -20);
  });
}
buttonById('puzzle-try').addEventListener('click', () => {
  if (puzzleDigits[0] === 4 && puzzleDigits[1] === 2 && puzzleDigits[2] === 7) {
    byId('puzzlebox').hidden = true;
    game.trigger('claim-box');
    syncSeen();
    showFound();
  } else {
    detailSound('wood');
    shakeDials('puzzle-dials');
    game.say('The brass wheels catch. Count the house clues again.');
  }
});
buttonById('puzzle-clues-toggle').addEventListener('click', () => {
  setCluesOpen(
    'puzzle-clues-toggle',
    'puzzle-clues-list',
    byId('puzzle-clues-list').hidden === true,
  );
});
buttonById('puzzle-close').addEventListener('click', () => {
  byId('puzzlebox').hidden = true;
});
for (const stepBtn of document.querySelectorAll<HTMLButtonElement>('#shrinelock .shrine-step')) {
  stepBtn.addEventListener('click', () => {
    const idx = Number(stepBtn.dataset.dial ?? -1);
    const dir = Number(stepBtn.dataset.dir ?? 0);
    if (idx < 0 || idx > 2) return;
    shrineDigits[idx] = ((shrineDigits[idx] ?? 0) + dir + 10) % 10;
    renderShrineDials();
    beep(400 + (shrineDigits[idx] ?? 0) * 26, 0.05, 'triangle', 0.03, -15);
  });
}
buttonById('shrine-try').addEventListener('click', () => {
  if (shrineDigits[0] === 1 && shrineDigits[1] === 3 && shrineDigits[2] === 1) {
    byId('shrinelock').hidden = true;
    game.trigger('claim-shrine');
    syncSeen();
    showFound();
  } else {
    detailSound('wood');
    shakeDials('shrine-dials');
    game.say('The tiny cedar latch holds fast. Count the signs across both houses again.');
  }
});
buttonById('shrine-clues-toggle').addEventListener('click', () => {
  setCluesOpen(
    'shrine-clues-toggle',
    'shrine-clues-list',
    byId('shrine-clues-list').hidden === true,
  );
});
buttonById('shrine-close').addEventListener('click', () => {
  byId('shrinelock').hidden = true;
});
buttonById('tea-act').addEventListener('click', () => {
  if (teaStep === 0) {
    teaStep = 1;
    haptic(10);
    beep(420, 0.09, 'sine', 0.035, 160);
    beep(580, 0.13, 'sine', 0.025, -130, 0.07);
    game.say('Clear spring water settles warm into the raku bowl.');
    renderTeaCeremony();
  } else if (teaStep === 1) {
    teaStep = 2;
    teaWhisks = 0;
    haptic(10);
    beep(240, 0.06, 'triangle', 0.035, -35);
    beep(310, 0.05, 'triangle', 0.025, -45, 0.06);
    game.say('Two scoops of stone-milled matcha dust the water emerald.');
    renderTeaCeremony();
  } else if (teaStep === 2) {
    teaWhisks += 1;
    haptic(8);
    const tones = [392, 440, 523.25, 587.33, 659.25] as const;
    beep(tones[Math.min(4, teaWhisks - 1)] ?? 659.25, 0.11, 'sine', 0.035, -20);
    if (teaWhisks >= 5) {
      teaStep = 3;
      game.say('Silky jade crema foams across the whisk.');
    }
    renderTeaCeremony();
  } else {
    byId('teaceremony').hidden = true;
    haptic(18);
    beep(392, 0.45, 'sine', 0.04);
    beep(587.33, 0.65, 'sine', 0.03, 0, 0.1);
    game.trigger('claim-tea');
    syncSeen();
    showFound();
  }
});
buttonById('tea-close').addEventListener('click', () => {
  byId('teaceremony').hidden = true;
});
for (const id of [
  'letterbook',
  'mapbook',
  'puzzlebox',
  'shrinelock',
  'teaceremony',
  'optsbook',
] as const) {
  const overlay = byId(id);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) overlay.hidden = true;
  });
}
byId('hud').addEventListener('pointerdown', () => {
  game.immersion.stir();
});
addEventListener('keydown', (event) => {
  const onButton = event.target instanceof HTMLButtonElement;
  if (byId('optsbook').hidden === false) {
    if (event.key === 'Escape' || event.key === 'o' || event.key === 'O') {
      byId('optsbook').hidden = true;
    }
    return;
  }
  if (byId('teaceremony').hidden === false) {
    if (event.key === 'Escape') byId('teaceremony').hidden = true;
    else if (!onButton && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      buttonById('tea-act').click();
    }
    return;
  }
  if (byId('shrinelock').hidden === false) {
    if (event.key === 'Escape') byId('shrinelock').hidden = true;
    else if (!onButton && event.key === 'Enter') {
      event.preventDefault();
      buttonById('shrine-try').click();
    }
    return;
  }
  if (byId('puzzlebox').hidden === false) {
    if (event.key === 'Escape') byId('puzzlebox').hidden = true;
    else if (!onButton && event.key === 'Enter') {
      event.preventDefault();
      buttonById('puzzle-try').click();
    }
    return;
  }
  if (byId('mapbook').hidden === false) {
    if (event.key === 'Escape' || event.key === 'm' || event.key === 'M') {
      byId('mapbook').hidden = true;
    }
    return;
  }
  if (byId('letterbook').hidden === false) {
    if (event.key === 'Escape' || event.key === 'j' || event.key === 'J') {
      byId('letterbook').hidden = true;
    }
    return;
  }
  if (byId('done').hidden === false) {
    if (event.key === 'Escape' && byId('keep-exploring').hidden === false) {
      byId('done').hidden = true;
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      if (byId('keep-exploring').hidden === false) byId('done').hidden = true;
      else begin(true);
    }
    return;
  }
  if (game.exploring) {
    if (event.key === 'm' || event.key === 'M') {
      openMap();
      return;
    }
    if (event.key === 'j' || event.key === 'J') {
      buttonById('letters').click();
      return;
    }
    if (event.key === 'o' || event.key === 'O') {
      openOptions();
      return;
    }
    if (event.key === 'Escape') pause();
    return;
  }
  if (event.key !== 'Enter' && event.key !== ' ') return;
  if (byId('title').hidden === false) begin(!game.canResume);
});
// put down, or another app in front: the visit waits where it was
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.exploring) pause();
});
applyPrefs();
showTitle();
startLoop(update, game.draw, { pauseWhenHidden: true });
