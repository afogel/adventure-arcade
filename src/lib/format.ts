const utc = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});

/** Server-side fallback text for <time> elements; the browser replaces it with local time. */
export function utcLabel(iso: string): string {
  return `${utc.format(new Date(iso))} UTC`;
}

export function points(value: number): string {
  return value.toLocaleString('en-US');
}
