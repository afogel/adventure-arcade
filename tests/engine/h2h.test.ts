/** Unit tests for the shared head-to-head WebRTC engine helper (engine/h2h.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  HeadToHeadClient,
  createSeededRng,
  generateRoomCode,
  normalizeRoomCode,
  type H2HGameEvent,
  type H2HSocketLike,
} from '../../src/games/engine/h2h';

class FakeSocket implements H2HSocketLike {
  readyState = 0;
  sent: string[] = [];
  closed = false;
  private listeners = new Map<string, ((evt: unknown) => void)[]>();

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
    this.readyState = 3;
    this.emit('close', {});
  }

  addEventListener(type: string, listener: (evt: unknown) => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(listener);
    this.listeners.set(type, arr);
  }

  emit(type: string, evt: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) listener(evt);
  }

  open(): void {
    this.readyState = 1;
    this.emit('open', {});
  }
}

void test('createSeededRng produces repeatable sequences', () => {
  const a = createSeededRng(4242);
  const b = createSeededRng(4242);
  const c = createSeededRng(9999);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.notEqual(createSeededRng(4242)(), c());
});

void test('normalizeRoomCode trims, uppercases, and removes spaces', () => {
  assert.equal(normalizeRoomCode('  pine - 42 '), 'PINE-42');
  assert.equal(normalizeRoomCode('abc123def456789'), 'ABC123DEF456');
});

void test('generateRoomCode builds deterministic word-number codes', () => {
  const code = generateRoomCode(createSeededRng(7), 'pine');
  assert.match(code, /^PINE-\d{2}$/);
});

void test('HeadToHeadClient queues commands until socket opens and falls back to relay', () => {
  const socket = new FakeSocket();
  const events: H2HGameEvent[] = [];
  let rtcState = '';

  const client = new HeadToHeadClient({
    signalUrl: 'wss://example.test/ws',
    createSocket: () => socket,
    handlers: {
      onGameEvent: (evt) => events.push(evt),
      onRtcState: (s) => {
        rtcState = s;
      },
    },
  });

  client.createRoom('Arielle');
  assert.equal(socket.sent.length, 0);

  socket.open();
  assert.equal(socket.sent.length, 1);
  assert.deepEqual(JSON.parse(socket.sent[0] ?? '{}'), { type: 'create_room', name: 'Arielle' });

  client.sendGameEvent({ kind: 'shot', score: 180, label: 'GEONBAE!' });
  assert.equal(socket.sent.length, 2);
  assert.deepEqual(JSON.parse(socket.sent[1] ?? '{}'), {
    type: 'game_event',
    payload: { kind: 'shot', score: 180, label: 'GEONBAE!' },
  });

  socket.emit('message', {
    data: JSON.stringify({
      type: 'game_event',
      payload: { kind: 'sync', score: 520, streak: 2 },
    }),
  });
  assert.deepEqual(events, [{ kind: 'sync', score: 520, streak: 2 }]);

  client.disconnect();
  assert.equal(socket.closed, true);
  assert.equal(rtcState, 'disconnected');
});
