// Zenigma: Kyoto gardens at dusk, a bell that has not spoken in a long time, and three stone
// lanterns. You stand where the photographs were taken, drag to look round, tap to walk and
// to touch things, and work out what the bell is waiting for.
//
// Nearly all of it is the engine: the world's rules (engine/world.ts), the view
// (engine/walk.ts), and what joins them to fingers, sound and the save (engine/explore.ts).
// What is here is the page around it: the title, the notebook, the pause and the ending.
// The world itself is in world.ts.
import { bestScore, leaveGame, reportScore } from '../engine/arcade';
import { beep, muteButton, unlockAudio } from '../engine/audio';
import { buttonById, byId, canvasById, need } from '../engine/dom';
import { explore } from '../engine/explore';
import { wantsHomeScreen } from '../engine/immerse';
import { startLoop } from '../engine/loop';
import { MOODS } from '../engine/music-score';
import type { Mood } from '../engine/music-score';
import { t } from './i18n';
import { STOPS, WORLD } from './world';

/** The gardens' music: one mood for open air, one for the water, one for the bell. */
const GARDEN_MOODS: Readonly<Record<string, Mood>> = {
  dusk: { ...MOODS.garden, scale: 'hirajoshi', root: 50, phrase: 20, shade: 0.5 },
  water: MOODS.water,
  shrine: MOODS.shrine,
};

/** Points for waking the gardens, less a little for every touch it took. */
const WOKEN = 100_000;
const PER_MOVE = 400;
const LEAST = 20_000;

const stage = byId('stage');
const best = bestScore('zenigma.best');
const game = need(
  explore({
    slug: 'zenigma',
    world: WORLD,
    stops: STOPS,
    stage,
    canvas: canvasById('game'),
    marks: canvasById('marks'),
    say: byId('say'),
    bag: byId('bag'),
    notebook: byId('notebook'),
    t,
    // photographs, not pixel art: drawn fine and smooth
    walk: { detail: 720, smooth: true, haze: [0.04, 0.05, 0.1] },
    layers: {
      wind: 'wind',
      leaves: 'leaves',
      crickets: 'crickets',
      birds: 'birds',
      pond: { kind: 'water', tone: 0.45 },
      stream: { kind: 'water', pan: -0.6 },
      drips: { kind: 'drips', pan: 0.3 },
      hum: 'hum',
    },
    moods: GARDEN_MOODS,
    sounds: {
      flame: () => {
        for (let i = 0; i < 5; i++) beep(900 + i * 240, 0.07, 'triangle', 0.02, 300, i * 0.04);
      },
      knot: () => {
        beep(140, 0.12, 'triangle', 0.05, -50);
        beep(110, 0.16, 'triangle', 0.05, -40, 0.18);
      },
      'bell-dull': ({ music }) => {
        music.bell(38, 0.5);
      },
      'bell-true': ({ music }) => {
        music.bell(33, 1);
        music.bell(45, 0.6);
        music.play(MOODS.solved);
      },
    },
    onEvents: (events) => {
      byId('no-notes').hidden = game.world.state.notes.length > 0;
      if (events.some((event) => event.type === 'ended')) ending = 5;
    },
    onSaveFound: showTitle,
  }),
  'a canvas to draw the gardens on',
);

/** Seconds until the ending's panel comes up, once the bell has woken the gardens (0 = not yet). */
let ending = 0;

function showTitle(): void {
  byId('resume').hidden = !game.canResume;
  buttonById('enter').textContent = t(game.canResume ? 'BEGIN AGAIN' : 'STEP IN');
}

function begin(fresh: boolean): void {
  unlockAudio();
  byId('title').hidden = true;
  byId('done').hidden = true;
  byId('chrome').hidden = false;
  ending = 0;
  game.begin(fresh);
  byId('no-notes').hidden = game.world.state.notes.length > 0;
}

function pause(): void {
  game.pause();
  byId('chrome').hidden = true;
  byId('leave').hidden = false;
  showTitle();
  byId('title').hidden = false;
}

function finish(): void {
  const score = Math.max(LEAST, WOKEN - game.world.state.moves * PER_MOVE);
  if (score > best.read()) best.save(score);
  byId('final').textContent = String(score);
  byId('best').textContent = String(best.read());
  byId('chrome').hidden = true;
  byId('done').hidden = false;
  reportScore(score);
}

function update(dt: number): void {
  game.update(dt);
  if (ending > 0) {
    ending -= dt;
    if (ending <= 0) {
      ending = 0;
      finish();
    }
  }
}

/* ---------- the page ---------- */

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
buttonById('notes-open').addEventListener('click', () => {
  byId('notes').hidden = false;
});
buttonById('notes-close').addEventListener('click', () => {
  byId('notes').hidden = true;
});
for (const id of ['chrome', 'notes']) {
  byId(id).addEventListener('pointerdown', () => {
    game.immersion.stir();
  });
}
addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && game.exploring) pause();
});
// put down, or another app in front: the visit waits where it was
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.exploring) pause();
});
showTitle();
startLoop(update, game.draw, { pauseWhenHidden: true });
