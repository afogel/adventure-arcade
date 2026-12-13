/** The twists' rules: a snow monkey, the bath attendant, cold milk, sakura and icy stones. */
import { t } from './i18n';
import { need } from '../engine/dom';
import { clamp } from '../engine/draw';
import {
  TWIST_TUNING,
  POOLS,
  TOWEL_SHELF,
  MONKEY_SPOT,
  MONKEY_ENTRY,
  MONKEY_VIA,
  MAX_TOWELS,
  ATTENDANT_DOOR,
  ATTENDANT_POST,
  BUCKET,
  PLACES,
  MILK_CRATE,
  WORLD_WIDTH,
  WAYPOINT,
} from './data';
import type { PoolId, MonkeyGoal, Point } from './data';
import { reduceMotion } from './page';
import { randomBetween, pick, pathLength, follow } from './helpers';
import { game } from './state';
import type { Monkey, MonkeyMode } from './state';
import { sfx } from './sfx';
import { busy, difficulty, shooable, watchingAttendant } from './status';
import { pop, splash, sparkle } from './effects';

export function resetTwists(): void {
  game.monkey = null;
  game.attendant = null;
  game.milk = null;
  game.sakura = null;
  game.iceAlpha = 0;
  game.rinsed = false;
  game.rinseTime = 0;
  game.rinseQueued = false;
  game.milkQueued = false;
  game.drinkTime = 0;
  game.petals = [];
  game.monkeyAt = TWIST_TUNING.monkeyFirst[game.levelIndex];
  game.attendantAt = TWIST_TUNING.attendantFirst[game.levelIndex];
  game.milkAt = randomBetween(26, 32);
  game.sakuraAt = randomBetween(38, 48);
}
/* the snow monkey: sneaks in from the bamboo, either for his towels or for a hot bath in the pool he wants next.
   mode: 'go' (on his way) -> 'sit' (bathing) -> 'run' (leaving); 'flee' when shooed. holdingTowel: carrying a stolen towel. */
function spawnMonkey(): void {
  const nextPool: PoolId | null =
    game.cycleStep === 0 ? 'hot' : game.cycleStep === 1 ? 'cold' : null;
  const candidates = POOLS.filter(
    (pool) => pool !== game.spot && !busy(pool) && !(game.walk?.destination === pool),
  );
  let goal: MonkeyGoal;
  if (game.towels > 0 && (Math.random() < 0.45 || !candidates.length)) goal = 'towel';
  else if (candidates.length)
    goal =
      nextPool !== null && candidates.includes(nextPool) && Math.random() < 0.7
        ? nextPool
        : pick(candidates);
  else {
    game.monkeyAt = game.playTime + 6;
    return;
  }
  const target: Point =
    goal === 'towel' ? [TOWEL_SHELF[0] + 7, TOWEL_SHELF[1] + 3] : MONKEY_SPOT[goal];
  const path: Point[] = [MONKEY_ENTRY, ...MONKEY_VIA[goal], target];
  game.monkey = {
    path,
    segment: 0,
    x: MONKEY_ENTRY[0],
    y: MONKEY_ENTRY[1],
    dirX: -1,
    goal,
    mode: 'go',
    age: 0,
    holdingTowel: false,
    bathTimeLeft: 0,
    speed:
      pathLength(path) /
      (TWIST_TUNING.monkeyRunTime[game.levelIndex] / Math.min(1.3, 1 + (difficulty() - 1) * 0.25)),
  };
  sfx.monkey();
  pop(146, 62, t('MONKEY!'), '#ffb7c9', 1.4);
}
// Sends him back the way he came.
function monkeyLeave(leaving: Monkey, speed: number, mode: MonkeyMode = 'run'): void {
  const back: Point[] = [[leaving.x, leaving.y]];
  for (let index = leaving.segment; index >= 0; index--)
    back.push(need(leaving.path[index], 'monkey waypoint'));
  leaving.path = back;
  leaving.segment = 0;
  leaving.speed = speed;
  leaving.mode = mode;
}
function updateMonkey(deltaSeconds: number): void {
  if (!game.monkey) {
    if (game.playTime >= game.monkeyAt) {
      if (game.attendant) game.monkeyAt = game.playTime + 5;
      else spawnMonkey();
    }
    return;
  }
  game.monkey.age += deltaSeconds;
  if (game.monkey.mode === 'go') {
    if (follow(game.monkey, game.monkey.speed, deltaSeconds)) {
      if (game.monkey.goal === 'towel') {
        if (game.towels > 0) {
          game.towels--;
          game.monkey.holdingTowel = true;
          pop(TOWEL_SHELF[0] + 8, TOWEL_SHELF[1] + 12, t('TOWEL STOLEN!'), '#ff7a8a', 1.4);
          sfx.drop();
        }
        monkeyLeave(game.monkey, 22);
      } else if (busy(game.monkey.goal))
        monkeyLeave(game.monkey, 26); // the bus tour got there first
      else {
        game.monkey.mode = 'sit';
        game.monkey.bathTimeLeft = 12;
        splash(game.monkey.x, game.monkey.y, 8);
        sfx.splash();
        pop(game.monkey.x, game.monkey.y - 18, t('MONKEY BATH!'), '#ffb7c9', 1.4);
      }
    }
  } else if (game.monkey.mode === 'sit') {
    game.monkey.bathTimeLeft -= deltaSeconds;
    if (game.monkey.bathTimeLeft <= 0) {
      splash(game.monkey.x, game.monkey.y, 6);
      monkeyLeave(game.monkey, 26);
    }
  } else if (follow(game.monkey, game.monkey.speed, deltaSeconds)) {
    game.monkey = null;
    game.monkeyAt = game.playTime + randomBetween(28, 40) / Math.sqrt(difficulty());
  }
}
export function monkeyHit(x: number, y: number): boolean {
  return (
    shooable() &&
    game.monkey !== null &&
    Math.hypot(x - game.monkey.x, y - (game.monkey.y - 4)) < 13
  );
}
export function shoo(): void {
  if (!game.monkey) return;
  if (game.monkey.holdingTowel) {
    game.towels = Math.min(MAX_TOWELS, game.towels + 1);
    game.monkey.holdingTowel = false;
    pop(game.monkey.x, game.monkey.y - 18, t('GOT IT BACK!'), '#bfe8ff', 1.3);
    sfx.towel();
  } else {
    const earned = 50 * game.multiplier;
    game.points += earned;
    pop(game.monkey.x, game.monkey.y - 18, t('SHOO! +{n}', { n: earned }), '#ffd84a', 1.2);
    sfx.shoo();
  }
  if (game.monkey.mode === 'sit') splash(game.monkey.x, game.monkey.y, 8);
  monkeyLeave(game.monkey, 70, 'flee');
}

/* the bath attendant: comes out of the house and watches. While she watches, rinse at the bucket before every dip.
   mode: 'in' (walking to her post) -> 'watch' (for 14 s) -> 'out'. alpha: her fade in/out; bowTime/madTime: seconds of her reaction. */
function updateAttendant(deltaSeconds: number): void {
  if (!game.attendant) {
    if (game.playTime >= game.attendantAt) {
      if (game.monkey && game.monkey.mode !== 'flee' && game.monkey.mode !== 'run')
        game.attendantAt = game.playTime + 4;
      else {
        game.attendant = {
          path: [ATTENDANT_DOOR, ATTENDANT_POST],
          segment: 0,
          x: ATTENDANT_DOOR[0],
          y: ATTENDANT_DOOR[1],
          dirX: -1,
          mode: 'in',
          alpha: 0,
          bowTime: 0,
          madTime: 0,
          watchUntil: 0,
        };
        sfx.bell();
      }
    }
    return;
  }
  game.attendant.bowTime = Math.max(0, game.attendant.bowTime - deltaSeconds);
  game.attendant.madTime = Math.max(0, game.attendant.madTime - deltaSeconds);
  if (game.attendant.mode === 'in') {
    game.attendant.alpha = Math.min(1, game.attendant.alpha + deltaSeconds * 2);
    if (follow(game.attendant, 12, deltaSeconds)) {
      game.attendant.mode = 'watch';
      game.attendant.watchUntil = game.playTime + 14;
    }
  } else if (game.attendant.mode === 'watch') {
    if (game.playTime >= game.attendant.watchUntil) {
      game.attendant.mode = 'out';
      game.attendant.path = [[game.attendant.x, game.attendant.y], ATTENDANT_DOOR];
      game.attendant.segment = 0;
    }
  } else if (follow(game.attendant, 12, deltaSeconds)) {
    game.attendant.alpha -= deltaSeconds * 2.5;
    if (game.attendant.alpha <= 0) {
      game.attendant = null;
      game.attendantAt = game.playTime + randomBetween(40, 55) / Math.sqrt(difficulty());
    }
  }
}
export function bucketHit(x: number, y: number): boolean {
  return Math.abs(x - BUCKET[0]) <= 9 && y >= BUCKET[1] - 14 && y <= BUCKET[1] + 4;
}
export function startRinse(): void {
  game.rinseQueued = false;
  game.rinseTime = 0.9;
  game.rinsed = true;
  game.heat = Math.max(0, game.heat - 6);
  sfx.splash();
  splash(PLACES.deck.x, PLACES.deck.y - 22, 9);
  pop(PLACES.deck.x, PLACES.deck.y - 36, 'RINSED', '#bfe8ff', 1);
}
// He just got into this pool: bows or scolding if she is watching. Either way he needs a fresh rinse.
export function etiquette(pool: PoolId): void {
  const watcher = watchingAttendant();
  if (watcher) {
    if (game.rinsed) {
      const earned = 100 * game.multiplier;
      game.points += earned;
      watcher.bowTime = 1.4;
      pop(PLACES[pool].x, PLACES[pool].y - 24, t('MANNERS +{n}', { n: earned }), '#8fd14f', 1.4);
      sfx.pip();
    } else {
      game.zen = Math.max(4, game.zen - TWIST_TUNING.attendantPenalty[game.levelIndex]);
      watcher.madTime = 1.6;
      pop(PLACES[pool].x, PLACES[pool].y - 24, t('RINSE FIRST!'), '#ff7a8a', 1.4);
      sfx.nope();
    }
  }
  game.rinsed = false;
}

/* a bottle of cold milk on the deck, the classic after-bath treat: cools a fever, calms, un-prunes */
function updateMilk(deltaSeconds: number): void {
  if (!game.milk) {
    if (game.playTime >= game.milkAt) {
      game.milk = {
        timeLeft: TWIST_TUNING.milkLife[game.levelIndex],
        lifetime: TWIST_TUNING.milkLife[game.levelIndex],
      };
      sfx.news();
      pop(MILK_CRATE[0], MILK_CRATE[1] - 18, t('COLD MILK!'), '#fff6e6', 1.4);
    }
    return;
  }
  game.milk.timeLeft -= deltaSeconds;
  if (game.milk.timeLeft <= 0) {
    game.milk = null;
    game.milkQueued = false;
    game.milkAt = game.playTime + randomBetween(36, 48);
  }
}
export function milkHit(x: number, y: number): boolean {
  return (
    game.milk !== null &&
    Math.abs(x - MILK_CRATE[0]) <= 9 &&
    y >= MILK_CRATE[1] - 16 &&
    y <= MILK_CRATE[1] + 4
  );
}
export function drinkMilk(): void {
  const earned = 80 * game.multiplier;
  game.points += earned;
  game.zen = Math.min(100, game.zen + 30);
  game.prune = Math.max(0, game.prune - 30);
  game.heat += (50 - game.heat) * 0.5;
  game.drinkTime = 1.6;
  game.milk = null;
  game.milkQueued = false;
  game.milkAt = game.playTime + randomBetween(36, 48);
  pop(PLACES.deck.x, PLACES.deck.y - 36, t('GULP! +{n}', { n: earned }), '#fff6e6', 1.4);
  sfx.sake();
  sparkle(PLACES.deck.x, PLACES.deck.y - 24, 10);
}

/* sakura: petals fall for a while, and every point he earns in the green counts double */
function updateSakura(deltaSeconds: number): void {
  if (!game.sakura) {
    if (game.playTime >= game.sakuraAt) {
      if (game.curEvent?.type === 'snow') game.sakuraAt = game.playTime + 4;
      else {
        game.sakura = { endAt: game.playTime + 10 };
        sfx.chime();
        pop(80, 34, t('SAKURA! x2'), '#ffb7c9', 1.8, 8);
      }
    }
  } else if (game.playTime >= game.sakura.endAt) {
    game.sakura = null;
    game.sakuraAt = game.playTime + randomBetween(50, 70);
  }
  if (
    game.sakura &&
    game.petals.length < (reduceMotion ? 10 : 36) &&
    Math.random() < deltaSeconds * 14
  )
    game.petals.push({
      x: randomBetween(-20, WORLD_WIDTH - 20),
      y: -3,
      vx: randomBetween(5, 12),
      vy: randomBetween(9, 15),
      phase: Math.random() * 6,
      colour: pick(['#ffb7c9', '#ff9ab8', '#fff0f4']),
    });
}
// Twists that tick while playing; icy stones follow the snow.
export function updateTwists(deltaSeconds: number): void {
  updateMonkey(deltaSeconds);
  updateAttendant(deltaSeconds);
  updateMilk(deltaSeconds);
  updateSakura(deltaSeconds);
  // snow glazes the stone path with ice a couple of seconds in; it melts slowly afterwards
  const glaze =
    game.curEvent !== null &&
    game.curEvent.type === 'snow' &&
    game.playTime - (game.curEvent.endAt - game.curEvent.duration) > 2;
  const wasIcy = game.iceAlpha > 0.5;
  game.iceAlpha = clamp(game.iceAlpha + (glaze ? 0.6 : -0.3) * deltaSeconds, 0, 1);
  if (!wasIcy && game.iceAlpha > 0.5)
    pop(WAYPOINT[0], WAYPOINT[1] - 14, t('ICY PATH!'), '#e8fbff', 1.6);
  game.rinseTime = Math.max(0, game.rinseTime - deltaSeconds);
  game.drinkTime = Math.max(0, game.drinkTime - deltaSeconds);
}
