// signsekai: entry point, SNES console UI wiring, input handling & frame loop.

import {
  bestScore,
  levelLabel,
  onLevelPick,
  reportPlaying,
  reportProgress,
  reportScore,
} from '../engine/arcade';
import { muteButton, unlockAudio } from '../engine/audio';
import { buttonById, byId, canvasById, context2d } from '../engine/dom';
import { img, prefersReducedMotion } from '../engine/draw';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import { createPause } from '../engine/pause';
import {
  type Banner,
  drawScene,
  H,
  type Popup,
  SCALE,
  type SignsekaiSprites,
  type Spark,
  W,
} from './art';
import { CAST_IMG, FOOD_IMG, SIGNS_IMG, STREET_IMG } from './assets';
import {
  DEAL_IDS,
  DEALS,
  FEVER_DURATION,
  FEVER_FULL,
  FOOD_IDS,
  FOODS,
  LEVELS,
  NIGHT_DURATION,
  PRICE_TIERS,
  SIGN_IDS,
  SIGNS,
  stampCostFor,
  TOTAL_NIGHTS,
  type DealId,
  type FoodId,
  type SignId,
} from './catalog';
import {
  collectionStarted,
  collectionStats,
  drawCollectionStrip,
  recordFoodUnlock,
  recordRunResult,
  recordSignUnlock,
  startCollectionRun,
} from './collection';
import { t } from './i18n';
import {
  activePromoOf,
  adjustPrice,
  advanceNight,
  buyFood,
  buySign,
  computeShopStats,
  createGame,
  dealNextCost,
  drinkComboUnlockState,
  finalScore,
  foodUnlockState,
  type GameState,
  nightGoalProgress,
  rankFor,
  rubBilliken,
  type ScreenPhase,
  signNextCost,
  signUnlockState,
  sizzleGriddle,
  stepNight,
  tapStreet,
  triggerCallout,
  triggerDeal,
  triggerFever,
  type ValueVibe,
} from './rules';
import { playGameSfx, sfxTap } from './sfx';
import { epilogueFor, ledgerBeatAfter, SPEAKERS, TWISTS, type StoryChoiceId } from './story';

type Tab = 'signs' | 'food' | 'deals' | 'price';

const BEST_STORE = bestScore('signsekai.best');

const canvas = canvasById('game');
const ctx = context2d(canvas);
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;

const nightEl = byId('night');
const cashEl = byId('cash');
const clockEl = byId('clock');
const consoleEl = byId('console');
const tickerEl = byId('ticker');
const kShareEl = byId('k-share');
const kHypeEl = byId('k-hype');
const kTasteEl = byId('k-taste');
const kMarginEl = byId('k-margin');
const paneEl = byId('pane');
const shoutBtn = buttonById('shout');
const pMinusBtn = buttonById('pminus');
const pPillEl = byId('ppill');
const pPlusBtn = buttonById('pplus');

const tabBtns: Readonly<Record<Tab, HTMLButtonElement>> = {
  signs: buttonById('tab-signs'),
  food: buttonById('tab-food'),
  deals: buttonById('tab-deals'),
  price: buttonById('tab-price'),
};
const stampBtn = buttonById('stamp-btn');

const titleOverlay = byId('title');
const collectionLineEl = byId('collection-line');
const bestValEl = byId('bestval');
const ledgerOverlay = byId('ledger');
const ledgerHeadEl = byId('ledger-head');
const ledgerRowsEl = byId('ledger-rows');
const storyPortraitEl = byId('story-portrait');
const storySpeakerEl = byId('story-speaker');
const storyTextEl = byId('story-text');
const choicesEl = byId('choices');
const choiceABtn = buttonById('choice-a');
const choiceBBtn = buttonById('choice-b');
const nextNightBtn = buttonById('nextnight');
const overOverlay = byId('over');
const verdictEl = byId('verdict');
const finalEl = byId('final');
const rankEl = byId('rank');
const statsEl = byId('stats');
const modeEl = byId('mode');
const epilogueEl = byId('epilogue');
const stripCanvas = canvasById('strip');
const stripLineEl = byId('strip-line');
const againBtn = buttonById('again');
const levelsBtn = buttonById('levels');
const srLogEl = byId('sr-log');

const reduceMotion = prefersReducedMotion();
muteButton(buttonById('mute'));

const sprites: SignsekaiSprites = {
  street: img(STREET_IMG),
  signs: img(SIGNS_IMG),
  cast: img(CAST_IMG),
  food: img(FOOD_IMG),
};

let game: GameState = createGame(1, Math.random);
game.phase = 'title';
const pause = createPause({
  button: buttonById('pause'),
  overlay: byId('paused'),
  resume: buttonById('resume'),
  leave: buttonById('leave'),
  canPause: () => game.phase === 'night',
});
let activeTab: Tab = 'signs';
let stampPayMode = false;
let lastUiPhase: ScreenPhase = 'title';
let builtTab: Tab | null = null;
let bestSoFar = BEST_STORE.read();
let popups: Popup[] = [];
let sparks: Spark[] = [];
let banner: Banner | null = null;
let shake = 0;
let flash = 0;
let hitStop = 0;
let shownCash = game.cash;
let fireworkClock = 0;

interface CardSlot {
  btn: HTMLButtonElement;
  title: HTMLElement;
  lv: HTMLElement;
  ico: HTMLElement;
  fx: HTMLElement;
  sub: HTMLElement;
  cost: HTMLElement;
  act: HTMLElement;
}

interface PriceDom {
  minus: HTMLButtonElement;
  plus: HTMLButtonElement;
  val: HTMLElement;
  vibe: HTMLElement;
  cogs: HTMLElement;
  margin: HTMLElement;
  fixed: HTMLElement;
  balanceBox: HTMLElement;
  balanceVal: HTMLElement;
  synergy: HTMLElement;
}

let cardSlots: CardSlot[] = [];
let priceDom: PriceDom | null = null;

function formatYen(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}¥${Math.abs(Math.round(amount)).toLocaleString('en-US')}`;
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

function setClass(el: HTMLElement, cls: string): void {
  if (el.className !== cls) el.className = cls;
}

function vibeLabel(vibe: ValueVibe): string {
  switch (vibe) {
    case 'bargain':
      return t('VALUE: BARGAIN');
    case 'fair':
      return t('VALUE: FAIR');
    case 'steep':
      return t('VALUE: STEEP');
    case 'ripoff':
      return t('VALUE: RIPOFF');
  }
}

function emitSparks(x: number, y: number, count: number, viral: boolean): void {
  if (reduceMotion) return;
  const palette = viral
    ? ['#ffd257', '#ff6fae', '#58e3ff', '#92ec64']
    : ['#ffd257', '#fff4df', '#ff9a4a'];
  for (let i = 0; i < count; i += 1) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.6;
    const spd = 18 + Math.random() * 28;
    sparks.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 14,
      life: 0.45 + Math.random() * 0.25,
      color: palette[i % palette.length] ?? '#ffd257',
      size: viral ? 2 : 1,
    });
  }
}

function pushPopup(x: number, y: number, text: string, color: string): void {
  popups.push({
    x,
    y,
    vy: reduceMotion ? 0 : -15,
    life: 1.05,
    maxLife: 1.05,
    text,
    color,
  });
}

function drainEvents(): void {
  if (game.events.length === 0) return;
  for (const ev of game.events) {
    if (ev.kind === 'sfx') {
      playGameSfx(ev.id, ev.combo ?? 1);
    } else if (ev.kind === 'cash') {
      pushPopup(ev.x, ev.y, `+${formatYen(ev.amount)}`, ev.viral ? '#58e3ff' : '#ffd257');
      emitSparks(ev.x, ev.y, ev.viral ? 9 : 4, ev.viral);
    } else if (ev.kind === 'banner') {
      const color =
        ev.tone === 'cyan'
          ? '#58e3ff'
          : ev.tone === 'green'
            ? '#8fd14f'
            : ev.tone === 'pink'
              ? '#ff6fae'
              : '#ffd257';
      banner = { text: t(ev.key, ev.vars), color, life: 1.05, maxLife: 1.05 };
      if (!reduceMotion) {
        shake = Math.max(shake, ev.jolt);
        if (ev.jolt >= 5) flash = Math.max(flash, 0.24);
        if (ev.jolt >= 8) hitStop = Math.max(hitStop, 0.065);
      }
    } else {
      const color =
        ev.tone === 'bad'
          ? '#ff6e66'
          : ev.tone === 'warn'
            ? '#ff9a4a'
            : ev.tone === 'good'
              ? '#8fd14f'
              : '#ffd257';
      pushPopup(ev.x, ev.y, t(ev.key), color);
      if (ev.tone === 'gold') emitSparks(ev.x, ev.y, 6, false);
    }
  }
  game.events.length = 0;
}

function setSpriteIcon(el: HTMLElement, kind: 'sign' | 'food' | 'cast', col: number): void {
  if (kind === 'sign') {
    el.style.backgroundImage = `url(${SIGNS_IMG})`;
    el.style.backgroundSize = '800% 100%';
    el.style.backgroundPosition = `${String((col / 7) * 100)}% 0%`;
  } else if (kind === 'food') {
    el.style.backgroundImage = `url(${FOOD_IMG})`;
    el.style.backgroundSize = '600% 100%';
    el.style.backgroundPosition = `${String((col / 5) * 100)}% 0%`;
  } else {
    el.style.backgroundImage = `url(${CAST_IMG})`;
    el.style.backgroundSize = '600% 100%';
    el.style.backgroundPosition = `${String((col / 5) * 100)}% 0%`;
  }
}

function handleSlotClick(index: number): void {
  unlockAudio();
  if (game.phase !== 'night') return;
  const mode = stampPayMode ? 'stamps' : 'auto';
  let acted = false;
  if (activeTab === 'signs') {
    const id: SignId | undefined = SIGN_IDS[index];
    if (id !== undefined && buySign(game, id, mode)) {
      acted = true;
      const lv = game.signs[id];
      if (lv === 1 || lv === 2 || lv === 3) recordSignUnlock(id, lv);
    }
  } else if (activeTab === 'food') {
    const id: FoodId | undefined = FOOD_IDS[index];
    if (id !== undefined && buyFood(game, id, mode)) {
      acted = true;
      recordFoodUnlock(id);
    }
  } else if (activeTab === 'deals') {
    if (index < DEAL_IDS.length) {
      const id: DealId | undefined = DEAL_IDS[index];
      if (id !== undefined) acted = triggerDeal(game, id, mode);
    } else if (game.signs.billiken >= 1) {
      acted = rubBilliken(game);
    } else {
      acted = triggerCallout(game);
    }
  }
  if (game.stamps <= 0) stampPayMode = false;
  if (acted) {
    drainEvents();
    syncUi();
  }
}

function appendKids(parent: Node, ...kids: readonly Node[]): void {
  for (const kid of kids) parent.appendChild(kid);
}

function ensureTabDom(): void {
  if (builtTab === activeTab) return;
  builtTab = activeTab;
  paneEl.innerHTML = '';
  cardSlots = [];
  priceDom = null;

  if (activeTab === 'price') {
    const wrap = document.createElement('div');
    wrap.className = 'price-pane';

    const hero = document.createElement('div');
    hero.className = 'price-hero';
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'p-step';
    minus.textContent = '-';
    minus.addEventListener('click', () => {
      unlockAudio();
      if (adjustPrice(game, -1)) {
        drainEvents();
        syncUi();
      }
    });

    const mid = document.createElement('div');
    mid.className = 'p-mid';
    const lbl = document.createElement('span');
    lbl.className = 'p-lbl';
    lbl.textContent = t('PLATE PRICE');
    const val = document.createElement('span');
    val.className = 'p-val';
    const vibe = document.createElement('span');
    vibe.className = 'p-vibe';
    appendKids(mid, lbl, val, vibe);

    const plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'p-step';
    plus.textContent = '+';
    plus.addEventListener('click', () => {
      unlockAudio();
      if (adjustPrice(game, 1)) {
        drainEvents();
        syncUi();
      }
    });

    appendKids(hero, minus, mid, plus);

    const grid = document.createElement('div');
    grid.className = 'p-grid';
    const makeBox = (label: string): { box: HTMLElement; valEl: HTMLElement } => {
      const box = document.createElement('div');
      box.className = 'p-box';
      const l = document.createElement('span');
      l.className = 'l';
      l.textContent = label;
      const v = document.createElement('span');
      v.className = 'v';
      appendKids(box, l, v);
      grid.appendChild(box);
      return { box, valEl: v };
    };

    const cogsBox = makeBox(t('COGS / PLATE'));
    const marginBox = makeBox(t('MARGIN / PLATE'));
    const fixedBox = makeBox(t('NIGHTLY FIXED'));
    const balanceBox = makeBox(t('BALANCE STATUS'));

    const synergy = document.createElement('div');
    synergy.className = 'p-synergy';

    appendKids(wrap, hero, grid, synergy);
    paneEl.appendChild(wrap);

    priceDom = {
      minus,
      plus,
      val,
      vibe,
      cogs: cogsBox.valEl,
      margin: marginBox.valEl,
      fixed: fixedBox.valEl,
      balanceBox: balanceBox.box,
      balanceVal: balanceBox.valEl,
      synergy,
    };
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'cards';
  for (let i = 0; i < 6; i += 1) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card';
    btn.addEventListener('click', () => {
      handleSlotClick(i);
    });

    const top = document.createElement('div');
    top.className = 'c-top';
    const title = document.createElement('span');
    title.className = 'c-title';
    const lv = document.createElement('span');
    lv.className = 'c-lv';
    appendKids(top, title, lv);

    const mid = document.createElement('div');
    mid.className = 'c-mid';
    const ico = document.createElement('div');
    ico.className = 'c-ico';
    const info = document.createElement('div');
    info.className = 'c-info';
    const fx = document.createElement('span');
    fx.className = 'c-fx';
    const sub = document.createElement('span');
    sub.className = 'c-sub';
    appendKids(info, fx, sub);
    appendKids(mid, ico, info);

    const bot = document.createElement('div');
    bot.className = 'c-bot';
    const cost = document.createElement('span');
    cost.className = 'c-cost';
    const act = document.createElement('span');
    act.className = 'c-act';
    appendKids(bot, cost, act);

    appendKids(btn, top, mid, bot);
    grid.appendChild(btn);
    cardSlots.push({ btn, title, lv, ico, fx, sub, cost, act });
  }
  paneEl.appendChild(grid);
}

function syncCards(): void {
  if (activeTab === 'signs') {
    for (let i = 0; i < SIGN_IDS.length; i += 1) {
      const id = SIGN_IDS[i];
      const slot = cardSlots[i];
      if (id === undefined || slot === undefined) continue;
      const def = SIGNS[id];
      const lv = game.signs[id];
      const nextCost = signNextCost(game, id);
      const unlock = signUnlockState(game, id);

      setText(slot.title, t(def.short));
      setSpriteIcon(slot.ico, 'sign', def.spriteCol);
      const nextAttn = lv === 0 ? def.attnLv1 : lv === 1 ? def.attnLv2 : def.attnLv3;
      const nextUpkeep = lv === 0 ? def.upkeepLv1 : lv === 1 ? def.upkeepLv2 : def.upkeepLv3;
      setText(slot.fx, t('ATTN +{n}', { n: nextAttn }));
      setText(slot.sub, lv === 3 ? t(def.tag) : t('UPKEEP -¥{n}/N', { n: nextUpkeep }));

      if (nextCost === null) {
        setText(slot.lv, t('LV.{lv}', { lv: 3 }));
        setText(slot.cost, t('MAXED'));
        setText(slot.act, t('MASTER'));
        setClass(slot.btn, 'card master');
        slot.btn.disabled = true;
      } else if (!unlock.unlocked) {
        setText(slot.lv, t('LOCK'));
        setText(slot.cost, t(unlock.reqKey));
        setText(slot.act, '');
        setClass(slot.btn, 'card locked');
        slot.btn.disabled = true;
      } else {
        const sCost = stampCostFor(nextCost);
        const canCash = game.cash >= nextCost;
        const canStamp = game.stamps >= sCost;
        const showStamp = stampPayMode || (!canCash && canStamp);
        setText(slot.lv, lv === 0 ? '--' : t('LV.{lv}', { lv }));
        if (showStamp) {
          setText(slot.cost, `★${String(sCost)}`);
          setText(slot.act, t('CLAIM'));
          setClass(slot.btn, canStamp ? 'card stamp-afford' : 'card');
          slot.btn.disabled = !canStamp;
        } else {
          setText(slot.cost, formatYen(nextCost));
          setText(slot.act, lv === 0 ? t('BUY') : lv === 2 ? t('MASTER') : t('UPGRADE'));
          setClass(slot.btn, canCash ? 'card afford' : 'card');
          slot.btn.disabled = !canCash;
        }
      }
    }
    return;
  }

  if (activeTab === 'food') {
    for (let i = 0; i < FOOD_IDS.length; i += 1) {
      const id = FOOD_IDS[i];
      const slot = cardSlots[i];
      if (id === undefined || slot === undefined) continue;
      const def = FOODS[id];
      const owned = game.foods[id];
      const unlock = foodUnlockState(game, id);

      setText(slot.title, t(def.short));
      setSpriteIcon(slot.ico, 'food', def.spriteCol);
      setText(slot.fx, t(def.tag));
      setText(slot.sub, `+${formatYen(def.cogs)} ${t('FOOD COST')}`);
      if (owned) {
        setText(slot.lv, '★');
        setText(slot.cost, t('OWNED'));
        setText(slot.act, '✓');
        setClass(slot.btn, 'card owned');
        slot.btn.disabled = true;
      } else if (!unlock.unlocked) {
        setText(slot.lv, t('LOCK'));
        setText(slot.cost, t(unlock.reqKey));
        setText(slot.act, '');
        setClass(slot.btn, 'card locked');
        slot.btn.disabled = true;
      } else {
        const sCost = stampCostFor(def.cost);
        const canCash = game.cash >= def.cost;
        const canStamp = game.stamps >= sCost;
        const showStamp = stampPayMode || (!canCash && canStamp);
        setText(slot.lv, '--');
        if (showStamp) {
          setText(slot.cost, `★${String(sCost)}`);
          setText(slot.act, t('CLAIM'));
          setClass(slot.btn, canStamp ? 'card stamp-afford' : 'card');
          slot.btn.disabled = !canStamp;
        } else {
          setText(slot.cost, formatYen(def.cost));
          setText(slot.act, t('BUY'));
          setClass(slot.btn, canCash ? 'card afford' : 'card');
          slot.btn.disabled = !canCash;
        }
      }
    }
    return;
  }

  if (activeTab === 'deals') {
    const activePromo = activePromoOf(game);
    for (let i = 0; i < DEAL_IDS.length; i += 1) {
      const id = DEAL_IDS[i];
      const slot = cardSlots[i];
      if (id === undefined || slot === undefined) continue;
      const def = DEALS[id];
      setText(slot.title, t(def.short));
      setSpriteIcon(
        slot.ico,
        id === 'drink_combo' ? 'food' : 'sign',
        id === 'drink_combo' ? 4 : id === 'counter_ad' ? 3 : id === 'lucky_stamp' ? 4 : 0,
      );
      setText(slot.fx, t(def.tag));
      setText(slot.sub, def.permanent ? t('PERMANENT') : `${String(def.duration)}s`);

      if (id === 'drink_combo') {
        const unlock = drinkComboUnlockState(game);
        if (game.drinkCombo) {
          setText(slot.lv, '★');
          setText(slot.cost, t('OWNED'));
          setText(slot.act, '✓');
          setClass(slot.btn, 'card owned');
          slot.btn.disabled = true;
        } else if (!unlock.unlocked) {
          setText(slot.lv, t('LOCK'));
          setText(slot.cost, t(unlock.reqKey));
          setText(slot.act, '');
          setClass(slot.btn, 'card locked');
          slot.btn.disabled = true;
        } else {
          const sCost = stampCostFor(def.cost);
          const canCash = game.cash >= def.cost;
          const canStamp = game.stamps >= sCost;
          const showStamp = stampPayMode || (!canCash && canStamp);
          setText(slot.lv, '--');
          if (showStamp) {
            setText(slot.cost, `★${String(sCost)}`);
            setText(slot.act, t('CLAIM'));
            setClass(slot.btn, canStamp ? 'card stamp-afford' : 'card');
            slot.btn.disabled = !canStamp;
          } else {
            setText(slot.cost, formatYen(def.cost));
            setText(slot.act, t('BUY'));
            setClass(slot.btn, canCash ? 'card afford' : 'card');
            slot.btn.disabled = !canCash;
          }
        }
      } else if (id === 'counter_ad') {
        const rem = game.dealTimers.counter_ad;
        if (rem > 0) {
          setText(slot.lv, `${String(Math.ceil(rem))}s`);
          setText(slot.cost, t('ACTIVE {s}s', { s: Math.ceil(rem) }));
          setText(slot.act, '★');
          setClass(slot.btn, 'card active-deal');
          slot.btn.disabled = true;
        } else if (game.counterCooldown > 0) {
          setText(slot.lv, `${String(Math.ceil(game.counterCooldown))}s`);
          setText(slot.cost, formatYen(def.cost));
          setText(slot.act, '...');
          setClass(slot.btn, 'card');
          slot.btn.disabled = true;
        } else {
          const canBuy = game.cash >= def.cost;
          setText(slot.lv, '--');
          setText(slot.cost, formatYen(def.cost));
          setText(slot.act, t('ACTIVATE'));
          setClass(slot.btn, canBuy ? 'card afford' : 'card');
          slot.btn.disabled = !canBuy;
        }
      } else {
        const rem = game.dealTimers[id];
        const cost = dealNextCost(game, id);
        if (rem > 0) {
          setText(slot.lv, `${String(Math.ceil(rem))}s`);
          setText(slot.cost, t('ACTIVE {s}s', { s: Math.ceil(rem) }));
          setText(slot.act, '★');
          setClass(slot.btn, 'card active-deal');
          slot.btn.disabled = true;
        } else if (activePromo !== null) {
          setText(slot.lv, '--');
          setText(slot.cost, formatYen(cost));
          setText(slot.act, t('1 PROMO MAX'));
          setClass(slot.btn, 'card locked');
          slot.btn.disabled = true;
        } else {
          const canBuy = game.cash >= cost;
          setText(slot.lv, '--');
          setText(slot.cost, formatYen(cost));
          setText(slot.act, t('ACTIVATE'));
          setClass(slot.btn, canBuy ? 'card afford' : 'card');
          slot.btn.disabled = !canBuy;
        }
      }
    }

    // Slot 6: Billiken Foot Rub (if owned) or Street Callout Boost
    const extra = cardSlots[5];
    if (extra !== undefined) {
      if (game.signs.billiken >= 1) {
        const ready = game.billikenCooldown <= 0;
        setText(extra.title, t('BILLIKEN'));
        setText(extra.lv, ready ? '★' : `${String(Math.ceil(game.billikenCooldown))}s`);
        setSpriteIcon(extra.ico, 'sign', SIGNS.billiken.spriteCol);
        setText(extra.fx, t('RUB BILLIKEN!'));
        setText(extra.sub, t('RUB! +¥60'));
        setText(extra.cost, ready ? '¥0' : `${String(Math.ceil(game.billikenCooldown))}s`);
        setText(extra.act, ready ? t('ACTIVATE') : '...');
        setClass(extra.btn, ready ? 'card afford' : 'card');
        extra.btn.disabled = !ready;
      } else {
        const ready = game.calloutCooldown <= 0;
        setText(extra.title, t('SHOUT!'));
        setText(extra.lv, ready ? '★' : `${String(Math.ceil(game.calloutCooldown))}s`);
        setSpriteIcon(extra.ico, 'cast', 0);
        setText(extra.fx, t('IRASSHAIMASE!'));
        setText(extra.sub, t('ATTN +{n}', { n: 26 }));
        setText(extra.cost, ready ? '¥0' : `${String(Math.ceil(game.calloutCooldown))}s`);
        setText(extra.act, ready ? t('ACTIVATE') : '...');
        setClass(extra.btn, ready ? 'card afford' : 'card');
        extra.btn.disabled = !ready;
      }
    }
  }
}

function syncPricePane(): void {
  if (priceDom === null) return;
  const stats = computeShopStats(game);
  priceDom.minus.disabled = game.priceIndex <= 0;
  priceDom.plus.disabled = game.priceIndex >= PRICE_TIERS.length - 1;
  setText(priceDom.val, formatYen(stats.effectivePrice));
  setText(priceDom.vibe, vibeLabel(stats.valueVibe));
  setText(priceDom.cogs, formatYen(stats.cogs));
  setText(priceDom.margin, formatYen(stats.plateMargin));
  setText(
    priceDom.fixed,
    `${formatYen(stats.fixedCost)} (${formatYen(stats.rent)}+${formatYen(stats.signUpkeep)})`,
  );
  setClass(priceDom.balanceBox, stats.touristTrapActive ? 'p-box bad' : 'p-box good');
  setText(priceDom.balanceVal, stats.touristTrapActive ? t('TOURIST TRAP!') : t('BALANCED HIT'));
  const synText =
    stats.synergies.length > 0 ? stats.synergies.map((s) => t(s)).join(' · ') : t('NONE YET');
  setText(priceDom.synergy, t('SYNERGY: {list}', { list: synText }));
}

function goalBadgeText(
  state: GameState,
  stats: ReturnType<typeof computeShopStats>,
): { text: string; done: boolean } {
  const prog = nightGoalProgress(state, stats);
  if (prog.done) {
    return { text: t('GOAL +{n}!', { n: formatYen(prog.bonus) }), done: true };
  }
  let key = 'SERVE {c}/{n}';
  if (prog.kind === 'share') key = 'SHARE {c}/{n}%';
  else if (prog.kind === 'combo') key = 'COMBO {c}/{n}';
  else if (prog.kind === 'vip') key = 'VIP {c}/{n}';
  return {
    text: t(key, { c: Math.min(prog.current, prog.target), n: prog.target }),
    done: false,
  };
}

function syncTitleMeta(): void {
  setText(bestValEl, bestSoFar.toLocaleString('en-US'));
  if (collectionStarted()) {
    collectionLineEl.hidden = false;
    setText(collectionLineEl, collectionStats().summaryLine);
  } else {
    collectionLineEl.hidden = true;
  }
}

function syncUi(): void {
  const stats = computeShopStats(game);

  setText(nightEl, t('NIGHT {n}/{of}', { n: game.night, of: TOTAL_NIGHTS }));
  setText(cashEl, formatYen(Math.round(shownCash)));
  const remSec = Math.max(0, Math.ceil(NIGHT_DURATION - game.nightClock));
  setText(clockEl, `${String(remSec)}s`);

  const tickerText = t(game.ticker.key, game.ticker.vars);
  setText(tickerEl, tickerText);
  const hasRivalAd =
    (game.leftRival.adTimer > 0 || game.rightRival.adTimer > 0) && game.dealTimers.counter_ad <= 0;
  setClass(tickerEl, stats.touristTrapActive || hasRivalAd ? 'warn' : '');

  setText(kShareEl, `${String(stats.sharePct)}%`);
  setClass(kShareEl, stats.sharePct >= 45 ? 'kv good' : 'kv');
  setText(kHypeEl, String(game.hotspot));
  setClass(kHypeEl, game.hotspot >= 60 ? 'kv hot' : 'kv');
  setText(kTasteEl, `${String(stats.taste)}★`);
  setClass(kTasteEl, stats.touristTrapActive ? 'kv trap' : 'kv good');
  setText(kMarginEl, formatYen(stats.plateMargin));
  setClass(kMarginEl, stats.plateMargin > 0 ? 'kv good' : 'kv trap');

  for (const tabKey of ['signs', 'food', 'deals', 'price'] as const) {
    const btn = tabBtns[tabKey];
    const isAct = activeTab === tabKey;
    const alert =
      (tabKey === 'food' && stats.touristTrapActive) || (tabKey === 'deals' && hasRivalAd);
    setClass(btn, `tab${isAct ? ' active' : ''}${alert ? ' alert' : ''}`);
  }
  if (game.stamps <= 0) stampPayMode = false;
  setClass(stampBtn, `tab stamp-btn${stampPayMode ? ' on' : game.stamps > 0 ? ' has' : ''}`);
  stampBtn.setAttribute('aria-pressed', String(stampPayMode));
  setText(stampBtn, stampPayMode ? `★${String(game.stamps)}!` : `★${String(game.stamps)}`);

  ensureTabDom();
  if (activeTab === 'price') syncPricePane();
  else syncCards();

  // Bottom bar controls: Shout & Matsuri Fever gauge
  const feverRatio =
    game.feverTimer > 0 ? game.feverTimer / FEVER_DURATION : game.fever / FEVER_FULL;
  const feverPct = Math.round(Math.min(100, Math.max(0, feverRatio * 100)));
  shoutBtn.style.setProperty('--f', `${String(feverPct)}%`);

  const shoutReady = game.calloutCooldown <= 0;
  if (game.feverTimer > 0) {
    setClass(shoutBtn, 'qbtn fever-live');
    shoutBtn.disabled = !shoutReady;
    setText(shoutBtn, t('FEVER! {s}s', { s: Math.ceil(game.feverTimer) }));
  } else if (game.fever >= FEVER_FULL) {
    setClass(shoutBtn, 'qbtn fever-ready');
    shoutBtn.disabled = false;
    setText(shoutBtn, t('MATSURI FEVER!'));
  } else {
    setClass(shoutBtn, shoutReady ? 'qbtn ready' : 'qbtn');
    shoutBtn.disabled = !shoutReady;
    setText(
      shoutBtn,
      shoutReady
        ? t('IRASSHAIMASE!')
        : game.calloutPulse > 0
          ? t('SHOUTING!')
          : `${t('IRASSHAIMASE!')} (${String(Math.ceil(game.calloutCooldown))}s)`,
    );
  }
  pMinusBtn.disabled = game.priceIndex <= 0;
  pPlusBtn.disabled = game.priceIndex >= PRICE_TIERS.length - 1;
  setText(pPillEl, formatYen(stats.effectivePrice));
}

function showLedger(): void {
  const ledger = game.lastLedger;
  if (ledger === null) return;
  shownCash = game.cash;
  setText(cashEl, formatYen(game.cash));
  consoleEl.hidden = true;
  pause.setAvailable(false);
  reportPlaying(false);
  ledgerOverlay.hidden = false;

  setText(ledgerHeadEl, t('NIGHT {n} SETTLED', { n: ledger.night }));

  const rows: { label: string; value: string; cls?: string }[] = [
    { label: t('REVENUE ({n} SERVED)', { n: ledger.served }), value: formatYen(ledger.revenue) },
    { label: t('FOOD COST'), value: `-${formatYen(ledger.cogs)}`, cls: 'r' },
    { label: t('STALL RENT'), value: `-${formatYen(ledger.rent)}`, cls: 'r' },
    { label: t('SIGN POWER'), value: `-${formatYen(ledger.upkeep)}`, cls: 'r' },
    {
      label: t('GOAL BONUS'),
      value: ledger.goalMet ? `+${formatYen(ledger.goalBonus)}` : t('MISSED'),
      cls: ledger.goalMet ? 'g' : 'r',
    },
    {
      label: t('NET PROFIT'),
      value: `${ledger.netProfit >= 0 ? '+' : ''}${formatYen(ledger.netProfit)}`,
      cls: `net ${ledger.netProfit >= 0 ? 'g' : 'r'}`,
    },
    {
      label: t('STREET SHARE'),
      value: `${String(ledger.sharePct)}% · x${String(Math.max(1, ledger.maxCombo))}`,
    },
    { label: t('CASH ON HAND'), value: formatYen(ledger.cashAfter), cls: 'y' },
  ];

  ledgerRowsEl.innerHTML = '';
  for (const row of rows) {
    const li = document.createElement('li');
    if (row.cls !== undefined) li.className = row.cls;
    const l = document.createElement('span');
    l.textContent = row.label;
    const v = document.createElement('span');
    v.textContent = row.value;
    appendKids(li, l, v);
    ledgerRowsEl.appendChild(li);
  }

  const beat = ledgerBeatAfter(game.night, game.storyChoices);
  const sp = SPEAKERS[beat.speaker];
  setSpriteIcon(storyPortraitEl, sp.sheet === 'signs' ? 'sign' : 'cast', sp.col);
  storyPortraitEl.style.borderColor = sp.accent;
  storySpeakerEl.style.color = sp.accent;
  setText(storySpeakerEl, t(sp.name));
  setText(storyTextEl, t(beat.line));

  if (beat.dilemma !== undefined) {
    const { a, b } = beat.dilemma;
    const fillChoice = (btn: HTMLButtonElement, opt: typeof a): void => {
      setClass(btn, `btn choice tone-${opt.tone}`);
      const titleSpan = btn.querySelector('.d-title');
      const fxSpan = btn.querySelector('.d-fx');
      if (titleSpan instanceof HTMLElement) setText(titleSpan, t(opt.label));
      if (fxSpan instanceof HTMLElement) setText(fxSpan, t(opt.effect));
    };
    fillChoice(choiceABtn, a);
    fillChoice(choiceBBtn, b);
    choicesEl.hidden = false;
    nextNightBtn.hidden = true;
  } else {
    choicesEl.hidden = true;
    nextNightBtn.hidden = false;
    setText(nextNightBtn, t('OPEN NIGHT {n}', { n: game.night + 1 }));
  }
  setText(srLogEl, `${ledgerHeadEl.textContent} ${formatYen(ledger.netProfit)}`);
}

function showOver(): void {
  pause.setAvailable(false);
  shownCash = game.cash;
  setText(cashEl, formatYen(game.cash));
  consoleEl.hidden = true;
  ledgerOverlay.hidden = true;
  overOverlay.hidden = false;

  const won = game.phase === 'won';
  const score = finalScore(game);
  if (score > bestSoFar) {
    bestSoFar = score;
    BEST_STORE.save(score);
  }
  recordRunResult(game.bestCombo, won);
  reportScore(score);
  reportPlaying(false);
  reportProgress(game.night, TOTAL_NIGHTS);

  setText(verdictEl, won ? t('SHINSEKAI LEGEND!') : t('SHUTTERED!'));
  setText(finalEl, score.toLocaleString('en-US'));
  setText(rankEl, t(rankFor(game)));
  setText(
    statsEl,
    t('TOTAL PROFIT ¥{p}  SERVED {s}  COMBO x{c}', {
      p: Math.round(game.totalProfit).toLocaleString('en-US'),
      s: game.totalServed,
      c: Math.max(1, game.bestCombo),
    }),
  );
  setText(
    modeEl,
    levelLabel({ n: t(game.level.n), m: game.level.m }, Math.round(score / game.level.m)),
  );
  setText(epilogueEl, t(epilogueFor(game.storyChoices, won)));
  drawCollectionStrip(stripCanvas, sprites);
  setText(stripLineEl, collectionStats().summaryLine);
  setText(srLogEl, `${verdictEl.textContent} ${String(score)}`);
}

function startRun(level: (typeof LEVELS)[number]): void {
  unlockAudio();
  startCollectionRun();
  const idx = LEVELS.indexOf(level);
  game = createGame(idx >= 0 ? idx : 1, Math.random);
  shownCash = game.cash;
  activeTab = 'signs';
  stampPayMode = false;
  builtTab = null;
  lastUiPhase = 'night';
  popups = [];
  sparks = [];
  banner = null;
  shake = 0;
  flash = 0;
  hitStop = 0;
  fireworkClock = 0;
  titleOverlay.hidden = true;
  ledgerOverlay.hidden = true;
  overOverlay.hidden = true;
  consoleEl.hidden = false;
  pause.setAvailable(true);
  reportPlaying(true);
  reportProgress(0, TOTAL_NIGHTS);
  drainEvents();
  syncUi();
}

function switchTab(tab: Tab): void {
  if (activeTab === tab) return;
  sfxTap();
  activeTab = tab;
  syncUi();
}

for (const tabKey of ['signs', 'food', 'deals', 'price'] as const) {
  tabBtns[tabKey].addEventListener('click', () => {
    unlockAudio();
    switchTab(tabKey);
  });
}

stampBtn.addEventListener('click', () => {
  unlockAudio();
  if (game.phase !== 'night' || game.stamps <= 0) return;
  sfxTap();
  stampPayMode = !stampPayMode;
  syncUi();
});

canvas.addEventListener('click', (e) => {
  unlockAudio();
  if (pause.paused || game.phase !== 'night') return;
  const pt = worldPoint(canvas, e, W, H);
  const action = tapStreet(game, pt.x, pt.y, Math.random);
  if (action !== 'none') {
    if (action === 'hook' || action === 'shoo' || action === 'sizzle') {
      emitSparks(pt.x, pt.y, action === 'sizzle' ? 4 : 7, action === 'shoo');
    }
    drainEvents();
    syncUi();
  }
});

shoutBtn.addEventListener('click', () => {
  unlockAudio();
  const acted =
    game.fever >= FEVER_FULL && game.feverTimer <= 0
      ? triggerFever(game, Math.random)
      : triggerCallout(game);
  if (acted) {
    drainEvents();
    syncUi();
  }
});

pMinusBtn.addEventListener('click', () => {
  unlockAudio();
  if (adjustPrice(game, -1)) {
    drainEvents();
    syncUi();
  }
});

pPlusBtn.addEventListener('click', () => {
  unlockAudio();
  if (adjustPrice(game, 1)) {
    drainEvents();
    syncUi();
  }
});

function openNextNight(choiceId?: StoryChoiceId): void {
  unlockAudio();
  if (!advanceNight(game, Math.random, choiceId)) return;
  lastUiPhase = 'night';
  popups = [];
  sparks = [];
  banner = null;
  shake = 0;
  flash = 0;
  hitStop = 0;
  fireworkClock = 0;
  ledgerOverlay.hidden = true;
  consoleEl.hidden = false;
  pause.setAvailable(true);
  reportPlaying(true);
  reportProgress(game.night - 1, TOTAL_NIGHTS);
  drainEvents();
  syncUi();
}

nextNightBtn.addEventListener('click', () => {
  openNextNight();
});

choiceABtn.addEventListener('click', () => {
  const beat = ledgerBeatAfter(game.night, game.storyChoices);
  openNextNight(beat.dilemma?.a.id);
});

choiceBBtn.addEventListener('click', () => {
  const beat = ledgerBeatAfter(game.night, game.storyChoices);
  openNextNight(beat.dilemma?.b.id);
});

againBtn.addEventListener('click', () => {
  const lvl = LEVELS[game.levelIndex] ?? LEVELS[1];
  startRun(lvl);
});

levelsBtn.addEventListener('click', () => {
  unlockAudio();
  game.phase = 'title';
  lastUiPhase = 'title';
  pause.setAvailable(false);
  consoleEl.hidden = true;
  ledgerOverlay.hidden = true;
  overOverlay.hidden = true;
  titleOverlay.hidden = false;
  syncTitleMeta();
  reportPlaying(false);
});

document.addEventListener('keydown', (e) => {
  if (pause.paused) {
    if (e.key === 'Escape') {
      e.preventDefault();
      pause.setPaused(false);
    }
    return;
  }
  if (game.phase === 'night') {
    if (e.key === 'Escape') {
      e.preventDefault();
      pause.setPaused(true);
      return;
    }
    if (e.key === '1') switchTab('signs');
    else if (e.key === '2') switchTab('food');
    else if (e.key === '3') switchTab('deals');
    else if (e.key === '4') switchTab('price');
    else if (e.key === '-' || e.key === '_' || e.key === 'ArrowLeft') {
      if (adjustPrice(game, -1)) {
        drainEvents();
        syncUi();
      }
    } else if (e.key === '=' || e.key === '+' || e.key === 'ArrowRight') {
      if (adjustPrice(game, 1)) {
        drainEvents();
        syncUi();
      }
    } else if (e.key === ' ') {
      e.preventDefault();
      const acted =
        game.fever >= FEVER_FULL && game.feverTimer <= 0
          ? triggerFever(game, Math.random)
          : triggerCallout(game) || sizzleGriddle(game);
      if (acted) {
        drainEvents();
        syncUi();
      }
    } else if (e.key.toLowerCase() === 'f') {
      if (triggerFever(game, Math.random)) {
        drainEvents();
        syncUi();
      }
    } else if (e.key.toLowerCase() === 's') {
      if (game.stamps > 0) {
        sfxTap();
        stampPayMode = !stampPayMode;
        syncUi();
      }
    } else {
      const slotKeys = ['q', 'w', 'e', 'r', 't', 'y'];
      const idx = slotKeys.indexOf(e.key.toLowerCase());
      if (idx !== -1) {
        handleSlotClick(idx);
      }
    }
  } else if (game.phase === 'ledger') {
    const beat = ledgerBeatAfter(game.night, game.storyChoices);
    if (beat.dilemma !== undefined) {
      const k = e.key.toLowerCase();
      if (k === 'a' || k === '1') openNextNight(beat.dilemma.a.id);
      else if (k === 'b' || k === '2') openNextNight(beat.dilemma.b.id);
      else if (e.key === 'Enter') openNextNight(beat.dilemma.defaultId);
    } else if (e.key === 'Enter') {
      openNextNight();
    }
  }
});

onLevelPick(LEVELS, startRun);
syncTitleMeta();

function phaseOf(state: GameState): ScreenPhase {
  return state.phase;
}

function update(dt: number): void {
  if (pause.paused) return;
  if (shake > 0) shake = Math.max(0, shake - dt * 22);
  if (flash > 0) flash = Math.max(0, flash - dt * 1.8);
  if (banner !== null) {
    banner.life -= dt;
    if (banner.life <= 0) banner = null;
  }

  for (const pop of popups) {
    pop.y += pop.vy * dt;
    pop.life -= dt;
  }
  popups = popups.filter((p) => p.life > 0);

  for (const sp of sparks) {
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vy += 40 * dt;
    sp.life -= dt;
  }
  sparks = sparks.filter((s) => s.life > 0);

  if (phaseOf(game) === 'night') {
    const diff = game.cash - shownCash;
    if (Math.abs(diff) < 1) shownCash = game.cash;
    else shownCash += diff * Math.min(1, dt * 14);

    if (hitStop > 0) {
      hitStop = Math.max(0, hitStop - dt);
      game.animClock += dt;
      return;
    }

    stepNight(game, dt, Math.random);
    if (game.feverTimer > 0 && !reduceMotion) {
      fireworkClock -= dt;
      if (fireworkClock <= 0) {
        fireworkClock = 0.42;
        emitSparks(48 + Math.random() * 224, 24 + Math.random() * 34, 7, true);
      }
    }
    drainEvents();
    const after = phaseOf(game);
    if (after === 'ledger' && lastUiPhase === 'night') {
      lastUiPhase = 'ledger';
      syncUi();
      showLedger();
    } else if ((after === 'won' || after === 'lost') && lastUiPhase === 'night') {
      lastUiPhase = after;
      syncUi();
      showOver();
    } else {
      syncUi();
    }
  } else {
    game.animClock += dt;
  }
}

function draw(): void {
  const stats = computeShopStats(game);
  const goal = goalBadgeText(game, stats);
  const twistText =
    game.activeTwist !== null && game.twistTimer > 0 ? t(TWISTS[game.activeTwist].pill) : '';
  drawScene(ctx, {
    game,
    sprites,
    popups,
    sparks,
    banner,
    shake,
    flash,
    goalText: goal.text,
    goalDone: goal.done,
    twistText,
    reduceMotion,
  });
}

startLoop(update, draw, { pauseWhenHidden: true });
