/**
 * The arithmetic behind the walkthrough view (engine/walk.ts): where the camera is, what it can
 * see of a stop's picture, and what a tap landed on. Nothing here touches the page or the GPU,
 * so all of it is unit tested (tests/engine/walk-math.test.ts).
 *
 * The world is in metres: x to the right, y up, and a camera with no turn looks down -z. A yaw
 * turns to the left, a pitch looks up. Places in a picture are (u, v): 0..1 across and down.
 */
import { clamp, lerp } from './draw';

export type Vec3 = readonly [number, number, number];

/** A 4x4 matrix in the order WebGL wants (column by column). */
export type Mat4 = Float32Array;

const RAD = Math.PI / 180;

/** Degrees as radians. */
export function radians(degrees: number): number {
  return degrees * RAD;
}

const cell = (m: Mat4, i: number): number => m[i] ?? 0;

/** The matrix that does `b` first and `a` second. */
export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += cell(a, k * 4 + row) * cell(b, column * 4 + k);
      out[column * 4 + row] = sum;
    }
  }
  return out;
}

/** Where `m` sends the point `p`, with the divide a projection needs. */
export function transform(m: Mat4, p: Vec3): { x: number; y: number; z: number; w: number } {
  const [x, y, z] = p;
  const at = (row: number): number =>
    cell(m, row) * x + cell(m, 4 + row) * y + cell(m, 8 + row) * z + cell(m, 12 + row);
  const w = at(3);
  const by = w === 0 ? 1 : w;
  return { x: at(0) / by, y: at(1) / by, z: at(2) / by, w };
}

/** Where a camera stands and which way it faces: yaw and pitch in radians. */
export interface Pose {
  at: Vec3;
  yaw: number;
  pitch: number;
}

/** The nine numbers of a pose's turn, row by row. */
function turn(pose: Pose): readonly number[] {
  const c = Math.cos(pose.yaw);
  const s = Math.sin(pose.yaw);
  const cp = Math.cos(pose.pitch);
  const sp = Math.sin(pose.pitch);
  return [c, s * sp, s * cp, 0, cp, -sp, -s, c * sp, c * cp];
}

/** Takes a point in front of a camera with this pose to its place in the world. */
export function poseMatrix(pose: Pose): Mat4 {
  const r = turn(pose);
  const n = (i: number): number => r[i] ?? 0;
  const [x, y, z] = pose.at;
  return new Float32Array([
    n(0),
    n(3),
    n(6),
    0,
    n(1),
    n(4),
    n(7),
    0,
    n(2),
    n(5),
    n(8),
    0,
    x,
    y,
    z,
    1,
  ]);
}

/** Takes a point in the world to its place in front of a camera with this pose. */
export function viewMatrix(pose: Pose): Mat4 {
  const r = turn(pose);
  const n = (i: number): number => r[i] ?? 0;
  const [x, y, z] = pose.at;
  // the turn undone (its transpose), then the walk back to the origin
  const back = (column: number): number => -(n(column) * x + n(3 + column) * y + n(6 + column) * z);
  return new Float32Array([
    n(0),
    n(1),
    n(2),
    0,
    n(3),
    n(4),
    n(5),
    0,
    n(6),
    n(7),
    n(8),
    0,
    back(0),
    back(1),
    back(2),
    1,
  ]);
}

/** A lens: `tanH` and `tanV` are the tangents of half its angles of view, across and up. */
export function projection(tanH: number, tanV: number, near: number, far: number): Mat4 {
  const out = new Float32Array(16);
  out[0] = 1 / tanH;
  out[5] = 1 / tanV;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

/** Slow out of a stop, slow into the next: 0..1 in, 0..1 out. */
export function ease(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** The shorter way round from one angle to another, in radians. */
export function turnBetween(from: number, to: number): number {
  const full = Math.PI * 2;
  return ((((to - from + Math.PI) % full) + full) % full) - Math.PI;
}

/** The pose `t` of the way from one to another, turning the shorter way round. */
export function poseBetween(from: Pose, to: Pose, t: number): Pose {
  return {
    at: [
      lerp(from.at[0], to.at[0], t),
      lerp(from.at[1], to.at[1], t),
      lerp(from.at[2], to.at[2], t),
    ],
    yaw: from.yaw + turnBetween(from.yaw, to.yaw) * t,
    pitch: lerp(from.pitch, to.pitch, t),
  };
}

/** True when two stops' cameras stand at the same place and face the same way. */
export function samePose(a: Pose, b: Pose): boolean {
  return (
    Math.abs(a.at[0] - b.at[0]) < 1e-4 &&
    Math.abs(a.at[1] - b.at[1]) < 1e-4 &&
    Math.abs(a.at[2] - b.at[2]) < 1e-4 &&
    Math.abs(turnBetween(a.yaw, b.yaw)) < 1e-4 &&
    Math.abs(a.pitch - b.pitch) < 1e-4
  );
}

/**
 * How far away a spot in a stop's picture is, from the value its depth picture holds there
 * (0..1, 1 nearest). Depth pictures are even steps of 1/distance between the stop's nearest and
 * farthest, which spends the 256 steps where the eye can tell them apart: close by.
 */
export function distanceOf(value: number, near: number, far: number): number {
  return 1 / lerp(1 / far, 1 / near, clamp(value, 0, 1));
}

/** The tangents of half a picture's angles of view, from its angle across and its shape. */
export function lensOf(fovDegrees: number, width: number, height: number): [number, number] {
  const tanH = Math.tan(radians(fovDegrees) / 2);
  return [tanH, (tanH * height) / width];
}

/** A spot in a stop's picture at a distance, as a point in front of that stop's camera. */
export function pointOf(
  u: number,
  v: number,
  distance: number,
  lens: readonly [number, number],
): Vec3 {
  return [(u * 2 - 1) * lens[0] * distance, (1 - v * 2) * lens[1] * distance, -distance];
}

/** What the screen shows of a stop's picture, and how far the player can look away from its middle. */
export interface Fit {
  /** Tangents of half the screen's angles of view. */
  tanH: number;
  tanV: number;
  /** How far the view can turn each way before it would run off the picture, in radians. */
  yawRange: number;
  pitchRange: number;
}

/**
 * The widest view of a picture that a screen of this shape can have while still leaving room
 * to look around: at least `margin` radians each way, and never wider up and down than
 * `widest`. A wide picture on a tall phone comes out as a narrow window that pans a long way.
 */
export function fitView(
  lens: readonly [number, number],
  aspect: number,
  margin = radians(6),
  widest = radians(84),
): Fit {
  const halfH = Math.atan(lens[0]);
  const halfV = Math.atan(lens[1]);
  let tanV = Math.tan(Math.min(widest / 2, Math.max(halfV - margin, halfV * 0.5)));
  let tanH = tanV * aspect;
  const most = Math.tan(Math.max(halfH - margin, halfH * 0.5));
  if (tanH > most) {
    tanH = most;
    tanV = tanH / aspect;
  }
  return {
    tanH,
    tanV,
    // a little is held back: turning a view tilts its corners outwards
    yawRange: Math.max(0, halfH - Math.atan(tanH)) * 0.92,
    pitchRange: Math.max(0, halfV - Math.atan(tanV)) * 0.92,
  };
}

/** Something in a picture a tap can land on: a way onward, or a thing to look at. */
export interface Spot {
  u: number;
  v: number;
  /** How close a tap must be, as a share of the picture's width. Default 0.09. */
  reach?: number;
}

/**
 * The spot a tap at (u, v) landed on: the nearest one whose reach covers the tap. `shape` is
 * the picture's width over its height, so "near" means the same across as it does up and down.
 */
export function spotAt<T extends Spot>(
  spots: readonly T[],
  u: number,
  v: number,
  shape: number,
): T | null {
  let best: T | null = null;
  let closest = Infinity;
  for (const spot of spots) {
    const away = Math.hypot(spot.u - u, (spot.v - v) / shape);
    if (away <= (spot.reach ?? 0.09) && away < closest) {
      closest = away;
      best = spot;
    }
  }
  return best;
}

/**
 * The part of a picture a flat (no GPU) view shows: a window of the picture's width and height
 * (0..1 each), slid by how far the player is looking (-1..1 each way).
 */
export function flatWindow(
  lens: readonly [number, number],
  fit: Fit,
  lookX: number,
  lookY: number,
): { u: number; v: number; w: number; h: number } {
  const w = fit.tanH / lens[0];
  const h = fit.tanV / lens[1];
  return {
    u: clamp(0.5 - w / 2 + (lookX * (1 - w)) / 2, 0, 1 - w),
    v: clamp(0.5 - h / 2 - (lookY * (1 - h)) / 2, 0, 1 - h),
    w,
    h,
  };
}

/** Where `m` turns the direction `d` (its move part is left out). */
export function direction(m: Mat4, d: Vec3): Vec3 {
  const [x, y, z] = d;
  const at = (row: number): number =>
    cell(m, row) * x + cell(m, 4 + row) * y + cell(m, 8 + row) * z;
  return [at(0), at(1), at(2)];
}

/**
 * A ring is a picture of the whole way round a place: its width is one full turn, and a quarter
 * of the way across (u = 0.25) is straight ahead. `ringLens` is the tangent of half its height.
 */
export function ringLens(width: number, height: number): number {
  return (Math.PI * height) / Math.max(1, width);
}

/** The angle, in radians to the right of straight ahead, that a place across a ring is at. */
export function ringAngle(u: number): number {
  return (u - 0.25) * Math.PI * 2;
}

/** A spot in a ring at a distance (measured along the floor), in front of the ring's camera. */
export function ringPoint(u: number, v: number, distance: number, lens: number): Vec3 {
  const angle = ringAngle(u);
  return [Math.sin(angle) * distance, (1 - v * 2) * lens * distance, -Math.cos(angle) * distance];
}

/** The spot in a ring that a direction from its camera looks at (u wraps round, 0..1). */
export function ringSpot(d: Vec3, lens: number): { u: number; v: number } {
  const along = Math.hypot(d[0], d[2]) || 1e-6;
  const u = Math.atan2(d[0], -d[2]) / (Math.PI * 2) + 0.25;
  return { u: u - Math.floor(u), v: (1 - d[1] / along / lens) / 2 };
}

/** Stereographic Panini parameter for 360-degree rings (0 = rectilinear, 1 = conformal stereographic). */
export const RING_PANINI = 1;

/** Fraction of a 360-degree ring's circumference spanned horizontally across a view of `tanH`. */
export function ringSpan(tanH: number, panini = RING_PANINI): number {
  if (panini <= 0) return Math.atan(tanH) / Math.PI;
  const k = tanH / (1 + panini);
  const disc = Math.max(0, 1 + k * k * (1 - panini * panini));
  const cosT = (-k * k * panini + Math.sqrt(disc)) / (1 + k * k);
  const sinT = k * (panini + cosT);
  return Math.atan2(sinT, cosT) / Math.PI;
}

/** Projects a view-space point to NDC (-1..1, +y up), with optional Panini compression and vertical lens shift. */
export function projectView(
  seen: Vec3,
  tanH: number,
  tanV: number,
  near: number,
  far: number,
  panini = 0,
  ndcShift = 0,
): { x: number; y: number; inFront: boolean } {
  const [sx, sy, sz] = seen;
  const w = panini > 0 ? (panini * Math.hypot(sx, sz) - sz) / (1 + panini) : -sz;
  const zClip = ((far + near) * sz + 2 * far * near) / (near - far);
  if (w <= 1e-6) return { x: 0, y: 0, inFront: false };
  return {
    x: sx / tanH / w,
    y: sy / tanV / w - ndcShift,
    inFront: zClip >= -w,
  };
}

/** Returns a view-space ray direction for screen coordinates (x, y) in 0..1 (+y down). */
export function unprojectView(
  x: number,
  y: number,
  tanH: number,
  tanV: number,
  panini = 0,
  ndcShift = 0,
): Vec3 {
  const xp = (x * 2 - 1) * tanH;
  const yp = (1 - y * 2 + ndcShift) * tanV;
  if (panini <= 0) return [xp, yp, -1];
  const k = xp / (1 + panini);
  const disc = Math.max(0, 1 + k * k * (1 - panini * panini));
  const cosT = (-k * k * panini + Math.sqrt(disc)) / (1 + k * k);
  const sinT = k * (panini + cosT);
  const w = (panini + cosT) / (1 + panini);
  return [sinT, yp * w, -cosT];
}

/** The view of a ring: as tall as the ring allows, never wider than `widest` across. */
export function fitRing(
  lens: number,
  aspect: number,
  widest = radians(120),
  panini = RING_PANINI,
): Fit {
  const half = Math.atan(lens);
  let tanV = Math.tan(Math.max(half - radians(5), half * 0.5));
  let tanH = tanV * aspect;
  const halfW = widest / 2;
  const most =
    panini > 0 ? ((panini + 1) * Math.sin(halfW)) / (panini + Math.cos(halfW)) : Math.tan(halfW);
  if (tanH > most) {
    tanH = most;
    tanV = tanH / aspect;
  }
  return { tanH, tanV, yawRange: Math.PI, pitchRange: Math.max(0, half - Math.atan(tanV)) * 0.9 };
}

/** Adjusts a fitted camera view for a lean-in `zoom` factor (1 = default framing, >1 = zoomed in). */
export function zoomFit(
  fit: Fit,
  lens: readonly [number, number],
  ring: boolean,
  zoom: number,
): Fit {
  const z = clamp(zoom, 1, 2.2);
  if (z <= 1) return fit;
  const tanH = fit.tanH / z;
  const tanV = fit.tanV / z;
  if (ring) {
    return {
      tanH,
      tanV,
      yawRange: Math.PI,
      pitchRange: Math.max(0, Math.atan(lens[1]) - Math.atan(tanV)) * 0.9,
    };
  }
  return {
    tanH,
    tanV,
    yawRange: Math.max(0, Math.atan(lens[0]) - Math.atan(tanH)) * 0.92,
    pitchRange: Math.max(0, Math.atan(lens[1]) - Math.atan(tanV)) * 0.92,
  };
}

/** A box in a picture: left, top, right and bottom, each 0..1. */
export type Box = readonly [number, number, number, number];

/**
 * A sliding thing (a door, a drawer front) `open` of the way along its slide (0 shut, 1 open).
 * The thing fills `box` when shut and never shows outside it: what has slid past the edge is
 * hidden, as a door is behind its neighbour. Gives the part of the shut picture still to draw
 * (`from`) and where it goes (`to`), or null once the thing is out of sight altogether.
 */
export function slidPart(
  box: Box,
  slide: readonly [number, number],
  open: number,
): { from: Box; to: Box } | null {
  const t = clamp(open, 0, 1);
  const dx = slide[0] * t;
  const dy = slide[1] * t;
  // where the moved thing still lies inside its box
  const left = Math.max(box[0], box[0] + dx);
  const right = Math.min(box[2], box[2] + dx);
  const top = Math.max(box[1], box[1] + dy);
  const bottom = Math.min(box[3], box[3] + dy);
  if (right - left <= 1e-6 || bottom - top <= 1e-6) return null;
  return { from: [left - dx, top - dy, right - dx, bottom - dy], to: [left, top, right, bottom] };
}

/**
 * Furthest a camera may back up behind a stop without pulling any edge of the picture inside the
 * screen's view.
 */
export function safeBackup(
  lens: readonly [number, number],
  fit: Fit,
  near: number,
  ring: boolean,
): number {
  const hMargin = lens[0] / fit.tanH - 1;
  const vMargin = lens[1] / fit.tanV - 1;
  const margin = ring ? Math.max(0, vMargin) : Math.max(0, Math.min(hMargin, vMargin));
  return Math.min(ring ? 0.55 : 0.45, near * margin * 0.72);
}

/** How far, in radians, each view swings in a turn on the spot without uncovering an edge. */
export function turnSwing(
  fromLens: readonly [number, number],
  toLens: readonly [number, number],
  fromFit: Fit,
  toFit: Fit,
  fromRing: boolean,
  toRing: boolean,
): number {
  const fromHalf = fromRing ? Math.PI : Math.atan(fromLens[0]);
  const toHalf = toRing ? Math.PI : Math.atan(toLens[0]);
  return Math.min(
    radians(28),
    fromHalf * 0.85,
    toHalf * 0.85,
    Math.atan(fromFit.tanH) * 0.9,
    Math.atan(toFit.tanH) * 0.9,
  );
}
