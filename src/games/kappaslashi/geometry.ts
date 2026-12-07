// Kappaslashi's geometry: polygons as arrays of points, and cutting one with a straight blade.
// No state, no drawing.

export interface Pt {
  x: number;
  y: number;
}

export type Poly = readonly Pt[];

/** The point after index `i`, going round the polygon. */
function next(poly: Poly, i: number): Pt {
  const p = poly[(i + 1) % poly.length];
  if (!p) throw new RangeError('empty polygon');
  return p;
}

/** Signed area (positive when the points run clockwise on screen). */
export function area(poly: Poly): number {
  let a = 0;
  poly.forEach((p, i) => {
    const q = next(poly, i);
    a += p.x * q.y - q.x * p.y;
  });
  return a / 2;
}

export function centroid(poly: Poly): Pt {
  let x = 0;
  let y = 0;
  let a = 0;
  poly.forEach((p, i) => {
    const q = next(poly, i);
    const c = p.x * q.y - q.x * p.y;
    a += c;
    x += (p.x + q.x) * c;
    y += (p.y + q.y) * c;
  });
  const first = poly[0] ?? { x: 0, y: 0 };
  if (Math.abs(a) < 1e-9) return { x: first.x, y: first.y };
  return { x: x / (3 * a), y: y / (3 * a) };
}

interface Crossing {
  edge: number;
  p: Pt;
  /** where along the blade: 0 at its start, 1 at its end */
  t: number;
}

interface RingNode {
  p: Pt;
  cross: Crossing | null;
}

/**
 * Cuts `poly` with the blade from `a` to `b`. The blade only cuts where it passes right through
 * the polygon: a stretch of the line that starts or ends inside it (a blade that stops short) is
 * left uncut. A non-convex polygon can fall into more than two pieces.
 * Returns the pieces, or null when the blade cut nothing.
 */
export function cut(poly: Poly, a: Pt, b: Pt): Pt[][] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1) return null;
  const n = poly.length;
  // which side of the line each point is on (never exactly on it)
  const side = poly.map((p) => {
    const s = (p.x - a.x) * dy - (p.y - a.y) * dx;
    return Math.abs(s) < 1e-7 ? 1e-7 : s;
  });
  const sideAt = (i: number): number => side[i % n] ?? 1;
  const crossings: Crossing[] = [];
  poly.forEach((p, i) => {
    const q = next(poly, i);
    const si = sideAt(i);
    const sj = sideAt(i + 1);
    if (si > 0 === sj > 0) return;
    const k = si / (si - sj);
    const c = { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
    crossings.push({ edge: i, p: c, t: ((c.x - a.x) * dx + (c.y - a.y) * dy) / len2 });
  });
  if (crossings.length < 2) return null;
  crossings.sort((u, v) => u.t - v.t);
  // along the line, inside and outside alternate: crossings 0-1, 2-3, ... are chords
  const partner = new Map<Crossing, Crossing>();
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const u = crossings[i];
    const v = crossings[i + 1];
    if (!u || !v || u.t < 0 || v.t > 1) continue; // the blade doesn't reach all the way through
    partner.set(u, v);
    partner.set(v, u);
  }
  if (partner.size === 0) return null;
  // the outline with the chord ends inserted
  const ring: RingNode[] = [];
  const at = new Map<Crossing, number>();
  poly.forEach((p, i) => {
    ring.push({ p, cross: null });
    for (const c of crossings) {
      if (c.edge === i && partner.has(c)) {
        at.set(c, ring.length);
        ring.push({ p: c.p, cross: c });
      }
    }
  });
  const seen: boolean[] = ring.map(() => false);
  const pieces: Pt[][] = [];
  ring.forEach((startNode, start) => {
    if (seen[start] === true || startNode.cross) return;
    const piece: Pt[] = [];
    let i = start;
    let guard = 0;
    do {
      const node = ring[i];
      if (!node) break;
      const other = node.cross ? partner.get(node.cross) : undefined;
      const j = other ? at.get(other) : undefined;
      const jump = j === undefined ? undefined : ring[j];
      if (j !== undefined && jump) {
        piece.push(node.p, jump.p);
        i = (j + 1) % ring.length;
      } else {
        seen[i] = true;
        piece.push(node.p);
        i = (i + 1) % ring.length;
      }
      guard++;
    } while (i !== start && guard < ring.length * 2);
    if (piece.length >= 3 && Math.abs(area(piece)) > 0.5) pieces.push(piece);
  });
  return pieces.length > 1 ? pieces : null;
}
