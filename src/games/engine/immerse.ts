/**
 * Giving a game the whole screen and the player's whole attention.
 *
 * A game to get lost in wants nothing on the screen but the place. `immersion` does what a
 * browser allows towards that, and does it from the player's tap on "begin" (browsers allow
 * none of it without one):
 *
 *  - takes the full screen, where a page can (Android, desktop). An iPhone gives a page no full
 *    screen: there only the arcade opened from the Home Screen has one, and `wantsHomeScreen`
 *    says when that is worth telling the player;
 *  - tells the arcade a visit is on, so it puts its own bar away (`reportPlaying`);
 *  - keeps the screen from dimming while the player stands and looks;
 *  - puts the game's own few buttons away once nothing has been touched for a while: the stage
 *    gets the class `quiet`, and the page's styles fade whatever should go. Any touch brings
 *    them back.
 */
import { reportPlaying } from './arcade';

/** True when the arcade was opened from the Home Screen (or is already full screen). */
export function isInstalled(): boolean {
  try {
    return (
      matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ||
      (navigator as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

/** True when a page here can ask for the full screen. */
export function canFillScreen(): boolean {
  return typeof document !== 'undefined' && 'requestFullscreen' in document.documentElement;
}

/**
 * True on a phone whose browser keeps its bars whatever a page does (an iPhone's), and where the
 * arcade isn't on the Home Screen yet: the one case where "add this to your Home Screen" gets
 * the player a full screen they can't have otherwise.
 */
export function wantsHomeScreen(): boolean {
  try {
    return !isInstalled() && !canFillScreen() && matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

export interface ImmersionOptions {
  /** Seconds without a touch before the stage goes `quiet`. Default 4. 0 = never. */
  idle?: number;
  /** Ask for the full screen on `enter`. Default: on phones and tablets only. */
  fullScreen?: boolean;
  /** Hold the full screen sideways, where the browser can (the page turns itself where not). */
  landscape?: boolean;
}

export interface Immersion {
  /** Call from the tap that begins or resumes a visit. */
  enter: () => void;
  /** Call when the visit is over or paused: the arcade's bar and the buttons come back. */
  leave: () => void;
  /** The player touched something: the buttons come back for a while. */
  stir: () => void;
  /** Call every frame with the seconds since the last. */
  update: (dt: number) => void;
  /** True while the buttons are put away. */
  readonly quiet: boolean;
}

interface WakeLock {
  release: () => Promise<void>;
}

export function immersion(stage: HTMLElement, options: ImmersionOptions = {}): Immersion {
  const idle = options.idle ?? 4;
  let inside = false;
  let still = 0;
  let quiet = false;
  let lock: WakeLock | null = null;

  const setQuiet = (now: boolean): void => {
    if (quiet === now) return;
    quiet = now;
    stage.classList.toggle('quiet', now);
  };

  const keepAwake = (): void => {
    const wake = (navigator as { wakeLock?: { request: (kind: 'screen') => Promise<WakeLock> } })
      .wakeLock;
    if (!wake || lock) return;
    try {
      void wake
        .request('screen')
        .then((held) => {
          if (inside) lock = held;
          else void held.release().catch(() => undefined);
        })
        .catch(() => undefined);
    } catch {
      /* the screen dims as it always did */
    }
  };

  const letSleep = (): void => {
    const held = lock;
    lock = null;
    if (held) void held.release().catch(() => undefined);
  };

  // the browser lets go of the screen when the page is hidden: take it again on coming back
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) lock = null;
      else if (inside) keepAwake();
    });
  }

  const fillScreen = (): void => {
    let wanted = options.fullScreen;
    try {
      wanted ??= matchMedia('(pointer: coarse)').matches;
    } catch {
      wanted ??= false;
    }
    if (!wanted || !canFillScreen() || document.fullscreenElement !== null) return;
    try {
      void document.documentElement
        .requestFullscreen({ navigationUI: 'hide' })
        .then(() => {
          if (options.landscape !== true || typeof screen === 'undefined') return undefined;
          // only some browsers can hold the screen sideways, and only once it is full
          const turn = screen.orientation as unknown as { lock?: (way: string) => Promise<void> };
          return turn.lock?.('landscape');
        })
        .catch(() => undefined);
    } catch {
      /* the page keeps the room it has */
    }
  };

  return {
    get quiet() {
      return quiet;
    },
    enter: () => {
      inside = true;
      still = 0;
      fillScreen();
      keepAwake();
      reportPlaying(true);
    },
    leave: () => {
      inside = false;
      setQuiet(false);
      letSleep();
      reportPlaying(false);
    },
    stir: () => {
      still = 0;
      setQuiet(false);
    },
    update: (dt) => {
      if (!inside || idle <= 0) return;
      still += dt;
      if (still >= idle) setQuiet(true);
    },
  };
}
