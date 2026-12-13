// Kaizoom's drawing: reads the state and paints the frame, never changes it.
import { clamp, img, lerp } from '../engine/draw';
import { itemAt } from '../engine/dom';
import type { Point } from '../engine/input';
import {
  BENCHES_IMG,
  BOARD_IMG,
  LAKE_IMG,
  PAIRS_IMG,
  PEOPLE_IMG,
  PLANK_IMG,
  RACERS_IMG,
  RING_IMG,
  ROPE_IMG,
  SEATS_IMG,
  SHIP_IMG,
  SHOUTER_IMG,
  SITTERS_IMG,
  THINGS_IMG,
  TITLE_IMG,
  TORII_IMG,
} from './assets.js';
import { COMBO_WINDOW, DECKS, HATS, RIVALS, VOYAGES } from './data';
import { t as tr } from './i18n';
import {
  BANNER_TIME,
  BENCHES,
  FRONT,
  LINE,
  MEMBER_GAP,
  PERSON_H,
  PERSON_W,
  PIER_Y,
  RIPPLE_TIME,
  SCALE,
  SEAT_TILE_H,
  SEAT_W,
  SHIP_BOTTOM,
  SHIP_H,
  SHIP_LEFT,
  SHIP_TOP,
  SHIP_W,
  SHIP_Y,
  SHOUTER,
  WALK_TIME,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  rowY,
} from './world';
import { ctx, paintRect, paintText, reduceMotion } from './screen';
import { benchCount, game } from './state';
import type { Obstacle, ObstacleKind, Party, Who } from './state';
import { easeOutBack } from './ease';
import { waterAt } from './lake';

/* Pictures, built by tools/build_kaizoom.py from art/sheets/100-108 and stored at 4x. Strips of
   equal frames, side by side:
   people: 12x14 standing, the 8 hats (in the order of HATS), the 8 camera tourists, the rabbi,
     the photobomber; sitters: 13x13 seated on their bench seen from above, in the same order;
   seats: 12x10 bench seat, glowing seat (someone's on the way), and an 11x11 mast;
   benches: 24x14 pier bench, locked; racers: 24x44 yours, the two rivals;
   things: 24x20 rock, buoy, swan facing left, swan facing right, gust;
   pairs: 40x30 the captains cheering, sad; board and lake: whole-screen backgrounds. */
const peopleImg = img(PEOPLE_IMG);
const sittersImg = img(SITTERS_IMG);
const pairsImg = img(PAIRS_IMG);
const shouterImg = img(SHOUTER_IMG);
const shipImg = img(SHIP_IMG);
const seatsImg = img(SEATS_IMG);
const benchesImg = img(BENCHES_IMG);
const plankImg = img(PLANK_IMG);
const ringImg = img(RING_IMG);
const racersImg = img(RACERS_IMG);
const thingsImg = img(THINGS_IMG);
const toriiImg = img(TORII_IMG);
const ropeImg = img(ROPE_IMG);
const boardImg = img(BOARD_IMG);
const lakeImg = img(LAKE_IMG);
const titleImg = img(TITLE_IMG);

const INK = '#1a1a24';

function loaded(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 1;
}

/** Frame `index` (each `w` x `h` world px) of a strip, with its top left corner at (x, y). */
function frameAt(
  image: HTMLImageElement,
  index: number,
  w: number,
  h: number,
  x: number,
  y: number,
): void {
  if (!loaded(image)) return;
  ctx.drawImage(
    image,
    index * w * SCALE,
    0,
    w * SCALE,
    h * SCALE,
    Math.round(x * SCALE) / SCALE,
    Math.round(y * SCALE) / SCALE,
    w,
    h,
  );
}

/** A whole image drawn at w x h world px, top left at (x, y). */
export function picture(image: HTMLImageElement, x: number, y: number, w: number, h: number): void {
  if (loaded(image)) ctx.drawImage(image, x, y, w, h);
}

/** Which frame of the people (and sitters) strips shows this person. */
function personFrame(hat: string, camera: boolean, who: Who): number {
  if (who === 'rabbi') return 16;
  if (who === 'bomber') return 17;
  const hatIndex = Math.max(0, (HATS as readonly string[]).indexOf(hat));
  return (camera ? 8 : 0) + hatIndex;
}

/** One standing passenger, feet at (x, y). */
function drawPerson(
  x: number,
  y: number,
  hat: string,
  camera: boolean,
  bob: number,
  who: Who = 'tourist',
): void {
  frameAt(
    peopleImg,
    personFrame(hat, camera, who),
    PERSON_W,
    PERSON_H,
    x - PERSON_W / 2,
    y - PERSON_H + bob,
  );
}

function drawParty(party: Party, at: Point, bob: number): void {
  for (let i = 0; i < party.size; i++)
    drawPerson(
      at.x + (i - (party.size - 1) / 2) * MEMBER_GAP,
      at.y,
      party.hat,
      party.camera && i === 0,
      i % 2 === 0 ? bob : 0,
      party.who,
    );
}

function drawDeck(): void {
  picture(shipImg, SHIP_LEFT, SHIP_TOP, SHIP_W, SHIP_H);
  const plan = itemAt(DECKS, game.voyage);
  for (let r = 0; r < plan.length; r++) {
    const rowPlan = itemAt(plan, r);
    const left = 80 - (rowPlan.length * SEAT_W) / 2;
    const y = rowY(r, plan.length);
    for (let c = 0; c < rowPlan.length; c++) {
      const x = left + c * SEAT_W + SEAT_W / 2;
      const seat = itemAt(game.rows, r)[c];
      if (!seat) {
        frameAt(seatsImg, 2, 11, 11, x - 5.5, y - 5.5); // a mast
        continue;
      }
      if (seat.hat !== null) {
        // they drop into the seat with a little bounce
        const sat = (game.clock - seat.landed) / 0.22;
        const drop = reduceMotion || sat >= 1 ? 0 : -2.5 * (1 - easeOutBack(sat));
        frameAt(
          sittersImg,
          personFrame(seat.hat, seat.camera, seat.who),
          13,
          13,
          x - 6.5,
          y - 7 + drop,
        );
        continue;
      }
      frameAt(seatsImg, seat.taken ? 1 : 0, 12, SEAT_TILE_H, x - 6, y - SEAT_TILE_H / 2);
      if (seat.rail) paintRect('#5ad1ff', c === 0 ? x - 6 : x + 4, y - 5, 2, 2);
    }
  }
}

function drawPier(): void {
  // the gangplank from the stern down to the pier
  frameAt(plankImg, 0, 12, 14, 74, SHIP_BOTTOM - 4);
  for (let i = 0; i < BENCHES.length; i++) {
    const at = itemAt(BENCHES, i);
    frameAt(benchesImg, i < benchCount() ? 0 : 1, 24, 14, at.x - 12, at.y - 12);
  }
  frameAt(ringImg, 0, 12, 12, 140, 168);
  frameAt(shouterImg, 0, 16, 18, SHOUTER.x - 8, SHOUTER.y - 18);
}

function drawLoadHud(): void {
  const left = Math.max(0, game.loadTime - (game.mode === 'banner' ? 0 : game.elapsed));
  const urgent = left < 6 && game.mode === 'load';
  paintText(tr('HORN'), 4, 40, '#fff3dc', 5);
  const blink = urgent && Math.floor(game.clock * 4) % 2 === 0;
  paintText(String(Math.ceil(left)), 4, 48, blink ? '#ff5a5a' : '#ffd257', 10);
  paintText(tr('SEATS'), 4, 70, '#fff3dc', 5);
  const taken = game.rows.reduce((sum, row) => sum + row.filter((s) => s.taken).length, 0);
  paintText(`${String(taken)}/${String(game.seats)}`, 4, 78, '#8fd14f', 6);
  if (game.tiers.megaphone > 0) {
    paintText(tr('CALLS'), 4, 96, '#fff3dc', 5);
    paintText(String(game.callUps), 4, 104, '#9fd8ff', 6);
  }
  paintText(`V${String(game.voyage + 1)}`, 4, 124, '#ffb7a8', 6);
  if (game.combo >= 2 && game.comboWait > 0) {
    paintText(tr('COMBO'), 4, 138, '#fff3dc', 5);
    paintText(`x${String(game.combo)}`, 4, 146, '#ffd257', 8);
    const share = game.comboWait / itemAt(COMBO_WINDOW, game.tiers.band);
    paintRect(INK, 4, 156, 28, 3);
    paintRect('#ffd257', 5, 157, Math.round(26 * share), 1);
  }
  // the rivals at their own piers, filling up, then sailing off
  for (const [i, rival] of game.rivals.entries()) {
    const def = RIVALS[i] ?? RIVALS[0];
    const y = 40 + i * 44;
    const share = clamp((game.mode === 'banner' ? 0 : game.elapsed) / rival.fillTime, 0, 1);
    const lift = share >= 1 ? -Math.min(40, (game.elapsed - rival.fillTime) * 24) : 0;
    if (y + lift > 14) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(124, 14, 36, 200);
      ctx.clip();
      frameAt(racersImg, i + 1, 24, 44, 130, y - 8 + lift);
      ctx.restore();
    }
    paintRect(INK, 128, y + 30, 28, 4);
    paintRect(def.sail, 129, y + 31, Math.round(26 * share), 2);
  }
}

function drawLoad(): void {
  picture(boardImg, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  drawDeck();
  drawPier();
  const bob = reduceMotion ? 0 : Math.floor(game.clock * 3) % 2;
  for (let i = 0; i < Math.min(game.queue.length, LINE.length); i++)
    drawParty(itemAt(game.queue, i), itemAt(LINE, i), 0);
  for (let i = 0; i < BENCHES.length; i++) {
    const waiting = game.bench[i];
    if (waiting) drawParty(waiting, itemAt(BENCHES, i), 0);
  }
  if (game.front) {
    const glow = game.lock > 0 ? '#ff5a5a' : '#ffd257';
    const half = (PERSON_W + (game.front.size - 1) * MEMBER_GAP) / 2 + 1;
    paintRect(INK, FRONT.x - half - 1, FRONT.y - 1, half * 2 + 2, 4);
    paintRect(glow, FRONT.x - half, FRONT.y, half * 2, 2);
    // a refused party shakes its heads; a new one steps up with a hop
    const shake =
      game.lock > 0 && !reduceMotion
        ? Math.sin(game.lock * 70) * 1.5 * Math.min(1, game.lock * 4)
        : 0;
    const arrived = game.clock - game.frontAt;
    const hop = reduceMotion || arrived > 0.2 ? 0 : -Math.sin((arrived / 0.2) * Math.PI) * 3;
    drawParty(game.front, { x: FRONT.x + shake, y: FRONT.y + hop }, bob);
  }
  for (const walker of game.walkers) {
    if (walker.age < 0) continue;
    const t = walker.age / WALK_TIME;
    // along the pier to the plank, up the plank, then across the deck to the seat
    let at: Point;
    if (t < 0.25)
      at = { x: lerp(walker.from.x, 80, t / 0.25), y: lerp(walker.from.y, PIER_Y + 4, t / 0.25) };
    else if (t < 0.55) at = { x: 80, y: lerp(PIER_Y + 4, SHIP_BOTTOM - 4, (t - 0.25) / 0.3) };
    else
      at = {
        x: lerp(80, walker.seat.x, (t - 0.55) / 0.45),
        y: lerp(SHIP_BOTTOM - 4, walker.seat.y + 5, (t - 0.55) / 0.45),
      };
    // a skip in their step
    const hop = reduceMotion ? 0 : -Math.abs(Math.sin(t * Math.PI * 4)) * 1.5;
    drawPerson(at.x, at.y + hop, walker.hat, walker.camera, 0, walker.who);
  }
  drawLoadHud();
  if (game.mode === 'banner') {
    // it slides in from the left and out to the right
    const slideIn = 1 - easeOutBack(game.modeTime / 0.4);
    const slideOut = clamp((game.modeTime - (BANNER_TIME - 0.25)) / 0.25, 0, 1);
    const shift = reduceMotion ? 0 : slideIn * -WORLD_WIDTH + slideOut * slideOut * WORLD_WIDTH;
    paintRect('#000a', shift, 84, WORLD_WIDTH, 34);
    paintText(
      tr('VOYAGE {n}/{of}', { n: game.voyage + 1, of: VOYAGES }),
      80 + shift * 1.15,
      90,
      '#ffd257',
      8,
      'center',
    );
    paintText(
      tr('{n} SEATS · {s}s', { n: game.seats, s: game.loadTime }),
      80 + shift * 1.3,
      104,
      '#fff3dc',
      5,
      'center',
    );
  }
}

/** The lake scrolls: its picture tiles top to bottom. */
function drawLake(scroll: number): void {
  // (it scrolls even with reduced motion: the shores are where you can and can't steer)
  const offset = scroll % WORLD_HEIGHT;
  picture(lakeImg, 0, offset - WORLD_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT);
  picture(lakeImg, 0, offset, WORLD_WIDTH, WORLD_HEIGHT);
}

const THING_FRAMES: Record<ObstacleKind, number> = { rock: 0, buoy: 1, swan: 2, gust: 4 };

function drawObstacle(ob: Obstacle, y: number): void {
  if (ob.kind === 'gust' && ob.hit) return;
  const index = ob.kind === 'swan' && ob.drift > 0 ? 3 : THING_FRAMES[ob.kind];
  const bob = ob.kind === 'gust' && !reduceMotion ? Math.sin(game.clock * 6) : 0;
  frameAt(thingsImg, index, 24, 20, ob.x - 12, y - 10 + bob);
}

function drawRace(): void {
  // the lake moves by your own speed even in the finish, so the scroll is your distance
  drawLake(game.pos);
  // the finish: a rope of floats across the lake and a red gate standing in the water
  const finishY = SHIP_Y - (game.length - game.pos);
  if (finishY > -40 && finishY < WORLD_HEIGHT + 20) {
    if (loaded(ropeImg)) {
      const h = (ropeImg.naturalHeight / ropeImg.naturalWidth) * 40;
      const edges = waterAt(game.length);
      ctx.save();
      ctx.beginPath();
      ctx.rect(edges.left - 2, finishY - h, edges.right - edges.left + 4, h * 2);
      ctx.clip();
      for (let x = edges.left - 2; x < edges.right + 2; x += 40)
        ctx.drawImage(ropeImg, x, finishY - h / 2, 40, h);
      ctx.restore();
    }
    frameAt(toriiImg, 0, 32, 28, waterAt(game.length).left - 24, finishY - 30);
  }
  drawSpecks(true);
  for (const ob of game.obstacles) {
    const y = SHIP_Y - (ob.pos - game.pos);
    if (y > -20 && y < WORLD_HEIGHT + 20) drawObstacle(ob, y);
  }
  for (const [i, rival] of game.rivals.entries()) {
    const def = RIVALS[i] ?? RIVALS[0];
    const y = SHIP_Y - (rival.pos - game.pos);
    if (y > -24 && y < WORLD_HEIGHT + 24) drawRacer(i + 1, rival.x, y, rival.heel);
    else if (y <= -24) paintText('^', clamp(rival.x, 10, 150), 28, def.sail, 6, 'center');
    else paintText('v', clamp(rival.x, 10, 150), 228, def.sail, 6, 'center');
  }
  // just bumped: the ship blinks while it gets its speed back
  const hurt = game.mode === 'race' && game.bump < 0.85 && Math.floor(game.clock * 16) % 2 === 0;
  if (!hurt) drawRacer(0, game.x, SHIP_Y, game.heel);
  if (game.boost > 0 && !reduceMotion)
    for (let i = 0; i < 3; i++)
      paintRect(
        '#ffffffaa',
        game.x - 14 + i * 14,
        SHIP_Y - 26 - ((game.clock * 60 + i * 9) % 18),
        1,
        6,
      );
  // the first race of a game shows how to steer, until you do
  if (game.mode === 'race' && !game.steered && game.voyage === 0 && game.modeTime > 1) {
    const nudge = reduceMotion ? 0 : Math.round(Math.sin(game.clock * 6) * 2);
    paintText('<', 80 - 40 - nudge, SHIP_Y + 30, '#fff3dc', 6, 'center');
    paintText('>', 80 + 40 + nudge, SHIP_Y + 30, '#fff3dc', 6, 'center');
    paintText(tr('DRAG TO STEER'), 80, SHIP_Y + 31, '#fff3dc', 4, 'center');
  }
  // progress strip
  paintRect(INK, 10, 20, 140, 5);
  paintRect('#1d5f8a', 11, 21, 138, 3);
  const mark = (pos: number, colour: string): void => {
    paintRect(colour, 11 + Math.round(clamp(pos / game.length, 0, 1) * 134), 20, 4, 5);
  };
  for (const [i, rival] of game.rivals.entries()) mark(rival.pos, (RIVALS[i] ?? RIVALS[0]).sail);
  mark(game.pos, '#ffd257');
  const ahead = game.rivals.filter((r) => r.pos > game.pos).length;
  paintText(
    tr(['1ST', '2ND', '3RD'][game.mode === 'finish' ? game.place - 1 : ahead] ?? ''),
    150,
    30,
    '#ffd257',
    6,
    'right',
  );
  if (game.streak >= 2)
    paintText(tr('STREAK x{n}', { n: game.streak }), 150, 38, '#9fd8ff', 4, 'right');
  if (game.mode === 'race' && game.modeTime < 2) {
    const grow = reduceMotion ? 1 : 0.4 + 0.6 * easeOutBack(game.modeTime / 0.35);
    paintText(
      tr(game.full ? 'FULL SAILS!' : 'SET SAIL!'),
      80,
      103 - 3 * grow,
      '#fff3dc',
      7 * grow,
      'center',
    );
  }
  // the captains, thrilled with a win or glum with anything less
  if (game.mode === 'finish' || game.mode === 'shop' || game.mode === 'over')
    frameAt(pairsImg, game.place === 1 ? 0 : 1, 40, 30, 60, 126);
}

/** One of the ships, its middle at (x, y), leaning `heel` radians into its turn. */
function drawRacer(index: number, x: number, y: number, heel: number): void {
  if (Math.abs(heel) < 0.02) {
    frameAt(racersImg, index, 24, 44, x - 12, y - 22);
    return;
  }
  if (!loaded(racersImg)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heel);
  // turned, the 4x picture reads better smoothed than with jagged pixel steps
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(racersImg, index * 24 * SCALE, 0, 24 * SCALE, 44 * SCALE, -12, -22, 24, 44);
  ctx.restore();
}

/** Foam on the lake (`drifting`), or sparkles and confetti over everything. */
function drawSpecks(drifting: boolean): void {
  for (const bit of game.specks) {
    if (bit.drifts !== drifting) continue;
    ctx.globalAlpha = clamp((bit.life / bit.maxLife) * (drifting ? 0.8 : 1.6), 0, 1);
    paintRect(bit.colour, Math.round(bit.x * 2) / 2, Math.round(bit.y * 2) / 2, bit.size, bit.size);
  }
  ctx.globalAlpha = 1;
}

function drawRipples(): void {
  ctx.lineWidth = 0.75;
  for (const ring of game.ripples) {
    const t = ring.age / RIPPLE_TIME;
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = ring.colour;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 2 + (1 - (1 - t) * (1 - t)) * 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawPops(): void {
  for (const floating of game.pops) {
    if (floating.life / floating.maxLife < 0.25 && Math.floor(floating.life * 20) % 2 === 0)
      continue;
    // each one pops in, a touch too big, then settles
    const age = floating.maxLife - floating.life;
    const grow = reduceMotion ? 1 : 0.5 + 0.5 * easeOutBack(age / 0.2);
    paintText(
      floating.text,
      floating.x,
      floating.y + (floating.size * (1 - grow)) / 2,
      floating.colour,
      floating.size * grow,
      'center',
    );
  }
}

function drawTitle(): void {
  paintRect('#1d5f8a', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  // the title bobs on the water
  const bob = reduceMotion ? 0 : Math.round(Math.sin(game.clock * 1.6) * 2 * SCALE) / SCALE;
  picture(titleImg, 0, 40 + bob, WORLD_WIDTH, WORLD_WIDTH);
}

export function draw(): void {
  // a bump shakes the screen for a moment
  if (game.shake > 0 && !reduceMotion) {
    const k = game.shake / 0.25;
    const sx = Math.round(Math.sin(game.clock * 90) * 2 * k * SCALE) / SCALE;
    const sy = Math.round(Math.cos(game.clock * 77) * 1.5 * k * SCALE) / SCALE;
    paintRect('#1d5f8a', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.setTransform(SCALE, 0, 0, SCALE, sx * SCALE, sy * SCALE);
  }
  switch (game.mode) {
    case 'title':
      drawTitle();
      break;
    case 'banner':
    case 'load':
    case 'depart':
      drawLoad();
      break;
    case 'race':
    case 'finish':
    case 'shop':
    case 'over':
      drawRace();
      break;
  }
  drawSpecks(false);
  drawRipples();
  drawPops();
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
}
