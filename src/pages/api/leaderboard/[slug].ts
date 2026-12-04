import type { APIRoute } from 'astro';

import { getGame } from '../../../lib/games';
import { fail, json } from '../../../lib/http';
import { getBoard } from '../../../lib/scores';

export const GET: APIRoute = async ({ params }) => {
  const game = await getGame(params['slug']);
  if (game?.phase !== 'live') return fail(404, 'No such game.');
  return json({ board: await getBoard(game.def.slug) });
};
