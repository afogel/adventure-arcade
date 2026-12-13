/** Beeps, the master volume and the remembered mute (engine/audio.ts), on a fake Web Audio. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { FakeStorage, setGlobal } from './fakes';

/** A volume or pitch that writes down everything it is told. */
class FakeParam {
  value = 1;
  readonly events: string[] = [];

  setValueAtTime(value: number, at: number): void {
    this.value = value;
    this.events.push(`set ${String(value)} @${String(at)}`);
  }

  exponentialRampToValueAtTime(value: number, at: number): void {
    this.events.push(`ramp ${String(value)} @${String(at)}`);
  }

  cancelScheduledValues(): void {
    /* nothing was scheduled */
  }
}

class FakeNode {
  readonly gain = new FakeParam();
  readonly frequency = new FakeParam();
  type = '';
  to: unknown = null;
  startedAt = -1;
  stoppedAt = -1;

  connect(to: unknown): void {
    this.to = to;
  }

  start(at: number): void {
    this.startedAt = at;
  }

  stop(at: number): void {
    this.stoppedAt = at;
  }
}

/** Every oscillator and volume made since the last test. */
let oscillators: FakeNode[] = [];
let gains: FakeNode[] = [];

class FakeAudioContext {
  currentTime = 10;
  state = 'running';
  readonly destination = { name: 'speakers' };

  createOscillator(): FakeNode {
    const node = new FakeNode();
    oscillators.push(node);
    return node;
  }

  createGain(): FakeNode {
    const node = new FakeNode();
    gains.push(node);
    return node;
  }
}

const storage = new FakeStorage();
storage.items.set('arcade.muted', '1'); // the player muted a game on an earlier visit
setGlobal('localStorage', storage);
setGlobal('window', { AudioContext: FakeAudioContext });
// the engine reads the mute choice as it loads, so it is loaded only now
const audio = await import('../../src/games/engine/audio');

await test('the mute chosen on an earlier visit is remembered', () => {
  assert.equal(audio.MUTED_KEY, 'arcade.muted');
  assert.equal(audio.isMuted(), true);
});

await test('there is no context or output until initAudio', () => {
  assert.equal(audio.audioContext(), null);
  assert.equal(audio.audioOutput(), null);
  assert.doesNotThrow(() => {
    audio.beep(440, 0.1);
  });
});

await test('initAudio makes one context and a master volume wired to the speakers', () => {
  audio.initAudio();
  audio.initAudio();
  const context = audio.audioContext() as unknown as FakeAudioContext;
  const master = audio.audioOutput() as unknown as FakeNode;
  assert.equal(gains.length, 1);
  assert.equal(master, gains[0]);
  assert.equal(master.to, context.destination);
  assert.equal(master.gain.value, 0); // still muted from the earlier visit
});

/** The master volume, as the fake it is. */
function master(): FakeNode {
  return audio.audioOutput() as unknown as FakeNode;
}

beforeEach(() => {
  oscillators = [];
  gains = [];
});

await test('nothing is played while muted', () => {
  audio.beep(440, 0.1);
  assert.equal(oscillators.length, 0);
});

await test('unmuting turns the master volume up and forgets the saved choice', () => {
  audio.setMuted(false);
  assert.equal(audio.isMuted(), false);
  assert.equal(master().gain.value, 1);
  assert.equal(storage.items.has('arcade.muted'), false);
});

await test('a beep is a square wave at volume .07 by default, through the master volume', () => {
  audio.beep(440, 0.5);
  const [oscillator] = oscillators;
  const [volume] = gains;
  assert.ok(oscillator && volume);
  assert.equal(oscillator.type, 'square');
  assert.deepEqual(oscillator.frequency.events, ['set 440 @10']);
  assert.deepEqual(volume.gain.events, ['set 0.07 @10', 'ramp 0.001 @10.5']);
  assert.equal(oscillator.to, volume);
  assert.equal(volume.to, master());
  assert.equal(oscillator.startedAt, 10);
  assert.equal(oscillator.stoppedAt, 10.53);
});

await test('a beep takes its shape, volume, glide and delay', () => {
  audio.beep(400, 0.2, 'sine', 0.03, -100, 1);
  const [oscillator] = oscillators;
  const [volume] = gains;
  assert.ok(oscillator && volume);
  assert.equal(oscillator.type, 'sine');
  assert.deepEqual(oscillator.frequency.events, ['set 400 @11', 'ramp 300 @11.2']);
  assert.deepEqual(volume.gain.events, ['set 0.03 @11', 'ramp 0.001 @11.2']);
  assert.equal(oscillator.startedAt, 11);
});

await test('a glide never takes the pitch below 30 Hz', () => {
  audio.beep(100, 0.2, 'square', 0.05, -500);
  assert.deepEqual(oscillators[0]?.frequency.events, ['set 100 @10', 'ramp 30 @10.2']);
});

await test('a volume of 0 is silence, not the default volume', () => {
  audio.beep(440, 0.1, 'square', 0);
  audio.beep(440, 0.1, 'square', -1);
  assert.equal(oscillators.length, 0);
});

await test('a glide of 0 is a steady note and a delay of 0 is now', () => {
  audio.beep(440, 0.1, 'square', 0.05, 0, 0);
  assert.deepEqual(oscillators[0]?.frequency.events, ['set 440 @10']);
  assert.equal(oscillators[0].startedAt, 10);
});

await test('a volume, glide or delay that is not a number counts as left out', () => {
  audio.beep(440, 0.1, 'square', Number.NaN, Number.NaN, Number.NaN);
  assert.deepEqual(gains[0]?.gain.events, ['set 0.07 @10', 'ramp 0.001 @10.1']);
  assert.deepEqual(oscillators[0]?.frequency.events, ['set 440 @10']);
});

await test('muting turns the master volume down, which silences beeps already on their way', () => {
  audio.beep(440, 0.1, 'square', 0.05, 0, 2); // booked for two seconds from now
  audio.setMuted(true);
  assert.equal(master().gain.value, 0);
  assert.equal(gains[0]?.to, master());
  assert.equal(storage.items.get('arcade.muted'), '1');
  audio.beep(880, 0.1);
  assert.equal(oscillators.length, 1); // and no new ones are made
  audio.setMuted(false);
});

await test('muting works without storage: the choice lasts as long as the page', () => {
  storage.broken = true;
  assert.doesNotThrow(() => {
    audio.setMuted(true);
  });
  assert.equal(audio.isMuted(), true);
  audio.setMuted(false);
  storage.broken = false;
});
