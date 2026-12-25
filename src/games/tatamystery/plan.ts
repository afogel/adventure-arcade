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
  // house one, the lattice house (varied doma passage width, larger formal back room, stout kura)
  street: { plan: 'one', box: [0, -1.25, 6.4, 1.25], ground: 'earth' },
  front: { plan: 'one', box: [0, 0, 3.8, 2.3], ground: 'mats' },
  brazier: { plan: 'one', box: [0, 2.3, 4.4, 2.1], ground: 'mats' },
  boxstairs: { plan: 'one', box: [0, 4.4, 3.8, 1.9], ground: 'mats' },
  backroom: { plan: 'one', box: [0, 6.3, 4.2, 2.7], ground: 'mats' },
  entrance: { plan: 'one', box: [3.8, 0, 2.6, 2.3], ground: 'earth' },
  passage: { plan: 'one', box: [4.4, 2.3, 2.0, 2.1], ground: 'earth' },
  kitchen: { plan: 'one', box: [3.8, 4.4, 2.6, 1.9], ground: 'earth' },
  wellcourt: { plan: 'one', box: [4.2, 6.3, 2.2, 2.7], ground: 'earth' },
  courtyard: { plan: 'one', box: [0, 9.0, 6.4, 2.1], ground: 'garden' },
  detached: { plan: 'one', box: [0, 11.1, 3.5, 2.3], ground: 'mats' },
  steps: { plan: 'one', box: [3.5, 11.1, 2.9, 1.0], ground: 'earth' },
  storehouse: { plan: 'one', box: [3.5, 12.1, 2.9, 2.4], ground: 'boards' },
  garden: { plan: 'one', box: [0, 13.4, 3.5, 2.1], ground: 'garden' },
  gate: { plan: 'one', box: [1.8, 15.5, 2.4, 0.9], ground: 'earth' },
  landing: { plan: 'one-up', box: [0, 4.4, 3.8, 1.9], ground: 'boards' },
  upperhall: { plan: 'one-up', box: [0, 0, 3.8, 4.4], ground: 'mats' },
  loft: { plan: 'one-up', box: [3.5, 12.1, 2.9, 2.4], ground: 'boards' },
  // house two, the lively house (eightmat ≈ 8.3, sixmat ≈ 6.0, great ≈ 10.8, broad kitchen, narrow hall)
  alley: { plan: 'two', box: [0, -1.2, 9.2, 1.2], ground: 'earth' },
  altar: { plan: 'two', box: [0, 0, 3.0, 2.2], ground: 'mats' },
  cabinet: { plan: 'two', box: [3.0, 0, 3.2, 2.2], ground: 'mats' },
  entry: { plan: 'two', box: [6.2, 0, 3.0, 1.6], ground: 'earth' },
  bkitchen: { plan: 'two', box: [6.2, 1.6, 3.0, 5.7], ground: 'earth' },
  great: { plan: 'two', box: [0, 2.2, 3.0, 3.6], ground: 'mats' },
  eightmat: { plan: 'two', box: [3.0, 2.2, 3.2, 2.6], ground: 'mats' },
  darkpass: { plan: 'two', box: [3.0, 4.8, 0.8, 2.5], ground: 'boards' },
  sixmat: { plan: 'two', box: [3.8, 4.8, 2.4, 2.5], ground: 'mats' },
  flowerwin: { plan: 'two', box: [0, 5.8, 1.5, 1.5], ground: 'mats' },
  bveranda: { plan: 'two', box: [1.5, 5.8, 1.5, 1.5], ground: 'boards' },
  hanging: { plan: 'two', box: [0, 7.3, 3.8, 2.0], ground: 'garden' },
  bcourt: { plan: 'two', box: [3.8, 7.3, 2.4, 2.0], ground: 'garden' },
  tea: { plan: 'two', box: [6.2, 7.3, 3.0, 2.0], ground: 'mats' },
  slant: { plan: 'two-up', box: [3.0, 0, 3.2, 2.5], ground: 'mats' },
};

/** Views that are another look at a room already on the plan. */
const SAME: Readonly<Record<string, string>> = {
  boxdrawers: 'boxstairs',
  'boxdrawers-shut': 'boxstairs',
  storelock: 'steps',
  'storelock-open': 'steps',
  toolswall: 'entrance',
  kitchenjars: 'kitchen',
  scrollclose: 'backroom',
  wellclose: 'wellcourt',
  'wellclose-drawn': 'wellcourt',
  kamidana: 'eightmat',
  'kamidana-open': 'eightmat',
  waterbasin: 'bcourt',
  'waterbasin-full': 'bcourt',
  hearthclose: 'tea',
  'hearthclose-tea': 'tea',
  altarclose: 'altar',
  'altarclose-complete': 'altar',
  brazieralcove: 'brazier',
  brazierchest: 'brazier',
  bkitchentansu: 'bkitchen',
  lofttrunk: 'loft',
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

interface TurnLinks {
  left?: string;
  right?: string;
}

const turnsOf = (stop: object): TurnLinks | undefined =>
  'turns' in stop && typeof stop.turns === 'object' && stop.turns !== null ? stop.turns : undefined;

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
  /** Rooms with an unsolved mechanism or key story lock (drawn as a vermilion diamond). */
  puzzleRooms?: ReadonlySet<string>;
  /** Visited room selected for fast travel. */
  selected?: string | null;
  /** Labels drawn beside cross-house threshold walls (gate -> H2, alley -> H1). */
  crossLabels?: Readonly<Record<string, string>>;
  /** Optional street/alley edge label drawn next to the main entry arrow in detailed view. */
  streetLabel?: string;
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

type Dir = 'N' | 'E' | 'S' | 'W';

/** Elongated real stair runs inside rooms: [fx, fy, fw, fh, direction] in room-relative 0..1 coordinates. */
const STAIR_RUNS: Readonly<Record<string, readonly [number, number, number, number, Dir]>> = {
  front: [0.64, 0.72, 0.3, 0.22, 'E'],
  upperhall: [0.64, 0.38, 0.3, 0.12, 'W'],
  boxstairs: [0.06, 0.68, 0.42, 0.24, 'E'],
  landing: [0.06, 0.68, 0.42, 0.24, 'W'],
  storehouse: [0.08, 0.14, 0.18, 0.62, 'N'],
  loft: [0.08, 0.14, 0.18, 0.62, 'S'],
  cabinet: [0.08, 0.7, 0.4, 0.22, 'E'],
  slant: [0.08, 0.64, 0.4, 0.19, 'W'],
};

/** Thick-walled fireproof storehouse rooms (kura). */
const KURA = new Set(['storehouse', 'loft']);

/** Street-facing rooms featuring latticework (koshi) or 2F plastered mushiko-mado windows on their south edge. */
const LATTICE_SOUTH = new Set(['front', 'upperhall', 'altar', 'cabinet', 'slant']);

/** Main street/alley entry edges: [roomId, x0Frac, fromNorth]. */
const ENTRY_ARROWS: readonly (readonly [string, number, boolean])[] = [
  ['entrance', 0.5, false],
  ['entry', 0.5, false],
  ['cabinet', 0.66, false],
];

/** Whether the room's south/north/east/west edge borders empty exterior space (no adjacent room on the same plan). */
function exteriorEdges(
  id: string,
  room: Room,
  samePlan: readonly (readonly [string, Room])[],
): readonly [boolean, boolean, boolean, boolean] {
  const [ax, ay, aw, ah] = room.box;
  const eps = 0.02;
  const hasNeighbor = (side: Dir): boolean =>
    samePlan.some(([otherId, other]) => {
      if (otherId === id) return false;
      const [bx, by, bw, bh] = other.box;
      if (side === 'N') {
        return Math.abs(ay + ah - by) < eps && Math.min(ax + aw, bx + bw) - Math.max(ax, bx) > 0.2;
      }
      if (side === 'S') {
        return (
          Math.abs(ay - (by + bh)) < eps && Math.min(ax + aw, bx + bw) - Math.max(ax, bx) > 0.2
        );
      }
      if (side === 'E') {
        return Math.abs(ax + aw - bx) < eps && Math.min(ay + ah, by + bh) - Math.max(ay, by) > 0.2;
      }
      return Math.abs(ax - (bx + bw)) < eps && Math.min(ay + ah, by + bh) - Math.max(ay, by) > 0.2;
    });
  return [!hasNeighbor('N'), !hasNeighbor('E'), !hasNeighbor('S'), !hasNeighbor('W')];
}

/**
 * Draws a floor plan into the box (x, y, wide, high) of `ctx`. Rooms walked through show subtle
 * surface textures (tatami layouts, wood planks, earth grain, garden stones & trees), realistic
 * thick exterior and kura walls, elongated stair flights, fixtures, entry arrows, and doorways.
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
  const pad = detailed ? (rotate ? 1.2 : 1.7) : 0;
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
  const worldLine = (x0: number, y0: number, x1: number, y1: number): void => {
    ctx.beginPath();
    ctx.moveTo(px(x0, y0), py(x0, y0));
    ctx.lineTo(px(x1, y1), py(x1, y1));
    ctx.stroke();
  };
  const worldFill = (rx: number, ry: number, rw: number, rh: number): void => {
    const [bx, by, bw, bh] = roomBox(rx, ry, rw, rh);
    ctx.fillRect(bx, by, bw, bh);
  };
  const worldStroke = (rx: number, ry: number, rw: number, rh: number): void => {
    const [bx, by, bw, bh] = roomBox(rx, ry, rw, rh);
    ctx.strokeRect(bx, by, bw, bh);
  };
  const line = Math.max(1, mat * 0.075);

  const adjacent = new Set<string>();
  for (const id of seen) {
    for (const next of NEIGHBORS.get(id) ?? []) {
      if (!seen.has(next)) adjacent.add(next);
    }
  }

  ctx.save();
  const topPad = detailed ? mat * 0.45 : mat * 0.55;
  const sidePad = detailed ? (rotate ? mat * 0.55 : mat * 1.15) : mat * 0.35;
  const botPad = detailed ? mat * 0.65 : mat * 0.35;
  ctx.globalAlpha = a;
  ctx.fillStyle = detailed ? '#140f0ce8' : '#0a0809c2';
  ctx.fillRect(ox - sidePad, oy - topPad, drawW + sidePad * 2, drawH + topPad + botPad);
  ctx.strokeStyle = detailed ? '#f3e7cf52' : '#f3e7cf3c';
  ctx.lineWidth = Math.max(1, line * 0.85);
  ctx.strokeRect(ox - sidePad, oy - topPad, drawW + sidePad * 2, drawH + topPad + botPad);

  // Subtle floor texture & surface fills for rooms
  const drawFloorDetail = (id: string, room: Room): void => {
    const [rx, ry, rw, rh] = room.box;
    const [bx, by, bw, bh] = roomBox(rx, ry, rw, rh);
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx + 1, by + 1, Math.max(0, bw - 2), Math.max(0, bh - 2));
    ctx.clip();
    if (room.ground === 'mats') {
      ctx.strokeStyle = '#2d2011';
      ctx.lineWidth = Math.max(0.6, line * 0.45);
      ctx.globalAlpha = (detailed ? 0.36 : 0.25) * a;
      if (id === 'eightmat') {
        // Authentic 8-mat pinwheel arrangement (4 perimeter mats + 4 inner)
        const mx = rw / 4;
        const my = rh / 4;
        worldStroke(rx + mx, ry + my, rw - mx * 2, rh - my * 2);
        worldLine(rx + mx, ry, rx + mx, ry + my * 2);
        worldLine(rx + rw - mx, ry + rh, rx + rw - mx, ry + rh - my * 2);
        worldLine(rx, ry + rh - my, rx + mx * 2, ry + rh - my);
        worldLine(rx + rw, ry + my, rx + rw - mx * 2, ry + my);
        worldLine(rx + rw / 2, ry + my, rx + rw / 2, ry + rh - my);
        worldLine(rx + mx, ry + rh / 2, rx + rw - mx, ry + rh / 2);
      } else if (id === 'sixmat') {
        const cols = 3;
        const rows = 2;
        for (let c = 1; c < cols; c++) {
          worldLine(rx + (rw * c) / cols, ry, rx + (rw * c) / cols, ry + rh);
        }
        for (let r = 1; r < rows; r++) {
          worldLine(rx, ry + (rh * r) / rows, rx + rw, ry + (rh * r) / rows);
        }
      } else {
        const cols = Math.max(1, Math.round(rw / 1.15));
        const rows = Math.max(1, Math.round(rh / 1.15));
        for (let c = 1; c < cols; c++) {
          worldLine(rx + (rw * c) / cols, ry, rx + (rw * c) / cols, ry + rh);
        }
        for (let r = 1; r < rows; r++) {
          worldLine(rx, ry + (rh * r) / rows, rx + rw, ry + (rh * r) / rows);
        }
      }
    } else if (room.ground === 'boards') {
      // Parallel wood floorboards (matches the Yoshida 2F wooden floor drawing)
      ctx.strokeStyle = '#24150a';
      ctx.lineWidth = Math.max(0.55, line * 0.4);
      ctx.globalAlpha = (detailed ? 0.4 : 0.28) * a;
      const runAlongX = rw >= rh * 0.85;
      const count = Math.max(3, Math.round((runAlongX ? rh : rw) / 0.36));
      for (let i = 1; i < count; i++) {
        if (runAlongX) {
          const ly = ry + (rh * i) / count;
          worldLine(rx, ly, rx + rw, ly);
        } else {
          const lx = rx + (rw * i) / count;
          worldLine(lx, ry, lx, ry + rh);
        }
      }
    } else if (room.ground === 'earth' && id !== 'street' && id !== 'alley') {
      // Subtle swept doma earthen grain
      ctx.fillStyle = '#241910';
      ctx.globalAlpha = (detailed ? 0.16 : 0.12) * a;
      const step = 0.55;
      for (let gy = ry + 0.3; gy < ry + rh - 0.15; gy += step) {
        for (let gx = rx + 0.3; gx < rx + rw - 0.15; gx += step) {
          ctx.beginPath();
          ctx.arc(px(gx, gy), py(gx, gy), Math.max(0.7, mat * 0.03), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (room.ground === 'garden') {
      // Architectural stepping stones & dotted foliage canopies (inspired by the Yoshida site plan)
      ctx.globalAlpha = (detailed ? 0.55 : 0.42) * a;
      ctx.fillStyle = '#d4ccb8';
      const stones: readonly (readonly [number, number, number])[] =
        id === 'courtyard'
          ? [
              [0.24, 0.52, 0.16],
              [0.37, 0.42, 0.14],
              [0.52, 0.48, 0.15],
              [0.64, 0.58, 0.14],
              [0.74, 0.42, 0.13],
            ]
          : id === 'garden'
            ? [
                [0.28, 0.32, 0.14],
                [0.44, 0.52, 0.15],
                [0.56, 0.72, 0.14],
              ]
            : id === 'hanging'
              ? [
                  [0.22, 0.45, 0.14],
                  [0.46, 0.52, 0.13],
                  [0.72, 0.4, 0.14],
                ]
              : [
                  [0.25, 0.35, 0.13],
                  [0.52, 0.55, 0.12],
                ];
      for (const [fx, fy, sr] of stones) {
        const sx = px(rx + rw * fx, ry + rh * fy);
        const sy = py(rx + rw * fx, ry + rh * fy);
        ctx.beginPath();
        ctx.ellipse(sx, sy, mat * sr, mat * sr * 0.72, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      const trees: readonly (readonly [number, number, number])[] =
        id === 'courtyard'
          ? [
              [0.12, 0.72, 0.46],
              [0.88, 0.26, 0.42],
              [0.9, 0.76, 0.32],
            ]
          : id === 'garden'
            ? [
                [0.14, 0.74, 0.48],
                [0.84, 0.76, 0.38],
                [0.18, 0.2, 0.34],
              ]
            : id === 'hanging'
              ? [
                  [0.1, 0.8, 0.38],
                  [0.86, 0.78, 0.34],
                ]
              : [[0.84, 0.78, 0.32]];
      for (const [fx, fy, tr] of trees) {
        const tx = px(rx + rw * fx, ry + rh * fy);
        const ty = py(rx + rw * fx, ry + rh * fy);
        ctx.fillStyle = '#36582c';
        ctx.beginPath();
        ctx.arc(tx, ty, mat * tr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#89b473';
        ctx.lineWidth = Math.max(0.7, line * 0.5);
        ctx.setLineDash([Math.max(1.5, mat * 0.1), Math.max(1, mat * 0.08)]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  };

  // Architectural room fixtures matching actual sub-views and brochure motifs
  const drawFixtures = (id: string, room: Room): void => {
    const [rx, ry, rw, rh] = room.box;
    ctx.save();
    ctx.globalAlpha = (detailed ? 0.78 : 0.6) * a;
    const strokeInk = '#2c1c10';
    const warmWood = '#6f482a';
    ctx.strokeStyle = strokeInk;
    ctx.lineWidth = Math.max(0.75, line * 0.55);

    if (id === 'brazier') {
      // Match 404.png / 405.png wall order clockwise from boxstairs (N):
      // NE storage alcove (mats/baskets), ENE gilded alcove, SE broom niche, W tokonoma, NW chest
      ctx.fillStyle = warmWood;
      // NE storage alcove between boxstairs and passage
      worldFill(rx + rw - 1.38, ry + rh - 0.44, 0.9, 0.38);
      worldStroke(rx + rw - 1.38, ry + rh - 0.44, 0.9, 0.38);
      ctx.strokeStyle = '#efe2c8';
      worldLine(rx + rw - 1.24, ry + rh - 0.25, rx + rw - 0.62, ry + rh - 0.25);
      // ENE gilded shrine alcove north of the passage doorway opening
      ctx.strokeStyle = strokeInk;
      ctx.fillStyle = '#b48a3e';
      worldFill(rx + rw - 0.42, ry + rh - 0.62, 0.36, 0.54);
      worldStroke(rx + rw - 0.42, ry + rh - 0.62, 0.36, 0.54);
      // SE broom & basket niche just south of the passage doorway
      ctx.fillStyle = '#5a3d24';
      worldFill(rx + rw - 0.4, ry + 0.08, 0.34, 0.44);
      worldStroke(rx + rw - 0.4, ry + 0.08, 0.34, 0.44);
      // W shallow tokonoma scroll ledge
      ctx.fillStyle = warmWood;
      worldFill(rx + 0.06, ry + rh * 0.26, 0.28, rh * 0.44);
      worldStroke(rx + 0.06, ry + rh * 0.26, 0.28, rh * 0.44);
      ctx.strokeStyle = '#efe2c8';
      worldLine(rx + 0.14, ry + rh * 0.34, rx + 0.14, ry + rh * 0.62);
      // NW iron-bound chest just west of the boxstairs doorway
      ctx.strokeStyle = strokeInk;
      ctx.fillStyle = '#4e3322';
      worldFill(rx + 0.36, ry + rh - 0.44, 0.52, 0.36);
      worldStroke(rx + 0.36, ry + rh - 0.44, 0.52, 0.36);
      // Center brazier hearth
      const bx = px(rx + rw * 0.5, ry + rh * 0.5);
      const by = py(rx + rw * 0.5, ry + rh * 0.5);
      ctx.fillStyle = '#3b2b25';
      ctx.beginPath();
      ctx.arc(bx, by, mat * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (id === 'backroom') {
      // Recessed tokonoma alcove along north edge with hanging scroll bar
      ctx.fillStyle = warmWood;
      worldFill(rx + rw * 0.16, ry + rh - 0.42, rw * 0.52, 0.36);
      worldStroke(rx + rw * 0.16, ry + rh - 0.42, rw * 0.52, 0.36);
      ctx.strokeStyle = '#efe2c8';
      worldLine(rx + rw * 0.3, ry + rh - 0.12, rx + rw * 0.54, ry + rh - 0.12);
    } else if (id === 'kitchen') {
      // Kamado cooking stove counter & two cast-iron kettle rings
      ctx.fillStyle = '#463830';
      worldFill(rx + rw - 0.72, ry + 0.22, 0.64, rh - 0.44);
      worldStroke(rx + rw - 0.72, ry + 0.22, 0.64, rh - 0.44);
      for (const fy of [0.35, 0.65]) {
        const kx = px(rx + rw - 0.4, ry + rh * fy);
        const ky = py(rx + rw - 0.4, ry + rh * fy);
        ctx.fillStyle = '#201816';
        ctx.beginPath();
        ctx.arc(kx, ky, mat * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#bfa684';
        ctx.stroke();
      }
    } else if (id === 'wellcourt') {
      // Circular stone well curb
      const wx = px(rx + rw * 0.52, ry + rh * 0.48);
      const wy = py(rx + rw * 0.52, ry + rh * 0.48);
      ctx.fillStyle = '#9b968a';
      ctx.beginPath();
      ctx.arc(wx, wy, mat * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#233642';
      ctx.beginPath();
      ctx.arc(wx, wy, mat * 0.26, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'loft') {
      // Storehouse trunk rectangle (echoes Yoshida 2F model/chest box)
      ctx.fillStyle = '#5c3c24';
      worldFill(rx + rw * 0.44, ry + rh * 0.28, rw * 0.42, rh * 0.44);
      worldStroke(rx + rw * 0.44, ry + rh * 0.28, rw * 0.42, rh * 0.44);
    } else if (id === 'altar') {
      // Family altar niche along the west wall
      ctx.fillStyle = '#3f291c';
      worldFill(rx + 0.08, ry + rh * 0.24, 0.42, rh * 0.52);
      ctx.strokeStyle = '#d4aa54';
      worldStroke(rx + 0.08, ry + rh * 0.24, 0.42, rh * 0.52);
    } else if (id === 'eightmat') {
      // Household shrine (kamidana) shelf bar along the east-north edge
      ctx.fillStyle = warmWood;
      worldFill(rx + rw * 0.58, ry + rh - 0.36, rw * 0.34, 0.28);
      worldStroke(rx + rw * 0.58, ry + rh - 0.36, rw * 0.34, 0.28);
    } else if (id === 'great') {
      // Recessed formal tokonoma alcove along the west wall
      ctx.fillStyle = warmWood;
      worldFill(rx + 0.08, ry + rh * 0.22, 0.44, rh * 0.56);
      worldStroke(rx + 0.08, ry + rh * 0.22, 0.44, rh * 0.56);
    } else if (id === 'bkitchen') {
      // Long wall tansu cabinet + hearth counter along the east wall
      ctx.fillStyle = '#523420';
      worldFill(rx + rw - 0.62, ry + rh * 0.14, 0.52, rh * 0.34);
      worldStroke(rx + rw - 0.62, ry + rh * 0.14, 0.52, rh * 0.34);
      ctx.fillStyle = '#463830';
      worldFill(rx + rw - 0.72, ry + rh * 0.56, 0.62, rh * 0.3);
      worldStroke(rx + rw - 0.72, ry + rh * 0.56, 0.62, rh * 0.3);
      for (const fy of [0.64, 0.78]) {
        const kx = px(rx + rw - 0.42, ry + rh * fy);
        const ky = py(rx + rw - 0.42, ry + rh * fy);
        ctx.fillStyle = '#201816';
        ctx.beginPath();
        ctx.arc(kx, ky, mat * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'bcourt') {
      // Stone water basin (tsukubai)
      const wx = px(rx + rw * 0.64, ry + rh * 0.34);
      const wy = py(rx + rw * 0.64, ry + rh * 0.34);
      ctx.fillStyle = '#90958b';
      ctx.beginPath();
      ctx.arc(wx, wy, mat * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#335966';
      ctx.beginPath();
      ctx.arc(wx, wy, mat * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'tea') {
      // Sunken square irori hearth
      ctx.fillStyle = '#362620';
      worldFill(rx + rw * 0.36, ry + rh * 0.34, 0.68, 0.68);
      ctx.strokeStyle = '#d4b48a';
      worldStroke(rx + rw * 0.36, ry + rh * 0.34, 0.68, 0.68);
    }
    ctx.restore();
  };

  const rects: PlanRoomRect[] = [];
  const shortcuts: PlanShortcutRect[] = [];
  const currentRoom = roomOf(here);

  // 1. Room fills, floor textures, and interior fixtures
  for (const [id, room] of rooms) {
    const [bx, by, bw, bh] = roomBox(...room.box);
    rects.push({ id, x: bx, y: by, w: bw, h: bh });
    const walked = seen.has(id);
    const current = id === currentRoom;
    const selected = detailed && walked && options.selected === id;
    const adj = !walked && adjacent.has(id);
    if (walked) {
      ctx.globalAlpha = (current ? 1 : 0.72) * a;
      ctx.fillStyle = COLOURS[room.ground];
      ctx.fillRect(bx, by, bw, bh);
      drawFloorDetail(id, room);
      if (selected) {
        ctx.globalAlpha = 0.22 * a;
        ctx.fillStyle = '#ffe14d';
        ctx.fillRect(bx, by, bw, bh);
      }
      if (detailed || room.ground === 'garden' || id === 'wellcourt' || id === 'tea') {
        drawFixtures(id, room);
      }
    } else if (adj) {
      ctx.globalAlpha = 0.12 * a;
      ctx.fillStyle = '#f3e7cf';
      ctx.fillRect(bx, by, bw, bh);
    }
  }

  // 2. Thin interior partition walls, then bold exterior perimeter & fireproof kura walls
  for (const [id, room] of rooms) {
    const [rx, ry, rw, rh] = room.box;
    const [bx, by, bw, bh] = roomBox(rx, ry, rw, rh);
    const walked = seen.has(id);
    const current = id === currentRoom;
    const selected = detailed && walked && options.selected === id;
    const adj = !walked && adjacent.has(id);
    const [extN, extE, extS, extW] = exteriorEdges(id, room, rooms);

    // Base thin partition outline
    ctx.lineWidth = Math.max(0.9, line * 0.85);
    ctx.globalAlpha = (walked ? 0.8 : adj ? 0.48 : 0.22) * a;
    ctx.strokeStyle = '#efe2c8';
    ctx.strokeRect(
      bx + ctx.lineWidth / 2,
      by + ctx.lineWidth / 2,
      bw - ctx.lineWidth,
      bh - ctx.lineWidth,
    );

    // Thick structural outer walls (and extra-thick kura walls)
    if (walked || adj) {
      const kura = KURA.has(id);
      const extWLine = Math.max(1.8, line * (kura ? 2.6 : 1.75));
      ctx.strokeStyle = kura ? '#f5e8cc' : '#fbf2de';
      ctx.globalAlpha = (walked ? (kura ? 0.96 : 0.9) : 0.52) * a;
      ctx.lineWidth = extWLine;
      if (extN) worldLine(rx, ry + rh, rx + rw, ry + rh);
      if (extE) worldLine(rx + rw, ry, rx + rw, ry + rh);
      if (extS) worldLine(rx, ry, rx + rw, ry);
      if (extW) worldLine(rx, ry, rx, ry + rh);
    }

    // Highlight current / selected room crisply inside its walls
    if (selected || current) {
      ctx.lineWidth = selected ? line * 1.9 : line * 1.5;
      ctx.globalAlpha = a;
      ctx.strokeStyle = selected ? '#fff6e4' : '#ffe14d';
      const inset = ctx.lineWidth / 2;
      ctx.strokeRect(bx + inset, by + inset, bw - ctx.lineWidth, bh - ctx.lineWidth);
    }

    // Street-facing lattice / 2F mushiko-mado window bars on the south exterior wall
    if (walked && LATTICE_SOUTH.has(id)) {
      const winStart = rx + rw * (id === 'cabinet' ? 0.08 : 0.16);
      const winEnd = rx + rw * (id === 'cabinet' ? 0.44 : 0.62);
      ctx.globalAlpha = 0.95 * a;
      ctx.strokeStyle = '#181210';
      ctx.lineWidth = Math.max(2.2, line * 2.1);
      worldLine(winStart, ry, winEnd, ry);
      ctx.strokeStyle = '#d9c6a2';
      ctx.lineWidth = Math.max(0.8, line * 0.7);
      const ticks = 4;
      for (let t = 0; t <= ticks; t++) {
        const tx = winStart + ((winEnd - winStart) * t) / ticks;
        worldLine(tx, ry - 0.08, tx, ry + 0.08);
      }
    }
  }

  // 3. Double-track fusuma/shoji doorway openings across shared walls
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
    const nx = -uy;
    const ny = ux;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const half = Math.min(len * 0.3, mat * 0.38);
    ctx.globalAlpha = a;
    ctx.strokeStyle = '#140f0c';
    ctx.lineWidth = Math.max(3, line * 2.8);
    ctx.beginPath();
    ctx.moveTo(mx - ux * half, my - uy * half);
    ctx.lineTo(mx + ux * half, my + uy * half);
    ctx.stroke();
    ctx.strokeStyle = '#ffe6a8';
    ctx.lineWidth = Math.max(0.9, line * 0.85);
    const track = Math.max(1.1, line * 0.65);
    for (const sgn of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(
        mx - ux * half * 0.84 + nx * track * sgn,
        my - uy * half * 0.84 + ny * track * sgn,
      );
      ctx.lineTo(
        mx + ux * half * 0.84 + nx * track * sgn,
        my + uy * half * 0.84 + ny * track * sgn,
      );
      ctx.stroke();
    }
  }

  // 4. Vermilion street/alley entry arrows (directly echoes the Yoshida brochure)
  for (const [entryId, frac, fromNorth] of ENTRY_ARROWS) {
    const entryRoom = ROOMS[entryId];
    if (entryRoom?.plan !== activePlan) continue;
    const [rx, ry, rw, rh] = entryRoom.box;
    const ex = rx + rw * frac;
    const ey = fromNorth ? ry + rh : ry;
    const tipX = px(ex, fromNorth ? ey - 0.36 : ey + 0.36);
    const tipY = py(ex, fromNorth ? ey - 0.36 : ey + 0.36);
    const tailX = px(ex, fromNorth ? ey + 0.42 : ey - 0.42);
    const tailY = py(ex, fromNorth ? ey + 0.42 : ey - 0.42);
    const ang = Math.atan2(tipY - tailY, tipX - tailX);
    const head = Math.max(3.5, mat * (detailed ? 0.24 : 0.3));
    ctx.save();
    ctx.globalAlpha = 0.95 * a;
    ctx.strokeStyle = '#d9503b';
    ctx.fillStyle = '#d9503b';
    ctx.lineWidth = Math.max(1.8, line * 1.45);
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - Math.cos(ang - 0.55) * head, tipY - Math.sin(ang - 0.55) * head);
    ctx.lineTo(tipX - Math.cos(ang + 0.55) * head, tipY - Math.sin(ang + 0.55) * head);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 5. Elongated real staircases, pending markers & cross-house gate markers
  for (const [id, room] of rooms) {
    if (!seen.has(id)) continue;
    const [rx, ry, rw, rh] = room.box;
    const [bx, by, bw, bh] = roomBox(rx, ry, rw, rh);
    const stair = STAIRS.get(id);
    if (stair !== undefined) {
      const run = STAIR_RUNS[id] ?? [0.62, 0.72, 0.3, 0.2, 'E'];
      const [fx, fy, fw, fh, dir] = run;
      const sx0 = rx + rw * fx;
      const sy0 = ry + rh * fy;
      const sw = rw * fw;
      const sh = rh * fh;
      const [sbx, sby, sbw, sbh] = roomBox(sx0, sy0, sw, sh);
      ctx.save();
      ctx.globalAlpha = 0.94 * a;
      ctx.fillStyle = '#2d1e12d8';
      ctx.fillRect(sbx, sby, sbw, sbh);
      ctx.strokeStyle = '#f5e6c4';
      ctx.lineWidth = Math.max(0.9, line * 0.85);
      ctx.strokeRect(sbx, sby, sbw, sbh);
      const horizontal = dir === 'E' || dir === 'W';
      const steps = 6;
      ctx.lineWidth = Math.max(0.7, line * 0.65);
      for (let s = 1; s < steps; s++) {
        if (horizontal) {
          const lx = sx0 + (sw * s) / steps;
          worldLine(lx, sy0, lx, sy0 + sh);
        } else {
          const ly = sy0 + (sh * s) / steps;
          worldLine(sx0, ly, sx0 + sw, ly);
        }
      }
      // Thin centerline arrow showing climb direction
      ctx.strokeStyle = '#ffe14d';
      const cx0 = horizontal ? (dir === 'E' ? sx0 + sw * 0.14 : sx0 + sw * 0.86) : sx0 + sw / 2;
      const cy0 = horizontal ? sy0 + sh / 2 : dir === 'N' ? sy0 + sh * 0.14 : sy0 + sh * 0.86;
      const cx1 = horizontal ? (dir === 'E' ? sx0 + sw * 0.86 : sx0 + sw * 0.14) : sx0 + sw / 2;
      const cy1 = horizontal ? sy0 + sh / 2 : dir === 'N' ? sy0 + sh * 0.86 : sy0 + sh * 0.14;
      worldLine(cx0, cy0, cx1, cy1);
      ctx.restore();

      if (detailed) {
        const mark = stair === 'up' ? '▲' : stair === 'down' ? '▼' : '▲▼';
        const tagPx = Math.max(7, Math.round(mat * 0.21));
        ctx.fillStyle = '#ffe14d';
        ctx.font = `${String(tagPx)}px "DotGothic16", monospace`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(mark, sbx + 1, sby - 1);
        const targetPlan: PlanId =
          activePlan === 'one'
            ? 'one-up'
            : activePlan === 'one-up'
              ? 'one'
              : activePlan === 'two'
                ? 'two-up'
                : 'two';
        shortcuts.push({
          x: sbx - 4,
          y: sby - tagPx - 4,
          w: sbw + 8,
          h: sbh + tagPx + 8,
          targetPlan,
          kind: 'stair',
          roomId: id,
        });
      }
    }
    if (detailed && options.puzzleRooms?.has(id) === true) {
      const r = Math.max(3.2, mat * 0.13);
      const cx = bx + bw - line * 2 - r;
      const cy = by + bh - line * 2 - r;
      ctx.save();
      ctx.globalAlpha = 0.96 * a;
      ctx.fillStyle = '#d9503b';
      ctx.strokeStyle = '#fff6e4';
      ctx.lineWidth = Math.max(0.85, line * 0.7);
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (detailed && options.pendingRooms?.has(id) === true) {
      const dotR = Math.max(2.2, mat * 0.095);
      ctx.globalAlpha = 0.92 * a;
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath();
      ctx.arc(bx + bw - line * 2 - dotR, by + bh - line * 2 - dotR, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    if (HOUSE_LINKS.has(id)) {
      const wy = id === 'alley' ? ry : ry + rh;
      ctx.globalAlpha = 0.95 * a;
      ctx.strokeStyle = '#ffe14d';
      ctx.lineWidth = line * 2;
      worldLine(rx + rw / 2 - 0.35, wy, rx + rw / 2 + 0.35, wy);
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

  // The visitor: an arrowhead pointing the way they look (drawn under labels in detailed view)
  const drawVisitor = (): void => {
    if (currentPlan !== activePlan) return;
    const mine = ROOMS[currentRoom];
    if (!mine) return;
    const [cx, cy] = middle(mine);
    const size = mat * (detailed ? 0.34 : 0.72);
    ctx.save();
    ctx.globalAlpha = (detailed ? 0.88 : 1) * a;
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

  // Labels, street tag & subtle compass rose in detailed view; compact floor tag in mini-map
  if (detailed) {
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
      ctx.globalAlpha = (walked ? (id === currentRoom ? 0.86 : 0.96) : 0.6) * a;
      ctx.strokeStyle = '#0d0907e8';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = Math.max(2, fontPx * 0.25);
      ctx.fillStyle = walked ? '#fff6e4' : '#f3e7cf';
      const labelShiftY =
        id === currentRoom && !vertical && bh > fontPx * (lines.length + 2.2)
          ? -Math.min(bh * 0.26, mat * 0.34)
          : id === currentRoom && vertical && bw > fontPx * (lines.length + 2.2)
            ? -Math.min(bw * 0.24, mat * 0.3)
            : 0;
      for (const [i, one] of lines.entries()) {
        const ty = startY + i * gap + labelShiftY;
        ctx.strokeText(one, 0, ty);
        ctx.fillText(one, 0, ty);
      }
      ctx.restore();
    }
    // Draw the visitor arrowhead above labels so orientation is never hidden under room text
    drawVisitor();
    // Compass rose in upper-right margin indicating true North on the plan
    const r = Math.max(10, Math.min(15, mat * 0.36));
    const cx = rotate ? ox + drawW + sidePad - r - 6 : ox + drawW + sidePad / 2;
    const cy = rotate ? oy - topPad + r + 5 : oy + r + 4;
    if (cx > ox + 20) {
      const northAng = rotate ? Math.PI / 2 : 0;
      ctx.save();
      ctx.globalAlpha = 0.82 * a;
      ctx.translate(cx, cy);
      ctx.rotate(northAng);
      ctx.strokeStyle = '#f3e7cf';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#d9503b';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.68);
      ctx.lineTo(r * 0.24, 0);
      ctx.lineTo(-r * 0.24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f3e7cf';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.68);
      ctx.lineTo(r * 0.24, 0);
      ctx.lineTo(-r * 0.24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.rotate(-northAng);
      ctx.font = `bold ${String(Math.max(8, Math.round(r * 0.68)))}px "DotGothic16", monospace`;
      ctx.textAlign = rotate ? 'right' : 'center';
      ctx.textBaseline = rotate ? 'middle' : 'top';
      if (rotate) ctx.fillText('N', -r * 0.95, 0);
      else ctx.fillText('N', 0, r * 0.92);
      ctx.restore();
    }
    if (options.streetLabel !== undefined && options.streetLabel !== '') {
      ctx.save();
      ctx.globalAlpha = 0.76 * a;
      ctx.font = `${String(Math.max(8, Math.round(mat * 0.2)))}px "DotGothic16", monospace`;
      ctx.fillStyle = '#f3e7cf';
      ctx.textAlign = 'left';
      ctx.textBaseline = rotate ? 'bottom' : 'top';
      if (rotate) ctx.fillText(options.streetLabel, ox + 2, oy - 4);
      else ctx.fillText(options.streetLabel, ox + 4, oy + drawH + 5);
      ctx.restore();
    }
  } else {
    const tag = options.floorTag ?? (activePlan.endsWith('-up') ? '2F' : '1F');
    const tagPx = Math.max(8, Math.round(mat * 0.5));
    const tagX = ox - mat * 0.2;
    const tagY = oy - mat * 0.48;
    ctx.globalAlpha = 0.92 * a;
    ctx.font = `bold ${String(tagPx)}px "DotGothic16", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText(tag, tagX, tagY);
    if (options.puzzleRooms?.has(currentRoom) === true) {
      const r = Math.max(2.6, tagPx * 0.34);
      const dx = tagX + ctx.measureText(tag).width + r + 4;
      const dy = tagY + tagPx * 0.5;
      ctx.save();
      ctx.fillStyle = '#d9503b';
      ctx.strokeStyle = '#fff6e4';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(dx, dy - r);
      ctx.lineTo(dx + r, dy);
      ctx.lineTo(dx, dy + r);
      ctx.lineTo(dx - r, dy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    drawVisitor();
  }
  ctx.restore();
  options.onShortcuts?.(shortcuts);
  return rects;
}
