/**
 * Murakeep! main controller: Turn-based Geiyo Islands maritime strategy.
 * Binds the Flow sea-chart canvas, Admiral Strategy Rail, Island/Fleet inspector,
 * Warlord Bargaining & Standing Council, Suigun Admiralty & Doctrines modal, and audio.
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
  type MurakeepLevel,
  type TollPolicy,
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
const livesLbl = byId('lives-lbl');
const monVal = byId('mon-val');
const monDelta = byId('mon-delta');
const trustVal = byId('trust-val');
const trustDelta = byId('trust-delta');
const trustFill = byId('trust-fill');
const pactTag = byId('pact-tag');
const policyDesc = byId('policy-desc');
const councilBtn = buttonById('council-btn');
const admiraltyBtn = buttonById('admiralty-btn');
const inspectorEl = byId('inspector');
const cycleBtn = buttonById('cycle-btn');
const sailBtn = buttonById('sail-btn');

const titleOverlay = byId('title');
const titleCast = byId('title-cast');
const houseGrid = byId('house-grid');
const chronicleOverlay = byId('chronicle');
const chronicleGrid = byId('chronicle-grid');
const councilOverlay = byId('council');
const councilSub = byId('council-sub');
const standingStrip = byId('standing-strip');
const councilGrid = byId('council-grid');
const indepBtn = buttonById('indep-btn');
const admiraltyOverlay = byId('admiralty');
const admSub = byId('adm-sub');
const admGrid = byId('adm-grid');
const pausedOverlay = byId('paused');
const overOverlay = byId('over');
const overTitle = byId('over-title');
const overSub = byId('over-sub');
const overStats = byId('over-stats');

let currentLevel: MurakeepLevel = LEVELS[0];
let state: GameState = createGame(currentLevel);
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
  const c = el('canvas', 'ship-pic');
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

for (const i of [0, 1, 2, 3] as const) {
  add(titleCast, renderCastPortrait(i, 'cast-pic'));
}

LEVELS.forEach((lv, idx) => {
  const btn = el('button', 'lvl');
  btn.type = 'button';
  btn.dataset.level = String(idx);
  add(
    btn,
    el('span', 'lvl-name', t(lv.n)),
    el('span', 'lvl-meta', `${String(lv.seasons)} ${t('SEASONS')} • ${String(lv.startMon)}文`),
    el('span', 'lvl-perk', t(lv.perkShort)),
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

function syncInspector(): void {
  inspectorEl.replaceChildren();
  const isl = getIsland(state, state.selectedIslandId);
  const def = getIslandDef(state.selectedIslandId);
  if (!isl || !def) return;

  const trait = ISLAND_TRAITS[isl.trait];
  const head = el('div', 'insp-head');
  add(head, el('span', 'insp-title', `${def.name} ${def.kanji}`));
  const ownerBadge = el(
    'span',
    `owner-tag ${isl.owner}`,
    isl.owner === 'player' ? t('YOURS') : isl.owner === 'rival' ? t('RIVAL') : t('NEUTRAL'),
  );
  add(head, ownerBadge);
  add(inspectorEl, head);

  const traitBar = el('div', 'trait-bar');
  traitBar.style.borderLeftColor = trait.color;
  add(traitBar, el('span', '', t(trait.label)), el('span', '', t(trait.short)));
  add(inspectorEl, traitBar);

  const stationed = state.fleets.filter((f) => f.islandId === isl.id);
  const planning = state.phase === 'planning';

  if (isl.owner === 'neutral') {
    const cost = getClaimCost(state, isl.id);
    const reachable = isIslandReachable(state, isl.id);
    add(
      inspectorEl,
      el(
        'div',
        'insp-stats',
        `${t('BASE YIELD')} +${String(def.baseYield)}文 • ${t('LANES')}: ${def.lanes.join('/').toUpperCase()}`,
      ),
    );
    const claimBtn = el('button', 'act-btn primary');
    claimBtn.type = 'button';
    add(
      claimBtn,
      el('span', '', reachable ? t('CLAIM & BUILD FORT') : t('NEED ADJACENT OR FLEET')),
      el('span', '', `${String(cost)}文`),
    );
    claimBtn.disabled = !canClaimIsland(state, isl.id);
    claimBtn.addEventListener('click', () => {
      if (claimIsland(state, isl.id)) {
        flushEvents();
        syncAll();
      }
    });
    add(inspectorEl, claimBtn);
  } else if (isl.owner === 'rival') {
    const assaultPower = stationed
      .filter((f) => f.order === 'claim')
      .reduce((sum, f) => sum + getFleetPower(state, f, false), 0);
    add(
      inspectorEl,
      el(
        'div',
        'insp-stats',
        `${t('RIVAL PWR')} ${String(isl.rivalPower)} • ${t('YOUR ASSAULT')} ${String(assaultPower)}`,
      ),
    );
    const bribeCost = getBribeCost(state, isl.id);
    const bribeBtn = el('button', 'act-btn diplo');
    bribeBtn.type = 'button';
    add(bribeBtn, el('span', '', t('BRIBE GARRISON')), el('span', '', `${String(bribeCost)}文`));
    bribeBtn.disabled = !canBribeRivalIsland(state, isl.id);
    bribeBtn.addEventListener('click', () => {
      if (bribeRivalIsland(state, isl.id)) {
        flushEvents();
        syncAll();
      }
    });
    add(inspectorEl, bribeBtn);
  } else {
    const defScore = getIslandDefense(state, isl.id, false);
    const ft = FORT_TIERS[Math.max(0, isl.fortLevel - 1)];
    add(
      inspectorEl,
      el(
        'div',
        'insp-stats',
        `${ft ? t(ft.name) : ''} • ${t('DEF')} ${String(defScore)} • ${def.lanes.join('/').toUpperCase()}`,
      ),
    );

    const fortCost = getFortUpgradeCost(state, isl.id);
    if (fortCost !== null && isl.fortLevel !== 3) {
      const nextTier = FORT_TIERS[isl.fortLevel];
      const upgBtn = el('button', 'act-btn primary');
      upgBtn.type = 'button';
      add(
        upgBtn,
        el('span', '', `▲ ${t('FORT')} LV${String(isl.fortLevel + 1)} (${t(nextTier.name)})`),
        el('span', '', `${String(fortCost)}文`),
      );
      upgBtn.disabled = !planning || state.mon < fortCost;
      upgBtn.addEventListener('click', () => {
        if (upgradeFort(state, isl.id)) {
          flushEvents();
          syncAll();
        }
      });
      add(inspectorEl, upgBtn);
    }

    const dGrid = el('div', 'dist-grid');
    for (const kind of DISTRICT_ORDER) {
      const spec = DISTRICTS[kind];
      const active = isl.district === kind;
      const maxed = active && isl.districtLevel >= 2;
      const cost = getDistrictCost(state, isl.id, kind);
      const btn = el('button', active ? 'dist-btn active' : 'dist-btn');
      btn.type = 'button';
      const top = el('div', 'dist-top');
      add(
        top,
        el(
          'span',
          '',
          `${spec.kanji} ${t(spec.short)}${active ? ` L${String(isl.districtLevel)}` : ''}`,
        ),
        el('span', 'dist-cost', maxed ? 'MAX' : `${String(cost ?? 0)}文`),
      );
      add(
        btn,
        top,
        el(
          'div',
          'dist-sub',
          active && isl.districtLevel === 1 ? t(spec.descLv2) : t(spec.descLv1),
        ),
      );
      btn.disabled = !planning || maxed || cost === null || state.mon < cost;
      btn.addEventListener('click', () => {
        if (buildOrUpgradeDistrict(state, isl.id, kind)) {
          flushEvents();
          syncAll();
        }
      });
      add(dGrid, btn);
    }
    add(inspectorEl, dGrid);
  }

  const fleetSec = el('div', 'fleet-sec');
  const fHead = el('div', 'section-hd');
  add(
    fHead,
    el('span', '', `${t('FLEETS HERE')} (${String(stationed.length)})`),
    el('span', '', t('CLICK ORDER')),
  );
  add(fleetSec, fHead);

  for (const fl of stationed) {
    const row = el('div', 'fleet-row');
    const sp = SHIP_CLASSES[fl.kind];
    const pwr = getFleetPower(state, fl, false);
    add(row, el('span', 'fleet-name', `${sp.kanji} ${fl.name} (${String(pwr)}P)`));
    const ordSpec = FLEET_ORDERS[fl.order];
    const ordBtn = el('button', 'order-pill', t(ordSpec.label));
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
    add(row, ordBtn);
    add(fleetSec, row);
  }

  const otherFleet = state.fleets.find((f) => f.islandId !== isl.id);
  if (otherFleet) {
    const moveBtn = el('button', 'act-btn');
    moveBtn.type = 'button';
    add(
      moveBtn,
      el('span', '', `⚓ ${t('DEPLOY')} ${SHIP_CLASSES[otherFleet.kind].kanji} ${otherFleet.name}`),
      el('span', '', isl.owner === 'player' ? t('DEFEND') : t('EXPAND')),
    );
    moveBtn.disabled = !planning;
    moveBtn.addEventListener('click', () => {
      if (assignFleet(state, otherFleet.id, isl.id)) {
        flushEvents();
        syncAll();
      }
    });
    add(fleetSec, moveBtn);
  }
  add(inspectorEl, fleetSec);
}

function renderCouncil(): void {
  standingStrip.replaceChildren();
  for (const fid of FACTION_ORDER) {
    const spec = FACTIONS[fid];
    const fst = state.factions[fid];
    const card = el('div', 'st-card');
    const top = el('div', 'st-top');
    add(
      top,
      el('span', '', `${spec.kanji} ${spec.id.toUpperCase()}`),
      el('span', '', `${fst.standing >= 0 ? '+' : ''}${String(fst.standing)}`),
    );
    const meter = el('div', 'st-meter');
    const fill = el('div', fst.standing < 0 ? 'st-fill neg' : 'st-fill');
    fill.style.width = `${String(Math.round(((fst.standing + 100) / 200) * 100))}%`;
    add(meter, fill);
    add(card, top, el('div', 'st-tier', t(getStandingTier(fst.standing))), meter);
    add(standingStrip, card);
  }

  councilGrid.replaceChildren();
  const canBid = canStartBiddingWar(state);
  const mult = state.level.id === 'noshima' ? 2 : 1;
  indepBtn.textContent = `${t('STAY INDEPENDENT')} (+${String(25 * mult)}文 • +${String(6 * mult)}★)`;
  indepBtn.disabled = state.phase !== 'planning' || state.envoyOffers.length === 0;

  if (state.envoyOffers.length === 0) {
    councilSub.textContent = state.activePact
      ? `${t('ACTIVE TREATY')}: ${FACTIONS[state.activePact.factionId].name} (${String(state.activePact.seasonsLeft)} ${t('SEASONS LEFT')})`
      : t('Diplomacy settled for this season. Sail to welcome new envoys!');
    return;
  }

  councilSub.textContent = canBid
    ? t('Counter-offer with board leverage, or start a BIDDING WAR between both envoys!')
    : t('Your islands, fleet power & Sea-Trust drive bargaining leverage.');

  for (const offer of state.envoyOffers) {
    const spec = FACTIONS[offer.factionId];
    const fst = state.factions[offer.factionId];
    const lev = getBoardLeverageBreakdown(state, offer.factionId);
    const card = el(
      'div',
      `pact-card${offer.sweetened || offer.isCapstone ? ' sweet' : ''}${offer.walkedOut ? ' walked' : ''}`,
    );

    const head = el('div', 'pact-head');
    const titleBox = el('div');
    add(
      titleBox,
      el('div', 'pact-clan', `${spec.name} ${spec.kanji}`),
      el(
        'div',
        'pact-sub',
        offer.isCapstone
          ? `★ ${t(spec.capstoneTitle)}`
          : `${t(spec.envoyTitle)} • ${t(getStandingTier(fst.standing))}`,
      ),
      el('div', 'pact-lev', `${String(lev.chance)}% ${t('LEVERAGE')} (${t(lev.reason)})`),
    );
    add(head, renderCastPortrait(spec.speaker, 'pact-pic'), titleBox);

    const perkText = offer.isCapstone
      ? t(spec.capstoneSummary)
      : offer.sweetened
        ? `★ ${t(spec.sweetSummary)}`
        : t(spec.perkSummary);
    const catchText = offer.walkedOut
      ? t('Envoy stormed out! Standing dropped.')
      : `⚠ ${t(spec.catchSummary)}`;

    const actions = el('div', 'pact-actions');
    const counterBtn = el(
      'button',
      'pact-btn haggle',
      offer.isCapstone
        ? t('SWORN!')
        : offer.sweetened
          ? t('SWEETENED!')
          : `${t('COUNTER')} ${String(lev.chance)}%`,
    );
    counterBtn.type = 'button';
    counterBtn.disabled =
      state.phase !== 'planning' || offer.sweetened || offer.walkedOut || offer.isCapstone;
    counterBtn.addEventListener('click', () => {
      counterOffer(state, offer.factionId);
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
        flushEvents();
        councilOverlay.hidden = true;
        syncAll();
      }
    });
    add(actions, counterBtn, signBtn);

    if (canBid && !offer.sweetened && !offer.walkedOut && !offer.isCapstone) {
      const bidBtn = el('button', 'pact-btn bid', t('BIDDING WAR (100% / RIVAL -18)'));
      bidBtn.type = 'button';
      bidBtn.style.gridColumn = '1 / -1';
      bidBtn.addEventListener('click', () => {
        if (startBiddingWar(state, offer.factionId)) {
          flushEvents();
          syncAll();
          renderCouncil();
        }
      });
      add(actions, bidBtn);
    }

    add(card, head, el('div', 'pact-perk', perkText), el('div', 'pact-catch', catchText), actions);
    add(councilGrid, card);
  }
}

function renderAdmiralty(): void {
  admGrid.replaceChildren();
  const cap = getNavalCap(state);
  const yardLv = getMaxShipyardLevel(state);
  admSub.textContent = `${t('NAVAL CAP')}: ${String(state.fleets.length)}/${String(cap)} • ${t('MAX SHIPYARD')}: LV${String(yardLv)} • ${t('TREASURY')}: ${String(state.mon)}文`;

  const left = el('div', 'adm-col');
  add(left, el('div', 'adm-hd', t('COMMISSION SUIGUN FLEETS')));
  for (const kind of SHIP_ORDER) {
    const spec = SHIP_CLASSES[kind];
    const cost = getShipCost(state, kind);
    const unlocked = yardLv >= spec.minShipyardLv;
    const card = el('div', 'ship-card');
    const info = el('div', 'card-info');
    add(
      info,
      el(
        'div',
        'card-title',
        `${spec.kanji} ${t(spec.name)} (${String(spec.power)}P • -${String(spec.upkeep)}文/s)`,
      ),
      el(
        'div',
        'card-desc',
        unlocked ? t(spec.role) : `${t('Requires Shipyard')} LV${String(spec.minShipyardLv)}`,
      ),
    );
    const btn = el('button', 'mini-buy', `${String(cost)}文`);
    btn.type = 'button';
    btn.disabled = !canCommissionShip(state, kind);
    btn.addEventListener('click', () => {
      if (commissionShip(state, kind, state.selectedIslandId)) {
        flushEvents();
        syncAll();
        renderAdmiralty();
      }
    });
    add(card, renderShipIcon(kind), info, btn);
    add(left, card);
  }

  const damaged = state.fleets.filter((f) => f.hp < f.maxHp);
  if (damaged.length > 0) {
    add(left, el('div', 'adm-hd', t('DAMAGED SQUADRONS')));
    for (const fl of damaged) {
      const card = el('div', 'ship-card');
      const isl = getIsland(state, fl.islandId);
      const free =
        isl?.owner === 'player' && (isl.district === 'shipyard' || isl.trait === 'harbor');
      const cost = free ? 0 : 18;
      const info = el('div', 'card-info');
      add(
        info,
        el('div', 'card-title', `${SHIP_CLASSES[fl.kind].kanji} ${fl.name}`),
        el(
          'div',
          'card-desc',
          `HP ${String(fl.hp)}/${String(fl.maxHp)} • ${getIslandDef(fl.islandId)?.name ?? ''}`,
        ),
      );
      const rBtn = el('button', 'mini-buy', free ? t('FREE') : `${String(cost)}文`);
      rBtn.type = 'button';
      rBtn.disabled = state.phase !== 'planning' || state.mon < cost;
      rBtn.addEventListener('click', () => {
        if (repairFleet(state, fl.id)) {
          flushEvents();
          syncAll();
          renderAdmiralty();
        }
      });
      add(card, info, rBtn);
      add(left, card);
    }
  }

  const right = el('div', 'adm-col');
  add(right, el('div', 'adm-hd', t('NAVAL DOCTRINES (PERMANENT)')));
  for (const id of DOCTRINE_ORDER) {
    const spec = DOCTRINES[id];
    const owned = hasDoctrine(state, id);
    const cost = getDoctrineCost(state, id);
    const card = el('div', owned ? 'doc-card owned' : 'doc-card');
    const info = el('div', 'card-info');
    add(
      info,
      el('div', 'card-title', `${spec.kanji} ${t(spec.name)}`),
      el('div', 'card-desc', t(spec.desc)),
    );
    const btn = el('button', 'mini-buy', owned ? t('ACTIVE') : `${String(cost)}文`);
    btn.type = 'button';
    btn.disabled = owned || state.phase !== 'planning' || state.mon < cost;
    btn.addEventListener('click', () => {
      if (buyDoctrine(state, id)) {
        flushEvents();
        syncAll();
        renderAdmiralty();
      }
    });
    add(card, info, btn);
    add(right, card);
  }

  add(admGrid, left, right);
}

function syncRail(): void {
  const proj = projectSeason(state);
  const ownedCount = getPlayerIslands(state).length;
  seasonLbl.textContent = `S${String(state.season)}/${String(state.level.seasons)} • ${String(seasonYear(state))}`;
  livesLbl.textContent = `♥${String(state.lives)} • ${String(ownedCount)}/8 ${t('ISLES')}`;
  monVal.textContent = `${String(state.mon)}文`;
  monDelta.textContent = `${proj.netMon >= 0 ? '+' : ''}${String(proj.netMon)}`;
  monDelta.className = proj.netMon < 0 ? 'ledger-delta neg' : 'ledger-delta';

  trustVal.textContent = `${String(Math.round(state.trust))}%`;
  trustDelta.textContent = `${proj.trustDelta >= 0 ? '+' : ''}${String(proj.trustDelta)}★`;
  trustDelta.className = proj.trustDelta < 0 ? 'ledger-delta neg' : 'ledger-delta';
  trustFill.style.width = `${String(Math.round(state.trust))}%`;
  trustFill.className =
    state.trust >= 70 ? 'trust-fill high' : state.trust < 25 ? 'trust-fill low' : 'trust-fill';

  const fairLocked = isTollLockedFair(state);
  pactTag.textContent = state.activePact
    ? `${FACTIONS[state.activePact.factionId].kanji} (${String(state.activePact.seasonsLeft)}S)`
    : t('INDEPENDENT');

  for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>('.policy-btn'))) {
    const p = btn.dataset.policy as TollPolicy | undefined;
    btn.classList.toggle('active', p === state.policy);
    btn.disabled = state.phase !== 'planning' || (fairLocked && p !== 'fair');
  }
  policyDesc.textContent = fairLocked
    ? t('Otomo Charter: Fair tolls locked for Nanban trade.')
    : proj.boycottActive
      ? t('MERCHANT BOYCOTT! Raise Trust above 25%!')
      : t(TOLL_POLICIES[state.policy].desc);

  if (state.envoyOffers.length > 0 && state.phase === 'planning') {
    councilBtn.textContent = `📜 ${t('ENVOYS!')}`;
    councilBtn.className = 'cmd-btn envoy';
  } else {
    councilBtn.textContent = `📜 ${t('COUNCIL')}`;
    councilBtn.className = 'cmd-btn';
  }
  admiraltyBtn.textContent = `⚓ ${t('NAVY')} ${String(state.fleets.length)}/${String(getNavalCap(state))}`;

  speedBtn.textContent = state.speedMult === 2 ? '2x' : '1x';
  speedBtn.classList.toggle('active', state.speedMult === 2);

  if (state.phase === 'resolving') {
    sailBtn.textContent = t('SAILING...');
    sailBtn.disabled = true;
  } else {
    sailBtn.textContent = `${t('SAIL')} S${String(state.season)}`;
    sailBtn.disabled = state.phase !== 'planning';
  }
}

function syncAll(): void {
  syncRail();
  syncInspector();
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
  inRun = true;
  reported = false;
  titleOverlay.hidden = true;
  overOverlay.hidden = true;
  chronicleOverlay.hidden = true;
  councilOverlay.hidden = true;
  admiraltyOverlay.hidden = true;
  pause.setAvailable(true);
  reportPlaying(true);
  unlockAudio();
  syncAll();
}

function clientToWorld(clientX: number, clientY: number): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const isPortrait = window.matchMedia('(orientation: portrait)').matches;
  if (isPortrait) {
    const u = (clientY - rect.top) / Math.max(1, rect.height);
    const v = 1 - (clientX - rect.left) / Math.max(1, rect.width);
    return { x: u * WORLD_W, y: v * WORLD_H };
  }
  const u = (clientX - rect.left) / Math.max(1, rect.width);
  const v = (clientY - rect.top) / Math.max(1, rect.height);
  return { x: u * WORLD_W, y: v * WORLD_H };
}

canvas.addEventListener('pointerdown', (ev) => {
  if (!inRun || pause.paused) return;
  unlockAudio();
  const pt = clientToWorld(ev.clientX, ev.clientY);
  let bestId = state.selectedIslandId;
  let bestDist = 30;
  for (const def of ISLANDS) {
    const d = Math.hypot(def.x - pt.x, def.y - pt.y);
    if (d < bestDist) {
      bestDist = d;
      bestId = def.id;
    }
  }
  state.selectedIslandId = bestId;
  syncInspector();
});

for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>('.policy-btn'))) {
  btn.addEventListener('click', () => {
    if (!inRun || pause.paused) return;
    const p = btn.dataset.policy as TollPolicy | undefined;
    if (p && setTollPolicy(state, p)) {
      flushEvents();
      syncAll();
    }
  });
}

councilBtn.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  admiraltyOverlay.hidden = true;
  renderCouncil();
  councilOverlay.hidden = false;
});
buttonById('council-close').addEventListener('click', () => {
  councilOverlay.hidden = true;
});
indepBtn.addEventListener('click', () => {
  if (stayIndependent(state)) {
    flushEvents();
    councilOverlay.hidden = true;
    syncAll();
  }
});

admiraltyBtn.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  councilOverlay.hidden = true;
  renderAdmiralty();
  admiraltyOverlay.hidden = false;
});
buttonById('adm-close').addEventListener('click', () => {
  admiraltyOverlay.hidden = true;
});

cycleBtn.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  state.selectedIslandId = (state.selectedIslandId + 1) % ISLANDS.length;
  syncInspector();
});

sailBtn.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  unlockAudio();
  councilOverlay.hidden = true;
  admiraltyOverlay.hidden = true;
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
    if (admiraltyOverlay.hidden === false) {
      admiraltyOverlay.hidden = true;
      return;
    }
  }
  if (!inRun) return;
  if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') {
    pause.toggle();
    return;
  }
  if (pause.paused) return;
  if (ev.key === 'c' || ev.key === 'C' || ev.key === 'b' || ev.key === 'B') {
    admiraltyOverlay.hidden = true;
    renderCouncil();
    councilOverlay.hidden = councilOverlay.hidden === false;
  } else if (ev.key === 'a' || ev.key === 'A') {
    councilOverlay.hidden = true;
    renderAdmiralty();
    admiraltyOverlay.hidden = admiraltyOverlay.hidden === false;
  } else if (
    ev.key === ' ' &&
    councilOverlay.hidden !== false &&
    admiraltyOverlay.hidden !== false
  ) {
    ev.preventDefault();
    if (startSeasonResolution(state)) {
      flushEvents();
      syncAll();
    }
  } else if (ev.key === 'Tab') {
    ev.preventDefault();
    state.selectedIslandId = (state.selectedIslandId + 1) % ISLANDS.length;
    syncInspector();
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
