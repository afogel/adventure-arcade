/**
 * Murakeep! configuration: Turn-based Seto Inland Sea maritime strategy.
 * Defines the 8 Geiyo Islands, randomized island traits, forts, civic districts,
 * Murakami suigun fleet classes, naval doctrines, persistent Sengoku factions,
 * bargaining offers, procedural seasonal events, and historical Pirate Chronicle.
 */
import type { Level } from '../engine/arcade';

export const WORLD_W = 368;
export const WORLD_H = 270;
export const SCALE = 2;

export type LaneId = 'north' | 'mid' | 'south';
export type IslandOwner = 'player' | 'neutral' | 'rival';
export type TraitId = 'harbor' | 'cedar' | 'choke' | 'silver' | 'crag' | 'shrine';
export type DistrictKind = 'none' | 'sekisho' | 'shipyard' | 'entrepot' | 'arsenal';
export type ShipClass = 'kohaya' | 'sekibune' | 'atakebune';
export type FleetOrder = 'escort' | 'patrol' | 'claim' | 'raid';
export type DoctrineId = 'horoku' | 'matchlock' | 'kashoki' | 'pilots';
export type TollPolicy = 'fair' | 'steep' | 'extort';
export type TidePhase = 'flood' | 'slack' | 'ebb';
export type FactionId = 'mori' | 'oda' | 'otomo' | 'kurushima';
export type VictoryKind = 'dominion' | 'wealth' | 'diplomacy' | 'independent' | 'edict';

export interface Waypoint {
  readonly x: number;
  readonly y: number;
}

export interface MurakeepLevel extends Level {
  readonly id: 'noshima' | 'innoshima' | 'kurushima';
  readonly house: string;
  readonly perkShort: string;
  readonly perkDesc: string;
  readonly seasons: number;
  readonly startMon: number;
  readonly startTrust: number;
  readonly startLives: number;
  readonly startIslands: readonly number[];
  readonly startDistricts: readonly { readonly islandId: number; readonly kind: DistrictKind }[];
  readonly startFleets: readonly ShipClass[];
  readonly startStanding: Readonly<Record<FactionId, number>>;
  readonly leverageBonus: number;
  readonly tollBonus: number;
  readonly shipDiscount: number;
  readonly raidBonus: number;
  readonly extraCap: number;
}

export const LEVELS: readonly [MurakeepLevel, MurakeepLevel, MurakeepLevel] = [
  {
    id: 'noshima',
    n: 'NOSHIMA',
    house: 'Noshima Brokers',
    perkShort: '+18% Bargain • +25% Tolls',
    perkDesc: 'Master diplomats & Hozen toll-lords. 2x Independent bonus.',
    m: 1,
    seasons: 10,
    startMon: 190,
    startTrust: 58,
    startLives: 10,
    startIslands: [0],
    startDistricts: [{ islandId: 0, kind: 'sekisho' }],
    startFleets: ['kohaya', 'sekibune'],
    startStanding: { mori: 5, oda: 0, otomo: 10, kurushima: 5 },
    leverageBonus: 18,
    tollBonus: 0.25,
    shipDiscount: 0,
    raidBonus: 0,
    extraCap: 0,
  },
  {
    id: 'innoshima',
    n: 'INNOSHIMA',
    house: 'Innoshima Yards',
    perkShort: '-20% Fleet/Yard • Mori Ally',
    perkDesc: 'Starts with Innoshima Shipyard & Mori backing; Oda wary.',
    m: 1.5,
    seasons: 12,
    startMon: 170,
    startTrust: 54,
    startLives: 10,
    startIslands: [0, 2],
    startDistricts: [{ islandId: 2, kind: 'shipyard' }],
    startFleets: ['kohaya', 'kohaya', 'sekibune'],
    startStanding: { mori: 25, oda: -12, otomo: 5, kurushima: 5 },
    leverageBonus: 4,
    tollBonus: 0,
    shipDiscount: 0.2,
    raidBonus: 0,
    extraCap: 1,
  },
  {
    id: 'kurushima',
    n: 'KURUSHIMA',
    house: 'Kurushima Raiders',
    perkShort: '+40% Raids • Heavy Flagship',
    perkDesc: 'Starts with Kurushima Arsenal & Atakebune; thrives on Steep tolls.',
    m: 2,
    seasons: 12,
    startMon: 165,
    startTrust: 44,
    startLives: 9,
    startIslands: [0, 6],
    startDistricts: [{ islandId: 6, kind: 'arsenal' }],
    startFleets: ['sekibune', 'atakebune'],
    startStanding: { mori: -5, oda: 8, otomo: -8, kurushima: 25 },
    leverageBonus: 8,
    tollBonus: 0.1,
    shipDiscount: 0.05,
    raidBonus: 0.4,
    extraCap: 1,
  },
];

/** Navigable channels tracing the painted Seto currents into Noshima Castle's harbor pier. */
export const LANES: Readonly<Record<LaneId, readonly Waypoint[]>> = {
  north: [
    { x: -10, y: 20 },
    { x: 96, y: 20 },
    { x: 116, y: 48 },
    { x: 146, y: 74 },
    { x: 194, y: 102 },
    { x: 244, y: 106 },
    { x: 248, y: 152 },
    { x: 288, y: 168 },
  ],
  mid: [
    { x: -10, y: 132 },
    { x: 48, y: 134 },
    { x: 78, y: 122 },
    { x: 116, y: 122 },
    { x: 164, y: 124 },
    { x: 206, y: 136 },
    { x: 244, y: 156 },
    { x: 288, y: 168 },
  ],
  south: [
    { x: -10, y: 172 },
    { x: 42, y: 170 },
    { x: 74, y: 192 },
    { x: 120, y: 202 },
    { x: 168, y: 178 },
    { x: 218, y: 168 },
    { x: 256, y: 174 },
    { x: 288, y: 168 },
  ],
};

export interface IslandDef {
  readonly id: number;
  readonly slug: string;
  readonly name: string;
  readonly kanji: string;
  readonly x: number;
  readonly y: number;
  readonly lanes: readonly LaneId[];
  readonly neighbors: readonly number[];
  readonly baseYield: number;
  readonly claimCost: number;
  readonly rivalPower: number;
  readonly capital: boolean;
}

/** 8 strategic Geiyo Islands mapped onto the painted islands of the Flow sea-chart. */
export const ISLANDS: readonly IslandDef[] = [
  {
    id: 0,
    slug: 'noshima',
    name: 'Noshima Castle',
    kanji: '能島',
    x: 286,
    y: 164,
    lanes: ['north', 'mid', 'south'],
    neighbors: [2, 3, 4],
    baseYield: 26,
    claimCost: 0,
    rivalPower: 0,
    capital: true,
  },
  {
    id: 1,
    slug: 'taizaki',
    name: 'Taizaki Isle',
    kanji: '鯛崎',
    x: 112,
    y: 156,
    lanes: ['mid', 'south'],
    neighbors: [3, 4, 6, 7],
    baseYield: 16,
    claimCost: 60,
    rivalPower: 0,
    capital: false,
  },
  {
    id: 2,
    slug: 'innoshima',
    name: 'Innoshima',
    kanji: '因島',
    x: 222,
    y: 54,
    lanes: ['north'],
    neighbors: [0, 4],
    baseYield: 20,
    claimCost: 65,
    rivalPower: 0,
    capital: false,
  },
  {
    id: 3,
    slug: 'oshima',
    name: 'Oshima Bay',
    kanji: '大島',
    x: 192,
    y: 214,
    lanes: ['south'],
    neighbors: [0, 1, 6],
    baseYield: 20,
    claimCost: 65,
    rivalPower: 0,
    capital: false,
  },
  {
    id: 4,
    slug: 'hakatajima',
    name: 'Hakatajima',
    kanji: '伯方島',
    x: 136,
    y: 96,
    lanes: ['north', 'mid'],
    neighbors: [0, 1, 2, 5, 7],
    baseYield: 18,
    claimCost: 65,
    rivalPower: 0,
    capital: false,
  },
  {
    id: 5,
    slug: 'omishima',
    name: 'Omishima',
    kanji: '大三島',
    x: 78,
    y: 64,
    lanes: ['north'],
    neighbors: [4, 7],
    baseYield: 22,
    claimCost: 75,
    rivalPower: 14,
    capital: false,
  },
  {
    id: 6,
    slug: 'kurushima',
    name: 'Kurushima',
    kanji: '来島',
    x: 38,
    y: 208,
    lanes: ['south'],
    neighbors: [1, 3, 7],
    baseYield: 22,
    claimCost: 75,
    rivalPower: 16,
    capital: false,
  },
  {
    id: 7,
    slug: 'iwagi',
    name: 'Iwagi Cape',
    kanji: '岩城',
    x: 52,
    y: 106,
    lanes: ['mid', 'north'],
    neighbors: [1, 4, 5, 6],
    baseYield: 18,
    claimCost: 70,
    rivalPower: 12,
    capital: false,
  },
];

export interface IslandTraitSpec {
  readonly id: TraitId;
  readonly label: string;
  readonly short: string;
  readonly color: string;
  readonly tradeMult: number;
  readonly buildDiscount: number;
  readonly defenseBonus: number;
  readonly flatMon: number;
  readonly leverageBonus: number;
  readonly trustBonus: number;
  readonly capBonus: number;
}

export const ISLAND_TRAITS: Readonly<Record<TraitId, IslandTraitSpec>> = {
  harbor: {
    id: 'harbor',
    label: 'Deep Harbor',
    short: '+35% trade & tolls',
    color: '#5df2ff',
    tradeMult: 0.35,
    buildDiscount: 0,
    defenseBonus: 0,
    flatMon: 0,
    leverageBonus: 0,
    trustBonus: 0,
    capBonus: 0,
  },
  cedar: {
    id: 'cedar',
    label: 'Cedar Grove',
    short: '-25% build • +1 Cap',
    color: '#8fd14f',
    tradeMult: 0,
    buildDiscount: 0.25,
    defenseBonus: 0,
    flatMon: 0,
    leverageBonus: 0,
    trustBonus: 0,
    capBonus: 1,
  },
  choke: {
    id: 'choke',
    label: '10-Knot Choke',
    short: '+5 Def • slows raids',
    color: '#ffd257',
    tradeMult: 0,
    buildDiscount: 0,
    defenseBonus: 5,
    flatMon: 6,
    leverageBonus: 0,
    trustBonus: 0,
    capBonus: 0,
  },
  silver: {
    id: 'silver',
    label: 'Silver Cove',
    short: '+18 Mon yield / season',
    color: '#f7d782',
    tradeMult: 0,
    buildDiscount: 0,
    defenseBonus: 0,
    flatMon: 18,
    leverageBonus: 0,
    trustBonus: 0,
    capBonus: 0,
  },
  crag: {
    id: 'crag',
    label: 'Watch Crag',
    short: '+4% Bargain • +2 Def',
    color: '#ffb470',
    tradeMult: 0,
    buildDiscount: 0,
    defenseBonus: 2,
    flatMon: 0,
    leverageBonus: 4,
    trustBonus: 0,
    capBonus: 0,
  },
  shrine: {
    id: 'shrine',
    label: 'Tea Shrine',
    short: '+4★ Trust / season',
    color: '#c9a6ff',
    tradeMult: 0.1,
    buildDiscount: 0,
    defenseBonus: 0,
    flatMon: 0,
    leverageBonus: 2,
    trustBonus: 4,
    capBonus: 0,
  },
};

export interface FortTierSpec {
  readonly level: 1 | 2 | 3;
  readonly name: string;
  readonly upgradeCost: number;
  readonly defense: number;
  readonly yieldBonus: number;
  readonly capBonus: number;
  readonly leverageBonus: number;
}

export const FORT_TIERS: readonly [FortTierSpec, FortTierSpec, FortTierSpec] = [
  {
    level: 1,
    name: 'Timber Stockade',
    upgradeCost: 0,
    defense: 5,
    yieldBonus: 8,
    capBonus: 0,
    leverageBonus: 0,
  },
  {
    level: 2,
    name: 'Stone Rampart',
    upgradeCost: 75,
    defense: 11,
    yieldBonus: 16,
    capBonus: 1,
    leverageBonus: 3,
  },
  {
    level: 3,
    name: 'Sea-Castle Keep',
    upgradeCost: 115,
    defense: 18,
    yieldBonus: 28,
    capBonus: 2,
    leverageBonus: 6,
  },
];

export interface DistrictSpec {
  readonly kind: Exclude<DistrictKind, 'none'>;
  readonly title: string;
  readonly short: string;
  readonly kanji: string;
  readonly color: string;
  readonly costLv1: number;
  readonly costLv2: number;
  readonly descLv1: string;
  readonly descLv2: string;
  readonly tollYield: readonly [number, number];
  readonly tradeYield: readonly [number, number];
  readonly capBonus: readonly [number, number];
  readonly defenseBonus: readonly [number, number];
  readonly leverageBonus: readonly [number, number];
  readonly trustBonus: readonly [number, number];
}

export const DISTRICTS: Readonly<Record<Exclude<DistrictKind, 'none'>, DistrictSpec>> = {
  sekisho: {
    kind: 'sekisho',
    title: 'Sekisho Toll',
    short: 'Sekisho',
    kanji: '関所',
    color: '#d4382c',
    costLv1: 55,
    costLv2: 85,
    descLv1: '+20 Mon Hozen tolls • fines smugglers',
    descLv2: '+38 Mon tolls • +50% with lane Entrepot',
    tollYield: [20, 38],
    tradeYield: [0, 0],
    capBonus: [0, 0],
    defenseBonus: [1, 2],
    leverageBonus: [2, 4],
    trustBonus: [1, 2],
  },
  shipyard: {
    kind: 'shipyard',
    title: 'Suigun Yard',
    short: 'Shipyard',
    kanji: '造船',
    color: '#52b8df',
    costLv1: 65,
    costLv2: 95,
    descLv1: '+2 Fleet Cap • unlocks Sekibune • repairs',
    descLv2: '+4 Fleet Cap • unlocks Atakebune • -15% ships',
    tollYield: [0, 0],
    tradeYield: [4, 8],
    capBonus: [2, 4],
    defenseBonus: [1, 3],
    leverageBonus: [2, 4],
    trustBonus: [0, 0],
  },
  entrepot: {
    kind: 'entrepot',
    title: 'Trade Entrepot',
    short: 'Entrepot',
    kanji: '交易',
    color: '#ffd257',
    costLv1: 70,
    costLv2: 105,
    descLv1: '+26 Mon trade (scales w/ Trust) • +4% Bargain',
    descLv2: '+48 Mon trade • attracts Nanban Galleons!',
    tollYield: [0, 0],
    tradeYield: [26, 48],
    capBonus: [0, 0],
    defenseBonus: [0, 1],
    leverageBonus: [4, 8],
    trustBonus: [2, 4],
  },
  arsenal: {
    kind: 'arsenal',
    title: 'Horoku Arsenal',
    short: 'Arsenal',
    kanji: '焙烙',
    color: '#ff7a2e',
    costLv1: 65,
    costLv2: 100,
    descLv1: '+8 Strait Def • +4% Military Leverage',
    descLv2: '+15 Strait Def • counters Ironclads!',
    tollYield: [0, 0],
    tradeYield: [0, 0],
    capBonus: [0, 1],
    defenseBonus: [8, 15],
    leverageBonus: [4, 8],
    trustBonus: [0, 0],
  },
};

export const DISTRICT_ORDER: readonly Exclude<DistrictKind, 'none'>[] = [
  'sekisho',
  'shipyard',
  'entrepot',
  'arsenal',
];

export interface ShipClassSpec {
  readonly kind: ShipClass;
  readonly name: string;
  readonly kanji: string;
  readonly cost: number;
  readonly upkeep: number;
  readonly power: number;
  readonly maxHp: number;
  readonly escortBonus: number; // extra Mon on Escort
  readonly claimDiscount: number; // 0..0.3
  readonly leverageBonus: number;
  readonly minShipyardLv: 0 | 1 | 2;
  readonly role: string;
  readonly color: string;
}

export const SHIP_CLASSES: Readonly<Record<ShipClass, ShipClassSpec>> = {
  kohaya: {
    kind: 'kohaya',
    name: 'Kohaya Flotilla',
    kanji: '小早',
    cost: 55,
    upkeep: 4,
    power: 6,
    maxHp: 100,
    escortBonus: 18,
    claimDiscount: 0.25,
    leverageBonus: 2,
    minShipyardLv: 0,
    role: 'Fast escort (+18 Mon) & -25% island claim cost',
    color: '#5df2ff',
  },
  sekibune: {
    kind: 'sekibune',
    name: 'Sekibune Cruiser',
    kanji: '関船',
    cost: 95,
    upkeep: 8,
    power: 13,
    maxHp: 140,
    escortBonus: 12,
    claimDiscount: 0.1,
    leverageBonus: 4,
    minShipyardLv: 1,
    role: 'Firebomb patrol & assault cruiser',
    color: '#ffb454',
  },
  atakebune: {
    kind: 'atakebune',
    name: 'Atakebune Flagship',
    kanji: '安宅船',
    cost: 150,
    upkeep: 14,
    power: 23,
    maxHp: 200,
    escortBonus: 10,
    claimDiscount: 0.15,
    leverageBonus: 8,
    minShipyardLv: 2,
    role: 'Heavy sea-fortress • crushes Ironclads & sways warlords',
    color: '#ff6d62',
  },
};

export const SHIP_ORDER: readonly ShipClass[] = ['kohaya', 'sekibune', 'atakebune'];

export interface FleetOrderSpec {
  readonly id: FleetOrder;
  readonly label: string;
  readonly short: string;
  readonly color: string;
  readonly desc: string;
}

export const FLEET_ORDERS: Readonly<Record<FleetOrder, FleetOrderSpec>> = {
  escort: {
    id: 'escort',
    label: 'ESCORT',
    short: 'Escort',
    color: '#8fd14f',
    desc: 'Protects merchants: bonus Mon & +3★ Sea-Trust',
  },
  patrol: {
    id: 'patrol',
    label: 'PATROL',
    short: 'Patrol',
    color: '#5df2ff',
    desc: 'Defends island & lane, fines smugglers (+10 Mon)',
  },
  claim: {
    id: 'claim',
    label: 'EXPAND',
    short: 'Expand',
    color: '#ffd257',
    desc: 'Claims neutral reef or assaults rival island on resolve',
  },
  raid: {
    id: 'raid',
    label: 'FORCE',
    short: 'Show Force',
    color: '#ff6d62',
    desc: 'Privateer blockade: +24 Mon loot & +5% Bargain (-3★ Trust)',
  },
};

export const ORDER_CYCLE: readonly FleetOrder[] = ['escort', 'patrol', 'claim', 'raid'];

export interface DoctrineSpec {
  readonly id: DoctrineId;
  readonly name: string;
  readonly kanji: string;
  readonly cost: number;
  readonly desc: string;
}

export const DOCTRINES: Readonly<Record<DoctrineId, DoctrineSpec>> = {
  horoku: {
    id: 'horoku',
    name: 'Horoku Firebombs',
    kanji: '焙烙火矢',
    cost: 80,
    desc: '+35% Fleet & Arsenal combat power vs wooden warships.',
  },
  matchlock: {
    id: 'matchlock',
    name: 'Tanegashima Guns',
    kanji: '鉄砲隊',
    cost: 105,
    desc: '+50% damage vs Oda Ironclads & +6% Military Bargain.',
  },
  kashoki: {
    id: 'kashoki',
    name: 'Kashoki Flag Guild',
    kanji: '過所旗',
    cost: 85,
    desc: '+35% Hozen tolls & Escort pay, +3★ Sea-Trust / season.',
  },
  pilots: {
    id: 'pilots',
    name: 'Tidal Pilots Guild',
    kanji: '水先案内',
    cost: 85,
    desc: '-30% Island Claim & Fort upgrades, +3 Def on all islands.',
  },
};

export const DOCTRINE_ORDER: readonly DoctrineId[] = ['horoku', 'matchlock', 'kashoki', 'pilots'];

export interface TollPolicySpec {
  readonly id: TollPolicy;
  readonly label: string;
  readonly tollMult: number;
  readonly trustDelta: number;
  readonly smugglerChance: number;
  readonly desc: string;
}

export const TOLL_POLICIES: Readonly<Record<TollPolicy, TollPolicySpec>> = {
  fair: {
    id: 'fair',
    label: 'FAIR',
    tollMult: 1.0,
    trustDelta: 4,
    smugglerChance: 0.1,
    desc: 'Builds Sea-Trust (+4★) & invites Nanban Galleons.',
  },
  steep: {
    id: 'steep',
    label: 'STEEP',
    tollMult: 1.45,
    trustDelta: -3,
    smugglerChance: 0.35,
    desc: '+45% Hozen tolls; -3★ Trust & more smugglers.',
  },
  extort: {
    id: 'extort',
    label: 'EXTORT',
    tollMult: 1.9,
    trustDelta: -8,
    smugglerChance: 0.65,
    desc: '+90% tolls! Risks Merchant Boycott & Otomo anger.',
  },
};

export interface FactionSpec {
  readonly id: FactionId;
  readonly name: string;
  readonly kanji: string;
  readonly color: string;
  readonly speaker: 0 | 1 | 2 | 3;
  readonly rival: FactionId;
  readonly leverageType: 'military' | 'trade' | 'territory';
  readonly motto: string;
  readonly envoyTitle: string;
  readonly durationSeasons: number;
  readonly baseMon: number;
  readonly sweetMon: number;
  readonly baseTrust: number;
  readonly sweetTrust: number;
  readonly powerMult: number;
  readonly sweetPowerMult: number;
  readonly buildDiscount: number;
  readonly sweetBuildDiscount: number;
  readonly tradeMult: number;
  readonly sweetTradeMult: number;
  readonly raidMult: number; // <1 softens enemy raids
  readonly lockFairToll: boolean;
  readonly grantShip: ShipClass | null;
  readonly sweetGrantShip: ShipClass | null;
  readonly perkSummary: string;
  readonly sweetSummary: string;
  readonly catchSummary: string;
  readonly capstoneTitle: string;
  readonly capstoneSummary: string;
  readonly quoteOpen: string;
  readonly quoteSweet: string;
  readonly quoteBidWin: string;
  readonly quoteWalk: string;
}

export const FACTIONS: Readonly<Record<FactionId, FactionSpec>> = {
  mori: {
    id: 'mori',
    name: 'MORI CLAN',
    kanji: '毛利',
    color: '#d4382c',
    speaker: 0,
    rival: 'oda',
    leverageType: 'military',
    motto: 'Western Lords of Aki',
    envoyTitle: 'Mori War Subsidy',
    durationSeasons: 3,
    baseMon: 75,
    sweetMon: 125,
    baseTrust: 4,
    sweetTrust: 8,
    powerMult: 1.22,
    sweetPowerMult: 1.38,
    buildDiscount: 0,
    sweetBuildDiscount: 0.1,
    tradeMult: 1,
    sweetTradeMult: 1,
    raidMult: 1.2,
    lockFairToll: false,
    grantShip: null,
    sweetGrantShip: null,
    perkSummary: '+75 Mon stipend & +22% Fleet Power (3 seasons)',
    sweetSummary: '+125 Mon, +38% Power & -10% builds!',
    catchSummary: 'Angers Oda (-16 Standing) -> heavier Oda raids',
    capstoneTitle: 'Mori Grand Admiral',
    capstoneSummary: '+180 Mon War Chest & Free Sekibune Cruiser!',
    quoteOpen: '“Hold the Seto tide for Aki, Sea-Lord — our silver chest stands open.”',
    quoteSweet: '“Hah! Your navy commands respect. Take the Grand Stipend and burn Oda’s sails!”',
    quoteBidWin:
      '“You dare show me their seal?! Fine — take our richest war chest and banish them!”',
    quoteWalk: '“Too greedy for a reef lord! Mori keeps its silver this season.”',
  },
  oda: {
    id: 'oda',
    name: 'ODA NOBUNAGA',
    kanji: '織田',
    color: '#9b59d6',
    speaker: 1,
    rival: 'mori',
    leverageType: 'military',
    motto: 'Tenka Fubu Hegemon',
    envoyTitle: 'Hawk Truce & Forge',
    durationSeasons: 3,
    baseMon: -25,
    sweetMon: 25,
    baseTrust: -8,
    sweetTrust: -2,
    powerMult: 1,
    sweetPowerMult: 1.12,
    buildDiscount: 0.25,
    sweetBuildDiscount: 0.36,
    tradeMult: 1,
    sweetTradeMult: 1,
    raidMult: 0.65,
    lockFairToll: false,
    grantShip: null,
    sweetGrantShip: null,
    perkSummary: 'Oda raids -35% & -25% Fort/Doctrine costs',
    sweetSummary: 'No gift! +25 Mon, -36% costs & +12% Power!',
    catchSummary: '25 Mon hawk gift, -8★ Trust & angers Mori (-16)',
    capstoneTitle: 'Ironclad Charter',
    capstoneSummary: 'Free Atakebune Flagship & Oda Truce!',
    quoteOpen: '“Send Nobunaga a falcon gift and our ironclads will pass Noshima in peace.”',
    quoteSweet: '“Bold! Nobunaga admires steel nerves — keep your coins, take our forge discount.”',
    quoteBidWin:
      '“Playing rivals in my face? Clever pirate — take Oda’s Grand Truce before I reconsider.”',
    quoteWalk: '“Refuse Oda’s grace and answer to our ironclads on the open strait!”',
  },
  otomo: {
    id: 'otomo',
    name: 'OTOMO SORIN',
    kanji: '大友',
    color: '#3498db',
    speaker: 2,
    rival: 'kurushima',
    leverageType: 'trade',
    motto: 'Nanban Trade Patron',
    envoyTitle: 'Nanban Trade Charter',
    durationSeasons: 3,
    baseMon: 35,
    sweetMon: 75,
    baseTrust: 14,
    sweetTrust: 22,
    powerMult: 1,
    sweetPowerMult: 1,
    buildDiscount: 0,
    sweetBuildDiscount: 0,
    tradeMult: 1.45,
    sweetTradeMult: 1.8,
    raidMult: 1,
    lockFairToll: true,
    grantShip: null,
    sweetGrantShip: null,
    perkSummary: '+35 Mon, +14★ Trust & +45% Trade/Galleons',
    sweetSummary: '+75 Mon, +22★ Trust & +80% Nanban Trade!',
    catchSummary: 'Locked to FAIR toll (3 seasons) • cools Kurushima',
    capstoneTitle: 'Golden Carrack Monopoly',
    capstoneSummary: '+160 Mon Silver Bullion & +20★ Sea-Trust!',
    quoteOpen:
      '“Promise fair Hozen tolls, and our Portuguese carracks will fill your harbors with silk.”',
    quoteSweet:
      '“Your ports are renowned across Kyushu! We double the silver cargo under Noshima’s flag.”',
    quoteBidWin:
      '“We cannot lose the Seto lane to rivals — accept our Grand Nanban Charter at once!”',
    quoteWalk: '“Merchants seek honest harbors. Our carracks will anchor elsewhere!”',
  },
  kurushima: {
    id: 'kurushima',
    name: 'KURUSHIMA HOUSE',
    kanji: '来島',
    color: '#e08e2c',
    speaker: 3,
    rival: 'otomo',
    leverageType: 'territory',
    motto: 'Sister House of the West',
    envoyTitle: 'Three-House Naval Pact',
    durationSeasons: 3,
    baseMon: 45,
    sweetMon: 85,
    baseTrust: 4,
    sweetTrust: 10,
    powerMult: 1.12,
    sweetPowerMult: 1.24,
    buildDiscount: 0.15,
    sweetBuildDiscount: 0.22,
    tradeMult: 1.1,
    sweetTradeMult: 1.2,
    raidMult: 0.9,
    lockFairToll: false,
    grantShip: 'kohaya',
    sweetGrantShip: 'sekibune',
    perkSummary: '+45 Mon, free Kohaya boat & -15% ship costs',
    sweetSummary: '+85 Mon, free Sekibune Cruiser & +24% Power!',
    catchSummary: 'Shares strait spoils • cools Otomo (-10)',
    capstoneTitle: 'United Murakami Armada',
    capstoneSummary: 'Free Sekibune + Kohaya & +12% all yields!',
    quoteOpen: '“Three Murakami houses sail stronger together — take our oars and rule the Geiyo!”',
    quoteSweet: '“Deal! With your islands growing, we’ll send a full Sekibune war cruiser too!”',
    quoteBidWin:
      '“Ha! Sending those outsiders packing? We’ll bring our finest Sekibune to your pier!”',
    quoteWalk: '“Careful, cousin — push Kurushima too far and we’ll sail our own flag!”',
  },
};

export const FACTION_ORDER: readonly FactionId[] = ['mori', 'oda', 'otomo', 'kurushima'];

export interface SeasonEventDef {
  readonly id: string;
  readonly title: string;
  readonly lore: string;
  readonly speaker: 0 | 1 | 2 | 3;
  readonly threatLane: LaneId;
  readonly raidBasePower: number;
  readonly ironcladRaid: boolean;
  readonly tradeMult: number;
  readonly claimDiscount: number;
  readonly trustDelta: number;
  readonly bonusMon: number;
  readonly tide: TidePhase;
}

export const OPENING_EVENT: SeasonEventDef = {
  id: 'opening',
  title: 'GEIYO STRAIT OPENS',
  lore: 'Claim outer reefs, raise forts & shipyards, assign fleets, and bargain with rival warlords before sailing.',
  speaker: 0,
  threatLane: 'north',
  raidBasePower: 10,
  ironcladRaid: false,
  tradeMult: 1.0,
  claimDiscount: 0,
  trustDelta: 0,
  bonusMon: 0,
  tide: 'flood',
};

export const FINAL_EDICT_EVENT: SeasonEventDef = {
  id: 'edict_1588',
  title: '1588: HIDEYOSHI’S EDICT',
  lore: 'Imperial fleets push down all channels! Hold Noshima Castle through the final season to seal your house’s legacy.',
  speaker: 0,
  threatLane: 'mid',
  raidBasePower: 34,
  ironcladRaid: true,
  tradeMult: 1.15,
  claimDiscount: 0,
  trustDelta: 0,
  bonusMon: 0,
  tide: 'ebb',
};

/** Procedural pool shuffled each run so no two campaigns play out identically. */
export const EVENT_POOL: readonly SeasonEventDef[] = [
  {
    id: 'kyoto_silk',
    title: 'KYOTO SILK BOOM',
    lore: 'Rich Sakai merchants crowd the Seto channels! Trade Entrepots & Escort fleets earn +45% Mon this season.',
    speaker: 2,
    threatLane: 'south',
    raidBasePower: 14,
    ironcladRaid: false,
    tradeMult: 1.45,
    claimDiscount: 0,
    trustDelta: 4,
    bonusMon: 0,
    tide: 'slack',
  },
  {
    id: 'nanban_wreck',
    title: 'NANBAN SHIPWRECK',
    lore: 'A Portuguese carrack ran aground off Oshima! Your salvage pilots recover +45 Mon & fresh nautical charts.',
    speaker: 3,
    threatLane: 'south',
    raidBasePower: 16,
    ironcladRaid: false,
    tradeMult: 1.2,
    claimDiscount: 0.15,
    trustDelta: 4,
    bonusMon: 45,
    tide: 'flood',
  },
  {
    id: 'kizugawaguchi',
    title: 'KIZUGAWAGUCHI CALL',
    lore: 'Mori calls for blockade runners! Firebomb ships shine as Oda sends a fast wooden strike squadron.',
    speaker: 0,
    threatLane: 'north',
    raidBasePower: 22,
    ironcladRaid: false,
    tradeMult: 1.0,
    claimDiscount: 0,
    trustDelta: 0,
    bonusMon: 25,
    tide: 'flood',
  },
  {
    id: 'oda_ironclads',
    title: 'ODA IRONCLAD PROBE',
    lore: 'Kuki Yoshitaka’s black iron-plated Tekkosen test the Mid Strait! Matchlocks, Arsenals & Atakebune counter them.',
    speaker: 1,
    threatLane: 'mid',
    raidBasePower: 28,
    ironcladRaid: true,
    tradeMult: 0.9,
    claimDiscount: 0,
    trustDelta: 0,
    bonusMon: 0,
    tide: 'ebb',
  },
  {
    id: 'monsoon_tide',
    title: '10-KNOT MONSOON TIDE',
    lore: 'Swirling whirlpools deter rival garrisons: claiming islands costs -30% Mon this season!',
    speaker: 3,
    threatLane: 'north',
    raidBasePower: 15,
    ironcladRaid: false,
    tradeMult: 1.05,
    claimDiscount: 0.3,
    trustDelta: 0,
    bonusMon: 0,
    tide: 'ebb',
  },
  {
    id: 'frois_visit',
    title: 'LUIS FROIS AT NOSHIMA',
    lore: 'The Jesuit envoy praises Murakami hospitality across Europe! +8★ Sea-Trust and booming Nanban trade.',
    speaker: 2,
    threatLane: 'mid',
    raidBasePower: 15,
    ironcladRaid: false,
    tradeMult: 1.3,
    claimDiscount: 0,
    trustDelta: 8,
    bonusMon: 20,
    tide: 'slack',
  },
  {
    id: 'smuggler_ring',
    title: 'SMUGGLER CARTEL',
    lore: 'Unflagged blockade runners slip through the South Strait! Patrol fleets & Sekisho tollhouses seize rich fines.',
    speaker: 1,
    threatLane: 'south',
    raidBasePower: 20,
    ironcladRaid: false,
    tradeMult: 1.1,
    claimDiscount: 0,
    trustDelta: -3,
    bonusMon: 30,
    tide: 'flood',
  },
  {
    id: 'rival_truce',
    title: 'WARLORD SUCCESSION',
    lore: 'Mainland clans squabble for allies — expansion is cheaper (-20%) and envoys arrive eager to bargain!',
    speaker: 0,
    threatLane: 'north',
    raidBasePower: 18,
    ironcladRaid: false,
    tradeMult: 1.15,
    claimDiscount: 0.2,
    trustDelta: 2,
    bonusMon: 20,
    tide: 'slack',
  },
];

export interface ChronicleEntry {
  readonly year: string;
  readonly heading: string;
  readonly body: string;
}

/** Authentic historical notes on the Murakami Kaizoku for the in-game Chronicle scroll. */
export const CHRONICLE: readonly ChronicleEntry[] = [
  {
    year: '1400s–1588',
    heading: 'Three Houses of the Geiyo Islands',
    body: 'The Murakami Kaizoku were three allied maritime samurai clans — Noshima, Innoshima, and Kurushima — who ruled the treacherous channels of the Seto Inland Sea.',
  },
  {
    year: 'SHIJŌ',
    heading: 'Island Forts & 10-Knot Moats',
    body: 'Noshima Castle stood on an islet under 1 km around, supported by branch forts (shijō) on surrounding islands and 460 rock-cut postholes (iwaketsu) anchoring piers and watchtowers.',
  },
  {
    year: 'SUIGUN',
    heading: 'Tiered Samurai Navy Organization',
    body: 'Rather than lone pirate ships, the Murakami commanded an organized suigun navy: agile kohaya scouts, sekibune cruisers, and massive atakebune flagships coordinated by horagai conch horns.',
  },
  {
    year: 'HOZEN',
    heading: 'Tolls, Pilots & Kashoki Flags',
    body: 'Merchants paid Hozen sail-tax to fly the circled-Ue (上) flag-pass for tidal pilotage and armed escort — turning dangerous straits into a trusted maritime highway.',
  },
  {
    year: '1576–1586',
    heading: 'Diplomacy, Firebombs & Luis Frois',
    body: 'Noshima bargained shrewdly among Mori, Oda, and Otomo — winning Kizugawaguchi (1576) with horoku firebombs and impressing Jesuit Luis Frois with porcelain, tea culture, and discipline.',
  },
  {
    year: '1588',
    heading: 'Hideyoshi’s Pirate Edict & Legacy',
    body: 'Toyotomi Hideyoshi banned private sea tolls in 1588, ending independent kaizoku rule. The Murakami became samurai retainers, and Noshima’s currents still race at 10 knots today.',
  },
];
