/** How a game talks to the arcade around it, and the bits of its menus every game shares. */

/** A difficulty: its name and the multiplier applied to the final score. */
export interface Level {
  n: string;
  m: number;
}

/** Hands the final score to the arcade shell, which puts it on the leaderboard. */
export function reportScore(score: number): void {
  try {
    window.parent.postMessage({ type: 'arcade:score', score }, location.origin);
  } catch {
    /* not in the arcade: nothing to report to */
  }
}

/** The best score on this device, kept in localStorage under `key`. */
export function bestScore(key: string): { read: () => number; save: (score: number) => void } {
  return {
    read: () => {
      try {
        return Number(localStorage.getItem(key)) || 0;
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
      const level = levels[Number(button.dataset['level'])] ?? levels[0];
      if (level) pick(level);
    });
  }
}

/** "SPICY x1.5 (1200 x 1.5)": the line under the final score. */
export function levelLabel(level: Level, base?: number): string {
  const sum = base !== undefined && level.m > 1 ? ` (${String(base)} x ${String(level.m)})` : '';
  return `${level.n} x${String(level.m)}${sum}`;
}
