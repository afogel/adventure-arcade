// hanoitori: pure simulation engine for the Omoide Yokocho live binchotan yakitori grill.
//
// No falling tiles, no match-3 grid: you orchestrate real yakitori cuts with distinct cook times
// across three thermal grill zones (Medium 1.0x, White-Hot 1.75x, Warm Rest Rail 0.20x no-burn),
// flip skewers halfway, optionally dunk golden skewers in Tare for a risky 2x caramelize re-sear,
// and serve Ariel & Arielle right as their ceramic plates clear for Cadence Rhythm streaks.
import {
  CUT_MAP,
  CUTS,
  FAN_COOK_BOOST,
  FAN_FULL,
  FAN_SURGE_DURATION,
  LEVELS,
  MAX_SCORE,
  POINTS,
  SHIFT_SECONDS,
  SLOTS,
  WAVES,
  ZONES,
  type CutId,
  type GrillStyle,
  type HeatZone,
  type Level,
} from './config';

export type Rng = () => number;
export type GuestId = 'ariel' | 'arielle';

export type SkewerState = 'cooking' | 'golden' | 'glazing' | 'glazed_golden' | 'charred';

export interface Skewer {
  id: number;
  cut: CutId;
  slot: number;
  /** 0..1 primary cook progress toward Golden Sear. */
  cook: number;
  /** True once flipped during side 1 -> side 2 transition (widens golden window + full speed). */
  flipped: boolean;
  /** True once dipped in Tare glaze pot. */
  glazed: boolean;
  /** 0..1 caramelization progress after Tare dip. */
  glazeCook: number;
  /** Seconds spent over hot coals past Golden/Double-Glazed. */
  burn: number;
  /** Seconds before charring in current golden/glazed_golden state (at 1.0x heat). */
  burnLimit: number;
  state: SkewerState;
  /** Visual animation timers in seconds. */
  flipAnim: number;
  splashAnim: number;
  born: number;
}

export interface Order {
  cut: CutId;
  style: GrillStyle;
  /** Seconds this craving has been waiting. */
  wait: number;
  /** Max patience seconds before guest sighs and switches craving. */
  maxWait: number;
}

export interface Guest {
  id: GuestId;
  name: string;
  order: Order;
  /** > 0 while chewing the skewer just served; counts down to 0. */
  eating: number;
  eatTotal: number;
  /** Cut currently on the guest's ceramic plate while eating (or null). */
  eatingCut: CutId | null;
  eatingGlazed: boolean;
  /** > 0 right after finishing a skewer: landing the next skewer here awards PERFECT RHYTHM! */
  cadenceWindow: number;
  cadenceMax: number;
  /** Reaction mood for portrait & speech bubble. */
  mood: 'neutral' | 'happy' | 'excited' | 'waiting' | 'sad';
  moodTimer: number;
  bubble: string;
  bubbleTimer: number;
  servedCount: number;
}

export type GrillEvent =
  | { type: 'fired'; slot: number; cut: CutId }
  | { type: 'moved'; from: number; to: number; swapped: boolean }
  | { type: 'flipped'; slot: number; cut: CutId; points: number; perfect: boolean }
  | { type: 'golden'; slot: number; cut: CutId; glazed: boolean }
  | { type: 'dipped'; slot: number; cut: CutId }
  | { type: 'charred'; slot: number; cut: CutId }
  | { type: 'tossed'; slot: number; cut: CutId }
  | {
      type: 'served';
      slot: number;
      guest: GuestId;
      cut: CutId;
      points: number;
      glazed: boolean;
      tareMatch: boolean;
      perfectRhythm: boolean;
      streak: number;
    }
  | { type: 'stick_added'; guest: GuestId; total: number }
  | { type: 'marudori'; birdNumber: number; bonus: number }
  | { type: 'fan_ready' }
  | { type: 'fan_surge'; boosted: number }
  | { type: 'wave'; wave: 1 | 2 | 3; name: string }
  | { type: 'goal_met'; bonus: number }
  | { type: 'order_expired'; guest: GuestId }
  | { type: 'shift_end'; won: boolean };

export interface ActionResult {
  ok: boolean;
  reason?: string;
  events: GrillEvent[];
}

export const BIRD_STOCK_PER_CUT = 2;

export class YakitoriGrill {
  readonly slots: (Skewer | null)[] = Array.from({ length: SLOTS.length }, () => null);
  readonly guests: Record<GuestId, Guest>;
  /** Remaining pieces of each cut on the current whole bird (Marudori cutting board). */
  readonly birdStock: Record<CutId, number> = {
    shishito: BIRD_STOCK_PER_CUT,
    hatsu: BIRD_STOCK_PER_CUT,
    momo: BIRD_STOCK_PER_CUT,
    tsukune: BIRD_STOCK_PER_CUT,
    tebasaki: BIRD_STOCK_PER_CUT,
    kawa: BIRD_STOCK_PER_CUT,
  };

  level: Level = LEVELS[0];
  elapsed = 0;
  timeLeft = SHIFT_SECONDS;
  wave: 1 | 2 | 3 = 1;
  finished = false;

  score = 0;
  sticksServed = 0;
  goalMet = false;
  birdNumber = 1;
  marudoriClears = 0;

  streak = 0;
  bestStreak = 0;
  perfectFlips = 0;
  perfectRhythms = 0;
  tareFinishes = 0;
  charredCount = 0;

  fanCharge = 0;
  fanSurge = 0;

  private nextId = 1;
  private readonly rng: Rng;

  constructor(rng: Rng = Math.random) {
    this.rng = rng;
    this.guests = {
      ariel: this.makeGuest('ariel', 'ARIEL', 'shishito', 'shio'),
      arielle: this.makeGuest('arielle', 'ARIELLE', 'momo', 'shio'),
    };
  }

  private makeGuest(id: GuestId, name: string, cut: CutId, style: GrillStyle): Guest {
    return {
      id,
      name,
      order: { cut, style, wait: 0, maxWait: 34 },
      eating: 0,
      eatTotal: 0,
      eatingCut: null,
      eatingGlazed: false,
      cadenceWindow: 8,
      cadenceMax: 8,
      mood: 'neutral',
      moodTimer: 0,
      bubble: '',
      bubbleTimer: 0,
      servedCount: 0,
    };
  }

  /** Starts a fresh Omoide Yokocho evening shift on the picked difficulty heat. */
  reset(level: Level): void {
    this.level = level;
    this.elapsed = 0;
    this.timeLeft = SHIFT_SECONDS;
    this.wave = 1;
    this.finished = false;

    this.score = 0;
    this.sticksServed = 0;
    this.goalMet = false;
    this.birdNumber = 1;
    this.marudoriClears = 0;

    this.streak = 0;
    this.bestStreak = 0;
    this.perfectFlips = 0;
    this.perfectRhythms = 0;
    this.tareFinishes = 0;
    this.charredCount = 0;

    this.fanCharge = 0;
    this.fanSurge = 0;

    for (let i = 0; i < this.slots.length; i++) this.slots[i] = null;
    this.restockBird();

    // Opening pair: fast Shishito (3.8s) for Ariel + medium Momo (6.8s) for Arielle!
    // Teaches distinct cook times on Turn 1 without a word of prose.
    const openingWait = Math.round(36 * level.patienceScale);
    this.guests.ariel = this.makeGuest('ariel', 'ARIEL', 'shishito', 'shio');
    this.guests.ariel.order.maxWait = openingWait;
    this.guests.ariel.cadenceWindow = 10;
    this.guests.ariel.cadenceMax = 10;

    this.guests.arielle = this.makeGuest('arielle', 'ARIELLE', 'momo', 'shio');
    this.guests.arielle.order.maxWait = openingWait + 4;
    this.guests.arielle.cadenceWindow = 10;
    this.guests.arielle.cadenceMax = 10;
  }

  private restockBird(): void {
    for (const c of CUTS) this.birdStock[c.id] = BIRD_STOCK_PER_CUT;
  }

  /** Total cuts remaining on the current bird on the cutting board. */
  birdRemaining(): number {
    let n = 0;
    for (const c of CUTS) n += this.birdStock[c.id];
    return n;
  }

  /** Returns the heat zone of grill slot `slot`. */
  zoneOf(slot: number): HeatZone {
    return SLOTS[slot]?.zone ?? 'medium';
  }

  /** Current streak multiplier (1.0x up to 3.0x at Fever x5+). */
  streakMultiplier(): number {
    return 1 + Math.min(4, this.streak) * 0.5;
  }

  private addScore(pts: number): number {
    const added = Math.round(pts);
    this.score = Math.min(MAX_SCORE, this.score + added);
    return added;
  }

  private addFanCharge(amount: number, events: GrillEvent[]): void {
    if (this.fanSurge > 0) return;
    const was = this.fanCharge;
    this.fanCharge = Math.min(FAN_FULL, this.fanCharge + amount);
    if (was < FAN_FULL && this.fanCharge >= FAN_FULL) {
      events.push({ type: 'fan_ready' });
    }
  }

  /** True when skewer is inside its optimal halfway flip window. */
  canFlip(skewer: Skewer): boolean {
    return (
      skewer.state === 'cooking' && !skewer.flipped && skewer.cook >= 0.4 && skewer.cook <= 0.85
    );
  }

  /** True when skewer is ready to serve (either Golden Shio or Double-Glazed Tare). */
  isReadyToServe(skewer: Skewer): boolean {
    return skewer.state === 'golden' || skewer.state === 'glazed_golden';
  }

  /** True when skewer can be dunked in the Tare pot for a 2x caramelize re-sear. */
  canDipTare(skewer: Skewer): boolean {
    return skewer.state === 'golden' && !skewer.glazed;
  }

  /** Finds the best open coal slot when quick-firing a cut from the cutting board. */
  bestOpenSlotFor(cut: CutId): number {
    const def = CUT_MAP[cut];
    // Slow cuts (>= 8s) prefer White-Hot core (slots 2,3), fast/medium prefer Medium embers (0,1),
    // falling back to any open slot (excluding warm rail unless it's the only spot left).
    const order = def.cookTime >= 8.0 ? [2, 3, 0, 1, 4, 5] : [0, 1, 2, 3, 4, 5];
    for (const s of order) {
      if (this.slots[s] === null) return s;
    }
    return -1;
  }

  /** Picks a new craving for `guest` using cuts currently available on the bird (or on grill). */
  private assignNextOrder(guest: Guest): void {
    const other = guest.id === 'ariel' ? this.guests.arielle : this.guests.ariel;
    const eligible = CUTS.filter((c) => c.unlockWave <= this.wave);
    // Prefer cuts that still have stock on the current bird (or are already cooking on grill)
    const onGrill = new Set<CutId>();
    for (const s of this.slots) {
      if (s && s.state !== 'charred') onGrill.add(s.cut);
    }
    let pool = eligible.filter((c) => this.birdStock[c.id] > 0 || onGrill.has(c.id));
    if (pool.length === 0) pool = eligible;

    // Encourage variety so Ariel & Arielle usually ask for different cuts (interesting firing choices!)
    const distinct = pool.filter((c) => c.id !== other.order.cut && c.id !== guest.order.cut);
    const list = distinct.length > 0 ? distinct : pool;
    const chosen = list[Math.floor(this.rng() * list.length)] ?? CUT_MAP.momo;

    // Style: Wave 1 starts mostly Shio (with Tsukune inviting Tare); Waves 2-3 ramp Tare orders
    let style: GrillStyle;
    if (this.wave === 1) {
      style = chosen.preferred === 'tare' && this.sticksServed >= 2 ? 'tare' : 'shio';
    } else {
      const bias =
        chosen.preferred === 'tare' ? this.level.tareChance + 0.25 : this.level.tareChance - 0.15;
      style = this.rng() < bias ? 'tare' : 'shio';
    }

    const wavePatience = this.wave === 1 ? 34 : this.wave === 2 ? 30 : 26;
    const maxWait = Math.max(
      18,
      Math.round((wavePatience + chosen.cookTime * 0.7) * this.level.patienceScale),
    );
    guest.order = { cut: chosen.id, style, wait: 0, maxWait };
  }

  /** Checks if the whole bird on the cutting board has been used up -> MARUDORI BONUS! */
  private checkMarudoriComplete(events: GrillEvent[]): void {
    if (this.birdRemaining() > 0) return;
    this.marudoriClears++;
    const bonus = this.addScore(POINTS.marudoriBonus);
    events.push({ type: 'marudori', birdNumber: this.birdNumber, bonus });
    this.addFanCharge(30, events);
    this.birdNumber++;
    this.restockBird();
  }

  /* ---------- player actions ---------- */

  /** Fires a raw cut from the Marudori cutting board onto grill `slot` (or best open slot if -1). */
  fireCut(cut: CutId, slot = -1): ActionResult {
    const events: GrillEvent[] = [];
    if (this.finished) return { ok: false, reason: 'shift ended', events };

    const targetSlot = slot >= 0 ? slot : this.bestOpenSlotFor(cut);
    if (targetSlot < 0 || targetSlot >= this.slots.length) {
      return { ok: false, reason: 'Grill is full!', events };
    }
    if (this.slots[targetSlot] !== null) {
      return { ok: false, reason: 'Slot occupied!', events };
    }

    // If this specific cut ran out on the current bird, allow emergency restock if an active guest needs it
    if (this.birdStock[cut] <= 0) {
      const neededByGuest =
        this.guests.ariel.order.cut === cut || this.guests.arielle.order.cut === cut;
      if (!neededByGuest) {
        return { ok: false, reason: 'Out on this bird — use remaining cuts for MARUDORI!', events };
      }
      this.birdStock[cut] = 1;
    }

    this.birdStock[cut]--;
    const def = CUT_MAP[cut];
    this.slots[targetSlot] = {
      id: this.nextId++,
      cut,
      slot: targetSlot,
      cook: 0,
      flipped: false,
      glazed: false,
      glazeCook: 0,
      burn: 0,
      burnLimit: def.burnTime * this.level.burnGrace,
      state: 'cooking',
      flipAnim: 0,
      splashAnim: 0,
      born: 1,
    };

    events.push({ type: 'fired', slot: targetSlot, cut });
    this.checkMarudoriComplete(events);
    return { ok: true, events };
  }

  /** Moves (or swaps) a skewer between thermal zones (Medium <-> White-Hot <-> Warm Rest Rail). */
  moveSkewer(fromSlot: number, toSlot: number): ActionResult {
    const events: GrillEvent[] = [];
    if (this.finished) return { ok: false, reason: 'shift ended', events };
    if (
      fromSlot === toSlot ||
      fromSlot < 0 ||
      toSlot < 0 ||
      fromSlot >= this.slots.length ||
      toSlot >= this.slots.length
    ) {
      return { ok: false, reason: 'invalid slot', events };
    }
    const src = this.slots[fromSlot];
    if (!src) return { ok: false, reason: 'empty slot', events };
    const dst = this.slots[toSlot] ?? null;

    this.slots[toSlot] = src;
    src.slot = toSlot;
    this.slots[fromSlot] = dst;
    if (dst) dst.slot = fromSlot;

    events.push({ type: 'moved', from: fromSlot, to: toSlot, swapped: dst !== null });
    return { ok: true, events };
  }

  /** Flips a skewer halfway through cooking to sear side 2 evenly and widen its Golden window. */
  flipSkewer(slot: number): ActionResult {
    const events: GrillEvent[] = [];
    if (this.finished) return { ok: false, reason: 'shift ended', events };
    const sk = this.slots[slot];
    if (!sk) return { ok: false, reason: 'no skewer', events };
    if (sk.state !== 'cooking' || sk.flipped) {
      return { ok: false, reason: 'not ready to flip', events };
    }

    const perfect = sk.cook >= 0.42 && sk.cook <= 0.72;
    sk.flipped = true;
    sk.flipAnim = 1;
    // Flipping widens the golden burn grace window by +35%!
    sk.burnLimit *= perfect ? 1.35 : 1.15;
    if (perfect) this.perfectFlips++;

    const pts = this.addScore(perfect ? POINTS.flip : Math.round(POINTS.flip * 0.5));
    this.addFanCharge(perfect ? 14 : 7, events);
    events.push({ type: 'flipped', slot, cut: sk.cut, points: pts, perfect });
    return { ok: true, events };
  }

  /** Dunks a Golden skewer into the Tare pot for a risky 2x caramelize re-sear! */
  dipTare(slot: number): ActionResult {
    const events: GrillEvent[] = [];
    if (this.finished) return { ok: false, reason: 'shift ended', events };
    const sk = this.slots[slot];
    if (!sk || !this.canDipTare(sk)) {
      return { ok: false, reason: 'Only GOLDEN skewers can dip in Tare!', events };
    }

    sk.glazed = true;
    sk.state = 'glazing';
    sk.glazeCook = 0;
    sk.burn = 0;
    // Sweet soy tare caramelizes fast and chars quicker on hot coals (still safe on Rest Rail!)
    sk.burnLimit = Math.max(3.6, CUT_MAP[sk.cut].burnTime * 0.65 * this.level.burnGrace);
    sk.splashAnim = 1;

    events.push({ type: 'dipped', slot, cut: sk.cut });
    return { ok: true, events };
  }

  /** Tosses a charred skewer into the ash bin to free the grill slot. */
  tossCharred(slot: number): ActionResult {
    const events: GrillEvent[] = [];
    if (this.finished) return { ok: false, reason: 'shift ended', events };
    const sk = this.slots[slot];
    if (sk?.state !== 'charred') return { ok: false, reason: 'not charred', events };
    this.slots[slot] = null;
    events.push({ type: 'tossed', slot, cut: sk.cut });
    return { ok: true, events };
  }

  /** Finds the best guest to receive a ready skewer of `cut` (if player taps to quick-serve). */
  bestGuestFor(cut: CutId, glazed: boolean): GuestId | null {
    const arielMatches = this.guests.ariel.order.cut === cut;
    const arielleMatches = this.guests.arielle.order.cut === cut;
    if (arielMatches && !arielleMatches) return 'ariel';
    if (arielleMatches && !arielMatches) return 'arielle';
    if (arielMatches && arielleMatches) {
      // Prefer exact Tare match, then whoever is in READY cadence window, then longest waiting
      const a = this.guests.ariel;
      const b = this.guests.arielle;
      const aStyle = (a.order.style === 'tare') === glazed ? 1 : 0;
      const bStyle = (b.order.style === 'tare') === glazed ? 1 : 0;
      if (aStyle !== bStyle) return aStyle > bStyle ? 'ariel' : 'arielle';
      const aReady = a.eating <= 0 && a.cadenceWindow > 0 ? 1 : 0;
      const bReady = b.eating <= 0 && b.cadenceWindow > 0 ? 1 : 0;
      if (aReady !== bReady) return aReady > bReady ? 'ariel' : 'arielle';
      return a.order.wait >= b.order.wait ? 'ariel' : 'arielle';
    }
    return null;
  }

  /**
   * Serves a Golden / Double-Glazed skewer from `slot` to `guestId` (or auto-routed guest).
   * Landing while guest's plate is in the READY cadence window builds the Rhythm Streak!
   */
  serveSkewer(slot: number, preferredGuest?: GuestId): ActionResult {
    const events: GrillEvent[] = [];
    if (this.finished) return { ok: false, reason: 'shift ended', events };
    const sk = this.slots[slot];
    if (!sk) return { ok: false, reason: 'no skewer', events };
    if (!this.isReadyToServe(sk)) {
      return { ok: false, reason: 'Wait for GOLDEN sear!', events };
    }

    const guestId = preferredGuest ?? this.bestGuestFor(sk.cut, sk.glazed);
    if (!guestId) {
      return { ok: false, reason: 'Neither guest ordered that cut!', events };
    }
    const guest = this.guests[guestId];
    if (guest.order.cut !== sk.cut) {
      return {
        ok: false,
        reason: `${guest.name} wants ${CUT_MAP[guest.order.cut].name}!`,
        events,
      };
    }

    // Remove from grill and place on guest's ceramic plate!
    this.slots[slot] = null;
    const def = CUT_MAP[sk.cut];
    const isGlazed = sk.state === 'glazed_golden';
    const tareMatch = guest.order.style === 'tare' && isGlazed;
    // Perfect Rhythm: plate is empty & inside the READY cadence window (or last 0.8s of eating!)
    const perfectRhythm =
      (guest.eating <= 0 && guest.cadenceWindow > 0) || (guest.eating > 0 && guest.eating <= 0.85);

    if (perfectRhythm) {
      this.streak++;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      this.perfectRhythms++;
    } else {
      // Serving early/late still counts and never zeros a hot streak unless they were overdue
      if (guest.order.wait > guest.order.maxWait * 0.72) this.streak = 0;
    }

    if (isGlazed) this.tareFinishes++;

    const glazeMult = isGlazed ? 2.0 : 1.0;
    const rawPts =
      def.points * glazeMult * this.streakMultiplier() +
      (perfectRhythm ? POINTS.cadenceBonus : 0) +
      (tareMatch ? POINTS.tareMatchBonus : 0) +
      (this.goalMet ? POINTS.encoreStickBonus : 0);
    const points = this.addScore(rawPts);

    // Charge Bamboo Fan
    this.addFanCharge(12 + (perfectRhythm ? 14 : 0) + (isGlazed ? 8 : 0), events);

    // If they were still finishing a previous skewer, bank that empty stick right away
    if (guest.eating > 0 && guest.eatingCut !== null) {
      this.bankStick(guest, events);
    }

    // Start eating the new hot skewer!
    const waveEat = this.wave === 1 ? 3.8 : this.wave === 2 ? 3.3 : 2.9;
    guest.eatTotal = waveEat * this.level.eatScale;
    guest.eating = guest.eatTotal;
    guest.eatingCut = sk.cut;
    guest.eatingGlazed = isGlazed;
    guest.cadenceWindow = 0;
    guest.servedCount++;
    guest.mood = perfectRhythm || isGlazed ? 'excited' : 'happy';
    guest.moodTimer = 2.4;
    guest.bubble = tareMatch
      ? 'GLAZED HEAVEN!'
      : perfectRhythm && this.streak >= 3
        ? `RHYTHM x${String(this.streak)}!`
        : perfectRhythm
          ? 'PERFECT TIMING!'
          : isGlazed
            ? '2x TARE!'
            : 'OISHII!';
    guest.bubbleTimer = 1.9;

    // Immediately hang their next craving ticket so the player can pre-fire slow cuts right away!
    this.assignNextOrder(guest);

    events.push({
      type: 'served',
      slot,
      guest: guestId,
      cut: sk.cut,
      points,
      glazed: isGlazed,
      tareMatch,
      perfectRhythm,
      streak: this.streak,
    });

    return { ok: true, events };
  }

  private bankStick(guest: Guest, events: GrillEvent[]): void {
    guest.eatingCut = null;
    guest.eatingGlazed = false;
    this.sticksServed++;
    events.push({ type: 'stick_added', guest: guest.id, total: this.sticksServed });

    if (!this.goalMet && this.sticksServed >= this.level.goalSticks) {
      this.goalMet = true;
      const bonus = this.addScore(POINTS.goalCompleteBonus);
      events.push({ type: 'goal_met', bonus });
    }
  }

  /** Activates the Yakitori Master's Bamboo Fan when at 100% charge! */
  triggerFan(): ActionResult {
    const events: GrillEvent[] = [];
    if (this.finished) return { ok: false, reason: 'shift ended', events };
    if (this.fanCharge < FAN_FULL) {
      return { ok: false, reason: 'Fan not charged yet!', events };
    }

    this.fanCharge = 0;
    this.fanSurge = FAN_SURGE_DURATION;
    let boosted = 0;

    for (const sk of this.slots) {
      if (!sk) continue;
      if (sk.state === 'cooking') {
        sk.cook = Math.min(1, sk.cook + FAN_COOK_BOOST);
        boosted++;
        if (sk.cook >= 1) {
          sk.state = 'golden';
          sk.burn = 0;
          events.push({ type: 'golden', slot: sk.slot, cut: sk.cut, glazed: false });
        }
      } else if (sk.state === 'glazing') {
        sk.glazeCook = Math.min(1, sk.glazeCook + 0.65);
        boosted++;
        if (sk.glazeCook >= 1) {
          sk.state = 'glazed_golden';
          sk.burn = 0;
          events.push({ type: 'golden', slot: sk.slot, cut: sk.cut, glazed: true });
        }
      } else if (sk.state === 'golden' || sk.state === 'glazed_golden') {
        // Cool down burn danger during fan surge
        sk.burn = Math.max(0, sk.burn - 2.0);
      }
    }

    events.push({ type: 'fan_surge', boosted });
    return { ok: true, events };
  }

  /* ---------- real-time tick ---------- */

  tick(dt: number): GrillEvent[] {
    const events: GrillEvent[] = [];
    if (this.finished || dt <= 0) return events;

    const prevElapsed = this.elapsed;
    this.elapsed = Math.min(SHIFT_SECONDS, this.elapsed + dt);
    this.timeLeft = Math.max(0, SHIFT_SECONDS - this.elapsed);

    // Wave escalation transitions (seamless, no modal interrupts!)
    for (const w of WAVES) {
      if (w.wave > this.wave && prevElapsed < w.atElapsed && this.elapsed >= w.atElapsed) {
        this.wave = w.wave;
        events.push({ type: 'wave', wave: w.wave, name: w.name });
      }
    }

    const surgeActive = this.fanSurge > 0;
    if (this.fanSurge > 0) this.fanSurge = Math.max(0, this.fanSurge - dt);

    // 1. Update every skewer on the 3 thermal grill zones
    for (const sk of this.slots) {
      if (!sk) continue;
      if (sk.born > 0) sk.born = Math.max(0, sk.born - dt * 4);
      if (sk.flipAnim > 0) sk.flipAnim = Math.max(0, sk.flipAnim - dt * 3.5);
      if (sk.splashAnim > 0) sk.splashAnim = Math.max(0, sk.splashAnim - dt * 3);

      const zone = ZONES[this.zoneOf(sk.slot)];
      const def = CUT_MAP[sk.cut];
      const heatRate = zone.cookMult * (surgeActive ? 1.35 : 1.0);

      if (sk.state === 'cooking') {
        // Unflipped side-2 cooks slightly slower past 65% to reward timely flips
        const unflippedDrag = !sk.flipped && sk.cook > 0.65 ? 0.82 : 1.0;
        sk.cook = Math.min(1, sk.cook + (dt * heatRate * unflippedDrag) / def.cookTime);
        if (sk.cook >= 1) {
          sk.state = 'golden';
          sk.burn = 0;
          events.push({ type: 'golden', slot: sk.slot, cut: sk.cut, glazed: false });
        }
      } else if (sk.state === 'glazing') {
        sk.glazeCook = Math.min(1, sk.glazeCook + (dt * heatRate) / def.glazeTime);
        if (sk.glazeCook >= 1) {
          sk.state = 'glazed_golden';
          sk.burn = 0;
          events.push({ type: 'golden', slot: sk.slot, cut: sk.cut, glazed: true });
        }
      } else if (sk.state === 'golden' || sk.state === 'glazed_golden') {
        // Warm Rest Rail (burnMult = 0) & Fan Surge NEVER burn!
        if (!surgeActive && zone.burnMult > 0) {
          sk.burn += dt * zone.burnMult;
          if (sk.burn >= sk.burnLimit) {
            sk.state = 'charred';
            this.charredCount++;
            this.streak = 0;
            events.push({ type: 'charred', slot: sk.slot, cut: sk.cut });
          }
        }
      }
    }

    // 2. Update Ariel & Arielle's eating cadence & order patience
    for (const id of ['ariel', 'arielle'] as const) {
      const g = this.guests[id];
      if (g.moodTimer > 0) {
        g.moodTimer -= dt;
        if (g.moodTimer <= 0) g.mood = 'neutral';
      }
      if (g.bubbleTimer > 0) {
        g.bubbleTimer -= dt;
        if (g.bubbleTimer <= 0) g.bubble = '';
      }

      if (g.eating > 0) {
        g.eating = Math.max(0, g.eating - dt);
        if (g.eating <= 0 && g.eatingCut !== null) {
          // Finished the skewer! Empty bamboo stick enters the cup & READY cadence opens!
          this.bankStick(g, events);
          const winSec =
            (this.wave === 1 ? 6.5 : this.wave === 2 ? 5.6 : 4.8) * this.level.patienceScale;
          g.cadenceWindow = winSec;
          g.cadenceMax = winSec;
        }
      } else {
        if (g.cadenceWindow > 0) {
          g.cadenceWindow = Math.max(0, g.cadenceWindow - dt);
        }
        // Only tick wait patience when plate is empty & fan surge isn't soothing the room
        if (!surgeActive) {
          g.order.wait += dt;
          if (g.order.wait >= g.order.maxWait * 0.72 && g.mood === 'neutral') {
            g.mood = 'waiting';
          }
          if (g.order.wait >= g.order.maxWait) {
            this.streak = 0;
            g.mood = 'sad';
            g.moodTimer = 2.0;
            g.bubble = 'TRY ANOTHER!';
            g.bubbleTimer = 1.6;
            this.assignNextOrder(g);
            events.push({ type: 'order_expired', guest: id });
          }
        }
      }
    }

    // 3. End of shift (Last Train bell!)
    if (this.timeLeft <= 0) {
      // Bank any skewers currently being eaten so final last-second serves count!
      for (const id of ['ariel', 'arielle'] as const) {
        const g = this.guests[id];
        if (g.eatingCut !== null) this.bankStick(g, events);
      }
      this.finished = true;
      events.push({ type: 'shift_end', won: this.goalMet });
    }

    return events;
  }
}
