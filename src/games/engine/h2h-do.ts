/**
 * Cloudflare SQLite-backed Durable Object for Adventure Arcade live head-to-head multiplayer
 * (`engine/h2h-do.ts`).
 *
 * Uses WebSocket Hibernation (`ctx.acceptWebSocket`) so idle waiting rooms consume effectively
 * zero GB-s duration on the Cloudflare Workers Free plan. Quota alerts flow through `src/lib/log.ts`:
 *   - 70% (`warning`)  -> `logRefused` (Workers Logs warning)
 *   - 85% (`critical`) -> `logFailed` (triggers Workers Issues alerting)
 *   - 95% (`paused`)   -> `logFailed` + HTTP 429 / WS close 1013 until 00:00 UTC reset
 */

import { DurableObject } from 'cloudflare:workers';

import { logFailed, logRefused } from '../../lib/log';
import type { H2HQuotaSnapshot } from './h2h-quota';
import { H2HRoomHub, type H2HPeerConnection } from './h2h-room';

function logQuotaAlert(level: 'warning' | 'critical' | 'paused', snap: H2HQuotaSnapshot): void {
  const fields = {
    day: snap.day,
    quotaLevel: level,
    billableRequests: snap.billableRequests,
    dailyLimit: snap.dailyLimit,
    percentUsed: snap.percentUsed,
    httpRequests: snap.httpRequests,
    wsMessages: snap.wsMessages,
    roomsCreated: snap.roomsCreated,
    activeConnections: snap.activeConnections,
    resetsAt: snap.resetsAt,
  };
  if (level === 'warning') {
    logRefused('h2h.quota.warning', fields);
  } else {
    logFailed(`h2h.quota.${level}`, fields);
  }
}

export class ArcadeH2HRoom extends DurableObject {
  private readonly hub: H2HRoomHub;
  private readonly peerIds = new WeakMap<WebSocket, string>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.hub = new H2HRoomHub({
      onAlert: logQuotaAlert,
    });
  }

  override fetch(request: Request): Response {
    const url = new URL(request.url);

    if (url.pathname.endsWith('/status')) {
      const snap = this.hub.getQuotaSnapshot();
      return Response.json(snap, {
        status: snap.canAcceptNew ? 200 : 429,
        headers: { 'cache-control': 'no-store' },
      });
    }

    const upgradeHeader = request.headers.get('upgrade');
    if (upgradeHeader?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const snap = this.hub.getQuotaSnapshot();
    if (!snap.canAcceptNew) {
      return Response.json(
        { error: snap.message, quota: snap },
        { status: 429, headers: { 'cache-control': 'no-store' } },
      );
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const id = crypto.randomUUID().slice(0, 12);

    this.ctx.acceptWebSocket(server);
    this.peerIds.set(server, id);

    const peer: H2HPeerConnection = {
      id,
      send: (data: string) => {
        server.send(data);
      },
      close: (code?: number, reason?: string) => {
        try {
          server.close(code, reason);
        } catch {
          /* socket already closed */
        }
      },
    };

    const result = this.hub.connectPeer(peer);
    if (!result.accepted) {
      return Response.json(
        { error: result.quota.message, quota: result.quota },
        { status: 429, headers: { 'cache-control': 'no-store' } },
      );
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    const id = this.peerIds.get(ws);
    if (id === undefined) return;
    if (typeof message !== 'string') return;
    this.hub.handleMessage(id, message);
  }

  override webSocketClose(ws: WebSocket): void {
    const id = this.peerIds.get(ws);
    if (id !== undefined) {
      this.hub.disconnectPeer(id);
    }
  }

  override webSocketError(ws: WebSocket): void {
    const id = this.peerIds.get(ws);
    if (id !== undefined) {
      this.hub.disconnectPeer(id);
    }
  }
}
