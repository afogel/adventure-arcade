/** Unit tests for free-plan Durable Object quota alerting and H2H room hub. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { H2HQuotaTracker } from '../../src/games/engine/h2h-quota';
import { H2HRoomHub, type H2HPeerConnection } from '../../src/games/engine/h2h-room';

function makePeer(id: string): {
  peer: H2HPeerConnection;
  messages: Record<string, unknown>[];
  closed: () => boolean;
} {
  const messages: Record<string, unknown>[] = [];
  let isClosed = false;
  return {
    peer: {
      id,
      send: (raw: string) => {
        messages.push(JSON.parse(raw) as Record<string, unknown>);
      },
      close: () => {
        isClosed = true;
      },
    },
    messages,
    closed: () => isClosed,
  };
}

void test('H2HQuotaTracker alerts once per threshold and resets at UTC midnight', () => {
  let now = Date.parse('2026-12-29T10:00:00Z');
  const alerts: string[] = [];

  const tracker = new H2HQuotaTracker({
    dailyLimit: 100,
    now: () => now,
    onThreshold: (level) => {
      alerts.push(level);
    },
  });

  for (let i = 0; i < 69; i += 1) tracker.recordHttpRequest();
  assert.equal(tracker.getSnapshot().level, 'ok');
  assert.deepEqual(alerts, []);

  tracker.recordHttpRequest(); // 70%
  assert.equal(tracker.getSnapshot().level, 'warning');
  assert.deepEqual(alerts, ['warning']);

  for (let i = 0; i < 15; i += 1) tracker.recordHttpRequest(); // 85%
  assert.equal(tracker.getSnapshot().level, 'critical');
  assert.deepEqual(alerts, ['warning', 'critical']);

  for (let i = 0; i < 10; i += 1) tracker.recordHttpRequest(); // 95%
  assert.equal(tracker.getSnapshot().level, 'paused');
  assert.equal(tracker.getSnapshot().canAcceptNew, false);
  assert.deepEqual(alerts, ['warning', 'critical', 'paused']);

  // Advance to next UTC day — counters & alerts reset cleanly.
  now = Date.parse('2026-12-30T00:00:05Z');
  const reset = tracker.getSnapshot();
  assert.equal(reset.level, 'ok');
  assert.equal(reset.billableRequests, 0);
  assert.equal(reset.canAcceptNew, true);
});

void test('H2HRoomHub handles room create, join, ready, WebRTC signaling, and quota refusal', () => {
  const alerts: string[] = [];
  const hub = new H2HRoomHub({
    onAlert: (level) => {
      alerts.push(level);
    },
  });

  const a = makePeer('p1');
  const b = makePeer('p2');
  assert.equal(hub.connectPeer(a.peer).accepted, true);
  assert.equal(hub.connectPeer(b.peer).accepted, true);

  hub.handleMessage('p1', JSON.stringify({ type: 'create_room', name: 'Arielle' }));
  const joined = a.messages.find((m) => m['type'] === 'room_joined');
  assert.ok(joined);
  const code = (joined['room'] as { code: string }).code;

  hub.handleMessage('p2', JSON.stringify({ type: 'join_room', code, name: 'Ariel' }));
  assert.ok(b.messages.some((m) => m['type'] === 'room_joined'));

  hub.handleMessage(
    'p1',
    JSON.stringify({ type: 'rtc_signal', signal: { sdp: { type: 'offer', sdp: 'x' } } }),
  );
  assert.ok(b.messages.some((m) => m['type'] === 'rtc_signal'));

  hub.handleMessage('p2', JSON.stringify({ type: 'set_ready', ready: true }));
  assert.ok(a.messages.some((m) => m['type'] === 'match_start'));
  assert.ok(b.messages.some((m) => m['type'] === 'match_start'));
  assert.deepEqual(alerts, []);
});

void test('H2HRoomHub refuses new connections when free-plan quota is paused', () => {
  const quota = new H2HQuotaTracker({ dailyLimit: 10 });
  for (let i = 0; i < 10; i += 1) quota.recordHttpRequest();
  const hub = new H2HRoomHub({ quota });
  const c = makePeer('p3');
  const res = hub.connectPeer(c.peer);
  assert.equal(res.accepted, false);
  assert.equal(c.closed(), true);
  assert.ok(c.messages.some((m) => m['type'] === 'room_error'));
});
