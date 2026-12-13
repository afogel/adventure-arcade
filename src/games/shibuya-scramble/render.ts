// Shibuya Scramble: one frame. Reads `game` and paints it. Nothing here changes the rules; the
// only state the drawing touches is the photo capture it was asked for.
import { drawBridge, drawCrossing, drawPavement, drawSkyline, drawStreetFront } from './backdrop';
import { H, SHOTS, SPOT_STEP, W } from './config';
import {
  drawBurn,
  drawCrow,
  drawCrowd,
  drawHer,
  drawHim,
  drawOmamori,
  drawParticles,
  drawPeace,
  drawSpotMarker,
} from './people';
import { capturePhoto, drawPolaroid, drawViewfinder } from './photos';
import { liveClean, requestMet } from './scoring';
import { FONT, blinkOn, ctx, paint, shadowText } from './screen';
import { charmImg } from './sprites';
import { game } from './state';
import type { Photo } from './state';

function drawPopups(): void {
  for (const popup of game.popups)
    shadowText(popup.text, Math.round(popup.x), Math.round(popup.y), popup.color);
}

/* ---------- the HUD ---------- */

/** A photo's colour on the film counter (`photo` is undefined for a shot not yet taken). */
function counterColour(photo: Photo | undefined, index: number): string {
  if (!photo) return index === game.round && blinkOn(3) ? '#8a8aa0' : '#3a3550';
  if (photo.grade === 'RED') return '#e23b4e';
  if (photo.base >= 300) return '#ffd84a';
  if (photo.base >= 100) return '#8fd14f';
  return photo.base !== 0 ? '#4aa3ff' : '#55556a';
}

/** This round's request under the timer: green while the shot would get it right now. */
function drawRequest(): void {
  const request = game.request;
  if (!request || (game.phase !== 'cross' && game.phase !== 'aim')) return;
  const live = game.phase === 'aim' && requestMet(request, game.finderX, liveClean(game.finderX));
  // a combo is pink until both halves line up
  const idle = 'parts' in request ? '#ff9ab8' : '#ffd84a';
  shadowText(request.label, W / 2, 31, live ? (blinkOn(6) ? '#3aff7a' : '#8fd14f') : idle);
}

/** The walk-signal timer bar, the film counter and the charms she carries. */
function drawTimerAndFilm(): void {
  const red = game.phase === 'red' || game.phase === 'result',
    low = game.timeLeft < 3;
  paint('#000', 53, 4, 64, 9);
  paint('#fff6e6', 54, 5, 62, 7);
  paint('#1b1530', 55, 6, 60, 5);
  paint(
    red ? '#e23b4e' : low && blinkOn(6) ? '#ff4a5e' : low ? '#ff7a45' : '#3aff7a',
    55,
    6,
    red && game.phase === 'red' ? 60 : Math.round((60 * game.timeLeft) / game.lightTime),
    5,
  );
  // an extra frame squeezes the counter up so it stays clear of the timer bar
  const pitch = game.shots > SHOTS ? 8 : 9;
  for (let index = 0; index < game.shots; index++) {
    paint('#000', 3 + index * pitch, 14, pitch - 1, 7);
    paint(counterColour(game.photos[index], index), 4 + index * pitch, 15, pitch - 3, 5);
  }
  // (banked at the end of the roll, so they leave the HUD then)
  if (game.screen === 'play')
    for (let index = 0; index < game.charm; index++)
      ctx.drawImage(charmImg, 0, 0, 40, 48, 4 + game.shots * pitch + index * 7, 14, 6, 7);
}

/* ---------- one frame ---------- */

export function draw(): void {
  const playing = game.screen === 'play';
  ctx.save();
  if (game.shake > 0)
    ctx.translate(
      Math.round((Math.random() - 0.5) * 4) / 2,
      Math.round((Math.random() - 0.5) * 4) / 2,
    );
  drawSkyline();
  drawBridge();
  drawStreetFront();
  drawCrossing();
  drawPavement();
  if (game.phase === 'cross' && game.stepIndex < SPOT_STEP && game.screen !== 'over')
    drawSpotMarker();
  drawCrowd();
  drawOmamori();
  drawPeace();
  drawHer(); // the star is never hidden behind the crowd
  drawBurn();
  drawParticles();
  drawCrow();
  if (game.captureShot && game.shot) capturePhoto(game.shot);
  drawHim();
  ctx.font = FONT;
  ctx.textAlign = 'center';
  if (playing && game.phase === 'aim') drawViewfinder();
  drawPopups();
  if (playing && game.phase === 'result' && game.shot?.image)
    drawPolaroid(game.shot, game.shot.image);
  if (game.flash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, game.flash * 4).toFixed(2) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (game.screen !== 'title') drawTimerAndFilm();
  if (playing) drawRequest();
  ctx.restore();
}
