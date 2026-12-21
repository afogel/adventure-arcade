// kanpaha: game entry point, DOM UI wiring, input handling, and animation loop.

import {
  bestScore,
  levelLabel,
  onLevelPick,
  reportPlaying,
  reportProgress,
  reportScore,
} from '../engine/arcade';
import { initAudio, muteButton, unlockAudio } from '../engine/audio';
import { buttonById, byId, canvasById, context2d } from '../engine/dom';
import { img, lerp, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { createPause } from '../engine/pause';
import {
  artProblems,
  type CoupleMood,
  drawScene,
  type KanpahaSprites,
  type Popup,
  SCALE,
  type Spark,
} from './art';
import {
  BAR_IZAKAYA_IMG,
  BAR_KYOTO_IMG,
  BAR_OSAKA_IMG,
  BAR_SPEAKEASY_IMG,
  BAR_TOKYO_IMG,
  BAR_YAKITORI_IMG,
  DRINKS_IMG,
  FACES_IMG,
} from './assets';
import { MAX_PHRASE } from './grammar';
import { t } from './i18n';
import {
  advanceBar,
  BARTENDERS,
  createRun,
  currentPrompt,
  LEVELS,
  rankFor,
  resolveTurn,
  showGlossFor,
  swapTray,
  type RunState,
  type Stance,
} from './rules';
import {
  sfxBakuwarai,
  sfxBarClear,
  sfxChuckle,
  sfxDiscover,
  sfxGameOver,
  sfxGuardCrack,
  sfxOrderFlip,
  sfxPop,
  sfxPour,
  sfxStern,
  sfxSwap,
  sfxTap,
  sfxWaterSparkle,
} from './sfx';
import { WORD_LIST, WORDS, type WordId } from './vocab';

const MAX_SCORE = 200_000;
const BEST_STORE = bestScore('kanpaha.best');

const canvas = canvasById('game');
const ctx = context2d(canvas);
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;

const stageEl = byId('stage');
const scoreEl = byId('score');
const stopEl = byId('stop');
const bookBtn = buttonById('bookbtn');
const sayEl = byId('say');
const sayWhoEl = byId('say-who');
const sayStanceEl = byId('say-stance');
const sayJpEl = byId('say-jp');
const sayRomajiEl = byId('say-romaji');
const sayEnEl = byId('say-en');
const boardEl = byId('board');
const hintBarEl = byId('hintbar');
const stripEl = byId('strip');
const feedbackEl = byId('feedback');
const trayEl = byId('tray');
const clearBtn = buttonById('clear');
const swapBtn = buttonById('swap');
const speakBtn = buttonById('speak');

const titleOverlay = byId('title');
const bookOverlay = byId('book');
const bookSubEl = byId('book-sub');
const bookListEl = byId('book-list');
const bookBackBtn = buttonById('bookback');
const betweenOverlay = byId('between');
const betweenHeadEl = byId('between-head');
const betweenPlaceEl = byId('between-place');
const betweenRowsEl = byId('between-rows');
const nextBarBtn = buttonById('nextbar');
const overOverlay = byId('over');
const verdictEl = byId('verdict');
const finalEl = byId('final');
const rankEl = byId('rank');
const statsEl = byId('stats');
const modeEl = byId('mode');
const againBtn = buttonById('again');
const levelsBtn = buttonById('levels');
const srLogEl = byId('sr-log');

const reduceMotion = prefersReducedMotion();
muteButton(buttonById('mute'));
const barOsaka = img(BAR_OSAKA_IMG);
const barYakitori = img(BAR_YAKITORI_IMG);
const barTokyo = img(BAR_TOKYO_IMG);
const barKyoto = img(BAR_KYOTO_IMG);
const barIzakaya = img(BAR_IZAKAYA_IMG);
const barSpeakeasy = img(BAR_SPEAKEASY_IMG);
const sprites: KanpahaSprites = {
  faces: img(FACES_IMG),
  drinks: img(DRINKS_IMG),
  bars: {
    kenta: barOsaka,
    goro: barYakitori,
    reiko: barTokyo,
    kenjiro: barKyoto,
    hana: barIzakaya,
    daiki: barOsaka,
    tetsu: barSpeakeasy,
  },
};

const problems = artProblems();
if (problems.length > 0) {
  throw new Error(`kanpaha art error: ${problems.join(', ')}`);
}

interface PlacedTile {
  id: WordId;
  trayIndex: number;
}

type ScreenPhase = 'title' | 'play' | 'between' | 'over';

let phase: ScreenPhase = 'title';
let levelIndex = 0;
let run: RunState = createRun(0, Math.random);
let strip: PlacedTile[] = [];
let bookOpen = false;
const pause = createPause({
  button: buttonById('pause'),
  overlay: byId('paused'),
  resume: buttonById('resume'),
  leave: buttonById('leave'),
  canPause: () => phase === 'play' && !bookOpen,
});
let bestSoFar = BEST_STORE.read();

let animTime = 0;
let displayLaugh = 0;
let guardFlash = 0;
let shake = 0;
let drinkSlide = 0;
let popups: Popup[] = [];
let sparks: Spark[] = [];
let coupleReaction: { mood: CoupleMood; timer: number } | null = null;

function stanceLabel(stance: Stance): string {
  switch (stance) {
    case 'warm':
      return t('STANCE: WARM');
    case 'grill':
      return t('STANCE: GRILL');
    case 'dry':
      return t('STANCE: DRY');
    case 'strict':
      return t('STANCE: STRICT');
    case 'host':
      return t('STANCE: HOST');
    case 'riff':
      return t('STANCE: MANZAI');
    case 'stiff':
      return t('STANCE: STIFF');
    case 'banter':
      return t('STANCE: BANTER');
    case 'test':
      return t('STANCE: TEST');
    case 'last_call':
      return t('STANCE: LAST CALL');
  }
}

function syntaxHintFor(): string {
  const bar = run.bar;
  if (!run.level.showSyntaxHint) {
    return `${t(bar.spec.quirkTitle)}: ${t(bar.spec.quirkTip)}`;
  }
  if (bar.spec.id === 'tetsu' && bar.stance === 'test') {
    return t('ORDER: [DRINK] -> [O] -> [COUNT] -> [PLEASE]');
  }
  switch (bar.beat) {
    case 'welcome':
    case 'encore':
      return bar.spec.venue === 'izakaya'
        ? t('ORDER: [DRINK/FOOD] -> [O] -> [COUNT] -> [PLEASE]')
        : t('ORDER: [DRINK] -> [O] -> [COUNT] -> [PLEASE]');
    case 'served':
      return t('TASTE: [DRINK] -> [WA/GA] -> [BOOSTER] -> [UMAI!]');
    case 'banter':
      return bar.spec.id === 'kenta'
        ? t('BANTER: [HONMA] -> [BOCHI BOCHI] -> [DENNA!]')
        : t('TASTE: [DRINK] -> [WA/GA] -> [BOOSTER] -> [UMAI!]');
    case 'last_call':
      return t('CLOSE: [OKAIKEI/OAISO] + [PLEASE] or [GOCHISOUSAMA] + [OYASUMI]');
  }
}

function setFeedback(text: string, tone: 'neutral' | 'tip' | 'good' | 'warn' | 'bad'): void {
  feedbackEl.textContent = text;
  feedbackEl.className = tone === 'neutral' ? '' : tone;
}

function addPopup(text: string, x: number, y: number, color: string): void {
  popups.push({ text, x, y, vy: -14, life: 1.4, maxLife: 1.4, color });
}

function burstLaughSparks(): void {
  const colors = ['#ffd257', '#ff7a6a', '#8fd14f', '#9fd8ff', '#fff4df'];
  for (let i = 0; i < 18; i++) {
    const angle = (Math.PI * 2 * i) / 18 + Math.random() * 0.25;
    const speed = 26 + Math.random() * 44;
    sparks.push({
      x: 80,
      y: 48,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 18,
      life: 0.75 + Math.random() * 0.5,
      color: colors[i % colors.length] ?? '#ffd257',
      size: i % 3 === 0 ? 2 : 1,
    });
  }
}

function renderHud(): void {
  scoreEl.textContent = String(run.score).padStart(6, '0');
  stopEl.textContent = t('BAR {n}/{of}', {
    n: run.barIndex + 1,
    of: BARTENDERS.length,
  });
  bookBtn.textContent = t('WORDS {n}/{of}', {
    n: run.discovered.length,
    of: WORD_LIST.length,
  });
}

function renderSpeech(): void {
  const bar = run.bar;
  const prompt = currentPrompt(bar);
  sayWhoEl.textContent = `${t(bar.spec.city)} · ${t(bar.spec.name)}`;
  sayStanceEl.textContent = stanceLabel(bar.stance);
  sayJpEl.textContent = prompt.jp;
  sayRomajiEl.textContent = prompt.romaji;
  sayEnEl.textContent = t(prompt.en);
  sayEnEl.hidden = run.level.strictGrammar && bar.turnCount > 0;
}

function renderStrip(): void {
  stripEl.replaceChildren();
  if (strip.length === 0) {
    const ph = document.createElement('span');
    ph.className = 'placeholder';
    ph.textContent = t('TAP WORDS IN JAPANESE ORDER...');
    stripEl.appendChild(ph);
  } else {
    strip.forEach((placed, idx) => {
      const def = WORDS[placed.id];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `chip role-${def.role}`;
      const r = document.createElement('span');
      r.className = 'r';
      r.textContent = def.romaji;
      const k = document.createElement('span');
      k.className = 'k';
      k.textContent = def.kana;
      chip.appendChild(r);
      chip.appendChild(k);
      chip.addEventListener('click', () => {
        if (phase !== 'play' || bookOpen) return;
        unlockAudio();
        sfxPop();
        strip.splice(idx, 1);
        renderBoard();
      });
      stripEl.appendChild(chip);
    });
  }
  speakBtn.disabled = strip.length === 0;
}

function renderTray(): void {
  trayEl.replaceChildren();
  const bar = run.bar;
  const usedIndices = new Set(strip.map((p) => p.trayIndex));

  bar.tray.forEach((wordId, idx) => {
    const def = WORDS[wordId];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tile role-${def.role}`;
    if (bar.wobblyIndices.includes(idx)) btn.classList.add('wobble');
    btn.disabled = usedIndices.has(idx) || strip.length >= MAX_PHRASE;

    if (!run.discovered.includes(wordId)) {
      const dot = document.createElement('span');
      dot.className = 'newdot';
      dot.textContent = '新';
      btn.appendChild(dot);
    }

    const rm = document.createElement('span');
    rm.className = 'rm';
    rm.textContent = def.romaji;

    const kn = document.createElement('span');
    kn.className = 'kn';
    kn.textContent = def.kana;

    btn.appendChild(rm);
    btn.appendChild(kn);

    if (showGlossFor(run, wordId)) {
      const gl = document.createElement('span');
      gl.className = run.practiced.includes(wordId) ? 'gl' : 'gl learn';
      gl.textContent = t(def.gloss);
      btn.appendChild(gl);
    }

    btn.addEventListener('click', () => {
      pickTrayTile(idx);
    });

    trayEl.appendChild(btn);
  });

  swapBtn.textContent = t('SWAP ({n})', { n: bar.swapsLeft });
  swapBtn.disabled = bar.swapsLeft <= 0;
}

function renderBoard(): void {
  stageEl.dataset.primed = run.bar.setup > 0 && run.bar.guard === 0 ? '1' : '0';
  hintBarEl.textContent = syntaxHintFor();
  renderStrip();
  renderTray();
  renderHud();
  renderSpeech();
}

function pickTrayTile(idx: number): void {
  if (phase !== 'play' || bookOpen) return;
  if (strip.length >= MAX_PHRASE) return;
  if (strip.some((p) => p.trayIndex === idx)) return;
  const id = run.bar.tray[idx];
  if (id === undefined) return;
  unlockAudio();
  sfxTap();
  strip.push({ id, trayIndex: idx });
  if (showGlossFor(run, id)) {
    const def = WORDS[id];
    setFeedback(`${def.romaji}: ${t(def.note)}`, 'tip');
  }
  renderStrip();
  renderTray();
}

function clearStrip(): void {
  if (phase !== 'play' || bookOpen || strip.length === 0) return;
  unlockAudio();
  sfxPop();
  strip = [];
  renderStrip();
  renderTray();
}

function handleSwap(): void {
  if (phase !== 'play' || bookOpen) return;
  if (run.bar.swapsLeft <= 0) return;
  unlockAudio();
  const held = strip.map((p) => p.id);
  const ok = swapTray(run, held, Math.random);
  if (!ok) return;
  sfxSwap();
  // Re-map held strip items cleanly: remove held words from tray? No: dealTray dealt 9 - held.length!
  // Put held words back into unused prefix OR simply rebuild tray slots cleanly:
  // Actually wait: tray has `9 - held.length` items, so if strip keeps `held` indices out of range,
  // we should put `[...held, ...newTray]` in `run.bar.tray` so `strip[i].trayIndex === i` stays valid 0..8!
  const freshTray = [...run.bar.tray];
  run.bar.tray = [...held, ...freshTray];
  strip = held.map((id, idx) => ({ id, trayIndex: idx }));
  setFeedback(t('SWAP ({n})', { n: run.bar.swapsLeft }), 'neutral');
  renderBoard();
}

function handleSpeak(): void {
  if (phase !== 'play' || bookOpen || strip.length === 0) return;
  unlockAudio();
  const phraseIds = strip.map((p) => p.id);
  const prevBuzz = run.buzz;
  const outcome = resolveTurn(run, phraseIds, Math.random);
  strip = [];

  if (
    outcome.parsed.drinks.length > 0 ||
    outcome.parsed.foods.length > 0 ||
    outcome.parsed.intent === 'encore'
  ) {
    drinkSlide = 1;
    sfxPour();
  }
  if (outcome.yawaragiApplied) {
    sfxWaterSparkle();
  }
  if (outcome.guardBroken > 0) {
    guardFlash = 0.5;
    sfxGuardCrack();
  }
  if (outcome.newlyDiscovered.length > 0) {
    sfxDiscover();
  }

  if (!outcome.parsed.valid) {
    if (outcome.foreignerPassUsed) {
      sfxChuckle();
    } else {
      sfxOrderFlip();
      shake = 0.45;
    }
  } else if (outcome.blockedByGuard || outcome.stale || outcome.yopparaiPenalty) {
    sfxStern();
    shake = 0.35;
  } else if (
    outcome.whiplashMult > 1 ||
    outcome.osakaBonanza ||
    outcome.izakayaPairApplied ||
    outcome.gochisousamaApplied ||
    outcome.laughGain >= 40
  ) {
    sfxBakuwarai();
    burstLaughSparks();
  } else if (outcome.laughGain > 0) {
    sfxChuckle();
  }

  if (!outcome.parsed.valid || outcome.blockedByGuard || outcome.stale || outcome.yopparaiPenalty) {
    coupleReaction = { mood: 'flustered', timer: 1.4 };
  } else if (
    outcome.whiplashMult > 1 ||
    outcome.osakaBonanza ||
    outcome.izakayaPairApplied ||
    outcome.gochisousamaApplied ||
    outcome.barCleared ||
    outcome.laughGain >= 30
  ) {
    coupleReaction = { mood: 'cheer', timer: 1.6 };
  }

  if (outcome.callout !== '') {
    const col =
      outcome.whiplashMult > 1 ||
      outcome.osakaBonanza ||
      outcome.izakayaPairApplied ||
      outcome.gochisousamaApplied
        ? '#ffd257'
        : outcome.blockedByGuard ||
            outcome.stale ||
            outcome.yopparaiPenalty ||
            !outcome.parsed.valid
          ? '#ff7a6a'
          : '#8fd14f';
    addPopup(t(outcome.callout), 80, 31, col);
  }
  if (outcome.newlyDiscovered.length > 0) {
    const msg =
      outcome.newlyDiscovered.length === 1
        ? t('NEW WORD!')
        : t('+{n} NEW WORDS!', { n: outcome.newlyDiscovered.length });
    addPopup(msg, 120, 38, '#9fd8ff');
  }
  if (run.buzz >= 5 && prevBuzz < 5) {
    addPopup(t('TOO DRUNK!'), 42, 92, '#ff7a6a');
  }

  const tone: 'neutral' | 'good' | 'warn' | 'bad' = !outcome.parsed.valid
    ? outcome.foreignerPassUsed
      ? 'warn'
      : 'bad'
    : outcome.blockedByGuard || outcome.stale || outcome.yopparaiPenalty
      ? 'bad'
      : outcome.laughGain >= 24 ||
          outcome.guardBroken > 0 ||
          outcome.yawaragiApplied ||
          outcome.izakayaPairApplied ||
          outcome.gochisousamaApplied ||
          outcome.closingCallApplied
        ? 'good'
        : 'neutral';

  setFeedback(t(outcome.feedback), tone);
  srLogEl.textContent = `${outcome.parsed.romaji}: ${t(outcome.feedback)}`;
  renderHud();

  if (outcome.barCleared) {
    reportProgress(run.barIndex + 1, BARTENDERS.length);
  }

  if (outcome.runOver) {
    finishRun();
    return;
  }

  if (outcome.barCleared || outcome.barFailed) {
    showBetween(outcome.barCleared, outcome.clearBonus);
    return;
  }

  renderBoard();
}

function showBetween(cleared: boolean, clearBonus: number): void {
  phase = 'between';
  pause.setAvailable(false);
  reportPlaying(false);
  if (cleared) sfxBarClear();
  else sfxGameOver();
  const bar = run.bar;
  betweenHeadEl.textContent = cleared ? t('BAKUWARAI!!') : t('LAST CALL MISSED!');
  betweenHeadEl.style.color = cleared ? 'var(--yellow)' : '#ff7a6a';
  betweenPlaceEl.textContent = `${t(bar.spec.city)} · ${t(bar.spec.barName)} (${t(bar.spec.name)})`;
  const lines = [
    t('LAUGH {laugh}/{goal}', { laugh: Math.round(bar.laugh), goal: bar.goal }),
    t('WORDS KNOWN {n}/{of}', { n: run.discovered.length, of: WORD_LIST.length }),
  ];
  if (cleared) {
    lines.push(t('CLEAR BONUS +{n}', { n: clearBonus }));
    lines.push(t('STREAK x{n}', { n: run.streak }));
  }
  betweenRowsEl.innerHTML = lines.map((l) => `<div>${l}</div>`).join('');
  betweenOverlay.hidden = false;
  renderHud();
}

function continueNextBar(): void {
  if (phase !== 'between') return;
  unlockAudio();
  sfxTap();
  betweenOverlay.hidden = true;
  const moved = advanceBar(run, Math.random);
  if (!moved) {
    finishRun();
    return;
  }
  phase = 'play';
  pause.setAvailable(true);
  reportPlaying(true);
  displayLaugh = 0;
  coupleReaction = null;
  popups = [];
  sparks = [];
  strip = [];
  setFeedback(t(run.bar.spec.quirkTip), 'neutral');
  renderBoard();
}

function finishRun(): void {
  phase = 'over';
  pause.setAvailable(false);
  betweenOverlay.hidden = true;
  boardEl.hidden = true;
  sayEl.hidden = true;
  bookBtn.hidden = true;
  reportPlaying(false);

  const finalScore = Math.min(MAX_SCORE, Math.round(run.score * run.level.m));
  if (finalScore > bestSoFar) {
    bestSoFar = finalScore;
    BEST_STORE.save(bestSoFar);
  }
  reportScore(finalScore);

  const won = run.barsCleared === BARTENDERS.length;
  if (won) sfxBarClear();
  else sfxGameOver();

  verdictEl.textContent = won ? t('TOUR COMPLETE!') : t('CUT OFF!');
  verdictEl.style.color = won ? 'var(--yellow)' : '#ff7a6a';
  finalEl.textContent = String(finalScore);
  rankEl.textContent = t(rankFor(finalScore, run.barsCleared, run.discovered.length));
  statsEl.textContent = t('STOPS CRACKED {n}/7  WORDS {w}/44', {
    n: run.barsCleared,
    w: run.discovered.length,
  });
  modeEl.textContent = `${levelLabel({ n: t(run.level.n), m: run.level.m }, run.score)} · ${t('BEST')} ${String(bestSoFar)}`;
  overOverlay.hidden = false;
}

function renderBook(): void {
  bookSubEl.textContent = t(
    'Discovered {n} of {of} bar words. Tap words into phrases to unlock more!',
    {
      n: run.discovered.length,
      of: WORD_LIST.length,
    },
  );
  bookListEl.replaceChildren();

  const sections: { title: string; filter: (w: (typeof WORD_LIST)[number]) => boolean }[] = [
    { title: t('DRINKS & BAR'), filter: (w) => w.role === 'noun' && w.food === undefined },
    { title: t('IZAKAYA FOOD'), filter: (w) => w.food !== undefined },
    { title: t('COUNTERS'), filter: (w) => w.role === 'count' },
    { title: t('PARTICLES & BOOSTERS'), filter: (w) => w.role === 'glue' },
    { title: t('POLITE PHRASES'), filter: (w) => w.role === 'polite' },
    { title: t('SLANG & REACTIONS'), filter: (w) => w.role === 'slang' },
  ];

  for (const sec of sections) {
    const box = document.createElement('div');
    box.className = 'book-sec';
    const h3 = document.createElement('h3');
    h3.textContent = sec.title;
    box.appendChild(h3);

    for (const def of WORD_LIST.filter(sec.filter)) {
      const known = run.discovered.includes(def.id);
      const row = document.createElement('div');
      row.className = known ? 'book-row' : 'book-row locked';
      const top = document.createElement('div');
      top.className = 'book-top';
      const left = document.createElement('span');
      left.textContent = known ? `${def.romaji} · ${def.kana}` : `??? · ${def.kana}`;
      const right = document.createElement('span');
      right.textContent = known ? t(def.gloss) : t(def.role.toUpperCase());
      top.appendChild(left);
      top.appendChild(right);
      row.appendChild(top);
      if (known) {
        const note = document.createElement('div');
        note.className = 'book-note';
        note.textContent = t(def.note);
        row.appendChild(note);
      }
      box.appendChild(row);
    }

    bookListEl.appendChild(box);
  }
}

function toggleBook(open?: boolean): void {
  if (phase !== 'play') return;
  unlockAudio();
  sfxTap();
  bookOpen = open ?? !bookOpen;
  if (bookOpen) renderBook();
  bookOverlay.hidden = !bookOpen;
}

function startRun(pickedIndex: number): void {
  initAudio();
  unlockAudio();
  sfxTap();
  levelIndex = pickedIndex;
  run = createRun(levelIndex, Math.random);
  strip = [];
  bookOpen = false;
  displayLaugh = 0;
  guardFlash = 0;
  shake = 0;
  drinkSlide = 0;
  coupleReaction = null;
  popups = [];
  sparks = [];
  phase = 'play';

  titleOverlay.hidden = true;
  overOverlay.hidden = true;
  betweenOverlay.hidden = true;
  bookOverlay.hidden = true;
  sayEl.hidden = false;
  boardEl.hidden = false;
  bookBtn.hidden = false;
  pause.setAvailable(true);

  reportPlaying(true);
  reportProgress(0, BARTENDERS.length);
  setFeedback(t(run.bar.spec.quirkTip), 'neutral');
  renderBoard();
}

onLevelPick(LEVELS, (lvl) => {
  startRun(lvl.id);
});

clearBtn.addEventListener('click', clearStrip);
swapBtn.addEventListener('click', handleSwap);
speakBtn.addEventListener('click', handleSpeak);
bookBtn.addEventListener('click', () => {
  toggleBook();
});
bookBackBtn.addEventListener('click', () => {
  toggleBook(false);
});
nextBarBtn.addEventListener('click', continueNextBar);

againBtn.addEventListener('click', () => {
  startRun(levelIndex);
});
levelsBtn.addEventListener('click', () => {
  unlockAudio();
  sfxTap();
  phase = 'title';
  pause.setAvailable(false);
  reportPlaying(false);
  overOverlay.hidden = true;
  betweenOverlay.hidden = true;
  boardEl.hidden = true;
  sayEl.hidden = true;
  bookBtn.hidden = true;
  titleOverlay.hidden = false;
});

document.addEventListener('keydown', (e) => {
  if (pause.paused) {
    if (e.key === 'Escape') {
      e.preventDefault();
      pause.setPaused(false);
    }
    return;
  }
  if (e.key === 'Escape' && bookOpen) {
    e.preventDefault();
    toggleBook(false);
    return;
  }
  if (phase === 'between' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    continueNextBar();
    return;
  }
  if (phase !== 'play') return;
  if (e.key === 'Escape' && !bookOpen) {
    e.preventDefault();
    pause.setPaused(true);
    return;
  }
  if (e.key === 'p' || e.key === 'P') {
    e.preventDefault();
    toggleBook();
    return;
  }
  if (bookOpen) return;
  if (e.key >= '1' && e.key <= '9') {
    e.preventDefault();
    pickTrayTile(Number(e.key) - 1);
    return;
  }
  if (e.key === 'Backspace') {
    if (strip.length > 0) {
      e.preventDefault();
      unlockAudio();
      sfxPop();
      strip.pop();
      renderStrip();
      renderTray();
    }
    return;
  }
  if (e.key === 'c' || e.key === 'C') {
    e.preventDefault();
    clearStrip();
    return;
  }
  if (e.key === 's' || e.key === 'S') {
    e.preventDefault();
    handleSwap();
    return;
  }
  if (e.key === 'Enter' || e.key === ' ') {
    if (strip.length > 0) {
      e.preventDefault();
      handleSpeak();
    }
  }
});

function currentCoupleMood(): CoupleMood {
  if (phase === 'between' && run.bar.laugh >= run.bar.goal) return 'cheer';
  if (coupleReaction !== null) return coupleReaction.mood;
  if (run.buzz >= 5) return 'flustered';
  if (strip.length > 0) return 'speak';
  if (run.buzz >= 2) return 'tipsy';
  return 'calm';
}

function update(dt: number): void {
  if (pause.paused) return;
  animTime += dt;
  const smoothRate = reduceMotion ? 1 : Math.min(1, dt * 10);
  displayLaugh = lerp(displayLaugh, run.bar.laugh, smoothRate);
  guardFlash = Math.max(0, guardFlash - dt);
  shake = Math.max(0, shake - dt * 1.8);
  drinkSlide = Math.max(0, drinkSlide - dt * 4);
  if (coupleReaction !== null) {
    coupleReaction.timer -= dt;
    if (coupleReaction.timer <= 0) {
      coupleReaction = null;
    }
  }

  popups = popups.filter((p) => {
    const nextLife = p.life - dt;
    if (nextLife <= 0) return false;
    p.y += p.vy * dt;
    p.life = nextLife;
    return true;
  });

  sparks = sparks.filter((s) => {
    const nextLife = s.life - dt;
    if (nextLife <= 0) return false;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 46 * dt;
    s.life = nextLife;
    return true;
  });
}

function draw(): void {
  drawScene(
    ctx,
    {
      bar: run.bar,
      buzz: run.buzz,
      hearts: run.hearts,
      coupleMood: currentCoupleMood(),
      sprites,
      displayLaugh,
      guardFlash,
      shake,
      drinkSlide,
      popups,
      sparks,
    },
    reduceMotion ? 0 : animTime,
  );
}

renderHud();
startLoop(update, draw, { pauseWhenHidden: true });
