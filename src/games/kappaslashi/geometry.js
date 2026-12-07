// Kappaslashi's geometry: polygons as arrays of {x, y}, and cutting one with a straight blade.
// No state, no drawing.

/** Signed area (positive when the points run clockwise on screen). */
export function area(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function centroid(poly) {
  let x = 0;
  let y = 0;
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const c = p.x * q.y - q.x * p.y;
    a += c;
    x += (p.x + q.x) * c;
    y += (p.y + q.y) * c;
  }
  if (Math.abs(a) < 1e-9) return { x: poly[0].x, y: poly[0].y };
  return { x: x / (3 * a), y: y / (3 * a) };
}

/** An ellipse as a polygon of `n` points. */
export function ellipse(rx, ry, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    out.push({ x: Math.cos(t) * rx, y: Math.sin(t) * ry });
  }
  return out;
}

/**
 * Cuts `poly` with the blade from `a` to `b`. The blade only cuts where it passes right through
 * the polygon: a stretch of the line that starts or ends inside it (a blade that stops short) is
 * left uncut. A non-convex polygon can fall into more than two pieces.
 * Returns the pieces, or null when the blade cut nothing.
 */
export function cut(poly, a, b) {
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
  /** where the line crosses each edge: { edge, p, t } (t along the blade, 0 at a, 1 at b) */
  const crossings = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (side[i] > 0 === side[j] > 0) continue;
    const k = side[i] / (side[i] - side[j]);
    const p = {
      x: poly[i].x + (poly[j].x - poly[i].x) * k,
      y: poly[i].y + (poly[j].y - poly[i].y) * k,
    };
    crossings.push({ edge: i, p, t: ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 });
  }
  if (crossings.length < 2) return null;
  crossings.sort((u, v) => u.t - v.t);
  // along the line, inside and outside alternate: crossings 0-1, 2-3, ... are chords
  const partner = new Map();
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const u = crossings[i];
    const v = crossings[i + 1];
    if (u.t < 0 || v.t > 1) continue; // the blade doesn't reach all the way through here
    partner.set(u, v);
    partner.set(v, u);
  }
  if (partner.size === 0) return null;
  // the outline with the chord ends inserted
  const ring = [];
  const at = new Map();
  for (let i = 0; i < n; i++) {
    ring.push({ p: poly[i], cross: null });
    for (const c of crossings) {
      if (c.edge === i && partner.has(c)) {
        at.set(c, ring.length);
        ring.push({ p: c.p, cross: c });
      }
    }
  }
  const seen = new Array(ring.length).fill(false);
  const pieces = [];
  for (let start = 0; start < ring.length; start++) {
    if (seen[start] || ring[start].cross) continue;
    const piece = [];
    let i = start;
    let guard = 0;
    do {
      const node = ring[i];
      if (node.cross) {
        piece.push(node.p);
        const j = at.get(partner.get(node.cross));
        piece.push(ring[j].p);
        i = (j + 1) % ring.length;
      } else {
        seen[i] = true;
        piece.push(node.p);
        i = (i + 1) % ring.length;
      }
      guard++;
    } while (i !== start && guard < ring.length * 2);
    if (piece.length >= 3 && Math.abs(area(piece)) > 0.5) pieces.push(piece);
  }
  return pieces.length > 1 ? pieces : null;
}
