import type { APIRoute } from 'astro';

import { getGame } from '../../lib/games';
import { fail, json, readObject } from '../../lib/http';
import { currentPlayer } from '../../lib/players';
import { submitScore } from '../../lib/scores';

export const POST: APIRoute = async ({ request }) => {
  const player = await currentPlayer(request);
  if (player === null) return fail(401, 'Save your name first.');

  const body = await readObject(request);
  const slug = body?.['game'];
  const score = body?.['score'];
  const game = await getGame(typeof slug === 'string' ? slug : undefined);
  if (game?.phase !== 'live') return fail(404, 'That game is not open yet.');
  if (
    typeof score !== 'number' ||
    !Number.isSafeInteger(score) ||
    score < 0 ||
    score > game.def.maxScore
  ) {
    return fail(400, 'That score does not look right.');
  }

  return json(await submitScore(game.def.slug, player.id, score));
};
