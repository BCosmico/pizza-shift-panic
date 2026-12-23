import assert from 'node:assert/strict';
import test from 'node:test';
import { BRIDGE_CLEAR_POINTS, createRun, deliverySecondsLeft, retryRun, riderHeight, step, TOP_SPEED, WIPEOUT_PENALTY } from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import {
  BAY_SCORE_END, clamp, collapseTarget, eventTarget, FLOOD_SPEED, floodDeck, helicopterFlight, helicopterPose, HELI_DROP, HELI_LAND, makeCourse, MEGA_EVENTS, megaEvent, roadWidth, setEventPool, setEventStart, STEP, TRACK_END,
} from '../src/stage.ts';
import type { MegaEvent } from '../src/stage.ts';
import { eventsOf, seedForPlan, seedWithEvent } from './seeds.ts';

// Hand-picked seeds assume the event sits in the opening; pin it there for this file.
setEventStart(0);

const SEEDS = Array.from({ length: 300 }, (_, seed) => seed);
const SPEEDS = [TOP_SPEED, 56];
const sections = [0, 3];

function setup(seed: number, section: number, speed: number) {
  const run = createRun('run', seed);
  if (section) {
    // Enter the course through the connector so the distance wrap is part of the scenario.
    const previous = makeCourse(section - 1, seed);
    Object.assign(run, {
      section: section - 1, deliveries: section, course: previous, distance: TRACK_END - 0.1,
      hazardAges: previous.hazards.map(() => -1), hazardGaps: previous.hazards.map(() => Infinity),
    });
  }
  Object.assign(run, { speed, boostSpeed: speed, boost: speed > TOP_SPEED ? 10 : 0, charge: 0 });
  return run;
}

function ride(run: Run, aim: (run: Run) => number, until = 215, observe?: (run: Run) => void) {
  const cues: Cue[] = [];
  let wrapped = run.section === 0 && run.distance < 5;
  while (run.phase === 'run' && (run.distance < until || !wrapped)) {
    const section = run.section;
    step(run, { steer: clamp((aim(run) - run.offset) * 2, -1, 1) }, cue => cues.push(cue));
    wrapped ||= run.section !== section || run.distance < 500;
    observe?.(run);
  }
  return cues;
}

const follow = (run: Run) => eventTarget(run.course, run.distance)?.offset ?? 0;

test('mega events are deterministic and each course carries exactly one', () => {
  for (const seed of [0, 1, 9, 1250, 0xffffffff]) {
    for (let section = 0; section <= 40; section++) {
      const course = makeCourse(section, seed);
      assert.equal(course.event, megaEvent(section, seed));
      assert.equal(megaEvent(section, seed), megaEvent(section, seed));
      assert.ok(MEGA_EVENTS.includes(course.event));
      assert.deepEqual(eventsOf(course), [course.event]);
      assert.deepEqual(course.flood, makeCourse(section, seed).flood);
      assert.deepEqual(course.helicopter, makeCourse(section, seed).helicopter);
    }
  }
});

test('consecutive deliveries never share an event, across seeds and sections 0 to 40', () => {
  for (const seed of SEEDS) {
    for (let section = 1; section <= 40; section++) {
      assert.notEqual(megaEvent(section, seed), megaEvent(section - 1, seed), `seed ${seed}, section ${section}`);
    }
  }
});

test('every event can open the shift and the draw is roughly uniform', () => {
  const first = new Map<MegaEvent, number>();
  const later = new Map<MegaEvent, number>();
  const total = 4000;
  const probability = 1 / MEGA_EVENTS.length;
  const expected = total * probability;
  const tolerance = 5 * Math.sqrt(expected * (1 - probability));
  for (let seed = 0; seed < total; seed++) {
    first.set(megaEvent(0, seed), (first.get(megaEvent(0, seed)) ?? 0) + 1);
    later.set(megaEvent(7, seed), (later.get(megaEvent(7, seed)) ?? 0) + 1);
  }
  for (const kind of MEGA_EVENTS) {
    const firstCount = first.get(kind) ?? 0;
    const laterCount = later.get(kind) ?? 0;
    assert.ok(Math.abs(firstCount - expected) <= tolerance, `delivery 1 ${kind}: ${firstCount}`);
    assert.ok(Math.abs(laterCount - expected) <= tolerance, `delivery 8 ${kind}: ${laterCount}`);
    assert.equal(makeCourse(0, seedWithEvent(kind)).event, kind);
  }
});

test('flood and helicopter courses clear the opening stretch and keep the geometry on the road', () => {
  for (const seed of SEEDS.slice(0, 80)) {
    for (const section of [0, 1, 2, 5, 9]) {
      const course = makeCourse(section, seed);
      const { flood, helicopter } = course;
      if (!flood && !helicopter) continue;
      assert.ok(course.hazards.every((hazard) => hazard.distance > 222), `seed ${seed}, section ${section}`);
      assert.ok(course.ramps.every((ramp) => ramp.lip > 222 || ramp === course.collapse?.ramp));
      if (flood) {
        const { scaffold, water, jets, debris } = flood;
        assert.ok(flood.warning < flood.surge && flood.surge < scaffold.start && scaffold.start < water.start);
        assert.ok(water.end < scaffold.end && scaffold.end < 222 && scaffold.start < scaffold.top && scaffold.top < scaffold.descent);
        assert.equal(Math.sign(scaffold.offset), flood.side);
        assert.ok(jets.length >= 4 && jets.length <= 6 && jets.every((jet) => jet.distance >= 40 && jet.distance <= 95));
        assert.ok(debris.every((item) => item.distance > water.start && item.distance < water.end));
        for (let distance = scaffold.start; distance < scaffold.end; distance += 2) {
          assert.ok(Math.abs(scaffold.offset) + scaffold.halfWidth < roadWidth(distance, false) - 0.55);
        }
      }
      if (helicopter) {
        const { swings, crash } = helicopter;
        assert.equal(swings.length, 3);
        assert.ok(new Set(swings.map((swing) => swing.side)).size === 2, 'at least one side change');
        swings.forEach((swing, index) => {
          assert.ok(Math.abs(swing.distance - (85 + index * 45)) <= 2.5);
          assert.equal(helicopter.wreck[index].side, swing.side);
          assert.ok(index === 0 || swing.distance - swings[index - 1].distance > 40);
        });
        assert.ok(crash.distance > swings[2].distance && crash.distance < 222);
      }
    }
  }
});

test('the floodDeck rises, holds, falls and stays off the road beside the scaffold', () => {
  const course = makeCourse(0, seedWithEvent('flood'));
  const { scaffold } = course.flood!;
  const on = scaffold.offset;
  assert.equal(floodDeck(course, scaffold.start - 0.1, on), 0);
  assert.equal(floodDeck(course, scaffold.start + 8, on), scaffold.height / 2);
  assert.equal(floodDeck(course, scaffold.top, on), scaffold.height);
  assert.equal(floodDeck(course, (scaffold.top + scaffold.descent) / 2, on), scaffold.height);
  assert.ok(Math.abs(floodDeck(course, scaffold.end - 7, on) - scaffold.height / 2) < 1e-9);
  assert.equal(floodDeck(course, scaffold.end + 0.1, on), 0);
  assert.equal(floodDeck(course, 150, on + scaffold.halfWidth + 0.01), 0);
  assert.equal(floodDeck(course, 150, -on), 0);
  assert.equal(floodDeck(makeCourse(0, seedWithEvent('truck')), 150, on), 0);
});

for (const section of sections) {
  for (const speed of SPEEDS) {
    test(`Flash Flood is cleared on the scaffold at speed ${speed} on delivery ${section + 1}`, () => {
      for (const seed of [seedWithEvent('flood', section), seedWithEvent('flood', section, 3000)]) {
        const run = setup(seed, section, speed);
        let top = 0;
        const cues = ride(run, follow, 215, () => { top = Math.max(top, riderHeight(run)); });
        const flood = run.course.flood!;
        assert.equal(run.section, section);
        assert.equal(run.hits, 0);
        assert.equal(run.floodOutcome, 'clear');
        assert.deepEqual(cues.filter((cue) => cue.startsWith('flood')), ['floodWarning', 'floodSurge', 'floodClear']);
        assert.equal(run.score, 300);
        assert.ok(top >= flood.scaffold.height - 0.01, `rode at ${top}`);
        assert.equal(run.jumps, 0);
      }
    });

    test(`staying off the scaffold costs exactly one wipeout and drags through the water at speed ${speed} on delivery ${section + 1}`, () => {
      for (const aimAt of [(side: number) => 0, (side: number) => -side * 4.3]) {
        const seed = seedWithEvent('flood', section);
        const run = setup(seed, section, speed);
        const side = makeCourse(section, seed).flood!.side;
        let dragged = 0;
        const cues = ride(run, () => aimAt(side), 215, () => {
          const water = run.course.flood!.water;
          if (run.distance > water.start + 12 && run.distance < water.end && riderHeight(run) === 0) dragged = Math.max(dragged, run.speed);
        });
        assert.equal(run.floodOutcome, 'hit');
        assert.equal(run.hits, 1);
        assert.equal(cues.filter((cue) => cue === 'floodHit').length, 1);
        assert.equal(cues.filter((cue) => cue === 'floodClear').length, 0);
        assert.ok(dragged > 0 && dragged <= FLOOD_SPEED + 1e-9, `dragged at ${dragged}`);
        assert.equal(run.score, 0);
        assert.ok(run.elapsed >= WIPEOUT_PENALTY || section > 0);
      }
    });
  }
}

test('leaving the scaffold sideways drops the rider into the water once without scoring a jump', () => {
  for (const speed of SPEEDS) {
    const seed = seedWithEvent('flood');
    const run = setup(seed, 0, speed);
    const { side, scaffold } = run.course.flood!;
    let peak = 0;
    const cues = ride(run, (rider) => rider.distance > 150 ? -side * 6 : scaffold.offset, 215, () => { peak = Math.max(peak, riderHeight(run)); });
    assert.ok(peak > scaffold.height - 0.1);
    assert.equal(run.floodOutcome, 'hit');
    assert.equal(run.hits, 1);
    assert.equal(run.jumps, 0);
    assert.equal(cues.filter((cue) => cue === 'floodHit').length, 1);
  }
});

test('the container travels with the helicopter and settles on the collision footprint', () => {
  // Seed 9 drags the second cargo exactly onto the kerb of a narrow section, so start the search after it.
  const course = makeCourse(0, seedWithEvent('helicopter', 0, 10));
  const heli = course.helicopter!;
  heli.swings.forEach((swing, index) => {
    const at = (gap: number) => helicopterPose(heli, index, swing.distance + gap);
    let previousZ = -Infinity;
    for (let gap = -90; gap <= HELI_DROP; gap += 0.25) {
      const pose = at(gap);
      assert.ok(pose.offset * swing.side >= 3.2 - 1e-9 && pose.offset * swing.side < 3.6, `gap ${gap}: ${pose.offset}`);
      assert.ok(pose.cargoDistance > previousZ && pose.cargoDistance < swing.distance);
      assert.ok(Math.abs(pose.heliDistance - pose.cargoDistance - 4) < 1e-9);
      previousZ = pose.cargoDistance;
      assert.ok(pose.height > 5, `gap ${gap}: ${pose.height}`);
    }
    // The drop is straight down: the lateral position stays in the lane while the height only falls.
    let previous = at(HELI_DROP).height;
    for (let gap = HELI_DROP; gap <= HELI_LAND; gap += 0.25) {
      const pose = at(gap);
      assert.ok(pose.offset * swing.side >= 3.2 - 1e-9 && pose.offset * swing.side < 3.6);
      assert.ok(pose.height <= previous + 1e-9);
      previous = pose.height;
    }
    // On the road through the whole collision window.
    const depth = heli.halfDepth + 0.75;
    for (let gap = HELI_LAND; gap <= depth; gap += 0.25) {
      const pose = at(gap);
      assert.equal(pose.cargoDistance, swing.distance);
      assert.ok(Math.abs(pose.offset - swing.side * 3.2) < 1e-9 && pose.height < 0.1, `gap ${gap}`);
    }
    // Afterwards it is dragged off the road on the same side and lifted clear.
    const after = at(12);
    assert.ok(after.offset * swing.side > roadWidth(swing.distance) && after.height > 4);
  });
});

test('the helicopter and load move continuously between drops and line up 24 m ahead', () => {
  for (const section of sections) for (const seed of SEEDS) {
    const heli = makeCourse(section, seed).helicopter;
    if (!heli) continue;
    let prev = helicopterFlight(heli, 4);
    for (let d = 4.25; d <= heli.crash.distance - 10; d += 0.25) {
      const pose = helicopterFlight(heli, d);
      for (const key of ['cargoDistance', 'heliDistance'] as const) {
        assert.ok(pose[key] >= prev[key] && pose[key] - prev[key] < 2, key + ' at ' + d);
      }
      assert.ok(Math.abs(pose.offset - prev.offset) < 1);
      assert.ok(Math.abs(pose.height - prev.height) < 0.5);
      heli.swings.forEach((swing, index) => {
        if (d >= swing.distance - 24 && d <= swing.distance + 2.5)
          assert.deepEqual(pose, helicopterPose(heli, index, d));
      });
      prev = pose;
    }
  }
});

test('eventTarget keeps the collapse guidance and covers flood and helicopter lanes', () => {
  assert.equal(collapseTarget, eventTarget);
  const flood = makeCourse(0, seedWithEvent('flood'));
  assert.deepEqual(eventTarget(flood, 10), { offset: flood.flood!.scaffold.offset, jump: false });
  assert.equal(eventTarget(flood, flood.flood!.scaffold.end), undefined);
  const heli = makeCourse(0, seedWithEvent('helicopter')).helicopter!;
  const course = makeCourse(0, seedWithEvent('helicopter'));
  heli.swings.forEach((swing, index) => {
    const distance = index ? heli.swings[index - 1].distance + 5 : 0;
    assert.deepEqual(eventTarget(course, distance), { offset: -swing.side * 3.6, jump: false });
  });
  assert.equal(eventTarget(course, heli.swings[2].distance + 3), undefined);
  assert.equal(eventTarget(makeCourse(0, seedWithEvent('truck')), 10), undefined);
  const collapse = makeCourse(0, seedWithEvent('collapse'));
  assert.equal(eventTarget(collapse, 10)!.offset, collapse.collapse!.breaks[0].safe * 3.5);
  assert.equal(eventTarget(collapse, collapse.collapse!.breaks[1].end + 1)!.jump, true);
});

for (const section of sections) {
  for (const speed of SPEEDS) {
    test(`the helicopter swings are dodged by switching lanes at speed ${speed} on delivery ${section + 1}`, () => {
      const sides = new Set<number>();
      for (const seed of [seedWithEvent('helicopter', section), seedWithEvent('helicopter', section, 3000), seedWithEvent('helicopter', section, 6000)]) {
        const run = setup(seed, section, speed);
        makeCourse(section, seed).helicopter!.swings.forEach((swing) => sides.add(swing.side));
        const cues = ride(run, follow);
        assert.equal(run.section, section);
        assert.equal(run.hits, 0);
        assert.equal(run.heliOutcome, 'clear');
        assert.equal(run.score, 300);
        assert.deepEqual(cues.filter((cue) => cue.startsWith('heli')),
          ['heliWarning', 'heliSwing', 'heliSwing', 'heliSwing', 'heliClear', 'heliCrash']);
        assert.equal(cues.filter((cue) => cue === 'heliSwing').length, 3);
      }
      assert.deepEqual([...sides].sort(), [-1, 1]);
    });

    test(`parking in the container lane gets one wipeout per swing at speed ${speed} on delivery ${section + 1}`, () => {
      for (const lane of [-3.6, 3.6]) {
        const seed = seedWithEvent('helicopter', section);
        const run = setup(seed, section, speed);
        const expected = makeCourse(section, seed).helicopter!.swings.filter((swing) => swing.side === Math.sign(lane)).length;
        const cues = ride(run, () => lane);
        assert.equal(run.heliOutcome, expected ? 'hit' : 'clear');
        assert.equal(cues.filter((cue) => cue === 'heliHit').length, expected);
        assert.equal(run.hits, expected);
        assert.equal(cues.filter((cue) => cue === 'heliClear').length, expected ? 0 : 1);
        assert.equal(run.heliHits.size, expected);
      }
    });
  }
}

test('riding down the middle of the street is struck by every swing exactly once', () => {
  const run = setup(seedWithEvent('helicopter'), 0, TOP_SPEED);
  const cues = ride(run, () => 0);
  assert.equal(run.heliOutcome, 'hit');
  assert.equal(cues.filter((cue) => cue === 'heliHit').length, 3);
  assert.equal(run.hits, 3);
});

// Seeds for both bridge sides with a steering-only line from the opening to the bay.
const bridgeRoutes = [
  { section: 0, seed: 6, side: -1 },
  { section: 0, seed: 66, side: 1 },
  { section: 3, seed: 27, side: 1 },
  { section: 3, seed: 60, side: -1 },
];

test('playtest pools skip duplicate entries and need two distinct events', (context) => {
  context.after(() => setEventPool());
  const seed = 1002;
  assert.equal(setEventPool(['bridge', 'bridge']), false);
  assert.equal(megaEvent(1, seed), megaEvent(1, seed, MEGA_EVENTS));
  assert.equal(setEventPool(['bridge', 'bridge', 'truck']), true);
  assert.equal(megaEvent(0, seed), 'bridge');
  assert.equal(megaEvent(1, seed), 'truck');
  assert.equal(megaEvent(2, seed), 'bridge');
});

test('Bridge Opening does not reuse the helicopter lane sequence', () => {
  const matches = Array.from({ length: 32 }, (_, seed) => {
    const bridge = makeCourse(0, seed, undefined, 'bridge').bridge!;
    const helicopter = makeCourse(0, seed, undefined, 'helicopter').helicopter!;
    return bridge.side === helicopter.swings[0]!.side;
  });
  assert.ok(matches.includes(true) && matches.includes(false));
});

for (const speed of SPEEDS) {
  test(`Bridge Opening clears on either side at speed ${speed} and leaves time to deliver`, (context) => {
    setEventPool(['bridge', 'truck']);
    context.after(() => setEventPool());
    for (const { section, seed, side } of bridgeRoutes) {
      const run = setup(seed, section, speed);
      const course = makeCourse(section, seed);
      const bridge = course.bridge!;
      assert.equal(bridge.side, side);
      assert.deepEqual(eventTarget(course, bridge.hinge), { offset: bridge.ramp.offset, jump: true });
      assert.deepEqual(eventTarget(course, bridge.gap.start), { offset: 0, jump: true });
      assert.equal(eventTarget(course, bridge.landing), undefined);

      let gapEntrySpeed: number | undefined;
      const cues = ride(run, follow, 215, () => {
        if (run.section === section && run.distance >= bridge.gap.start && run.distance < bridge.gap.end) {
          gapEntrySpeed ??= run.speed;
          assert.ok(riderHeight(run) > 0, `seed ${seed}: grounded over the canal at ${run.distance}`);
        }
      });
      assert.equal(gapEntrySpeed, speed);
      assert.equal(run.section, section);
      assert.equal(run.hits, 0);
      assert.equal(run.bridgeOutcome, 'clear');
      assert.deepEqual(cues.filter((cue) => cue.startsWith('bridge')), ['bridgeWarning', 'bridgeLift', 'bridgeClear']);
      assert.equal(run.jumps, 1);
      const touchdown = run.touchdown!;
      assert.ok(touchdown.distance >= bridge.receivingDeck.start && touchdown.distance < bridge.receivingDeck.end
        && Math.abs(touchdown.distance - bridge.landing) < 4,
        `seed ${seed}: touchdown at ${touchdown.distance}`);
      assert.ok(Math.abs(touchdown.offset) <= bridge.receivingDeck.halfWidth);
      assert.equal(touchdown.surface, 'metal');
      assert.equal(run.score, Math.round(touchdown.height * 45) + BRIDGE_CLEAR_POINTS);
      assert.equal(run.comboCount, 1);

      const finishCues = ride(run, (rider) => rider.distance > 900 ? rider.course.deliveryOffset : 0, BAY_SCORE_END);
      assert.ok(!finishCues.includes('bridgeClear'));
      assert.equal(run.phase, 'delivery', `seed ${seed}, delivery ${section + 1}`);
      assert.equal(run.deliveries, section + 1);
      assert.equal(run.hits, 0);
      assert.ok(deliverySecondsLeft(run) > 0);
    }
  });

  test(`Bridge Opening falls once from the wrong lane at speed ${speed} and recovers on dry road`, (context) => {
    setEventPool(['bridge', 'truck']);
    context.after(() => setEventPool());
    for (const { section, seed } of bridgeRoutes) {
      const run = setup(seed, section, speed);
      const { ramp, gap, barrier } = makeCourse(section, seed).bridge!;
      let previousElapsed = run.elapsed;
      let previousDistance = run.distance;
      let previousSpeed = run.speed;
      let gateChecked = false;
      let fallDistance: number | undefined;
      let recoveryDistance: number | undefined;
      const cues = ride(run, () => -ramp.offset, 215, () => {
        if (previousDistance < barrier.distance && run.distance >= barrier.distance) {
          assert.ok(run.speed < previousSpeed * 0.7);
          assert.equal(run.hits, 0);
          gateChecked = true;
        }
        if (fallDistance === undefined && run.falling !== undefined) {
          fallDistance = run.distance;
          assert.ok(Math.abs(run.elapsed - previousElapsed - STEP - WIPEOUT_PENALTY) < 1e-8);
        }
        if (fallDistance !== undefined && run.falling === undefined) recoveryDistance ??= run.distance;
        previousElapsed = run.elapsed;
        previousDistance = run.distance;
        previousSpeed = run.speed;
      });
      assert.equal(run.section, section);
      assert.ok(gateChecked);
      assert.ok(fallDistance !== undefined && fallDistance >= gap.start && fallDistance < gap.end);
      assert.equal(recoveryDistance, gap.recover);
      assert.ok(run.distance >= 215);
      assert.equal(run.hits, 1);
      assert.deepEqual(cues.filter((cue) => cue === 'fall' || cue.startsWith('bridge')),
        ['bridgeWarning', 'bridgeLift', 'fall']);
      assert.equal(run.bridgeOutcome, 'miss');
      assert.equal(run.jumps, 0);
      assert.equal(run.score, 0);
    }
  });
}

test('Bridge Opening gives no landing award for a touchdown in the canal', (context) => {
  setEventPool(['bridge', 'truck']);
  context.after(() => setEventPool());
  const { seed, section } = bridgeRoutes[0]!;
  const run = setup(seed, section, TOP_SPEED);
  const { gap } = run.course.bridge!;
  ride(run, follow, gap.start + 5);
  assert.ok(run.airHeight > 0);
  run.airVelocity = -12;
  const cues = ride(run, follow, gap.recover + 5);
  assert.deepEqual(cues.filter(cue => ['land', 'bridgeClear', 'fall'].includes(cue)), ['fall']);
  assert.equal(run.bridgeOutcome, 'miss');
  assert.equal(run.jumps, 0);
  assert.equal(run.score, 0);
  assert.equal(run.hits, 1);
});

test('Bridge Opening gives no clear for an overshoot onto the road beyond the bridge', (context) => {
  setEventPool(['bridge', 'truck']);
  context.after(() => setEventPool());
  const { seed, section } = bridgeRoutes[0]!;
  const run = setup(seed, section, TOP_SPEED);
  const bridge = run.course.bridge!;
  ride(run, follow, bridge.gap.start + 5);
  assert.ok(run.airHeight > 0);
  run.distance = bridge.receivingDeck.end;
  run.airHeight = 0.1;
  run.airVelocity = -12;
  const cues = ride(run, follow, bridge.receivingDeck.end + 4);
  assert.ok(cues.includes('land'));
  assert.ok(!cues.includes('bridgeClear'));
  assert.equal(run.bridgeOutcome, undefined);
  assert.equal(run.touchdown?.surface, 'road');
});

test('Bridge Opening falls if the rider touches down beside the far leaf', (context) => {
  setEventPool(['bridge', 'truck']);
  context.after(() => setEventPool());
  const { seed, section } = bridgeRoutes[0]!;
  const run = setup(seed, section, TOP_SPEED);
  const bridge = run.course.bridge!;
  const approach = ride(run, follow, bridge.gap.start + 1);
  assert.ok(approach.includes('launch'));
  const aim = bridge.ramp.offset + bridge.side * 4;
  const cues = ride(run, () => aim, bridge.receivingDeck.end + 4);
  assert.deepEqual(cues.filter(cue => ['land', 'bridgeClear', 'fall'].includes(cue)), ['fall']);
  assert.equal(run.bridgeOutcome, 'miss');
  assert.equal(run.score, 0);
  assert.equal(run.hits, 1);
});

test('event outcomes reset at the connector and on retry', () => {
  const seed = seedForPlan(['flood', 'helicopter', 'flood']);
  const run = createRun('run', seed);
  Object.assign(run, { distance: TRACK_END - 0.1, deliveries: 1, speed: TOP_SPEED });
  run.floodOutcome = 'hit';
  run.heliOutcome = 'hit';
  run.truckOutcome = 'clear';
  run.heliHits.add(1);
  step(run, { steer: 0 }, () => {});
  assert.equal(run.section, 1);
  assert.equal(run.course.event, 'helicopter');
  assert.equal(run.floodOutcome, undefined);
  assert.equal(run.heliOutcome, undefined);
  assert.equal(run.truckOutcome, undefined);
  assert.equal(run.heliHits.size, 0);

  run.floodOutcome = 'clear';
  run.heliOutcome = 'clear';
  run.heliHits.add(2);
  const retry = retryRun(run, seed);
  assert.equal(retry.floodOutcome, undefined);
  assert.equal(retry.heliOutcome, undefined);
  assert.equal(retry.heliHits.size, 0);
  assert.equal(retry.section, 0);
});

test('a later event course plays the same as delivery one after the connector wraps the distance', () => {
  for (const kind of ['flood', 'helicopter'] as const) {
    const seed = seedWithEvent(kind, 5);
    const run = setup(seed, 5, TOP_SPEED);
    assert.equal(run.section, 4);
    step(run, { steer: 0 }, () => {});
    assert.equal(run.section, 5);
    assert.ok(run.distance < 5);
    assert.equal(run.course.event, kind);
    const cues = ride(run, follow);
    assert.equal(run.hits, 0);
    assert.equal(kind === 'flood' ? run.floodOutcome : run.heliOutcome, 'clear');
    assert.ok(cues.includes(kind === 'flood' ? 'floodClear' : 'heliClear'));
  }
});

test('the crash cue fires once the container lands, six meters past crash.distance', () => {
  for (const speed of SPEEDS) {
    const run = setup(seedWithEvent('helicopter'), 0, speed);
    const { crash } = run.course.helicopter!;
    let at = 0;
    const cues: Cue[] = [];
    while (run.distance < 215) {
      step(run, { steer: clamp((follow(run) - run.offset) * 2, -1, 1) }, (cue) => { cues.push(cue); if (cue === 'heliCrash') at = run.distance; });
    }
    assert.equal(cues.filter((cue) => cue === 'heliCrash').length, 1);
    assert.ok(at >= crash.distance + 6 && at < crash.distance + 6 + 2, `crash cue at ${at}`);
  }
});
