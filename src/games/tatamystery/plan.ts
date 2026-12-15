// The plan of the two houses, drawn small in the bottom corner so a visitor knows where in the
// house they stand and which way they face. Both houses are long and narrow, the street at the
// bottom of the plan and the garden and storehouse at the top, with the earth-floor passage
// running up one side: the layout the two real houses in Naramachi share. Rooms are laid out
// from the walk's own pictures and from what the houses publish about themselves, so the
// plan is a guide to the walk, not a survey.

import { STOPS } from './assets.js';

type Ground = 'mats' | 'earth' | 'garden' | 'boards';

interface Room {
  /** Which plan it is on: a house and a floor. */
  plan: 'one' | 'one-up' | 'two' | 'two-up';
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
  courtyard: { plan: 'one', box: [0, 8, 4, 2], ground: 'garden' },
  bath: { plan: 'one', box: [4, 8, 2, 2], ground: 'boards' },
  detached: { plan: 'one', box: [0, 10, 3.5, 2], ground: 'mats' },
  steps: { plan: 'one', box: [3.5, 10, 2.5, 1], ground: 'earth' },
  storehouse: { plan: 'one', box: [3.5, 11, 2.5, 2], ground: 'boards' },
  garden: { plan: 'one', box: [0, 12, 3.5, 2], ground: 'garden' },
  sidepath: { plan: 'one', box: [3.5, 13, 2.5, 1], ground: 'garden' },
  gate: { plan: 'one', box: [2, 14, 2, 0.8], ground: 'earth' },
  landing: { plan: 'one-up', box: [0, 4, 4, 2], ground: 'boards' },
  upperhall: { plan: 'one-up', box: [0, 2, 4, 2], ground: 'mats' },
  loft: { plan: 'one-up', box: [3.5, 11, 2.5, 2], ground: 'boards' },
  // house two, the lively house
  alley: { plan: 'two', box: [0, -1.2, 8, 1.2], ground: 'earth' },
  altar: { plan: 'two', box: [0, 0, 3, 2], ground: 'mats' },
  cabinet: { plan: 'two', box: [3, 0, 3, 2], ground: 'mats' },
  entry: { plan: 'two', box: [6, 0, 2, 2], ground: 'earth' },
  great: { plan: 'two', box: [0, 2, 2.4, 3], ground: 'mats' },
  darkpass: { plan: 'two', box: [2.4, 2, 0.6, 3], ground: 'boards' },
  eightmat: { plan: 'two', box: [3, 2, 3, 2.5], ground: 'mats' },
  bkitchen: { plan: 'two', box: [6, 2, 2, 4], ground: 'earth' },
  sixmat: { plan: 'two', box: [3, 4.5, 3, 2], ground: 'mats' },
  bveranda: { plan: 'two', box: [0, 5, 3, 1.5], ground: 'boards' },
  hanging: { plan: 'two', box: [0, 6.5, 3, 2], ground: 'garden' },
  bcourt: { plan: 'two', box: [3, 6.5, 3, 1.5], ground: 'garden' },
  tea: { plan: 'two', box: [6, 6, 2, 2], ground: 'mats' },
  ladderb: { plan: 'two-up', box: [3, 0, 3, 2], ground: 'boards' },
  slant: { plan: 'two-up', box: [3, 2, 3, 2.5], ground: 'mats' },
};

/** Views that are another look at a room already on the plan. */
const SAME: Readonly<Record<string, string>> = {
  upstairs: 'boxstairs',
  downstairs: 'landing',
  veranda: 'courtyard',
  pine: 'courtyard',
  tearoom: 'detached',
  covered: 'wellcourt',
  stove: 'kitchen',
  kitchenview: 'bkitchen',
  stairs: 'cabinet',
  blattice: 'cabinet',
  hooks: 'cabinet',
  tpassage: 'eightmat',
  greatback: 'great',
  shelves: 'great',
  greatalcove: 'great',
  oldpost: 'sixmat',
  basin: 'bcourt',
  flowerwin: 'bveranda',
  roundroom: 'tea',
};

const COLOURS: Readonly<Record<Ground, string>> = {
  mats: '#c9b06a',
  earth: '#8a6a4a',
  garden: '#5f8a4e',
  boards: '#9a6f45',
};

/** The room on the plan that a stop of the walk is in. */
export const roomOf = (stop: string): string => SAME[stop] ?? stop;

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
  return 'ring' in stop ? (u - 0.25) * Math.PI * 2 : ((u - 0.5) * stop.fov * Math.PI) / 180;
}

/**
 * Which way on the plan the middle of each stop's picture looks. Worked out from the stop's
 * own doorways: each leads to a room whose place on the plan is known.
 */
const FACES = new Map<string, number>(
  STOPS.map((stop) => {
    const from = ROOMS[roomOf(stop.id)];
    let east = 0;
    let north = 0;
    for (const way of stop.ways) {
      const to = ROOMS[roomOf(way.to)];
      if (!from || !to || to === from || to.plan !== from.plan) continue;
      // a way back is behind whoever looks at the picture
      const behind = 'back' in way && !('ring' in stop);
      const face = behind ? bearing(from, to) + Math.PI : bearing(from, to) - across(stop, way.u);
      east += Math.sin(face);
      north += Math.cos(face);
    }
    return [stop.id, Math.atan2(east, north)];
  }),
);

const BY_ID = new Map(STOPS.map((stop) => [stop.id, stop]));

/** Which way on the plan a visitor faces, looking at `u` across the picture of `stop`. */
export function facing(stop: string, u: number): number {
  const data = BY_ID.get(stop);
  return (FACES.get(stop) ?? 0) + (data ? across(data, u) : 0);
}

/**
 * Draws the plan of the floor `here` is on into the box (x, y, wide, high) of `ctx`. Rooms
 * walked through are filled in, the others are only outlined, and an arrow in the room the
 * visitor is in shows which way they face.
 */
export function drawPlan(
  ctx: CanvasRenderingContext2D,
  box: readonly [number, number, number, number],
  here: string,
  heading: number,
  seen: ReadonlySet<string>,
): void {
  const mine = ROOMS[roomOf(here)];
  if (!mine) return;
  const rooms = Object.entries(ROOMS).filter(([, room]) => room.plan === mine.plan);
  let left = Infinity;
  let right = -Infinity;
  let bottom = Infinity;
  let top = -Infinity;
  // an upper floor is drawn over the ground floor's outline, so it keeps its place
  const ground = mine.plan.replace('-up', '');
  for (const room of Object.values(ROOMS)) {
    if (!room.plan.startsWith(ground)) continue;
    left = Math.min(left, room.box[0]);
    right = Math.max(right, room.box[0] + room.box[2]);
    bottom = Math.min(bottom, room.box[1]);
    top = Math.max(top, room.box[1] + room.box[3]);
  }
  const [x, y, wide, high] = box;
  const mat = Math.min(wide / (right - left), high / (top - bottom));
  const px = (mx: number): number => x + (mx - left) * mat;
  const py = (my: number): number => y + high - (my - bottom) * mat;
  const line = Math.max(1, mat * 0.08);

  ctx.save();
  ctx.fillStyle = '#0a0809a8';
  ctx.fillRect(
    x - mat * 0.4,
    py(top) - mat * 0.4,
    (right - left + 0.8) * mat,
    (top - bottom + 0.8) * mat,
  );
  ctx.lineWidth = line;
  for (const [id, room] of rooms) {
    const [rx, ry, rw, rh] = room.box;
    const walked = seen.has(id);
    if (walked) {
      ctx.globalAlpha = id === roomOf(here) ? 1 : 0.6;
      ctx.fillStyle = COLOURS[room.ground];
      ctx.fillRect(px(rx), py(ry + rh), rw * mat, rh * mat);
    }
    ctx.globalAlpha = walked ? 0.9 : 0.35;
    ctx.strokeStyle = '#f3e7cf';
    ctx.strokeRect(px(rx) + line / 2, py(ry + rh) + line / 2, rw * mat - line, rh * mat - line);
  }
  // the visitor: an arrowhead pointing the way they look
  const [cx, cy] = middle(mine);
  const size = mat * 0.7;
  ctx.globalAlpha = 1;
  ctx.translate(px(cx), py(cy));
  ctx.rotate(heading);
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
}
