import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, DELIVERY_CUT, deliveryTally, LIMIT, MISSED_DELIVERY_PENALTY, step, TOP_SPEED } from '../src/game.ts';
import type { Cue, Input, Run } from '../src/game.ts';
import { ALLEY_END, ALLEY_START, clamp, DELIVERY_END, DELIVERY_START, hazardOffset, hazards, makeCourse, ramps, roadWidth, STEP, TRACK_END } from '../src/stage.ts';

const idle: Input = { throttle: 0, brake: 0, steer: 0 };
const throttle = { ...idle, throttle: 1 };
const silence = () => {};

function advance(run: Run, seconds: number, input: Input = idle, emit = silence) {
  for (let frame = 0; frame < Math.ceil(seconds / STEP); frame++) step(run, input, emit);
}

function drive(alley: boolean) {
  const run = createRun('run');
  for (let frame = 0; frame < 60 * LIMIT + 2 && run.phase === 'run'; frame++) {
    const target = run.distance > 900 ? run.course.deliveryOffset
      : alley && run.distance > ALLEY_START - 39 && run.distance < ALLEY_END - 4 ? 10.65 : 0;
    const steer = clamp((target - run.offset) * 1.4, -1, 1);
    step(run, { ...throttle, steer }, silence);
  }
  return run;
}

test('countdown holds bike and timer, then starts the shift', () => {
  const run = createRun('countdown');
  const cues: Cue[] = [];
  advance(run, 2, throttle);
  assert.equal(run.distance, 0);
  assert.equal(run.elapsed, 0);
  for (let i = 0; i < 36; i++) step(run, throttle, (cue) => cues.push(cue));
  assert.equal(run.phase, 'run');
  assert.ok(run.distance > 0);
  assert.deepEqual(cues, ['go']);
});

test('both routes deliver after lining up with the bay and the alley saves time', (context) => {
  const main = drive(false);
  const alley = drive(true);
  context.diagnostic(`Main ${main.elapsed.toFixed(2)} s (${main.hits} hits), alley ${alley.elapsed.toFixed(2)} s (${alley.hits} hits)`);
  assert.equal(main.phase, 'delivery');
  assert.equal(alley.phase, 'delivery');
  assert.equal(main.alley, false);
  assert.equal(alley.alley, true);
  assert.ok(main.elapsed >= 20 && main.elapsed < 30);
  assert.ok(main.elapsed - alley.elapsed >= 1);
  assert.ok(alley.score > 500);
});

test('a hard brake bites quickly while a steering brake skids and changes lanes', () => {
  const straight = createRun('run');
  straight.speed = TOP_SPEED;
  const drift = createRun('run');
  drift.speed = TOP_SPEED;
  advance(straight, 0.25, { ...idle, brake: 1 });
  advance(drift, 0.25, { ...idle, brake: 1, steer: 1 });
  assert.ok(straight.distance < 6 && straight.speed < TOP_SPEED / 2);
  assert.ok(drift.drift && drift.skid > 0.6 && drift.offset > 0);
  assert.ok(drift.speed > straight.speed);
});

test('hills vary across courses and leave a flat, matching connector', () => {
  const first = makeCourse(0);
  const next = makeCourse(1);
  assert.ok(first.elevation(156) - first.elevation(72) > 20);
  assert.ok(first.elevation(170) - first.elevation(274) >= 35);
  assert.notEqual(first.elevation(450), next.elevation(450));
  assert.ok(roadWidth(145) > roadWidth(660));
  for (const course of [first, next, makeCourse(2)]) {
    assert.equal(course.elevation(0), course.elevation(12));
    assert.equal(course.elevation(TRACK_END - 12), course.elevation(TRACK_END));
  }
  assert.equal(roadWidth(0), roadWidth(TRACK_END));
});

test('entering the gold zone triggers one automatic stop and delivery', () => {
  const run = createRun('run');
  const cues: Cue[] = [];
  const emit = (cue: Cue) => cues.push(cue);
  run.distance = DELIVERY_START + 1;
  run.offset = run.course.deliveryOffset;
  run.speed = TOP_SPEED;
  run.elapsed = 27;
  step(run, throttle, emit);
  assert.equal(run.phase, 'delivery');
  const clock = run.elapsed;
  const first = deliveryTally(run);
  assert.equal(first.counted, 0);
  assert.equal(first.total, 500);
  advance(run, 3.6, throttle, emit);
  assert.equal(run.phase, 'delivery');
  const last = deliveryTally(run);
  assert.equal(last.counted, first.seconds * 25);
  assert.equal(last.total, Math.floor(run.score));
  advance(run, DELIVERY_CUT - 3.6 + 0.04, throttle, emit);
  assert.equal(run.phase, 'run');
  assert.equal(run.elapsed, clock);
  const score = run.score;
  advance(run, 4, throttle, emit);
  assert.equal(run.section, 1);
  assert.equal(run.deliveries, 1);
  assert.equal(cues.filter((cue) => cue === 'deliver').length, 1);
  assert.ok(run.score >= score);
  assert.ok(run.elapsed < 4);
  assert.deepEqual(run.course.hazards, makeCourse(1).hazards);
  assert.notDeepEqual(run.course.hazards, makeCourse(2).hazards);
});

test('a scrape slows the bike without taking away steering', () => {
  const run = createRun('run');
  run.distance = 265;
  run.offset = 2.9;
  run.speed = TOP_SPEED;
  step(run, throttle, silence);
  assert.equal(run.hits, 1);
  assert.ok(run.crash && run.crash.speed > run.speed);
  assert.equal(run.crash.offset, 2.9);
  assert.equal(run.crash.time, run.totalTime);
  assert.ok(run.speed < TOP_SPEED * 0.7);
  advance(run, 0.2, { ...throttle, steer: -1 });
  assert.ok(run.offset < 2.9);
  assert.equal(run.hits, 1);
  assert.equal(createRun().crash, undefined);
});

test('a taxi launches away once on contact and stays put when cleared by a jump', () => {
  const index = hazards.findIndex((hazard) => hazard.kind === 'taxi');
  const taxi = hazards[index];
  const ground = createRun('run');
  ground.distance = taxi.distance - 1;
  ground.offset = taxi.offset - 0.4;
  ground.speed = TOP_SPEED;
  const airborne = { ...createRun('run'), distance: ground.distance, offset: ground.offset,
    speed: ground.speed, airHeight: 4 };
  const cues: Cue[] = [];
  step(ground, throttle, (cue) => cues.push(cue));
  const impact = ground.struckTraffic.get(index);
  assert.deepEqual(impact, { offset: taxi.offset, side: 1, speed: TOP_SPEED, time: ground.totalTime });
  advance(ground, 0.2, throttle, (cue) => cues.push(cue));
  assert.deepEqual(cues.filter((cue) => cue === 'traffic'), ['traffic']);
  assert.equal(ground.struckTraffic.get(index), impact);
  step(airborne, throttle, silence);
  assert.equal(airborne.struckTraffic.size, 0);
});

test('crossing cues precede motion and reset between attempts', () => {
  const run = createRun('run');
  const crossing = hazards.findIndex((hazard) => hazard.kind === 'pedestrian');
  run.distance = hazards[crossing].distance - 60;
  const events: Cue[] = [];
  for (let frame = 0; frame < 60; frame++) step(run, idle, (event) => events.push(event));
  assert.deepEqual(events, ['crosswalk']);
  assert.ok(run.hazardAges[crossing] > 0.9);
  assert.equal(createRun('countdown').hazardAges[crossing], -1);
});

test('a crossing pedestrian causes a wipeout on contact and can be dodged or jumped', () => {
  const index = hazards.findIndex((hazard) => hazard.kind === 'pedestrian');
  const pedestrian = hazards[index];
  for (const [offset, height, hits] of [[0, 0, 1], [3, 0, 0], [0, 4, 0]]) {
    const run = createRun('run');
    run.distance = pedestrian.distance - 0.6;
    run.hazardAges[index] = 2.45;
    run.offset = hazardOffset(pedestrian, run.hazardAges[index]) + offset;
    run.airHeight = height;
    run.speed = TOP_SPEED;
    step(run, throttle, silence);
    assert.equal(run.hits, hits);
    assert.equal(run.struckTraffic.size, 0);
    if (hits) assert.ok(run.crash);
  }
});

test('close calls trigger charged boost automatically and manual braking cancels it', () => {
  const run = createRun('run');
  run.distance = 264;
  run.offset = 0;
  run.speed = TOP_SPEED;
  advance(run, 0.5, throttle);
  assert.equal(run.closeCalls, 1);
  assert.equal(run.hits, 0);
  assert.equal(run.score, 150);
  assert.ok(run.boost > 0);
  assert.equal(run.charge, 7);
  step(run, { ...idle, brake: 1 }, silence);
  assert.equal(run.boost, 0);
});

test('riding straight down the middle misses the bay and costs time', () => {
  const run = createRun('run');
  run.distance = DELIVERY_START;
  run.speed = TOP_SPEED;
  advance(run, 0.35, throttle);
  assert.equal(run.phase, 'run');
  assert.ok(run.distance < DELIVERY_END);
  advance(run, 0.55, throttle);
  assert.ok(run.distance >= 900 && run.distance < 905);
  assert.ok(run.elapsed >= MISSED_DELIVERY_PENALTY + 0.9 - STEP);
  assert.equal(run.deliveries, 0);
  assert.ok(makeCourse(1).deliveryOffset < 0);
});

test('repeated missed bays can end the shift', () => {
  const run = createRun('run');
  run.distance = DELIVERY_START - 1;
  run.speed = TOP_SPEED;
  run.elapsed = LIMIT - 15;
  advance(run, 16, throttle);
  assert.equal(run.phase, 'timeout');
  assert.equal(run.deliveries, 0);
});

test('ramps launch once and higher jumps give faster and longer automatic landing boosts', () => {
  function land(ramp: typeof ramps[number]) {
    const run = createRun('run');
    run.distance = ramp.lip - 0.3;
    run.offset = ramp.offset;
    run.speed = TOP_SPEED;
    const events: Cue[] = [];
    const emit = (event: Cue) => events.push(event);
    step(run, throttle, emit);
    assert.ok(run.airHeight >= ramp.rise);
    assert.equal(run.boost, 0);
    for (let frame = 0; frame < 180 && run.airHeight > 0; frame++) step(run, throttle, emit);
    assert.equal(run.airHeight, 0);
    assert.equal(run.jumps, 1);
    assert.deepEqual(events.filter((event) => event === 'launch' || event === 'land'), ['launch', 'land']);
    assert.ok(run.speed > TOP_SPEED);
    return run;
  }
  const low = land(ramps[0]);
  const high = land(ramps[6]);
  assert.ok(high.bestJump > 9 && high.bestJump > low.bestJump * 2);
  assert.ok(high.boost > low.boost && high.boostSpeed > low.boostSpeed && high.speed > low.speed);
});

test('airborne riders clear crates while grounded riders smash them for points', () => {
  const index = hazards.findIndex((hazard) => hazard.kind === 'crates');
  const crate = hazards[index];
  for (const height of [0, 4]) {
    const run = createRun('run');
    run.distance = crate.distance - 1;
    run.offset = crate.offset;
    run.speed = TOP_SPEED;
    run.airHeight = height;
    step(run, throttle, silence);
    assert.equal(run.hits, 0);
    assert.equal(run.smashedHazards.has(index), height === 0);
    assert.equal(run.score, height === 0 ? 110 : 0);
  }
});

test('timeout stops the run and retry gets a fresh timer and pads', () => {
  const run = createRun('run');
  run.elapsed = LIMIT - STEP;
  run.usedPads.add(1);
  advance(run, 0.05, idle);
  const elapsed = run.elapsed;
  advance(run, 1, throttle);
  assert.equal(run.phase, 'timeout');
  assert.equal(run.elapsed, elapsed);
  const retry = createRun('countdown');
  assert.equal(retry.elapsed, 0);
  assert.equal(retry.usedPads.size, 0);
});
