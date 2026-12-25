import assert from 'node:assert/strict';
import test from 'node:test';
import { createCallout } from '../src/callout.ts';
import { CLEAR_TURBO, createRun, landingTurbo, NEAR_TURBO, step, TOP_SPEED } from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import { clamp, CRANE_LANE, CRANE_REACH, eventTarget, freightEvent, freightGap, HELI_CONTACT, HELI_HALF_WIDTH, HELI_LANE, makeCourse, MEGA_EVENTS,
  setEventStart, setSliceTrails, STEP } from '../src/stage.ts';
import type { Course, FreightEvent, Hazard, MegaEvent } from '../src/stage.ts';

setEventStart(0);
setSliceTrails('off');

const SPEEDS = [20, TOP_SPEED, 56];

/** The event alone on a flat, straight road, so every cue comes from it. */
function only(parts: Partial<Course>, at: Partial<Run> = {}) {
  const course = {
    ...makeCourse(0, 1), truck: undefined, collapse: undefined, flood: undefined, helicopter: undefined, bridge: undefined,
    crane: undefined, train: undefined, clouds: undefined, freight: undefined, rooftop: undefined, alley: undefined,
    features: [], hazards: [], ramps: [], pads: [], sand: [], center: () => 0, elevation: () => 0, roadWidth: () => 8.6, ...parts,
  } as unknown as Course;
  return Object.assign(createRun('run', 1), { course, speed: TOP_SPEED, hazardAges: [], hazardGaps: [], hazardSides: [] }, at);
}

/** Rides on the given line at a fixed speed. `line` is the offset at each distance. */
function ride(run: Run, line: (distance: number) => number, end: number, speed = TOP_SPEED) {
  const log: { cue: Cue; distance: number; side: number }[] = [];
  run.offset = line(run.distance);
  while (run.distance < end && run.phase === 'run') {
    run.offset = line(run.distance);
    run.lateral = 0;
    if (!run.impact) run.speed = speed;
    step(run, { steer: 0 }, cue => log.push({ cue, distance: run.distance, side: run.nearMiss?.side ?? 0 }));
  }
  return { log, near: log.filter(entry => entry.cue === 'near') };
}

const event = <K extends 'helicopter' | 'crane' | 'train' | 'truck'>(key: K, kind: MegaEvent, seed = 1) =>
  makeCourse(0, seed, undefined, kind, 0)[key]!;

/** Offset on the open side of the container of `swing`, `gap` metres from its edge. */
const beside = (side: number, gap: number) => side * (HELI_CONTACT - HELI_HALF_WIDTH - gap);

test('each container skimmed is a close call on its side, and the guide lane is not', () => {
  for (const seed of [1, 2, 3, 4]) for (const speed of SPEEDS) {
    const helicopter = event('helicopter', 'helicopter', seed);
    const next = (distance: number) => helicopter.swings.find(swing => distance < swing.distance + 6) ?? helicopter.swings[2];
    const end = helicopter.swings[2].distance + 12;
    const close = only({ helicopter });
    const { near } = ride(close, d => beside(next(d).side, 0.8), end, speed);
    assert.deepEqual(near.map(entry => entry.side), helicopter.swings.map(swing => swing.side), `seed ${seed} at ${speed}`);
    assert.equal(close.hits, 0);
    assert.equal(close.heliOutcome, 'clear');

    const wide = only({ helicopter });
    assert.equal(ride(wide, d => -next(d).side * HELI_LANE, end, speed).near.length, 0);
    assert.equal(wide.heliOutcome, 'clear');
  }
});

test('the container limits: touching is only a hit, and 1.8 m is too far', () => {
  const helicopter = event('helicopter', 'helicopter');
  const [first] = helicopter.swings;
  for (const [gap, nears, hits] of [[0.4, 0, 1], [0.6, 1, 0], [1.7, 1, 0], [1.9, 0, 0]] as const) {
    const run = only({ helicopter });
    assert.equal(ride(run, () => beside(first.side, gap), first.distance + 10).near.length, nears, `gap ${gap}`);
    assert.equal(run.hits, hits, `gap ${gap}`);
  }
});

test('hitting one container does not stop the next from being a close call', () => {
  const helicopter = event('helicopter', 'helicopter');
  const [first, second] = helicopter.swings;
  const run = only({ helicopter });
  const { near } = ride(run, d => d < first.distance + 8 ? first.side * 2 : beside(second.side, 0.8), second.distance + 12);
  assert.equal(run.hits, 1);
  assert.deepEqual(near.map(entry => entry.side), [second.side]);
});

test('each wrecking ball swing skimmed is a close call, and the guide lane is not', () => {
  for (const seed of [1, 2, 3, 4]) for (const speed of SPEEDS) {
    const crane = event('crane', 'wreckingBall', seed);
    const next = (distance: number) => crane.passes.find(pass => distance < pass.distance + 8) ?? crane.passes[1];
    const end = crane.passes[1].distance + 20;
    const close = only({ crane });
    const { near, log } = ride(close, d => next(d).side * (CRANE_REACH - crane.radius - 0.8), end, speed);
    assert.deepEqual(near.map(entry => entry.side), crane.passes.map(pass => pass.side), `seed ${seed} at ${speed}`);
    assert.equal(close.hits, 0);
    assert.equal(log.at(-1)!.cue, 'craneClear');

    const wide = only({ crane });
    assert.equal(ride(wide, d => -next(d).side * CRANE_LANE, end, speed).near.length, 0);
    assert.equal(wide.craneOutcome, 'clear');

    const struck = only({ crane });
    assert.equal(ride(struck, d => next(d).side * CRANE_REACH, end, speed).near.length, 0);
    assert.equal(struck.hits, 1);
  }
});

/** The rider's line `gap` metres from the settled panel nearest the open lane. */
function freightLine(freight: FreightEvent, gap: number) {
  return (distance: number) => {
    const index = Math.max(0, freight.lanes.findIndex(lane => distance < lane.distance + 3));
    const { offset: lane } = freight.lanes[index];
    if (freight.kind === 'gates') return 5.65 - 4.7 / 2 - gap;
    if (freight.kind === 'pullout') return Math.sign(lane) * (0.3 + gap);
    const panel = freight.panels[index];
    return panel.offset + Math.sign(lane - panel.offset) * (panel.width / 2 + gap);
  };
}

test('every freight obstacle can be skimmed once per event, and its lane is not a close call', () => {
  for (const kind of ['gates', 'cargo', 'squeeze', 'pullout'] as const) for (const seed of [1, 2, 3, 4, 5]) for (const speed of SPEEDS) {
    const freight = freightEvent(2, seed, kind)!;
    const label = `${kind} ${seed} at ${speed}`;
    const close = only({ freight }, { distance: 340 });
    const { near, log } = ride(close, freightLine(freight, 0.9), 450, speed);
    assert.equal(near.length, 1, label);
    assert.equal(close.hits, 0, label);
    assert.equal(close.freightOutcome, 'clear', label);
    assert.ok(log.some(entry => entry.cue === 'freightClear'), label);
    const from = kind === 'gates' ? 1 : freight.panels[0].side ?? Math.sign(freight.panels[0].offset);
    assert.equal(near[0].side, from, label);

    const wide = only({ freight }, { distance: 340 });
    assert.equal(ride(wide, d => freight.lanes.find(lane => d < lane.distance + 3)?.offset ?? freight.lanes.at(-1)!.offset, 450, speed).near.length, 0, label);
    assert.equal(wide.freightOutcome, 'clear', label);

    const struck = only({ freight }, { distance: 340 });
    assert.equal(ride(struck, () => freight.panels[0].offset, 450, speed).near.length, 0, label);
    assert.equal(struck.hits, 1, label);
  }
});

test('freight still pays when the wrecking ball waits further along the same road', () => {
  // The crane stands past the freight here, for the squeeze and for the gates.
  for (const start of [496, 609]) for (const kind of ['gates', 'cargo', 'squeeze', 'pullout'] as const) {
    const freight = freightEvent(2, 1, kind)!;
    const crane = makeCourse(0, 1, undefined, 'wreckingBall', start).crane!;
    assert.ok(crane.start > 450);
    const run = only({ freight, crane });
    const { near } = ride(run, freightLine(freight, 0.9), 450);
    assert.equal(near.length, 1, `${kind}, crane at ${crane.start}`);
    assert.equal(run.hits, 0);
  }
});

test('a freight gap is the distance to the footprint, turned with it', () => {
  const panel = { offset: 0, width: 2, height: 3, depth: 10, distance: 0 };
  assert.equal(freightGap(panel, 2, 0), 1);
  assert.equal(freightGap(panel, 0, 0), 0);
  assert.equal(freightGap(panel, 4, 9), 5);
  assert.ok(Math.abs(freightGap({ ...panel, yaw: Math.PI / 2 }, 0, 2) - 1) < 1e-9);
});

test('jumping the truck or train is no close call, and pays its clear with the landing', () => {
  for (const [kind, key] of [['truck', 'truck'], ['train', 'train']] as const) for (const seed of [1, 2, 3]) for (const speed of [TOP_SPEED, 56]) {
    const payload = event(key, kind, seed);
    const { ramp } = payload;
    const run = only({ [key]: key === 'truck' ? { ...payload, cars: [] } : payload, ramps: [ramp] }, { distance: ramp.lip - 30 });
    let paid = 0;
    const cues: Cue[] = [];
    run.offset = ramp.offset;
    while (!run.jumps) {
      run.speed = speed;
      step(run, { steer: 0 }, cue => cues.push(cue));
      if (run.airHeight > 0) assert.equal(run.boost, 0, 'nothing is paid before the touchdown');
      paid += run.boost;
    }
    const label = `${kind} ${seed} at ${speed}: ${cues}`;
    assert.equal(run.hits, 0, label);
    assert.equal(cues.filter(cue => cue === 'near').length, 0, label);
    assert.ok(cues.includes(`${kind}Clear` as Cue), label);
    assert.ok(Math.abs(paid - CLEAR_TURBO - landingTurbo(run.bestJump)) < 1e-9, label);
  }
});

test('being hit by the truck or train is never a close call', () => {
  for (const [kind, key] of [['truck', 'truck'], ['train', 'train']] as const) for (const speed of [TOP_SPEED, 56]) {
    const payload = event(key, kind);
    const run = only({ [key]: key === 'truck' ? { ...payload, cars: [] } : payload, ramps: [payload.ramp] }, { distance: payload.ramp.lip - 30 });
    const { near } = ride(run, () => -payload.ramp.offset, payload.ramp.lip + 60, speed);
    assert.equal(near.length, 0, kind);
    assert.equal(run.hits, 1, kind);
  }
});

test('a skim that also clears its event leaves the sparks on the obstacle\'s side and pays both', () => {
  const helicopter = event('helicopter', 'helicopter');
  const last = helicopter.swings[2];
  const run = only({ helicopter }, { distance: last.distance - 20 });
  const { log } = ride(run, () => beside(last.side, 0.8), last.distance + 2.06);
  assert.deepEqual(log.filter(entry => entry.cue !== 'heliSwing').map(entry => entry.cue), ['heliClear', 'boost', 'near']);
  assert.equal(run.turboGain!.source, 'near');
  assert.equal(run.turboGain!.side, last.side);
  assert.ok(Math.abs(run.boost - CLEAR_TURBO - NEAR_TURBO) < STEP);
});

test('the clear keeps the callout when a close call lands on its tick', () => {
  const award = (points: number, previousTier = 1, tier = 1) => ({ base: points, points, count: 1, previousTier, tier });
  const callout = createCallout();
  callout.show(4, 'heliClear', 'DODGED THE DROP!', false, award(300));
  callout.show(4, 'near', 'CLOSE CALL', false, award(150));
  assert.equal(callout.text, 'DODGED THE DROP! +300');
  callout.show(4.1, 'near', 'CLOSE CALL', false, award(150));
  assert.equal(callout.text, 'CLOSE CALL +150');
  callout.reset();
  callout.show(4, 'heliClear', 'DODGED THE DROP!', false, award(300, 4, 4));
  callout.show(4, 'near', 'CLOSE CALL', false, award(750, 4, 5));
  assert.equal(callout.text, 'PIZZA INFERNO! +750');
  callout.reset();
  callout.show(4, 'near', 'CLOSE CALL', false, award(150));
  callout.show(4, 'near', 'CLOSE CALL', false, award(225, 1, 1.5));
  assert.equal(callout.text, 'CLOSE CALL +225', 'two close calls on one tick show the later one, as before');
});

test('no event is skimmed by following its guide on real roads', () => {
  const guided: Record<string, number> = {};
  for (const kind of MEGA_EVENTS) for (let seed = 0; seed < 8; seed++) {
    const course = { ...makeCourse(0, seed, undefined, kind, 0), hazards: [], pads: [] } as Course;
    const run = Object.assign(createRun('run', seed), { course, hazardAges: [], hazardGaps: [], hazardSides: [] });
    while (run.distance < course.eventSpan.end + 20 && run.phase === 'run') {
      const swing = course.helicopter?.swings.find(s => run.distance < s.distance + 2.1);
      const pass = course.crane?.passes.find(p => run.distance < p.distance + 2.8);
      const aim = course.collapse ? eventTarget(course, run.distance)?.offset ?? 0 : swing ? -swing.side * HELI_LANE : pass ? -pass.side * CRANE_LANE : 0;
      step(run, { steer: clamp((aim - run.offset) * 2, -1, 1) }, cue => {
        if (cue === 'near' && (course.helicopter || course.crane || course.collapse)) guided[kind] = (guided[kind] ?? 0) + 1;
      });
    }
  }
  assert.deepEqual(guided, {});
});

test('riding the edge of each half-road hole is a close call on the hole\'s side; the jump, a fall and the lane are not', () => {
  for (const seed of [1, 2, 3, 4]) for (const speed of SPEEDS) {
    const collapse = makeCourse(0, seed, undefined, 'collapse', 0).collapse!;
    const next = (distance: number) => collapse.breaks.find(gap => distance < gap.end + 2)!;
    const end = collapse.ramp.lip + 60;
    const line = (gap: number) => (distance: number) => next(Math.min(distance, collapse.ramp.lip))?.safe * gap || collapse.ramp.offset;
    const parts = { collapse, ramps: [collapse.ramp] };
    const label = `seed ${seed} at ${speed}`;
    for (const gap of [0.6, 1.7]) {
      const close = only(parts);
      const { near } = ride(close, line(gap), end, speed);
      assert.deepEqual(near.map(entry => entry.side), collapse.breaks.slice(0, 2).map(hole => -hole.safe), `${label}, ${gap} m`);
      near.forEach((entry, i) => assert.ok(entry.distance >= collapse.breaks[i].end, 'paid once past the hole'));
      assert.equal(close.hits, 0, label);
    }
    for (const gap of [1.9, 3.5]) assert.equal(ride(only(parts), line(gap), end, speed).near.length, 0, `${label}, ${gap} m`);
  }
  const collapse = makeCourse(0, 1, undefined, 'collapse', 0).collapse!;
  const [hole] = collapse.breaks;
  const fell = only({ collapse });
  // Along the edge at first, then over it.
  const { near, log } = ride(fell, d => hole.safe * (d < hole.start + 6 ? 1 : 0.2), hole.end + 10);
  assert.ok(log.some(entry => entry.cue === 'fall'));
  assert.equal(near.length, 0);
});

test('the planter in front of a bay is a close call that adds turbo on either side, and traffic there still adds none', () => {
  for (const bay of [-1, 1]) for (const speed of SPEEDS) for (const past of [-1, 1]) {
    const island = { kind: 'island', distance: 895, offset: 2.8 * bay, width: 1.8, length: 4.5 } as Hazard;
    const at = { distance: 880, hazardAges: [-1], hazardGaps: [Infinity], hazardSides: [0] };
    const run = only({ hazards: [island], deliveryOffset: 4 * bay }, { ...at });
    const { near } = ride(run, () => island.offset + past * (island.width + 0.9), 905, speed);
    assert.deepEqual(near.map(entry => entry.side), [-past]);
    assert.ok(run.boost > NEAR_TURBO - 0.3, String(run.boost));
    const wide = only({ hazards: [island] }, { ...at, hazardAges: [-1], hazardGaps: [Infinity], hazardSides: [0] });
    assert.equal(ride(wide, () => island.offset - bay * (island.width + 1.9), 905, speed).near.length, 0);
    const taxi = only({ hazards: [{ ...island, kind: 'taxi' }] }, { ...at, hazardAges: [-1], hazardGaps: [Infinity], hazardSides: [0] });
    assert.equal(ride(taxi, () => island.offset + past * (island.width + 0.9), 905, speed).near.length, 1);
    assert.equal(taxi.boost, 0);
  }
});
