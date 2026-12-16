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
import { ALIVE, FINDS, STOPS, TOTAL, WORLD } from './world';
import { drawPlan, facing, roomOf } from './plan';

/** Points for each thing noticed, and for doing it all without dawdling. */
const PER_FIND = 20000;
const QUICK = 100000;
const QUICK_LOSS_PER_SECOND = 250;

/** The houses' music: one mood indoors, one for the courtyards and gardens. Winter, both. */
const HOUSE_MOODS: Readonly<Record<string, Mood>> = {
  house: { ...MOODS.shrine, bellEvery: 0, flute: 0.45, seed: 41 },
  garden: { ...MOODS.garden, scale: 'hirajoshi', phrase: 20, shade: 0.45, seed: 19 },
};

const best = bestScore('tatamystery.best');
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
    notebook: byId('notebook'),
    // nothing is carried in these houses, only noticed
    bag: document.createElement('div'),
    t,
    // the ways on are always lit: the houses are a walk, not a maze
    hints: 'always',
    layers: {
      wind: 'wind',
      leaves: 'leaves',
      birds: 'birds',
      water: { kind: 'water', pan: 0.3 },
      drips: 'drips',
      room: { kind: 'hum', tone: 0.8 },
    },
    moods: HOUSE_MOODS,
    sounds: {
      noticed: () => {
        beep(660, 0.5, 'sine', 0.06);
        beep(990, 0.9, 'sine', 0.04, 0, 0.12);
      },
      // wood running in a wooden groove, and the soft stop at the end
      slide: () => {
        for (let rub = 0; rub < 6; rub++)
          beep(120 + rub * 6, 0.09, 'triangle', 0.03, -10, rub * 0.09);
        beep(80, 0.1, 'triangle', 0.05, -30, 0.6);
      },
    },
    onMarks: drawLife,
    onEvents: (events) => {
      showFound();
      if (events.some((event) => event.type === 'ended')) finishSoon = 2.4;
    },
    onSaveFound: showTitle,
  }),
  'a canvas to draw the house on',
);
const { world, walk } = game;

/** A test can begin elsewhere, with #at=<stop> in the address. */
const asked = navigator.webdriver ? /at=(\w+)/u.exec(location.hash)?.[1] : undefined;

/** Seconds until the visit's last panel comes up, once everything is noticed (0 = not yet). */
let finishSoon = 0;
/** Seconds this visit has taken: kept in the world, so a visit carried on keeps its time. */
let spent = 0;

const found = (): number => Number(world.fact('found')) || 0;

function showFound(): void {
  byId('found').textContent = String(found());
  // the letters button is there once there is a letter to read
  byId('letters').hidden = world.state.notes.length === 0;
}

function showTitle(): void {
  byId('resume').hidden = !game.canResume;
  buttonById('enter').textContent = t(game.canResume ? 'BEGIN AGAIN' : 'STEP INSIDE');
  showFound();
}

function begin(fresh: boolean): void {
  unlockAudio();
  byId('title').hidden = true;
  byId('done').hidden = true;
  byId('letterbook').hidden = true;
  finishSoon = 0;
  if (fresh && asked !== undefined) world.restore({ at: asked });
  game.begin(fresh && asked === undefined);
  spent = Number(world.fact('spent')) || 0;
  showFound();
}

function pause(): void {
  game.pause();
  byId('leave').hidden = false;
  showTitle();
  byId('title').hidden = false;
}

function finish(): void {
  const score = Math.round(found() * PER_FIND + Math.max(0, QUICK - spent * QUICK_LOSS_PER_SECOND));
  if (score > best.read()) best.save(score);
  byId('final').textContent = String(score);
  byId('best').textContent = String(best.read());
  byId('done').hidden = false;
  reportScore(score);
}

function update(dt: number): void {
  game.update(dt);
  if (game.exploring) {
    spent += dt;
    world.set('spent', Math.round(spent));
  }
  if (finishSoon > 0) {
    finishSoon -= dt;
    if (finishSoon <= 0) {
      finishSoon = 0;
      finish();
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
  drawPlan(
    marks,
    [unit * 4, high - tall - unit * 4, unit * 20, tall],
    walk.here,
    facing(walk.here, looking?.u ?? 0.5),
    seen,
  );
}

/**
 * A glint on the thing not yet noticed, steam over what is hot, rings on water being dripped
 * into and the odd leaf coming down. Drawn over the view after the engine's own marks.
 */
function drawLife(marks: CanvasRenderingContext2D, frame: MarksFrame): void {
  const { wide, high, unit, clock, clear, still, walking } = frame;
  if (!game.exploring) return;
  showPlan(marks, frame);
  if (walking) return;
  // something in the room catches the light now and then
  for (const find of FINDS.get(walk.here) ?? []) {
    if (world.fact(`found-${find.id}`) === true) continue;
    const at = walk.onScreen(find.u, find.v);
    if (at?.seen !== true) continue;
    const glint = still ? 0.4 : Math.max(0, Math.sin(clock * 1.3 + find.u * 20)) ** 12;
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
  if (still) return;
  for (const [n, one] of (ALIVE.get(walk.here) ?? []).entries()) {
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
}

/* ---------- the page ---------- */

byId('of').textContent = String(TOTAL);
muteButton(byId('mute'));
byId('home-hint').hidden = !wantsHomeScreen();
buttonById('enter').addEventListener('click', () => {
  begin(true);
});
buttonById('resume').addEventListener('click', () => {
  begin(false);
});
buttonById('again').addEventListener('click', () => {
  begin(true);
});
buttonById('leave').addEventListener('click', leaveGame);
buttonById('pause').addEventListener('click', pause);
buttonById('letters').addEventListener('click', () => {
  byId('letterbook').hidden = false;
});
buttonById('fold').addEventListener('click', () => {
  byId('letterbook').hidden = true;
});
byId('hud').addEventListener('pointerdown', () => {
  game.immersion.stir();
});
addEventListener('keydown', (event) => {
  if (game.exploring) {
    if (event.key === 'Escape') pause();
    return;
  }
  if (event.key !== 'Enter' && event.key !== ' ') return;
  if (byId('done').hidden === false) begin(true);
  else if (byId('title').hidden === false) begin(!game.canResume);
});
// put down, or another app in front: the visit waits where it was
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.exploring) pause();
});
showTitle();
startLoop(update, game.draw, { pauseWhenHidden: true });
