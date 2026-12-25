/**
 * Murakeep! main controller: Polytopia-style full-bleed map + contextual island sheet
 * + card-draft comparison modals (Districts, Tolls, Navy/Tech, Season Briefing)
 * + single Civ VI smart primary CTA + theatrical Noshima Bargaining Hall.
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
  DIPLOMATIC_GIFT_COST,
  DIPLOMATIC_GIFT_STANDING,
  EARLY_WIN_MIN_SEASON,
  WEALTH_TARGET_MON,
  WEALTH_TARGET_TRUST,
  assignFleet,
  bribeRivalIsland,
  buildOrUpgradeDistrict,
  buyDoctrine,
  canBribeRivalIsland,
  canClaimIsland,
  canCommissionShip,
  canSendDiplomaticGift,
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
  getIslandAdjacency,
  getIslandDef,
  getIslandDefense,
  getIslandTurf,
  getMaxShipyardLevel,
  getNavalCap,
  getOverextensionUpkeep,
  getPlayerIslands,
  getRepairCost,
  getShipCost,
  getStandingTier,
  hasDoctrine,
  isIslandReachable,
  toggleGalleonGamble,
  isTollLockedFair,
  projectSeason,
  repairFleet,
  sendDiplomaticGift,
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

type NavySubTab = 'squadrons' | 'build' | 'doctrines';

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

const seasonChip = buttonById('season-chip');
const seasonLbl = byId('season-lbl');
const yearLbl = byId('year-lbl');
const monVal = byId('mon-val');
const monDelta = byId('mon-delta');
const trustChip = buttonById('trust-chip');
const trustVal = byId('trust-val');
const tollLbl = byId('toll-lbl');
const livesLbl = byId('lives-lbl');

const advisorPill = buttonById('advisor-pill');
const advisorPicSlot = byId('advisor-pic-slot');
const advisorBadge = byId('advisor-badge');
const advisorText = byId('advisor-text');
const islandSheet = byId('island-sheet');

const navyBtn = buttonById('navy-btn');
const briefBtn = buttonById('brief-btn');
const skipSailBtn = buttonById('skip-sail-btn');
const smartCta = buttonById('smart-cta');

const titleOverlay = byId('title');
const titleCast = byId('title-cast');
const houseGrid = byId('house-grid');
const districtModal = byId('district-modal');
const districtModalTitle = byId('district-modal-title');
const districtGrid = byId('district-grid');
const tollModal = byId('toll-modal');
const tollNote = byId('toll-note');
const tollGrid = byId('toll-grid');
const navyModal = byId('navy-modal');
const navyModalTitle = byId('navy-modal-title');
const navySubTabs = byId('navy-sub-tabs');
const navyBody = byId('navy-body');
const briefModal = byId('brief-modal');
const briefTitle = byId('brief-title');
const briefCard = byId('brief-card');
const briefVic = byId('brief-vic');
const councilOverlay = byId('council');
const hallStage = byId('hall-stage');
const stageActors = byId('stage-actors');
const hallSpeech = byId('hall-speech');
const standingStrip = byId('standing-strip');
const envoySwitcher = byId('envoy-switcher');
const councilGrid = byId('council-grid');
const hallPrompt = byId('hall-prompt');
const indepBtn = buttonById('indep-btn');
const chronicleOverlay = byId('chronicle');
const chronicleGrid = byId('chronicle-grid');
const pausedOverlay = byId('paused');
const overOverlay = byId('over');
const overTitle = byId('over-title');
const overSub = byId('over-sub');
const overStats = byId('over-stats');
const unlockToast = byId('unlock-toast');
const desktopRail = byId('desktop-rail');
const mobileDeck = byId('mobile-deck');
const howtoModal = byId('howto-modal');
const ledgerModal = byId('ledger-modal');
const ledgerTitle = byId('ledger-title');
const ledgerGrid = byId('ledger-grid');
const ledgerHelp = buttonById('ledger-help');
const ledgerBreakdown = byId('ledger-breakdown');
const briefCrisis = byId('brief-crisis');
const briefGamble = buttonById('brief-gamble');
const briefGambleVal = byId('brief-gamble-val');
const vignetteModal = byId('vignette');
const vigBox = byId('vig-box');
const vigStage = byId('vig-stage');
const vigPicSlot = byId('vig-pic-slot');
const vigTag = byId('vig-tag');
const vigTitle = byId('vig-title');
const vigQuote = byId('vig-quote');
const vigExtras = byId('vig-extras');
const vigContinue = buttonById('vig-continue');
const overEpilogue = byId('over-epilogue');
let vignetteCallback: (() => void) | null = null;
let crisisVignetteShown = false;
const HOWTO_KEY = 'murakeep_howto_seen_v1';
let howtoSeenSession = false;

function hasSeenHowto(): boolean {
  if (howtoSeenSession) return true;
  try {
    return window.localStorage.getItem(HOWTO_KEY) === '1';
  } catch {
    return false;
  }
}

function markHowtoSeen(): void {
  howtoSeenSession = true;
  try {
    window.localStorage.setItem(HOWTO_KEY, '1');
  } catch {
    /* ignore storage errors */
  }
}

hallStage.style.backgroundImage = `url(${ART_REFS.councilSrc})`;

let currentLevel: MurakeepLevel = LEVELS[0];
let state: GameState = createGame(currentLevel);
let sheetOpen = false;
let navySubTab: NavySubTab = 'squadrons';
let focusedEnvoyIdx = 0;
let lastCouncilSpeech: CouncilSpeech | null = null;
let inRun = false;
let reported = false;
const seenUnlocks = new Set<string>();
let navyUnreadDot = false;
let unlockToastTimer = 0;

function showUnlockToast(id: string, msg: string): void {
  if (seenUnlocks.has(id)) return;
  seenUnlocks.add(id);
  unlockToast.textContent = msg;
  unlockToast.hidden = false;
  if (unlockToastTimer !== 0) window.clearTimeout(unlockToastTimer);
  unlockToastTimer = window.setTimeout(() => {
    unlockToast.hidden = true;
    unlockToastTimer = 0;
  }, 4200);
}

function showNotice(msg: string): void {
  unlockToast.textContent = msg;
  unlockToast.hidden = false;
  if (unlockToastTimer !== 0) window.clearTimeout(unlockToastTimer);
  unlockToastTimer = window.setTimeout(() => {
    unlockToast.hidden = true;
    unlockToastTimer = 0;
  }, 2600);
}

function makeHelpToggle(flavorText: string): { btn: HTMLButtonElement; note: HTMLDivElement } {
  const note = el('div', 'flavor-note', flavorText);
  note.hidden = true;
  const btn = el('button', 'help-toggle', '?');
  btn.type = 'button';
  btn.title = 'Details & history';
  btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const opening = note.hidden === true;
    note.hidden = !opening;
    btn.classList.toggle('open', opening);
  });
  return { btn, note };
}

function doctrineChips(id: (typeof DOCTRINE_ORDER)[number]): HTMLSpanElement[] {
  if (id === 'horoku') return [chip('+35% Fleet', 'gold'), chip('+35% Arsenal', 'cyan')];
  if (id === 'matchlock') return [chip('+50% Ironclad', 'red'), chip('Bargain +6%', 'cyan')];
  if (id === 'kashoki') return [chip('+35% Tolls', 'gold'), chip('★+3/turn', 'green')];
  return [chip('-30% Forts', 'green'), chip('DEF +3 all', 'cyan')];
}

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

function chip(text: string, tone: '' | 'gold' | 'cyan' | 'green' | 'red' = ''): HTMLSpanElement {
  return el('span', tone === '' ? 'chip' : `chip ${tone}`, text);
}

function flushEvents(): void {
  if (state.events.length === 0) return;
  playEvents(state.events);
  state.events = [];
}

function anyModalOpen(): boolean {
  return (
    councilOverlay.hidden === false ||
    districtModal.hidden === false ||
    tollModal.hidden === false ||
    navyModal.hidden === false ||
    briefModal.hidden === false ||
    ledgerModal.hidden === false ||
    howtoModal.hidden === false ||
    vignetteModal.hidden === false ||
    chronicleOverlay.hidden === false
  );
}

function closeAllModals(): void {
  councilOverlay.hidden = true;
  districtModal.hidden = true;
  tollModal.hidden = true;
  navyModal.hidden = true;
  briefModal.hidden = true;
  ledgerModal.hidden = true;
  howtoModal.hidden = true;
  vignetteModal.hidden = true;
  chronicleOverlay.hidden = true;
}

function showVignette(opts: {
  speaker: 0 | 1 | 2 | 3;
  tag: string;
  title: string;
  quote: string;
  crisis?: boolean;
  showGoals?: boolean;
  buttonLabel?: string;
  onDone?: () => void;
}): void {
  vigStage.style.backgroundImage = `url(${ART_REFS.councilSrc})`;
  vigBox.classList.toggle('crisis', opts.crisis === true);
  vigPicSlot.replaceChildren(renderCastPortrait(opts.speaker, 'vig-pic'));
  vigTag.textContent = opts.tag;
  vigTitle.textContent = opts.title;
  vigQuote.textContent = opts.quote;
  vigExtras.hidden = opts.showGoals !== true;
  vigContinue.textContent = opts.buttonLabel ?? 'CONTINUE →';
  vignetteCallback = opts.onDone ?? null;
  vignetteModal.hidden = false;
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

function renderShipIcon(
  kind: 'kohaya' | 'sekibune' | 'atakebune',
  cls = 'fleet-pic',
): HTMLCanvasElement {
  const c = el('canvas', cls);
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

function renderStripIcon(
  imgRef: HTMLImageElement,
  idx: number,
  cls = 'draft-icon',
): HTMLCanvasElement {
  const c = el('canvas', cls);
  c.width = 64;
  c.height = 64;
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

function renderDistrictIcon(kind: Exclude<DistrictKind, 'none'>): HTMLCanvasElement {
  const idx = DISTRICT_ORDER.indexOf(kind);
  return renderStripIcon(ART_REFS.districts, idx >= 0 ? idx : 0);
}

function renderDoctrineIcon(id: (typeof DOCTRINE_ORDER)[number]): HTMLCanvasElement {
  const idx = DOCTRINE_ORDER.indexOf(id);
  return renderStripIcon(ART_REFS.doctrines, idx >= 0 ? idx : 0);
}

// Mount static Title Cast, Advisor Portrait (Ariel & Arielle), House buttons, and Chronicle
for (const i of [0, 1, 2, 3] as const) {
  add(titleCast, renderCastPortrait(i, 'cast-pic'));
}
add(advisorPicSlot, renderCastPortrait(3, 'adv-pic'));

const MASTERY_KEY = 'murakeep_mastery_v1';
interface MasteryEntry {
  score: number;
  crest: string;
}
type MasteryMap = Partial<Record<MurakeepLevel['id'], MasteryEntry>>;

function loadMastery(): MasteryMap {
  try {
    const raw = window.localStorage.getItem(MASTERY_KEY);
    if (raw === null || raw === '') return {};
    return JSON.parse(raw) as MasteryMap;
  } catch {
    return {};
  }
}

function saveMastery(levelId: MurakeepLevel['id'], score: number, crest: string): void {
  const map = loadMastery();
  const prev = map[levelId];
  if (!prev || score > prev.score) {
    map[levelId] = { score, crest };
    try {
      window.localStorage.setItem(MASTERY_KEY, JSON.stringify(map));
    } catch {
      /* ignore storage errors */
    }
  }
}

const HOUSE_PLAY: readonly [string, string][] = [
  ['▶ PLAY NOSHIMA', 'Recommended • Diplomats & Tolls (10 Seasons)'],
  ['INNOSHIMA', 'Shipbuilders • 12 Seasons'],
  ['KURUSHIMA', 'Raiders • 12 Seasons'],
];

function renderHouseButtons(): void {
  houseGrid.replaceChildren();
  const mastery = loadMastery();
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
    const m = mastery[lv.id];
    if (m) {
      add(btn, el('span', 'mastery-badge', `${m.crest} ${String(m.score)}`));
    }
    btn.addEventListener('click', () => {
      startRun(lv);
    });
    add(houseGrid, btn);
  });
}
renderHouseButtons();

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

function districtChips(kind: Exclude<DistrictKind, 'none'>, levelIdx: 0 | 1): HTMLSpanElement[] {
  const spec = DISTRICTS[kind];
  const out: HTMLSpanElement[] = [];
  const toll = spec.tollYield[levelIdx];
  const trade = spec.tradeYield[levelIdx];
  const cap = spec.capBonus[levelIdx];
  const def = spec.defenseBonus[levelIdx];
  const lev = spec.leverageBonus[levelIdx];
  const trust = spec.trustBonus[levelIdx];
  if (toll > 0) out.push(chip(`+${String(toll)}🪙 toll`, 'gold'));
  if (trade > 0) out.push(chip(`+${String(trade)}🪙 trade`, 'gold'));
  if (cap > 0) out.push(chip(`+${String(cap)} Cap`, 'cyan'));
  if (def > 0) out.push(chip(`DEF +${String(def)}`, 'green'));
  if (lev > 0) out.push(chip(`Bargain +${String(lev)}%`, 'cyan'));
  if (trust > 0) out.push(chip(`★+${String(trust)}`, 'green'));
  return out;
}

function renderIslandSheet(): void {
  if (!sheetOpen || state.phase !== 'planning') {
    islandSheet.hidden = true;
    return;
  }
  const isl = getIsland(state, state.selectedIslandId);
  const def = getIslandDef(state.selectedIslandId);
  if (!isl || !def) {
    islandSheet.hidden = true;
    return;
  }

  islandSheet.hidden = false;
  islandSheet.replaceChildren();

  const trait = ISLAND_TRAITS[isl.trait];
  const stationed = state.fleets.filter((f) => f.islandId === isl.id);

  // Header with Prev / Next / Close
  const head = el('div', 'sheet-head');
  const nav = el('div', 'sheet-nav');
  const prevBtn = el('button', 'nav-arrow', '◀');
  prevBtn.type = 'button';
  prevBtn.addEventListener('click', () => {
    state.selectedIslandId = (state.selectedIslandId + ISLANDS.length - 1) % ISLANDS.length;
    syncAll();
  });
  const nextBtn = el('button', 'nav-arrow', '▶');
  nextBtn.type = 'button';
  nextBtn.addEventListener('click', () => {
    state.selectedIslandId = (state.selectedIslandId + 1) % ISLANDS.length;
    syncAll();
  });
  const titleWrap = el('div', 'sheet-title-wrap');
  const chipsRow = el('div', 'sheet-chips');
  add(chipsRow, chip(t(trait.label), 'cyan'));
  if (isl.owner === 'player') {
    add(
      chipsRow,
      chip(`Fort Lv${String(isl.fortLevel)}`, 'gold'),
      chip(`DEF ${String(getIslandDefense(state, isl.id))}`, 'green'),
    );
    if (isl.district !== 'none') {
      add(chipsRow, chip(`${DISTRICTS[isl.district].short} L${String(isl.districtLevel)}`, 'gold'));
    }
  } else if (isl.owner === 'rival') {
    add(chipsRow, chip(`Rival P${String(isl.rivalPower)}`, 'red'));
    if (state.tidePhase === 'ebb') add(chipsRow, chip('↩ +25%', 'cyan'));
    if (state.factions.kurushima.standing >= 20) add(chipsRow, chip('⚔ +20%', 'gold'));
    const turf = getIslandTurf(isl.id);
    if (turf) {
      const fName = FACTIONS[turf.factionId].name.split(' ')[0] ?? FACTIONS[turf.factionId].name;
      const rName = FACTIONS[turf.rivalId].name.split(' ')[0] ?? FACTIONS[turf.rivalId].name;
      const d1 = `${turf.delta >= 0 ? '+' : ''}${String(turf.delta)}`;
      const d2 = `${turf.rivalDelta >= 0 ? '+' : ''}${String(turf.rivalDelta)}`;
      add(chipsRow, chip(`${fName} ${d1} · ${rName} ${d2}`, turf.delta < 0 ? 'red' : 'green'));
    }
  } else {
    add(chipsRow, chip(`+${String(def.baseYield)}🪙/turn`, 'gold'));
    if (isl.id === state.rivalClaimTargetId) {
      add(chipsRow, chip('⚠ RIVAL NEXT', 'red'));
    }
    const turf = getIslandTurf(isl.id);
    if (turf) {
      const fName = FACTIONS[turf.factionId].name.split(' ')[0] ?? FACTIONS[turf.factionId].name;
      const rName = FACTIONS[turf.rivalId].name.split(' ')[0] ?? FACTIONS[turf.rivalId].name;
      const d1 = `${turf.delta >= 0 ? '+' : ''}${String(turf.delta)}`;
      const d2 = `${turf.rivalDelta >= 0 ? '+' : ''}${String(turf.rivalDelta)}`;
      add(chipsRow, chip(`${fName} ${d1} · ${rName} ${d2}`, turf.delta < 0 ? 'red' : 'green'));
    }
  }
  add(titleWrap, el('div', 'sheet-title', def.name), chipsRow);
  add(nav, prevBtn, titleWrap, nextBtn);

  const closeBtn = el('button', 'nav-arrow', '✕');
  closeBtn.type = 'button';
  closeBtn.title = 'Close sheet';
  closeBtn.addEventListener('click', () => {
    sheetOpen = false;
    syncAll();
  });
  add(head, nav, closeBtn);
  add(islandSheet, head);

  // Contextual Actions (only what applies to THIS island!)
  if (isl.owner === 'neutral') {
    const cost = getClaimCost(state, isl.id);
    const reachable = isIslandReachable(state, isl.id);
    const curCount = getPlayerIslands(state).length;
    const upkeepDelta = getOverextensionUpkeep(curCount + 1) - getOverextensionUpkeep(curCount);
    const netGain = def.baseYield + FORT_TIERS[0].yieldBonus - upkeepDelta;
    const labelText = reachable
      ? upkeepDelta > 0
        ? `⚑ Claim ${def.name} · +${String(netGain)} net`
        : `⚑ Claim ${def.name} · +${String(netGain)}/t`
      : 'Need adjacent island or fleet';
    const grid = el('div', 'sheet-actions single');
    const claimBtn = el('button', 'cta-btn primary');
    claimBtn.type = 'button';
    add(claimBtn, el('span', '', labelText), el('span', 'cta-price', `${String(cost)}🪙`));
    claimBtn.disabled = !canClaimIsland(state, isl.id);
    claimBtn.addEventListener('click', () => {
      const prevNet = projectSeason(state).netMon;
      const prevOwned = getPlayerIslands(state).length;
      const turf = getIslandTurf(isl.id);
      const fBefore = turf ? state.factions[turf.factionId].standing : 0;
      const rBefore = turf ? state.factions[turf.rivalId].standing : 0;
      if (claimIsland(state, isl.id)) {
        const nextNet = projectSeason(state).netMon;
        const nextOwned = getPlayerIslands(state).length;
        const parts = [
          `${def.name} claimed`,
          `Net ${String(prevNet)}→${String(nextNet)}🪙/t`,
          `Dom ${String(prevOwned)}→${String(nextOwned)}/6`,
        ];
        if (turf) {
          const fn = FACTIONS[turf.factionId].name.split(' ')[0] ?? turf.factionId;
          const rn = FACTIONS[turf.rivalId].name.split(' ')[0] ?? turf.rivalId;
          parts.push(
            `${fn} ${String(fBefore)}→${String(state.factions[turf.factionId].standing)}`,
            `${rn} ${String(rBefore)}→${String(state.factions[turf.rivalId].standing)}`,
          );
        }
        showNotice(parts.join(' · '));
        flushEvents();
        syncAll();
      }
    });
    add(grid, claimBtn);
    add(islandSheet, grid);
  } else if (isl.owner === 'rival') {
    const assaultPower = stationed
      .filter((f) => f.order === 'claim')
      .reduce((sum, f) => sum + getFleetPower(state, f, false), 0);
    const bribeCost = getBribeCost(state, isl.id);
    const grid = el('div', 'sheet-actions');
    const bribeBtn = el('button', 'cta-btn diplo');
    bribeBtn.type = 'button';
    add(bribeBtn, el('span', '', '💰 Bribe'), el('span', 'cta-price', `${String(bribeCost)}🪙`));
    bribeBtn.disabled = !canBribeRivalIsland(state, isl.id);
    bribeBtn.addEventListener('click', () => {
      const prevNet = projectSeason(state).netMon;
      const prevOwned = getPlayerIslands(state).length;
      if (bribeRivalIsland(state, isl.id)) {
        showNotice(
          `${def.name} won over · Net ${String(prevNet)}→${String(projectSeason(state).netMon)}🪙/t · Dom ${String(prevOwned)}→${String(getPlayerIslands(state).length)}/6`,
        );
        flushEvents();
        syncAll();
      }
    });
    const sendBtn = el('button', 'cta-btn');
    sendBtn.type = 'button';
    add(
      sendBtn,
      el('span', '', assaultPower > 0 ? `⚔ Assault (${String(assaultPower)}P)` : '⚔ Need Fleet'),
      el('span', 'cta-price', `vs ${String(isl.rivalPower)}`),
    );
    const freeFleet = state.fleets.find((f) => f.islandId !== isl.id || f.order !== 'claim');
    sendBtn.disabled = freeFleet === undefined;
    sendBtn.addEventListener('click', () => {
      if (freeFleet && assignFleet(state, freeFleet.id, isl.id, 'claim')) {
        flushEvents();
        syncAll();
      }
    });
    add(grid, bribeBtn, sendBtn);
    add(islandSheet, grid);
  } else {
    const grid = el('div', 'sheet-actions');
    const fortCost = getFortUpgradeCost(state, isl.id);
    if (fortCost !== null && isl.fortLevel !== 3) {
      const curFt = isl.fortLevel === 1 ? FORT_TIERS[0] : FORT_TIERS[1];
      const nextFt = isl.fortLevel === 1 ? FORT_TIERS[1] : FORT_TIERS[2];
      const yDelta = nextFt.yieldBonus - curFt.yieldBonus;
      const dDelta = nextFt.defense - curFt.defense;
      const fBtn = el('button', 'cta-btn primary');
      fBtn.type = 'button';
      add(
        fBtn,
        el(
          'span',
          '',
          `▲ Fort Lv${String(isl.fortLevel + 1)} · +${String(yDelta)}/t +${String(dDelta)}D`,
        ),
        el('span', 'cta-price', `${String(fortCost)}🪙`),
      );
      fBtn.disabled = state.mon < fortCost;
      fBtn.addEventListener('click', () => {
        const prevNet = projectSeason(state).netMon;
        if (upgradeFort(state, isl.id)) {
          showNotice(
            `${def.name} Fort Lv${String(isl.fortLevel)} · Net ${String(prevNet)}→${String(projectSeason(state).netMon)}🪙/t · +${String(dDelta)} DEF`,
          );
          flushEvents();
          syncAll();
        }
      });
      add(grid, fBtn);
    }
    const distBtn = el('button', 'cta-btn');
    distBtn.type = 'button';
    add(
      distBtn,
      el('span', '', isl.district === 'none' ? '🏛 Build District' : '🏛 Districts'),
      el('span', 'cta-price', '▸'),
    );
    distBtn.addEventListener('click', () => {
      renderDistrictModal();
      districtModal.hidden = false;
    });
    add(grid, distBtn);
    if (grid.childElementCount === 1) grid.classList.add('single');
    add(islandSheet, grid);
  }

  // Stationed Fleet Chips (or 1-tap Deploy)
  if (stationed.length > 0) {
    for (const fl of stationed.slice(0, 2)) {
      const row = el('div', 'sheet-fleet-row');
      const info = el('div', 'sheet-fleet-info');
      add(
        info,
        renderShipIcon(fl.kind, 'mini-pic'),
        el(
          'span',
          '',
          `${SHIP_CLASSES[fl.kind].name} ${fl.name} · ${String(getFleetPower(state, fl))}P`,
        ),
      );
      const ordSpec = FLEET_ORDERS[fl.order];
      const ordBtn = el('button', 'pill-btn', `${t(ordSpec.label)} ↻`);
      ordBtn.type = 'button';
      ordBtn.style.borderColor = ordSpec.color;
      ordBtn.style.color = ordSpec.color;
      ordBtn.addEventListener('click', () => {
        if (cycleFleetOrder(state, fl.id)) {
          flushEvents();
          syncAll();
        }
      });
      add(row, info, ordBtn);
      add(islandSheet, row);
    }
  } else {
    const other = state.fleets[0];
    if (other) {
      const moveBtn = el('button', 'cta-btn');
      moveBtn.type = 'button';
      add(
        moveBtn,
        el('span', '', `⚓ Move ${SHIP_CLASSES[other.kind].name} ${other.name} here`),
        el('span', 'cta-price', isl.owner === 'player' ? 'DEFEND' : 'EXPAND'),
      );
      moveBtn.addEventListener('click', () => {
        const before = projectSeason(state);
        if (assignFleet(state, other.id, isl.id)) {
          const after = projectSeason(state);
          if (after.laneDefense !== before.laneDefense) {
            showNotice(
              `${after.threatLane.toUpperCase()} DEF ${String(before.laneDefense)} → ${String(after.laneDefense)}${after.raidSafe ? '' : ' (EXPOSED!)'}`,
            );
          }
          flushEvents();
          syncAll();
        }
      });
      add(islandSheet, moveBtn);
    }
  }
}

function renderDistrictModal(): void {
  const isl = getIsland(state, state.selectedIslandId);
  const def = getIslandDef(state.selectedIslandId);
  if (!isl || !def || isl.owner !== 'player') return;
  districtModalTitle.textContent = `${def.name.toUpperCase()} — DISTRICT`;
  districtGrid.replaceChildren();

  for (const kind of DISTRICT_ORDER) {
    const spec = DISTRICTS[kind];
    const isBuilt = isl.district === kind;
    const maxed = isBuilt && isl.districtLevel >= 2;
    const levelIdx: 0 | 1 = isBuilt && isl.districtLevel >= 1 ? 1 : 0;
    const cost = getDistrictCost(state, isl.id, kind);
    const card = el('div', `draft-card${isBuilt ? ' built' : ''}`);
    const top = el('div', 'draft-top');
    const help = makeHelpToggle(levelIdx === 0 ? spec.descLv1 : spec.descLv2);
    const iconRow = el('div', 'draft-icon-row');
    const titleWrap = el('div', 'sheet-nav');
    add(
      titleWrap,
      el('div', 'draft-name', `${spec.title}${isBuilt ? ` L${String(isl.districtLevel)}` : ''}`),
      help.btn,
    );
    add(iconRow, renderDistrictIcon(kind), titleWrap);
    add(top, iconRow);
    if (maxed) add(top, chip('MAX', 'green'));
    else if (isBuilt) add(top, chip(`L${String(isl.districtLevel)}`, 'green'));
    const chipsRow = el('div', 'sheet-chips');
    for (const c of districtChips(kind, levelIdx)) add(chipsRow, c);
    if (kind === 'shipyard') add(chipsRow, chip(levelIdx === 0 ? 'Sekibune' : 'Atakebune', 'cyan'));
    const adj = getIslandAdjacency(state, isl.id, kind);
    if (adj.tradeCorridor) add(chipsRow, chip('🔗 +25% toll', 'gold'));
    if (adj.armedYard) add(chipsRow, chip('⚒ +2P ships', 'cyan'));

    const btn = el(
      'button',
      'ghost-btn primary',
      maxed
        ? 'MAXED'
        : isBuilt
          ? `▲ UPGRADE ${String(cost ?? 0)}🪙`
          : `BUILD ${String(cost ?? 0)}🪙`,
    );
    btn.type = 'button';
    btn.disabled = maxed || cost === null || state.mon < cost;
    btn.addEventListener('click', () => {
      const prevYard = getMaxShipyardLevel(state);
      if (buildOrUpgradeDistrict(state, isl.id, kind)) {
        const nextYard = getMaxShipyardLevel(state);
        if (nextYard >= 1 && prevYard < 1) {
          navyUnreadDot = true;
          showUnlockToast('ship-sekibune', '✦ Shipyard built — Sekibune unlocked!');
        } else if (nextYard >= 2 && prevYard < 2) {
          navyUnreadDot = true;
          showUnlockToast('ship-atakebune', '✦ Shipyard Lv2 — Atakebune unlocked!');
        }
        flushEvents();
        districtModal.hidden = true;
        syncAll();
      }
    });
    add(card, top, chipsRow, help.note, btn);
    add(districtGrid, card);
  }
}

function renderTollModal(): void {
  const fairLocked = isTollLockedFair(state);
  tollNote.textContent = fairLocked
    ? 'Otomo Charter active: Fair tolls are locked for booming Nanban trade.'
    : 'Higher tolls pay more Mon now, but drop Sea-Trust (★) and shrink future merchant convoys.';
  tollGrid.replaceChildren();

  const saved = state.policy;
  for (const p of ['fair', 'steep', 'extort'] as const) {
    state.policy = p;
    const sim = projectSeason(state);
    state.policy = saved;

    const spec = TOLL_POLICIES[p];
    const active = state.policy === p;
    const card = el('div', `draft-card${active ? ' active' : ''}`);
    const top = el('div', 'draft-top');
    add(top, el('div', 'draft-name', spec.label));
    if (active) add(top, chip('ACTIVE', 'gold'));
    const chipsRow = el('div', 'sheet-chips');
    add(
      chipsRow,
      chip(
        `${sim.netMon >= 0 ? '+' : ''}${String(sim.netMon)}🪙/turn`,
        sim.netMon >= 0 ? 'gold' : 'red',
      ),
      chip(
        `★${sim.trustDelta >= 0 ? '+' : ''}${String(sim.trustDelta)}`,
        sim.trustDelta >= 0 ? 'green' : 'red',
      ),
    );
    if (p === 'extort') add(chipsRow, chip('Boycott risk', 'red'));
    if (p === 'fair') add(chipsRow, chip('Galleon bonus', 'cyan'));

    const btn = el(
      'button',
      active ? 'ghost-btn' : 'ghost-btn primary',
      active ? 'SELECTED' : `SET ${spec.label}`,
    );
    btn.type = 'button';
    btn.disabled = active || (fairLocked && p !== 'fair');
    btn.addEventListener('click', () => {
      if (setTollPolicy(state, p)) {
        flushEvents();
        tollModal.hidden = true;
        syncAll();
      }
    });
    add(card, top, chipsRow, btn);
    add(tollGrid, card);
  }
}

function renderNavyModal(): void {
  const cap = getNavalCap(state);
  const yardLv = getMaxShipyardLevel(state);
  navyModalTitle.textContent = `SUIGUN NAVY (${String(state.fleets.length)}/${String(cap)})`;

  navySubTabs.replaceChildren();
  const subs: readonly [NavySubTab, string][] = [
    ['squadrons', `FLEETS (${String(state.fleets.length)})`],
    ['build', 'SHIPS'],
    ['doctrines', `TECH (${String(state.doctrines.length)}/4)`],
  ];
  for (const [key, lbl] of subs) {
    const b = el('button', navySubTab === key ? 'sub-tab active' : 'sub-tab', lbl);
    b.type = 'button';
    b.addEventListener('click', () => {
      navySubTab = key;
      renderNavyModal();
    });
    add(navySubTabs, b);
  }

  navyBody.replaceChildren();
  if (navySubTab === 'squadrons') {
    for (const fl of state.fleets) {
      const card = el('div', 'fleet-card');
      const sp = SHIP_CLASSES[fl.kind];
      const loc = getIslandDef(fl.islandId)?.name ?? 'Noshima';
      const meta = el('div', 'fleet-meta');
      const chipsRow = el('div', 'sheet-chips');
      add(chipsRow, chip(`${String(getFleetPower(state, fl))}P`, 'gold'), chip(loc, 'cyan'));
      const stars = fl.veterancy > 0 ? ` ${'★'.repeat(fl.veterancy)}` : '';
      add(meta, el('div', 'fleet-title', `${sp.name} ${fl.name}${stars}`), chipsRow);

      const btns = el('div', 'fleet-btns');
      const ordSpec = FLEET_ORDERS[fl.order];
      const ordBtn = el('button', 'pill-btn', `${t(ordSpec.label)} ↻`);
      ordBtn.type = 'button';
      ordBtn.style.borderColor = ordSpec.color;
      ordBtn.style.color = ordSpec.color;
      ordBtn.addEventListener('click', () => {
        if (cycleFleetOrder(state, fl.id)) {
          flushEvents();
          syncAll();
          renderNavyModal();
        }
      });
      add(btns, ordBtn);

      if (fl.hp < fl.maxHp) {
        const rCost = getRepairCost(state, fl.id);
        const rBtn = el(
          'button',
          'pill-btn gold',
          rCost === 0 ? '🔧 FREE' : `🔧 ${String(rCost)}🪙`,
        );
        rBtn.type = 'button';
        rBtn.addEventListener('click', () => {
          if (repairFleet(state, fl.id)) {
            flushEvents();
            syncAll();
            renderNavyModal();
          }
        });
        add(btns, rBtn);
      } else {
        const nextIslId = (fl.islandId + 1) % ISLANDS.length;
        const short = (getIslandDef(nextIslId)?.name ?? 'Next').split(' ')[0] ?? 'Move';
        const mBtn = el('button', 'pill-btn gold', `→${short}`);
        mBtn.type = 'button';
        mBtn.addEventListener('click', () => {
          if (assignFleet(state, fl.id, nextIslId)) {
            flushEvents();
            syncAll();
            renderNavyModal();
          }
        });
        add(btns, mBtn);
      }
      add(card, renderShipIcon(fl.kind), meta, btns);
      add(navyBody, card);
    }
  } else if (navySubTab === 'build') {
    let hiddenShips = 0;
    for (const kind of SHIP_ORDER) {
      const spec = SHIP_CLASSES[kind];
      const unlocked = yardLv >= spec.minShipyardLv;
      if (!unlocked) {
        hiddenShips += 1;
        continue;
      }
      const cost = getShipCost(state, kind);
      const card = el('div', 'fleet-card');
      const meta = el('div', 'fleet-meta');
      const chipsRow = el('div', 'sheet-chips');
      add(
        chipsRow,
        chip(`${String(spec.power)}P`, 'gold'),
        chip(`-${String(spec.upkeep)}🪙/t`, 'red'),
        chip(`+${String(spec.escortBonus)}🪙 escort`, 'green'),
      );
      add(meta, el('div', 'fleet-title', spec.name), chipsRow);
      const btn = el('button', 'pill-btn gold', `${String(cost)}🪙`);
      btn.type = 'button';
      btn.disabled = !canCommissionShip(state, kind);
      btn.addEventListener('click', () => {
        if (commissionShip(state, kind, state.selectedIslandId)) {
          flushEvents();
          syncAll();
          renderNavyModal();
        }
      });
      add(card, renderShipIcon(kind), meta, btn);
      add(navyBody, card);
    }
    if (hiddenShips > 0) {
      add(
        navyBody,
        el(
          'div',
          'unlock-note',
          `+${String(hiddenShips)} heavier warship${hiddenShips === 1 ? '' : 's'} unlock with a Shipyard upgrade.`,
        ),
      );
    }
  } else {
    const grid = el('div', 'draft-grid');
    let hiddenTech = 0;
    let shownTech = 0;
    for (const id of DOCTRINE_ORDER) {
      const spec = DOCTRINES[id];
      const owned = hasDoctrine(state, id);
      const cost = getDoctrineCost(state, id);
      if (!owned && state.mon < Math.floor(cost * 0.75) && state.season <= 1) {
        hiddenTech += 1;
        continue;
      }
      if (!owned && state.mon < Math.floor(cost * 0.6)) {
        hiddenTech += 1;
        continue;
      }
      shownTech += 1;
      const card = el('div', `draft-card${owned ? ' built' : ''}`);
      const top = el('div', 'draft-top');
      const help = makeHelpToggle(spec.desc);
      const iconRow = el('div', 'draft-icon-row');
      const titleWrap = el('div', 'sheet-nav');
      add(titleWrap, el('div', 'draft-name', spec.name), help.btn);
      add(iconRow, renderDoctrineIcon(id), titleWrap);
      add(top, iconRow);
      if (owned) add(top, chip('ACTIVE', 'green'));
      const chipsRow = el('div', 'sheet-chips');
      for (const c of doctrineChips(id)) add(chipsRow, c);
      const btn = el(
        'button',
        owned ? 'ghost-btn' : 'ghost-btn primary',
        owned ? 'RESEARCHED' : `UNLOCK ${String(cost)}🪙`,
      );
      btn.type = 'button';
      btn.disabled = owned || state.mon < cost;
      btn.addEventListener('click', () => {
        if (buyDoctrine(state, id)) {
          flushEvents();
          syncAll();
          renderNavyModal();
        }
      });
      add(card, top, chipsRow, help.note, btn);
      add(grid, card);
    }
    if (shownTech > 0) add(navyBody, grid);
    if (hiddenTech > 0) {
      add(
        navyBody,
        el(
          'div',
          'unlock-note',
          `${String(hiddenTech)} doctrine${hiddenTech === 1 ? '' : 's'} unlock as your treasury grows.`,
        ),
      );
    }
  }
}

function tideEffectLabel(tide: GameState['tidePhase']): string {
  if (tide === 'flood') return '🌊 FLOOD: 💰+25% ⚔+15%';
  if (tide === 'ebb') return '↩ EBB: ⚔+25% Toll−10%';
  return '◯ SLACK: 🤝+10% 🔧½';
}

function getLeadingPath(): { label: string; gap: string; pct: number } {
  const owned = getPlayerIslands(state).length;
  const forts2 = getPlayerIslands(state).filter((i) => i.fortLevel >= 2).length;
  const maxStand = Math.max(0, ...FACTION_ORDER.map((fid) => state.factions[fid].standing));

  const domPct = Math.round(((Math.min(6, owned) / 6 + Math.min(3, forts2) / 3) / 2) * 100);
  const wPct = Math.round(
    ((Math.min(WEALTH_TARGET_MON, state.mon) / WEALTH_TARGET_MON +
      Math.min(WEALTH_TARGET_TRUST, state.trust) / WEALTH_TARGET_TRUST) /
      2) *
      100,
  );
  const kPct = Math.round(((Math.min(75, maxStand) / 75 + Math.min(4, owned) / 4) / 2) * 100);

  const candidates: { label: string; gap: string; pct: number }[] = [
    {
      label: 'Dominion',
      gap: `need ${String(Math.max(0, 6 - owned))} isl & ${String(Math.max(0, 3 - forts2))} F2`,
      pct: domPct,
    },
    {
      label: 'Wealth',
      gap: `need ${String(Math.max(0, WEALTH_TARGET_MON - state.mon))}🪙 & ${String(Math.max(0, WEALTH_TARGET_TRUST - Math.round(state.trust)))}%★`,
      pct: wPct,
    },
    {
      label: 'Kingmaker',
      gap: `need ${String(Math.max(0, 75 - maxStand))} std & ${String(Math.max(0, 4 - owned))} isl`,
      pct: kPct,
    },
  ];
  candidates.sort((a, b) => b.pct - a.pct);
  return candidates[0] ?? { label: 'Survive', gap: 'reach 1588', pct: 0 };
}

function renderLedgerModal(): void {
  const led = state.lastLedger;
  if (!led) return;
  ledgerTitle.textContent = `S${String(led.season)} (${String(led.year)})`;
  ledgerGrid.replaceChildren();

  const row = (label: string, val: string, cls = ''): HTMLDivElement => {
    const r = el('div', cls ? `ledger-row ${cls}` : 'ledger-row');
    add(r, el('span', '', label), el('span', '', val));
    return r;
  };

  add(
    ledgerGrid,
    row(
      '💰 NET',
      `${led.netMon >= 0 ? '+' : ''}${String(led.netMon)}🪙`,
      led.netMon >= 0 ? 'gold' : 'bad',
    ),
    row(
      '★ TRUST',
      `${led.trustDelta >= 0 ? '+' : ''}${String(led.trustDelta)}`,
      led.trustDelta >= 0 ? 'good' : 'bad',
    ),
    row(
      `🛡 ${led.threatLane.toUpperCase()}`,
      led.raidRepelled
        ? `✓ ${String(led.laneDefense)} ≥ ${String(led.raidPower)}`
        : `−${String(led.castleDamage)}♥ (${String(led.laneDefense)} < ${String(led.raidPower)})`,
      led.raidRepelled ? 'good' : 'bad',
    ),
  );
  if (led.monopolyBonus > 0) {
    add(ledgerGrid, row('🔗 MONOPOLY', `+${String(led.monopolyBonus)}🪙`, 'gold'));
  }
  if (led.galleonEarned > 0) {
    add(ledgerGrid, row('⛵ GALLEON', `+${String(led.galleonEarned)}🪙`, 'gold'));
  }
  if (led.capturedCount > 0) {
    add(ledgerGrid, row('⚑ CAPTURED', `+${String(led.capturedCount)}🏝`, 'good'));
  }
  const lead = getLeadingPath();
  add(
    ledgerGrid,
    row(`★ ${lead.label.toUpperCase()}`, `${String(lead.pct)}% · ${lead.gap}`, 'gold'),
  );
  if (led.rivalBeat.length > 0) {
    add(ledgerGrid, row('📜 WORLD', led.rivalBeat, led.odaBlockade ? 'bad' : 'gold'));
  }
  ledgerBreakdown.hidden = true;
  ledgerHelp.classList.remove('open');
  ledgerBreakdown.textContent = led.breakdown
    .map((b) => `${b.label}: ${b.value >= 0 ? '+' : ''}${String(b.value)}🪙`)
    .join('  •  ');
}

function renderBriefModal(): void {
  const proj = projectSeason(state);
  briefTitle.textContent = `S${String(state.season)} (${String(seasonYear(state))})`;
  briefCrisis.hidden = !proj.crisisActive;

  const gamblePay = proj.otomoGalleon ? 80 : 55;
  briefGamble.classList.toggle('active', state.galleonGamble);
  briefGambleVal.textContent = state.galleonGamble
    ? `✓ +${String(gamblePay)}🪙 · 🛡-12`
    : `+${String(gamblePay)}🪙 · 🛡-12`;

  briefCard.replaceChildren();
  const head = el('div', 'draft-top');
  const help = makeHelpToggle(state.currentEvent.lore);
  add(head, el('div', 'draft-name', state.currentEvent.title), help.btn);
  const chipsRow = el('div', 'sheet-chips');
  add(
    chipsRow,
    chip(tideEffectLabel(state.tidePhase), 'cyan'),
    chip(
      `🛡 ${proj.threatLane.toUpperCase()} ${proj.raidSafe ? `✓ ${String(proj.laneDefense)}≥${String(proj.raidPower)}` : `⚠ +${String(proj.raidPower - proj.laneDefense)}`}`,
      proj.raidSafe ? 'green' : 'red',
    ),
    chip(
      `💰 ${proj.netMon >= 0 ? '+' : ''}${String(proj.netMon)}🪙`,
      proj.netMon >= 0 ? 'gold' : 'red',
    ),
  );
  if (proj.monopolyBonus > 0) add(chipsRow, chip(`🔗 +${String(proj.monopolyBonus)}🪙`, 'gold'));
  if (proj.odaBlockade) add(chipsRow, chip('☠ Oda −18🪙', 'red'));
  if (proj.otomoGalleon) add(chipsRow, chip('★ Otomo +20🪙', 'green'));
  if (proj.kurushimaAid) add(chipsRow, chip('⚔ Kurushima +20%', 'cyan'));
  add(briefCard, head, chipsRow, help.note);

  briefVic.replaceChildren();
  const owned = getPlayerIslands(state);
  const strongForts = owned.filter((i) => i.fortLevel >= 2).length;
  const maxStg = Math.max(...FACTION_ORDER.map((id) => state.factions[id].standing));
  const s6Tag = state.season < EARLY_WIN_MIN_SEASON ? ` · S${String(EARLY_WIN_MIN_SEASON)}+` : '';
  const paths: readonly [string, string, number][] = [
    [
      '👑 DOMINION',
      `${String(owned.length)}/6🏝 · ${String(strongForts)}/3🏰${s6Tag}`,
      (Math.min(1, owned.length / 6) + Math.min(1, strongForts / 3)) / 2,
    ],
    [
      '💰 WEALTH',
      `${String(state.mon)}/${String(WEALTH_TARGET_MON)}🪙 · ★${String(Math.round(state.trust))}%/${String(WEALTH_TARGET_TRUST)}%`,
      (Math.min(1, state.mon / WEALTH_TARGET_MON) +
        Math.min(1, state.trust / WEALTH_TARGET_TRUST)) /
        2,
    ],
    [
      '🤝 KINGMAKER',
      `${String(maxStg)}/75 · ${String(owned.length)}/4🏝${s6Tag}`,
      (Math.min(1, Math.max(0, maxStg) / 75) + Math.min(1, owned.length / 4)) / 2,
    ],
    [
      '⏳ 1588',
      `S${String(state.season)}/${String(state.level.seasons)}`,
      Math.min(1, state.season / Math.max(1, state.level.seasons)),
    ],
  ];
  for (const [k, v, pct] of paths) {
    const c = el('div', 'vic-card');
    const bar = el('div', pct >= 1 ? 'vic-bar done' : 'vic-bar');
    const fill = el('div');
    fill.style.width = `${String(Math.round(pct * 100))}%`;
    add(bar, fill);
    add(c, el('strong', '', k), el('span', '', v), bar);
    add(briefVic, c);
  }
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

function pactTradeoffChips(offer: GameState['envoyOffers'][number]): {
  get: HTMLSpanElement[];
  cost: HTMLSpanElement[];
} {
  if (offer.isCapstone) {
    if (offer.factionId === 'mori')
      return { get: [chip('+180🪙', 'gold'), chip('Free Sekibune', 'cyan')], cost: [] };
    if (offer.factionId === 'oda')
      return { get: [chip('Free Atakebune', 'cyan'), chip('Oda Truce', 'green')], cost: [] };
    if (offer.factionId === 'otomo')
      return { get: [chip('+160🪙', 'gold'), chip('★+20 Trust', 'green')], cost: [] };
    return { get: [chip('Free Sekibune+Kohaya', 'cyan'), chip('+12% yields', 'gold')], cost: [] };
  }
  if (offer.sweetened) {
    if (offer.factionId === 'mori')
      return {
        get: [chip('+125🪙', 'gold'), chip('+38% Fleet', 'cyan'), chip('-10% builds', 'green')],
        cost: [chip('ODA -16', 'red')],
      };
    if (offer.factionId === 'oda')
      return {
        get: [chip('+25🪙', 'gold'), chip('-36% costs', 'green'), chip('+12% Power', 'cyan')],
        cost: [chip('★-8 Trust', 'red'), chip('MORI -16', 'red')],
      };
    if (offer.factionId === 'otomo')
      return {
        get: [chip('+75🪙', 'gold'), chip('★+22 Trust', 'green'), chip('+80% Trade', 'cyan')],
        cost: [chip('FAIR lock 3t', 'red'), chip('KURUSHIMA -14', 'red')],
      };
    return {
      get: [chip('+85🪙', 'gold'), chip('Free Sekibune', 'cyan'), chip('+24% Power', 'green')],
      cost: [chip('OTOMO -10', 'red')],
    };
  }
  if (offer.factionId === 'mori')
    return {
      get: [chip('+75🪙', 'gold'), chip('+22% Fleet', 'cyan'), chip('3 turns')],
      cost: [chip('ODA -16', 'red'), chip('Raid +', 'red')],
    };
  if (offer.factionId === 'oda')
    return {
      get: [chip('Oda raids -35%', 'green'), chip('-25% Forts/Tech', 'cyan')],
      cost: [chip('-25🪙 gift', 'red'), chip('★-8 Trust', 'red'), chip('MORI -16', 'red')],
    };
  if (offer.factionId === 'otomo')
    return {
      get: [chip('+35🪙', 'gold'), chip('★+14 Trust', 'green'), chip('+45% Trade', 'cyan')],
      cost: [chip('FAIR lock 3t', 'red'), chip('KURUSHIMA -14', 'red')],
    };
  return {
    get: [chip('+45🪙', 'gold'), chip('Free Kohaya', 'cyan'), chip('-15% ships', 'green')],
    cost: [chip('OTOMO -10', 'red')],
  };
}

function renderCouncil(): void {
  if (focusedEnvoyIdx >= state.envoyOffers.length) focusedEnvoyIdx = 0;
  const activeFactions = new Set(state.envoyOffers.map((o) => o.factionId));
  hallPrompt.textContent =
    state.envoyOffers.length > 0
      ? 'Pick 1 envoy to sign — or stay independent.'
      : 'No envoys awaiting this season.';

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
      const seal = el('div', 'clan-seal', spec.id.slice(0, 2).toUpperCase());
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

  const speech = lastCouncilSpeech ?? defaultCouncilSpeech();
  hallSpeech.replaceChildren();
  add(hallSpeech, el('div', 'speech-who', speech.who), el('div', 'speech-quote', speech.quote));

  standingStrip.replaceChildren();
  for (const fid of FACTION_ORDER) {
    const spec = FACTIONS[fid];
    const fst = state.factions[fid];
    const st = el('div', activeFactions.has(fid) ? 'st-chip' : 'st-chip inactive');
    const mon = el('span', 'st-mon');
    const dot = el('span', 'st-dot');
    dot.style.background = spec.color;
    const shortName = spec.name.split(' ')[0] ?? spec.name;
    const statusTag = fst.standing >= 30 ? ' ★' : fid === 'oda' && fst.standing <= -15 ? ' !' : '';
    add(mon, dot, el('span', '', `${shortName}${statusTag}`));
    const val = el(
      'span',
      fst.standing < 0 ? 'st-val neg' : 'st-val',
      `${fst.standing >= 0 ? '+' : ''}${String(fst.standing)}`,
    );
    const giftBtn = el(
      'button',
      'st-gift-btn',
      state.giftSentThisSeason ? 'SENT' : `GIFT ${String(DIPLOMATIC_GIFT_COST)}`,
    );
    giftBtn.type = 'button';
    giftBtn.title = `Send ${String(DIPLOMATIC_GIFT_COST)}🪙 gift (+${String(DIPLOMATIC_GIFT_STANDING)} standing, 1/season)`;
    giftBtn.disabled = !canSendDiplomaticGift(state, fid);
    giftBtn.addEventListener('click', () => {
      if (sendDiplomaticGift(state, fid)) {
        const giftQuotes = {
          mori: '“Good silver, Sea-Lord. Aki remembers who keeps our flank steady.”',
          oda: '“A wise tribute. Keep the northern strait open and Nobunaga listens.”',
          otomo: '“How gracious! Our merchants will toast Noshima in Funai tonight.”',
          kurushima: '“Ha! Now that is proper sea-kin generosity — drinks on us!”',
        } as const;
        lastCouncilSpeech = {
          who: `${spec.name} • Gift Accepted (+${String(DIPLOMATIC_GIFT_STANDING)})`,
          quote: giftQuotes[fid],
        };
        flushEvents();
        syncAll();
        renderCouncil();
      }
    });
    add(st, mon, val, giftBtn);
    add(standingStrip, st);
  }

  envoySwitcher.replaceChildren();
  state.envoyOffers.forEach((offer, idx) => {
    const spec = FACTIONS[offer.factionId];
    const stg = state.factions[offer.factionId].standing;
    const tab = el(
      'button',
      idx === focusedEnvoyIdx ? 'envoy-tab active' : 'envoy-tab',
      `${spec.name.split(' ')[0] ?? spec.name} ${stg >= 0 ? '+' : ''}${String(stg)}${offer.walkedOut ? ' ✕' : offer.sweetened ? ' ★' : ''}`,
    );
    tab.type = 'button';
    tab.addEventListener('click', () => {
      focusedEnvoyIdx = idx;
      lastCouncilSpeech = null;
      renderCouncil();
    });
    add(envoySwitcher, tab);
  });

  councilGrid.replaceChildren();
  const canBid = canStartBiddingWar(state);
  const mult = state.level.id === 'noshima' ? 2 : 1;
  indepBtn.textContent = `${t('STAY INDEPENDENT')} (+${String(25 * mult)}🪙 · Trust +${String(6 * mult)}%)`;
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

    const headRow = el('div', 'draft-top');
    const detailText = offer.isCapstone
      ? `${spec.capstoneTitle}: ${spec.capstoneSummary}`
      : `${spec.envoyTitle} • ${t(getStandingTier(fst.standing))} • Leverage: ${lev.reason}. ${offer.sweetened ? spec.sweetSummary : spec.perkSummary}. Trade-off: ${spec.catchSummary}`;
    const help = makeHelpToggle(detailText);
    const titleWrap = el('div', 'sheet-nav');
    add(titleWrap, el('div', 'pact-clan', spec.name), help.btn);
    add(headRow, titleWrap);

    const chips = pactTradeoffChips(offer);
    const getGroup = el('div', 'pact-group');
    const getRow = el('div', 'sheet-chips');
    for (const c of chips.get) add(getRow, c);
    add(getGroup, el('div', 'pact-group-lbl get', 'YOU GET'), getRow);

    const costGroup = el('div', 'pact-group');
    if (offer.walkedOut) {
      const r = el('div', 'sheet-chips');
      add(r, chip('Stormed out — unavailable', 'red'));
      add(costGroup, el('div', 'pact-group-lbl cost', 'STATUS'), r);
    } else {
      const r = el('div', 'sheet-chips');
      for (const c of chips.cost) add(r, c);
      if (
        state.activePact !== null &&
        state.activePact.factionId !== offer.factionId &&
        state.activePact.seasonsLeft > 0
      ) {
        const curName = FACTIONS[state.activePact.factionId].name.split(' ')[0] ?? 'Ally';
        add(r, chip(`Breaks ${curName} pact (−12, Trust −6%)`, 'red'));
      }
      if (r.childElementCount > 0) {
        add(costGroup, el('div', 'pact-group-lbl cost', 'TRADE-OFF'), r);
      }
    }

    const actions = el('div', 'pact-actions');
    const signBtn = el('button', 'pact-btn sign');
    signBtn.type = 'button';
    add(signBtn, el('span', '', offer.isCapstone ? t('CLAIM CHARTER') : t('SIGN PACT')));
    const cost = offer.isCapstone ? 0 : offer.sweetened ? spec.sweetMon : spec.baseMon;
    const cantAfford = cost < 0 && state.mon < -cost;
    if (cantAfford) add(signBtn, el('span', 'btn-sub', `Need ${String(-cost)}🪙`));
    signBtn.disabled = state.phase !== 'planning' || offer.walkedOut || cantAfford;
    signBtn.addEventListener('click', () => {
      const prevTrust = Math.round(state.trust);
      const prevStand = fst.standing;
      const prevNet = projectSeason(state).netMon;
      if (signPact(state, offer.factionId)) {
        const nextNet = projectSeason(state).netMon;
        const shortName = spec.name.split(' ')[0] ?? spec.name;
        showNotice(
          `${shortName} pact · Trust ${String(prevTrust)}→${String(Math.round(state.trust))}% · ${shortName} ${String(prevStand)}→${String(state.factions[offer.factionId].standing)} · Net ${String(prevNet)}→${String(nextNet)}🪙/t`,
        );
        lastCouncilSpeech = null;
        flushEvents();
        councilOverlay.hidden = true;
        syncAll();
      }
    });

    const counterBtn = el('button', 'pact-btn haggle');
    counterBtn.type = 'button';
    const failPct = Math.max(0, 100 - lev.chance);
    if (offer.isCapstone) {
      counterBtn.textContent = 'SWORN';
    } else if (offer.sweetened) {
      counterBtn.textContent = 'SWEETENED!';
    } else {
      add(
        counterBtn,
        el('span', '', `${t('COUNTER')} ${String(lev.chance)}%`),
        el('span', 'btn-sub', `${String(failPct)}% walk (-8)`),
      );
    }
    counterBtn.disabled =
      state.phase !== 'planning' || offer.sweetened || offer.walkedOut || offer.isCapstone;
    counterBtn.addEventListener('click', () => {
      focusedEnvoyIdx = idx;
      const res = counterOffer(state, offer.factionId);
      if (res === 'sweetened') {
        lastCouncilSpeech = { who: `${spec.name} • Terms Sweetened!`, quote: spec.quoteSweet };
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

    add(actions, signBtn, counterBtn);

    if (!offer.sweetened && !offer.walkedOut && !offer.isCapstone) {
      const other = state.envoyOffers.find((o) => o.factionId !== offer.factionId && !o.walkedOut);
      const otherName = other ? (FACTIONS[other.factionId].name.split(' ')[0] ?? 'Rival') : 'Rival';
      const bidBtn = el('button', 'pact-btn bid');
      bidBtn.type = 'button';
      if (state.biddingWarCooldown > 0) {
        add(
          bidBtn,
          el('span', '', 'BIDDING WAR'),
          el('span', 'btn-sub', `Cooldown: ${String(state.biddingWarCooldown)} seasons`),
        );
        bidBtn.disabled = true;
      } else {
        add(
          bidBtn,
          el('span', '', 'BIDDING WAR'),
          el('span', 'btn-sub', `Grand terms · ${otherName} −26 · Trust −8%`),
        );
        bidBtn.disabled = !canBid;
      }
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

    add(card, headRow, getGroup);
    if (costGroup.childElementCount > 0) add(card, costGroup);
    add(card, help.note, actions);
    add(councilGrid, card);
  });
}

function syncHud(): void {
  const proj = projectSeason(state);
  const tip = getAdvisorTip(state);

  seasonLbl.textContent = `S${String(state.season)}/${String(state.level.seasons)}`;
  yearLbl.textContent = String(seasonYear(state));
  monVal.textContent = `${String(state.mon)}🪙`;
  monDelta.textContent = `${proj.netMon >= 0 ? '+' : ''}${String(proj.netMon)}`;
  monDelta.className = proj.netMon < 0 ? 'd neg hide-xs' : 'd hide-xs';
  trustVal.textContent = `★${String(Math.round(state.trust))}%`;
  tollLbl.textContent = TOLL_POLICIES[state.policy].label;
  livesLbl.textContent = `♥${String(state.lives)}`;

  navyBtn.textContent = `⚓ ${String(state.fleets.length)}/${String(getNavalCap(state))}${navyUnreadDot ? ' ✦' : ''}`;
  speedBtn.textContent = state.speedMult === 2 ? '2x' : '1x';
  speedBtn.classList.toggle('active', state.speedMult === 2);

  // Floating Advisor Whisper (hidden while sheet is open or resolving)
  advisorPill.hidden = sheetOpen || state.phase !== 'planning';
  advisorBadge.textContent = tip.badge;
  advisorText.textContent = tip.text;
  advisorPill.classList.toggle('urgent', tip.focus === 'defend');

  // Civ VI Single Smart Primary CTA!
  if (state.phase === 'resolving') {
    smartCta.textContent = 'SAILING...';
    smartCta.className = '';
    smartCta.disabled = true;
    skipSailBtn.hidden = true;
  } else if (!proj.raidSafe) {
    smartCta.textContent = `⚠ DEFEND ${proj.threatLane.toUpperCase()}`;
    smartCta.className = 'danger';
    smartCta.disabled = false;
    skipSailBtn.hidden = false;
  } else if (state.envoyOffers.length > 0) {
    smartCta.textContent = `📜 ENVOYS (${String(state.envoyOffers.length)})`;
    smartCta.className = 'envoy';
    smartCta.disabled = false;
    skipSailBtn.hidden = false;
  } else {
    smartCta.textContent = `⛵ SAIL S${String(state.season)}`;
    smartCta.className = '';
    smartCta.disabled = false;
    skipSailBtn.hidden = true;
  }
}

function renderDesktopRail(): void {
  desktopRail.replaceChildren();
  const owned = getPlayerIslands(state);
  const forts2 = owned.filter((i) => i.fortLevel >= 2).length;
  const maxStand = Math.max(0, ...FACTION_ORDER.map((fid) => state.factions[fid].standing));
  const proj = projectSeason(state);

  const lead = getLeadingPath();
  add(desktopRail, el('div', 'rail-head', `★ ${lead.label.toUpperCase()} ${String(lead.pct)}%`));
  const leadGap = el('div', 'rail-row');
  leadGap.style.color = '#ffd257';
  add(leadGap, el('span', '', lead.gap));
  add(desktopRail, leadGap);
  add(desktopRail, el('div', 'rail-head', 'VICTORY PATHS'));
  const vRow = (lbl: string, val: string): HTMLElement => {
    const r = el('div', 'rail-row');
    add(r, el('span', '', lbl), el('span', '', val));
    return r;
  };
  add(
    desktopRail,
    vRow('Dominion', `${String(owned.length)}/6 · ${String(forts2)}/3 F2`),
    vRow('Wealth', `${String(state.mon)}/${String(WEALTH_TARGET_MON)}`),
    vRow('Kingmaker', `${String(maxStand)}/75 · ${String(owned.length)}/4`),
    vRow('Survive', `${String(seasonYear(state))}/1588`),
  );
  if (proj.monopolyBonus > 0) {
    add(desktopRail, vRow('Monopoly Link', `+${String(proj.monopolyBonus)}🪙`));
  }

  add(desktopRail, el('div', 'rail-head', 'ISLANDS'));
  for (const def of ISLANDS) {
    const isl = getIsland(state, def.id);
    if (!isl) continue;
    const tag =
      isl.owner === 'player'
        ? `F${String(isl.fortLevel)}`
        : isl.owner === 'rival'
          ? `P${String(isl.rivalPower)}`
          : isl.id === state.rivalClaimTargetId
            ? 'RACE!'
            : 'Open';
    const btn = el('button', 'rail-jump');
    btn.type = 'button';
    add(btn, el('span', '', def.name), el('span', '', tag));
    btn.style.color =
      isl.owner === 'player'
        ? '#ffd257'
        : isl.owner === 'rival'
          ? '#ff9c94'
          : isl.id === state.rivalClaimTargetId
            ? '#ff9c94'
            : '#dfd0b6';
    btn.addEventListener('click', () => {
      state.selectedIslandId = def.id;
      sheetOpen = true;
      syncAll();
    });
    add(desktopRail, btn);
  }
}

function renderMobileDeck(): void {
  if (sheetOpen || state.phase !== 'planning') {
    mobileDeck.hidden = true;
    return;
  }
  mobileDeck.hidden = false;
  mobileDeck.replaceChildren();
  const owned = getPlayerIslands(state);
  const forts2 = owned.filter((i) => i.fortLevel >= 2).length;
  const maxStand = Math.max(0, ...FACTION_ORDER.map((fid) => state.factions[fid].standing));

  const lead = getLeadingPath();
  const vicRow = el('div', 'mob-vic-row');
  const vp = (title: string, val: string): HTMLElement => {
    const isLead =
      title.toLowerCase() === lead.label.toLowerCase() ||
      (title === 'KING' && lead.label === 'Kingmaker');
    const d = el('div', 'mob-vic-pill');
    if (isLead) d.style.borderColor = '#ffd257';
    add(d, el('span', '', isLead ? `★ ${title}` : title), document.createTextNode(val));
    return d;
  };
  add(
    vicRow,
    vp('DOMINION', `${String(owned.length)}/6 · ${String(forts2)}F`),
    vp('WEALTH', `${String(state.mon)}/${String(WEALTH_TARGET_MON)}`),
    vp('KING', `${String(maxStand)}/75`),
    vp('YEAR', String(seasonYear(state))),
  );
  add(mobileDeck, vicRow);

  const islGrid = el('div', 'mob-isl-grid');
  for (const def of ISLANDS) {
    const isl = getIsland(state, def.id);
    if (!isl) continue;
    const isRace = isl.owner === 'neutral' && isl.id === state.rivalClaimTargetId;
    const tag =
      isl.owner === 'player'
        ? `F${String(isl.fortLevel)}`
        : isl.owner === 'rival'
          ? `P${String(isl.rivalPower)}`
          : isRace
            ? 'RACE!'
            : 'Open';
    const btn = el('button', isRace ? 'mob-isl-btn race' : 'mob-isl-btn');
    btn.type = 'button';
    add(btn, el('span', '', def.name.split(' ')[0] ?? def.name), el('span', '', tag));
    btn.style.color =
      isl.owner === 'player' ? '#ffd257' : isl.owner === 'rival' || isRace ? '#ff9c94' : '#dfd0b6';
    btn.addEventListener('click', () => {
      state.selectedIslandId = def.id;
      sheetOpen = true;
      syncAll();
    });
    add(islGrid, btn);
  }
  add(mobileDeck, islGrid);
}

function syncAll(): void {
  syncHud();
  renderIslandSheet();
  renderDesktopRail();
  renderMobileDeck();
}

function showEndScreen(): void {
  if (!reported) {
    reported = true;
    reportScore(state.score);
  }
  reportPlaying(false);
  pause.setAvailable(false);
  closeAllModals();
  sheetOpen = false;
  if (state.phase === 'won') {
    const vt = victoryTitle(state.victoryKind);
    overTitle.textContent = t(vt.title);
    overSub.textContent = t(vt.subtitle);
    const crest =
      state.victoryKind === 'dominion'
        ? '👑'
        : state.victoryKind === 'wealth'
          ? '💰'
          : state.victoryKind === 'diplomacy'
            ? '🤝'
            : '⏳';
    saveMastery(state.level.id, state.score, crest);
    renderHouseButtons();
  } else {
    overTitle.textContent = t('NOSHIMA FALLS');
    overSub.textContent = t('Rival fleets breached the Sea-Castle. Refit & bargain anew!');
  }

  const epilogueSpeaker: 0 | 1 | 2 | 3 =
    state.phase === 'lost'
      ? 1
      : state.victoryKind === 'wealth'
        ? 2
        : state.victoryKind === 'dominion'
          ? 0
          : 3;
  const epilogueQuote =
    state.phase === 'lost'
      ? '“The tide turned against Noshima today — refit the kobaya fleet and reclaim the strait.”'
      : state.victoryKind === 'dominion'
        ? '“Every beacon across the Geiyo islands answers your flag. The Inland Sea is yours.”'
        : state.victoryKind === 'wealth'
          ? '“Silver from Kyoto to Macao flows under your safe-passage crest.”'
          : state.victoryKind === 'diplomacy'
            ? '“Rival warlords kneel to your charters — peace bought by clever bargaining.”'
            : '“Neither Mori nor Oda broke your independence. Noshima stands free into history.”';
  const sortedFactions = [...FACTION_ORDER].sort(
    (a, b) => state.factions[b].standing - state.factions[a].standing,
  );
  const topFid = sortedFactions[0] ?? 'mori';
  const botFid = sortedFactions[sortedFactions.length - 1] ?? 'oda';
  const topName = FACTIONS[topFid].name.split(' ')[0] ?? topFid;
  const botName = FACTIONS[botFid].name.split(' ')[0] ?? botFid;
  const totalBetrayals = FACTION_ORDER.reduce((acc, f) => acc + state.factions[f].betrayals, 0);
  const recapText = `Top ally: ${topName} (${state.factions[topFid].standing >= 0 ? '+' : ''}${String(state.factions[topFid].standing)}) · Rival: ${botName} (${String(state.factions[botFid].standing)}) · Toll: ${TOLL_POLICIES[state.policy].label} · Betrayals: ${String(totalBetrayals)}`;
  overEpilogue.replaceChildren(
    renderCastPortrait(epilogueSpeaker, 'vig-pic'),
    el('div', 'vig-quote', `${epilogueQuote}  [${recapText}]`),
  );

  overStats.replaceChildren();
  const stats: readonly [string, string][] = [
    [t('FINAL SCORE'), String(state.score)],
    [t('ISLANDS HELD'), `${String(getPlayerIslands(state).length)}/8`],
    [t('LIFETIME TRADE'), `${String(state.lifetimeTrade)}🪙`],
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
  sheetOpen = false;
  navySubTab = 'squadrons';
  focusedEnvoyIdx = 0;
  lastCouncilSpeech = null;
  inRun = true;
  reported = false;
  seenUnlocks.clear();
  navyUnreadDot = false;
  crisisVignetteShown = false;
  unlockToast.hidden = true;
  titleOverlay.hidden = true;
  overOverlay.hidden = true;
  closeAllModals();
  pause.setAvailable(true);
  reportPlaying(true);
  unlockAudio();
  syncAll();
  const firstRun = !hasSeenHowto();
  showVignette({
    speaker: 3,
    tag: `1555 • ${level.house.toUpperCase()}`,
    title: 'THE STRAIT OPENS',
    quote:
      '“Hold the 10-knot Geiyo Strait, tax passing merchants, and out-bargain the warlords before Hideyoshi’s 1588 edict.”',
    showGoals: firstRun,
    buttonLabel: 'PLAY!',
    onDone: () => {
      if (firstRun) markHowtoSeen();
    },
  });
}

function clientToWorld(clientX: number, clientY: number): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const u = (clientX - rect.left) / Math.max(1, rect.width);
  const v = (clientY - rect.top) / Math.max(1, rect.height);
  return { x: u * WORLD_W, y: v * WORLD_H };
}

canvas.addEventListener('pointerdown', (ev) => {
  if (!inRun || pause.paused || anyModalOpen()) return;
  unlockAudio();
  const pt = clientToWorld(ev.clientX, ev.clientY);
  let hitId: number | null = null;
  let bestDist = 38;
  for (const def of ISLANDS) {
    const d = Math.hypot(def.x - pt.x, def.y - pt.y);
    if (d < bestDist) {
      bestDist = d;
      hitId = def.id;
    }
  }
  if (hitId !== null) {
    state.selectedIslandId = hitId;
    sheetOpen = true;
  } else {
    sheetOpen = false;
  }
  syncAll();
});

advisorPill.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  const tip = getAdvisorTip(state);
  if (tip.targetIslandId !== null) {
    state.selectedIslandId = tip.targetIslandId;
    sheetOpen = true;
    syncAll();
  } else if (tip.focus === 'bargain') {
    focusedEnvoyIdx = 0;
    lastCouncilSpeech = null;
    renderCouncil();
    councilOverlay.hidden = false;
  } else if (tip.focus === 'fleet' || tip.focus === 'defend') {
    navySubTab = tip.focus === 'fleet' ? 'build' : 'squadrons';
    renderNavyModal();
    navyModal.hidden = false;
  } else if (tip.focus === 'sail' && startSeasonResolution(state)) {
    sheetOpen = false;
    flushEvents();
    syncAll();
  }
});

smartCta.addEventListener('click', () => {
  if (!inRun || pause.paused || state.phase !== 'planning') return;
  unlockAudio();
  const proj = projectSeason(state);
  if (!proj.raidSafe) {
    navySubTab = 'squadrons';
    renderNavyModal();
    navyModal.hidden = false;
  } else if (state.envoyOffers.length > 0) {
    focusedEnvoyIdx = 0;
    lastCouncilSpeech = null;
    renderCouncil();
    councilOverlay.hidden = false;
  } else if (startSeasonResolution(state)) {
    sheetOpen = false;
    flushEvents();
    syncAll();
  }
});

skipSailBtn.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  unlockAudio();
  sheetOpen = false;
  closeAllModals();
  if (startSeasonResolution(state)) {
    flushEvents();
    syncAll();
  }
});

seasonChip.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  renderBriefModal();
  briefModal.hidden = false;
});
briefBtn.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  renderBriefModal();
  briefModal.hidden = false;
});
buttonById('brief-close').addEventListener('click', () => {
  briefModal.hidden = true;
});
briefGamble.addEventListener('click', () => {
  if (toggleGalleonGamble(state)) {
    flushEvents();
    syncAll();
    renderBriefModal();
  }
});
buttonById('ledger-close').addEventListener('click', () => {
  ledgerModal.hidden = true;
  if (state.season === 6 && state.level.seasons >= 8 && !crisisVignetteShown) {
    crisisVignetteShown = true;
    showVignette({
      speaker: 1,
      tag: `${String(seasonYear(state))} • CRISIS`,
      title: 'HIDEYOSHI’S ARMADA',
      quote:
        '“The Regent demands control of the Seto Inland Sea! Raids surge +30% — but fleeing merchants pay +20%.”',
      crisis: true,
      buttonLabel: 'PLAN TURN',
    });
    return;
  }
  renderBriefModal();
  briefModal.hidden = false;
});
ledgerHelp.addEventListener('click', () => {
  const opening = ledgerBreakdown.hidden === true;
  ledgerBreakdown.hidden = !opening;
  ledgerHelp.classList.toggle('open', opening);
});
buttonById('brief-howto').addEventListener('click', () => {
  briefModal.hidden = true;
  vignetteCallback = null;
  howtoModal.hidden = false;
});
buttonById('title-howto').addEventListener('click', () => {
  vignetteCallback = null;
  howtoModal.hidden = false;
});
buttonById('pause-howto').addEventListener('click', () => {
  vignetteCallback = null;
  howtoModal.hidden = false;
});
buttonById('howto-close').addEventListener('click', () => {
  markHowtoSeen();
  howtoModal.hidden = true;
  if (vignetteCallback) {
    const cb = vignetteCallback;
    vignetteCallback = null;
    cb();
  }
});
vigContinue.addEventListener('click', () => {
  vignetteModal.hidden = true;
  if (vignetteCallback) {
    const cb = vignetteCallback;
    vignetteCallback = null;
    cb();
  }
});

trustChip.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  renderTollModal();
  tollModal.hidden = false;
});
buttonById('toll-close').addEventListener('click', () => {
  tollModal.hidden = true;
});

navyBtn.addEventListener('click', () => {
  if (!inRun || pause.paused) return;
  navyUnreadDot = false;
  syncHud();
  renderNavyModal();
  navyModal.hidden = false;
});
buttonById('navy-close').addEventListener('click', () => {
  navyModal.hidden = true;
});

buttonById('district-close').addEventListener('click', () => {
  districtModal.hidden = true;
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

speedBtn.addEventListener('click', () => {
  state.speedMult = state.speedMult === 1 ? 2 : 1;
  syncHud();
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
    if (anyModalOpen()) {
      closeAllModals();
      return;
    }
    if (sheetOpen) {
      sheetOpen = false;
      syncAll();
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
  } else if (ev.key === ' ' && !anyModalOpen()) {
    ev.preventDefault();
    if (startSeasonResolution(state)) {
      sheetOpen = false;
      flushEvents();
      syncAll();
    }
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
        const seasonChanged = state.season !== lastSeason;
        if (seasonChanged) {
          reportProgress(state.seasonsCleared, state.level.seasons);
          lastCouncilSpeech = null;
          sheetOpen = false;
        }
        lastPhase = state.phase;
        lastSeason = state.season;
        syncAll();
        if (state.phase === 'won' || state.phase === 'lost') {
          showEndScreen();
        } else if (seasonChanged && state.phase === 'planning') {
          if (state.lastLedger !== null) {
            renderLedgerModal();
            ledgerModal.hidden = false;
          } else {
            renderBriefModal();
            briefModal.hidden = false;
          }
        }
      }
    }
  },
  () => {
    drawWorld(ctx, state, sheetOpen);
  },
);
