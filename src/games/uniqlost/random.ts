// Uniqlost: picking things at random.
import { itemAt } from '../engine/dom';

export function pickOne<T>(list: readonly T[]): T {
  return itemAt(list, Math.floor(Math.random() * list.length));
}
export function randomBetween(low: number, high: number): number {
  return low + Math.random() * (high - low);
}
