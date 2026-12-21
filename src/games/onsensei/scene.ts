/** Draws the onsen itself: the backdrop, the tinted water, ice, steam, weather and the noren. */
import { context2d, need } from '../engine/dom';
import {
  SCENE_PX_WIDTH,
  SCENE_PX_HEIGHT,
  PLACES,
  ICE_RADIUS,
  WAYPOINT,
  WORLD_WIDTH,
  SCENE_HEIGHT,
  POOLS,
  NOREN,
  SPOUT_SPOT,
} from './data';
import type { PoolId, Point } from './data';
import {
  loaded,
  ready,
  bgImg,
  bgDuskImg,
  bgNightImg,
  bgSnowImg,
  extrasImg,
  px,
  ctx,
  reduceMotion,
} from './page';
import { inEllipse } from './helpers';
import { game } from './state';
import { fillEllipse, drawLayer } from './paint';

/* ---------- cached images ---------- */
// An offscreen canvas the size of the stored scene (4x), with its context.
function sceneCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const offscreen = document.createElement('canvas');
  offscreen.width = SCENE_PX_WIDTH;
  offscreen.height = SCENE_PX_HEIGHT;
  return [offscreen, context2d(offscreen)];
}

/* water masks, one per pool, at the stored 4x resolution: read from the scene's own pixels when the art is there,
   plain ellipses otherwise. Tinted copies make the cold pool bluer and a surging pool glow; outlines (rims) make the
   "go here next" glow. Both caches are rebuilt with the masks. */
type Masks = Record<PoolId | 'ice', HTMLCanvasElement>;
let masks: Masks | null = null;
let maskSource = -1; // the bg image width the masks were built from: they are rebuilt once the art has loaded
let tintCache = new Map<string, HTMLCanvasElement>();
let rimCache = new Map<string, HTMLCanvasElement>();
// The scene's pixels, or null without the art (or if the canvas refuses to read them).
function scenePixels(): Uint8ClampedArray | null {
  if (!loaded(bgImg)) return null;
  try {
    const [, offscreenContext] = sceneCanvas();
    offscreenContext.drawImage(bgImg, 0, 0, SCENE_PX_WIDTH, SCENE_PX_HEIGHT);
    return offscreenContext.getImageData(0, 0, SCENE_PX_WIDTH, SCENE_PX_HEIGHT).data;
  } catch {
    return null;
  }
}
// A pool's water: the pale teal pixels within its ellipse (plus a margin).
function waterMask(poolId: PoolId, pixels: Uint8ClampedArray | null): HTMLCanvasElement {
  const pool = PLACES[poolId];
  const [maskCanvas, maskContext] = sceneCanvas();
  if (!pixels) {
    maskContext.fillStyle = '#fff';
    maskContext.beginPath();
    maskContext.ellipse(
      pool.waterX * 4,
      pool.waterY * 4,
      pool.waterRadiusX * 4,
      pool.waterRadiusY * 4,
      0,
      0,
      Math.PI * 2,
    );
    maskContext.fill();
    return maskCanvas;
  }
  const maskImage = maskContext.createImageData(SCENE_PX_WIDTH, SCENE_PX_HEIGHT);
  const maskData = maskImage.data;
  const left = Math.max(0, Math.floor((pool.waterX - pool.waterRadiusX - 6) * 4));
  const right = Math.min(SCENE_PX_WIDTH, Math.ceil((pool.waterX + pool.waterRadiusX + 6) * 4));
  const top = Math.max(0, Math.floor((pool.waterY - pool.waterRadiusY - 6) * 4));
  const bottom = Math.min(SCENE_PX_HEIGHT, Math.ceil((pool.waterY + pool.waterRadiusY + 6) * 4));
  for (let pixelY = top; pixelY < bottom; pixelY++)
    for (let pixelX = left; pixelX < right; pixelX++) {
      if (
        !inEllipse(
          pixelX / 4,
          pixelY / 4,
          pool.waterX,
          pool.waterY,
          pool.waterRadiusX + 6,
          pool.waterRadiusY + 6,
        )
      )
        continue;
      const offset = (pixelY * SCENE_PX_WIDTH + pixelX) * 4;
      const red = pixels[offset] ?? 0;
      const green = pixels[offset + 1] ?? 0;
      const blue = pixels[offset + 2] ?? 0;
      if (green > 150 && blue > 140 && blue - red > 8 && green - red > 12) {
        maskData[offset] = 255;
        maskData[offset + 1] = 255;
        maskData[offset + 2] = 255;
        maskData[offset + 3] = 255;
      }
    }
  maskContext.putImageData(maskImage, 0, 0);
  return maskCanvas;
}
// The stones of the path around the waypoint, glazed pale blue, for when snow ices them over.
function iceMask(pixels: Uint8ClampedArray | null): HTMLCanvasElement {
  const [maskCanvas, maskContext] = sceneCanvas();
  const maskImage = maskContext.createImageData(SCENE_PX_WIDTH, SCENE_PX_HEIGHT);
  const maskData = maskImage.data;
  const radius = ICE_RADIUS + 3;
  for (
    let pixelY = Math.floor((WAYPOINT[1] - radius) * 4);
    pixelY < Math.ceil((WAYPOINT[1] + radius) * 4);
    pixelY++
  )
    for (
      let pixelX = Math.floor((WAYPOINT[0] - radius) * 4);
      pixelX < Math.ceil((WAYPOINT[0] + radius) * 4);
      pixelX++
    ) {
      const distance = Math.hypot(pixelX / 4 - WAYPOINT[0], (pixelY / 4 - WAYPOINT[1]) * 1.2);
      if (distance > radius) continue;
      const offset = (pixelY * SCENE_PX_WIDTH + pixelX) * 4;
      const red = pixels ? (pixels[offset] ?? 0) : 0;
      const green = pixels ? (pixels[offset + 1] ?? 0) : 0;
      // stone is grey-brown, not grass; without the art everything near the waypoint counts
      const stone = pixels ? green <= red + 6 && red > 64 : true;
      // a solid glaze inside, a dithered edge
      if (stone && (distance < radius - 2 || (pixelX + pixelY) % 3)) {
        const bright = pixels !== null && red + green > 260;
        maskData[offset] = bright ? 236 : 186;
        maskData[offset + 1] = bright ? 248 : 218;
        maskData[offset + 2] = 255;
        maskData[offset + 3] = 255;
      }
    }
  maskContext.putImageData(maskImage, 0, 0);
  return maskCanvas;
}
function buildMasks(): void {
  tintCache = new Map();
  rimCache = new Map();
  maskSource = bgImg.naturalWidth;
  const pixels = scenePixels();
  masks = {
    hot: waterMask('hot', pixels),
    warm: waterMask('warm', pixels),
    cold: waterMask('cold', pixels),
    ice: iceMask(pixels),
  };
}
// The masks (drawScene() builds them before anything uses them).
function builtMasks(): Masks {
  return need(masks, 'water masks');
}
// A pool's mask filled with this colour.
function tinted(poolId: PoolId, colour: string): HTMLCanvasElement {
  const key = poolId + colour;
  const cached = tintCache.get(key);
  if (cached) return cached;
  const [tintCanvas, tintContext] = sceneCanvas();
  tintContext.drawImage(builtMasks()[poolId], 0, 0);
  tintContext.globalCompositeOperation = 'source-in';
  tintContext.fillStyle = colour;
  tintContext.fillRect(0, 0, SCENE_PX_WIDTH, SCENE_PX_HEIGHT);
  tintCache.set(key, tintCanvas);
  return tintCanvas;
}
// The outline of a pool's water, from its mask, for the "go here next" glow.
export function rimGlow(poolId: PoolId, colour: string): HTMLCanvasElement {
  const key = poolId + colour;
  const cached = rimCache.get(key);
  if (cached) return cached;
  const mask = builtMasks()[poolId];
  const [outlineCanvas, outlineContext] = sceneCanvas();
  // the mask smeared 7 px (stored) all round, minus the mask itself
  for (let direction = 0; direction < 16; direction++)
    outlineContext.drawImage(
      mask,
      Math.round(Math.cos((direction / 8) * Math.PI) * 7),
      Math.round(Math.sin((direction / 8) * Math.PI) * 7),
    );
  outlineContext.globalCompositeOperation = 'destination-out';
  outlineContext.drawImage(mask, 0, 0);
  outlineContext.globalCompositeOperation = 'source-in';
  outlineContext.fillStyle = colour;
  outlineContext.fillRect(0, 0, SCENE_PX_WIDTH, SCENE_PX_HEIGHT);
  rimCache.set(key, outlineCanvas);
  return outlineCanvas;
}
function fallbackBg(): void {
  px('#4f7a3a', 0, 0, WORLD_WIDTH, SCENE_HEIGHT);
  px('#3d6a2e', 0, 0, WORLD_WIDTH, 40);
  px('#2a2836', 0, 0, 96, 18);
  px('#7a5232', 4, 18, 88, 30);
  px('#e8dcc0', 12, 22, 18, 22);
  px('#e8dcc0', 62, 22, 18, 22);
  px('#1e2b4a', 34, 18, 24, 16);
  px('#9a6a3a', 20, 46, 70, 14);
  px('#8a5a2e', 44, 60, 40, 14);
  px('#b07a44', 20, 46, 70, 1);
  ctx.fillStyle = '#a8906a';
  ctx.beginPath();
  ctx.moveTo(68, 74);
  ctx.lineTo(94, 74);
  ctx.lineTo(96, 172);
  ctx.lineTo(60, 172);
  ctx.closePath();
  ctx.fill();
  for (const poolId of POOLS) {
    const pool = PLACES[poolId];
    fillEllipse('#4a4a52', pool.waterX, pool.waterY, pool.waterRadiusX + 4, pool.waterRadiusY + 4);
    fillEllipse('#90c6ae', pool.waterX, pool.waterY, pool.waterRadiusX, pool.waterRadiusY);
  }
}
export function drawScene(): void {
  if (maskSource !== bgImg.naturalWidth) buildMasks();
  if (loaded(bgImg)) {
    drawLayer(bgImg);
    if (game.duskAlpha > 0.01 && ready(bgDuskImg)) {
      ctx.globalAlpha = Math.min(1, game.duskAlpha);
      drawLayer(bgDuskImg);
      ctx.globalAlpha = 1;
    }
    if (game.nightAlpha > 0.01 && ready(bgNightImg)) {
      ctx.globalAlpha = Math.min(1, game.nightAlpha);
      drawLayer(bgNightImg);
      ctx.globalAlpha = 1;
    }
    if (game.snowBgAlpha > 0.01 && ready(bgSnowImg)) {
      ctx.globalAlpha = Math.min(1, game.snowBgAlpha);
      drawLayer(bgSnowImg);
      ctx.globalAlpha = 1;
    }
  } else fallbackBg();
  const snowing = game.curEvent !== null && game.curEvent.type === 'snow';
  drawLayer(tinted('cold', snowing ? 'rgba(70,120,255,.45)' : 'rgba(60,110,255,.3)'));
  drawLayer(tinted('hot', 'rgba(255,150,90,.14)'));
  if (game.curEvent?.type === 'surge') {
    const surging = PLACES[game.curEvent.pool];
    ctx.globalAlpha = reduceMotion ? 0.8 : 0.6 + 0.4 * Math.sin(game.now * 5);
    drawLayer(tinted(game.curEvent.pool, 'rgba(255,90,30,.42)'));
    ctx.globalAlpha = 1;
    // the source bubbling up
    for (let bubbleIndex = 0; bubbleIndex < 6; bubbleIndex++) {
      const rise = (game.now * 0.9 + bubbleIndex * 0.37) % 1;
      const bubbleX = surging.waterX + Math.sin(bubbleIndex * 2.7) * surging.waterRadiusX * 0.5;
      const bubbleY =
        surging.waterY + Math.cos(bubbleIndex * 1.9) * surging.waterRadiusY * 0.4 - rise * 3;
      px(
        'rgba(255,250,230,' + (0.9 * (1 - rise)).toFixed(2) + ')',
        Math.round(bubbleX * 2) / 2,
        Math.round(bubbleY * 2) / 2,
        1,
        1,
      );
      px(
        'rgba(255,250,230,' + (0.6 * (1 - rise)).toFixed(2) + ')',
        Math.round(bubbleX * 2) / 2 + 1,
        Math.round(bubbleY * 2) / 2 + 1,
        0.5,
        0.5,
      );
    }
  }
  // gentle bamboo water spout pouring into the HOT pool
  if (ready(extrasImg)) {
    ctx.drawImage(extrasImg, 6 * 64, 0, 64, 64, SPOUT_SPOT[0], SPOUT_SPOT[1] - 6, 16, 16);
    if (!reduceMotion) {
      const drop = (game.now * 2.2) % 1;
      px(
        'rgba(220,248,255,0.8)',
        Math.round((SPOUT_SPOT[0] + 3 - drop * 1.5) * 2) / 2,
        Math.round((SPOUT_SPOT[1] + 5 + drop * 4) * 2) / 2,
        1,
        1.5,
      );
    }
  }
  // shimmering highlights on the water
  if (!reduceMotion)
    for (const [poolIndex, poolId] of POOLS.entries()) {
      const pool = PLACES[poolId];
      for (let glint = 0; glint < 4; glint++) {
        const shimmer = (game.now * 0.4 + glint * 0.25 + poolIndex * 0.13) % 1;
        const glintX = pool.waterX + Math.sin(glint * 2.1 + poolIndex) * pool.waterRadiusX * 0.6;
        const glintY =
          pool.waterY + Math.cos(glint * 1.7 + poolIndex * 2) * pool.waterRadiusY * 0.55;
        ctx.globalAlpha = Math.sin(shimmer * Math.PI) * 0.5;
        px('#f4ffff', Math.round(glintX + shimmer * 4), Math.round(glintY), 3, 0.5);
      }
    }
  ctx.globalAlpha = 1;
  drawIce();
}
export function drawSteam(): void {
  for (const puff of game.steam) {
    const progress = puff.life / puff.maxLife;
    const alpha = Math.sin(progress * Math.PI) * 0.75;
    ctx.fillStyle = 'rgba(255,255,255,' + alpha.toFixed(2) + ')';
    const x = puff.x + Math.sin(puff.life * 2.2 + puff.phase) * 1.6;
    ctx.fillRect(Math.round(x * 2) / 2, Math.round(puff.y * 2) / 2, puff.width, 1);
  }
}
export function drawWeather(): void {
  if (game.curEvent?.type === 'sun') {
    const strength = Math.min(
      1,
      (game.playTime - (game.curEvent.endAt - game.curEvent.duration)) / 1.5,
      (game.curEvent.endAt - game.playTime) / 1.5,
    );
    ctx.fillStyle = 'rgba(255,170,60,' + (0.16 * strength).toFixed(3) + ')';
    ctx.fillRect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
    ctx.fillStyle = 'rgba(255,240,160,' + (0.25 * strength).toFixed(3) + ')';
    for (let ray = 0; ray < 3; ray++) {
      ctx.beginPath();
      ctx.moveTo(WORLD_WIDTH, 0);
      ctx.lineTo(WORLD_WIDTH - 60 - ray * 30, SCENE_HEIGHT);
      ctx.lineTo(WORLD_WIDTH - 48 - ray * 30, SCENE_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (game.curEvent?.type === 'snow') {
    ctx.fillStyle = 'rgba(200,220,255,.12)';
    ctx.fillRect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
  }
  for (const flake of game.snow)
    px('#ffffff', Math.round(flake.x * 2) / 2, Math.round(flake.y * 2) / 2, 1, 1);
}

// Twinkling glints on the ice, relative to the waypoint.
const ICE_GLINTS: readonly Point[] = [
  [-7, -3],
  [-2, 4],
  [4, -5],
  [7, 2],
  [0, -1],
  [-5, 6],
  [3, 7],
];
function drawIce(): void {
  if (game.iceAlpha <= 0) return;
  ctx.globalAlpha = Math.min(1, game.iceAlpha) * 0.8;
  drawLayer(builtMasks().ice);
  for (const [index, [glintX, glintY]] of ICE_GLINTS.entries()) {
    const twinkle = reduceMotion ? 1 : 0.5 + 0.5 * Math.sin(game.now * 3 + index * 1.7);
    ctx.globalAlpha = Math.min(1, game.iceAlpha) * twinkle;
    px('#ffffff', WAYPOINT[0] + glintX, WAYPOINT[1] + glintY, 2, 0.5);
    px('#ffffff', WAYPOINT[0] + glintX + 0.5, WAYPOINT[1] + glintY - 0.5, 0.5, 1.5);
  }
  ctx.globalAlpha = 1;
}
// The noren sways a little when tapped (its lower part swings more), from the scene's own pixels.
export function drawNoren(): void {
  if (game.norenSway <= 0 || reduceMotion || !loaded(bgImg)) return;
  const swing = Math.sin((0.6 - game.norenSway) * 20) * (game.norenSway / 0.6) * 1.5;
  const bands = 6;
  const bandHeight = (NOREN.height * 4) / bands; // stored pixels
  for (let band = 1; band < bands; band++) {
    const sourceY = NOREN.y * 4 + band * bandHeight;
    const offset = Math.round(swing * (band / bands) * 4) / 4;
    ctx.drawImage(
      bgImg,
      NOREN.x * 4,
      sourceY,
      NOREN.width * 4,
      bandHeight,
      NOREN.x + offset,
      sourceY / 4,
      NOREN.width,
      bandHeight / 4,
    );
  }
}
