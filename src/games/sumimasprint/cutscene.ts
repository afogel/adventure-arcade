// Sumimasprint: the candle-lighting cutscene at the Chabad mobile: its timing and how it is drawn
// (what an answer does is with the rules, in main.ts).
import { need } from '../engine/dom';
import { clamp, orDefault } from '../engine/draw';
import { CANDLE_COST, POINTS, WORLD_HEIGHT, WORLD_WIDTH } from './config';
import { t } from './i18n';
import { ctx, paintRect, paintText } from './screen';
import {
  HER_FRAME,
  HER_HEIGHT,
  HER_WIDTH,
  drawFrame,
  drawSprite,
  ready,
  runnerImg,
  sceneImgs,
  togetherImg,
} from './sprites';
import { blink, game } from './state';
import type { Choice, ScenePhase } from './state';

/*
 * Staged like a film, between letterbox bars, from Ariel's cutscene panels: ARRIVE (the wide shot,
 * panning from the van to the runner), ASK (the two close-ups over it, and his question), then
 * LIGHT in three shots (the rabbi passing the lit shamash across, the wick catching, then the
 * menorah drawn in code lighting candle by candle) and CHEER (the two of them behind the lit
 * menorah). SAD if the runner keeps going.
 */
/** Seconds each phase lasts (ASK waits for an answer). */
export const SCENE: Record<Exclude<ScenePhase, 'ask'>, number> = {
  arrive: 2.4,
  light: 6.2,
  cheer: 2.8,
  together: 3,
  shabbos: 3.2,
  card: 3.4,
  bless: 2.6,
  sad: 1.5,
};
/** The beats after the candles that lead straight on to another. */
type BeatPhase = 'cheer' | 'together' | 'shabbos' | 'card';
// after the candles, each beat follows the one before (a tap or a key skips ahead, as it does
// past the van pulling up and the candles being lit)
export const AFTER: Record<BeatPhase, ScenePhase> = {
  cheer: 'together',
  together: 'shabbos',
  shabbos: 'card',
  card: 'bless',
};
export function isBeat(phase: ScenePhase): phase is BeatPhase {
  return phase in AFTER;
}
const BAR = 26; // letterbox bar height
const PASS_SHOT = 1.7; // LIGHT: seconds on the candle being passed...
const WICK_SHOT = 3.1; // ...until this many on the wick catching, then the menorah
const CANDLE_X = [-16, -12, -8, -4, 4, 8, 12, 16]; // in menorah units, lit left to right
const CANDLE_AT = WICK_SHOT + 0.35; // seconds into LIGHT the first candle catches,
const CANDLE_GAP = 0.27; // and each next one after this long

/** The two answers, as world boxes under the close-ups. */
export const CHOICES: readonly {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  pick: Choice;
}[] = [
  { x: 12, y: 184, width: 64, height: 18, label: t('LIGHT'), pick: 'light' },
  { x: 84, y: 184, width: 64, height: 18, label: t('KEEP GOING'), pick: 'pass' },
];

/** How many candles are lit `elapsed` seconds into LIGHT (-1 before the menorah shot). */
export function candlesLit(elapsed: number): number {
  if (elapsed < WICK_SHOT) return -1;
  return clamp(Math.floor((elapsed - CANDLE_AT) / CANDLE_GAP) + 1, 0, CANDLE_X.length);
}

/**
 * Draws one of the cutscene panels filling the space between the bars, `pan` 0..1 across its
 * width and `zoom` times the bars' height. Returns where a point of the panel (0..1 across and
 * down) ends up on screen, for the glow laid over a flame.
 */
function drawPanel(
  image: HTMLImageElement,
  pan: number,
  zoom: number,
): (acrossShare: number, downShare: number) => [number, number] {
  const height = (WORLD_HEIGHT - 2 * BAR) * zoom,
    width = height * (640 / 352);
  const left = -(width - WORLD_WIDTH) * pan,
    top = BAR + (WORLD_HEIGHT - 2 * BAR - height) / 2;
  if (ready(image)) ctx.drawImage(image, left, top, width, height);
  else paintRect('#1b1530', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  return function (acrossShare, downShare) {
    return [left + acrossShare * width, top + downShare * height];
  };
}

/** A soft, flickering pool of candlelight at (x, y). */
function candleGlow(x: number, y: number, size: number): void {
  const radius = size * (1 + 0.08 * Math.sin(game.time * 19));
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, 'rgba(255,220,140,.55)');
  gradient.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** Ease in and out, 0..1. */
function ease(progress: number): number {
  const clamped = clamp(progress, 0, 1);
  return clamped * clamped * (3 - 2 * clamped);
}

/** One flame: a flickering teardrop of light, `unit` world pixels per menorah unit. */
function flame(x: number, y: number, unit: number, seed: number): void {
  const tall = 3 + (Math.sin(game.time * 17 + seed * 2.3) > 0.2 ? 1 : 0);
  const lean = Math.sin(game.time * 9 + seed) > 0.6 ? 0.5 : 0;
  ctx.fillStyle = 'rgba(255,170,60,.35)';
  ctx.beginPath();
  ctx.arc(x + 0.5 * unit, y - 2 * unit, 3 * unit, 0, Math.PI * 2);
  ctx.fill();
  paintRect('#ff8a2a', x - 0.5 * unit + lean * unit, y - tall * unit, 2 * unit, tall * unit);
  paintRect('#ffd84a', x + lean * unit, y - (tall - 0.5) * unit, 1 * unit, (tall - 1) * unit);
  paintRect('#fff6d0', x + lean * unit, y - 1.5 * unit, 1 * unit, 1 * unit);
}

/**
 * The menorah, drawn rather than cut from a sheet so each candle can catch on its own: centre
 * `centerX`, base on `baseY`, `unit` world pixels per unit, `lit` candles burning (-1: not even
 * the shamash).
 */
function drawMenorah(centerX: number, baseY: number, unit: number, lit: number): void {
  const gold = '#f0c050',
    shade = '#b8862a',
    dark = '#3a2410';
  /** A rectangle in menorah units, relative to the centre of the base. */
  const block = function (
    color: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    paintRect(color, centerX + x * unit, baseY + y * unit, width * unit, height * unit);
  };
  // outline first, a unit larger all round, then the gold over it
  const layers: [string, number][] = [
    [dark, 0.5],
    [gold, 0],
  ];
  for (const [color, grow] of layers) {
    block(color, -10 - grow, -2 - grow, 20 + 2 * grow, 2 + 2 * grow);
    block(color, -4 - grow, -4 - grow, 8 + 2 * grow, 2 + 2 * grow);
    block(color, -1 - grow, -35 - grow, 2 + 2 * grow, 31 + 2 * grow);
    // four pairs of arms, each a wider U with its bar lower down
    for (let arm = 1; arm <= 4; arm++) {
      const barY = -24 + 3 * arm;
      block(color, -4 * arm - grow, -30 - grow, 1.5 + 2 * grow, barY + 30 + 1.5 + 2 * grow);
      block(color, 4 * arm - 1.5 - grow, -30 - grow, 1.5 + 2 * grow, barY + 30 + 1.5 + 2 * grow);
      block(color, -4 * arm - grow, barY - grow, 8 * arm + 2 * grow, 1.5 + 2 * grow);
    }
    for (const candleX of CANDLE_X)
      block(color, candleX - 1.5 - grow, -32 - grow, 3 + 2 * grow, 2 + 2 * grow);
    block(color, -1.5 - grow, -36 - grow, 3 + 2 * grow, 2 + 2 * grow);
  }
  block(shade, -10, -0.8, 20, 0.8);
  block(shade, 0.3, -35, 0.7, 31);
  // candles, then their flames
  const drawCandle = function (x: number, top: number, burning: boolean, seed: number): void {
    block('#fff6e6', x - 0.5, top, 1, 4);
    block(dark, x - 0.2, top - 0.8, 0.4, 0.8);
    if (burning) flame(centerX + (x - 0.5) * unit, baseY + (top - 0.4) * unit, unit * 0.8, seed);
  };
  CANDLE_X.forEach(function (candleX, index) {
    drawCandle(candleX, -36, index < lit, index);
  });
  // the shamash, taller in the middle
  drawCandle(0, -40, lit >= 0, 9);
}

/** The warm light the lit candles throw, brighter with each one. */
function warmGlow(centerX: number, centerY: number, strength: number): void {
  const gradient = ctx.createRadialGradient(centerX, centerY, 2, centerX, centerY, 90);
  gradient.addColorStop(0, `rgba(255,190,90,${String(0.55 * strength)})`);
  gradient.addColorStop(0.5, `rgba(255,140,60,${String(0.22 * strength)})`);
  gradient.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
}

/** `count` twinkling motes circling (centerX, centerY), up to `spread` px out. */
function sparkles(centerX: number, centerY: number, spread: number, count: number): void {
  for (let index = 0; index < count; index++) {
    const angle = index * 2.4 + game.time * 0.8;
    const radius = spread * (0.4 + (0.6 * ((index * 37) % 10)) / 10);
    if (Math.sin(game.time * 6 + index) > 0.3)
      paintRect(
        index % 2 !== 0 ? '#ffd84a' : '#fff6d0',
        centerX + Math.cos(angle) * radius,
        centerY + Math.sin(angle) * radius * 0.6,
        1,
        1,
      );
  }
}

/** Text typed out a letter at a time, `rate` letters a second from `elapsed` = 0. */
function typed(text: string, elapsed: number, rate?: number): string {
  return text.slice(0, Math.max(0, Math.floor(elapsed * orDefault(rate, 24))));
}

/** The runner from behind, `size` times bigger, feet at (x, y). */
function drawRunnerBig(x: number, y: number, size: number, frame: number): void {
  drawFrame(
    runnerImg(),
    frame,
    HER_WIDTH,
    HER_HEIGHT,
    x,
    y,
    false,
    HER_WIDTH * size,
    HER_HEIGHT * size,
  );
}

/**
 * The rabbi's family's business card, centred on (centerX, centerY): a menorah for a logo, the
 * family, the Shabbos table, and a number to call.
 */
function drawBusinessCard(centerX: number, centerY: number, elapsed: number): void {
  const cardWidth = 120,
    cardHeight = 68,
    left = Math.round(centerX - cardWidth / 2),
    top = Math.round(centerY - cardHeight / 2);
  paintRect('rgba(0,0,0,.45)', left + 3, top + 3, cardWidth, cardHeight);
  paintRect('#fff6e6', left, top, cardWidth, cardHeight);
  paintRect('#1b3a8a', left, top, cardWidth, 4);
  paintRect('#1b3a8a', left, top + cardHeight - 3, cardWidth, 3);
  drawMenorah(left + 16, top + 30, 0.55, CANDLE_X.length);
  candleGlow(left + 16, top + 10, 10);
  paintText(t('THE RABBI'), left + 30, top + 8, '#1b1530', 6);
  paintText(t('& FAMILY'), left + 30, top + 16, '#1b1530', 6);
  paintRect('#b8862a', left + 30, top + 25, 80, 1);
  paintText(t('SHABBOS MEALS'), left + 30, top + 29, '#1b3a8a', 5);
  paintText(t('EVERYONE WELCOME'), left + 30, top + 37, '#1b3a8a', 5);
  paintText(
    t('CALL US ANYTIME!'),
    left + cardWidth / 2,
    top + 50,
    blink(2) || elapsed < 1 ? '#c0392b' : '#1b1530',
    5,
    'center',
  );
}

export function drawScene(): void {
  const scene = game.scene;
  if (scene === null) return;
  const elapsed = scene.elapsed;
  const shots = sceneImgs[game.runner];
  ctx.save();
  paintRect('#000', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  if (scene.phase === 'arrive') {
    // the wide shot, panning from the van to the runner walking up
    drawPanel(shots[0], ease(elapsed / SCENE.arrive) * 0.85, 1);
  } else if (scene.phase === 'ask') {
    drawPanel(shots[0], 0.85, 1);
    ctx.fillStyle = 'rgba(13,10,26,.6)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    drawSprite('rabbi_face', 40, 168, false, 1, 2);
    if (game.runner === 'him') drawSprite('his_face', 122, 168, true, 1, 2);
    else drawRunnerBig(124, 176, 3, HER_FRAME.stand);
    // his question, in a speech bubble over the shot
    paintRect('#fff6e6', 8, 34, 144, 34);
    paintRect('#fff6e6', 30, 68, 6, 5);
    paintText(typed(t('SHALOM! DID YOU'), elapsed), 80, 40, '#1b1530', 6, 'center');
    paintText(typed(t('LIGHT CANDLES YET?'), elapsed - 0.6), 80, 52, '#1b1530', 6, 'center');
    if (elapsed > 1.2) {
      paintRect('rgba(13,10,26,.8)', 0, 168, WORLD_WIDTH, 46);
      paintText(
        t('-{s}s  +{n}  GLOW x2', { s: CANDLE_COST, n: POINTS.candles }),
        80,
        173,
        '#ffd84a',
        5,
        'center',
      );
      for (const [index, choice] of CHOICES.entries()) {
        const lit = index === 0;
        paintRect('#000', choice.x + 1, choice.y + 1, choice.width, choice.height);
        paintRect(lit ? '#ffd84a' : '#3a3160', choice.x, choice.y, choice.width, choice.height);
        paintText(
          choice.label,
          choice.x + choice.width / 2,
          choice.y + 6,
          lit ? '#1b1530' : '#fff6e6',
          5,
          'center',
        );
      }
    }
  } else if (scene.phase === 'light' && elapsed < PASS_SHOT) {
    // the lit shamash passed across, panning from his hand to the runner's
    drawPanel(shots[1], ease(elapsed / PASS_SHOT), 1.05);
  } else if (scene.phase === 'light' && elapsed < WICK_SHOT) {
    // the wick catching, the camera creeping in on the flame
    const shotProgress = (elapsed - PASS_SHOT) / (WICK_SHOT - PASS_SHOT);
    const toScreen = drawPanel(shots[2], 0.5, 1 + 0.15 * ease(shotProgress));
    const [flameX, flameY] = toScreen(0.5, 0.3);
    candleGlow(flameX, flameY, 16 + 26 * ease(shotProgress * 1.5));
    sparkles(flameX, flameY, 6, 8);
  } else if (scene.phase === 'light') {
    // the menorah on the van's folding table, candle by candle
    const lit = candlesLit(elapsed);
    paintRect('#140c12', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    warmGlow(80, 112, 0.25 + 0.75 * (Math.max(0, lit) / CANDLE_X.length));
    const zoom = 2 + ease((elapsed - WICK_SHOT) / (SCENE.light - WICK_SHOT)) * 0.4;
    paintRect('#5a3420', 0, 168, WORLD_WIDTH, 46);
    paintRect('#7a4a2a', 0, 168, WORLD_WIDTH, 3);
    drawMenorah(80, 170, zoom, Math.max(0, lit));
    drawSprite('rabbi_light', 26, 214, false, 1, 2);
    // sparkle round the candle about to catch
    if (lit < CANDLE_X.length)
      sparkles(80 + need(CANDLE_X[Math.max(0, lit)], 'candle') * zoom, 170 - 37 * zoom, 4, 6);
  } else if (scene.phase === 'cheer') {
    // the two of them behind the lit menorah
    // panning from the rabbi across the menorah to the runner
    const toScreen = drawPanel(shots[3], 0.15 + 0.7 * ease(elapsed / SCENE.cheer), 1);
    const [menorahX, menorahY] = toScreen(0.6, 0.62);
    candleGlow(menorahX, menorahY, 40);
    sparkles(80, 100, 60, 24);
  } else if (scene.phase === 'together') {
    // the two runners behind the lit menorah, panning from him across the candles to her
    const toScreen = drawPanel(togetherImg, 0.38 + 0.5 * ease(elapsed / SCENE.together), 1);
    const [menorahX, menorahY] = toScreen(0.58, 0.55);
    candleGlow(menorahX, menorahY, 34);
    sparkles(menorahX, menorahY - 6, 22, 14);
  } else if (scene.phase === 'shabbos' || scene.phase === 'bless') {
    // back on the street: the rabbi's close-up, and the runner's
    const bless = scene.phase === 'bless';
    drawPanel(shots[3], 0.5, 1);
    ctx.fillStyle = 'rgba(13,10,26,.6)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    if (bless) warmGlow(40, 140, 0.5);
    drawSprite(
      bless ? 'rabbi_cheer' : 'rabbi_face',
      40,
      bless ? 196 : 168,
      false,
      1,
      bless ? 3 : 2,
    );
    if (game.runner === 'him') drawSprite('his_face', 122, 168, true, 1, 2);
    else drawRunnerBig(124, 176, 3, HER_FRAME.stand);
    if (bless) sparkles(40, 120, 30, 16);
    paintRect('#fff6e6', 8, 34, 144, 34);
    paintRect('#fff6e6', 30, 68, 6, 5);
    const [firstLine, secondLine] = bless
      ? [t('TIZKE LEMITZVOS,'), t('TZADDIK!')]
      : [t('DO YOU HAVE WHERE'), t('TO DO SHABBOS?')];
    paintText(typed(firstLine, elapsed), 80, 40, '#1b1530', 6, 'center');
    paintText(typed(secondLine, elapsed - 0.7), 80, 52, bless ? '#b8862a' : '#1b1530', 6, 'center');
  } else if (scene.phase === 'card') {
    // his family's business card, handed across
    drawPanel(shots[3], 0.5, 1);
    ctx.fillStyle = 'rgba(13,10,26,.75)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    drawBusinessCard(80 - 150 * (1 - ease(elapsed / 0.6)), 118, elapsed);
  } else {
    drawPanel(shots[0], 0.85, 1);
    ctx.fillStyle = 'rgba(13,10,26,.7)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    drawSprite('rabbi_sad', 80, 180, false, 1, 3);
  }
  // letterbox bars slide in, and every shot opens from black
  const bars = Math.min(1, scene.total / 0.3) * BAR;
  paintRect('#000', 0, 0, WORLD_WIDTH, bars);
  paintRect('#000', 0, WORLD_HEIGHT - bars, WORLD_WIDTH, bars);
  const shotStarts = scene.phase === 'light' ? [0, PASS_SHOT, WICK_SHOT] : [0];
  if (isBeat(scene.phase) || scene.phase === 'bless')
    paintText(t('TAP'), WORLD_WIDTH - 4, WORLD_HEIGHT - 9, 'rgba(255,246,230,.5)', 4, 'right');
  else if (scene.phase === 'arrive' || scene.phase === 'light')
    paintText(t('SKIP >>'), WORLD_WIDTH - 4, WORLD_HEIGHT - 9, 'rgba(255,246,230,.5)', 4, 'right');
  for (const start of shotStarts) {
    const since = elapsed - start;
    if (since >= 0 && since < 0.25) {
      ctx.fillStyle = `rgba(0,0,0,${String(1 - since / 0.25)})`;
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }
  }
  // captions sit in the bottom bar
  const captions: Record<ScenePhase, string> = {
    arrive: t('A MITZVAH VAN!'),
    ask: '',
    light: '',
    cheer: t('MAZAL TOV! +{n}', { n: scene.points }),
    together: t('HAPPY CHANUKAH!'),
    shabbos: '',
    card: t('GIVE THEM A CALL!'),
    bless: '',
    sad: t('NEXT TIME!'),
  };
  let caption = captions[scene.phase];
  let captionFrom = 0; // when the caption starts typing, in seconds into the phase
  if (scene.phase === 'light') {
    if (elapsed < PASS_SHOT) caption = t('THE SHAMASH...');
    else if (elapsed < WICK_SHOT) {
      caption = t('THE WICK CATCHES');
      captionFrom = PASS_SHOT;
    } else {
      caption = t('ONE CANDLE AT A TIME');
      captionFrom = WICK_SHOT;
    }
  }
  if (caption !== '')
    paintText(
      typed(caption, elapsed - captionFrom, 30),
      80,
      WORLD_HEIGHT - 17,
      scene.phase === 'cheer' || scene.phase === 'together' ? '#ffd84a' : '#fff6e6',
      6,
      'center',
    );
  ctx.restore();
}
