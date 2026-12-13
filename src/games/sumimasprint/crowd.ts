// Sumimasprint: the crowd: the waves of walkers a stage sends, and how they walk.
import { need } from '../engine/dom';
import { clamp } from '../engine/draw';
import { DRAFT_SPEED, LEFT, RIGHT, WALKER, WORLD_HEIGHT } from './config';
import type { WaveType } from './config';
import { camera, game, inRoad, lightOf, roadAt } from './state';
import type { Crossing, ItemType, Pedestrian } from './state';

/** A new pedestrian (see Pedestrian), with `extra` overriding the defaults. */
function newPed(
  along: number,
  x: number,
  speed: number,
  kind: number,
  extra: Partial<Pedestrian> = {},
): Pedestrian {
  return Object.assign(
    {
      along,
      x,
      speed,
      kind,
      wide: 9,
      zigzag: 0,
      held: false,
      passed: false,
      touched: false,
      bumped: 0,
      phase: Math.random() * 2,
      lost: false,
      guide: false,
    },
    extra,
  );
}

/** A random x across the pavement, clear of the shopfronts. */
function laneX(): number {
  return LEFT + 4 + Math.random() * (RIGHT - LEFT - 8);
}

function pick<T>(list: readonly T[]): T {
  return need(list[Math.floor(Math.random() * list.length)], 'pick');
}

/** A wave type, drawn by the stage's weights. */
function pickWave(): WaveType {
  const entries = Object.entries(game.level.waves) as [WaveType, number][];
  let roll = Math.random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [name, weight] of entries) {
    roll -= weight;
    if (roll < 0) return name;
  }
  return 'towards';
}

/** One wave of the crowd at street position `along`: who it is decides how she gets round it. */
function spawnWave(along: number): void {
  const wave = pickWave();
  const commuter = [WALKER.SALARYMAN, WALKER.OFFICE, WALKER.SCHOOLGIRL, WALKER.SCHOOLBOY];
  if (game.level.rain) commuter.push(WALKER.UMBRELLA, WALKER.UMBRELLA);
  if (wave === 'towards') {
    game.peds.push(newPed(along, laneX(), -(14 + Math.random() * 12), pick(commuter)));
  } else if (wave === 'ahead') {
    // someone ahead going her way, but slower
    game.peds.push(newPed(along, laneX(), 16 + Math.random() * 10, pick(commuter)));
  } else if (wave === 'slow') {
    // a grandma with her cart, an old man with his cane, a mum with a stroller: either way, slowly
    const kind = pick([WALKER.GRANDMA, WALKER.OLDMAN, WALKER.STROLLER]);
    const speed = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4);
    game.peds.push(newPed(along, laneX(), speed, kind, { wide: kind === WALKER.OLDMAN ? 10 : 14 }));
  } else if (wave === 'zombie') {
    // a teen on his phone, drifting along, either way
    const speed = Math.random() < 0.5 ? -9 : 8;
    game.peds.push(
      newPed(along, laneX(), speed, WALKER.ZOMBIE, { zigzag: 0.6 + Math.random() * 0.6 }),
    );
  } else if (wave === 'kids') {
    // schoolkids walking slowly side by side: find the gap or wait behind them
    const count = 2 + Math.floor(Math.random() * 3);
    const firstX = LEFT + 4 + Math.random() * (RIGHT - LEFT - 8 - (count - 1) * 13);
    const speed = 9 + Math.random() * 6;
    for (let index = 0; index < count; index++)
      game.peds.push(
        newPed(
          along + (Math.random() - 0.5) * 3,
          firstX + index * 13,
          speed,
          pick([WALKER.SCHOOLGIRL, WALKER.SCHOOLBOY]),
        ),
      );
  } else if (wave === 'guide') {
    // a tour guide heading the same way: fall in behind her flag and the crowd parts
    game.peds.push(newPed(along, laneX(), DRAFT_SPEED, WALKER.GUIDE, { guide: true }));
  } else if (wave === 'lost') {
    // a lost tourist, standing still at the side with a map
    const onLeft = Math.random() < 0.5;
    game.peds.push(
      newPed(along, onLeft ? LEFT + 6 : RIGHT - 6, 0, WALKER.TOURIST, { wide: 12, lost: true }),
    );
  } else if (wave === 'tour') {
    // a tour group: the guide and her flag, tourists with suitcases behind, all coming at her
    const guideX = LEFT + 14 + Math.random() * (RIGHT - LEFT - 28);
    const speed = -(10 + Math.random() * 4);
    game.peds.push(newPed(along, guideX, speed, WALKER.GUIDE));
    const count = 2 + Math.floor(Math.random() * 3);
    // the tourists follow two abreast, one either side of her line
    for (let index = 0; index < count; index++)
      game.peds.push(
        newPed(
          along + 9 + (index >> 1) * 9,
          clamp(guideX + (index % 2 !== 0 ? 7 : -7), LEFT, RIGHT),
          speed,
          WALKER.TOURIST,
          {
            wide: 12,
          },
        ),
      );
  } else if (wave === 'late') {
    // a businessman running for his train, straight at her
    game.peds.push(newPed(along + 30, laneX(), -(34 + Math.random() * 8), WALKER.LATE));
  } else if (wave === 'umbrella') {
    // umbrellas take up more pavement
    game.peds.push(
      newPed(along, laneX(), -(12 + Math.random() * 8), WALKER.UMBRELLA, { wide: 15 }),
    );
  } else {
    // a pair of commuters coming at her
    const pairX = LEFT + 10 + Math.random() * (RIGHT - LEFT - 32);
    const speed = -(12 + Math.random() * 8);
    game.peds.push(
      newPed(along, pairX, speed, pick(commuter)),
      newPed(along + 2, pairX + 12, speed, pick(commuter)),
    );
  }
  // now and then, a coin beside them
  const roll = Math.random();
  const type: ItemType | null =
    roll < 0.06 ? 'clock' : roll < 0.13 ? 'onigiri' : roll < 0.45 ? 'coin' : null;
  if (type !== null && roadAt(along + 14) === undefined)
    game.items.push({ along: along + 14, x: laneX(), type });
}

/** The crowd waiting across the road pours over when the light turns green. */
export function spawnCrossingCrowd(crossing: Crossing): void {
  const count = 3 + Math.floor(Math.random() * 3);
  for (let index = 0; index < count; index++)
    game.peds.push(
      newPed(
        crossing.to + 4 + Math.random() * 8,
        laneX(),
        -(15 + Math.random() * 10),
        need(
          [
            WALKER.SALARYMAN,
            WALKER.OFFICE,
            WALKER.ZOMBIE,
            WALKER.SCHOOLGIRL,
            game.level.rain ? WALKER.UMBRELLA : WALKER.SCHOOLBOY,
          ][index % 5],
          'walker kind',
        ),
      ),
    );
}

/** Spawns crowd waves up to just past the top of the screen (never on a road or at the finish). */
export function fillCrowd(): void {
  const cameraAlong = camera();
  while (
    game.spawnAlong < cameraAlong + WORLD_HEIGHT + 40 &&
    game.spawnAlong < game.street.finish - 30
  ) {
    const road = roadAt(game.spawnAlong);
    if (road !== undefined) game.spawnAlong = road.to + 6;
    spawnWave(game.spawnAlong);
    game.spawnAlong += game.level.gap[0] + Math.random() * (game.level.gap[1] - game.level.gap[0]);
  }
}

function updatePed(ped: Pedestrian, deltaSeconds: number): void {
  ped.bumped = Math.max(0, ped.bumped - deltaSeconds);
  // walkers keep to the lights: a red (or flashing) light holds them at the kerb
  const next = ped.along + ped.speed * deltaSeconds;
  const road = roadAt(next) ?? roadAt(ped.along);
  ped.held = false;
  if (road !== undefined && !inRoad(ped.along) && lightOf(road).state !== 'green') {
    ped.held = true;
    return;
  }
  ped.along = next;
  // walkers coming at her step aside while she drafts a guide's flag
  if (
    game.drafting &&
    ped.speed < 0 &&
    ped.along > game.along &&
    ped.along - game.along < 45 &&
    Math.abs(ped.x - game.x) < 15
  )
    ped.x = clamp(ped.x + (ped.x >= game.x ? 1 : -1) * 34 * deltaSeconds, LEFT, RIGHT);
  if (ped.zigzag !== 0)
    ped.x = clamp(
      ped.x + Math.sin(game.time * 1.3 + ped.phase * 3) * ped.zigzag * 12 * deltaSeconds,
      LEFT,
      RIGHT,
    );
}

export function updateCrowd(deltaSeconds: number): void {
  for (const ped of game.peds) updatePed(ped, deltaSeconds);
  const cameraAlong = camera();
  game.peds = game.peds.filter(function (ped) {
    return ped.along > cameraAlong - 30 && ped.along < cameraAlong + WORLD_HEIGHT + 120;
  });
  game.items = game.items.filter(function (item) {
    return item.along > cameraAlong - 10;
  });
}
