/**
 * Keeping a long game: where the player has got to, on this device and on their others.
 *
 * A game that takes more than one sitting keeps its state in a save slot. `save` writes it to
 * the device at once, so nothing is lost when the phone is put down, and a moment later hands
 * it to the arcade around the game, which keeps it with the player's name (if they have saved
 * one) so that their other devices can pick it up. `sync` asks the arcade for that copy when
 * the game opens: whichever of the two was saved last is the one to carry on from.
 *
 * The game itself never talks to the network. Offline, or with no name saved, the copy on the
 * device is all there is, and the arcade sends it on when it can.
 */
import { stored } from './arcade';

/** A kept game. */
export interface Saved {
  /** The version of the game's own save format, so an old save can be told from a new one. */
  v: number;
  /** When it was saved, as an ISO time. */
  at: string;
  /** How far through the game it is, 0..1: breaks a tie, and the arcade can show it. */
  progress: number;
  /** The game's state: whatever it gave to `save`. Check it before trusting it. */
  data: unknown;
}

/** A save can be no bigger than this many characters of JSON: the arcade refuses more. */
export const MAX_SAVE_SIZE = 32_000;

/** Milliseconds between one ask for the arcade's save and the next, until it answers. */
const ASK_EVERY = 600;

/** `value` as a save, or null if it isn't one. */
export function asSaved(value: unknown): Saved | null {
  if (typeof value !== 'object' || value === null) return null;
  const { v, at, progress, data } = value as Record<string, unknown>;
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at))) return null;
  if (data === undefined) return null;
  return {
    v,
    at,
    progress: typeof progress === 'number' && Number.isFinite(progress) ? progress : 0,
    data,
  };
}

/**
 * Which of two saves to carry on from: the one saved last, and of two saved at the same moment
 * the one that is further on. A save from a newer version of the game than `version` can't be
 * read by this one and never wins. Null when neither will do.
 */
export function laterSave(a: Saved | null, b: Saved | null, version: number): Saved | null {
  const usable = [a, b].filter((one): one is Saved => one !== null && one.v <= version);
  const [first, second] = usable;
  if (!first) return null;
  if (!second) return first;
  const gap = Date.parse(first.at) - Date.parse(second.at);
  if (gap !== 0) return gap > 0 ? first : second;
  return second.progress > first.progress ? second : first;
}

export interface SaveOptions {
  /** The version of the game's save format. Raise it when the shape of the data changes. */
  version: number;
  /** Seconds after a save before it is handed to the arcade (a burst of saves goes as one). */
  delay?: number;
  /** Seconds to wait for the arcade's copy before carrying on without it. Default 4. */
  patience?: number;
  /** The time now, in ms. For tests. */
  now?: () => number;
}

export interface SaveSlot {
  /** The save on this device, or null when there is none this version can read. */
  load: () => Saved | null;
  /** Keeps `data` on the device now, and with the arcade shortly. */
  save: (data: unknown, progress?: number) => void;
  /**
   * Asks the arcade for the save kept with the player's name. Resolves with that save when it
   * is the one to carry on from (it is then also the one on this device), and with null when
   * the device's own is, or the arcade has none or doesn't answer.
   */
  sync: () => Promise<Saved | null>;
  /** Hands the latest save to the arcade now, if one is waiting. */
  flush: () => void;
  /** Forgets the save on the device (the arcade is told: a new game starts everywhere). */
  clear: () => void;
}

function tellArcade(message: Record<string, unknown>): void {
  try {
    window.parent.postMessage(message, location.origin);
  } catch {
    /* not in the arcade: the device's copy is the only one */
  }
}

/** The save slot for the game `slug`, kept on the device under `<slug>.save`. */
export function saveSlot(slug: string, options: SaveOptions): SaveSlot {
  const kept = stored(`${slug}.save`);
  const now = options.now ?? ((): number => Date.now());
  const delay = (options.delay ?? 1.5) * 1000;
  const patience = (options.patience ?? 4) * 1000;
  let waiting: Saved | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let asks = 0;

  const load = (): Saved | null => laterSave(asSaved(kept.read()), null, options.version);

  const flush = (): void => {
    clearTimeout(timer);
    timer = undefined;
    if (!waiting) return;
    tellArcade({ type: 'arcade:save', save: waiting });
    waiting = null;
  };

  const put = (data: unknown, progress: number): void => {
    const saved: Saved = { v: options.version, at: new Date(now()).toISOString(), progress, data };
    kept.save(saved);
    waiting = saved;
    timer ??= setTimeout(flush, delay);
  };

  // a phone put in a pocket may never come back to this page: hand the save over on the way out
  if (typeof addEventListener === 'function') {
    addEventListener('pagehide', flush);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) flush();
      });
    }
  }

  return {
    load,
    save: (data, progress = 0) => {
      put(data, progress);
    },
    flush,
    clear: () => {
      put(null, 0);
      flush();
    },
    sync: () =>
      new Promise((resolve) => {
        if (typeof addEventListener !== 'function') {
          resolve(null);
          return;
        }
        asks += 1;
        const ask = `${slug}-${String(asks)}`;
        let done = false;
        let again: ReturnType<typeof setTimeout> | undefined;
        const finish = (remote: Saved | null): void => {
          if (done) return;
          done = true;
          clearTimeout(giveUp);
          clearTimeout(again);
          removeEventListener('message', heard);
          const local = load();
          const winner = laterSave(local, remote, options.version);
          if (winner === null || winner !== remote) {
            resolve(null);
            return;
          }
          kept.save(remote);
          resolve(remote);
        };
        const heard = (event: MessageEvent<unknown>): void => {
          if (event.origin !== location.origin || event.source !== window.parent) return;
          const message = event.data as Record<string, unknown> | null;
          if (message?.['type'] !== 'arcade:saved' || message['ask'] !== ask) return;
          finish(asSaved(message['save']));
        };
        // The page around the game may not be listening yet when the game first asks (a game
        // kept on the device opens faster than the arcade around it), so it asks a few times.
        const askAgain = (tries: number): void => {
          if (done) return;
          tellArcade({ type: 'arcade:load', ask });
          if (tries > 1) again = setTimeout(askAgain, ASK_EVERY, tries - 1);
        };
        const giveUp = setTimeout(() => {
          finish(null);
        }, patience);
        addEventListener('message', heard);
        askAgain(Math.max(1, Math.floor(patience / ASK_EVERY)));
      }),
  };
}
