import type { APIRoute } from 'astro';

import { fail, json, readObject } from '../../../lib/http';
import { WRONG_CODES, countHit, overLimit } from '../../../lib/limits';
import { claimLinkCode, cleanCode, currentPlayer } from '../../../lib/players';

/** Uses a code: this device plays as the code's player, bringing its own scores along. */
export const POST: APIRoute = async ({ request }) => {
  if (await overLimit(request, WRONG_CODES)) {
    return fail(429, 'Too many wrong codes. Wait a few minutes and try again.');
  }
  const code = cleanCode((await readObject(request))?.['code']);
  const result = code === null ? null : await claimLinkCode(code, await currentPlayer(request));
  if (result === null) {
    await countHit(request, WRONG_CODES);
    return fail(404, "That code didn't work. Codes last 10 minutes.");
  }
  return json(result);
};
