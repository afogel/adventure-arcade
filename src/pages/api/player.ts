import type { APIRoute } from 'astro';

import { fail, json, readObject } from '../../lib/http';
import { NEW_NAMES, countHit, overLimit } from '../../lib/limits';
import { cleanAvatar, cleanName, currentPlayer, savePlayer } from '../../lib/players';

/** Create a player (no token sent) or rename yourself (token sent). */
export const POST: APIRoute = async ({ request }) => {
  const body = await readObject(request);
  const name = typeof body?.['name'] === 'string' ? cleanName(body['name']) : null;
  if (name === null) return fail(400, 'Pick a name between 1 and 14 characters.');

  const existing = await currentPlayer(request);
  if (existing === null && (await overLimit(request, NEW_NAMES))) {
    return fail(429, 'Lots of new names from here just now. Try again in a little while.');
  }
  const result = await savePlayer(existing, name, cleanAvatar(body?.['avatar']));
  if (!result.ok) return fail(409, 'That name is taken. Try another!');
  if (existing === null) await countHit(request, NEW_NAMES);
  return json({ player: result.player, token: result.token });
};

/** Who this device plays as now (it may have been merged into another player elsewhere). */
export const GET: APIRoute = async ({ request }) => {
  const player = await currentPlayer(request);
  if (player === null) return fail(401, 'Save your name first.');
  return json({ player });
};
