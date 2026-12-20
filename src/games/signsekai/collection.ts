// signsekai: persistent Osaka Sign & Dish Collection shelf across runs.
import { stored } from '../engine/arcade';
import { FOOD_IDS, FOODS, SIGN_IDS, SIGNS, type FoodId, type SignId } from './catalog';
import { t } from './i18n';

const STRIP_KEY = 'signsekai-strip';
const SIGN_CELL = 128;
const FOOD_CELL = 48;

interface StripData {
  signs: Record<SignId, 0 | 1 | 2 | 3>;
  foods: Record<FoodId, boolean>;
  bestCombo: number;
  runsWon: number;
}

const stripStore = stored(STRIP_KEY);

function emptyData(): StripData {
  return {
    signs: {
      lanterns: 0,
      tako_king: 0,
      kanji_board: 0,
      billiken: 0,
      octopus: 0,
      nebuta: 0,
    },
    foods: {
      fresh_tako: false,
      kushikatsu: false,
      griddle_pro: false,
      okonomiyaki: false,
      flame_wings: false,
      master_sauce: false,
    },
    bestCombo: 0,
    runsWon: 0,
  };
}

function readData(): StripData {
  const raw = stripStore.read();
  const base = emptyData();
  if (raw === null || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const rawSigns = obj['signs'];
  if (rawSigns !== null && typeof rawSigns === 'object') {
    const sMap = rawSigns as Record<string, unknown>;
    for (const id of SIGN_IDS) {
      const val = sMap[id];
      if (val === 1 || val === 2 || val === 3) base.signs[id] = val;
    }
  }
  const rawFoods = obj['foods'];
  if (rawFoods !== null && typeof rawFoods === 'object') {
    const fMap = rawFoods as Record<string, unknown>;
    for (const id of FOOD_IDS) {
      if (fMap[id] === true) base.foods[id] = true;
    }
  }
  const bc = obj['bestCombo'];
  if (typeof bc === 'number' && Number.isFinite(bc) && bc > 0) {
    base.bestCombo = Math.floor(bc);
  }
  const rw = obj['runsWon'];
  if (typeof rw === 'number' && Number.isFinite(rw) && rw > 0) {
    base.runsWon = Math.floor(rw);
  }
  return base;
}

const data = readData();
const newThisRun = new Set<string>();

function saveData(): void {
  stripStore.save(data);
}

export function startCollectionRun(): void {
  newThisRun.clear();
}

export function recordSignUnlock(id: SignId, lv: 1 | 2 | 3): void {
  if (lv <= data.signs[id]) return;
  data.signs[id] = lv;
  newThisRun.add(`sign:${id}`);
  saveData();
}

export function recordFoodUnlock(id: FoodId): void {
  if (data.foods[id]) return;
  data.foods[id] = true;
  newThisRun.add(`food:${id}`);
  saveData();
}

export function recordRunResult(bestCombo: number, won: boolean): void {
  let changed = false;
  if (bestCombo > data.bestCombo) {
    data.bestCombo = Math.floor(bestCombo);
    changed = true;
  }
  if (won) {
    data.runsWon += 1;
    changed = true;
  }
  if (changed) saveData();
}

export function collectionStarted(): boolean {
  for (const id of SIGN_IDS) {
    if (data.signs[id] > 0) return true;
  }
  for (const id of FOOD_IDS) {
    if (data.foods[id]) return true;
  }
  return data.bestCombo > 0 || data.runsWon > 0;
}

export function collectionStats(): {
  signs: number;
  foods: number;
  total: number;
  bestCombo: number;
  runsWon: number;
  summaryLine: string;
} {
  let signs = 0;
  for (const id of SIGN_IDS) {
    if (data.signs[id] > 0) signs += 1;
  }
  let foods = 0;
  for (const id of FOOD_IDS) {
    if (data.foods[id]) foods += 1;
  }
  const total = signs + foods;
  return {
    signs,
    foods,
    total,
    bestCombo: data.bestCombo,
    runsWon: data.runsWon,
    summaryLine: t('SHELF {n}/{all} · BEST COMBO x{c}', {
      n: total,
      all: SIGN_IDS.length + FOOD_IDS.length,
      c: Math.max(1, data.bestCombo),
    }),
  };
}

export function drawCollectionStrip(
  target: HTMLCanvasElement,
  sprites: { signs: HTMLImageElement; food: HTMLImageElement } | undefined,
): void {
  const g = target.getContext('2d');
  if (g === null) return;
  const slotW = 32;
  const slotH = 34;

  g.imageSmoothingEnabled = false;
  g.fillStyle = '#180f22';
  g.fillRect(0, 0, target.width, target.height);

  // Dark Shinsekai wooden shelf rail at the bottom
  g.fillStyle = '#4c2f24';
  g.fillRect(0, slotH, target.width, target.height - slotH);
  g.fillStyle = '#85533e';
  g.fillRect(0, slotH, target.width, 2);

  SIGN_IDS.forEach((id, idx) => {
    const x = idx * slotW;
    const lv = data.signs[id];
    const isNew = newThisRun.has(`sign:${id}`);
    g.fillStyle = lv > 0 ? '#2a1a38' : '#20132a';
    g.fillRect(x + 2, 3, slotW - 4, slotH - 5);

    if (
      lv > 0 &&
      sprites !== undefined &&
      sprites.signs.complete &&
      sprites.signs.naturalWidth > 0
    ) {
      g.drawImage(
        sprites.signs,
        SIGNS[id].spriteCol * SIGN_CELL,
        0,
        SIGN_CELL,
        SIGN_CELL,
        x + 4,
        5,
        24,
        24,
      );
      if (lv === 3) {
        g.fillStyle = '#58e3ff';
        g.fillRect(x + 21, 5, 6, 4);
        g.fillStyle = '#ffd257';
        g.fillRect(x + 22, 6, 4, 2);
      } else if (lv === 2) {
        g.fillStyle = '#ffd257';
        g.fillRect(x + 23, 5, 4, 4);
      }
    } else {
      g.fillStyle = '#6c5680';
      g.font = 'bold 12px monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('?', x + slotW / 2, 18);
    }

    if (isNew) {
      g.strokeStyle = '#ffd257';
      g.lineWidth = 2;
      g.strokeRect(x + 2, 3, slotW - 4, slotH - 5);
    }
  });

  FOOD_IDS.forEach((id, idx) => {
    const x = (SIGN_IDS.length + idx) * slotW;
    const owned = data.foods[id];
    const isNew = newThisRun.has(`food:${id}`);
    g.fillStyle = owned ? '#2a1a38' : '#20132a';
    g.fillRect(x + 2, 3, slotW - 4, slotH - 5);

    if (owned && sprites !== undefined && sprites.food.complete && sprites.food.naturalWidth > 0) {
      g.drawImage(
        sprites.food,
        FOODS[id].spriteCol * FOOD_CELL,
        0,
        FOOD_CELL,
        FOOD_CELL,
        x + 5,
        6,
        22,
        22,
      );
    } else {
      g.fillStyle = '#6c5680';
      g.font = 'bold 12px monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('?', x + slotW / 2, 18);
    }

    if (isNew) {
      g.strokeStyle = '#ffd257';
      g.lineWidth = 2;
      g.strokeRect(x + 2, 3, slotW - 4, slotH - 5);
    }
  });
}
