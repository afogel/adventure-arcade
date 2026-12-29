/**
 * Platform-agnostic multiplayer waiting-room and WebRTC signaling hub (`engine/h2h-room.ts`).
 *
 * Used inside the Cloudflare Durable Object (`engine/h2h-do.ts`) and tested directly in Node.
 * Handles room creation/joining, ready states, rematch, room chat, WebRTC SDP/ICE signaling,
 * NAT relay fallback (`game_event`), and free-plan quota alerts.
 */

import { generateRoomCode, normalizeRoomCode, type H2HLobbyEntry, type H2HRoom } from './h2h';
import { H2HQuotaTracker, type H2HQuotaSnapshot } from './h2h-quota';

export interface H2HPeerConnection {
  id: string;
  send(data: string): void;
  close?(code?: number, reason?: string): void;
}

interface RoomPlayerRecord {
  id: string;
  name: string;
  ready: boolean;
  role: 'host' | 'guest';
  peer: H2HPeerConnection;
}

interface RoomRecord {
  code: string;
  createdAt: number;
  status: H2HRoom['status'];
  seed: number;
  matchDuration: number;
  players: RoomPlayerRecord[];
}

interface ClientRecord {
  id: string;
  name: string;
  roomCode: string | null;
  peer: H2HPeerConnection;
}

export interface H2HRoomHubOptions {
  quota?: H2HQuotaTracker;
  rng?: () => number;
  now?: () => number;
  matchDuration?: number;
  onAlert?: (level: 'warning' | 'critical' | 'paused', snapshot: H2HQuotaSnapshot) => void;
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Player';
  const cleaned = raw.trim().replace(/[<>]/g, '').slice(0, 18);
  return cleaned || 'Player';
}

function safeSend(peer: H2HPeerConnection, payload: Record<string, unknown>): void {
  try {
    peer.send(JSON.stringify(payload));
  } catch {
    /* ignore closed socket */
  }
}

export class H2HRoomHub {
  readonly quota: H2HQuotaTracker;
  private readonly rng: () => number;
  private readonly now: () => number;
  private readonly matchDuration: number;

  private readonly rooms = new Map<string, RoomRecord>();
  private readonly clients = new Map<string, ClientRecord>();

  constructor(options: H2HRoomHubOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.now = options.now ?? (() => Date.now());
    this.matchDuration = options.matchDuration ?? 120;
    this.quota =
      options.quota ??
      new H2HQuotaTracker({
        now: this.now,
        onThreshold: (level, snap) => {
          options.onAlert?.(level, snap);
          this.broadcastAll({ type: 'quota_alert', quota: snap });
        },
      });
  }

  getQuotaSnapshot(): H2HQuotaSnapshot {
    return this.quota.getSnapshot();
  }

  connectPeer(peer: H2HPeerConnection): { accepted: boolean; quota: H2HQuotaSnapshot } {
    const snap = this.quota.recordHttpRequest();
    if (!snap.canAcceptNew) {
      safeSend(peer, { type: 'room_error', error: snap.message, quota: snap });
      peer.close?.(1013, 'Free-plan daily quota reached');
      return { accepted: false, quota: snap };
    }

    this.clients.set(peer.id, {
      id: peer.id,
      name: 'Player',
      roomCode: null,
      peer,
    });
    this.quota.recordConnectionChange(1);

    safeSend(peer, {
      type: 'welcome',
      clientId: peer.id,
      rooms: this.getLobbyList(),
      quota: snap,
    });
    return { accepted: true, quota: snap };
  }

  disconnectPeer(peerId: string): void {
    const client = this.clients.get(peerId);
    if (!client) return;
    this.leaveRoom(client);
    this.clients.delete(peerId);
    this.quota.recordConnectionChange(-1);
  }

  handleMessage(peerId: string, raw: string): void {
    const client = this.clients.get(peerId);
    if (!client) return;

    const snap = this.quota.recordWsMessage();
    let msg: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null) return;
      msg = parsed as Record<string, unknown>;
    } catch {
      return;
    }

    const type = typeof msg['type'] === 'string' ? msg['type'] : '';

    switch (type) {
      case 'list_rooms':
        safeSend(client.peer, { type: 'lobby_update', rooms: this.getLobbyList(), quota: snap });
        break;

      case 'create_room': {
        if (!snap.canAcceptNew) {
          safeSend(client.peer, { type: 'room_error', error: snap.message, quota: snap });
          return;
        }
        this.leaveRoom(client);
        client.name = sanitizeName(msg['name']);
        const code = this.makeUniqueCode();
        const room: RoomRecord = {
          code,
          createdAt: this.now(),
          status: 'waiting',
          seed: Math.floor(this.rng() * 1_000_000),
          matchDuration: this.matchDuration,
          players: [
            { id: client.id, name: client.name, ready: true, role: 'host', peer: client.peer },
          ],
        };
        this.rooms.set(code, room);
        client.roomCode = code;
        this.quota.recordRoomCreated();

        safeSend(client.peer, {
          type: 'room_joined',
          room: this.serializeRoom(room),
          selfId: client.id,
          quota: snap,
        });
        this.broadcastLobby();
        break;
      }

      case 'join_room': {
        const rawCode = typeof msg['code'] === 'string' ? msg['code'] : '';
        const code = normalizeRoomCode(rawCode);
        const room = this.rooms.get(code);
        if (!room) {
          safeSend(client.peer, {
            type: 'room_error',
            error: `Room "${code}" not found. Check the code!`,
          });
          return;
        }
        if (room.players.length >= 2) {
          safeSend(client.peer, {
            type: 'room_error',
            error: `Room "${code}" is already full (2/2 players).`,
          });
          return;
        }
        this.leaveRoom(client);
        client.name = sanitizeName(msg['name']);
        room.players.push({
          id: client.id,
          name: client.name,
          ready: false,
          role: 'guest',
          peer: client.peer,
        });
        room.status = 'ready';
        client.roomCode = code;

        safeSend(client.peer, {
          type: 'room_joined',
          room: this.serializeRoom(room),
          selfId: client.id,
          quota: snap,
        });
        this.broadcastRoom(
          room,
          { type: 'room_updated', room: this.serializeRoom(room), peerJoined: client.name },
          client.id,
        );
        this.broadcastLobby();
        break;
      }

      case 'leave_room':
        this.leaveRoom(client);
        safeSend(client.peer, { type: 'room_left' });
        break;

      case 'set_ready': {
        const room = client.roomCode !== null ? this.rooms.get(client.roomCode) : undefined;
        if (!room) return;
        const player = room.players.find((p) => p.id === client.id);
        if (player) player.ready = Boolean(msg['ready']);
        this.maybeStartMatch(room);
        break;
      }

      case 'rematch': {
        const room = client.roomCode !== null ? this.rooms.get(client.roomCode) : undefined;
        if (!room) return;
        room.status = room.players.length === 2 ? 'ready' : 'waiting';
        const player = room.players.find((p) => p.id === client.id);
        if (player) player.ready = true;
        this.maybeStartMatch(room);
        break;
      }

      case 'rtc_signal': {
        const room = client.roomCode !== null ? this.rooms.get(client.roomCode) : undefined;
        if (!room) return;
        this.broadcastRoom(
          room,
          { type: 'rtc_signal', fromId: client.id, signal: msg['signal'] },
          client.id,
        );
        break;
      }

      case 'game_event': {
        const room = client.roomCode !== null ? this.rooms.get(client.roomCode) : undefined;
        if (!room) return;
        this.broadcastRoom(
          room,
          { type: 'game_event', fromId: client.id, payload: msg['payload'] },
          client.id,
        );
        break;
      }

      case 'chat': {
        const room = client.roomCode !== null ? this.rooms.get(client.roomCode) : undefined;
        if (!room) return;
        const text = typeof msg['text'] === 'string' ? msg['text'].trim().slice(0, 120) : '';
        if (!text) return;
        this.broadcastRoom(room, {
          type: 'chat',
          fromId: client.id,
          name: client.name,
          text,
          ts: this.now(),
        });
        break;
      }

      default:
        break;
    }
  }

  private maybeStartMatch(room: RoomRecord): void {
    const bothReady = room.players.length === 2 && room.players.every((p) => p.ready);
    if (bothReady && room.status !== 'playing') {
      room.status = 'playing';
      room.seed = Math.floor(this.rng() * 1_000_000);
      this.broadcastRoom(room, {
        type: 'match_start',
        room: this.serializeRoom(room),
        seed: room.seed,
        matchDuration: room.matchDuration,
        startAt: this.now() + 2600,
      });
      this.broadcastLobby();
    } else {
      this.broadcastRoom(room, { type: 'room_updated', room: this.serializeRoom(room) });
    }
  }

  private leaveRoom(client: ClientRecord): void {
    if (client.roomCode === null) return;
    const room = this.rooms.get(client.roomCode);
    client.roomCode = null;
    if (!room) return;

    room.players = room.players.filter((p) => p.id !== client.id);
    if (room.players.length === 0) {
      this.rooms.delete(room.code);
    } else {
      const remaining = room.players[0];
      if (remaining) {
        remaining.role = 'host';
        remaining.ready = false;
      }
      room.status = 'waiting';
      this.broadcastRoom(room, {
        type: 'peer_left',
        room: this.serializeRoom(room),
        message: `${client.name} stepped away from the bar.`,
      });
    }
    this.broadcastLobby();
  }

  private makeUniqueCode(): string {
    for (let i = 0; i < 40; i += 1) {
      const code = generateRoomCode(this.rng, 'PINE');
      if (!this.rooms.has(code)) return code;
    }
    return `P-${String(Math.floor(1000 + this.rng() * 8999))}`;
  }

  private serializeRoom(room: RoomRecord): H2HRoom {
    return {
      code: room.code,
      status: room.status,
      seed: room.seed,
      matchDuration: room.matchDuration,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        ready: p.ready,
        role: p.role,
      })),
    };
  }

  private getLobbyList(): H2HLobbyEntry[] {
    const out: H2HLobbyEntry[] = [];
    for (const room of this.rooms.values()) {
      const host = room.players[0];
      if (host && room.status === 'waiting') {
        out.push({
          code: room.code,
          hostName: host.name,
          playerCount: room.players.length,
          createdAt: room.createdAt,
        });
      }
    }
    return out.sort((a, b) => b.createdAt - a.createdAt).slice(0, 12);
  }

  private broadcastLobby(): void {
    const rooms = this.getLobbyList();
    this.broadcastAll({ type: 'lobby_update', rooms });
  }

  private broadcastRoom(
    room: RoomRecord,
    payload: Record<string, unknown>,
    excludeId?: string,
  ): void {
    for (const p of room.players) {
      if (excludeId !== undefined && p.id === excludeId) continue;
      safeSend(p.peer, payload);
    }
  }

  private broadcastAll(payload: Record<string, unknown>): void {
    for (const c of this.clients.values()) {
      safeSend(c.peer, payload);
    }
  }
}
