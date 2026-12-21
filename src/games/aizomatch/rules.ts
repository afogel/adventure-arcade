/**
 * Pure game rules and deterministic shibori resist simulation for Aizomatch!.
 * Zero DOM dependencies so unit tests and solvers can import it directly.
 */

export type FoldKind = 'flat' | 'pleat' | 'diagonal';
export type ToolKind = 'tube' | 'ribbon' | 'band' | 'string';
export type DipKind = 'sky' | 'indigo' | 'ombre';

export interface Recipe {
  readonly fold: FoldKind;
  readonly tools: readonly ToolKind[];
  readonly dip: DipKind;
}

export interface MatchBreakdown {
  readonly matchPct: number;
  readonly exact: boolean;
  readonly passed: boolean;
  readonly foldOk: boolean;
  readonly dipOk: boolean;
  readonly toolsOk: boolean;
  readonly missingTools: readonly ToolKind[];
  readonly extraTools: readonly ToolKind[];
  readonly resistSimilarity: number;
  readonly hintKey: string;
}

export interface OrderScoreInput {
  readonly targetToolsCount: number;
  readonly matchPct: number;
  readonly exact: boolean;
  readonly passed: boolean;
  readonly swatchesLeft: number;
  readonly elapsedSecs: number;
  readonly streak: number;
}

export interface OrderScoreBreakdown {
  readonly base: number;
  readonly perfectBonus: number;
  readonly swatchBonus: number;
  readonly speedBonus: number;
  readonly streakBonus: number;
  readonly total: number;
}

export const ALL_FOLDS: readonly FoldKind[] = ['flat', 'pleat', 'diagonal'];
export const ALL_TOOLS: readonly ToolKind[] = ['tube', 'ribbon', 'band', 'string'];
export const ALL_DIPS: readonly DipKind[] = ['sky', 'indigo', 'ombre'];

export const PASS_THRESHOLD = 70;
export const MAX_SCORE = 200_000;

/** Canonical, deduplicated copy of a tool list ordered by ALL_TOOLS. */
export function normalizeTools(tools: readonly ToolKind[]): ToolKind[] {
  const seen = new Set<ToolKind>(tools);
  return ALL_TOOLS.filter((tool) => seen.has(tool));
}

/** Toggle a single tool in the list while preserving canonical order. */
export function toggleTool(tools: readonly ToolKind[], tool: ToolKind): ToolKind[] {
  const next = new Set<ToolKind>(tools);
  if (next.has(tool)) {
    next.delete(tool);
  } else {
    next.add(tool);
  }
  return ALL_TOOLS.filter((item) => next.has(item));
}

export function sameRecipe(a: Recipe, b: Recipe): boolean {
  if (a.fold !== b.fold || a.dip !== b.dip) return false;
  const ta = normalizeTools(a.tools);
  const tb = normalizeTools(b.tools);
  if (ta.length !== tb.length) return false;
  for (let i = 0; i < ta.length; i += 1) {
    if (ta[i] !== tb[i]) return false;
  }
  return true;
}

export function recipeKey(recipe: Recipe): string {
  const tools = normalizeTools(recipe.tools).join('+');
  return `${recipe.fold}|${tools}|${recipe.dip}`;
}

/* ------------------------------------------------------------------ */
/* Deterministic value noise (zero Math.random())                      */
/* ------------------------------------------------------------------ */

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hash2(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  n = (n ^ (n >>> 16)) >>> 0;
  return n / 4294967296;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number): number {
  return (
    valueNoise(x, y) * 0.56 +
    valueNoise(x * 2.13 + 7.1, y * 2.13 + 3.7) * 0.28 +
    valueNoise(x * 4.31 + 13.4, y * 4.31 + 19.2) * 0.16
  );
}

function triangleWave(t: number): number {
  const f = t - Math.floor(t);
  return f < 0.5 ? f * 2 : (1 - f) * 2;
}

function circleResist(
  u: number,
  v: number,
  cx: number,
  cy: number,
  r: number,
  aspect: number,
  wobble: number,
): number {
  const dx = (u - cx) * aspect;
  const dy = v - cy;
  const dist = Math.hypot(dx, dy) + wobble * 0.035;
  return 1 - smoothstep(r - 0.022, r + 0.018, dist);
}

function starRingResist(
  u: number,
  v: number,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  spokes: number,
  aspect: number,
  wobble: number,
): number {
  const dx = (u - cx) * aspect;
  const dy = v - cy;
  const dist = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const spike = Math.cos(angle * spokes) * 0.028 + wobble * 0.02;
  const outerMask = 1 - smoothstep(outerR - 0.02 + spike, outerR + 0.016 + spike, dist);
  const holeMask = 1 - smoothstep(innerR - 0.02, innerR + 0.014, dist);
  // Subtle mid ring for authentic kumo spiderweb binding
  const midRing =
    (1 - smoothstep(0.014, 0.034, Math.abs(dist - (outerR * 0.62 + spike * 0.5)))) * 0.85;
  // Crisp radial pinch spokes
  const spokeLine =
    Math.pow(Math.max(0, Math.cos(angle * spokes)), 10) *
    (1 - smoothstep(outerR * 1.15, outerR * 1.32, dist)) *
    smoothstep(innerR * 0.5, innerR * 0.9, dist) *
    0.72;
  // Keep hollow center mostly indigo so bands look completely distinct from solid tube moons.
  const ring = Math.max(outerMask * (1 - holeMask * 0.92), midRing);
  return clamp01(Math.max(ring * 0.94, spokeLine));
}

function diamondEyeResist(
  x: number,
  y: number,
  halfW: number,
  halfH: number,
  wobble: number,
): number {
  const d = Math.abs(x) / halfW + Math.abs(y) / halfH + wobble * 0.09;
  const outer = 1 - smoothstep(0.84, 1.04, d);
  const innerHole = 1 - smoothstep(0.32, 0.48, d);
  const echo = (1 - smoothstep(0.08, 0.22, Math.abs(d - 0.68))) * 0.85;
  return clamp01(Math.max(outer * (1 - innerHole * 0.9), echo));
}

/**
 * Computes a deterministic resist mask in [0, 1] for a shibori recipe on a w×h tenugui cloth.
 * 0 = full indigo dye absorbed; 1 = tightly resisted crisp white cotton.
 */
export function computeResistMap(recipe: Recipe, w: number, h: number): Float32Array {
  const map = new Float32Array(w * h);
  const tools = new Set<ToolKind>(recipe.tools);
  const aspect = w / Math.max(1, h);

  const hasTube = tools.has('tube');
  const hasRibbon = tools.has('ribbon');
  const hasBand = tools.has('band');
  const hasString = tools.has('string');

  const tubeFlat: readonly (readonly [number, number, number])[] = [
    [0.18, 0.3, 0.145],
    [0.5, 0.25, 0.16],
    [0.82, 0.32, 0.145],
    [0.34, 0.72, 0.155],
    [0.68, 0.74, 0.145],
  ];
  const tubeDiag: readonly (readonly [number, number, number])[] = [
    [0.14, 0.28, 0.125],
    [0.32, 0.56, 0.13],
    [0.5, 0.8, 0.125],
    [0.52, 0.22, 0.125],
    [0.7, 0.5, 0.13],
    [0.88, 0.74, 0.125],
  ];
  const bandFlat: readonly (readonly [number, number])[] = [
    [0.2, 0.5],
    [0.5, 0.48],
    [0.8, 0.52],
  ];

  for (let py = 0; py < h; py += 1) {
    const v = (py + 0.5) / h;
    for (let px = 0; px < w; px += 1) {
      const u = (px + 0.5) / w;
      const nLow = fbm(u * 6.5 + 1.3, v * 4.2 + 2.7);
      const wobble = nLow - 0.5;
      const warp = wobble * 0.045;

      let resist = 0;

      // Subtle authentic fold crease marks when cloth is pleated or rolled.
      if (recipe.fold === 'pleat') {
        const panelPhase = triangleWave(u * 4);
        const crease = 1 - smoothstep(0.0, 0.065, Math.min(panelPhase, 1 - panelPhase));
        resist = Math.max(resist, crease * 0.16);
      } else if (recipe.fold === 'diagonal') {
        const diagPhase = triangleWave(u * 3.2 + v * 1.9);
        const crease = 1 - smoothstep(0.0, 0.07, Math.min(diagPhase, 1 - diagPhase));
        resist = Math.max(resist, crease * 0.14);
      }

      // --- Film Tubes: crisp solid circular white moons ---
      if (hasTube) {
        let tVal = 0;
        if (recipe.fold === 'flat') {
          for (const [cx, cy, r] of tubeFlat) {
            tVal = Math.max(tVal, circleResist(u, v, cx, cy, r, aspect, wobble));
          }
        } else if (recipe.fold === 'pleat') {
          // Accordion-mirrored crisp white moons like Ariel's Bando Shoten cloth.
          const uFold = triangleWave(u * 4);
          tVal = Math.max(
            circleResist(uFold, v, 0.25, 0.24, 0.155, 0.55, wobble),
            circleResist(uFold, v, 0.72, 0.68, 0.16, 0.55, wobble),
          );
        } else {
          for (const [cx, cy, r] of tubeDiag) {
            tVal = Math.max(tVal, circleResist(u, v, cx, cy, r, aspect, wobble));
          }
        }
        resist = Math.max(resist, tVal);
      }

      // --- Ribbon: bold solid wide white stripe bands ---
      if (hasRibbon) {
        let rVal: number;
        if (recipe.fold === 'flat') {
          // Two bold horizontal sashes.
          const b1 = 1 - smoothstep(0.065, 0.098, Math.abs(v - 0.3 + warp * 0.6));
          const b2 = 1 - smoothstep(0.065, 0.098, Math.abs(v - 0.72 - warp * 0.5));
          rVal = Math.max(b1, b2);
        } else if (recipe.fold === 'pleat') {
          // Crisp vertical column bars across the pleated cloth (Ariel's tenugui!).
          const barDist = Math.abs(triangleWave(u * 4) - 0.5);
          rVal = 1 - smoothstep(0.11, 0.165, barDist + warp * 0.55);
          // Slight soft edge bleed into neighboring folds
          const softBleed = (1 - smoothstep(0.16, 0.27, barDist + warp * 0.7)) * 0.38;
          rVal = Math.max(rVal, softBleed);
        } else {
          // Sweeping bold diagonal sashes across bias roll.
          const dCoord = u * 1.45 + v * 0.85 + warp * 0.9;
          const phase = ((dCoord % 0.62) + 0.62) % 0.62;
          rVal = 1 - smoothstep(0.08, 0.125, Math.abs(phase - 0.31));
        }
        resist = Math.max(resist, rVal * 0.98);
      }

      // --- Rubber Band: spiky pinched hollow starburst / diamond-eye rings ---
      if (hasBand) {
        let bVal = 0;
        if (recipe.fold === 'flat') {
          for (const [cx, cy] of bandFlat) {
            bVal = Math.max(bVal, starRingResist(u, v, cx, cy, 0.28, 0.115, 8, aspect, wobble));
          }
        } else if (recipe.fold === 'pleat') {
          // Repeating hollow diamond-ring eyes centered along accordion columns.
          const uFold = triangleWave(u * 4) - 0.5;
          const vFold = ((v * 2) % 1) - 0.5;
          bVal = diamondEyeResist(uFold, vFold, 0.42, 0.42, wobble);
        } else {
          // Interlocking diagonal diamond-eye chain.
          const d1 = (((u * 2.4 + v * 1.1) % 1) + 1) % 1;
          const d2 = (((v * 1.5 - u * 0.65) % 1) + 1) % 1;
          bVal = diamondEyeResist(d1 - 0.5, d2 - 0.5, 0.42, 0.42, wobble);
        }
        resist = Math.max(resist, bVal);
      }

      // --- String: fine dappled stippled raindrop veins (Arashi / Ori-nui) ---
      if (hasString) {
        let sVal: number;
        const micro = valueNoise(u * 44 + 5.1, v * 34 + 9.2);
        const micro2 = valueNoise(u * 24 + 17.3, v * 18 + 3.4);
        const grain = micro * 0.62 + micro2 * 0.38;
        if (recipe.fold === 'flat') {
          // Fine horizontal dappled woodgrain ripples.
          const wave = Math.sin((v * 19 + Math.sin(u * 8) * 0.38 + warp * 5) * Math.PI);
          const ridge = smoothstep(0.08, 0.72, wave);
          sVal = ridge * smoothstep(0.28, 0.72, grain) * 0.92;
        } else if (recipe.fold === 'pleat') {
          // Vertical herringbone / chevron dappled veins.
          const uFold = triangleWave(u * 4);
          const chevron = Math.sin((uFold * 8 + v * 12 + warp * 4) * Math.PI);
          const ridge = smoothstep(0.05, 0.7, chevron);
          sVal = ridge * smoothstep(0.25, 0.7, grain) * 0.94;
        } else {
          // Classic Arashi storm-rain dappled diagonal droplets (Arielle's cloth!).
          const diag = u * 18 + v * 10 + warp * 5.5;
          const perp = v * 11 - u * 4.2 + wobble * 1.8;
          const streak = smoothstep(-0.08, 0.68, Math.sin(diag * Math.PI));
          const drops = smoothstep(
            0.24,
            0.74,
            Math.sin(perp * Math.PI * 1.7) * 0.45 + grain * 0.75,
          );
          sVal = Math.max(streak * drops * 0.95, streak * 0.22 * smoothstep(0.55, 0.85, micro));
        }
        resist = Math.max(resist, clamp01(sVal));
      }

      map[py * w + px] = clamp01(resist);
    }
  }

  return map;
}

const SIM_W = 48;
const SIM_H = 24;

/** Mean absolute difference in [0, 1] between two recipes' rendered resist maps. */
export function resistDifference(a: Recipe, b: Recipe): number {
  const ma = computeResistMap(a, SIM_W, SIM_H);
  const mb = computeResistMap(b, SIM_W, SIM_H);
  let sum = 0;
  for (let i = 0; i < ma.length; i += 1) {
    sum += Math.abs((ma[i] ?? 0) - (mb[i] ?? 0));
  }
  return sum / ma.length;
}

function pickHintKey(
  foldOk: boolean,
  dipOk: boolean,
  toolsOk: boolean,
  missingCount: number,
  extraCount: number,
): string {
  if (foldOk && toolsOk && dipOk) return 'EXACT BANDO MATCH!';
  if (foldOk && toolsOk && !dipOk) return 'Pattern matches — check the indigo dip!';
  if (!foldOk && toolsOk && dipOk) return 'Bindings look great — try another fold!';
  if (foldOk && dipOk && missingCount > 0 && extraCount === 0) {
    return 'Close! Missing one or more binding tools.';
  }
  if (foldOk && dipOk && extraCount > 0 && missingCount === 0) {
    return 'Too many bindings on that cloth!';
  }
  if (foldOk && !toolsOk) return 'Fold looks right — check your tools!';
  if (!foldOk && toolsOk) return 'Right bindings — try folding differently!';
  if (dipOk && !foldOk && !toolsOk) return 'Good vat dip — test fold & tools!';
  return 'Compare the shape with a test swatch!';
}

/** Evaluates how closely the player's recipe matches the target tenugui. */
export function evaluateMatch(target: Recipe, attempt: Recipe): MatchBreakdown {
  const tTools = normalizeTools(target.tools);
  const aTools = normalizeTools(attempt.tools);
  const tSet = new Set<ToolKind>(tTools);
  const aSet = new Set<ToolKind>(aTools);

  const missingTools = tTools.filter((tool) => !aSet.has(tool));
  const extraTools = aTools.filter((tool) => !tSet.has(tool));
  const overlap = tTools.filter((tool) => aSet.has(tool)).length;

  const foldOk = target.fold === attempt.fold;
  const dipOk = target.dip === attempt.dip;
  const toolsOk = missingTools.length === 0 && extraTools.length === 0;
  const exact = foldOk && dipOk && toolsOk;

  const union = new Set<ToolKind>([...tTools, ...aTools]).size;
  const toolScore = union === 0 ? 1 : overlap / union;
  const resistSimilarity = clamp01(1 - resistDifference(target, attempt) * 1.35);

  let matchPct: number;
  if (exact) {
    matchPct = 100;
  } else {
    const raw = (foldOk ? 25 : 0) + (dipOk ? 20 : 0) + toolScore * 45 + resistSimilarity * 10;
    matchPct = Math.min(95, Math.max(0, Math.round(raw)));
  }

  return {
    matchPct,
    exact,
    passed: matchPct >= PASS_THRESHOLD,
    foldOk,
    dipOk,
    toolsOk,
    missingTools,
    extraTools,
    resistSimilarity,
    hintKey: pickHintKey(foldOk, dipOk, toolsOk, missingTools.length, extraTools.length),
  };
}

/** Computes the order score breakdown. */
export function scoreOrder(input: OrderScoreInput): OrderScoreBreakdown {
  if (!input.passed) {
    return { base: 0, perfectBonus: 0, swatchBonus: 0, speedBonus: 0, streakBonus: 0, total: 0 };
  }
  const baseFull = input.targetToolsCount >= 3 ? 2200 : input.targetToolsCount === 2 ? 1600 : 1200;
  const base = Math.round((baseFull * input.matchPct) / 100);
  const perfectBonus = input.exact ? 400 : 0;
  const swatchBonus = input.exact ? Math.max(0, input.swatchesLeft) * 150 : 0;
  const speedBonus = input.exact
    ? Math.max(0, Math.min(300, Math.round((45 - input.elapsedSecs) * 8)))
    : 0;
  const streakBonus = input.exact ? Math.max(0, input.streak - 1) * 250 : 0;
  return {
    base,
    perfectBonus,
    swatchBonus,
    speedBonus,
    streakBonus,
    total: base + perfectBonus + swatchBonus + speedBonus + streakBonus,
  };
}

export function rankForScore(score: number, cleared: number, total: number): string {
  if (cleared === total && score >= 18_000) return 'GRAND AI SHOKUNIN';
  if (cleared === total && score >= 12_000) return 'TOKUSHIMA MASTER DYER';
  if (cleared >= Math.ceil(total * 0.75)) return 'BANDO SHOTEN ARTISAN';
  if (cleared >= Math.ceil(total * 0.4)) return 'INDIGO APPRENTICE';
  return 'FRESH COTTON';
}
