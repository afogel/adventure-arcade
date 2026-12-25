/**
 * Pure turn-based Civ-lite simulation engine for Murakeep! (Murakami Maritime Strategy).
 * Handles 8 Geiyo Islands (claiming, forts, traits, districts), tiered Murakami suigun fleets,
 * naval doctrines, Hozen toll economy, persistent 4-faction diplomacy (counter-offers, bidding wars,
 * sworn capstones), procedural seasonal events, victory paths, and animated season resolution.
 */
import {
  DISTRICTS,
  DOCTRINES,
  EVENT_POOL,
  FACTION_ORDER,
  FACTIONS,
  FINAL_EDICT_EVENT,
  FORT_TIERS,
  ISLAND_TRAITS,
  ISLANDS,
  LANES,
  OPENING_EVENT,
  ORDER_CYCLE,
  SHIP_CLASSES,
  TOLL_POLICIES,
  type DistrictKind,
  type DoctrineId,
  type FactionId,
  type FleetOrder,
  type IslandOwner,
  type LaneId,
  type MurakeepLevel,
  type SeasonEventDef,
  type ShipClass,
  type TidePhase,
  type TollPolicy,
  type TraitId,
  type VictoryKind,
  type Waypoint,
} from './config';

export type GamePhase = 'planning' | 'resolving' | 'won' | 'lost';

export type GameEvent =
  | 'build'
  | 'upgrade'
  | 'claim'
  | 'ship'
  | 'order'
  | 'toll'
  | 'firebomb'
  | 'sink'
  | 'breach'
  | 'conch'
  | 'policy'
  | 'bargain_ok'
  | 'bargain_fail'
  | 'pact'
  | 'victory'
  | 'defeat';

export interface IslandState {
  readonly id: number;
  owner: IslandOwner;
  trait: TraitId;
  fortLevel: 0 | 1 | 2 | 3;
  district: DistrictKind;
  districtLevel: 0 | 1 | 2;
  rivalPower: number;
}

export interface FleetUnit {
  readonly id: number;
  readonly kind: ShipClass;
  readonly name: string;
  islandId: number;
  order: FleetOrder;
  hp: number;
  readonly maxHp: number;
  veterancy: number;
}

export interface FactionState {
  readonly id: FactionId;
  standing: number; // -100..100
  pactsSigned: number;
  betrayals: number;
  capstoneClaimed: boolean;
}

export interface ActivePact {
  readonly factionId: FactionId;
  readonly sweetened: boolean;
  seasonsLeft: number;
}

export interface EnvoyOffer {
  readonly factionId: FactionId;
  sweetened: boolean;
  walkedOut: boolean;
  bidded: boolean;
  readonly isCapstone: boolean;
}

export interface VisualVessel {
  readonly sprite:
    'kohaya' | 'sekibune' | 'atakebune' | 'merchant' | 'carrack' | 'raider' | 'ironclad';
  readonly lane: LaneId;
  readonly friendly: boolean;
  progress: number;
  readonly startAt: number;
  readonly speed: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  hitFlash: number;
}

export interface VisualShot {
  readonly kind: 'horoku' | 'matchlock';
  readonly startX: number;
  readonly startY: number;
  readonly targetX: number;
  readonly targetY: number;
  t: number;
  readonly duration: number;
}

export interface FxBurst {
  readonly kind: 'boom' | 'ring' | 'capture' | 'conch';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly color: string;
  age: number;
  readonly duration: number;
}

export interface FloatText {
  readonly text: string;
  readonly x: number;
  y: number;
  readonly color: string;
  age: number;
  readonly duration: number;
}

export interface SeasonBanner {
  readonly tag: string;
  readonly title: string;
  readonly lore: string;
  readonly speaker: 0 | 1 | 2 | 3;
  timer: number;
}

export interface IslandAdjacency {
  readonly tradeCorridor: boolean;
  readonly armedYard: boolean;
}

export interface SeasonLedger {
  readonly season: number;
  readonly year: number;
  readonly tide: TidePhase;
  readonly crisisActive: boolean;
  readonly grossIncome: number;
  readonly upkeep: number;
  readonly netMon: number;
  readonly trustDelta: number;
  readonly monopolyBonus: number;
  readonly galleonEarned: number;
  readonly odaBlockade: boolean;
  readonly threatLane: LaneId;
  readonly raidPower: number;
  readonly laneDefense: number;
  readonly raidRepelled: boolean;
  readonly castleDamage: number;
  readonly capturedCount: number;
  readonly rivalBeat: string;
  readonly breakdown: readonly { readonly label: string; readonly value: number }[];
}

export interface SeasonProjection {
  readonly grossIncome: number;
  readonly upkeep: number;
  readonly overextensionUpkeep: number;
  readonly netMon: number;
  readonly trustDelta: number;
  readonly threatLane: LaneId;
  readonly raidPower: number;
  readonly laneDefense: number;
  readonly raidSafe: boolean;
  readonly ironcladThreat: boolean;
  readonly boycottActive: boolean;
  readonly monopolyBonus: number;
  readonly crisisActive: boolean;
  readonly odaBlockade: boolean;
  readonly otomoGalleon: boolean;
  readonly kurushimaAid: boolean;
  readonly galleonBonus: number;
  readonly tideTradeMult: number;
  readonly tideRaidMult: number;
  readonly assaultMult: number;
}

export interface SeasonResolutionOutcome {
  readonly netMon: number;
  readonly grossIncome: number;
  readonly upkeep: number;
  readonly trustDelta: number;
  readonly threatLane: LaneId;
  readonly raidPower: number;
  readonly laneDefense: number;
  readonly raidRepelled: boolean;
  readonly castleDamage: number;
  readonly capturedIslands: readonly number[];
  readonly failedAssaults: readonly number[];
  readonly damagedFleetIds: readonly number[];
  readonly headline: string;
}

export interface GameState {
  readonly level: MurakeepLevel;
  phase: GamePhase;
  victoryKind: VictoryKind | null;
  season: number;
  mon: number;
  lives: number;
  readonly maxLives: number;
  trust: number;
  policy: TollPolicy;
  islands: IslandState[];
  fleets: FleetUnit[];
  doctrines: DoctrineId[];
  rivalClaimTargetId: number | null;
  biddingWarCooldown: number;
  giftSentThisSeason: boolean;
  factions: Record<FactionId, FactionState>;
  activePact: ActivePact | null;
  envoyOffers: EnvoyOffer[];
  currentEvent: SeasonEventDef;
  eventDeck: SeasonEventDef[];
  retaliationFaction: FactionId | null;
  selectedIslandId: number;
  tidePhase: TidePhase;
  galleonGamble: boolean;
  lastLedger: SeasonLedger | null;
  score: number;
  lifetimeTrade: number;
  islandsClaimed: number;
  raidsRepelled: number;
  pactsSigned: number;
  hagglesWon: number;
  biddingWars: number;
  independentSeasons: number;
  seasonsCleared: number;
  nextFleetId: number;
  resolveTimer: number;
  pendingOutcome: SeasonResolutionOutcome | null;
  lastHeadline: string;
  vessels: VisualVessel[];
  shots: VisualShot[];
  fx: FxBurst[];
  popups: FloatText[];
  banner: SeasonBanner | null;
  speedMult: 1 | 2;
  elapsed: number;
  events: GameEvent[];
}

export const RESOLVE_DURATION = 3.2;

interface LaneMetrics {
  readonly points: readonly Waypoint[];
  readonly segLengths: readonly number[];
  readonly totalLength: number;
}

function buildLaneMetrics(points: readonly Waypoint[]): LaneMetrics {
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segLengths.push(len);
    total += len;
  }
  return { points, segLengths, totalLength: Math.max(1, total) };
}

export const LANE_METRICS: Readonly<Record<LaneId, LaneMetrics>> = {
  north: buildLaneMetrics(LANES.north),
  mid: buildLaneMetrics(LANES.mid),
  south: buildLaneMetrics(LANES.south),
};

export function sampleLane(
  lane: LaneId,
  t: number,
): { x: number; y: number; dx: number; dy: number } {
  const m = LANE_METRICS[lane];
  const clamped = Math.max(0, Math.min(1, t));
  let dist = clamped * m.totalLength;
  for (let i = 0; i < m.segLengths.length; i++) {
    const seg = m.segLengths[i] ?? 1;
    const a = m.points[i];
    const b = m.points[i + 1];
    if (!a || !b) continue;
    if (dist <= seg || i === m.segLengths.length - 1) {
      const f = seg > 0 ? Math.max(0, Math.min(1, dist / seg)) : 0;
      return {
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        dx: (b.x - a.x) / Math.max(0.001, seg),
        dy: (b.y - a.y) / Math.max(0.001, seg),
      };
    }
    dist -= seg;
  }
  const last = m.points[m.points.length - 1] ?? { x: 288, y: 168 };
  return { x: last.x, y: last.y, dx: 1, dy: 0 };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function shuffled<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    const swap = arr[j];
    if (tmp !== undefined && swap !== undefined) {
      arr[i] = swap;
      arr[j] = tmp;
    }
  }
  return arr;
}

const FLEET_NAMES: Readonly<Record<ShipClass, readonly string[]>> = {
  kohaya: ['Takeyoshi', 'Hayabusa', 'Shio-Kaze', 'Noshima', 'Uzu-Maru', 'Chidori'],
  sekibune: ['Kizugawa', 'Aki-Maru', 'Seto-O', 'Geiyo', 'Hino-Maru', 'Kuroshio'],
  atakebune: ['Noshima-O', 'Murakami', 'Ryujin', 'Tenka-Maru'],
};

function makeFleetName(kind: ShipClass, id: number): string {
  const list = FLEET_NAMES[kind];
  return list[(id - 1) % list.length] ?? `${kind}-${String(id)}`;
}

export function seasonYear(state: Pick<GameState, 'season' | 'level'>): number {
  if (state.season >= state.level.seasons) return 1588;
  const span = 1588 - 1555;
  const step = span / Math.max(1, state.level.seasons - 1);
  return Math.round(1555 + (state.season - 1) * step);
}

export function getIsland(state: GameState, islandId: number): IslandState | undefined {
  return state.islands.find((isl) => isl.id === islandId);
}

export function getIslandDef(islandId: number): (typeof ISLANDS)[number] | undefined {
  return ISLANDS.find((isl) => isl.id === islandId);
}

export function hasDoctrine(state: Pick<GameState, 'doctrines'>, id: DoctrineId): boolean {
  return state.doctrines.includes(id);
}

export function isTollLockedFair(state: Pick<GameState, 'activePact'>): boolean {
  if (!state.activePact) return false;
  return FACTIONS[state.activePact.factionId].lockFairToll;
}

export function getPlayerIslands(state: Pick<GameState, 'islands'>): IslandState[] {
  return state.islands.filter((isl) => isl.owner === 'player');
}

export function getMaxShipyardLevel(state: Pick<GameState, 'islands'>): 0 | 1 | 2 {
  let max: 0 | 1 | 2 = 0;
  for (const isl of state.islands) {
    if (isl.owner === 'player' && isl.district === 'shipyard' && isl.districtLevel > max) {
      max = isl.districtLevel;
    }
  }
  return max;
}

export function getNavalCap(state: Pick<GameState, 'level' | 'islands'>): number {
  let cap = 3 + state.level.extraCap;
  for (const isl of state.islands) {
    if (isl.owner !== 'player') continue;
    if (isl.fortLevel >= 1) {
      const fort = FORT_TIERS[isl.fortLevel - 1];
      if (fort) cap += fort.capBonus;
    }
    cap += ISLAND_TRAITS[isl.trait].capBonus;
    if (isl.district !== 'none' && isl.districtLevel >= 1) {
      const d = DISTRICTS[isl.district];
      cap += d.capBonus[isl.districtLevel - 1] ?? 0;
    }
  }
  return cap;
}

export function isCrisisSeason(state: GameState): boolean {
  return state.level.seasons >= 8 && (state.season === 6 || state.season === 7);
}

export function getAssaultPowerMult(state: GameState): number {
  let mult = state.tidePhase === 'ebb' ? 1.25 : 1;
  if (state.factions.kurushima.standing >= 20) mult *= 1.2;
  return mult;
}

export function getIslandAdjacency(
  state: GameState,
  islandId: number,
  hypotheticalDistrict?: DistrictKind,
): IslandAdjacency {
  const isl = getIsland(state, islandId);
  const def = getIslandDef(islandId);
  if (!isl || !def || isl.owner !== 'player') {
    return { tradeCorridor: false, armedYard: false };
  }
  const kind = hypotheticalDistrict ?? isl.district;
  let hasEntrepot = false;
  let hasArsenal = false;
  let hasSekisho = false;
  let hasShipyard = false;
  for (const nid of def.neighbors) {
    const n = getIsland(state, nid);
    if (n?.owner !== 'player') continue;
    if (n.district === 'entrepot') hasEntrepot = true;
    if (n.district === 'arsenal') hasArsenal = true;
    if (n.district === 'sekisho') hasSekisho = true;
    if (n.district === 'shipyard') hasShipyard = true;
  }
  return {
    tradeCorridor: (kind === 'sekisho' && hasEntrepot) || (kind === 'entrepot' && hasSekisho),
    armedYard: (kind === 'shipyard' && hasArsenal) || (kind === 'arsenal' && hasShipyard),
  };
}

export function getMonopolyLinks(state: GameState): number {
  const seen = new Set<string>();
  let count = 0;
  for (const isl of state.islands) {
    if (isl.owner !== 'player') continue;
    const def = getIslandDef(isl.id);
    if (!def) continue;
    for (const nid of def.neighbors) {
      const n = getIsland(state, nid);
      if (n?.owner !== 'player') continue;
      const key =
        isl.id < nid ? `${String(isl.id)}-${String(nid)}` : `${String(nid)}-${String(isl.id)}`;
      if (!seen.has(key)) {
        seen.add(key);
        count += 1;
      }
    }
  }
  return count;
}

export function toggleGalleonGamble(state: GameState): boolean {
  if (state.phase !== 'planning') return false;
  state.galleonGamble = !state.galleonGamble;
  state.events.push('upgrade');
  return true;
}

export function getRepairCost(state: GameState, fleetId: number): number {
  const fl = state.fleets.find((f) => f.id === fleetId);
  if (!fl || fl.hp >= fl.maxHp) return 0;
  const isl = getIsland(state, fl.islandId);
  if (isl?.owner === 'player' && (isl.district === 'shipyard' || isl.trait === 'harbor')) {
    return 0;
  }
  const base = state.tidePhase === 'slack' ? 9 : 18;
  const hasAlly = Object.values(state.factions).some((f) => f.standing >= 30);
  return hasAlly ? Math.max(1, Math.round(base * 0.9)) : base;
}

export function getFleetPower(state: GameState, fleet: FleetUnit, vsIronclad = false): number {
  const spec = SHIP_CLASSES[fleet.kind];
  const hpFactor = 0.45 + 0.55 * (fleet.hp / Math.max(1, fleet.maxHp));
  let power = spec.power * hpFactor;
  if (hasDoctrine(state, 'horoku') && fleet.kind === 'sekibune' && !vsIronclad) {
    power *= 1.35;
  }
  if (hasDoctrine(state, 'matchlock') && vsIronclad) {
    power *= 1.5;
  }
  if (fleet.kind === 'atakebune' && vsIronclad) {
    power *= 1.25;
  }
  if (state.activePact) {
    const p = FACTIONS[state.activePact.factionId];
    power *= state.activePact.sweetened ? p.sweetPowerMult : p.powerMult;
  }
  const isl = getIsland(state, fleet.islandId);
  if (isl?.owner === 'player' && isl.district === 'shipyard' && isl.districtLevel >= 2) {
    power += 2;
  }
  if (getIslandAdjacency(state, fleet.islandId).armedYard) {
    power += 2;
  }
  power += fleet.veterancy * 2;
  return Math.round(power);
}

export function getTotalFleetPower(state: GameState): number {
  let total = 0;
  for (const f of state.fleets) total += getFleetPower(state, f, false);
  return total;
}

export function getIslandDefense(state: GameState, islandId: number, vsIronclad = false): number {
  const isl = getIsland(state, islandId);
  if (isl?.owner !== 'player') return 0;
  let def = 0;
  if (isl.fortLevel >= 1) {
    const fort = FORT_TIERS[isl.fortLevel - 1];
    if (fort) def += fort.defense;
  }
  def += ISLAND_TRAITS[isl.trait].defenseBonus;
  if (hasDoctrine(state, 'pilots')) def += 3;
  if (isl.district !== 'none' && isl.districtLevel >= 1) {
    const d = DISTRICTS[isl.district];
    let dDef = d.defenseBonus[isl.districtLevel - 1] ?? 0;
    if (isl.district === 'arsenal') {
      if (hasDoctrine(state, 'horoku') && !vsIronclad) dDef = Math.round(dDef * 1.35);
      if (isl.districtLevel >= 2 && vsIronclad) dDef = Math.round(dDef * 1.45);
    }
    def += dDef;
  }
  return def;
}

export function getLaneDefense(state: GameState, lane: LaneId, vsIronclad = false): number {
  let total = 0;
  for (const isl of state.islands) {
    if (isl.owner !== 'player') continue;
    const def = getIslandDef(isl.id);
    if (def?.lanes.includes(lane) !== true) continue;
    total += getIslandDefense(state, isl.id, vsIronclad);
  }
  for (const fleet of state.fleets) {
    if (fleet.order !== 'patrol' && fleet.order !== 'escort') continue;
    const def = getIslandDef(fleet.islandId);
    if (def?.lanes.includes(lane) !== true) continue;
    const mult = fleet.order === 'patrol' ? 1.15 : 0.65;
    total += Math.round(getFleetPower(state, fleet, vsIronclad) * mult);
  }
  return total;
}

export function getBuildDiscount(state: GameState, islandId?: number): number {
  let disc = 0;
  if (islandId !== undefined) {
    const isl = getIsland(state, islandId);
    if (isl) disc += ISLAND_TRAITS[isl.trait].buildDiscount;
  }
  if (state.activePact) {
    const p = FACTIONS[state.activePact.factionId];
    disc += state.activePact.sweetened ? p.sweetBuildDiscount : p.buildDiscount;
  }
  return clamp(disc, 0, 0.55);
}

export function getClaimCost(state: GameState, islandId: number): number {
  const def = getIslandDef(islandId);
  if (!def) return 999;
  let disc = getBuildDiscount(state, islandId) + state.currentEvent.claimDiscount;
  if (hasDoctrine(state, 'pilots')) disc += 0.3;
  // Stationing a Kohaya/fleet on or adjacent with claim order grants claim discount!
  let bestFleetDisc = 0;
  for (const f of state.fleets) {
    if (f.islandId === islandId || f.order === 'claim') {
      bestFleetDisc = Math.max(bestFleetDisc, SHIP_CLASSES[f.kind].claimDiscount);
    }
  }
  disc += bestFleetDisc;
  return Math.max(20, Math.round(def.claimCost * (1 - clamp(disc, 0, 0.6))));
}

export function isIslandReachable(state: GameState, islandId: number): boolean {
  const def = getIslandDef(islandId);
  if (!def) return false;
  if (state.fleets.some((f) => f.islandId === islandId)) return true;
  for (const nId of def.neighbors) {
    const neighbor = getIsland(state, nId);
    if (neighbor?.owner === 'player') return true;
  }
  return false;
}

export const FREE_ISLAND_CAP = 3;
export const OVEREXTENSION_PER_ISLAND = 8;

export function getOverextensionUpkeep(playerIslandCount: number): number {
  return Math.max(0, playerIslandCount - FREE_ISLAND_CAP) * OVEREXTENSION_PER_ISLAND;
}

export interface IslandTurf {
  readonly factionId: FactionId;
  readonly delta: number;
  readonly rivalId: FactionId;
  readonly rivalDelta: number;
}

const ISLAND_TURF: Readonly<Record<number, IslandTurf>> = {
  1: { factionId: 'kurushima', delta: 8, rivalId: 'otomo', rivalDelta: -6 }, // Taizaki
  2: { factionId: 'mori', delta: 8, rivalId: 'oda', rivalDelta: -4 }, // Innoshima
  3: { factionId: 'otomo', delta: 8, rivalId: 'kurushima', rivalDelta: -4 }, // Oshima Bay
  4: { factionId: 'oda', delta: -10, rivalId: 'mori', rivalDelta: 6 }, // Hakatajima
  5: { factionId: 'oda', delta: -12, rivalId: 'mori', rivalDelta: 6 }, // Omishima
  6: { factionId: 'kurushima', delta: -10, rivalId: 'otomo', rivalDelta: 8 }, // Kurushima
  7: { factionId: 'oda', delta: -10, rivalId: 'mori', rivalDelta: 6 }, // Iwagi Cape
};

export function getIslandTurf(islandId: number): IslandTurf | null {
  return ISLAND_TURF[islandId] ?? null;
}

export function canClaimIsland(state: GameState, islandId: number): boolean {
  if (state.phase !== 'planning') return false;
  const isl = getIsland(state, islandId);
  if (isl?.owner !== 'neutral') return false;
  if (!isIslandReachable(state, islandId)) return false;
  return state.mon >= getClaimCost(state, islandId);
}

export function getBribeCost(state: GameState, islandId: number): number {
  const isl = getIsland(state, islandId);
  if (isl?.owner !== 'rival') return 999;
  const base = 65 + isl.rivalPower * 4;
  const trustDisc = state.trust >= 70 ? 0.2 : 0;
  const houseDisc = state.level.id === 'noshima' ? 0.15 : 0;
  const standingDisc = state.factions.kurushima.standing >= 35 ? 0.2 : 0;
  return Math.max(45, Math.round(base * (1 - clamp(trustDisc + houseDisc + standingDisc, 0, 0.5))));
}

export function canBribeRivalIsland(state: GameState, islandId: number): boolean {
  if (state.phase !== 'planning') return false;
  const isl = getIsland(state, islandId);
  if (isl?.owner !== 'rival') return false;
  if (!isIslandReachable(state, islandId)) return false;
  return state.mon >= getBribeCost(state, islandId);
}

export function getFortUpgradeCost(state: GameState, islandId: number): number | null {
  const isl = getIsland(state, islandId);
  if (isl?.owner !== 'player') return null;
  if (isl.fortLevel === 3) return null;
  const next = FORT_TIERS[isl.fortLevel];
  let disc = getBuildDiscount(state, islandId);
  if (hasDoctrine(state, 'pilots')) disc += 0.3;
  return Math.max(25, Math.round(next.upgradeCost * (1 - clamp(disc, 0, 0.55))));
}

export function getDistrictCost(
  state: GameState,
  islandId: number,
  kind: Exclude<DistrictKind, 'none'>,
): number | null {
  const isl = getIsland(state, islandId);
  if (isl?.owner !== 'player') return null;
  const spec = DISTRICTS[kind];
  let raw: number;
  if (isl.district === kind) {
    if (isl.districtLevel >= 2) return null;
    raw = spec.costLv2;
  } else {
    raw = spec.costLv1;
  }
  let disc = getBuildDiscount(state, islandId);
  if (kind === 'shipyard') disc += state.level.shipDiscount;
  return Math.max(20, Math.round(raw * (1 - clamp(disc, 0, 0.55))));
}

export function getShipCost(state: GameState, kind: ShipClass): number {
  const spec = SHIP_CLASSES[kind];
  let disc = state.level.shipDiscount;
  let yards = 0;
  for (const isl of state.islands) {
    if (isl.owner === 'player' && isl.district === 'shipyard') {
      yards += isl.districtLevel;
    }
  }
  disc += Math.min(0.25, yards * 0.08);
  if (state.activePact?.factionId === 'kurushima') {
    disc += state.activePact.sweetened ? 0.22 : 0.15;
  }
  return Math.max(30, Math.round(spec.cost * (1 - clamp(disc, 0, 0.5))));
}

export function canCommissionShip(state: GameState, kind: ShipClass): boolean {
  if (state.phase !== 'planning') return false;
  if (state.fleets.length >= getNavalCap(state)) return false;
  const spec = SHIP_CLASSES[kind];
  if (getMaxShipyardLevel(state) < spec.minShipyardLv) return false;
  return state.mon >= getShipCost(state, kind);
}

export function getDoctrineCost(state: GameState, id: DoctrineId): number {
  const spec = DOCTRINES[id];
  const disc = getBuildDiscount(state);
  return Math.max(40, Math.round(spec.cost * (1 - clamp(disc, 0, 0.45))));
}

export function getStandingTier(standing: number): string {
  if (standing >= 60) return 'Sworn';
  if (standing >= 25) return 'Friendly';
  if (standing > -20) return 'Neutral';
  if (standing > -55) return 'Wary';
  return 'Hostile';
}

export function getBoardLeverageBreakdown(
  state: GameState,
  factionId: FactionId,
): { chance: number; reason: string } {
  const fSpec = FACTIONS[factionId];
  const fState = state.factions[factionId];
  let score = 26 + Math.round(state.trust * 0.34) + state.level.leverageBonus;
  score += Math.round(fState.standing * 0.22);

  // Island/Fort/District/Fleet global diplomatic presence
  let islandPresence = 0;
  let entrepots = 0;
  let sekishos = 0;
  let arsenals = 0;
  for (const isl of state.islands) {
    if (isl.owner !== 'player') continue;
    islandPresence += ISLAND_TRAITS[isl.trait].leverageBonus;
    if (isl.fortLevel >= 1) {
      const ft = FORT_TIERS[isl.fortLevel - 1];
      if (ft) islandPresence += ft.leverageBonus;
    }
    if (isl.district !== 'none' && isl.districtLevel >= 1) {
      islandPresence += DISTRICTS[isl.district].leverageBonus[isl.districtLevel - 1] ?? 0;
      if (isl.district === 'entrepot') entrepots += isl.districtLevel;
      if (isl.district === 'sekisho') sekishos += isl.districtLevel;
      if (isl.district === 'arsenal') arsenals += isl.districtLevel;
    }
  }
  score += Math.min(22, Math.round(islandPresence * 0.55));

  let showOfForce = 0;
  let fleetLev = 0;
  for (const fl of state.fleets) {
    fleetLev += SHIP_CLASSES[fl.kind].leverageBonus;
    if (fl.order === 'raid') showOfForce += 5;
  }
  score += Math.min(18, fleetLev) + Math.min(15, showOfForce);

  let reason: string;
  if (fSpec.leverageType === 'military') {
    const mil =
      Math.round(getTotalFleetPower(state) * 0.45) +
      arsenals * 3 +
      (hasDoctrine(state, 'matchlock') ? 6 : 0);
    score += Math.min(20, mil);
    reason = 'Fleet Power & Arsenals';
  } else if (fSpec.leverageType === 'trade') {
    const tr =
      entrepots * 7 +
      sekishos * 4 +
      (state.policy === 'fair' ? 6 : state.policy === 'extort' ? -12 : 0);
    score += clamp(tr, -12, 22);
    reason = 'Sea-Trust & Trade Ports';
  } else {
    const terr = getPlayerIslands(state).length * 4;
    score += Math.min(20, terr);
    reason = 'Geiyo Islands Held';
  }

  if (state.tidePhase === 'slack') {
    score += 10;
    reason += ' + Slack Tide';
  }

  return { chance: clamp(Math.round(score), 18, 94), reason };
}

function makeEnvoyPair(state: GameState): EnvoyOffer[] {
  const candidates = shuffled(FACTION_ORDER);
  // Prefer pairing rivals (mori vs oda, or otomo vs kurushima) ~65% of the time for juicy Bidding Wars!
  let pair: readonly [FactionId, FactionId];
  const r = Math.random();
  if (r < 0.36) {
    pair = ['mori', 'oda'];
  } else if (r < 0.68) {
    pair = ['otomo', 'kurushima'];
  } else {
    pair = [candidates[0] ?? 'mori', candidates[1] ?? 'otomo'];
  }
  return pair.map((factionId) => {
    const fState = state.factions[factionId];
    return {
      factionId,
      sweetened: false,
      walkedOut: false,
      bidded: false,
      isCapstone: fState.standing >= 60 && !fState.capstoneClaimed,
    };
  });
}

export function createGame(level: MurakeepLevel): GameState {
  const outerTraits = shuffled<TraitId>([
    'harbor',
    'cedar',
    'silver',
    'crag',
    'shrine',
    'choke',
    'harbor',
  ]);
  let tIdx = 0;

  const islands: IslandState[] = ISLANDS.map((def) => {
    const owned = level.startIslands.includes(def.id);
    const startDist = level.startDistricts.find((d) => d.islandId === def.id);
    const isRival = !owned && def.rivalPower > 0;
    const trait: TraitId = def.capital ? 'choke' : (outerTraits[tIdx++] ?? 'harbor');
    return {
      id: def.id,
      owner: owned ? 'player' : isRival ? 'rival' : 'neutral',
      trait,
      fortLevel: owned ? (def.capital ? 2 : 1) : 0,
      district: startDist ? startDist.kind : 'none',
      districtLevel: startDist ? 1 : 0,
      rivalPower: isRival ? def.rivalPower : 0,
    };
  });

  let nextFleetId = 1;
  const fleets: FleetUnit[] = level.startFleets.map((kind, idx) => {
    const spec = SHIP_CLASSES[kind];
    const homeId = level.startIslands[idx % level.startIslands.length] ?? 0;
    const id = nextFleetId++;
    return {
      id,
      kind,
      name: makeFleetName(kind, id),
      islandId: homeId,
      order: idx === 0 ? 'escort' : 'patrol',
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      veterancy: 0,
    };
  });

  const factions: Record<FactionId, FactionState> = {
    mori: {
      id: 'mori',
      standing: level.startStanding.mori,
      pactsSigned: 0,
      betrayals: 0,
      capstoneClaimed: false,
    },
    oda: {
      id: 'oda',
      standing: level.startStanding.oda,
      pactsSigned: 0,
      betrayals: 0,
      capstoneClaimed: false,
    },
    otomo: {
      id: 'otomo',
      standing: level.startStanding.otomo,
      pactsSigned: 0,
      betrayals: 0,
      capstoneClaimed: false,
    },
    kurushima: {
      id: 'kurushima',
      standing: level.startStanding.kurushima,
      pactsSigned: 0,
      betrayals: 0,
      capstoneClaimed: false,
    },
  };

  const state: GameState = {
    level,
    phase: 'planning',
    victoryKind: null,
    season: 1,
    mon: level.startMon,
    lives: level.startLives,
    maxLives: level.startLives,
    trust: level.startTrust,
    policy: 'fair',
    islands,
    fleets,
    doctrines: [],
    rivalClaimTargetId: null,
    biddingWarCooldown: 0,
    giftSentThisSeason: false,
    factions,
    activePact: null,
    envoyOffers: [],
    currentEvent: OPENING_EVENT,
    eventDeck: shuffled(EVENT_POOL),
    retaliationFaction: null,
    selectedIslandId: 0,
    tidePhase: OPENING_EVENT.tide,
    galleonGamble: false,
    lastLedger: null,
    score: 0,
    lifetimeTrade: 0,
    islandsClaimed: 0,
    raidsRepelled: 0,
    pactsSigned: 0,
    hagglesWon: 0,
    biddingWars: 0,
    independentSeasons: 0,
    seasonsCleared: 0,
    nextFleetId,
    resolveTimer: 0,
    pendingOutcome: null,
    lastHeadline: 'Season 1 (1555): Claim reefs, assign fleets, and bargain before sailing!',
    vessels: [],
    shots: [],
    fx: [],
    popups: [],
    banner: {
      tag: '1555 • SEASON 1',
      title: OPENING_EVENT.title,
      lore: OPENING_EVENT.lore,
      speaker: OPENING_EVENT.speaker,
      timer: 7.5,
    },
    speedMult: 1,
    elapsed: 0,
    events: [],
  };
  state.envoyOffers = makeEnvoyPair(state);
  return state;
}

export function setTollPolicy(state: GameState, policy: TollPolicy): boolean {
  if (state.phase !== 'planning') return false;
  if (isTollLockedFair(state) && policy !== 'fair') return false;
  if (state.policy === policy) return false;
  state.policy = policy;
  state.events.push('policy');
  return true;
}

export function claimIsland(state: GameState, islandId: number): boolean {
  if (!canClaimIsland(state, islandId)) return false;
  const isl = getIsland(state, islandId);
  const def = getIslandDef(islandId);
  if (!isl || !def) return false;
  const cost = getClaimCost(state, islandId);
  state.mon -= cost;
  isl.owner = 'player';
  isl.fortLevel = 1;
  if (state.rivalClaimTargetId === islandId) state.rivalClaimTargetId = null;
  const turf = getIslandTurf(islandId);
  if (turf) {
    state.factions[turf.factionId].standing = clamp(
      state.factions[turf.factionId].standing + turf.delta,
      -100,
      100,
    );
    state.factions[turf.rivalId].standing = clamp(
      state.factions[turf.rivalId].standing + turf.rivalDelta,
      -100,
      100,
    );
  }
  state.islandsClaimed += 1;
  state.score += 120;
  state.events.push('claim');
  state.fx.push({
    kind: 'capture',
    x: def.x,
    y: def.y,
    radius: 26,
    color: '#ffd257',
    age: 0,
    duration: 0.75,
  });
  state.popups.push({
    text: `${def.name.toUpperCase()} CLAIMED!`,
    x: def.x,
    y: def.y - 16,
    color: '#ffd257',
    age: 0,
    duration: 1.4,
  });
  return true;
}

export function bribeRivalIsland(state: GameState, islandId: number): boolean {
  if (!canBribeRivalIsland(state, islandId)) return false;
  const isl = getIsland(state, islandId);
  const def = getIslandDef(islandId);
  if (!isl || !def) return false;
  const cost = getBribeCost(state, islandId);
  state.mon -= cost;
  isl.owner = 'player';
  isl.fortLevel = 1;
  isl.rivalPower = 0;
  const turf = getIslandTurf(islandId);
  if (turf) {
    state.factions[turf.factionId].standing = clamp(
      state.factions[turf.factionId].standing + turf.delta,
      -100,
      100,
    );
    state.factions[turf.rivalId].standing = clamp(
      state.factions[turf.rivalId].standing + turf.rivalDelta,
      -100,
      100,
    );
  }
  state.islandsClaimed += 1;
  state.trust = clamp(state.trust + 4, 0, 100);
  state.score += 160;
  state.events.push('pact');
  state.fx.push({
    kind: 'capture',
    x: def.x,
    y: def.y,
    radius: 28,
    color: '#5df2ff',
    age: 0,
    duration: 0.8,
  });
  state.popups.push({
    text: 'GARRISON WON OVER!',
    x: def.x,
    y: def.y - 16,
    color: '#5df2ff',
    age: 0,
    duration: 1.5,
  });
  return true;
}

export function upgradeFort(state: GameState, islandId: number): boolean {
  if (state.phase !== 'planning') return false;
  const isl = getIsland(state, islandId);
  const def = getIslandDef(islandId);
  const cost = getFortUpgradeCost(state, islandId);
  if (!isl || !def || cost === null || state.mon < cost) return false;
  state.mon -= cost;
  isl.fortLevel = (isl.fortLevel + 1) as 2 | 3;
  state.score += isl.fortLevel === 3 ? 160 : 90;
  state.events.push('upgrade');
  state.fx.push({
    kind: 'ring',
    x: def.x,
    y: def.y,
    radius: 24,
    color: '#ffd257',
    age: 0,
    duration: 0.6,
  });
  state.popups.push({
    text: `FORT LV${String(isl.fortLevel)}!`,
    x: def.x,
    y: def.y - 14,
    color: '#ffd257',
    age: 0,
    duration: 1.2,
  });
  return true;
}

export function buildOrUpgradeDistrict(
  state: GameState,
  islandId: number,
  kind: Exclude<DistrictKind, 'none'>,
): boolean {
  if (state.phase !== 'planning') return false;
  const isl = getIsland(state, islandId);
  const def = getIslandDef(islandId);
  const cost = getDistrictCost(state, islandId, kind);
  if (!isl || !def || cost === null || state.mon < cost) return false;
  // Rebate 35% of old Lv1 district if swapping specialties
  let rebate = 0;
  if (isl.district !== 'none' && isl.district !== kind) {
    rebate = Math.round(DISTRICTS[isl.district].costLv1 * 0.35);
  }
  state.mon = state.mon - cost + rebate;
  if (isl.district === kind) {
    isl.districtLevel = 2;
    state.score += 110;
    state.events.push('upgrade');
  } else {
    isl.district = kind;
    isl.districtLevel = 1;
    state.score += 75;
    state.events.push('build');
  }
  state.fx.push({
    kind: 'ring',
    x: def.x,
    y: def.y,
    radius: 22,
    color: DISTRICTS[kind].color,
    age: 0,
    duration: 0.55,
  });
  state.popups.push({
    text: `${DISTRICTS[kind].short.toUpperCase()} LV${String(isl.districtLevel)}`,
    x: def.x,
    y: def.y - 14,
    color: DISTRICTS[kind].color,
    age: 0,
    duration: 1.2,
  });
  return true;
}

export function commissionShip(state: GameState, kind: ShipClass, islandId?: number): boolean {
  if (!canCommissionShip(state, kind)) return false;
  const cost = getShipCost(state, kind);
  const targetId =
    islandId !== undefined && getIsland(state, islandId)?.owner === 'player' ? islandId : 0;
  const spec = SHIP_CLASSES[kind];
  state.mon -= cost;
  const id = state.nextFleetId++;
  state.fleets.push({
    id,
    kind,
    name: makeFleetName(kind, id),
    islandId: targetId,
    order: kind === 'kohaya' ? 'escort' : 'patrol',
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    veterancy: 0,
  });
  state.score += 80;
  state.events.push('ship');
  const def = getIslandDef(targetId);
  if (def) {
    state.popups.push({
      text: `+${spec.name.toUpperCase()} LAUNCHED`,
      x: def.x,
      y: def.y - 18,
      color: spec.color,
      age: 0,
      duration: 1.2,
    });
  }
  return true;
}

export function repairFleet(state: GameState, fleetId: number): boolean {
  if (state.phase !== 'planning') return false;
  const fl = state.fleets.find((f) => f.id === fleetId);
  if (!fl || fl.hp >= fl.maxHp) return false;
  const cost = getRepairCost(state, fleetId);
  if (state.mon < cost) return false;
  state.mon -= cost;
  fl.hp = fl.maxHp;
  state.events.push('upgrade');
  return true;
}

export function assignFleet(
  state: GameState,
  fleetId: number,
  islandId: number,
  order?: FleetOrder,
): boolean {
  if (state.phase !== 'planning') return false;
  const fl = state.fleets.find((f) => f.id === fleetId);
  const isl = getIsland(state, islandId);
  if (!fl || !isl) return false;
  fl.islandId = islandId;
  if (order) {
    fl.order = order;
  } else if (isl.owner !== 'player') {
    fl.order = 'claim';
  }
  state.events.push('order');
  return true;
}

export function cycleFleetOrder(state: GameState, fleetId: number): boolean {
  if (state.phase !== 'planning') return false;
  const fl = state.fleets.find((f) => f.id === fleetId);
  if (!fl) return false;
  const idx = ORDER_CYCLE.indexOf(fl.order);
  const next = ORDER_CYCLE[(idx + 1) % ORDER_CYCLE.length] ?? 'patrol';
  fl.order = next;
  state.events.push('order');
  return true;
}

export function buyDoctrine(state: GameState, id: DoctrineId): boolean {
  if (state.phase !== 'planning') return false;
  if (hasDoctrine(state, id)) return false;
  const cost = getDoctrineCost(state, id);
  if (state.mon < cost) return false;
  state.mon -= cost;
  state.doctrines.push(id);
  state.score += 140;
  state.events.push('upgrade');
  state.popups.push({
    text: `${DOCTRINES[id].name.toUpperCase()}!`,
    x: 286,
    y: 146,
    color: '#5df2ff',
    age: 0,
    duration: 1.4,
  });
  return true;
}

export function counterOffer(
  state: GameState,
  factionId: FactionId,
): 'sweetened' | 'walked' | 'invalid' {
  if (state.phase !== 'planning') return 'invalid';
  const offer = state.envoyOffers.find((o) => o.factionId === factionId);
  if (!offer || offer.sweetened || offer.walkedOut || offer.isCapstone) return 'invalid';
  const { chance } = getBoardLeverageBreakdown(state, factionId);
  if (Math.random() * 100 < chance) {
    offer.sweetened = true;
    state.hagglesWon += 1;
    state.score += 70;
    state.events.push('bargain_ok');
    return 'sweetened';
  }
  offer.walkedOut = true;
  state.factions[factionId].standing = clamp(state.factions[factionId].standing - 8, -100, 100);
  state.events.push('bargain_fail');
  return 'walked';
}

export const DIPLOMATIC_GIFT_COST = 45;
export const DIPLOMATIC_GIFT_STANDING = 14;
export const BIDDING_WAR_COOLDOWN_SEASONS = 3;

export function canSendDiplomaticGift(state: GameState, factionId: FactionId): boolean {
  if (state.phase !== 'planning' || state.giftSentThisSeason) return false;
  if (state.mon < DIPLOMATIC_GIFT_COST) return false;
  return state.factions[factionId].standing < 100;
}

export function sendDiplomaticGift(state: GameState, factionId: FactionId): boolean {
  if (!canSendDiplomaticGift(state, factionId)) return false;
  state.mon -= DIPLOMATIC_GIFT_COST;
  state.giftSentThisSeason = true;
  const fState = state.factions[factionId];
  fState.standing = clamp(fState.standing + DIPLOMATIC_GIFT_STANDING, -100, 100);
  state.trust = clamp(state.trust + 2, 0, 100);
  state.events.push('toll');
  const clearedTruce = state.rivalClaimTargetId !== null;
  if (clearedTruce) state.rivalClaimTargetId = null;
  state.popups.push({
    text: clearedTruce
      ? 'BORDER TRUCE!'
      : `${FACTIONS[factionId].name.split(' ')[0] ?? factionId.toUpperCase()} +${String(DIPLOMATIC_GIFT_STANDING)}`,
    x: 286,
    y: 136,
    color: '#8fd14f',
    age: 0,
    duration: 1.5,
  });
  return true;
}

export function canStartBiddingWar(state: GameState): boolean {
  if (state.phase !== 'planning' || state.biddingWarCooldown > 0) return false;
  const active = state.envoyOffers.filter((o) => !o.walkedOut);
  return active.length >= 2 && active.some((o) => !o.sweetened && !o.bidded);
}

/** Play two rival envoys against each other: guarantees Sweetened terms, costs Trust & triggers rival retaliation! */
export function startBiddingWar(state: GameState, favoredId: FactionId): boolean {
  if (!canStartBiddingWar(state)) return false;
  const favored = state.envoyOffers.find((o) => o.factionId === favoredId && !o.walkedOut);
  const scorned = state.envoyOffers.find((o) => o.factionId !== favoredId && !o.walkedOut);
  if (!favored || !scorned || favored.sweetened) return false;
  favored.sweetened = true;
  favored.bidded = true;
  scorned.walkedOut = true;
  const scornedState = state.factions[scorned.factionId];
  scornedState.standing = clamp(scornedState.standing - 26, -100, 100);
  scornedState.betrayals += 1;
  state.trust = clamp(state.trust - 8, 0, 100);
  state.biddingWarCooldown = BIDDING_WAR_COOLDOWN_SEASONS;
  state.retaliationFaction = scorned.factionId;
  state.biddingWars += 1;
  state.hagglesWon += 1;
  state.score += 110;
  state.events.push('bargain_ok', 'conch');
  return true;
}

function grantBonusShip(state: GameState, kind: ShipClass): void {
  const spec = SHIP_CLASSES[kind];
  const id = state.nextFleetId++;
  state.fleets.push({
    id,
    kind,
    name: makeFleetName(kind, id),
    islandId: 0,
    order: 'patrol',
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    veterancy: 0,
  });
}

export function signPact(state: GameState, factionId: FactionId): boolean {
  if (state.phase !== 'planning') return false;
  const offer = state.envoyOffers.find((o) => o.factionId === factionId);
  if (!offer || offer.walkedOut) return false;
  const spec = FACTIONS[factionId];
  const fState = state.factions[factionId];
  const rivalState = state.factions[spec.rival];

  // Oathbreaker penalty when breaking an active pact with another house early
  const breakingPact =
    state.activePact !== null &&
    state.activePact.factionId !== factionId &&
    state.activePact.seasonsLeft > 0;
  if (breakingPact && state.activePact) {
    const betrayed = state.factions[state.activePact.factionId];
    betrayed.standing = clamp(betrayed.standing - 12, -100, 100);
    betrayed.betrayals += 1;
    state.trust = clamp(state.trust - 6, 0, 100);
    state.events.push('bargain_fail');
    state.popups.push({
      text: 'OATHBREAKER! -6 TRUST',
      x: 286,
      y: 128,
      color: '#ff6d62',
      age: 0,
      duration: 1.6,
    });
  }

  if (offer.isCapstone) {
    fState.capstoneClaimed = true;
    fState.standing = clamp(fState.standing + 20, -100, 100);
    fState.pactsSigned += 1;
    rivalState.standing = clamp(rivalState.standing - 16, -100, 100);
    if (factionId === 'mori') {
      state.mon += 180;
      grantBonusShip(state, 'sekibune');
    } else if (factionId === 'oda') {
      grantBonusShip(state, 'atakebune');
    } else if (factionId === 'otomo') {
      state.mon += 160;
      state.trust = clamp(state.trust + 20, 0, 100);
    } else {
      grantBonusShip(state, 'sekibune');
      grantBonusShip(state, 'kohaya');
    }
    state.activePact = { factionId, sweetened: true, seasonsLeft: 4 };
    state.score += 320;
  } else {
    const monDelta = offer.sweetened ? spec.sweetMon : spec.baseMon;
    if (monDelta < 0 && state.mon < -monDelta) return false;
    state.mon += monDelta;
    const trustDelta = offer.sweetened ? spec.sweetTrust : spec.baseTrust;
    state.trust = clamp(state.trust + trustDelta, 0, 100);
    const giftShip = offer.sweetened ? spec.sweetGrantShip : spec.grantShip;
    if (giftShip) grantBonusShip(state, giftShip);
    fState.standing = clamp(fState.standing + (offer.sweetened ? 22 : 18), -100, 100);
    fState.pactsSigned += 1;
    rivalState.standing = clamp(rivalState.standing - 14, -100, 100);
    state.activePact = {
      factionId,
      sweetened: offer.sweetened,
      seasonsLeft: spec.durationSeasons,
    };
    state.score += offer.sweetened ? 160 : 100;
  }

  if (spec.lockFairToll) state.policy = 'fair';
  state.pactsSigned += 1;
  state.envoyOffers = [];
  state.events.push('pact');
  state.popups.push({
    text: `${spec.name.split(' ')[0] ?? spec.name} PACT!`,
    x: 286,
    y: 144,
    color: '#ffd257',
    age: 0,
    duration: 1.5,
  });
  return true;
}

export function stayIndependent(state: GameState): boolean {
  if (state.phase !== 'planning' || state.envoyOffers.length === 0) return false;
  const mult = state.level.id === 'noshima' ? 2 : 1;
  state.mon += 25 * mult;
  state.trust = clamp(state.trust + 6 * mult, 0, 100);
  state.independentSeasons += 1;
  state.envoyOffers = [];
  state.score += 90 * mult;
  state.events.push('toll');
  state.popups.push({
    text: `INDEPENDENT +${String(25 * mult)} MON`,
    x: 286,
    y: 146,
    color: '#8fd14f',
    age: 0,
    duration: 1.4,
  });
  return true;
}

/** Computes exact season forecast (used both by HUD preview and by Season Resolution!). */
export function projectSeason(state: GameState): SeasonProjection {
  const pol = TOLL_POLICIES[state.policy];
  const boycottActive = state.trust < 25;
  const ev = state.currentEvent;

  let pactTradeMult = 1;
  let pactRaidMult = 1;
  if (state.activePact) {
    const ps = FACTIONS[state.activePact.factionId];
    pactTradeMult = state.activePact.sweetened ? ps.sweetTradeMult : ps.tradeMult;
    pactRaidMult = ps.raidMult;
  }

  const kashokiMult = hasDoctrine(state, 'kashoki') ? 1.35 : 1;
  const trustTradeFactor = boycottActive ? 0.55 : 0.72 + state.trust * 0.0065;
  const crisisActive = isCrisisSeason(state);
  const tideTradeMult = state.tidePhase === 'flood' ? 1.25 : 1;
  const tideTollMult = state.tidePhase === 'ebb' ? 0.9 : 1;
  const tideRaidMult = state.tidePhase === 'flood' ? 1.15 : 1;
  const crisisTradeMult = crisisActive ? 1.2 : 1;
  const odaBlockade = state.factions.oda.standing <= -15;
  const otomoGalleon = state.factions.otomo.standing >= 25;
  const kurushimaAid = state.factions.kurushima.standing >= 20;
  const monopolyBonus = Math.min(36, getMonopolyLinks(state) * 12);

  // Check which lanes have an Entrepot for Sekisho synergy (+50% tolls!)
  const entrepotLanes = new Set<LaneId>();
  for (const isl of state.islands) {
    if (isl.owner === 'player' && isl.district === 'entrepot') {
      const def = getIslandDef(isl.id);
      if (def) {
        for (const l of def.lanes) entrepotLanes.add(l);
      }
    }
  }

  let gross = ev.bonusMon + monopolyBonus;
  if (otomoGalleon) gross += 20;
  if (odaBlockade) gross -= 18;
  const galleonBonus = state.galleonGamble ? (otomoGalleon ? 80 : 55) : 0;
  gross += galleonBonus;
  let trustDelta = pol.trustDelta + ev.trustDelta;
  if (state.level.id === 'kurushima' && state.policy !== 'fair') {
    trustDelta = Math.round(trustDelta * 0.5);
  }
  if (hasDoctrine(state, 'kashoki')) trustDelta += 3;

  // Island yields (base + fort + trait + district)
  for (const isl of state.islands) {
    if (isl.owner !== 'player') continue;
    const def = getIslandDef(isl.id);
    if (!def) continue;
    const trait = ISLAND_TRAITS[isl.trait];
    let islMon = def.baseYield + trait.flatMon;
    if (isl.fortLevel >= 1) {
      const ft = FORT_TIERS[isl.fortLevel - 1];
      if (ft) islMon += ft.yieldBonus;
    }
    trustDelta += trait.trustBonus;

    if (isl.district !== 'none' && isl.districtLevel >= 1) {
      const d = DISTRICTS[isl.district];
      const idx = isl.districtLevel - 1;
      const baseToll = d.tollYield[idx] ?? 0;
      const baseTrade = d.tradeYield[idx] ?? 0;
      trustDelta += d.trustBonus[idx] ?? 0;

      if (baseToll > 0) {
        const hasSynergy = def.lanes.some((l) => entrepotLanes.has(l));
        const hasCorridor = getIslandAdjacency(state, isl.id).tradeCorridor;
        const kurushimaMult = state.level.id === 'kurushima' && state.policy !== 'fair' ? 1.35 : 1;
        const tollVal =
          baseToll *
          pol.tollMult *
          (1 + state.level.tollBonus + trait.tradeMult) *
          kashokiMult *
          kurushimaMult *
          tideTollMult *
          (hasSynergy ? 1.5 : 1) *
          (hasCorridor ? 1.25 : 1) *
          (boycottActive ? 0.55 : 1);
        islMon += Math.round(tollVal);
      }
      if (baseTrade > 0) {
        const tradeVal =
          baseTrade *
          trustTradeFactor *
          (1 + trait.tradeMult) *
          ev.tradeMult *
          pactTradeMult *
          tideTradeMult *
          crisisTradeMult;
        islMon += Math.round(tradeVal);
      }
    }
    gross += islMon;
  }

  // Nanban Galleon bonus when Trust >= 70% or Otomo pact active
  if (state.trust >= 70 || state.activePact?.factionId === 'otomo') {
    gross += Math.round(28 * ev.tradeMult * pactTradeMult);
  }

  // Fleet mission income & upkeep + overextension garrison upkeep (wide vs. tall trade-off)
  let fleetUpkeep = 0;
  for (const fl of state.fleets) {
    const spec = SHIP_CLASSES[fl.kind];
    fleetUpkeep += spec.upkeep;
    if (fl.order === 'escort') {
      gross += Math.round(
        (14 + spec.escortBonus) * kashokiMult * ev.tradeMult * (boycottActive ? 0.6 : 1),
      );
      trustDelta += 3;
    } else if (fl.order === 'patrol') {
      gross += Math.round(10 + pol.smugglerChance * 20);
    } else if (fl.order === 'raid') {
      gross += Math.round(24 * (1 + state.level.raidBonus));
      trustDelta -= state.level.id === 'kurushima' ? 1 : 3;
    }
  }
  const overextensionUpkeep = getOverextensionUpkeep(getPlayerIslands(state).length);
  const upkeep = fleetUpkeep + overextensionUpkeep;

  // Incoming Raid Power on threatLane
  const seasonScale = 1 + (state.season - 1) * 0.22;
  const odaHostility = state.factions.oda.standing < -20 ? 1.25 : 1;
  const crisisRaidMult = crisisActive ? 1.3 : 1;
  const retaliationBonus = state.retaliationFaction !== null ? 8 : 0;
  const raidPower = Math.round(
    (ev.raidBasePower * seasonScale * pactRaidMult * odaHostility * tideRaidMult * crisisRaidMult +
      retaliationBonus) *
      (state.level.id === 'noshima' ? 1.0 : state.level.id === 'kurushima' ? 1.2 : 1.08),
  );
  const rawLaneDef = getLaneDefense(state, ev.threatLane, ev.ironcladRaid);
  const laneDefense = Math.max(0, rawLaneDef - (state.galleonGamble ? 12 : 0));

  return {
    grossIncome: Math.max(0, Math.round(gross)),
    upkeep,
    overextensionUpkeep,
    netMon: Math.max(0, Math.round(gross)) - upkeep,
    trustDelta,
    threatLane: ev.threatLane,
    raidPower,
    laneDefense,
    raidSafe: laneDefense >= raidPower,
    ironcladThreat: ev.ironcladRaid,
    boycottActive,
    monopolyBonus,
    crisisActive,
    odaBlockade,
    otomoGalleon,
    kurushimaAid,
    galleonBonus,
    tideTradeMult,
    tideRaidMult,
    assaultMult: getAssaultPowerMult(state),
  };
}

function computeSeasonOutcome(state: GameState): SeasonResolutionOutcome {
  const proj = projectSeason(state);
  const capturedIslands: number[] = [];
  const failedAssaults: number[] = [];
  const damagedFleetIds: number[] = [];

  // 1. Resolve Fleet EXPAND / ASSAULT orders on non-player islands
  const assaultPowerByIsland = new Map<number, number>();
  const assaultMult = getAssaultPowerMult(state);
  for (const fl of state.fleets) {
    if (fl.order !== 'claim') continue;
    const isl = getIsland(state, fl.islandId);
    if (!isl || isl.owner === 'player') continue;
    assaultPowerByIsland.set(
      fl.islandId,
      (assaultPowerByIsland.get(fl.islandId) ?? 0) +
        Math.round(getFleetPower(state, fl, false) * assaultMult),
    );
  }
  for (const [islId, power] of assaultPowerByIsland.entries()) {
    const isl = getIsland(state, islId);
    if (!isl) continue;
    if (isl.owner === 'neutral') {
      // Fleet establishes a foothold for free if power >= 10, or halves claim cost!
      if (power >= 10) {
        capturedIslands.push(islId);
      }
    } else if (isl.owner === 'rival') {
      if (power >= isl.rivalPower) {
        capturedIslands.push(islId);
      } else {
        failedAssaults.push(islId);
        for (const fl of state.fleets) {
          if (fl.islandId === islId && fl.order === 'claim') damagedFleetIds.push(fl.id);
        }
      }
    }
  }

  // 2. Resolve Hostile Raid on threatLane
  const raidRepelled = proj.laneDefense >= proj.raidPower;
  const castleDamage = raidRepelled ? 0 : proj.raidPower - proj.laneDefense >= 14 ? 2 : 1;

  if (!raidRepelled) {
    // Defending patrol fleets on the threatened lane take skirmish damage
    for (const fl of state.fleets) {
      const def = getIslandDef(fl.islandId);
      if (def && def.lanes.includes(proj.threatLane) && fl.order === 'patrol') {
        damagedFleetIds.push(fl.id);
      }
    }
  }

  let headline = raidRepelled
    ? `Strait held! Net ${proj.netMon >= 0 ? '+' : ''}${String(proj.netMon)}🪙, Trust ${proj.trustDelta >= 0 ? '+' : ''}${String(proj.trustDelta)}★`
    : `Breach on ${proj.threatLane.toUpperCase()} (-${String(castleDamage)}♥)! Net ${proj.netMon >= 0 ? '+' : ''}${String(proj.netMon)}🪙`;
  if (capturedIslands.length > 0) {
    const first = getIslandDef(capturedIslands[0] ?? 0);
    headline = `${first?.name ?? 'Island'} seized! ${headline}`;
  }

  return {
    netMon: proj.netMon,
    grossIncome: proj.grossIncome,
    upkeep: proj.upkeep,
    trustDelta: proj.trustDelta,
    threatLane: proj.threatLane,
    raidPower: proj.raidPower,
    laneDefense: proj.laneDefense,
    raidRepelled,
    castleDamage,
    capturedIslands,
    failedAssaults,
    damagedFleetIds,
    headline,
  };
}

function spawnResolutionChoreography(state: GameState, outcome: SeasonResolutionOutcome): void {
  state.vessels = [];
  state.shots = [];

  // 1. Friendly merchants & Nanban Carrack sailing through straits
  const merchantLanes: readonly LaneId[] = ['north', 'mid', 'south'];
  for (let i = 0; i < merchantLanes.length; i++) {
    const lane = merchantLanes[i] ?? 'mid';
    const pt = sampleLane(lane, 0.04);
    const isCarrack = i === 2 && (state.trust >= 65 || state.activePact?.factionId === 'otomo');
    state.vessels.push({
      sprite: isCarrack ? 'carrack' : 'merchant',
      lane,
      friendly: true,
      progress: 0.02,
      startAt: i * 0.28,
      speed: 0.34,
      x: pt.x,
      y: pt.y,
      vx: pt.dx,
      vy: pt.dy,
      alive: true,
      hitFlash: 0,
    });
  }

  // 2. Player squadrons sailing visibly on their assigned lanes
  state.fleets.forEach((fl, idx) => {
    const def = getIslandDef(fl.islandId);
    const lane = def?.lanes[0] ?? 'mid';
    const pt = sampleLane(lane, 0.72);
    state.vessels.push({
      sprite: fl.kind,
      lane,
      friendly: true,
      progress: 0.78 - (idx % 3) * 0.08,
      startAt: 0.05 + idx * 0.12,
      speed: -0.22,
      x: pt.x,
      y: pt.y,
      vx: -pt.dx,
      vy: -pt.dy,
      alive: true,
      hitFlash: 0,
    });
  });

  // 3. Hostile raiders / Oda Ironclads advancing along threatLane
  const raiderCount = outcome.raidPower >= 24 ? 3 : 2;
  for (let i = 0; i < raiderCount; i++) {
    const pt = sampleLane(outcome.threatLane, 0.02);
    state.vessels.push({
      sprite: state.currentEvent.ironcladRaid && i === 0 ? 'ironclad' : 'raider',
      lane: outcome.threatLane,
      friendly: false,
      progress: 0.01,
      startAt: 0.15 + i * 0.38,
      speed: 0.33,
      x: pt.x,
      y: pt.y,
      vx: pt.dx,
      vy: pt.dy,
      alive: true,
      hitFlash: 0,
    });
  }
}

export function startSeasonResolution(state: GameState): boolean {
  if (state.phase !== 'planning') return false;
  const outcome = computeSeasonOutcome(state);
  state.pendingOutcome = outcome;
  state.phase = 'resolving';
  state.resolveTimer = 0;
  spawnResolutionChoreography(state, outcome);
  state.events.push('conch');
  state.fx.push({
    kind: 'conch',
    x: 286,
    y: 164,
    radius: 68,
    color: '#5df2ff',
    age: 0,
    duration: 0.85,
  });
  return true;
}

export const EARLY_WIN_MIN_SEASON = 6;
export const WEALTH_TARGET_MON = 1250;
export const WEALTH_TARGET_TRUST = 85;

function checkVictoryCondition(state: GameState): VictoryKind | null {
  const owned = getPlayerIslands(state);
  const strongForts = owned.filter((isl) => isl.fortLevel >= 2).length;
  if (state.season >= EARLY_WIN_MIN_SEASON) {
    if (owned.length >= 6 && strongForts >= 3) return 'dominion';
    if (state.mon >= WEALTH_TARGET_MON && state.trust >= WEALTH_TARGET_TRUST) return 'wealth';
    const sworn = FACTION_ORDER.some((id) => state.factions[id].standing >= 75);
    if (sworn && owned.length >= 4) return 'diplomacy';
  }
  if (state.season >= state.level.seasons) {
    if (state.pactsSigned === 0 && owned.length >= 3) return 'independent';
    return 'edict';
  }
  return null;
}

function commitSeasonOutcome(state: GameState): void {
  const out = state.pendingOutcome;
  if (!out) return;
  state.pendingOutcome = null;

  state.mon = Math.max(0, state.mon + out.netMon);
  state.lifetimeTrade += Math.max(0, out.grossIncome);
  state.trust = clamp(state.trust + out.trustDelta, 0, 100);
  state.seasonsCleared += 1;
  state.lastHeadline = out.headline;

  // Apply island captures from EXPAND / ASSAULT orders
  for (const islId of out.capturedIslands) {
    const isl = getIsland(state, islId);
    const def = getIslandDef(islId);
    if (isl && def && isl.owner !== 'player') {
      isl.owner = 'player';
      isl.fortLevel = 1;
      isl.rivalPower = 0;
      state.islandsClaimed += 1;
      state.score += 180;
      state.events.push('claim');
      state.fx.push({
        kind: 'capture',
        x: def.x,
        y: def.y,
        radius: 28,
        color: '#ffd257',
        age: 0,
        duration: 0.85,
      });
      state.popups.push({
        text: `${def.name.toUpperCase()} SEIZED!`,
        x: def.x,
        y: def.y - 16,
        color: '#ffd257',
        age: 0,
        duration: 1.6,
      });
    }
  }

  // Apply fleet damage & auto-repair at Shipyards / Deep Harbors
  const dmgSet = new Set(out.damagedFleetIds);
  for (const fl of state.fleets) {
    if (dmgSet.has(fl.id)) {
      fl.hp = Math.max(25, fl.hp - Math.round(fl.maxHp * 0.3));
    } else {
      const isl = getIsland(state, fl.islandId);
      if (isl?.owner === 'player' && (isl.district === 'shipyard' || isl.trait === 'harbor')) {
        fl.hp = Math.min(fl.maxHp, fl.hp + 35);
      }
    }
  }

  // Apply raid outcome & award Fleet Veteran Stars (★ +2P each, max 3)
  const capSet = new Set(out.capturedIslands);
  if (out.raidRepelled) {
    state.raidsRepelled += 1;
    state.score += 120 + out.raidPower * 2;
  } else {
    state.lives = Math.max(0, state.lives - out.castleDamage);
    state.events.push('breach');
    state.popups.push({
      text: `CASTLE -${String(out.castleDamage)} HP`,
      x: 286,
      y: 146,
      color: '#ff5f57',
      age: 0,
      duration: 1.5,
    });
  }
  for (const fl of state.fleets) {
    const capturedHere = fl.order === 'claim' && capSet.has(fl.islandId);
    const flDef = getIslandDef(fl.islandId);
    const defendedRaid =
      out.raidRepelled &&
      (fl.order === 'patrol' || fl.order === 'escort') &&
      flDef?.lanes.includes(out.threatLane) === true;
    if ((capturedHere || defendedRaid) && fl.veterancy < 3) {
      fl.veterancy += 1;
      if (flDef) {
        state.popups.push({
          text: `${fl.name} VET +2P!`,
          x: flDef.x,
          y: flDef.y - 24,
          color: '#ffd257',
          age: 0,
          duration: 1.9,
        });
      }
    }
  }

  // Policy standing ripple with Otomo
  if (state.policy === 'extort') {
    state.factions.otomo.standing = clamp(state.factions.otomo.standing - 6, -100, 100);
  } else if (state.policy === 'fair') {
    state.factions.otomo.standing = clamp(state.factions.otomo.standing + 3, -100, 100);
  }

  // Tick active pact duration
  if (state.activePact) {
    state.activePact.seasonsLeft -= 1;
    if (state.activePact.seasonsLeft <= 0) {
      state.activePact = null;
    }
  }

  // Clear retaliation once paid
  state.retaliationFaction = null;

  // Check Defeat
  if (state.lives <= 0) {
    state.phase = 'lost';
    state.events.push('defeat');
    return;
  }

  // Check Victory (early hegemony or surviving Final Edict!)
  const win = checkVictoryCondition(state);
  if (win !== null) {
    state.phase = 'won';
    state.victoryKind = win;
    state.score +=
      state.mon + state.lives * 40 + getPlayerIslands(state).length * 100 + state.trust * 4;
    state.events.push('victory');
    return;
  }

  // Record Season Ledger with itemized breakdown for the post-sail "Why It Happened" card
  const preProj = projectSeason(state);
  const rivalBeats: string[] = [];

  // Rival race for unclaimed neutral islands bordering rival strongholds
  if (state.rivalClaimTargetId !== null) {
    const targetIsl = getIsland(state, state.rivalClaimTargetId);
    const targetDef = getIslandDef(state.rivalClaimTargetId);
    if (targetIsl?.owner === 'neutral' && targetDef) {
      targetIsl.owner = 'rival';
      targetIsl.fortLevel = 1;
      targetIsl.rivalPower = 8 + state.season;
      state.fx.push({
        kind: 'ring',
        x: targetDef.x,
        y: targetDef.y,
        radius: 26,
        color: '#ff5f57',
        age: 0,
        duration: 0.85,
      });
      state.popups.push({
        text: `${targetDef.name.toUpperCase()} LOST!`,
        x: targetDef.x,
        y: targetDef.y - 16,
        color: '#ff5f57',
        age: 0,
        duration: 1.7,
      });
      rivalBeats.push(`Rival seized ${targetDef.name}!`);
    }
    state.rivalClaimTargetId = null;
  }
  const rivalOwnedIds = new Set(state.islands.filter((i) => i.owner === 'rival').map((i) => i.id));
  const openBorderIslands = state.islands.filter((i) => {
    if (i.owner !== 'neutral') return false;
    const def = getIslandDef(i.id);
    return def?.neighbors.some((n) => rivalOwnedIds.has(n)) === true;
  });
  if (openBorderIslands.length > 0) {
    openBorderIslands.sort((a, b) => a.id - b.id);
    const nextThreat = openBorderIslands[0];
    if (nextThreat) {
      state.rivalClaimTargetId = nextThreat.id;
      const ntDef = getIslandDef(nextThreat.id);
      if (ntDef) rivalBeats.push(`Rival eyes ${ntDef.name}`);
    }
  }
  if (state.season >= 4) {
    const rivalStrongholds = state.islands.filter((i) => i.owner === 'rival' && i.rivalPower < 28);
    if (rivalStrongholds.length >= 2) {
      rivalStrongholds.sort((a, b) => a.rivalPower - b.rivalPower || a.id - b.id);
      const rTarget = rivalStrongholds[0];
      if (rTarget) {
        const gain = preProj.crisisActive || preProj.odaBlockade ? 3 : 2;
        rTarget.rivalPower = Math.min(30, rTarget.rivalPower + gain);
        const rDef = getIslandDef(rTarget.id);
        if (rDef) {
          state.fx.push({
            kind: 'ring',
            x: rDef.x,
            y: rDef.y,
            radius: 18,
            color: '#ff6d62',
            age: 0,
            duration: 0.7,
          });
          state.popups.push({
            text: `${rDef.name.toUpperCase()} +${String(gain)}P`,
            x: rDef.x,
            y: rDef.y - 16,
            color: '#ff9c94',
            age: 0,
            duration: 1.4,
          });
          rivalBeats.push(`Rival fortified ${rDef.name} (+${String(gain)}P)`);
        }
      }
    }
  }

  if (preProj.odaBlockade) rivalBeats.push('Oda Blockade (-18🪙)');
  if (preProj.otomoGalleon) rivalBeats.push('Otomo Galleon (+20🪙)');
  if (preProj.kurushimaAid) rivalBeats.push('Kurushima Raid Aid (+20%)');
  if (preProj.crisisActive) rivalBeats.push('Hideyoshi Crisis!');
  const breakdown: { label: string; value: number }[] = [];
  const basePlusOther =
    out.grossIncome -
    preProj.monopolyBonus -
    preProj.galleonBonus -
    (preProj.otomoGalleon ? 20 : 0) +
    (preProj.odaBlockade ? 18 : 0);
  if (basePlusOther !== 0) breakdown.push({ label: 'Islands & Tolls/Trade', value: basePlusOther });
  if (preProj.monopolyBonus > 0)
    breakdown.push({ label: 'Strait Monopoly', value: preProj.monopolyBonus });
  if (preProj.galleonBonus > 0)
    breakdown.push({ label: 'Escort Galleon', value: preProj.galleonBonus });
  if (preProj.otomoGalleon) breakdown.push({ label: 'Otomo Bonus', value: 20 });
  if (preProj.odaBlockade) breakdown.push({ label: 'Oda Blockade', value: -18 });
  const fleetOnlyUpkeep = Math.max(0, out.upkeep - preProj.overextensionUpkeep);
  if (fleetOnlyUpkeep > 0) breakdown.push({ label: 'Fleet Upkeep', value: -fleetOnlyUpkeep });
  if (preProj.overextensionUpkeep > 0) {
    breakdown.push({ label: 'Overextension Upkeep', value: -preProj.overextensionUpkeep });
  }
  state.lastLedger = {
    season: state.season,
    year: seasonYear(state),
    tide: state.tidePhase,
    crisisActive: preProj.crisisActive,
    grossIncome: out.grossIncome,
    upkeep: out.upkeep,
    netMon: out.netMon,
    trustDelta: out.trustDelta,
    monopolyBonus: preProj.monopolyBonus,
    galleonEarned: preProj.galleonBonus,
    odaBlockade: preProj.odaBlockade,
    threatLane: out.threatLane,
    raidPower: out.raidPower,
    laneDefense: out.laneDefense,
    raidRepelled: out.raidRepelled,
    castleDamage: out.castleDamage,
    capturedCount: out.capturedIslands.length,
    rivalBeat: rivalBeats.join(' · '),
    breakdown,
  };

  // Advance to next Season!
  state.season += 1;
  state.galleonGamble = false;
  state.giftSentThisSeason = false;
  if (state.biddingWarCooldown > 0) state.biddingWarCooldown -= 1;
  state.phase = 'planning';
  const nextEvent =
    state.season >= state.level.seasons
      ? FINAL_EDICT_EVENT
      : (state.eventDeck.shift() ?? EVENT_POOL[state.season % EVENT_POOL.length] ?? OPENING_EVENT);
  state.currentEvent = nextEvent;
  state.tidePhase = nextEvent.tide;
  state.envoyOffers = makeEnvoyPair(state);
  state.banner = {
    tag: `${String(seasonYear(state))} • SEASON ${String(state.season)}/${String(state.level.seasons)}`,
    title: nextEvent.title,
    lore: nextEvent.lore,
    speaker: nextEvent.speaker,
    timer: 7.5,
  };
  state.score += Math.max(0, Math.round(out.grossIncome * 0.5));
}

export function stepGame(state: GameState, rawDt: number): void {
  const dt = Math.min(0.05, Math.max(0, rawDt)) * state.speedMult;
  state.elapsed += dt;

  // Update visual FX & popups
  for (let i = state.fx.length - 1; i >= 0; i--) {
    const f = state.fx[i];
    if (!f) continue;
    f.age += dt;
    if (f.age >= f.duration) state.fx.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const p = state.popups[i];
    if (!p) continue;
    p.age += dt;
    p.y -= 10 * dt;
    if (p.age >= p.duration) state.popups.splice(i, 1);
  }
  if (state.banner) {
    state.banner.timer -= rawDt;
    if (state.banner.timer <= 0) state.banner = null;
  }

  if (state.phase !== 'resolving') return;

  const prevT = state.resolveTimer;
  state.resolveTimer += dt;
  const out = state.pendingOutcome;

  // Move visual vessels along lanes
  for (const v of state.vessels) {
    if (!v.alive || state.resolveTimer < v.startAt) continue;
    v.progress += v.speed * dt;
    if (v.hitFlash > 0) v.hitFlash = Math.max(0, v.hitFlash - dt * 3);
    const pt = sampleLane(v.lane, clamp(v.progress, 0.02, 0.98));
    v.x = pt.x;
    v.y = pt.y;
    v.vx = v.speed >= 0 ? pt.dx : -pt.dx;
    v.vy = v.speed >= 0 ? pt.dy : -pt.dy;

    // Trigger mid-channel battle fireworks when raiders reach ~55%
    if (!v.friendly && out && out.raidRepelled && v.progress >= 0.54) {
      v.alive = false;
      state.events.push('sink');
      state.fx.push({
        kind: 'boom',
        x: v.x,
        y: v.y,
        radius: 18,
        color: '#ff7a2e',
        age: 0,
        duration: 0.55,
      });
      state.popups.push({
        text: 'REPELLED!',
        x: v.x,
        y: v.y - 10,
        color: '#ffd257',
        age: 0,
        duration: 1.0,
      });
    }
    if (v.friendly && v.speed > 0 && v.progress >= 0.96) {
      v.alive = false;
      state.events.push('toll');
      state.popups.push({
        text: v.sprite === 'carrack' ? '+NANBAN!' : '+TOLL MON',
        x: 274,
        y: 158,
        color: '#ffd257',
        age: 0,
        duration: 1.0,
      });
    }
  }

  // Launch firebomb volleys at t=0.8s and t=1.6s from player islands near threatLane
  if (
    out &&
    ((prevT < 0.85 && state.resolveTimer >= 0.85) || (prevT < 1.6 && state.resolveTimer >= 1.6))
  ) {
    const enemy = state.vessels.find((v) => !v.friendly && v.alive);
    if (enemy) {
      const shooters = state.islands.filter((isl) => {
        if (isl.owner !== 'player') return false;
        const d = getIslandDef(isl.id);
        return d?.lanes.includes(out.threatLane) === true;
      });
      for (const s of shooters.slice(0, 3)) {
        const d = getIslandDef(s.id);
        if (!d) continue;
        state.shots.push({
          kind: hasDoctrine(state, 'matchlock') ? 'matchlock' : 'horoku',
          startX: d.x,
          startY: d.y - 8,
          targetX: enemy.x,
          targetY: enemy.y,
          t: 0,
          duration: 0.42,
        });
      }
      state.events.push('firebomb');
    }
  }

  // Advance projectiles
  for (let i = state.shots.length - 1; i >= 0; i--) {
    const s = state.shots[i];
    if (!s) continue;
    s.t += dt / s.duration;
    if (s.t >= 1) {
      state.fx.push({
        kind: 'boom',
        x: s.targetX,
        y: s.targetY,
        radius: 13,
        color: s.kind === 'matchlock' ? '#fff4de' : '#ff7a2e',
        age: 0,
        duration: 0.35,
      });
      state.shots.splice(i, 1);
    }
  }

  if (state.resolveTimer >= RESOLVE_DURATION) {
    commitSeasonOutcome(state);
  }
}

export function victoryTitle(kind: VictoryKind | null): { title: string; subtitle: string } {
  switch (kind) {
    case 'dominion':
      return {
        title: 'LORDS OF THE GEIYO!',
        subtitle: 'Dominion Victory — Your chain of sea-castles commands the Seto Inland Sea!',
      };
    case 'wealth':
      return {
        title: 'MERCHANT PRINCES!',
        subtitle: 'Economic Victory — Nanban carracks and Setouchi guilds bow to Noshima’s flag!',
      };
    case 'diplomacy':
      return {
        title: 'SENGOKU KINGMAKERS!',
        subtitle:
          'Diplomatic Victory — Sworn charters crown your house grand admirals of the strait!',
      };
    case 'independent':
      return {
        title: 'FREE SEA-LORDS!',
        subtitle: 'Independent Victory — Zero foreign pacts signed; Noshima stands unconquered!',
      };
    case 'edict':
    case null:
      return {
        title: 'LEGEND OF 1588!',
        subtitle: 'Historic Victory — Your navy weathered Hideyoshi’s Edict with honor intact!',
      };
  }
}

export interface AdvisorTip {
  readonly badge: string;
  readonly text: string;
  readonly focus: 'claim' | 'bargain' | 'defend' | 'fleet' | 'sail';
  readonly targetIslandId: number | null;
}

/** Sid Meier-style single next-best-decision cue to eliminate first-turn cognitive load. */
export function getAdvisorTip(state: GameState): AdvisorTip {
  if (state.phase === 'resolving') {
    return {
      badge: 'SAILING',
      text: 'Your fleets and merchant convoys are running the 10-knot Geiyo Strait!',
      focus: 'sail',
      targetIslandId: null,
    };
  }
  const proj = projectSeason(state);
  const owned = getPlayerIslands(state);

  // 1. Urgent defense warning first if strait is exposed!
  if (!proj.raidSafe) {
    return {
      badge: 'DEFEND',
      text: `${proj.threatLane.toUpperCase()} strait needs +${String(proj.raidPower - proj.laneDefense)} defense! Patrol there or build an Arsenal.`,
      focus: 'defend',
      targetIslandId: null,
    };
  }

  // 2. First-turn gentle ramp: claim your first new island!
  const claimable = state.islands.find((isl) => canClaimIsland(state, isl.id));
  if (owned.length <= 2 && claimable) {
    const def = getIslandDef(claimable.id);
    return {
      badge: state.season === 1 ? 'STEP 1' : 'EXPAND',
      text: `Tap glowing ${def?.name ?? 'island'} on the map to claim it for ${String(getClaimCost(state, claimable.id))}🪙!`,
      focus: 'claim',
      targetIslandId: claimable.id,
    };
  }

  // 2b. Oda blockade nudge when a gift can lift it!
  if (
    state.factions.oda.standing <= -15 &&
    !state.giftSentThisSeason &&
    state.mon >= DIPLOMATIC_GIFT_COST
  ) {
    return {
      badge: 'GIFT',
      text: `Oda blockades trade (-18🪙/turn) — open Noshima Hall to send a ${String(DIPLOMATIC_GIFT_COST)}🪙 gift!`,
      focus: 'bargain',
      targetIslandId: null,
    };
  }

  // 3. Envoys waiting in the candlelit hall!
  if (state.envoyOffers.length > 0) {
    return {
      badge: state.season === 1 ? 'STEP 2' : 'ENVOYS',
      text: 'Warlord envoys await in Noshima Hall — tap ENVOYS to pick a pact or stay independent!',
      focus: 'bargain',
      targetIslandId: null,
    };
  }

  // 4. Can commission a fresh ship
  if (canCommissionShip(state, 'sekibune') || canCommissionShip(state, 'kohaya')) {
    return {
      badge: 'NAVY',
      text: 'Your yards have room for another squadron — check the FLEETS tab to grow your navy.',
      focus: 'fleet',
      targetIslandId: null,
    };
  }

  // 5. Ready to roll the season!
  return {
    badge: state.season === 1 ? 'STEP 3' : 'READY',
    text: `Ready! Tap SAIL S${String(state.season)} to collect ${proj.netMon >= 0 ? '+' : ''}${String(proj.netMon)}🪙 and advance the campaign.`,
    focus: 'sail',
    targetIslandId: null,
  };
}
