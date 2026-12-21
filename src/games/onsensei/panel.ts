/** Draws the status panel under the scene, and knows where its buttons are. */
import { t } from './i18n';
import {
  FREEZING,
  SCALDING,
  PRUNY_AT,
  SCENE_HEIGHT,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  MAX_TOWELS,
} from './data';
import type { PlaceId } from './data';
import { reduceMotion, ctx, px, txt, loaded, ready, portraitImg, portraitHerImg } from './page';
import { game } from './state';
import { glow, busy, monkeyIn, cycleStepAt, nextAction, bandFloor } from './status';
import type { NextAction } from './status';
import { flatText } from './paint';

/* The status panel under the scene. Top: his/her close-up, ZEN, the totonou pips, towels, multiplier,
   and a clean Heat Status chip (the big Action Strip in the scene shows the next action).
   Bottom: four big buttons, one per place, that walk him/her there. */
interface PlaceButton {
  place: PlaceId;
  name: string;
  /** the second, smaller line */
  sub: string;
  colour: string;
  x: number;
}
const BUTTON_Y = 211;
const BUTTON_WIDTH = 36;
const BUTTON_HEIGHT = 25;
const PLACE_BUTTONS: readonly PlaceButton[] = [
  { place: 'hot', name: t('HOT'), sub: '44°', colour: '#ff8a3a', x: 2 },
  { place: 'warm', name: t('WARM'), sub: '40°', colour: '#ffd84a', x: 42 },
  { place: 'cold', name: t('COLD'), sub: '17°', colour: '#5aa8ff', x: 82 },
  { place: 'deck', name: t('DECK'), sub: t('REST'), colour: '#8fd14f', x: 122 },
];
// The button under world (x, y), if any.
export function buttonAt(x: number, y: number): PlaceButton | undefined {
  if (y < BUTTON_Y - 1 || y > BUTTON_Y + BUTTON_HEIGHT + 2) return undefined;
  return PLACE_BUTTONS.find((button) => x >= button.x - 2 && x <= button.x + BUTTON_WIDTH + 2);
}
/** The totonou pips in the panel, one per cycle step. */
const PIPS = [
  { label: t('HOT'), colour: '#ff7a45', width: 30 },
  { label: t('COLD'), colour: '#4aa3ff', width: 38 },
  { label: t('REST'), colour: '#8fd14f', width: 38 },
];
export const PANEL_LEFT = 41; // where the status rows start, right of the close-up
export const TOWEL_ROW_Y = 199;
const ZEN_BAR_X = 62;
const ZEN_BAR_WIDTH = 95;

// portrait frames: relaxed, towel, bucket, pruny, sake, chilly, cold, frozen, hot, overheated
function portraitFrame(): number {
  if (game.state === 'title') return 0;
  if (game.sipTime > 0 || game.drinkTime > 0) return 4;
  if (game.rinseTime > 0) return 2;
  if (game.towelTime > 0) return 1;
  if (game.heat < FREEZING) return 7;
  if (game.heat > SCALDING) return 9;
  if (game.prune >= PRUNY_AT) return 3;
  if (glow() && game.heat < game.bandLo) return 0;
  if (game.heat < 30) return 6;
  if (game.heat < game.bandLo) return 5;
  if (game.heat > game.bandHi) return 8;
  if (game.happyTime > 0 || game.multiplier >= 3) return 2;
  return 0;
}
// Why a place can't be walked to right now, or null.
function blockedReason(placeId: PlaceId): string | null {
  if (placeId === 'deck') return null;
  if (busy(placeId)) return t('FULL');
  if (monkeyIn(placeId)) return t('MONKEY');
  return null;
}
function heatStatusChip(): { text: string; colour: string } {
  if (game.heat > SCALDING) return { text: t('SCALDING!'), colour: '#ff4a5e' };
  if (game.heat < FREEZING && !glow()) return { text: t('FREEZING!'), colour: '#9fd8ff' };
  if (game.prune >= PRUNY_AT) return { text: t('PRUNY!'), colour: '#e0a0ff' };
  if (glow() && game.heat < game.bandLo) return { text: t('AFTERGLOW'), colour: '#8fd14f' };
  if (game.heat > game.bandHi) return { text: t('HEAT: HOT'), colour: '#ff8a3a' };
  if (game.heat < bandFloor()) return { text: t('HEAT: COLD'), colour: '#5aa8ff' };
  return { text: t('HEAT: OK'), colour: '#8fd14f' };
}
function drawPlaceButton(button: PlaceButton, action: NextAction): void {
  const { x, colour } = button;
  const y = BUTTON_Y;
  const playing = game.state === 'play';
  const here = playing && !game.walk && game.spot === button.place;
  const heading = playing && game.walk?.destination === button.place;
  const blocked = playing ? blockedReason(button.place) : null;
  const recommended =
    playing && action.button === button.place && !here && !heading && blocked === null;
  const pulseColour = recommended ? action.colour : colour;
  // the recommended button glows round its edge (faster when urgent)
  if (recommended) {
    const speed = action.urgent === true ? 9 : 5;
    const pulse = reduceMotion ? 0.85 : 0.45 + 0.5 * Math.sin(game.now * speed);
    ctx.globalAlpha = pulse;
    px(pulseColour, x - 2, y - 2, BUTTON_WIDTH + 4, BUTTON_HEIGHT + 4);
    ctx.globalAlpha = 1;
  }
  px('#000', x - 1, y - 1, BUTTON_WIDTH + 2, BUTTON_HEIGHT + 2);
  const muted =
    playing &&
    action.urgent === true &&
    action.button !== null &&
    action.button !== button.place &&
    !here &&
    blocked === null;
  let face = muted ? '#1b1530' : '#241c40';
  let ink = colour;
  if (blocked !== null) {
    face = '#3a3356';
    ink = '#8a82a8';
  } else if (here) {
    face = colour;
    ink = '#1b1530';
  }
  px(face, x, y, BUTTON_WIDTH, BUTTON_HEIGHT);
  if (heading) {
    ctx.globalAlpha = reduceMotion ? 0.6 : 0.45 + 0.2 * Math.sin(game.now * 8);
    px(colour, x, y, BUTTON_WIDTH, BUTTON_HEIGHT);
    ctx.globalAlpha = 1;
    ink = '#fff6e6';
  }
  if (here) px('rgba(255,255,255,.55)', x, y, BUTTON_WIDTH, 1);
  else if (blocked === null) {
    px(pulseColour, x, y, BUTTON_WIDTH, 1);
    px(pulseColour, x, y + BUTTON_HEIGHT - 2, BUTTON_WIDTH, 2);
  }
  const centreX = x + BUTTON_WIDTH / 2;
  const shadowed = !here && !heading;
  if (shadowed) txt(button.name, centreX, y + 5, ink, 6, 'center');
  else flatText(button.name, centreX, y + 5, ink, 6);
  const sub =
    blocked ??
    (recommended
      ? (action.buttonSub ?? t('TAP!'))
      : here && action.kind === 'step-stay' && action.buttonSub !== null
        ? action.buttonSub
        : here
          ? t('HERE')
          : heading
            ? t('GO...')
            : button.sub);
  const subColour =
    blocked !== null
      ? '#ff9aa8'
      : recommended
        ? reduceMotion || Math.floor(game.now * (action.urgent === true ? 5 : 2.5)) % 2
          ? '#fff6e6'
          : pulseColour
        : ink;
  flatText(sub, centreX, y + 14, subColour, 4);
  if (blocked !== null) {
    px('#ff7a8a', x + 3, y + BUTTON_HEIGHT - 4, BUTTON_WIDTH - 6, 1);
  }
}
export function drawPanel(): void {
  const action = nextAction();
  px('#171030', 0, SCENE_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT - SCENE_HEIGHT);
  px('#fff6e6', 0, SCENE_HEIGHT, WORLD_WIDTH, 1);
  px('#000', 0, SCENE_HEIGHT + 1, WORLD_WIDTH, 1);
  // the close-up of him or her
  px('#fff6e6', 3, 175, 34, 34);
  const sheet = game.bather === 'her' && ready(portraitHerImg) ? portraitHerImg : portraitImg;
  if (loaded(sheet)) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sheet, portraitFrame() * 224, 0, 224, 224, 4, 176, 32, 32);
    ctx.imageSmoothingEnabled = false;
  } else {
    const frame = portraitFrame();
    const skin =
      frame >= 5 && frame <= 7
        ? '#c8b8f0'
        : frame >= 8
          ? '#ff9a8a'
          : frame === 3
            ? '#e8c0e0'
            : '#ffd2b0';
    px('#5a8aa0', 4, 176, 32, 32);
    px(skin, 12, 182, 16, 15);
    px('#f0d060', 11, 179, 18, 5);
    px('#7a4a20', 15, 193, 10, 1);
    px('#1a1020', 14, 187, 3, 1);
    px('#1a1020', 23, 187, 3, 1);
    px(skin, 8, 198, 24, 10);
    if (frame === 1) px('#fff6e6', 11, 177, 18, 4);
  }
  // ZEN, his/her "health"
  txt(
    t('ZEN'),
    PANEL_LEFT,
    177,
    game.zen < 30 && Math.floor(game.now * 4) % 2 ? '#ff7a8a' : '#b0a8d0',
    6,
  );
  px('#000', ZEN_BAR_X - 1, 176, ZEN_BAR_WIDTH + 2, 8);
  px('#2a2244', ZEN_BAR_X, 177, ZEN_BAR_WIDTH, 6);
  const zenColour =
    game.zen < 25
      ? Math.floor(game.now * 4) % 2
        ? '#ff4a5e'
        : '#a02536'
      : game.zen < 50
        ? '#ffd84a'
        : '#8fd14f';
  px(zenColour, ZEN_BAR_X, 177, Math.round((ZEN_BAR_WIDTH * game.zen) / 100), 6);
  px('rgba(255,255,255,.35)', ZEN_BAR_X, 177, Math.round((ZEN_BAR_WIDTH * game.zen) / 100), 1);
  drawCyclePips();
  // Highlight towel row when a towel rescue is the active next action
  if (game.state === 'play' && action.kind === 'towel') {
    const pulse = reduceMotion ? 0.9 : 0.45 + 0.55 * Math.sin(game.now * 9);
    ctx.globalAlpha = pulse;
    px('#bfe8ff', 39, 197, 35, 11);
    ctx.globalAlpha = 1;
  }
  // cold towels (tap them, or him/her, to use one) and multiplier
  for (let index = 0; index < MAX_TOWELS; index++) {
    const towelX = PANEL_LEFT + index * 11;
    const have = index < game.towels;
    px('#000', towelX - 1, TOWEL_ROW_Y - 1, 11, 9);
    px(have ? '#fff6e6' : '#3a3356', towelX, TOWEL_ROW_Y, 9, 7);
    px(have ? '#bfe8ff' : '#2a2244', towelX, TOWEL_ROW_Y + 3, 9, 1);
    if (have && game.towelTime > 0 && index === game.towels - 1)
      px('#bfe8ff', towelX, TOWEL_ROW_Y, 9, 7);
  }
  if (game.towelTime > 0)
    px('#bfe8ff', PANEL_LEFT, TOWEL_ROW_Y + 8, Math.round((31 * game.towelTime) / 5.5), 1);
  txt(
    'x' + String(game.multiplier),
    78,
    TOWEL_ROW_Y + 0.5,
    game.multiplier > 1 ? '#ffd84a' : '#7a7096',
    5,
  );
  // Clean single-glance Heat Status chip (the scene's Action Strip owns next-action instructions)
  if (game.state === 'play') {
    const chip = heatStatusChip();
    const pillX = 94;
    const pillW = 63;
    px('#000', pillX - 1, TOWEL_ROW_Y - 1, pillW + 2, 10);
    px('#241c40', pillX, TOWEL_ROW_Y, pillW, 8);
    px(chip.colour, pillX, TOWEL_ROW_Y, 2, 8);
    flatText(chip.text, pillX + pillW / 2 + 1, TOWEL_ROW_Y + 2, chip.colour, 4);
  }
  for (const button of PLACE_BUTTONS) drawPlaceButton(button, action);
}
// The totonou pips: HOT, COLD, REST. Done steps are solid; the current one fills while he/she dwells.
function drawCyclePips(): void {
  let x = PANEL_LEFT;
  const y = 187;
  for (const [index, pip] of PIPS.entries()) {
    const width = pip.width;
    const step = cycleStepAt(index);
    const done = game.cycleStep > index;
    const active = game.cycleStep === index && !game.walk && game.spot === step.place;
    px(done ? pip.colour : '#000', x, y, width, 9);
    if (!done) {
      px('#2a2244', x + 1, y + 1, width - 2, 7);
      if (active)
        px(
          pip.colour,
          x + 1,
          y + 1,
          Math.round((width - 2) * Math.min(1, game.cycleTime / step.need)),
          7,
        );
    }
    const labelColour = done ? '#1b1530' : game.cycleStep === index ? '#fff6e6' : '#7a7096';
    txt(pip.label, x + width / 2, y + 1.5, labelColour, 6, 'center');
    x += width + (index < 2 ? 4 : 0);
  }
}
