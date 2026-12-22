/**
 * Murakeep! main controller: Responsive, low-clutter turn-based maritime strategy.
 * Features a Sid Meier Advisor Cue, 3 focused Command Desk tabs (ISLAND / FLEETS / TOLLS),
 * and the theatrical candlelit Noshima Audience Hall for Warlord Bargaining & Bidding Wars.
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

interface CouncilSpeech {
  readonly speaker: 0 | 1 | 2 | 3;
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
const livesLbl = byId('lives-lbl');
const monVal = byId('mon-val');
const monDelta = byId('mon-delta');
const trustVal = byId('trust-val');
const trustDelta = byId('trust-delta');
const trustFill = byId('trust-fill');
const advisorBar = buttonById('advisor-bar');
const advisorPicSlot = byId('advisor-pic-slot');
const advisorBadge = byId('advisor-badge');
const advisorText = byId('advisor-text');
const tabBody = byId('tab-body');
const councilBtn = buttonById('council-btn');
const sailBtn = buttonById('sail-btn');

const titleOverlay = byId('title');
const titleCast = byId('title-cast');
const houseGrid = byId('house-grid');
const chronicleOverlay = byId('chronicle');
const chronicleGrid = byId('chronicle-grid');
const councilOverlay = byId('council');
const hallFrame = byId('hall-frame');
const hallSpeech = byId('hall-speech');
const standingStrip = byId('standing-strip');
const councilGrid = byId('council-grid');
const indepBtn = buttonById('indep-btn');
const pactStatusNote = byId('pact-status-note');
const pausedOverlay = byId('paused');
const overOverlay = byId('over');
const overTitle = byId('over-title');
const overSub = byId('over-sub');
const overStats = byId('over-stats');

hallFrame.style.backgroundImage = `url(${ART_REFS.councilSrc})`;

let currentLevel: MurakeepLevel = LEVELS[0];
let state: GameState = createGame(currentLevel);
let activeTab: DeskTab = 'island';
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

// Mount static Title Cast, Advisor Portrait (Ariel & Arielle!), House buttons, and Chronicle
for (const i of [0, 1, 2, 3] as const) {
  add(titleCast, renderCastPortrait(i, 'cast-pic'));
}
add(advisorPicSlot, renderCastPortrait(3, 'adv-pic'));

const HOUSE_TAGS = [
  'Best First Play • 10 Seasons',
  'Shipbuilders • 12 Seasons',
  'Raiders • 12 Seasons',
];
LEVELS.forEach((lv, idx) => {
  const btn = el('button', 'lvl');
  btn.type = 'button';
  btn.dataset.level = String(idx);
  add(
    btn,
    el('span', 'lvl-name', t(lv.n)),
    el('span', 'lvl-tag', HOUSE_TAGS[idx] ?? `${String(lv.seasons)} ${t('SEASONS')}`),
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

function renderIslandTab(): void {
  const isl = getIsland(state, state.selectedIslandId);
  const def = getIslandDef(state.selectedIslandId);
  if (!isl || !def) return;

  const trait = ISLAND_TRAITS[isl.trait];
  const head = el('div', 'insp-head');
  add(head, el('span', 'insp-title', `${def.name} ${def.kanji}`));
  add(
    head,
    el(
      'span',
      `owner-tag ${isl.owner}`,
      isl.owner === 'player' ? t('YOURS') : isl.owner === 'rival' ? t('RIVAL') : t('NEUTRAL'),
    ),
  );
  add(tabBody, head);

  const traitPill = el('div', 'trait-pill');
  traitPill.style.borderLeftColor = trait.color;
  add(traitPill, el('span', '', t(trait.label)), el('span', '', t(trait.short)));
  add(tabBody, traitPill);

  const stationed = state.fleets.filter((f) => f.islandId === isl.id);
  const planning = state.phase === 'planning';

  if (isl.owner === 'neutral') {
    const cost = getClaimCost(state, isl.id);
    const reachable = isIslandReachable(state, isl.id);
    add(
      tabBody,
      el(
        'div',
        'stat-line',
        `+${String(def.baseYield)}文/turn base • Controls ${def.lanes.join(' & ').toUpperCase()} channel`,
      ),
    );
    const claimBtn = el('button', 'act-btn primary');
    claimBtn.type = 'button';
    add(
      claimBtn,
      el('span', '', reachable ? t('CLAIM & BUILD FORT') : t('NEED ADJACENT OR FLEET')),
      el('span', 'act-cost', `${String(cost)}文`),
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
    add(
      tabBody,
      el(
        'div',
        'stat-line',
        `Rival Garrison: ${String(isl.rivalPower)} Power • Your Assault: ${String(assaultPower)}`,
      ),
    );
    const bribeCost = getBribeCost(state, isl.id);
    const bribeBtn = el('button', 'act-btn diplo');
    bribeBtn.type = 'button';
    add(
      bribeBtn,
      el('span', '', t('BRIBE GARRISON')),
      el('span', 'act-cost', `${String(bribeCost)}文`),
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
    const defScore = getIslandDefense(state, isl.id, false);
    const ft = FORT_TIERS[Math.max(0, isl.fortLevel - 1)];
    add(
      tabBody,
      el(
        'div',
        'stat-line',
        `${ft ? t(ft.name) : ''} (Lv${String(isl.fortLevel)}) • Defense ${String(defScore)}`,
      ),
    );

    const fortCost = getFortUpgradeCost(state, isl.id);
    if (fortCost !== null && isl.fortLevel !== 3) {
      const nextTier = FORT_TIERS[isl.fortLevel];
      const upgBtn = el('button', 'act-btn primary');
      upgBtn.type = 'button';
      add(
        upgBtn,
        el('span', '', `▲ Upgrade to ${t(nextTier.name)} (Lv${String(isl.fortLevel + 1)})`),
        el('span', 'act-cost', `${String(fortCost)}文`),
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

    add(tabBody, el('div', 'sec-label', 'ISLAND DISTRICT'));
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
    add(tabBody, dGrid);
  }

  // Stationed squadrons or 1-tap Deploy button
  add(tabBody, el('div', 'sec-label', `${t('FLEETS HERE')} (${String(stationed.length)})`));
  for (const fl of stationed) {
    const row = el('div', 'fleet-card');
    const sp = SHIP_CLASSES[fl.kind];
    const meta = el('div', 'fleet-meta');
    add(
      meta,
      el(
        'div',
        'fleet-title',
        `${sp.kanji} ${fl.name} (${String(getFleetPower(state, fl))} Power)`,
      ),
      el('div', 'fleet-sub', FLEET_ORDERS[fl.order].desc),
    );
    const ordSpec = FLEET_ORDERS[fl.order];
    const ordBtn = el('button', 'pill-btn', t(ordSpec.label));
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
    add(row, renderShipIcon(fl.kind), meta, ordBtn);
    add(tabBody, row);
  }

  const otherFleet = state.fleets.find((f) => f.islandId !== isl.id);
  if (otherFleet) {
    const moveBtn = el('button', 'act-btn');
    moveBtn.type = 'button';
    add(
      moveBtn,
      el('span', '', `⚓ Move ${SHIP_CLASSES[otherFleet.kind].kanji} ${otherFleet.name} here`),
      el('span', 'act-cost', isl.owner === 'player' ? t('DEFEND') : t('EXPAND')),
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

function renderFleetsTab(): void {
  const cap = getNavalCap(state);
  const yardLv = getMaxShipyardLevel(state);
  const planning = state.phase === 'planning';
  const selDef = getIslandDef(state.selectedIslandId);

  add(
    tabBody,
    el(
      'div',
      'stat-line',
      `Active Navy: ${String(state.fleets.length)}/${String(cap)} • Max Shipyard: Lv${String(yardLv)}`,
    ),
  );

  // Active Squadrons
  add(tabBody, el('div', 'sec-label', 'YOUR SQUADRONS (TAP ORDER TO SWITCH)'));
  for (const fl of state.fleets) {
    const card = el('div', 'fleet-card');
    const sp = SHIP_CLASSES[fl.kind];
    const loc = getIslandDef(fl.islandId)?.name ?? 'Noshima';
    const meta = el('div', 'fleet-meta');
    add(
      meta,
      el('div', 'fleet-title', `${sp.kanji} ${fl.name} • ${String(getFleetPower(state, fl))} Pwr`),
      el('div', 'fleet-sub', `At ${loc} • HP ${String(fl.hp)}/${String(fl.maxHp)}`),
    );
    const btns = el('div', 'fleet-btns');
    const ordSpec = FLEET_ORDERS[fl.order];
    const ordBtn = el('button', 'pill-btn', t(ordSpec.label));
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
    } else if (fl.islandId !== state.selectedIslandId && selDef) {
      const mBtn = el('button', 'pill-btn gold', 'SEND');
      mBtn.type = 'button';
      mBtn.title = `Send to ${selDef.name}`;
      mBtn.disabled = !planning;
      mBtn.addEventListener('click', () => {
        if (assignFleet(state, fl.id, state.selectedIslandId)) {
          flushEvents();
          syncAll();
        }
      });
      add(btns, mBtn);
    }
    add(card, renderShipIcon(fl.kind), meta, btns);
    add(tabBody, card);
  }

  // Commission Ships
  add(tabBody, el('div', 'sec-label', 'BUILD NEW SHIPS'));
  for (const kind of SHIP_ORDER) {
    const spec = SHIP_CLASSES[kind];
    const cost = getShipCost(state, kind);
    const unlocked = yardLv >= spec.minShipyardLv;
    const card = el('div', 'fleet-card');
    const meta = el('div', 'fleet-meta');
    add(
      meta,
      el('div', 'fleet-title', `${spec.kanji} ${t(spec.name)} (${String(spec.power)} Pwr)`),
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

  // Permanent Naval Doctrines
  add(tabBody, el('div', 'sec-label', 'NAVAL DOCTRINES (PERMANENT)'));
  const dGrid = el('div', 'dist-grid');
  for (const id of DOCTRINE_ORDER) {
    const spec = DOCTRINES[id];
    const owned = hasDoctrine(state, id);
    const cost = getDoctrineCost(state, id);
    const btn = el('button', owned ? 'dist-btn active' : 'dist-btn');
    btn.type = 'button';
    const top = el('div', 'dist-top');
    add(
      top,
      el('span', '', `${spec.kanji} ${t(spec.name)}`),
      el('span', 'dist-cost', owned ? 'ON' : `${String(cost)}文`),
    );
    add(btn, top, el('div', 'dist-sub', t(spec.desc)));
    btn.disabled = owned || !planning || state.mon < cost;
    btn.addEventListener('click', () => {
      if (buyDoctrine(state, id)) {
        flushEvents();
        syncAll();
      }
    });
    add(dGrid, btn);
  }
  add(tabBody, dGrid);
}

function renderPolicyTab(): void {
  const proj = projectSeason(state);
  const fairLocked = isTollLockedFair(state);
  const planning = state.phase === 'planning';

  add(tabBody, el('div', 'sec-label', 'HOZEN SAIL-TOLL POLICY'));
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
        ? 'Otomo Nanban Charter active: Fair tolls are locked for booming trade.'
        : proj.boycottActive
          ? '⚠ MERCHANT BOYCOTT! Raise Sea-Trust above 25% to restore full trade.'
          : TOLL_POLICIES[state.policy].desc,
    ),
  );
  add(tabBody, pCard);

  // Current Season Forecast
  add(tabBody, el('div', 'sec-label', `SEASON ${String(state.season)} FORECAST`));
  const evCard = el('div', 'info-card');
  add(
    evCard,
    el('strong', '', `${state.currentEvent.title} (${state.tidePhase.toUpperCase()} TIDE)`),
    el('div', '', state.currentEvent.lore),
    el(
      'div',
      '',
      `Threat: ${proj.threatLane.toUpperCase()} Raid ${String(proj.raidPower)} vs Your Defense ${String(proj.laneDefense)} (${proj.raidSafe ? '✓ Safe' : '⚠ Exposed'})`,
    ),
  );
  add(tabBody, evCard);

  // Sid Meier Victory Progress Tracker!
  add(tabBody, el('div', 'sec-label', 'PATHS TO VICTORY'));
  const owned = getPlayerIslands(state);
  const strongForts = owned.filter((i) => i.fortLevel >= 2).length;
  const maxStanding = Math.max(...FACTION_ORDER.map((id) => state.factions[id].standing));
  const vCard = el('div', 'info-card');
  const rows: readonly [string, string][] = [
    [
      'Dominion (6 Isles + 3 Forts Lv2)',
      `${String(owned.length)}/6 Isles • ${String(strongForts)}/3 Forts`,
    ],
    [
      'Wealth (750文 + 80% Trust)',
      `${String(state.mon)}/750文 • ${String(Math.round(state.trust))}% Trust`,
    ],
    [
      'Kingmaker (75 Standing + 4 Isles)',
      `${String(maxStanding)}/75 Standing • ${String(owned.length)}/4`,
    ],
    ['Survive to 1588 Edict', `Season ${String(state.season)}/${String(state.level.seasons)}`],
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
  const first = state.envoyOffers.find((o) => !o.walkedOut);
  if (first) {
    const spec = FACTIONS[first.factionId];
    return {
      speaker: spec.speaker,
      who: `${spec.name} (${spec.motto})`,
      quote: first.sweetened ? spec.quoteSweet : spec.quoteOpen,
    };
  }
  return {
    speaker: 3,
    who: 'Ariel & Arielle • Noshima Advisors',
    quote:
      state.activePact !== null
        ? `“Our treaty with ${FACTIONS[state.activePact.factionId].name} holds for ${String(state.activePact.seasonsLeft)} more seasons. Sail on when ready!”`
        : '“The hall is quiet until next season’s sails arrive. Back to the Geiyo map!”',
  };
}

function renderCouncil(): void {
  // 1. Persistent 4-Clan Standing Strip
  standingStrip.replaceChildren();
  for (const fid of FACTION_ORDER) {
    const spec = FACTIONS[fid];
    const fst = state.factions[fid];
    const card = el('div', 'st-card');
    const top = el('div', 'st-top');
    const mon = el('span', 'st-mon');
    const dot = el('span', 'st-dot');
    dot.style.background = spec.color;
    add(mon, dot, el('span', '', `${spec.kanji} ${spec.id.toUpperCase()}`));
    add(top, mon, el('span', '', `${fst.standing >= 0 ? '+' : ''}${String(fst.standing)}`));
    const meter = el('div', 'st-meter');
    const fill = el('div', fst.standing < 0 ? 'st-fill neg' : 'st-fill');
    fill.style.width = `${String(Math.round(((fst.standing + 100) / 200) * 100))}%`;
    add(meter, fill);
    add(card, top, el('div', 'st-tier', t(getStandingTier(fst.standing))), meter);
    add(standingStrip, card);
  }

  // 2. Live Sengoku Dialogue Stage
  const speech = lastCouncilSpeech ?? defaultCouncilSpeech();
  hallSpeech.replaceChildren();
  const sBody = el('div', 'speech-body');
  add(sBody, el('div', 'speech-who', speech.who), el('div', 'speech-quote', speech.quote));
  add(hallSpeech, renderCastPortrait(speech.speaker, 'speech-pic'), sBody);

  // 3. Two Theatrical Washi/Lacquer Envoy Scrolls
  councilGrid.replaceChildren();
  const canBid = canStartBiddingWar(state);
  const mult = state.level.id === 'noshima' ? 2 : 1;
  indepBtn.textContent = `${t('STAY INDEPENDENT')} (+${String(25 * mult)}文 • +${String(6 * mult)}★)`;
  indepBtn.disabled = state.phase !== 'planning' || state.envoyOffers.length === 0;
  pactStatusNote.textContent = state.activePact
    ? `Active Treaty: ${FACTIONS[state.activePact.factionId].name} (${String(state.activePact.seasonsLeft)} seasons left)`
    : canBid
      ? 'Tip: Use BIDDING WAR to guarantee Grand Terms — at the cost of angering the other clan!'
      : 'Standing ≥ 60 unlocks a faction’s Sworn Grand Charter!';

  for (const offer of state.envoyOffers) {
    const spec = FACTIONS[offer.factionId];
    const fst = state.factions[offer.factionId];
    const lev = getBoardLeverageBreakdown(state, offer.factionId);
    const cardCls = `pact-card${offer.isCapstone ? ' capstone' : offer.sweetened ? ' sweet' : ''}${offer.walkedOut ? ' walked' : ''}`;
    const card = el('div', cardCls);

    // Dramatic ink stamp overlay
    if (offer.walkedOut) {
      add(card, el('div', 'stamp-badge walked', '✕ STORMED OUT'));
    } else if (offer.isCapstone) {
      add(card, el('div', 'stamp-badge capstone', '👑 SWORN CHARTER'));
    } else if (offer.sweetened) {
      add(card, el('div', 'stamp-badge sweet', '★ GRAND TERMS'));
    }

    // Header with big portrait & circular Clan Mon seal
    const head = el('div', 'pact-head');
    const picWrap = el('div', 'pact-pic-wrap');
    const seal = el('div', 'clan-seal', spec.kanji);
    seal.style.background = spec.color;
    add(picWrap, renderCastPortrait(spec.speaker, 'pact-pic'), seal);
    const titleBox = el('div');
    add(
      titleBox,
      el('div', 'pact-clan', spec.name),
      el(
        'div',
        'pact-sub',
        offer.isCapstone
          ? `★ ${spec.capstoneTitle}`
          : `${spec.envoyTitle} • ${t(getStandingTier(fst.standing))}`,
      ),
    );
    add(head, picWrap, titleBox);

    // Visual Leverage Gauge Bar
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
      const res = counterOffer(state, offer.factionId);
      if (res === 'sweetened') {
        lastCouncilSpeech = {
          speaker: spec.speaker,
          who: `${spec.name} • Terms Sweetened!`,
          quote: spec.quoteSweet,
        };
      } else if (res === 'walked') {
        lastCouncilSpeech = {
          speaker: spec.speaker,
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
      const otherName = other ? FACTIONS[other.factionId].name : 'Rival';
      const bidBtn = el(
        'button',
        'pact-btn bid',
        `⚔ BIDDING WAR — Force Grand Terms (${otherName} -18)`,
      );
      bidBtn.type = 'button';
      bidBtn.addEventListener('click', () => {
        if (startBiddingWar(state, offer.factionId)) {
          lastCouncilSpeech = {
            speaker: spec.speaker,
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
      head,
      levWrap,
      el('div', 'pact-perk', perkText),
      el('div', 'pact-catch', catchText),
      actions,
    );
    add(councilGrid, card);
  }
}

function syncRail(): void {
  const proj = projectSeason(state);
  const ownedCount = getPlayerIslands(state).length;
  const tip = getAdvisorTip(state);

  seasonLbl.textContent = `S${String(state.season)}/${String(state.level.seasons)} • ${String(seasonYear(state))}`;
  livesLbl.textContent = `♥ ${String(state.lives)} Castle • ${String(ownedCount)}/8 Islands`;
  monVal.textContent = `${String(state.mon)}文`;
  monDelta.textContent = `${proj.netMon >= 0 ? '+' : ''}${String(proj.netMon)}/turn`;
  monDelta.className = proj.netMon < 0 ? 'res-delta neg' : 'res-delta';

  trustVal.textContent = `${String(Math.round(state.trust))}%`;
  trustDelta.textContent = `${proj.trustDelta >= 0 ? '+' : ''}${String(proj.trustDelta)}★`;
  trustDelta.className = proj.trustDelta < 0 ? 'res-delta neg' : 'res-delta';
  trustFill.style.width = `${String(Math.round(state.trust))}%`;
  trustFill.className =
    state.trust >= 70 ? 'trust-fill high' : state.trust < 25 ? 'trust-fill low' : 'trust-fill';

  // Sid Meier Advisor Whisper
  advisorBadge.textContent = tip.badge;
  advisorText.textContent = tip.text;
  advisorBar.classList.toggle('urgent', tip.focus === 'defend');

  // Bottom Bargaining & Sail CTAs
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
  let bestDist = 30;
  for (const def of ISLANDS) {
    const d = Math.hypot(def.x - pt.x, def.y - pt.y);
    if (d < bestDist) {
      bestDist = d;
      bestId = def.id;
    }
  }
  state.selectedIslandId = bestId;
  activeTab = 'island';
  syncAll();
});

for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'))) {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab as DeskTab | undefined;
    if (!tab) return;
    activeTab = tab;
    renderActiveTab();
  });
}

// Clicking the Advisor Bar jumps straight to the recommended action!
advisorBar.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  const tip = getAdvisorTip(state);
  if (tip.targetIslandId !== null) {
    state.selectedIslandId = tip.targetIslandId;
    activeTab = 'island';
    syncAll();
  } else if (tip.focus === 'bargain') {
    lastCouncilSpeech = null;
    renderCouncil();
    councilOverlay.hidden = false;
  } else if (tip.focus === 'fleet' || tip.focus === 'defend') {
    activeTab = 'fleets';
    renderActiveTab();
  } else if (tip.focus === 'sail' && startSeasonResolution(state)) {
    flushEvents();
    syncAll();
  }
});

councilBtn.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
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
    state.selectedIslandId = (state.selectedIslandId + 1) % ISLANDS.length;
    activeTab = 'island';
    syncAll();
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
