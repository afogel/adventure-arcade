/** The notes of the wandering music, and the levels of a place's sound (music-score.ts, ambience.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mixOf } from '../../src/games/engine/ambience';
import {
  MOODS,
  SCALES,
  hertz,
  motifOf,
  phraseOf,
  phraseSeconds,
  scaleNote,
  seeded,
} from '../../src/games/engine/music-score';
import type { Mood } from '../../src/games/engine/music-score';

await test('every scale has five notes within an octave, rising from its root', () => {
  for (const [name, steps] of Object.entries(SCALES)) {
    assert.equal(steps.length, 5, name);
    assert.equal(steps[0], 0, name);
    for (let i = 1; i < steps.length; i++) assert.ok((steps[i] ?? 0) > (steps[i - 1] ?? 0), name);
    assert.ok(steps[4] < 12, name);
  }
});

await test('scaleNote climbs the scale through the octaves, and below the root', () => {
  assert.equal(scaleNote('hirajoshi', 60, 0), 60);
  assert.equal(scaleNote('hirajoshi', 60, 2), 63);
  assert.equal(scaleNote('hirajoshi', 60, 5), 72);
  assert.equal(scaleNote('hirajoshi', 60, 7), 75);
  assert.equal(scaleNote('hirajoshi', 60, -1), 56);
  assert.equal(scaleNote('yo', 50, -5), 38);
});

await test('hertz is concert pitch', () => {
  assert.equal(hertz(69), 440);
  assert.equal(hertz(57), 220);
});

await test('the same seed gives the same numbers, another seed others', () => {
  const a = seeded(7);
  const b = seeded(7);
  const c = seeded(8);
  const first = [a(), a(), a()];
  assert.deepEqual(first, [b(), b(), b()]);
  assert.notDeepEqual(first, [c(), c(), c()]);
  for (const value of first) assert.ok(value >= 0 && value < 1);
});

await test('a mood keeps its tune, and two moods have different ones', () => {
  assert.deepEqual(motifOf(MOODS.shrine), motifOf({ ...MOODS.shrine }));
  assert.notDeepEqual(motifOf(MOODS.shrine), motifOf(MOODS.garden));
  for (const mood of Object.values(MOODS)) {
    const tune = motifOf(mood);
    assert.ok(tune.length >= 4 && tune.length <= 6);
    for (const step of tune) assert.ok(step >= -2 && step <= 7);
  }
});

await test('a phrase is the same every time it is written', () => {
  for (const mood of Object.values(MOODS)) {
    for (const index of [0, 1, 17, 400]) {
      assert.deepEqual(phraseOf(mood, index), phraseOf(mood, index));
    }
  }
  assert.notDeepEqual(phraseOf(MOODS.garden, 0), phraseOf(MOODS.garden, 1));
});

await test('every note is in the mood’s scale, in order, and begins within the phrase', () => {
  for (const mood of Object.values(MOODS) as Mood[]) {
    const allowed = new Set(SCALES[mood.scale].map((step) => (mood.root + step) % 12));
    const long = phraseSeconds(mood);
    for (let index = 0; index < 60; index++) {
      const notes = phraseOf(mood, index);
      let before = 0;
      for (const note of notes) {
        assert.ok(note.at >= before, 'in the order they begin');
        before = note.at;
        assert.ok(note.at >= 0 && note.at < long, `${note.voice} begins inside the phrase`);
        assert.ok(note.length > 0 && note.level > 0 && note.level <= 1);
        // the drone's fifth is the one note allowed from outside a scale without one
        const fifth = note.voice === 'pad' && (note.midi - mood.root + 120) % 12 === 7;
        assert.ok(allowed.has(note.midi % 12) || fifth, `${String(note.midi)} is in ${mood.scale}`);
      }
    }
  }
});

await test('the instruments speak as often as the mood says, and leave silence', () => {
  const count = (mood: Mood, voice: string): number => {
    let phrases = 0;
    for (let index = 0; index < 200; index++) {
      if (phraseOf(mood, index).some((note) => note.voice === voice)) phrases += 1;
    }
    return phrases;
  };
  const quiet: Mood = { scale: 'in', root: 45, pad: 0, flute: 0, koto: 0 };
  assert.deepEqual(phraseOf(quiet, 3), []);
  const flutes = count({ ...quiet, flute: 0.5 }, 'flute');
  assert.ok(flutes > 60 && flutes < 140, `flute in ${String(flutes)} of 200`);
  assert.equal(count({ ...quiet, flute: 1 }, 'flute'), 200);
  assert.equal(count({ ...quiet, bellEvery: 4 }, 'bell'), 50);
  assert.equal(count({ ...quiet, pad: 1 }, 'pad'), 200);
});

await test('a place’s sound names every layer: those left out fall silent', () => {
  assert.deepEqual(mixOf(['wind', 'pond', 'birds'], { pond: 0.5, wind: 3, sea: 1 }), {
    wind: 1,
    pond: 0.5,
    birds: 0,
  });
  assert.deepEqual(mixOf(['wind'], { wind: Number.NaN }), { wind: 0 });
  assert.deepEqual(mixOf(['wind'], { wind: -1 }), { wind: 0 });
});
