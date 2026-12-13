// Easing and smoothing maths for Kaizoom: no state, no page.
import { clamp } from '../engine/draw';

/** Eases from 0 to 1, overshooting a little on the way (for things that pop in). */
export function easeOutBack(t: number): number {
  const k = clamp(t, 0, 1) - 1;
  return 1 + 2.70158 * k * k * k + 1.70158 * k * k;
}

/** `value` eased toward `target`, at `rate` per second, the same at any frame rate. */
export function approach(value: number, target: number, rate: number, dt: number): number {
  return target + (value - target) * Math.exp(-rate * dt);
}

/**
 * A critically damped spring from `from` toward `to` (Game Programming Gems 4, 1.10): it reaches
 * `to` in about `smoothTime` seconds without overshooting, never faster than `maxSpeed`. Returns
 * the new position and speed.
 */
export function smoothDamp(
  from: number,
  to: number,
  velocity: number,
  smoothTime: number,
  maxSpeed: number,
  dt: number,
): [number, number] {
  if (dt <= 0) return [from, velocity];
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = clamp(from - to, -maxSpeed * smoothTime, maxSpeed * smoothTime);
  const goal = from - change;
  const temp = (velocity + omega * change) * dt;
  const out = goal + (change + temp) * decay;
  if (to - from > 0 === out > to) return [to, 0];
  return [out, (velocity - omega * temp) * decay];
}
