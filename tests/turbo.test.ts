import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLEAR_TURBO, SUPER_SPEED, SUPER_TIME, superTurbo, TURBO_KICK, createRun, landingTurbo, NEAR_TURBO, PAD_TURBO, retryRun, TURBO_SPEED, ROOFTOP_TURBO, SMASH_TURBO, step,
  TOP_SPEED, TURBO_BAY_CUTOFF,
} from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import {
  BAY_MISS_DISTANCE, BAY_SCORE_START, clamp, eventTarget, makeCourse, MEGA_EVENTS, setEventStart, setSliceTrails, STEP,
} from '../src/stage.ts';
import type { Course, Hazard, MegaEvent, Ramp } from '../src/stage.ts';

setEventStart(0);
setSliceTrails('off');

const straight = { steer: 0 };
const near = (actual: number, expected: number, label = '') =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${label} ${actual} is not ${expected}`);

/** Flat, empty road with only the given parts on it. */
function road(parts: Partial<Course> = {}, at: Partial<Run> = {}) {
  const course: Course = {
    ...makeCourse(0, 1), truck: undefined, collapse: undefined, flood: undefined, helicopter: undefined, bridge: undefined,
    crane: undefined, train: undefined, clouds: undefined, freight: undefined, rooftop: undefined, alley: undefined,
    sliceTrail: undefined, features: [], hazards: [], ramps: [], pads: [], sand: [], center: () => 0, elevation: () => 0, ...parts,
  } as Course;
  return Object.assign(createRun('run', 1), {
    course, distance: 600, speed: TOP_SPEED, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity), hazardSides: course.hazards.map(() => 0),
  }, at);
}
const barrel = (distance: number, offset = 2): Hazard => ({ kind: 'barrels', distance, offset, width: 0.6, length: 0.6 });
const crate = (distance: number): Hazard => ({ kind: 'crates', distance, offset: 0, width: 1.4, length: 0.8 });
const ramp = (lip: number): Ramp => ({ lip, offset: 0, halfWidth: 3, start: lip - 6, rise: 1, kick: 8 }) as Ramp;

/** Steps until `done`, returning the cues. */
function until(run: Run, done: (run: Run, cues: Cue[]) => boolean, limit = 600) {
  const cues: Cue[] = [];
  for (let tick = 0; tick < limit; tick++) {
    step(run, straight, cue => cues.push(cue));
    if (done(run, cues)) return cues;
  }
  throw new Error(`gave up at ${run.distance.toFixed(1)} m after ${cues}`);
}

test('one close call from zero fires the turbo on its own tick', () => {
  const run = road({ hazards: [barrel(605)] });
  const cues = until(run, r => r.closeCalls === 1);
  assert.equal(run.hits, 0);
  near(run.boost, NEAR_TURBO);
  assert.equal(run.boostSpeed, TURBO_SPEED);
  assert.deepEqual(cues, ['near', 'boost']);
  assert.deepEqual(run.turboGain, { seq: 1, time: run.totalTime, seconds: 1.5, source: 'near', side: 1, ignited: true });
  step(run, straight, () => {});
  assert.ok(run.speed > TOP_SPEED);
});

test('close calls stack on a running turbo without a second ignition or more speed', () => {
  const run = road({ hazards: [barrel(605), barrel(620, -2), barrel(620, 2)] });
  until(run, r => r.closeCalls === 1);
  const left = run.boost;
  const from = run.totalTime;
  const cues = until(run, r => r.closeCalls === 3);
  // The last two pass on the same tick, and both count.
  assert.deepEqual(cues, ['near', 'near']);
  near(run.boost, left - (run.totalTime - from) + 2 * NEAR_TURBO);
  assert.equal(run.turboGain!.seq, 3);
  assert.equal(run.turboGain!.ignited, false);
  assert.equal(run.boostSpeed, TURBO_SPEED);
});

test('there is no cap on the time, and top speed never passes 56', () => {
  const run = road({ hazards: Array.from({ length: 40 }, (_, i) => barrel(306 + i * 12, i % 2 ? 2 : -2)) }, { distance: 300 });
  run.boost = 1;
  run.boostSpeed = TURBO_SPEED;
  let fastest = 0;
  until(run, r => { fastest = Math.max(fastest, r.speed); return r.closeCalls === 40; }, 1200);
  assert.ok(run.boost > 40, String(run.boost));
  assert.ok(fastest <= 56 && fastest > 55, String(fastest));
});

test('a crate, a pad and a landing each add their own time', () => {
  const smash = road({ hazards: [crate(605)] });
  assert.deepEqual(until(smash, r => r.crateCount === 1), ['smash', 'boost']);
  near(smash.boost, SMASH_TURBO);

  const pad = road({ pads: [{ distance: 605, offset: 0, width: 2 }] } as Partial<Course>);
  assert.deepEqual(until(pad, r => r.boost > 0), ['pad']);
  near(pad.boost, PAD_TURBO);
  assert.equal(pad.turboGain!.source, 'pad');

  for (const running of [0, 5]) {
    const land = road({ ramps: [ramp(605)] }, { boost: running, boostSpeed: 48 });
    let before = 0;
    const cues = until(land, r => { if (r.jumps) return true; before = r.boost; return false; });
    assert.ok(!cues.includes('boost'), 'a landing keeps its own cue');
    near(land.boost, Math.max(0, before - STEP) + landingTurbo(land.bestJump), `running ${running}`);
    assert.deepEqual([land.turboGain!.source, land.turboGain!.ignited], ['land', !running]);
  }
});

test('every source lights the same turbo, with the same jump in speed', () => {
  const sources: [string, Partial<Course>][] = [['near', { hazards: [barrel(605)] }], ['smash', { hazards: [crate(605)] }],
    ['pad', { pads: [{ distance: 605, offset: 0, width: 2 }] } as Partial<Course>], ['land', { ramps: [ramp(605)] }],
    ['land', { ramps: [{ ...ramp(605), kick: 20 }] }]];
  for (const [source, parts] of sources) {
    const run = road(parts);
    until(run, r => r.boost > 0);
    assert.equal(run.turboGain!.source, source);
    near(run.speed, TURBO_KICK, source);
    assert.equal(run.boostSpeed, TURBO_SPEED, source);
  }
});

test('Super Turbo lights once when the ring fills, holds until the turbo runs out, then starts over', () => {
  const run = road({ hazards: [barrel(305), barrel(360)] }, { distance: 300, boost: SUPER_TIME - NEAR_TURBO + 0.3, boostSpeed: TURBO_SPEED, speed: TURBO_SPEED });
  const cues = until(run, r => r.closeCalls === 1);
  assert.deepEqual(cues, ['near', 'superTurbo']);
  assert.ok(superTurbo(run));
  assert.deepEqual(until(run, r => r.closeCalls === 2), ['near'], 'more time does not announce it again');
  near(run.speed, SUPER_SPEED);
  until(run, r => { if (r.boost > 0) assert.equal(r.boostSpeed, SUPER_SPEED); return r.boost === 0; }, 900);
  assert.equal(superTurbo(run), false);
  run.course.hazards = [barrel(run.distance + 5)];
  Object.assign(run, { hazardAges: [-1], hazardGaps: [Infinity], hazardSides: [0], passedHazards: new Set() });
  assert.deepEqual(until(run, r => r.boost > 0), ['near', 'boost']);
  assert.equal(superTurbo(run), false, 'the next turbo is an ordinary one');
});

test('a hair under a full ring is not Super Turbo, and a wipeout ends it', () => {
  const short = road({ hazards: [barrel(605)] }, { boost: SUPER_TIME - NEAR_TURBO - 0.01, boostSpeed: TURBO_SPEED });
  assert.ok(!until(short, r => r.closeCalls === 1).includes('superTurbo'));
  const crash = road({ hazards: [barrel(605, 0)] }, { boost: 9, boostSpeed: SUPER_SPEED });
  assert.ok(superTurbo(crash));
  until(crash, r => r.hits === 1);
  assert.equal(superTurbo(crash), false);
});

test('a risk taken in the air waits for touchdown, then adds to the landing', () => {
  const run = road({ ramps: [ramp(605)], hazards: [barrel(609)] });
  // Low over the barrel's side: close enough to count, not to hit.
  run.course.hazards[0] = { ...barrel(607), kind: 'pier' } as Hazard;
  until(run, r => r.closeCalls === 1);
  assert.ok(run.airHeight > 0);
  assert.equal(run.boost, 0);
  near(run.turboWaiting, NEAR_TURBO);
  assert.equal(run.turboGain, undefined);
  until(run, r => { if (r.airHeight > 0) assert.equal(r.boost, 0); return r.jumps === 1; });
  near(run.boost, NEAR_TURBO + landingTurbo(run.bestJump));
  assert.equal(run.turboWaiting, 0);
  assert.deepEqual([run.turboGain!.seq, run.turboGain!.source, run.turboGain!.side], [2, 'near', 1]);
});

test('waiting time pays on any touchdown, including a drop that is not a jump', () => {
  const run = road({}, { airHeight: 1, turboWaiting: 2, turboWaitingFrom: { source: 'clear', side: 0 } });
  const cues = until(run, r => r.airHeight === 0);
  near(run.boost, 2);
  assert.equal(run.jumps, 0);
  assert.deepEqual(cues, ['boost']);
});

test('a wipeout takes the running and the waiting time, and nothing relights the turbo', () => {
  const run = road({ hazards: [barrel(605, 0), barrel(612)] }, { boost: 9, boostSpeed: 48 });
  until(run, r => r.hits === 1);
  assert.equal(run.boost, 0);
  assert.equal(run.turboLost, 1);
  // Passing a hazard during the crash earns no turbo either.
  until(run, r => r.closeCalls === 1);
  assert.ok(run.impact > 0);
  for (let tick = 0; tick < 300; tick++) {
    step(run, straight, () => {});
    assert.equal(run.boost, 0);
  }
  const airborne = road({ hazards: [{ ...barrel(605, 0), kind: 'pier' } as Hazard] },
    { airHeight: 3, turboWaiting: 4, turboWaitingFrom: { source: 'near', side: 1 } });
  until(airborne, r => r.hits === 1);
  assert.equal(airborne.turboWaiting, 0);
  assert.equal(airborne.turboLost, 0, 'no running turbo was lost');
  until(airborne, r => r.airHeight === 0);
  assert.equal(airborne.boost, 0);
});

test('a landing or a pad during a crash earns nothing', () => {
  const run = road({ ramps: [ramp(605)], pads: [{ distance: 640, offset: 0, width: 2 }] } as Partial<Course>);
  until(run, r => r.airHeight > 0);
  until(run, r => { r.impact = 0.65; return r.usedPads.size === 1; });
  assert.equal(run.jumps, 1);
  assert.equal(run.boost, 0);
  assert.equal(run.turboGain, undefined);
});

test('a canal fall loses a running turbo once, and the waiting time with it', () => {
  const run = createRun('run', 1);
  const course = { ...makeCourse(0, 1, undefined, 'bridge', 0), hazards: [], pads: [] };
  const { barrier } = course.bridge!;
  Object.assign(run, { course, distance: barrier.distance - 5, offset: barrier.offset, speed: TOP_SPEED, boost: 6, boostSpeed: 48 });
  until(run, r => r.distance >= barrier.distance);
  assert.deepEqual([run.boost, run.turboWaiting, run.turboLost, run.hits], [0, 0, 1, 0]);
  until(run, r => r.falling !== undefined);
  assert.deepEqual([run.boost, run.turboLost, run.hits], [0, 1, 1]);
});

test('landing straight into traffic does not count a turbo nobody saw', () => {
  const run = road({}, { airHeight: 0.05, airVelocity: -5, peakHeight: 1 });
  run.course.hazards = [barrel(601.2, 0)];
  Object.assign(run, { hazardAges: [-1], hazardGaps: [Infinity], hazardSides: [0] });
  const cues = until(run, r => r.hits === 1);
  assert.deepEqual(cues, ['land', 'hit']);
  assert.deepEqual([run.boost, run.turboLost], [0, 0]);
});

test('a beach ball bump keeps the turbo', () => {
  const ball: Hazard = { kind: 'beachball', distance: 605, offset: 9.5, crossing: -19, crossingLead: 60, crossingDuration: 2.5, width: 0.8, length: 0.8 };
  let bumped = false;
  for (let age = 1; age < 1.6 && !bumped; age += STEP) {
    const run = road({ hazards: [ball] }, { boost: 5, boostSpeed: 48, distance: 603 });
    run.hazardAges[0] = age;
    for (let tick = 0; tick < 12; tick++) step(run, straight, () => {});
    bumped = run.ballBumps === 1;
    if (bumped) near(run.boost, 5 - 12 * STEP);
  }
  assert.ok(bumped);
});

test('a full slice set adds nothing of its own', () => {
  const slices = [{ distance: 603, offset: 0 }];
  const run = road({ sliceTrail: { start: 590, ramp: ramp(595), slices, end: 610 } } as unknown as Partial<Course>,
    { sliceLaunch: { time: 0, distance: 595 } });
  assert.ok(until(run, r => r.slicesCollected.size === 1).includes('sliceSet'));
  assert.deepEqual([run.boost, run.turboWaiting, run.turboGain], [0, 0, undefined]);
});

test('sand keeps the turbo', () => {
  const run = road({ sand: [{ start: 601, end: 640, from: -5, to: 5 }] } as Partial<Course>, { boost: 5, boostSpeed: 48 });
  until(run, r => r.sand !== undefined);
  assert.ok(run.boost > 4.9);
  assert.equal(run.turboLost, 0);
});

test('risks add nothing near the bay or after the delivery; landings and pads still do', () => {
  const at = TURBO_BAY_CUTOFF + 1;
  for (const [distance, deliveries] of [[at, 0], [600, 1]]) {
    const run = road({ hazards: [barrel(distance + 5)], pads: [{ distance: distance + 15, offset: 0, width: 2 }] } as Partial<Course>,
      { distance, deliveries });
    until(run, r => r.closeCalls === 1);
    assert.equal(run.boost, 0);
    until(run, r => r.usedPads.size === 1);
    near(run.boost, PAD_TURBO);
  }
  // Earned in the air before the line, landing after it.
  const late = road({}, { distance: at, airHeight: 0.5, turboWaiting: 2, turboWaitingFrom: { source: 'near', side: 1 } });
  until(late, r => r.airHeight === 0);
  assert.deepEqual([late.boost, late.turboWaiting], [0, 0]);
});

test('a delivery, a missed bay, a timeout and a retry all clear the turbo without counting it as lost', () => {
  const running = { boost: 50, boostSpeed: 48 };
  const delivered = road({}, { ...running, distance: BAY_SCORE_START - 2 });
  delivered.offset = delivered.course.deliveryOffset;
  until(delivered, r => r.phase === 'delivery');
  const missed = road({}, { ...running, distance: BAY_MISS_DISTANCE - 2, turboWaiting: 3, airHeight: 9 });
  until(missed, r => r.distance < BAY_MISS_DISTANCE - 10);
  const late = road({}, { ...running, elapsed: 31.9 });
  until(late, r => r.phase === 'timeout');
  for (const run of [delivered, missed, late, retryRun(late, 1)]) assert.deepEqual([run.boost, run.turboWaiting, run.turboLost], [0, 0, 0]);
});

/** Rides a real course toward its event's lane, checking every tick's turbo against its cues. */
function ledger(event: MegaEvent, seed: number, aim: (run: Run) => number, boosted = false) {
  const run = createRun('run', seed);
  // Delivery 2 is the first with freight.
  const section = seed % 2;
  const course = makeCourse(section, seed, undefined, event, 0);
  Object.assign(run, { course, section, deliveries: section, hazardAges: course.hazards.map(() => -1), hazardGaps: course.hazards.map(() => Infinity),
    hazardSides: course.hazards.map(() => 0) });
  const seen: Cue[] = [];
  let waiting = 0;
  while (run.phase === 'run' && run.distance < BAY_SCORE_START - 60 && run.totalTime < 60) {
    if (boosted && run.impact === 0) { run.boost = Math.max(run.boost, 2); run.boostSpeed = 56; }
    const { boost, distance, hits, jumps, impact, turboLost } = run;
    const hopping = run.cloudFlight !== undefined;
    const cues: Cue[] = [];
    step(run, { steer: clamp((aim(run) - run.offset) * 2, -1, 1) }, cue => cues.push(cue));
    seen.push(...cues);
    if (run.phase !== 'run') break;
    const label = `${event} ${seed} at ${run.distance.toFixed(1)}: ${cues}`;
    assert.ok(run.speed <= 56.0001, label);
    if (run.hits > hits || impact > STEP) {
      assert.deepEqual([run.boost, run.turboWaiting], [0, 0], label);
      assert.equal(run.turboLost - turboLost, Number(run.hits > hits && boost > STEP), label);
      waiting = 0;
      continue;
    }
    const gate = run.course.bridge?.barrier.distance ?? Infinity;
    // The bridge's soft gate ends the turbo a few metres before the canal charges the wipeout.
    if (distance < gate && run.distance >= gate && run.boost === 0) {
      assert.equal(run.turboLost - turboLost, Number(boost > STEP), label);
      continue;
    }
    let earned = 0;
    for (const cue of cues) {
      if (cue === 'near') earned += 1.5;
      else if (cue === 'smash') earned += 0.5;
      else if (cue.endsWith('Clear') || cue === 'escape' || cue === 'perfect') earned += 2;
    }
    let expected = Math.max(0, boost - STEP) + (cues.includes('pad') ? 1.45 : 0);
    // Coming down from a Cloud Hop is not a scored landing.
    if (run.jumps > jumps && !hopping) {
      expected += run.touchdown!.kind === 'rooftop' ? ROOFTOP_TURBO : 0.55 + 0.15 * run.touchdown!.height;
    }
    waiting += earned;
    if (run.airHeight === 0) { expected += waiting; waiting = 0; }
    near(run.boost, expected, label);
    near(run.turboWaiting, waiting, label);
  }
  return { run, seen };
}
const guided = (run: Run) => eventTarget(run.course, run.distance)?.offset ?? 0;

test('every event clear adds 2 s on top of any landing, and every tick of a real ride adds up', () => {
  const cleared = new Set<string>();
  for (const event of MEGA_EVENTS) for (let seed = 0; seed < 12; seed++) for (const side of [-4, 0, 4]) {
    // Freight stands past the event, open on one side.
    const aim = (run: Run) => run.course.freight && run.distance > run.course.freight.warning ? side : guided(run);
    for (const cue of ledger(event, seed, aim).seen) if (cue.endsWith('Clear') || cue === 'perfect') cleared.add(cue);
  }
  assert.deepEqual([...cleared].sort(), ['bridgeClear', 'cloudClear', 'craneClear', 'floodClear', 'freightClear', 'heliClear',
    'perfect', 'trainClear', 'truckClear']);
});

test('a clear on the landing tick pays the clear and the landing together', () => {
  for (const event of ['bridge', 'train', 'collapse'] as const) {
    const { ramp: lane } = event === 'collapse' ? makeCourse(0, 1, undefined, event, 0).collapse!
      : event === 'bridge' ? makeCourse(0, 1, undefined, event, 0).bridge! : makeCourse(0, 1, undefined, event, 0).train!;
    const run = createRun('run', 1);
    const course = { ...makeCourse(0, 1, undefined, event, 0), hazards: [], pads: [] };
    Object.assign(run, { course, distance: lane.lip - 1, offset: lane.offset, speed: TOP_SPEED });
    let before = 0;
    until(run, r => { if (r.jumps) return true; before = r.boost; return false; });
    assert.equal(before, 0, event);
    // Jumping the train is a close call too, held until the same touchdown.
    near(run.boost, CLEAR_TURBO + landingTurbo(run.bestJump) + (event === 'train' ? NEAR_TURBO : 0), event);
  }
});

test('every wipeout cue empties a running turbo until something new is earned', () => {
  const wipeouts = new Set<string>();
  const dodge = (run: Run) => -guided(run) || 4;
  for (const event of MEGA_EVENTS) for (let seed = 0; seed < 12; seed++) for (const aim of [dodge, () => 0, () => 5, () => -5, () => 20]) {
    for (const cue of ledger(event, seed, aim, true).seen) wipeouts.add(cue);
  }
  for (const cue of ['hit', 'traffic', 'fall', 'truckHit', 'freightHit', 'floodHit', 'heliHit', 'craneHit', 'trainHit', 'cloudMiss']) {
    assert.ok(wipeouts.has(cue), `${cue} never happened`);
  }
});
