/**
 * Counts a visit to a game for the backoffice analytics: that the cabinet was opened, whether
 * the game was touched, how many rounds reached a final score, and how long someone was playing.
 *
 * Time only counts while the page is on screen and someone has tapped or pressed a key in the
 * last couple of minutes, so a phone left on the title screen doesn't rack up hours.
 * Nothing here is kept on the device: a visit made offline simply isn't counted.
 */
import { getPlayer } from './player';

/** No input for this long and the clock stops until the next tap. */
const IDLE_MS = 2 * 60_000;
/** While playing, the visit is sent at most this often (and always when the page is left). */
const SEND_EVERY_MS = 30_000;
const INPUTS = ['pointerdown', 'keydown', 'touchstart'] as const;

export interface Visit {
  /** The game reported a final score. */
  round: (score: number) => void;
}

export function trackVisit(slug: string, cabinet: HTMLIFrameElement | null): Visit {
  const id = crypto.randomUUID();
  let engaged = false;
  let rounds = 0;
  let best: number | null = null;
  let seconds = 0;
  let lastInput = Number.NEGATIVE_INFINITY;
  let sent = '';

  function send(): void {
    const body = JSON.stringify({
      id,
      game: slug,
      engaged,
      rounds,
      best,
      seconds: Math.round(seconds),
    });
    if (body === sent) return;
    sent = body;
    const token = getPlayer()?.token;
    // keepalive lets the last send finish after the page has gone.
    fetch('/api/plays', {
      method: 'POST',
      keepalive: true,
      headers: {
        'content-type': 'application/json',
        ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
      },
      body,
    }).catch(() => {
      // Offline or the arcade is down: try again with the next send.
      sent = '';
    });
  }

  function touched(): void {
    lastInput = Date.now();
    if (!engaged) {
      engaged = true;
      send();
    }
  }

  function listen(target: Window | null): void {
    if (target === null) return;
    for (const type of INPUTS)
      target.addEventListener(type, touched, { capture: true, passive: true });
  }

  // The game runs in a same-origin iframe, so its taps and keys can be heard from here.
  listen(window);
  const hearCabinet = (): void => {
    try {
      listen(cabinet?.contentWindow ?? null);
    } catch {
      /* not reachable: taps on the arcade page itself still count */
    }
  };
  cabinet?.addEventListener('load', hearCabinet);
  hearCabinet();

  let lastTick = Date.now();
  let lastSend = Date.now();
  setInterval(() => {
    const now = Date.now();
    // A sleeping phone can stall the timer for minutes: never count more than one tick's worth.
    const step = Math.min(now - lastTick, 5_000);
    lastTick = now;
    if (document.visibilityState === 'visible' && now - lastInput < IDLE_MS) {
      seconds += step / 1000;
    }
    if (now - lastSend >= SEND_EVERY_MS) {
      lastSend = now;
      send();
    }
  }, 1000);

  const leave = (): void => {
    if (document.visibilityState === 'hidden') send();
  };
  document.addEventListener('visibilitychange', leave);
  addEventListener('pagehide', send);
  send();

  return {
    round: (score) => {
      rounds += 1;
      best = Math.max(best ?? 0, score);
      lastInput = Date.now();
      engaged = true;
      send();
    },
  };
}
