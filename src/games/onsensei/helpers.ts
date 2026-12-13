/** Small helpers with no game in them: random picks, an ellipse test, walking along a path. */
import { need } from '../engine/dom';
import type { Point } from './data';

export function pick<T>(items: readonly T[]): T {
  return need(items[Math.floor(Math.random() * items.length)], 'item to pick');
}
export function randomBetween(low: number, high: number): number {
  return low + Math.random() * (high - low);
}
export function inEllipse(
  x: number,
  y: number,
  centreX: number,
  centreY: number,
  radiusX: number,
  radiusY: number,
): boolean {
  const normalX = (x - centreX) / radiusX;
  const normalY = (y - centreY) / radiusY;
  return normalX * normalX + normalY * normalY <= 1;
}

/** Something that follows a path of waypoints (see follow()). */
export interface PathWalker {
  path: readonly Point[];
  /** the index of the waypoint it last passed */
  segment: number;
  x: number;
  y: number;
  /** which way it faces: the x part of its direction */
  dirX: number;
}

/* ---------- paths ---------- */
// Things that walk a path (see PathWalker) between waypoints.
export function pathLength(path: readonly Point[]): number {
  let length = 0;
  for (let index = 1; index < path.length; index++) {
    const [fromX, fromY] = need(path[index - 1], 'path point');
    const [toX, toY] = need(path[index], 'path point');
    length += Math.hypot(toX - fromX, toY - fromY);
  }
  return length;
}
// Moves `walker` along its path by speed * deltaSeconds; returns true at the end of it.
export function follow(walker: PathWalker, speed: number, deltaSeconds: number): boolean {
  let distanceLeft = speed * deltaSeconds;
  while (distanceLeft > 0 && walker.segment < walker.path.length - 1) {
    const [nextX, nextY] = need(walker.path[walker.segment + 1], 'next waypoint');
    const deltaX = nextX - walker.x;
    const deltaY = nextY - walker.y;
    const distance = Math.hypot(deltaX, deltaY);
    if (distance > 0.01) walker.dirX = deltaX / distance;
    if (distance <= distanceLeft) {
      walker.x = nextX;
      walker.y = nextY;
      walker.segment++;
      distanceLeft -= distance;
    } else {
      walker.x += (deltaX / distance) * distanceLeft;
      walker.y += (deltaY / distance) * distanceLeft;
      distanceLeft = 0;
    }
  }
  return walker.segment >= walker.path.length - 1;
}
