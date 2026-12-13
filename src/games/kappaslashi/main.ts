// Kappaslashi: one day on Kappabashi, the kitchen-knife street, hunting for one knife (the
// level you pick). Three shops each sell their own version; test it on daikon and styrofoam
// packing peanuts by cutting into EXACTLY the pieces asked, in time, evenly and straight. Win a
// snobby shopkeeper's respect and they bring out their master's knife; buying ends the day.
// Seen through your own eyes: your hand holds the knife.
//
// The knives, shops, objects and days are data in data.ts; the cutting maths is geometry.ts. The
// world's numbers are in world.ts, the state in state.ts, the drawing (which only reads the state)
// in render.ts, and the overlays' machinery in overlays.ts. This module has, in order: respect,
// the day (street and shops), the opening cutscene, the test cuts and their combos, the frame
// (with the easing that makes it feel smooth), input, and what the HTML overlays show.
// Built into one inline script by tools/build-games.mjs.
import { reportProgress, reportScore, onLevelPick, levelLabel, stored } from '../engine/arcade';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp } from '../engine/draw';
import { byId, need } from '../engine/dom';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import {
  DAY_END,
  DAY_START,
  FAVOURITE_DOOR_CHANCE,
  FAVOURITE_DOORS,
  LEVELS,
  MASTER_CLUES,
  MASTER_QUALITIES,
  OBJECTS,
  RESPECT,
  SHOPS,
  TESTS_PER_SESSION,
} from './data';
import type { Knife, KnifeId, Level, Shop } from './data';
import { area, centroid, cut } from './geometry';
import { t } from './i18n';
import type { Pt } from './geometry';
import { KNIFE_ART, STORY_ART } from './assets.js';
import {
  CRUMB,
  DONE_TIME,
  EVEN_PAR,
  EVEN_POINTS,
  FOAM_NEAR,
  FOAM_PUSH,
  FOAM_SPREAD,
  HAND_EASE,
  HINT_TIME,
  HIT_STOP,
  HURRY,
  IDLE_HINT,
  LOPSIDED,
  LOPSIDED_MAX,
  MAX_SCORE,
  METER_EASE,
  OBJ_Y,
  PAR_POINTS,
  PEANUT_REACH,
  PIECE_EASE,
  PIECE_POINTS,
  QUALITY_POINTS,
  REST,
  SECOND_POINTS,
  SLIP,
  SPREAD,
  TAP_MAX,
  TIME_PER_PIECE,
  TRAIL_LIFE,
  WOBBLE_MAX,
  WORLD_H,
  WORLD_W,
} from './world';
import { canvas, reduceMotion, stage } from './screen';
import {
  ANGLE_SLACK,
  COMBOS,
  FOUND_KEY,
  LIGHTNING_LEFT,
  MIRROR_EVEN,
  QUICKDRAW_SECS,
  STREAK_MAX,
  angleGap,
} from './combos';
import type { ComboId } from './combos';
import { best, freshRespect, game, knifeOf, rollMasters, rollQuality } from './state';
import type { Drag, Game, Piece, Pose, StockItem, Test } from './state';
import { buzz, closeOf, ease, hhmm, near, pick, testMinutes, whyText } from './helpers';
import { onePeanut, outline } from './pictures';
import { bladeLine, evenCutsAcross, evenness, toLocal, toWorldPt, wander } from './cuts';
import { burst, pop, sparkle } from './effects';
import { draw } from './render';
import {
  ARRIVE_BEAT,
  BACKDROPS,
  add,
  arrive,
  button,
  el,
  endWait,
  hideOverlays,
  imgEl,
  setBackdrop,
  setPeek,
} from './overlays';
import type { Overlay } from './overlays';

/* ---------- respect ---------- */

/**
 * The keeper's respect changes by `delta` (losses scaled by how snobby they are). `label` names
 * what they reacted to, for the review at the end of the test.
 */
function judge(delta: number, label = ''): void {
  const shop = game.shop;
  if (!shop) return;
  // losses scaled by how snobby they are; gains shrink the more they already think of you
  const pickiness = 1 - game.respect[shop.id] / RESPECT.pickier;
  const change =
    delta < 0 ? Math.round(delta * shop.snob) : Math.max(1, Math.round(delta * pickiness));
  if (label !== '' && game.test) game.test.judged.push({ label, delta: change });
  game.respect[shop.id] = clamp(game.respect[shop.id] + change, 0, 100);
  // any slip breaks your clean streak
  if (change < 0) game.streak = 0;
  game.remark = {
    text: pick(change < 0 ? shop.bad : shop.good),
    good: change > 0,
    timeLeft: 2.2,
    life: 2.2,
    delta: change,
  };
}

/** Both clues a keeper can let slip: their own rumour, then how their knife ranks this game. */
function cluesOf(shop: Shop): string[] {
  const quality = game.masters[shop.id];
  const rank = SHOPS.filter((other) => game.masters[other.id] > quality).length;
  const best = need(
    SHOPS.find((other) => game.masters[other.id] === Math.max(...MASTER_QUALITIES)),
    'best shop',
  );
  const lineOf = (lines: readonly string[]): string =>
    need(lines[Math.floor(game.hearsay[shop.id] * lines.length)], 'line');
  return [
    lineOf(shop.rumours),
    lineOf(need(MASTER_CLUES[rank], 'clues')).replaceAll('{best}', best.name),
  ];
}

/** The next clue about their master's knife, if they now like you enough to let it slip. */
function newClue(shop: Shop): string | null {
  const earned = RESPECT.clues.filter((at) => game.respect[shop.id] >= at).length;
  if (earned <= game.clues[shop.id]) return null;
  game.clues[shop.id] = earned;
  return need(cluesOf(shop)[earned - 1], 'clue');
}

/** What you've heard about a shop's master's knife so far ('' for nothing yet). */
function heardAbout(shop: Shop): string {
  const heard = cluesOf(shop).slice(0, game.clues[shop.id]);
  return heard.length === 0 ? '' : t(' Heard: "{what}"', { what: heard.join(' ') });
}

/** If they think enough of you now, they bring a master's knife out of the back. */
function maybeBackRoom(shop: Shop): boolean {
  if (game.respect[shop.id] < RESPECT.backRoom || game.stock.some((item) => item.master))
    return false;
  // the knife you came for: their master's version, out from the back room
  game.stock = [{ id: game.level.knife, master: true }, ...game.stock];
  return true;
}

/* ---------- the day: street and shops ---------- */

/** Shops walked into today, for the backoffice analytics. */
const shopsSeen = new Set<string>();

function startDay(level: Level): void {
  unlockAudio();
  shopsSeen.clear();
  Object.assign(game, {
    level,
    minutes: DAY_START,
    testPoints: 0,
    testsDone: 0,
    mastery: {},
    respect: freshRespect(),
    banned: [],
    remark: null,
    hint: null,
    touch: null,
    hinted: false,
    seisukeClose: pick([17 * 60, 17 * 60 + 30, 18 * 60]),
    seisukeKnown: false,
    shop: null,
    purchase: null,
    quality: rollQuality(),
    tested: [],
    triedMaster: [],
    clues: { tsubaya: 0, seisuke: 0, kamaasa: 0 },
    masters: rollMasters(),
    hearsay: { tsubaya: Math.random(), seisuke: Math.random(), kamaasa: Math.random() },
    streak: 0,
    sessionsAt: { tsubaya: 0, seisuke: 0, kamaasa: 0 },
    pops: [],
    crumbs: [],
    flash: null,
    chop: null,
    streetSay: '',
    walked: false,
    atCorner: true,
  } satisfies Partial<Game>);
  startOnStreet();
}

/** From the title: a short cutscene first (why you're here), then you pick your knife. */
function playCutscene(): void {
  unlockAudio();
  game.mode = 'story';
  showOnly('cutscene');
  showScene(0);
}

/** After the cutscene: which knife you're hunting for, which sets how hard the day is. */
function showKnifePick(): void {
  game.mode = 'title';
  game.test = null;
  showOnly('pick');
}

/* ---------- the opening cutscene ---------- */

/** The opening panels (you pick your knife after them). */
const CUTSCENE = [
  {
    art: STORY_ART.map,
    text: t(
      "You've saved for months for one thing: the best hand-forged knife you can find on Kappabashi, Tokyo's kitchen-knife street.",
    ),
  },
  {
    art: STORY_ART.admire,
    text: t(
      "Each shop keeps one master's knife in the back room, and they are not equal. Win a keeper's respect and they'll start hinting about theirs.",
    ),
  },
  {
    art: STORY_ART.watch,
    text: t(
      'Three shops, three different knives. Shop around: test a knife to learn its quality, and cut exact, even and straight to win respect. Botch it and you are shown the door.',
    ),
  },
  {
    art: STORY_ART.gift,
    text: t(
      'You can buy only ONE knife, and buying ends your day. So compare the shops first, then buy the best you can: the better the knife, the bigger your score. Shops shut at 18:00.',
    ),
  },
] as const;
/** Caption letters typed per second. */
const TYPE_SPEED = 60;

const scene = { index: 0, letters: 0, shown: -1, text: '' };

function showScene(index: number): void {
  const panel = need(CUTSCENE[index], 'scene');
  scene.index = index;
  scene.text = panel.text;
  // the picture gets a beat to itself before the caption slides up and starts typing
  scene.letters = reduceMotion ? scene.text.length : -TYPE_SPEED * ARRIVE_BEAT;
  scene.shown = -1;
  setBackdrop(panel.art);
  arrive(byId('cutscene'));
  byId('storyDots').textContent = CUTSCENE.map((_panel, at) => (at === index ? '●' : '○')).join(
    ' ',
  );
  byId('storyGo').textContent = t(index === CUTSCENE.length - 1 ? 'PICK KNIFE' : 'NEXT');
  typeCaption();
}

/** Types the caption out a few letters a frame (only touching the page when it changes). */
function typeCaption(): void {
  const count = clamp(Math.floor(scene.letters), 0, scene.text.length);
  if (count === scene.shown) return;
  scene.shown = count;
  byId('storyText').textContent = scene.text.slice(0, count);
}

/** A tap: finish typing the caption first, then move on (off the last one: the first test). */
function nextScene(): void {
  if (scene.letters < scene.text.length) {
    scene.letters = scene.text.length;
    typeCaption();
  } else if (scene.index + 1 < CUTSCENE.length) showScene(scene.index + 1);
  else showKnifePick();
}

/** Off the story card: you start at Tsubaya's counter, and they hand you a knife to try at once. */
function startOnStreet(): void {
  const name = knifeOf(game.level.knife).name.toLowerCase();
  game.streetSay = t(
    '10:00. Three shops sell a {name}, and no two are as good. Which first? (No walk to your first shop.)',
    { name },
  );
  game.atCorner = true;
  goStreet();
}

/** The walk to a shop: nothing for your first, from the corner where you start. */
function walkTime(): number {
  return game.atCorner ? 0 : game.level.walk;
}

/** Whether you can get to `shop` from here, and what its button says. */
function shopStatus(shop: Shop): { go: boolean; label: string } {
  const arrive = game.minutes + walkTime();
  if (game.banned.includes(shop.id)) return { go: false, label: t('NOT WELCOME') };
  const close = closeOf(shop);
  const guessing = shop.id === 'seisuke' && !game.seisukeKnown;
  const shownClose = guessing ? `~${hhmm(18 * 60)}?` : hhmm(close);
  if (arrive >= (guessing ? shop.close : close)) return { go: false, label: t('CLOSED') };
  if (arrive >= DAY_END) return { go: false, label: t('CLOSED') };
  if (arrive < shop.open) return { go: true, label: t('OPENS {time}', { time: hhmm(shop.open) }) };
  return { go: true, label: t('OPEN TILL {time}', { time: shownClose }) };
}

function goStreet(): void {
  game.mode = 'street';
  game.shop = null;
  const reachable = SHOPS.some((shop) => shopStatus(shop).go);
  if (!reachable || game.minutes >= DAY_END) {
    endDay();
    return;
  }
  showStreet();
}

function enterShop(shop: Shop, here = false): void {
  if (!here && !shopStatus(shop).go) return;
  if (!here) game.minutes += walkTime();
  game.atCorner = false;
  if (shop.id === 'seisuke') game.seisukeKnown = true;
  if (game.minutes < shop.open) game.minutes = shop.open; // wait outside for the shutter to go up
  if (game.minutes >= closeOf(shop)) {
    beep(150, 0.3, 'sawtooth', 0.07, -50);
    game.streetSay = t('{shop} shut at {time}. Their hours vary! Time lost.', {
      shop: shop.name,
      time: hhmm(closeOf(shop)),
    });
    goStreet();
    return;
  }
  game.shop = shop;
  if (!shopsSeen.has(shop.id)) {
    shopsSeen.add(shop.id);
    reportProgress(shopsSeen.size, SHOPS.length);
  }
  game.stock = [{ id: game.level.knife, master: false }];
  game.shownRespect = game.respect[shop.id];
  // they remember you from earlier: if you'd already impressed them, the master's knife is out
  maybeBackRoom(shop);
  game.mode = 'shop';
  beep(660, 0.06, 'triangle', 0.06);
  beep(880, 0.08, 'triangle', 0.06, 0, 0.07);
  showShop(shop, shop.hello);
}

/** How good this shop's knife is (their master's, or today's regular one). */
function qualityOf(shop: Shop, master: boolean): number {
  return master ? game.masters[shop.id] : game.quality[shop.id];
}

/** The knife you're about to buy, while the "happy with it?" question is up. */
let pending: StockItem | null = null;

/**
 * Buying ends the day, and you only get one knife: so first, are you sure? Says what it's worth,
 * and what you might be passing up (the back room, a better knife you've seen, shops still open).
 */
function askToBuy(id: KnifeId, master: boolean): void {
  const shop = game.shop;
  if (!shop || !(master ? game.triedMaster : game.tested).includes(shop.id)) return;
  pending = { id, master };
  const quality = qualityOf(shop, master);
  const respect = game.respect[shop.id];
  const worth = Math.round(
    (quality * QUALITY_POINTS + respect * RESPECT.points + 0.5 * (game.mastery[id] ?? 0)) *
      game.level.m,
  );
  byId('confirmSay').textContent = t(
    master
      ? "The master's knife: a {knife} from {shop}, quality {quality}. It ends your day and adds about {worth} to your score. You only get one knife."
      : 'A {knife} from {shop}, quality {quality}. It ends your day and adds about {worth} to your score. You only get one knife.',
    { knife: knifeOf(id).name, shop: shop.name, quality, worth },
  );

  const warnings: string[] = [];
  const hasMaster = game.stock.some((item) => item.master);
  const canTest = testsLeft(shop) > 0 && game.minutes + testMinutes(shop) <= closeOf(shop);
  if (!master && !hasMaster && canTest)
    warnings.push(
      t(
        "Their master's knife is still in the back room. Win RESPECT {need} (you're at {respect}) and it comes out.",
        { need: RESPECT.backRoom, respect },
      ),
    );
  if (!master && hasMaster)
    warnings.push(t("Their master's knife is out, and it's finer than this one."));
  const others = SHOPS.filter((other) => other.id !== shop.id);
  const better = others.filter(
    (other) => game.tested.includes(other.id) && game.quality[other.id] > quality,
  );
  for (const other of better)
    warnings.push(
      t('You tried a better one at {shop} (quality {quality}).', {
        shop: other.name,
        quality: game.quality[other.id],
      }),
    );
  const open = others.filter((other) => shopStatus(other).go);
  if (open.length > 0)
    warnings.push(
      t(
        "Still open to you: {shops}. A better knife, or a master's knife, there would score more.",
        { shops: open.map((other) => other.name).join(t(' and ')) },
      ),
    );
  if (master && game.clues[shop.id] >= 2) {
    const finer = SHOPS.filter((other) => game.masters[other.id] > game.masters[shop.id]);
    if (finer.length > 0)
      warnings.push(
        t("But remember the rumour: {shop} isn't the shop with the finest master's knife.", {
          shop: shop.name,
        }),
      );
  }
  byId('confirmWarn').textContent =
    warnings.length > 0
      ? t('BEFORE YOU GO: {warnings}', { warnings: warnings.join(' ') })
      : t("Every other shop is closed or won't have you. This is as good as today gets.");
  showOnly('confirm');
}

function buy(id: KnifeId, master: boolean): void {
  const knife = knifeOf(id);
  const shop = game.shop;
  if (!shop) return;
  if (!(master ? game.triedMaster : game.tested).includes(shop.id)) return;
  game.purchase = {
    knife,
    shop,
    master,
    quality: qualityOf(shop, master),
    respect: game.respect[shop.id],
  };
  beep(523, 0.1, 'square', 0.07);
  beep(659, 0.1, 'square', 0.07, 0, 0.1);
  beep(784, 0.2, 'square', 0.07, 0, 0.2);
  buzz([10, 40, 10]);
  endDay();
}

/* ---------- test cuts ---------- */

/** Test sessions this shop will still put up with today. */
function testsLeft(shop: Shop): number {
  return Math.max(0, shop.patience - game.sessionsAt[shop.id]);
}

function startSession(id: KnifeId, master = false): void {
  const knife = knifeOf(id);
  const shop = game.shop;
  // the master's knife can always be tried once it's out: it doesn't use up their patience
  if (!shop || game.minutes + testMinutes(shop) > closeOf(shop)) return;
  if (!master && testsLeft(shop) === 0) return;
  if (master) {
    if (!game.triedMaster.includes(shop.id)) game.triedMaster.push(shop.id);
  } else {
    game.sessionsAt[shop.id]++;
    if (!game.tested.includes(shop.id)) game.tested.push(shop.id);
  }
  game.minutes += testMinutes(shop);
  game.knife = knife;
  game.session = [];
  game.mode = 'cut';
  game.hand = { ...REST };
  hideOverlays();
  nextTest();
}

function nextTest(): void {
  const level = game.level;
  const maxTier = Math.min(2, Math.floor(game.testsDone / level.tierAt));
  const pool = OBJECTS.filter((thing) => thing.tier <= maxTier);
  const hard = pool.filter((thing) => thing.tier === maxTier);
  const obj = Math.random() < 0.5 ? pick(hard) : pick(pool);
  const target = pick(obj.targets);
  const balance = game.shop?.perk === 'balance' ? 3 : 0;
  // more pieces asked, more time: about a second and a bit per piece
  const time = level.time + game.knife.time + balance + target * TIME_PER_PIECE;
  // it drops onto the board: starts a little high, bounces in
  const pieces =
    obj.shape === 'peanut'
      ? [onePeanut()]
      : [
          {
            poly: outline(obj.shape),
            family: 0,
            offsetX: 0,
            offsetY: 0,
            shownX: 0,
            shownY: reduceMotion ? 0 : -14,
            wobble: 0,
            bounce: 0.6,
          },
        ];
  game.test = {
    obj,
    target,
    par: Math.max(1, obj.par(target)),
    pieces,
    angle: 0,
    time,
    timeMax: time,
    cuts: 0,
    done: null,
    doneTime: 0,
    drag: null,
    // a crumb is judged against one thing on the board (one peanut, or the daikon)
    full: Math.abs(area(need(pieces[0], 'piece').poly)),
    lastTick: Math.ceil(time),
    judged: [],
    misses: 0,
    wobbles: 0,
    crumbsCounted: 0,
    lastSwipeFamilies: 0,
    evenCuts: obj.shape === 'peanut' ? [] : evenCutsAcross(need(pieces[0], 'piece').poly, target),
    cutAngles: [],
    firstCutAt: null,
  };
  game.flash = null;
  game.chop = null;
  game.countPop = 0;
}

/**
 * Cuts every piece the world segment start-end passes right through (except the pieces in
 * `skip`). Returns the new pieces.
 */
function slice(test: Test, start: Pt, end: Pt, skip: readonly Piece[] = []): Piece[] {
  const localStart = toLocal(start, test);
  const localEnd = toLocal(end, test);
  const normalX = -(localEnd.y - localStart.y);
  const normalY = localEnd.x - localStart.x;
  const normalLength = Math.hypot(normalX, normalY) || 1;
  const made: Piece[] = [];
  const next: Piece[] = [];
  const spread = test.obj.mat === 'foam' ? FOAM_SPREAD * (0.8 + Math.random() * 0.4) : SPREAD;
  for (const piece of test.pieces) {
    const pieceStart = { x: localStart.x - piece.offsetX, y: localStart.y - piece.offsetY };
    const pieceEnd = { x: localEnd.x - piece.offsetX, y: localEnd.y - piece.offsetY };
    const parts = skip.includes(piece) ? null : cut(piece.poly, pieceStart, pieceEnd);
    if (!parts) {
      next.push(piece);
      continue;
    }
    for (const poly of parts) {
      const centre = centroid(poly);
      const side =
        Math.sign((centre.x - pieceStart.x) * normalX + (centre.y - pieceStart.y) * normalY) || 1;
      const fresh: Piece = {
        poly,
        offsetX: piece.offsetX + (side * spread * normalX) / normalLength,
        offsetY: piece.offsetY + (side * spread * normalY) / normalLength,
        // drawn where the old piece was: they glide apart from there
        shownX: piece.shownX,
        shownY: piece.shownY,
        wobble: reduceMotion ? 0 : side * (0.04 + Math.random() * 0.04),
        look: piece.look,
        family: piece.family,
        bounce: 0,
      };
      made.push(fresh);
      next.push(fresh);
    }
  }
  test.pieces = next;
  return made;
}

/** Daikon is slippery: after a cut every piece skids a little, and the whole thing turns. */
function slip(test: Test): void {
  if (test.obj.mat !== 'daikon') return;
  const ang = Math.random() * Math.PI * 2;
  const dist = SLIP * (0.4 + Math.random() * 0.6);
  for (const piece of test.pieces) {
    piece.offsetX += Math.cos(ang) * dist * (0.7 + Math.random() * 0.6);
    piece.offsetY += Math.sin(ang) * dist * (0.7 + Math.random() * 0.6);
  }
}

/**
 * Styrofoam is light: the swish of a blade that passes close by (without cutting) blows a peanut
 * aside, and everything shuffles a little. Fair, but you have to aim again.
 */
function blowAside(test: Test, start: Pt, end: Pt, cutNow: readonly Piece[]): void {
  if (test.obj.mat !== 'foam') return;
  const localStart = toLocal(start, test);
  const localEnd = toLocal(end, test);
  const dx = localEnd.x - localStart.x;
  const dy = localEnd.y - localStart.y;
  const len = Math.hypot(dx, dy) || 1;
  for (const piece of test.pieces) {
    if (cutNow.includes(piece)) continue;
    const centre = centroid(piece.poly);
    const fromStartX = centre.x + piece.offsetX - localStart.x;
    const fromStartY = centre.y + piece.offsetY - localStart.y;
    const along = (fromStartX * dx + fromStartY * dy) / len;
    const off = (fromStartX * -dy + fromStartY * dx) / len;
    if (along > -FOAM_NEAR && along < len + FOAM_NEAR && Math.abs(off) < FOAM_NEAR + PEANUT_REACH) {
      const side = Math.sign(off) || 1;
      piece.offsetX += (side * -dy * FOAM_PUSH) / len;
      piece.offsetY += (side * dx * FOAM_PUSH) / len;
      piece.wobble += side * 0.15;
    } else {
      piece.offsetX += (Math.random() - 0.5) * 2;
      piece.offsetY += (Math.random() - 0.5) * 2;
    }
  }
  // nothing leaves the board
  for (const piece of test.pieces) {
    const centre = centroid(piece.poly);
    piece.offsetX = clamp(piece.offsetX + centre.x, -135, 135) - centre.x;
    piece.offsetY = clamp(piece.offsetY + centre.y, -85, 85) - centre.y;
  }
}

/** What happens after a cut lands. `newSwipe` is false for the second cut of the same swipe. */
function afterCut(test: Test, made: Piece[], start: Pt, end: Pt, newSwipe = true): void {
  if (made.length === 0) return;
  const mat = test.obj.mat;
  if (newSwipe) {
    test.cuts++;
    test.cutAngles.push(Math.atan2(end.y - start.y, end.x - start.x));
    test.firstCutAt ??= test.timeMax - test.time;
  }
  burst(start, end, mat);
  if (!reduceMotion) game.hitStop = HIT_STOP;
  game.countPop = 1;
  buzz(8);
  const crumbs = made.filter((piece) => Math.abs(area(piece.poly)) < test.full * CRUMB);
  if (crumbs.length > 0 && mat === 'foam') {
    // a sliver of styrofoam just crumbles away: it doesn't count
    const crumb = need(crumbs[0], 'crumb');
    const where = toWorldPt(test, centroid(crumb.poly), crumb);
    pop(t('POOF'), where.x, where.y - 10, '#c3ced8');
    test.pieces = test.pieces.filter((piece) => !crumbs.includes(piece));
  } else if (crumbs.length > 0) {
    // daikon crumbs count as pieces, though: the infuriating part
    test.crumbsCounted += crumbs.length;
    const crumb = need(crumbs[0], 'crumb');
    const where = toWorldPt(test, centroid(crumb.poly), crumb);
    pop(
      crumbs.length > 1 ? t('{n} CRUMBS COUNT!', { n: crumbs.length }) : t('A CRUMB COUNTS!'),
      where.x,
      where.y - 12,
      '#ff9a4a',
    );
  }
  slip(test);
  const count = test.pieces.length;
  if (count === test.target) finishTest(test, true, 'EXACT!');
  else if (count > test.target)
    finishTest(test, false, `TOO MANY: ${String(count)}/${String(test.target)}`);
}

/**
 * Cuts as the finger moves: the moment the blade has passed right through a piece, it falls
 * apart (no waiting for you to lift your finger). Pieces this swipe made aren't cut again.
 */
function liveCut(test: Test, drag: Drag, finger: Pt): void {
  if (test.done || Math.hypot(finger.x - drag.start.x, finger.y - drag.start.y) < TAP_MAX) return;
  const line = bladeLine(drag.start, finger);
  const made = slice(test, line.start, line.end, drag.made);
  if (made.length === 0) return;
  const newSwipe = drag.made.length === 0;
  drag.made.push(...made);
  test.lastSwipeFamilies = new Set(drag.made.map((piece) => piece.family)).size;
  game.flash = { start: line.start, end: line.end, timeLeft: 0.25, hit: true };
  beep(test.obj.mat === 'daikon' ? 1100 : 700, 0.09, 'sawtooth', 0.05, -500);
  afterCut(test, made, line.start, line.end, newSwipe);
}

/** The finger lifts after a swipe: the swish blows peanuts aside, and a clean miss is noticed. */
function endSwipe(test: Test, drag: Drag, finger: Pt): void {
  liveCut(test, drag, finger);
  const line = bladeLine(drag.start, finger);
  blowAside(test, line.start, line.end, drag.made);
  if (drag.made.length > 0 && wander(drag.path, drag.start, finger) > WOBBLE_MAX) {
    // it cut, but the shopkeeper saw your hand wander
    pop(t('WOBBLY SWIPE'), finger.x, finger.y - 14, '#ff9a4a');
    test.wobbles++;
    judge(RESPECT.wobbly, t('wobbly'));
  }
  if (drag.made.length === 0 && !test.done) {
    game.flash = { start: line.start, end: line.end, timeLeft: 0.25, hit: false };
    beep(330, 0.05, 'triangle', 0.04);
    test.misses++;
    judge(RESPECT.miss, t('miss'));
  }
}

function tap(test: Test, point: Pt): void {
  if (!game.knife.chop) {
    // this blade slices, it doesn't chop: show how, right where you tapped (no penalty)
    game.hint = { x: point.x, y: point.y, timeLeft: HINT_TIME };
    pop(t('SWIPE ACROSS TO CUT'), point.x, point.y - 14, '#ffd257');
    beep(520, 0.05, 'triangle', 0.04);
    buzz(6);
    return;
  }
  const top = { x: point.x, y: OBJ_Y - 150 };
  const bottom = { x: point.x, y: OBJ_Y + 150 };
  const made = slice(test, top, bottom);
  game.chop = { x: point.x, timeLeft: 0.2 };
  game.flash = { start: top, end: bottom, timeLeft: 0.25, hit: made.length > 0 };
  beep(made.length > 0 ? 260 : 180, 0.08, 'square', 0.08, -90);
  if (made.length > 0 && !reduceMotion) game.shake = 0.12;
  if (made.length > 0) pop(t('CHOP!'), point.x, OBJ_Y - 70, '#f4f1ea');
  else {
    blowAside(test, top, bottom, made);
    pop(t('TAP RIGHT ON IT TO CHOP'), point.x, point.y - 14, '#ffd257');
  }
  afterCut(test, made, { x: point.x, y: OBJ_Y - 60 }, { x: point.x, y: OBJ_Y + 60 });
}

/** The one most useful thing to do better, from how the test went. */
function tipFor(test: Test, ok: boolean, why: string, even: number): string {
  const needed = test.target - test.pieces.length;
  if (!ok && why.startsWith('TOO MANY')) {
    if (test.crumbsCounted > 0) return t('A crumb counted as a piece. Cut well clear of the ends.');
    if (test.lastSwipeFamilies > 1)
      return t('Your last swipe cut {n} peanuts at once. Angle it to cross only what you need.', {
        n: test.lastSwipeFamilies,
      });
    return t('One cut too many. Plan your cuts before you swipe.');
  }
  if (!ok) {
    const missed =
      test.misses > 0
        ? t(
            test.misses > 1
              ? ' {n} swipes missed: start and finish outside the piece.'
              : ' {n} swipe missed: start and finish outside the piece.',
            { n: test.misses },
          )
        : '';
    return (
      t(
        needed > 1
          ? 'You needed {n} more cuts. Start swiping sooner.'
          : 'You needed {n} more cut. Start swiping sooner.',
        { n: needed },
      ) + missed
    );
  }
  if (even < LOPSIDED)
    return test.evenCuts.length > 0
      ? t('Lopsided pieces cost respect. The dashed lines show where even cuts go.')
      : t('Lopsided pieces cost respect. Cut each peanut through its middle.');
  if (test.time < test.timeMax * RESPECT.slowShare)
    return t('Too slow: they want it done with time to spare. Plan your cuts, then go.');
  if (test.wobbles > 0)
    return t('Wobbly swipes cost respect: keep your finger in a straight line.');
  if (test.cuts > test.par)
    return t('Par was {par} cuts, you used {cuts}. One swipe can cut two things in a row.', {
      par: test.par,
      cuts: test.cuts,
    });
  return t('Clean! More pieces, cut evenly, win the most respect.');
}

/* ---------- combos ---------- */

/** After a clean exact test: the streak bonus, then any hidden combos it earned. */
function combos(test: Test, par: boolean, even: number): void {
  const angles = test.cutAngles;
  const earned: ComboId[] = [];
  // a lopsided test impresses nobody: no combos for it
  const tidy = even >= LOPSIDED;
  if (even >= MIRROR_EVEN) earned.push('mirror');
  const first = angles[0];
  if (
    first !== undefined &&
    angles.length >= 2 &&
    angles.every((angle) => angleGap(angle, first) <= ANGLE_SLACK)
  )
    earned.push('parallel');
  if (
    test.obj.mat === 'daikon' &&
    angles.length >= 2 &&
    angles.every((angle) => angleGap(angle, Math.PI / 2) <= ANGLE_SLACK)
  )
    earned.push('square');
  if (test.firstCutAt !== null && test.firstCutAt <= QUICKDRAW_SECS) earned.push('quickdraw');
  if (test.time >= test.timeMax * LIGHTNING_LEFT) earned.push('lightning');

  // a clean test (no slips at all) keeps the streak going: the longer it is, the bigger the bonus
  const clean = par && test.misses === 0 && test.wobbles === 0 && even >= EVEN_PAR;
  if (clean && game.streak > 0)
    judge(Math.min(STREAK_MAX, game.streak), t('streak {n}', { n: game.streak + 1 }));
  game.streak = clean ? game.streak + 1 : 0;

  if (!tidy) earned.length = 0;
  earned.forEach((id, index) => {
    const combo = need(
      COMBOS.find((each) => each.id === id),
      'combo',
    );
    judge(combo.bonus, t(combo.name).toLowerCase());
    const isNew = !game.found.includes(id);
    if (isNew) {
      game.found.push(id);
      stored(FOUND_KEY).save(game.found);
      beep(1319, 0.12, 'triangle', 0.06, 0, 0.15 + index * 0.1);
    }
    pop(
      isNew
        ? t('NEW COMBO! {name} +{n}', { name: t(combo.name), n: combo.bonus })
        : `${t(combo.name)} +${String(combo.bonus)}`,
      WORLD_W / 2,
      150 + index * 14,
      isNew ? '#ffd257' : '#8fd14f',
      2.2,
    );
  });
  if (clean && game.streak >= 2)
    pop(t('STREAK x{n}', { n: game.streak }), WORLD_W / 2, 136, '#ffb04a', 2.2);
}

function finishTest(test: Test, ok: boolean, why: string): void {
  if (test.done) return;
  let points = 0;
  let line: string;
  const name = `${t(test.obj.mat === 'daikon' ? 'DAIKON' : 'FOAM')} x${String(test.target)}`;
  if (ok) {
    const secs = Math.ceil(test.time);
    const par = test.cuts <= test.par;
    const even = evenness(test);
    const percent = Math.round(even * 100);
    points = Math.round(
      test.target * PIECE_POINTS +
        secs * SECOND_POINTS +
        (par ? PAR_POINTS : 0) +
        EVEN_POINTS * even,
    );
    line = `${name} ${t('OK +{points} EVEN {percent}%', { points, percent })}${par ? t(' PAR') : ''}`;
    // even pieces earn respect, the more pieces (thinner slices) the more; lopsided ones cost it
    // pieces must be within EVEN_PAR of each other to earn anything; only properly lopsided
    // ones (under LOPSIDED) cost, gently and capped
    const evenRespect =
      even > EVEN_PAR
        ? Math.round(RESPECT.evenPerPiece * test.target * (even - EVEN_PAR) * 5)
        : even < LOPSIDED
          ? -Math.min(
              LOPSIDED_MAX,
              Math.round(RESPECT.evenPerPiece * test.target * (LOPSIDED - even)),
            )
          : 0;
    judge(RESPECT.exact, t('exact'));
    if (par) judge(RESPECT.par, t('par'));
    if (evenRespect !== 0) judge(evenRespect, t(evenRespect > 0 ? 'even' : 'lopsided'));
    if (test.time < test.timeMax * RESPECT.slowShare) judge(RESPECT.slow, t('slow'));
    combos(test, par, even);

    beep(784, 0.08, 'square', 0.06);
    beep(1047, 0.12, 'square', 0.06, 0, 0.08);
    buzz([10, 40, 10]);
    // the pieces hop for joy, and a few sparkles
    for (const piece of test.pieces) piece.bounce = 1;
    sparkle();
  } else {
    line = `${name} ${whyText(why)}`;
    game.streak = 0;
    judge(
      why.startsWith('TOO MANY') ? RESPECT.overcut : RESPECT.timeUp,
      t(why.startsWith('TOO MANY') ? 'too many' : 'time up'),
    );
    beep(170, 0.35, 'sawtooth', 0.07, -60);
    buzz(40);
    if (!reduceMotion) game.shake = 0.25;
    for (const piece of test.pieces) piece.wobble += (Math.random() - 0.5) * 0.2;
  }
  test.done = { ok, why, points, tip: tipFor(test, ok, why, evenness(test)) };
  test.doneTime = DONE_TIME;
  test.drag = null;
  game.session.push({ ok, points, line: `${line}. ${test.done.tip}` });
}

function endSession(): void {
  const total = game.session.reduce((sum, result) => sum + result.points, 0);
  const id = game.knife.id;
  game.testPoints += total;
  game.testsDone++;
  game.mastery[id] = Math.max(game.mastery[id] ?? 0, total);
  game.mode = 'result';
  showResult(total);
}

function afterResult(): void {
  const shop = game.shop;
  if (shop && game.respect[shop.id] <= RESPECT.door) {
    // shown the door: they point you out, and that shop is closed to you for the day
    game.banned.push(shop.id);
    game.mode = 'door';
    beep(150, 0.4, 'sawtooth', 0.07, -60);
    buzz([30, 60, 30]);
    showOnly('door');
    const sendOff =
      Math.random() < FAVOURITE_DOOR_CHANCE ? pick(FAVOURITE_DOORS) : pick(shop.doors);
    byId('doorSay').textContent = `"${sendOff}"`;
    game.streetSay = t("{shop} won't have you back today.", { shop: shop.name });
    return;
  }
  if (shop && game.minutes < closeOf(shop) && game.minutes < DAY_END) {
    game.mode = 'shop';
    const respect = game.respect[shop.id];
    let say =
      respect >= 60
        ? t('You clearly know knives.')
        : respect >= 35
          ? t('Well? How did it feel?')
          : t('Hm. Maybe something simpler?');
    if (testsLeft(shop) === 0 && !game.stock.some((item) => item.master))
      say = t("That's enough testing for today. Buy it, or try another shop.");
    const clue = newClue(shop);
    if (clue !== null) say = t('Between us... {clue}', { clue });
    if (maybeBackRoom(shop)) {
      say = t('You have good hands. Let me bring something out from the back...');
      beep(784, 0.1, 'triangle', 0.06);
      beep(1175, 0.2, 'triangle', 0.06, 0, 0.1);
    }
    showShop(shop, say);
  } else {
    game.streetSay = shop
      ? t('{shop} pulls the shutter down behind you.', { shop: shop.name })
      : t('Back on the street.');
    goStreet();
  }
}

/* ---------- the end of the day ---------- */

/** Points for the knife you bought: its quality, and how proudly the shop sold it to you. */
function purchaseScore(): number {
  const bought = game.purchase;
  if (!bought) return 0;
  return Math.round(
    bought.quality * QUALITY_POINTS +
      bought.respect * RESPECT.points +
      0.5 * (game.mastery[bought.knife.id] ?? 0),
  );
}

function endDay(): void {
  const knifePoints = purchaseScore();
  const base = game.testPoints + knifePoints;
  const score = Math.min(MAX_SCORE, Math.round(base * game.level.m));
  game.mode = 'over';
  if (score > game.best) {
    game.best = score;
    best.save(score);
  }
  reportScore(score);
  showOver(score, base, knifePoints);
}

/* ---------- the frame ---------- */

/** Where your hand should be right now: on the swipe, mid-chop, or at rest. */
function handTarget(test: Test): Pose {
  const knife = game.knife;
  if (test.drag && !test.done) {
    const dragLen = Math.hypot(
      test.drag.end.x - test.drag.start.x,
      test.drag.end.y - test.drag.start.y,
    );
    if (dragLen >= TAP_MAX) {
      const line = bladeLine(test.drag.start, test.drag.end);
      // hold it from the end nearer you, the blade reaching away along the cut
      if (line.end.y > line.start.y)
        return { x: line.end.x, y: line.end.y, ang: line.ang + Math.PI, len: knife.reach };
      return { x: line.start.x, y: line.start.y, ang: line.ang, len: knife.reach };
    }
  }
  if (game.chop) return { x: game.chop.x, y: OBJ_Y + 120, ang: -Math.PI / 2, len: 170 };
  // at rest, breathing a little
  const bob = reduceMotion ? 0 : Math.sin(game.clock * 2.2) * 1.5;
  return { x: REST.x, y: REST.y + bob, ang: REST.ang, len: knife.reach * REST.len };
}

function update(elapsed: number): void {
  game.clock += elapsed;
  if (game.mode === 'story') {
    scene.letters += elapsed * TYPE_SPEED;
    typeCaption();
  }
  game.shake = Math.max(0, game.shake - elapsed);
  game.countPop = Math.max(0, game.countPop - elapsed * 4);
  if (game.shop)
    game.shownRespect +=
      (game.respect[game.shop.id] - game.shownRespect) * ease(METER_EASE, elapsed);
  if (game.flash) {
    game.flash.timeLeft -= elapsed;
    if (game.flash.timeLeft <= 0) game.flash = null;
  }
  if (game.chop) {
    game.chop.timeLeft -= elapsed;
    if (game.chop.timeLeft <= 0) game.chop = null;
  }
  for (const popup of game.pops) {
    popup.timeLeft -= elapsed;
    popup.y -= 14 * elapsed;
  }
  game.pops = game.pops.filter((popup) => popup.timeLeft > 0);
  if (game.hint) {
    game.hint.timeLeft -= elapsed;
    if (game.hint.timeLeft <= 0) game.hint = null;
  }
  if (game.touch) {
    game.touch.timeLeft -= elapsed;
    if (game.touch.timeLeft <= 0) game.touch = null;
  }
  if (game.remark) {
    game.remark.timeLeft -= elapsed;
    if (game.remark.timeLeft <= 0) game.remark = null;
  }
  for (const crumb of game.crumbs) {
    crumb.timeLeft -= elapsed;
    crumb.x += crumb.speedX * elapsed;
    crumb.y += crumb.speedY * elapsed;
    crumb.speedY += 160 * elapsed;
  }
  game.crumbs = game.crumbs.filter((crumb) => crumb.timeLeft > 0);

  const test = game.test;
  if (game.mode !== 'cut' || !test) return;

  // the hand and the pieces always glide, even through a hit-stop
  const target = handTarget(test);
  const blend = ease(HAND_EASE, elapsed);
  const hand = game.hand;
  hand.x += (target.x - hand.x) * blend;
  hand.y += (target.y - hand.y) * blend;
  hand.ang += (near(hand.ang, target.ang) - hand.ang) * blend;
  hand.len += (target.len - hand.len) * blend;
  const pieceBlend = ease(PIECE_EASE, elapsed);
  for (const piece of test.pieces) {
    piece.shownX += (piece.offsetX - piece.shownX) * pieceBlend;
    piece.shownY += (piece.offsetY - piece.shownY) * pieceBlend;
    piece.wobble *= Math.exp(-9 * elapsed);
    piece.bounce *= Math.exp(-5 * elapsed);
  }
  if (test.drag) {
    const cutoff = game.clock - TRAIL_LIFE;
    test.drag.trail = test.drag.trail.filter((point) => point.time >= cutoff);
  }

  // a bite of the blade freezes the clock for a moment: it lands harder
  if (game.hitStop > 0) {
    game.hitStop -= elapsed;
    return;
  }
  if (test.done) {
    test.doneTime -= elapsed;
    if (test.doneTime <= 0) {
      if (game.session.length >= TESTS_PER_SESSION) endSession();
      else nextTest();
    }
    return;
  }
  test.time -= elapsed;
  // first test of the day and nothing cut yet: show them how, once
  if (!game.hinted && test.cuts === 0 && test.timeMax - test.time > IDLE_HINT && !test.drag) {
    game.hinted = true;
    const first = need(test.pieces[0], 'piece');
    const centre = toWorldPt(test, centroid(first.poly), first);
    game.hint = { x: centre.x, y: centre.y, timeLeft: HINT_TIME };
  }
  // the last seconds tick, louder and louder
  const whole = Math.ceil(test.time);
  if (whole < test.lastTick) {
    test.lastTick = whole;
    if (whole <= HURRY && whole > 0) {
      beep(1300 + (HURRY - whole) * 200, 0.04, 'square', 0.03 + (HURRY - whole) * 0.015);
      buzz(5);
    }
  }
  if (test.time <= 0) {
    test.time = 0;
    const pieceCount = test.pieces.length;
    finishTest(
      test,
      false,
      pieceCount === test.target - 1
        ? 'ONE SHORT!'
        : `TIME UP: ${String(pieceCount)}/${String(test.target)}`,
    );
  }
}

/* ---------- input ---------- */

/** Every position the browser saw since the last event (smooth trails on fast phones). */
function pointsOf(event: PointerEvent): Pt[] {
  const many = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
  return many.length > 0
    ? many.map((each) => worldPoint(canvas, each, WORLD_W, WORLD_H))
    : [worldPoint(canvas, event, WORLD_W, WORLD_H)];
}

stage.addEventListener('pointerdown', (event) => {
  unlockAudio();
  const test = game.test;
  if (game.mode !== 'cut' || !test) return;
  if (test.done) {
    // read it? a tap moves on
    if (DONE_TIME - test.doneTime > 0.5) test.doneTime = Math.min(test.doneTime, 0.05);
    return;
  }
  const point = worldPoint(canvas, event, WORLD_W, WORLD_H);
  test.drag = {
    id: event.pointerId,
    start: point,
    end: point,
    trail: [{ ...point, time: game.clock }],
    made: [],
    path: [point],
  };
  game.touch = { x: point.x, y: point.y, timeLeft: 0.3 };
  // they've started: no need for the how-to
  game.hinted = true;
  try {
    stage.setPointerCapture(event.pointerId);
  } catch {
    /* the pointer is already gone: the drag just ends early */
  }
});

stage.addEventListener('pointermove', (event) => {
  const test = game.test;
  if (game.mode !== 'cut' || test?.drag?.id !== event.pointerId) return;
  const drag = test.drag;
  for (const point of pointsOf(event)) {
    drag.trail.push({ ...point, time: game.clock });
    drag.path.push(point);
    // cut at every point the browser saw, so a fast flick still cuts where it crossed
    liveCut(test, drag, point);
  }
  drag.end = worldPoint(canvas, event, WORLD_W, WORLD_H);
});

stage.addEventListener('pointerup', (event) => {
  const test = game.test;
  if (game.mode !== 'cut' || test?.drag?.id !== event.pointerId) return;
  const drag = test.drag;
  const end = worldPoint(canvas, event, WORLD_W, WORLD_H);
  test.drag = null;
  if (test.done) return;
  if (Math.hypot(end.x - drag.start.x, end.y - drag.start.y) < TAP_MAX) tap(test, drag.start);
  else endSwipe(test, drag, end);
});

stage.addEventListener('pointercancel', (event) => {
  const test = game.test;
  if (game.mode === 'cut' && test?.drag?.id === event.pointerId) test.drag = null;
});

const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  if (event.key === 'm' || event.key === 'M') toggleMute();
});

/* ---------- overlays ---------- */

/** Where the last screen was: the text only waits for the picture when the picture is new. */
let lastPlace = '';

function showOnly(id: Overlay): void {
  hideOverlays();
  const overlay = byId(id);
  overlay.hidden = false;
  byId('peek').hidden = false;
  if (id !== 'cutscene' && id !== 'over') setBackdrop(BACKDROPS[id] ?? null);
  // somewhere new (or the keeper showing you out): let the picture be seen first
  const inShop = id === 'shop' || id === 'result' || id === 'confirm' || id === 'door';
  const place = inShop ? `shop ${game.shop?.id ?? ''}` : id;
  const fresh = place !== lastPlace || id === 'door';
  lastPlace = place;
  overlay.classList.remove('arrive');
  if (fresh && id !== 'result' && id !== 'confirm' && id !== 'cutscene') arrive(overlay);
}

/** The street's reminder of where the hunt stands: the best knife you've tried so far today. */
function bestSeen(): string {
  const seen = SHOPS.flatMap((shop) => [
    ...(game.tested.includes(shop.id)
      ? [{ shop, quality: game.quality[shop.id], master: false }]
      : []),
    ...(game.triedMaster.includes(shop.id)
      ? [{ shop, quality: game.masters[shop.id], master: true }]
      : []),
  ]).sort((first, second) => second.quality - first.quality);
  const top = seen[0];
  if (!top) return t('Test a knife in a shop to learn its quality.');
  const untried = SHOPS.filter(
    (shop) => !game.tested.includes(shop.id) && !game.banned.includes(shop.id),
  ).length;
  const more =
    untried > 0
      ? t(untried > 1 ? ' {n} shops not tried yet.' : ' {n} shop not tried yet.', { n: untried })
      : '';
  return (
    t(
      top.master
        ? "Best tried so far: {shop} (master's knife), quality {quality}."
        : 'Best tried so far: {shop}, quality {quality}.',
      { shop: top.shop.name, quality: top.quality },
    ) + more
  );
}

function showStreet(): void {
  showOnly('street');
  byId('streetSay').textContent = game.streetSay;
  byId('streetBest').textContent = bestSeen();
  // late in the day: a glance at your watch
  const watch = imgEl('streetArt');
  watch.hidden = game.minutes < 16 * 60;
  watch.src = STORY_ART.watch;
  const list = byId('shops');
  list.textContent = '';
  for (const shop of SHOPS) {
    const status = shopStatus(shop);
    const shopButton = button('btn shopbtn', '', () => {
      enterShop(shop);
    });
    shopButton.style.setProperty('--c', shop.color);
    shopButton.disabled = !status.go;
    const head = el('div');
    add(head, el('b', '', shop.name), el('span', `st ${status.go ? 'g' : 'r'}`, status.label));
    const respect = game.respect[shop.id];
    const mood =
      respect <= 30
        ? t(' They remember you...')
        : respect >= RESPECT.backRoom
          ? t(' They like you.')
          : '';
    const sign = shop.name.includes(shop.jp) ? '' : `${shop.jp} · `;
    add(shopButton, head, el('div', 'dim', `${sign}${shop.blurb}${mood}`));
    const heard = heardAbout(shop);
    if (heard !== '') add(shopButton, el('div', 'y', heard.trim()));
    add(list, shopButton);
  }
  add(
    list,
    button('btn ghost', t('CALL IT A DAY'), () => {
      endDay();
    }),
  );
  game.streetSay = t('{time}. {n} min walk to any shop.', {
    time: hhmm(game.minutes),
    n: game.level.walk,
  });
}

function chips(knife: Knife): string[] {
  const out: string[] = [];
  if (knife.carry >= 20) out.push(t('LONG: CUTS RUN ON'));
  else if (knife.carry === 0) out.push(t('STOPS AT YOUR FINGER'));
  if (knife.chop) out.push(t('TAP CHOP'));
  if (knife.time !== 0) out.push(`${knife.time > 0 ? '+' : ''}${String(knife.time)}s`);
  return out;
}

function showShop(shop: Shop, say: string): void {
  showOnly('shop');
  // (in Japanese the name already is the shop's sign)
  byId('shopName').textContent = shop.name.includes(shop.jp)
    ? shop.name
    : `${shop.name} ${shop.jp}`;
  const close = hhmm(closeOf(shop));
  const respect = game.respect[shop.id];
  const left = testsLeft(shop);
  const hasMaster = game.stock.some((item) => item.master);
  const goal = hasMaster
    ? t("The master's knife is out!")
    : t("Master's knife at RESPECT {n}.", { n: RESPECT.backRoom });
  byId('shopSay').textContent = t(
    '"{say}" {keeper}. Shuts {close}. RESPECT {respect}/100. {goal} Tests left: {left}.',
    { say, keeper: shop.keeper, close, respect, goal, left },
  );
  const list = byId('knives');
  list.textContent = '';
  const mins = testMinutes(shop);
  const hasTime = game.minutes + mins <= closeOf(shop);
  for (const { id, master } of game.stock) {
    const canTest = hasTime && (master || left > 0);
    // no buying a knife you haven't tried
    const tried = master ? game.triedMaster.includes(shop.id) : game.tested.includes(shop.id);
    const knife = knifeOf(id);
    const card = el('div', master ? 'card master' : 'card');
    const pic = el('img');
    pic.alt = '';
    pic.src = KNIFE_ART[id].src;
    const info = el('div');
    if (master) add(info, el('span', 'chip y', t("MASTER'S KNIFE")), el('br'));
    add(
      info,
      el('b', '', knife.name.includes(knife.jp) ? knife.name : `${knife.name} ${knife.jp}`),
      el('br'),
    );
    const known = master || game.tested.includes(shop.id);
    const quality = qualityOf(shop, master);
    add(
      info,
      el(
        'span',
        known ? (quality >= 85 ? 'g' : 'y') : 'dim',
        known ? t('QUALITY {n}', { n: quality }) : t('QUALITY ? (test it)'),
      ),
    );
    const traits = el('div');
    for (const chip of chips(knife)) add(traits, el('span', 'chip', chip));
    const acts = el('div', 'acts');
    const testLabel = canTest
      ? t('TEST {n}m', { n: mins })
      : t(hasTime ? 'NO MORE TESTS' : 'NO TIME');
    const test = button('btn ghost', testLabel, () => {
      startSession(id, master);
    });
    test.disabled = !canTest;
    const buyBtn = button('btn', t(tried ? 'BUY & GO HOME' : 'TRY IT FIRST'), () => {
      askToBuy(id, master);
    });
    buyBtn.disabled = !tried;
    add(acts, test, buyBtn);
    const right = el('div');
    add(right, traits, el('div', 'dim', knife.blurb));
    add(card, pic, info, right, acts);
    add(list, card);
  }
}

function showResult(total: number): void {
  showOnly('result');
  const ok = game.session.filter((result) => result.ok).length;
  byId('resultTitle').textContent =
    `${game.knife.name}: ${String(ok)}/${String(TESTS_PER_SESSION)}`;
  const lines = byId('resultLines');
  lines.textContent = '';
  for (const result of game.session)
    add(lines, el('span', result.ok ? 'g' : 'r', result.line), el('br'));
  byId('resultPts').textContent = `+${String(total)}`;
}

function showOver(score: number, base: number, knifePoints: number): void {
  showOnly('over');
  const bought = game.purchase;
  setBackdrop(bought ? STORY_ART.gift : STORY_ART.shutter);
  const verdict = byId('verdict');
  const story = byId('story');
  if (bought) {
    verdict.textContent = t(
      bought.master ? "THE MASTER'S KNIFE!" : bought.respect <= 30 ? 'BOUGHT. BARELY.' : 'BOUGHT!',
    );
    const master = bought.master ? t("The master's knife, from the back room! ") : '';
    const wrap = t(
      bought.respect >= RESPECT.backRoom
        ? 'They bowed you out of the shop.'
        : bought.respect <= 30
          ? 'They sold it to you with a long sigh.'
          : 'They wrapped it politely.',
    );
    story.textContent =
      master +
      t('A {knife} from {shop}, quality {quality}. {wrap}', {
        knife: bought.knife.name,
        shop: bought.shop.name,
        quality: bought.quality,
        wrap,
      });
  } else {
    verdict.textContent = t('EMPTY-HANDED');
    const bannedCount = game.banned.length;
    story.textContent =
      bannedCount > 0
        ? t(
            bannedCount > 1
              ? 'Shown the door by {n} shops. Word travels fast on Kappabashi. Home with no knife.'
              : 'Shown the door by {n} shop. Word travels fast on Kappabashi. Home with no knife.',
            { n: bannedCount },
          )
        : t('The shutters came down all along Kappabashi. Home with no knife.');
  }
  byId('combos').textContent = t('COMBOS FOUND {n}/{of}: {list}', {
    n: game.found.length,
    of: COMBOS.length,
    list: COMBOS.map((combo) => (game.found.includes(combo.id) ? t(combo.name) : '???')).join(
      ' · ',
    ),
  });
  byId('final').textContent = String(score);
  byId('stats').textContent = t('TESTS {tests} · CUTS {cuts} · KNIFE {knife} · BEST {best}', {
    tests: game.testsDone,
    cuts: game.testPoints,
    knife: knifePoints,
    best: game.best,
  });
  byId('mode').textContent = levelLabel(game.level, base);
}

setBackdrop(STORY_ART.map);
byId('peek').hidden = false;
arrive(byId('title'));
lastPlace = 'title';
byId('peek').addEventListener('click', (event) => {
  event.stopPropagation();
  setPeek(!stage.classList.contains('peek'));
});
// a tap while the text is still waiting for its picture brings the text at once
stage.addEventListener('pointerdown', endWait, true);
// while the text is aside, any tap brings it back (and does nothing else)
stage.addEventListener(
  'click',
  (event) => {
    if (!stage.classList.contains('peek') || event.target === byId('peek')) return;
    event.stopPropagation();
    event.preventDefault();
    setPeek(false);
  },
  true,
);

onLevelPick(LEVELS, (level) => {
  startDay(level);
});
byId('again').addEventListener('click', () => {
  startDay(game.level);
});
byId('levels').addEventListener('click', () => {
  showKnifePick();
});
byId('leave').addEventListener('click', () => {
  game.streetSay = game.walked
    ? t('{time}. Back out on Kappabashi.', { time: hhmm(game.minutes) })
    : t(
        '{time}. Back out on Kappabashi. Tsubaya was only the first: two more shops, each with its own hours, its own snob and its own {knife}. Which is best?',
        { time: hhmm(game.minutes), knife: game.knife.name.toLowerCase() },
      );
  game.walked = true;
  goStreet();
});
byId('storyGo').addEventListener('click', (event) => {
  event.stopPropagation();
  nextScene();
});
byId('storySkip').addEventListener('click', (event) => {
  event.stopPropagation();
  showKnifePick();
});
byId('begin').addEventListener('click', () => {
  playCutscene();
});
// tapping anywhere on the cutscene moves it on too
byId('cutscene').addEventListener('click', () => {
  nextScene();
});
byId('confirmBuy').addEventListener('click', () => {
  const choice = pending;
  pending = null;
  if (choice) buy(choice.id, choice.master);
});
byId('confirmBack').addEventListener('click', () => {
  pending = null;
  if (game.shop) showShop(game.shop, t('Take your time. The knives are not going anywhere.'));
});
byId('doorOk').addEventListener('click', () => {
  goStreet();
});
byId('resultOk').addEventListener('click', () => {
  afterResult();
});

startLoop(update, draw, { pauseWhenHidden: true });
