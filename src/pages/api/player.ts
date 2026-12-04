import type { APIRoute } from 'astro';

import { fail, json, readObject } from '../../lib/http';
import { cleanAvatar, cleanName, currentPlayer, savePlayer } from '../../lib/players';

/** Create a player (no token sent) or rename yourself (token sent). */
export const POST: APIRoute = async ({ request }) => {
  const body = await readObject(request);
  const name = typeof body?.['name'] === 'string' ? cleanName(body['name']) : null;
  if (name === null) return fail(400, 'Pick a name between 1 and 14 characters.');

  const result = await savePlayer(
    await currentPlayer(request),
    name,
    cleanAvatar(body?.['avatar']),
  );
  if (!result.ok) return fail(409, 'That name is taken. Try another!');
  return json({ player: result.player, token: result.token });
};
