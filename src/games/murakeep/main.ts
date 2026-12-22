/**
 * Murakeep! main controller: Mobile-first thumb-ergonomic maritime strategy UI.
 * Features a unified slim HUD, clickable Sid Meier Advisor Cue, zero-scroll 3-tab desk
 * (with prev/next island switcher, 1-row district builder, and 1-tap fleet moves),
 * and a visual-novel candlelit Noshima Bargaining Stage with live envoy portraits & dialogue.
 */
import { reportPlaying, reportProgress, reportScore } from '../engine/arcade';
import { muteButton, unlockAudio } from '../engine/audio';
import { buttonById, byId, canvasById, context2d } from '../engine/dom';
import { startLoop } from '../engine/loop';
import { createPause } from '../engine/pause';
import { ART_REFS, drawWorld } from './art';
import {
  CHRONICLE,
  DISTRICT_ORDER,
  DISTRICTS,
  DOCTRINE_ORDER,
  DOCTRINES,
  FACTION_ORDER,
  FACTIONS,
  FLEET_ORDERS,
  FORT_TIERS,
  ISLAND_TRAITS,
  ISLANDS,
  LEVELS,
  SCALE,
  SHIP_CLASSES,
  SHIP_ORDER,
  TOLL_POLICIES,
  WORLD_H,
  WORLD_W,
  type DistrictKind,
  type MurakeepLevel,
} from './config';
import { t } from './i18n';
import {
  assignFleet,
  bribeRivalIsland,
  buildOrUpgradeDistrict,
  buyDoctrine,
  canBribeRivalIsland,
  canClaimIsland,
  canCommissionShip,
  canStartBiddingWar,
  claimIsland,
  commissionShip,
  counterOffer,
  createGame,
  cycleFleetOrder,
  getAdvisorTip,
  getBoardLeverageBreakdown,
  getBribeCost,
  getClaimCost,
  getDistrictCost,
  getDoctrineCost,
  getFleetPower,
  getFortUpgradeCost,
  getIsland,
  getIslandDef,
  getIslandDefense,
  getMaxShipyardLevel,
  getNavalCap,
  getPlayerIslands,
  getShipCost,
  getStandingTier,
  hasDoctrine,
  isIslandReachable,
  isTollLockedFair,
  projectSeason,
  repairFleet,
  seasonYear,
  setTollPolicy,
  signPact,
  startBiddingWar,
  startSeasonResolution,
  stayIndependent,
  stepGame,
  upgradeFort,
  victoryTitle,
  type GameState,
} from './rules';
import { playEvents } from './sfx';

type DeskTab = 'island' | 'fleets' | 'policy';
type FleetSubTab = 'squadrons' | 'build' | 'doctrines';

interface CouncilSpeech {
  readonly who: string;
  readonly quote: string;
}

const canvas = canvasById('game');
const ctx = context2d(canvas);
canvas.width = WORLD_W * SCALE;
canvas.height = WORLD_H * SCALE;
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

const muteBtn = buttonById('mute');
const pauseBtn = buttonById('pause');
const speedBtn = buttonById('speed-btn');
muteButton(muteBtn);

const seasonLbl = byId('season-lbl');
const yearLbl = byId('year-lbl');
const livesLbl = byId('lives-lbl');
const monVal = byId('mon-val');
const monDelta = byId('mon-delta');
const trustVal = byId('trust-val');
const advisorBar = buttonById('advisor-bar');
const advisorPicSlot = byId('advisor-pic-slot');
const advisorBadge = byId('advisor-badge');
const advisorText = byId('advisor-text');
const fleetsTabBtn = buttonById('fleets-tab-btn');
const tabBody = byId('tab-body');
const councilBtn = buttonById('council-btn');
const sailBtn = buttonById('sail-btn');

const titleOverlay = byId('title');
const titleCast = byId('title-cast');
const houseGrid = byId('house-grid');
const chronicleOverlay = byId('chronicle');
const chronicleGrid = byId('chronicle-grid');
const councilOverlay = byId('council');
const hallStage = byId('hall-stage');
const stageActors = byId('stage-actors');
const hallSpeech = byId('hall-speech');
const standingStrip = byId('standing-strip');
const envoySwitcher = byId('envoy-switcher');
const councilGrid = byId('council-grid');
const indepBtn = buttonById('indep-btn');
const pausedOverlay = byId('paused');
const overOverlay = byId('over');
const overTitle = byId('over-title');
const overSub = byId('over-sub');
const overStats = byId('over-stats');

hallStage.style.backgroundImage = `url(${ART_REFS.councilSrc})`;

let currentLevel: MurakeepLevel = LEVELS[0];
let state: GameState = createGame(currentLevel);
let activeTab: DeskTab = 'island';
let fleetSubTab: FleetSubTab = 'squadrons';
let previewDistrict: Exclude<DistrictKind, 'none'> = 'sekisho';
let focusedEnvoyIdx = 0;
let lastCouncilSpeech: CouncilSpeech | null = null;
let inRun = false;
let reported = false;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined && className !== '') node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function add(parent: Node, ...kids: Node[]): void {
  for (const kid of kids) parent.appendChild(kid);
}

function flushEvents(): void {
  if (state.events.length === 0) return;
  playEvents(state.events);
  state.events = [];
}

function renderCastPortrait(idx: 0 | 1 | 2 | 3, className: string): HTMLCanvasElement {
  const c = el('canvas', className);
  c.width = 96;
  c.height = 96;
  const draw = (): void => {
    const g = c.getContext('2d');
    if (!g) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 96, 96);
    if (ART_REFS.cast.complete && ART_REFS.cast.naturalWidth > 0) {
      g.drawImage(ART_REFS.cast, idx * 96, 0, 96, 96, 0, 0, 96, 96);
    }
  };
  if (ART_REFS.cast.complete) draw();
  else ART_REFS.cast.addEventListener('load', draw, { once: true });
  return c;
}

function renderShipIcon(kind: 'kohaya' | 'sekibune' | 'atakebune'): HTMLCanvasElement {
  const c = el('canvas', 'fleet-pic');
  c.width = 64;
  c.height = 64;
  const imgRef = kind === 'sekibune' ? ART_REFS.civ : ART_REFS.ships;
  const idx = kind === 'kohaya' ? 0 : 2;
  const draw = (): void => {
    const g = c.getContext('2d');
    if (!g) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 64, 64);
    if (imgRef.complete && imgRef.naturalWidth > 0) {
      g.drawImage(imgRef, idx * 64, 0, 64, 64, 0, 0, 64, 64);
    }
  };
  if (imgRef.complete) draw();
  else imgRef.addEventListener('load', draw, { once: true });
  return c;
}

// Mount static Title Cast, Advisor Portrait (Ariel & Arielle), House cards, and Chronicle
for (const i of [0, 1, 2, 3] as const) {
  add(titleCast, renderCastPortrait(i, 'cast-pic'));
}
add(advisorPicSlot, renderCastPortrait(3, 'adv-pic'));

const HOUSE_PLAY: readonly [string, string][] = [
  ['▶ PLAY NOSHIMA', 'Recommended • Diplomats & Tolls (10 Seasons)'],
  ['INNOSHIMA', 'Shipbuilders • 12 Seasons'],
  ['KURUSHIMA', 'Raiders • 12 Seasons'],
];
LEVELS.forEach((lv, idx) => {
  const btn = el('button', 'lvl');
  btn.type = 'button';
  btn.dataset.level = String(idx);
  const copy = HOUSE_PLAY[idx];
  add(
    btn,
    el('span', 'lvl-name', copy ? copy[0] : t(lv.n)),
    el('span', 'lvl-perk', copy ? copy[1] : t(lv.perkShort)),
  );
  btn.addEventListener('click', () => {
    startRun(lv);
  });
  add(houseGrid, btn);
});

for (const entry of CHRONICLE) {
  const card = el('div', 'chron-card');
  add(
    card,
    el('div', 'chron-year', entry.year),
    el('div', 'chron-h', t(entry.heading)),
    el('div', 'chron-p', t(entry.body)),
  );
  add(chronicleGrid, card);
}

const pause = createPause({
  button: pauseBtn,
  overlay: pausedOverlay,
  resume: buttonById('resume-btn'),
  leave: buttonById('quit-btn'),
  canPause: () => inRun && (state.phase === 'planning' || state.phase === 'resolving'),
});

function selectIsland(id: number): void {
  state.selectedIslandId = ((id % ISLANDS.length) + ISLANDS.length) % ISLANDS.length;
  const isl = getIsland(state, state.selectedIslandId);
  if (isl && isl.district !== 'none') {
    previewDistrict = isl.district;
  }
  syncAll();
}

function renderIslandTab(): void {
  const isl = getIsland(state, state.selectedIslandId);
  const def = getIslandDef(state.selectedIslandId);
  if (!isl || !def) return;

  const trait = ISLAND_TRAITS[isl.trait];
  const planning = state.phase === 'planning';
  const stationed = state.fleets.filter((f) => f.islandId === isl.id);

  // Header with thumb-friendly Prev / Next island switcher (never have to hunt tiny dots on phone!)
  const head = el('div', 'insp-head');
  const nav = el('div', 'insp-nav');
  const prevBtn = el('button', 'nav-arrow', '◀');
  prevBtn.type = 'button';
  prevBtn.title = 'Previous island';
  prevBtn.addEventListener('click', () => {
    selectIsland(state.selectedIslandId - 1);
  });
  const nextBtn = el('button', 'nav-arrow', '▶');
  nextBtn.type = 'button';
  nextBtn.title = 'Next island';
  nextBtn.addEventListener('click', () => {
    selectIsland(state.selectedIslandId + 1);
  });

  const tWrap = el('div', 'insp-title-wrap');
  const subText =
    isl.owner === 'player'
      ? `${t(trait.label)} • Def ${String(getIslandDefense(state, isl.id))} • Fort Lv${String(isl.fortLevel)}`
      : `${t(trait.label)} (${t(trait.short)})`;
  add(tWrap, el('div', 'insp-title', `${def.name} ${def.kanji}`), el('div', 'insp-sub', subText));
  add(nav, prevBtn, tWrap, nextBtn);
  add(
    head,
    nav,
    el(
      'span',
      `owner-tag ${isl.owner}`,
      isl.owner === 'player' ? t('YOURS') : isl.owner === 'rival' ? t('RIVAL') : t('NEUTRAL'),
    ),
  );
  add(tabBody, head);

  if (isl.owner === 'neutral') {
    const cost = getClaimCost(state, isl.id);
    const reachable = isIslandReachable(state, isl.id);
    const claimBtn = el('button', 'cta-btn primary');
    claimBtn.type = 'button';
    add(
      claimBtn,
      el('span', '', reachable ? `⚑ Claim ${def.name} & Build Fort` : t('NEED ADJACENT OR FLEET')),
      el('span', 'cta-price', `${String(cost)}文`),
    );
    claimBtn.disabled = !canClaimIsland(state, isl.id);
    claimBtn.addEventListener('click', () => {
      if (claimIsland(state, isl.id)) {
        flushEvents();
        syncAll();
      }
    });
    add(tabBody, claimBtn);
  } else if (isl.owner === 'rival') {
    const assaultPower = stationed
      .filter((f) => f.order === 'claim')
      .reduce((sum, f) => sum + getFleetPower(state, f, false), 0);
    const bribeCost = getBribeCost(state, isl.id);
    const bribeBtn = el('button', 'cta-btn diplo');
    bribeBtn.type = 'button';
    add(
      bribeBtn,
      el(
        'span',
        '',
        `💰 Bribe Garrison (Pwr ${String(isl.rivalPower)} • Assault ${String(assaultPower)})`,
      ),
      el('span', 'cta-price', `${String(bribeCost)}文`),
    );
    bribeBtn.disabled = !canBribeRivalIsland(state, isl.id);
    bribeBtn.addEventListener('click', () => {
      if (bribeRivalIsland(state, isl.id)) {
        flushEvents();
        syncAll();
      }
    });
    add(tabBody, bribeBtn);
  } else {
    // Player Island: Fort Upgrade CTA + Compact 1-Row District Picker + Single Build Bar!
    const fortCost = getFortUpgradeCost(state, isl.id);
    if (fortCost !== null && isl.fortLevel !== 3) {
      const nextTier = FORT_TIERS[isl.fortLevel];
      const upgBtn = el('button', 'cta-btn primary');
      upgBtn.type = 'button';
      add(
        upgBtn,
        el('span', '', `▲ Fort Lv${String(isl.fortLevel + 1)}: ${t(nextTier.name)}`),
        el('span', 'cta-price', `${String(fortCost)}文`),
      );
      upgBtn.disabled = !planning || state.mon < fortCost;
      upgBtn.addEventListener('click', () => {
        if (upgradeFort(state, isl.id)) {
          flushEvents();
          syncAll();
        }
      });
      add(tabBody, upgBtn);
    }

    // 4-icon horizontal district selector (fits cleanly in 1 row!)
    const picker = el('div', 'dist-picker');
    for (const kind of DISTRICT_ORDER) {
      const spec = DISTRICTS[kind];
      const isBuilt = isl.district === kind;
      const isSel = previewDistrict === kind;
      const chip = el('button', `dist-chip${isBuilt ? ' built' : ''}${isSel ? ' selected' : ''}`);
      chip.type = 'button';
      add(
        chip,
        el('span', 'dk', `${spec.kanji}${isBuilt ? ` L${String(isl.districtLevel)}` : ''}`),
        el('span', 'dn', t(spec.short)),
      );
      chip.addEventListener('click', () => {
        previewDistrict = kind;
        renderActiveTab();
      });
      add(picker, chip);
    }
    add(tabBody, picker);

    // Single Detail + Build/Upgrade Bar for the chosen district
    const dSpec = DISTRICTS[previewDistrict];
    const isSame = isl.district === previewDistrict;
    const maxed = isSame && isl.districtLevel >= 2;
    const dCost = getDistrictCost(state, isl.id, previewDistrict);
    const detail = el('div', 'dist-detail');
    const copy = el('div', 'dist-detail-copy');
    const desc = isSame && isl.districtLevel === 1 ? t(dSpec.descLv2) : t(dSpec.descLv1);
    add(
      copy,
      el('strong', '', `${dSpec.title}${isSame ? ` (Lv${String(isl.districtLevel)})` : ''}: `),
      document.createTextNode(desc),
    );
    const buildBtn = el(
      'button',
      'build-pill',
      maxed ? 'MAX' : isSame ? `UPG ${String(dCost ?? 0)}文` : `BUILD ${String(dCost ?? 0)}文`,
    );
    buildBtn.type = 'button';
    buildBtn.disabled = !planning || maxed || dCost === null || state.mon < dCost;
    buildBtn.addEventListener('click', () => {
      if (buildOrUpgradeDistrict(state, isl.id, previewDistrict)) {
        flushEvents();
        syncAll();
      }
    });
    add(detail, copy, buildBtn);
    add(tabBody, detail);
  }

  // Stationed Fleet 1-tap Order Toggle OR 1-tap Move Fleet Here CTA
  if (stationed.length > 0) {
    for (const fl of stationed) {
      const card = el('div', 'fleet-card');
      const sp = SHIP_CLASSES[fl.kind];
      const meta = el('div', 'fleet-meta');
      add(
        meta,
        el(
          'div',
          'fleet-title',
          `${sp.kanji} ${fl.name} (${String(getFleetPower(state, fl))} Pwr)`,
        ),
        el('div', 'fleet-sub', FLEET_ORDERS[fl.order].desc),
      );
      const ordSpec = FLEET_ORDERS[fl.order];
      const ordBtn = el('button', 'pill-btn', `${t(ordSpec.label)} ↻`);
      ordBtn.type = 'button';
      ordBtn.style.borderColor = ordSpec.color;
      ordBtn.style.color = ordSpec.color;
      ordBtn.disabled = !planning;
      ordBtn.addEventListener('click', () => {
        if (cycleFleetOrder(state, fl.id)) {
          flushEvents();
          syncAll();
        }
      });
      add(card, renderShipIcon(fl.kind), meta, ordBtn);
      add(tabBody, card);
    }
  } else {
    const otherFleet = state.fleets[0];
    if (otherFleet) {
      const moveBtn = el('button', 'cta-btn');
      moveBtn.type = 'button';
      add(
        moveBtn,
        el('span', '', `⚓ Deploy ${SHIP_CLASSES[otherFleet.kind].kanji} ${otherFleet.name} here`),
        el('span', 'cta-price', isl.owner === 'player' ? t('DEFEND') : t('EXPAND')),
      );
      moveBtn.disabled = !planning;
      moveBtn.addEventListener('click', () => {
        if (assignFleet(state, otherFleet.id, isl.id)) {
          flushEvents();
          syncAll();
        }
      });
      add(tabBody, moveBtn);
    }
  }
}

function renderFleetsTab(): void {
  const cap = getNavalCap(state);
  const yardLv = getMaxShipyardLevel(state);
  const planning = state.phase === 'planning';

  // Clean 3-way sub-tabs so Squadrons, Build Ships, and Doctrines each fit cleanly above the fold!
  const subBar = el('div', 'sub-tabs');
  const subs: readonly [FleetSubTab, string][] = [
    ['squadrons', `NAVY ${String(state.fleets.length)}/${String(cap)}`],
    ['build', `BUILD (Y${String(yardLv)})`],
    ['doctrines', `TECH (${String(state.doctrines.length)}/4)`],
  ];
  for (const [key, lbl] of subs) {
    const b = el('button', fleetSubTab === key ? 'sub-tab active' : 'sub-tab', lbl);
    b.type = 'button';
    b.addEventListener('click', () => {
      fleetSubTab = key;
      renderActiveTab();
    });
    add(subBar, b);
  }
  add(tabBody, subBar);

  if (fleetSubTab === 'squadrons') {
    for (const fl of state.fleets) {
      const card = el('div', 'fleet-card');
      const sp = SHIP_CLASSES[fl.kind];
      const loc = getIslandDef(fl.islandId)?.name ?? 'Noshima';
      const meta = el('div', 'fleet-meta');
      add(
        meta,
        el('div', 'fleet-title', `${sp.kanji} ${fl.name} • ${String(getFleetPower(state, fl))}P`),
        el('div', 'fleet-sub', `At ${loc} • HP ${String(fl.hp)}/${String(fl.maxHp)}`),
      );
      const btns = el('div', 'fleet-btns');
      const ordSpec = FLEET_ORDERS[fl.order];
      const ordBtn = el('button', 'pill-btn', `${t(ordSpec.label)} ↻`);
      ordBtn.type = 'button';
      ordBtn.style.borderColor = ordSpec.color;
      ordBtn.style.color = ordSpec.color;
      ordBtn.disabled = !planning;
      ordBtn.addEventListener('click', () => {
        if (cycleFleetOrder(state, fl.id)) {
          flushEvents();
          syncAll();
        }
      });
      add(btns, ordBtn);

      if (fl.hp < fl.maxHp) {
        const rBtn = el('button', 'pill-btn gold', 'FIX');
        rBtn.type = 'button';
        rBtn.disabled = !planning;
        rBtn.addEventListener('click', () => {
          if (repairFleet(state, fl.id)) {
            flushEvents();
            syncAll();
          }
        });
        add(btns, rBtn);
      } else {
        // 1-tap Move cycles destination across islands cleanly!
        const nextIslId =
          fl.islandId !== state.selectedIslandId
            ? state.selectedIslandId
            : (fl.islandId + 1) % ISLANDS.length;
        const targetShort = (getIslandDef(nextIslId)?.name ?? 'Next').split(' ')[0] ?? 'Move';
        const mBtn = el('button', 'pill-btn gold', `→${targetShort}`);
        mBtn.type = 'button';
        mBtn.disabled = !planning;
        mBtn.addEventListener('click', () => {
          if (assignFleet(state, fl.id, nextIslId)) {
            flushEvents();
            syncAll();
          }
        });
        add(btns, mBtn);
      }
      add(card, renderShipIcon(fl.kind), meta, btns);
      add(tabBody, card);
    }
  } else if (fleetSubTab === 'build') {
    for (const kind of SHIP_ORDER) {
      const spec = SHIP_CLASSES[kind];
      const cost = getShipCost(state, kind);
      const unlocked = yardLv >= spec.minShipyardLv;
      const card = el('div', 'fleet-card');
      const meta = el('div', 'fleet-meta');
      add(
        meta,
        el('div', 'fleet-title', `${spec.kanji} ${t(spec.name)} (${String(spec.power)}P)`),
        el(
          'div',
          'fleet-sub',
          unlocked
            ? `${t(spec.role)} • -${String(spec.upkeep)}文/turn`
            : `Build a Shipyard Lv${String(spec.minShipyardLv)} to unlock`,
        ),
      );
      const bBtn = el('button', 'pill-btn gold', `${String(cost)}文`);
      bBtn.type = 'button';
      bBtn.disabled = !canCommissionShip(state, kind);
      bBtn.addEventListener('click', () => {
        if (commissionShip(state, kind, state.selectedIslandId)) {
          flushEvents();
          syncAll();
        }
      });
      add(card, renderShipIcon(kind), meta, bBtn);
      add(tabBody, card);
    }
  } else {
    for (const id of DOCTRINE_ORDER) {
      const spec = DOCTRINES[id];
      const owned = hasDoctrine(state, id);
      const cost = getDoctrineCost(state, id);
      const card = el('div', 'fleet-card');
      const meta = el('div', 'fleet-meta');
      add(
        meta,
        el('div', 'fleet-title', `${spec.kanji} ${t(spec.name)}`),
        el('div', 'fleet-sub', t(spec.desc)),
      );
      const btn = el(
        'button',
        owned ? 'pill-btn' : 'pill-btn gold',
        owned ? 'ON' : `${String(cost)}文`,
      );
      btn.type = 'button';
      btn.disabled = owned || !planning || state.mon < cost;
      btn.addEventListener('click', () => {
        if (buyDoctrine(state, id)) {
          flushEvents();
          syncAll();
        }
      });
      add(card, meta, btn);
      add(tabBody, card);
    }
  }
}

function renderPolicyTab(): void {
  const proj = projectSeason(state);
  const fairLocked = isTollLockedFair(state);
  const planning = state.phase === 'planning';

  const pBtns = el('div', 'policy-btns');
  for (const p of ['fair', 'steep', 'extort'] as const) {
    const btn = el(
      'button',
      state.policy === p ? 'policy-btn active' : 'policy-btn',
      TOLL_POLICIES[p].label,
    );
    btn.type = 'button';
    btn.dataset.policy = p;
    btn.disabled = !planning || (fairLocked && p !== 'fair');
    btn.addEventListener('click', () => {
      if (setTollPolicy(state, p)) {
        flushEvents();
        syncAll();
      }
    });
    add(pBtns, btn);
  }
  add(tabBody, pBtns);

  const pCard = el('div', 'info-card');
  add(
    pCard,
    el(
      'div',
      '',
      fairLocked
        ? 'Otomo Charter: Fair tolls locked for Nanban trade.'
        : proj.boycottActive
          ? '⚠ BOYCOTT! Raise Trust above 25%.'
          : TOLL_POLICIES[state.policy].desc,
    ),
    el(
      'div',
      '',
      `Event: ${state.currentEvent.title} • ${proj.threatLane.toUpperCase()} Raid ${String(proj.raidPower)} vs Def ${String(proj.laneDefense)} (${proj.raidSafe ? '✓ Safe' : '⚠ Exposed'})`,
    ),
  );
  add(tabBody, pCard);

  const owned = getPlayerIslands(state);
  const strongForts = owned.filter((i) => i.fortLevel >= 2).length;
  const maxStanding = Math.max(...FACTION_ORDER.map((id) => state.factions[id].standing));
  const vCard = el('div', 'info-card');
  const rows: readonly [string, string][] = [
    ['Dominion (6 Isles, 3 Lv2+)', `${String(owned.length)}/6 • ${String(strongForts)}/3`],
    ['Wealth (750文 & 80%★)', `${String(state.mon)}文 • ${String(Math.round(state.trust))}%`],
    ['Kingmaker (75 Stg & 4 Isles)', `${String(maxStanding)}/75 • ${String(owned.length)}/4`],
    ['1588 Edict Survival', `Season ${String(state.season)}/${String(state.level.seasons)}`],
  ];
  for (const [k, v] of rows) {
    const r = el('div', 'vic-row');
    add(r, el('span', '', k), el('strong', '', v));
    add(vCard, r);
  }
  add(tabBody, vCard);
}

function renderActiveTab(): void {
  tabBody.replaceChildren();
  for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'))) {
    btn.classList.toggle('active', btn.dataset.tab === activeTab);
  }
  if (activeTab === 'island') renderIslandTab();
  else if (activeTab === 'fleets') renderFleetsTab();
  else renderPolicyTab();
}

function defaultCouncilSpeech(): CouncilSpeech {
  const focus = state.envoyOffers[focusedEnvoyIdx] ?? state.envoyOffers.find((o) => !o.walkedOut);
  if (focus) {
    const spec = FACTIONS[focus.factionId];
    return {
      who: `${spec.name} • ${spec.motto}`,
      quote: focus.walkedOut ? spec.quoteWalk : focus.sweetened ? spec.quoteSweet : spec.quoteOpen,
    };
  }
  return {
    who: 'Ariel & Arielle • Noshima Advisors',
    quote:
      state.activePact !== null
        ? `“Our treaty with ${FACTIONS[state.activePact.factionId].name} holds for ${String(state.activePact.seasonsLeft)} more seasons.”`
        : '“The audience hall is quiet until next season’s sails arrive.”',
  };
}

function renderCouncil(): void {
  if (focusedEnvoyIdx >= state.envoyOffers.length) focusedEnvoyIdx = 0;

  // 1. Scenic Tatami Hall Stage Actors (flanking left & right of the open moonlit Seto bay!)
  stageActors.replaceChildren();
  if (state.envoyOffers.length > 0) {
    state.envoyOffers.forEach((offer, idx) => {
      const spec = FACTIONS[offer.factionId];
      const seat = el(
        'button',
        `actor-seat${idx === focusedEnvoyIdx ? ' focused' : ''}${offer.sweetened ? ' sweet' : ''}${offer.walkedOut ? ' walked' : ''}`,
      );
      seat.type = 'button';
      const picBox = el('div', 'actor-pic-box');
      const seal = el('div', 'clan-seal', spec.kanji);
      seal.style.background = spec.color;
      add(picBox, renderCastPortrait(spec.speaker, 'actor-pic'), seal);
      const badge = offer.walkedOut
        ? '✕ OUT'
        : offer.isCapstone
          ? '👑 SWORN'
          : offer.sweetened
            ? '★ GRAND'
            : spec.id.toUpperCase();
      add(seat, picBox, el('span', 'actor-plate', badge));
      seat.addEventListener('click', () => {
        focusedEnvoyIdx = idx;
        lastCouncilSpeech = null;
        renderCouncil();
      });
      add(stageActors, seat);
    });
  } else {
    const seat = el('div', 'actor-seat focused');
    const picBox = el('div', 'actor-pic-box');
    add(picBox, renderCastPortrait(3, 'actor-pic'));
    add(seat, picBox, el('span', 'actor-plate', 'ADVISORS'));
    add(stageActors, seat);
  }

  // 2. Live Sengoku Speech Caption across bottom of balcony
  const speech = lastCouncilSpeech ?? defaultCouncilSpeech();
  hallSpeech.replaceChildren();
  add(hallSpeech, el('div', 'speech-who', speech.who), el('div', 'speech-quote', speech.quote));

  // 3. Slim 4-Clan Standing Strip
  standingStrip.replaceChildren();
  for (const fid of FACTION_ORDER) {
    const spec = FACTIONS[fid];
    const fst = state.factions[fid];
    const chip = el('div', 'st-chip');
    const mon = el('span', 'st-mon');
    const dot = el('span', 'st-dot');
    dot.style.background = spec.color;
    add(mon, dot, el('span', '', spec.kanji));
    const val = el(
      'span',
      fst.standing < 0 ? 'st-val neg' : 'st-val',
      `${fst.standing >= 0 ? '+' : ''}${String(fst.standing)}`,
    );
    add(chip, mon, val);
    add(standingStrip, chip);
  }

  // 4. Mobile Envoy Tab Switcher (hidden on desktop where both scrolls sit side-by-side)
  envoySwitcher.replaceChildren();
  state.envoyOffers.forEach((offer, idx) => {
    const spec = FACTIONS[offer.factionId];
    const tab = el(
      'button',
      idx === focusedEnvoyIdx ? 'envoy-tab active' : 'envoy-tab',
      `${spec.kanji} ${spec.name.split(' ')[0] ?? spec.name}${offer.walkedOut ? ' ✕' : offer.sweetened ? ' ★' : ''}`,
    );
    tab.type = 'button';
    tab.addEventListener('click', () => {
      focusedEnvoyIdx = idx;
      lastCouncilSpeech = null;
      renderCouncil();
    });
    add(envoySwitcher, tab);
  });

  // 5. Envoy Offer Scrolls
  councilGrid.replaceChildren();
  const canBid = canStartBiddingWar(state);
  const mult = state.level.id === 'noshima' ? 2 : 1;
  indepBtn.textContent = `${t('STAY INDEPENDENT')} (+${String(25 * mult)}文 • +${String(6 * mult)}★)`;
  indepBtn.disabled = state.phase !== 'planning' || state.envoyOffers.length === 0;

  state.envoyOffers.forEach((offer, idx) => {
    const spec = FACTIONS[offer.factionId];
    const fst = state.factions[offer.factionId];
    const lev = getBoardLeverageBreakdown(state, offer.factionId);
    const hiddenOnMob = idx !== focusedEnvoyIdx ? ' mob-hidden' : '';
    const cardCls = `pact-card${offer.isCapstone ? ' capstone' : offer.sweetened ? ' sweet' : ''}${offer.walkedOut ? ' walked' : ''}${hiddenOnMob}`;
    const card = el('div', cardCls);

    if (offer.walkedOut) {
      add(card, el('div', 'stamp-badge walked', '✕ STORMED OUT'));
    } else if (offer.isCapstone) {
      add(card, el('div', 'stamp-badge capstone', '👑 SWORN'));
    } else if (offer.sweetened) {
      add(card, el('div', 'stamp-badge sweet', '★ GRAND TERMS'));
    }

    add(
      card,
      el('div', 'pact-clan', `${spec.kanji} ${spec.name}`),
      el(
        'div',
        'pact-sub',
        offer.isCapstone
          ? `★ ${spec.capstoneTitle}`
          : `${spec.envoyTitle} • ${t(getStandingTier(fst.standing))}`,
      ),
    );

    const levWrap = el('div', 'lev-wrap');
    const levLabel = el('div', 'lev-label');
    add(
      levLabel,
      el('span', '', `Leverage: ${lev.reason}`),
      el('span', '', `${String(lev.chance)}%`),
    );
    const levTrack = el('div', 'lev-track');
    const levFill = el('div', 'lev-fill');
    levFill.style.width = `${String(lev.chance)}%`;
    add(levTrack, levFill);
    add(levWrap, levLabel, levTrack);

    const perkText = offer.isCapstone
      ? `✓ ${spec.capstoneSummary}`
      : offer.sweetened
        ? `★ ${spec.sweetSummary}`
        : `✓ ${spec.perkSummary}`;
    const catchText = offer.walkedOut
      ? '✕ This envoy stormed out of Noshima Hall!'
      : `▲ ${spec.catchSummary}`;

    const actions = el('div', 'pact-actions');
    const counterBtn = el(
      'button',
      'pact-btn haggle',
      offer.isCapstone
        ? 'SWORN'
        : offer.sweetened
          ? 'SWEETENED!'
          : `${t('COUNTER')} ${String(lev.chance)}%`,
    );
    counterBtn.type = 'button';
    counterBtn.disabled =
      state.phase !== 'planning' || offer.sweetened || offer.walkedOut || offer.isCapstone;
    counterBtn.addEventListener('click', () => {
      focusedEnvoyIdx = idx;
      const res = counterOffer(state, offer.factionId);
      if (res === 'sweetened') {
        lastCouncilSpeech = {
          who: `${spec.name} • Terms Sweetened!`,
          quote: spec.quoteSweet,
        };
      } else if (res === 'walked') {
        lastCouncilSpeech = {
          who: `${spec.name} • Walked Out (-8 Standing)`,
          quote: spec.quoteWalk,
        };
      }
      flushEvents();
      syncAll();
      renderCouncil();
    });

    const signBtn = el(
      'button',
      'pact-btn sign',
      offer.isCapstone ? t('CLAIM CHARTER') : t('SIGN PACT'),
    );
    signBtn.type = 'button';
    const cost = offer.isCapstone ? 0 : offer.sweetened ? spec.sweetMon : spec.baseMon;
    const cantAfford = cost < 0 && state.mon < -cost;
    signBtn.disabled = state.phase !== 'planning' || offer.walkedOut || cantAfford;
    signBtn.addEventListener('click', () => {
      if (signPact(state, offer.factionId)) {
        lastCouncilSpeech = null;
        flushEvents();
        councilOverlay.hidden = true;
        syncAll();
      }
    });
    add(actions, counterBtn, signBtn);

    if (canBid && !offer.sweetened && !offer.walkedOut && !offer.isCapstone) {
      const other = state.envoyOffers.find((o) => o.factionId !== offer.factionId && !o.walkedOut);
      const otherName = other ? (FACTIONS[other.factionId].name.split(' ')[0] ?? 'Rival') : 'Rival';
      const bidBtn = el('button', 'pact-btn bid', `⚔ BIDDING WAR — Grand Terms (${otherName} -18)`);
      bidBtn.type = 'button';
      bidBtn.addEventListener('click', () => {
        focusedEnvoyIdx = idx;
        if (startBiddingWar(state, offer.factionId)) {
          lastCouncilSpeech = {
            who: `${spec.name} • Bidding War Won! (${otherName} furious!)`,
            quote: spec.quoteBidWin,
          };
          flushEvents();
          syncAll();
          renderCouncil();
        }
      });
      add(actions, bidBtn);
    }

    add(
      card,
      levWrap,
      el('div', 'pact-perk', perkText),
      el('div', 'pact-catch', catchText),
      actions,
    );
    add(councilGrid, card);
  });
}

function syncRail(): void {
  const proj = projectSeason(state);
  const tip = getAdvisorTip(state);

  seasonLbl.textContent = `S${String(state.season)}/${String(state.level.seasons)}`;
  yearLbl.textContent = String(seasonYear(state));
  livesLbl.textContent = `♥${String(state.lives)}`;
  monVal.textContent = `${String(state.mon)}文`;
  monDelta.textContent = `${proj.netMon >= 0 ? '+' : ''}${String(proj.netMon)}`;
  monDelta.className = proj.netMon < 0 ? 'd neg' : 'd';
  trustVal.textContent = `★${String(Math.round(state.trust))}%`;

  fleetsTabBtn.textContent = `FLEETS ${String(state.fleets.length)}/${String(getNavalCap(state))}`;

  advisorBadge.textContent = tip.badge;
  advisorText.textContent = tip.text;
  advisorBar.classList.toggle('urgent', tip.focus === 'defend');

  if (state.envoyOffers.length > 0 && state.phase === 'planning') {
    councilBtn.textContent = `📜 BARGAIN (${String(state.envoyOffers.length)})`;
    councilBtn.className = 'big-btn envoy';
  } else {
    councilBtn.textContent = `📜 ${t('COUNCIL')}`;
    councilBtn.className = 'big-btn';
  }

  speedBtn.textContent = state.speedMult === 2 ? '2x' : '1x';
  speedBtn.classList.toggle('active', state.speedMult === 2);

  if (state.phase === 'resolving') {
    sailBtn.textContent = t('SAILING...');
    sailBtn.className = 'big-btn';
    sailBtn.disabled = true;
  } else {
    sailBtn.textContent = `⛵ ${t('SAIL')} S${String(state.season)}`;
    sailBtn.className = tip.focus === 'sail' ? 'big-btn glow' : 'big-btn';
    sailBtn.disabled = state.phase !== 'planning';
  }
}

function syncAll(): void {
  syncRail();
  renderActiveTab();
}

function showEndScreen(): void {
  if (!reported) {
    reported = true;
    reportScore(state.score);
  }
  reportPlaying(false);
  pause.setAvailable(false);
  if (state.phase === 'won') {
    const vt = victoryTitle(state.victoryKind);
    overTitle.textContent = t(vt.title);
    overSub.textContent = t(vt.subtitle);
  } else {
    overTitle.textContent = t('NOSHIMA FALLS');
    overSub.textContent = t('Rival fleets breached the Sea-Castle. Refit & bargain anew!');
  }

  overStats.replaceChildren();
  const stats: readonly [string, string][] = [
    [t('FINAL SCORE'), String(state.score)],
    [t('ISLANDS HELD'), `${String(getPlayerIslands(state).length)}/8`],
    [t('LIFETIME TRADE'), `${String(state.lifetimeTrade)}文`],
    [t('RAIDS REPELLED'), String(state.raidsRepelled)],
    [t('PACTS / BID WARS'), `${String(state.pactsSigned)} / ${String(state.biddingWars)}`],
    [t('SEA TRUST'), `${String(Math.round(state.trust))}%`],
  ];
  for (const [k, v] of stats) {
    const box = el('div', 'end-stat');
    add(box, el('div', 'k', k), el('div', 'v', v));
    add(overStats, box);
  }
  overOverlay.hidden = false;
}

function startRun(level: MurakeepLevel): void {
  currentLevel = level;
  state = createGame(level);
  activeTab = 'island';
  fleetSubTab = 'squadrons';
  previewDistrict = 'sekisho';
  focusedEnvoyIdx = 0;
  lastCouncilSpeech = null;
  inRun = true;
  reported = false;
  titleOverlay.hidden = true;
  overOverlay.hidden = true;
  chronicleOverlay.hidden = true;
  councilOverlay.hidden = true;
  pause.setAvailable(true);
  reportPlaying(true);
  unlockAudio();
  syncAll();
}

function clientToWorld(clientX: number, clientY: number): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const u = (clientX - rect.left) / Math.max(1, rect.width);
  const v = (clientY - rect.top) / Math.max(1, rect.height);
  return { x: u * WORLD_W, y: v * WORLD_H };
}

canvas.addEventListener('pointerdown', (ev) => {
  if (!inRun || pause.paused) return;
  unlockAudio();
  const pt = clientToWorld(ev.clientX, ev.clientY);
  let bestId = state.selectedIslandId;
  let bestDist = 38; // generous touch hit target for mobile thumbs!
  for (const def of ISLANDS) {
    const d = Math.hypot(def.x - pt.x, def.y - pt.y);
    if (d < bestDist) {
      bestDist = d;
      bestId = def.id;
    }
  }
  activeTab = 'island';
  selectIsland(bestId);
});

for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'))) {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab as DeskTab | undefined;
    if (!tab) return;
    activeTab = tab;
    renderActiveTab();
  });
}

// Clicking the Advisor Bar jumps straight to the recommended move!
advisorBar.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  const tip = getAdvisorTip(state);
  if (tip.targetIslandId !== null) {
    activeTab = 'island';
    selectIsland(tip.targetIslandId);
  } else if (tip.focus === 'bargain') {
    focusedEnvoyIdx = 0;
    lastCouncilSpeech = null;
    renderCouncil();
    councilOverlay.hidden = false;
  } else if (tip.focus === 'fleet' || tip.focus === 'defend') {
    activeTab = 'fleets';
    fleetSubTab = tip.focus === 'fleet' ? 'build' : 'squadrons';
    renderActiveTab();
  } else if (tip.focus === 'sail' && startSeasonResolution(state)) {
    flushEvents();
    syncAll();
  }
});

councilBtn.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  focusedEnvoyIdx = 0;
  lastCouncilSpeech = null;
  renderCouncil();
  councilOverlay.hidden = false;
});
buttonById('council-close').addEventListener('click', () => {
  councilOverlay.hidden = true;
});
indepBtn.addEventListener('click', () => {
  if (stayIndependent(state)) {
    lastCouncilSpeech = null;
    flushEvents();
    councilOverlay.hidden = true;
    syncAll();
  }
});

sailBtn.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  unlockAudio();
  councilOverlay.hidden = true;
  if (startSeasonResolution(state)) {
    flushEvents();
    syncAll();
  }
});

speedBtn.addEventListener('click', () => {
  state.speedMult = state.speedMult === 1 ? 2 : 1;
  syncRail();
});

buttonById('chronicle-btn').addEventListener('click', () => {
  chronicleOverlay.hidden = false;
});
buttonById('pause-chronicle').addEventListener('click', () => {
  chronicleOverlay.hidden = false;
});
buttonById('chronicle-close').addEventListener('click', () => {
  chronicleOverlay.hidden = true;
});
buttonById('again-btn').addEventListener('click', () => {
  startRun(currentLevel);
});
buttonById('menu-btn').addEventListener('click', () => {
  overOverlay.hidden = true;
  titleOverlay.hidden = false;
});

window.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (chronicleOverlay.hidden === false) {
      chronicleOverlay.hidden = true;
      return;
    }
    if (councilOverlay.hidden === false) {
      councilOverlay.hidden = true;
      return;
    }
  }
  if (!inRun) return;
  if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') {
    pause.toggle();
    return;
  }
  if (pause.paused) return;
  if (ev.key === 'b' || ev.key === 'B' || ev.key === 'c' || ev.key === 'C') {
    lastCouncilSpeech = null;
    renderCouncil();
    councilOverlay.hidden = councilOverlay.hidden === false;
  } else if (ev.key === ' ' && councilOverlay.hidden !== false) {
    ev.preventDefault();
    if (startSeasonResolution(state)) {
      flushEvents();
      syncAll();
    }
  } else if (ev.key === 'Tab') {
    ev.preventDefault();
    activeTab = 'island';
    selectIsland(state.selectedIslandId + 1);
  }
});

let lastPhase = state.phase;
let lastSeason = state.season;

syncAll();
startLoop(
  (dt) => {
    if (inRun && !pause.paused) {
      stepGame(state, dt);
      flushEvents();
      if (state.phase !== lastPhase || state.season !== lastSeason) {
        if (state.season !== lastSeason) {
          reportProgress(state.seasonsCleared, state.level.seasons);
          lastCouncilSpeech = null;
        }
        lastPhase = state.phase;
        lastSeason = state.season;
        syncAll();
        if (state.phase === 'won' || state.phase === 'lost') {
          showEndScreen();
        }
      }
    }
  },
  () => {
    drawWorld(ctx, state);
  },
);
