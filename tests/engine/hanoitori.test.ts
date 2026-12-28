/**
 * Unit tests for Hanoitori!'s widescreen binchotan yakitori grill simulation (`rules.ts`).
 * Verifies distinct cut cook times, 3 thermal zones (Medium, White-Hot, safe no-burn Rest Rail),
 * halfway flipping, push-your-luck Tare Pot 2x re-sear, Ariel/Arielle cadence rhythm streaks,
 * Marudori whole-bird zero-waste bonuses, and Bamboo Uchiwa Fan overdrive.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CUT_MAP, CUTS, FAN_FULL, LEVELS, ZONES } from '../../src/games/hanoitori/config';
import { BIRD_STOCK_PER_CUT, YakitoriGrill } from '../../src/games/hanoitori/rules';

function seededRng(seed = 77): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

void test('distinct cuts cook at different speeds and White-Hot accelerates faster than Medium', () => {
  const grill = new YakitoriGrill(seededRng());
  grill.reset(LEVELS[1]);

  // Fire Shishito (3.8s) on Medium (slot 0) and Kawa (10.8s) on Medium (slot 1) & White-Hot (slot 2)
  assert.equal(grill.fireCut('shishito', 0).ok, true);
  assert.equal(grill.fireCut('kawa', 1).ok, true);
  assert.equal(grill.fireCut('kawa', 2).ok, true);

  grill.tick(2.0);
  const shishito = grill.slots[0];
  const kawaMed = grill.slots[1];
  const kawaHot = grill.slots[2];
  assert.ok(shishito && kawaMed && kawaHot);

  // Fast Shishito cooks far further than slow Kawa on the same Medium zone
  assert.ok(shishito.cook > kawaMed.cook * 2.2);
  // White-Hot core (1.75x) cooks noticeably faster than Medium (1.0x)
  assert.ok(kawaHot.cook > kawaMed.cook * 1.6);
  assert.equal(ZONES.hot.cookMult, 1.75);
});

void test('Rest Rail holds golden skewers piping hot without burning while hot coals eventually char', () => {
  const grill = new YakitoriGrill(seededRng());
  grill.reset(LEVELS[1]);

  // Put two Shishito on Medium (0) and White-Hot (2), cook them to Golden
  grill.fireCut('shishito', 0);
  grill.fireCut('shishito', 2);
  grill.tick(4.2);

  assert.equal(grill.slots[0]?.state, 'golden');
  assert.equal(grill.slots[2]?.state, 'golden');

  // Move slot 0 onto the Warm Rest Rail (slot 4)
  assert.equal(grill.moveSkewer(0, 4).ok, true);

  // Advance 12 full seconds: White-Hot skewer chars, Rest Rail skewer stays Golden!
  for (let i = 0; i < 24; i++) grill.tick(0.5);

  const s2 = grill.slots[2];
  const s4 = grill.slots[4];
  assert.ok(s4);
  assert.equal(s2.state, 'charred');
  assert.equal(s4.state, 'golden');
  assert.equal(s4.burn, 0);

  // Tossing charred skewer frees slot 2 immediately
  assert.equal(grill.tossCharred(2).ok, true);
  assert.equal(grill.slots[2], null);
});

void test('halfway flip awards bonus points, charges Uchiwa Fan, and widens golden burn grace', () => {
  const grill = new YakitoriGrill(seededRng());
  grill.reset(LEVELS[1]);

  grill.fireCut('momo', 0);
  const sk = grill.slots[0];
  assert.ok(sk);
  const initialLimit = sk.burnLimit;

  // Cook Momo to ~50% (3.4s / 6.8s)
  grill.tick(3.4);
  assert.equal(grill.canFlip(sk), true);

  const res = grill.flipSkewer(0);
  assert.equal(res.ok, true);
  assert.equal(sk.flipped, true);
  assert.ok(sk.burnLimit > initialLimit * 1.3);
  assert.ok(grill.score > 0);
  assert.ok(grill.fanCharge > 0);
  assert.equal(grill.perfectFlips, 1);
});

void test('Tare Pot dips a Golden skewer for a quick 2x caramelize re-sear', () => {
  const grill = new YakitoriGrill(seededRng());
  grill.reset(LEVELS[1]);

  // Ariel starts craving Shishito; cook it Golden, then risk a Tare dip!
  grill.fireCut('shishito', 0);
  grill.tick(4.1);
  const sk = grill.slots[0];
  assert.ok(sk);
  assert.equal(sk.state, 'golden');
  assert.equal(grill.canDipTare(sk), true);

  const dip = grill.dipTare(0);
  assert.equal(dip.ok, true);
  assert.equal(sk.state, 'glazing');

  // Re-sear on Medium (~2.0s) -> reaches double-glazed golden!
  grill.tick(2.2);
  assert.equal(sk.state, 'glazed_golden');

  const serve = grill.serveSkewer(0, 'ariel');
  assert.equal(serve.ok, true);
  const servedEv = serve.events.find((e) => e.type === 'served');
  assert.ok(servedEv !== undefined);
  assert.equal(servedEv.glazed, true);
  assert.ok(servedEv.points >= CUT_MAP.shishito.points * 2);
  assert.equal(grill.tareFinishes, 1);
});

void test('serving in READY cadence builds Rhythm Streak and eating banks sticks into the cup', () => {
  const grill = new YakitoriGrill(seededRng());
  grill.reset(LEVELS[0]);

  // Opening orders: Ariel wants Shishito, Arielle wants Momo; both start in READY cadence window
  assert.equal(grill.guests.ariel.order.cut, 'shishito');
  assert.equal(grill.guests.arielle.order.cut, 'momo');

  grill.fireCut('shishito', 2); // White-Hot -> ~2.2s
  grill.tick(2.3);
  assert.equal(grill.slots[2]?.state, 'golden');

  const serve = grill.serveSkewer(2, 'ariel');
  assert.equal(serve.ok, true);
  assert.equal(grill.streak, 1);
  assert.equal(grill.perfectRhythms, 1);
  assert.ok(grill.guests.ariel.eating > 0);
  assert.equal(grill.sticksServed, 0); // Stick enters cup when Ariel finishes eating!

  // Advance until Ariel finishes eating his skewer -> stick banks into kushi-ire cup & READY re-opens!
  grill.tick(5.0);
  assert.equal(grill.sticksServed, 1);
  assert.equal(grill.guests.ariel.eating, 0);
  assert.ok(grill.guests.ariel.cadenceWindow > 0);
});

void test('using all 12 cuts of a whole bird triggers MARUDORI zero-waste bonus and restocks Bird #2', () => {
  const grill = new YakitoriGrill(seededRng());
  grill.reset(LEVELS[1]);

  let sawMarudori = false;
  for (let round = 0; round < BIRD_STOCK_PER_CUT; round++) {
    for (let i = 0; i < CUTS.length; i++) {
      // Clear grill slots between rounds so every cut has room to fire
      if (i === 0 && round > 0) {
        for (let s = 0; s < grill.slots.length; s++) grill.slots[s] = null;
      }
      const cut = CUTS[i];
      assert.ok(cut);
      const res = grill.fireCut(cut.id, i);
      assert.equal(res.ok, true);
      if (res.events.some((e) => e.type === 'marudori')) sawMarudori = true;
    }
  }

  assert.equal(sawMarudori, true);
  assert.equal(grill.birdNumber, 2);
  assert.equal(grill.marudoriClears, 1);
  assert.equal(grill.birdRemaining(), CUTS.length * BIRD_STOCK_PER_CUT);
});

void test('Bamboo Uchiwa Fan surges all cooking skewers forward and prevents burning during surge', () => {
  const grill = new YakitoriGrill(seededRng());
  grill.reset(LEVELS[1]);

  grill.fireCut('kawa', 0);
  grill.fireCut('shishito', 2);
  grill.tick(2.4); // Shishito is Golden on White-Hot, Kawa is ~22% on Medium
  const kawa = grill.slots[0];
  const shishito = grill.slots[2];
  assert.ok(kawa && shishito);
  assert.equal(shishito.state, 'golden');
  const kawaBefore = kawa.cook;

  grill.fanCharge = FAN_FULL;
  const fan = grill.triggerFan();
  assert.equal(fan.ok, true);
  assert.equal(grill.fanCharge, 0);
  assert.ok(grill.fanSurge > 0);
  assert.ok(kawa.cook >= kawaBefore + 0.35);

  // During Fan Surge, Golden Shishito on White-Hot does NOT accumulate burn!
  const burnBefore = shishito.burn;
  grill.tick(2.0);
  assert.equal(shishito.burn, burnBefore);
});
