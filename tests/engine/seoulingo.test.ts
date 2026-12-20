/** Seoulingo!'s art, 47-word Hangul/Batchim vocab, SOV grammar, ZPD fading, live radar, Metro route picking, and 21-beat solvability. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { artProblems } from '../../src/games/seoulingo/art';
import { parsePhrase } from '../../src/games/seoulingo/grammar';
import {
  advanceBar,
  createRun,
  currentBeat,
  flattenBank,
  HOSTS,
  masteredCount,
  peekWord,
  rankFor,
  remainingStopIndices,
  resolveTurn,
  selectNextStop,
  shouldShowLiveRadar,
  shouldShowSlots,
  tileScaffold,
} from '../../src/games/seoulingo/rules';
import {
  decodeWord,
  STARTER_WORDS,
  WORD_LIST,
  WORDS,
  type WordId,
} from '../../src/games/seoulingo/vocab';

await test('pixel art grids have valid widths and palette keys', () => {
  assert.deepEqual(artProblems(), []);
});

await test('vocabulary contains 47 curated Korean words with Sejong Jamo syllables and Batchim flags', () => {
  assert.equal(WORD_LIST.length, 47);
  assert.equal(STARTER_WORDS.length, 8);
  for (const w of WORD_LIST) {
    assert.ok(w.roman.length > 0, `${w.id} roman`);
    assert.ok(w.hangul.length > 0, `${w.id} hangul`);
    assert.ok(w.gloss.length > 0, `${w.id} gloss`);
    assert.ok(w.note.length > 0, `${w.id} note`);
    assert.ok(w.syllables.length > 0, `${w.id} syllables`);
    if (w.role === 'noun') {
      assert.equal(typeof w.batchim, 'boolean', `${w.id} must declare batchim`);
    }
    const decoded = decodeWord(w.id);
    assert.ok(decoded.includes(w.hangul), `decodeWord includes hangul for ${w.id}`);
  }
  assert.match(decodeWord('mul'), /받침/u);
  assert.match(decodeWord('mandu'), /vowel end/u);
});

await test('Batchim particle harmony accepts matched pairs and flags mismatches with targeted tips', () => {
  const matched: WordId[][] = [
    ['mul', 'eul', 'juseyo'],
    ['pajeon', 'eul', 'hana', 'juseyo'],
    ['chimaek', 'eul', 'juseyo'],
    ['gyesan', 'eul', 'butakhaeyo'],
    ['chucheon', 'eun', 'isseoyo'],
    ['chimaek', 'i_subj', 'jjonmat'],
    ['maekju', 'reul', 'juseyo'],
    ['soju', 'reul', 'han_jan', 'butakhaeyo'],
    ['mandu', 'reul', 'dul', 'juseyo'],
    ['sikhye', 'reul', 'juseyo'],
    ['soju', 'neun', 'masisseoyo'],
    ['soju', 'ga', 'masisseoyo'],
    ['mandu', 'ga', 'jjonmat'],
  ];
  for (const tiles of matched) {
    const res = parsePhrase(tiles);
    assert.equal(res.valid, true, `expected valid for ${tiles.join(' ')}`);
    assert.equal(res.batchimState, 'matched', `expected batchim matched for ${tiles.join(' ')}`);
    assert.equal(res.isBatchimSlip, false);
  }

  const mismatched: { tiles: WordId[]; tip: RegExp }[] = [
    { tiles: ['mul', 'reul', 'juseyo'], tip: /swap 를 .* for 을/u },
    { tiles: ['pajeon', 'reul', 'juseyo'], tip: /swap 를 .* for 을/u },
    { tiles: ['gyesan', 'reul', 'butakhaeyo'], tip: /swap 를 .* for 을/u },
    { tiles: ['chucheon', 'neun', 'isseoyo'], tip: /swap 는 .* for 은/u },
    { tiles: ['chimaek', 'ga', 'jjonmat'], tip: /swap 가 .* for 이/u },
    { tiles: ['mandu', 'eul', 'juseyo'], tip: /swap 을 .* for 를/u },
    { tiles: ['soju', 'eul', 'han_jan', 'butakhaeyo'], tip: /swap 을 .* for 를/u },
    { tiles: ['sikhye', 'eul', 'juseyo'], tip: /swap 을 .* for 를/u },
    { tiles: ['soju', 'eun', 'masisseoyo'], tip: /swap 은 .* for 는/u },
    { tiles: ['mandu', 'i_subj', 'jjonmat'], tip: /swap 이 .* for 가/u },
  ];
  for (const tc of mismatched) {
    const res = parsePhrase(tc.tiles);
    assert.equal(res.valid, false, `expected invalid for ${tc.tiles.join(' ')}`);
    assert.equal(res.isBatchimSlip, true, `expected isBatchimSlip for ${tc.tiles.join(' ')}`);
    assert.match(res.batchimTip, tc.tip);
  }
});

await test('grammar flags all 10 Korean SOV order-flip diagnostics', () => {
  const flips: { tiles: WordId[]; lessonMatch: RegExp }[] = [
    { tiles: ['juseyo', 'maekju'], lessonMatch: /END/u },
    { tiles: ['maekju', 'jeogiyo', 'juseyo'], lessonMatch: /START/u },
    { tiles: ['reul', 'maekju', 'juseyo'], lessonMatch: /RIGHT AFTER the noun/u },
    { tiles: ['hana', 'maekju', 'juseyo'], lessonMatch: /AFTER the item/u },
    { tiles: ['jjonmat', 'jinjja'], lessonMatch: /BEFORE the taste or slang word/u },
    { tiles: ['daebak', 'heol'], lessonMatch: /BEFORE/u },
    { tiles: ['isseoyo', 'mandu'], lessonMatch: /END/u },
    { tiles: ['annyeonghi', 'jal_meogeosseoyo'], lessonMatch: /thanks BEFORE/u },
    { tiles: ['mandu', 'han_jan', 'juseyo'], lessonMatch: /하나 or 둘/u },
    { tiles: ['mandu', 'geonbae'], lessonMatch: /drinks, not food/u },
  ];
  for (const tc of flips) {
    const res = parsePhrase(tc.tiles);
    assert.equal(res.valid, false, `expected invalid for ${tc.tiles.join(' ')}`);
    assert.equal(res.isOrderFlip, true, `expected isOrderFlip for ${tc.tiles.join(' ')}`);
    assert.match(res.lesson, tc.lessonMatch);
  }
});

await test('ZPD mastery fades romanization at 2 and gloss at 3, while 한글 Decode holds mastery without penalty', () => {
  const run = createRun(0); // GUIDED: startMastery = 0
  assert.deepEqual(tileScaffold(run, 'maekju'), {
    bigHangul: false,
    showRoman: true,
    showGloss: true,
    stars: 0,
  });

  // Use maekju (unpeeked) -> mastery 0->1
  resolveTurn(run, ['maekju', 'juseyo']);
  assert.equal(run.mastery.maekju, 1);
  assert.deepEqual(tileScaffold(run, 'maekju'), {
    bigHangul: true,
    showRoman: true,
    showGloss: true,
    stars: 1,
  });

  // Decode mul right before submitting it: zero penalty, records peekedThisTurn
  const turnsBefore = run.bar.turnsLeft;
  const decoded = peekWord(run, 'mul');
  assert.match(decoded, /ㅁ\+ㅜ\+ㄹ/u);
  assert.equal(run.bar.turnsLeft, turnsBefore);

  // Use mul (peeked this turn!) -> mastery stays 0; unpeeked juseyo rises to 2!
  resolveTurn(run, ['mul', 'eul', 'juseyo']);
  assert.equal(run.mastery.mul, 0);
  assert.equal(run.mastery.juseyo, 2);
  assert.equal(tileScaffold(run, 'juseyo').showRoman, false);
  assert.equal(tileScaffold(run, 'juseyo').showGloss, true);

  // Promote juseyo once more -> mastery 3 (pure Hangul, no gloss!)
  run.mastery.juseyo = 3;
  assert.deepEqual(tileScaffold(run, 'juseyo'), {
    bigHangul: true,
    showRoman: false,
    showGloss: false,
    stars: 3,
  });
  assert.ok(masteredCount(run) >= 1);
});

await test('ZPD Self-Repair grants free retry on Order Flip / Batchim slip without consuming beat or turn', () => {
  const run = createRun(0); // GUIDED: 1 repair per beat
  assert.equal(shouldShowSlots(run), true);
  const startBeat = run.bar.beatIndex;
  const startTurns = run.bar.turnsLeft;

  // First slip: Order Flip -> repairTriggered = true, beat & turns unchanged!
  const repair = resolveTurn(run, ['juseyo', 'maekju']);
  assert.equal(repair.repairTriggered, true);
  assert.equal(run.bar.beatIndex, startBeat);
  assert.equal(run.bar.turnsLeft, startTurns);
  assert.equal(run.repairsUsed, 1);

  // Second slip on same beat -> consumes turn normally
  const miss = resolveTurn(run, ['juseyo', 'maekju']);
  assert.equal(miss.repairTriggered, false);
  assert.equal(run.bar.turnsLeft, startTurns - 1);
});

await test('every one of the 21 handcrafted beats has 12 unique valid tiles and a clear solution', () => {
  assert.equal(HOSTS.length, 7);
  const solutions: Readonly<Record<string, readonly WordId[]>> = {
    'minho-1': ['maekju', 'reul', 'juseyo'],
    'minho-2': ['mul', 'eul', 'juseyo'],
    'minho-3': ['neomu', 'daebak'],
    'sunja-1': ['makgeolli', 'hago', 'pajeon', 'juseyo'],
    'sunja-2': ['mandu', 'reul', 'dul', 'juseyo'],
    'sunja-3': ['jal_meogeosseoyo', 'gamsahamnida'],
    'jiwon-1': ['chucheon', 'eul', 'butakhaeyo'],
    'jiwon-2': ['soju', 'reul', 'du_jan', 'butakhaeyo'],
    'jiwon-3': ['soju', 'ga', 'masisseoyo'],
    'dongwoo-1': ['maekju', 'du_jan', 'geonbae'],
    'dongwoo-2': ['heol', 'wanjeon', 'jjang'],
    'dongwoo-3': ['chimaek', 'eul', 'juseyo'],
    'bong-1': ['somaek', 'hago', 'nogari', 'juseyo'],
    'bong-2': ['geonbae', 'jjan'],
    'bong-3': ['gyesan', 'eolmayeyo'],
    'okhee-1': ['sikhye', 'reul', 'juseyo'],
    'okhee-2': ['mandu', 'reul', 'hana', 'juseyo'],
    'okhee-3': ['jal_meogeosseoyo', 'annyeonghi'],
    'yuna-1': ['soju', 'reul', 'du_jan', 'butakhaeyo'],
    'yuna-2': ['chimaek', 'i_subj', 'michin', 'jjonmat'],
    'yuna-3': ['gyesan', 'eul', 'butakhaeyo'],
  };

  for (const host of HOSTS) {
    assert.equal(host.beats.length, 3, `${host.id} beats`);
    for (const beat of host.beats) {
      const bank = flattenBank(beat);
      assert.equal(bank.length, 12, `${beat.id} bank size`);
      assert.equal(new Set(bank).size, 12, `${beat.id} unique tiles`);
      for (const id of bank) {
        assert.ok(id in WORDS, `${beat.id} valid word ${id}`);
      }
      const sol = solutions[beat.id];
      assert.ok(sol !== undefined, `missing solution for ${beat.id}`);
      for (const id of sol) {
        assert.ok(bank.includes(id), `${beat.id} bank missing solution word ${id}`);
      }
      const parsed = parsePhrase(sol);
      assert.equal(parsed.valid, true, `${beat.id} solution invalid: ${parsed.lesson}`);
      assert.notEqual(parsed.batchimState, 'mismatch', `${beat.id} solution batchim mismatch`);
    }
  }
});

await test('full 7-stop walkthrough clears every stop and awards Nunchi/Hangul rank', () => {
  const run = createRun(1); // TRAVELER
  const perStop: readonly (readonly (readonly WordId[])[])[] = [
    [
      ['maekju', 'reul', 'juseyo'],
      ['mul', 'eul', 'juseyo'],
      ['neomu', 'daebak'],
    ],
    [
      ['makgeolli', 'hago', 'pajeon', 'juseyo'],
      ['mandu', 'reul', 'dul', 'juseyo'],
      ['jal_meogeosseoyo', 'gamsahamnida'],
    ],
    [
      ['chucheon', 'eul', 'butakhaeyo'],
      ['soju', 'reul', 'du_jan', 'butakhaeyo'],
      ['soju', 'ga', 'masisseoyo'],
    ],
    [
      ['maekju', 'du_jan', 'geonbae'],
      ['heol', 'wanjeon', 'jjang'],
      ['chimaek', 'eul', 'juseyo'],
    ],
    [
      ['somaek', 'hago', 'nogari', 'juseyo'],
      ['geonbae', 'jjan'],
      ['gyesan', 'eolmayeyo'],
    ],
    [
      ['sikhye', 'reul', 'juseyo'],
      ['mandu', 'reul', 'hana', 'juseyo'],
      ['jal_meogeosseoyo', 'annyeonghi'],
    ],
    [
      ['soju', 'reul', 'du_jan', 'butakhaeyo'],
      ['chimaek', 'i_subj', 'michin', 'jjonmat'],
      ['gyesan', 'eul', 'butakhaeyo'],
    ],
  ];

  for (let s = 0; s < perStop.length; s++) {
    const lines = perStop[s];
    assert.ok(lines !== undefined);
    let cleared = false;
    for (const line of lines) {
      if (run.finished) break;
      const out = resolveTurn(run, line);
      if (out.barCleared) {
        cleared = true;
        break;
      }
    }
    assert.equal(
      cleared,
      true,
      `expected stop ${String(s + 1)} (${currentBeat(run.bar).id}) cleared`,
    );
    if (s < perStop.length - 1) {
      assert.equal(advanceBar(run), true);
    }
  }

  assert.equal(run.barsCleared, 7);
  assert.equal(run.finished, true);
  assert.ok(run.batchimHits >= 8, `batchim hits ${String(run.batchimHits)}`);
  assert.ok(run.nunchiHits >= 12, `nunchi hits ${String(run.nunchiHits)}`);
  const rank = rankFor(run.barsCleared, masteredCount(run), run.discovered.length);
  assert.ok(rank === 'SEOUL HANGUL MASTER' || rank === 'NUNCHI PRO', `got rank ${rank}`);
});

await test('non-linear Seoul Metro route picking clears all 7 stops in custom order', () => {
  const run = createRun(0); // GUIDED
  const customOrder = [0, 4, 2, 5, 1, 3, 6];
  const solutionsByStop: Readonly<Record<number, readonly (readonly WordId[])[]>> = {
    0: [
      ['maekju', 'reul', 'juseyo'],
      ['mul', 'eul', 'juseyo'],
      ['neomu', 'daebak'],
    ],
    1: [
      ['makgeolli', 'hago', 'pajeon', 'juseyo'],
      ['mandu', 'reul', 'dul', 'juseyo'],
      ['jal_meogeosseoyo', 'gamsahamnida'],
    ],
    2: [
      ['chucheon', 'eul', 'butakhaeyo'],
      ['soju', 'reul', 'du_jan', 'butakhaeyo'],
      ['soju', 'ga', 'masisseoyo'],
    ],
    3: [
      ['maekju', 'du_jan', 'geonbae'],
      ['heol', 'wanjeon', 'jjang'],
      ['chimaek', 'eul', 'juseyo'],
    ],
    4: [
      ['somaek', 'hago', 'nogari', 'juseyo'],
      ['geonbae', 'jjan'],
      ['gyesan', 'eolmayeyo'],
    ],
    5: [
      ['sikhye', 'reul', 'juseyo'],
      ['mandu', 'reul', 'hana', 'juseyo'],
      ['jal_meogeosseoyo', 'annyeonghi'],
    ],
    6: [
      ['soju', 'reul', 'du_jan', 'butakhaeyo'],
      ['chimaek', 'i_subj', 'michin', 'jjonmat'],
      ['gyesan', 'eul', 'butakhaeyo'],
    ],
  };

  for (let i = 0; i < customOrder.length; i++) {
    const stopIdx = customOrder[i];
    assert.ok(stopIdx !== undefined);
    assert.equal(run.barIndex, stopIdx);
    const lines = solutionsByStop[stopIdx];
    assert.ok(lines !== undefined);
    let cleared = false;
    for (const line of lines) {
      const out = resolveTurn(run, line);
      if (out.barCleared) {
        cleared = true;
        break;
      }
    }
    assert.equal(cleared, true, `expected stop ${String(stopIdx)} cleared`);
    assert.ok(run.clearedStops.includes(stopIdx));
    const nextIdx = customOrder[i + 1];
    if (nextIdx !== undefined) {
      assert.equal(selectNextStop(run, nextIdx), true);
    }
  }

  assert.equal(remainingStopIndices(run).length, 0);
  assert.equal(run.clearedStops.length, 7);
  assert.equal(run.finished, true);
});

await test('shouldShowLiveRadar fades across ZPD difficulty levels and visited stops', () => {
  const guided = createRun(0);
  assert.equal(shouldShowLiveRadar(guided), true);
  assert.equal(selectNextStop(guided, 4), true);
  assert.equal(selectNextStop(guided, 5), true);
  assert.equal(shouldShowLiveRadar(guided), true);

  const traveler = createRun(1);
  assert.equal(shouldShowLiveRadar(traveler), true); // stop 1
  assert.equal(selectNextStop(traveler, 2), true);
  assert.equal(shouldShowLiveRadar(traveler), true); // stop 2
  assert.equal(selectNextStop(traveler, 3), true);
  assert.equal(shouldShowLiveRadar(traveler), false); // stop 3+ fades!

  const fluent = createRun(2);
  assert.equal(shouldShowLiveRadar(fluent), false);
});
