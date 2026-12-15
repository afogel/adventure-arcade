import type { APIRoute } from 'astro';

import { getGame } from '../../../lib/games';
import { fail, json, readObject } from '../../../lib/http';
import { currentPlayer } from '../../../lib/players';
import { cleanSave, getSave, putSave } from '../../../lib/saves';

/** The signed-in player's save for a game: `{ save }`, null when they have none. */
export const GET: APIRoute = async ({ params, request }) => {
  const player = await currentPlayer(request);
  if (player === null) return fail(401, 'Save your name first.');
  const game = await getGame(params['slug']);
  if (game?.phase !== 'live') return fail(404, 'No such game.');
  return json({ save: await getSave(player.id, game.def.slug) });
};

/**
 * Keeps the player's save for a game. Answers with the save that is kept now, which is another
 * device's when that one was saved later.
 */
export const PUT: APIRoute = async ({ params, request }) => {
  const player = await currentPlayer(request);
  if (player === null) return fail(401, 'Save your name first.');
  const game = await getGame(params['slug']);
  if (game?.phase !== 'live') return fail(404, 'No such game.');
  const save = cleanSave((await readObject(request))?.['save']);
  if (save === null) return fail(400, 'That save does not look right.');
  return json({ save: await putSave(player.id, game.def.slug, save) });
};
