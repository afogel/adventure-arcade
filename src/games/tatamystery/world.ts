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
import type { Hotspot, Place, WorldDef } from '../engine/world';
import { DEPTHS, OPENED, PICTURES, STOPS as ROOMS_DATA } from './assets.js';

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
  /** It opens and stays open, instead of opening and shutting. */
  once?: boolean;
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
const ROOMS: Readonly<Record<string, string>> = {
  street: 'The street front',
  entrance: 'The entrance hall',
  passage: 'The earth-floor passage',
  front: 'The front room',
  brazier: 'The brazier room',
  boxstairs: 'The box-stair room',
  upstairs: 'The foot of the stairs',
  landing: 'The upstairs landing',
  upperhall: 'The upper hall',
  downstairs: 'The head of the stairs',
  backroom: 'The back room',
  alcove: 'The alcove',
  courtyard: 'The courtyard',
  veranda: 'The veranda corner',
  pine: 'The courtyard pine',
  steps: 'The storehouse steps',
  storehouse: 'The storehouse',
  driftwood: 'The driftwood corner',
  ladder: 'The storehouse ladder',
  garden: 'The back garden',
  wellcourt: 'The well court',
  kitchen: 'The kitchen passage',
  middle: 'The middle room',
  stove: 'The cooking stoves',
  bath: 'The bath closet',
  detached: 'The garden room',
  tearoom: 'The hearth room',
  loft: 'The storehouse loft',
  sidepath: 'The side path',
  gate: 'The back gate',
  mirror: 'The mirror corner',
  covered: 'The covered passage',
  alley: 'The side alley',
  entry: 'The entry court',
  bkitchen: 'The kitchen',
  chests: 'The kitchen chests',
  longkitchen: 'The long kitchen',
  claystove: 'The clay stove',
  cabinet: 'The shop room',
  kitchenview: 'The kitchen from the house',
  stairs: 'The stair chest',
  ladderb: 'The loft stairs',
  slant: 'The upstairs room',
  eightmat: 'The eight-mat room',
  tpassage: 'The room with the alcove',
  blattice: 'The lattice panel',
  hooks: 'The corner with the hooks',
  great: 'The great room',
  greatback: 'The great room, looking back',
  shelves: 'The staggered shelves',
  greatalcove: 'The great alcove',
  altar: 'The altar room',
  sixmat: 'The six-mat room',
  oldpost: 'The alcove with the old post',
  bcourt: 'The inner courtyard',
  basin: 'The water basin',
  tea: 'The tea room',
  teawindow: 'The tea room hearth',
  bveranda: 'The moss garden',
  flowerwin: 'The flower window',
  hanging: 'The hanging lantern',
  roundroom: 'The round window room',
  darkpass: 'The dim passage',
};

/** What is said when each small thing is noticed. */
const NOTICED: Readonly<Record<string, string>> = {
  sign: 'A blank wooden signboard by the door.',
  bucket: 'A water bucket, still full.',
  jar: 'A dark jar with its lid tied down.',
  kettle: 'An iron kettle, still on the brazier.',
  flowers: 'White flowers in a blue vase.',
  wreath: 'The street, seen through the lattice.',
  crest: 'Brass corners on the stair drawers.',
  paperlamp: 'A paper lamp at the top of the stairs.',
  walllamp: 'A wall lamp of wood and paper.',
  models: 'A row of tiny model townhouses.',
  scroll: 'A scroll with nothing painted on it.',
  table: 'A round table of red lacquer.',
  vase: 'Red berries in a slim white vase.',
  door: 'A low door under its own little roof.',
  sandals: 'Wooden sandals with red straps.',
  fern: 'A fern in a clay pot.',
  leaves: 'The last red leaves of the year.',
  rope: 'Coils of straw rope on a shelf.',
  lantern: 'A small iron lantern on the floor.',
  branches: 'Bare branches laid across the mats.',
  gardenhouse: 'A garden house among the pines.',
  well: 'An old stone well.',
  range: 'The black cooking range and its pots.',
  pots: 'Iron pots, lids on, over a cold fire.',
  tub: 'A cedar bathtub, bound with hoops.',
  bamboo: 'Young bamboo by the veranda.',
  hearth: 'A kettle on a sunken hearth.',
  twigs: 'Bare twigs in a dark jar.',
  wall: 'An earthen wall, worn by rain.',
  moss: 'Moss on the roof of the gate.',
  glass: 'A round mirror on a red stand.',
  cushions: 'Black cushions set out on a bench.',
  beam: 'A beam still shaped like its tree.',
  ladle: 'A bamboo ladle on a stone basin.',
  stonelamp: 'A small stone lantern by the path.',
  zori: 'Straw sandals left by the step.',
  pull: 'A rope hung from the rafters.',
  ironkettle: 'A black kettle on the earth floor.',
  carving: 'A carved and gilded beam.',
  ring: 'A straw ring in the window.',
  baskets: 'Baskets stacked by the cupboard.',
  drawers: 'Drawers built into the stairs.',
  dark: 'The dark at the top of the stairs.',
  brace: 'A slanted brace across the wall.',
  transom: 'A transom of fine lattice.',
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
  maple: 'Red leaves fallen on the moss.',
  flower: 'A window shaped like a flower.',
  ironlamp: 'An iron lantern on a chain.',
  moon: 'A window as round as the moon.',
  glow: 'One small lamp, far down the passage.',
};

/** How many small things there are to notice. */
export const TOTAL = ROOMS_DATA.reduce((sum, room) => sum + room.finds.length, 0);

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
function airOf(alive: readonly Alive[]): { air: Record<string, number>; mood: string } {
  const has = (kind: string): boolean => alive.some((one) => one.kind === kind);
  const water = has('ripple');
  if (has('leaves')) {
    return {
      air: { wind: 0.5, leaves: 0.6, birds: 0.3, ...(water ? { water: 0.5, drips: 0.4 } : {}) },
      mood: 'garden',
    };
  }
  return {
    air: {
      room: 0.45,
      wind: 0.12,
      ...(water ? { water: 0.35, drips: 0.5 } : {}),
    },
    mood: 'house',
  };
}

const places: Place[] = ROOMS_DATA.map((room) => {
  const ways: Hotspot[] = room.ways.map((way, index) => {
    const isBack = 'back' in way;
    const door = doorOf(way);
    return {
      id: `way-${String(index)}`,
      kind: isBack ? 'back' : 'go',
      u: way.u,
      v: way.v,
      ...(door === undefined ? {} : { when: door }),
      // a ring is a whole turn wide, so a doorway is a small share of it
      ...('ring' in room ? { reach: 0.035 } : {}),
      // going back is a plain change of view and a shorter walk; going on walks in through the way
      act: [
        isBack
          ? { go: way.to, how: 'step' }
          : { go: way.to, ...('facing' in way ? { facing: way.facing } : {}) },
      ],
    };
  });
  const finds: Hotspot[] = room.finds.map((find) => ({
    id: `find-${find.id}`,
    kind: 'look',
    u: find.u,
    v: find.v,
    ...('reach' in find ? { reach: find.reach } : {}),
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
  }));
  // one place to touch for each thing that opens, however many parts it is drawn in
  const things = new Map<string, PartData[]>();
  for (const part of partsOf(room)) {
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
    const placed = parts.find((part) => part.u !== undefined);
    const sliding = parts.filter((part) => part.slide !== undefined);
    const resting = parts.filter((part) => part.slide === undefined);
    const shut = {
      ...middle(sliding.length > 0 ? sliding : parts),
      ...(placed?.u === undefined ? {} : { u: placed.u }),
      ...(placed?.v === undefined ? {} : { v: placed.v }),
      ...(placed?.reach === undefined ? {} : { reach: placed.reach }),
    };
    const once = parts.some((part) => part.once === true);
    const says = parts.find((part) => part.says !== undefined)?.says;
    const note = parts.find((part) => part.note !== undefined)?.note;
    const opening: Hotspot = {
      id: `part-${fact}`,
      kind: 'use',
      ...shut,
      when: `!${fact}`,
      act: [
        { set: fact },
        { sound: 'slide' },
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
    // open, a door is shut again by its edge, where it has slid to: the doorway itself is for
    // walking through
    const first = resting[0];
    const edge = first && sliding.length > 0 ? middle([first]) : shut;
    return [
      opening,
      {
        id: `part-${fact}-shut`,
        kind: 'use',
        ...edge,
        hidden: true,
        when: fact,
        act: [{ set: fact, to: false }, { sound: 'slide' }],
      },
    ];
  });
  const name = ROOMS[room.id];
  return {
    id: room.id,
    ...(name === undefined ? {} : { name }),
    view: room.id,
    // finds first: where one sits on a doorway, the touch notices it before walking through;
    // an open door's way before the door itself, so a touch on the doorway walks through it
    hotspots: [...finds, ...ways, ...opens],
    ...('turns' in room ? { turns: room.turns } : {}),
    ...airOf(ALIVE.get(room.id) ?? []),
  };
});

export const WORLD: WorldDef = {
  start: places[0]?.id ?? '',
  items: {},
  facts: { found: 0 },
  places,
};
