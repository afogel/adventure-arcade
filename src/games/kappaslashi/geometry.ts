// Kappaslashi's geometry: polygons as arrays of points, and cutting one with a straight blade.
// No state, no drawing.

export interface Pt {
  x: number;
  y: number;
}

export type Poly = readonly Pt[];

/** The corner after `index`, going round the polygon (the last corner wraps to the first). */
function nextCorner(poly: Poly, index: number): Pt {
  const corner = poly[(index + 1) % poly.length];
  if (!corner) throw new RangeError('empty polygon');
  return corner;
}

/** Signed area (positive when the corners run clockwise on screen). */
export function area(poly: Poly): number {
  let doubled = 0;
  poly.forEach((corner, index) => {
    const following = nextCorner(poly, index);
    doubled += corner.x * following.y - following.x * corner.y;
  });
  return doubled / 2;
}

/** The balance point of the polygon's area. */
export function centroid(poly: Poly): Pt {
  let sumX = 0;
  let sumY = 0;
  let doubledArea = 0;
  poly.forEach((corner, index) => {
    const following = nextCorner(poly, index);
    const cross = corner.x * following.y - following.x * corner.y;
    doubledArea += cross;
    sumX += (corner.x + following.x) * cross;
    sumY += (corner.y + following.y) * cross;
  });
  const first = poly[0] ?? { x: 0, y: 0 };
  if (Math.abs(doubledArea) < 1e-9) return { x: first.x, y: first.y };
  return { x: sumX / (3 * doubledArea), y: sumY / (3 * doubledArea) };
}

/** A place where the blade's line crosses the outline. */
interface Crossing {
  /** the index of the outline edge it crosses */
  edge: number;
  point: Pt;
  /** how far along the blade: 0 at its start, 1 at its end */
  along: number;
}

/** A point on the outline, which may be one end of a cut. */
interface RingNode {
  point: Pt;
  crossing: Crossing | null;
}

/**
 * Cuts `poly` with the blade from `start` to `end`. The blade only cuts where it passes right
 * through the polygon: a stretch of the line that starts or ends inside it (a blade that stops
 * short) is left uncut. A non-convex polygon can fall into more than two pieces.
 * Returns the pieces, or null when the blade cut nothing.
 */
export function cut(poly: Poly, start: Pt, end: Pt): Pt[][] | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared < 1) return null;
  const cornerCount = poly.length;

  // which side of the blade's line each corner is on (never exactly on it)
  const sides = poly.map((corner) => {
    const side = (corner.x - start.x) * dy - (corner.y - start.y) * dx;
    return Math.abs(side) < 1e-7 ? 1e-7 : side;
  });
  const sideOf = (index: number): number => sides[index % cornerCount] ?? 1;

  // every edge whose two ends are on opposite sides is crossed by the line
  const crossings: Crossing[] = [];
  poly.forEach((corner, index) => {
    const following = nextCorner(poly, index);
    const sideHere = sideOf(index);
    const sideNext = sideOf(index + 1);
    if (sideHere > 0 === sideNext > 0) return;
    const share = sideHere / (sideHere - sideNext);
    const point = {
      x: corner.x + (following.x - corner.x) * share,
      y: corner.y + (following.y - corner.y) * share,
    };
    const along = ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared;
    crossings.push({ edge: index, point, along });
  });
  if (crossings.length < 2) return null;
  crossings.sort((first, second) => first.along - second.along);

  // along the line, inside and outside alternate: crossings 0-1, 2-3, ... are the cuts
  const partner = new Map<Crossing, Crossing>();
  for (let index = 0; index + 1 < crossings.length; index += 2) {
    const entry = crossings[index];
    const exit = crossings[index + 1];
    // the blade has to reach all the way through, from outside to outside
    if (!entry || !exit || entry.along < 0 || exit.along > 1) continue;
    partner.set(entry, exit);
    partner.set(exit, entry);
  }
  if (partner.size === 0) return null;

  // the outline, with the ends of each cut inserted where they fall
  const ring: RingNode[] = [];
  const ringIndexOf = new Map<Crossing, number>();
  poly.forEach((corner, index) => {
    ring.push({ point: corner, crossing: null });
    for (const crossing of crossings) {
      if (crossing.edge === index && partner.has(crossing)) {
        ringIndexOf.set(crossing, ring.length);
        ring.push({ point: crossing.point, crossing });
      }
    }
  });

  // walk round the outline; at each cut end, jump across the cut to its other end
  const visited: boolean[] = ring.map(() => false);
  const pieces: Pt[][] = [];
  ring.forEach((startNode, startIndex) => {
    if (visited[startIndex] === true || startNode.crossing) return;
    const piece: Pt[] = [];
    let current = startIndex;
    let steps = 0;
    do {
      const node = ring[current];
      if (!node) break;
      const other = node.crossing ? partner.get(node.crossing) : undefined;
      const jumpIndex = other ? ringIndexOf.get(other) : undefined;
      const jumpNode = jumpIndex === undefined ? undefined : ring[jumpIndex];
      if (jumpIndex !== undefined && jumpNode) {
        piece.push(node.point, jumpNode.point);
        current = (jumpIndex + 1) % ring.length;
      } else {
        visited[current] = true;
        piece.push(node.point);
        current = (current + 1) % ring.length;
      }
      steps++;
    } while (current !== startIndex && steps < ring.length * 2);
    if (piece.length >= 3 && Math.abs(area(piece)) > 0.5) pieces.push(piece);
  });
  return pieces.length > 1 ? pieces : null;
}
