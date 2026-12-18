// The plan of the two houses, drawn small in the bottom corner so a visitor knows where in the
// house they stand and which way they face. Both houses are long and narrow, the street at the
// bottom of the plan and the garden and storehouse at the top, with the earth-floor passage
// running up one side: the layout the two real houses in Naramachi share. Rooms are laid out
// from the walk's own pictures and from what the houses publish about themselves, so the
// plan is a guide to the walk, not a survey.

import { STOPS } from './assets.js';

export type PlanId = 'one' | 'one-up' | 'two' | 'two-up';

export type Ground = 'mats' | 'earth' | 'garden' | 'boards';

interface Room {
  /** Which plan it is on: a house and a floor. */
  plan: PlanId;
  /** Left, bottom, width and depth, in mats: the street is at the bottom. */
  box: readonly [number, number, number, number];
  ground: Ground;
}

const ROOMS: Readonly<Record<string, Room>> = {
  // house one, the lattice house
  street: { plan: 'one', box: [0, -1.2, 6, 1.2], ground: 'earth' },
  front: { plan: 'one', box: [0, 0, 4, 2], ground: 'mats' },
  brazier: { plan: 'one', box: [0, 2, 4, 2], ground: 'mats' },
  boxstairs: { plan: 'one', box: [0, 4, 4, 2], ground: 'mats' },
  backroom: { plan: 'one', box: [0, 6, 4, 2], ground: 'mats' },
  entrance: { plan: 'one', box: [4, 0, 2, 2], ground: 'earth' },
  passage: { plan: 'one', box: [4, 2, 2, 2], ground: 'earth' },
  kitchen: { plan: 'one', box: [4, 4, 2, 2], ground: 'earth' },
  wellcourt: { plan: 'one', box: [4, 6, 2, 2], ground: 'earth' },
  courtyard: { plan: 'one', box: [0, 8, 6, 2], ground: 'garden' },
  detached: { plan: 'one', box: [0, 10, 3.5, 2], ground: 'mats' },
  steps: { plan: 'one', box: [3.5, 10, 2.5, 1], ground: 'earth' },
  storehouse: { plan: 'one', box: [3.5, 11, 2.5, 2], ground: 'boards' },
  garden: { plan: 'one', box: [0, 12, 3.5, 2], ground: 'garden' },
  gate: { plan: 'one', box: [2, 14, 2.5, 0.9], ground: 'earth' },
  landing: { plan: 'one-up', box: [0, 4, 4, 2], ground: 'boards' },
  upperhall: { plan: 'one-up', box: [0, 0, 4, 4], ground: 'mats' },
  loft: { plan: 'one-up', box: [3.5, 11, 2.5, 2], ground: 'boards' },
  // house two, the lively house
  alley: { plan: 'two', box: [0, -1.2, 8, 1.2], ground: 'earth' },
  altar: { plan: 'two', box: [0, 0, 3, 2], ground: 'mats' },
  cabinet: { plan: 'two', box: [3, 0, 3, 2], ground: 'mats' },
  entry: { plan: 'two', box: [6, 0, 2, 1.5], ground: 'earth' },
  bkitchen: { plan: 'two', box: [6, 1.5, 2, 5.0], ground: 'earth' },
  great: { plan: 'two', box: [0, 2, 3, 3], ground: 'mats' },
  eightmat: { plan: 'two', box: [3, 2, 3, 2.5], ground: 'mats' },
  darkpass: { plan: 'two', box: [3, 4.5, 0.8, 2], ground: 'boards' },
  sixmat: { plan: 'two', box: [3.8, 4.5, 2.2, 2], ground: 'mats' },
  flowerwin: { plan: 'two', box: [0, 5, 1.5, 1.5], ground: 'mats' },
  bveranda: { plan: 'two', box: [1.5, 5, 1.5, 1.5], ground: 'boards' },
  hanging: { plan: 'two', box: [0, 6.5, 3.8, 1.8], ground: 'garden' },
  bcourt: { plan: 'two', box: [3.8, 6.5, 2.2, 1.8], ground: 'garden' },
  tea: { plan: 'two', box: [6, 6.5, 2, 1.8], ground: 'mats' },
  slant: { plan: 'two-up', box: [3, 0, 3, 2.5], ground: 'mats' },
};

/** Views that are another look at a room already on the plan. */
const SAME: Readonly<Record<string, string>> = {
  upstairs: 'boxstairs',
  boxdrawers: 'boxstairs',
  'boxdrawers-shut': 'boxstairs',
  pine: 'courtyard',
  storelock: 'steps',
  'storelock-open': 'steps',
  covered: 'wellcourt',
  toolswall: 'entrance',
  kitchenjars: 'kitchen',
  scrollclose: 'backroom',
  wellclose: 'wellcourt',
  'wellclose-drawn': 'wellcourt',
  kitchenview: 'cabinet',
  stairs: 'cabinet',
  ladderb: 'cabinet',
  tpassage: 'eightmat',
  blattice: 'eightmat',
  hooks: 'eightmat',
  kamidana: 'eightmat',
  'kamidana-open': 'eightmat',
  greatback: 'great',
  shelves: 'great',
  greatalcove: 'great',
  waterbasin: 'bcourt',
  'waterbasin-full': 'bcourt',
  hearthclose: 'tea',
  'hearthclose-tea': 'tea',
  altarclose: 'altar',
  'altarclose-complete': 'altar',
};

const COLOURS: Readonly<Record<Ground, string>> = {
  mats: '#c9b06a',
  earth: '#8a6a4a',
  garden: '#5f8a4e',
  boards: '#9a6f45',
};

/** The room on the plan that a stop of the walk is in. */
export const roomOf = (stop: string): string => SAME[stop] ?? stop;

/** Which floor plan a stop sits on. */
export const planOf = (stop: string): PlanId | undefined => ROOMS[roomOf(stop)]?.plan;

/** What floor surface a stop has: tatami, earth, wood boards, or garden. */
export const groundOf = (stop: string): Ground | undefined => ROOMS[roomOf(stop)]?.ground;

/** Whether a direct step between two stops respects the floor plan without skipping rooms. */
export function canWalkDirectly(from: string, to: string): boolean {
  const a = roomOf(from);
  const b = roomOf(to);
  if (a === b) return true;
  const ra = ROOMS[a];
  const rb = ROOMS[b];
  if (!ra || !rb) return false;
  if ((a === 'gate' && b === 'alley') || (a === 'alley' && b === 'gate')) return true;
  const [ax, ay, aw, ah] = ra.box;
  const [bx, by, bw, bh] = rb.box;
  const ox = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
  const oy = Math.min(ay + ah, by + bh) - Math.max(ay, by);
  if (ra.plan === rb.plan) {
    const eps = 1e-6;
    return (Math.abs(ox) < eps && oy >= 0.25) || (Math.abs(oy) < eps && ox >= 0.25);
  }
  const houseA = ra.plan.replace('-up', '');
  const houseB = rb.plan.replace('-up', '');
  return houseA === houseB && ox > 1e-6 && oy > 1e-6;
}

/** Every floor plan touched by the visited rooms, in house and floor order. */
export function discoveredPlans(seen: ReadonlySet<string>): PlanId[] {
  const order: readonly PlanId[] = ['one', 'one-up', 'two', 'two-up'];
  return order.filter((plan) =>
    Object.entries(ROOMS).some(([id, room]) => room.plan === plan && seen.has(id)),
  );
}

const TAU = Math.PI * 2;
const mod1 = (u: number): number => ((u % 1) + 1) % 1;
const modTau = (rad: number): number => ((rad % TAU) + TAU) % TAU;

const middle = (room: Room): readonly [number, number] => [
  room.box[0] + room.box[2] / 2,
  room.box[1] + room.box[3] / 2,
];

/** The way from one room to another on the plan: 0 is up the plan, turning clockwise. */
function bearing(from: Room, to: Room): number {
  const [ax, ay] = middle(from);
  const [bx, by] = middle(to);
  return Math.atan2(bx - ax, by - ay);
}

/** How far round a spot across a stop's picture is from the picture's own middle. */
function across(stop: (typeof STOPS)[number], u: number): number {
  return 'ring' in stop ? (u - 0.25) * TAU : ((u - 0.5) * stop.fov * Math.PI) / 180;
}

const turnsOf = (stop: (typeof STOPS)[number]): { left?: string; right?: string } | undefined =>
  'turns' in stop ? stop.turns : undefined;

const BY_ID = new Map(STOPS.map((stop) => [stop.id, stop]));

interface DoorEdge {
  plan: PlanId;
  a: string;
  b: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const { DOORS, NEIGHBORS, STAIRS, HOUSE_LINKS } = ((): {
  DOORS: readonly DoorEdge[];
  NEIGHBORS: ReadonlyMap<string, ReadonlySet<string>>;
  STAIRS: ReadonlyMap<string, 'up' | 'down' | 'both'>;
  HOUSE_LINKS: ReadonlySet<string>;
} => {
  const doors = new Map<string, DoorEdge>();
  const neighbors = new Map<string, Set<string>>();
  const stairs = new Map<string, 'up' | 'down' | 'both'>();
  const links = new Set<string>();
  const linkRooms = (a: string, b: string): void => {
    const sa = neighbors.get(a) ?? new Set<string>();
    sa.add(b);
    neighbors.set(a, sa);
    const sb = neighbors.get(b) ?? new Set<string>();
    sb.add(a);
    neighbors.set(b, sb);
  };
  const markStair = (room: string, dir: 'up' | 'down'): void => {
    const prev = stairs.get(room);
    stairs.set(room, prev && prev !== dir ? 'both' : dir);
  };
  for (const stop of STOPS) {
    const a = roomOf(stop.id);
    const ra = ROOMS[a];
    if (!ra) continue;
    for (const way of stop.ways) {
      const b = roomOf(way.to);
      const rb = ROOMS[b];
      if (!rb || a === b) continue;
      linkRooms(a, b);
      const houseA = ra.plan.replace('-up', '');
      const houseB = rb.plan.replace('-up', '');
      if (houseA !== houseB) {
        links.add(a);
        continue;
      }
      if (ra.plan !== rb.plan) {
        markStair(a, rb.plan.endsWith('-up') ? 'up' : 'down');
        continue;
      }
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (doors.has(key)) continue;
      const [ax, ay, aw, ah] = ra.box;
      const [bx, by, bw, bh] = rb.box;
      if (Math.abs(ax + aw - bx) < 0.01 || Math.abs(bx + bw - ax) < 0.01) {
        const x = Math.abs(ax + aw - bx) < 0.01 ? bx : ax;
        const y0 = Math.max(ay, by);
        const y1 = Math.min(ay + ah, by + bh);
        if (y1 - y0 >= 0.25) doors.set(key, { plan: ra.plan, a, b, x0: x, y0, x1: x, y1 });
      } else if (Math.abs(ay + ah - by) < 0.01 || Math.abs(by + bh - ay) < 0.01) {
        const y = Math.abs(ay + ah - by) < 0.01 ? by : ay;
        const x0 = Math.max(ax, bx);
        const x1 = Math.min(ax + aw, bx + bw);
        if (x1 - x0 >= 0.25) doors.set(key, { plan: ra.plan, a, b, x0, y0: y, x1, y1: y });
      }
    }
  }
  return {
    DOORS: [...doors.values()],
    NEIGHBORS: neighbors,
    STAIRS: stairs,
    HOUSE_LINKS: links,
  };
})();

interface WallInfo {
  side: 'N' | 'E' | 'S' | 'W';
  base: number;
  cwPos: number;
}

function sharedWallInfo(a: Room, b: Room): WallInfo | null {
  if (a.plan !== b.plan) return null;
  const [ax, ay, aw, ah] = a.box;
  const [bx, by, bw, bh] = b.box;
  const eps = 1e-4;
  if (Math.abs(ay + ah - by) < eps) {
    const lo = Math.max(ax, bx);
    const hi = Math.min(ax + aw, bx + bw);
    if (hi - lo >= 0.25 - eps) return { side: 'N', base: 0, cwPos: (lo + hi) / 2 };
  }
  if (Math.abs(ax + aw - bx) < eps) {
    const lo = Math.max(ay, by);
    const hi = Math.min(ay + ah, by + bh);
    if (hi - lo >= 0.25 - eps) return { side: 'E', base: Math.PI / 2, cwPos: -(lo + hi) / 2 };
  }
  if (Math.abs(ay - (by + bh)) < eps) {
    const lo = Math.max(ax, bx);
    const hi = Math.min(ax + aw, bx + bw);
    if (hi - lo >= 0.25 - eps) return { side: 'S', base: Math.PI, cwPos: -(lo + hi) / 2 };
  }
  if (Math.abs(ax - (bx + bw)) < eps) {
    const lo = Math.max(ay, by);
    const hi = Math.min(ay + ah, by + bh);
    if (hi - lo >= 0.25 - eps) return { side: 'W', base: (3 * Math.PI) / 2, cwPos: (lo + hi) / 2 };
  }
  return null;
}

/** True compass heading on the plan from `fromStop`'s room to `toStop`'s room (shared-wall normal with clockwise slot offset). */
export function doorwayBearing(fromStop: string, toStop: string): number {
  const a = roomOf(fromStop);
  const b = roomOf(toStop);
  const ra = ROOMS[a];
  const rb = ROOMS[b];
  if (!ra || !rb) return 0;
  const info = sharedWallInfo(ra, rb);
  if (!info) return modTau(bearing(ra, rb));
  const sameWall: { id: string; cwPos: number }[] = [{ id: b, cwPos: info.cwPos }];
  for (const neighbor of NEIGHBORS.get(a) ?? []) {
    if (neighbor === b) continue;
    const rn = ROOMS[neighbor];
    if (!rn) continue;
    const nInfo = sharedWallInfo(ra, rn);
    if (nInfo?.side === info.side) sameWall.push({ id: neighbor, cwPos: nInfo.cwPos });
  }
  if (sameWall.length <= 1) return info.base;
  sameWall.sort((x, y) => x.cwPos - y.cwPos);
  const idx = sameWall.findIndex((one) => one.id === b);
  const spread = ((sameWall.length === 2 ? 18 : 22) * Math.PI) / 180;
  const offset = ((2 * idx) / (sameWall.length - 1) - 1) * spread;
  return modTau(info.base + offset);
}

interface RingAnchor {
  u: number;
  angle: number;
}

/** Clockwise doorway anchors (u in [0, 1), angle in [0, 2pi)) for each full-circle ring stop. */
const RING_ANCHORS = ((): Map<string, readonly RingAnchor[]> => {
  const map = new Map<string, readonly RingAnchor[]>();
  for (const stop of STOPS) {
    if (!('ring' in stop)) continue;
    const hereRoom = roomOf(stop.id);
    const from = ROOMS[hereRoom];
    if (!from) continue;
    const anchors: RingAnchor[] = [];
    const anchoredRooms = new Set<string>();
    for (const way of stop.ways) {
      const destRoom = roomOf(way.to);
      if (destRoom === hereRoom) continue;
      const to = ROOMS[destRoom];
      if (to?.plan !== from.plan) continue;
      anchors.push({ u: mod1(way.u), angle: doorwayBearing(stop.id, way.to) });
      anchoredRooms.add(destRoom);
    }
    for (const way of stop.ways) {
      if ('back' in way || roomOf(way.to) !== hereRoom || way.to === stop.id) continue;
      const viewStop = BY_ID.get(way.to);
      if (!viewStop) continue;
      const angles: number[] = [];
      for (const vw of viewStop.ways) {
        if ('back' in vw) continue;
        const destRoom = roomOf(vw.to);
        if (destRoom === hereRoom || anchoredRooms.has(destRoom)) continue;
        const to = ROOMS[destRoom];
        if (to?.plan === from.plan) angles.push(doorwayBearing(hereRoom, destRoom));
      }
      if (angles.length > 0) {
        const east = angles.reduce((sum, angle) => sum + Math.sin(angle), 0);
        const north = angles.reduce((sum, angle) => sum + Math.cos(angle), 0);
        anchors.push({ u: mod1(way.u), angle: modTau(Math.atan2(east, north)) });
      }
    }
    if (anchors.length === 0) continue;
    anchors.sort((a, b) => a.u - b.u);
    const deduped: RingAnchor[] = [];
    for (const anchor of anchors) {
      const prev = deduped[deduped.length - 1];
      if (!prev || Math.abs(anchor.u - prev.u) > 1e-6) deduped.push(anchor);
    }
    if (deduped.length >= 2) {
      let valid = true;
      let total = 0;
      for (let i = 0; i < deduped.length; i++) {
        const curr = deduped[i];
        const next = deduped[(i + 1) % deduped.length];
        if (!curr || !next) continue;
        const delta = modTau(next.angle - curr.angle);
        if (delta <= 1e-4) {
          valid = false;
          break;
        }
        total += delta;
      }
      if (!valid || Math.abs(total - TAU) > 1e-3) continue;
    }
    map.set(stop.id, deduped);
  }
  return map;
})();

function ringFacing(stopId: string, u: number): number | undefined {
  const anchors = RING_ANCHORS.get(stopId);
  if (!anchors || anchors.length === 0) return undefined;
  const nu = mod1(u);
  const first = anchors[0];
  if (!first) return undefined;
  if (anchors.length === 1) return modTau(first.angle + (nu - first.u) * TAU);
  let idx = anchors.length - 1;
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (a && b && nu >= a.u && nu < b.u) {
      idx = i;
      break;
    }
  }
  const curr = anchors[idx];
  const next = anchors[(idx + 1) % anchors.length];
  if (!curr || !next) return undefined;
  const spanU = mod1(next.u - curr.u);
  const du = mod1(nu - curr.u);
  const t = spanU > 1e-6 ? du / spanU : 0;
  const spanA = modTau(next.angle - curr.angle);
  return modTau(curr.angle + t * spanA);
}

/** Ring position (u in [0, 1)) whose compass heading matches `heading` on the plan. */
export function ringUForHeading(stopId: string, heading: number): number | undefined {
  const anchors = RING_ANCHORS.get(stopId);
  if (!anchors || anchors.length === 0) return undefined;
  const target = modTau(heading);
  const first = anchors[0];
  if (!first) return undefined;
  if (anchors.length === 1) return mod1(first.u + modTau(target - first.angle) / TAU);
  for (let i = 0; i < anchors.length; i++) {
    const curr = anchors[i];
    const next = anchors[(i + 1) % anchors.length];
    if (!curr || !next) continue;
    const spanA = modTau(next.angle - curr.angle);
    const da = modTau(target - curr.angle);
    if (da <= spanA + 1e-6) {
      const spanU = mod1(next.u - curr.u);
      const t = spanA > 1e-6 ? Math.min(1, da / spanA) : 0;
      return mod1(curr.u + t * spanU);
    }
  }
  return first.u;
}

/**
 * Which way on the plan the middle of each stop's picture looks. Worked out from the stop's
 * own doorways, and propagated to dead-end/turn views that have no cross-room doorway of their own.
 */
const FACES = ((): Map<string, number> => {
  const faces = new Map<string, number>();
  const known = new Set<string>();
  for (const stop of STOPS) {
    const from = ROOMS[roomOf(stop.id)];
    const hasForward =
      !('ring' in stop) &&
      stop.ways.some((way) => {
        if ('back' in way) return false;
        const to = ROOMS[roomOf(way.to)];
        return from !== undefined && to !== undefined && to !== from && to.plan === from.plan;
      });
    let east = 0;
    let north = 0;
    for (const way of stop.ways) {
      if (hasForward && 'back' in way) continue;
      const to = ROOMS[roomOf(way.to)];
      if (!from || !to || to === from || to.plan !== from.plan) continue;
      const behind = 'back' in way && !('ring' in stop);
      const b = doorwayBearing(stop.id, way.to);
      const face = behind ? b + Math.PI : b - across(stop, way.u);
      east += Math.sin(face);
      north += Math.cos(face);
    }
    if (east !== 0 || north !== 0) {
      faces.set(stop.id, Math.atan2(east, north));
      known.add(stop.id);
    }
  }
  for (let pass = 0; pass < 4; pass++) {
    let added = false;
    for (const stop of STOPS) {
      if (known.has(stop.id)) continue;
      const hereRoom = ROOMS[roomOf(stop.id)];
      if (!hereRoom) continue;
      let resolved: number | undefined;
      for (const parent of STOPS) {
        if (!known.has(parent.id) && !RING_ANCHORS.has(parent.id)) continue;
        const parentRoom = ROOMS[roomOf(parent.id)];
        if (parentRoom?.plan !== hereRoom.plan) continue;
        const entry = parent.ways.find((way) => way.to === stop.id);
        if (entry) {
          resolved =
            parentRoom === hereRoom
              ? (ringFacing(parent.id, entry.u) ??
                (faces.get(parent.id) ?? 0) + across(parent, entry.u))
              : doorwayBearing(parent.id, stop.id);
          break;
        }
        const turns = turnsOf(parent);
        if (turns?.right === stop.id) {
          const delta = turns.left === stop.id ? Math.PI : Math.PI / 2;
          resolved = (faces.get(parent.id) ?? 0) + delta;
          break;
        }
        if (turns?.left === stop.id) {
          const delta = turns.right === stop.id ? Math.PI : -Math.PI / 2;
          resolved = (faces.get(parent.id) ?? 0) + delta;
          break;
        }
      }
      if (resolved !== undefined) {
        faces.set(stop.id, resolved);
        known.add(stop.id);
        added = true;
      }
    }
    if (!added) break;
  }
  for (const stop of STOPS) {
    if (!faces.has(stop.id)) faces.set(stop.id, 0);
  }
  return faces;
})();

/** Which way on the plan a visitor faces, looking at `u` across the picture of `stop`. */
export function facing(stop: string, u: number): number {
  const ring = ringFacing(stop, u);
  if (ring !== undefined) return ring;
  const data = BY_ID.get(stop);
  return (FACES.get(stop) ?? 0) + (data ? across(data, u) : 0);
}

export interface PlanRoomRect {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface PlanShortcutRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly targetPlan: PlanId;
  readonly kind: 'stair' | 'house';
  readonly roomId: string;
}

export interface DrawPlanOptions {
  /** Which floor to draw; defaults to the floor `here` is on. */
  plan?: PlanId;
  /** Full-size view: writes room names, legend cues, and centers inside `box`. */
  detailed?: boolean;
  /** Looks up the translated name for a room id. */
  label?: (roomId: string) => string;
  /** Short floor tag for the mini-map badge (`1F`, `2F`). */
  floorTag?: string;
  /** Rooms that still have an unfound item or unread note. */
  pendingRooms?: ReadonlySet<string>;
  /** Visited room selected for fast travel. */
  selected?: string | null;
  /** Labels drawn beside cross-house threshold walls (gate -> H2, alley -> H1). */
  crossLabels?: Readonly<Record<string, string>>;
  /** Receives clickable stair and cross-house badge bounds in detailed view. */
  onShortcuts?: (shortcuts: readonly PlanShortcutRect[]) => void;
  /** Overall opacity applied to every plan element (0..1). */
  alpha?: number;
}

interface FittedLabel {
  fontPx: number;
  lines: readonly string[];
  vertical: boolean;
}

function wrapTokens(
  ctx: CanvasRenderingContext2D,
  tokens: readonly string[],
  maxWidth: number,
  maxLines: number,
): readonly string[] | null {
  const join = (list: readonly string[]): string => list.join(' ').replace(/- /gu, '-');
  const full = join(tokens);
  if (ctx.measureText(full).width <= maxWidth) return [full];
  if (maxLines <= 1) return null;
  if (maxLines === 2 && tokens.length >= 2) {
    let best = -1;
    let bestMax = Infinity;
    for (let i = 1; i < tokens.length; i++) {
      const a = join(tokens.slice(0, i));
      const b = join(tokens.slice(i));
      const mw = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
      if (mw <= maxWidth && mw < bestMax) {
        bestMax = mw;
        best = i;
      }
    }
    if (best > 0) return [join(tokens.slice(0, best)), join(tokens.slice(best))];
    return null;
  }
  const lines: string[] = [];
  let current: string[] = [];
  for (const token of tokens) {
    const next = [...current, token];
    if (current.length > 0 && ctx.measureText(join(next)).width > maxWidth) {
      lines.push(join(current));
      current = [token];
      if (ctx.measureText(token).width > maxWidth) return null;
    } else {
      current = next;
    }
  }
  if (current.length > 0) lines.push(join(current));
  if (lines.length > maxLines || lines.some((one) => ctx.measureText(one).width > maxWidth)) {
    return null;
  }
  return lines;
}

function fitLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  bw: number,
  bh: number,
): FittedLabel {
  const vertical = bh > bw * 1.5 && bw < 52;
  const availW = Math.max(8, (vertical ? bh : bw) - 8);
  const availH = Math.max(8, (vertical ? bw : bh) - 8);
  const tokens = text
    .trim()
    .split(/\s+/u)
    .flatMap((word) => (word.includes('-') ? word.split(/(?<=-)/u).filter(Boolean) : [word]));
  const startPx = Math.max(6, Math.min(13, Math.floor(Math.min(availW, availH) * 0.34)));
  for (let fontPx = startPx; fontPx >= 6; fontPx--) {
    ctx.font = `${String(fontPx)}px "DotGothic16", monospace`;
    const maxLines = Math.max(1, Math.min(3, Math.floor(availH / (fontPx * 1.12))));
    const lines = wrapTokens(ctx, tokens, availW, maxLines);
    if (lines !== null) return { fontPx, lines, vertical };
  }
  ctx.font = '6px "DotGothic16", monospace';
  return {
    fontPx: 6,
    lines: wrapTokens(ctx, tokens, Infinity, 2) ?? [text],
    vertical,
  };
}

/**
 * Draws a floor plan into the box (x, y, wide, high) of `ctx`. Rooms walked through are filled in,
 * reachable adjacent rooms are subtly highlighted, shared doorways break the wall cleanly, stairs
 * carry a step icon, and an arrow shows where the visitor stands and which way they face.
 */
export function drawPlan(
  ctx: CanvasRenderingContext2D,
  box: readonly [number, number, number, number],
  here: string,
  heading: number,
  seen: ReadonlySet<string>,
  options: DrawPlanOptions = {},
): readonly PlanRoomRect[] {
  const currentPlan = planOf(here);
  const activePlan = options.plan ?? currentPlan;
  if (activePlan === undefined) return [];
  const detailed = options.detailed === true;
  const a = options.alpha ?? 1;
  const rooms = Object.entries(ROOMS).filter(([, room]) => room.plan === activePlan);
  let left = Infinity;
  let right = -Infinity;
  let bottom = Infinity;
  let top = -Infinity;
  const ground = activePlan.replace('-up', '');
  for (const room of Object.values(ROOMS)) {
    if (!room.plan.startsWith(ground)) continue;
    left = Math.min(left, room.box[0]);
    right = Math.max(right, room.box[0] + room.box[2]);
    bottom = Math.min(bottom, room.box[1]);
    top = Math.max(top, room.box[1] + room.box[3]);
  }
  const [x, y, wide, high] = box;
  const rotate = detailed && top - bottom > (right - left) * 1.4 && wide > high * 1.3;
  const spanW = rotate ? top - bottom : right - left;
  const spanH = rotate ? right - left : top - bottom;
  const pad = detailed ? 0.8 : 0;
  const mat = Math.min(wide / (spanW + pad), high / (spanH + pad));
  const drawW = spanW * mat;
  const drawH = spanH * mat;
  const ox = detailed ? x + (wide - drawW) / 2 : x;
  const oy = detailed ? y + (high - drawH) / 2 : y + high - drawH;
  const px = (mx: number, my: number): number =>
    rotate ? ox + (my - bottom) * mat : ox + (mx - left) * mat;
  const py = (mx: number, my: number): number =>
    rotate ? oy + (mx - left) * mat : oy + (top - my) * mat;
  const roomBox = (
    rx: number,
    ry: number,
    rw: number,
    rh: number,
  ): readonly [number, number, number, number] =>
    rotate
      ? [px(rx, ry), py(rx, ry), rh * mat, rw * mat]
      : [px(rx, ry + rh), py(rx, ry + rh), rw * mat, rh * mat];
  const line = Math.max(1, mat * 0.08);

  const adjacent = new Set<string>();
  for (const id of seen) {
    for (const next of NEIGHBORS.get(id) ?? []) {
      if (!seen.has(next)) adjacent.add(next);
    }
  }

  ctx.save();
  const topPad = detailed ? mat * 0.35 : mat * 0.55;
  ctx.globalAlpha = a;
  ctx.fillStyle = detailed ? '#0d0a09e6' : '#0a0809ba';
  ctx.fillRect(ox - mat * 0.4, oy - topPad, drawW + mat * 0.8, drawH + topPad + mat * 0.4);
  ctx.strokeStyle = '#f3e7cf38';
  ctx.lineWidth = Math.max(1, line * 0.8);
  ctx.strokeRect(ox - mat * 0.4, oy - topPad, drawW + mat * 0.8, drawH + topPad + mat * 0.4);

  const rects: PlanRoomRect[] = [];
  const shortcuts: PlanShortcutRect[] = [];
  const currentRoom = roomOf(here);
  for (const [id, room] of rooms) {
    const [bx, by, bw, bh] = roomBox(...room.box);
    rects.push({ id, x: bx, y: by, w: bw, h: bh });
    const walked = seen.has(id);
    const current = id === currentRoom;
    const selected = detailed && walked && options.selected === id;
    const adj = !walked && adjacent.has(id);
    if (walked) {
      ctx.globalAlpha = (current ? 1 : 0.68) * a;
      ctx.fillStyle = COLOURS[room.ground];
      ctx.fillRect(bx, by, bw, bh);
      if (selected) {
        ctx.globalAlpha = 0.2 * a;
        ctx.fillStyle = '#ffe14d';
        ctx.fillRect(bx, by, bw, bh);
      }
    } else if (adj) {
      ctx.globalAlpha = 0.1 * a;
      ctx.fillStyle = '#f3e7cf';
      ctx.fillRect(bx, by, bw, bh);
    }
    ctx.lineWidth = selected ? line * 1.9 : current ? line * 1.45 : line;
    ctx.globalAlpha = (selected || current ? 1 : walked ? 0.88 : adj ? 0.55 : 0.22) * a;
    ctx.strokeStyle = selected ? '#fff6e4' : current ? '#ffe14d' : '#f3e7cf';
    const inset = ctx.lineWidth / 2;
    ctx.strokeRect(bx + inset, by + inset, bw - ctx.lineWidth, bh - ctx.lineWidth);
  }

  // doorway openings across shared walls
  for (const door of DOORS) {
    if (door.plan !== activePlan) continue;
    if (!seen.has(door.a) && !seen.has(door.b)) continue;
    const ax = px(door.x0, door.y0);
    const ay = py(door.x0, door.y0);
    const bx = px(door.x1, door.y1);
    const by = py(door.x1, door.y1);
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 2) continue;
    const ux = (bx - ax) / len;
    const uy = (by - ay) / len;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const half = Math.min(len * 0.28, mat * 0.34);
    ctx.globalAlpha = a;
    ctx.strokeStyle = '#181210';
    ctx.lineWidth = line * 2.5;
    ctx.beginPath();
    ctx.moveTo(mx - ux * half, my - uy * half);
    ctx.lineTo(mx + ux * half, my + uy * half);
    ctx.stroke();
    ctx.strokeStyle = '#ffe6a8';
    ctx.lineWidth = Math.max(1, line * 1.15);
    ctx.beginPath();
    ctx.moveTo(mx - ux * half * 0.82, my - uy * half * 0.82);
    ctx.lineTo(mx + ux * half * 0.82, my + uy * half * 0.82);
    ctx.stroke();
  }

  // stairs, pending markers & cross-house gate markers
  for (const [id, room] of rooms) {
    if (!seen.has(id)) continue;
    const [bx, by, bw, bh] = roomBox(...room.box);
    const stair = STAIRS.get(id);
    if (stair !== undefined) {
      const sw = Math.min(bw * 0.28, mat * 0.56);
      const sh = Math.min(bh * 0.28, mat * 0.44);
      const sx = bx + bw - sw - line * 1.8;
      const sy = by + line * 1.8;
      ctx.globalAlpha = 0.92 * a;
      ctx.strokeStyle = '#fff4d6';
      ctx.lineWidth = Math.max(1, line * 0.85);
      for (let step = 0; step < 3; step++) {
        const yStep = sy + ((step + 0.5) * sh) / 3;
        ctx.beginPath();
        ctx.moveTo(sx + (step * sw) / 6, yStep);
        ctx.lineTo(sx + sw, yStep);
        ctx.stroke();
      }
      if (detailed) {
        const mark = stair === 'up' ? '▲' : stair === 'down' ? '▼' : '▲▼';
        ctx.fillStyle = '#ffe14d';
        ctx.font = `${String(Math.max(7, Math.round(mat * 0.2)))}px "DotGothic16", monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(mark, sx - line, sy);
        const targetPlan: PlanId =
          activePlan === 'one'
            ? 'one-up'
            : activePlan === 'one-up'
              ? 'one'
              : activePlan === 'two'
                ? 'two-up'
                : 'two';
        shortcuts.push({
          x: sx - mat * 0.38,
          y: sy - line,
          w: sw + mat * 0.44,
          h: sh + line * 2,
          targetPlan,
          kind: 'stair',
          roomId: id,
        });
      }
    }
    if (detailed && options.pendingRooms?.has(id) === true) {
      const dotR = Math.max(2.2, mat * 0.1);
      ctx.globalAlpha = 0.92 * a;
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath();
      ctx.arc(bx + bw - line * 2 - dotR, by + bh - line * 2 - dotR, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    if (HOUSE_LINKS.has(id)) {
      const [rx, ry, rw, rh] = room.box;
      const wy = id === 'alley' ? ry : ry + rh;
      ctx.globalAlpha = 0.95 * a;
      ctx.strokeStyle = '#ffe14d';
      ctx.lineWidth = line * 2;
      ctx.beginPath();
      ctx.moveTo(px(rx + rw / 2 - 0.35, wy), py(rx + rw / 2 - 0.35, wy));
      ctx.lineTo(px(rx + rw / 2 + 0.35, wy), py(rx + rw / 2 + 0.35, wy));
      ctx.stroke();
      const cross = detailed ? options.crossLabels?.[id] : undefined;
      if (cross !== undefined) {
        const barX = px(rx + rw / 2, wy);
        const barY = py(rx + rw / 2, wy);
        const tagPx = Math.max(8, Math.round(mat * 0.22));
        ctx.save();
        ctx.font = `bold ${String(tagPx)}px "DotGothic16", monospace`;
        const pillW = ctx.measureText(cross).width + tagPx * 0.9;
        const pillH = tagPx * 1.35;
        const cx = Math.max(x + pillW / 2 + 2, Math.min(x + wide - pillW / 2 - 2, barX));
        const nudgeY = rotate ? 0 : barY < by + bh / 2 ? -pillH * 0.7 : pillH * 0.7;
        const cy = Math.max(y + pillH / 2 + 2, Math.min(y + high - pillH / 2 - 2, barY + nudgeY));
        ctx.globalAlpha = 0.95 * a;
        ctx.fillStyle = '#1a120ce6';
        ctx.fillRect(cx - pillW / 2, cy - pillH / 2, pillW, pillH);
        ctx.strokeStyle = '#ffe14d';
        ctx.lineWidth = Math.max(1, line * 0.8);
        ctx.strokeRect(cx - pillW / 2, cy - pillH / 2, pillW, pillH);
        ctx.fillStyle = '#ffe14d';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cross, cx, cy);
        ctx.restore();
        shortcuts.push({
          x: cx - pillW / 2 - 4,
          y: cy - pillH / 2 - 4,
          w: pillW + 8,
          h: pillH + 8,
          targetPlan: id === 'gate' ? 'two' : 'one',
          kind: 'house',
          roomId: id,
        });
      }
    }
  }

  // the visitor: an arrowhead pointing the way they look (drawn under labels in detailed view)
  const drawVisitor = (): void => {
    if (currentPlan !== activePlan) return;
    const mine = ROOMS[currentRoom];
    if (!mine) return;
    const [cx, cy] = middle(mine);
    const size = mat * (detailed ? 0.34 : 0.7);
    ctx.save();
    ctx.globalAlpha = (detailed ? 0.85 : 1) * a;
    ctx.translate(px(cx, cy), py(cx, cy));
    ctx.rotate(heading + (rotate ? Math.PI / 2 : 0));
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.7, size * 0.7);
    ctx.lineTo(0, size * 0.3);
    ctx.lineTo(-size * 0.7, size * 0.7);
    ctx.closePath();
    ctx.fillStyle = '#ffe14d';
    ctx.strokeStyle = '#1a0f0a';
    ctx.lineWidth = line;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  // labels: room names in detailed view, or compact floor tag in mini-map
  if (detailed) {
    drawVisitor();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [id, room] of rooms) {
      const walked = seen.has(id);
      if (!walked && !adjacent.has(id)) continue;
      const [bx, by, bw, bh] = roomBox(...room.box);
      const text = walked ? (options.label?.(id) ?? id) : '?';
      const { fontPx, lines, vertical } = fitLabel(ctx, text, bw, bh);
      const gap = fontPx * 1.12;
      const startY = -((lines.length - 1) * gap) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx + line, by + line, Math.max(0, bw - line * 2), Math.max(0, bh - line * 2));
      ctx.clip();
      ctx.translate(bx + bw / 2, by + bh / 2);
      if (vertical) ctx.rotate(-Math.PI / 2);
      ctx.font = `${String(fontPx)}px "DotGothic16", monospace`;
      ctx.globalAlpha = (walked ? 0.95 : 0.6) * a;
      ctx.strokeStyle = '#0d0907e0';
      ctx.lineWidth = Math.max(2, fontPx * 0.24);
      ctx.fillStyle = walked ? '#fff6e4' : '#f3e7cf';
      for (const [i, one] of lines.entries()) {
        const ty = startY + i * gap;
        ctx.strokeText(one, 0, ty);
        ctx.fillText(one, 0, ty);
      }
      ctx.restore();
    }
  } else {
    const tag = options.floorTag ?? (activePlan.endsWith('-up') ? '2F' : '1F');
    const tagPx = Math.max(8, Math.round(mat * 0.5));
    ctx.globalAlpha = 0.92 * a;
    ctx.font = `bold ${String(tagPx)}px "DotGothic16", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText(tag, ox - mat * 0.25, oy - mat * 0.48);
    drawVisitor();
  }
  ctx.restore();
  options.onShortcuts?.(shortcuts);
  return rects;
}
