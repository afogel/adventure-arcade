// Small helpers for Kappaslashi: picking at random, easing, the time of day, the phone's buzz.
import { need } from '../engine/dom';
import { QUICK_TEST_MINUTES, TEST_MINUTES } from './data';
import type { Shop } from './data';
import { t } from './i18n';
import { reduceMotion } from './screen';
import { game } from './state';

export function pick<T>(list: readonly T[]): T {
  return need(list[Math.floor(Math.random() * list.length)], 'an item to pick');
}

/** 1 - e^(-rate dt): how far to ease toward a target this frame, whatever the frame rate. */
export function ease(rate: number, elapsed: number): number {
  return 1 - Math.exp(-rate * elapsed);
}

/** The angle `b` turned to be within half a turn of `a`, so easing goes the short way round. */
export function near(from: number, to: number): number {
  let difference = to - from;
  while (difference > Math.PI) difference -= Math.PI * 2;
  while (difference < -Math.PI) difference += Math.PI * 2;
  return from + difference;
}

export function hhmm(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return `${String(hours)}:${String(mins).padStart(2, '0')}`;
}

/** Minutes a test session takes at this shop. */
export function testMinutes(shop: Shop): number {
  return shop.perk === 'quick' ? QUICK_TEST_MINUTES : TEST_MINUTES;
}

export function closeOf(shop: Shop): number {
  return shop.id === 'seisuke' ? game.seisukeClose : shop.close;
}

/** A buzz on phones that have one; nothing elsewhere. */
export function buzz(pattern: number | number[]): void {
  if (reduceMotion) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* no vibration motor, or not allowed: fine */
  }
}

/** A failed test's reason, in the player's language ('TOO MANY: 5/4', 'TIME UP: 2/3', 'ONE SHORT!'). */
export function whyText(why: string): string {
  const match = /^(TOO MANY|TIME UP): (.*)$/u.exec(why);
  return match ? t(`${match[1] ?? ''}: {n}`, { n: match[2] ?? '' }) : t(why);
}
