// Tatamystery's world, for the engine's exploring games (engine/world.ts): every stop of the two
// houses as a place, its ways on as hotspots to walk through, and the small thing in each room
// as something to notice. It is all made from the stops in assets.js, which
// tools/build_tatamystery.py writes from tools/tatamystery_stops.json: nothing about a room is
// written twice.
//
// A thing is noticed once (the fact `found-<id>`), `found` counts them, and the visit ends when
// every one has been. Both are kept with the rest of the world's state, so a visit left half
// way is carried on from the same room with the same things found, on any of the player's
// devices.
import type { Colour, WalkLamp, WalkPart, WalkStop } from '../engine/walk';
import type { Vec3 } from '../engine/walk-math';
import type { Effect, Hotspot, Place, WorldDef } from '../engine/world';
import { DEPTHS, OPENED, PICTURES, STOPS as ROOMS_DATA } from './assets.js';
import { doorwayBearing, planOf, ringUForHeading, roomOf } from './plan';

/** Something in a picture that moves a little: leaves in the air, steam, a leaf coming down. */
export interface Alive {
  kind: string;
  u: number;
  v: number;
  r: number;
}

const three = (list: readonly number[]): Vec3 => [list[0] ?? 0, list[1] ?? 0, list[2] ?? 0];

/**
 * A door, drawer or lid in a room's picture that opens when touched (see `WalkPart`). What comes
 * before any '#' in its id is the fact that says it is open, and parts that share it open
 * together at one touch. `sheet` names its picture in OPENED.
 */
interface PartData {
  id: string;
  sheet: string;
  box: readonly number[];
  slide?: readonly number[];
  /** Where to touch, if not the middle of the box, and how near. */
  u?: number;
  v?: number;
  reach?: number;
  /** Where to touch when already open, if not where `slide` moves it. */
  closeU?: number;
  closeV?: number;
  closeReach?: number;
  /** Sound played on opening (default `slide`), and on shutting (default `shut` for slides, or `sound`). */
  sound?: string;
  closeSound?: string;
  /** It opens and stays open, instead of opening and shutting. */
  once?: boolean;
  /** Driven by a world fact (e.g. a picked-up item) rather than its own Open/Close hotspot. */
  passive?: boolean;
  /** Said the first time it is opened. */
  says?: string;
  /** Written in the notebook the first time it is opened. */
  note?: string;
}

/** The parts of a room that open: none, for most rooms. */
const partsOf = (room: object): readonly PartData[] =>
  'parts' in room ? (room.parts as readonly PartData[]) : [];

const factOf = (part: PartData): string => part.id.split('#')[0] ?? part.id;

/** The door a way goes through, if it has one: the way is only there while the door is open. */
const doorOf = (way: object): string | undefined =>
  'door' in way && typeof way.door === 'string' ? way.door : undefined;

/** What each room is called, said on coming into it. */
export const ROOMS: Readonly<Record<string, string>> = {
  street: 'The street front',
  entrance: 'The entrance hall',
  toolswall: 'The wall of tools',
  passage: 'The earth-floor passage',
  front: 'The front room',
  brazier: 'The brazier room',
  boxstairs: 'The box-stair room',
  boxdrawers: 'The stair drawers',
  landing: 'The upstairs landing',
  upperhall: 'The upper hall',
  backroom: 'The back room',
  scrollclose: 'The alcove scroll',
  courtyard: 'The courtyard',
  steps: 'The storehouse steps',
  storelock: 'The storehouse padlock',
  storehouse: 'The storehouse',
  garden: 'The back garden',
  wellcourt: 'The well court',
  wellclose: 'The stone well',
  kitchen: 'The kitchen passage',
  kitchenjars: 'The kitchen shelves',
  detached: 'The garden room',
  loft: 'The storehouse loft',
  gate: 'The back gate',
  alley: 'The side alley',
  entry: 'The entry court',
  bkitchen: 'The kitchen',
  cabinet: 'The shop room',
  slant: 'The upstairs room',
  eightmat: 'The eight-mat room',
  kamidana: 'The household shrine',
  great: 'The great room',
  altar: 'The altar room',
  altarclose: 'The family altar',
  sixmat: 'The six-mat room',
  bcourt: 'The inner courtyard',
  waterbasin: 'The stone water basin',
  tea: 'The tea room',
  hearthclose: 'The sunken hearth',
  bveranda: 'The moss garden',
  flowerwin: 'The flower window',
  hanging: 'The hanging lantern',
  darkpass: 'The dim passage',
  brazieralcove: 'The gilded alcove',
  brazierchest: 'The iron-bound chest',
  bkitchentansu: 'The kitchen tansu',
  lofttrunk: 'The storehouse trunk',
};

/** What is said when each small thing is noticed. */
export const NOTICED: Readonly<Record<string, string>> = {
  sign: 'A blank wooden signboard by the door.',
  bucket: 'A water bucket, still full.',
  jar: 'A dark jar with its lid tied down.',
  kettle: 'An iron kettle, still on the brazier.',
  flowers: 'White flowers in a blue vase.',
  wreath: 'The street, seen through the lattice.',
  crest: 'Brass corners on the stair drawers.',
  paperlamp: 'A paper lamp at the top of the stairs.',
  walllamp: 'A low wall curving round the stairwell.',
  models: 'A row of tiny model townhouses.',
  scroll: 'A scroll with nothing painted on it.',
  table: 'A round table of red lacquer.',
  vase: 'Flowers in a blue and white vase.',
  door: 'A low door under its own little roof.',
  sandals: 'Wooden sandals with red straps.',
  fern: 'A fern in a clay pot.',
  leaves: 'A paper lantern hung in the passage.',
  rope: 'Straw rice bales stacked on a shelf.',
  lantern: 'A small iron lantern on the floor.',
  branches: 'Bare branches laid across the mats.',
  gardenhouse: 'A garden house among the pines.',
  well: 'An old stone well.',
  range: 'The black cooking range and its pots.',
  pots: 'A big brown jar by the wood pile.',
  tub: 'A cedar bathtub, bound with hoops.',
  bamboo: 'Young bamboo by the veranda.',
  hearth: 'A kettle on a sunken hearth.',
  twigs: 'Bare twigs in a dark jar.',
  wall: 'An earthen wall, worn by rain.',
  moss: 'Moss on the roof of the gate.',
  glass: 'A kettle hung low over a round brazier.',
  cushions: 'Black cushions set out on a bench.',
  beam: 'A beam still shaped like its tree.',
  ladle: 'A bamboo ladle on a stone basin.',
  stonelamp: 'A small stone lantern by the path.',
  zori: 'Straw sandals left by the step.',
  pull: 'A rope hung from the rafters.',
  ironkettle: 'A black kettle on a bamboo hook.',
  carving: 'A clay stove with its lid on.',
  ring: 'A box brazier on the mats.',
  baskets: 'Baskets stacked by the cupboard.',
  drawers: 'Drawers built into the stairs.',
  dark: 'The dark at the top of the stairs.',
  brace: 'A slanted brace across the wall.',
  transom: 'A small shrine on its high shelf.',
  camellia: 'White flowers in the alcove.',
  panel: 'A little window of old reeds.',
  pegs: 'Brass hooks in a row.',
  lowtable: 'A long low table, polished dark.',
  goldleaf: 'Doors covered in gold leaf.',
  dolls: 'Two dolls, an emperor and an empress.',
  lady: 'A court lady on a blue scroll.',
  shrine: 'A small black altar on gold.',
  ceiling: 'A ceiling of woven squares.',
  post: 'A post left as the tree grew.',
  chain: 'A rain chain from the eaves.',
  spout: 'Water running from a bamboo spout.',
  teascroll: 'One flower under a hanging scroll.',
  pit: 'A hearth cut into the mats.',
  maple: 'A small maple, gone red.',
  flower: 'A window shaped like a flower.',
  ironlamp: 'An iron lantern on a chain.',
  moon: 'A window as round as the moon.',
  glow: 'One small lamp, far down the passage.',
};

/** True when a stop belongs to the first merchant house (Lattice House, 1F or 2F). */
export const isHouseOne = (stopId: string): boolean => planOf(stopId)?.startsWith('one') === true;

/** How many small things there are to notice across both houses. */
export const TOTAL = ROOMS_DATA.reduce((sum, room) => sum + room.finds.length, 0);

/** How many small things there are to notice in House 1 (Lattice House). */
export const HOUSE_ONE_TOTAL = ROOMS_DATA.reduce(
  (sum, room) => sum + (isHouseOne(room.id) ? room.finds.length : 0),
  0,
);

/** What moves a little in each room's picture. */
export const ALIVE = new Map<string, readonly Alive[]>(
  ROOMS_DATA.map((room) => [room.id, 'alive' in room ? room.alive : []]),
);

/** Where each room's small thing is, for the glint that gives it away. */
export const FINDS = new Map<string, readonly { id: string; u: number; v: number }[]>(
  ROOMS_DATA.map((room) => [room.id, room.finds]),
);

/** The stops the walk view draws: one for each room. */
export const STOPS: readonly WalkStop[] = ROOMS_DATA.map((room) => {
  const lamps: WalkLamp[] = room.lamps.map((lamp) => ({ ...lamp, colour: three(lamp.colour) }));
  const pictures: Readonly<Record<string, string>> = PICTURES;
  const depths: Readonly<Record<string, string>> = DEPTHS;
  const opened = OPENED as Readonly<Record<string, string>>;
  const ambient: Colour = three(room.ambient);
  return {
    id: room.id,
    picture: pictures[room.id] ?? '',
    depth: depths[room.id] ?? '',
    fov: room.fov,
    near: room.near,
    far: room.far,
    at: three(room.at),
    yaw: room.yaw,
    ambient,
    lamps,
    ...('sun' in room ? { sun: room.sun } : {}),
    ...('ring' in room ? { ring: true } : {}),
    parts: partsOf(room).map((part): WalkPart => ({
      id: part.id,
      opened: opened[part.sheet] ?? '',
      box: [part.box[0] ?? 0, part.box[1] ?? 0, part.box[2] ?? 1, part.box[3] ?? 1],
      ...(part.slide ? { slide: [part.slide[0] ?? 0, part.slide[1] ?? 0] } : {}),
    })),
    sways: (ALIVE.get(room.id) ?? []).filter((one) => one.kind === 'sway'),
  };
});

/**
 * The sound of a room, told from what is in its picture: leaves coming down mean open air,
 * rippling water a basin or a spout, and neither a closed room, where the
 * house itself hums and the wind is only heard through the walls.
 */
const DUSK_CRICKETS = new Set(['garden', 'gate', 'alley', 'bveranda', 'hanging', 'bcourt']);

const QUIET_LOFT = new Set(['landing', 'upperhall', 'loft', 'storehouse', 'slant', 'darkpass']);

function airOf(
  roomId: string,
  alive: readonly Alive[],
): { air: Record<string, number>; mood: string } {
  const has = (kind: string): boolean => alive.some((one) => one.kind === kind);
  const water = has('ripple');
  const roomKey = roomOf(roomId);
  const crickets = DUSK_CRICKETS.has(roomKey)
    ? {
        crickets: roomKey === 'alley' || roomKey === 'gate' ? 0.35 : 0.24,
      }
    : {};
  if (has('leaves')) {
    return {
      air: {
        wind: 0.5,
        leaves: 0.6,
        birds: 0.3,
        ...crickets,
        ...(water ? { water: 0.5, drips: 0.4 } : {}),
      },
      mood: 'garden',
    };
  }
  const mood = QUIET_LOFT.has(roomKey)
    ? 'loft'
    : planOf(roomKey)?.startsWith('two') === true
      ? 'house2'
      : 'house';
  return {
    air: {
      room: mood === 'loft' ? 0.5 : 0.45,
      wind: mood === 'loft' ? 0.08 : 0.12,
      ...crickets,
      ...(water ? { water: 0.35, drips: 0.5 } : {}),
    },
    mood,
  };
}

type RoomData = (typeof ROOMS_DATA)[number];
const BY_ID = new Map<string, RoomData>(ROOMS_DATA.map((room) => [room.id, room]));

interface TurnLinks {
  left?: string;
  right?: string;
}

const turnsOf = (room: object): TurnLinks | undefined =>
  'turns' in room && typeof room.turns === 'object' && room.turns !== null ? room.turns : undefined;

const turnGroup = (id: string): Set<string> => {
  const seen = new Set<string>();
  const queue = [id];
  for (let current = queue.shift(); current !== undefined; current = queue.shift()) {
    if (seen.has(current)) continue;
    seen.add(current);
    const room = BY_ID.get(current);
    if (!room) continue;
    const turns = turnsOf(room);
    if (turns?.left !== undefined && !seen.has(turns.left)) queue.push(turns.left);
    if (turns?.right !== undefined && !seen.has(turns.right)) queue.push(turns.right);
  }
  return seen;
};

const backFacing = (fromId: string, toId: string): number | undefined => {
  const dest = BY_ID.get(toId);
  if (!dest || !('ring' in dest)) return undefined;
  const group = turnGroup(fromId);
  if ([...group].some((member) => roomOf(member) === roomOf(toId))) {
    const direct = dest.ways.find((way) => way.to === fromId);
    const entry = direct ?? dest.ways.find((way) => group.has(way.to));
    return entry?.u;
  }
  const recip = dest.ways.find((way) => way.to === fromId);
  if (planOf(fromId) === planOf(toId)) {
    const ideal = ringUForHeading(toId, doorwayBearing(fromId, toId));
    const ringDelta = (a: number, b: number): number => Math.abs(((a - b + 1.5) % 1) - 0.5);
    if (ideal !== undefined && (!recip || ringDelta(ideal, recip.u) >= 0.14)) return ideal;
  }
  return recip ? (recip.u + 0.5) % 1 : undefined;
};

/** An inscription or folded slip discovered once the kettle letter sets the visit in motion. */
export interface Inscription {
  id: string;
  fact: string;
  u: number;
  v: number;
  reach: number;
  say: string;
  note: string;
}

export const NOTES: ReadonlyMap<string, readonly Inscription[]> = new Map([
  [
    'upperhall',
    [
      {
        id: 'note-scroll',
        fact: 'read-scroll',
        u: 0.403,
        v: 0.54,
        reach: 0.03,
        say: 'Faint pencil words in the margin of the blank scroll.',
        note: 'Margin of the stair scroll: "One half stayed where the ledger closes; the other crossed the alley to the house of lanterns."',
      },
      {
        id: 'note-models',
        fact: 'read-models',
        u: 0.24,
        v: 0.5,
        reach: 0.035,
        say: 'Tiny brush strokes inked beneath the miniature eaves.',
        note: 'Under the model townhouse: "Two roofs, one merchant name. Walk from the back gate to find the sister hall."',
      },
    ],
  ],
  [
    'cabinet',
    [
      {
        id: 'note-ledger',
        fact: 'read-ledger',
        u: 0.855,
        v: 0.78,
        reach: 0.04,
        say: 'A winter entry slipped beside the shop counter.',
        note: 'Shop counter slip: "Twelfth month, dusk. The seal was split before the shutters came down; keep the quiet rooms intact."',
      },
    ],
  ],
  [
    'altar',
    [
      {
        id: 'note-altar',
        fact: 'read-altar',
        u: 0.44,
        v: 0.56,
        reach: 0.035,
        say: 'A folded paper resting on the low scroll table.',
        note: 'Note by the altar: "Listen where water meets stone and steam rises from iron. The house remembers what the family hid."',
      },
    ],
  ],
]);

/** Interactive lanterns whose WebGL2 shader power brightens when lit. */
export interface LanternSpec {
  readonly index: number;
  readonly u: number;
  readonly v: number;
  readonly reach: number;
  readonly off: number;
  readonly lit: number;
}

export const LANTERNS: Readonly<Record<string, LanternSpec>> = {
  front: { index: 0, u: 0.25, v: 0.255, reach: 0.035, off: 0.45, lit: 1.85 },
  brazier: { index: 1, u: 0.255, v: 0.41, reach: 0.035, off: 0.35, lit: 1.75 },
  boxstairs: { index: 1, u: 0.3039, v: 0.28, reach: 0.035, off: 0.35, lit: 1.75 },
  upperhall: { index: 0, u: 0.213, v: 0.17, reach: 0.04, off: 0.42, lit: 1.85 },
  backroom: { index: 0, u: 0.1131, v: 0.2, reach: 0.035, off: 0.35, lit: 1.8 },
  courtyard: { index: 0, u: 0.748, v: 0.25, reach: 0.035, off: 0.28, lit: 1.65 },
  steps: { index: 0, u: 0.334, v: 0.41, reach: 0.035, off: 0.38, lit: 1.8 },
  storehouse: { index: 0, u: 0.2663, v: 0.25, reach: 0.035, off: 0.35, lit: 1.75 },
  slant: { index: 0, u: 0.297, v: 0.374, reach: 0.035, off: 0.35, lit: 1.75 },
  sixmat: { index: 0, u: 0.3467, v: 0.23, reach: 0.035, off: 0.36, lit: 1.8 },
  bveranda: { index: 0, u: 0.796, v: 0.36, reach: 0.035, off: 0.32, lit: 1.75 },
  flowerwin: { index: 0, u: 0.2, v: 0.26, reach: 0.035, off: 0.3, lit: 1.7 },
  hanging: { index: 0, u: 0.288, v: 0.3, reach: 0.035, off: 0.35, lit: 1.9 },
  darkpass: { index: 0, u: 0.696, v: 0.38, reach: 0.035, off: 0.4, lit: 2.1 },
};

/** Alternate state-specific view stops that share a parent place via `view`. */
export const VIEW_ONLY = new Set([
  'boxdrawers-shut',
  'storelock-open',
  'kamidana-open',
  'waterbasin-full',
  'wellclose-drawn',
  'hearthclose-tea',
  'altarclose-complete',
]);

const PLACE_VIEWS: Readonly<Record<string, readonly { when?: string; view: string }[]>> = {
  boxdrawers: [{ when: 'drawers-open', view: 'boxdrawers' }, { view: 'boxdrawers-shut' }],
  storelock: [{ when: 'storehouse-unlocked', view: 'storelock-open' }, { view: 'storelock' }],
  kamidana: [{ when: 'shrine-open', view: 'kamidana-open' }, { view: 'kamidana' }],
  waterbasin: [{ when: 'basin-flowing', view: 'waterbasin-full' }, { view: 'waterbasin' }],
  wellclose: [{ when: 'pulled-well-rope', view: 'wellclose-drawn' }, { view: 'wellclose' }],
  hearthclose: [{ when: 'tea-prepared', view: 'hearthclose-tea' }, { view: 'hearthclose' }],
  altarclose: [{ when: 'seal-complete', view: 'altarclose-complete' }, { view: 'altarclose' }],
};

/** Puzzle rooms and the fact that marks each puzzle resolved. */
export const PUZZLE_ROOMS: Readonly<Record<string, string>> = {
  boxstairs: 'box-solved',
  boxdrawers: 'took-drawer-key',
  kitchenjars: 'took-storehouse-key',
  steps: 'storehouse-unlocked',
  storehouse: 'read-storehouse-ledger',
  loft: 'read-loft-tea-note',
  wellclose: 'took-spring-water',
  gate: 'gate-open',
  eightmat: 'took-shrine-seal',
  tea: 'tea-completed',
  altar: 'seal-complete',
};

const places: Place[] = ROOMS_DATA.filter((room) => !VIEW_ONLY.has(room.id)).map((room) => {
  const ways: Hotspot[] = room.ways.map((way, index) => {
    const isBack = 'back' in way;
    const door = doorOf(way);
    const gateLocked = room.id === 'gate' && way.to === 'alley';
    const storeLocked =
      (room.id === 'steps' || room.id === 'storelock' || room.id === 'garden') &&
      way.to === 'storehouse';
    const lockParts: string[] = [];
    if (gateLocked) lockParts.push('gate-open', '!scope-house1');
    else if (storeLocked) lockParts.push('storehouse-unlocked');
    if (door !== undefined) lockParts.unshift(door);
    const when =
      lockParts.length === 0
        ? undefined
        : lockParts.length === 1
          ? lockParts[0]
          : { all: lockParts };
    const facing = 'facing' in way ? way.facing : isBack ? backFacing(room.id, way.to) : undefined;
    const useStep = isBack && (!('ring' in room) || way.v >= 0.85);
    return {
      id: `way-${String(index)}`,
      kind: isBack ? 'back' : 'go',
      u: way.u,
      v: way.v,
      ...(when === undefined ? {} : { when }),
      // a ring is a whole turn wide, so a doorway is a small share of it
      ...('ring' in room ? { reach: 0.035 } : {}),
      // visible exits in a ring walk out through the doorway; floor chevrons step back cleanly
      act: [
        {
          go: way.to,
          ...(useStep ? { how: 'step' as const } : {}),
          ...(facing === undefined ? {} : { facing }),
        },
        ...(room.id === 'brazier' && way.to === 'front' ? [{ set: 'front-doors' }] : []),
      ],
    };
  });
  const finds: Hotspot[] = room.finds.map((find) => {
    const rawReach = 'reach' in find ? find.reach : undefined;
    const reach = 'ring' in room ? Math.max(rawReach ?? 0.032, 0.032) : rawReach;
    return {
      id: `find-${find.id}`,
      kind: 'look',
      u: find.u,
      v: find.v,
      ...(reach === undefined ? {} : { reach }),
      // nothing marks it: the game draws a glint there now and then (main.ts)
      hidden: true,
      when: `!found-${find.id}`,
      act: [
        { set: `found-${find.id}` },
        { add: 'found' },
        { sound: 'noticed' },
        { say: NOTICED[find.id] ?? '' },
        { when: { fact: 'found', atLeast: TOTAL }, then: [{ end: 'seen' }] },
      ],
    };
  });
  // one place to touch for each thing that opens, however many parts it is drawn in
  const things = new Map<string, PartData[]>();
  for (const part of partsOf(room)) {
    if (part.passive === true) continue;
    things.set(factOf(part), [...(things.get(factOf(part)) ?? []), part]);
  }
  const opens: Hotspot[] = [...things].flatMap(([fact, parts]): Hotspot[] => {
    const middle = (list: readonly PartData[]): { u: number; v: number; reach: number } => {
      const left = Math.min(...list.map((part) => part.box[0] ?? 0));
      const right = Math.max(...list.map((part) => part.box[2] ?? 1));
      const top = Math.min(...list.map((part) => part.box[1] ?? 0));
      const bottom = Math.max(...list.map((part) => part.box[3] ?? 1));
      return {
        u: (left + right) / 2,
        v: (top + bottom) / 2,
        reach: Math.max(0.03, (right - left) / 2),
      };
    };
    const isRing = 'ring' in room;
    const placed = parts.find((part) => part.u !== undefined);
    const sliding = parts.filter((part) => part.slide !== undefined);
    const shut = {
      ...middle(sliding.length > 0 ? sliding : parts),
      ...(placed?.u === undefined ? {} : { u: placed.u }),
      ...(placed?.v === undefined ? {} : { v: placed.v }),
      ...(placed?.reach === undefined ? {} : { reach: placed.reach }),
    };
    const once = parts.some((part) => part.once === true);
    const says = parts.find((part) => part.says !== undefined)?.says;
    const note = parts.find((part) => part.note !== undefined)?.note;
    const openSound = parts.find((part) => part.sound !== undefined)?.sound ?? 'slide';
    const closeSound =
      parts.find((part) => part.closeSound !== undefined)?.closeSound ??
      (sliding.length > 0 ? 'shut' : openSound);
    const opening: Hotspot = {
      id: `part-${fact}`,
      kind: 'use',
      ...shut,
      label: 'Open',
      when: `!${fact}`,
      act: [
        { set: fact },
        { sound: openSound },
        {
          when: `!opened-${fact}`,
          then: [
            { set: `opened-${fact}` },
            ...(says === undefined ? [] : [{ say: says }]),
            ...(note === undefined ? [] : [{ note }]),
          ],
        },
      ],
    };
    if (once) return [opening];
    const clampSpot = (v: number): number => Math.max(0.04, Math.min(0.96, v));
    const closeCustom = parts.filter((part) => part.closeU !== undefined);
    const closeSpots: { u: number; v: number; reach: number }[] =
      closeCustom.length > 0
        ? closeCustom.map((part) => ({
            u: part.closeU ?? shut.u,
            v: part.closeV ?? shut.v,
            reach: part.closeReach ?? shut.reach,
          }))
        : sliding.length > 0
          ? sliding.map((part) => {
              const dx = part.slide?.[0] ?? 0;
              const dy = part.slide?.[1] ?? 0;
              const left = (part.box[0] ?? 0) + dx;
              const right = (part.box[2] ?? 1) + dx;
              const top = (part.box[1] ?? 0) + dy;
              const bottom = (part.box[3] ?? 1) + dy;
              const rawU = (left + right) / 2;
              return {
                u: isRing ? rawU - Math.floor(rawU) : clampSpot(rawU),
                v: clampSpot((top + bottom) / 2),
                reach: Math.max(isRing ? 0.032 : 0.048, (right - left) * 0.55),
              };
            })
          : [shut];
    // open, a sliding door is shut again by where its panels slid to (leaving the doorway clear);
    // a lid, drawer or hinged door closes where it sits
    const closings: Hotspot[] = closeSpots.map((spot, i) => ({
      id: i === 0 ? `part-${fact}-shut` : `part-${fact}-shut-${String(i)}`,
      kind: 'use',
      ...spot,
      quiet: true,
      label: 'Close',
      when: fact,
      act: [{ set: fact, to: false }, { sound: closeSound }],
    }));
    return [opening, ...closings];
  });
  const notes: Hotspot[] = (NOTES.get(room.id) ?? []).map((entry) => ({
    id: entry.id,
    kind: 'use',
    u: entry.u,
    v: entry.v,
    reach: entry.reach,
    quiet: true,
    label: 'Read',
    when: { all: ['opened-kettle-lid', `!${entry.fact}`] },
    act: [{ set: entry.fact }, { sound: 'cloth' }, { say: entry.say }, { note: entry.note }],
  }));
  const puzzles: Hotspot[] = [];
  if (room.id === 'boxstairs') {
    puzzles.push(
      {
        id: 'puzzle-box',
        kind: 'use',
        u: 0.122,
        v: 0.67,
        reach: 0.028,
        label: 'Puzzle box',
        when: '!box-solved',
        act: [{ sound: 'puzzlebox' }, { say: 'A cedar puzzle box with three brass wheels.' }],
      },
      {
        id: 'claim-box',
        kind: 'use',
        u: 0.122,
        v: 0.67,
        reach: 0,
        hidden: true,
        when: '!box-solved',
        act: [
          { set: 'box-solved' },
          { give: 'seal-half' },
          { sound: 'unlock' },
          {
            say: 'The cedar box slides open. Inside rests half of a split cedar seal.',
          },
          {
            note: 'Cedar box (House 1 stairs): found the left half of a split family seal.',
          },
        ],
      },
    );
  } else if (room.id === 'boxdrawers') {
    puzzles.push(
      {
        id: 'open-drawers',
        kind: 'use',
        u: 0.45,
        v: 0.55,
        reach: 0.14,
        label: 'Pull open',
        when: '!drawers-open',
        act: [
          { set: 'drawers-open' },
          { sound: 'slide' },
          { say: 'All four stair drawers slide smoothly open on their runners.' },
        ],
      },
      {
        id: 'drawer-letter',
        kind: 'use',
        u: 0.496,
        v: 0.405,
        reach: 0.065,
        label: 'Letter',
        when: { all: ['drawers-open', '!read-drawer-letter'] },
        act: [
          { set: 'read-drawer-letter' },
          { sound: 'cloth' },
          { say: 'A folded letter tucked inside the second stair drawer.' },
          {
            note: 'Stair drawer letter: "Father hid the brass gate key under the leaf pull, and winter incense in the bottom drawer for the altar across the alley."',
          },
        ],
      },
      {
        id: 'drawer-key',
        kind: 'use',
        u: 0.5,
        v: 0.617,
        reach: 0.065,
        label: 'Brass key',
        when: { all: ['drawers-open', '!took-drawer-key', '!gate-open'] },
        act: [
          { set: 'took-drawer-key' },
          { give: 'gate-key' },
          { sound: 'unlock' },
          { say: 'A small brass key resting beneath the leaf pull.' },
          {
            note: 'Stair drawers (House 1): took the brass key for the back alley gate.',
          },
        ],
      },
      {
        id: 'drawer-incense',
        kind: 'use',
        u: 0.495,
        v: 0.765,
        reach: 0.075,
        label: 'Incense',
        when: { all: ['drawers-open', '!took-incense', '!incense-lit'] },
        act: [
          { set: 'took-incense' },
          { give: 'incense' },
          { sound: 'cloth' },
          { say: 'A twine-tied bundle of cedar incense from the bottom drawer.' },
          {
            note: 'Stair drawers (House 1): gathered a bundle of winter cedar incense.',
          },
        ],
      },
      {
        id: 'close-drawers',
        kind: 'use',
        u: 0.78,
        v: 0.48,
        reach: 0.08,
        quiet: true,
        label: 'Close',
        when: 'drawers-open',
        act: [{ set: 'drawers-open', to: false }, { sound: 'shut' }],
      },
    );
  } else if (room.id === 'gate') {
    puzzles.push({
      id: 'gate-latch',
      kind: 'use',
      u: 0.25,
      v: 0.54,
      reach: 0.045,
      label: 'Gate bolt',
      when: '!gate-open',
      needs: 'gate-key',
      act: [
        { set: 'gate-open' },
        { take: 'gate-key' },
        { sound: 'unlock' },
        { say: 'The brass key turns in the iron bolt. The back alley lies open.' },
        {
          note: 'Back alley gate: unlocked the passage between the two houses. Beyond the alley waits the lantern house.',
        },
      ],
      locked: [
        { sound: 'wood' },
        {
          say: 'An iron bolt holds the alley gate fast. A small brass key should turn it.',
        },
      ],
    });
  } else if (room.id === 'altar') {
    const sealJoinEffects: readonly Effect[] = [
      {
        when: { all: [{ has: 'seal-half' }, { has: 'seal-half-right' }, 'incense-lit'] },
        then: [
          { take: 'seal-half' },
          { take: 'seal-half-right' },
          { give: 'family-seal' },
          { set: 'seal-complete' },
          { sound: 'chime' },
          {
            say: 'The two cedar halves lock together into the family seal. Warm lantern light lingers through the houses.',
          },
          {
            note: 'Altar sanctuary (House 2): the two halves of the cedar crest joined into one seal beneath the evening lamp.',
          },
        ],
        otherwise: [
          { sound: 'wood' },
          {
            when: { all: [{ has: 'seal-half' }, { has: 'seal-half-right' }] },
            then: [
              {
                say: 'Both cedar halves wait in your hands, yet the brass burner beside them stands cold. Offer the winter incense first.',
              },
            ],
            otherwise: [
              {
                when: { has: 'seal-half' },
                then: [
                  {
                    say: 'The left cedar half fits the recess, yet its carved twin is still missing.',
                  },
                ],
                otherwise: [
                  {
                    when: { has: 'seal-half-right' },
                    then: [
                      {
                        say: 'The right cedar half fits the recess, yet its carved twin is still missing.',
                      },
                    ],
                    otherwise: [
                      { say: 'A shallow cedar recess awaits the two halves of the family crest.' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ];
    puzzles.push(
      {
        id: 'puzzle-seal',
        kind: 'use',
        u: 0.62,
        v: 0.64,
        reach: 0.035,
        label: 'Seal niche',
        when: '!seal-complete',
        act: sealJoinEffects,
      },
      {
        id: 'altar-incense',
        kind: 'use',
        u: 0.351,
        v: 0.66,
        reach: 0.035,
        label: 'Offer incense',
        when: '!incense-lit',
        needs: 'incense',
        act: [
          { take: 'incense' },
          { set: 'incense-lit' },
          { sound: 'chime' },
          { say: 'A thin thread of cedar incense rises from the brass burner.' },
          {
            note: 'Altar sanctuary (House 2): lit the winter cedar incense in the brass burner before the family shrine.',
          },
        ],
        locked: [
          { sound: 'wood' },
          { say: 'A cold brass incense burner sits between the altar candles.' },
        ],
      },
    );
  } else if (room.id === 'kitchenjars') {
    puzzles.push({
      id: 'jar-red-cord',
      kind: 'use',
      u: 0.635,
      v: 0.6,
      reach: 0.08,
      label: 'Untie cord',
      when: { all: ['!took-storehouse-key', '!storehouse-unlocked'] },
      act: [
        { set: 'took-storehouse-key' },
        { give: 'storehouse-key' },
        { sound: 'unlock' },
        { say: 'A heavy iron key with a gourd-shaped bow lies inside the fourth stoneware jar.' },
        {
          note: 'Kitchen shelves (House 1): untied the red cord around the fourth stoneware jar and found a heavy iron key for the storehouse padlock.',
        },
      ],
    });
  } else if (room.id === 'storelock') {
    puzzles.push({
      id: 'padlock-bar',
      kind: 'use',
      u: 0.6,
      v: 0.64,
      reach: 0.12,
      label: 'Padlock',
      when: '!storehouse-unlocked',
      needs: 'storehouse-key',
      act: [
        { set: 'storehouse-unlocked' },
        { take: 'storehouse-key' },
        { sound: 'unlock' },
        { say: 'The iron key turns in the gourd keyhole and the heavy bar slides free.' },
        {
          note: 'Storehouse door (House 1): unlocked the gourd-keyhole padlock and drew back the iron bar.',
        },
      ],
      locked: [
        { sound: 'wood' },
        {
          say: 'A square iron padlock with a gourd-shaped keyhole bars the black-and-white storehouse door.',
        },
      ],
    });
  } else if (room.id === 'kamidana') {
    puzzles.push(
      {
        id: 'open-shrine',
        kind: 'use',
        u: 0.5,
        v: 0.57,
        reach: 0.1,
        label: 'Shrine latch',
        when: '!shrine-unlocked',
        act: [
          { sound: 'shrinelock' },
          { say: 'A tiny cedar latch with three carved number wheels guards the shrine doors.' },
        ],
      },
      {
        id: 'claim-shrine',
        kind: 'use',
        u: 0.5,
        v: 0.57,
        reach: 0,
        hidden: true,
        when: '!shrine-unlocked',
        act: [
          { set: 'shrine-unlocked' },
          { set: 'shrine-open' },
          { sound: 'unlock' },
          {
            say: 'The tiny cedar latch clicks free and the shrine doors swing open, revealing half of a carved wooden seal.',
          },
        ],
      },
      {
        id: 'reopen-shrine',
        kind: 'use',
        u: 0.5,
        v: 0.57,
        reach: 0.1,
        quiet: true,
        label: 'Open doors',
        when: { all: ['shrine-unlocked', '!shrine-open'] },
        act: [{ set: 'shrine-open' }, { sound: 'wood' }],
      },
      {
        id: 'take-shrine-seal',
        kind: 'use',
        u: 0.505,
        v: 0.58,
        reach: 0.08,
        label: 'Take seal half',
        when: { all: ['shrine-open', '!took-shrine-seal', '!seal-complete'] },
        act: [
          { set: 'took-shrine-seal' },
          { set: 'seen-shrine-seal' },
          { give: 'seal-half-right' },
          { sound: 'chime' },
          {
            say: 'You lift the right half of the carved cedar seal from the quiet household shrine.',
          },
          {
            note: 'Household shrine (House 2): retrieved the right half of the split family seal behind the tiny cedar doors.',
          },
        ],
      },
      {
        id: 'close-shrine',
        kind: 'use',
        u: 0.68,
        v: 0.56,
        reach: 0.08,
        quiet: true,
        label: 'Close',
        when: 'shrine-open',
        act: [{ set: 'shrine-open', to: false }, { sound: 'wood' }],
      },
    );
  } else if (room.id === 'waterbasin') {
    puzzles.push(
      {
        id: 'turn-spout',
        kind: 'use',
        u: 0.6,
        v: 0.29,
        reach: 0.1,
        label: 'Turn water',
        when: '!basin-flowing',
        act: [
          { set: 'basin-flowing' },
          { sound: 'water' },
          { say: 'Clear water runs from the bamboo spout, filling the stone basin to the brim.' },
        ],
      },
      {
        id: 'inspect-maple',
        kind: 'use',
        u: 0.57,
        v: 0.54,
        reach: 0.07,
        label: 'Maple leaf',
        when: { all: ['basin-flowing', '!seen-maple-leaf'] },
        act: [
          { set: 'seen-maple-leaf' },
          { sound: 'water' },
          { say: 'A single red maple leaf drifts quietly across the brimming stone basin.' },
          {
            note: 'Garden water basin (House 2): clear spring water brims beneath the bamboo ladle, carrying one red maple leaf.',
          },
        ],
      },
      {
        id: 'shut-spout',
        kind: 'use',
        u: 0.6,
        v: 0.29,
        reach: 0.1,
        quiet: true,
        label: 'Close',
        when: 'basin-flowing',
        act: [{ set: 'basin-flowing', to: false }, { sound: 'wood' }],
      },
    );
  } else if (room.id === 'toolswall') {
    puzzles.push({
      id: 'empty-peg',
      kind: 'use',
      u: 0.55,
      v: 0.3,
      reach: 0.08,
      label: 'Empty peg',
      when: '!seen-empty-peg',
      act: [
        { set: 'seen-empty-peg' },
        { sound: 'wood' },
        {
          say: 'One wooden peg in the middle of the row stands empty, a pale mark left in the plaster dust.',
        },
        {
          note: 'Entrance tool wall (House 1): every tool hangs on its peg except one bare peg in the middle of the row.',
        },
      ],
    });
  } else if (room.id === 'scrollclose') {
    puzzles.push({
      id: 'scroll-birds',
      kind: 'use',
      u: 0.56,
      v: 0.26,
      reach: 0.08,
      label: 'Pine & birds',
      when: '!seen-scroll-birds',
      act: [
        { set: 'seen-scroll-birds' },
        { sound: 'cloth' },
        { say: 'Three tiny ink birds fly past a twisted pine rooted on a mountain rock.' },
        {
          note: 'Alcove scroll (House 1): three ink birds crossing a twisted pine above the blue-and-white flower vase.',
        },
      ],
    });
  } else if (room.id === 'wellclose') {
    puzzles.push(
      {
        id: 'well-rope',
        kind: 'use',
        u: 0.49,
        v: 0.3,
        reach: 0.09,
        label: 'Draw water',
        when: '!pulled-well-rope',
        act: [
          { set: 'pulled-well-rope' },
          { sound: 'water' },
          {
            say: 'The wooden pulley creaks as the cedar bucket rises brimming with cold spring water.',
          },
          {
            when: '!noted-well-water',
            then: [
              { set: 'noted-well-water' },
              {
                note: 'Stone well (House 1): drew up a cedar bucket brimming with cold, clear spring water from the mossy shaft.',
              },
            ],
          },
        ],
      },
      {
        id: 'scoop-water',
        kind: 'use',
        u: 0.72,
        v: 0.52,
        reach: 0.08,
        label: 'Fill flask',
        when: { all: ['pulled-well-rope', '!took-spring-water', '!tea-prepared'] },
        act: [
          { set: 'took-spring-water' },
          { give: 'spring-water' },
          { sound: 'water' },
          { say: 'You fill a small bamboo flask with cold spring water from the brimming bucket.' },
          {
            note: 'Stone well (House 1): filled a bamboo flask with clear spring water for the tea room.',
          },
        ],
      },
      {
        id: 'lower-bucket',
        kind: 'use',
        u: 0.86,
        v: 0.64,
        reach: 0.09,
        quiet: true,
        label: 'Lower bucket',
        when: 'pulled-well-rope',
        act: [{ set: 'pulled-well-rope', to: false }, { sound: 'water' }],
      },
    );
  } else if (room.id === 'hearthclose') {
    puzzles.push(
      {
        id: 'stir-hearth',
        kind: 'use',
        u: 0.69,
        v: 0.52,
        reach: 0.09,
        label: 'Stir ash',
        when: '!stirred-hearth',
        act: [
          { set: 'stirred-hearth' },
          { sound: 'wood' },
          {
            say: 'Iron chopsticks part the pale ash; faint warmth still lingers beneath the black kettle.',
          },
          {
            note: 'Tea room hearth (House 2): pale ash and charcoal still hold gentle warmth beneath the iron kettle and wooden fish hook.',
          },
        ],
      },
      {
        id: 'prepare-tea',
        kind: 'use',
        u: 0.5,
        v: 0.52,
        reach: 0.1,
        label: 'Prepare tea',
        when: { all: ['stirred-hearth', '!tea-prepared'] },
        act: [
          { sound: 'teaceremony' },
          { say: 'Warm water simmers in the iron kettle beside the whisk and raku bowl.' },
        ],
      },
      {
        id: 'claim-tea',
        kind: 'use',
        u: 0.5,
        v: 0.52,
        reach: 0,
        hidden: true,
        when: '!tea-prepared',
        act: [
          { set: 'tea-prepared' },
          { set: 'tea-completed' },
          { sound: 'water' },
          {
            when: { has: 'spring-water' },
            then: [
              { take: 'spring-water' },
              { set: 'tea-spring-water' },
              {
                say: 'You ladle cold spring water from the iron kettle and whisk a luminous bowl of jade matcha.',
              },
            ],
            otherwise: [
              {
                say: 'You ladle hot water from the iron kettle and whisk a fragrant bowl of green matcha.',
              },
            ],
          },
          {
            when: '!noted-tea-ceremony',
            then: [
              { set: 'noted-tea-ceremony' },
              {
                note: 'Tea room hearth (House 2): whisked a quiet bowl of matcha beside the sunken hearth while dusk settled over the garden.',
              },
            ],
          },
        ],
      },
      {
        id: 'clear-tea',
        kind: 'use',
        u: 0.25,
        v: 0.72,
        reach: 0.1,
        quiet: true,
        label: 'Tidy tea set',
        when: 'tea-prepared',
        act: [{ set: 'tea-prepared', to: false }, { sound: 'cloth' }],
      },
    );
  } else if (room.id === 'storehouse') {
    puzzles.push({
      id: 'storehouse-ledger',
      kind: 'use',
      u: 0.101,
      v: 0.685,
      reach: 0.028,
      label: 'Merchant ledger',
      when: { all: ['storehouse-chest', '!read-storehouse-ledger'] },
      act: [
        { set: 'read-storehouse-ledger' },
        { sound: 'cloth' },
        {
          say: 'An iron-bound merchant ledger lies inside the open storehouse chest, its last winter page folded down.',
        },
        {
          note: 'Storehouse ledger (House 1): "The stair box opens to hearth corners, sister roofs, and the climbing oak treads. Across the alley, the shrine latch remembers what is missing on the tool wall, what crosses the alcove pine, and what drifts upon the garden basin."',
        },
      ],
    });
  } else if (room.id === 'loft') {
    puzzles.push({
      id: 'loft-tea-slip',
      kind: 'use',
      u: 0.68,
      v: 0.66,
      reach: 0.038,
      label: 'Tea slip',
      when: '!read-loft-tea-note',
      act: [
        { set: 'read-loft-tea-note' },
        { sound: 'cloth' },
        { say: 'A faded tea-master note tucked beside the cedar loft trunk.' },
        {
          note: 'Storehouse loft (House 1): "Draw cold spring water from the stone well, stir the tea-room ash, and whisk a quiet bowl of matcha before lighting the altar."',
        },
      ],
    });
  } else if (room.id === 'altarclose') {
    const closeSealEffects: readonly Effect[] = [
      {
        when: { all: [{ has: 'seal-half' }, { has: 'seal-half-right' }, 'incense-lit'] },
        then: [
          { take: 'seal-half' },
          { take: 'seal-half-right' },
          { give: 'family-seal' },
          { set: 'seal-complete' },
          { sound: 'chime' },
          {
            say: 'The two cedar halves lock together into the family seal. Warm lantern light lingers through the houses.',
          },
          {
            note: 'Altar sanctuary (House 2): the two halves of the cedar crest joined into one seal beneath the evening lamp.',
          },
        ],
        otherwise: [
          { sound: 'wood' },
          {
            when: { all: [{ has: 'seal-half' }, { has: 'seal-half-right' }] },
            then: [
              {
                say: 'Both cedar halves wait in your hands, yet the brass burner beside them stands cold. Offer the winter incense first.',
              },
            ],
            otherwise: [
              {
                when: { has: 'seal-half' },
                then: [
                  {
                    say: 'The left cedar half fits the recess, yet its carved twin is still missing.',
                  },
                ],
                otherwise: [
                  {
                    when: { has: 'seal-half-right' },
                    then: [
                      {
                        say: 'The right cedar half fits the recess, yet its carved twin is still missing.',
                      },
                    ],
                    otherwise: [
                      { say: 'A shallow cedar recess awaits the two halves of the family crest.' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ];
    puzzles.push(
      {
        id: 'altarclose-seal',
        kind: 'use',
        u: 0.5,
        v: 0.72,
        reach: 0.075,
        label: 'Seal niche',
        when: '!seal-complete',
        act: closeSealEffects,
      },
      {
        id: 'altarclose-incense',
        kind: 'use',
        u: 0.5,
        v: 0.61,
        reach: 0.08,
        label: 'Offer incense',
        when: '!incense-lit',
        needs: 'incense',
        act: [
          { take: 'incense' },
          { set: 'incense-lit' },
          { sound: 'chime' },
          { say: 'A thin thread of cedar incense rises from the brass burner.' },
          {
            note: 'Altar sanctuary (House 2): lit the winter cedar incense in the brass burner before the family shrine.',
          },
        ],
        locked: [
          { sound: 'wood' },
          { say: 'A cold brass incense burner sits between the altar candles.' },
        ],
      },
    );
  }
  const lanternSpec = LANTERNS[room.id];
  const lanterns: Hotspot[] =
    lanternSpec === undefined
      ? []
      : [
          {
            id: `lantern-${room.id}`,
            kind: 'use',
            u: lanternSpec.u,
            v: lanternSpec.v,
            reach: lanternSpec.reach,
            quiet: true,
            label: 'Light',
            when: `!lit-${room.id}`,
            act: [
              { set: `lit-${room.id}` },
              { sound: 'lantern' },
              { say: 'Warm golden light fills the paper lantern.' },
            ],
          },
          {
            id: `lantern-${room.id}-off`,
            kind: 'use',
            u: lanternSpec.u,
            v: lanternSpec.v,
            reach: lanternSpec.reach,
            quiet: true,
            label: 'Snuff',
            when: `lit-${room.id}`,
            act: [
              { set: `lit-${room.id}`, to: false },
              { sound: 'shut' },
              { say: 'You pinch out the lantern wick.' },
            ],
          },
        ];
  const name = ROOMS[room.id];
  const turns = turnsOf(room);
  return {
    id: room.id,
    ...(name === undefined ? {} : { name }),
    view: PLACE_VIEWS[room.id] ?? room.id,
    // finds first: where one sits on a doorway, the touch notices it before walking through;
    // an open door's way before the door itself, so a touch on the doorway walks through it
    hotspots: [...finds, ...ways, ...opens, ...notes, ...puzzles, ...lanterns],
    ...(turns === undefined ? {} : { turns }),
    ...airOf(room.id, ALIVE.get(room.id) ?? []),
  };
});

/** A tactile detail in a room that rewards curious taps without changing the find count. */
export interface Detail {
  u: number;
  v: number;
  reach: number;
  say: string;
  sound: 'wood' | 'stone' | 'cloth' | 'metal' | 'ceramic' | 'water';
  /** Optional world condition (same syntax as Hotspot.when) gating when this detail applies. */
  when?: string;
}

export const DETAILS: ReadonlyMap<string, readonly Detail[]> = new Map([
  [
    'entrance',
    [
      {
        u: 0.5802,
        v: 0.68,
        reach: 0.04,
        say: 'A clay stove by the earthen step, cool to the touch.',
        sound: 'stone',
      },
      {
        u: 0.746,
        v: 0.42,
        reach: 0.04,
        say: 'Woven hats and straw sacks hung on wooden pegs.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'passage',
    [
      {
        u: 0.63,
        v: 0.86,
        reach: 0.04,
        say: 'A worn cedar shoe-stone before the raised mats.',
        sound: 'wood',
      },
      {
        u: 0.172,
        v: 0.44,
        reach: 0.04,
        say: 'Bundles of dry straw tied under the dark eaves.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'front',
    [
      {
        u: 0.75,
        v: 0.48,
        reach: 0.05,
        say: 'Fine vertical latticework filtering the street light.',
        sound: 'wood',
      },
      {
        u: 0.415,
        v: 0.42,
        reach: 0.035,
        say: 'Steep wooden stairs tucked behind the front room.',
        sound: 'wood',
      },
    ],
  ],
  [
    'brazier',
    [
      {
        u: 0.5,
        v: 0.48,
        reach: 0.04,
        say: 'Woven straw rain capes and round baskets hanging by the side entry.',
        sound: 'cloth',
      },
      {
        u: 0.67,
        v: 0.46,
        reach: 0.04,
        say: 'A narrow landscape scroll hung above the shallow tokonoma ledge.',
        sound: 'cloth',
      },
      {
        u: 0.92,
        v: 0.6,
        reach: 0.05,
        say: 'Rolled rush mats and woven baskets stacked neatly in the storage alcove.',
        sound: 'wood',
      },
    ],
  ],
  [
    'boxstairs',
    [
      {
        u: 0.42,
        v: 0.48,
        reach: 0.04,
        say: 'Shallow wooden shelves built right into the wall.',
        sound: 'wood',
      },
      {
        u: 0.62,
        v: 0.54,
        reach: 0.04,
        say: 'A latched wooden lattice door looking out toward the earth-floor passage.',
        sound: 'wood',
      },
    ],
  ],
  [
    'boxdrawers',
    [
      {
        u: 0.5,
        v: 0.22,
        reach: 0.07,
        say: 'An empty cedar drawer with a smooth iron ring pull.',
        sound: 'wood',
      },
      {
        u: 0.496,
        v: 0.405,
        reach: 0.065,
        say: 'A neatly folded cream envelope resting inside the second drawer.',
        sound: 'cloth',
      },
      {
        u: 0.5,
        v: 0.6,
        reach: 0.065,
        when: 'took-drawer-key',
        say: 'The third cedar drawer lies empty where the brass key rested.',
        sound: 'wood',
      },
      {
        u: 0.5,
        v: 0.7,
        reach: 0.055,
        say: 'A carved iron leaf pull set into the third stair drawer.',
        sound: 'metal',
      },
      {
        u: 0.495,
        v: 0.806,
        reach: 0.065,
        when: 'took-incense',
        say: 'Fine cedar dust lines the bottom drawer beneath the stairs.',
        sound: 'wood',
      },
      {
        u: 0.84,
        v: 0.52,
        reach: 0.08,
        say: 'Steep cedar stair treads rising above the chest frame.',
        sound: 'wood',
      },
      {
        u: 0.05,
        v: 0.38,
        reach: 0.06,
        say: 'Paper lattice panels framing the dim front stairwell.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'landing',
    [
      {
        u: 0.56,
        v: 0.63,
        reach: 0.04,
        say: 'Smooth cedar rails worn dark by many hands.',
        sound: 'wood',
      },
      {
        u: 0.78,
        v: 0.55,
        reach: 0.045,
        say: 'A quiet upstairs hall ending at built-in cedar wall cupboards.',
        sound: 'wood',
      },
    ],
  ],
  [
    'backroom',
    [
      {
        u: 0.46,
        v: 0.8,
        reach: 0.04,
        say: 'Tightly woven rush mats, cool underfoot.',
        sound: 'cloth',
      },
      {
        u: 0.72,
        v: 0.5,
        reach: 0.04,
        say: 'Delicate sliding paper shoji diffusing the afternoon glow.',
        sound: 'cloth',
      },
      {
        u: 0.37,
        v: 0.52,
        reach: 0.035,
        say: 'Tall white fusuma doors painted with quiet mineral pigment.',
        sound: 'cloth',
      },
      {
        u: 0.29,
        v: 0.26,
        reach: 0.04,
        say: 'An openwork wooden transom letting warm air pass between rooms.',
        sound: 'wood',
      },
      {
        u: 0.16,
        v: 0.52,
        reach: 0.03,
        say: 'A pale landscape scroll hung in the quiet tokonoma alcove.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'courtyard',
    [
      {
        u: 0.105,
        v: 0.42,
        reach: 0.035,
        say: 'An old pine leaning gracefully over the garden wall.',
        sound: 'wood',
      },
      {
        u: 0.38,
        v: 0.46,
        reach: 0.035,
        say: 'Weathered timber slats beneath the narrow upper window.',
        sound: 'wood',
      },
      {
        u: 0.4,
        v: 0.78,
        reach: 0.035,
        say: 'Smooth wooden floorboards laid beside the cedar bathing tub.',
        sound: 'wood',
      },
    ],
  ],
  [
    'steps',
    [
      {
        u: 0.52,
        v: 0.42,
        reach: 0.04,
        say: 'Heavy white plaster doors built to keep out fire.',
        sound: 'stone',
      },
      {
        u: 0.81,
        v: 0.46,
        reach: 0.04,
        say: 'A rough storage ladder lashed up into the dark rafters.',
        sound: 'wood',
      },
    ],
  ],
  [
    'storehouse',
    [
      {
        u: 0.0652,
        v: 0.64,
        reach: 0.04,
        say: 'Steep wooden rungs leading into the dim loft.',
        sound: 'wood',
      },
      {
        u: 0.51,
        v: 0.78,
        reach: 0.04,
        say: 'Bound straw rice bales stacked dry in the shadowed corner.',
        sound: 'cloth',
      },
      {
        u: 0.33,
        v: 0.59,
        reach: 0.04,
        say: 'A low slatted cedar screen standing across the dark floorboards.',
        sound: 'wood',
      },
      {
        u: 0.68,
        v: 0.63,
        reach: 0.03,
        say: 'A mossy stone garden lantern visible through the wide opening.',
        sound: 'stone',
      },
      {
        u: 0.58,
        v: 0.85,
        reach: 0.05,
        say: 'Broad cypress planks worn smooth by generations of footsteps.',
        sound: 'wood',
      },
    ],
  ],
  [
    'wellcourt',
    [
      {
        u: 0.1549,
        v: 0.76,
        reach: 0.04,
        say: 'Split cedar kindling stacked dry beside the hearth.',
        sound: 'wood',
      },
      {
        u: 0.13,
        v: 0.62,
        reach: 0.04,
        say: 'A blackened clay cooking range set with heavy iron pots.',
        sound: 'ceramic',
      },
      {
        u: 0.32,
        v: 0.63,
        reach: 0.04,
        say: 'A sturdy cedar wash counter worn pale around the basin.',
        sound: 'wood',
      },
      {
        u: 0.81,
        v: 0.42,
        reach: 0.04,
        say: 'Glazed stoneware bowls and crocks ranged along the wall shelf.',
        sound: 'ceramic',
      },
      {
        u: 0.48,
        v: 0.82,
        reach: 0.04,
        say: 'Flat damp garden stones set cleanly around the well curb.',
        sound: 'stone',
      },
    ],
  ],
  [
    'kitchen',
    [
      {
        u: 0.7614,
        v: 0.44,
        reach: 0.04,
        say: 'Bamboo whisks and cedar buckets hung along the plaster.',
        sound: 'cloth',
      },
      {
        u: 0.17,
        v: 0.68,
        reach: 0.04,
        say: 'Wide cedar steps rising from the earth floor to the mats.',
        sound: 'wood',
      },
      {
        u: 0.66,
        v: 0.64,
        reach: 0.04,
        say: 'Split pine logs stacked neatly beside the plaster wall.',
        sound: 'wood',
      },
      {
        u: 0.73,
        v: 0.44,
        reach: 0.04,
        say: 'Woven bamboo sieves and straw rain capes waiting on pegs.',
        sound: 'cloth',
      },
      {
        u: 0.83,
        v: 0.64,
        reach: 0.04,
        say: 'A broad work table scarred by decades of chopping.',
        sound: 'wood',
      },
    ],
  ],
  [
    'bkitchen',
    [
      {
        u: 0.15,
        v: 0.36,
        reach: 0.04,
        say: 'Massive darkened cedar rafters spanning overhead above the kitchen.',
        sound: 'wood',
      },
      {
        u: 0.25,
        v: 0.18,
        reach: 0.05,
        say: 'Massive hand-hewn ceiling beams darkened by hearth smoke.',
        sound: 'wood',
      },
      {
        u: 0.64,
        v: 0.78,
        reach: 0.045,
        say: 'Cool rush tatami laid out around the sunken winter hearth.',
        sound: 'cloth',
      },
      {
        u: 0.86,
        v: 0.46,
        reach: 0.035,
        say: 'A narrow hanging scroll resting in the side kitchen alcove.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'cabinet',
    [
      {
        u: 0.69,
        v: 0.68,
        reach: 0.04,
        say: 'A wide cedar counter where accounts were once kept.',
        sound: 'wood',
      },
      {
        u: 0.14,
        v: 0.56,
        reach: 0.035,
        say: 'Sliding paper doors washed in misty ink hills.',
        sound: 'cloth',
      },
      {
        u: 0.22,
        v: 0.44,
        reach: 0.035,
        say: 'A quiet calligraphy scroll hanging inside the recessed alcove.',
        sound: 'cloth',
      },
      {
        u: 0.69,
        v: 0.59,
        reach: 0.04,
        say: 'Shop shelves packed neatly with folded wares and lacquer trays.',
        sound: 'wood',
      },
      {
        u: 0.84,
        v: 0.63,
        reach: 0.035,
        say: 'Stacked cedar merchandise boxes waiting along the side aisle.',
        sound: 'wood',
      },
    ],
  ],
  [
    'eightmat',
    [
      {
        u: 0.3235,
        v: 0.36,
        reach: 0.04,
        say: 'Faint ink brushstrokes on aged paper.',
        sound: 'cloth',
      },
      {
        u: 0.27,
        v: 0.44,
        reach: 0.035,
        say: 'A tall ink-wash scroll depicting quiet winter hills.',
        sound: 'cloth',
      },
      {
        u: 0.36,
        v: 0.68,
        reach: 0.035,
        say: 'A low lacquered tea table waiting neatly on the tatami.',
        sound: 'wood',
      },
      {
        u: 0.52,
        v: 0.52,
        reach: 0.04,
        say: 'Translucent shoji lattices glowing with garden daylight.',
        sound: 'cloth',
      },
      {
        u: 0.96,
        v: 0.6,
        reach: 0.035,
        say: 'Sliding paper doors brushed softly with drifting pine needles.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'great',
    [
      {
        u: 0.77,
        v: 0.44,
        reach: 0.04,
        say: 'Staggered cedar shelves set cleanly into the wall.',
        sound: 'wood',
      },
      {
        u: 0.23,
        v: 0.44,
        reach: 0.03,
        say: 'Narrow display shelves crafted from dark grained cedar.',
        sound: 'wood',
      },
      {
        u: 0.29,
        v: 0.72,
        reach: 0.04,
        say: 'A broad low table surrounded by neatly folded floor cushions.',
        sound: 'wood',
      },
      {
        u: 0.52,
        v: 0.55,
        reach: 0.04,
        say: 'Moss-covered stones and clipped pines framed by the veranda.',
        sound: 'stone',
      },
      {
        u: 0.34,
        v: 0.5,
        reach: 0.035,
        say: 'Fine cedar latticework opening onto the bright inner gallery.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'altar',
    [
      {
        u: 0.08,
        v: 0.52,
        reach: 0.04,
        say: 'Misty ink mountains painted across the paper screens.',
        sound: 'cloth',
      },
      {
        u: 0.86,
        v: 0.56,
        reach: 0.04,
        say: 'A narrow service passage along the street wall, shut with paper screens.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'sixmat',
    [
      {
        u: 0.1775,
        v: 0.5,
        reach: 0.035,
        say: 'Aged paper screens glowing softly in the winter light.',
        sound: 'cloth',
      },
      {
        u: 0.2864,
        v: 0.47,
        reach: 0.035,
        say: 'Faint painted mountain peaks fading on the alcove scroll.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'bcourt',
    [
      {
        u: 0.38,
        v: 0.74,
        reach: 0.04,
        say: 'Flat river stones laid cleanly through the moss.',
        sound: 'stone',
      },
      {
        u: 0.35,
        v: 0.23,
        reach: 0.045,
        say: 'A rolled bamboo sun blind tied beneath the deep eaves.',
        sound: 'wood',
      },
      {
        u: 0.27,
        v: 0.76,
        reach: 0.045,
        say: 'Broad sunlit veranda planks framing the moss courtyard.',
        sound: 'wood',
      },
      {
        u: 0.36,
        v: 0.52,
        reach: 0.03,
        say: 'A quiet stone lantern nestled beside the stepping path.',
        sound: 'stone',
      },
      {
        u: 0.87,
        v: 0.5,
        reach: 0.035,
        say: 'A serene tatami parlor opening off the opposite corridor.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'tea',
    [
      {
        u: 0.565,
        v: 0.14,
        reach: 0.04,
        say: 'Thin woven cedar strips overhead, darkened by smoke.',
        sound: 'wood',
      },
      {
        u: 0.53,
        v: 0.52,
        reach: 0.04,
        say: 'Soft winter light glowing through tightly latticed shoji paper.',
        sound: 'cloth',
      },
      {
        u: 0.4,
        v: 0.18,
        reach: 0.05,
        say: 'Finely woven cedar slats angling warmly above the mats.',
        sound: 'wood',
      },
      {
        u: 0.74,
        v: 0.56,
        reach: 0.035,
        say: 'A dark wooden cupboard guarding spare tea caddies and bowls.',
        sound: 'wood',
      },
      {
        u: 0.16,
        v: 0.62,
        reach: 0.035,
        say: 'Damp garden stepping stones winding past low moss.',
        sound: 'stone',
      },
    ],
  ],
  [
    'bveranda',
    [
      {
        u: 0.4495,
        v: 0.54,
        reach: 0.04,
        say: 'A weathered stone lantern watching over the moss.',
        sound: 'stone',
      },
      {
        u: 0.44,
        v: 0.74,
        reach: 0.04,
        say: 'Broad mossy stones crossing softly toward the bamboo fence.',
        sound: 'stone',
      },
      {
        u: 0.56,
        v: 0.49,
        reach: 0.04,
        say: 'Split golden bamboo bound taut along the rear garden wall.',
        sound: 'wood',
      },
      {
        u: 0.64,
        v: 0.68,
        reach: 0.04,
        say: 'Velvet green moss hugging dark river boulders beneath the maple.',
        sound: 'stone',
      },
      {
        u: 0.33,
        v: 0.78,
        reach: 0.045,
        say: 'Cool cedar veranda boards bordering the quiet moss garden.',
        sound: 'wood',
      },
    ],
  ],
  [
    'flowerwin',
    [
      {
        u: 0.8,
        v: 0.78,
        reach: 0.04,
        say: 'Long polished floorboards running around the garden.',
        sound: 'wood',
      },
      {
        u: 0.38,
        v: 0.49,
        reach: 0.035,
        say: 'Stepped wooden display shelves tucked beside the tatami wall.',
        sound: 'wood',
      },
      {
        u: 0.13,
        v: 0.66,
        reach: 0.035,
        say: 'Mossy garden stones gleaming quietly past the open veranda.',
        sound: 'stone',
      },
      {
        u: 0.6,
        v: 0.52,
        reach: 0.04,
        say: 'Bright upper window screens catching the pale sky.',
        sound: 'cloth',
      },
      {
        u: 0.42,
        v: 0.8,
        reach: 0.045,
        say: 'Freshly woven tatami borders stretched taut across the room.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'hanging',
    [
      {
        u: 0.81,
        v: 0.48,
        reach: 0.035,
        say: 'A round window framing the green garden beyond.',
        sound: 'wood',
      },
      {
        u: 0.75,
        v: 0.72,
        reach: 0.035,
        say: 'A low wooden table facing the peaceful garden view.',
        sound: 'wood',
      },
      {
        u: 0.94,
        v: 0.58,
        reach: 0.05,
        say: 'The narrow veranda ends quietly at the west garden wall.',
        sound: 'wood',
      },
    ],
  ],
  [
    'darkpass',
    [
      {
        u: 0.72,
        v: 0.66,
        reach: 0.04,
        say: 'A plain wooden chest pushed tight against the plaster.',
        sound: 'wood',
      },
      {
        u: 0.11,
        v: 0.59,
        reach: 0.035,
        say: 'An iron-bound wooden tansu tucked quietly beneath the stairs.',
        sound: 'metal',
      },
      {
        u: 0.23,
        v: 0.6,
        reach: 0.03,
        say: 'A low wooden desk glimpsed inside the shadowed side room.',
        sound: 'wood',
      },
      {
        u: 0.54,
        v: 0.52,
        reach: 0.03,
        say: 'A small stone lantern standing beyond the covered corridor.',
        sound: 'stone',
      },
      {
        u: 0.78,
        v: 0.52,
        reach: 0.035,
        say: 'Heavy dark cedar doors shutting off the back service room.',
        sound: 'wood',
      },
    ],
  ],
  [
    'street',
    [
      {
        u: 0.43,
        v: 0.72,
        reach: 0.06,
        say: 'A low wooden bench worn smooth beneath the lattice eaves.',
        sound: 'wood',
      },
      {
        u: 0.27,
        v: 0.64,
        reach: 0.07,
        say: 'Tight vertical wooden slats shielding the quiet interior.',
        sound: 'wood',
      },
      {
        u: 0.42,
        v: 0.36,
        reach: 0.07,
        say: 'Thick plastered mushiko-mado vents lined across the upper wall.',
        sound: 'stone',
      },
      {
        u: 0.5,
        v: 0.2,
        reach: 0.08,
        say: 'Overlapping grey clay roof tiles catching the pale winter sky.',
        sound: 'ceramic',
      },
      {
        u: 0.93,
        v: 0.78,
        reach: 0.05,
        say: 'A cedar fire bucket waiting quietly beneath the far eaves.',
        sound: 'wood',
      },
    ],
  ],
  [
    'upperhall',
    [
      {
        u: 0.09,
        v: 0.46,
        reach: 0.035,
        say: 'Warm winter light glowing softly through upper paper screens.',
        sound: 'cloth',
      },
      {
        u: 0.34,
        v: 0.72,
        reach: 0.035,
        say: 'Thick diagonal timber braces supporting the steep stairwell.',
        sound: 'wood',
      },
    ],
  ],
  [
    'detached',
    [
      {
        u: 0.88,
        v: 0.52,
        reach: 0.035,
        say: 'A glimpse of the bamboo grove beyond the open garden screens.',
        sound: 'wood',
      },
      {
        u: 0.291,
        v: 0.45,
        reach: 0.035,
        say: 'Delicate vertical wooden slats softening the afternoon glare.',
        sound: 'wood',
      },
    ],
  ],
  [
    'loft',
    [
      {
        u: 0.19,
        v: 0.72,
        reach: 0.035,
        say: 'Dark cedar balusters guarding the narrow storehouse stairs.',
        sound: 'wood',
      },
      {
        u: 0.22,
        v: 0.16,
        reach: 0.045,
        say: 'Slanting winter rays pouring down through the roof skylight.',
        sound: 'wood',
      },
      {
        u: 0.58,
        v: 0.5,
        reach: 0.045,
        say: 'Warm lattice windows casting crisp geometric bands of light.',
        sound: 'cloth',
      },
      {
        u: 0.84,
        v: 0.62,
        reach: 0.04,
        say: 'Stacked merchant crates resting silently in the eaves shadow.',
        sound: 'wood',
      },
    ],
  ],
  [
    'garden',
    [
      {
        u: 0.388,
        v: 0.88,
        reach: 0.035,
        say: 'A pair of straw sandals waiting on the stone step.',
        sound: 'cloth',
      },
      {
        u: 0.91,
        v: 0.52,
        reach: 0.035,
        say: 'Charred cedar planks towering beside the quiet lane.',
        sound: 'wood',
      },
    ],
  ],
  [
    'gate',
    [
      {
        u: 0.41,
        v: 0.68,
        reach: 0.04,
        say: 'Moss creeping across the old stone and mortar boundary wall.',
        sound: 'stone',
      },
      {
        u: 0.12,
        v: 0.56,
        reach: 0.045,
        say: 'Rounded fieldstones stacked high into a mossy retaining wall.',
        sound: 'stone',
      },
      {
        u: 0.46,
        v: 0.68,
        reach: 0.05,
        say: 'Weathered red brick courses patching the old lime plaster.',
        sound: 'stone',
      },
      {
        u: 0.46,
        v: 0.36,
        reach: 0.04,
        say: 'Dark curved clay tiles shedding winter rain along the ridge.',
        sound: 'ceramic',
      },
      {
        u: 0.82,
        v: 0.66,
        reach: 0.03,
        say: 'A low stone lantern tucked quietly beneath the red maple.',
        sound: 'stone',
      },
    ],
  ],
  [
    'alley',
    [
      {
        u: 0.34,
        v: 0.72,
        reach: 0.04,
        say: 'Hooped wooden water barrels tucked along the plaster wall.',
        sound: 'wood',
      },
      {
        u: 0.52,
        v: 0.58,
        reach: 0.05,
        say: 'Warm ochre earth plaster flaking softly along the lane.',
        sound: 'stone',
      },
      {
        u: 0.34,
        v: 0.62,
        reach: 0.03,
        say: 'A stout wooden wash tub drying quietly beside the back wall.',
        sound: 'wood',
      },
      {
        u: 0.25,
        v: 0.8,
        reach: 0.045,
        say: 'Worn granite flagstones curving cleanly down the narrow alley.',
        sound: 'stone',
      },
      {
        u: 0.58,
        v: 0.24,
        reach: 0.045,
        say: 'Tall green bamboo stalks rustling softly above the wall.',
        sound: 'wood',
      },
    ],
  ],
  [
    'entry',
    [
      {
        u: 0.805,
        v: 0.52,
        reach: 0.035,
        say: 'Heavy weathered gates closing off the main street.',
        sound: 'wood',
      },
      {
        u: 0.25,
        v: 0.44,
        reach: 0.04,
        say: 'A split linen noren curtain drifting gently in the doorway.',
        sound: 'cloth',
      },
      {
        u: 0.42,
        v: 0.45,
        reach: 0.03,
        say: 'Small glazed jars lined quietly behind the lattice window.',
        sound: 'ceramic',
      },
      {
        u: 0.54,
        v: 0.58,
        reach: 0.045,
        say: 'Vertical cedar wall boards weathered silver by the rain.',
        sound: 'wood',
      },
      {
        u: 0.92,
        v: 0.58,
        reach: 0.045,
        say: 'A dark charred-cedar fence enclosing the entry court.',
        sound: 'wood',
      },
    ],
  ],
  [
    'slant',
    [
      {
        u: 0.2,
        v: 0.49,
        reach: 0.04,
        say: 'A small lattice window looking down onto the tiles.',
        sound: 'wood',
      },
      {
        u: 0.8,
        v: 0.48,
        reach: 0.04,
        say: 'A quiet hemp robe hanging beside the upper tansu chest.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'boxdrawers-shut',
    [
      {
        u: 0.25,
        v: 0.24,
        reach: 0.08,
        say: 'A hammered iron ring pull set into the top cedar drawer.',
        sound: 'metal',
      },
      {
        u: 0.26,
        v: 0.72,
        reach: 0.08,
        say: 'The carved iron leaf pull guarding the lower stair drawer.',
        sound: 'metal',
      },
      {
        u: 0.7,
        v: 0.5,
        reach: 0.08,
        say: 'Heavy stepped cedar treads rising steadily beside the drawers.',
        sound: 'wood',
      },
      {
        u: 0.52,
        v: 0.62,
        reach: 0.07,
        say: 'Forged iron corner brackets reinforcing every wooden joint.',
        sound: 'metal',
      },
    ],
  ],
  [
    'storelock',
    [
      {
        u: 0.22,
        v: 0.45,
        reach: 0.08,
        say: 'Thick lime plaster framing the iron-plated door jamb.',
        sound: 'stone',
      },
      {
        u: 0.35,
        v: 0.5,
        reach: 0.08,
        say: 'A heavy forged iron bar bolted tightly across the double doors.',
        sound: 'metal',
      },
      {
        u: 0.75,
        v: 0.55,
        reach: 0.08,
        say: 'Dense fireproof plaster walls protecting the dark storehouse.',
        sound: 'stone',
      },
    ],
  ],
  [
    'storelock-open',
    [
      {
        u: 0.35,
        v: 0.22,
        reach: 0.08,
        say: 'Heavy wrought-iron studs across the painted steel door.',
        sound: 'metal',
      },
      {
        u: 0.48,
        v: 0.8,
        reach: 0.07,
        say: 'The rusted iron padlock hanging open from its heavy staple.',
        sound: 'metal',
      },
      {
        u: 0.61,
        v: 0.62,
        reach: 0.07,
        say: 'The gourd iron key resting cleanly inside the deep keyhole.',
        sound: 'metal',
      },
    ],
  ],
  [
    'kamidana',
    [
      {
        u: 0.3,
        v: 0.65,
        reach: 0.07,
        say: 'Fresh green sakaki leaves standing beside the miniature shrine.',
        sound: 'cloth',
      },
      {
        u: 0.5,
        v: 0.28,
        reach: 0.1,
        say: 'Tiny cypress shingles curving steeply over the shrine roof.',
        sound: 'wood',
      },
      {
        u: 0.24,
        v: 0.69,
        reach: 0.07,
        say: 'A cool white porcelain vase holding evergreen sprigs.',
        sound: 'ceramic',
      },
      {
        u: 0.76,
        v: 0.69,
        reach: 0.07,
        say: 'A matching porcelain sakaki vase poised on the cedar shelf.',
        sound: 'ceramic',
      },
      {
        u: 0.5,
        v: 0.78,
        reach: 0.05,
        say: 'A small white ceramic offering saucer set cleanly before the steps.',
        sound: 'ceramic',
      },
    ],
  ],
  [
    'kamidana-open',
    [
      {
        u: 0.24,
        v: 0.67,
        reach: 0.07,
        say: 'White porcelain vases flanking the open cedar sanctuary.',
        sound: 'ceramic',
      },
      {
        u: 0.5,
        v: 0.57,
        reach: 0.07,
        when: 'took-shrine-seal',
        say: 'The cedar sanctuary stands empty now that the seal half is in your keeping.',
        sound: 'wood',
      },
      {
        u: 0.5,
        v: 0.28,
        reach: 0.1,
        say: 'Tiny cypress shingles curving steeply over the shrine roof.',
        sound: 'wood',
      },
      {
        u: 0.76,
        v: 0.67,
        reach: 0.07,
        say: 'A matching porcelain sakaki vase poised on the cedar shelf.',
        sound: 'ceramic',
      },
      {
        u: 0.5,
        v: 0.78,
        reach: 0.05,
        say: 'A small white ceramic offering saucer set cleanly before the steps.',
        sound: 'ceramic',
      },
    ],
  ],
  [
    'waterbasin',
    [
      {
        u: 0.72,
        v: 0.34,
        reach: 0.07,
        say: 'A bamboo ladle resting dry across the rough stone rim.',
        sound: 'wood',
      },
      {
        u: 0.5,
        v: 0.62,
        reach: 0.09,
        say: 'Hand-carved mossy stone holding a quiet hollow at its center.',
        sound: 'stone',
      },
      {
        u: 0.22,
        v: 0.78,
        reach: 0.08,
        say: 'Small garden pebbles and moss scattered damp around the base.',
        sound: 'stone',
      },
      {
        u: 0.62,
        v: 0.18,
        reach: 0.07,
        say: 'A trimmed bamboo water spout resting quietly above the hollow.',
        sound: 'wood',
      },
    ],
  ],
  [
    'waterbasin-full',
    [
      {
        u: 0.35,
        v: 0.39,
        reach: 0.07,
        say: 'A carved bamboo ladle bridged over the brimming water basin.',
        sound: 'wood',
      },
      {
        u: 0.5,
        v: 0.64,
        reach: 0.09,
        say: 'Hand-carved mossy stone brimming cold beneath the stream.',
        sound: 'stone',
      },
      {
        u: 0.22,
        v: 0.78,
        reach: 0.08,
        say: 'Damp mossy flagstones encircling the garden basin.',
        sound: 'stone',
      },
      {
        u: 0.56,
        v: 0.24,
        reach: 0.07,
        say: 'Clear spring water tumbling down from the hollow bamboo spout.',
        sound: 'water',
      },
    ],
  ],
  [
    'toolswall',
    [
      {
        u: 0.18,
        v: 0.5,
        reach: 0.08,
        say: 'A woven straw rain cape hanging against lime-washed plaster.',
        sound: 'cloth',
      },
      {
        u: 0.72,
        v: 0.5,
        reach: 0.08,
        say: 'Coiled hemp rope looped neatly upon its cedar peg.',
        sound: 'cloth',
      },
      {
        u: 0.29,
        v: 0.38,
        reach: 0.07,
        say: 'A wide conical sedge hat woven tight against winter rain.',
        sound: 'cloth',
      },
      {
        u: 0.36,
        v: 0.52,
        reach: 0.06,
        say: 'A wooden-handled garden hoe with a dull iron blade.',
        sound: 'metal',
      },
      {
        u: 0.45,
        v: 0.55,
        reach: 0.065,
        say: 'A splayed bamboo rake polished smooth from sweeping leaves.',
        sound: 'wood',
      },
      {
        u: 0.64,
        v: 0.58,
        reach: 0.065,
        say: 'A thick straw broom bound tightly to a smooth bamboo pole.',
        sound: 'cloth',
      },
      {
        u: 0.82,
        v: 0.46,
        reach: 0.07,
        say: 'A spare woven sun hat hanging ready beside the coiled rope.',
        sound: 'cloth',
      },
      {
        u: 0.75,
        v: 0.9,
        reach: 0.06,
        say: 'Flat gray stepping stones buried along the packed dirt wall.',
        sound: 'stone',
      },
    ],
  ],
  [
    'kitchenjars',
    [
      {
        u: 0.24,
        v: 0.62,
        reach: 0.08,
        say: 'Cool glazed stoneware jars lined cleanly along the cedar shelf.',
        sound: 'ceramic',
      },
      {
        u: 0.635,
        v: 0.63,
        reach: 0.075,
        when: 'took-storehouse-key',
        say: 'The red cord lies untied beside the opened jar; its gourd iron key is already yours.',
        sound: 'ceramic',
      },
      {
        u: 0.77,
        v: 0.63,
        reach: 0.07,
        say: 'A fifth dark-glazed storage jar keeping tea leaves cool and dry.',
        sound: 'ceramic',
      },
      {
        u: 0.34,
        v: 0.28,
        reach: 0.08,
        say: 'Hand-thrown stoneware bowls stacked high on the top shelf.',
        sound: 'ceramic',
      },
      {
        u: 0.6,
        v: 0.25,
        reach: 0.07,
        say: 'A woven bamboo colander hung dry against the plaster wall.',
        sound: 'wood',
      },
      {
        u: 0.72,
        v: 0.28,
        reach: 0.055,
        say: 'A pale wooden rice paddle suspended from a whittled peg.',
        sound: 'wood',
      },
      {
        u: 0.9,
        v: 0.56,
        reach: 0.07,
        say: 'A round wicker winnowing basket dangling on a twisted cord.',
        sound: 'cloth',
      },
      {
        u: 0.62,
        v: 0.92,
        reach: 0.07,
        say: 'Small earthenware mortar pots waiting on the lowest shelf.',
        sound: 'ceramic',
      },
    ],
  ],
  [
    'scrollclose',
    [
      {
        u: 0.5,
        v: 0.74,
        reach: 0.07,
        say: 'Cut flowers resting in a blue-and-white vase beneath the scroll.',
        sound: 'ceramic',
      },
      {
        u: 0.5,
        v: 0.48,
        reach: 0.09,
        say: 'A gnarled pine painted in soft ink washes across silk paper.',
        sound: 'cloth',
      },
      {
        u: 0.2,
        v: 0.85,
        reach: 0.065,
        say: 'A low wooden floor lantern standing unlit on the alcove boards.',
        sound: 'wood',
      },
      {
        u: 0.03,
        v: 0.5,
        reach: 0.04,
        say: 'Thin wooden shoji bars catching the cool garden light.',
        sound: 'wood',
      },
      {
        u: 0.89,
        v: 0.5,
        reach: 0.05,
        say: 'A smooth cedar alcove post darkened warmly over the years.',
        sound: 'wood',
      },
    ],
  ],
  [
    'wellclose',
    [
      {
        u: 0.85,
        v: 0.62,
        reach: 0.08,
        say: 'A hooped cedar bucket waiting beside the square well curb.',
        sound: 'wood',
      },
      {
        u: 0.38,
        v: 0.55,
        reach: 0.07,
        say: 'Cool mossy river stones fitted tight around the circular shaft.',
        sound: 'stone',
      },
      {
        u: 0.5,
        v: 0.58,
        reach: 0.08,
        say: 'Black mirror-still spring water shivering far below the lip.',
        sound: 'water',
      },
      {
        u: 0.51,
        v: 0.26,
        reach: 0.07,
        say: 'A stout wooden pulley bound firmly around the upper beam.',
        sound: 'wood',
      },
      {
        u: 0.19,
        v: 0.36,
        reach: 0.07,
        say: 'A spare coil of rough hemp rope resting on the wooden ledge.',
        sound: 'cloth',
      },
      {
        u: 0.28,
        v: 0.14,
        reach: 0.08,
        say: 'A heavy crossbeam spanning directly over the deep stone well.',
        sound: 'wood',
      },
    ],
  ],
  [
    'wellclose-drawn',
    [
      {
        u: 0.72,
        v: 0.28,
        reach: 0.08,
        say: 'Damp hemp rope coiled neatly beside the wooden pulley.',
        sound: 'cloth',
      },
      {
        u: 0.38,
        v: 0.55,
        reach: 0.07,
        say: 'Cool mossy river stones fitted tight around the circular shaft.',
        sound: 'stone',
      },
      {
        u: 0.5,
        v: 0.58,
        reach: 0.08,
        say: 'Ripples fade gently across the dark spring water below.',
        sound: 'water',
      },
      {
        u: 0.73,
        v: 0.51,
        reach: 0.07,
        when: 'took-spring-water',
        say: 'Cold clear spring water still shimmers inside the cedar bucket.',
        sound: 'water',
      },
      {
        u: 0.19,
        v: 0.36,
        reach: 0.07,
        say: 'A spare coil of rough hemp rope resting on the wooden ledge.',
        sound: 'cloth',
      },
      {
        u: 0.28,
        v: 0.14,
        reach: 0.08,
        say: 'A heavy crossbeam spanning directly over the deep stone well.',
        sound: 'wood',
      },
    ],
  ],
  [
    'hearthclose',
    [
      {
        u: 0.5,
        v: 0.18,
        reach: 0.07,
        say: 'A carved wooden carp sliding smoothly along the kettle hook.',
        sound: 'wood',
      },
      {
        u: 0.68,
        v: 0.53,
        reach: 0.06,
        say: 'Slender iron ash chopsticks planted upright in the cool bed.',
        sound: 'metal',
      },
      {
        u: 0.5,
        v: 0.66,
        reach: 0.07,
        say: 'Charred hardwood billets stacked softly atop white wood ash.',
        sound: 'stone',
      },
      {
        u: 0.3,
        v: 0.68,
        reach: 0.07,
        say: 'A heavy cedar frame darkened along the inner rim by embers.',
        sound: 'wood',
      },
      {
        u: 0.84,
        v: 0.48,
        reach: 0.08,
        say: 'Crisp rush tatami mats framing the sunken hearth squarely.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'hearthclose-tea',
    [
      {
        u: 0.5,
        v: 0.18,
        reach: 0.07,
        say: 'A carved wooden carp sliding smoothly along the kettle hook.',
        sound: 'wood',
      },
      {
        u: 0.68,
        v: 0.53,
        reach: 0.06,
        say: 'Slender iron ash chopsticks planted upright in the cool bed.',
        sound: 'metal',
      },
      {
        u: 0.5,
        v: 0.66,
        reach: 0.07,
        say: 'Charred hardwood billets stacked softly atop white wood ash.',
        sound: 'stone',
      },
      {
        u: 0.3,
        v: 0.68,
        reach: 0.07,
        say: 'A heavy cedar frame darkened along the inner rim by embers.',
        sound: 'wood',
      },
      {
        u: 0.84,
        v: 0.48,
        reach: 0.08,
        say: 'Crisp rush tatami mats framing the sunken hearth squarely.',
        sound: 'cloth',
      },
      {
        u: 0.16,
        v: 0.79,
        reach: 0.05,
        say: 'A polished dark lacquer caddy holding fine green matcha powder.',
        sound: 'wood',
      },
      {
        u: 0.21,
        v: 0.7,
        reach: 0.05,
        say: 'A delicate bamboo whisk carved into dozens of fine curved tines.',
        sound: 'wood',
      },
      {
        u: 0.27,
        v: 0.82,
        reach: 0.06,
        say: 'Warm jade-green matcha resting quietly inside the dark raku bowl.',
        sound: 'ceramic',
      },
    ],
  ],
  [
    'altarclose',
    [
      {
        u: 0.2,
        v: 0.5,
        reach: 0.08,
        say: 'Open black lacquer doors inlaid with delicate gold latticework.',
        sound: 'wood',
      },
      {
        u: 0.5,
        v: 0.61,
        reach: 0.065,
        when: 'incense-lit',
        say: 'Warm cedar smoke curls from the brass burner between steady candle flames.',
        sound: 'metal',
      },
      {
        u: 0.5,
        v: 0.23,
        reach: 0.1,
        say: 'Intricate gilded lotus carving crowning the dark lacquer shrine.',
        sound: 'wood',
      },
      {
        u: 0.4,
        v: 0.35,
        reach: 0.055,
        say: 'Miniature hexagonal brass lanterns dangling beneath the gold eaves.',
        sound: 'metal',
      },
      {
        u: 0.37,
        v: 0.72,
        reach: 0.055,
        say: 'A turned brass candlestick polished smooth by countless evenings.',
        sound: 'metal',
      },
      {
        u: 0.63,
        v: 0.72,
        reach: 0.055,
        say: 'The matching right brass candlestick flanking the recessed dais.',
        sound: 'metal',
      },
      {
        u: 0.8,
        v: 0.55,
        reach: 0.08,
        say: 'Gold-leafed lattice doors folding back cleanly on brass hinges.',
        sound: 'wood',
      },
    ],
  ],
  [
    'altarclose-complete',
    [
      {
        u: 0.5,
        v: 0.8,
        reach: 0.08,
        say: 'The joined cedar crest rests flush in the lacquer dais beneath warm candle flame.',
        sound: 'wood',
      },
      {
        u: 0.5,
        v: 0.61,
        reach: 0.065,
        say: 'Fragrant cedar smoke rising calmly from the brass incense burner.',
        sound: 'metal',
      },
      {
        u: 0.5,
        v: 0.23,
        reach: 0.1,
        say: 'Intricate gilded lotus carving crowning the dark lacquer shrine.',
        sound: 'wood',
      },
      {
        u: 0.2,
        v: 0.55,
        reach: 0.08,
        say: 'Open black lacquer doors inlaid with delicate gold latticework.',
        sound: 'wood',
      },
      {
        u: 0.8,
        v: 0.55,
        reach: 0.08,
        say: 'Gold-leafed lattice doors folding back cleanly on brass hinges.',
        sound: 'wood',
      },
      {
        u: 0.37,
        v: 0.72,
        reach: 0.055,
        say: 'A turned brass candlestick glowing warmly beside the joined crest.',
        sound: 'metal',
      },
      {
        u: 0.63,
        v: 0.72,
        reach: 0.055,
        say: 'Candlelight dancing faintly across the right brass candlestick.',
        sound: 'metal',
      },
    ],
  ],
  [
    'brazieralcove',
    [
      {
        u: 0.175,
        v: 0.65,
        reach: 0.06,
        say: 'White winter chrysanthemums arranged in a cobalt-blue porcelain vase.',
        sound: 'stone',
      },
      {
        u: 0.415,
        v: 0.8,
        reach: 0.065,
        say: 'A low red-lacquer offering table bearing a plain white ceramic saucer.',
        sound: 'wood',
      },
      {
        u: 0.448,
        v: 0.64,
        reach: 0.04,
        say: 'A slender bronze candlestick holding a tall unlit white wax taper.',
        sound: 'metal',
      },
      {
        u: 0.495,
        v: 0.67,
        reach: 0.04,
        say: 'Carved wooden ancestral tablets brushed with faint gilded characters.',
        sound: 'wood',
      },
      {
        u: 0.81,
        v: 0.46,
        reach: 0.09,
        say: 'A curved flower-shaped window opening onto green garden leaves and tiles.',
        sound: 'wood',
      },
      {
        u: 0.2,
        v: 0.3,
        reach: 0.08,
        say: 'Warm mottled squares of aged gold leaf glowing softly in dusk light.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'brazierchest',
    [
      {
        u: 0.5,
        v: 0.33,
        reach: 0.09,
        say: 'Twin small cedar drawers clasped tightly beneath iron corner straps.',
        sound: 'wood',
      },
      {
        u: 0.5,
        v: 0.79,
        reach: 0.09,
        say: 'The broad lower drawer smells faintly of dry camphor and aged cedar.',
        sound: 'wood',
      },
      {
        u: 0.16,
        v: 0.48,
        reach: 0.055,
        say: 'A gnarled natural-bark alcove pillar anchoring the tokonoma wall.',
        sound: 'wood',
      },
      {
        u: 0.03,
        v: 0.22,
        reach: 0.04,
        say: 'The edge of a misty ink-wash mountain scroll in the alcove.',
        sound: 'cloth',
      },
      {
        u: 0.89,
        v: 0.34,
        reach: 0.05,
        say: 'A recessed iron finger pull set into the crisp white sliding screen.',
        sound: 'cloth',
      },
    ],
  ],
  [
    'bkitchentansu',
    [
      {
        u: 0.64,
        v: 0.34,
        reach: 0.08,
        say: 'Dark vertically slatted cedar doors guarding the kitchen dishes.',
        sound: 'wood',
      },
      {
        u: 0.35,
        v: 0.72,
        reach: 0.09,
        say: 'Rows of thick cedar drawers braced with hammered black iron plates.',
        sound: 'metal',
      },
      {
        u: 0.65,
        v: 0.72,
        reach: 0.09,
        say: 'Curved iron bail pulls darkened by years of kitchen hearth smoke.',
        sound: 'metal',
      },
      {
        u: 0.86,
        v: 0.78,
        reach: 0.07,
        say: 'A cool brown-glazed pickle crock resting on the packed earth floor.',
        sound: 'stone',
      },
      {
        u: 0.05,
        v: 0.16,
        reach: 0.045,
        say: 'A forged iron pot hook dangling silently from the kitchen beam.',
        sound: 'metal',
      },
      {
        u: 0.15,
        v: 0.45,
        reach: 0.06,
        say: 'Aged warm lime plaster framed squarely between darkened posts.',
        sound: 'stone',
      },
    ],
  ],
  [
    'lofttrunk',
    [
      {
        u: 0.31,
        v: 0.66,
        reach: 0.06,
        say: 'A heavy forged iron carrying handle bolted to the side plank.',
        sound: 'metal',
      },
      {
        u: 0.6,
        v: 0.56,
        reach: 0.055,
        say: 'A stout hammered iron lock plate worn smooth around the keyhole.',
        sound: 'metal',
      },
      {
        u: 0.12,
        v: 0.5,
        reach: 0.07,
        say: 'Smaller cedar storage boxes stacked dry along the loft wall.',
        sound: 'wood',
      },
      {
        u: 0.26,
        v: 0.1,
        reach: 0.07,
        say: 'Warm diagonal sunlight streaming downward from the roof skylight.',
        sound: 'wood',
      },
      {
        u: 0.88,
        v: 0.54,
        reach: 0.075,
        say: 'A twine-bound straw bale tucked quietly beside the wooden crates.',
        sound: 'cloth',
      },
      {
        u: 0.28,
        v: 0.86,
        reach: 0.07,
        say: 'Broad sunlit loft planks scarred softly by dragged merchant trunks.',
        sound: 'wood',
      },
    ],
  ],
]);

export const WORLD: WorldDef = {
  start: places[0]?.id ?? '',
  items: {
    'gate-key': 'Brass Gate Key',
    'storehouse-key': 'Gourd Iron Key',
    incense: 'Cedar Incense',
    'spring-water': 'Spring Water',
    'seal-half': 'Left Seal Half',
    'seal-half-right': 'Right Seal Half',
    'family-seal': 'Joined Family Seal',
  },
  facts: { found: 0 },
  places,
};
