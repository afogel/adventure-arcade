// The story: two people under one umbrella, finding their way through the exhibition together
// on a rainy night, in a garden three hundred years old. It's told in two ways. Between scenes there is a short cutscene of them walking the
// wet path from one light to the next, with a few lines of words; and in every scene they're
// there at the edge of the picture, small, watching what you do.
import { clamp, img } from '../engine/draw';
import {
  BG_PATH,
  COUPLE_BACK,
  COUPLE_BACK_CELL,
  COUPLE_WALK,
  COUPLE_WALK_CELL,
  CUTS,
  CUT_W,
  PATH_W,
  VISITORS,
  VISITORS_CELL,
} from './assets.js';
import { WORLD_H, WORLD_W, canvasOf, mix, rgba, seeded } from './world';
import type { Colour, World } from './world';
import { t } from './i18n';

/** What's said on the way to each scene, in order; the last is said on the way out. (The crow is
 * the one that flies through his shots in Shibuya Scramble.) */
export const BEATS: readonly (readonly string[])[] = [
  [
    t('"It\'s raining."'),
    t('"It\'s better in the rain."'),
    t('One umbrella between you,'),
    t('and a crowd at the gate.'),
  ],
  [
    t('"They changed colour'),
    t('when you pushed one."'),
    t('A small girl is explaining'),
    t('the eggs to her father.'),
  ],
  [
    t('Three friends take the same'),
    t('photo, one after another.'),
    t('You take one of all three,'),
    t('no crow in it. They bow.'),
  ],
  [
    t('"Listen. The tide comes'),
    t('in here from the bay."'),
    t('An old couple nods, as if'),
    t('they had arranged it.'),
  ],
  [
    t('"That one sang back to you."'),
    t('"It sang back to us."'),
    t("A boy on his father's"),
    t('shoulders reaches for it.'),
  ],
  [
    t('Tourists whisper in four'),
    t('languages. It all sounds'),
    t('like the same word.'),
    t('The rain thins to a mist.'),
  ],
  [
    t('"One more?"'),
    t('"One more."'),
    t('Everyone is drifting'),
    t('the same way, toward the lawn.'),
  ],
];

/** The colour of the light waiting at the end of each walk. */
const AHEAD: readonly Colour[] = [
  [255, 150, 210],
  [120, 255, 170],
  [120, 200, 255],
  [190, 140, 255],
  [150, 255, 190],
  [255, 190, 120],
  [255, 170, 220],
];

const walkSheet = img(COUPLE_WALK);
const backSheet = img(COUPLE_BACK);
const visitorSheet = img(VISITORS);
const pathArt = img(BG_PATH);
/** A painted panel for each cutscene, wider than the screen: the view drifts across it. */
const panels = CUTS.map((src) => img(src));
/**
 * Where the view starts and ends on each panel (its left edge, in panel pixels): from the two
 * of them, toward whatever the words are about.
 */
const PANS: readonly (readonly [number, number])[] = [
  [180, 390],
  [230, 540],
  [0, 380],
  [240, 500],
  [240, 540],
  [60, 480],
  [100, 520],
];
const [WALK_W = 1, WALK_H = 1] = COUPLE_WALK_CELL;
const [BACK_W = 1, BACK_H = 1] = COUPLE_BACK_CELL;
const [VISITOR_W = 1, VISITOR_H = 1] = VISITORS_CELL;
const VISITOR_KINDS = 7;
const ready = (image: HTMLImageElement): boolean => image.complete && image.naturalWidth > 0;

/** How the two of them are standing, and what they were doing before, for the change between. */
const stance = { now: 0, before: 0, since: 0 };

export interface PairPose {
  /** seconds, for the walk cycle and the small idle motions */
  time: number;
  walking: boolean;
  /** -1 looking left .. 1 looking right */
  look: number;
  /** the light on them: the edge that faces it takes this colour */
  rim: readonly number[];
  /** how much the wind is leaning the umbrella, -1..1 */
  wind: number;
  /** standing: 0 just watching, 1 she points, 2 heads together, 3 he takes a picture */
  act?: number;
}

/**
 * The two of them, seen from behind under one umbrella, about 30 pixels tall at scale 1, standing
 * with their feet at (x, foot). All rectangles: they are pixel people.
 */
export function drawPair(
  g: CanvasRenderingContext2D,
  x: number,
  foot: number,
  scale: number,
  pose: PairPose,
): void {
  const { time, walking } = pose;
  if (ready(walkSheet) && ready(backSheet)) {
    // the painted pair: a six-step walk seen from the side, and four ways of standing, from behind
    g.save();
    g.imageSmoothingEnabled = false;
    if (walking) {
      const frame = Math.floor(time * 6) % 6;
      const w = (WALK_W * scale) / 2;
      const h = (WALK_H * scale) / 2;
      g.drawImage(
        walkSheet,
        frame * WALK_W,
        0,
        WALK_W,
        WALK_H,
        Math.round(x - w / 2),
        Math.round(foot - h),
        w,
        h,
      );
    } else {
      const want = Math.round(clamp(pose.act ?? 0, 0, 3));
      if (want !== stance.now) {
        stance.before = stance.now;
        stance.now = want;
        stance.since = time;
      }
      // a new scene starts its own clock
      if (time < stance.since) stance.since = time - 1;
      // one way of standing melts into the next: nothing snaps
      const turned = clamp((time - stance.since) / 0.9, 0, 1);
      const w = BACK_W * scale;
      const h = BACK_H * scale;
      const alpha = g.globalAlpha;
      for (const [frame, share] of [
        [stance.before, 1 - turned],
        [stance.now, turned],
      ] as const) {
        if (share <= 0) continue;
        g.globalAlpha = alpha * (share >= 1 ? 1 : Math.sqrt(share));
        g.drawImage(
          backSheet,
          frame * BACK_W,
          0,
          BACK_W,
          BACK_H,
          Math.round(x - w / 2),
          Math.round(foot - h),
          w,
          h,
        );
      }
    }
    g.restore();
    return;
  }
  const step = walking ? Math.floor(time * 3.2) % 2 : 0;
  const rim = rgba(pose.rim, 0.9);
  g.save();
  g.translate(Math.round(x), Math.round(foot));
  g.scale(scale, scale);

  const person = (
    at: number,
    tall: number,
    coat: string,
    hair: string,
    scarf: string | null,
    phase: number,
  ): void => {
    const stride = walking ? (step + phase) % 2 : 0;
    // a step dips the body a pixel; standing, a slow breath lifts the shoulders now and then
    const bob = walking ? stride : 0;
    const breath = !walking && Math.sin(time * 1.5 + phase * 2.1) > 0.55 ? 1 : 0;
    // weight shifts from foot to foot every so often
    const lean = !walking && Math.sin(time * 0.23 + phase * 1.7) > 0.8 ? 1 : 0;
    const top = -tall + bob;
    g.fillStyle = coat;
    // legs
    g.fillRect(at - 2 + lean, -7, 2, 7 - (stride === 1 ? 1 : 0));
    g.fillRect(at + 1 + lean, -7, 2, 7 - (stride === 0 && walking ? 1 : 0));
    // coat
    g.fillRect(at - 3 + lean, top + 5 - breath, 7, tall - 11 + breath);
    g.fillStyle = rim;
    g.fillRect(at + 3 + lean, top + 6, 1, tall - 13);
    if (scarf !== null) {
      g.fillStyle = scarf;
      g.fillRect(at - 2 + lean, top + 4 - breath, 5, 2);
      // the scarf's tail lifts in the wind
      g.fillRect(at - 3 + lean - (pose.wind > 0.4 ? 1 : 0), top + 6 - breath, 1, 3);
    }
    // head, turning a little toward whatever is happening
    const turn = Math.round(clamp(pose.look, -1, 1));
    g.fillStyle = hair;
    g.fillRect(at - 2 + lean + turn, top - breath, 4, 4);
    g.fillStyle = rim;
    g.fillRect(at + 2 + lean + turn, top + 1 - breath, 1, 2);
  };

  person(-5, 30, '#2b2748', '#141126', null, 0);
  person(5, 26, '#3a2c5e', '#191330', '#e8a0c0', 1);

  // the umbrella, held between them; the wind leans it
  const tilt = Math.round(pose.wind * 1.5);
  const up = walking ? step : 0;
  g.fillStyle = '#0d0b1c';
  g.fillRect(0, -40 + up, 1, 22);
  const canopy: readonly (readonly [number, number])[] = [
    [-5, 10],
    [-9, 18],
    [-12, 24],
    [-13, 26],
  ];
  canopy.forEach(([left, wide], row) => {
    g.fillStyle = row === 0 ? '#5a4c9c' : '#3a2f6a';
    g.fillRect(left + tilt, -45 + row + up, wide, 1);
  });
  g.fillStyle = rim;
  g.fillRect(7 + tilt, -44 + up, 3, 1);
  g.fillRect(10 + tilt, -43 + up, 2, 1);
  // rain gathers on the rim and lets go, drop by drop
  for (const [edge, offset] of [
    [-13, 0],
    [12, 0.9],
    [-4, 1.7],
  ] as const) {
    const fall = (time * 0.7 + offset) % 2.2;
    if (fall < 1) {
      g.fillStyle = `rgba(200,210,255,${String(Math.round((1 - fall) * 60) / 100)})`;
      g.fillRect(edge + tilt, -41 + up + Math.round(fall * fall * 30), 1, 2);
    }
  }
  g.restore();
}

export interface Interlude {
  /** start the walk to scene `beat` (0 = from the gate) */
  begin: (beat: number) => void;
  update: (dt: number) => void;
  back: () => void;
  light: () => void;
  front: () => void;
  /** seconds since it began, and how long it runs */
  time: () => number;
  length: number;
}

const GROUND = 372;
const LANTERN_GAP = 170;

/**
 * The cutscene between scenes: the two of them walking the wet path at night, past stone
 * lanterns, towards the colour of whatever is next. `say` writes a centred line of words.
 */
export function interlude(
  world: World,
  say: (text: string, y: number, colour: string, alpha: number) => void,
  others: Crowd,
): Interlude {
  const { ctx } = world;
  const random = seeded(909);
  const [skyCanvas, sky] = canvasOf(WORLD_W, WORLD_H);
  const fall = sky.createLinearGradient(0, 0, 0, GROUND);
  fall.addColorStop(0, '#07061a');
  fall.addColorStop(0.7, '#1c1a46');
  fall.addColorStop(1, '#3a3068');
  sky.fillStyle = fall;
  sky.fillRect(0, 0, WORLD_W, GROUND);
  sky.fillStyle = '#0a0916';
  sky.fillRect(0, GROUND, WORLD_W, WORLD_H - GROUND);
  // far towers with a few windows still lit, and nearer pines; each loops as the walk scrolls
  const towers = Array.from({ length: 9 }, (_, i) => ({
    x: i * 58 + random() * 20,
    w: 18 + random() * 16,
    h: 60 + random() * 90,
    windows: Array.from({ length: 7 }, () => [random(), random(), random()] as const),
  }));
  const pines = Array.from({ length: 8 }, (_, i) => ({
    x: i * 74 + random() * 30,
    h: 70 + random() * 60,
    w: 44 + random() * 30,
  }));
  let beat = 0;
  let time = 0;
  const LENGTH = 13;
  const colour = (): Colour => AHEAD[beat % AHEAD.length] ?? [255, 255, 255];
  const scroll = (): number => (world.reduceMotion ? 0 : time * 16);
  /** this cutscene's painted panel, once it has loaded */
  const panel = (): HTMLImageElement | null => {
    const art = panels[beat % panels.length];
    return art && ready(art) ? art : null;
  };
  /** where the view is on the panel: it sets off gently and settles as gently */
  const panelPan = (): number => {
    const [from, to] = PANS[beat % PANS.length] ?? [0, 0];
    const t = world.reduceMotion ? 0.5 : clamp((time - 0.6) / (LENGTH - 1.6), 0, 1);
    const eased = t * t * (3 - 2 * t);
    return Math.round(clamp(from + (to - from) * eased, 0, CUT_W - WORLD_W));
  };
  /** how far along the painted path the view has drifted */
  const pan = (): number =>
    Math.round(clamp(((beat * 97) % 300) + scroll(), 0, Math.max(0, PATH_W - WORLD_W)));
  /** where each lantern stands on screen right now */
  const lanterns = (): number[] => {
    if (ready(pathArt)) return [300, 409, 507, 653].map((x) => x - pan());
    const offset = scroll() % LANTERN_GAP;
    return [0, 1, 2].map((k) => 250 + k * LANTERN_GAP - offset - LANTERN_GAP);
  };

  /** The words, a line at a time, and all of them away again before the next light. */
  const words = (): void => {
    const lines = BEATS[beat % BEATS.length] ?? [];
    const leaving = clamp((LENGTH - 0.4 - time) / 2, 0, 1);
    lines.forEach((line, i) => {
      // each line comes up slowly out of the dark, well after the one before
      const t = clamp((time - 1.2 - i * 1.8) / 2, 0, 1);
      const shown = t * t * (3 - 2 * t);
      if (shown <= 0) return;
      say(line, 92 + i * 16 + (i >= 2 ? 10 : 0), '#f1e6ff', shown * leaving);
    });
  };

  return {
    length: LENGTH,
    time: () => time,
    begin: (next) => {
      beat = next;
      time = 0;
    },
    update: (dt) => {
      time += dt;
    },
    back: () => {
      const art = panel();
      if (art) {
        ctx.drawImage(art, -panelPan(), 0);
        return;
      }
      if (ready(pathArt)) {
        // the painted garden path: the view drifts along it as they walk
        ctx.drawImage(pathArt, -pan(), 0);
        return;
      }
      ctx.drawImage(skyCanvas, 0, 0);
      const far = scroll() * 0.12;
      for (const tower of towers) {
        const x = ((((tower.x - far) % 522) + 522) % 522) - 60;
        ctx.fillStyle = '#12112c';
        ctx.fillRect(
          Math.round(x),
          Math.round(GROUND - 40 - tower.h),
          Math.round(tower.w),
          Math.round(40 + tower.h),
        );
        for (const [u, v, w] of tower.windows) {
          // now and then a window goes dark, or one comes on
          if (Math.sin(world.clock * 0.2 + w * 40) < -0.6) continue;
          ctx.fillStyle = `rgba(255,220,160,${String(0.25 + w * 0.3)})`;
          ctx.fillRect(
            Math.round(x + 2 + u * (tower.w - 5)),
            Math.round(GROUND - 36 - tower.h + v * (tower.h - 20)),
            2,
            2,
          );
        }
      }
      const mid = scroll() * 0.45;
      ctx.fillStyle = '#0b0a1c';
      for (const pine of pines) {
        const x = ((((pine.x - mid) % 592) + 592) % 592) - 90;
        // each pine sways very slightly in the wind, crown more than trunk
        const sway = world.reduceMotion ? 0 : Math.sin(world.clock * 0.5 + pine.x) * 2;
        ctx.fillRect(Math.round(x + pine.w / 2 - 2), GROUND - 30, 4, 34);
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.ellipse(
            x + pine.w / 2 + sway * (k / 3),
            GROUND - 24 - (pine.h * k) / 4,
            (pine.w / 2) * (1 - k * 0.2),
            pine.h / 7,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      // the wet path: a paler band, and streaks of sheen that slide by underfoot
      ctx.fillStyle = '#14122a';
      ctx.fillRect(0, GROUND + 8, WORLD_W, 44);
      const near = scroll();
      for (let k = 0; k < 26; k++) {
        const x = ((((k * 53 - near * (0.8 + (k % 3) * 0.15)) % 360) + 360) % 360) - 20;
        const y = GROUND + 10 + ((k * 17) % 40);
        const shine = 0.05 + 0.05 * Math.sin(world.clock * 1.1 + k);
        ctx.fillStyle = `rgba(190,180,255,${String(Math.round(shine * 100) / 100)})`;
        ctx.fillRect(Math.round(x), y, 6 + (k % 4) * 3, 1);
      }
      // each lantern's light lies in a long wavering streak on the wet stone
      const c = colour();
      for (const x of lanterns()) {
        for (let row = 0; row < 40; row += 2) {
          const wobble = Math.round(Math.sin(world.clock * 2 + row * 0.6 + x) * 1.5);
          ctx.fillStyle = rgba(c, 0.16 * (1 - row / 40));
          ctx.fillRect(Math.round(x) - 3 + wobble, GROUND + 10 + row, 7, 1);
        }
      }
    },
    light: () => {
      const c = colour();
      const along = clamp(time / LENGTH, 0, 1);
      if (panel()) {
        // the painting has its own lights: just a breath of the next colour, swelling from ahead
        world.blob(WORLD_W + 30, 300, 80 + 120 * along, c, 0.1 + 0.16 * along);
        return;
      }
      // what's ahead: its colour swells at the end of the path as they get near
      world.blob(WORLD_W + 20, GROUND - 40, 90 + 150 * along, c, 0.16 + 0.3 * along);
      world.blob(WORLD_W, GROUND + 20, 160 * along, c, 0.2 * along, 0.3);
      others.light(GROUND + 46, 2, scroll() * 1.3);
      for (const x of lanterns()) {
        // a lantern flame is never steady
        const flicker = 0.85 + 0.15 * Math.sin(world.clock * 7 + x) * Math.sin(world.clock * 2.3);
        if (ready(pathArt)) {
          world.blob(x, 292, 38, [255, 190, 110], 0.4 * flicker);
          world.blob(x, 372, 44, [255, 170, 90], 0.14 * flicker, 0.3);
          continue;
        }
        world.blob(x, GROUND - 18, 46, mix(c, [255, 230, 190], 0.4), 0.42 * flicker);
        world.blob(x, GROUND + 14, 50, c, 0.22 * flicker, 0.3);
      }
    },
    front: () => {
      const c = colour();
      if (panel()) {
        words();
        return;
      }
      for (const x0 of ready(pathArt) ? [] : lanterns()) {
        const x = Math.round(x0);
        ctx.fillStyle = '#0a0916';
        ctx.fillRect(x - 6, GROUND - 31, 13, 3);
        ctx.fillRect(x - 4, GROUND - 34, 9, 3);
        ctx.fillRect(x - 5, GROUND - 28, 11, 12);
        ctx.fillRect(x - 2, GROUND - 16, 5, 22);
        ctx.fillRect(x - 5, GROUND + 6, 11, 4);
        ctx.fillStyle = rgba(mix(c, [255, 240, 210], 0.6));
        ctx.fillRect(x - 3, GROUND - 26, 7, 8);
        ctx.fillStyle = '#0a0916';
        ctx.fillRect(x, GROUND - 26, 1, 8);
      }
      const pose: PairPose = {
        time,
        walking: !world.reduceMotion,
        look: time > LENGTH * 0.55 ? 1 : 0,
        rim: mix(c, [255, 255, 255], 0.3),
        wind: Math.sin(world.clock * 0.4),
      };
      // everyone else on the path tonight, a little nearer than they are
      others.front(GROUND + 46, 2, scroll() * 1.3, WORLD_W);
      // their reflection first, upside down in the wet path
      if (!ready(pathArt)) {
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.translate(0, (GROUND + 34) * 2);
        ctx.scale(1, -1);
        drawPair(ctx, 118, GROUND + 34, 2, pose);
        ctx.restore();
      }
      drawPair(ctx, 118, GROUND + 34, 2, pose);
      words();
    },
  };
}

/* ---------- everyone else who came out in the rain ---------- */

interface Visitor {
  /** offset from the group's place, and height in pixels */
  dx: number;
  tall: number;
  coat: string;
  /** a clear vinyl umbrella, a phone held up for a picture, or a child's pointing arm */
  umbrella: boolean;
  phone: boolean;
  child: boolean;
}

interface Group {
  x: number;
  /** pixels a second; negative walks left */
  speed: number;
  phase: number;
  people: Visitor[];
  /** which painted group this is, once the art has loaded */
  kind: number;
}

export interface Crowd {
  /** a new set of people for scene `index` */
  gather: (index: number) => void;
  update: (dt: number) => void;
  /** camera flashes, on the light buffer */
  light: (foot: number, scale: number, shift: number) => void;
  /** `shift` slides everyone left (the cutscene's scrolling path); `lookX` is what they turn to */
  front: (foot: number, scale: number, shift: number, lookX: number | null) => void;
}

const COATS = ['#2a2748', '#372c52', '#223246', '#402a42', '#2c364a'] as const;
/** how wide the stretch of path is that people wander along before coming round again */
const SPAN = 460;

/**
 * The other visitors: a family showing a child the lights, friends taking each other's picture,
 * couples and tourists wandering through. Small dark figures along the front of every scene.
 */
export function crowd(world: World): Crowd {
  let groups: Group[] = [];
  const adult = (dx: number, random: () => number, extra: Partial<Visitor> = {}): Visitor => ({
    dx,
    tall: 25 + Math.floor(random() * 6),
    coat: COATS[Math.floor(random() * COATS.length)] ?? '#1a1830',
    umbrella: random() < 0.5,
    phone: false,
    child: false,
    ...extra,
  });
  const makers: readonly ((random: () => number) => Visitor[])[] = [
    // a parent and a child who has a lot to point at
    (random) => [
      adult(0, random, { umbrella: true }),
      { ...adult(8, random), tall: 15, child: true, umbrella: false },
    ],
    // three friends, one always taking a picture
    (random) => [
      adult(-9, random),
      adult(0, random),
      adult(10, random, { phone: true, umbrella: false }),
    ],
    // a couple, close together
    (random) => [adult(0, random, { umbrella: true }), adult(7, random, { umbrella: false })],
    // a tourist on their own, photographing everything
    (random) => [adult(0, random, { phone: true, umbrella: false })],
    // a family of four
    (random) => [
      adult(-8, random, { umbrella: true }),
      { ...adult(0, random), tall: 13, child: true, umbrella: false },
      { ...adult(7, random), tall: 17, child: true, umbrella: false },
      adult(15, random),
    ],
  ];
  /** how far through a stop-and-look a group is: they stroll, pause, stroll */
  const strolling = (group: Group): boolean => Math.sin(world.clock * 0.11 + group.phase) > 0.1;
  /** seconds since this photographer's last flash (they take one every so often) */
  const sinceFlash = (group: Group): number => (world.clock + group.phase * 3) % 16;
  const place = (group: Group, shift: number): number =>
    ((((group.x - shift) % SPAN) + SPAN) % SPAN) - 70;

  return {
    gather: (index) => {
      const random = seeded(300 + index * 17);
      groups = [0, 1, 2, 3].map((k) => {
        const make = makers[(index + k * 2 + Math.floor(random() * 2)) % makers.length];
        return {
          x: 90 + k * 115 + random() * 50,
          speed: (random() < 0.5 ? -1 : 1) * (1.2 + random() * 1.6),
          phase: random() * 30,
          people: make ? make(random) : [],
          // any but the second on the sheet, who look too much like our two
          kind: [0, 2, 3, 4, 5, 6][(index + k * 5 + Math.floor(random() * 3)) % 6] ?? 0,
        };
      });
    },
    update: (dt) => {
      if (world.reduceMotion) return;
      for (const group of groups) if (strolling(group)) group.x += group.speed * dt;
    },
    light: (foot, scale, shift) => {
      for (const group of groups) {
        const painted = ready(visitorSheet);
        const person = painted
          ? group.kind === 3
            ? group.people[0]
            : undefined
          : group.people.find((p) => p.phone);
        const since = sinceFlash(group);
        if (!person || since > 0.6 || strolling(group)) continue;
        const x = place(group, shift) + person.dx * scale;
        world.blob(
          x,
          foot - person.tall * scale,
          30 * scale,
          [255, 240, 220],
          // a soft glow from the screen, not a flash: up quickly, away slowly
          0.16 * Math.min(1, since / 0.08) * (1 - since / 0.6),
        );
      }
    },
    front: (foot, scale, shift, lookX) => {
      const g = world.ctx;
      for (const group of groups) {
        const walking = strolling(group) && !world.reduceMotion;
        const gx = place(group, shift);
        const facing = group.speed < 0 ? -1 : 1;
        if (ready(visitorSheet)) {
          // the painted visitors: a step's bob as they stroll, and the children can't keep still
          const bob = walking ? Math.floor(world.clock * 1.8 + group.phase) % 2 : 0;
          const child = group.kind >= 5;
          const hop = child && !walking && Math.sin(world.clock * 1.3 + group.phase) > 0.8 ? 1 : 0;
          const w = VISITOR_W * scale * 0.8;
          const h = VISITOR_H * scale * 0.8;
          g.save();
          g.imageSmoothingEnabled = false;
          g.drawImage(
            visitorSheet,
            (group.kind % VISITOR_KINDS) * VISITOR_W,
            0,
            VISITOR_W,
            VISITOR_H,
            Math.round(gx - w / 2),
            Math.round(foot - h + (bob - hop) * scale),
            w,
            h,
          );
          g.restore();
          continue;
        }
        g.save();
        g.translate(Math.round(gx), Math.round(foot));
        g.scale(scale, scale);
        group.people.forEach((person, i) => {
          const t = world.clock * (person.child ? 4.2 : 3) + group.phase + i;
          const step = walking ? Math.floor(t) % 2 : 0;
          // children can't stand still: a little hop now and then
          const hop = person.child && !walking && Math.sin(world.clock * 2.4 + i) > 0.7 ? 2 : 0;
          const top = -person.tall + step - hop;
          const x = person.dx;
          const look =
            !walking && lookX !== null ? Math.round(clamp((lookX - gx) / 80, -1, 1)) : facing;
          g.fillStyle = person.coat;
          const leg = person.child ? 4 : 7;
          g.fillRect(x - 2, -leg - hop, 2, leg - (step === 1 ? 1 : 0));
          g.fillRect(x + 1, -leg - hop, 2, leg - (walking && step === 0 ? 1 : 0));
          g.fillRect(x - 3, top + 5, 6, person.tall - 5 - leg);
          g.fillStyle = '#0d0b1c';
          g.fillRect(x - 2 + look, top, 4, 4);
          g.fillStyle = 'rgba(200,180,255,0.7)';
          g.fillRect(x + (look >= 0 ? 2 : -3) + look, top + 1, 1, 2);
          if (person.child && !walking) {
            // pointing at it, to make sure the grown-ups have seen
            g.fillStyle = person.coat;
            g.fillRect(x + (look >= 0 ? 3 : -5), top + 4 - hop, 2, 1);
            g.fillRect(x + (look >= 0 ? 5 : -6), top + 3 - hop, 1, 1);
          }
          if (person.phone && !walking) {
            // the phone held up, its screen a small bright square
            g.fillStyle = person.coat;
            g.fillRect(x + (look >= 0 ? 3 : -5), top + 3, 2, 1);
            g.fillStyle = sinceFlash(group) < 0.3 ? '#ffffff' : '#9fd0ff';
            g.fillRect(x + (look >= 0 ? 5 : -7), top + 1, 2, 3);
          }
          if (person.umbrella) {
            // a clear vinyl umbrella: you can see the lights through it
            g.fillStyle = '#0d0b1c';
            g.fillRect(x + 3, top - 7 + (walking ? step : 0), 1, 14);
            const up = top - 11 + (walking ? step : 0);
            g.fillStyle = 'rgba(220,225,255,0.28)';
            g.fillRect(x - 3, up, 13, 1);
            g.fillRect(x - 5, up + 1, 17, 1);
            g.fillRect(x - 6, up + 2, 19, 1);
            g.fillStyle = 'rgba(240,240,255,0.55)';
            g.fillRect(x - 6, up + 3, 19, 1);
          }
        });
        g.restore();
      }
    },
  };
}
