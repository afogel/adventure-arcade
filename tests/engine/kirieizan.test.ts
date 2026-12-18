/** Unit tests for Kirieizan's trail physics, fog field, all 7 Mount Hiei rituals, score, and i18n. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CHAPTERS,
  CHAPTER_COUNT,
  CHAPTER_W,
  HOTSPOTS,
  MAX_SCORE,
  TRAIL_LEN,
  WORLD_W,
} from '../../src/games/kirieizan/config';
import {
  clarityAt,
  createFogField,
  pulseFog,
  sweepFog,
  updateFogField,
} from '../../src/games/kirieizan/fog';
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
} from '../../src/games/kirieizan/state';
import { FakeDocument, setGlobal } from './fakes';

const page = new FakeDocument();
page.cookie = 'arcade_lang=ja';
setGlobal('document', page);
const { t } = await import('../../src/games/kirieizan/i18n');

await test('chapters, hotspots, and trail bounds are coherent', () => {
  assert.equal(CHAPTERS.length, CHAPTER_COUNT);
  assert.equal(CHAPTERS.length, 7);
  assert.equal(TRAIL_LEN, CHAPTER_W * CHAPTER_COUNT);
  for (const [idx, ch] of CHAPTERS.entries()) {
    assert.equal(ch.index, idx);
    assert.equal(chapterForX(ch.stopX), idx);
  }
});

await test('FogField clears on sweep/pulse and gently regrows over time', () => {
  const fog = createFogField();
  assert.equal(clarityAt(fog, 240, 110, 24), 0);

  const cleared = sweepFog(fog, 240, 110, 12, -8, 44);
  assert.ok(cleared > 1);
  const peakClarity = clarityAt(fog, 240, 110, 24);
  assert.ok(peakClarity > 0.45);

  updateFogField(fog, 6, false);
  const laterClarity = clarityAt(fog, 240, 110, 24);
  assert.ok(laterClarity < peakClarity && laterClarity > 0);

  pulseFog(fog, 800, 120, 60, 0.9);
  assert.ok(clarityAt(fog, 800, 120, 20) > 0.5);
});

await test('trail walking respects bounds, updates camera, and pauses at stops in auto-stroll', () => {
  const state = createState();
  startHike(state);
  assert.equal(state.mode, 'hike');

  // Walk backwards cannot cross MIN_HIKER_X
  for (let i = 0; i < 60; i++) {
    stepState(state, 0.05, { walkDir: -1, holdBreath: false, reduceMotion: false });
  }
  assert.ok(state.hikerX >= 60);
  assert.equal(state.camX, 0);

  // Auto-stroll advances toward Chapter 0 stopX and pauses gently
  const fresh = createState();
  startHike(fresh);
  for (let i = 0; i < 200; i++) {
    stepState(fresh, 0.05, { walkDir: 0, holdBreath: false, reduceMotion: false });
  }
  assert.equal(fresh.pausedStops[0], true);
  assert.ok(fresh.hikerX >= (CHAPTERS[0]?.stopX ?? 0) - 4);
  assert.ok(fresh.camX >= 0 && fresh.camX <= TRAIL_LEN - WORLD_W);
});

await test('all 7 Mount Hiei rituals trigger cleanly and advance quiet discovery score', () => {
  const state = createState();
  startHike(state);

  // 1. Ridge: sweep valley fog, tap puddle, tap couple for kiss
  for (let i = 0; i < 3; i++) {
    brushFogAt(state, HOTSPOTS.ridgeValley.x + (i - 1) * 20, HOTSPOTS.ridgeValley.y, 20, -10);
  }
  assert.equal(state.ridgeRevealed, true);

  const puddleEv = tapWorldAt(state, HOTSPOTS.ridgePuddle.x, HOTSPOTS.ridgePuddle.y);
  assert.equal(puddleEv[0]?.kind, 'puddle');
  assert.equal(state.puddleCount, 1);

  const kissEv = tapWorldAt(state, state.hikerX, 212);
  assert.equal(kissEv[0]?.kind, 'kiss');
  assert.ok(state.kissTimer > 2);

  // 2. Stele: light lantern & bless sakaki
  const lanternEv = tapWorldAt(state, HOTSPOTS.steleLantern.x, HOTSPOTS.steleLantern.y);
  assert.equal(lanternEv[0]?.kind, 'lantern');
  assert.equal(state.lanternLit, true);

  const steleEv = tapWorldAt(state, HOTSPOTS.steleStone.x, HOTSPOTS.steleStone.y);
  assert.equal(steleEv[0]?.kind, 'stele');
  assert.equal(state.steleBlessed, true);

  // 3. Gorinto Grove: touch all 5 pagodas
  for (const [idx, g] of HOTSPOTS.gorintos.entries()) {
    const ev = tapWorldAt(state, g.x, g.y);
    assert.deepEqual(ev, [{ kind: 'gorinto', index: idx }]);
    assert.equal(state.gorintoLit[idx], true);
  }

  // 4. Cedar Cathedral: Mountain Breath in & out
  state.hikerX = CHAPTERS[3]?.stopX ?? 0;
  state.chapter = 3;
  for (let i = 0; i < 65; i++) {
    stepState(state, 0.05, { walkDir: 0, holdBreath: true, reduceMotion: false });
  }
  assert.ok(state.breath >= 0.9 && state.breathFull);
  for (let i = 0; i < 90; i++) {
    stepState(state, 0.05, { walkDir: 0, holdBreath: false, reduceMotion: false });
  }
  assert.equal(state.cathedralBreaths, 1);

  // 5. Enryaku-ji: sweep pagoda fog, ring bronze bell
  state.hikerX = CHAPTERS[4]?.stopX ?? 0;
  state.chapter = 4;
  for (let i = 0; i < 3; i++) {
    brushFogAt(
      state,
      HOTSPOTS.enryakujiPagoda.x + (i - 1) * 18,
      HOTSPOTS.enryakujiPagoda.y,
      18,
      -14,
    );
  }
  assert.equal(state.pagodaRevealed, true);
  const bellEv = tapWorldAt(state, HOTSPOTS.enryakujiBell.x, HOTSPOTS.enryakujiBell.y);
  assert.equal(bellEv[0]?.kind, 'bell');
  assert.equal(state.bellRings, 1);

  // 6. Praying Stone Monk: toss 4 coins to lap + 5th balances on fingertips
  state.hikerX = CHAPTERS[5]?.stopX ?? 0;
  state.chapter = 5;
  for (let c = 0; c < 5; c++) {
    tapWorldAt(state, HOTSPOTS.monkLap.x, HOTSPOTS.monkLap.y);
    for (let s = 0; s < 25; s++) {
      stepState(state, 0.05, { walkDir: 0, holdBreath: false, reduceMotion: false });
    }
  }
  assert.equal(state.lapCoins.length, 4);
  assert.equal(state.fingertipCoin, true);

  // 7. Terrace: cloud break, 6 stupas celebrate, wild doe + fawn emerge from autumn brush
  state.hikerX = CHAPTERS[6]?.stopX ?? 0;
  state.chapter = 6;
  for (let i = 0; i < 3; i++) {
    brushFogAt(state, HOTSPOTS.terraceValley.x + (i - 1) * 18, HOTSPOTS.terraceValley.y, 16, -12);
  }
  assert.equal(state.cloudBreak, true);
  const celEv = tapWorldAt(state, HOTSPOTS.terraceStupas.x, HOTSPOTS.terraceStupas.y);
  assert.equal(celEv[0]?.kind, 'celebrate');
  assert.equal(state.stupasBlessed, true);

  const deerEv = tapWorldAt(state, HOTSPOTS.terraceBrush.x, HOTSPOTS.terraceBrush.y);
  assert.equal(deerEv[0]?.kind, 'deer');
  assert.equal(state.deerPhase, 'emerging');
  for (let s = 0; s < 90; s++) {
    stepState(state, 0.05, { walkDir: 0, holdBreath: false, reduceMotion: false });
  }
  assert.equal(state.deerPhase, 'watching');

  // Snapshot & context action + bounded quiet score
  const snapEv = recordSnapshot(state);
  assert.deepEqual(snapEv, [{ kind: 'shutter' }]);
  assert.equal(state.snapshots, 1);

  assert.ok(triggerContextAction(state).length > 0);
  assert.equal(momentsFound(state), TOTAL_MOMENTS);
  const score = computeScore(state);
  assert.ok(score > 0 && score <= MAX_SCORE);
});

await test('Japanese translations cover all chapters, whispers, hints, and core UI', () => {
  for (const ch of CHAPTERS) {
    assert.notEqual(t(ch.name), ch.name);
    assert.notEqual(t(ch.hint), ch.hint);
    assert.notEqual(t(ch.whisper[0]), ch.whisper[0]);
    assert.notEqual(t(ch.whisper[1]), ch.whisper[1]);
  }
  for (const phrase of [
    'BEGIN THE HIKE',
    'ABOVE THE CLOUDS',
    'WALK AGAIN',
    'KEEPSAKE ›',
    'Step back',
  ]) {
    assert.notEqual(t(phrase), phrase);
  }
});
