/** The twists' rules: snow monkeys (bandit & zen), bath attendant, milk, sakura, yuzu, egg basket, partner, capybara, and ice melting. */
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
  EGG_SPOT,
  EGG_COOK_TIME,
  EGG_READY_WINDOW,
  WORLD_WIDTH,
  WAYPOINT,
  ICE_RADIUS,
} from './data';
import type { PoolId, MonkeyGoal, Point } from './data';
import { reduceMotion } from './page';
import { randomBetween, pick, pathLength, follow } from './helpers';
import { game } from './state';
import type { Monkey, MonkeyMode } from './state';
import { sfx } from './sfx';
import { busy, chapter, difficulty, shooable, watchingAttendant } from './status';
import { pop, splash, sparkle } from './effects';

/** Shows a brief coaching popup once per run per key. */
export function showTip(key: string, x: number, y: number, text: string, colour: string): void {
  if (game.seenTips.has(key)) return;
  game.seenTips.add(key);
  pop(x, y, text, colour, 2.1, 5);
}

export function resetTwists(): void {
  game.monkey = null;
  game.attendant = null;
  game.milk = null;
  game.sakura = null;
  game.sakuraGuaranteeDone = false;
  game.yuzu = null;
  game.egg = null;
  game.partner = null;
  game.capybara = null;
  game.iceAlpha = 0;
  game.rinsed = false;
  game.rinseTime = 0;
  game.rinseQueued = false;
  game.milkQueued = false;
  game.deckDetourTime = 0;
  game.drinkTime = 0;
  game.petals = [];
  game.monkeyAt = 0; // armed once chapter >= 3
  game.attendantAt = 0; // armed once chapter >= 4
  game.milkAt = 0; // armed once chapter >= 2
  game.yuzuAt = 0; // armed once chapter >= 2
  game.eggAt = 0; // armed once chapter >= 3
  game.partnerAt = 0; // armed once chapter >= 4
  game.capybaraAt = 0; // armed once chapter >= 5
  game.sakuraAt = randomBetween(38, 48);
}

/* ---------- snow monkey: bandit (steals towel / blocks pool) or friendly Zen Macaque ---------- */
function spawnMonkey(): void {
  const nextPool: PoolId | null =
    game.cycleStep === 0 ? 'hot' : game.cycleStep === 1 ? 'cold' : null;
  const candidates = POOLS.filter(
    (pool) => pool !== game.spot && !busy(pool) && !(game.walk?.destination === pool),
  );
  let goal: MonkeyGoal;
  if (game.towels > 0 && (Math.random() < 0.35 || !candidates.length)) goal = 'towel';
  else if (candidates.length)
    goal =
      nextPool !== null && candidates.includes(nextPool) && Math.random() < 0.6
        ? nextPool
        : pick(candidates);
  else {
    game.monkeyAt = game.playTime + 6;
    return;
  }
  const friendly = goal !== 'towel' && Math.random() < 0.35;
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
    friendly,
    petCooldown: 0,
  };
  sfx.monkey();
  pop(142, 62, friendly ? t('ZEN MONKEY!') : t('MONKEY!'), '#ffb7c9', 1.5);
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
    if (chapter() < 3) return;
    if (game.monkeyAt <= 0) {
      game.monkeyAt = game.playTime + TWIST_TUNING.monkeyFirst[game.levelIndex];
      return;
    }
    if (game.playTime >= game.monkeyAt) {
      if (game.attendant) game.monkeyAt = game.playTime + 5;
      else spawnMonkey();
    }
    return;
  }
  game.monkey.age += deltaSeconds;
  game.monkey.petCooldown = Math.max(0, game.monkey.petCooldown - deltaSeconds);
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
      } else if (busy(game.monkey.goal)) monkeyLeave(game.monkey, 26);
      else {
        game.monkey.mode = 'sit';
        game.monkey.bathTimeLeft = game.monkey.friendly ? 15 : 12;
        splash(game.monkey.x, game.monkey.y, 8);
        sfx.splash();
        if (game.monkey.friendly) {
          pop(game.monkey.x, game.monkey.y - 18, t('ZEN MONKEY!'), '#ffb7c9', 1.4);
          showTip('zenMonkey', 80, 32, t('ZEN MONKEY! SOAK TOGETHER'), '#ffb7c9');
        } else {
          pop(game.monkey.x, game.monkey.y - 18, t('MONKEY BATH!'), '#ffb7c9', 1.4);
        }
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
    game.monkeyAt = game.playTime + randomBetween(24, 34) / Math.sqrt(difficulty());
  }
}

export function monkeyHit(x: number, y: number): boolean {
  if (!game.monkey) return false;
  const near = Math.hypot(x - game.monkey.x, y - (game.monkey.y - 4)) < 13;
  if (!near) return false;
  if (shooable()) return true;
  return game.monkey.friendly && game.monkey.mode === 'sit' && game.monkey.petCooldown <= 0;
}

export function shoo(): void {
  if (!game.monkey) return;
  if (game.monkey.friendly && game.monkey.mode === 'sit') {
    game.monkey.petCooldown = 2.5;
    const earned = 30 * game.multiplier;
    game.points += earned;
    game.zen = Math.min(100, game.zen + 5);
    pop(game.monkey.x, game.monkey.y - 18, `♥ +${String(earned)}`, '#ffb7c9', 1.2);
    sparkle(game.monkey.x, game.monkey.y - 8, 6);
    sfx.couple();
    return;
  }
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

/* ---------- the bath attendant: comes out on chapter 4+ ---------- */
function updateAttendant(deltaSeconds: number): void {
  if (!game.attendant) {
    if (chapter() < 4) return;
    if (game.attendantAt <= 0) {
      game.attendantAt = game.playTime + TWIST_TUNING.attendantFirst[game.levelIndex];
      return;
    }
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
      game.attendantAt = game.playTime + randomBetween(36, 50) / Math.sqrt(difficulty());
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
  pop(PLACES.deck.x, PLACES.deck.y - 36, t('RINSED'), '#bfe8ff', 1);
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
      game.cycleClean = false;
      watcher.madTime = 1.6;
      pop(PLACES[pool].x, PLACES[pool].y - 24, t('RINSE FIRST!'), '#ff7a8a', 1.4);
      sfx.nope();
    }
  }
  game.rinsed = false;
}

/* ---------- cold milk on the deck (chapter 2+) ---------- */
function updateMilk(deltaSeconds: number): void {
  if (!game.milk) {
    if (chapter() < 2) return;
    if (game.milkAt <= 0) {
      game.milkAt = game.playTime + randomBetween(6, 10);
      return;
    }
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
    game.milkAt = game.playTime + randomBetween(32, 44);
  }
}

export function milkHit(x: number, y: number): boolean {
  return (
    game.milk !== null &&
    Math.abs(x - MILK_CRATE[0]) <= 10 &&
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
  game.milkAt = game.playTime + randomBetween(32, 44);
  pop(PLACES.deck.x, PLACES.deck.y - 36, t('GULP! +{n}', { n: earned }), '#fff6e6', 1.4);
  sfx.sake();
  sparkle(PLACES.deck.x, PLACES.deck.y - 24, 10);
}

/* ---------- Yuzu-yu citrus in the WARM pool (chapter 2+) ---------- */
function updateYuzu(deltaSeconds: number): void {
  if (!game.yuzu) {
    if (chapter() < 2) return;
    if (game.yuzuAt <= 0) {
      game.yuzuAt = game.playTime + randomBetween(4, 9);
      return;
    }
    if (game.playTime >= game.yuzuAt) {
      game.yuzu = { timeLeft: 14, lifetime: 14 };
      sfx.chime();
      pop(PLACES.warm.waterX, PLACES.warm.waterY - 22, t('YUZU BATH!'), '#ffd84a', 1.5);
      showTip('yuzu', 80, 32, t('YUZU! HEALS ZEN'), '#ffd84a');
      splash(PLACES.warm.waterX, PLACES.warm.waterY, 6);
    }
    return;
  }
  game.yuzu.timeLeft -= deltaSeconds;
  if (game.yuzu.timeLeft <= 0) {
    game.yuzu = null;
    game.yuzuAt = game.playTime + randomBetween(28, 38);
  }
}

/* ---------- Onsen Tamago egg basket at the HOT pool rim (chapter 3+) ---------- */
function updateEgg(deltaSeconds: number): void {
  if (!game.egg) {
    if (chapter() < 3) return;
    if (game.eggAt <= 0) {
      game.eggAt = game.playTime + 2;
      return;
    }
    if (game.playTime >= game.eggAt) {
      game.egg = { state: 'idle', timer: 0 };
      showTip('egg', 80, 32, t('TAP EGG TO COOK'), '#ffd84a');
    }
    return;
  }
  if (game.egg.state === 'cooking') {
    game.egg.timer += deltaSeconds;
    if (game.egg.timer >= EGG_COOK_TIME) {
      game.egg.state = 'ready';
      game.egg.timer = 0;
      sfx.eggReady();
      pop(EGG_SPOT[0], EGG_SPOT[1] - 18, t('EGG READY!'), '#ffd84a', 1.6);
      sparkle(EGG_SPOT[0], EGG_SPOT[1] - 6, 10);
    }
  } else if (game.egg.state === 'ready') {
    game.egg.timer += deltaSeconds;
    if (game.egg.timer >= EGG_READY_WINDOW) {
      game.egg.state = 'overcooked';
      game.egg.timer = 0;
      pop(EGG_SPOT[0], EGG_SPOT[1] - 18, t('OVERCOOKED!'), '#b0a8d0', 1.3);
    }
  }
}

export function eggHit(x: number, y: number): boolean {
  if (!game.egg) return false;
  return Math.hypot(x - EGG_SPOT[0], y - (EGG_SPOT[1] - 4)) < 11;
}

export function tapEgg(): void {
  if (!game.egg) return;
  if (game.egg.state === 'idle') {
    game.egg.state = 'cooking';
    game.egg.timer = 0;
    splash(EGG_SPOT[0] - 4, EGG_SPOT[1] - 2, 5);
    sfx.splash();
    pop(EGG_SPOT[0], EGG_SPOT[1] - 18, t('COOKING...'), '#fff6e6', 1.2);
  } else if (game.egg.state === 'cooking') {
    const left = Math.ceil(EGG_COOK_TIME - game.egg.timer);
    pop(EGG_SPOT[0], EGG_SPOT[1] - 18, `${String(left)}s`, '#fff6e6', 0.9);
  } else if (game.egg.state === 'ready') {
    const earned = 250 * game.multiplier;
    game.points += earned;
    game.zen = Math.min(100, game.zen + 20);
    game.prune = Math.max(0, game.prune - 15);
    pop(EGG_SPOT[0], EGG_SPOT[1] - 20, t('ONSEN EGG! +{n}', { n: earned }), '#ffd84a', 1.6);
    sparkle(EGG_SPOT[0], EGG_SPOT[1] - 6, 14);
    sfx.eggCollect();
    game.egg = null;
    game.eggAt = game.playTime + randomBetween(25, 35);
  } else {
    pop(EGG_SPOT[0], EGG_SPOT[1] - 18, t('OVERCOOKED!'), '#b0a8d0', 1.1);
    sfx.nope();
    game.egg = null;
    game.eggAt = game.playTime + randomBetween(25, 35);
  }
}

/* ---------- Partner cameo (chapter 4+): opposite bather joins a pool for COUPLE ZEN ---------- */
function updatePartner(deltaSeconds: number): void {
  if (!game.partner) {
    if (chapter() < 4) return;
    if (game.partnerAt <= 0) {
      game.partnerAt = game.playTime + randomBetween(10, 16);
      return;
    }
    if (game.playTime >= game.partnerAt) {
      const open = POOLS.filter((pool) => !busy(pool) && game.capybara?.pool !== pool);
      if (open.length === 0) {
        game.partnerAt = game.playTime + 6;
        return;
      }
      const chosen = pick(open);
      game.partner = { pool: chosen, timeLeft: 14, phase: Math.random() * 6, heartTime: 0 };
      const spot = PLACES[chosen];
      splash(spot.x + 12, spot.y + 4, 6);
      sfx.couple();
      showTip('couple', 80, 32, t('COUPLE ZEN! JOIN THEM'), '#ff9ab8');
    }
    return;
  }
  game.partner.timeLeft -= deltaSeconds;
  game.partner.heartTime = Math.max(0, game.partner.heartTime - deltaSeconds);
  if (busy(game.partner.pool) || game.partner.timeLeft <= 0) {
    const spot = PLACES[game.partner.pool];
    splash(spot.x + 12, spot.y + 4, 4);
    game.partner = null;
    game.partnerAt = game.playTime + randomBetween(30, 42);
  }
}

/* ---------- VIP Capybara (chapter 5+ / endless): soaks with a yuzu on its head ---------- */
function updateCapybara(deltaSeconds: number): void {
  if (!game.capybara) {
    if (chapter() < 5 && !game.endless) return;
    if (game.capybaraAt <= 0) {
      game.capybaraAt = game.playTime + randomBetween(4, 9);
      return;
    }
    if (game.playTime >= game.capybaraAt) {
      const options: ('warm' | 'hot')[] = (['warm', 'hot'] as const).filter(
        (pool) => !busy(pool) && game.partner?.pool !== pool,
      );
      if (options.length === 0) {
        game.capybaraAt = game.playTime + 6;
        return;
      }
      const pool = pick(options);
      game.capybara = { pool, timeLeft: 16, sparkleTime: 0 };
      const spot = PLACES[pool];
      splash(spot.x - 12, spot.y + 6, 6);
      sfx.chime();
      pop(spot.x, spot.y - 22, t('CAPYBARA!'), '#ffd84a', 1.6);
    }
    return;
  }
  game.capybara.timeLeft -= deltaSeconds;
  game.capybara.sparkleTime -= deltaSeconds;
  if (busy(game.capybara.pool) || game.capybara.timeLeft <= 0) {
    game.capybara = null;
    game.capybaraAt = game.playTime + randomBetween(32, 46);
  }
}

/* ---------- melt ice counterplay ---------- */
export function iceHit(x: number, y: number): boolean {
  return (
    game.iceAlpha > 0.5 && Math.hypot(x - WAYPOINT[0], (y - WAYPOINT[1]) * 1.2) < ICE_RADIUS + 4
  );
}

export function meltIce(): void {
  game.iceAlpha = Math.max(0, game.iceAlpha - 0.65);
  const earned = 40 * game.multiplier;
  game.points += earned;
  splash(WAYPOINT[0], WAYPOINT[1], 8);
  sfx.melt();
  pop(WAYPOINT[0], WAYPOINT[1] - 14, t('MELTED!'), '#bfe8ff', 1.2);
}

/* ---------- sakura: petals fall for a while, and every point earned in the green counts double ---------- */
function updateSakura(deltaSeconds: number): void {
  if (!game.sakura) {
    // Guaranteed Sakura breeze during the Lantern 5 finale!
    const shouldGuarantee =
      !game.sakuraGuaranteeDone && game.totonouCount >= 4 && game.curEvent?.type !== 'snow';
    if (shouldGuarantee || game.playTime >= game.sakuraAt) {
      if (game.curEvent?.type === 'snow') game.sakuraAt = game.playTime + 4;
      else {
        game.sakuraGuaranteeDone = true;
        game.sakura = { endAt: game.playTime + 11 };
        sfx.chime();
        pop(80, 34, t('SAKURA! x2'), '#ffb7c9', 1.8, 8);
      }
    }
  } else if (game.playTime >= game.sakura.endAt) {
    game.sakura = null;
    game.sakuraAt = game.playTime + randomBetween(46, 62);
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
  updateYuzu(deltaSeconds);
  updateEgg(deltaSeconds);
  updatePartner(deltaSeconds);
  updateCapybara(deltaSeconds);
  updateSakura(deltaSeconds);
  // snow glazes the stone path with ice a couple of seconds in; it melts slowly afterwards
  const glaze =
    game.curEvent !== null &&
    game.curEvent.type === 'snow' &&
    game.playTime - (game.curEvent.endAt - game.curEvent.duration) > 2;
  const wasIcy = game.iceAlpha > 0.5;
  game.iceAlpha = clamp(game.iceAlpha + (glaze ? 0.6 : -0.25) * deltaSeconds, 0, 1);
  if (!wasIcy && game.iceAlpha > 0.5) {
    pop(WAYPOINT[0], WAYPOINT[1] - 14, t('ICY PATH!'), '#e8fbff', 1.5);
    showTip('ice', 80, 32, t('TAP ICE TO MELT'), '#bfe8ff');
  }
  game.rinseTime = Math.max(0, game.rinseTime - deltaSeconds);
  game.drinkTime = Math.max(0, game.drinkTime - deltaSeconds);
  game.deckDetourTime = Math.max(0, game.deckDetourTime - deltaSeconds);
}
