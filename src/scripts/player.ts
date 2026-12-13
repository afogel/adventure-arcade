import type { BoardEntry, SubmitResult } from '../lib/scores';
import { pageLang, shellT } from '../i18n/shell';

/** The player saved on this device. There are no accounts: the token is the whole identity. */
export interface StoredPlayer {
  id: string;
  name: string;
  avatar: string;
  token: string;
}

const PLAYER_KEY = 'arcade.player';
const BESTS_KEY = 'arcade.bests';
const QUEUE_KEY = 'arcade.queue';
export const PLAYER_EVENT = 'arcade:player';
export const OPEN_EVENT = 'arcade:open-profile';
/** Fired after queued scores reach the arcade (detail: how many) or the queue changes. */
export const SYNC_EVENT = 'arcade:sync';

/** Narrows anything that came from JSON to a plain record (empty if it isn't an object). */
export function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return {};
  return Object.fromEntries(Object.entries(value));
}

function read(key: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return asRecord(parsed);
  } catch {
    return {};
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: the arcade still works, it just won't remember.
  }
}

export function getPlayer(): StoredPlayer | null {
  const { id, name, avatar, token } = read(PLAYER_KEY);
  if (
    typeof id !== 'string' ||
    typeof name !== 'string' ||
    typeof avatar !== 'string' ||
    typeof token !== 'string'
  ) {
    return null;
  }
  return { id, name, avatar, token };
}

/** Best scores made on this device, kept so they can be posted once a name is saved. */
export function getBests(): Map<string, number> {
  const bests = new Map<string, number>();
  for (const [slug, score] of Object.entries(read(BESTS_KEY))) {
    if (typeof score === 'number') bests.set(slug, score);
  }
  return bests;
}

export function rememberBest(slug: string, score: number): void {
  const bests = getBests();
  if (score > (bests.get(slug) ?? 0)) {
    bests.set(slug, score);
    write(BESTS_KEY, Object.fromEntries(bests));
  }
}

async function post(path: string, body: unknown, token: string | null): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
}

function isBoard(value: unknown): value is BoardEntry[] {
  return Array.isArray(value);
}

/** A score made while signed in, waiting on this device until it reaches the arcade. */
export interface QueuedScore {
  ref: string;
  slug: string;
  score: number;
  playedAt: string;
}

export function getQueue(): QueuedScore[] {
  const { items } = read(QUEUE_KEY);
  if (!Array.isArray(items)) return [];
  return items.flatMap((item: unknown) => {
    const { ref, slug, score, playedAt } = asRecord(item);
    return typeof ref === 'string' &&
      typeof slug === 'string' &&
      typeof score === 'number' &&
      typeof playedAt === 'string'
      ? [{ ref, slug, score, playedAt }]
      : [];
  });
}

function writeQueue(items: readonly QueuedScore[]): void {
  write(QUEUE_KEY, { items });
}

function dropFromQueue(ref: string): void {
  writeQueue(getQueue().filter((item) => item.ref !== ref));
}

/** Keeps a score on the device first, so it survives no signal, a closed tab or a flat battery. */
export function queueScore(slug: string, score: number): QueuedScore {
  const item = { ref: crypto.randomUUID(), slug, score, playedAt: new Date().toISOString() };
  writeQueue([...getQueue(), item]);
  document.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: 0 }));
  return item;
}

/** `offline`: couldn't reach the arcade, try later. `rejected`: the arcade said no for good. */
type SendResult = SubmitResult | 'offline' | 'rejected';

async function send(item: QueuedScore, token: string): Promise<SendResult> {
  let response: Response;
  try {
    response = await post('/api/scores', { game: item.slug, ...item }, token);
  } catch {
    return 'offline';
  }
  // 4xx: unknown game, retired game, bad score or a removed player. Retrying won't help.
  if (response.status >= 400 && response.status < 500) return 'rejected';
  if (!response.ok) return 'offline';
  try {
    const { kind, rank, best, board } = asRecord(await response.json());
    if (
      (kind !== 'play' && kind !== 'first' && kind !== 'best' && kind !== 'crown') ||
      typeof rank !== 'number' ||
      typeof best !== 'number' ||
      !isBoard(board)
    ) {
      return 'offline';
    }
    return { kind, rank, best, board };
  } catch {
    return 'offline';
  }
}

let flushing: Promise<Map<string, SendResult>> | null = null;

/**
 * Sends every queued score, oldest first, stopping at the first one that can't get through.
 * Returns what happened to each score that was tried, by its ref.
 */
export async function flushQueue(): Promise<Map<string, SendResult>> {
  flushing ??= (async () => {
    const results = new Map<string, SendResult>();
    const token = getPlayer()?.token;
    if (token === undefined) return results;
    let sent = 0;
    for (const item of getQueue()) {
      const result = await send(item, token);
      results.set(item.ref, result);
      if (result === 'offline') break;
      dropFromQueue(item.ref);
      if (result !== 'rejected') sent += 1;
    }
    document.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: sent }));
    return results;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Queues a score and tries to send it straight away. */
export async function postScore(slug: string, score: number): Promise<SendResult> {
  if (getPlayer() === null) return 'rejected';
  const item = queueScore(slug, score);
  const results = await flushQueue();
  return results.get(item.ref) ?? 'offline';
}

export async function fetchBoard(slug: string): Promise<BoardEntry[] | null> {
  try {
    const response = await fetch(`/api/leaderboard/${slug}`);
    if (!response.ok) return null;
    const data: unknown = await response.json();
    const { board } = asRecord(data);
    return isBoard(board) ? board : null;
  } catch {
    return null;
  }
}

/** The page's words for the arcade's messages (the API answers in English). */
function t(english: string): string {
  return shellT(pageLang())(english);
}

/** Creates the player (first time) or renames them. Returns an error message to show, or null. */
export async function saveProfile(name: string, avatar: string): Promise<string | null> {
  const existing = getPlayer();
  let data: Record<string, unknown>;
  try {
    const response = await post('/api/player', { name, avatar }, existing?.token ?? null);
    const body: unknown = await response.json();
    data = asRecord(body);
    if (!response.ok) {
      return t(typeof data['error'] === 'string' ? data['error'] : 'Something went wrong.');
    }
  } catch {
    return navigator.onLine
      ? t('Could not reach the arcade. Try again?')
      : t("You're offline. Save your name once you're back online; your scores are kept.");
  }

  const saved = asRecord(data['player']);
  const token = typeof data['token'] === 'string' ? data['token'] : existing?.token;
  if (
    typeof saved['id'] !== 'string' ||
    typeof saved['name'] !== 'string' ||
    typeof saved['avatar'] !== 'string' ||
    token === undefined
  ) {
    return t('Something went wrong.');
  }
  write(PLAYER_KEY, { id: saved['id'], name: saved['name'], avatar: saved['avatar'], token });

  if (existing === null) {
    // First time on the board: bring along the scores already made on this device.
    for (const [slug, score] of getBests()) queueScore(slug, score);
    await flushQueue();
  }
  document.dispatchEvent(new CustomEvent(PLAYER_EVENT));
  return null;
}

function savePlayerLocally(player: Record<string, unknown>, token: string): StoredPlayer | null {
  const { id, name, avatar } = player;
  if (typeof id !== 'string' || typeof name !== 'string' || typeof avatar !== 'string') return null;
  const stored = { id, name, avatar, token };
  write(PLAYER_KEY, stored);
  return stored;
}

/**
 * Checks this device's player with the arcade: picks up a new name if they were merged into
 * another player elsewhere, and forgets a player that was removed, so the badge asks again
 * instead of quietly losing every score. Offline, nothing changes.
 */
export async function refreshPlayer(): Promise<void> {
  const existing = getPlayer();
  if (existing === null) return;
  let response: Response;
  try {
    response = await fetch('/api/player', {
      headers: { authorization: `Bearer ${existing.token}` },
    });
  } catch {
    return;
  }
  if (response.status === 401) {
    try {
      localStorage.removeItem(PLAYER_KEY);
    } catch {
      /* storage is off: nothing was kept anyway */
    }
    document.dispatchEvent(new CustomEvent(PLAYER_EVENT));
    return;
  }
  if (!response.ok) return;
  try {
    const player = asRecord(asRecord(await response.json())['player']);
    if (
      player['id'] !== existing.id ||
      player['name'] !== existing.name ||
      player['avatar'] !== existing.avatar
    ) {
      if (savePlayerLocally(player, existing.token) !== null) {
        document.dispatchEvent(new CustomEvent(PLAYER_EVENT));
      }
    }
  } catch {
    /* a garbled answer: try again next visit */
  }
}

/** The arcade's error message, in the page's words, or a fallback for a lost connection. */
async function problem(response: Response | null): Promise<string> {
  if (response === null) {
    return navigator.onLine
      ? t('Could not reach the arcade. Try again?')
      : t("You're offline. Try again once you're back online.");
  }
  try {
    const { error } = asRecord(await response.json());
    return t(typeof error === 'string' ? error : 'Something went wrong.');
  } catch {
    return t('Something went wrong.');
  }
}

async function tryPost(
  path: string,
  body: unknown,
  token: string | null,
): Promise<Response | null> {
  try {
    return await post(path, body, token);
  } catch {
    return null;
  }
}

/** A code to type on another device. */
export async function makeLinkCode(): Promise<{ code: string; expiresAt: string } | string> {
  const token = getPlayer()?.token;
  if (token === undefined) return t('Save your name first.');
  const response = await tryPost('/api/link', {}, token);
  if (response?.ok !== true) return problem(response);
  const { code, expiresAt } = asRecord(await response.json());
  return typeof code === 'string' && typeof expiresAt === 'string'
    ? { code, expiresAt }
    : t('Something went wrong.');
}

export interface LinkTarget {
  name: string;
  avatar: string;
  /** Already this device's player: nothing to merge. */
  same: boolean;
}

/** Whose code it is, before using it. Returns an error message to show if it didn't work. */
export async function checkLinkCode(code: string): Promise<LinkTarget | string> {
  const response = await tryPost('/api/link/check', { code }, null);
  if (response?.ok !== true) return problem(response);
  const { id, name, avatar } = asRecord(asRecord(await response.json())['player']);
  if (typeof id !== 'string' || typeof name !== 'string' || typeof avatar !== 'string') {
    return t('Something went wrong.');
  }
  return { name, avatar, same: getPlayer()?.id === id };
}

/**
 * Uses a code: this device plays as that player from now on. Whatever this device had (a
 * different name, or scores made before any name was saved) goes along. Returns an error, or null.
 */
export async function useLinkCode(code: string): Promise<string | null> {
  const existing = getPlayer();
  const response = await tryPost('/api/link/claim', { code }, existing?.token ?? null);
  if (response?.ok !== true) return problem(response);
  const data = asRecord(await response.json());
  const token = data['token'];
  if (typeof token !== 'string' || savePlayerLocally(asRecord(data['player']), token) === null) {
    return t('Something went wrong.');
  }
  if (existing === null) {
    // Scores made here before any name was saved: bring them along, as a first save would.
    for (const [slug, score] of getBests()) queueScore(slug, score);
  }
  await flushQueue();
  document.dispatchEvent(new CustomEvent(PLAYER_EVENT));
  return null;
}

export function openProfile(): void {
  document.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

/** Marks the rows that belong to the player on this device. */
export function highlightMe(root: Document | HTMLElement = document): void {
  const me = getPlayer()?.id;
  for (const row of root.querySelectorAll<HTMLElement>('[data-player]')) {
    row.classList.toggle('me', row.dataset['player'] === me);
  }
}

export function renderBoard(list: HTMLOListElement, board: readonly BoardEntry[]): void {
  const rows = board.map((entry, index) => {
    const row = document.createElement('li');
    row.dataset['player'] = entry.playerId;
    const cells: [string, string][] = [
      ['rank', index === 0 ? '👑' : `#${String(index + 1)}`],
      ['avatar', entry.avatar],
      ['name', entry.name],
      ['score', entry.score.toLocaleString('en-US')],
    ];
    for (const [className, text] of cells) {
      const cell = document.createElement('span');
      cell.className = className;
      cell.textContent = text;
      row.appendChild(cell);
    }
    return row;
  });
  list.replaceChildren(...rows);
  list.hidden = rows.length === 0;
  highlightMe(list);
}
