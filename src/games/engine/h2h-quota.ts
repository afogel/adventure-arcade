/**
 * Free-plan quota tracker & alerting for Cloudflare Durable Objects (`engine/h2h-quota.ts`).
 *
 * Cloudflare Workers Free plan limits for SQLite-backed Durable Objects:
 *   - 100,000 requests / day (WebSocket incoming messages count at a 20:1 ratio)
 *   - 13,000 GB-s duration / day (WebSocket Hibernation keeps idle rooms near 0)
 *   - 50,000,000 SQL rows read / day, 100,000 rows written / day
 *
 * Alert thresholds are designed so the arcade stays safely on the free plan:
 *   - `warning`  (70%): emits a structured warning log (`logRefused`).
 *   - `critical` (85%): emits a structured error log (`logFailed`) so Workers Issues alerts.
 *   - `paused`   (95%): soft-sheds new rooms / connections with HTTP 429 until 00:00 UTC reset.
 */

export const FREE_PLAN_DAILY_REQUEST_LIMIT = 100_000;
export const WS_MESSAGES_PER_BILLABLE_REQUEST = 20;

export const H2H_ALERT_THRESHOLDS = {
  warning: 0.7,
  critical: 0.85,
  paused: 0.95,
} as const;

export type H2HQuotaLevel = 'ok' | 'warning' | 'critical' | 'paused';

export interface H2HQuotaSnapshot {
  day: string;
  level: H2HQuotaLevel;
  billableRequests: number;
  dailyLimit: number;
  percentUsed: number;
  httpRequests: number;
  wsMessages: number;
  roomsCreated: number;
  activeConnections: number;
  resetsAt: string;
  canAcceptNew: boolean;
  message: string;
}

export interface H2HQuotaTrackerOptions {
  dailyLimit?: number;
  now?: () => number;
  onThreshold?: (level: Exclude<H2HQuotaLevel, 'ok'>, snapshot: H2HQuotaSnapshot) => void;
}

function utcDayKey(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function nextUtcMidnightIso(ts: number): string {
  const d = new Date(ts);
  d.setUTCHours(24, 0, 0, 0);
  return d.toISOString();
}

function levelMessage(level: H2HQuotaLevel, percentUsed: number): string {
  const pct = `${percentUsed.toFixed(1)}%`;
  switch (level) {
    case 'paused':
      return `Live multiplayer paused at ${pct} of the daily free-plan quota. Resets at 00:00 UTC.`;
    case 'critical':
      return `Live multiplayer nearing free-plan cap (${pct} used today).`;
    case 'warning':
      return `Live multiplayer usage elevated (${pct} of free-plan daily quota).`;
    case 'ok':
      return `Live multiplayer healthy (${pct} of free-plan daily quota).`;
  }
}

export class H2HQuotaTracker {
  private readonly dailyLimit: number;
  private readonly now: () => number;
  private readonly onThreshold?:
    ((level: Exclude<H2HQuotaLevel, 'ok'>, snapshot: H2HQuotaSnapshot) => void) | undefined;

  private day: string;
  private httpRequests = 0;
  private wsMessages = 0;
  private roomsCreated = 0;
  private activeConnections = 0;
  private alerted = new Set<Exclude<H2HQuotaLevel, 'ok'>>();

  constructor(options: H2HQuotaTrackerOptions = {}) {
    this.dailyLimit = options.dailyLimit ?? FREE_PLAN_DAILY_REQUEST_LIMIT;
    this.now = options.now ?? (() => Date.now());
    this.onThreshold = options.onThreshold;
    this.day = utcDayKey(this.now());
  }

  private rollDayIfNeeded(): void {
    const today = utcDayKey(this.now());
    if (today === this.day) return;
    this.day = today;
    this.httpRequests = 0;
    this.wsMessages = 0;
    this.roomsCreated = 0;
    this.alerted.clear();
  }

  recordHttpRequest(): H2HQuotaSnapshot {
    this.rollDayIfNeeded();
    this.httpRequests += 1;
    return this.evaluateAndNotify();
  }

  recordWsMessage(): H2HQuotaSnapshot {
    this.rollDayIfNeeded();
    this.wsMessages += 1;
    return this.evaluateAndNotify();
  }

  recordRoomCreated(): void {
    this.rollDayIfNeeded();
    this.roomsCreated += 1;
  }

  recordConnectionChange(delta: number): void {
    this.activeConnections = Math.max(0, this.activeConnections + delta);
  }

  getBillableRequests(): number {
    return this.httpRequests + Math.ceil(this.wsMessages / WS_MESSAGES_PER_BILLABLE_REQUEST);
  }

  getSnapshot(): H2HQuotaSnapshot {
    this.rollDayIfNeeded();
    const billableRequests = this.getBillableRequests();
    const ratio = this.dailyLimit > 0 ? billableRequests / this.dailyLimit : 0;
    const percentUsed = Math.round(ratio * 1000) / 10;

    let level: H2HQuotaLevel = 'ok';
    if (ratio >= H2H_ALERT_THRESHOLDS.paused) level = 'paused';
    else if (ratio >= H2H_ALERT_THRESHOLDS.critical) level = 'critical';
    else if (ratio >= H2H_ALERT_THRESHOLDS.warning) level = 'warning';

    return {
      day: this.day,
      level,
      billableRequests,
      dailyLimit: this.dailyLimit,
      percentUsed,
      httpRequests: this.httpRequests,
      wsMessages: this.wsMessages,
      roomsCreated: this.roomsCreated,
      activeConnections: this.activeConnections,
      resetsAt: nextUtcMidnightIso(this.now()),
      canAcceptNew: level !== 'paused',
      message: levelMessage(level, percentUsed),
    };
  }

  private evaluateAndNotify(): H2HQuotaSnapshot {
    const snap = this.getSnapshot();
    if (snap.level !== 'ok' && !this.alerted.has(snap.level)) {
      this.alerted.add(snap.level);
      this.onThreshold?.(snap.level, snap);
    }
    return snap;
  }
}
