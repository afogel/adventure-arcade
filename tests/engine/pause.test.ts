/** Pause button, pause overlay and back-to-library control (engine/pause.ts). */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { createPause } from '../../src/games/engine/pause';
import { FakeDocument, FakeElement, setGlobal } from './fakes';

interface PauseFixture {
  doc: FakeDocument & {
    addEventListener: (type: string, listener: () => void) => void;
    fire: (type: string) => void;
  };
  button: FakeElement & { focused: number };
  overlay: FakeElement;
  resume: FakeElement & { focused: number };
  leave: FakeElement & { focused: number };
  posted: unknown[];
}

function makeButton(id: string): FakeElement & { focused: number } {
  const el = Object.assign(new FakeElement('button', id), {
    focused: 0,
    focus(): void {
      el.focused += 1;
    },
  });
  return el;
}

function makeEvent(): { stopPropagation: () => void; stopped: () => boolean } {
  let stopped = false;
  return {
    stopPropagation(): void {
      stopped = true;
    },
    stopped: () => stopped,
  };
}

let fixture: PauseFixture;

beforeEach(() => {
  const listeners = new Map<string, (() => void)[]>();
  const doc = Object.assign(new FakeDocument(), {
    addEventListener(type: string, listener: () => void): void {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    fire(type: string): void {
      for (const listener of listeners.get(type) ?? []) listener();
    },
  });
  const posted: unknown[] = [];
  setGlobal('document', doc);
  setGlobal('location', { origin: 'http://arcade.test' });
  setGlobal('window', {
    parent: {
      postMessage: (message: unknown): void => {
        posted.push(message);
      },
    },
  });
  fixture = {
    doc,
    button: makeButton('pause'),
    overlay: new FakeElement('div', 'paused'),
    resume: makeButton('resume'),
    leave: makeButton('leave'),
    posted,
  };
  fixture.overlay.hidden = true;
});

function wire(
  opts: {
    canPause?: () => boolean;
    onChange?: (paused: boolean) => void;
    managePlaying?: boolean;
  } = {},
): ReturnType<typeof createPause> {
  return createPause({
    button: fixture.button as unknown as HTMLButtonElement,
    overlay: fixture.overlay as unknown as HTMLElement,
    resume: fixture.resume as unknown as HTMLButtonElement,
    leave: fixture.leave as unknown as HTMLButtonElement,
    canPause: opts.canPause ?? (() => true),
    ...(opts.onChange !== undefined ? { onChange: opts.onChange } : {}),
    ...(opts.managePlaying !== undefined ? { managePlaying: opts.managePlaying } : {}),
  });
}

await test('clicking pause opens overlay, stops playing, focuses resume and calls onChange', () => {
  const seen: boolean[] = [];
  const pause = wire({ onChange: (now) => seen.push(now) });
  const ev = makeEvent();

  fixture.button.fire('click', ev);

  assert.equal(ev.stopped(), true);
  assert.equal(pause.paused, true);
  assert.equal(fixture.overlay.hidden, false);
  assert.equal(fixture.resume.focused, 1);
  assert.deepEqual(fixture.posted, [{ type: 'arcade:playing', playing: false }]);
  assert.deepEqual(seen, [true]);
});

await test('clicking pause is ignored when canPause returns false', () => {
  const seen: boolean[] = [];
  const pause = wire({ canPause: () => false, onChange: (now) => seen.push(now) });

  fixture.button.fire('click', makeEvent());

  assert.equal(pause.paused, false);
  assert.equal(fixture.overlay.hidden, true);
  assert.equal(fixture.resume.focused, 0);
  assert.deepEqual(fixture.posted, []);
  assert.deepEqual(seen, []);
});

await test('clicking resume hides overlay, resumes playing and calls onChange', () => {
  const seen: boolean[] = [];
  const pause = wire({ onChange: (now) => seen.push(now) });
  pause.setPaused(true);
  fixture.posted.length = 0;

  const ev = makeEvent();
  fixture.resume.fire('click', ev);

  assert.equal(ev.stopped(), true);
  assert.equal(pause.paused, false);
  assert.equal(fixture.overlay.hidden, true);
  assert.deepEqual(fixture.posted, [{ type: 'arcade:playing', playing: true }]);
  assert.deepEqual(seen, [true, false]);
});

await test('clicking leave posts arcade:leave', () => {
  wire();
  const ev = makeEvent();

  fixture.leave.fire('click', ev);

  assert.equal(ev.stopped(), true);
  assert.deepEqual(fixture.posted, [{ type: 'arcade:leave' }]);
});

await test('managePlaying false delegates reportPlaying to onChange', () => {
  const seen: boolean[] = [];
  const pause = wire({ managePlaying: false, onChange: (now) => seen.push(now) });

  pause.toggle();
  pause.toggle();

  assert.deepEqual(fixture.posted, []);
  assert.deepEqual(seen, [true, false]);
});

await test('visibilitychange pauses when hidden and canPause is true', () => {
  let allowed = false;
  const pause = wire({ canPause: () => allowed });

  fixture.doc.hidden = true;
  fixture.doc.fire('visibilitychange');
  assert.equal(pause.paused, false);

  allowed = true;
  fixture.doc.fire('visibilitychange');
  assert.equal(pause.paused, true);
  assert.equal(fixture.overlay.hidden, false);
});

await test('setAvailable(false) hides button and clears paused overlay without reporting playing', () => {
  const pause = wire();
  pause.setPaused(true);
  fixture.posted.length = 0;

  pause.setAvailable(false);

  assert.equal(fixture.button.hidden, true);
  assert.equal(pause.paused, false);
  assert.equal(fixture.overlay.hidden, true);
  assert.deepEqual(fixture.posted, []);

  pause.setAvailable(true);
  assert.equal(fixture.button.hidden, false);
});
