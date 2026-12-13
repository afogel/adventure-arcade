import type { APIRoute } from 'astro';

import { getGame } from '../../lib/games';
import { fail, readObject } from '../../lib/http';
import { cleanPlayReport } from '../../lib/play-report';
import { recordPlay } from '../../lib/plays';
import { currentPlayer } from '../../lib/players';

/** The cabinet page reports how a visit is going, for the backoffice analytics. */
export const POST: APIRoute = async ({ request }) => {
  const body = await readObject(request);
  const slug = body?.['game'];
  const game = await getGame(typeof slug === 'string' ? slug : undefined);
  // Previews of unreleased games are the organisers testing: not counted.
  if (game?.phase !== 'live') return fail(404, 'That game is not open yet.');
  const report = cleanPlayReport(body, game.def.maxScore);
  if (report === null) return fail(400, 'That does not look like a visit.');
  const player = await currentPlayer(request);
  await recordPlay({ ...report, game: game.def.slug }, player?.id ?? null);
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
