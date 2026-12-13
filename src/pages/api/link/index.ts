import type { APIRoute } from 'astro';

import { fail, json } from '../../../lib/http';
import { createLinkCode, currentPlayer } from '../../../lib/players';

/** A short code to type on another device to play there as the same player. */
export const POST: APIRoute = async ({ request }) => {
  const player = await currentPlayer(request);
  if (player === null) return fail(401, 'Save your name first.');
  return json(await createLinkCode(player.id));
};
