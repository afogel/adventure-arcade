/**
 * Shared live head-to-head (WebRTC DataChannel + waiting-room signaling) helper for games in
 * the arcade engine (`engine/h2h.ts`).
 *
 * Games connect to a WebSocket signaling endpoint (defaults to `/ws` on the current origin, or an
 * explicit `signalUrl`). Once a second player enters the waiting room, the host initiates a direct
 * WebRTC `RTCPeerConnection` data channel. If ICE cannot connect (strict NAT / offline), events
 * automatically fall back to the signaling relay without interrupting gameplay.
 */

import type { H2HQuotaSnapshot } from './h2h-quota';

export type H2HRtcState = 'disconnected' | 'connecting' | 'connected' | 'fallback';

export type H2HRoomStatus = 'waiting' | 'ready' | 'playing' | 'finished';

export interface H2HPlayer {
  id: string;
  name: string;
  ready: boolean;
  role: 'host' | 'guest';
}

export interface H2HRoom {
  code: string;
  status: H2HRoomStatus;
  seed: number;
  matchDuration: number;
  players: H2HPlayer[];
}

export interface H2HLobbyEntry {
  code: string;
  hostName: string;
  playerCount: number;
  createdAt: number;
}

export interface H2HMatchStart {
  room: H2HRoom;
  seed: number;
  matchDuration: number;
  startAt: number;
}

export interface H2HChatMessage {
  fromId: string;
  name: string;
  text: string;
  ts: number;
}

export interface H2HGameEvent {
  kind: string;
  score?: number;
  streak?: number;
  drinks?: number;
  games?: number;
  shots?: number;
  label?: string;
}

export interface H2HSocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  addEventListener(type: string, listener: (evt: unknown) => void): void;
}

export interface H2HHandlers {
  onWsStatus?: (status: 'connected' | 'closed' | 'error') => void;
  onLobby?: (rooms: H2HLobbyEntry[]) => void;
  onRoom?: (room: H2HRoom, meta?: { joined?: boolean; peerJoined?: string }) => void;
  onPeerLeft?: (room: H2HRoom, message?: string) => void;
  onRoomLeft?: () => void;
  onError?: (error: string) => void;
  onQuotaAlert?: (quota: H2HQuotaSnapshot) => void;
  onRtcState?: (state: H2HRtcState) => void;
  onMatchStart?: (msg: H2HMatchStart) => void;
  onGameEvent?: (payload: H2HGameEvent) => void;
  onChat?: (msg: H2HChatMessage) => void;
}

export interface H2HOptions {
  /** Game slug used to route to its Durable Object room (e.g. `pineandco`). */
  game?: string;
  /** Optional explicit ws:// or wss:// signaling URL; defaults to `${ws|wss}://${location.host}/api/h2h/ws?game=<game>`. */
  signalUrl?: string;
  /** Optional WebSocket factory for tests. */
  createSocket?: (url: string) => H2HSocketLike;
  /** Optional STUN/TURN ICE servers. */
  iceServers?: RTCIceServer[];
  handlers?: H2HHandlers;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const ROOM_WORDS = ['PINE', 'SOJU', 'NURK', 'BADA', 'YUZU', 'HAMA', 'OMJA', 'BARU', 'GANG'];

/** Deterministic PRNG (mulberry32) so both players experience the exact same rush order. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Uppercases and strips whitespace from a user-entered waiting-room code. */
export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '').slice(0, 12);
}

/** Generates a friendly waiting-room door code such as `PINE-42`. */
export function generateRoomCode(rng: () => number = Math.random, prefix?: string): string {
  const hasPrefix = prefix !== undefined && prefix.trim() !== '';
  const word = hasPrefix
    ? prefix
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 4) || 'PINE'
    : (ROOM_WORDS[Math.floor(rng() * ROOM_WORDS.length)] ?? 'PINE');
  const num = Math.floor(10 + rng() * 89);
  return `${word}-${String(num)}`;
}

function defaultSignalUrl(game = 'pineandco'): string {
  if (typeof location === 'undefined') return '';
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/api/h2h/ws?game=${encodeURIComponent(game)}`;
}

interface IncomingSignalMessage {
  type?: string;
  clientId?: string;
  selfId?: string;
  rooms?: H2HLobbyEntry[];
  room?: H2HRoom;
  peerJoined?: string;
  message?: string;
  error?: string;
  quota?: H2HQuotaSnapshot;
  seed?: number;
  matchDuration?: number;
  startAt?: number;
  signal?: {
    sdp?: RTCSessionDescriptionInit;
    candidate?: RTCIceCandidateInit;
  };
  payload?: H2HGameEvent;
  fromId?: string;
  name?: string;
  text?: string;
  ts?: number;
}

const WS_CONNECTING = 0;
const WS_OPEN = 1;

/**
 * Creates a reusable head-to-head WebRTC client with waiting-room signaling and automatic relay
 * fallback. Safe to import in Node tests and offline single-player mode.
 */
export class HeadToHeadClient {
  private readonly handlers: H2HHandlers;
  private readonly signalUrl: string;
  private readonly createSocket: (url: string) => H2HSocketLike;
  private readonly iceServers: RTCIceServer[];

  private ws: H2HSocketLike | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private pendingQueue: string[] = [];

  selfId: string | null = null;
  room: H2HRoom | null = null;
  rtcState: H2HRtcState = 'disconnected';

  constructor(options: H2HOptions = {}) {
    this.handlers = options.handlers ?? {};
    this.signalUrl = options.signalUrl ?? defaultSignalUrl(options.game);
    this.createSocket = options.createSocket ?? ((url) => new WebSocket(url));
    this.iceServers = options.iceServers ?? DEFAULT_ICE_SERVERS;
  }

  connect(): void {
    if (!this.signalUrl) {
      this.handlers.onWsStatus?.('error');
      this.handlers.onError?.('Live waiting room signaling server is not configured.');
      return;
    }
    if (this.ws && (this.ws.readyState === WS_OPEN || this.ws.readyState === WS_CONNECTING)) {
      return;
    }
    let socket: H2HSocketLike;
    try {
      socket = this.createSocket(this.signalUrl);
    } catch {
      this.handlers.onWsStatus?.('error');
      return;
    }
    this.ws = socket;

    socket.addEventListener('open', () => {
      this.handlers.onWsStatus?.('connected');
      const queued = this.pendingQueue.splice(0, this.pendingQueue.length);
      for (const raw of queued) socket.send(raw);
    });

    socket.addEventListener('close', () => {
      this.handlers.onWsStatus?.('closed');
      this.closePeer();
    });

    socket.addEventListener('error', () => {
      this.handlers.onWsStatus?.('error');
    });

    socket.addEventListener('message', (evt) => {
      const data = (evt as { data?: unknown }).data;
      if (typeof data !== 'string') return;
      let parsed: IncomingSignalMessage;
      try {
        parsed = JSON.parse(data) as IncomingSignalMessage;
      } catch {
        return;
      }
      this.handleMessage(parsed);
    });
  }

  sendWs(payload: Record<string, unknown>): void {
    const raw = JSON.stringify(payload);
    if (this.ws?.readyState === WS_OPEN) {
      this.ws.send(raw);
      return;
    }
    this.pendingQueue.push(raw);
  }

  listRooms(): void {
    this.connect();
    this.sendWs({ type: 'list_rooms' });
  }

  createRoom(name: string): void {
    this.connect();
    this.sendWs({ type: 'create_room', name });
  }

  joinRoom(code: string, name: string): void {
    const clean = normalizeRoomCode(code);
    if (!clean) {
      this.handlers.onError?.('Enter a waiting room code first.');
      return;
    }
    this.connect();
    this.sendWs({ type: 'join_room', code: clean, name });
  }

  leaveRoom(): void {
    if (this.ws?.readyState === WS_OPEN) {
      this.ws.send(JSON.stringify({ type: 'leave_room' }));
    }
    this.closePeer();
    this.room = null;
  }

  setReady(ready: boolean): void {
    this.sendWs({ type: 'set_ready', ready });
  }

  requestRematch(): void {
    this.sendWs({ type: 'rematch' });
  }

  sendChat(text: string): void {
    const trimmed = text.trim().slice(0, 120);
    if (!trimmed) return;
    this.sendWs({ type: 'chat', text: trimmed });
  }

  sendGameEvent(payload: H2HGameEvent): void {
    if (this.dc?.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify(payload));
        return;
      } catch {
        // Fall through to signaling relay
      }
    }
    if (this.ws?.readyState === WS_OPEN) {
      this.ws.send(JSON.stringify({ type: 'game_event', payload }));
    }
  }

  disconnect(): void {
    this.closePeer();
    this.pendingQueue = [];
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        /* ignore close errors */
      }
      this.ws = null;
    }
    this.room = null;
  }

  private setRtcState(next: H2HRtcState): void {
    this.rtcState = next;
    this.handlers.onRtcState?.(next);
  }

  private closePeer(): void {
    if (this.dc) {
      try {
        this.dc.close();
      } catch {
        /* ignore */
      }
      this.dc = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        /* ignore */
      }
      this.pc = null;
    }
    this.setRtcState('disconnected');
  }

  private handleMessage(msg: IncomingSignalMessage): void {
    switch (msg.type) {
      case 'welcome':
        this.selfId = msg.clientId ?? this.selfId;
        this.handlers.onLobby?.(msg.rooms ?? []);
        break;
      case 'lobby_update':
        this.handlers.onLobby?.(msg.rooms ?? []);
        break;
      case 'room_joined':
        if (msg.selfId !== undefined && msg.selfId !== '') this.selfId = msg.selfId;
        if (msg.room) {
          this.room = msg.room;
          this.handlers.onRoom?.(msg.room, { joined: true });
          if (msg.room.players.length === 2) {
            const isHost = msg.room.players[0]?.id === this.selfId;
            void this.startPeer(isHost);
          }
        }
        break;
      case 'room_updated':
        if (msg.room) {
          this.room = msg.room;
          const hasPeerJoined = msg.peerJoined !== undefined && msg.peerJoined !== '';
          this.handlers.onRoom?.(
            msg.room,
            hasPeerJoined ? { peerJoined: msg.peerJoined } : undefined,
          );
          if (msg.room.players.length === 2 && !this.pc) {
            const isHost = msg.room.players[0]?.id === this.selfId;
            void this.startPeer(isHost);
          }
        }
        break;
      case 'peer_left':
        if (msg.room) {
          this.room = msg.room;
          this.closePeer();
          this.handlers.onPeerLeft?.(msg.room, msg.message);
        }
        break;
      case 'room_left':
        this.room = null;
        this.closePeer();
        this.handlers.onRoomLeft?.();
        break;
      case 'room_error':
        this.handlers.onError?.(msg.error ?? 'Could not join waiting room.');
        break;
      case 'quota_alert':
        if (msg.quota) this.handlers.onQuotaAlert?.(msg.quota);
        break;
      case 'match_start':
        if (msg.room) {
          this.room = msg.room;
          this.handlers.onMatchStart?.({
            room: msg.room,
            seed: msg.seed ?? Date.now(),
            matchDuration: msg.matchDuration ?? 120,
            startAt: msg.startAt ?? Date.now(),
          });
        }
        break;
      case 'rtc_signal':
        if (msg.signal) void this.handleRtcSignal(msg.signal);
        break;
      case 'game_event':
        if (msg.payload) this.handlers.onGameEvent?.(msg.payload);
        break;
      case 'chat':
        if (
          msg.text !== undefined &&
          msg.text !== '' &&
          msg.name !== undefined &&
          msg.name !== ''
        ) {
          this.handlers.onChat?.({
            fromId: msg.fromId ?? '',
            name: msg.name,
            text: msg.text,
            ts: msg.ts ?? Date.now(),
          });
        }
        break;
      case undefined:
      default:
        break;
    }
  }

  private async startPeer(isInitiator: boolean): Promise<void> {
    this.closePeer();
    if (typeof RTCPeerConnection === 'undefined') {
      this.setRtcState('fallback');
      return;
    }
    this.setRtcState('connecting');
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.pc = pc;

    pc.onicecandidate = (evt) => {
      if (evt.candidate) {
        this.sendWs({ type: 'rtc_signal', signal: { candidate: evt.candidate.toJSON() } });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        this.setRtcState('connected');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.setRtcState('fallback');
      }
    };

    if (isInitiator) {
      const dc = pc.createDataChannel('arcade-h2h', { ordered: true });
      this.bindDataChannel(dc);
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.sendWs({ type: 'rtc_signal', signal: { sdp: pc.localDescription } });
      } catch {
        this.setRtcState('fallback');
      }
    } else {
      pc.ondatachannel = (evt) => {
        this.bindDataChannel(evt.channel);
      };
    }
  }

  private bindDataChannel(dc: RTCDataChannel): void {
    this.dc = dc;
    dc.onopen = () => {
      this.setRtcState('connected');
    };
    dc.onclose = () => {
      if (this.room?.players.length === 2) {
        this.setRtcState('fallback');
      }
    };
    dc.onmessage = (evt) => {
      if (typeof evt.data !== 'string') return;
      try {
        const payload = JSON.parse(evt.data) as H2HGameEvent;
        this.handlers.onGameEvent?.(payload);
      } catch {
        /* ignore malformed packet */
      }
    };
  }

  private async handleRtcSignal(signal: {
    sdp?: RTCSessionDescriptionInit;
    candidate?: RTCIceCandidateInit;
  }): Promise<void> {
    if (!this.pc) {
      await this.startPeer(false);
    }
    const pc = this.pc;
    if (!pc) return;

    try {
      if (signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        if (signal.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.sendWs({ type: 'rtc_signal', signal: { sdp: pc.localDescription } });
        }
      } else if (signal.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    } catch {
      this.setRtcState('fallback');
    }
  }
}
