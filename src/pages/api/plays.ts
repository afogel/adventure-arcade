import type { APIRoute } from 'astro';

import { getGame } from '../../lib/games';
import { fail, readObject } from '../../lib/http';
import { cleanPlayReport } from '../../lib/play-report';
import { recordPlay, type Place } from '../../lib/plays';
import { currentPlayer } from '../../lib/players';

/** Cloudflare's guess at where a request came from (the city and region can be missing). */
function placeOf(request: Request): Place {
  const cf: unknown = (request as Request & { cf?: unknown }).cf;
  const read = (field: string): string | null => {
    if (typeof cf !== 'object' || cf === null) return null;
    const value: unknown = (cf as Record<string, unknown>)[field];
    return typeof value === 'string' && value !== '' ? value.slice(0, 64) : null;
  };
  return { country: read('country'), region: read('region'), city: read('city') };
}

/** The cabinet page reports how a visit is going, for the backoffice analytics. */
export const POST: APIRoute = async ({ request, locals }) => {
  const body = await readObject(request);
  const slug = body?.['game'];
  const game = await getGame(typeof slug === 'string' ? slug : undefined);
  // Previews of unreleased games are the organisers testing: not counted.
  if (game?.phase !== 'live') return fail(404, 'That game is not open yet.');
  const report = cleanPlayReport(body, game.def.maxScore);
  if (report === null) return fail(400, 'That does not look like a visit.');
  const player = await currentPlayer(request);
  await recordPlay(
    { ...report, game: game.def.slug, lang: locals.lang },
    player?.id ?? null,
    placeOf(request),
  );
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
