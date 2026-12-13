/** Effects the rules set off (floating text, splashes, sparkles) and the ambient ones: steam, snow, petals. */
import { orDefault, clamp } from '../engine/draw';
import { WORLD_WIDTH, SCENE_HEIGHT, POOLS, PLACES } from './data';
import { reduceMotion } from './page';
import { randomBetween, pick } from './helpers';
import { game } from './state';
import { himPosition, chill, hotness, zoneOK, crowded, hint } from './status';

/* ---------- effects spawned by the rules ---------- */
// Floating text, kept inside the screen.
export function pop(
  x: number,
  y: number,
  text: string,
  colour: string,
  life: number,
  size?: number,
): void {
  const fontSize = orDefault(size, 6);
  game.popups.push({
    x: clamp(x, 2 + (text.length * fontSize) / 2, WORLD_WIDTH - 2 - (text.length * fontSize) / 2),
    y,
    text,
    colour,
    life,
    maxLife: life,
    size: fontSize,
  });
}
export function splash(x: number, y: number, count: number): void {
  for (let index = 0; index < (reduceMotion ? 3 : count); index++)
    game.particles.push({
      x: x + randomBetween(-5, 5),
      y,
      vx: randomBetween(-20, 20),
      vy: -randomBetween(15, 40),
      life: randomBetween(0.3, 0.55),
      colour: index % 2 ? '#e8fbff' : '#9fd8ff',
    });
}
export function sparkle(x: number, y: number, count: number): void {
  for (let index = 0; index < (reduceMotion ? 4 : count); index++)
    game.particles.push({
      x,
      y,
      vx: randomBetween(-45, 45),
      vy: -randomBetween(20, 70),
      life: randomBetween(0.5, 0.9),
      colour: pick(['#ffd84a', '#fff6e6', '#ff9ab8', '#8fd14f']),
    });
}
// A ring of sparks bursting out from (x, y); `speed` scales how far they fly.
export function poofCloud(x: number, y: number, count: number, speed: number): void {
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * Math.PI * 2;
    const velocity = randomBetween(30, 60) * speed;
    game.particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity * 0.7 - 10,
      life: randomBetween(0.35, 0.6) * speed,
      colour: pick(['#ffffff', '#fff6e6', '#ff9ab8', '#ffd84a']),
    });
  }
}
function updatePetals(deltaSeconds: number): void {
  for (const petal of game.petals) {
    petal.x += (petal.vx + Math.sin(game.now * 2 + petal.phase) * 6) * deltaSeconds;
    petal.y += petal.vy * deltaSeconds;
  }
  game.petals = game.petals.filter((petal) => petal.y < SCENE_HEIGHT && petal.x < WORLD_WIDTH + 4);
}

/* ---------- ambient effects: steam, snow, particles, popups (they never touch the rules) ---------- */
function spawnSteam(deltaSeconds: number): void {
  const snowing = game.curEvent !== null && game.curEvent.type === 'snow';
  for (const poolId of POOLS) {
    const pool = PLACES[poolId];
    let rate = poolId === 'hot' ? 7 : poolId === 'warm' ? 2.2 : 0;
    if (snowing) rate = rate * 2 + (poolId === 'cold' ? 1.2 : 0);
    if (game.curEvent?.type === 'surge' && game.curEvent.pool === poolId) rate += 9;
    if (game.curEvent?.type === 'sun') rate *= 0.7;
    if (reduceMotion) rate *= 0.4;
    if (Math.random() < rate * deltaSeconds) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * 0.75;
      game.steam.push({
        x: pool.waterX + Math.cos(angle) * radius * pool.waterRadiusX,
        y: pool.waterY + Math.sin(angle) * radius * pool.waterRadiusY,
        life: 0,
        maxLife: randomBetween(1.6, 2.8),
        phase: Math.random() * 6,
        width: Math.random() < 0.4 ? 2 : 1,
      });
    }
  }
}
export function updateAmbient(deltaSeconds: number): void {
  spawnSteam(deltaSeconds);
  for (const puff of game.steam) {
    puff.life += deltaSeconds;
    puff.y -= (reduceMotion ? 3 : 6) * deltaSeconds;
  }
  game.steam = game.steam.filter((puff) => puff.life < puff.maxLife);
  const snowing = game.curEvent !== null && game.curEvent.type === 'snow';
  if (snowing || game.snow.length) {
    if (snowing && game.snow.length < (reduceMotion ? 18 : 55) && Math.random() < deltaSeconds * 30)
      game.snow.push({
        x: randomBetween(0, WORLD_WIDTH),
        y: -2,
        speed: randomBetween(8, 16),
        phase: Math.random() * 6,
      });
    for (const flake of game.snow) {
      flake.y += flake.speed * deltaSeconds;
      flake.x += Math.sin(game.now * 1.5 + flake.phase) * 4 * deltaSeconds;
    }
    game.snow = game.snow.filter((flake) => flake.y < SCENE_HEIGHT);
  }
}
// Moves and spawns the little effects on him; they never touch the rules.
export function updateBodyEffects(deltaSeconds: number): void {
  for (const effect of game.bodyEffects) {
    effect.life -= deltaSeconds;
    effect.x += effect.vx * deltaSeconds;
    effect.y += effect.vy * deltaSeconds;
    effect.vy += orDefault(effect.gravity, 0) * deltaSeconds;
  }
  game.bodyEffects = game.bodyEffects.filter((effect) => effect.life > 0);
  if (game.state !== 'play' || deltaSeconds <= 0) return;
  const { x, y, onFoot } = himPosition();
  const headY = onFoot ? y - 20 : y - 8;
  const facingLeft = game.walk !== null && game.walk.dirX < 0;
  const mouthX = onFoot ? x + (facingLeft ? -2 : 2) : x + 2;
  const chillLevel = chill();
  const hotLevel = hotness();
  const motion = reduceMotion ? 0.4 : 1;
  if (chillLevel && Math.random() < deltaSeconds * (chillLevel > 1 ? 2.6 : 1.6) * motion)
    game.bodyEffects.push({
      kind: 'breath',
      x: mouthX,
      y: onFoot ? y - 19 : y - 6,
      vx: randomBetween(2, 6) * (game.walk && game.walk.dirX < 0 ? -1 : 1),
      vy: -randomBetween(2, 5),
      life: 1.1,
      maxLife: 1.1,
    });
  const dumpling = game.dumpleTime >= 0; // it steams by itself, and doesn't sweat
  if (hotLevel && !dumpling && Math.random() < deltaSeconds * (hotLevel > 1 ? 5 : 2.5) * motion) {
    const side = Math.random() < 0.5 ? -1 : 1;
    game.bodyEffects.push({
      kind: 'sweat',
      x: x + side * randomBetween(4, 6),
      y: headY - randomBetween(2, 4),
      vx: side * randomBetween(1, 3),
      vy: -4,
      gravity: 40,
      life: 0.7,
      maxLife: 0.7,
    });
  }
  if (hotLevel && !dumpling && Math.random() < deltaSeconds * (hotLevel > 1 ? 6 : 3) * motion)
    game.bodyEffects.push({
      kind: 'steam',
      x: x + randomBetween(-5, 5),
      y: onFoot ? y - 26 : y - 14,
      vx: 0,
      vy: -randomBetween(5, 9),
      life: 1,
      maxLife: 1,
      phase: Math.random() * 6,
    });
  if (
    zoneOK() &&
    !crowded() &&
    Math.random() < deltaSeconds * (game.zen >= 70 ? 1.4 : 0.6) * motion
  )
    game.bodyEffects.push({
      kind: 'sparkle',
      x: x + randomBetween(-11, 11),
      y: onFoot ? y - randomBetween(12, 28) : y - randomBetween(4, 16),
      vx: 0,
      vy: -2,
      life: 0.8,
      maxLife: 0.8,
    });
}
// Pink sparkles off him while sakura doubles his points (15 a second on average).
export function sakuraSparkle(deltaSeconds: number): void {
  if (
    game.state === 'play' &&
    game.sakura &&
    !game.walk &&
    game.spot !== 'deck' &&
    hint() === null &&
    !reduceMotion &&
    Math.random() < deltaSeconds * 15
  )
    game.particles.push({
      x: PLACES[game.spot].x + randomBetween(-8, 8),
      y: PLACES[game.spot].y - randomBetween(4, 14),
      vx: randomBetween(-8, 8),
      vy: -randomBetween(5, 15),
      life: 0.4,
      colour: '#ff9ab8',
    });
}
export function updateFeedback(deltaSeconds: number): void {
  if (game.banner) {
    game.banner.age += deltaSeconds;
    if (game.banner.age > 2.4) game.banner = null;
  }
  for (const particle of game.particles) {
    particle.vy += 120 * deltaSeconds;
    particle.x += particle.vx * deltaSeconds;
    particle.y += particle.vy * deltaSeconds;
    particle.life -= deltaSeconds;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);
  updatePetals(deltaSeconds);
  for (const popup of game.popups) {
    popup.y -= 12 * deltaSeconds;
    popup.life -= deltaSeconds;
  }
  game.popups = game.popups.filter((popup) => popup.life > 0);
}
