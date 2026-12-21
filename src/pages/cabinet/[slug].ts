import type { APIRoute } from 'astro';
import { etags } from 'virtual:arcade-games';

import { gameSource } from '../../games/registry';
import { isAdmin } from '../../lib/admin';
import { getGame } from '../../lib/games';
import { PREVIEW_PARAM, verifyPreviewToken } from '../../lib/preview-links';

/** Whether the browser already holds this version of the game (its If-None-Match names it). */
function sameVersion(header: string | null, etag: string | undefined): boolean {
  if (header === null || etag === undefined) return false;
  const strip = (tag: string): string => tag.trim().replace(/^W\//u, '');
  return header.split(',').some((tag) => tag.trim() === '*' || strip(tag) === strip(etag));
}

/** Serves a game's HTML into the cabinet iframe. Unreleased games require the backoffice or a valid preview link. */
export const GET: APIRoute = async ({ params, cookies, request, url }) => {
  const game = await getGame(params['slug']);
  const source = game === undefined ? undefined : gameSource(game.def.slug);
  if (game === undefined || source === undefined) return new Response('Not found', { status: 404 });
  if (
    game.phase !== 'live' &&
    !(await isAdmin(cookies)) &&
    !(await verifyPreviewToken(game.def.slug, url.searchParams.get(PREVIEW_PARAM)))
  ) {
    return new Response('Not released yet', { status: 404 });
  }
  // A released game is a megabyte or two that only changes when it is rebuilt: the browser keeps
  // it, asks every time whether it is still current (so a game taken down stops being served),
  // and is told "not modified" unless it is not. Previews are never kept anywhere.
  const etag = game.phase === 'live' ? etags[game.def.slug] : undefined;
  if (etag !== undefined && sameVersion(request.headers.get('if-none-match'), etag)) {
    return new Response(null, { status: 304, headers: { 'cache-control': 'no-cache', etag } });
  }
  return new Response(source, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      ...(etag === undefined
        ? { 'cache-control': 'no-store' }
        : { 'cache-control': 'no-cache', etag }),
      // Released games are kept on the device for offline play; previews never are.
      ...(game.phase === 'live'
        ? {}
        : { 'x-arcade-offline': 'skip', 'referrer-policy': 'no-referrer' }),
      // Games are self-contained: no network, and only our own pages may frame them.
      'content-security-policy':
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; frame-ancestors 'self'",
    },
  });
};
