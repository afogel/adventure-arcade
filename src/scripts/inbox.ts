/**
 * The player's messages, in the browser: fetched from the arcade, and kept on the device so the
 * envelope shows its count at once and the inbox can still be read with no signal.
 */
import { cleanInbox, type InboxItem } from '../lib/message-text';
import { pageLang, shellT } from '../i18n/shell';
import { asRecord, getPlayer } from './player';

export type { InboxItem } from '../lib/message-text';

const INBOX_KEY = 'arcade.inbox';
/** Fired when the inbox on this device changes. */
export const INBOX_EVENT = 'arcade:inbox';

/** The inbox as last seen on this device. Empty for anyone but the player it was fetched for. */
export function cachedInbox(): InboxItem[] {
  const player = getPlayer();
  if (player === null) return [];
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(INBOX_KEY) ?? 'null');
    const { playerId, messages } = asRecord(kept);
    return playerId === player.id ? cleanInbox(messages) : [];
  } catch {
    return [];
  }
}

function keep(playerId: string, messages: readonly InboxItem[]): void {
  try {
    localStorage.setItem(INBOX_KEY, JSON.stringify({ playerId, messages }));
  } catch {
    // Private mode or full storage: the inbox still works, it just isn't kept.
  }
  document.dispatchEvent(new CustomEvent(INBOX_EVENT));
}

async function ask(init: RequestInit, token: string): Promise<InboxItem[] | null> {
  try {
    const response = await fetch('/api/inbox', {
      ...init,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    });
    if (!response.ok) return null;
    const { messages } = asRecord(await response.json());
    return Array.isArray(messages) ? cleanInbox(messages) : null;
  } catch {
    // Offline, or an answer that wasn't JSON: the copy on the device stands.
    return null;
  }
}

/** Fetches the inbox. Null when it couldn't be (offline, no name saved): the kept copy stands. */
export async function refreshInbox(): Promise<InboxItem[] | null> {
  const player = getPlayer();
  if (player === null) return null;
  const messages = await ask({}, player.token);
  // The device may have become someone else (a link code) while the arcade was answering.
  if (messages !== null && getPlayer()?.id === player.id) keep(player.id, messages);
  return messages;
}

/**
 * Marks messages as read: on the device at once, so the count clears, then with the arcade.
 * With no signal the arcade isn't told, and they count as new again on the next fetch.
 */
export async function markRead(ids: readonly string[]): Promise<void> {
  const player = getPlayer();
  if (player === null || ids.length === 0) return;
  keep(
    player.id,
    cachedInbox().map((message) =>
      ids.includes(message.id) ? { ...message, read: true } : message,
    ),
  );
  const messages = await ask({ method: 'POST', body: JSON.stringify({ read: ids }) }, player.token);
  if (messages !== null && getPlayer()?.id === player.id) keep(player.id, messages);
}

/**
 * Sends the player's answer to a message. It goes to the arcade only. Gives back null once it
 * is sent (and in the inbox), or what to tell the player when it wasn't: nothing is queued.
 */
export async function sendReply(threadId: string, body: string): Promise<string | null> {
  const t = shellT(pageLang());
  const player = getPlayer();
  if (player === null) return t('Save your name first.');
  let response: Response;
  try {
    response = await fetch('/api/inbox/reply', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${player.token}` },
      body: JSON.stringify({ thread: threadId, body }),
    });
  } catch {
    return navigator.onLine
      ? t('Could not reach the arcade. Try again?')
      : t("You're offline. Try again once you're back online.");
  }
  try {
    const { messages, error } = asRecord(await response.json());
    if (!response.ok) return t(typeof error === 'string' ? error : 'Something went wrong.');
    if (Array.isArray(messages) && getPlayer()?.id === player.id) {
      keep(player.id, cleanInbox(messages));
    }
    return null;
  } catch {
    return response.ok ? null : t('Something went wrong.');
  }
}
