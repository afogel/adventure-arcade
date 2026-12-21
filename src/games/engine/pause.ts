/** Shared pause button, pause overlay, and return-to-arcade control for games. */

import { leaveGame, reportPlaying } from './arcade';

export interface PauseOptions {
  /** The HUD pause button. */
  button: HTMLButtonElement;
  /** The pause menu overlay. */
  overlay: HTMLElement;
  /** Button inside the pause overlay that resumes play. */
  resume: HTMLButtonElement;
  /** Button inside the pause overlay that leaves back to the arcade library. */
  leave: HTMLButtonElement;
  /** Whether the game is currently in a state that can be paused. */
  canPause: () => boolean;
  /** Optional hook called whenever paused state changes. */
  onChange?: (paused: boolean) => void;
  /** Call `reportPlaying(!paused)` on pause/resume. Defaults to `true`. */
  managePlaying?: boolean;
}

export interface PauseControl {
  readonly paused: boolean;
  setPaused: (now: boolean) => void;
  toggle: () => void;
  setAvailable: (available: boolean) => void;
}

/** Wires a pause button and pause overlay (resume + leave to library) to the arcade shell. */
export function createPause(options: PauseOptions): PauseControl {
  const managePlaying = options.managePlaying !== false;
  let paused = false;

  const setPaused = (now: boolean): void => {
    if (now === paused || (now && !options.canPause())) return;
    paused = now;
    options.overlay.hidden = !now;
    if (managePlaying) reportPlaying(!now);
    options.onChange?.(now);
    if (now) options.resume.focus();
  };

  options.button.addEventListener('click', (event) => {
    event.stopPropagation();
    setPaused(true);
  });

  options.resume.addEventListener('click', (event) => {
    event.stopPropagation();
    setPaused(false);
  });

  options.leave.addEventListener('click', (event) => {
    event.stopPropagation();
    leaveGame();
  });

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) setPaused(true);
    });
  }

  return {
    get paused() {
      return paused;
    },
    setPaused,
    toggle: () => {
      setPaused(!paused);
    },
    setAvailable: (available) => {
      options.button.hidden = !available;
      if (!available && paused) {
        paused = false;
        options.overlay.hidden = true;
      }
    },
  };
}
