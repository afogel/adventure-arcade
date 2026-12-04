import type { APIRoute } from 'astro';

import { gameSource } from '../../games/registry';
import { isAdmin } from '../../lib/admin';
import { getGame } from '../../lib/games';

/** Serves a game's HTML into the cabinet iframe. Unreleased games are only served to the backoffice. */
export const GET: APIRoute = async ({ params, cookies }) => {
  const game = await getGame(params['slug']);
  const source = game === undefined ? undefined : gameSource(game.def.slug);
  if (game === undefined || source === undefined) return new Response('Not found', { status: 404 });
  if (game.phase !== 'live' && !(await isAdmin(cookies))) {
    return new Response('Not released yet', { status: 404 });
  }
  return new Response(source, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      // Released games are kept on the device for offline play; previews never are.
      ...(game.phase === 'live' ? {} : { 'x-arcade-offline': 'skip' }),
      // Games are self-contained: no network, and only our own pages may frame them.
      'content-security-policy':
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; frame-ancestors 'self'",
    },
  });
};
