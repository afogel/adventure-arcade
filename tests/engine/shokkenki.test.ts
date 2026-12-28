/**
 * Unit tests for Shokkenki! (Ramen Machine-Builder):
 * - Yen Tab initialization, +50% Shop Special, HOLD cap (2 base -> 3 with 3-REEL HOLD)
 * - Sticky-Win Lock & Respin keeping locked winning cells IN PLACE (zero drop-down!)
 * - All-Ways evaluation, Golden Wild Ticket multipliers & SOLD OUT blocking
 * - Machine-Builder 3-card upgrade draft, installUpgrade, skipDraft & synergy procs
 * - Bankable Tama Toss & 3-Pot Broth Link feeding real ¥ straight into the shop tab
 * - Spare-pull Kaedama tips (¥350 base, ¥450 with KAEDAMA +2) & 4-language i18n parity
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { BonusSpinOutcome } from '../../src/games/shokkenki/rules';
import { FakeDocument, setGlobal } from './fakes';

setGlobal('document', new FakeDocument());

const { DICTS } = await import('../../src/games/shokkenki/i18n');
const { BASE_ROWS, COLS, LEVELS, MAX_HOLDS, MAX_ROWS, POT_MAX, TAMA_METER_MAX } =
  await import('../../src/games/shokkenki/config');
const { Cabinet, EXTRA_PULLS_COST, REROLL_COST, UPGRADE_COST } =
  await import('../../src/games/shokkenki/rules');
const { STAGES } = await import('../../src/games/shokkenki/stages');
const { UPGRADES } = await import('../../src/games/shokkenki/upgrades');

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

await test('Cabinet initializes stage 1 with Yen Tab and enforces dynamic maxHolds', () => {
  const mild = new Cabinet(LEVELS[0], seeded(42));
  const kaiju = new Cabinet(LEVELS[2], seeded(42));

  assert.equal(mild.grid.length, BASE_ROWS);
  assert.equal(mild.grid[0]?.length, COLS);
  assert.equal(mild.shopYen, 0);
  assert.equal(mild.stage.tab, STAGES[0].tab);
  assert.equal(mild.pullsLeft, STAGES[0].pulls + LEVELS[0].pullBonus);
  assert.equal(kaiju.pullsLeft, STAGES[0].pulls + LEVELS[2].pullBonus);

  assert.equal(mild.maxHolds, MAX_HOLDS);
  assert.equal(mild.toggleHold(0), true);
  assert.equal(mild.toggleHold(2), true);
  assert.equal(mild.holdCount, 2);
  assert.equal(mild.toggleHold(4), false);

  // Installing 3-REEL HOLD upgrades cabinet capacity to 3 simultaneous holds!
  mild.upgrades.push('clutch_hold');
  assert.equal(mild.maxHolds, 3);
  assert.equal(mild.toggleHold(4), true);
  assert.equal(mild.holdCount, 3);
});

await test('Held columns keep their exact symbols across a spin and holds reset afterward', () => {
  const cab = new Cabinet(LEVELS[1], seeded(1234));
  const col0Before = cab.grid.map((r) => r[0]?.symbol);
  assert.equal(cab.toggleHold(0), true);

  const pullsBefore = cab.pullsLeft;
  const out = cab.spin();
  assert.ok(out !== null);
  assert.equal(cab.pullsLeft, pullsBefore - 1);
  assert.equal(out.spunCols.includes(0), false);
  assert.deepEqual(
    out.landedGrid.map((r) => r[0]?.symbol),
    col0Before,
  );
  assert.equal(cab.holdCount, 0);
});

await test('Sticky-Win Lock & Respin keeps locked winning cells IN PLACE without dropping', () => {
  const cab = new Cabinet(LEVELS[1], seeded(101));
  const row1 = cab.grid[1];
  assert.ok(row1 !== undefined);
  row1[0] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  row1[1] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  cab.toggleHold(0);
  cab.toggleHold(1);

  let lockedStepFound = false;
  for (let i = 0; i < 6; i += 1) {
    if (cab.pullsLeft <= 0 || cab.isStageCleared()) break;
    const out = cab.spin();
    if (!out || out.respins.length === 0) continue;
    lockedStepFound = true;
    const first = out.respins[0];
    assert.ok(first !== undefined);
    assert.ok(first.lockedCells.length >= 3);
    assert.ok(cab.shopYen > 0);
    const second = out.respins[1];
    if (second) {
      const s2Set = new Set(second.lockedCells.map(([r, c]) => `${String(r)},${String(c)}`));
      for (const [r, c] of first.lockedCells) {
        assert.equal(s2Set.has(`${String(r)},${String(c)}`), true);
      }
      const s1Set = new Set(first.lockedCells.map(([r, c]) => `${String(r)},${String(c)}`));
      for (const [r, c] of second.spunCells) {
        assert.equal(s1Set.has(`${String(r)},${String(c)}`), false);
      }
    }
    break;
  }
  assert.equal(lockedStepFound, true);
});

await test('All-Ways evaluation applies +50% Shop Special, Wild multipliers, and SOLD OUT blocking', () => {
  const cab = new Cabinet(LEVELS[1], seeded(7));
  for (let r = 0; r < BASE_ROWS; r += 1) {
    const row = cab.grid[r];
    if (!row) continue;
    for (let c = 0; c < COLS; c += 1) {
      row[c] = { symbol: 'egg', mult: 1, double: false, obstacle: null };
    }
  }
  const row1 = cab.grid[1];
  assert.ok(row1 !== undefined);
  row1[0] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  row1[1] = { symbol: 'ticket', mult: 2, double: false, obstacle: null };
  row1[2] = { symbol: 'ticket', mult: 2, double: false, obstacle: null };
  row1[3] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  row1[4] = { symbol: 'egg', mult: 1, double: false, obstacle: null };

  const hits = cab.findPaylineHits(cab.grid);
  const shoyuHit = hits.find((h) => h.symbol === 'shoyu');
  assert.ok(shoyuHit !== undefined);
  assert.equal(shoyuHit.count, 4);
  assert.equal(shoyuHit.multiplier, 6);
  assert.equal(shoyuHit.isSpecial, true);

  row1[2] = { symbol: 'ticket', mult: 2, double: false, obstacle: 'soldout' };
  const blockedHits = cab.findPaylineHits(cab.grid);
  assert.equal(
    blockedHits.find((h) => h.symbol === 'shoyu'),
    undefined,
  );
});

await test('analyzeHolds suggests Cols 1+2 and flags live SOFT AJITAMA EGG 2X boosts', () => {
  const cab = new Cabinet(LEVELS[1], seeded(33));
  const initial = cab.analyzeHolds();
  assert.deepEqual(initial.suggestedCols, [0, 1]);
  assert.ok(initial.hint.includes('SHOYU'));

  cab.upgrades.push('soft_ajitama');
  const r0 = cab.grid[0];
  const r1 = cab.grid[1];
  assert.ok(r0 && r1);
  r0[0] = { symbol: 'egg', mult: 1, double: false, obstacle: null };
  r1[0] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  const boosted = cab.analyzeHolds();
  assert.equal(boosted.boostedCells.get('1,0'), 'EGG 2X');
});

await test('Wallet Upgrade Shop banks surplus Yen and supports free pick, reroll, paid 2nd upgrade, and +2 pulls', () => {
  const cab = new Cabinet(LEVELS[1], seeded(55));
  cab.shopYen = cab.stage.tab + UPGRADE_COST + REROLL_COST + EXTRA_PULLS_COST;
  const choices = cab.prepareDraft();
  assert.equal(cab.wallet, UPGRADE_COST + REROLL_COST + EXTRA_PULLS_COST);
  assert.equal(choices.length, 3);

  const first = choices[0];
  assert.ok(first !== undefined);
  assert.equal(cab.buyOrDraftUpgrade(first), 'free');
  assert.equal(cab.draftFreePicked, true);
  assert.equal(cab.wallet, UPGRADE_COST + REROLL_COST + EXTRA_PULLS_COST);

  assert.equal(cab.rerollDraft(), true);
  assert.equal(cab.wallet, UPGRADE_COST + EXTRA_PULLS_COST);

  const second = cab.draftChoices[0];
  assert.ok(second !== undefined);
  assert.equal(cab.buyOrDraftUpgrade(second), 'bought');
  assert.equal(cab.upgrades.length, 2);
  assert.equal(cab.wallet, EXTRA_PULLS_COST);

  assert.equal(cab.buyExtraPulls(), true);
  assert.equal(cab.wallet, 0);

  cab.finishDraftAndAdvance();
  assert.equal(cab.stageIndex, 1);
  assert.equal(cab.pullsLeft, cab.stage.pulls + LEVELS[1].pullBonus + 2);
});

await test('Machine-Builder draft offers 3 distinct upgrades and installed synergies fire on wins', () => {
  const cab = new Cabinet(LEVELS[1], seeded(77));
  const choices = cab.prepareDraft();
  assert.equal(choices.length, 3);
  assert.equal(new Set(choices).size, 3);

  const pick = choices[0];
  assert.ok(pick !== undefined);
  assert.equal(cab.installUpgrade(pick), true);
  assert.equal(cab.hasUpgrade(pick), true);
  assert.equal(cab.stageIndex, 1);

  // Install SOFT AJITAMA + DOUBLE SHOYU and set up adjacent Eggs & Shoyu
  if (!cab.hasUpgrade('soft_ajitama')) cab.upgrades.push('soft_ajitama');
  if (!cab.hasUpgrade('double_shoyu')) cab.upgrades.push('double_shoyu');
  cab.loadStage(0);
  const r0 = cab.grid[0];
  const r1 = cab.grid[1];
  assert.ok(r0 && r1);
  r0[0] = { symbol: 'egg', mult: 1, double: false, obstacle: null };
  r1[0] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  r1[1] = { symbol: 'shoyu', mult: 1, double: false, obstacle: null };
  cab.toggleHold(0);
  cab.toggleHold(1);

  // Force Shoyu in col 2 by holding 0,1 and verifying synergies fire on a Shoyu win
  let fired = false;
  for (let i = 0; i < 6; i += 1) {
    if (cab.pullsLeft <= 0 || cab.isStageCleared()) break;
    const out = cab.spin();
    if (out && out.synergies.length > 0) {
      fired = true;
      assert.ok(out.synergies.every((s) => s.bonusYen > 0));
      break;
    }
  }
  assert.equal(fired, true);
});

await test('Bankable Tama Toss smashes obstacles and pays real Yen into shopYen', () => {
  const cab = new Cabinet(LEVELS[1], seeded(99));
  cab.loadStage(1);
  assert.equal(cab.fireTamaToss(), null);

  cab.tamaMeter = TAMA_METER_MAX;
  const pullsBefore = cab.pullsLeft;
  const out = cab.fireTamaToss();
  assert.ok(out !== null);
  assert.equal(cab.pullsLeft, pullsBefore);
  assert.equal(cab.tamaMeter, 0);
  assert.ok(out.targets.some((tgt) => tgt.action === 'smash'));
  assert.ok(out.totalPoints >= 180);
  assert.equal(cab.shopYen, out.totalPoints);
});

await test('Triple-Pot Broth Link expands to 5x6 and adds real Yen directly into shopYen on finish', () => {
  const cab = new Cabinet(LEVELS[0], seeded(2026));
  cab.pots.red = POT_MAX;
  cab.pots.blue = POT_MAX;
  cab.pots.gold = POT_MAX;
  cab.startBrothLink(['red', 'blue', 'gold']);

  assert.ok(cab.bonus !== null);
  assert.equal(cab.bonus.rows, MAX_ROWS);
  assert.equal(cab.bonus.activePots.length, 3);
  assert.equal(cab.bonus.respinsLeft, 4);

  const tabBefore = cab.shopYen;
  let guard = 0;
  let lastOut: BonusSpinOutcome | null = null;
  while (!cab.bonus.finished && guard < 30) {
    lastOut = cab.spinBrothLink();
    guard += 1;
  }

  assert.ok(lastOut !== null);
  assert.equal(lastOut.finished, true);
  assert.ok(cab.shopYen > tabBefore);
  assert.equal(cab.shopYen - tabBefore, lastOut.payoutTotal);

  cab.closeBrothLink();
  assert.equal(cab.bonus, null);
});

await test('Spare-pull Kaedama tip pays ¥350 base and ¥450 with KAEDAMA +2 upgrade', () => {
  const cab = new Cabinet(LEVELS[0], seeded(5));
  cab.pullsLeft = 3;
  const start = cab.score;
  assert.equal(cab.consumeSparePull(), 350);
  cab.upgrades.push('kaedama_refill');
  assert.equal(cab.consumeSparePull(), 450);
  assert.equal(cab.score, start + 800);
});

await test('i18n dictionaries cover all upgrades and have matching keys across ja, ko, and he', () => {
  const jaKeys = Object.keys(DICTS.ja ?? {}).sort();
  const koKeys = Object.keys(DICTS.ko ?? {}).sort();
  const heKeys = Object.keys(DICTS.he ?? {}).sort();
  assert.ok(jaKeys.length >= 100);
  assert.deepEqual(koKeys, jaKeys);
  assert.deepEqual(heKeys, jaKeys);
  const jaDict = DICTS.ja;
  assert.ok(jaDict !== undefined);
  for (const up of UPGRADES) {
    assert.ok((jaDict[up.name] ?? '').length > 0, `missing ja upgrade name: ${up.name}`);
    assert.ok((jaDict[up.desc] ?? '').length > 0, `missing ja upgrade desc: ${up.desc}`);
  }
});
