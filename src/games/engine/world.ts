/**
 * A world to explore: places, the things in them that can be touched, what the player carries
 * and everything they have changed, for games where you wander, look closely and work things out.
 *
 * A world is a set of places. Each place shows a view (one of the walk view's stops, see
 * walk.ts) and has hotspots: a way on, a thing to pick up, a lever, a door that wants a key.
 * What a hotspot does is written as data: conditions over the world's state (`when`) and
 * effects that change it (`act`). Nothing here draws or makes a sound. Touching a hotspot gives
 * back a list of what happened (`WorldEvent`s), and the game shows and plays those; explore.ts
 * does that for a game drawn by the walk view.
 *
 * The state is plain data (`WorldState`), so it can be saved, sent to another device and put
 * back (save.ts). What a place looks like follows from the state, never the other way round: a
 * lantern that has been lit is lit when the player comes back next week on another phone.
 */

/** What a fact about the world can be: a switch, a count, or a word (which way a dial points). */
export type Fact = boolean | number | string;

/** Everything about a visit that is kept. */
export interface WorldState {
  /** The place the player is at. */
  at: string;
  /** The facts that have been set, by name. One never set reads as false. */
  facts: Record<string, Fact>;
  /** What the player carries, in the order it was picked up. */
  items: string[];
  /** The places the player has been, in the order they were first reached. */
  seen: string[];
  /** What the player has written down: clues, in the order they were found. */
  notes: string[];
  /** How many hotspots have been touched, for a game that scores a short visit. */
  moves: number;
  /** The ending reached, if one has been. */
  ended: string | null;
}

/**
 * Something that is or isn't so in the world as it stands.
 * - a name: that fact is set and not false, 0 or ''. `!name` is the opposite.
 * - `fact` with `is`, `not`, `atLeast` or `below`: that fact, compared.
 * - `has`: the player carries that item. `seen`: the player has been to that place.
 * - `all`, `any`, `not`: of other conditions.
 */
export type Condition =
  | string
  | { fact: string; is?: Fact; not?: Fact; atLeast?: number; below?: number }
  | { has: string }
  | { seen: string }
  | { all: readonly Condition[] }
  | { any: readonly Condition[] }
  | { not: Condition };

/** How the view gets to another place: the walk view's ways of walking (walk.ts). */
export type Passage = 'step' | 'dark' | 'in' | 'left' | 'right';

/**
 * Something a hotspot does.
 * - `set` a fact (to `to`, or true), `toggle` it, or `add` to a count (`by`, default 1; with
 *   `wrap` the count goes round: a dial with `wrap: 4` reads 0, 1, 2, 3, 0...).
 * - `give` or `take` an item.
 * - `go` to a place, by `how` (default: in through the hotspot that was touched). `facing` is
 *   where across the picture (0..1) to arrive looking, where the place is a ring to turn in.
 * - `say` a line to the player, `note` a clue in their notebook (once), play a `sound`.
 * - `end` the visit, with the name of the ending.
 * - `when`: only if a condition holds, with `otherwise` for when it does not.
 */
export type Effect =
  | { set: string; to?: Fact }
  | { toggle: string }
  | { add: string; by?: number; wrap?: number }
  | { give: string }
  | { take: string }
  | { go: string; how?: Passage; seconds?: number; facing?: number }
  | { say: string }
  | { note: string }
  | { sound: string }
  | { end: string }
  | { when: Condition; then: readonly Effect[]; otherwise?: readonly Effect[] };

/** What a hotspot is, which decides the mark drawn on it and the cursor over it. */
export type HotspotKind = 'go' | 'back' | 'look' | 'take' | 'use';

/** A place in a view that can be touched. */
export interface Hotspot {
  id: string;
  /** Where it is in the place's picture, 0..1 across and down. */
  u: number;
  v: number;
  /** How close a touch must be, as a share of the picture's width. Default 0.09. */
  reach?: number;
  kind: HotspotKind;
  /** It is only there while this holds. */
  when?: Condition;
  /**
   * The item that must be in hand (chosen from what is carried) for `act` to happen. Touched
   * with anything else, or nothing, `locked` happens instead.
   */
  needs?: string;
  act: readonly Effect[];
  locked?: readonly Effect[];
  /** No mark is ever drawn on it: something to be found by looking. */
  hidden?: boolean;
  /** Drawn more softly until hovered or chosen (e.g. closing something already opened). */
  quiet?: boolean;
  /** Short action hint shown on hover or keyboard focus, translated through `t`. */
  label?: string;
}

/** One of the pictures a place can show, and when. The first whose `when` holds is shown. */
export interface ViewChoice {
  view: string;
  when?: Condition;
}

export interface Place {
  id: string;
  /** What it is called, said on arriving. */
  name?: string;
  /** The stop of the walk view that shows it, or several to choose from by the state. */
  view: string | readonly ViewChoice[];
  hotspots: readonly Hotspot[];
  /**
   * The places that look left and right from where this one stands: the player turns to them
   * on the spot, by dragging on past the edge of the view. A room seen in two pictures has each
   * as the other's left and right.
   */
  turns?: { left?: string; right?: string };
  /** What happens on arriving (every time: guard it with `when` for once only). */
  enter?: readonly Effect[];
  /** The sound of the place: how loud each layer of the ambience is (ambience.ts). */
  air?: Readonly<Record<string, number>>;
  /** The mood of the music here (music.ts). */
  mood?: string;
}

export interface WorldDef {
  /** Where a new visit begins. */
  start: string;
  places: readonly Place[];
  /** The things that can be carried, and what each is called. */
  items: Readonly<Record<string, string>>;
  /** The facts as they are at the start (anything not here starts false). */
  facts?: Readonly<Record<string, Fact>>;
}

/** Something that happened, for the game to show or play. */
export type WorldEvent =
  | {
      type: 'moved';
      from: string;
      to: string;
      how: Passage;
      seconds?: number;
      spot?: Hotspot;
      facing?: number;
    }
  | { type: 'view'; place: string; view: string }
  | { type: 'said'; words: string }
  | { type: 'noted'; words: string }
  | { type: 'got'; item: string }
  | { type: 'lost'; item: string }
  | { type: 'fact'; name: string; value: Fact }
  | { type: 'sound'; name: string }
  | { type: 'ended'; ending: string };

export interface World {
  readonly def: WorldDef;
  /** The state as it stands. Treat it as read-only: change it through `touch` and `restore`. */
  readonly state: WorldState;
  /** The place the player is at. */
  readonly place: Place;
  /** The view the place shows just now. */
  readonly view: string;
  /** The hotspots that are there just now. */
  hotspots: () => readonly Hotspot[];
  /** Whether a condition holds just now. */
  holds: (condition: Condition | undefined) => boolean;
  /** A fact's value (false if never set). */
  fact: (name: string) => Fact;
  /**
   * Touches a hotspot of the place the player is at, with `inHand` (an item they carry) or
   * nothing. Gives back what happened: nothing if there is no such hotspot there just now.
   */
  touch: (hotspot: string, inHand?: string | null) => WorldEvent[];
  /**
   * Turns on the spot to the place on the `left` or `right`, if the place has one. Gives back
   * what happened (nothing if there is nowhere to turn to).
   */
  turn: (side: 'left' | 'right') => WorldEvent[];
  /**
   * Sets a fact from outside the world's own rules: something the game keeps count of itself
   * and wants saved with the rest (the seconds a visit has taken).
   */
  set: (name: string, value: Fact) => void;
  /** A copy of the state, to keep. */
  snapshot: () => WorldState;
  /**
   * Puts a kept state back. Anything in it that this world no longer has (a place that was
   * taken out, an item renamed) is dropped rather than trusted. False, and nothing changes, if
   * `kept` isn't a state at all.
   */
  restore: (kept: unknown) => boolean;
  /** Begins again from the start. */
  reset: () => void;
  /** Calls `listener` with what happened after every touch that did something. */
  watch: (listener: (events: readonly WorldEvent[]) => void) => () => void;
}

/** The most effects one touch may set off: a world whose effects go round in a ring stops here. */
const MAX_EFFECTS = 200;

function truthy(value: Fact | undefined): boolean {
  return value !== undefined && value !== false && value !== 0 && value !== '';
}

/** Whether `condition` holds in `state`. No condition always holds. */
export function holds(state: WorldState, condition: Condition | undefined): boolean {
  if (condition === undefined) return true;
  if (typeof condition === 'string') {
    return condition.startsWith('!')
      ? !truthy(state.facts[condition.slice(1)])
      : truthy(state.facts[condition]);
  }
  if ('all' in condition) return condition.all.every((one) => holds(state, one));
  if ('any' in condition) return condition.any.some((one) => holds(state, one));
  if ('not' in condition && !('fact' in condition)) return !holds(state, condition.not);
  if ('has' in condition) return state.items.includes(condition.has);
  if ('seen' in condition) return state.seen.includes(condition.seen);
  const value = state.facts[condition.fact] ?? false;
  if (condition.is !== undefined && value !== condition.is) return false;
  if (condition.not !== undefined && value === condition.not) return false;
  const count = typeof value === 'number' ? value : 0;
  if (condition.atLeast !== undefined && count < condition.atLeast) return false;
  if (condition.below !== undefined && count >= condition.below) return false;
  // with nothing to compare against, the fact only has to be set
  const compared =
    condition.is !== undefined ||
    condition.not !== undefined ||
    condition.atLeast !== undefined ||
    condition.below !== undefined;
  return compared || truthy(value);
}

/** The view `place` shows in `state`: the first choice that holds, else the last one. */
export function viewOf(place: Place, state: WorldState): string {
  if (typeof place.view === 'string') return place.view;
  const chosen = place.view.find((choice) => holds(state, choice.when));
  return (chosen ?? place.view[place.view.length - 1])?.view ?? '';
}

/** A new visit's state. */
export function freshState(def: WorldDef): WorldState {
  return {
    at: def.start,
    facts: { ...def.facts },
    items: [],
    seen: [def.start],
    notes: [],
    moves: 0,
    ended: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : [];
}

/**
 * A state read back from somewhere it was kept (the device, the arcade's server), fitted to the
 * world as it is now. Null if it isn't a state. It may have been made by an older version of the
 * game or edited by hand, so nothing in it is taken on trust: places and items the world doesn't
 * have are dropped, and a visit left at a place that is gone begins again from the start (with
 * what was carried and done kept).
 */
export function fitState(def: WorldDef, kept: unknown): WorldState | null {
  if (!isRecord(kept) || typeof kept['at'] !== 'string') return null;
  const places = new Set(def.places.map((place) => place.id));
  const fresh = freshState(def);
  const facts: Record<string, Fact> = { ...fresh.facts };
  if (isRecord(kept['facts'])) {
    for (const [name, value] of Object.entries(kept['facts'])) {
      if (typeof value === 'boolean' || typeof value === 'string') facts[name] = value;
      else if (typeof value === 'number' && Number.isFinite(value)) facts[name] = value;
    }
  }
  const at = places.has(kept['at']) ? kept['at'] : def.start;
  const seen = [...new Set(strings(kept['seen']).filter((id) => places.has(id)))];
  if (!seen.includes(at)) seen.push(at);
  const moves = kept['moves'];
  const ended = kept['ended'];
  return {
    at,
    facts,
    items: [...new Set(strings(kept['items']).filter((item) => item in def.items))],
    seen,
    notes: [...new Set(strings(kept['notes']))],
    moves: typeof moves === 'number' && Number.isFinite(moves) && moves >= 0 ? moves : 0,
    ended: typeof ended === 'string' ? ended : null,
  };
}

/** How many of the world's places a state has been to, as 0..1: how far through a visit is. */
export function explored(def: WorldDef, state: WorldState): number {
  return def.places.length === 0 ? 0 : state.seen.length / def.places.length;
}

export function createWorld(def: WorldDef, kept?: unknown): World {
  const places = new Map(def.places.map((place) => [place.id, place]));
  const startPlace = places.get(def.start);
  if (!startPlace) throw new Error(`the world starts at "${def.start}", which is not a place`);
  let state = fitState(def, kept) ?? freshState(def);
  const listeners = new Set<(events: readonly WorldEvent[]) => void>();

  const placeNow = (): Place => places.get(state.at) ?? startPlace;

  /** Does `effects` in order, adding what happened to `out`. `budget` counts down to a stop. */
  function run(
    effects: readonly Effect[],
    out: WorldEvent[],
    spot: Hotspot | undefined,
    budget: { left: number },
  ): void {
    for (const effect of effects) {
      if (budget.left <= 0 || state.ended !== null) return;
      budget.left -= 1;
      if ('when' in effect) {
        const branch = holds(state, effect.when) ? effect.then : (effect.otherwise ?? []);
        run(branch, out, spot, budget);
      } else if ('set' in effect) {
        const value = effect.to ?? true;
        if (state.facts[effect.set] === value) continue;
        state.facts[effect.set] = value;
        out.push({ type: 'fact', name: effect.set, value });
      } else if ('toggle' in effect) {
        const value = !truthy(state.facts[effect.toggle]);
        state.facts[effect.toggle] = value;
        out.push({ type: 'fact', name: effect.toggle, value });
      } else if ('add' in effect) {
        const before = state.facts[effect.add];
        let value = (typeof before === 'number' ? before : 0) + (effect.by ?? 1);
        if (effect.wrap !== undefined && effect.wrap > 0) {
          value = ((value % effect.wrap) + effect.wrap) % effect.wrap;
        }
        state.facts[effect.add] = value;
        out.push({ type: 'fact', name: effect.add, value });
      } else if ('give' in effect) {
        if (!(effect.give in def.items) || state.items.includes(effect.give)) continue;
        state.items.push(effect.give);
        out.push({ type: 'got', item: effect.give });
      } else if ('take' in effect) {
        const index = state.items.indexOf(effect.take);
        if (index < 0) continue;
        state.items.splice(index, 1);
        out.push({ type: 'lost', item: effect.take });
      } else if ('go' in effect) {
        const to = places.get(effect.go);
        if (!to || to.id === state.at) continue;
        const from = state.at;
        state.at = to.id;
        if (!state.seen.includes(to.id)) state.seen.push(to.id);
        out.push({
          type: 'moved',
          from,
          to: to.id,
          how: effect.how ?? (spot ? 'in' : 'dark'),
          ...(effect.seconds === undefined ? {} : { seconds: effect.seconds }),
          ...(effect.facing === undefined ? {} : { facing: effect.facing }),
          ...(spot ? { spot } : {}),
        });
        if (to.enter) run(to.enter, out, undefined, budget);
      } else if ('say' in effect) {
        out.push({ type: 'said', words: effect.say });
      } else if ('note' in effect) {
        if (state.notes.includes(effect.note)) continue;
        state.notes.push(effect.note);
        out.push({ type: 'noted', words: effect.note });
      } else if ('sound' in effect) {
        out.push({ type: 'sound', name: effect.sound });
      } else {
        state.ended = effect.end;
        out.push({ type: 'ended', ending: effect.end });
      }
    }
  }

  const activeHotspots = (): Hotspot[] =>
    placeNow().hotspots.filter((hotspot) => holds(state, hotspot.when));

  return {
    def,
    get state() {
      return state;
    },
    get place() {
      return placeNow();
    },
    get view() {
      return viewOf(placeNow(), state);
    },
    hotspots: activeHotspots,
    holds: (condition) => holds(state, condition),
    fact: (name) => state.facts[name] ?? false,
    touch: (id, inHand = null) => {
      if (state.ended !== null) return [];
      const hotspot = activeHotspots().find((one) => one.id === id);
      if (!hotspot) return [];
      const before = { place: state.at, view: viewOf(placeNow(), state) };
      const open =
        hotspot.needs === undefined ||
        (inHand === hotspot.needs && state.items.includes(hotspot.needs));
      const events: WorldEvent[] = [];
      state.moves += 1;
      run(open ? hotspot.act : (hotspot.locked ?? []), events, hotspot, { left: MAX_EFFECTS });
      // the place is where it was but no longer looks as it did: a lamp lit, a door opened
      const view = viewOf(placeNow(), state);
      if (state.at === before.place && view !== before.view) {
        events.push({ type: 'view', place: state.at, view });
      }
      if (events.length > 0) for (const listener of listeners) listener(events);
      return events;
    },
    turn: (side) => {
      const to = placeNow().turns?.[side];
      if (state.ended !== null || to === undefined) return [];
      const events: WorldEvent[] = [];
      run([{ go: to, how: side, seconds: 1.1 }], events, undefined, { left: MAX_EFFECTS });
      if (events.length > 0) for (const listener of listeners) listener(events);
      return events;
    },
    set: (name, value) => {
      state.facts[name] = value;
    },
    snapshot: () => structuredClone(state),
    restore: (saved) => {
      const fitted = fitState(def, saved);
      if (!fitted) return false;
      state = fitted;
      return true;
    },
    reset: () => {
      state = freshState(def);
    },
    watch: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/* ---------- checking a world before anyone plays it ---------- */

function conditionsOf(condition: Condition | undefined): Condition[] {
  if (condition === undefined || typeof condition === 'string') {
    return condition === undefined ? [] : [condition];
  }
  if ('all' in condition) return [condition, ...condition.all.flatMap(conditionsOf)];
  if ('any' in condition) return [condition, ...condition.any.flatMap(conditionsOf)];
  if ('not' in condition && !('fact' in condition))
    return [condition, ...conditionsOf(condition.not)];
  return [condition];
}

function effectsOf(effects: readonly Effect[] | undefined): Effect[] {
  return (effects ?? []).flatMap((effect) =>
    'when' in effect
      ? [effect, ...effectsOf(effect.then), ...effectsOf(effect.otherwise)]
      : [effect],
  );
}

/**
 * What is wrong with a world as written, as a list of plain sentences (empty when nothing is):
 * ways that lead to places that don't exist, places nobody can get to, items that are needed
 * but never given, views the walk view has no stop for, two hotspots with one name. Run it in
 * the game's test, so a typo in a place's name is found there and not by a player at a door
 * that does nothing.
 *
 * `views`, when given, is every stop the walk view has.
 */
export function checkWorld(def: WorldDef, views?: readonly string[]): string[] {
  const problems: string[] = [];
  const places = new Map<string, Place>();
  for (const place of def.places) {
    if (places.has(place.id)) problems.push(`two places are called "${place.id}"`);
    places.set(place.id, place);
  }
  if (!places.has(def.start)) problems.push(`the start "${def.start}" is not a place`);
  const known = views ? new Set(views) : null;
  const given = new Set<string>();
  const needed = new Map<string, string>();
  const ways = new Map<string, Set<string>>();
  let ends = false;

  for (const place of def.places) {
    const where = `place "${place.id}"`;
    const choices = typeof place.view === 'string' ? [{ view: place.view }] : place.view;
    if (choices.length === 0) problems.push(`${where} has no view`);
    for (const choice of choices) {
      if (known && !known.has(choice.view)) {
        problems.push(`${where} shows "${choice.view}", which is not a stop`);
      }
    }
    const ids = new Set<string>();
    const leads = new Set<string>();
    ways.set(place.id, leads);
    for (const [side, to] of Object.entries(place.turns ?? {})) {
      if (def.places.some((one) => one.id === to)) leads.add(to);
      else problems.push(`${where} turns ${side} to "${to}", which is not a place`);
    }
    const all: { what: string; effects: Effect[]; conditions: Condition[] }[] = [
      { what: `${where} on entering`, effects: effectsOf(place.enter), conditions: [] },
    ];
    for (const hotspot of place.hotspots) {
      const what = `hotspot "${hotspot.id}" of ${where}`;
      if (ids.has(hotspot.id)) problems.push(`${where} has two hotspots called "${hotspot.id}"`);
      ids.add(hotspot.id);
      if (!(hotspot.u >= 0 && hotspot.u <= 1 && hotspot.v >= 0 && hotspot.v <= 1)) {
        problems.push(`${what} is outside the picture`);
      }
      if (hotspot.needs !== undefined) {
        needed.set(hotspot.needs, what);
        if ((hotspot.locked?.length ?? 0) === 0) {
          problems.push(`${what} needs "${hotspot.needs}" but says nothing without it`);
        }
      }
      all.push({
        what,
        effects: [...effectsOf(hotspot.act), ...effectsOf(hotspot.locked)],
        conditions: conditionsOf(hotspot.when),
      });
    }
    for (const { what, effects, conditions } of all) {
      const asked = [
        ...conditions,
        ...effects.flatMap((effect) => ('when' in effect ? conditionsOf(effect.when) : [])),
      ];
      for (const condition of asked) {
        if (typeof condition === 'string') continue;
        if ('has' in condition && !(condition.has in def.items)) {
          problems.push(`${what} asks for "${condition.has}", which is not an item`);
        }
        if ('seen' in condition && !def.places.some((one) => one.id === condition.seen)) {
          problems.push(`${what} asks about "${condition.seen}", which is not a place`);
        }
      }
      for (const effect of effects) {
        if ('go' in effect) {
          if (def.places.some((one) => one.id === effect.go)) leads.add(effect.go);
          else problems.push(`${what} goes to "${effect.go}", which is not a place`);
        } else if ('give' in effect) {
          given.add(effect.give);
          if (!(effect.give in def.items)) {
            problems.push(`${what} gives "${effect.give}", which is not an item`);
          }
        } else if ('take' in effect && !(effect.take in def.items)) {
          problems.push(`${what} takes "${effect.take}", which is not an item`);
        } else if ('end' in effect) ends = true;
      }
    }
  }

  for (const [item, what] of needed) {
    if (!(item in def.items)) problems.push(`${what} needs "${item}", which is not an item`);
    else if (!given.has(item)) problems.push(`${what} needs "${item}", which nothing gives`);
  }
  for (const item of Object.keys(def.items)) {
    if (!given.has(item)) problems.push(`nothing gives the item "${item}"`);
  }

  // every place must be somewhere the ways lead (whether a way is open is the puzzle's business)
  const reached = new Set<string>([def.start]);
  const queue = [def.start];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    for (const to of ways.get(next) ?? []) {
      if (reached.has(to)) continue;
      reached.add(to);
      queue.push(to);
    }
  }
  for (const place of def.places) {
    if (!reached.has(place.id)) problems.push(`nothing leads to place "${place.id}"`);
    else if (place.id !== def.start || def.places.length > 1) {
      if (
        (ways.get(place.id)?.size ?? 0) === 0 &&
        !effectsOf(place.enter).some((e) => 'end' in e)
      ) {
        const endsHere = place.hotspots.some((hotspot) =>
          effectsOf(hotspot.act).some((effect) => 'end' in effect),
        );
        if (!endsHere) problems.push(`there is no way out of place "${place.id}"`);
      }
    }
  }
  if (!ends) problems.push('nothing ends the visit');
  return problems;
}

/**
 * Plays a world by touching hotspots in order, each `[place, hotspot]` or `[place, hotspot,
 * item in hand]`, and gives back the world it ends in. Throws, saying where, if the walkthrough
 * is ever somewhere other than where it says, or touches something that isn't there: a game's
 * test uses it to prove the game can be finished.
 */
export function walkthrough(
  def: WorldDef,
  steps: readonly (readonly [string, string, string?])[],
): World {
  const world = createWorld(def);
  for (const [index, [place, hotspot, inHand]] of steps.entries()) {
    const step = `step ${String(index + 1)} (${place}: ${hotspot})`;
    if (world.state.at !== place) {
      throw new Error(`${step}: the player is at "${world.state.at}"`);
    }
    if (!world.hotspots().some((one) => one.id === hotspot)) {
      throw new Error(`${step}: there is no such hotspot there just now`);
    }
    if (inHand !== undefined && !world.state.items.includes(inHand)) {
      throw new Error(`${step}: the player is not carrying "${inHand}"`);
    }
    world.touch(hotspot, inHand ?? null);
  }
  return world;
}
