/** Kanpaha!'s art, vocabulary, Japanese word-order parser, bartender strategy, and tray invariants. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { artProblems } from '../../src/games/kanpaha/art';
import { parsePhrase } from '../../src/games/kanpaha/grammar';
import {
  advanceBar,
  BARTENDERS,
  createRun,
  dealTray,
  resolveTurn,
  showGlossFor,
  swapTray,
  type BarState,
} from '../../src/games/kanpaha/rules';
import { isFoodWord, WORD_LIST, WORDS, type WordId } from '../../src/games/kanpaha/vocab';

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function advanceToBar(
  barIndex: number,
  levelIndex: number,
  rng: () => number,
): ReturnType<typeof createRun> {
  const run = createRun(levelIndex, rng);
  for (let i = 0; i < barIndex; i++) {
    advanceBar(run, rng);
  }
  return run;
}

await test('pixel art grids have valid widths and palette keys', () => {
  assert.deepEqual(artProblems(), []);
});

await test('vocabulary contains 44 curated bar & izakaya words including required Japanese & slang terms', () => {
  assert.equal(WORD_LIST.length, 44);
  const required: readonly WordId[] = [
    'biiru',
    'kakuteru',
    'omizu',
    'yakitori',
    'edamame',
    'gyoza',
    'karaage',
    'oaiso',
    'gochisousama',
    'oyasumi',
    'mata_ne',
    'hitotsu',
    'futatsu',
    'ippai',
    'nihai',
    'arigatou',
    'gozaimasu',
    'ookini',
    'meccha',
    'umai',
    'bochi_bochi',
    'denna',
  ];
  for (const id of required) {
    assert.ok(id in WORDS, `missing word ${id}`);
  }
  for (const w of WORD_LIST) {
    assert.ok(w.romaji.length > 0, `${w.id} romaji`);
    assert.ok(w.kana.length > 0, `${w.id} kana`);
    assert.ok(w.gloss.length > 0, `${w.id} gloss`);
    assert.ok(w.note.length > 0, `${w.id} note`);
  }
});

await test('grammar accepts valid Japanese orders, food, pairings, thanks, farewells, tastes, banter, toasts, and bills', () => {
  const validCases: { tiles: WordId[]; intent: string }[] = [
    { tiles: ['biiru', 'kudasai'], intent: 'order' },
    { tiles: ['biiru', 'hitotsu', 'kudasai'], intent: 'order' },
    { tiles: ['sumimasen', 'biiru', 'o', 'ippai', 'onegaishimasu'], intent: 'order' },
    { tiles: ['kakuteru', 'o', 'nihai', 'kudasai'], intent: 'order' },
    { tiles: ['omizu', 'futatsu', 'kudasai'], intent: 'water' },
    { tiles: ['yakitori', 'kudasai'], intent: 'food_order' },
    { tiles: ['yakitori', 'hitotsu', 'kudasai'], intent: 'food_order' },
    { tiles: ['gyoza', 'o', 'futatsu', 'onegaishimasu'], intent: 'food_order' },
    { tiles: ['biiru', 'to', 'omizu', 'kudasai'], intent: 'combo_order' },
    { tiles: ['biiru', 'to', 'yakitori', 'kudasai'], intent: 'combo_order' },
    { tiles: ['haibooru', 'to', 'karaage', 'hitotsu', 'onegaishimasu'], intent: 'combo_order' },
    { tiles: ['mou_ippai', 'onegaishimasu'], intent: 'encore' },
    { tiles: ['arigatou'], intent: 'thanks' },
    { tiles: ['arigatou', 'gozaimasu'], intent: 'thanks' },
    { tiles: ['ookini'], intent: 'thanks' },
    { tiles: ['honma', 'ookini'], intent: 'thanks' },
    { tiles: ['gochisousama'], intent: 'farewell' },
    { tiles: ['oyasumi'], intent: 'farewell' },
    { tiles: ['gochisousama', 'oyasumi'], intent: 'farewell' },
    { tiles: ['arigatou', 'oyasumi', 'mata_ne'], intent: 'farewell' },
    { tiles: ['ookini', 'mata_ne'], intent: 'farewell' },
    { tiles: ['meccha', 'umai'], intent: 'taste' },
    { tiles: ['honma', 'meccha', 'umai'], intent: 'taste' },
    { tiles: ['bari', 'yoka'], intent: 'taste' },
    { tiles: ['namara', 'umai'], intent: 'taste' },
    { tiles: ['biiru', 'ga', 'umai'], intent: 'taste' },
    { tiles: ['yakitori', 'ga', 'umai'], intent: 'taste' },
    { tiles: ['edamame', 'wa', 'meccha', 'umai'], intent: 'taste' },
    { tiles: ['bochi_bochi'], intent: 'banter' },
    { tiles: ['bochi_bochi', 'denna'], intent: 'banter' },
    { tiles: ['kanpai'], intent: 'toast' },
    { tiles: ['biiru', 'futatsu', 'kanpai'], intent: 'toast' },
    { tiles: ['okaikei', 'onegaishimasu'], intent: 'bill' },
    { tiles: ['okaikei', 'nanbo'], intent: 'bill' },
    { tiles: ['oaiso', 'onegaishimasu'], intent: 'bill' },
    { tiles: ['oaiso', 'kudasai'], intent: 'bill' },
    { tiles: ['osusume', 'wa', 'desu_ka'], intent: 'ask' },
  ];
  for (const tc of validCases) {
    const res = parsePhrase(tc.tiles);
    assert.equal(res.valid, true, `expected valid for ${tc.tiles.join(' ')}`);
    assert.equal(res.intent, tc.intent, `intent for ${tc.tiles.join(' ')}`);
    assert.equal(res.isOrderFlip, false);
  }
  assert.equal(parsePhrase(['biiru', 'to', 'yakitori', 'kudasai']).isIzakayaPair, true);
});

await test('grammar flags English word-order flips with targeted order lessons', () => {
  const flips: { tiles: WordId[]; lessonMatch: RegExp }[] = [
    { tiles: ['kudasai', 'biiru'], lessonMatch: /END/u },
    { tiles: ['gozaimasu', 'arigatou'], lessonMatch: /arigatou comes BEFORE gozaimasu/u },
    { tiles: ['oyasumi', 'gochisousama'], lessonMatch: /gochisousama BEFORE/u },
    { tiles: ['mata_ne', 'oyasumi'], lessonMatch: /oyasumi BEFORE/u },
    { tiles: ['mata_ne', 'arigatou'], lessonMatch: /thanks BEFORE/u },
    { tiles: ['umai', 'meccha'], lessonMatch: /BEFORE the taste word/u },
    { tiles: ['denna', 'bochi_bochi'], lessonMatch: /bochi bochi comes BEFORE denna/u },
    { tiles: ['o', 'biiru', 'kudasai'], lessonMatch: /RIGHT AFTER the noun/u },
    { tiles: ['biiru', 'sumimasen', 'kudasai'], lessonMatch: /START/u },
  ];
  for (const tc of flips) {
    const res = parsePhrase(tc.tiles);
    assert.equal(res.valid, false, `expected invalid for ${tc.tiles.join(' ')}`);
    assert.equal(res.isOrderFlip, true, `expected isOrderFlip for ${tc.tiles.join(' ')}`);
    assert.match(res.lesson, tc.lessonMatch);
  }
});

await test('Guard break + Setup triggers Register Whiplash multiplier >= 2x vs unprimed slang', () => {
  const rng = seeded(101);
  // Run A: primed Setup via formal order breaking Osaka guard (1 -> 0)
  const primed = createRun(1, rng);
  resolveTurn(primed, ['sumimasen', 'biiru', 'o', 'ippai', 'onegaishimasu'], rng);
  assert.equal(primed.bar.guard, 0);
  assert.equal(primed.bar.setup, 2);
  const punchA = resolveTurn(primed, ['honma', 'meccha', 'umai'], rng);

  // Run B: no Setup, guard artificially 0 so only Whiplash difference is isolated
  const unprimed = createRun(1, seeded(101));
  unprimed.bar.guard = 0;
  unprimed.bar.setup = 0;
  unprimed.buzz = primed.buzz;
  unprimed.bar.drinks = [...primed.bar.drinks];
  unprimed.bar.beat = primed.bar.beat;
  const punchB = resolveTurn(unprimed, ['honma', 'meccha', 'umai'], seeded(101));

  assert.equal(punchA.whiplashMult, 2.4);
  assert.equal(punchB.whiplashMult, 1);
  assert.ok(punchA.laughGain >= punchB.laughGain * 2);
});

await test('Buzz, Yopparai wobble at 5, Yawaragi-mizu chaser water, and combo balancing work', () => {
  const rng = seeded(202);
  const run = createRun(1, rng); // Regular
  resolveTurn(run, ['kakuteru', 'nihai', 'onegaishimasu'], rng); // +4 buzz
  assert.equal(run.buzz, 4);
  resolveTurn(run, ['biiru', 'kudasai'], rng); // +1 buzz -> 5 (Yopparai!)
  assert.equal(run.buzz, 5);
  assert.equal(run.bar.wobblyIndices.length, 2);

  // Non-water action at Buzz 5 suffers Yopparai penalty
  const drunkTurn = resolveTurn(run, ['umai'], rng);
  assert.equal(drunkTurn.yopparaiPenalty, true);

  // Ordering water cools buzz by -2 and grants Yawaragi-mizu bonus
  const waterTurn = resolveTurn(run, ['omizu', 'onegaishimasu'], rng);
  assert.equal(waterTurn.yawaragiApplied, true);
  assert.equal(run.buzz, 3);

  // Combo biiru to omizu pours +1 and cools -2 -> net -1 buzz
  const comboTurn = resolveTurn(run, ['biiru', 'to', 'omizu', 'kudasai'], rng);
  assert.equal(comboTurn.parsed.intent, 'combo_order');
  assert.equal(run.buzz, 2);
});

await test('Osaka Kenta rewards bochi bochi denna on banter beat', () => {
  const rng = seeded(303);
  const run = createRun(1, rng);
  run.bar.guard = 0;
  run.bar.beat = 'banter';
  const out = resolveTurn(run, ['bochi_bochi', 'denna'], rng);
  assert.equal(out.osakaBonanza, true);
  assert.ok(out.laughGain >= 80);
});

await test('Tokyo Mama Reiko blocks Kansai slang while guarded and rewards it after Guard = 0', () => {
  const rng = seeded(404);
  const run = advanceToBar(2, 1, rng);
  assert.equal(run.bar.spec.id, 'reiko');
  const blocked = resolveTurn(run, ['honma', 'ookini'], rng);
  assert.equal(blocked.blockedByGuard, true);
  assert.equal(blocked.laughGain, 0);

  resolveTurn(run, ['sumimasen', 'haibooru', 'o', 'ippai', 'onegaishimasu'], rng);
  assert.equal(run.bar.guard, 0);
  const hit = resolveTurn(run, ['honma', 'ookini'], rng);
  assert.equal(hit.blockedByGuard, false);
  assert.ok(hit.laughGain >= 50);
});

await test('Kyoto Kenjiro blocks casual/slang while guarded and Native-Bartender Master balance holds', () => {
  // 1. Guard block check
  const rng1 = seeded(505);
  const kyotoBlocked = advanceToBar(3, 2, rng1); // Master Kyoto
  const early = resolveTurn(kyotoBlocked, ['umai'], rng1);
  assert.equal(early.blockedByGuard, true);
  assert.equal(early.laughGain, 0);

  // 2. Pure polite textbook autopilot on MASTER breaks Guard to 0 but FAILS to clear goal
  const rng2 = seeded(606);
  const autopilot = advanceToBar(3, 2, rng2);
  const politeLines: WordId[][] = [
    ['sumimasen', 'nihonshu', 'o', 'ippai', 'onegaishimasu'],
    ['arigatou', 'gozaimasu'],
    ['biiru', 'o', 'ippai', 'onegaishimasu'],
    ['osusume', 'wa', 'desu_ka'],
    ['okaikei', 'o', 'onegaishimasu'],
  ];
  for (const line of politeLines) {
    if (autopilot.bar.turnsLeft > 0 && autopilot.bar.laugh < autopilot.bar.goal) {
      resolveTurn(autopilot, line, rng2);
    }
  }
  assert.equal(autopilot.bar.guard, 0);
  assert.ok(
    autopilot.bar.laugh < autopilot.bar.goal,
    `polite autopilot got ${String(autopilot.bar.laugh)} >= ${String(autopilot.bar.goal)}`,
  );

  // 3. Strategic Setup -> Horoyoi -> Whiplash sequence CLEARS Master Kyoto within 4 turns
  const rng3 = seeded(707);
  const strategic = advanceToBar(3, 2, rng3);
  resolveTurn(strategic, ['sumimasen', 'nihonshu', 'o', 'ippai', 'onegaishimasu'], rng3);
  resolveTurn(strategic, ['arigatou', 'gozaimasu'], rng3);
  const whiplash = resolveTurn(strategic, ['honma', 'meccha', 'umai'], rng3);
  assert.equal(whiplash.whiplashMult, 2.4);
  if (strategic.bar.laugh < strategic.bar.goal) {
    resolveTurn(strategic, ['honma', 'ookini'], rng3);
  }
  assert.ok(
    strategic.bar.laugh >= strategic.bar.goal,
    `strategic run got ${String(strategic.bar.laugh)} < ${String(strategic.bar.goal)}`,
  );
  assert.ok(strategic.bar.turnsLeft >= 1);
});

await test('Fukuoka Daiki builds Manzai streak on alternating intents and resets on repeat', () => {
  const rng = seeded(808);
  const run = advanceToBar(5, 1, rng);
  assert.equal(run.bar.spec.id, 'daiki');
  resolveTurn(run, ['biiru', 'kudasai'], rng);
  assert.equal(run.bar.intentStreak, 0);
  resolveTurn(run, ['bari', 'yoka'], rng);
  assert.equal(run.bar.intentStreak, 1);
  resolveTurn(run, ['kanpai'], rng);
  assert.equal(run.bar.intentStreak, 2);
  resolveTurn(run, ['kanpai'], rng); // repeated toast intent
  assert.equal(run.bar.intentStreak, 0);
});

await test('Sapporo Tetsu shifts live stance across turns', () => {
  const rng = seeded(909);
  const run = advanceToBar(6, 1, rng);
  assert.equal(run.bar.spec.id, 'tetsu');
  const seen = [run.bar.stance];
  for (let i = 0; i < 4; i++) {
    resolveTurn(run, ['biiru', 'o', 'ippai', 'onegaishimasu'], rng);
    seen.push(run.bar.stance);
  }
  assert.deepEqual(seen, ['stiff', 'banter', 'test', 'banter', 'last_call']);
});

await test('Stale-joke memory (netagire) slashes repeated slang on Regular and zeroes it on Master', () => {
  const rngR = seeded(111);
  const regular = createRun(1, rngR);
  regular.bar.guard = 0;
  const r1 = resolveTurn(regular, ['ookini'], rngR);
  const r2 = resolveTurn(regular, ['ookini'], rngR);
  assert.equal(r1.stale, false);
  assert.equal(r2.stale, true);
  assert.ok(r2.laughGain < r1.laughGain * 0.4);

  const rngM = seeded(111);
  const master = createRun(2, rngM);
  master.bar.guard = 0;
  resolveTurn(master, ['ookini'], rngM);
  const m2 = resolveTurn(master, ['ookini'], rngM);
  assert.equal(m2.stale, true);
  assert.equal(m2.laughGain, 0);
});

await test('500-seed dealTray stress test across stops, beats, and buzz levels', () => {
  const stopCount = BARTENDERS.length;
  assert.equal(stopCount, 7);
  const beats = ['welcome', 'served', 'banter', 'encore', 'last_call'] as const;
  const rng = seeded(12345);
  for (let seed = 0; seed < 500; seed++) {
    const spec = BARTENDERS[seed % BARTENDERS.length];
    const beat = beats[seed % beats.length];
    if (spec === undefined || beat === undefined) throw new Error('missing bartender or beat');
    const buzz = seed % 6;
    const held: WordId[] = seed % 5 === 0 ? ['biiru'] : [];
    const mockBar: Pick<BarState, 'spec' | 'beat' | 'stance' | 'guard' | 'drinks'> = {
      spec,
      beat,
      stance: spec.id === 'tetsu' && beat === 'served' ? 'test' : 'warm',
      guard: seed % (spec.startGuard + 1),
      drinks: [{ art: 'biiru', qty: 1 }],
    };

    const tray = dealTray(mockBar, buzz, held, rng);
    const pool = [...held, ...tray];
    assert.equal(pool.length, 9, 'total pool size');
    assert.equal(new Set(pool).size, 9, 'no duplicate words');

    if (buzz >= 3) {
      assert.ok(pool.includes('omizu'), `buzz=${String(buzz)} should include omizu`);
    }
    if (spec.id === 'kenta' && beat === 'banter') {
      assert.ok(pool.includes('bochi_bochi'), 'Osaka banter should include bochi_bochi');
      assert.ok(pool.includes('denna'), 'Osaka banter should include denna');
    }
    if (spec.venue === 'izakaya') {
      assert.ok(
        pool.some((id) => isFoodWord(id)),
        `${spec.id}/${beat} izakaya deal should include food`,
      );
    }
    if (spec.id === 'goro' && (beat === 'welcome' || beat === 'encore' || beat === 'banter')) {
      assert.ok(pool.includes('yakitori'), `Goro ${beat} should include yakitori`);
    }
    if (beat === 'last_call') {
      assert.ok(
        pool.some((id) => id === 'okaikei' || id === 'oaiso'),
        `${spec.id} last_call should include bill word`,
      );
      assert.ok(
        pool.some((id) => id === 'gochisousama' || id === 'oyasumi' || id === 'mata_ne'),
        `${spec.id} last_call should include farewell word`,
      );
    }

    let validPhrases = 0;
    for (let i = 0; i < pool.length && validPhrases < 2; i++) {
      const a = pool[i];
      if (a === undefined) continue;
      if (parsePhrase([a]).valid) validPhrases += 1;
      for (let j = 0; j < pool.length && validPhrases < 2; j++) {
        const b = pool[j];
        if (i !== j && b !== undefined && parsePhrase([a, b]).valid) validPhrases += 1;
      }
    }
    assert.ok(validPhrases >= 2, `at least 2 playable phrases at ${spec.id}/${beat}`);
  }
});

await test('Hold-swap preserves held strip words and consumes a swap charge', () => {
  const rng = seeded(2026);
  const run = createRun(0, rng);
  const beforeSwaps = run.bar.swapsLeft;
  const held: WordId[] = ['biiru', 'o'];
  const ok = swapTray(run, held, rng);
  assert.equal(ok, true);
  assert.equal(run.bar.swapsLeft, beforeSwaps - 1);
  assert.equal(run.bar.tray.length, 7);
  for (const h of held) {
    assert.equal(run.bar.tray.includes(h), false);
  }
});

await test('word gloss scaffolding covers new words on Tourist/Regular and fades after practice on Regular', () => {
  const rng = seeded(1337);
  const tourist = createRun(0, rng);
  assert.equal(showGlossFor(tourist, 'omizu'), true);
  assert.equal(showGlossFor(tourist, 'meccha'), true);

  const regular = createRun(1, seeded(1337));
  assert.equal(showGlossFor(regular, 'omizu'), true);
  assert.equal(showGlossFor(regular, 'hitotsu'), true);
  assert.equal(showGlossFor(regular, 'kudasai'), true);
  assert.equal(showGlossFor(regular, 'meccha'), true);

  // Invalid phrases do not clear scaffolding for unpracticed words
  const badOutcome = resolveTurn(regular, ['kudasai', 'omizu'], rng);
  assert.equal(badOutcome.parsed.valid, false);
  assert.equal(showGlossFor(regular, 'kudasai'), true);
  assert.equal(showGlossFor(regular, 'omizu'), true);

  // Valid phrases fade glosses only for the practiced words
  const goodOutcome = resolveTurn(regular, ['omizu', 'hitotsu', 'kudasai'], rng);
  assert.equal(goodOutcome.parsed.valid, true);
  assert.equal(showGlossFor(regular, 'omizu'), false);
  assert.equal(showGlossFor(regular, 'hitotsu'), false);
  assert.equal(showGlossFor(regular, 'kudasai'), false);
  assert.equal(showGlossFor(regular, 'meccha'), true);

  // Tourist keeps glosses even after practicing words
  resolveTurn(tourist, ['omizu', 'hitotsu', 'kudasai'], rng);
  assert.equal(showGlossFor(tourist, 'omizu'), true);

  // Master hides all word glosses from the start
  const master = createRun(2, seeded(1337));
  assert.equal(showGlossFor(master, 'omizu'), false);
  assert.equal(showGlossFor(master, 'meccha'), false);
});

await test('Izakaya food soaks -1 buzz (OTSUMAMI!), avoids drink counters, and breaks Yopparai', () => {
  const badCounter = parsePhrase(['yakitori', 'ippai', 'kudasai']);
  assert.equal(badCounter.valid, false);
  assert.match(badCounter.lesson, /hitotsu or futatsu/u);

  const badKanpai = parsePhrase(['yakitori', 'kanpai']);
  assert.equal(badKanpai.valid, false);
  assert.match(badKanpai.lesson, /kanpai! is for drinks/u);

  const rng = seeded(2424);
  const run = advanceToBar(1, 1, rng); // Regular Oyaji Goro
  assert.equal(run.bar.spec.id, 'goro');
  assert.equal(run.bar.spec.venue, 'izakaya');

  // Climb to buzz 4 then hit Yopparai at buzz 5
  resolveTurn(run, ['kakuteru', 'nihai', 'onegaishimasu'], rng); // +4 buzz
  resolveTurn(run, ['biiru', 'kudasai'], rng); // +1 buzz -> 5
  assert.equal(run.buzz, 5);

  // Ordering yakitori at buzz 5 avoids Yopparai penalty, triggers OTSUMAMI!, and cools -1 buzz
  const foodTurn = resolveTurn(run, ['yakitori', 'hitotsu', 'kudasai'], rng);
  assert.equal(foodTurn.yopparaiPenalty, false);
  assert.equal(foodTurn.otsumamiApplied, true);
  assert.equal(run.buzz, 4);
  assert.equal(
    run.bar.drinks.some((d) => d.art === 'yakitori'),
    true,
  );
});

await test('Shinjuku Oyaji Goro rewards drink+food to pairings and last-call closing phrases', () => {
  const rng = seeded(2525);
  const run = advanceToBar(1, 1, rng);
  assert.equal(run.bar.spec.id, 'goro');

  const pair = resolveTurn(run, ['haibooru', 'to', 'yakitori', 'kudasai'], rng);
  assert.equal(pair.parsed.isIzakayaPair, true);
  assert.equal(pair.izakayaPairApplied, true);
  assert.equal(run.buzz, 0); // +1 (haibooru) - 1 (yakitori) = 0 net buzz!

  // Force last_call beat to verify closingCallApplied + bill bonus
  run.bar.beat = 'last_call';
  const closing = resolveTurn(run, ['oaiso', 'onegaishimasu'], rng);
  assert.equal(closing.closingCallApplied, true);
  assert.equal(closing.callout, 'CHECK PLEASE!');
  assert.ok(closing.laughGain >= 40);
});

await test('Yokohama Okami Hana cracks Guard on food and honors GOCHISOUSAMA & WARM SEND-OFF!', () => {
  const rng = seeded(2626);
  const run = advanceToBar(4, 1, rng);
  assert.equal(run.bar.spec.id, 'hana');
  assert.equal(run.bar.spec.venue, 'izakaya');
  const startGuard = run.bar.guard;

  const foodOrder = resolveTurn(run, ['gyoza', 'hitotsu', 'kudasai'], rng);
  assert.ok(run.bar.guard < startGuard);
  assert.equal(foodOrder.parsed.intent, 'food_order');

  // After breaking remaining guard, gochisousama + oyasumi at last call gives WARM SEND-OFF!
  run.bar.guard = 0;
  run.bar.beat = 'last_call';
  const sendOff = resolveTurn(run, ['gochisousama', 'oyasumi'], rng);
  assert.equal(sendOff.gochisousamaApplied, true);
  assert.equal(sendOff.closingCallApplied, true);
  assert.equal(sendOff.callout, 'WARM SEND-OFF!');
  assert.ok(sendOff.laughGain >= 65);
});
