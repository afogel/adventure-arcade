/**
 * What the arcade writes to its Cloudflare logs (Workers Logs), and so to Workers Issues.
 *
 * Each line is one object, so its fields can be searched and counted in the dashboard
 * (`event`, `route`, `status`, ...). Two levels, kept apart on purpose:
 *
 * - `refused`: the arcade said no for a reason it expects (a taken name, a wrong code, a score
 *   for a game that isn't open). Written as a warning: counted and searchable, never an alert.
 * - `failed`: something broke (the database, a bug, a crash in a game). Written as an error,
 *   which Workers Issues groups and alerts on.
 *
 * Never log a token, a passcode or a name: an id is enough to find the player in the backoffice.
 */

/* eslint-disable no-console -- writing to the Cloudflare logs is this module's whole job */

export type LogFields = Record<string, string | number | boolean | null | undefined>;

/** An expected "no": a warning, counted but never alerted on. */
export function logRefused(event: string, fields: LogFields = {}): void {
  console.warn({ event, level: 'refused', ...fields });
}

/** Something broke: an error, which Workers Issues picks up and alerts on. */
export function logFailed(event: string, fields: LogFields = {}, error?: unknown): void {
  if (error === undefined) {
    console.error({ event, level: 'failed', ...fields });
    return;
  }
  // Passing the Error itself keeps its stack, which Issues uses to group occurrences.
  console.error({ event, level: 'failed', ...fields, message: describe(error) }, error);
}

/** A short description of anything thrown. */
export function describe(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`.slice(0, 500);
  return String(error).slice(0, 500);
}
