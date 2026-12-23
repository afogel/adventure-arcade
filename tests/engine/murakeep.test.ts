import assert from 'node:assert/strict';
import test from 'node:test';

import { ISLANDS, LEVELS } from '../../src/games/murakeep/config';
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
  getAssaultPowerMult,
  getBoardLeverageBreakdown,
  getClaimCost,
  getFortUpgradeCost,
  getIsland,
  getIslandAdjacency,
  getLaneDefense,
  getIslandTurf,
  getMonopolyLinks,
  getNavalCap,
  getOverextensionUpkeep,
  getPlayerIslands,
  getRepairCost,
  isCrisisSeason,
  isTollLockedFair,
  DIPLOMATIC_GIFT_COST,
  DIPLOMATIC_GIFT_STANDING,
  projectSeason,
  sendDiplomaticGift,
  setTollPolicy,
  signPact,
  startBiddingWar,
  startSeasonResolution,
  stayIndependent,
  stepGame,
  toggleGalleonGamble,
  upgradeFort,
} from '../../src/games/murakeep/rules';

void test('asymmetric Murakami Houses initialize distinct islands, fleets, and standings', () => {
  const noshima = createGame(LEVELS[0]);
  const innoshima = createGame(LEVELS[1]);
  const kurushima = createGame(LEVELS[2]);

  assert.equal(getPlayerIslands(noshima).length, 1);
  assert.equal(getPlayerIslands(innoshima).length, 2);
  assert.equal(getPlayerIslands(kurushima).length, 2);
  assert.equal(innoshima.factions.mori.standing, 25);
  assert.equal(
    kurushima.fleets.some((f) => f.kind === 'atakebune'),
    true,
  );
  assert.equal(noshima.envoyOffers.length, 2);
  assert.equal(ISLANDS.length, 8);
  const tip1 = getAdvisorTip(noshima);
  assert.equal(tip1.focus, 'claim');
  assert.ok(tip1.targetIslandId !== null);
});

void test('claiming islands, upgrading forts to Lv3 Keep, and district synergies boost economy & cap', () => {
  const state = createGame(LEVELS[0]);
  state.mon = 600;

  // Hakatajima (id=4) is adjacent to Noshima (id=0)
  assert.equal(canClaimIsland(state, 4), true);
  const baseClaim = getClaimCost(state, 4);
  assert.equal(claimIsland(state, 4), true);
  assert.equal(getIsland(state, 4)?.owner, 'player');
  assert.equal(getIsland(state, 4)?.fortLevel, 1);
  assert.equal(state.mon, 600 - baseClaim);

  // Upgrade Fort Lv1 -> Lv2 -> Lv3 Sea-Castle Keep
  const capBefore = getNavalCap(state);
  const c2 = getFortUpgradeCost(state, 4);
  assert.ok(c2 !== null);
  assert.equal(upgradeFort(state, 4), true);
  assert.equal(upgradeFort(state, 4), true);
  assert.equal(getIsland(state, 4)?.fortLevel, 3);
  assert.ok(getNavalCap(state) > capBefore);

  // Build Entrepot on Hakatajima (shares north/mid lane with Noshima's Sekisho!) -> income jumps!
  const beforeProj = projectSeason(state);
  assert.equal(buildOrUpgradeDistrict(state, 4, 'entrepot'), true);
  const afterProj = projectSeason(state);
  assert.ok(afterProj.grossIncome > beforeProj.grossIncome);
});

void test('Suigun Admiralty unlocks Sekibune & Atakebune via Shipyard, assigns orders, and researches doctrines', () => {
  const state = createGame(LEVELS[0]);
  state.mon = 700;

  // At start, Noshima has no Shipyard -> Sekibune locked, Kohaya unlocked
  assert.equal(canCommissionShip(state, 'kohaya'), true);
  assert.equal(canCommissionShip(state, 'sekibune'), false);

  // Claim Innoshima (id=2) and build Shipyard Lv1 -> Lv2
  assert.equal(claimIsland(state, 2), true);
  assert.equal(buildOrUpgradeDistrict(state, 2, 'shipyard'), true);
  assert.equal(canCommissionShip(state, 'sekibune'), true);
  assert.equal(canCommissionShip(state, 'atakebune'), false);

  assert.equal(buildOrUpgradeDistrict(state, 2, 'shipyard'), true);
  assert.equal(canCommissionShip(state, 'atakebune'), true);
  assert.equal(commissionShip(state, 'atakebune', 2), true);

  const flagship = state.fleets[state.fleets.length - 1];
  assert.ok(flagship);
  assert.equal(flagship.kind, 'atakebune');
  const northDefBefore = getLaneDefense(state, 'north', true);
  assert.equal(buyDoctrine(state, 'matchlock'), true);
  const northDefAfter = getLaneDefense(state, 'north', true);
  assert.ok(northDefAfter > northDefBefore);

  // Cycle fleet order cleanly
  const prevOrder = flagship.order;
  assert.equal(cycleFleetOrder(state, flagship.id), true);
  assert.notEqual(flagship.order, prevOrder);
});

void test('persistent faction diplomacy supports Bidding Wars, Otomo fair-lock, and Staying Independent', () => {
  const state = createGame(LEVELS[0]);
  state.mon = 300;
  state.envoyOffers = [
    { factionId: 'mori', sweetened: false, walkedOut: false, bidded: false, isCapstone: false },
    { factionId: 'oda', sweetened: false, walkedOut: false, bidded: false, isCapstone: false },
  ];

  // Board-driven leverage responds to fleet/island state
  const levBefore = getBoardLeverageBreakdown(state, 'mori').chance;
  assert.ok(levBefore >= 18 && levBefore <= 94);

  // Start Bidding War favoring Mori: guarantees sweetened Mori & angers Oda (-26 + retaliation)
  assert.equal(canStartBiddingWar(state), true);
  const odaBefore = state.factions.oda.standing;
  assert.equal(startBiddingWar(state, 'mori'), true);
  assert.equal(state.envoyOffers[0]?.sweetened, true);
  assert.equal(state.envoyOffers[1]?.walkedOut, true);
  assert.equal(state.factions.oda.standing, odaBefore - 26);
  assert.equal(state.retaliationFaction, 'oda');

  // Sign sweetened Mori Pact -> +125 Mon & standing rises
  const monBefore = state.mon;
  assert.equal(signPact(state, 'mori'), true);
  assert.equal(state.mon, monBefore + 125);
  assert.equal(state.activePact?.factionId, 'mori');
  assert.equal(state.envoyOffers.length, 0);

  // Otomo Charter locks toll policy to Fair
  state.envoyOffers = [
    { factionId: 'otomo', sweetened: false, walkedOut: false, bidded: false, isCapstone: false },
  ];
  assert.equal(setTollPolicy(state, 'steep'), true);
  assert.equal(signPact(state, 'otomo'), true);
  assert.equal(isTollLockedFair(state), true);
  assert.equal(state.policy, 'fair');
  assert.equal(setTollPolicy(state, 'extort'), false);

  // Staying independent grants Noshima 2x bonus (+50 Mon, +12 Trust)
  state.envoyOffers = [
    {
      factionId: 'kurushima',
      sweetened: false,
      walkedOut: false,
      bidded: false,
      isCapstone: false,
    },
  ];
  const m2 = state.mon;
  assert.equal(stayIndependent(state), true);
  assert.equal(state.mon, m2 + 50);
  assert.equal(state.independentSeasons, 1);
});

void test('counter-offer uses deterministic RNG cleanly and Rival islands can be bribed or assaulted', () => {
  const state = createGame(LEVELS[0]);
  state.mon = 500;
  state.envoyOffers = [
    { factionId: 'otomo', sweetened: false, walkedOut: false, bidded: false, isCapstone: false },
  ];

  const origRand = Math.random;
  try {
    Math.random = () => 0.01;
    assert.equal(counterOffer(state, 'otomo'), 'sweetened');
    state.envoyOffers = [
      { factionId: 'oda', sweetened: false, walkedOut: false, bidded: false, isCapstone: false },
    ];
    Math.random = () => 0.99;
    assert.equal(counterOffer(state, 'oda'), 'walked');
    assert.equal(state.factions.oda.standing, -8);
  } finally {
    Math.random = origRand;
  }

  // Claim Hakatajima (4) to reach Rival island Omishima (5), then bribe peacefully
  assert.equal(claimIsland(state, 4), true);
  assert.equal(canBribeRivalIsland(state, 5), true);
  assert.equal(bribeRivalIsland(state, 5), true);
  assert.equal(getIsland(state, 5)?.owner, 'player');
});

void test('season resolution advances turn, executes fleet assaults, and detects Dominion Victory', () => {
  const state = createGame(LEVELS[2]); // Kurushima starts with Sekibune + Atakebune (strong!)
  state.mon = 900;

  // Assign both fleets to assault Rival island Iwagi (id=7, rivalPower=12)
  for (const fl of state.fleets) {
    assert.equal(assignFleet(state, fl.id, 7, 'claim'), true);
  }
  assert.equal(startSeasonResolution(state), true);
  assert.equal(state.phase, 'resolving');

  // Step through entire animated resolution
  for (let i = 0; i < 90; i++) {
    stepGame(state, 0.05);
  }
  assert.equal(state.phase, 'planning');
  assert.equal(state.season, 2);
  assert.equal(getIsland(state, 7)?.owner, 'player');

  // Set up Dominion Victory condition (6+ islands, 3+ at Fort Lv2+) on Season 2 -> must NOT win yet!
  for (const id of [1, 2, 3, 4]) {
    const isl = getIsland(state, id);
    if (isl) {
      isl.owner = 'player';
      isl.fortLevel = 2;
    }
  }
  assert.equal(startSeasonResolution(state), true);
  for (let i = 0; i < 90; i++) {
    stepGame(state, 0.05);
  }
  assert.equal(state.phase, 'planning');
  assert.equal(state.victoryKind, null);

  // At Season 6+, Dominion Victory triggers cleanly
  state.season = 6;
  assert.equal(startSeasonResolution(state), true);
  for (let i = 0; i < 90; i++) {
    stepGame(state, 0.05);
  }
  assert.equal(state.phase, 'won');
  assert.equal(state.victoryKind, 'dominion');
});

void test('Sid Meier depth: adjacency, tides, crisis, rival memory, gamble, and Season Ledger', () => {
  const state = createGame(LEVELS[0]);
  state.mon = 500;

  // 1. Adjacency & Monopoly: Noshima (0) already has Sekisho; claim neighbor (2) & build Entrepot
  const linksBefore = getMonopolyLinks(state);
  assert.equal(claimIsland(state, 2), true);
  assert.equal(getMonopolyLinks(state), linksBefore + 1);
  assert.equal(getIslandAdjacency(state, 0, 'sekisho').tradeCorridor, false);
  assert.equal(buildOrUpgradeDistrict(state, 2, 'entrepot'), true);
  assert.equal(getIslandAdjacency(state, 0).tradeCorridor, true);

  // 2. Tide effects: EBB boosts assault, SLACK boosts leverage & halves repair cost
  state.tidePhase = 'ebb';
  assert.equal(getAssaultPowerMult(state), 1.25);
  const fl = state.fleets[0];
  assert.ok(fl);
  fl.hp = 40;
  fl.islandId = 4; // neutral/non-harbor so repair isn't free
  state.tidePhase = 'flood';
  assert.equal(getRepairCost(state, fl.id), 18);
  const floodLev = getBoardLeverageBreakdown(state, 'mori').chance;
  state.tidePhase = 'slack';
  assert.equal(getRepairCost(state, fl.id), 9);
  assert.ok(getBoardLeverageBreakdown(state, 'mori').chance > floodLev);

  // 3. Crisis Season (Season 6–7)
  assert.equal(isCrisisSeason(state), false);
  state.season = 6;
  assert.equal(isCrisisSeason(state), true);
  assert.equal(projectSeason(state).crisisActive, true);

  // 4. Living Rival Memory: Oda blockade, Otomo galleon, Kurushima aid
  state.factions.oda.standing = -20;
  state.factions.otomo.standing = 30;
  state.factions.kurushima.standing = 25;
  const rProj = projectSeason(state);
  assert.equal(rProj.odaBlockade, true);
  assert.equal(rProj.otomoGalleon, true);
  assert.equal(rProj.kurushimaAid, true);

  // 5. Risk/Reward Escort Galleon Gamble (+80 with happy Otomo, -8 laneDefense)
  assert.equal(toggleGalleonGamble(state), true);
  const gProj = projectSeason(state);
  assert.equal(gProj.galleonBonus, 80);
  assert.equal(gProj.laneDefense, Math.max(0, rProj.laneDefense - 12));

  // 6. Post-sail Season Ledger is recorded and gamble resets on next season
  assert.equal(startSeasonResolution(state), true);
  for (let i = 0; i < 90; i++) stepGame(state, 0.05);
  assert.ok(state.lastLedger !== null);
  assert.equal(state.lastLedger.galleonEarned, 80);
  assert.equal(state.lastLedger.odaBlockade, true);
  assert.equal(state.galleonGamble, false);

  // Itemized breakdown sums cleanly to netMon
  const sumBreakdown = state.lastLedger.breakdown.reduce((acc, b) => acc + b.value, 0);
  assert.equal(sumBreakdown, state.lastLedger.netMon);
});

void test('fleet veteran stars reward surviving defenders and captors, and strategies diverge cleanly', () => {
  const s = createGame(LEVELS[0]);
  const defender = s.fleets[0];
  assert.ok(defender);
  defender.order = 'patrol';
  const beforeStars = defender.veterancy;
  assert.equal(startSeasonResolution(s), true);
  for (let i = 0; i < 90; i++) stepGame(s, 0.05);
  assert.equal(defender.veterancy, beforeStars + 1);

  // Dominant-strategy simulation: compare Fair+Trade vs Extort+Raid over 4 seasons (no Turn 3 win!)
  const runSim = (policy: 'fair' | 'extort'): { mon: number; trust: number; wonEarly: boolean } => {
    const sim = createGame(LEVELS[0]);
    setTollPolicy(sim, policy);
    for (let t = 0; t < 4; t++) {
      if (sim.phase !== 'planning') break;
      if (policy === 'extort') {
        for (const fl of sim.fleets) fl.order = 'raid';
      }
      assert.equal(startSeasonResolution(sim), true);
      for (let i = 0; i < 90; i++) stepGame(sim, 0.05);
    }
    return { mon: sim.mon, trust: sim.trust, wonEarly: sim.phase === 'won' };
  };

  const fair = runSim('fair');
  const extort = runSim('extort');
  assert.equal(fair.wonEarly, false);
  assert.equal(extort.wonEarly, false);
  assert.ok(fair.trust > extort.trust);
  assert.ok(extort.mon > 0);
});

void test('expansion twists: overextension upkeep, diplomatic turf, and rival neutral-island race', () => {
  assert.equal(getOverextensionUpkeep(1), 0);
  assert.equal(getOverextensionUpkeep(3), 0);
  assert.equal(getOverextensionUpkeep(4), 8);
  assert.equal(getOverextensionUpkeep(5), 16);

  const s = createGame(LEVELS[0]);
  const turf2 = getIslandTurf(2);
  assert.ok(turf2);
  const moriBefore = s.factions.mori.standing;
  const odaBefore = s.factions.oda.standing;
  assert.equal(claimIsland(s, 2), true);
  assert.equal(s.factions.mori.standing, moriBefore + turf2.delta);
  assert.equal(s.factions.oda.standing, odaBefore + turf2.rivalDelta);

  // Overextension upkeep kicks in after 3 islands
  const isl3 = getIsland(s, 3);
  const isl4 = getIsland(s, 4);
  if (isl3) isl3.owner = 'player';
  if (isl4) isl4.owner = 'player';
  assert.equal(projectSeason(s).overextensionUpkeep, 8);

  // Rival telegraphs a neutral island bordering a rival after Season 1, then seizes it on Season 2 if unclaimed
  assert.equal(createGame(LEVELS[0]).rivalClaimTargetId, null);
  const race = createGame(LEVELS[0]);
  assert.equal(startSeasonResolution(race), true);
  for (let i = 0; i < 90; i++) stepGame(race, 0.05);
  const warnedId = race.rivalClaimTargetId;
  assert.ok(warnedId !== null);
  assert.equal(getIsland(race, warnedId)?.owner, 'neutral');

  assert.equal(startSeasonResolution(race), true);
  for (let i = 0; i < 90; i++) stepGame(race, 0.05);
  assert.equal(getIsland(race, warnedId)?.owner, 'rival');
});

void test('strategic diplomacy: 1/season gift, bidding war cooldown/cost, and Oathbreaker penalty', () => {
  const s = createGame(LEVELS[0]);
  const startMon = s.mon;
  const odaBefore = s.factions.oda.standing;
  assert.equal(sendDiplomaticGift(s, 'oda'), true);
  assert.equal(s.mon, startMon - DIPLOMATIC_GIFT_COST);
  assert.equal(s.factions.oda.standing, odaBefore + DIPLOMATIC_GIFT_STANDING);
  assert.equal(sendDiplomaticGift(s, 'oda'), false); // once per season

  // Bidding war has real teeth (-26 rival, -8% Trust) and triggers 3-season cooldown
  const firstOffer = s.envoyOffers[0];
  const secondOffer = s.envoyOffers[1];
  assert.ok(firstOffer && secondOffer);
  const trustBeforeBid = s.trust;
  const rivalBeforeBid = s.factions[secondOffer.factionId].standing;
  assert.equal(startBiddingWar(s, firstOffer.factionId), true);
  assert.equal(s.biddingWarCooldown, 3);
  assert.equal(s.trust, trustBeforeBid - 8);
  assert.equal(s.factions[secondOffer.factionId].standing, rivalBeforeBid - 26);
  assert.equal(canStartBiddingWar(s), false);

  // Oathbreaker penalty when breaking an active pact with a different house early
  s.activePact = { factionId: 'otomo', sweetened: false, seasonsLeft: 2 };
  s.envoyOffers = [
    { factionId: 'mori', sweetened: false, walkedOut: false, bidded: false, isCapstone: false },
  ];
  const otomoBefore = s.factions.otomo.standing;
  const otomoBetrayalsBefore = s.factions.otomo.betrayals;
  const trustBeforeBreak = s.trust;
  assert.equal(signPact(s, 'mori'), true);
  assert.equal(s.factions.otomo.standing, otomoBefore - 12);
  assert.equal(s.factions.otomo.betrayals, otomoBetrayalsBefore + 1);
  assert.ok(s.trust < trustBeforeBreak);
});
