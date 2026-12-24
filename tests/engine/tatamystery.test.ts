/** Tatamystery's world is sound and every small thing in it can be found (games/tatamystery/world.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fitRing, fitView, lensOf, ringLens } from '../../src/games/engine/walk-math';
import { checkWorld, createWorld } from '../../src/games/engine/world';
import type { World } from '../../src/games/engine/world';
import {
  canWalkDirectly,
  doorwayBearing,
  drawPlan,
  facing,
  groundOf,
  planOf,
  ringUForHeading,
  roomOf,
} from '../../src/games/tatamystery/plan';
import type { PlanShortcutRect } from '../../src/games/tatamystery/plan';
import { OPENED, PICTURES, STOPS as RAW_STOPS } from '../../src/games/tatamystery/assets.js';
import {
  ALIVE,
  DETAILS,
  FINDS,
  HOUSE_ONE_TOTAL,
  isHouseOne,
  LANTERNS,
  STOPS,
  TOTAL,
  VIEW_ONLY,
  WORLD,
} from '../../src/games/tatamystery/world';

await test('the world has nothing wrong with it, and every room has a stop and a name', () => {
  assert.deepEqual(
    checkWorld(
      WORLD,
      STOPS.map((stop) => stop.id),
    ),
    [],
  );
  assert.equal(WORLD.places.length, STOPS.length - VIEW_ONLY.size);
  for (const place of WORLD.places) assert.notEqual(place.name ?? '', '', `${place.id} has a name`);
});

await test('there is one small thing for each room, each with something to say', () => {
  assert.equal(TOTAL, 64);
  const said = new Set<string>();
  for (const place of WORLD.places) {
    for (const hotspot of place.hotspots.filter((one) => one.kind === 'look')) {
      const line = hotspot.act.find((effect) => 'say' in effect);
      assert.ok(line && 'say' in line && line.say !== '', `${hotspot.id} says something`);
      said.add(line.say);
    }
  }
  assert.equal(said.size, TOTAL);
  assert.equal([...FINDS.values()].flat().length, TOTAL);
});

/** Walks everywhere the ways and turns lead, solving the lock chain and noticing everything. */
function wander(world: World): void {
  const over = (): boolean => world.state.ended !== null;
  const progress = (): number =>
    world.state.seen.length +
    world.state.items.length +
    (Number(world.fact('found')) || 0) +
    Object.values(world.state.facts).filter(Boolean).length;
  for (let pass = 0; pass < 5 && !over(); pass++) {
    const visited = new Set<string>();
    const progressBefore = progress();
    const visit = (): void => {
      const here = world.state.at;
      if (visited.has(here) || over()) return;
      visited.add(here);
      if (here === 'boxstairs' && world.fact('box-solved') !== true) {
        world.touch('claim-box');
      }
      if (here === 'kamidana') {
        if (world.fact('shrine-unlocked') !== true) world.touch('claim-shrine');
        if (world.fact('took-shrine-seal') !== true) world.touch('take-shrine-seal');
      }
      if (here === 'hearthclose' && world.fact('tea-prepared') !== true) {
        world.touch('claim-tea');
      }
      for (const hotspot of world.hotspots().filter((one) => one.kind === 'look')) {
        world.touch(hotspot.id);
      }
      const ways = world.hotspots().filter((one) => one.kind !== 'look');
      for (const way of ways) {
        if (way.id === 'puzzle-box' || way.id === 'open-shrine' || way.id === 'prepare-tea') {
          continue;
        }
        const before = world.snapshot();
        const inHand =
          way.needs !== undefined && world.state.items.includes(way.needs) ? way.needs : null;
        world.touch(way.id, inHand);
        visit();
        if (over()) return;
        // back to where this way began, keeping what was noticed beyond it
        world.restore({ ...world.snapshot(), at: before.at });
      }
      for (const side of ['left', 'right'] as const) {
        const before = world.snapshot();
        if (world.turn(side).length === 0) continue;
        visit();
        if (over()) return;
        world.restore({ ...world.snapshot(), at: before.at });
      }
    };
    visit();
    if (progress() === progressBefore) break;
  }
}

await test('walking every way and turn finds everything, and that ends the visit', () => {
  const world = createWorld(WORLD);
  wander(world);
  assert.equal(world.fact('found'), TOTAL);
  assert.equal(world.state.ended, 'seen');
});

await test('a thing is noticed once, counted once, and its glint goes', () => {
  const world = createWorld(WORLD);
  const events = world.touch('find-sign');
  assert.deepEqual(
    events.map((event) => event.type),
    ['fact', 'fact', 'sound', 'said'],
  );
  assert.equal(world.fact('found'), 1);
  assert.equal(world.fact('found-sign'), true);
  assert.deepEqual(world.touch('find-sign'), []);
  // carried on later, on another device: still found
  const later = createWorld(WORLD, JSON.parse(JSON.stringify(world.snapshot())));
  assert.equal(later.fact('found-sign'), true);
  assert.equal(later.fact('found'), 1);
});

await test('every room has a sound and a mood, open air where leaves fall', () => {
  for (const place of WORLD.places) {
    assert.ok(
      place.mood === 'house' ||
        place.mood === 'house2' ||
        place.mood === 'loft' ||
        place.mood === 'garden',
      place.id,
    );
    const outdoors = (ALIVE.get(place.id) ?? []).some((one) => one.kind === 'leaves');
    assert.equal(place.mood === 'garden', outdoors, place.id);
    assert.ok(Object.keys(place.air ?? {}).length > 0, place.id);
  }
});

await test('the front room doors are shut at first, and can be shut from either open panel', () => {
  const world = createWorld(WORLD);
  world.restore({ ...world.snapshot(), at: 'front' });
  const going = (): string[] =>
    world
      .hotspots()
      .filter((one) => one.kind === 'go' || one.kind === 'back')
      .flatMap((one) => one.act.flatMap((effect) => ('go' in effect ? [effect.go] : [])));
  assert.deepEqual(going(), ['entrance', 'upperhall']);
  world.touch('part-front-doors');
  assert.equal(world.fact('front-doors'), true);
  assert.deepEqual(going(), ['brazier', 'entrance', 'upperhall']);
  for (const shutId of ['part-front-doors-shut', 'part-front-doors-shut-1']) {
    const shut = world.hotspots().find((one) => one.id === shutId);
    assert.ok(shut, `expected ${shutId}`);
    assert.notEqual(shut.hidden, true);
    assert.equal(shut.quiet, true);
    assert.equal(shut.label, 'Close');
  }
  // shut from left open panel, then reopen and shut from right open panel
  world.touch('part-front-doors-shut');
  assert.equal(world.fact('front-doors'), false);
  assert.deepEqual(going(), ['entrance', 'upperhall']);
  world.touch('part-front-doors');
  assert.equal(world.fact('front-doors'), true);
  world.touch('part-front-doors-shut-1');
  assert.equal(world.fact('front-doors'), false);
  assert.deepEqual(going(), ['entrance', 'upperhall']);
});

await test('lifting the kettle lid finds the first letter once, and the lid can close again', () => {
  const world = createWorld(WORLD);
  world.restore({ ...world.snapshot(), at: 'front' });
  const events = world.touch('part-kettle-lid');
  assert.ok(events.some((event) => event.type === 'noted'));
  assert.equal(world.state.notes.length, 1);
  assert.equal(world.fact('kettle-lid'), true);
  assert.equal(
    world.hotspots().some((one) => one.id === 'part-kettle-lid'),
    false,
  );
  const shut = world.hotspots().find((one) => one.id === 'part-kettle-lid-shut');
  assert.ok(shut);
  assert.notEqual(shut.hidden, true);
  assert.equal(shut.quiet, true);
  assert.equal(shut.label, 'Close');

  // close the kettle lid and lift it a second time: no duplicate letter or line
  world.touch('part-kettle-lid-shut');
  assert.equal(world.fact('kettle-lid'), false);
  assert.ok(world.hotspots().some((one) => one.id === 'part-kettle-lid'));
  const second = world.touch('part-kettle-lid');
  assert.equal(world.fact('kettle-lid'), true);
  assert.equal(world.state.notes.length, 1);
  assert.equal(
    second.some((event) => event.type === 'noted' || event.type === 'said'),
    false,
  );
});

await test('back ways into rings face naturally and visible ring exits walk through doorways', () => {
  const rings = new Set(STOPS.filter((stop) => stop.ring === true).map((stop) => stop.id));
  const checkWay = (
    from: string,
    to: string,
  ): { facing: number | undefined; how: string | undefined } => {
    const place = WORLD.places.find((one) => one.id === from);
    assert.ok(place, `missing place ${from}`);
    for (const hotspot of place.hotspots.filter((one) => one.kind === 'back')) {
      const first = hotspot.act[0];
      if (first && 'go' in first && first.go === to) {
        return { facing: first.facing, how: first.how };
      }
    }
    assert.fail(`missing back way ${from} -> ${to}`);
  };
  for (const place of WORLD.places) {
    for (const hotspot of place.hotspots.filter((one) => one.kind === 'back')) {
      const first = hotspot.act[0];
      assert.ok(first && 'go' in first);
      if (rings.has(first.go)) {
        assert.ok(
          first.facing !== undefined && first.facing >= 0 && first.facing < 1,
          `${place.id} -> ${first.go} has ring facing`,
        );
      }
    }
  }
  const passageToEntrance = checkWay('passage', 'entrance');
  assert.ok(Math.abs((passageToEntrance.facing ?? -1) - 0.0771) < 1e-4);
  assert.equal(passageToEntrance.how, undefined);

  const boxdrawersToBoxstairs = checkWay('boxdrawers', 'boxstairs');
  assert.ok(Math.abs((boxdrawersToBoxstairs.facing ?? -1) - 0.088) < 1e-4);
  assert.equal(boxdrawersToBoxstairs.how, 'step');

  const slantToCabinet = checkWay('slant', 'cabinet');
  assert.ok(Math.abs((slantToCabinet.facing ?? -1) - 0.25) < 1e-4);
  assert.equal(slantToCabinet.how, undefined);

  assert.equal(checkWay('entrance', 'street').how, undefined);
  assert.equal(checkWay('front', 'entrance').how, undefined);
});

await test('every stop sits on a floor plan and turning stays on the same floor', () => {
  for (const stop of STOPS) {
    assert.notEqual(planOf(stop.id), undefined, `missing floor plan for ${stop.id}`);
  }
  for (const place of WORLD.places) {
    const here = planOf(place.id);
    for (const side of ['left', 'right'] as const) {
      const neighbor = place.turns?.[side];
      if (neighbor !== undefined) {
        assert.equal(
          planOf(neighbor),
          here,
          `${place.id} turns ${side} to ${neighbor} on a different floor`,
        );
      }
    }
  }
});

await test('newly connected doorways and brazier front height are wired in the world', () => {
  const findDoor = (from: string, to: string): { u: number; v: number } | undefined => {
    const place = WORLD.places.find((one) => one.id === from);
    if (place === undefined) return undefined;
    for (const hotspot of place.hotspots) {
      if (hotspot.kind !== 'go' && hotspot.kind !== 'back') continue;
      const first = hotspot.act[0];
      if (first !== undefined && 'go' in first && first.go === to) {
        return { u: hotspot.u, v: hotspot.v };
      }
    }
    return undefined;
  };

  const doors: readonly (readonly [string, string])[] = [
    ['entrance', 'front'],
    ['entrance', 'passage'],
    ['passage', 'brazier'],
    ['brazier', 'passage'],
    ['wellcourt', 'kitchen'],
    ['wellcourt', 'courtyard'],
    ['courtyard', 'wellcourt'],
    ['kitchen', 'boxstairs'],
    ['boxstairs', 'kitchen'],
    ['wellcourt', 'backroom'],
    ['backroom', 'wellcourt'],
    ['storehouse', 'garden'],
    ['garden', 'storehouse'],
    ['bkitchen', 'sixmat'],
    ['sixmat', 'bkitchen'],
    ['boxstairs', 'landing'],
    ['landing', 'boxstairs'],
    ['courtyard', 'detached'],
    ['detached', 'courtyard'],
    ['courtyard', 'steps'],
    ['steps', 'courtyard'],
    ['cabinet', 'slant'],
    ['slant', 'cabinet'],
    ['alley', 'cabinet'],
    ['eightmat', 'darkpass'],
    ['darkpass', 'eightmat'],
    ['bcourt', 'hanging'],
    ['hanging', 'bcourt'],
    ['flowerwin', 'great'],
    ['great', 'flowerwin'],
    ['detached', 'steps'],
    ['steps', 'detached'],
    ['bkitchen', 'tea'],
    ['tea', 'bkitchen'],
    ['cabinet', 'alley'],
    ['cabinet', 'altar'],
    ['altar', 'cabinet'],
    ['sixmat', 'darkpass'],
    ['darkpass', 'sixmat'],
    ['bveranda', 'darkpass'],
    ['darkpass', 'bveranda'],
    ['hanging', 'flowerwin'],
  ];
  for (const [from, to] of doors) {
    assert.notEqual(findDoor(from, to), undefined, `expected doorway ${from} -> ${to}`);
  }

  const brazierFront = findDoor('brazier', 'front');
  assert.notEqual(brazierFront, undefined);
  assert.ok((brazierFront?.v ?? 1) < 0.85, 'brazier -> front doorway should sit at door height');
});

await test('tactile room details have valid coordinates and do not alter TOTAL', () => {
  assert.equal(TOTAL, 64);
  const stopIds = new Set(STOPS.map((stop) => stop.id));
  for (const [stopId, details] of DETAILS) {
    assert.ok(stopIds.has(stopId), `unknown stop in DETAILS: ${stopId}`);
    for (const detail of details) {
      assert.ok(detail.u >= 0 && detail.u <= 1, `detail u out of bounds on ${stopId}`);
      assert.ok(detail.v >= 0 && detail.v <= 1, `detail v out of bounds on ${stopId}`);
      assert.ok(detail.reach > 0, `detail reach must be positive on ${stopId}`);
      assert.ok(detail.say.length > 0, `detail say must be non-empty on ${stopId}`);
    }
  }
});

await test('every non-once openable part has visible closing hotspots', () => {
  const onceFacts = new Set<string>();
  for (const room of RAW_STOPS) {
    if (!('parts' in room)) continue;
    for (const part of room.parts as readonly { id: string; once?: boolean }[]) {
      if (part.once === true) {
        onceFacts.add(part.id.split('#')[0] ?? part.id);
      }
    }
  }
  for (const place of WORLD.places) {
    for (const hotspot of place.hotspots) {
      if (!hotspot.id.startsWith('part-') || hotspot.id.includes('-shut')) continue;
      const fact = hotspot.id.slice('part-'.length);
      if (onceFacts.has(fact)) continue;
      const closings = place.hotspots.filter((spot) => spot.id.startsWith(`part-${fact}-shut`));
      assert.ok(closings.length > 0, `expected close hotspot for ${place.id}.${hotspot.id}`);
      for (const closing of closings) {
        assert.notEqual(closing.hidden, true, `${closing.id} should be visible when open`);
        assert.equal(closing.quiet, true, `${closing.id} should be marked quiet`);
        assert.equal(closing.label, 'Close', `${closing.id} should label Close`);
        assert.equal(closing.when, fact, `${closing.id} should require ${fact}`);
        assert.ok(
          closing.act.some(
            (effect) => 'set' in effect && effect.set === fact && effect.to === false,
          ),
          `${closing.id} should reset ${fact} to false`,
        );
      }
    }
  }
});

await test('ground surfaces, lanterns, crickets, and spatial effects cover newly outfitted rooms', () => {
  for (const stop of STOPS) {
    assert.notEqual(groundOf(stop.id), undefined, `missing ground surface for ${stop.id}`);
  }
  const bcourt = WORLD.places.find((one) => one.id === 'bcourt');
  assert.ok(bcourt);
  assert.equal(bcourt.mood, 'garden');
  assert.ok((bcourt.air?.crickets ?? 0) > 0);
  const bcourtAlive = ALIVE.get('bcourt') ?? [];
  assert.ok(bcourtAlive.some((one) => one.kind === 'ripple'));
  assert.ok(bcourtAlive.some((one) => one.kind === 'leaves'));

  for (const id of ['darkpass', 'steps', 'hanging']) {
    const stop = STOPS.find((one) => one.id === id);
    assert.ok((stop?.lamps?.length ?? 0) > 0, `${id} should have warm lamp lighting`);
  }
  for (const id of ['bkitchen', 'wellcourt']) {
    assert.ok(
      (ALIVE.get(id) ?? []).some((one) => one.kind === 'steam'),
      `${id} should have rising kettle/pot steam`,
    );
  }
});

await test('tactile details cover every stop across all 50 stops', () => {
  assert.equal(STOPS.length, 54);
  assert.equal(WORLD.places.length, 47);
  assert.equal(VIEW_ONLY.size, 7);
  assert.equal(STOPS.filter((stop) => stop.ring === true).length, 32);
  for (const stop of STOPS) {
    assert.ok((DETAILS.get(stop.id)?.length ?? 0) > 0, `missing tactile DETAILS for ${stop.id}`);
  }
});

await test('symmetric return doorways exist across sequential rooms', () => {
  for (const [from, to] of [
    ['front', 'entrance'],
    ['bcourt', 'hanging'],
    ['sixmat', 'bkitchen'],
    ['courtyard', 'wellcourt'],
    ['backroom', 'wellcourt'],
    ['garden', 'storehouse'],
  ] as const) {
    const place = WORLD.places.find((one) => one.id === from);
    assert.ok(place, `missing place ${from}`);
    const hasWay = place.hotspots.some((one) => {
      if (one.kind !== 'go' && one.kind !== 'back') return false;
      const first = one.act[0];
      return first !== undefined && 'go' in first && first.go === to;
    });
    assert.ok(hasWay, `missing doorway ${from} -> ${to}`);
  }
});

await test('every doorway connects physically adjacent rooms sequentially with no skipping', () => {
  const roomEdges = new Map<string, readonly [string, string]>();
  for (const place of WORLD.places) {
    const dests: string[] = [];
    for (const hotspot of place.hotspots) {
      if (hotspot.kind !== 'go' && hotspot.kind !== 'back') continue;
      const first = hotspot.act[0];
      assert.ok(first && 'go' in first, `missing go on ${place.id}.${hotspot.id}`);
      dests.push(first.go);
      assert.equal(
        canWalkDirectly(place.id, first.go),
        true,
        `non-sequential doorway ${place.id} -> ${first.go}`,
      );
      const ra = roomOf(place.id);
      const rb = roomOf(first.go);
      if (ra !== rb) roomEdges.set(`${ra}->${rb}`, [ra, rb]);
    }
    assert.equal(
      new Set(dests).size,
      dests.length,
      `duplicate doorway destinations on ${place.id}`,
    );
  }
  for (const [a, b] of roomEdges.values()) {
    assert.ok(roomEdges.has(`${b}->${a}`), `missing reciprocal doorway ${b} -> ${a}`);
  }
});

await test('story inscriptions unlock after lifting kettle lid without altering TOTAL', () => {
  assert.equal(TOTAL, 64);
  for (const [stopId, id, fact] of [
    ['upperhall', 'note-scroll', 'read-scroll'],
    ['upperhall', 'note-models', 'read-models'],
    ['cabinet', 'note-ledger', 'read-ledger'],
    ['altar', 'note-altar', 'read-altar'],
  ] as const) {
    const world = createWorld(WORLD);
    assert.ok(world.restore({ ...world.snapshot(), at: stopId }));
    assert.equal(
      world.hotspots().some((one) => one.id === id),
      false,
      `${id} stays hidden before kettle lid is lifted`,
    );
    assert.ok(world.restore({ ...world.snapshot(), facts: { 'opened-kettle-lid': true } }));
    const spot = world.hotspots().find((one) => one.id === id);
    assert.ok(spot, `${id} should appear once kettle lid is lifted`);
    assert.equal(spot.label, 'Read');
    const beforeNotes = world.state.notes.length;
    const events = world.touch(id);
    assert.ok(events.some((event) => event.type === 'noted'));
    assert.equal(world.fact(fact), true);
    assert.equal(world.state.notes.length, beforeNotes + 1);
    assert.equal(
      world.hotspots().some((one) => one.id === id),
      false,
      `${id} hides once read`,
    );
  }
});

await test('stair room arrivals keep stairs in view and ring entries never stare back out the entry door', () => {
  const ringDelta = (a: number, b: number): number => Math.abs(((a - b + 1.5) % 1) - 0.5);
  const stopById = new Map(STOPS.map((stop) => [stop.id, stop]));
  const rawById = new Map(RAW_STOPS.map((stop) => [stop.id, stop]));
  const world = createWorld(WORLD);

  const facingFor = (fromId: string, toId: string): number => {
    const place = WORLD.places.find((one) => one.id === fromId);
    assert.ok(place, `missing place ${fromId}`);
    for (const spot of place.hotspots) {
      if (spot.kind !== 'go' && spot.kind !== 'back') continue;
      const first = spot.act[0];
      if (first !== undefined && 'go' in first && first.go === toId) {
        return first.facing ?? 0.25;
      }
    }
    assert.fail(`missing way ${fromId} -> ${toId}`);
  };

  for (const fromId of ['brazier', 'kitchen', 'landing']) {
    const arrived = facingFor(fromId, 'boxstairs');
    assert.ok(
      ringDelta(arrived, 0.0773) <= 0.139,
      `${fromId} -> boxstairs arrives at ${String(arrived)}, keeping upstairs (0.0773) in view`,
    );
  }

  for (const fromId of ['boxstairs']) {
    const arrived = facingFor(fromId, 'landing');
    assert.ok(
      ringDelta(arrived, 0.1) <= 0.139 && ringDelta(arrived, 0.257) <= 0.139,
      `${fromId} -> landing arrives at ${String(arrived)}, keeping both stairs (0.1) and hall (0.257) in view`,
    );
  }

  const stepsStore = facingFor('steps', 'storehouse');
  assert.ok(
    ringDelta(stepsStore, 0.0543) <= 0.139,
    `steps -> storehouse arrives at ${String(stepsStore)}, keeping loft ladder (0.0543) in view`,
  );

  const bkitchenCabinet = facingFor('bkitchen', 'cabinet');
  assert.ok(
    ringDelta(bkitchenCabinet, 0.912) <= 0.02,
    `bkitchen -> cabinet arrives at ${String(bkitchenCabinet)}, facing WSW (0.912) into the shop room`,
  );

  const slantStop = stopById.get('slant');
  const slantLamp = slantStop?.lamps?.[0];
  const slantLantern = LANTERNS.slant;
  assert.ok(slantLamp !== undefined && slantLantern !== undefined);
  assert.equal(slantLamp.u, slantLantern.u);
  assert.equal(slantLamp.v, slantLantern.v);
  assert.equal(slantLantern.u, 0.297);
  assert.equal(slantLantern.v, 0.374);

  // symmetric doorway back from alley to cabinet
  const alley = world.def.places.find((one) => one.id === 'alley');
  assert.ok(alley);
  assert.ok(
    alley.hotspots.some((spot) => {
      const first = spot.act[0];
      return first !== undefined && 'go' in first && first.go === 'cabinet';
    }),
    'alley has symmetric doorway back to cabinet',
  );

  // forward ring entries never drop the visitor staring straight out the reciprocal door
  for (const [fromId, toId, minDelta] of [
    ['front', 'entrance', 0.14],
    ['entrance', 'passage', 0.14],
    ['brazier', 'passage', 0.14],
    ['kitchen', 'wellcourt', 0.14],
    ['wellcourt', 'courtyard', 0.14],
    ['courtyard', 'wellcourt', 0.14],
    ['backroom', 'wellcourt', 0.14],
    ['garden', 'storehouse', 0.14],
    ['garden', 'gate', 0.14],
    ['gate', 'garden', 0.14],
    ['boxstairs', 'kitchen', 0.14],
    ['entry', 'bkitchen', 0.14],
    ['entry', 'alley', 0.14],
    ['cabinet', 'alley', 0.14],
    ['alley', 'cabinet', 0.14],
    ['bkitchen', 'sixmat', 0.14],
    ['sixmat', 'bkitchen', 0.14],
    ['hanging', 'bcourt', 0.14],
    ['bcourt', 'hanging', 0.14],
    ['bcourt', 'tea', 0.14],
    ['great', 'altar', 0.11],
    ['backroom', 'courtyard', 0.14],
    ['landing', 'upperhall', 0.14],
    ['storehouse', 'loft', 0.14],
    ['eightmat', 'sixmat', 0.14],
    ['bveranda', 'hanging', 0.14],
    ['alley', 'entry', 0.14],
    ['detached', 'garden', 0.14],
    ['courtyard', 'detached', 0.14],
    ['courtyard', 'steps', 0.14],
    ['detached', 'steps', 0.14],
    ['steps', 'detached', 0.14],
    ['bkitchen', 'tea', 0.14],
    ['tea', 'bkitchen', 0.14],
    ['cabinet', 'altar', 0.14],
    ['altar', 'cabinet', 0.14],
    ['sixmat', 'darkpass', 0.14],
    ['darkpass', 'sixmat', 0.14],
    ['bveranda', 'darkpass', 0.14],
    ['darkpass', 'bveranda', 0.14],
    ['great', 'flowerwin', 0.14],
    ['flowerwin', 'hanging', 0.14],
    ['hanging', 'flowerwin', 0.14],
    ['front', 'brazier', 0.14],
    ['front', 'upperhall', 0.14],
    ['passage', 'brazier', 0.14],
    ['brazier', 'front', 0.14],
    ['entrance', 'front', 0.14],
    ['upperhall', 'landing', 0.14],
    ['steps', 'courtyard', 0.14],
    ['bkitchen', 'cabinet', 0.14],
  ] as const) {
    const dest = rawById.get(toId);
    const destStop = stopById.get(toId);
    assert.ok(dest !== undefined && destStop !== undefined);
    const recip = dest.ways.find((way) => way.to === fromId);
    assert.ok(recip, `missing reciprocal way on ${toId} -> ${fromId}`);
    const arrived = facingFor(fromId, toId);
    assert.ok(
      ringDelta(arrived, recip.u) >= minDelta,
      `${fromId} -> ${toId} (f=${String(arrived)}) is too close to entry door ${String(recip.u)}`,
    );
  }
});

await test('Myst puzzle chain gates House 2 behind the stair drawers, cedar box, and altar seal without changing TOTAL', () => {
  assert.equal(TOTAL, 64);
  const world = createWorld(WORLD);

  // Back gate blocks alley until unlocked with gate-key from the stair drawers
  assert.ok(world.restore({ ...world.snapshot(), at: 'gate' }));
  assert.equal(
    world
      .hotspots()
      .some((spot) => spot.act.some((effect) => 'go' in effect && effect.go === 'alley')),
    false,
    'gate -> alley should be gated behind gate-open',
  );
  const lockedGate = world.touch('gate-latch');
  assert.ok(lockedGate.some((event) => event.type === 'sound' && event.name === 'wood'));
  assert.notEqual(world.fact('gate-open'), true);

  // Stair drawers start shut (593.png) and crossfade to open (581.png) before yielding key & incense
  assert.ok(world.restore({ ...world.snapshot(), at: 'boxdrawers' }));
  assert.equal(world.view, 'boxdrawers-shut');
  world.touch('open-drawers');
  assert.equal(world.fact('drawers-open'), true);
  assert.equal(world.view, 'boxdrawers');
  const letterEvents = world.touch('drawer-letter');
  assert.ok(letterEvents.some((event) => event.type === 'noted'));
  assert.equal(world.fact('read-drawer-letter'), true);
  world.touch('drawer-key');
  assert.equal(world.fact('took-drawer-key'), true);
  world.touch('drawer-incense');
  assert.equal(world.fact('took-incense'), true);
  assert.deepEqual(world.state.items, ['gate-key', 'incense']);
  world.touch('close-drawers');
  assert.equal(world.view, 'boxdrawers-shut');

  // Kitchen jars grant Gourd Iron Key -> unlock storehouse padlock -> unlock steps & garden -> storehouse
  assert.ok(world.restore({ ...world.snapshot(), at: 'steps' }));
  assert.equal(
    world
      .hotspots()
      .some((spot) => spot.act.some((effect) => 'go' in effect && effect.go === 'storehouse')),
    false,
    'steps -> storehouse should be gated behind storehouse-unlocked',
  );
  assert.ok(world.restore({ ...world.snapshot(), at: 'garden' }));
  assert.equal(
    world
      .hotspots()
      .some((spot) => spot.act.some((effect) => 'go' in effect && effect.go === 'storehouse')),
    false,
    'garden -> storehouse should be gated behind storehouse-unlocked',
  );
  assert.ok(world.restore({ ...world.snapshot(), at: 'kitchenjars' }));
  world.touch('jar-red-cord');
  assert.ok(world.state.items.includes('storehouse-key'));
  assert.ok(world.restore({ ...world.snapshot(), at: 'storelock' }));
  assert.equal(world.view, 'storelock');
  world.touch('padlock-bar', 'storehouse-key');
  assert.equal(world.fact('storehouse-unlocked'), true);
  assert.equal(world.view, 'storelock-open');
  assert.equal(world.state.items.includes('storehouse-key'), false);
  assert.ok(world.restore({ ...world.snapshot(), at: 'garden' }));
  assert.equal(
    world
      .hotspots()
      .some((spot) => spot.act.some((effect) => 'go' in effect && effect.go === 'storehouse')),
    true,
    'garden -> storehouse opens once storehouse-unlocked is set',
  );

  // Storehouse chest opens to reveal merchant ledger; eightmat cupboard & great fusuma slide open and shut
  assert.ok(world.restore({ ...world.snapshot(), at: 'storehouse' }));
  assert.equal(
    world.hotspots().some((spot) => spot.id === 'storehouse-ledger'),
    false,
    'storehouse-ledger stays hidden while chest lid is shut',
  );
  world.touch('part-storehouse-chest');
  assert.equal(world.fact('storehouse-chest'), true);
  assert.ok(world.hotspots().some((spot) => spot.id === 'storehouse-ledger'));
  const ledgerNotes = world.state.notes.length;
  world.touch('storehouse-ledger');
  assert.equal(world.fact('read-storehouse-ledger'), true);
  assert.equal(world.state.notes.length, ledgerNotes + 1);
  world.touch('part-storehouse-chest-shut');
  assert.equal(world.fact('storehouse-chest'), false);

  assert.ok(world.restore({ ...world.snapshot(), at: 'eightmat' }));
  world.touch('part-eightmat-cupboard');
  assert.equal(world.fact('eightmat-cupboard'), true);
  world.touch('part-eightmat-cupboard-shut');
  assert.equal(world.fact('eightmat-cupboard'), false);

  assert.ok(world.restore({ ...world.snapshot(), at: 'great' }));
  world.touch('part-great-fusuma');
  assert.equal(world.fact('great-fusuma'), true);
  world.touch('part-great-fusuma-shut');
  assert.equal(world.fact('great-fusuma'), false);

  assert.ok(world.restore({ ...world.snapshot(), at: 'loft' }));
  world.touch('loft-tea-slip');
  assert.equal(world.fact('read-loft-tea-note'), true);
  assert.equal(world.state.notes.length, ledgerNotes + 2);

  // Household shrine requires unlocking latch before swinging open and giving right seal half
  assert.ok(world.restore({ ...world.snapshot(), at: 'kamidana' }));
  assert.equal(world.view, 'kamidana');
  const askLatch = world.touch('open-shrine');
  assert.ok(askLatch.some((event) => event.type === 'sound' && event.name === 'shrinelock'));
  assert.equal(world.view, 'kamidana');
  world.touch('claim-shrine');
  assert.equal(world.fact('shrine-unlocked'), true);
  assert.equal(world.view, 'kamidana-open');
  world.touch('take-shrine-seal');
  assert.equal(world.fact('took-shrine-seal'), true);
  assert.equal(world.fact('seen-shrine-seal'), true);
  assert.ok(world.state.items.includes('seal-half-right'));
  world.touch('close-shrine');
  assert.equal(world.view, 'kamidana');
  world.touch('reopen-shrine');
  assert.equal(world.view, 'kamidana-open');

  assert.ok(world.restore({ ...world.snapshot(), at: 'waterbasin' }));
  assert.equal(world.view, 'waterbasin');
  world.touch('turn-spout');
  assert.equal(world.view, 'waterbasin-full');
  world.touch('inspect-maple');
  assert.equal(world.fact('seen-maple-leaf'), true);
  world.touch('shut-spout');
  assert.equal(world.view, 'waterbasin');

  // Stone well draws water -> grants Spring Water flask -> can lower bucket
  assert.ok(world.restore({ ...world.snapshot(), at: 'wellclose' }));
  assert.equal(world.view, 'wellclose');
  const firstWellNotes = world.state.notes.length;
  world.touch('well-rope');
  assert.equal(world.fact('pulled-well-rope'), true);
  assert.equal(world.view, 'wellclose-drawn');
  assert.equal(world.state.notes.length, firstWellNotes + 1);
  world.touch('scoop-water');
  assert.equal(world.fact('took-spring-water'), true);
  assert.ok(world.state.items.includes('spring-water'));
  assert.equal(world.state.notes.length, firstWellNotes + 2);
  world.touch('lower-bucket');
  assert.equal(world.view, 'wellclose');
  world.touch('well-rope');
  assert.equal(world.view, 'wellclose-drawn');
  assert.equal(world.state.notes.length, firstWellNotes + 2);

  // Sunken hearth close-up triggers tea ceremony modal -> claim-tea consumes spring water
  assert.ok(world.restore({ ...world.snapshot(), at: 'hearthclose' }));
  assert.equal(world.view, 'hearthclose');
  world.touch('stir-hearth');
  assert.equal(world.fact('stirred-hearth'), true);
  const openTea = world.touch('prepare-tea');
  assert.ok(openTea.some((event) => event.type === 'sound' && event.name === 'teaceremony'));
  const preTeaNotes = world.state.notes.length;
  world.touch('claim-tea');
  assert.equal(world.fact('tea-prepared'), true);
  assert.equal(world.fact('tea-spring-water'), true);
  assert.equal(world.state.items.includes('spring-water'), false);
  assert.equal(world.view, 'hearthclose-tea');
  assert.equal(world.state.notes.length, preTeaNotes + 1);
  world.touch('clear-tea');
  assert.equal(world.view, 'hearthclose');
  world.touch('claim-tea');
  assert.equal(world.view, 'hearthclose-tea');
  assert.equal(world.state.notes.length, preTeaNotes + 1);

  // Inspect & unlock the cedar puzzle box in boxstairs for split left seal half
  assert.ok(world.restore({ ...world.snapshot(), at: 'boxstairs' }));
  const claimSpot = world.hotspots().find((one) => one.id === 'claim-box');
  assert.ok(claimSpot);
  assert.equal(claimSpot.hidden, true);
  assert.equal(claimSpot.reach, 0);
  const inspectBox = world.touch('puzzle-box');
  assert.ok(inspectBox.some((event) => event.type === 'sound' && event.name === 'puzzlebox'));
  world.touch('claim-box');
  assert.equal(world.fact('box-solved'), true);
  assert.deepEqual(world.state.items, ['gate-key', 'incense', 'seal-half-right', 'seal-half']);

  // Unlock gate -> alley with brass gate-key
  assert.ok(world.restore({ ...world.snapshot(), at: 'gate' }));
  world.touch('gate-latch', 'gate-key');
  assert.equal(world.fact('gate-open'), true);
  assert.deepEqual(world.state.items, ['incense', 'seal-half-right', 'seal-half']);
  assert.ok(
    world
      .hotspots()
      .some((spot) => spot.act.some((effect) => 'go' in effect && effect.go === 'alley')),
    'gate -> alley opens once gate-latch is unlocked',
  );

  // Altar close-up shares state with the altar room, rejects unlit incense, and completes with both halves
  assert.ok(world.restore({ ...world.snapshot(), at: 'altarclose' }));
  assert.equal(world.view, 'altarclose');
  const coldAltar = world.touch('altarclose-seal');
  assert.ok(coldAltar.some((event) => event.type === 'sound' && event.name === 'wood'));
  assert.notEqual(world.fact('seal-complete'), true);
  world.touch('altarclose-incense', 'incense');
  assert.equal(world.fact('incense-lit'), true);
  world.touch('altarclose-seal');
  assert.equal(world.fact('seal-complete'), true);
  assert.equal(world.view, 'altarclose-complete');
  assert.deepEqual(world.state.items, ['family-seal']);
});

await test('interactive lanterns toggle smoothly across all LANTERNS stops', () => {
  const world = createWorld(WORLD);
  for (const stopId of Object.keys(LANTERNS)) {
    assert.ok(world.restore({ ...world.snapshot(), at: stopId }));
    assert.notEqual(world.fact(`lit-${stopId}`), true);
    const light = world.touch(`lantern-${stopId}`);
    assert.ok(light.some((event) => event.type === 'sound' && event.name === 'lantern'));
    assert.equal(world.fact(`lit-${stopId}`), true);
    const snuff = world.touch(`lantern-${stopId}-off`);
    assert.ok(snuff.some((event) => event.type === 'sound' && event.name === 'shut'));
    assert.equal(world.fact(`lit-${stopId}`), false);
  }
});

await test('detailed drawPlan collects clickable stair and cross-house shortcuts for visited rooms', () => {
  const noop = (): void => {
    /* mock canvas method */
  };
  const ctx = new Proxy(
    {
      measureText: (text: string) => ({ width: text.length * 7 }),
      font: '10px monospace',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      textAlign: 'left',
      textBaseline: 'top',
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop as keyof typeof target];
        return noop;
      },
      set(target, prop, value: unknown) {
        (target as Record<string | symbol, unknown>)[prop] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;

  let shortcuts: readonly PlanShortcutRect[] = [];
  drawPlan(
    ctx,
    [10, 10, 520, 210],
    'gate',
    0,
    new Set(['street', 'boxstairs', 'landing', 'gate', 'alley']),
    {
      plan: 'one',
      detailed: true,
      crossLabels: { gate: 'H2', alley: 'H1' },
      onShortcuts: (list) => {
        shortcuts = list;
      },
    },
  );
  assert.ok(
    shortcuts.some(
      (one) =>
        one.kind === 'stair' &&
        one.roomId === 'boxstairs' &&
        one.targetPlan === 'one-up' &&
        one.w > 0 &&
        one.h > 0,
    ),
    'expected stair shortcut on boxstairs from one -> one-up',
  );
  assert.ok(
    shortcuts.some(
      (one) =>
        one.kind === 'house' &&
        one.roomId === 'gate' &&
        one.targetPlan === 'two' &&
        one.w > 0 &&
        one.h > 0,
    ),
    'expected cross-house shortcut on gate from one -> two',
  );
});

await test('compass orientation matches every doorway bearing and pans smoothly clockwise across every ring', () => {
  const angleDiff = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const full = Math.PI * 2;

  for (const stop of RAW_STOPS) {
    if (!('ring' in stop)) continue;
    const herePlan = planOf(stop.id);
    const hereRoom = roomOf(stop.id);
    for (const way of stop.ways) {
      if (roomOf(way.to) === hereRoom || planOf(way.to) !== herePlan) continue;
      const err = Math.abs(angleDiff(facing(stop.id, way.u), doorwayBearing(stop.id, way.to)));
      assert.ok(
        err < 1e-3,
        `${stop.id} -> ${way.to} (u=${String(way.u)}) compass error ${String((err * 180) / Math.PI)}°`,
      );
    }
    let totalStep = 0;
    for (let k = 0; k < 360; k++) {
      const a0 = facing(stop.id, k / 360);
      const a1 = facing(stop.id, ((k + 1) % 360) / 360);
      const step = (((a1 - a0) % full) + full) % full;
      assert.ok(
        step > 0 && step < Math.PI / 6,
        `${stop.id} non-clockwise or discontinuous step at k=${String(k)}: ${String(step)}`,
      );
      totalStep += step;
    }
    assert.ok(
      Math.abs(totalStep - full) < 1e-3,
      `${stop.id} total sweep ${String(totalStep)} !== 2π`,
    );
  }

  // Exact cardinal directions in the brazier room
  assert.ok(Math.abs(angleDiff(facing('brazier', 0.258), Math.PI / 2)) < 1e-3);
  assert.ok(Math.abs(angleDiff(facing('brazier', 0.595), Math.PI)) < 1e-3);
  assert.ok(Math.abs(angleDiff(facing('brazier', 0.785), 0)) < 1e-3);

  for (const id of ['street']) {
    const stop = RAW_STOPS.find((one) => one.id === id);
    assert.ok(stop, `missing stop ${id}`);
    const herePlan = planOf(stop.id);
    const hereRoom = roomOf(stop.id);
    const forward = stop.ways.filter(
      (way) => !('back' in way) && roomOf(way.to) !== hereRoom && planOf(way.to) === herePlan,
    );
    const tol = forward.length === 1 ? 1e-3 : (20 * Math.PI) / 180;
    for (const way of forward) {
      const err = Math.abs(angleDiff(facing(stop.id, way.u), doorwayBearing(stop.id, way.to)));
      assert.ok(
        err < tol,
        `non-ring ${stop.id} -> ${way.to} compass error ${String((err * 180) / Math.PI)}°`,
      );
    }
  }
});

await test('ringUForHeading round-trips ring headings and cross-room ring transitions face forward', () => {
  const angleDiff = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  assert.equal(ringUForHeading('loft', 0), undefined);
  assert.equal(ringUForHeading('slant', 0), undefined);
  let anchored = 0;
  for (const stop of RAW_STOPS) {
    if (!('ring' in stop) || stop.id === 'loft' || stop.id === 'slant') continue;
    anchored++;
    for (let k = 0; k < 24; k++) {
      const heading = (k / 24) * Math.PI * 2;
      const u = ringUForHeading(stop.id, heading);
      assert.ok(u !== undefined, `missing ringUForHeading for ${stop.id}`);
      const roundTrip = facing(stop.id, u);
      const err = Math.abs(angleDiff(roundTrip, heading));
      assert.ok(
        err < 1e-3,
        `${stop.id} round-trip heading error ${String((err * 180) / Math.PI)}°`,
      );
    }
  }
  assert.equal(anchored, 30);

  for (const [fromId, toId] of [
    ['boxstairs', 'brazier'],
    ['brazier', 'front'],
    ['front', 'brazier'],
    ['entrance', 'front'],
    ['front', 'entrance'],
    ['upperhall', 'landing'],
    ['steps', 'courtyard'],
    ['bkitchen', 'cabinet'],
    ['great', 'eightmat'],
    ['sixmat', 'eightmat'],
    ['bveranda', 'great'],
    ['bcourt', 'sixmat'],
    ['garden', 'detached'],
    ['wellcourt', 'kitchen'],
    ['bkitchen', 'entry'],
    ['great', 'bveranda'],
    ['great', 'altar'],
    ['bveranda', 'flowerwin'],
    ['great', 'flowerwin'],
    ['hanging', 'flowerwin'],
    ['wellcourt', 'backroom'],
    ['backroom', 'wellcourt'],
    ['storehouse', 'garden'],
    ['garden', 'storehouse'],
    ['bkitchen', 'sixmat'],
    ['sixmat', 'bkitchen'],
    ['cabinet', 'eightmat'],
    ['darkpass', 'eightmat'],
    ['bveranda', 'hanging'],
    ['flowerwin', 'hanging'],
    ['darkpass', 'hanging'],
  ] as const) {
    const place = WORLD.places.find((one) => one.id === fromId);
    assert.ok(place, `missing place ${fromId}`);
    const way = place.hotspots.find(
      (one) => one.act[0] !== undefined && 'go' in one.act[0] && one.act[0].go === toId,
    );
    assert.ok(way, `missing way ${fromId} -> ${toId}`);
    const effect = way.act[0];
    assert.ok(effect && 'go' in effect);
    const arrU = effect.facing ?? 0.25;
    const err = Math.abs(angleDiff(facing(toId, arrU), doorwayBearing(fromId, toId)));
    assert.ok(
      err <= (25 * Math.PI) / 180,
      `${fromId} -> ${toId} arrival heading error ${String((err * 180) / Math.PI)}°`,
    );
  }
});

await test('natural return navigation auto-opens front-doors from brazier', () => {
  const directFront = createWorld(WORLD);
  directFront.restore({ ...directFront.snapshot(), at: 'front' });
  assert.notEqual(directFront.fact('front-doors'), true);

  const world = createWorld(WORLD);
  assert.ok(world.restore({ ...world.snapshot(), at: 'brazier' }));
  const brazier = WORLD.places.find((one) => one.id === 'brazier');
  assert.ok(brazier);
  const toFront = brazier.hotspots.find(
    (one) => one.act[0] !== undefined && 'go' in one.act[0] && one.act[0].go === 'front',
  );
  assert.ok(toFront);
  world.touch(toFront.id);
  assert.equal(world.state.at, 'front');
  assert.equal(world.fact('front-doors'), true);
  assert.ok(
    world
      .hotspots()
      .some((one) => one.act[0] !== undefined && 'go' in one.act[0] && one.act[0].go === 'brazier'),
    'front -> brazier must remain open immediately after entering from brazier',
  );
});

await test('every visible doorway fits default landscape viewports and front<->upperhall stairs align across world and plan', () => {
  const pictures: Readonly<Record<string, string>> = PICTURES;
  const webpSize = (dataUri: string): readonly [number, number] => {
    const base64 = dataUri.split(',')[1];
    assert.ok(base64 !== undefined && base64.length > 0, 'missing WebP base64 payload');
    const buf = Buffer.from(base64, 'base64');
    const tag = buf.toString('ascii', 12, 16);
    if (tag === 'VP8L') {
      const bits = buf.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
    }
    if (tag === 'VP8X') {
      return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
    }
    return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  };

  for (const stop of RAW_STOPS) {
    const uri = pictures[stop.id];
    assert.ok(uri !== undefined, `missing picture for ${stop.id}`);
    const [w, h] = webpSize(uri);
    const isRing = 'ring' in stop;
    for (const way of stop.ways) {
      const isFloorBack = 'back' in way && !isRing && way.v >= 0.85;
      if (isFloorBack) continue;
      for (const aspect of [2.16, 2.8] as const) {
        if (isRing) {
          const lens = ringLens(w, h);
          const fit = fitRing(lens, aspect);
          const halfV = (fit.tanV / lens) * 0.5;
          assert.ok(
            way.v >= 0.5 - halfV && way.v <= 0.5 + halfV,
            `${stop.id} -> ${way.to} v=${String(way.v)} clipped at ${String(aspect)}:1 [${String(0.5 - halfV)}, ${String(0.5 + halfV)}]`,
          );
        } else {
          const lens = lensOf(stop.fov, w, h);
          const fit = fitView(lens, aspect);
          const halfU = (fit.tanH / lens[0]) * 0.5;
          const halfV = (fit.tanV / lens[1]) * 0.5;
          assert.ok(
            way.u >= 0.5 - halfU && way.u <= 0.5 + halfU,
            `${stop.id} -> ${way.to} u=${String(way.u)} clipped at ${String(aspect)}:1`,
          );
          assert.ok(
            way.v >= 0.5 - halfV && way.v <= 0.5 + halfV,
            `${stop.id} -> ${way.to} v=${String(way.v)} clipped at ${String(aspect)}:1 [${String(0.5 - halfV)}, ${String(0.5 + halfV)}]`,
          );
        }
      }
    }
  }

  assert.equal(canWalkDirectly('front', 'upperhall'), true);
  assert.equal(canWalkDirectly('upperhall', 'front'), true);
  const findRawWay = (fromId: string, toId: string): { u: number; v: number } => {
    const stop = RAW_STOPS.find((one) => one.id === fromId);
    assert.ok(stop, `missing raw stop ${fromId}`);
    const way = stop.ways.find((one) => one.to === toId);
    assert.ok(way, `missing raw way ${fromId} -> ${toId}`);
    return way;
  };
  findRawWay('front', 'upperhall');
  findRawWay('upperhall', 'front');
  assert.ok(Math.abs(findRawWay('sixmat', 'eightmat').u - 0.815) < 1e-4);
  assert.ok(findRawWay('slant', 'cabinet').v < 0.8);

  const noop = (): void => {
    /* mock canvas method */
  };
  const ctx = new Proxy(
    {
      measureText: (text: string) => ({ width: text.length * 7 }),
      font: '10px monospace',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      textAlign: 'left',
      textBaseline: 'top',
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop as keyof typeof target];
        return noop;
      },
      set(target, prop, value: unknown) {
        (target as Record<string | symbol, unknown>)[prop] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;

  const seen = new Set(['front', 'upperhall']);
  let oneShortcuts: readonly PlanShortcutRect[] = [];
  drawPlan(ctx, [10, 10, 520, 210], 'front', 0, seen, {
    plan: 'one',
    detailed: true,
    onShortcuts: (list) => {
      oneShortcuts = list;
    },
  });
  assert.ok(
    oneShortcuts.some(
      (one) => one.kind === 'stair' && one.roomId === 'front' && one.targetPlan === 'one-up',
    ),
    'expected stair shortcut on front from one -> one-up',
  );
  let upShortcuts: readonly PlanShortcutRect[] = [];
  drawPlan(ctx, [10, 10, 520, 210], 'upperhall', 0, seen, {
    plan: 'one-up',
    detailed: true,
    onShortcuts: (list) => {
      upShortcuts = list;
    },
  });
  assert.ok(
    upShortcuts.some(
      (one) => one.kind === 'stair' && one.roomId === 'upperhall' && one.targetPlan === 'one',
    ),
    'expected stair shortcut on upperhall from one-up -> one',
  );
});

await test('wellcourt compass headings space exits evenly with zero doorways visible facing due east', () => {
  const angleDiff = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const ringDelta = (a: number, b: number): number => Math.abs(((a - b + 1.5) % 1) - 0.5);
  const eastU = ringUForHeading('wellcourt', Math.PI / 2);
  assert.ok(eastU !== undefined);
  assert.ok(Math.abs(angleDiff(facing('wellcourt', eastU), Math.PI / 2)) < 1e-3);

  const wellStop = RAW_STOPS.find((one) => one.id === 'wellcourt');
  assert.ok(wellStop);
  const exits = wellStop.ways
    .filter((way) => roomOf(way.to) !== 'wellcourt' && planOf(way.to) === planOf('wellcourt'))
    .map((way) => ({
      to: way.to,
      u: way.u,
      deg: ((((doorwayBearing('wellcourt', way.to) * 180) / Math.PI) % 360) + 360) % 360,
    }))
    .sort((a, b) => a.u - b.u);

  for (const exit of exits) {
    assert.ok(
      ringDelta(eastU, exit.u) >= 0.2,
      `wellcourt east facing u=${String(eastU)} is too close to ${exit.to} at u=${String(exit.u)}`,
    );
  }
  for (let i = 0; i < exits.length; i++) {
    const a = exits[i];
    const b = exits[(i + 1) % exits.length];
    assert.ok(a && b);
    const du = (b.u - a.u + 1) % 1 || 1;
    const da = (b.deg - a.deg + 360) % 360 || 360;
    const rate = da / (du * 360);
    assert.ok(
      rate <= 1.4,
      `wellcourt interval ${a.to}->${b.to} compass distortion rate ${String(rate)} > 1.4`,
    );
  }
});

await test('new alcove and chest close-ups connect sequentially, open/close cleanly, and record one journal note each', () => {
  const cases = [
    ['brazier', 'brazieralcove', 'alcove-shrine'],
    ['brazier', 'brazierchest', 'brazier-chest-drawer'],
    ['bkitchen', 'bkitchentansu', 'bkitchen-tansu-door'],
    ['loft', 'lofttrunk', 'loft-trunk-lid'],
  ] as const;

  for (const [parentId, closeId, factId] of cases) {
    assert.equal(roomOf(closeId), parentId, `${closeId} maps to ${parentId}`);
    assert.equal(canWalkDirectly(parentId, closeId), true);
    assert.ok((DETAILS.get(closeId)?.length ?? 0) >= 5, `${closeId} should have >= 5 DETAILS`);

    const world = createWorld(WORLD);
    assert.ok(world.restore({ ...world.snapshot(), at: parentId }));
    const enter = world
      .hotspots()
      .find((h) => h.act.some((effect) => 'go' in effect && effect.go === closeId));
    assert.ok(enter, `missing way ${parentId} -> ${closeId}`);
    world.touch(enter.id);
    assert.equal(world.state.at, closeId);

    const beforeNotes = world.state.notes.length;
    const openEvents = world.touch(`part-${factId}`);
    assert.equal(world.fact(factId), true);
    assert.ok(
      openEvents.some((e) => e.type === 'noted'),
      `${closeId} writes journal note`,
    );
    assert.equal(world.state.notes.length, beforeNotes + 1);

    const shut = world.hotspots().find((h) => h.id.startsWith(`part-${factId}-shut`));
    assert.ok(shut, `expected close hotspot on ${closeId}`);
    world.touch(shut.id);
    assert.equal(world.fact(factId), false);

    world.touch(`part-${factId}`);
    assert.equal(world.state.notes.length, beforeNotes + 1, 'note written only once');

    const back = world
      .hotspots()
      .find((h) => h.kind === 'back' && h.act.some((e) => 'go' in e && e.go === parentId));
    assert.ok(back, `missing back way ${closeId} -> ${parentId}`);
    world.touch(back.id);
    assert.equal(world.state.at, parentId);
  }
});

await test('picked-up items and lit incense wire passive WalkParts without spawning Open/Close hotspots', () => {
  const opened = OPENED as Readonly<Record<string, string>>;
  const expectPassive = (stopId: string, placeId: string, factIds: readonly string[]): void => {
    const stop = STOPS.find((one) => one.id === stopId);
    assert.ok(stop, `missing stop ${stopId}`);
    const partIds = new Set((stop.parts ?? []).map((part) => part.id));
    for (const factId of factIds) {
      assert.ok(partIds.has(factId), `expected passive part ${factId} on ${stopId}`);
    }
    const rawStop = RAW_STOPS.find((one) => one.id === stopId);
    assert.ok(rawStop && 'parts' in rawStop, `missing raw parts on ${stopId}`);
    for (const part of rawStop.parts as readonly {
      id: string;
      sheet: string;
      passive?: boolean;
    }[]) {
      if (factIds.includes(part.id)) {
        assert.equal(part.passive, true, `${stopId}.${part.id} should be passive`);
        assert.ok(opened[part.sheet] !== undefined, `missing OPENED image ${part.sheet}`);
      }
    }
    const place = WORLD.places.find((one) => one.id === placeId);
    assert.ok(place, `missing place ${placeId}`);
    for (const factId of factIds) {
      assert.equal(
        place.hotspots.some((h) => h.id === `part-${factId}` || h.id.startsWith(`part-${factId}-`)),
        false,
        `passive part ${factId} should not spawn Open/Close hotspot on ${placeId}`,
      );
    }
  };

  expectPassive('boxdrawers', 'boxdrawers', ['took-drawer-key', 'took-incense']);
  expectPassive('kamidana-open', 'kamidana', ['took-shrine-seal']);
  expectPassive('kitchenjars', 'kitchenjars', ['took-storehouse-key']);
  expectPassive('altarclose', 'altarclose', ['incense-lit']);
});

await test('expanded LANTERNS and DETAILS cover 14 lamps and 165+ non-overlapping tactile objects', () => {
  assert.equal(Object.keys(LANTERNS).length, 14);
  for (const [stopId, spec] of Object.entries(LANTERNS)) {
    const stop = STOPS.find((one) => one.id === stopId);
    assert.ok(stop, `missing lantern stop ${stopId}`);
    assert.ok(
      stop.lamps?.[spec.index] !== undefined,
      `missing lamp[${String(spec.index)}] on ${stopId}`,
    );
  }

  const validSounds = new Set(['wood', 'stone', 'cloth', 'metal', 'ceramic', 'water']);
  let count = 0;
  for (const [stopId, details] of DETAILS) {
    const stop = STOPS.find((one) => one.id === stopId);
    assert.ok(stop, `unknown DETAILS stop ${stopId}`);
    const seenCoords = new Set<string>();
    for (const detail of details) {
      count++;
      assert.ok(validSounds.has(detail.sound), `invalid sound ${detail.sound} on ${stopId}`);
      const key = `${detail.u.toFixed(4)},${detail.v.toFixed(4)}`;
      assert.equal(seenCoords.has(key), false, `duplicate detail coordinate ${key} on ${stopId}`);
      seenCoords.add(key);
      for (const sway of stop.sways ?? []) {
        assert.ok(
          Math.hypot(detail.u - sway.u, detail.v - sway.v) >= 0.015,
          `detail (${key}) on ${stopId} collides with sway`,
        );
      }
    }
  }
  assert.ok(count >= 165, `expected at least 165 DETAILS entries, got ${String(count)}`);
  assert.equal(TOTAL, 64);
});

await test('House 1 mode counts 33 House 1 finds and keeps gate -> alley closed until switching to Full house', () => {
  assert.equal(HOUSE_ONE_TOTAL, 33);
  assert.equal(isHouseOne('street'), true);
  assert.equal(isHouseOne('gate'), true);
  assert.equal(isHouseOne('loft'), true);
  assert.equal(isHouseOne('brazieralcove'), true);
  assert.equal(isHouseOne('alley'), false);
  assert.equal(isHouseOne('altar'), false);
  assert.equal(isHouseOne('tea'), false);

  const world = createWorld(WORLD);
  assert.ok(world.restore({ ...world.snapshot(), at: 'gate', facts: { 'gate-open': true } }));
  const hasAlley = (): boolean =>
    world.hotspots().some((h) => h.act.some((e) => 'go' in e && e.go === 'alley'));

  assert.equal(hasAlley(), true, 'full mode shows alley crossing once gate-open is true');
  world.set('scope-house1', true);
  assert.equal(hasAlley(), false, 'House 1 mode hides alley crossing even when gate-open is true');
  world.set('scope-house1', false);
  assert.equal(hasAlley(), true, 'returning to Full house re-opens alley crossing immediately');
});

await test('storehouse ledger avoids verbatim code spoilers and drawPlan accepts puzzleRooms', () => {
  const storehouse = WORLD.places.find((one) => one.id === 'storehouse');
  assert.ok(storehouse);
  const ledger = storehouse.hotspots.find((one) => one.id === 'storehouse-ledger');
  assert.ok(ledger);
  const noteEffect = ledger.act.find((effect) => 'note' in effect);
  assert.ok(noteEffect && 'note' in noteEffect);
  assert.equal(noteEffect.note.includes('4-2-7'), false, 'ledger should not spoil box code digits');
  assert.equal(
    noteEffect.note.includes('three pine birds'),
    false,
    'ledger should not spoil literal shrine count',
  );
  assert.equal(
    noteEffect.note.includes('one empty peg'),
    false,
    'ledger should not spoil literal empty peg count',
  );

  // verify drawPlan draws both puzzleRooms (diamond) and pendingRooms (dot) without throwing
  const calls: string[] = [];
  const fakeCtx = new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop === 'string') {
          if (prop === 'measureText') return (text: string) => ({ width: text.length * 6 });
          return () => {
            calls.push(prop);
          };
        }
        return undefined;
      },
      set() {
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  drawPlan(fakeCtx, [0, 0, 560, 220], 'boxstairs', 0, new Set(['street', 'boxstairs', 'front']), {
    plan: 'one',
    detailed: true,
    puzzleRooms: new Set(['boxstairs']),
    pendingRooms: new Set(['front']),
  });
  assert.ok(calls.includes('closePath'), 'diamond marker draws a closed diamond path');
});

await test('clear-tea preserves tea-completed, locked hints avoid spoilers, and visitor arrow draws above labels', () => {
  const world = createWorld(WORLD);
  assert.ok(world.restore({ ...world.snapshot(), at: 'hearthclose', facts: {} }));
  world.touch('claim-tea');
  assert.equal(world.fact('tea-prepared'), true);
  assert.equal(world.fact('tea-completed'), true);
  world.touch('clear-tea');
  assert.equal(world.fact('tea-prepared'), false);
  assert.equal(
    world.fact('tea-completed'),
    true,
    'tidying the tea set must keep tea-completed true',
  );

  const gate = WORLD.places.find((one) => one.id === 'gate');
  const gateLatch = gate?.hotspots.find((one) => one.id === 'gate-latch');
  const gateLocked = gateLatch?.locked?.find((e) => 'say' in e);
  assert.ok(gateLocked && 'say' in gateLocked);
  assert.equal(gateLocked.say.includes('stair drawers'), false);

  const altar = WORLD.places.find((one) => one.id === 'altar');
  const altarSeal = altar?.hotspots.find((one) => one.id === 'puzzle-seal');
  const altarText = JSON.stringify(altarSeal?.act ?? []);
  assert.equal(altarText.includes('household shrine'), false);
  assert.equal(altarText.includes('lattice house across the alley'), false);

  // ensure detailed drawPlan paints visitor arrowhead AFTER room text labels
  const ops: string[] = [];
  const fakeCtx = new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop === 'string') {
          if (prop === 'measureText') return (text: string) => ({ width: text.length * 6 });
          return (...args: unknown[]) => {
            if (prop === 'fillText' && String(args[0]).includes('Box-')) ops.push('label');
            if (prop === 'fillText' && args[0] === 'N') ops.push('compass');
            if (prop === 'closePath') ops.push('closePath');
          };
        }
        return undefined;
      },
      set() {
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  drawPlan(fakeCtx, [0, 0, 560, 220], 'boxstairs', 0, new Set(['street', 'boxstairs']), {
    plan: 'one',
    detailed: true,
    label: (id) => (id === 'boxstairs' ? 'Box-stair room' : id),
  });
  const labelIdx = ops.indexOf('label');
  const compassIdx = ops.indexOf('compass');
  const visitorBetween = ops.slice(labelIdx + 1, compassIdx).includes('closePath');
  assert.ok(labelIdx >= 0 && compassIdx > labelIdx && visitorBetween);
});
