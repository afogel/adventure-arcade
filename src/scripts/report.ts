/**
 * Tells the arcade when something goes wrong on this device that the server can't see by
 * itself: a game or page that crashed, or an action that failed in a strange way (a garbled
 * answer, a score that never got through). Reports go to /api/client-errors and from there to
 * the Cloudflare logs. Nothing here changes what the player sees, and a report that can't be
 * sent (offline) is simply dropped.
 */

/** At most this many reports from one page, so a game crashing every frame sends a few, not
 * thousands. */
const MAX_REPORTS = 5;
let sent = 0;
const seen = new Set<string>();

export interface ErrorReport {
  kind: 'crash' | 'action';
  /** A crash: the game's slug, or `shell`. An action: its name, e.g. `score.save`. */
  where: string;
  message: string;
  source?: string | null;
  line?: number | null;
  column?: number | null;
  stack?: string | null;
}

export function reportError(report: ErrorReport): void {
  // The same failure twice in one page is one report.
  const key = `${report.kind}|${report.where}|${report.message}|${String(report.line ?? '')}`;
  if (seen.has(key) || sent >= MAX_REPORTS) return;
  seen.add(key);
  sent += 1;
  try {
    void fetch('/api/client-errors', {
      method: 'POST',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...report, page: location.pathname }),
    }).catch(() => undefined);
  } catch {
    /* nowhere to send it: never let reporting break anything */
  }
}

/** What an uncaught error or rejected promise says, its stack, and where it was thrown. */
export function describeFailure(event: ErrorEvent | PromiseRejectionEvent): {
  message: string;
  stack: string | null;
  source: string | null;
  line: number | null;
  column: number | null;
} {
  const reason: unknown = 'reason' in event ? event.reason : event.error;
  const error = reason instanceof Error ? reason : null;
  const message =
    error !== null
      ? `${error.name}: ${error.message}`
      : 'message' in event && event.message !== ''
        ? event.message
        : `Unhandled rejection: ${String(reason)}`;
  return {
    message: message.slice(0, 300),
    stack: error?.stack?.slice(0, 2000) ?? null,
    source: 'filename' in event ? event.filename : null,
    line: 'lineno' in event ? event.lineno : null,
    column: 'colno' in event ? event.colno : null,
  };
}

/** Reports anything the arcade's own pages throw and nothing catches. Call once per page. */
export function watchPageErrors(): void {
  const crashed = (event: ErrorEvent | PromiseRejectionEvent): void => {
    reportError({ kind: 'crash', where: 'shell', ...describeFailure(event) });
  };
  addEventListener('error', crashed);
  addEventListener('unhandledrejection', crashed);
}
