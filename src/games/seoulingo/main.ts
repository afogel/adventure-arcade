// seoulingo: Jim Gee / ZPD Seoul Korean language-learning adventure entry point.
// Structured 3x4 Clause Bank, ZPD clause slots, Batchim harmony, Nunchi register, live grammar
// radar, per-word Hangul fading (0->1->2->3 ★), Sejong Jamo Decoder, self-repair, and non-linear
// Seoul Metro itinerary route picking.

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
  type Popup,
  SCALE,
  type SeoulingoSprites,
  type Spark,
} from './art';
import {
  BAR_EULJIRO_IMG,
  BAR_GANGNAM_IMG,
  BAR_HONGDAE_IMG,
  BAR_IKSEON_IMG,
  BAR_JJIMJILBANG_IMG,
  BAR_SEOCHON_IMG,
  BAR_SEONGSU_IMG,
  DRINKS_IMG,
  FACES_IMG,
} from './assets';
import { MAX_PHRASE, parsePhrase } from './grammar';
import { t } from './i18n';
import {
  createRun,
  currentBeat,
  HOSTS,
  LEVELS,
  masteredCount,
  type Nunchi,
  peekWord,
  rankFor,
  recommendedNextStop,
  resolveTurn,
  type RunState,
  selectNextStop,
  shouldShowLiveRadar,
  shouldShowSlots,
  tileScaffold,
} from './rules';
import {
  sfxBarClear,
  sfxBatchim,
  sfxChuckle,
  sfxDaebak,
  sfxDecode,
  sfxDiscover,
  sfxGameOver,
  sfxOrderFlip,
  sfxPop,
  sfxPour,
  sfxStern,
  sfxTap,
} from './sfx';
import { WORD_LIST, WORDS, type WordId } from './vocab';

const MAX_SCORE = 200_000;
const BEST_STORE = bestScore('seoulingo.best');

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
const radarEl = byId('radar');
const sayNunchiEl = byId('say-nunchi');
const sayKoEl = byId('say-ko');
const sayRomanEl = byId('say-roman');
const sayMissionEl = byId('say-mission');
const boardEl = byId('board');
const stripEl = byId('strip');
const feedbackEl = byId('feedback');
const bankEl = byId('bank');
const clearBtn = buttonById('clear');
const decodeBtn = buttonById('decode');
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
const routeLabelEl = byId('route-label');
const routeGridEl = byId('route-grid');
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
const sprites: SeoulingoSprites = {
  faces: img(FACES_IMG),
  drinks: img(DRINKS_IMG),
  bars: {
    minho: img(BAR_GANGNAM_IMG),
    sunja: img(BAR_IKSEON_IMG),
    jiwon: img(BAR_SEOCHON_IMG),
    dongwoo: img(BAR_HONGDAE_IMG),
    bong: img(BAR_EULJIRO_IMG),
    okhee: img(BAR_JJIMJILBANG_IMG),
    yuna: img(BAR_SEONGSU_IMG),
  },
};

const problems = artProblems();
if (problems.length > 0) {
  throw new Error(`seoulingo art error: ${problems.join(', ')}`);
}

interface PlacedTile {
  id: WordId;
  trayIndex: number;
}

type ScreenPhase = 'title' | 'play' | 'between' | 'over';

let phase: ScreenPhase = 'title';
let levelIndex = 0;
let run: RunState = createRun(0);
let strip: PlacedTile[] = [];
let bookOpen = false;
const pause = createPause({
  button: buttonById('pause'),
  overlay: byId('paused'),
  resume: buttonById('resume'),
  leave: buttonById('leave'),
  canPause: () => phase === 'play' && !bookOpen,
});
let decodeArmed = false;
let repairActive = false;
let bestSoFar = BEST_STORE.read();

let animTime = 0;
let displayJeong = 0;
let nunchiFlash = 0;
let shake = 0;
let drinkSlide = 0;
let popups: Popup[] = [];
let sparks: Spark[] = [];
let coupleReaction: { mood: CoupleMood; timer: number } | null = null;

function nunchiBadgeText(nunchi: Nunchi): string {
  switch (nunchi) {
    case 'formal':
      return t('NUNCHI: FORMAL');
    case 'polite':
      return t('NUNCHI: POLITE');
    case 'vibe':
      return t('NUNCHI: VIBE');
  }
}

function setFeedback(text: string, tone: 'neutral' | 'decode' | 'good' | 'warn' | 'bad'): void {
  feedbackEl.textContent = text;
  feedbackEl.className = tone === 'neutral' ? '' : tone;
}

function addPopup(text: string, x: number, y: number, color: string): void {
  popups.push({ text, x, y, vy: -14, life: 1.4, maxLife: 1.4, color });
}

function burstSparks(): void {
  const colors = ['#ffd257', '#4aa3ff', '#8fd14f', '#ff99a4', '#fff4df'];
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
  stopEl.textContent = t('STOP {n}/{of}', {
    n: run.visitedStops.length,
    of: HOSTS.length,
  });
  bookBtn.textContent = t('★ {n}/{of}', {
    n: masteredCount(run),
    of: WORD_LIST.length,
  });
}

function appendHighlightedKorean(
  target: HTMLElement,
  text: string,
  keywords: readonly string[],
): void {
  target.replaceChildren();
  const unique = [...new Set(keywords.filter((k) => k.length >= 2))].sort(
    (a, b) => b.length - a.length,
  );
  if (unique.length === 0) {
    target.textContent = text;
    return;
  }
  let pos = 0;
  while (pos < text.length) {
    let bestIdx = -1;
    let bestKw = '';
    for (const kw of unique) {
      const idx = text.indexOf(kw, pos);
      if (
        idx !== -1 &&
        (bestIdx === -1 || idx < bestIdx || (idx === bestIdx && kw.length > bestKw.length))
      ) {
        bestIdx = idx;
        bestKw = kw;
      }
    }
    if (bestIdx === -1) {
      target.appendChild(document.createTextNode(text.slice(pos)));
      break;
    }
    if (bestIdx > pos) {
      target.appendChild(document.createTextNode(text.slice(pos, bestIdx)));
    }
    const span = document.createElement('span');
    span.className = 'kw';
    span.textContent = bestKw;
    target.appendChild(span);
    pos = bestIdx + bestKw.length;
  }
}

function renderRadar(): void {
  if (!shouldShowLiveRadar(run) || strip.length === 0) {
    radarEl.hidden = true;
    radarEl.textContent = '';
    radarEl.removeAttribute('data-tone');
    return;
  }
  const parsed = parsePhrase(strip.map((p) => p.id));
  radarEl.hidden = false;
  if (parsed.isBatchimSlip) {
    radarEl.textContent = t('받침 !');
    radarEl.dataset.tone = 'warn';
  } else if (parsed.isOrderFlip) {
    radarEl.textContent = t('ORDER !');
    radarEl.dataset.tone = 'warn';
  } else if (parsed.batchimState === 'matched') {
    radarEl.textContent = t('받침 ✓');
    radarEl.dataset.tone = 'good';
  } else if (parsed.valid) {
    radarEl.textContent = parsed.speechLevel.toUpperCase();
    radarEl.dataset.tone = 'good';
  } else {
    radarEl.textContent = '…';
    radarEl.removeAttribute('data-tone');
  }
}

function renderSpeech(): void {
  const bar = run.bar;
  const beat = currentBeat(bar);
  sayWhoEl.textContent = `${bar.spec.metroLine.code} · ${t(bar.spec.city)} · ${t(bar.spec.name)} (${String(bar.beatIndex + 1)}/3)`;
  sayNunchiEl.textContent = nunchiBadgeText(beat.nunchi);
  sayNunchiEl.dataset.nunchi = beat.nunchi;
  const trayHangul = bar.tray.map((id) => WORDS[id].hangul.replace(/!/gu, ''));
  appendHighlightedKorean(sayKoEl, beat.hostPrompt.ko, trayHangul);
  sayRomanEl.textContent = beat.hostPrompt.roman;
  sayRomanEl.hidden = run.level.hideEnAfterFirst && bar.beatIndex > 0;
  sayMissionEl.textContent = `${beat.crew.emoji} ${t(beat.crew.who)}: ${t(beat.crew.wish)}`;
  renderRadar();
}

function renderStrip(): void {
  stripEl.replaceChildren();
  const beat = currentBeat(run.bar);
  const showSlots = shouldShowSlots(run);

  if (strip.length === 0) {
    if (showSlots) {
      for (const hint of beat.slotHints) {
        const slot = document.createElement('span');
        slot.className = 'slot';
        slot.textContent = t(hint);
        stripEl.appendChild(slot);
      }
    } else {
      const ph = document.createElement('span');
      ph.className = 'placeholder';
      ph.textContent = t('TAP TILES IN KOREAN ORDER...');
      stripEl.appendChild(ph);
    }
  } else {
    strip.forEach((placed, idx) => {
      const def = WORDS[placed.id];
      const sc = tileScaffold(run, placed.id);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `chip role-${def.role}`;
      const k = document.createElement('span');
      k.className = 'k';
      k.textContent = def.hangul;
      chip.appendChild(k);
      if (sc.showRoman) {
        const r = document.createElement('span');
        r.className = 'r';
        r.textContent = def.roman;
        chip.appendChild(r);
      }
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
  renderRadar();
}

function renderBank(): void {
  bankEl.replaceChildren();
  const bar = run.bar;
  const usedIndices = new Set(strip.map((p) => p.trayIndex));

  bar.tray.forEach((wordId, idx) => {
    const def = WORDS[wordId];
    const sc = tileScaffold(run, wordId);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tile role-${def.role}`;
    if (sc.bigHangul) btn.classList.add('big-ko');
    if (def.hangul.length >= 5) btn.classList.add('long-ko');
    btn.disabled = !decodeArmed && (usedIndices.has(idx) || strip.length >= MAX_PHRASE);

    // Subtle Batchim cue on GUIDED level only (fades away on TRAVELER/FLUENT)
    if (run.level.id === 0 && def.batchim !== undefined) {
      const b = document.createElement('span');
      b.className = def.batchim ? 'batchim-dot' : 'batchim-dot vowel';
      b.textContent = def.batchim ? '받' : '모';
      btn.appendChild(b);
    }

    if (sc.stars > 0) {
      const st = document.createElement('span');
      st.className = 'stars';
      st.textContent = '★'.repeat(sc.stars);
      btn.appendChild(st);
    }

    const kn = document.createElement('span');
    kn.className = 'kn';
    kn.textContent = def.hangul;
    btn.appendChild(kn);

    if (sc.showRoman) {
      const rm = document.createElement('span');
      rm.className = 'rm';
      rm.textContent = def.roman;
      btn.appendChild(rm);
    }

    if (sc.showGloss) {
      const gl = document.createElement('span');
      gl.className = 'gl';
      gl.textContent = t(def.gloss);
      btn.appendChild(gl);
    }

    btn.addEventListener('click', () => {
      pickBankTile(idx);
    });

    bankEl.appendChild(btn);
  });

  decodeBtn.setAttribute('aria-pressed', decodeArmed ? 'true' : 'false');
}

function renderBoard(): void {
  stageEl.dataset.decode = decodeArmed ? '1' : '0';
  stageEl.dataset.repair = repairActive ? '1' : '0';
  renderStrip();
  renderBank();
  renderHud();
  renderSpeech();
}

function toggleDecode(): void {
  if (phase !== 'play' || bookOpen) return;
  unlockAudio();
  sfxTap();
  decodeArmed = !decodeArmed;
  if (decodeArmed) {
    setFeedback(
      t('DECODE MODE: Tap any tile for Sejong Jamo syllables & Batchim rule (no penalty!).'),
      'decode',
    );
  } else {
    setFeedback(t(run.bar.spec.lessonTip), 'neutral');
  }
  renderBoard();
}

function pickBankTile(idx: number): void {
  if (phase !== 'play' || bookOpen) return;
  const id = run.bar.tray[idx];
  if (id === undefined) return;
  unlockAudio();

  // Single-shot Sejong Hangul Decoder: inspect syllables free, then disarm!
  if (decodeArmed) {
    sfxDecode();
    const breakdown = peekWord(run, id);
    decodeArmed = false;
    setFeedback(breakdown, 'decode');
    renderBoard();
    return;
  }

  if (strip.length >= MAX_PHRASE) return;
  if (strip.some((p) => p.trayIndex === idx)) return;
  sfxTap();
  strip.push({ id, trayIndex: idx });
  renderStrip();
  renderBank();
}

function clearStrip(): void {
  if (phase !== 'play' || bookOpen || strip.length === 0) return;
  unlockAudio();
  sfxPop();
  strip = [];
  repairActive = false;
  renderBoard();
}

function handleSpeak(): void {
  if (phase !== 'play' || bookOpen || strip.length === 0) return;
  unlockAudio();
  decodeArmed = false;
  const phraseIds = strip.map((p) => p.id);
  const outcome = resolveTurn(run, phraseIds);

  // ZPD Self-Repair keeps the player's strip intact so they can swap just the slip!
  if (outcome.repairTriggered) {
    repairActive = true;
    sfxOrderFlip();
    shake = 0.25;
    coupleReaction = { mood: 'flustered', timer: 1.4 };
    addPopup(t(outcome.callout), 80, 31, '#ffd257');
    setFeedback(t(outcome.feedback), 'warn');
    srLogEl.textContent = `${outcome.parsed.roman}: ${t(outcome.feedback)}`;
    renderBoard();
    return;
  }

  repairActive = false;
  strip = [];

  if (
    outcome.parsed.drinks.length > 0 ||
    outcome.parsed.foods.length > 0 ||
    outcome.parsed.intent === 'encore'
  ) {
    drinkSlide = 1;
    sfxPour();
  }
  if (outcome.batchimMatched) {
    sfxBatchim();
  }
  if (outcome.nunchiMatched) {
    nunchiFlash = 0.5;
  }
  if (outcome.newlyDiscovered.length > 0 || outcome.leveledUp.length > 0) {
    sfxDiscover();
  }

  if (!outcome.parsed.valid) {
    sfxStern();
    shake = 0.35;
    coupleReaction = { mood: 'flustered', timer: 1.4 };
  } else if (outcome.goalMatched && (outcome.batchimMatched || outcome.nunchiMatched)) {
    sfxDaebak();
    burstSparks();
    coupleReaction = { mood: 'cheer', timer: 1.6 };
  } else {
    sfxChuckle();
  }

  if (outcome.callout !== '') {
    const col = !outcome.parsed.valid
      ? '#ff7a6a'
      : outcome.batchimMatched || outcome.nunchiMatched
        ? '#ffd257'
        : '#8fd14f';
    addPopup(t(outcome.callout), 80, 31, col);
  }
  if (outcome.leveledUp.length > 0) {
    addPopup(t('★ +{n} HANGUL!', { n: outcome.leveledUp.length }), 120, 38, '#9fd8ff');
  }

  const tone: 'neutral' | 'good' | 'warn' | 'bad' = !outcome.parsed.valid
    ? 'bad'
    : outcome.goalMatched
      ? 'good'
      : 'warn';

  setFeedback(t(outcome.feedback), tone);
  srLogEl.textContent = `${outcome.parsed.roman}: ${t(outcome.feedback)}`;
  renderHud();

  if (outcome.barCleared) {
    reportProgress(run.clearedStops.length, HOSTS.length);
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
  if (cleared) sfxBarClear();
  else sfxGameOver();
  const bar = run.bar;
  betweenHeadEl.textContent = cleared ? t('STAMPED!') : t('STOP MISSED!');
  betweenHeadEl.style.color = cleared ? 'var(--yellow)' : '#ff7a6a';
  betweenPlaceEl.textContent = `${bar.spec.metroLine.code} · ${t(bar.spec.city)} · ${t(bar.spec.barName)} (${t(bar.spec.name)})`;
  const lines = [
    t('JEONG {jeong}/{goal}', { jeong: Math.round(bar.jeong), goal: bar.goal }),
    t('HANGUL MASTERED {n}/{of}', { n: masteredCount(run), of: WORD_LIST.length }),
    t('BATCHIM {b} · NUNCHI {n}', { b: run.batchimHits, n: run.nunchiHits }),
  ];
  if (cleared) {
    lines.push(t('CLEAR BONUS +{n}', { n: clearBonus }));
    lines.push(t('STREAK x{n}', { n: run.streak }));
  }
  betweenRowsEl.innerHTML = lines.map((l) => `<div>${l}</div>`).join('');

  const rec = recommendedNextStop(run);
  routeGridEl.replaceChildren();
  routeLabelEl.hidden = rec === null;
  HOSTS.forEach((host, idx) => {
    const isCleared = run.clearedStops.includes(idx);
    const isMissed = run.missedStops.includes(idx);
    const isVisited = run.visitedStops.includes(idx);
    const isRec = idx === rec;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stop-card';
    if (isCleared) btn.classList.add('cleared');
    else if (isMissed) btn.classList.add('missed');
    else if (isVisited) btn.classList.add('current');
    else if (isRec) btn.classList.add('rec');
    btn.disabled = isVisited;

    const left = document.createElement('span');
    left.className = 'stop-left';
    const dot = document.createElement('span');
    dot.className = 'stop-dot';
    dot.style.background = host.metroLine.color;
    dot.textContent = host.metroLine.code;
    const name = document.createElement('span');
    name.className = 'stop-name';
    name.textContent = t(host.city);
    left.appendChild(dot);
    left.appendChild(name);

    const tag = document.createElement('span');
    tag.className = 'stop-tag';
    tag.textContent = isCleared
      ? '✓'
      : isMissed
        ? '✗'
        : isRec
          ? `→ ${host.metroLine.tag}`
          : host.metroLine.tag;

    btn.appendChild(left);
    btn.appendChild(tag);
    if (!isVisited) {
      btn.addEventListener('click', () => {
        continueNextBar(idx);
      });
    }
    routeGridEl.appendChild(btn);
  });

  if (rec !== null) {
    const nextHost = HOSTS[rec];
    nextBarBtn.textContent =
      nextHost !== undefined ? t('NEXT: {city}', { city: t(nextHost.city) }) : t('NEXT STOP');
  } else {
    nextBarBtn.textContent = t('FINISH TOUR');
  }

  pause.setAvailable(false);
  reportPlaying(false);
  betweenOverlay.hidden = false;
  renderHud();
}

function continueNextBar(stopIndex?: number): void {
  if (phase !== 'between') return;
  unlockAudio();
  sfxTap();
  betweenOverlay.hidden = true;
  const moved = selectNextStop(run, stopIndex);
  if (!moved) {
    finishRun();
    return;
  }
  phase = 'play';
  pause.setAvailable(true);
  reportPlaying(true);
  displayJeong = 0;
  coupleReaction = null;
  popups = [];
  sparks = [];
  strip = [];
  decodeArmed = false;
  repairActive = false;
  setFeedback(`${t(run.bar.spec.lessonTitle)}: ${t(run.bar.spec.lessonTip)}`, 'neutral');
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

  const won = run.barsCleared === HOSTS.length;
  if (won) sfxBarClear();
  else sfxGameOver();

  const mastered = masteredCount(run);
  verdictEl.textContent = won ? t('SEOUL TOUR COMPLETE!') : t('LAST CALL!');
  verdictEl.style.color = won ? 'var(--yellow)' : '#ff7a6a';
  finalEl.textContent = String(finalScore);
  rankEl.textContent = t(rankFor(run.barsCleared, mastered, run.discovered.length));
  statsEl.textContent = t('STOPS {n}/7  ★{m}  받침 {b}  눈치 {u}', {
    n: run.barsCleared,
    m: mastered,
    b: run.batchimHits,
    u: run.nunchiHits,
  });
  modeEl.textContent = `${levelLabel({ n: t(run.level.n), m: run.level.m }, run.score)} · ${t('BEST')} ${String(bestSoFar)}`;
  overOverlay.hidden = false;
}

function renderBook(): void {
  bookSubEl.textContent = t(
    'Discovered {n}/{of} words · Mastered (★★+) {m}. Decode tiles free anytime!',
    {
      n: run.discovered.length,
      of: WORD_LIST.length,
      m: masteredCount(run),
    },
  );
  bookListEl.replaceChildren();

  const sections: { title: string; filter: (w: (typeof WORD_LIST)[number]) => boolean }[] = [
    { title: t('DRINKS & BAR'), filter: (w) => w.role === 'noun' && w.food === undefined },
    { title: t('ANJU & FOOD'), filter: (w) => w.food !== undefined },
    { title: t('COUNTERS'), filter: (w) => w.role === 'count' },
    { title: t('BATCHIM & BOOSTERS'), filter: (w) => w.role === 'glue' },
    { title: t('POLITE & FORMAL'), filter: (w) => w.role === 'polite' },
    { title: t('VIBE & REACTIONS'), filter: (w) => w.role === 'slang' },
  ];

  for (const sec of sections) {
    const box = document.createElement('div');
    box.className = 'book-sec';
    const h3 = document.createElement('h3');
    h3.textContent = sec.title;
    box.appendChild(h3);

    for (const def of WORD_LIST.filter(sec.filter)) {
      const known = run.discovered.includes(def.id);
      const stars = run.mastery[def.id];
      const row = document.createElement('div');
      row.className = known ? 'book-row' : 'book-row locked';
      const top = document.createElement('div');
      top.className = 'book-top';
      const left = document.createElement('span');
      const starTxt = stars > 0 ? ` ${'★'.repeat(stars)}` : '';
      left.textContent = known ? `${def.hangul} · ${def.roman}${starTxt}` : `${def.hangul} · ???`;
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
  run = createRun(levelIndex);
  strip = [];
  bookOpen = false;
  decodeArmed = false;
  repairActive = false;
  displayJeong = 0;
  nunchiFlash = 0;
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
  reportProgress(0, HOSTS.length);
  setFeedback(`${t(run.bar.spec.lessonTitle)}: ${t(run.bar.spec.lessonTip)}`, 'neutral');
  renderBoard();
}

onLevelPick(LEVELS, (lvl) => {
  startRun(lvl.id);
});

clearBtn.addEventListener('click', clearStrip);
decodeBtn.addEventListener('click', toggleDecode);
speakBtn.addEventListener('click', handleSpeak);
bookBtn.addEventListener('click', () => {
  toggleBook();
});
bookBackBtn.addEventListener('click', () => {
  toggleBook(false);
});
nextBarBtn.addEventListener('click', () => {
  continueNextBar();
});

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

const KEY_TO_TILE: Readonly<Record<string, number>> = {
  '1': 0,
  '2': 1,
  '3': 2,
  '4': 3,
  '5': 4,
  '6': 5,
  '7': 6,
  '8': 7,
  '9': 8,
  '0': 9,
  '-': 10,
  '=': 11,
};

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
  const tileIdx = KEY_TO_TILE[e.key];
  if (tileIdx !== undefined) {
    e.preventDefault();
    pickBankTile(tileIdx);
    return;
  }
  if (e.key === 'Backspace') {
    if (strip.length > 0) {
      e.preventDefault();
      unlockAudio();
      sfxPop();
      strip.pop();
      renderBoard();
    }
    return;
  }
  if (e.key === 'c' || e.key === 'C') {
    e.preventDefault();
    clearStrip();
    return;
  }
  if (e.key === 'd' || e.key === 'D') {
    e.preventDefault();
    toggleDecode();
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
  if (phase === 'between' && run.bar.jeong >= run.bar.goal) return 'cheer';
  if (coupleReaction !== null) return coupleReaction.mood;
  if (strip.length > 0) return 'speak';
  if (run.bar.jeong >= run.bar.goal * 0.5) return 'tipsy';
  return 'calm';
}

function update(dt: number): void {
  if (pause.paused) return;
  animTime += dt;
  const smoothRate = reduceMotion ? 1 : Math.min(1, dt * 10);
  displayJeong = lerp(displayJeong, run.bar.jeong, smoothRate);
  nunchiFlash = Math.max(0, nunchiFlash - dt);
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
      mastered: masteredCount(run),
      hearts: run.hearts,
      coupleMood: currentCoupleMood(),
      sprites,
      displayJeong,
      nunchiFlash,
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
