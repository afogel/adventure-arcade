/**
 * A place you can walk through, made from pictures.
 *
 * The place is a set of stops. Each stop is one picture taken from where you would stand, a
 * second small picture that says how far away each part of the first one is, and where the
 * camera was. From those the view rebuilds the room as a real shape and draws it on the GPU:
 *
 *  - standing at a stop you can look around, and near things slide in front of far ones;
 *  - walking to the next stop the camera really travels there, with both stops' pictures
 *    drawn from wherever it has got to, so posts sweep past and the floor runs under you;
 *  - the room is lit by its lamps (a paper lantern warms the wall behind it and falls away
 *    across the tatami), light from a window reaches through the air, and dust drifts in it;
 *  - the picture keeps its pixels and the light over it is smooth, as in shade.ts.
 *
 * Where there is no WebGL2 the same stops are shown flat: you can still look around a picture
 * and it dissolves into the next. `walkView` picks; the game talks to both the same way.
 *
 * The arithmetic is in walk-math.ts and the shaders in walk-shaders.ts.
 */
import { clamp, img, lerp } from './draw';
import type { Point } from './input';
import {
  RING_PANINI,
  direction,
  distanceOf,
  ease,
  fitRing,
  fitView,
  flatWindow,
  lensOf,
  pointOf,
  poseBetween,
  poseMatrix,
  projectView,
  projection,
  radians,
  ringAngle,
  ringLens,
  ringPoint,
  ringSpan,
  ringSpot,
  safeBackup,
  samePose,
  slidPart,
  transform,
  turnBetween,
  turnSwing,
  unprojectView,
  viewMatrix,
  zoomFit,
} from './walk-math';
import type { Box, Fit, Mat4, Pose, Vec3 } from './walk-math';
import {
  BLEND_FRAGMENT,
  FINISH_FRAGMENT,
  FULL_VERTEX,
  MAX_LAMPS,
  MAX_SWAYS,
  ROOM_FRAGMENT,
  ROOM_VERTEX,
} from './walk-shaders';

export type Colour = readonly [number, number, number];

/** A lamp in a stop's picture. The room around it is lit from where the lamp really is. */
export interface WalkLamp {
  /** Where the lamp is in the picture, 0..1 across and down. */
  u: number;
  v: number;
  /** Metres to bring the light towards the camera, off the surface it was found on. Default 0.15. */
  lift?: number;
  colour: Colour;
  /** Metres its light carries. */
  reach: number;
  /** How bright it is. Default 1. */
  power?: number;
  /** 0 = steady, 1 = a candle in a draught. Default 0. */
  flicker?: number;
}

/**
 * A thing in a stop's picture that opens: a sliding door, a drawer, a lid. The stop's own
 * picture shows it shut, and `opened` is the same picture with it open.
 */
export interface WalkPart {
  /**
   * Its name. The exploring games (explore.ts) hold it open while the fact named by what comes
   * before any '#' holds, so 'doors#left' and 'doors#right' open together.
   */
  id: string;
  /** The stop's picture with this thing open, as a data URI. Parts may share one. */
  opened: string;
  /** The part of the picture the thing takes up, shut or open: left, top, right, bottom, 0..1. */
  box: Box;
  /**
   * How far the shut thing slides to be open, as a share of the picture across and down: a door
   * that slides its own width to the right is [its width, 0]. Left out, the thing doesn't slide:
   * the open picture comes up through the shut one (a lid lifted off, a scroll unrolled).
   */
  slide?: readonly [number, number];
}

export interface WalkStop {
  id: string;
  /** The picture, as a data URI. */
  picture: string;
  /** How far each part of the picture is: grey, white nearest (see `distanceOf`). */
  depth: string;
  /** The picture's angle of view across, in degrees. */
  fov: number;
  /** The nearest and farthest things in the picture, in metres. */
  near: number;
  far: number;
  /** Where the camera stood, in metres, and which way it faced, in degrees (yaw turns left). */
  at: Vec3;
  yaw: number;
  pitch?: number;
  /** The light that is everywhere in the room. Default a dim warm grey. */
  ambient?: Colour;
  lamps?: readonly WalkLamp[];
  /** A window or lamp whose light reaches through the air: where it is, and how strongly. */
  sun?: { u: number; v: number; strength?: number };
  /**
   * Patches of the picture that move a little in a breath of air (leaves, flowers): where each
   * is, and how far round it reaches as a share of the picture. The first few are used.
   */
  sways?: readonly { u: number; v: number; r: number }[];
  /**
   * True if the picture is a ring: the whole way round the place, one full turn across its
   * width, with straight ahead a quarter of the way across. The player turns freely in a ring.
   * `fov` is not used.
   */
  ring?: boolean;
  /** The things in the picture that open. */
  parts?: readonly WalkPart[];
}

export interface WalkOptions {
  /** Show the stops flat even where the GPU could do better (the replay test does). */
  flat?: boolean;
  /** How many pixels the picture is drawn at along the screen's shorter side. Default 240. */
  detail?: number;
  /** Keep the stops' pictures as hard pixels (the default) or smooth them. */
  smooth?: boolean;
  /** No swaying and no dust, for players who asked for less motion. */
  still?: boolean;
  /** The dark beyond the edge of every picture, and what far things fade into. */
  haze?: Colour;
}

/**
 * How a walk gets from one stop to the next.
 * - 'step': both stops are drawn from one camera moving through the house between them. For
 *   stops whose places and facings are known and whose pictures share what they show.
 * - a spot in the picture being left: the camera pushes in towards that spot as the next stop
 *   comes up through it, opening out from that spot. For stops drawn one by one, where nobody
 *   knows quite where each camera stood: a doorway is the usual spot.
 * - `turn` 1 or -1: a turn on the spot, to the right or the left, to a stop that looks another
 *   way from the same place.
 * - 'dark': out through darkness and back, for a place with nothing to walk towards.
 * - 'change': the place itself changing where the player stands (a lamp lit, a door opened):
 *   drawn as a step is, to a stop that shows the same place, but the eyes stay where they were
 *   looking instead of coming back to the way ahead.
 */
export type WalkHow = 'step' | 'dark' | 'change' | { u: number; v: number } | { turn: 1 | -1 };

/** What can change from frame to frame. */
export interface WalkFrame {
  /** 0 = clear, 1 = faded out. */
  dark?: number;
  bloom?: number;
  dust?: number;
  /** 0 = winter afternoon, 1 = evening twilight. */
  dusk?: number;
}

export interface Walk {
  /** True when the stops are shown flat, with no GPU. */
  readonly flat: boolean;
  /** Resolves once every stop's pictures are ready to draw. */
  readonly ready: Promise<void>;
  /** The stop the player is at (or walking away from). */
  readonly here: string;
  /** The stop being walked to, or null when standing still. */
  readonly bound: string | null;
  /** Current FOV lean-in zoom factor (1 = default framing). */
  readonly zoom: number;
  /** Sets target FOV zoom factor (clamped to 1..2.2). */
  setZoom: (level: number) => void;
  /** Puts the player at a stop at once. */
  place: (id: string) => void;
  /**
   * Starts walking to a stop, over `seconds`, in the way `how` says. False if already walking
   * or there is no such stop. `facing` is where across a ring (0..1) to arrive looking.
   */
  go: (id: string, seconds?: number, how?: WalkHow, facing?: number) => boolean;
  /**
   * Turns the view: 1 is the whole way from the middle to the edge of what can be seen. Gives
   * back how much of `dx` was left over because the view was already at its edge.
   */
  turn: (dx: number, dy: number) => number;
  /** Sends a full-circle view coasting smoothly after a swipe, slowing down to rest. */
  flick: (vx: number) => void;
  update: (dt: number) => void;
  draw: (time: number, frame?: WalkFrame) => void;
  /**
   * Touches the current stop's picture at (u, v): a lamp there flares and gutters, leaves there
   * are stirred. Says which it was, or null if there was nothing to touch.
   */
  touch: (u: number, v: number) => 'lamp' | 'leaves' | null;
  /** Sets how far open (0 shut, 1 open) a part of a stop is. */
  open: (stop: string, part: string, amount: number) => void;
  /** How far open a part of a stop is. */
  opened: (stop: string, part: string) => number;
  /** The part of the current stop under a spot in its picture, or null. */
  partAt: (u: number, v: number) => WalkPart | null;
  /** Where a spot in the current stop's picture is on the screen (0..1 across and down). */
  onScreen: (u: number, v: number) => (Point & { seen: boolean }) | null;
  /** Which spot in the current stop's picture is under a place on the screen. */
  inPicture: (x: number, y: number) => { u: number; v: number } | null;
  /** Pre-uploads the given stops' textures to the GPU while idle, one per frame. */
  warm: (ids: readonly string[]) => void;
  /** Overrides a stop lamp's power at runtime (for interactive lanterns). */
  lamp: (stop: string, index: number, power: number) => void;
}

/** A stop with everything worked out from it. */
interface Loaded {
  stop: WalkStop;
  image: HTMLImageElement;
  depthImage: HTMLImageElement;
  /** The depth picture's values, 0..255, once it has loaded. */
  depths: Uint8ClampedArray | null;
  depthWide: number;
  depthHigh: number;
  lens: [number, number];
  pose: Pose;
  toWorld: Mat4;
  /** Each part's picture of it open, in the order of the stop's `parts`. */
  openImages: HTMLImageElement[];
  /** How far open each part is, in the order of the stop's `parts`. */
  open: number[];
  /** Per-lamp power overrides set via `Walk.lamp`. */
  lampPower: Map<number, number>;
  /** The picture as it stands with its parts where they are, once any has moved. */
  face: HTMLCanvasElement | null;
  /** Each sliding part cut out of the picture, made when it first moves. */
  doors: (Door | null | undefined)[];
  /** Goes up each time `face` is redrawn, so a copy of it elsewhere knows it is out of date. */
  faceTurn: number;
}

/** The picture of a stop as it stands now: its doors and lids where they have been left. */
function faceOf(loaded: Loaded): HTMLImageElement | HTMLCanvasElement {
  return loaded.face ?? loaded.image;
}

/**
 * A part cut out of a picture: `door` holds a box of the picture `of`, with only what is
 * different there in the picture `against`. For a sliding door that is the door itself, cut
 * from the shut picture, so a kettle or a table standing in front of the door is left where it
 * is while the door slides behind it. `pane` is somewhere to work.
 */
interface Door {
  door: HTMLCanvasElement;
  pane: HTMLCanvasElement;
}

function cutOut(
  of: HTMLImageElement,
  against: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): Door | null {
  const make = (): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  };
  const door = make();
  const other = make();
  const a = door.getContext('2d');
  const b = other.getContext('2d');
  if (!a || !b) return null;
  a.drawImage(of, x, y, w, h, 0, 0, w, h);
  b.drawImage(against, x, y, w, h, 0, 0, w, h);
  const mine = a.getImageData(0, 0, w, h);
  const theirs = b.getImageData(0, 0, w, h).data;
  for (let i = 0; i < mine.data.length; i += 4) {
    const apart =
      Math.abs((mine.data[i] ?? 0) - (theirs[i] ?? 0)) +
      Math.abs((mine.data[i + 1] ?? 0) - (theirs[i + 1] ?? 0)) +
      Math.abs((mine.data[i + 2] ?? 0) - (theirs[i + 2] ?? 0));
    // the same in both pictures: not part of the thing
    if (apart < 24) mine.data[i + 3] = 0;
  }
  a.putImageData(mine, 0, 0);
  return { door, pane: make() };
}

/** Redraws a stop's picture with its parts where they are now. */
function paintFace(loaded: Loaded): void {
  const { image, stop } = loaded;
  const wide = image.naturalWidth;
  const high = image.naturalHeight;
  if (wide === 0) return;
  if (!loaded.face) {
    loaded.face = document.createElement('canvas');
    loaded.face.width = wide;
    loaded.face.height = high;
  }
  const ctx = loaded.face.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.drawImage(image, 0, 0);
  // whole pixels, so a sliding door never smears
  const px = (box: Box): [number, number, number, number] => {
    const x = Math.round(box[0] * wide);
    const y = Math.round(box[1] * high);
    return [x, y, Math.round(box[2] * wide) - x, Math.round(box[3] * high) - y];
  };
  (stop.parts ?? []).forEach((part, i) => {
    const open = loaded.open[i] ?? 0;
    const openImage = loaded.openImages[i];
    if (open <= 0 || !openImage || openImage.naturalWidth === 0) return;
    const [x, y, w, h] = px(part.box);
    if (w <= 0 || h <= 0) return;
    if (!part.slide) {
      // only what is different when it is open comes up: the rest of its box is left as it is,
      // whatever other parts have done there
      const changed = (loaded.doors[i] ??= cutOut(openImage, image, x, y, w, h));
      ctx.globalAlpha = open;
      if (changed) ctx.drawImage(changed.door, x, y);
      else ctx.drawImage(openImage, x, y, w, h, x, y, w, h);
      ctx.globalAlpha = 1;
      return;
    }
    // what is behind the door, then the door where it has got to
    ctx.drawImage(openImage, x, y, w, h, x, y, w, h);
    const slid = slidPart(part.box, part.slide, open);
    if (!slid) return;
    const [sx, sy, sw, sh] = px(slid.from);
    const [dx, dy] = px(slid.to);
    if (sw <= 0 || sh <= 0) return;
    const door = (loaded.doors[i] ??= cutOut(image, openImage, x, y, w, h));
    if (!door) {
      ctx.drawImage(image, sx, sy, sw, sh, dx, dy, sw, sh);
      return;
    }
    // the door alone, moved, and kept behind whatever stands in front of it
    const pane = door.pane.getContext('2d');
    if (!pane) return;
    pane.globalCompositeOperation = 'copy';
    pane.drawImage(door.door, sx - x, sy - y, sw, sh, dx - x, dy - y, sw, sh);
    pane.globalCompositeOperation = 'destination-in';
    pane.drawImage(door.door, 0, 0);
    ctx.drawImage(door.pane, x, y);
  });
  loaded.faceTurn++;
}

/** A place in a stop's picture at a distance, in front of the stop's camera. */
function pointIn(loaded: Loaded, u: number, v: number, distance: number): Vec3 {
  return loaded.stop.ring === true
    ? ringPoint(u, v, distance, loaded.lens[1])
    : pointOf(u, v, distance, loaded.lens);
}

/** How much of a stop's picture a view of this shape takes in. */
function fitFor(loaded: Loaded, aspect: number, zoom = 1): Fit {
  const ring = loaded.stop.ring === true;
  const base = ring ? fitRing(loaded.lens[1], aspect) : fitView(loaded.lens, aspect);
  return zoom > 1 ? zoomFit(base, loaded.lens, ring, zoom) : base;
}

const DEFAULT_AMBIENT: Colour = [0.5, 0.46, 0.42];
const DEFAULT_HAZE: Colour = [0.03, 0.025, 0.03];
/** The sheet each picture is drawn on has this many points along each side. */
const SHEET = 160;
/** The furthest, in metres, the camera goes in towards a doorway when walking through it. */
const MAX_PUSH = 1.1;

/** A picture for each part of a stop, loading each different one once. */
function openImagesOf(stop: WalkStop): HTMLImageElement[] {
  const made = new Map<string, HTMLImageElement>();
  return (stop.parts ?? []).map((part) => {
    const have = made.get(part.opened) ?? img(part.opened);
    made.set(part.opened, have);
    return have;
  });
}

function loadedOf(stop: WalkStop): Loaded {
  const pose: Pose = { at: stop.at, yaw: radians(stop.yaw), pitch: radians(stop.pitch ?? 0) };
  return {
    stop,
    image: img(stop.picture),
    depthImage: img(stop.depth),
    depths: null,
    depthWide: 1,
    depthHigh: 1,
    // until the picture has loaded its shape isn't known: 4:3 is put right by `measure`
    lens: lensOf(stop.fov, 4, 3),
    pose,
    toWorld: poseMatrix(pose),
    openImages: openImagesOf(stop),
    open: (stop.parts ?? []).map(() => 0),
    lampPower: new Map(),
    face: null,
    doors: [],
    faceTurn: 0,
  };
}

/** Reads a loaded stop's shape and depths off its pictures. */
function measure(loaded: Loaded): void {
  const { image, depthImage, stop } = loaded;
  loaded.lens =
    stop.ring === true
      ? [1, ringLens(image.naturalWidth || 4, image.naturalHeight || 1)]
      : lensOf(stop.fov, image.naturalWidth || 4, image.naturalHeight || 3);
  const wide = depthImage.naturalWidth;
  const high = depthImage.naturalHeight;
  if (wide === 0 || high === 0) return;
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = high;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(depthImage, 0, 0);
  const pixels = ctx.getImageData(0, 0, wide, high).data;
  const depths = new Uint8ClampedArray(wide * high);
  for (let i = 0; i < depths.length; i++) depths[i] = pixels[i * 4] ?? 0;
  loaded.depths = depths;
  loaded.depthWide = wide;
  loaded.depthHigh = high;
}

/** How far away a spot in a stop's picture is, in metres. */
function distanceAt(loaded: Loaded, u: number, v: number): number {
  const { depths, depthWide, depthHigh, stop } = loaded;
  if (!depths) return (stop.near + stop.far) / 2;
  const across = stop.ring === true ? u - Math.floor(u) : u;
  const x = clamp(Math.floor(across * depthWide), 0, depthWide - 1);
  const y = clamp(Math.floor(v * depthHigh), 0, depthHigh - 1);
  return distanceOf((depths[y * depthWide + x] ?? 0) / 255, stop.near, stop.far);
}

/** Where a spot in a stop's picture is in the world. */
function worldOf(loaded: Loaded, u: number, v: number, lift = 0): Vec3 {
  const far = Math.max(loaded.stop.near * 0.5, distanceAt(loaded, u, v) - lift);
  const at = transform(loaded.toWorld, pointIn(loaded, u, v, far));
  return [at.x, at.y, at.z];
}

/** Waits for an image, however it turns out: a picture that fails to load must not hang the game. */
function settled(image: HTMLImageElement): Promise<void> {
  if (image.complete) return Promise.resolve();
  return new Promise((resolve) => {
    image.addEventListener('load', () => {
      resolve();
    });
    image.addEventListener('error', () => {
      resolve();
    });
  });
}

/**
 * Makes a canvas hold as many pixels as the page shows it at (`ratio` of them to a CSS pixel).
 * True if that changed its size.
 */
function fill(canvas: HTMLCanvasElement, ratio: number): boolean {
  const wide = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const high = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (canvas.width === wide && canvas.height === high) return false;
  canvas.width = wide;
  canvas.height = high;
  return true;
}

/** Where the player is among the stops, and where they are looking. Shared by both views. */
class Walker {
  readonly stops = new Map<string, Loaded>();
  from: Loaded;
  to: Loaded | null = null;
  /** 0..1 of the way from `from` to `to`. */
  along = 0;
  seconds = 1;
  how: WalkHow = 'step';
  /** Where the view is turned (-1..1 each way) and where it is turning to. */
  lookX = 0;
  lookY = 0;
  wantX = 0;
  wantY = 0;
  /** Where the view was looking when the current transition began. */
  startLookX = 0;
  startLookY = 0;
  /** In a ring: how far round to the right the player has turned, in radians, and will arrive. */
  spin = 0;
  nextSpin = 0;
  spinVel = 0;
  /** FOV lean-in zoom factor (1 = default) and target/start values for easing. */
  zoom = 1;
  wantZoom = 1;
  startZoom = 1;
  readonly ready: Promise<void>;
  /** The lamp or leaves last touched, and how many seconds ago. */
  touched: { stop: Loaded; kind: 'lamp' | 'leaves'; index: number; age: number } | null = null;

  setZoom(level: number): void {
    this.wantZoom = clamp(level, 1, 2.2);
  }

  touch(u: number, v: number): 'lamp' | 'leaves' | null {
    if (this.to) return null;
    const stop = this.from;
    const ring = stop.stop.ring === true;
    const wrapped = ring ? u - Math.floor(u) : u;
    const away = (a: number, b: number): number => {
      const da = Math.abs(a - wrapped);
      const du = ring ? Math.min(da, 1 - da) * 2.5 : da;
      return Math.hypot(du, b - v);
    };
    const lamp = (stop.stop.lamps ?? []).findIndex((l) => away(l.u, l.v) < 0.09);
    if (lamp >= 0) {
      this.touched = { stop, kind: 'lamp', index: lamp, age: 0 };
      return 'lamp';
    }
    const leaves = (stop.stop.sways ?? []).findIndex((s) => away(s.u, s.v) < s.r);
    if (leaves >= 0 && leaves < MAX_SWAYS) {
      this.touched = { stop, kind: 'leaves', index: leaves, age: 0 };
      return 'leaves';
    }
    return null;
  }

  /** Sets how far open a part of a stop is, and redraws the stop's picture to match. */
  setOpen(stopId: string, partId: string, amount: number): void {
    const loaded = this.stops.get(stopId);
    const index = loaded?.stop.parts?.findIndex((p) => p.id === partId) ?? -1;
    if (!loaded || index < 0) return;
    const open = clamp(amount, 0, 1);
    if (loaded.open[index] === open) return;
    loaded.open[index] = open;
    paintFace(loaded);
  }

  openOf(stopId: string, partId: string): number {
    const loaded = this.stops.get(stopId);
    const index = loaded?.stop.parts?.findIndex((p) => p.id === partId) ?? -1;
    return loaded?.open[index] ?? 0;
  }

  lampOf(stopId: string, index: number, power: number): void {
    const loaded = this.stops.get(stopId);
    if (!loaded) return;
    loaded.lampPower.set(index, power);
  }

  partAt(u: number, v: number): WalkPart | null {
    if (this.to) return null;
    const wrapped = this.from.stop.ring === true ? u - Math.floor(u) : u;
    return (
      (this.from.stop.parts ?? []).find(
        (p) => wrapped >= p.box[0] && wrapped <= p.box[2] && v >= p.box[1] && v <= p.box[3],
      ) ?? null
    );
  }

  /** How much more than usual lamp or sway `index` of a stop is doing, having been touched. */
  stirred(stop: Loaded, kind: 'lamp' | 'leaves', index: number): number {
    const t = this.touched;
    if (t?.stop !== stop || t.kind !== kind || t.index !== index) return 0;
    return Math.exp(-t.age * 1.6) * (0.65 + 0.35 * Math.cos(t.age * 15));
  }

  constructor(stops: readonly WalkStop[]) {
    for (const stop of stops) this.stops.set(stop.id, loadedOf(stop));
    const first = [...this.stops.values()][0];
    if (!first) throw new Error('a walk needs at least one stop');
    this.from = first;
    this.ready = Promise.all(
      [...this.stops.values()].map(async (loaded) => {
        await Promise.all([
          settled(loaded.image),
          settled(loaded.depthImage),
          ...loaded.openImages.map(settled),
        ]);
        measure(loaded);
        if (loaded.open.some((o) => o > 0)) paintFace(loaded);
      }),
    ).then(() => undefined);
  }

  place(id: string): void {
    const stop = this.stops.get(id);
    if (!stop) return;
    this.from = stop;
    this.to = null;
    this.along = 0;
    this.spin = 0;
    this.nextSpin = 0;
    this.spinVel = 0;
    this.lookX = 0;
    this.lookY = 0;
    this.wantX = 0;
    this.wantY = 0;
    this.startLookX = 0;
    this.startLookY = 0;
    this.zoom = 1;
    this.wantZoom = 1;
    this.startZoom = 1;
  }

  /** How far round a ring's view is turned, for the stop being left or the one arrived at. */
  spinOf(stop: Loaded): number {
    return stop === this.to ? this.nextSpin : this.spin;
  }

  /** True on a walk through darkness. */
  get fade(): boolean {
    return this.how === 'dark';
  }

  /** The spot being pushed in on, on a walk of that kind. */
  get toward(): { u: number; v: number } | null {
    return typeof this.how === 'object' && 'u' in this.how ? this.how : null;
  }

  /** Which way the view is turning on the spot (1 right, -1 left), or 0 when it is not. */
  get turning(): number {
    return typeof this.how === 'object' && 'turn' in this.how ? this.how.turn : 0;
  }

  /** True when `step` walks between rings or uncalibrated stops, which each need their own camera. */
  get separateStep(): boolean {
    return (
      this.to !== null &&
      this.how === 'step' &&
      (this.from.stop.ring === true ||
        this.to.stop.ring === true ||
        samePose(this.from.pose, this.to.pose))
    );
  }

  go(id: string, seconds: number, how: WalkHow, facing?: number): boolean {
    const stop = this.stops.get(id);
    if (!stop || this.to || stop === this.from) return false;
    this.spinVel = 0;
    this.startLookX = this.lookX;
    this.startLookY = this.lookY;
    if (how !== 'change') {
      this.startZoom = this.zoom;
      this.wantZoom = 1;
    }
    this.nextSpin = facing === undefined ? (how === 'change' ? this.spin : 0) : ringAngle(facing);
    this.to = stop;
    this.along = 0;
    this.seconds = Math.max(0.05, seconds);
    this.how = how;
    return true;
  }

  turn(dx: number, dy: number): number {
    if (this.to !== null && this.how !== 'change') return 0;
    this.spinVel = 0;
    if (!this.to && this.from.stop.ring === true) {
      // in a ring there is no edge: the view goes on round
      this.spin += dx * 0.9;
      this.wantY = clamp(this.wantY + dy, -1, 1);
      return 0;
    }
    const asked = this.wantX + dx;
    this.wantX = clamp(asked, -1, 1);
    this.wantY = clamp(this.wantY + dy, -1, 1);
    return asked - this.wantX;
  }

  flick(vx: number): void {
    if ((this.to !== null && this.how !== 'change') || this.from.stop.ring !== true) {
      this.spinVel = 0;
      return;
    }
    this.spinVel = clamp(vx, -5.5, 5.5);
  }

  update(dt: number): void {
    // the view follows the finger with a little weight, and settles
    if (this.to === null || this.how === 'change') {
      const follow = 1 - Math.exp(-dt * 14);
      this.lookX += (this.wantX - this.lookX) * follow;
      this.lookY += (this.wantY - this.lookY) * follow;
      const zFollow = 1 - Math.exp(-dt * 12);
      this.zoom += (this.wantZoom - this.zoom) * zFollow;
      if (Math.abs(this.wantZoom - this.zoom) < 0.002) this.zoom = this.wantZoom;
      if (this.from.stop.ring === true && Math.abs(this.spinVel) > 0.004) {
        this.spin += this.spinVel * dt;
        this.spinVel *= Math.exp(-dt * 5.2);
        if (Math.abs(this.spinVel) <= 0.004) this.spinVel = 0;
      }
    }
    if (this.touched) {
      this.touched.age += dt;
      if (this.touched.age > 4) this.touched = null;
    }
    if (!this.to) return;
    this.along += dt / this.seconds;
    if (this.along >= 1) {
      const changed = this.how === 'change';
      this.from = this.to;
      this.to = null;
      this.along = 0;
      this.spin = this.nextSpin;
      if (!changed) {
        this.lookX = 0;
        this.lookY = 0;
        this.wantX = 0;
        this.wantY = 0;
        this.startLookX = 0;
        this.startLookY = 0;
        this.zoom = 1;
        this.wantZoom = 1;
        this.startZoom = 1;
      }
    }
  }

  /** The stop whose picture fills the view just now. */
  get showing(): Loaded {
    return this.to && this.fade && this.along >= 0.5 ? this.to : this.from;
  }

  /** How dark a walk through darkness has got: 0, up to 1 at its middle, and back. */
  get dip(): number {
    return this.to && this.fade ? 1 - Math.abs(this.along * 2 - 1) : 0;
  }
}

/* ---------- the flat view ---------- */

function flatView(canvas: HTMLCanvasElement, walker: Walker, options: WalkOptions): Walk | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const haze = options.haze ?? DEFAULT_HAZE;
  const detail = options.detail ?? 240;
  const dark = `rgb(${haze.map((c) => String(Math.round(Math.sqrt(c) * 255))).join(',')})`;
  const lookFor = (loaded: Loaded): { lookX: number; lookY: number } => {
    if (walker.to !== null && walker.how !== 'change') {
      return loaded === walker.from
        ? { lookX: walker.startLookX, lookY: walker.startLookY }
        : { lookX: 0, lookY: 0 };
    }
    return { lookX: walker.lookX, lookY: walker.lookY };
  };
  const windowOf = (loaded: Loaded): { u: number; v: number; w: number; h: number } => {
    const z =
      walker.to !== null && walker.how !== 'change'
        ? lerp(walker.startZoom, 1, ease(walker.along))
        : walker.zoom;
    const fit = fitFor(loaded, canvas.width / canvas.height, z);
    const { lookX, lookY } = lookFor(loaded);
    if (loaded.stop.ring !== true) return flatWindow(loaded.lens, fit, lookX, lookY);
    // a ring with no GPU: a window that slides round the strip, and wraps at its ends
    const w = ringSpan(fit.tanH, RING_PANINI);
    const h = Math.min(1, fit.tanV / loaded.lens[1]);
    const middle = 0.25 + walker.spinOf(loaded) / (Math.PI * 2);
    const u = middle - w / 2;
    return {
      u: u - Math.floor(u),
      v: clamp(0.5 - h / 2 - (lookY * (1 - h)) / 2, 0, 1 - h),
      w,
      h,
    };
  };
  /** Draws a stop's picture over the whole canvas, pushed in by `zoom` and optionally panned or aimed. */
  const show = (
    loaded: Loaded,
    alpha: number,
    zoom: number,
    pan = 0,
    focus?: { u: number; v: number },
  ): void => {
    if (!loaded.image.complete || loaded.image.naturalWidth === 0 || alpha <= 0) return;
    const image = faceOf(loaded);
    const wide = loaded.image.naturalWidth;
    const high = loaded.image.naturalHeight;
    const win = windowOf(loaded);
    const w = win.w / (1 + zoom);
    const h = win.h / (1 + zoom);
    ctx.globalAlpha = alpha;
    let left = win.u + (win.w - w) / 2;
    let topRatio = win.v + (win.h - h) / 2;
    if (focus !== undefined) {
      const pull = clamp(zoom * 2.5, 0, 1);
      if (loaded.stop.ring === true) {
        const delta = ((focus.u - (win.u + win.w / 2) + 1.5) % 1) - 0.5;
        left += delta * pull;
      } else {
        left = lerp(left, clamp(focus.u - w / 2, 0, 1 - w), pull);
      }
      topRatio = lerp(topRatio, clamp(focus.v - h / 2, 0, 1 - h), pull);
    }
    if (pan !== 0) {
      left = loaded.stop.ring === true ? left + pan * w : clamp(left + pan * w, 0, 1 - w);
    }
    const top = topRatio * high;
    // a ring's window can run off the right end of the strip: the rest comes from the left end
    const first = loaded.stop.ring === true ? Math.min(w, 1 - (left - Math.floor(left))) : w;
    const start = loaded.stop.ring === true ? left - Math.floor(left) : left;
    const split = Math.round((first / w) * canvas.width);
    ctx.drawImage(image, start * wide, top, first * wide, h * high, 0, 0, split, canvas.height);
    if (first < w) {
      ctx.drawImage(
        image,
        0,
        top,
        (w - first) * wide,
        h * high,
        split,
        0,
        canvas.width - split,
        canvas.height,
      );
    }
    ctx.globalAlpha = 1;
  };
  return {
    flat: true,
    ready: walker.ready,
    get here() {
      return walker.from.stop.id;
    },
    get bound() {
      return walker.to?.stop.id ?? null;
    },
    get zoom() {
      return walker.zoom;
    },
    setZoom: (level) => {
      walker.setZoom(level);
    },
    place: (id) => {
      walker.place(id);
    },
    go: (id, seconds = 1.6, how = 'step', facing) => walker.go(id, seconds, how, facing),
    turn: (dx, dy) => walker.turn(dx, dy),
    flick: (vx) => {
      walker.flick(vx);
    },
    touch: (u, v) => walker.touch(u, v),
    open: (stop, part, amount) => {
      walker.setOpen(stop, part, amount);
    },
    opened: (stop, part) => walker.openOf(stop, part),
    partAt: (u, v) => walker.partAt(u, v),
    warm: () => undefined,
    lamp: (stop, index, power) => {
      walker.lampOf(stop, index, power);
    },
    update: (dt) => {
      walker.update(dt);
    },
    draw: (_time, frame = {}) => {
      // drawn small and shown big, so the picture's pixels stay pixels
      const shorter = Math.min(canvas.clientWidth, canvas.clientHeight);
      if (shorter > 0) fill(canvas, Math.min(1, detail / shorter));
      ctx.imageSmoothingEnabled = options.smooth === true;
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const { to } = walker;
      if (to && !walker.fade) {
        const e = ease(walker.along);
        if (walker.turning !== 0) {
          show(to, 1, 0, -walker.turning * (1 - e) * 0.25);
          show(walker.from, 1 - e, 0, walker.turning * e * 0.25);
        } else if (walker.toward !== null) {
          show(to, 1, 0);
          show(walker.from, 1 - e, e * 0.22, 0, walker.toward);
        } else {
          show(to, 1, 0);
          show(walker.from, 1 - e, 0);
        }
      } else show(walker.showing, 1, 0);
      if ((frame.dusk ?? 0) > 0) {
        ctx.globalAlpha = clamp((frame.dusk ?? 0) * 0.16, 0, 0.25);
        ctx.fillStyle = '#0e1630';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
      const veil = Math.max(frame.dark ?? 0, walker.dip);
      if (veil > 0) {
        ctx.globalAlpha = clamp(veil, 0, 1);
        ctx.fillStyle = dark;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
    },
    onScreen: (u, v) => {
      const win = windowOf(walker.showing);
      const across =
        walker.showing.stop.ring === true ? u - win.u - Math.floor(u - win.u) : u - win.u;
      const x = across / win.w;
      const y = (v - win.v) / win.h;
      return { x, y, seen: x >= 0 && x <= 1 && y >= 0 && y <= 1 };
    },
    inPicture: (x, y) => {
      const win = windowOf(walker.showing);
      const u = win.u + x * win.w;
      return { u: walker.showing.stop.ring === true ? u - Math.floor(u) : u, v: win.v + y * win.h };
    },
  };
}

/* ---------- the view on the GPU ---------- */

function compile(gl: WebGL2RenderingContext, kind: number, source: string): WebGLShader | null {
  const shader = gl.createShader(kind);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/** A linked program and a way to find its uniforms by name (each looked up once). */
interface Program {
  use: () => void;
  at: (name: string) => WebGLUniformLocation | null;
}

function programOf(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program | null {
  const v = compile(gl, gl.VERTEX_SHADER, vertex);
  const f = compile(gl, gl.FRAGMENT_SHADER, fragment);
  if (!v || !f) {
    gl.deleteShader(v);
    gl.deleteShader(f);
    return null;
  }
  const program = gl.createProgram();
  gl.attachShader(program, v);
  gl.attachShader(program, f);
  gl.linkProgram(program);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
    gl.deleteProgram(program);
    return null;
  }
  const found = new Map<string, WebGLUniformLocation | null>();
  return {
    use: () => {
      gl.useProgram(program);
    },
    at: (name) => {
      if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name));
      return found.get(name) ?? null;
    },
  };
}

/** Something to draw into: a texture, and a depth buffer when things in it hide each other. */
interface Target {
  frame: WebGLFramebuffer | null;
  texture: WebGLTexture | null;
  wide: number;
  high: number;
}

function targetOf(
  gl: WebGL2RenderingContext,
  wide: number,
  high: number,
  solid: boolean,
  blurs: boolean,
): Target {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, wide, high, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    blurs ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, blurs ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  if (solid) {
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, wide, high);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { frame, texture, wide, high };
}

/** Everything kept on the GPU. All of it goes when the browser takes the context away. */
interface Rig {
  room: Program;
  blend: Program;
  finish: Program;
  sheet: WebGLVertexArrayObject | null;
  sheetCount: number;
  square: WebGLVertexArrayObject | null;
  /** Each stop's two pictures, sent the first time the stop is drawn. */
  pictures: Map<Loaded, { picture: WebGLTexture | null; depth: WebGLTexture | null; turn: number }>;
  leaving: Target | null;
  arriving: Target | null;
  scene: Target | null;
}

function rigOf(gl: WebGL2RenderingContext): Rig | null {
  const room = programOf(gl, ROOM_VERTEX, ROOM_FRAGMENT);
  const blend = programOf(gl, FULL_VERTEX, BLEND_FRAGMENT);
  const finish = programOf(gl, FULL_VERTEX, FINISH_FRAGMENT);
  if (!room || !blend || !finish) return null;

  // the sheet: a grid of points over the picture, joined into triangles
  const side = SHEET + 1;
  const points = new Float32Array(side * side * 2);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      points[(y * side + x) * 2] = x / SHEET;
      points[(y * side + x) * 2 + 1] = y / SHEET;
    }
  }
  const joins = new Uint16Array(SHEET * SHEET * 6);
  let j = 0;
  for (let y = 0; y < SHEET; y++) {
    for (let x = 0; x < SHEET; x++) {
      const a = y * side + x;
      joins.set([a, a + side, a + 1, a + 1, a + side, a + side + 1], j);
      j += 6;
    }
  }
  const sheet = gl.createVertexArray();
  gl.bindVertexArray(sheet);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, joins, gl.STATIC_DRAW);

  const square = gl.createVertexArray();
  gl.bindVertexArray(square);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  return {
    room,
    blend,
    finish,
    sheet,
    sheetCount: joins.length,
    square,
    pictures: new Map(),
    leaving: null,
    arriving: null,
    scene: null,
  };
}

/**
 * Whether this browser can draw the view on the GPU: tried on a canvas of its own, because a
 * canvas that has given out one kind of context can never give the flat view the other kind.
 */
function gpuWorks(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const works = rigOf(gl) !== null;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return works;
  } catch {
    return false;
  }
}

function gpuView(canvas: HTMLCanvasElement, walker: Walker, options: WalkOptions): Walk | null {
  if (!gpuWorks()) return null;
  let gl: WebGL2RenderingContext | null;
  try {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const g = gl;
  let rig = rigOf(g);
  if (!rig) return null;
  canvas.addEventListener('webglcontextlost', (event) => {
    // saying so is what lets the browser give the context back later
    event.preventDefault();
    rig = null;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    rig = rigOf(g);
  });

  const haze = options.haze ?? DEFAULT_HAZE;
  const detail = options.detail ?? 240;
  const still = options.still === true;
  const aniso = g.getExtension('EXT_texture_filter_anisotropic');
  const rawMax: unknown = aniso ? g.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
  const maxAniso = typeof rawMax === 'number' && Number.isFinite(rawMax) ? Math.min(8, rawMax) : 1;
  let clock = 0;
  const pending: Loaded[] = [];

  /** The camera just now: where it is, its lens, and how far the view may turn. */
  const camera = (
    of?: Loaded,
  ): { pose: Pose; fit: Fit; screen: Mat4; view: Mat4; panini: number; ndcShift: number } => {
    const aspect = canvas.width / Math.max(1, canvas.height);
    const { from, to } = walker;
    const spot = walker.toward;
    const activeZoom =
      to !== null && walker.how !== 'change'
        ? lerp(walker.startZoom, 1, ease(walker.along))
        : walker.zoom;
    let pose = from.pose;
    let fit = fitFor(from, aspect, activeZoom);
    let shown = from;
    let lookX = walker.lookX;
    let lookY = walker.lookY;
    let spin = walker.spinOf(from);
    if (to && spot) {
      // pushing in: each stop has its own camera. The one being left turns towards the doorway
      // and walks in; the one arriving settles forward from just inside its margin.
      const e = ease(walker.along);
      const stop = of ?? (e < 0.5 ? from : to);
      const bob = still ? 0 : Math.abs(Math.sin(e * Math.PI * 2)) * Math.sin(e * Math.PI) * 0.014;
      fit = fitFor(stop, aspect, stop === from ? activeZoom : 1);
      shown = stop;
      if (stop === from) {
        const [x, y, z] = worldOf(from, spot.u, spot.v);
        const [ax, ay, az] = from.pose.at;
        const far = Math.hypot(x - ax, y - ay, z - az);
        const travel = Math.min(MAX_PUSH, from.stop.near * 0.45, far * 0.35) * e;
        if (from.stop.ring === true) {
          spin = walker.spin + turnBetween(walker.spin, ringAngle(spot.u)) * e;
          lookX = 0;
          lookY = walker.startLookY * (1 - e);
          const hFar = Math.hypot(x - ax, z - az) || 1;
          const vy = clamp((y - ay) / Math.max(0.5, far), -0.2, 0.2);
          pose = {
            ...from.pose,
            at: [
              ax + ((x - ax) / hFar) * travel,
              ay + vy * travel + bob,
              az + ((z - az) / hFar) * travel,
            ],
          };
        } else {
          const alpha = Math.atan((spot.u * 2 - 1) * from.lens[0]);
          const beta = Math.atan((1 - spot.v * 2) * from.lens[1]);
          const targetX = fit.yawRange > 1e-4 ? clamp(alpha / fit.yawRange, -1, 1) : 0;
          const targetY = fit.pitchRange > 1e-4 ? clamp(beta / fit.pitchRange, -1, 1) : 0;
          lookX = lerp(walker.startLookX, targetX, e);
          lookY = lerp(walker.startLookY, targetY, e);
          spin = 0;
          const fwd = direction(
            poseMatrix({ at: [0, 0, 0], yaw: from.pose.yaw - lookX * fit.yawRange, pitch: 0 }),
            [0, 0, -1],
          );
          pose = {
            ...from.pose,
            at: [ax + fwd[0] * travel, ay + bob, az + fwd[2] * travel],
          };
        }
      } else {
        lookX = 0;
        lookY = 0;
        spin = walker.nextSpin;
        const toYaw = to.pose.yaw - (to.stop.ring === true ? spin : 0);
        const back = direction(poseMatrix({ at: [0, 0, 0], yaw: toYaw, pitch: 0 }), [0, 0, 1]);
        const left = safeBackup(to.lens, fit, to.stop.near, to.stop.ring === true) * (1 - e);
        const [ax, ay, az] = to.pose.at;
        pose = { ...to.pose, at: [ax + back[0] * left, ay + bob, az + back[2] * left] };
      }
    } else if (to && walker.turning !== 0) {
      // turning on the spot: the view being left swings away as the next swings in beside it
      const e = ease(walker.along);
      const stop = of ?? (e < 0.5 ? from : to);
      const fromFit = fitFor(from, aspect, activeZoom);
      const toFit = fitFor(to, aspect);
      const swing = turnSwing(
        from.lens,
        to.lens,
        fromFit,
        toFit,
        from.stop.ring === true,
        to.stop.ring === true,
      );
      fit = stop === from ? fromFit : toFit;
      shown = stop;
      if (stop === from) {
        lookX = walker.startLookX;
        lookY = walker.startLookY * (1 - e);
        spin = walker.spin;
        pose = { ...from.pose, yaw: from.pose.yaw - walker.turning * swing * e * e };
      } else {
        lookX = 0;
        lookY = 0;
        spin = walker.nextSpin;
        pose = { ...to.pose, yaw: to.pose.yaw + walker.turning * swing * (1 - e) };
      }
    } else if (to && walker.separateStep) {
      // stepping between rings or uncalibrated stops: each stop keeps its own camera and eases
      // gently within its margin so no edge ever tears open
      const e = ease(walker.along);
      const stop = of ?? (e < 0.5 ? from : to);
      fit = fitFor(stop, aspect, stop === from ? activeZoom : 1);
      shown = stop;
      if (stop === from) {
        lookX = walker.startLookX * (1 - e * 0.4);
        lookY = walker.startLookY * (1 - e * 0.4);
        spin = walker.spin;
        const fromYaw = from.pose.yaw - (from.stop.ring === true ? spin : lookX * fit.yawRange);
        const back = direction(poseMatrix({ at: [0, 0, 0], yaw: fromYaw, pitch: 0 }), [0, 0, 1]);
        const edgeSlack = 1 - Math.max(Math.abs(walker.startLookX), Math.abs(walker.startLookY));
        const dist =
          Math.min(
            0.25,
            safeBackup(from.lens, fit, from.stop.near, from.stop.ring === true) * edgeSlack,
          ) * e;
        const [ax, ay, az] = from.pose.at;
        pose = { ...from.pose, at: [ax + back[0] * dist, ay, az + back[2] * dist] };
      } else {
        lookX = 0;
        lookY = 0;
        spin = walker.nextSpin;
        const toYaw = to.pose.yaw - (to.stop.ring === true ? spin : 0);
        const back = direction(poseMatrix({ at: [0, 0, 0], yaw: toYaw, pitch: 0 }), [0, 0, 1]);
        const dist =
          Math.min(0.2, safeBackup(to.lens, fit, to.stop.near, to.stop.ring === true)) * (1 - e);
        const [ax, ay, az] = to.pose.at;
        pose = { ...to.pose, at: [ax + back[0] * dist, ay, az + back[2] * dist] };
      }
    } else if (to && !walker.fade) {
      const e = ease(walker.along);
      const there = fitFor(to, aspect);
      pose = poseBetween(from.pose, to.pose, e);
      fit = {
        tanH: lerp(fit.tanH, there.tanH, e),
        tanV: lerp(fit.tanV, there.tanV, e),
        yawRange: lerp(fit.yawRange, there.yawRange, e),
        pitchRange: lerp(fit.pitchRange, there.pitchRange, e),
      };
      // a walker's head rises and falls a little with each of a few steps
      const bob = still ? 0 : Math.abs(Math.sin(e * Math.PI * 3)) * Math.sin(e * Math.PI) * 0.025;
      pose = { ...pose, at: [pose.at[0], pose.at[1] + bob, pose.at[2]] };
      shown = of ?? (e < 0.5 ? from : to);
      if (walker.how !== 'change') {
        lookX = walker.startLookX * (1 - e);
        lookY = walker.startLookY * (1 - e);
      }
      spin = walker.spinOf(shown);
    } else if (walker.showing !== from) {
      pose = walker.showing.pose;
      fit = fitFor(walker.showing, aspect, activeZoom);
      shown = walker.showing;
      spin = walker.spinOf(shown);
    }
    // looking round also leans the head a little, and nobody stands perfectly still:
    // both move the eye, which is what makes near things slide over far ones
    const sway = still ? 0 : 1;
    const isRing = shown.stop.ring === true;
    const panini = isRing ? RING_PANINI : 0;
    const ndcShift = isRing
      ? (lookY * Math.max(0, shown.lens[1] - fit.tanV) * 0.9) / Math.max(1e-4, fit.tanV)
      : 0;
    const lean = lookX * 0.07 + Math.sin(clock * 0.47) * 0.012 * sway;
    const rise = lookY * 0.03 + Math.sin(clock * 0.31 + 1) * 0.008 * sway;
    const turned: Pose = {
      at: pose.at,
      yaw: pose.yaw - (isRing ? spin : lookX * fit.yawRange),
      pitch: isRing ? pose.pitch : pose.pitch + lookY * fit.pitchRange,
    };
    const side = direction(poseMatrix(turned), [1, 0, 0]);
    const eye: Pose = {
      ...turned,
      at: [pose.at[0] + side[0] * lean, pose.at[1] + rise, pose.at[2] + side[2] * lean],
    };
    return {
      pose: eye,
      fit,
      screen: projection(fit.tanH, fit.tanV, 0.1, 80),
      view: viewMatrix(eye),
      panini,
      ndcShift,
    };
  };

  /** Where a spot of a stop's picture is in the view just now, as the blend pass counts it. */
  const spotOnScreen = (loaded: Loaded, spot: { u: number; v: number }): [number, number] => {
    const cam = camera(loaded);
    const seen = transform(cam.view, worldOf(loaded, spot.u, spot.v));
    const at = projectView(
      [seen.x, seen.y, seen.z],
      cam.fit.tanH,
      cam.fit.tanV,
      0.1,
      80,
      cam.panini,
      cam.ndcShift,
    );
    if (!at.inFront) return [0.5, 0.5];
    return [clamp(at.x * 0.5 + 0.5, 0, 1), clamp(at.y * 0.5 + 0.5, 0, 1)];
  };

  /** A stop's two pictures on the GPU, sent now if they have not been yet. */
  const picturesOf = (
    r: Rig,
    loaded: Loaded,
  ): { picture: WebGLTexture | null; depth: WebGLTexture | null; turn: number } | null => {
    const have = r.pictures.get(loaded);
    if (have) {
      if (have.turn !== loaded.faceTurn && loaded.face) {
        // a door has moved since the picture was sent
        g.bindTexture(g.TEXTURE_2D, have.picture);
        g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, loaded.face);
        if (options.smooth === true) g.generateMipmap(g.TEXTURE_2D);
        have.turn = loaded.faceTurn;
      }
      return have;
    }
    const { image, depthImage } = loaded;
    if (image.naturalWidth === 0 || depthImage.naturalWidth === 0) return null;
    const send = (
      source: HTMLImageElement | HTMLCanvasElement,
      smooth: boolean,
      mipmap = false,
    ): WebGLTexture | null => {
      const texture = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, texture);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, source);
      if (mipmap) g.generateMipmap(g.TEXTURE_2D);
      const minFilter = mipmap ? g.LINEAR_MIPMAP_LINEAR : smooth ? g.LINEAR : g.NEAREST;
      const magFilter = mipmap || smooth ? g.LINEAR : g.NEAREST;
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, minFilter);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, magFilter);
      if (mipmap && aniso && maxAniso > 1) {
        g.texParameterf(g.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
      }
      // a ring joins up with itself across its ends
      const round = loaded.stop.ring === true ? g.REPEAT : g.CLAMP_TO_EDGE;
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, round);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      return texture;
    };
    const sent = {
      picture: send(faceOf(loaded), options.smooth === true, options.smooth === true),
      depth: send(depthImage, true, false),
      turn: loaded.faceTurn,
    };
    r.pictures.set(loaded, sent);
    return sent;
  };

  /** Makes the canvas and the things drawn into match the size the page shows the canvas at. */
  const fitTargets = (r: Rig): void => {
    fill(canvas, Math.min(2, window.devicePixelRatio || 1));
    const wide = canvas.width;
    const high = canvas.height;
    const scale = detail / Math.min(wide, high);
    const w = Math.max(1, Math.round(wide * Math.min(1, scale)));
    const h = Math.max(1, Math.round(high * Math.min(1, scale)));
    if (r.scene?.wide === w && r.scene.high === h) return;
    r.leaving = targetOf(g, w, h, true, false);
    r.arriving = targetOf(g, w, h, true, false);
    r.scene = targetOf(g, w, h, false, true);
  };

  /** The lamps lighting the view: this stop's, and mid-step the next stop's coming up. */
  const lamps = (only?: Loaded): { at: Float32Array; glow: Float32Array; ambient: Colour } => {
    const at = new Float32Array(MAX_LAMPS * 4);
    const glow = new Float32Array(MAX_LAMPS * 4);
    const { from, to } = walker;
    const mixed =
      to !== null &&
      (walker.how === 'step' || walker.how === 'change') &&
      !walker.separateStep &&
      !only;
    const e = mixed ? ease(walker.along) : 0;
    let n = 0;
    const add = (loaded: Loaded, share: number): void => {
      for (const [index, lamp] of (loaded.stop.lamps ?? []).entries()) {
        if (n >= MAX_LAMPS || share <= 0) return;
        const flare = 1 + 1.4 * walker.stirred(loaded, 'lamp', index);
        const where = worldOf(loaded, lamp.u, lamp.v, lamp.lift ?? 0.15);
        // a flame never burns evenly: two slow wobbles and a quick one
        const wobble =
          still || lamp.flicker === undefined
            ? 0
            : lamp.flicker *
              (Math.sin(clock * 7.3 + n * 2.1) * 0.05 +
                Math.sin(clock * 3.1 + n) * 0.07 +
                Math.sin(clock * 17 + n * 5) * 0.025);
        at.set([where[0], where[1], where[2], lamp.reach], n * 4);
        const power = loaded.lampPower.get(index) ?? lamp.power ?? 1;
        glow.set([...lamp.colour, power * share * (1 + wobble) * flare], n * 4);
        n++;
      }
    };
    const shown = only ?? walker.showing;
    if (mixed) {
      add(from, 1 - e);
      add(to, e);
    } else add(shown, 1);
    const a = (mixed ? from : shown).stop.ambient ?? DEFAULT_AMBIENT;
    const b = (mixed ? to : shown).stop.ambient ?? DEFAULT_AMBIENT;
    return {
      at,
      glow,
      ambient: [lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e)],
    };
  };

  /** Draws one stop into `target` as the camera sees it. */
  const drawRoom = (
    r: Rig,
    target: Target,
    loaded: Loaded,
    cam: { screen: Mat4; view: Mat4; panini: number; ndcShift: number },
    light: { at: Float32Array; glow: Float32Array; ambient: Colour },
  ): void => {
    g.bindFramebuffer(g.FRAMEBUFFER, target.frame);
    g.viewport(0, 0, target.wide, target.high);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const sent = picturesOf(r, loaded);
    if (!sent) return;
    const { stop, lens } = loaded;
    r.room.use();
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, sent.picture);
    g.activeTexture(g.TEXTURE1);
    g.bindTexture(g.TEXTURE_2D, sent.depth);
    g.uniform1i(r.room.at('picture'), 0);
    g.uniform1i(r.room.at('depthMap'), 1);
    g.uniformMatrix4fv(r.room.at('toWorld'), false, loaded.toWorld);
    g.uniformMatrix4fv(r.room.at('toView'), false, cam.view);
    g.uniformMatrix4fv(r.room.at('toScreen'), false, cam.screen);
    g.uniform4f(r.room.at('lens'), lens[0], lens[1], 1 / stop.near, 1 / stop.far);
    g.uniform1f(r.room.at('ring'), stop.ring === true ? 1 : 0);
    g.uniform2f(r.room.at('panini'), cam.panini, cam.ndcShift);
    g.uniform2f(r.room.at('step'), 1.5 / loaded.depthWide, 1.5 / loaded.depthHigh);
    g.uniform3f(r.room.at('ambient'), ...light.ambient);
    g.uniform4fv(r.room.at('lampAt[0]'), light.at);
    g.uniform4fv(r.room.at('lampGlow[0]'), light.glow);
    g.uniform4f(r.room.at('haze'), haze[0], haze[1], haze[2], 0.035);
    const sway = new Float32Array(MAX_SWAYS * 4);
    for (const [index, patch] of (stop.sways ?? []).slice(0, MAX_SWAYS).entries()) {
      const much = still ? 0 : 1 + 2.2 * Math.abs(walker.stirred(loaded, 'leaves', index));
      sway.set([patch.u, patch.v, patch.r, much], index * 4);
    }
    g.uniform4fv(r.room.at('sway[0]'), sway);
    g.uniform1f(r.room.at('time'), clock);
    g.enable(g.DEPTH_TEST);
    g.bindVertexArray(r.sheet);
    g.drawElements(g.TRIANGLES, r.sheetCount, g.UNSIGNED_SHORT, 0);
    g.disable(g.DEPTH_TEST);
  };

  /** Where the shafts of light come from on the screen, and how strong they are. */
  const sunOf = (): [number, number, number] => {
    const { to } = walker;
    const e = to && !walker.fade ? ease(walker.along) : 0;
    const loaded = e > 0.5 && to ? to : walker.showing;
    const sun = loaded.stop.sun;
    if (!sun) return [0.5, 0.5, 0];
    const cam = camera(loaded);
    const seen = transform(cam.view, worldOf(loaded, sun.u, sun.v));
    const at = projectView(
      [seen.x, seen.y, seen.z],
      cam.fit.tanH,
      cam.fit.tanV,
      0.1,
      80,
      cam.panini,
      cam.ndcShift,
    );
    if (!at.inFront) return [0.5, 0.5, 0];
    // mid-step one stop's window hands over to the next's
    const share = to && !walker.fade ? Math.abs(e * 2 - 1) : 1;
    return [at.x * 0.5 + 0.5, at.y * 0.5 + 0.5, (sun.strength ?? 1) * share];
  };

  return {
    flat: false,
    ready: walker.ready,
    get here() {
      return walker.from.stop.id;
    },
    get bound() {
      return walker.to?.stop.id ?? null;
    },
    get zoom() {
      return walker.zoom;
    },
    setZoom: (level) => {
      walker.setZoom(level);
    },
    place: (id) => {
      walker.place(id);
    },
    go: (id, seconds = 1.6, how = 'step', facing) => walker.go(id, seconds, how, facing),
    turn: (dx, dy) => walker.turn(dx, dy),
    flick: (vx) => {
      walker.flick(vx);
    },
    touch: (u, v) => walker.touch(u, v),
    open: (stop, part, amount) => {
      walker.setOpen(stop, part, amount);
    },
    opened: (stop, part) => walker.openOf(stop, part),
    partAt: (u, v) => walker.partAt(u, v),
    warm: (ids) => {
      for (const id of ids) {
        const stop = walker.stops.get(id);
        if (stop && !pending.includes(stop)) pending.push(stop);
      }
    },
    lamp: (stop, index, power) => {
      walker.lampOf(stop, index, power);
    },
    update: (dt) => {
      walker.update(dt);
      clock += dt;
    },
    draw: (time, frame = {}) => {
      const r = rig;
      if (!r || g.isContextLost()) return;
      fitTargets(r);
      const { leaving, arriving, scene } = r;
      if (!leaving || !arriving || !scene) return;
      const { to } = walker;
      const stepping = to !== null && !walker.fade;
      if (stepping && (walker.toward !== null || walker.turning !== 0 || walker.separateStep)) {
        drawRoom(r, leaving, walker.from, camera(walker.from), lamps(walker.from));
        drawRoom(r, arriving, to, camera(to), lamps(to));
      } else {
        const cam = camera();
        const light = lamps();
        drawRoom(r, leaving, stepping ? walker.from : walker.showing, cam, light);
        if (stepping) drawRoom(r, arriving, to, cam, light);
      }

      // the two stops laid over each other. Each end of a step shows one clean picture for a
      // while; they change over in the middle, when the camera is furthest from both.
      g.bindFramebuffer(g.FRAMEBUFFER, scene.frame);
      g.viewport(0, 0, scene.wide, scene.high);
      r.blend.use();
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, leaving.texture);
      g.activeTexture(g.TEXTURE1);
      g.bindTexture(g.TEXTURE_2D, stepping ? arriving.texture : leaving.texture);
      g.uniform1i(r.blend.at('leaving'), 0);
      g.uniform1i(r.blend.at('arriving'), 1);
      const e = stepping ? ease(walker.along) : 0;
      // a doorway opens out from where it stood in the view; a turn wipes across; a plain step
      // changes over in the middle
      const door = walker.toward ? spotOnScreen(walker.from, walker.toward) : null;
      const blendAlong =
        door !== null
          ? clamp((e - 0.08) / 0.88, 0, 1)
          : walker.turning !== 0
            ? walker.along
            : walker.separateStep
              ? clamp((e - 0.06) / 0.88, 0, 1)
              : clamp((e - 0.3) / 0.4, 0, 1);
      g.uniform1f(r.blend.at('along'), blendAlong);
      g.uniform1f(r.blend.at('kind'), door ? 1 : walker.turning !== 0 ? 2 : 0);
      g.uniform2f(r.blend.at('door'), door?.[0] ?? 0.5, door?.[1] ?? 0.5);
      g.uniform1f(r.blend.at('side'), walker.turning);
      g.uniform1f(r.blend.at('shape'), canvas.width / Math.max(1, canvas.height));
      g.uniform3f(r.blend.at('empty'), ...(haze.map(Math.sqrt) as [number, number, number]));
      g.bindVertexArray(r.square);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);

      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.viewport(0, 0, canvas.width, canvas.height);
      r.finish.use();
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, scene.texture);
      g.generateMipmap(g.TEXTURE_2D);
      g.uniform1i(r.finish.at('scene'), 0);
      g.uniform2f(r.finish.at('grid'), scene.wide, scene.high);
      g.uniform1f(r.finish.at('smoothScene'), options.smooth === true ? 1 : 0);
      g.uniform1f(r.finish.at('shape'), canvas.width / Math.max(1, canvas.height));
      g.uniform1f(r.finish.at('time'), still ? 0 : time % 3600);
      g.uniform1f(r.finish.at('dark'), clamp(Math.max(frame.dark ?? 0, walker.dip), 0, 1));
      g.uniform1f(r.finish.at('bloom'), frame.bloom ?? 1);
      g.uniform1f(r.finish.at('dust'), still ? 0 : (frame.dust ?? 1));
      g.uniform1f(r.finish.at('dusk'), frame.dusk ?? 0);
      g.uniform3f(r.finish.at('sun'), ...sunOf());
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      g.bindVertexArray(null);

      // pre-upload one queued neighbour per idle frame so transitions never hitch on arrival
      if (!stepping) {
        for (let tried = pending.length; tried > 0; tried--) {
          const next = pending.shift();
          if (!next || r.pictures.has(next)) continue;
          if (picturesOf(r, next)) break;
          if (!next.image.complete || !next.depthImage.complete) pending.push(next);
        }
      }
    },
    onScreen: (u, v) => {
      const loaded = walker.showing;
      const cam = camera(loaded);
      const seen = transform(cam.view, worldOf(loaded, u, v));
      const at = projectView(
        [seen.x, seen.y, seen.z],
        cam.fit.tanH,
        cam.fit.tanV,
        0.1,
        80,
        cam.panini,
        cam.ndcShift,
      );
      const x = at.x * 0.5 + 0.5;
      const y = 0.5 - at.y * 0.5;
      return { x, y, seen: at.inFront && x >= 0 && x <= 1 && y >= 0 && y <= 1 };
    },
    inPicture: (x, y) => {
      const loaded = walker.showing;
      const cam = camera(loaded);
      // the way the eye looks through that place on the screen, as the stop's own camera sees it
      const ray = unprojectView(x, y, cam.fit.tanH, cam.fit.tanV, cam.panini, cam.ndcShift);
      const out = direction(poseMatrix(cam.pose), ray);
      const [dx, dy, dz] = direction(viewMatrix(loaded.pose), out);
      if (loaded.stop.ring === true) return ringSpot([dx, dy, dz], loaded.lens[1]);
      if (dz >= 0) return null;
      return {
        u: (dx / -dz / loaded.lens[0] + 1) / 2,
        v: (1 - dy / -dz / loaded.lens[1]) / 2,
      };
    },
  };
}

/**
 * Sets a walkthrough up on `canvas` (which must have no context yet). Null if the canvas can't
 * be drawn on at all.
 */
export function walkView(
  canvas: HTMLCanvasElement,
  stops: readonly WalkStop[],
  options: WalkOptions = {},
): Walk | null {
  const walker = new Walker(stops);
  const gpu = options.flat === true ? null : gpuView(canvas, walker, options);
  return gpu ?? flatView(canvas, walker, options);
}
