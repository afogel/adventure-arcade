// narumble: one match, as numbers: the player's fighter against a deer stage (one deer, or a
// pack that takes turns while the others run in), what they throw, and who wins each round.
// Nothing here draws or makes a sound; main.ts reads `events` for that.
import { clamp } from '../engine/draw';
import {
  LEFT,
  MAX_METER,
  RIGHT,
  ROUND_SECONDS,
  W,
  type CrackKind,
  type FighterDef,
  type Special,
  type SpecialKind,
} from './data';

export type Pose =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'guard'
  | 'hit'
  | 'hurt'
  | 'down'
  | 'getup'
  | 'dizzy'
  | 'win'
  | 'special'
  /** A deer gobbling a cracker, and the comedown when it wears off. */
  | 'munch'
  | 'crash';

/** What is held down, and what was pressed since the last frame (a and b). */
export interface Pad {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  a: boolean;
  b: boolean;
}
export const noPad = (): Pad => ({
  left: false,
  right: false,
  up: false,
  down: false,
  a: false,
  b: false,
});

interface Brain {
  wait: number;
  dir: -1 | 0 | 1;
  guard: number;
  /** Just guarded a hit: hit back. */
  counter: boolean;
}

export interface Fighter {
  def: FighterDef;
  side: 0 | 1;
  x: number;
  /** Height of the feet above the ground. */
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  hp: number;
  meter: number;
  state: Pose;
  /** Seconds in this state. */
  t: number;
  /** This swing or special has landed already. */
  struck: boolean;
  /** This special has thrown what it throws. */
  fired: boolean;
  /** When the hit in the air began (in `t`), or -1. */
  air: number;
  /** When a bounce came down (in `t`), or -1. */
  landed: number;
  /** Which hit of a combo this swing is (0, 1, 2), and whether the next is already asked for. */
  chain: number;
  again: boolean;
  /** The player's buttons pressed during a hit and not yet used, oldest first: 'A', 'BA'. */
  queue: string;
  /** The buttons of the string so far: 'A', 'AB', 'ABA'. */
  seq: string;
  /** This swing is a counter. */
  riposte: boolean;
  /** The secret move this swing is, if it is one. */
  move: Secret | null;
  /** Seconds of dash left, and seconds since forward was last pressed, back held, down held. */
  dash: number;
  sinceForward: number;
  sinceBack: number;
  sinceDown: number;
  sinceUp: number;
  wasForward: boolean;
  /** Seconds since the guard went up, and seconds a hit back is still a counter. */
  guarded: number;
  counter: number;
  /** Hits taken in a row: the third knocks you over. */
  combo: number;
  comboClock: number;
  /**
   * How many plain quick hits in a row the player has landed with nothing else in between. A
   * deer that has seen the same thing three times starts to see it coming.
   */
  stale: number;
  /** Seconds the front pack still shrugs off hits. */
  armor: number;
  /** How long this flinch lasts. */
  stun: number;
  /** Runs through the other fighter. */
  ghost: boolean;
  sneezing: boolean;
  /** Carried off by a finishing move: not drawn. */
  gone: boolean;
  flash: number;
  /** Deer of the pack still standing, the one fighting included. */
  mates: number;
  /** Seconds until a packmate next runs in. */
  assist: number;
  /** Seconds still cracked up on senbei, and whether this deer has had its cracker. */
  cracked: number;
  crackUsed: boolean;
  /** Seconds until the next thing being cracked up makes it do. */
  tick: number;
  /** How long this comedown lasts. */
  crashFor: number;
  /** Using the second special. */
  alt: boolean;
  wins: number;
  brain: Brain;
}

export interface Shot {
  kind: 'cracker' | 'fur' | 'ring' | 'boris' | 'mate';
  owner: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  damage: number;
  face: 1 | -1;
  hit: boolean;
  done: boolean;
}

export interface Spark {
  kind: 'star' | 'dust' | 'guard' | 'sneeze' | 'flash';
  x: number;
  y: number;
  t: number;
  /** The hit of a string, or the secret move, that landed here: it gets a show of its own. */
  big?: LinkName | Secret;
  /** Which way the blow was going. */
  way?: 1 | -1;
}

/** The hits of a string that get their name called. */
export type LinkName = 'heavy' | 'upper' | 'slam' | 'sweep' | 'juggle';

/** The moves nobody is told about: a slide out of a dash, a launcher, a guard breaker, a dive. */
export type Secret = 'slide' | 'launch' | 'break' | 'dive';

export type FightEvent =
  | {
      type:
        | 'hit'
        | 'guard'
        | 'special'
        | 'jump'
        | 'swing'
        | 'down'
        | 'finisher'
        | 'crack'
        | 'crash'
        | 'tag'
        | 'perfect'
        | 'counter';
      side: 0 | 1;
    }
  | { type: 'secret'; side: 0 | 1; move: Secret }
  | { type: 'link'; side: 0 | 1; name: LinkName }
  | { type: 'round' | 'fight' | 'time' }
  | { type: 'ko'; side: 0 | 1 };

export type Phase = 'intro' | 'fight' | 'ko' | 'dizzy' | 'finisher' | 'end';

export interface Match {
  f: [Fighter, Fighter];
  /** How many rounds win the match: one for a quick game, two for best of three. */
  toWin: number;
  shots: Shot[];
  sparks: Spark[];
  phase: Phase;
  /** Seconds in this phase. */
  t: number;
  round: number;
  clock: number;
  /** Seconds everything holds still after a hit. */
  freeze: number;
  roundWinner: 0 | 1 | -1;
  winner: 0 | 1 | -1;
  /** The last round ended with a finishing move. */
  finished: boolean;
  /** Seconds the `ko` phase lasts this time. */
  koSeconds: number;
  skill: number;
  bite: number;
  events: FightEvent[];
}

const GRAVITY = 520,
  JUMP = 190;
/** A guard put up this close to the blow stops all of it, and opens a counter this long. */
const PERFECT_GUARD = 0.2,
  COUNTER_SECONDS = 0.6;
/** What the second and third hits of a combo, and a counter, do next to a plain hit. */
/**
 * The strings: which buttons, in order, go into which hit, as long as each one lands. Three As
 * are anyone's. The rest are the player's. B is a slower, heavier shove; U is B with the stick
 * up, a rising hit that pops them into the air; D is B with the stick down, a sweep along the
 * floor. U and D also start a string on their own, and neither costs a senbei.
 */
interface Link {
  /** How hard it hits next to a plain hit. */
  power: number;
  heavy?: boolean;
  knock?: boolean;
  launch?: boolean;
  /** How hard a launch sends them up, when it is not the usual. */
  pop?: number;
  stun?: number;
  /** Where the blow is, when it is not chest high. */
  box?: 'low' | 'rising';
  /** What it looks like, and what gets called out. */
  name?: LinkName;
}
const UPPER: Link = { power: 1.2, launch: true, box: 'rising', name: 'upper' },
  // a hit on someone already in the air keeps them there, without sending them higher
  JUGGLE: Link = { power: 1.1, launch: true, pop: 120, box: 'rising', name: 'juggle' },
  SLAM: Link = { power: 1.7, heavy: true, knock: true, box: 'rising', name: 'slam' },
  SWEEP: Link = { power: 1.5, knock: true, box: 'low', name: 'sweep' };
const LINKS: Partial<Record<string, Link>> = {
  A: { power: 1 },
  AA: { power: 1.1 },
  AAA: { power: 1.6, knock: true },
  AAB: { power: 1.8, heavy: true, knock: true, name: 'heavy' },
  AAD: SWEEP,
  AAU: UPPER,
  AAUA: JUGGLE,
  AAUB: SLAM,
  AB: { power: 1.3, heavy: true, stun: 0.55, name: 'heavy' },
  ABA: { ...UPPER, power: 1.1 },
  ABAB: SLAM,
  ABD: SWEEP,
  ABU: UPPER,
  ABUB: SLAM,
  AD: SWEEP,
  AU: UPPER,
  AUA: JUGGLE,
  AUAA: JUGGLE,
  AUAAB: SLAM,
  AUAB: SLAM,
  AUB: SLAM,
  // on their own: the rising hit, and a trip that leaves them standing for what follows
  U: UPPER,
  UA: JUGGLE,
  UAA: JUGGLE,
  UAAB: SLAM,
  UAB: SLAM,
  UB: SLAM,
  D: { power: 1.1, stun: 0.5, box: 'low', name: 'sweep' },
  DA: { power: 1.1 },
  DAB: { power: 1.8, heavy: true, knock: true, name: 'heavy' },
  DAU: UPPER,
  DAUB: SLAM,
  DU: UPPER,
  DUA: JUGGLE,
  DUAB: SLAM,
  DUB: SLAM,
};
const HEAVY_FROM = 0.12,
  HEAVY_TO = 0.26,
  HEAVY_SECONDS = 0.42;
const COUNTER_POWER = 1.5;
/** The secret moves: how hard each hits next to a plain hit, and what a dash is. */
const SECRET_POWER: Record<Secret, number> = { slide: 1.3, launch: 1.2, break: 1.6, dive: 1.5 };
const DOUBLE_TAP = 0.28,
  MOTION = 0.4,
  DASH_SECONDS = 0.34,
  DASH_SPEED = 2.3;
/** The guard breaker is slow: when it lands and how long it takes. */
const BREAK_FROM = 0.22,
  BREAK_TO = 0.36,
  BREAK_SECONDS = 0.52;
const HIT_FROM = 0.08,
  HIT_TO = 0.2,
  HIT_SECONDS = 0.3;
export const INTRO_SECONDS = 1.7,
  DIZZY_SECONDS = 3.4,
  FINISH_SECONDS = 3.2;
/** When Boris's hand comes round, in seconds after he appears. */
export const BORIS_SLAP = 0.55;
/** A deer eats its cracker when its energy is down to this share, and how long each part lasts. */
const CRACK_AT = 0.45,
  MUNCH_SECONDS = 0.8,
  CRACK_SECONDS = 7,
  CRASH_SECONDS = 1.7;
/** The cracker fiend is always cracked up, until she is this low: then the sugar crash. */
const SUGAR_AT = 0.3,
  SUGAR_SECONDS = 2.8;

/** What a fighter is cracked up on just now, if anything. */
export function crackOf(me: Fighter): CrackKind | null {
  return me.cracked > 0 && me.def.crack !== undefined ? me.def.crack.kind : null;
}
/** The special a fighter is using. */
export function specialOf(me: Pick<Fighter, 'def' | 'alt'>): Special {
  return me.alt && me.def.special2 !== undefined ? me.def.special2 : me.def.special;
}
const SPEED_UP: Partial<Record<CrackKind, number>> = {
  zoomies: 1.8,
  always: 1.4,
  golden: 1.3,
  rage: 1.15,
  frenzy: 1.2,
};
const POWER_UP: Partial<Record<CrackKind, number>> = {
  rage: 1.6,
  golden: 1.35,
  frenzy: 1.2,
  always: 1.15,
};
function speedOf(me: Fighter): number {
  const kind = crackOf(me);
  return me.def.speed * (kind === null ? 1 : (SPEED_UP[kind] ?? 1));
}

function fighter(def: FighterDef, side: 0 | 1): Fighter {
  return {
    def,
    side,
    x: side === 0 ? W / 2 - 40 : W / 2 + 40,
    y: 0,
    vx: 0,
    vy: 0,
    face: side === 0 ? 1 : -1,
    hp: def.energy,
    meter: 1,
    state: 'idle',
    t: 0,
    struck: false,
    fired: false,
    air: -1,
    landed: -1,
    chain: 0,
    again: false,
    queue: '',
    seq: '',
    riposte: false,
    move: null,
    dash: 0,
    sinceForward: 9,
    sinceBack: 9,
    sinceDown: 9,
    sinceUp: 9,
    wasForward: false,
    guarded: 0,
    counter: 0,
    combo: 0,
    comboClock: 0,
    stale: 0,
    armor: 0,
    stun: 0,
    ghost: false,
    sneezing: false,
    gone: false,
    flash: 0,
    mates: def.pack ?? 1,
    assist: 4,
    cracked: 0,
    crackUsed: false,
    tick: 0,
    crashFor: CRASH_SECONDS,
    alt: false,
    wins: 0,
    brain: { wait: 0.4, dir: 0, guard: 0, counter: false },
  };
}

function set(me: Fighter, state: Pose): void {
  me.state = state;
  me.t = 0;
  me.struck = false;
  me.fired = false;
  me.air = -1;
  me.riposte = false;
  me.move = null;
  me.landed = -1;
  me.ghost = false;
}

function resetRound(match: Match): void {
  for (const me of match.f) {
    me.x = me.side === 0 ? W / 2 - 40 : W / 2 + 40;
    me.y = 0;
    me.vx = 0;
    me.vy = 0;
    me.face = me.side === 0 ? 1 : -1;
    me.hp = me.def.energy;
    me.combo = 0;
    me.stale = 0;
    me.armor = 0;
    me.sneezing = false;
    me.gone = false;
    me.mates = me.def.pack ?? 1;
    me.assist = 4;
    me.crackUsed = false;
    me.cracked = me.def.crack?.kind === 'always' ? Infinity : 0;
    me.tick = 1;
    me.alt = false;
    set(me, 'idle');
  }
  match.shots = [];
  match.sparks = [];
  match.clock = ROUND_SECONDS;
  match.phase = 'intro';
  match.t = 0;
  match.roundWinner = -1;
  match.events.push({ type: 'round' });
}

export function newMatch(
  player: FighterDef,
  cpu: FighterDef,
  skill: number,
  bite: number,
  toWin: number,
): Match {
  const match: Match = {
    f: [fighter(player, 0), fighter(cpu, 1)],
    toWin,
    shots: [],
    sparks: [],
    phase: 'intro',
    t: 0,
    round: 1,
    clock: ROUND_SECONDS,
    freeze: 0,
    roundWinner: -1,
    winner: -1,
    finished: false,
    koSeconds: 2,
    skill,
    bite,
    events: [],
  };
  resetRound(match);
  return match;
}

const half = (me: Fighter): number => (me.def.body === 'human' ? 9 : 14);
const canBeHit = (me: Fighter): boolean =>
  me.state !== 'down' && me.state !== 'getup' && me.state !== 'dizzy' && me.state !== 'win';

/** How tall a fighter is just now, from the feet up: what a blow has to cross to land. */
export function tall(me: Fighter): number {
  const { body } = me.def;
  const full = body === 'human' ? 46 : body === 'buck' ? 40 : body === 'doe' ? 34 : 26;
  if (me.state === 'down') return full * 0.35;
  return me.state === 'guard' || me.state === 'dizzy' || me.state === 'crash' ? full * 0.85 : full;
}

/**
 * Where a blow is: from `back` behind the attacker's middle out to its reach in front, and from
 * `lo` to `hi` above the attacker's feet.
 */
interface Box {
  back: number;
  lo: number;
  hi: number;
}
const BOX = {
  /** A hit from standing: chest high. */
  ground: { back: 2, lo: 6, hi: 36 },
  /** A slide: along the floor, under nothing. */
  low: { back: 2, lo: 0, hi: 18 },
  /** A launcher or a slam: from the floor to over the head, so it finds them in the air. */
  rising: { back: 2, lo: 0, hi: 92 },
  /** A hit in the air: in front of the feet and below them. */
  air: { back: 2, lo: -18, hi: 28 },
  /** A dive: everything underneath. */
  dive: { back: -8, lo: -34, hi: 18 },
} as const satisfies Record<string, Box>;

/**
 * Which way the stick is leaning for a B: up, down or neither. A flick that let go a moment
 * before the button still counts, since a thumb is rarely that tidy.
 */
const LEAN = 0.1;
function leaning(me: Fighter, pad: Pad): 'U' | 'D' | null {
  if (pad.up || me.sinceUp < LEAN) return 'U';
  if (pad.down || me.sinceDown < LEAN) return 'D';
  return null;
}

/** Starts a string on the rising hit (U) or the sweep (D), from standing. */
function startLink(match: Match, me: Fighter, first: 'U' | 'D'): void {
  set(me, 'hit');
  me.seq = first;
  me.chain = 0;
  me.again = false;
  me.dash = 0;
  me.vx = 0;
  match.events.push({ type: 'swing', side: me.side });
  match.events.push({ type: 'link', side: me.side, name: first === 'U' ? 'upper' : 'sweep' });
}

/** What the hit a fighter is doing looks like, when it is one of a string's named ones. */
export function linkName(me: Fighter): LinkName | null {
  return me.state === 'hit' && me.move === null ? (LINKS[me.seq]?.name ?? null) : null;
}

/** Keeps the player's presses made during a hit, in order, for the hits that follow it. */
function queueUp(me: Fighter, pad: Pad): void {
  if (pad.a) me.queue += 'A';
  if (pad.b) me.queue += leaning(me, pad) ?? 'B';
  if (me.queue.length > 3) me.queue = me.queue.slice(0, 3);
}

/** True when the blow `box`, reaching `reach` in front of `me`, overlaps `other`'s body. */
function inReach(me: Fighter, other: Fighter, reach: number, box: Box = BOX.ground): boolean {
  const ahead = (other.x - me.x) * me.face;
  if (ahead <= box.back - half(other) || ahead >= reach + half(other)) return false;
  return me.y + box.hi > other.y && me.y + box.lo < other.y + tall(other);
}

interface Blow {
  damage: number;
  /** Where it comes from: a guard only stops what is in front of it. */
  from: number;
  knock?: boolean;
  /** Goes through a guard. */
  breaks?: boolean;
  /** Pops them up into the air instead of pushing them back, and how hard. */
  launch?: boolean;
  pop?: number;
  stun?: number;
  sneeze?: boolean;
  /** Whether the attacker earns special for it (not for specials). */
  earns?: boolean;
}

/** Lands a blow on `victim`. False when it passes through (they are down, or already out). */
function strike(match: Match, attacker: Fighter, victim: Fighter, blow: Blow): boolean {
  if (!canBeHit(victim)) return false;
  const way: 1 | -1 = victim.x >= blow.from ? 1 : -1;
  const up = crackOf(attacker),
    held = crackOf(victim);
  const damage =
    blow.damage *
    (attacker.side === 1 ? match.bite : 1) *
    (up === null ? 1 : (POWER_UP[up] ?? 1)) *
    (held === 'stubborn' ? 0.4 : 1);
  // the munchies: every bite that lands goes straight back into her
  if (up === 'munchies') attacker.hp = Math.min(attacker.def.energy, attacker.hp + 3);
  // the star lands on the side of the body the blow came from, not over a small deer's head
  const at = {
    x: victim.x - way * half(victim) * 0.5,
    y: victim.y + Math.min(26, tall(victim) * 0.62),
  };
  if (victim.armor > 0) {
    match.sparks.push({ kind: 'guard', ...at, t: 0 });
    match.events.push({ type: 'guard', side: victim.side });
    return true;
  }
  if (victim.state === 'guard' && victim.face === -way && blow.breaks !== true) {
    const perfect = victim.guarded <= PERFECT_GUARD;
    if (!perfect) victim.hp = Math.max(1, victim.hp - damage * 0.15);
    victim.counter = COUNTER_SECONDS;
    if (perfect) {
      match.events.push({ type: 'perfect', side: victim.side });
      match.sparks.push({ kind: 'flash', x: victim.x - way * 9, y: victim.y + 28, t: 0 });
    }
    victim.vx = way * 40;
    victim.meter = Math.min(MAX_METER, victim.meter + damage * 0.01);
    match.sparks.push({ kind: 'guard', ...at, t: 0 });
    match.events.push({ type: 'guard', side: victim.side });
    if (blow.earns === true && attacker.y <= 0) {
      // a quick hit that is guarded bounces off, and leaves an opening
      set(attacker, 'hurt');
      attacker.stun = perfect ? 0.55 : 0.34;
      attacker.vx = -way * 50;
      victim.brain.counter = true;
      victim.brain.wait = 0;
    }
    return true;
  }
  victim.hp = Math.max(0, victim.hp - damage);
  victim.flash = 0.12;
  victim.combo += 1;
  victim.comboClock = 0.9;
  victim.meter = Math.min(MAX_METER, victim.meter + damage * 0.02);
  if (blow.earns === true) attacker.meter = Math.min(MAX_METER, attacker.meter + damage * 0.04);
  // a named hit of a string, or a secret move, lands harder to look at than a plain one
  const swinging = attacker.state === 'hit' || attacker.state === 'jump';
  const big = swinging ? (attacker.move ?? linkName(attacker)) : null;
  match.freeze = big === null ? 0.06 : big === 'slam' || big === 'break' ? 0.16 : 0.11;
  match.sparks.push({
    kind: blow.sneeze === true ? 'sneeze' : 'star',
    ...at,
    t: 0,
    ...(big === null ? {} : { big, way }),
  });
  if (held === 'stubborn' && victim.hp > 0) {
    // she has dug her hooves in: it lands, but she does not so much as flinch
    victim.combo = 0;
    match.events.push({ type: 'hit', side: victim.side });
    return true;
  }
  // a launch pops them up whatever hit of the string it is, so the next one can find them
  const floored = blow.launch === true ? false : blow.knock === true || victim.combo >= 3;
  if (floored || victim.hp <= 0) {
    set(victim, 'down');
    victim.vx = way * 90;
    victim.vy = 120;
    victim.y = Math.max(victim.y, 0.01);
    victim.combo = 0;
    match.events.push({ type: 'down', side: victim.side });
  } else {
    set(victim, 'hurt');
    victim.stun = blow.stun ?? 0.28;
    victim.sneezing = blow.sneeze === true;
    victim.vx = way * 70;
    if (blow.launch === true) {
      // up they go, long enough for whoever launched them to jump after them
      victim.vx = way * 14;
      victim.vy = blow.pop ?? 215;
      victim.y = Math.max(victim.y, 0.01);
      victim.stun = 0.85;
      victim.combo = 0;
    }
    // they choose what to do the moment the flinch ends, not a beat later
    victim.brain.wait = victim.stun + 0.001;
    match.events.push({ type: 'hit', side: victim.side });
  }
  return true;
}

function startSpecial(match: Match, me: Fighter, alt = false): void {
  me.meter -= 1;
  me.stale = 0;
  set(me, 'special');
  me.alt = alt;
  me.vx = 0;
  if (specialOf(me).kind === 'shield') me.armor = 1.5;
  match.events.push({ type: 'special', side: me.side });
}

function shot(
  me: Fighter,
  kind: Shot['kind'],
  x: number,
  y: number,
  vx: number,
  vy: number,
  life: number,
): Shot {
  return {
    kind,
    owner: me.side,
    x,
    y,
    vx,
    vy,
    t: 0,
    life,
    damage: specialOf(me).damage,
    face: me.face,
    hit: false,
    done: false,
  };
}

function stepSpecial(match: Match, me: Fighter, other: Fighter): void {
  const special = specialOf(me);
  const t = me.t;
  const fire = !me.fired && t >= special.startup;
  switch (special.kind) {
    case 'dash': {
      const seconds = special.seconds ?? 0.4;
      if (t < special.startup) me.vx = 0;
      else if (t < special.startup + seconds) {
        me.vx = me.face * (special.speed ?? 250);
        me.ghost = special.through === true;
        if (!me.struck && inReach(me, other, 14)) {
          me.struck = strike(match, me, other, { damage: special.damage, from: me.x, knock: true });
          if (me.struck && special.heal !== undefined)
            me.hp = Math.min(me.def.energy, me.hp + special.heal);
          // a charge stops where it lands; a runner keeps running
          if (me.struck && special.through !== true) me.t = special.startup + seconds;
        }
      } else if (t < special.startup + seconds + 0.22) {
        me.vx = 0;
        me.ghost = false;
      } else set(me, 'idle');
      break;
    }
    case 'cloud':
      if (fire) {
        me.fired = true;
        match.shots.push(shot(me, 'fur', me.x + me.face * 18, 20, me.face * 78, 0, 2.4));
      }
      if (t >= 0.65) set(me, 'idle');
      break;
    case 'scatter':
      if (fire) {
        me.fired = true;
        for (let each = 0; each < 6; each++) {
          const back = each === 0 ? -0.6 : 1;
          match.shots.push(
            shot(me, 'cracker', me.x, 32, me.face * back * (28 + each * 30), 215 - each * 24, 3),
          );
        }
      }
      if (t >= 0.7) set(me, 'idle');
      break;
    case 'shield':
      if (t < special.startup) me.vx = 0;
      else if (t < 0.75) {
        me.vx = me.face * 115;
        if (!me.struck && inReach(me, other, 16))
          me.struck = strike(match, me, other, { damage: special.damage, from: me.x, knock: true });
      } else if (t < 0.95) me.vx = 0;
      else set(me, 'idle');
      break;
    case 'summon':
      if (fire) {
        me.fired = true;
        // he turns up just behind them, on the far side from her
        const behind = clamp(other.x + (other.x >= me.x ? 24 : -24), LEFT - 6, RIGHT + 6);
        const boris = shot(me, 'boris', behind, 0, 0, 0, 1.15);
        boris.face = other.x >= behind ? 1 : -1;
        match.shots.push(boris);
      }
      if (t >= 0.6) set(me, 'idle');
      break;
    case 'bounce':
      if (fire) {
        me.fired = true;
        me.vy = 185;
        me.y = 0.01;
        me.vx = me.face * clamp(Math.abs(other.x - me.x) / 0.71, 40, 175);
      } else if (me.fired && me.y <= 0 && me.landed < 0) {
        me.landed = t;
        me.vx = 0;
        match.sparks.push({ kind: 'dust', x: me.x, y: 2, t: 0 });
        if (Math.abs(other.x - me.x) < 38 && other.y < 10)
          strike(match, me, other, { damage: special.damage, from: me.x, knock: true });
      } else if (me.landed >= 0 && t >= me.landed + 0.3) set(me, 'idle');
      break;
    case 'dazzle':
      // the ring light comes on: anything looking at it from close by sees stars for a while
      if (fire) {
        me.fired = true;
        const lamp = me.x + me.face * 14;
        match.sparks.push({ kind: 'flash', x: lamp, y: 44, t: 0 });
        if (Math.abs(other.x - lamp) < 70 && other.y < 40)
          strike(match, me, other, { damage: special.damage, from: me.x, stun: 0.8 });
      }
      if (t >= 0.8) set(me, 'idle');
      break;
    case 'wave':
      if (fire) {
        me.fired = true;
        match.shots.push(
          shot(me, 'ring', me.x, 0, 140, 0, 0.85),
          shot(me, 'ring', me.x, 0, -140, 0, 0.85),
        );
      }
      if (t >= 0.7) set(me, 'idle');
      break;
  }
}

function stepFighter(match: Match, me: Fighter, other: Fighter, pad: Pad, dt: number): void {
  me.t += dt;
  me.flash = Math.max(0, me.flash - dt);
  me.armor = Math.max(0, me.armor - dt);
  me.counter = Math.max(0, me.counter - dt);
  if (me.comboClock > 0) {
    me.comboClock -= dt;
    if (me.comboClock <= 0) me.combo = 0;
  }
  const facing: 1 | -1 = other.x >= me.x ? 1 : -1;
  // what the stick has been doing lately, for the moves nobody is told about (the player's only)
  const forward = me.side === 0 && (facing > 0 ? pad.right : pad.left),
    back = me.side === 0 && (facing > 0 ? pad.left : pad.right);
  const doubleTap = forward && !me.wasForward && me.sinceForward < DOUBLE_TAP;
  me.sinceForward = forward && !me.wasForward ? 0 : me.sinceForward + dt;
  me.wasForward = forward;
  me.sinceBack = back ? 0 : me.sinceBack + dt;
  me.sinceDown = me.side === 0 && pad.down ? 0 : me.sinceDown + dt;
  me.sinceUp = me.side === 0 && pad.up ? 0 : me.sinceUp + dt;
  me.dash = Math.max(0, me.dash - dt);
  stepCrack(match, me, other, dt);
  if (me.state !== 'hit') me.queue = '';
  switch (me.state) {
    case 'idle':
    case 'walk': {
      me.face = facing;
      const lean = pad.b && me.side === 0 ? leaning(me, pad) : null;
      if (lean !== null) startLink(match, me, lean);
      else if (pad.b && me.meter >= 1)
        startSpecial(
          match,
          me,
          me.side === 1 && planned(me, Math.abs(other.x - me.x)) !== me.def.special,
        );
      else if (pad.a) {
        const secret: Secret | null =
          me.dash > 0
            ? 'slide'
            : pad.up && me.sinceDown < MOTION
              ? 'launch'
              : forward && me.sinceBack < MOTION && me.sinceBack > 0
                ? 'break'
                : null;
        set(me, 'hit');
        me.riposte = me.counter > 0 && secret === null;
        me.move = secret;
        me.dash = 0;
        me.chain = 0;
        me.seq = 'A';
        me.again = false;
        me.vx = 0;
        match.events.push({ type: 'swing', side: me.side });
        if (secret !== null) match.events.push({ type: 'secret', side: me.side, move: secret });
      } else if (pad.up) {
        const dir = (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
        set(me, 'jump');
        me.vy = JUMP;
        me.y = 0.01;
        me.vx = dir * speedOf(me);
        match.events.push({ type: 'jump', side: me.side });
      } else if (pad.down) {
        set(me, 'guard');
        me.guarded = 0;
        me.vx = 0;
      } else if (doubleTap || me.dash > 0) {
        // forward twice: a short run at them
        if (doubleTap) me.dash = DASH_SECONDS;
        me.vx = facing * speedOf(me) * DASH_SPEED;
        if (me.state !== 'walk') set(me, 'walk');
      } else {
        const dir = (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
        me.vx = dir * speedOf(me) * (dir === -me.face ? 0.8 : 1);
        const next = dir === 0 ? 'idle' : 'walk';
        if (next !== me.state) set(me, next);
      }
      break;
    }
    case 'guard':
      me.face = facing;
      me.guarded += dt;
      me.vx *= 1 - Math.min(1, dt * 10);
      if (pad.b && me.side === 0) {
        // B from behind the guard: the sweep
        startLink(match, me, 'D');
        break;
      }
      if (!pad.down) {
        set(me, 'idle');
        if (pad.a) {
          // A the moment the guard drops is not lost; with up, it is the launcher
          const launch = me.side === 0 && pad.up;
          set(me, 'hit');
          me.riposte = me.counter > 0 && !launch;
          me.move = launch ? 'launch' : null;
          me.chain = 0;
          me.seq = 'A';
          me.again = false;
          match.events.push({ type: 'swing', side: me.side });
          if (launch) match.events.push({ type: 'secret', side: me.side, move: 'launch' });
        }
      } else if (pad.a && me.counter > 0) {
        // straight out of a guard that just held: the counter
        set(me, 'hit');
        me.riposte = true;
        me.chain = 0;
        me.seq = 'A';
        me.again = false;
        match.events.push({ type: 'swing', side: me.side });
      }
      break;
    case 'jump':
      if (pad.b && me.air < 0 && me.side === 0 && me.t < 0.14) {
        // up and B a hair apart: the stick got there first, and it is still the rising hit
        me.y = 0;
        me.vy = 0;
        startLink(match, me, 'U');
        break;
      }
      if (pad.a && me.air < 0 && me.side === 0 && me.t < 0.12 && me.sinceDown < MOTION + 0.12) {
        // down, then up and A a hair apart: still the launcher, not a jump
        me.y = 0;
        me.vy = 0;
        set(me, 'hit');
        me.move = 'launch';
        me.chain = 0;
        me.seq = 'A';
        me.again = false;
        match.events.push({ type: 'swing', side: me.side });
        match.events.push({ type: 'secret', side: me.side, move: 'launch' });
        break;
      }
      if (pad.a && me.air < 0) {
        me.air = me.t;
        match.events.push({ type: 'swing', side: me.side });
        if (me.side === 0 && pad.down) {
          // down and A in the air: straight down onto them
          me.move = 'dive';
          me.vy = Math.min(me.vy, -260);
          me.vx = facing * 50;
          match.events.push({ type: 'secret', side: me.side, move: 'dive' });
        }
      }
      if (
        me.air >= 0 &&
        !me.struck &&
        (me.move === 'dive' || me.t < me.air + 0.25) &&
        inReach(me, other, me.def.reach, me.move === 'dive' ? BOX.dive : BOX.air)
      )
        me.struck = strike(match, me, other, {
          damage: me.move === 'dive' ? me.def.power * SECRET_POWER.dive : me.def.power + 1,
          from: me.x,
          earns: true,
          ...(me.move === 'dive' ? { knock: true } : {}),
        });
      break;
    case 'hit': {
      const secret = me.move;
      const link = secret === null ? LINKS[me.seq] : undefined;
      const heavy = link?.heavy === true;
      const from = secret === 'break' ? BREAK_FROM : heavy ? HEAVY_FROM : HIT_FROM,
        to = secret === 'break' ? BREAK_TO : heavy ? HEAVY_TO : HIT_TO;
      const box =
        secret === 'slide'
          ? BOX.low
          : secret === 'launch' || link?.box === 'rising'
            ? BOX.rising
            : link?.box === 'low'
              ? BOX.low
              : BOX.ground;
      // the slide keeps going along the ground while it hits
      me.vx = secret === 'slide' && me.t < HIT_TO ? me.face * 150 : 0;
      if (me.side === 0) queueUp(me, pad);
      else if (pad.a && me.t > 0.02) me.again = true;
      if (!me.struck && me.t >= from && me.t <= to && inReach(me, other, me.def.reach, box)) {
        const countering = me.counter > 0 && me.seq === 'A';
        // plain quick hits and nothing else: each one after the third is worth less
        const plain = me.side === 0 && secret === null && link?.name === undefined && !countering;
        me.struck = strike(match, me, other, {
          damage:
            me.def.power *
            (plain ? freshness(me.stale) : 1) *
            (link?.power ?? 1) *
            (countering ? COUNTER_POWER : 1) *
            (secret === null ? 1 : SECRET_POWER[secret]),
          from: me.x,
          earns: true,
          ...(link?.knock === true || secret === 'slide'
            ? { knock: true }
            : { stun: link?.stun ?? 0.36 }),
          ...(secret === 'break' ? { breaks: true, stun: 0.6 } : {}),
          // a heavy hit or one along the ground gets past a guard, which a quick hit never does
          ...(me.side === 0 && secret === null && (heavy || link?.box === 'low')
            ? { breaks: true }
            : {}),
          ...(secret === 'launch' || link?.launch === true ? { launch: true } : {}),
          ...(link?.pop === undefined ? {} : { pop: link.pop }),
        });
        if (me.struck && me.side === 0) me.stale = plain ? me.stale + 1 : 0;
        if (countering && me.struck) {
          me.counter = 0;
          match.events.push({ type: 'counter', side: me.side });
        }
      }
      // a hit that landed can go straight into the next one, or into the special
      if (me.struck && me.t >= to) {
        // the player's next button is the oldest one waiting; a deer has only what it holds now
        const asked = me.side === 0 ? me.queue.charAt(0) : pad.b ? 'B' : me.again ? 'A' : '';
        if (me.side === 0) me.queue = me.queue.slice(1);
        const wantsB = asked !== '' && asked !== 'A';
        const next = secret === null ? me.seq + asked : '';
        const then = asked === '' ? undefined : LINKS[next];
        if (then !== undefined && (me.side === 0 || !wantsB)) {
          set(me, 'hit');
          me.seq = next;
          // how many plain hits in a row this is, for which frame is drawn
          me.chain = /^A+$/.test(next) ? next.length - 1 : 0;
          me.again = false;
          me.x += me.face * 4;
          match.events.push({ type: 'swing', side: me.side });
          if (then.name !== undefined)
            match.events.push({ type: 'link', side: me.side, name: then.name });
          break;
        }
        // a B that is no part of a string spends a senbei on the special
        if (asked === 'B' && me.meter >= 1) {
          startSpecial(match, me);
          break;
        }
      }
      if (me.t >= (secret === 'break' ? BREAK_SECONDS : heavy ? HEAVY_SECONDS : HIT_SECONDS))
        set(me, 'idle');
      break;
    }
    case 'hurt':
      me.vx *= 1 - Math.min(1, dt * 7);
      if (me.t >= me.stun) {
        me.sneezing = false;
        set(me, 'idle');
      }
      break;
    case 'down':
      if (me.y <= 0) me.vx *= 1 - Math.min(1, dt * 8);
      if (me.t >= 0.95 && me.y <= 0) set(me, 'getup');
      break;
    case 'getup':
      me.vx = 0;
      if (me.t >= 0.35) set(me, 'idle');
      break;
    case 'special':
      stepSpecial(match, me, other);
      break;
    case 'munch':
      me.vx = 0;
      if (me.t >= MUNCH_SECONDS) {
        const kind = me.def.crack?.kind;
        me.cracked = kind === 'golden' ? Infinity : CRACK_SECONDS;
        me.tick = 0.8;
        if (kind === 'munchies') me.hp = Math.min(me.def.energy, me.hp + me.def.energy * 0.22);
        if (kind === 'golden') {
          me.hp = Math.max(me.hp, me.def.energy * 0.6);
          me.meter = MAX_METER;
        }
        set(me, 'idle');
        match.events.push({ type: 'crack', side: me.side });
      }
      break;
    case 'crash':
      me.vx = 0;
      if (me.t >= me.crashFor) set(me, 'idle');
      break;
    case 'dizzy':
    case 'win':
      me.vx = 0;
      break;
  }
  move(me, dt);
}

/**
 * A deer and its cracker: when to eat it, what being cracked up makes it do, and the comedown.
 * Only the deer have one.
 */
function stepCrack(match: Match, me: Fighter, other: Fighter, dt: number): void {
  const crack = me.def.crack;
  if (crack === undefined || me.hp <= 0) return;
  const calm = (me.state === 'idle' || me.state === 'walk' || me.state === 'guard') && me.y <= 0;
  const share = me.hp / me.def.energy;
  if (crack.kind === 'always') {
    // wired from the start, until it all catches up with her
    if (!me.crackUsed && share <= SUGAR_AT && calm) {
      me.crackUsed = true;
      me.crashFor = SUGAR_SECONDS;
      set(me, 'crash');
      match.events.push({ type: 'crash', side: me.side });
    }
    return;
  }
  if (!me.crackUsed && share <= CRACK_AT && calm) {
    me.crackUsed = true;
    set(me, 'munch');
    me.armor = MUNCH_SECONDS;
    return;
  }
  if (me.cracked <= 0) return;
  me.cracked -= dt;
  if (me.cracked <= 0) {
    me.cracked = 0;
    if (calm) {
      me.crashFor = CRASH_SECONDS;
      set(me, 'crash');
      match.events.push({ type: 'crash', side: me.side });
    }
    return;
  }
  if (crack.kind === 'rage' || crack.kind === 'golden')
    me.meter = Math.min(MAX_METER, me.meter + dt * 0.45);
  me.tick -= dt;
  if (me.tick > 0 || !calm) return;
  if (crack.kind === 'itchies') {
    // fur comes off her in clouds, whether she means it or not
    me.tick = 1.7;
    const cloud = shot(me, 'fur', me.x + me.face * 16, 20, me.face * 70, 0, 1.6);
    cloud.damage = 4;
    match.shots.push(cloud);
  } else if (crack.kind === 'bigeyes') {
    // now he is here; now he is behind you
    me.tick = 2.3;
    if (Math.abs(other.x - me.x) > 30) {
      match.sparks.push({ kind: 'dust', x: me.x, y: 2, t: 0 });
      me.x = clamp(other.x - other.face * 24, LEFT, RIGHT);
      me.face = other.x >= me.x ? 1 : -1;
      match.sparks.push({ kind: 'dust', x: me.x, y: 2, t: 0 });
    }
  }
}

/** Speed, gravity and the edges of the arena. */
function move(me: Fighter, dt: number): void {
  me.x = clamp(me.x + me.vx * dt, LEFT, RIGHT);
  if (me.y > 0 || me.vy > 0) {
    me.y += me.vy * dt;
    me.vy -= GRAVITY * dt;
    if (me.y <= 0) {
      me.y = 0;
      me.vy = 0;
      if (me.state === 'jump') set(me, 'idle');
    }
  }
}

function stepShot(match: Match, each: Shot, dt: number): void {
  each.t += dt;
  each.x += each.vx * dt;
  const [first, second] = match.f;
  const owner = each.owner === 0 ? first : second;
  const victim = each.owner === 0 ? second : first;
  const near = Math.abs(victim.x - each.x);
  const blow = { damage: each.damage, from: each.x };
  switch (each.kind) {
    case 'fur':
      if (near < 16 && victim.y < 40)
        each.done = strike(match, owner, victim, { ...blow, stun: 0.95, sneeze: true });
      break;
    case 'cracker':
      each.y += each.vy * dt;
      each.vy -= 380 * dt;
      if (near < 13 && Math.abs(each.y - (victim.y + 22)) < 24)
        each.done = strike(match, owner, victim, { ...blow, stun: 0.22 });
      if (each.y <= 0) each.done = true;
      break;
    case 'ring':
      if (near < 10 && victim.y < 9)
        each.done = strike(match, owner, victim, { ...blow, knock: true });
      break;
    case 'mate':
      // a packmate galloping through: guard it or jump it
      if (!each.hit && near < 14 && victim.y < 14)
        each.hit = strike(match, owner, victim, { ...blow, stun: 0.3 });
      break;
    case 'boris':
      if (!each.hit && each.t >= BORIS_SLAP) {
        each.hit = true;
        if (near < 36 && victim.y < 26) strike(match, owner, victim, { ...blow, knock: true });
      }
      break;
  }
  if (each.t >= each.life || each.x < LEFT - 46 || each.x > RIGHT + 46) each.done = true;
}

/** How many plain quick hits in a row a deer puts up with before it has seen enough. */
export const STALE_AFTER = 3;
/** What a plain quick hit is worth after `stale` of them in a row: less and less, past three. */
function freshness(stale: number): number {
  return stale < STALE_AFTER ? 1 : Math.max(0.35, 0.8 ** (stale - STALE_AFTER + 1));
}

/** Whether the special is worth using from this far away. */
function fits(kind: SpecialKind, far: number): boolean {
  switch (kind) {
    case 'dash':
      return far > 36 && far < 150;
    case 'cloud':
      return far > 50;
    case 'scatter':
      return far > 30 && far < 150;
    case 'shield':
      return far < 95;
    case 'summon':
      return true;
    case 'bounce':
      return far > 30 && far < 125;
    case 'wave':
      return far < 115;
    case 'dazzle':
      return far < 70;
  }
}

/** The golden stag charges from far off and bows up close; everyone else has the one special. */
function planned(me: Fighter, far: number): Special {
  return crackOf(me) === 'golden' && far > 70 && me.def.special2 !== undefined
    ? me.def.special2
    : me.def.special;
}

/** What the opponent's fighter presses. */
function think(match: Match, me: Fighter, other: Fighter, dt: number): Pad {
  const brain = me.brain;
  const pad = noPad();
  const kind = crackOf(me);
  const skill = clamp(
    match.skill + (kind === null ? 0 : 0.2) + (me.def.boss === true ? 0.1 : 0),
    0,
    0.95,
  );
  brain.wait -= dt;
  brain.guard -= dt;
  const toward: 1 | -1 = other.x >= me.x ? 1 : -1;
  const far = Math.abs(other.x - me.x);
  if (brain.wait <= 0) {
    brain.wait = 0.46 - 0.3 * skill + Math.random() * 0.16;
    brain.dir = 0;
    const roll = Math.random();
    const incoming = match.shots.find(
      (each) => each.owner !== me.side && each.kind !== 'boris' && Math.abs(each.x - me.x) < 48,
    );
    const swinging = (other.state === 'hit' || other.state === 'special') && far < 72;
    if (brain.counter) {
      brain.counter = false;
      brain.guard = 0;
      if (far <= me.def.reach + 14) pad.a = true;
      else brain.dir = toward;
    } else if ((incoming !== undefined || swinging) && Math.random() < 0.1 + 0.75 * skill) {
      if (incoming?.kind === 'ring' || Math.random() < 0.25) pad.up = true;
      else brain.guard = 0.45;
    } else if (
      me.meter >= 1 &&
      fits(planned(me, far).kind, far) &&
      Math.random() < 0.1 + 0.3 * skill
    )
      pad.b = true;
    else if (far <= me.def.reach + 12) {
      if (roll < 0.45 + 0.4 * skill) pad.a = true;
      else if (roll < 0.85) brain.dir = toward === 1 ? -1 : 1;
    } else if (roll < 0.8) brain.dir = toward;
    else if (roll < 0.88) pad.up = true;
  }
  // the same quick hits again and again: any deer learns to put its guard up for them
  const samey =
    other.stale >= STALE_AFTER &&
    other.state === 'hit' &&
    other.move === null &&
    linkName(other) === null &&
    far < 72;
  if (samey && brain.guard <= 0 && (me.state === 'idle' || me.state === 'walk')) {
    const sure = clamp(0.5 + 0.4 * skill + 0.1 * (other.stale - STALE_AFTER), 0, 0.95);
    if (Math.random() < dt * 20 * sure) brain.guard = 0.5;
  }
  // close enough to hit: the sharper they are, the less they wait for their next thought
  if (brain.guard <= 0 && far <= me.def.reach + 10 && Math.random() < dt * (0.5 + 5 * skill))
    pad.a = true;
  if (brain.guard > 0) pad.down = true;
  else if (brain.dir > 0) pad.right = true;
  else if (brain.dir < 0) pad.left = true;
  return pad;
}

/** The rest of a pack: every so often one of them gallops through from behind its leader. */
function stepPack(match: Match, lead: Fighter, other: Fighter, dt: number): void {
  if (lead.mates <= 1) return;
  const kind = crackOf(lead);
  lead.assist -= dt * (kind === 'giggles' || kind === 'frenzy' ? 2.6 : 1);
  if (lead.assist > 0) return;
  lead.assist = 5.6 - 2.2 * match.skill + Math.random() * 1.5;
  const way: 1 | -1 = lead.x >= other.x ? -1 : 1;
  const mate = shot(lead, 'mate', way === -1 ? RIGHT + 40 : LEFT - 40, 0, way * 150, 0, 2.8);
  mate.damage = 6;
  mate.face = way;
  match.shots.push(mate);
}

function endRound(match: Match, winner: 0 | 1, timeUp: boolean): void {
  const [first, second] = match.f;
  const won = winner === 0 ? first : second;
  const lost = winner === 0 ? second : first;
  won.wins += 1;
  match.roundWinner = winner;
  match.t = 0;
  match.shots = [];
  match.koSeconds = 2;
  won.vx = 0;
  won.armor = 0;
  for (const each of match.f) if (each.cracked !== Infinity) each.cracked = 0;
  if (!timeUp && won.wins >= match.toWin) {
    // the last round: they sit dizzy and wait for the finishing move
    set(lost, 'dizzy');
    lost.vx = 0;
    set(won, 'idle');
    match.phase = 'dizzy';
  } else {
    if (timeUp) set(lost, 'dizzy');
    set(won, 'win');
    match.phase = 'ko';
  }
  match.events.push(timeUp ? { type: 'time' } : { type: 'ko', side: lost.side });
}

/** Moves the match on by `dt` seconds. `pad` is the player's. */
export function stepMatch(match: Match, pad: Pad, dt: number): void {
  const [player, cpu] = match.f;
  for (const each of match.sparks) each.t += dt;
  match.sparks = match.sparks.filter((each) => each.t < (each.big === undefined ? 0.4 : 0.55));
  if (match.freeze > 0) {
    match.freeze -= dt;
    // a button pressed while a hit holds everything still is kept for when it lets go
    if (player.state === 'hit') queueUp(player, pad);
    return;
  }
  match.t += dt;
  switch (match.phase) {
    case 'intro':
      player.t += dt;
      cpu.t += dt;
      if (match.t >= INTRO_SECONDS) {
        match.phase = 'fight';
        match.t = 0;
        match.events.push({ type: 'fight' });
      }
      break;
    case 'fight': {
      match.clock -= dt;
      stepFighter(match, player, cpu, pad, dt);
      stepFighter(match, cpu, player, think(match, cpu, player, dt), dt);
      // two fighters can't stand in the same place
      const gap = cpu.x - player.x;
      const room = half(player) + half(cpu) - 2;
      const grounded = player.y < 12 && cpu.y < 12;
      // one coming down onto the other slides off to the side instead of landing inside them
      const landing =
        player.y < cpu.y + tall(cpu) &&
        cpu.y < player.y + tall(player) &&
        (player.y > cpu.y ? player.vy : cpu.vy) < 0;
      if (
        Math.abs(gap) < room &&
        (grounded || landing) &&
        !player.ghost &&
        !cpu.ghost &&
        player.state !== 'down' &&
        cpu.state !== 'down'
      ) {
        const way = gap >= 0 ? 1 : -1;
        const apart = grounded ? room - Math.abs(gap) : Math.min(room - Math.abs(gap), 170 * dt);
        const was = player.x;
        player.x = clamp(player.x - (way * apart) / 2, LEFT, RIGHT);
        // against a wall, the one with room takes what the other could not
        cpu.x = clamp(cpu.x + way * (apart - Math.abs(player.x - was)), LEFT, RIGHT);
        const short = room - Math.abs(cpu.x - player.x);
        if (grounded && short > 0) player.x = clamp(player.x - way * short, LEFT, RIGHT);
      }
      stepPack(match, cpu, player, dt);
      for (const each of match.shots) stepShot(match, each, dt);
      match.shots = match.shots.filter((each) => !each.done);
      if (cpu.hp <= 0 && cpu.mates > 1) {
        // that one sits the rest out, and the next of the pack steps in as it gets up
        cpu.mates -= 1;
        cpu.hp = cpu.def.energy;
        cpu.crackUsed = false;
        cpu.cracked = 0;
        match.events.push({ type: 'tag', side: 1 });
      } else if (cpu.hp <= 0) endRound(match, 0, false);
      else if (player.hp <= 0) endRound(match, 1, false);
      else if (match.clock <= 0) {
        match.clock = 0;
        endRound(match, player.hp / player.def.energy >= cpu.hp / cpu.def.energy ? 0 : 1, true);
      }
      break;
    }
    case 'dizzy': {
      const won = match.roundWinner === 0 ? player : cpu;
      const lost = match.roundWinner === 0 ? cpu : player;
      for (const each of match.f) {
        each.t += dt;
        move(each, dt);
      }
      const asked = won.side === 0 ? pad.b || pad.a : match.t >= 1.1;
      if (asked && match.t >= 0.5 && won.y <= 0) {
        match.phase = 'finisher';
        match.t = 0;
        match.events.push({ type: 'finisher', side: won.side });
      } else if (match.t >= DIZZY_SECONDS) {
        set(lost, 'down');
        set(won, 'win');
        match.phase = 'ko';
        match.t = 0;
        match.koSeconds = 1.6;
      }
      break;
    }
    case 'finisher':
      if (match.t >= FINISH_SECONDS) {
        match.finished = true;
        match.phase = 'ko';
        match.t = 0;
        match.koSeconds = 1.4;
        const won = match.roundWinner === 0 ? player : cpu;
        const lost = match.roundWinner === 0 ? cpu : player;
        set(won, 'win');
        set(lost, 'down');
        lost.gone = ['fur', 'sweep', 'wail', 'stampede', 'jam', 'enlighten'].includes(
          won.def.finisher.kind,
        );
      }
      break;
    case 'ko':
      for (const each of match.f) {
        each.t += dt;
        each.vx *= 1 - Math.min(1, dt * 8);
        move(each, dt);
      }
      if (match.t >= match.koSeconds) {
        const champion = match.f.find((each) => each.wins >= match.toWin);
        if (champion !== undefined) {
          match.winner = champion.side;
          match.phase = 'end';
        } else {
          match.round += 1;
          resetRound(match);
        }
      }
      break;
    case 'end':
      break;
  }
}
