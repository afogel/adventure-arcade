import type { APIRoute } from 'astro';

import { fail, json, readObject } from '../../../lib/http';
import { INBOX_SIZE, cleanIds, getInbox, markRead } from '../../../lib/messages';
import { currentPlayer } from '../../../lib/players';

/** The signed-in player's messages, newest first: `{ messages, unread }`. */
export const GET: APIRoute = async ({ request }) => {
  const player = await currentPlayer(request);
  if (player === null) return fail(401, 'Save your name first.');
  const messages = await getInbox(player.id);
  return json({ messages, unread: messages.filter((message) => !message.read).length });
};

/** Marks messages as read: `{ read: [ids] }`. Answers with the inbox as it is now. */
export const POST: APIRoute = async ({ request }) => {
  const player = await currentPlayer(request);
  if (player === null) return fail(401, 'Save your name first.');
  const ids = cleanIds((await readObject(request))?.['read'], INBOX_SIZE);
  if (ids.length === 0) return fail(400, 'Nothing to mark as read.');
  await markRead(player.id, ids);
  const messages = await getInbox(player.id);
  return json({ messages, unread: messages.filter((message) => !message.read).length });
};
