/**
 * Cloudflare Worker entrypoint wrapping Astro's server handler and exporting the shared
 * `ArcadeH2HRoom` Durable Object used by multiplayer games in `src/games/engine/`.
 *
 * Routes:
 *   - `/api/h2h/ws`     -> WebSocket waiting-room + WebRTC signaling (per-game DO stub)
 *   - `/api/h2h/status` -> Free-plan daily quota & alert status JSON
 *   - Everything else   -> Astro SSR / static assets
 */

import astroWorker from '@astrojs/cloudflare/entrypoints/server';

export { ArcadeH2HRoom } from './games/engine/h2h-do';

interface H2HWorkerEnv extends Env {
  H2H_ROOM: DurableObjectNamespace;
}

export default {
  async fetch(request: Request, env: H2HWorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/h2h/ws' || url.pathname === '/api/h2h/status') {
      const gameParam = url.searchParams.get('game') ?? 'pineandco';
      const roomKey =
        gameParam
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '')
          .slice(0, 32) || 'pineandco';
      const id = env.H2H_ROOM.idFromName(roomKey);
      const stub = env.H2H_ROOM.get(id);
      return stub.fetch(request);
    }
    return astroWorker.fetch(request, env, ctx);
  },
};
