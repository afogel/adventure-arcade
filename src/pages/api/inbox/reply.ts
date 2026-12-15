import type { APIRoute } from 'astro';

import { fail, json, readObject } from '../../../lib/http';
import { REPLIES, countHit, overLimit } from '../../../lib/limits';
import { REPLY_MAX, cleanBody, getInbox, sendReply } from '../../../lib/messages';
import { currentPlayer } from '../../../lib/players';

/**
 * The signed-in player's answer to a message in their inbox: `{ thread, body }`. It goes to the
 * arcade only. Answers with the inbox as it is now.
 */
export const POST: APIRoute = async ({ request }) => {
  const player = await currentPlayer(request);
  if (player === null) return fail(401, 'Save your name first.');
  const data = await readObject(request);
  const thread = data?.['thread'];
  const body = cleanBody(data?.['body'], REPLY_MAX);
  if (typeof thread !== 'string' || body === null) {
    return fail(400, 'Write a reply of up to 500 characters.');
  }
  if (await overLimit(request, REPLIES)) {
    return fail(429, 'Lots of replies just now. Try again in a little while.');
  }
  if (!(await sendReply(player.id, thread, body))) return fail(404, 'That message is gone.');
  await countHit(request, REPLIES);
  const messages = await getInbox(player.id);
  return json({ messages, unread: messages.filter((message) => !message.read).length });
};
