// Shibuya Scramble: drawing the people: the crowd and the cars, the crow, the charm, her and him.
import { itemAt } from '../engine/dom';
import { CROW_DIVE, CROW_PERCH, LANE_Y, SCALE, SPOT_STEP, SPOT_X, SPOT_Y, START_X } from './config';
import { HER_H, HIM_H, HIM_W, PED_H, PED_W, SHADE, blink, blinkOn, ctx, paint } from './screen';
import {
  BURN_FRAMES,
  BURN_TIME,
  CAR_H,
  CAR_W,
  CROW_FRAME,
  CROW_SIZE,
  HER_FRAME,
  HER_POSE,
  HIM_CAM,
  HIM_FRAME,
  PED_FRAMES,
  PED_FRAME_H,
  PED_FRAME_W,
  bomberImg,
  burnImg,
  charmImg,
  crowSheet,
  herImg,
  herPoseImg,
  himCamImg,
  himImg,
  pedImg,
  pedSheetLeft,
  ready,
  taxiImg,
} from './sprites';
import { game, isMoving } from './state';
import type { Car, Pedestrian } from './state';

/** The blinking corner brackets that mark the photo spot while she crosses. */
export function drawSpotMarker(): void {
  const colour = blinkOn(4) ? '#ffd84a' : '#c79a20';
  paint(colour, SPOT_X - 9, SPOT_Y - 3, 4, 1);
  paint(colour, SPOT_X - 9, SPOT_Y - 3, 1, 3);
  paint(colour, SPOT_X + 5, SPOT_Y - 3, 4, 1);
  paint(colour, SPOT_X + 8, SPOT_Y - 3, 1, 3);
  paint(colour, SPOT_X - 9, SPOT_Y + 3, 4, 1);
  paint(colour, SPOT_X - 9, SPOT_Y + 1, 1, 3);
  paint(colour, SPOT_X + 5, SPOT_Y + 3, 4, 1);
  paint(colour, SPOT_X + 8, SPOT_Y + 1, 1, 3);
}

/** A walker with its feet on line y, facing the way its lane walks, swinging between its two frames. */
function drawPed(ped: Pedestrian, y: number, direction: number): void {
  const sheet = direction < 0 ? pedSheetLeft() : ready(pedImg) ? pedImg : null;
  if (!sheet) return;
  const frame = ped.kind * 2 + (Math.floor(game.time * 6 + ped.stride) % 2);
  ctx.drawImage(
    sheet,
    (direction < 0 ? PED_FRAMES - 1 - frame : frame) * PED_FRAME_W,
    0,
    PED_FRAME_W,
    PED_FRAME_H,
    Math.round(ped.x * 4) / 4 - PED_W / 2,
    y - PED_H,
    PED_W,
    PED_H,
  );
}

/** A car; the sprite faces right, so cars driving left are mirrored. */
function drawCar(car: Car): void {
  if (!ready(taxiImg)) return;
  const sourceWidth = CAR_W * SCALE,
    sourceHeight = CAR_H * SCALE;
  if (car.velocity > 0)
    ctx.drawImage(
      taxiImg,
      car.sprite * sourceWidth,
      0,
      sourceWidth,
      sourceHeight,
      Math.round(car.x),
      car.y - CAR_H,
      CAR_W,
      CAR_H,
    );
  else {
    ctx.save();
    ctx.translate(Math.round(car.x) + CAR_W, car.y - CAR_H);
    ctx.scale(-1, 1);
    ctx.drawImage(
      taxiImg,
      car.sprite * sourceWidth,
      0,
      sourceWidth,
      sourceHeight,
      0,
      0,
      CAR_W,
      CAR_H,
    );
    ctx.restore();
  }
}

/** Something drawn in the crowd pass, at the depth of its feet line. */
type CrowdEntity =
  | { depth: number; kind: 'ped'; ped: Pedestrian; direction: number }
  | { depth: number; kind: 'car'; car: Car };

function byDepth(left: CrowdEntity, right: CrowdEntity): number {
  return left.depth - right.depth;
}

/** The crowd and the traffic, back to front. */
export function drawCrowd(): void {
  const entities: CrowdEntity[] = [];
  for (const lane of game.lanes)
    for (const ped of lane.peds)
      entities.push({ depth: lane.y, kind: 'ped', ped, direction: lane.direction });
  for (const lane of game.backLanes)
    for (const ped of lane.peds)
      entities.push({ depth: lane.y, kind: 'ped', ped, direction: lane.direction });
  for (const car of game.cars) entities.push({ depth: car.y, kind: 'car', car });
  entities.sort(byDepth);
  for (const entity of entities) {
    if (entity.kind === 'ped') drawPed(entity.ped, entity.depth, entity.direction);
    else drawCar(entity.car);
  }
}

/** Easter egg: a stranger pops up behind her shoulder with a peace sign (cycling three frames). */
export function drawPeace(): void {
  if (game.peace <= 0 || !ready(bomberImg)) return;
  const frame = Math.floor(game.time * 3) % 3;
  ctx.drawImage(
    bomberImg,
    frame * 17 * SCALE,
    0,
    17 * SCALE,
    12 * SCALE,
    Math.round(game.herX) + 1,
    Math.round(game.herY) - 42,
    17,
    12,
  );
}

/** One crow frame at (x, y), mirrored when it faces left. */
function drawCrowFrame(
  sheet: HTMLCanvasElement,
  frame: number,
  x: number,
  y: number,
  direction: number,
): void {
  const sourceSize = CROW_SIZE * SCALE;
  if (direction > 0)
    ctx.drawImage(sheet, frame * sourceSize, 0, sourceSize, sourceSize, x, y, CROW_SIZE, CROW_SIZE);
  else {
    ctx.save();
    ctx.translate(x + CROW_SIZE, y);
    ctx.scale(-1, 1);
    ctx.drawImage(sheet, frame * sourceSize, 0, sourceSize, sourceSize, 0, 0, CROW_SIZE, CROW_SIZE);
    ctx.restore();
  }
}

/**
 * The crow: perched on a signal (shifting about, a caw, then crouching to go), then flapping
 * through the frame (gliding as it swoops down off the signal).
 */
export function drawCrow(): void {
  const crow = game.crow;
  if (!crow || crow.state === 'wait') return;
  const sheet = crowSheet();
  if (!sheet) return;
  let frame: number;
  if (crow.state === 'perch')
    frame =
      crow.elapsed > CROW_PERCH - 0.25
        ? CROW_FRAME.TAKEOFF
        : crow.elapsed > CROW_PERCH - 0.7
          ? CROW_FRAME.CAW + blink(6)
          : CROW_FRAME.PERCH + blink(1.5);
  else if (crow.elapsed < CROW_DIVE)
    frame = crow.elapsed < 0.12 ? CROW_FRAME.TAKEOFF + 1 : CROW_FRAME.GLIDE;
  else frame = CROW_FRAME.FLAP + (Math.floor(game.time * 12) % 4);
  drawCrowFrame(sheet, frame, Math.round(crow.x), Math.round(crow.y), crow.direction);
}

/** The omamori charm, glinting where she'd stand in its lane, while she crosses. */
export function drawOmamori(): void {
  const step = game.charmStep;
  if (step === 0 || game.screen !== 'play' || game.phase !== 'cross' || !ready(charmImg)) return;
  // (where stepPos(step) puts her, without making an array every frame)
  const laneY = itemAt(LANE_Y, step - 1),
    x = Math.round((START_X + ((SPOT_X - START_X) * step) / SPOT_STEP) * 4) / 4 - 5,
    y = laneY - 12 - blink(3) * 0.5;
  paint(SHADE, x + 2, laneY - 1, 6, 1);
  ctx.drawImage(charmImg, (Math.floor(game.time * 6) % 6) * 40, 0, 40, 48, x, y, 10, 12);
}

/** A used charm burning up (and crumbling to ash) where it saved her. */
export function drawBurn(): void {
  const burn = game.burn;
  if (!burn || !ready(burnImg)) return;
  const frame = Math.min(BURN_FRAMES - 1, Math.floor((burn.elapsed / BURN_TIME) * BURN_FRAMES));
  ctx.drawImage(
    burnImg,
    frame * 64,
    0,
    64,
    72,
    Math.round(burn.x) - 8,
    Math.round(burn.y) - 18,
    16,
    18,
  );
}

/** Which of her frames to draw: the sheet, the frame on it, its width and if it's mirrored. */
interface HerLook {
  sheet: HTMLImageElement;
  frame: number;
  width: number;
  mirrored: boolean;
}

/** Her frame for this moment. Reads `game` only. */
function herLook(): HerLook {
  const playing = game.screen === 'play',
    shot = game.shot,
    crow = game.crow;
  if (!playing) {
    // idling on the title: shifting her weight, and blinking now and then
    if (game.time % 3.2 > 3.05)
      return { sheet: herPoseImg, frame: HER_POSE.BLINK, width: 32, mirrored: false };
    return {
      sheet: herImg,
      frame: blinkOn(2.5) ? HER_FRAME.STEP : HER_FRAME.FRONT,
      width: 26,
      mirrored: false,
    };
  }
  if (game.stunned > 0)
    return { sheet: herPoseImg, frame: HER_POSE.STUMBLE + blink(8), width: 32, mirrored: false };
  if (game.phase === 'red' && isMoving())
    return { sheet: herPoseImg, frame: HER_POSE.RUN, width: 32, mirrored: true }; // back to the kerb
  if (game.phase === 'aim') {
    // the crow catches her eye; otherwise she poses for him
    if (crow?.state === 'fly')
      return {
        sheet: herPoseImg,
        frame: HER_POSE.LOOK_UP,
        width: 32,
        mirrored: crow.x < game.herX,
      };
    return { sheet: herPoseImg, frame: HER_POSE.PEACE, width: 32, mirrored: false };
  }
  if (game.phase === 'result') {
    const great = shot !== null && shot.base >= 100 && !shot.bomb;
    return {
      sheet: herImg,
      frame: great ? HER_FRAME.CHEER : HER_FRAME.FRONT,
      width: 26,
      mirrored: false,
    };
  }
  if (game.charmPose > 0 && !isMoving())
    return { sheet: herPoseImg, frame: HER_POSE.CHARM, width: 32, mirrored: false };
  return { sheet: herImg, frame: HER_FRAME.AWAY, width: 26, mirrored: false };
}

/** Her: she walks away from us into the crowd, then turns round for the photo. */
export function drawHer(): void {
  const playing = game.screen === 'play',
    posing = playing && (game.phase === 'aim' || game.phase === 'result'),
    look = herLook(),
    sheet = look.sheet,
    width = look.width,
    x = Math.round(game.herX * 2) / 2,
    y = Math.round(game.herY * 2) / 2,
    hop = isMoving() ? blink(14) : 0;
  if (!ready(sheet)) return;
  ctx.save();
  ctx.translate(x, y - hop);
  if (look.mirrored) ctx.scale(-1, 1);
  const sourceWidth = width * SCALE,
    sourceHeight = HER_H * SCALE;
  ctx.drawImage(
    sheet,
    look.frame * sourceWidth,
    0,
    sourceWidth,
    sourceHeight,
    -width / 2,
    2 - HER_H,
    width,
    HER_H,
  );
  ctx.restore();
  // dark clothes in a dark crowd: a little marker bobs over her head while she crosses
  if (playing && !posing) {
    const markerY = y - 44 - hop - blink(4);
    paint('#0d0a1a', x - 3, markerY - 1, 7, 3);
    paint('#0d0a1a', x - 2, markerY + 2, 5, 1);
    paint('#0d0a1a', x - 1, markerY + 3, 3, 1);
    paint('#ffd84a', x - 2, markerY, 5, 1);
    paint('#ffd84a', x - 1, markerY + 1, 3, 1);
    paint('#ffd84a', x, markerY + 2, 1, 1);
  }
}

/**
 * Him, in the bottom-right corner with his camera: to his eye while aiming, then checking the
 * shot; thrilled by a good one, annoyed by a miss or a photobomb, startled by a bump, the red
 * light or a crow in the picture.
 */
export function drawHim(): void {
  const playing = game.screen === 'play',
    // the shot, while its result is showing
    result = playing && game.phase === 'result' ? game.shot : null;
  let sheet = himCamImg,
    frame = HIM_CAM.WATCH;
  if (playing && game.phase === 'aim') frame = HIM_CAM.AIM;
  else if (result && result.points >= 200) {
    sheet = himImg;
    frame = HIM_FRAME.THRILLED;
  } else if (result && (result.bomb || result.base === 0)) frame = HIM_CAM.ANNOYED;
  else if (result?.crow === true) frame = HIM_CAM.SURPRISED;
  else if (result) frame = HIM_CAM.CHECK;
  else if (playing && (game.stunned > 0 || game.phase === 'red')) frame = HIM_CAM.SURPRISED;
  if (!ready(sheet)) return;
  const sourceWidth = HIM_W * SCALE,
    sourceHeight = HIM_H * SCALE;
  ctx.drawImage(
    sheet,
    frame * sourceWidth,
    0,
    sourceWidth,
    sourceHeight,
    125,
    205 + blink(2) * 0.5,
    HIM_W,
    HIM_H,
  );
  if (sheet === himImg) {
    // the thrilled frame has no camera in his hands: it hangs at his chest
    paint('#0d0a1a', 121, 228, 12, 8);
    paint('#55556a', 122, 229, 10, 6);
    paint('#0d0a1a', 124, 230, 5, 4);
    paint('#9fd8ff', 125, 231, 3, 2);
    paint('#e23b4e', 130, 229, 1, 1);
    paint('#0d0a1a', 123, 227, 3, 1);
  }
}

export function drawParticles(): void {
  for (const particle of game.particles) {
    const x = Math.round(particle.x),
      y = Math.round(particle.y);
    if (particle.heart === true) {
      paint(particle.color, x, y, 2, 1);
      paint(particle.color, x + 3, y, 2, 1);
      paint(particle.color, x, y + 1, 5, 2);
      paint(particle.color, x + 1, y + 3, 3, 1);
      paint(particle.color, x + 2, y + 4, 1, 1);
    } else paint(particle.color, x, y, 2, 2);
  }
}
