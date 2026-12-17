/**
 * A world to explore, on the screen: what joins a world (world.ts) to the walk view that draws
 * it (walk.ts), the fingers that touch it, the sound of its places (ambience.ts), its music
 * (music.ts), its save (save.ts) and the full screen it is played on (immerse.ts).
 *
 * The game writes its world and its stops, lays out a page with a canvas for the view, a canvas
 * for the marks over it, a line for words and a strip for what is carried, and calls `explore`.
 * From then on the player drags to look round, taps to walk and to touch, taps something they
 * carry and then the thing to use it on, and every change is kept: closing the page and opening
 * it on another device carries on from the same place with the same lanterns lit.
 *
 * Nothing is drawn over the view that doesn't have to be. Where the ways on and the things to
 * touch are is shown as soft lights that come up on arriving somewhere and when a tap lands on
 * nothing, and go again (`hints`). With a mouse the pointer changes over them instead.
 */
import { reportProgress } from './arcade';
import { beep, unlockAudio } from './audio';
import { ambience } from './ambience';
import type { Ambience, LayerSpec } from './ambience';
import { context2d } from './dom';
import { prefersReducedMotion } from './draw';
import { immersion } from './immerse';
import type { Immersion } from './immerse';
import { music } from './music';
import type { Music } from './music';
import type { Mood } from './music-score';
import { saveSlot } from './save';
import { walkView } from './walk';
import type { Walk, WalkHow, WalkOptions, WalkStop } from './walk';
import { spotAt } from './walk-math';
import { createWorld, explored, viewOf } from './world';
import type { Effect, Hotspot, Passage, World, WorldDef, WorldEvent } from './world';

export interface ExploreOptions {
  /** The game's slug: its save is kept under it. */
  slug: string;
  world: WorldDef;
  stops: readonly WalkStop[];
  /** The element everything is in: it gets the class `quiet` when the buttons should go. */
  stage: HTMLElement;
  /**
   * The game is played sideways: the full screen is held that way where the browser can, and
   * the page turns the stage a quarter turn on an upright phone (which touches allow for).
   */
  landscape?: boolean;
  /** The canvas the place is drawn on, and one laid over it for the marks. */
  canvas: HTMLCanvasElement;
  marks: HTMLCanvasElement;
  /** Where a line of words is shown (it gets the class `on` while there are words). */
  say: HTMLElement;
  /** Where what is carried is listed, as buttons (hidden while nothing is carried). */
  bag: HTMLElement;
  /** Where the clues written down are listed, one element each, if the page shows them. */
  notebook?: HTMLElement;
  /** Puts a line of the world's words into the player's language. */
  t: (words: string) => string;
  walk?: WalkOptions;
  /** The layers of the world's ambience; places set their levels with `air`. */
  layers?: Readonly<Record<string, LayerSpec>>;
  /** The moods of the world's music by name; places choose one with `mood`. */
  moods?: Readonly<Record<string, Mood>>;
  /** The sounds effects can ask for by name. */
  sounds?: Readonly<Record<string, (kit: { music: Music }) => void>>;
  /** The version of the save's shape. Raise it when an old save could no longer be fitted. */
  saveVersion?: number;
  /**
   * When the marks over the view show: `touch` (the default) for a few seconds on arriving and
   * after a tap on nothing, `always`, or `never`.
   */
  hints?: 'touch' | 'always' | 'never';
  /**
   * Draws the game's own marks over the view, after the engine's: steam over a kettle, a glint
   * on something not yet found. Called every frame while exploring (`frame.walking` is true mid-walk).
   */
  onMarks?: (marks: CanvasRenderingContext2D, frame: MarksFrame) => void;
  /** Called on a tap in the picture that did not hit a hotspot, lamp, or sway. Return true if handled. */
  onTouch?: (at: { u: number; v: number }) => boolean;
  /** Plays when stepping or turning to another place; return true to replace default step sound. */
  onStep?: (info: { from: string; to: string; turn: boolean; seconds: number }) => boolean;
  /** Called with everything that happens, after the engine has shown it. */
  onEvents?: (events: readonly WorldEvent[]) => void;
  /** Called when a save from another device has been taken up before the visit began. */
  onSaveFound?: () => void;
  /** Per-frame lighting adjustments passed to `walk.draw`. */
  frame?: () => { bloom?: number; dust?: number; dusk?: number };
}

/** What a game's own marks are drawn with. */
export interface MarksFrame {
  /** The marks canvas's size in CSS pixels, and a hundredth of its shorter side. */
  wide: number;
  high: number;
  unit: number;
  /** Seconds since the game was opened. */
  clock: number;
  /** 0 while the view is black, 1 when it is clear: multiply every mark's alpha by it. */
  clear: number;
  /** True when the player asked for less motion. */
  still: boolean;
  /** True while walking or turning between stops. */
  walking: boolean;
}

export interface Explore {
  readonly world: World;
  readonly walk: Walk;
  readonly music: Music;
  readonly ambience: Ambience;
  readonly immersion: Immersion;
  /** True when there is a visit to carry on with. */
  readonly canResume: boolean;
  /** True from `begin` until the visit ends or `pause`. */
  readonly exploring: boolean;
  /** True when there is a previous stop on this walk to step back to. */
  readonly canBack: boolean;
  /** The place most recently left, or null when at the start of the walk. */
  readonly lastPlace: string | null;
  /** Starts a visit: afresh, or (the default) from where the last one was left. */
  begin: (fresh?: boolean) => void;
  /** Stops taking touches and lets the sound fall away, until `begin` again. */
  pause: () => void;
  /** Walks back to the previous stop along the current trail. */
  stepBack: () => boolean;
  /** Walks directly to a previously seen place (e.g. from the floor plan). */
  travel: (placeId: string) => boolean;
  /** Triggers a hotspot of the current place by id (e.g. after solving a modal puzzle). */
  trigger: (hotspotId: string, inHand?: string | null) => boolean;
  /** Shows a line of words. */
  say: (words: string) => void;
  update: (dt: number) => void;
  draw: () => void;
}

/** Seconds a line of words stays up, and the marks stay lit after a tap on nothing. */
const SAY = 4;
const HINT = 3.5;
/** Seconds a walk through a way takes, a step back, a turn, and a change of the same view. */
const WALK = 1.05;
const STEP = 0.75;
const TURN = 0.65;
const CHANGE = 0.85;
/** Seconds a door takes to slide open or shut. */
const PART = 0.7;
/** How dark the place is behind the title, before a visit begins (1 = black). */
const WAITING = 0.35;

export function explore(options: ExploreOptions): Explore | null {
  const { canvas, marks: marksEl, stage, t } = options;
  const reduceMotion = prefersReducedMotion();
  // Automated browsers get the flat view, so a replay's pixels don't depend on a graphics card;
  // #gpu in the address turns the real one on there too.
  const automated = navigator.webdriver && !location.hash.includes('gpu');
  const walk = walkView(canvas, options.stops, {
    flat: automated,
    still: reduceMotion,
    ...options.walk,
  });
  if (!walk) return null;
  const marks = context2d(marksEl);
  const slot = saveSlot(options.slug, { version: options.saveVersion ?? 1 });
  const world = createWorld(options.world, slot.load()?.data);
  const air = ambience(options.layers ?? {});
  const score = music();
  const inside = immersion(stage, options.landscape === true ? { landscape: true } : {});
  const hints = options.hints ?? 'touch';

  let exploring = false;
  let clock = 0;
  /** 1 = black, easing to 0 as the place comes up out of the dark. */
  let dark = 1;
  let darkTo = WAITING;
  /** 0 while moving, fading quickly up to 1 upon arriving so marks appear smoothly. */
  let settled = 1;
  /** The lines waiting to be said, and seconds the one showing has left. */
  const lines: string[] = [];
  let saying = 0;
  /** Seconds the marks have left to show. */
  let hinting = 0;
  /** The item in hand, and the hotspot chosen with the keyboard or hovered with a mouse. */
  let held: string | null = null;
  let chosen: string | null = null;
  let hovered: string | null = null;
  let hoveredTurn: -1 | 1 | null = null;
  /** The places whose names have been said this visit. */
  const named = new Set<string>();
  /** Rings where a finger touched. */
  const rings: { x: number; y: number; age: number }[] = [];
  const placeById = new Map(options.world.places.map((place) => [place.id, place]));
  /** Places recently left during this visit, for one-tap retracing of steps. */
  interface TrailStep {
    readonly place: string;
    readonly u?: number;
    readonly turnBack?: 1 | -1;
  }
  const MAX_TRAIL = 64;
  const trail: TrailStep[] = [];
  const pushTrail = (step: TrailStep): void => {
    trail.push(step);
    if (trail.length > MAX_TRAIL) trail.shift();
  };
  type GoEffect = Extract<Effect, { go: string }>;
  const findGoEffect = (effects: readonly Effect[] | undefined): GoEffect | undefined => {
    for (const effect of effects ?? []) {
      if ('go' in effect) return effect;
      if ('when' in effect) {
        const hit = findGoEffect(effect.then) ?? findGoEffect(effect.otherwise);
        if (hit !== undefined) return hit;
      }
    }
    return undefined;
  };
  const findGo = (effects: readonly Effect[] | undefined): string | undefined =>
    findGoEffect(effects)?.go;
  const targetName = (hotspot: Hotspot): string | undefined => {
    const id = findGo(hotspot.act);
    return id === undefined ? undefined : placeById.get(id)?.name;
  };
  const warmNearby = (): void => {
    const placeIds = new Set<string>();
    const collect = (effects: readonly Effect[] | undefined): void => {
      for (const effect of effects ?? []) {
        if ('go' in effect) placeIds.add(effect.go);
        else if ('when' in effect) {
          collect(effect.then);
          collect(effect.otherwise);
        }
      }
    };
    const here = world.place;
    for (const hotspot of here.hotspots) {
      collect(hotspot.act);
      collect(hotspot.locked);
    }
    if (here.turns?.left !== undefined) placeIds.add(here.turns.left);
    if (here.turns?.right !== undefined) placeIds.add(here.turns.right);
    const viewIds: string[] = [];
    for (const id of placeIds) {
      const target = placeById.get(id);
      if (target) viewIds.push(viewOf(target, world.state));
    }
    if (viewIds.length > 0) walk.warm(viewIds);
  };
  /** Each view's picture's width over its height, once known. */
  /**
   * Moves the doors, drawers and lids of every stop to where the world says they are. A part is
   * open while the fact of its own name holds (its name up to any '#'). Where the player stands they slide over a
   * moment; everywhere else (and all at once, with `now`) they are simply found that way.
   */
  const moveParts = (dt: number, now = false): void => {
    for (const stop of options.stops) {
      for (const part of stop.parts ?? []) {
        const fact = world.fact(part.id.split('#')[0] ?? part.id);
        const want = fact === false || fact === 0 ? 0 : 1;
        const have = walk.opened(stop.id, part.id);
        if (have === want) continue;
        const sliding = !now && stop.id === walk.here;
        const step = sliding ? dt / PART : 1;
        walk.open(
          stop.id,
          part.id,
          want > have ? Math.min(1, have + step) : Math.max(0, have - step),
        );
      }
    }
  };
  const shapes = new Map<string, number>();
  /** The stops that go the whole way round. */
  const rounds = new Set(options.stops.filter((stop) => stop.ring === true).map((stop) => stop.id));
  // Read off each picture as it loads (not `decode()`, whose moment the replay test can't wait
  // for: until a shape is known taps are measured against a guess).
  for (const stop of options.stops) {
    const image = new Image();
    const measure = (): void => {
      if (image.naturalHeight > 0) shapes.set(stop.id, image.naturalWidth / image.naturalHeight);
    };
    image.addEventListener('load', measure);
    image.src = stop.picture;
    if (image.complete) measure();
  }

  /* ---------- words, the bag and the notebook ---------- */

  const showLine = (): void => {
    const line = lines.shift();
    if (line === undefined) {
      options.say.classList.remove('on');
      saying = 0;
      return;
    }
    options.say.textContent = line;
    options.say.classList.add('on');
    saying = SAY;
  };
  const say = (words: string): void => {
    if (words === '') return;
    lines.push(t(words));
    if (saying <= 0) showLine();
  };

  const showBag = (): void => {
    const { items } = world.state;
    if (held !== null && !items.includes(held)) held = null;
    options.bag.replaceChildren(
      ...items.map((item) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `item item-${item}${item === held ? ' held' : ''}`;
        button.textContent = t(options.world.items[item] ?? item);
        button.setAttribute('aria-pressed', String(item === held));
        button.addEventListener('pointerdown', (event) => {
          event.stopPropagation();
        });
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          inside.stir();
          held = held === item ? null : item;
          beep(held === null ? 330 : 440, 0.08, 'triangle', 0.04);
          showBag();
        });
        return button;
      }),
    );
    options.bag.hidden = items.length === 0;
  };

  const showNotes = (): void => {
    if (!options.notebook) return;
    options.notebook.replaceChildren(
      ...world.state.notes.map((note) => {
        const line = document.createElement('li');
        line.textContent = t(note);
        return line;
      }),
    );
  };

  /* ---------- the place: its picture, its air, its music ---------- */

  const settle = (seconds: number): void => {
    const { place } = world;
    air.set(place.air ?? {}, seconds);
    const mood = place.mood === undefined ? undefined : options.moods?.[place.mood];
    if (mood) score.play(mood);
  };

  const save = (): void => {
    slot.save(world.snapshot(), explored(options.world, world.state));
  };

  /** Transitions the walk view and plays the matching step/turn audio. */
  const playMove = (
    prevHere: string,
    view: string,
    how: WalkHow,
    seconds: number,
    facing?: number,
  ): void => {
    if (view !== prevHere && walk.go(view, seconds, how, facing) && how !== 'dark') {
      const isTurn = typeof how === 'object' && 'turn' in how;
      if (options.onStep?.({ from: prevHere, to: view, turn: isTurn, seconds }) !== true) {
        if (isTurn) {
          // a turn on the spot: one shift of the feet
          beep(70, 0.12, 'triangle', 0.035, -20, 0.1);
        } else {
          // the soft sound of steps on the way
          const steps = Math.max(1, Math.floor(seconds / 0.45));
          for (let step = 0; step < steps; step++) {
            beep(90, 0.09, 'triangle', 0.045, -40, 0.12 + step * 0.38);
          }
        }
      }
    }
  };

  /** Shows what a touch did. */
  const show = (events: readonly WorldEvent[]): void => {
    const lookingU = walk.inPicture(0.5, 0.5)?.u;
    let how: WalkHow = 'change';
    let seconds = CHANGE;
    let moved = false;
    let facing: number | undefined;
    for (const event of events) {
      if (event.type === 'moved') {
        moved = true;
        ({ facing } = event);
        if (event.from !== event.to) {
          const turnBack: 1 | -1 | undefined =
            event.how === 'left' ? 1 : event.how === 'right' ? -1 : undefined;
          pushTrail({
            place: event.from,
            ...(lookingU === undefined ? {} : { u: lookingU }),
            ...(turnBack === undefined ? {} : { turnBack }),
          });
        }
        const { spot } = event;
        if (event.how === 'in') how = spot ? { u: spot.u, v: spot.v } : 'step';
        else if (event.how === 'left') how = { turn: -1 };
        else if (event.how === 'right') how = { turn: 1 };
        else how = event.how;
        seconds =
          event.how === 'left' || event.how === 'right'
            ? TURN
            : (event.seconds ?? (event.how === 'in' ? WALK : STEP));
      } else if (event.type === 'said') say(event.words);
      else if (event.type === 'noted') {
        say(event.words);
        showNotes();
        beep(523, 0.5, 'sine', 0.04);
        beep(784, 0.8, 'sine', 0.03, 0, 0.14);
      } else if (event.type === 'got') {
        showBag();
        beep(660, 0.4, 'sine', 0.05);
        beep(990, 0.7, 'sine', 0.035, 0, 0.12);
      } else if (event.type === 'lost') showBag();
      else if (event.type === 'sound') options.sounds?.[event.name]?.({ music: score });
      else if (event.type === 'ended') {
        exploring = false;
        darkTo = 1;
        air.hush(4);
        inside.leave();
      }
    }
    const prevHere = walk.here;
    const view = world.view;
    if (moved) playMove(prevHere, view, how, seconds, facing);
    else if (view !== prevHere) walk.go(view, seconds, how, facing);
    if (moved) {
      settle(seconds + 1.5);
      chosen = null;
      hovered = null;
      hoveredTurn = null;
      hinting = HINT + seconds;
      const { place } = world;
      // a place is named the first time it is come to
      if (place.name !== undefined && !named.has(place.id)) say(place.name);
      named.add(place.id);
      warmNearby();
      reportProgress(world.state.seen.length, options.world.places.length);
    }
    save();
    options.onEvents?.(events);
  };

  /** How far past the edge of the picture the player has dragged (the sign says which way). */
  let pushed = 0;
  /** Turns on the spot to the view on the right (1) or the left (-1), where the place has one. */
  const turnTo = (side: 1 | -1): boolean => {
    if (walk.bound !== null) return false;
    const events = world.turn(side > 0 ? 'right' : 'left');
    if (events.length === 0) return false;
    pushed = 0;
    show(events);
    return true;
  };

  const touch = (hotspot: Hotspot): void => {
    const using =
      held ??
      (hotspot.needs !== undefined && world.state.items.includes(hotspot.needs)
        ? hotspot.needs
        : null);
    const events = world.touch(hotspot.id, using);
    // used and done with: the hand is empty again
    if (hotspot.needs !== undefined && using === hotspot.needs) held = null;
    showBag();
    if (events.length > 0) show(events);
  };

  /* ---------- fingers, the mouse and keys ---------- */

  const shapeNow = (): number => shapes.get(walk.here) ?? 1.33;

  /** The hotspot under a place on the screen (0..1 across and down), if there is one. */
  const hotspotAt = (x: number, y: number): Hotspot | null => {
    const at = walk.inPicture(x, y);
    if (!at) return null;
    // things before ways: a way's reach is wide (a doorway), and whatever stands in one is what
    // the finger meant
    const here = world.hotspots();
    const isWay = (one: Hotspot): boolean => one.kind === 'go' || one.kind === 'back';
    const things = here.filter((one) => !isWay(one) && one.reach !== 0);
    const ways = here.filter(isWay).map((one) => ({ reach: 0.13, ...one }));
    // a ring joins up with itself: a spot by one end is also just past the other
    const across = rounds.has(walk.here) ? [at.u, at.u - 1, at.u + 1] : [at.u];
    for (const spots of [things, ways]) {
      for (const u of across) {
        const spot = spotAt(spots, u, at.v, shapeNow());
        if (spot) return spot;
      }
    }
    return null;
  };

  let finger: {
    id: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
    moved: boolean;
    vx: number;
    at: number;
  } | null = null;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDist = 0;
  let pinchZoom = 1;
  let lastEmptyTap: { ms: number; at: number; x: number; y: number } | null = null;

  /**
   * Where on the canvas (0..1 across and down) a place on the page is. The page may have turned
   * the stage a quarter turn to the right, for a game played sideways on an upright phone: then
   * the canvas is laid out wide but stands tall, and across it is down the page.
   */
  const onCanvas = (clientX: number, clientY: number): { x: number; y: number } => {
    const box = canvas.getBoundingClientRect();
    const x = (clientX - box.left) / box.width;
    const y = (clientY - box.top) / box.height;
    const turned = canvas.clientWidth > canvas.clientHeight !== box.width > box.height;
    return turned ? { x: y, y: 1 - x } : { x, y };
  };

  canvas.addEventListener('pointerdown', (event) => {
    unlockAudio();
    inside.stir();
    if (!exploring) return;
    walk.flick(0);
    if (event.pointerType === 'touch') {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) {
          pinchDist = Math.hypot(b.x - a.x, b.y - a.y);
          pinchZoom = walk.zoom;
        }
        finger = null;
        canvas.style.cursor = 'grab';
        return;
      }
    }
    const at = onCanvas(event.clientX, event.clientY);
    finger = {
      id: event.pointerId,
      x: at.x,
      y: at.y,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      vx: 0,
      at: clock,
    };
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' && pointers.has(event.pointerId)) {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size >= 2 && exploring && walk.bound === null) {
        const [a, b] = [...pointers.values()];
        if (a && b && pinchDist > 12) {
          const dist = Math.hypot(b.x - a.x, b.y - a.y);
          walk.setZoom(pinchZoom * (dist / pinchDist));
        }
        return;
      }
    }
    const at = onCanvas(event.clientX, event.clientY);
    if (finger?.id !== event.pointerId) {
      // a mouse with no button down: the pointer says what is under it
      if (exploring && event.pointerType === 'mouse' && walk.bound === null) {
        const under = hotspotAt(at.x, at.y);
        hovered = under && under.hidden !== true ? under.id : null;
        const { turns } = world.place;
        hoveredTurn =
          hovered === null && turns && Math.abs(at.y - 0.5) < 0.24
            ? at.x < 0.14 && turns.left !== undefined
              ? -1
              : at.x > 0.86 && turns.right !== undefined
                ? 1
                : null
            : null;
        canvas.style.cursor = hovered !== null || hoveredTurn !== null ? 'pointer' : 'grab';
      } else {
        hovered = null;
        hoveredTurn = null;
      }
      return;
    }
    if (Math.hypot(event.clientX - finger.startX, event.clientY - finger.startY) > 8) {
      finger.moved = true;
    }
    // the picture follows the finger: drag it right to see what is on the left
    if (finger.moved) {
      hovered = null;
      hoveredTurn = null;
      canvas.style.cursor = 'grabbing';
      const stepDt = Math.max(0.016, clock - finger.at);
      const zoomScale = 1 / Math.max(1, walk.zoom);
      const dx = -(at.x - finger.x) * 2.4 * zoomScale;
      const inst = (dx * 0.9) / stepDt;
      finger.vx = finger.vx * 0.45 + inst * 0.55;
      finger.at = clock;
      const over = walk.turn(dx, (at.y - finger.y) * 2.4 * zoomScale);
      // dragging on past the edge of the picture turns to the next view of the place
      pushed = over === 0 || Math.sign(over) !== Math.sign(pushed) ? over : pushed + over;
      if (Math.abs(pushed) > 0.5 && turnTo(pushed > 0 ? 1 : -1)) {
        finger = null;
        canvas.style.cursor = 'grab';
        return;
      }
    }
    finger.x = at.x;
    finger.y = at.y;
  });
  canvas.addEventListener('pointerleave', () => {
    hovered = null;
    hoveredTurn = null;
  });

  canvas.addEventListener(
    'wheel',
    (event) => {
      if (!exploring || walk.bound !== null) return;
      event.preventDefault();
      inside.stir();
      const raw = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      const clamped = Math.max(-0.35, Math.min(0.35, raw * 0.0022));
      walk.turn(clamped, 0);
    },
    { passive: false },
  );

  const tap = (clientX: number, clientY: number): void => {
    // a tap while words are up reads on
    if (saying > 0 && saying < SAY - 0.4 && lines.length > 0) showLine();
    if (walk.bound !== null) return;
    const { x, y } = onCanvas(clientX, clientY);
    rings.push({ x, y, age: 0 });
    const hotspot = hotspotAt(x, y);
    if (hotspot) {
      lastEmptyTap = null;
      touch(hotspot);
      return;
    }
    // the marks at the sides of the view turn to the place's other views
    const { turns } = world.place;
    if (turns && Math.abs(y - 0.5) < 0.24 && (x < 0.14 || x > 0.86)) {
      if (turnTo(x > 0.5 ? 1 : -1)) {
        lastEmptyTap = null;
        return;
      }
    }
    // nothing there: the place answers with its lights, whatever the touch stirred, or room detail
    hinting = HINT;
    const at = walk.inPicture(x, y);
    const stirred = at ? walk.touch(at.u, at.v) : null;
    if (stirred === 'lamp') {
      lastEmptyTap = null;
      beep(1320, 0.7, 'sine', 0.03, -30);
    } else if (stirred === 'leaves') {
      lastEmptyTap = null;
      for (let i = 0; i < 4; i++) beep(2400 + i * 310, 0.05, 'triangle', 0.012, -600, i * 0.045);
    } else if (at && options.onTouch?.(at) === true) {
      lastEmptyTap = null;
      return;
    } else {
      const nowMs = performance.now();
      if (
        lastEmptyTap !== null &&
        (nowMs - lastEmptyTap.ms < 360 || clock - lastEmptyTap.at < 0.36) &&
        Math.hypot(clientX - lastEmptyTap.x, clientY - lastEmptyTap.y) < 28
      ) {
        lastEmptyTap = null;
        const zoomingIn = walk.zoom <= 1.15;
        walk.setZoom(zoomingIn ? 1.75 : 1);
        beep(zoomingIn ? 340 : 240, 0.08, 'sine', 0.025);
        return;
      }
      lastEmptyTap = { ms: nowMs, at: clock, x: clientX, y: clientY };
      beep(180, 0.05, 'triangle', 0.02, -40);
    }
  };

  const release = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (finger?.id !== event.pointerId) return;
    const wasTap = !finger.moved && event.type === 'pointerup';
    const current = finger;
    finger = null;
    canvas.style.cursor = 'grab';
    if (
      current.moved &&
      event.type === 'pointerup' &&
      !reduceMotion &&
      clock - current.at < 0.14 &&
      Math.abs(current.vx) > 0.15
    ) {
      walk.flick(current.vx);
    }
    if (wasTap && exploring) tap(event.clientX, event.clientY);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  addEventListener('keydown', (event) => {
    if (!exploring) return;
    inside.stir();
    if (event.key === 'ArrowLeft') {
      if (walk.turn(-0.25, 0) !== 0) turnTo(-1);
    } else if (event.key === 'ArrowRight') {
      if (walk.turn(0.25, 0) !== 0) turnTo(1);
    } else if (event.key === 'ArrowUp') walk.turn(0, 0.25);
    else if (event.key === 'ArrowDown') walk.turn(0, -0.25);
    else if (event.key === '+' || event.key === '=') walk.setZoom(walk.zoom + 0.3);
    else if (event.key === '-' || event.key === '_') walk.setZoom(walk.zoom - 0.3);
    else if (event.key === '0') walk.setZoom(1);
    else if (event.key === 'Tab') {
      // Tab goes round the things that can be touched; Enter touches the one chosen
      const here = world.hotspots().filter((one) => one.reach !== 0);
      if (here.length === 0) return;
      event.preventDefault();
      const index = here.findIndex((one) => one.id === chosen);
      const next = (index + (event.shiftKey ? -1 : 1) + here.length) % here.length;
      chosen = here[index < 0 ? 0 : next]?.id ?? null;
      hinting = HINT;
    } else if (event.key === 'Enter' || event.key === ' ') {
      const hotspot = world.hotspots().find((one) => one.id === chosen);
      if (hotspot && walk.bound === null) touch(hotspot);
    }
  });

  /* ---------- the marks over the view ---------- */

  const drawMarks = (): void => {
    const wide = marksEl.clientWidth;
    const high = marksEl.clientHeight;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (marksEl.width !== Math.round(wide * ratio) || marksEl.height !== Math.round(high * ratio)) {
      marksEl.width = Math.round(wide * ratio);
      marksEl.height = Math.round(high * ratio);
    }
    marks.setTransform(ratio, 0, 0, ratio, 0, 0);
    marks.clearRect(0, 0, wide, high);
    if (!exploring) return;
    const unit = Math.min(wide, high) / 100;
    const clear = 1 - dark;
    for (const ring of rings) {
      const k = ring.age / 0.7;
      marks.strokeStyle = `rgba(255,244,214,${String(0.5 * (1 - k) * clear)})`;
      marks.lineWidth = unit * 0.4;
      marks.beginPath();
      marks.arc(ring.x * wide, ring.y * high, unit * (1 + k * 5), 0, Math.PI * 2);
      marks.stroke();
    }
    const frame: MarksFrame = {
      wide,
      high,
      unit,
      clock,
      clear,
      still: reduceMotion,
      walking: walk.bound !== null,
    };
    if (walk.bound === null) {
      const lit =
        (hints === 'never' ? 0 : hints === 'always' ? 1 : Math.min(1, hinting / 1.2)) * settled;
      const breath = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 2.2);
      const ways: { hotspot: Hotspot; x: number; y: number; nx: number; ny: number }[] = [];
      const uses: { hotspot: Hotspot; x: number; y: number; text: string }[] = [];
      for (const hotspot of world.hotspots()) {
        const picked = hotspot.id === chosen;
        if (hotspot.hidden === true && !picked) continue;
        const show = (picked ? settled : lit) * clear;
        if (show <= 0.01) continue;
        const at = walk.onScreen(hotspot.u, hotspot.v);
        if (at?.seen !== true) continue;
        const x = at.x * wide;
        const y = at.y * high;
        const isFloorBack =
          hotspot.kind === 'back' && (!rounds.has(walk.here) || hotspot.v >= 0.85);
        if (isFloorBack) {
          ways.push({ hotspot, x, y, nx: at.x, ny: at.y });
          // the way back: a small mark pointing down, out of the picture
          const arm = unit * 2.2;
          marks.strokeStyle = `rgba(255,240,205,${String((0.4 + breath * 0.2) * show)})`;
          marks.lineWidth = unit * 0.5;
          marks.beginPath();
          marks.moveTo(x - arm, y - arm * 0.5);
          marks.lineTo(x, y + arm * 0.5);
          marks.lineTo(x + arm, y - arm * 0.5);
          marks.stroke();
        } else if (hotspot.kind === 'go' || hotspot.kind === 'back') {
          ways.push({ hotspot, x, y, nx: at.x, ny: at.y });
          const size = unit * (3.2 + breath * 0.8);
          const glow = marks.createRadialGradient(x, y, 0, x, y, size * 2.4);
          glow.addColorStop(0, `rgba(255,236,190,${String(0.5 * show)})`);
          glow.addColorStop(0.35, `rgba(255,214,150,${String(0.2 * show)})`);
          glow.addColorStop(1, 'rgba(255,214,150,0)');
          marks.fillStyle = glow;
          marks.beginPath();
          marks.arc(x, y, size * 2.4, 0, Math.PI * 2);
          marks.fill();
          marks.strokeStyle = `rgba(255,240,205,${String((0.55 + breath * 0.3) * show)})`;
          marks.lineWidth = unit * 0.45;
          marks.beginPath();
          marks.arc(x, y, size, 0, Math.PI * 2);
          marks.stroke();
        } else if (hotspot.kind === 'use') {
          if (hotspot.label !== undefined) {
            uses.push({ hotspot, x, y, text: hotspot.label });
          }
          const active = picked || hotspot.id === hovered;
          const soft = hotspot.quiet === true && !active;
          if (soft) {
            // already open: a softer hollow warm-amber diamond that invites shutting on hover
            const size = unit * (1.85 + breath * 0.35);
            const glow = marks.createRadialGradient(x, y, 0, x, y, size * 1.9);
            glow.addColorStop(0, `rgba(255,208,110,${String(0.22 * show)})`);
            glow.addColorStop(1, 'rgba(242,168,72,0)');
            marks.fillStyle = glow;
            marks.beginPath();
            marks.arc(x, y, size * 1.9, 0, Math.PI * 2);
            marks.fill();
            marks.strokeStyle = `rgba(255,220,138,${String((0.48 + breath * 0.16) * show)})`;
            marks.lineWidth = unit * 0.4;
            marks.beginPath();
            marks.moveTo(x, y - size);
            marks.lineTo(x + size, y);
            marks.lineTo(x, y + size);
            marks.lineTo(x - size, y);
            marks.closePath();
            marks.stroke();
          } else {
            // something you can slide, lift, or open: a warm amber diamond
            const keen = held !== null || active ? 1.25 : 1;
            const size = unit * (2.5 + breath * 0.6) * keen;
            const glow = marks.createRadialGradient(x, y, 0, x, y, size * 2.2);
            glow.addColorStop(0, `rgba(255,208,110,${String(0.45 * show)})`);
            glow.addColorStop(0.45, `rgba(242,168,72,${String(0.18 * show)})`);
            glow.addColorStop(1, 'rgba(242,168,72,0)');
            marks.fillStyle = glow;
            marks.beginPath();
            marks.arc(x, y, size * 2.2, 0, Math.PI * 2);
            marks.fill();
            marks.strokeStyle = `rgba(255,220,138,${String((0.68 + breath * 0.25) * show)})`;
            marks.lineWidth = unit * 0.45;
            marks.beginPath();
            marks.moveTo(x, y - size);
            marks.lineTo(x + size, y);
            marks.lineTo(x, y + size);
            marks.lineTo(x - size, y);
            marks.closePath();
            marks.stroke();
            marks.fillStyle = `rgba(255,244,205,${String(0.85 * show)})`;
            marks.beginPath();
            marks.arc(x, y, unit * 0.65, 0, Math.PI * 2);
            marks.fill();
          }
        } else {
          // something to look at or take: a glint
          const arm = unit * (1.6 + breath * 1.2);
          marks.strokeStyle = `rgba(255,255,240,${String(0.75 * show)})`;
          marks.lineWidth = unit * 0.35;
          marks.beginPath();
          marks.moveTo(x - arm, y);
          marks.lineTo(x + arm, y);
          marks.moveTo(x, y - arm);
          marks.lineTo(x, y + arm);
          marks.stroke();
        }
        if (picked) {
          marks.strokeStyle = `rgba(255,255,255,${String(0.9 * clear)})`;
          marks.lineWidth = unit * 0.3;
          marks.strokeRect(x - unit * 5, y - unit * 5, unit * 10, unit * 10);
        }
      }
      // quiet destination pill for the focused doorway (or action label for a focused use mark)
      let focusedWay =
        ways.find((one) => one.hotspot.id === chosen) ??
        ways.find((one) => one.hotspot.id === hovered);
      const focusedUse = focusedWay
        ? undefined
        : (uses.find((one) => one.hotspot.id === chosen) ??
          uses.find((one) => one.hotspot.id === hovered));
      if (!focusedWay && !focusedUse && lit > 0.01) {
        let bestDist = 0.22;
        for (const way of ways) {
          const dist = Math.hypot(way.nx - 0.5, (way.ny - 0.5) * 0.55);
          if (dist <= bestDist) {
            bestDist = dist;
            focusedWay = way;
          }
        }
      }
      const pill = focusedWay
        ? (() => {
            const dest = targetName(focusedWay.hotspot);
            return dest === undefined
              ? null
              : { hotspot: focusedWay.hotspot, x: focusedWay.x, y: focusedWay.y, text: dest };
          })()
        : focusedUse
          ? { hotspot: focusedUse.hotspot, x: focusedUse.x, y: focusedUse.y, text: focusedUse.text }
          : null;
      if (pill) {
        const text = t(pill.text);
        const fontPx = Math.max(10, Math.round(unit * 3.1));
        marks.save();
        marks.font = `${String(fontPx)}px "DotGothic16", "Press Start 2P", monospace`;
        const padX = unit * 2.1;
        const pillW = marks.measureText(text).width + padX * 2;
        const pillH = unit * 5.2;
        const lx = Math.max(unit * 2 + pillW / 2, Math.min(wide - unit * 2 - pillW / 2, pill.x));
        const above = pill.y + unit * 6.2 + pillH > high - unit * 10;
        const ly = above ? Math.max(unit * 2, pill.y - unit * 4.5 - pillH) : pill.y + unit * 6.2;
        const alpha =
          (pill.hotspot.id === chosen || pill.hotspot.id === hovered ? settled : lit) * clear;
        marks.globalAlpha = Math.min(1, alpha);
        marks.fillStyle = 'rgba(14,10,8,0.8)';
        marks.strokeStyle = 'rgba(243,231,207,0.45)';
        marks.lineWidth = Math.max(1, unit * 0.25);
        marks.fillRect(lx - pillW / 2, ly, pillW, pillH);
        marks.strokeRect(lx - pillW / 2, ly, pillW, pillH);
        marks.fillStyle = '#f3e7cf';
        marks.textAlign = 'center';
        marks.textBaseline = 'middle';
        marks.fillText(text, lx, ly + pillH / 2);
        marks.restore();
      }
      // where the place has more to see to the left and right, a mark at each side of the view
      const { turns } = world.place;
      if (turns && lit > 0.01) {
        const arm = unit * 2.2;
        for (const side of [-1, 1] as const) {
          if ((side < 0 ? turns.left : turns.right) === undefined) continue;
          const hot = hoveredTurn === side;
          const x = wide / 2 + side * (wide / 2 - unit * 5 - (hot ? 0 : breath * unit * 0.6));
          marks.strokeStyle = `rgba(255,240,205,${String((hot ? 0.95 : 0.4 + breath * 0.25) * (hot ? settled : lit) * clear)})`;
          marks.lineWidth = unit * (hot ? 0.65 : 0.5);
          marks.beginPath();
          marks.moveTo(x - side * arm * 0.5, high / 2 - arm);
          marks.lineTo(x + side * arm * 0.5, high / 2);
          marks.lineTo(x - side * arm * 0.5, high / 2 + arm);
          marks.stroke();
        }
        if (hoveredTurn !== null && !pill) {
          const destId = hoveredTurn < 0 ? turns.left : turns.right;
          const destName = destId === undefined ? undefined : placeById.get(destId)?.name;
          if (destName !== undefined) {
            const text = t(destName);
            const fontPx = Math.max(10, Math.round(unit * 3.1));
            marks.save();
            marks.font = `${String(fontPx)}px "DotGothic16", "Press Start 2P", monospace`;
            const padX = unit * 2.1;
            const pillW = marks.measureText(text).width + padX * 2;
            const pillH = unit * 5.2;
            const lx =
              hoveredTurn < 0
                ? Math.max(unit * 2 + pillW / 2, unit * 8 + pillW / 2)
                : Math.min(wide - unit * 2 - pillW / 2, wide - unit * 8 - pillW / 2);
            const ly = high / 2 - pillH / 2;
            marks.globalAlpha = Math.min(1, settled * clear);
            marks.fillStyle = 'rgba(14,10,8,0.8)';
            marks.strokeStyle = 'rgba(243,231,207,0.45)';
            marks.lineWidth = Math.max(1, unit * 0.25);
            marks.fillRect(lx - pillW / 2, ly, pillW, pillH);
            marks.strokeRect(lx - pillW / 2, ly, pillW, pillH);
            marks.fillStyle = '#f3e7cf';
            marks.textAlign = 'center';
            marks.textBaseline = 'middle';
            marks.fillText(text, lx, ly + pillH / 2);
            marks.restore();
          }
        }
      }
    }
    options.onMarks?.(marks, frame);
  };

  /* ---------- another device's save ---------- */

  void slot.sync().then((found) => {
    // only before the visit begins: nobody should be moved from where they stand
    if (!found || exploring || !world.restore(found.data)) return;
    walk.place(world.view);
    options.onSaveFound?.();
  });

  walk.place(world.view);
  showBag();
  showNotes();

  return {
    world,
    walk,
    music: score,
    ambience: air,
    immersion: inside,
    get canResume() {
      const { state } = world;
      return state.ended === null && (state.moves > 0 || state.seen.length > 1);
    },
    get exploring() {
      return exploring;
    },
    get canBack() {
      return trail.length > 0;
    },
    get lastPlace() {
      return trail[trail.length - 1]?.place ?? null;
    },
    say,
    begin: (fresh = false) => {
      if (fresh || world.state.ended !== null) {
        world.reset();
        trail.length = 0;
        save();
      }
      exploring = true;
      held = null;
      chosen = null;
      settled = 1;
      lines.length = 0;
      showLine();
      dark = 1;
      darkTo = 0;
      hinting = HINT + 1.5;
      walk.place(world.view);
      warmNearby();
      moveParts(0, true);
      showBag();
      showNotes();
      inside.enter();
      settle(3);
      named.clear();
      for (const id of world.state.seen) named.add(id);
      const { name } = world.place;
      if (name !== undefined) say(name);
    },
    pause: () => {
      exploring = false;
      finger = null;
      pointers.clear();
      pinchDist = 0;
      darkTo = WAITING;
      air.hush(1.5);
      score.stop(2);
      inside.leave();
      slot.flush();
    },
    stepBack: () => {
      if (!exploring || trail.length === 0) return false;
      if (walk.bound !== null) walk.place(walk.bound);
      let prev = trail.pop();
      while (prev !== undefined && (prev.place === world.state.at || !placeById.has(prev.place))) {
        prev = trail.pop();
      }
      if (prev === undefined) return false;
      const fromPlace = world.state.at;
      const prevHere = walk.here;
      const directSpot = world.place.hotspots.find(
        (spot) => findGoEffect(spot.act)?.go === prev.place,
      );
      const directGo = directSpot ? findGoEffect(directSpot.act) : undefined;
      const destPlace = placeById.get(prev.place);
      const reverseSpot = destPlace?.hotspots.find(
        (spot) => findGoEffect(spot.act)?.go === fromPlace,
      );
      const next = world.snapshot();
      next.at = prev.place;
      next.moves += 1;
      if (!world.restore(next)) return false;
      const view = world.view;
      const isTurn = prev.turnBack !== undefined;
      const adjacent = isTurn || directSpot !== undefined || reverseSpot !== undefined;
      const how: WalkHow =
        prev.turnBack !== undefined ? { turn: prev.turnBack } : adjacent ? 'step' : 'dark';
      const seconds = isTurn ? TURN : STEP;
      const facing =
        !rounds.has(view) || isTurn
          ? undefined
          : (directGo?.facing ?? (reverseSpot !== undefined ? (reverseSpot.u + 0.5) % 1 : prev.u));
      playMove(prevHere, view, how, seconds, facing);
      inside.stir();
      lines.length = 0;
      showLine();
      settle(seconds + 1.5);
      chosen = null;
      hovered = null;
      hoveredTurn = null;
      hinting = HINT + seconds;
      warmNearby();
      moveParts(0, true);
      save();
      const movedHow: Passage =
        prev.turnBack === -1 ? 'left' : prev.turnBack === 1 ? 'right' : adjacent ? 'step' : 'dark';
      options.onEvents?.([
        { type: 'moved', from: fromPlace, to: prev.place, how: movedHow, seconds },
      ]);
      return true;
    },
    travel: (placeId) => {
      if (
        !exploring ||
        placeId === world.state.at ||
        !world.state.seen.includes(placeId) ||
        !placeById.has(placeId)
      ) {
        return false;
      }
      if (walk.bound !== null) walk.place(walk.bound);
      const prevPlace = world.state.at;
      const prevU = walk.inPicture(0.5, 0.5)?.u;
      const prevHere = walk.here;
      const next = world.snapshot();
      next.at = placeId;
      if (!world.restore(next)) return false;
      pushTrail({ place: prevPlace, ...(prevU === undefined ? {} : { u: prevU }) });
      const view = world.view;
      if (view !== prevHere) walk.go(view, 0.75, 'dark');
      inside.stir();
      lines.length = 0;
      showLine();
      settle(2);
      chosen = null;
      hovered = null;
      hoveredTurn = null;
      hinting = HINT + 0.75;
      warmNearby();
      moveParts(0, true);
      save();
      const { name } = world.place;
      if (name !== undefined) say(name);
      options.onEvents?.([
        { type: 'moved', from: prevHere, to: placeId, how: 'dark', seconds: 0.75 },
      ]);
      return true;
    },
    trigger: (hotspotId, inHand) => {
      if (!exploring) return false;
      const hotspot = world.hotspots().find((one) => one.id === hotspotId);
      if (!hotspot) return false;
      const using =
        inHand !== undefined
          ? inHand
          : (held ??
            (hotspot.needs !== undefined && world.state.items.includes(hotspot.needs)
              ? hotspot.needs
              : null));
      const events = world.touch(hotspot.id, using);
      if (hotspot.needs !== undefined && using === hotspot.needs) held = null;
      showBag();
      if (events.length > 0) show(events);
      return events.length > 0;
    },
    update: (dt) => {
      clock += dt;
      walk.update(dt);
      moveParts(dt);
      inside.update(dt);
      if (walk.bound !== null) settled = 0;
      else settled = reduceMotion ? 1 : Math.min(1, settled + dt / 0.25);
      for (const ring of rings) ring.age += dt;
      while (rings[0] && rings[0].age > 0.7) rings.shift();
      if (saying > 0) {
        saying -= dt;
        if (saying <= 0) showLine();
      }
      if (hinting > 0 && walk.bound === null) hinting = Math.max(0, hinting - dt);
      const pace = darkTo > dark ? 2.5 : 1.8;
      dark += Math.max(-dt / pace, Math.min(dt / pace, darkTo - dark));
    },
    draw: () => {
      const frame = options.frame?.();
      walk.draw(clock, {
        dark,
        bloom: frame?.bloom ?? 0.7,
        dust: frame?.dust ?? 0.5,
        ...(frame?.dusk === undefined ? {} : { dusk: frame.dusk }),
      });
      drawMarks();
    },
  };
}
