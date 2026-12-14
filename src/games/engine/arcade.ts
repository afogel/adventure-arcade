/** How a game talks to the arcade around it, and the bits of its menus every game shares. */

import { describeFailure } from '../../scripts/report';

/** A difficulty: its name and the multiplier applied to the final score. */
export interface Level {
  n: string;
  m: number;
}

/** Sends a message to the arcade shell around the game (nothing, when there isn't one). */
function tellArcade(message: Record<string, unknown>): void {
  try {
    window.parent.postMessage(message, location.origin);
  } catch {
    /* not in the arcade: nothing to report to */
  }
}

/** At most this many crashes are passed on from one game load (a broken frame loop throws
 * sixty times a second). */
const MAX_CRASHES = 5;

/**
 * Passes anything the game throws and nothing catches to the arcade shell, which reports it
 * (scripts/report.ts) and counts it against the visit for the backoffice analytics. Runs as soon
 * as a game loads this module, so every game is covered without doing anything.
 */
function watchCrashes(): void {
  if (typeof addEventListener !== 'function') return;
  let passed = 0;
  const crashed = (event: ErrorEvent | PromiseRejectionEvent): void => {
    if (passed >= MAX_CRASHES) return;
    passed += 1;
    tellArcade({ type: 'arcade:error', ...describeFailure(event) });
  };
  addEventListener('error', crashed);
  addEventListener('unhandledrejection', crashed);
}
watchCrashes();

/** Hands the final score to the arcade shell, which puts it on the leaderboard. */
export function reportScore(score: number): void {
  tellArcade({ type: 'arcade:score', score });
}

/**
 * Tells the arcade that a round is being played, or has stopped. While one is, the arcade puts
 * away its own buttons on a phone and makes the back gesture ask twice, so that hammering the
 * controls can't leave the game.
 */
export function reportPlaying(playing: boolean): void {
  tellArcade({ type: 'arcade:playing', playing });
}

/**
 * Asks the arcade to take the player back to where they came from (the library). Does nothing
 * when the game is opened on its own.
 */
export function leaveGame(): void {
  tellArcade({ type: 'arcade:leave' });
}

/**
 * Tells the arcade how far this round has got, for the backoffice analytics: `stage` stages
 * cleared out of `of`. Call it each time a stage is cleared. Nothing a player sees changes.
 */
export function reportProgress(stage: number, of: number): void {
  tellArcade({ type: 'arcade:progress', stage, of });
}

/**
 * Something small kept on this device in localStorage under `key`, as JSON. `read` gives back
 * what was saved, or null when nothing was, when it can't be read (private mode) or when storage
 * is off. What comes back is `unknown`: it may be from an older version of the game or have been
 * edited by hand, so check it before using it. A value saved long ago as plain words rather than
 * JSON (`him`) comes back as that string. `save` quietly does nothing when storage is off.
 */
export function stored(key: string): { read: () => unknown; save: (value: unknown) => void } {
  return {
    read: () => {
      let kept: string | null;
      try {
        kept = localStorage.getItem(key);
      } catch {
        return null;
      }
      if (kept === null) return null;
      try {
        return JSON.parse(kept) as unknown;
      } catch {
        return kept;
      }
    },
    save: (value) => {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* private mode: it lasts as long as the page */
      }
    },
  };
}

/** What is kept under `key`, as a score: null when nothing is, 0 when it isn't a number. */
function keptScore(key: string): number | null {
  const kept = localStorage.getItem(key);
  return kept === null ? null : Number(kept) || 0;
}

/**
 * The best score on this device, kept in localStorage under `key` (by convention
 * `<slug>.best`).
 *
 * `legacyKeys` are names the game used to keep its best under. While nothing is kept under
 * `key`, `read` looks under each of them in turn, and moves the first score it finds over to
 * `key`, so a game can be given a new key without anyone losing their best.
 */
export function bestScore(
  key: string,
  legacyKeys: readonly string[] = [],
): { read: () => number; save: (score: number) => void } {
  return {
    read: () => {
      try {
        const kept = keptScore(key);
        if (kept !== null) return kept;
        for (const old of legacyKeys) {
          const before = keptScore(old);
          if (before === null) continue;
          try {
            localStorage.setItem(key, String(before));
            localStorage.removeItem(old);
          } catch {
            /* storage is full: the score stays under its old name, and is found there next time */
          }
          return before;
        }
        return 0;
      } catch {
        return 0;
      }
    },
    save: (score) => {
      try {
        localStorage.setItem(key, String(score));
      } catch {
        /* private mode: best is just not kept */
      }
    },
  };
}

/** Calls `pick` with the chosen level when one of the `.lvl[data-level]` buttons is pressed. */
export function onLevelPick<L extends Level>(levels: readonly L[], pick: (level: L) => void): void {
  for (const button of document.querySelectorAll<HTMLElement>('.lvl')) {
    button.addEventListener('click', () => {
      const index = Number(button.dataset['level']);
      const level = levels[index] ?? levels[0];
      if (!level) return;
      // For the backoffice analytics: which difficulty people choose.
      tellArcade({ type: 'arcade:level', level: levels[index] ? index : 0, name: level.n });
      pick(level);
    });
  }
}

/** "SPICY x1.5 (1200 x 1.5)": the line under the final score. */
export function levelLabel(level: Level, base?: number): string {
  const sum = base !== undefined && level.m > 1 ? ` (${String(base)} x ${String(level.m)})` : '';
  return `${level.n} x${String(level.m)}${sum}`;
}
