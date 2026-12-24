import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { createRun, step } from '../src/game.ts';
import type { Run } from '../src/game.ts';
import { hazards, setEventPool, setEventStart } from '../src/stage.ts';
import { LEGACY_EVENTS } from './seeds.ts';
import { assertGolden } from './support/golden.ts';
import { replay } from './support/replay.ts';
import { playRecorded } from './support/courses.ts';

// Hand-picked seeds assume the event sits in the opening; pin it there for this file. These checks are about the
// simulation, not the layout, so the seeds drive recorded courses.
setEventStart(0);
playRecorded('shift-1', 'shift-2', 'shift-3', 'shift-7', 'shift-42', 'shift-1234');

// Recorded on v0.28.0 (4392e60) before any visual polish. Presentation records must never change the simulation.
// Seeds 2, 3, 42 and 1234 were re-recorded when the Neon Night Market joined the district rotation: each of their
// replays reaches a market course. Seeds 3, 42 and 1234 were re-recorded again when Beach Boulevard joined: their
// replays reach a beach course (and again for the beach's final ball and sand placement). Seeds 2, 3 and 42 were
// re-recorded when mega event placement landed: their opening grade or an event window that now clears the opening
// ramp changes the course they drive. Seeds 1, 7 and 1234 are unchanged by mega event placement.
// Seed 42 was re-recorded when standing wipeouts were cleared from around dash pads.
// All were re-recorded for the stacking turbo. Each first differs where an event clear lights it (1, 7, 42, 1234) or
// where the old stored charge relit it straight after a crash (2, 3).
// Seeds 2, 3 and 42 were re-recorded when event obstacles began to count as close calls.
const REPLAY_SEEDS = [1, 2, 3, 7, 42, 1234];
const fingerprint = (seed: number) => {
  const result = replay(seed);
  return createHash('sha256').update(result.cues + JSON.stringify(result.state)).digest('hex').slice(0, 16);
};

test('seeded replays match the pre-polish simulation exactly at the original event pool', (context) => {
  setEventPool(LEGACY_EVENTS);
  context.after(() => setEventPool());
  assertGolden('replays', Object.fromEntries(REPLAY_SEEDS.map(seed => [seed, fingerprint(seed)])));
});

test('a touchdown record appears once per scored landing, on the tick that increments jumps', () => {
  for (const seed of [3, 42, 1234]) {
    let landings = 0;
    let lastSeq = 0;
    replay(seed, 60 * 100, (run, cue) => {
      if (cue !== 'land' && cue !== 'rooftop' && cue !== 'escape' && cue !== 'perfect') return;
      landings++;
      const touchdown = run.touchdown!;
      assert.equal(touchdown.seq, run.jumps);
      assert.ok(touchdown.seq > lastSeq);
      assert.equal(touchdown.kind, cue);
      assert.equal(touchdown.time, run.totalTime);
      assert.ok(touchdown.impact > 0, 'downward speed is captured before it resets');
      assert.ok(['road', 'wet', 'metal', 'roof', 'sand'].includes(touchdown.surface));
      if (cue === 'rooftop') assert.equal(touchdown.surface, 'roof');
      lastSeq = touchdown.seq;
    });
    assert.ok(landings > 0, `seed ${seed} lands at least once`);
  }
});

function passRun(hazard: typeof hazards[number], offset: number) {
  const run = createRun('run', 1);
  run.course = { ...run.course, truck: undefined, collapse: undefined, flood: undefined, helicopter: undefined, freight: undefined, hazards: [hazard] };
  run.hazardAges = [-1];
  run.hazardGaps = [Infinity];
  run.hazardSides = [0];
  run.distance = hazard.distance - 30;
  run.offset = offset;
  run.speed = 30;
  return run;
}

function pass(run: Run) {
  const cues: string[] = [];
  for (let i = 0; i < 120; i++) step(run, { steer: 0 }, (cue) => cues.push(cue));
  return cues;
}

test('a close call records the hazard side at the smallest clearance, for both pass directions', () => {
  const parked = hazards.find((hazard) => !hazard.crossing && hazard.kind !== 'crates' && hazard.kind !== 'pier')!;
  for (const side of [-1, 1]) {
    const halfWidth = parked.width;
    const offset = parked.offset - side * (halfWidth + 1.2);
    const run = passRun(parked, offset);
    const cues = pass(run);
    assert.ok(cues.includes('near'), `close call passing with the hazard on side ${side}`);
    assert.equal(run.nearMiss?.side, side);
    assert.equal(run.nearMiss?.seq, run.closeCalls);
  }
});

test('a crossing vehicle reports the side it was on at the smallest clearance, not where it ends up', () => {
  const crossing = hazards.find((hazard) => hazard.crossing && hazard.kind !== 'pedestrian') ?? hazards.find((hazard) => hazard.crossing)!;
  let checked = 0;
  for (let offset = -6; offset <= 6; offset += 0.25) {
    const run = passRun(crossing, offset);
    const sides: number[] = [];
    let closest = Infinity;
    for (let i = 0; i < 160 && run.phase === 'run'; i++) {
      step(run, { steer: 0 }, () => {});
      if (run.hazardGaps[0] < closest) {
        closest = run.hazardGaps[0];
        sides.push(run.hazardSides[0]);
      }
    }
    if (!run.nearMiss) continue;
    checked++;
    assert.equal(run.nearMiss.side, sides[sides.length - 1]);
    assert.notEqual(run.nearMiss.side, 0);
  }
  assert.ok(checked > 0, 'at least one crossing close call');
});

test('retry starts without stale presentation records', () => {
  const run = createRun('run', 42);
  assert.equal(run.touchdown, undefined);
  assert.equal(run.nearMiss, undefined);
  assert.deepEqual(run.hazardSides, run.course.hazards.map(() => 0));
});

import { BOOST_FOV, boostWidening, createNearMissMerge, cruiseFov, LINES_CRUISE, rampToward, speedLinesTarget } from '../src/speed-feel.ts';
import { TOP_SPEED } from '../src/game.ts';

/** About `hz` frames covering exactly `seconds` of elapsed time. */
function frames(hz: number, seconds: number, update: (dt: number) => void) {
  const count = Math.max(1, Math.round(hz * seconds));
  for (let i = 0; i < count; i++) update(seconds / count);
}

test('speed lines rise in 90 ms and fade in 180 ms at any frame rate', () => {
  for (const hz of [30, 60, 120]) {
    let value = 0;
    frames(hz, 0.09, (dt) => { value = rampToward(value, 1, dt); });
    assert.ok(value > 0.99, `${hz} Hz rise`);
    frames(hz, 0.09, (dt) => { value = rampToward(value, 0, dt); });
    assert.ok(Math.abs(value - 0.5) < 0.02, `${hz} Hz half faded at 90 ms`);
    frames(hz, 0.09, (dt) => { value = rampToward(value, 0, dt); });
    assert.equal(value, 0);
  }
});

test('speed lines are faint near top speed, full on boost and clear when braking, crashing or with reduced motion', () => {
  const run = createRun('run', 1);
  run.speed = TOP_SPEED * 0.5;
  assert.equal(speedLinesTarget(run, false), 0);
  run.speed = TOP_SPEED;
  assert.equal(speedLinesTarget(run, false), LINES_CRUISE);
  run.boost = 1;
  assert.equal(speedLinesTarget(run, false), 1);
  assert.equal(speedLinesTarget(run, true), 0);
  run.impact = 0.3;
  assert.equal(speedLinesTarget(run, false), 0);
  run.impact = 0;
  run.phase = 'delivery';
  assert.equal(speedLinesTarget(run, false), 0);
  run.phase = 'timeout';
  assert.equal(speedLinesTarget(run, false), 0);
});

test('boost widens the lens by at most 0.10 rad, 90% within 160 ms and settled within 300 ms', () => {
  assert.equal(BOOST_FOV, 0.1);
  for (const hz of [30, 60, 120]) {
    let widening = 0;
    frames(hz, 0.16, (dt) => { widening = boostWidening(widening, true, dt); });
    assert.ok(widening >= 0.899 && widening <= 1, `${hz} Hz rise ${widening}`);
    frames(hz, 1, (dt) => { widening = boostWidening(widening, true, dt); });
    assert.equal(widening, 1);
    frames(hz, 0.3, (dt) => { widening = boostWidening(widening, false, dt); });
    assert.ok(widening <= 0.011, `${hz} Hz settle ${widening}`);
  }
});

test('reduced motion keeps one riding FOV per orientation', () => {
  for (const portrait of [true, false]) {
    assert.equal(cruiseFov(portrait, 0, true), cruiseFov(portrait, 44, true));
    assert.ok(cruiseFov(portrait, 0, false) < cruiseFov(portrait, 36, false));
  }
});

test('close-call air rushes within 100 ms merge, centering when the sides differ', () => {
  const merge = createNearMissMerge();
  assert.deepEqual(merge(1, -1), { start: true, pan: -1 });
  assert.deepEqual(merge(1.05, -1), { start: false, pan: -1 });
  assert.deepEqual(merge(1.08, 1), { start: false, pan: 0 });
  assert.deepEqual(merge(1.2, 1), { start: true, pan: 1 });
  assert.deepEqual(merge(2, 0), { start: true, pan: 0 });
});

import { createImpactHold, drainSteps, IMPACT_HOLD } from '../src/impact-hold.ts';
import { STEP } from '../src/stage.ts';

/** The live loop from main.ts: elapsed time (capped at 100 ms) minus any hold feeds the fixed-step accumulator. */
function liveLoop(frameTimes: number[], impactAtTick: number) {
  const hold = createImpactHold();
  let accumulator = 0;
  let ticks = 0;
  let simulated = 0;
  let penalties = 0;
  const fractions: number[] = [];
  for (const seconds of frameTimes) {
    accumulator += hold.consume(Math.min(seconds, 0.1));
    accumulator = drainSteps(accumulator, STEP, hold, () => {
      ticks++;
      simulated += STEP;
      if (ticks === impactAtTick) {
        penalties++;
        hold.trigger();
      }
    });
    fractions.push(accumulator / STEP);
  }
  return { ticks, simulated, accumulator, penalties, fractions, holding: hold.holding };
}

test('a 50 ms impact hold removes exactly 50 ms of simulation at 30, 60 and 120 Hz without catch-up', () => {
  for (const hz of [30, 60, 120]) {
    const frames = [...Array.from({ length: hz * 2 }, () => 1 / hz), 0.25];
    const free = liveLoop(frames, Infinity);
    const held = liveLoop(frames, 30);
    assert.equal(held.penalties, 1);
    // Held time is lost, not replayed: simulated plus pending time is exactly 50 ms short of the free run.
    const lost = free.simulated + free.accumulator - held.simulated - held.accumulator;
    assert.ok(Math.abs(lost - IMPACT_HOLD) < 1e-9, `${hz} Hz lost ${lost} s`);
    // No catch-up afterwards: the free and held runs keep the same step cadence once the hold has ended.
    assert.ok(free.ticks - held.ticks >= 2 && free.ticks - held.ticks <= 4);
    assert.ok(held.fractions.every((fraction) => fraction >= 0 && fraction < 1), 'interpolation stays bounded');
    assert.equal(held.holding, false);
  }
});

test('a 50 ms hold within 100 ms of elapsed time leaves 50 ms for simulation', () => {
  const hold = createImpactHold();
  hold.trigger();
  assert.ok(Math.abs(hold.consume(0.1) - (0.1 - IMPACT_HOLD)) < 1e-12);
  assert.equal(hold.holding, false);
});

test('the residual time of the triggering frame is held first, and a long frame only advances the excess', () => {
  const hold = createImpactHold();
  hold.trigger();
  // 4.5 steps (75 ms) were left in a long frame when the impact tick ran: 50 ms of it is held, the rest simulates.
  const residual = hold.afterStep(4.5 * STEP);
  assert.ok(Math.abs(residual - (4.5 * STEP - IMPACT_HOLD)) < 1e-12);
  assert.equal(hold.holding, false);
  hold.trigger();
  assert.equal(hold.afterStep(0.5 * STEP), 0);
  assert.ok(hold.holding);
  const excess = hold.consume(0.1);
  assert.ok(Math.abs(excess - (0.1 - (IMPACT_HOLD - 0.5 * STEP))) < 1e-12);
});

test('clearing the hold on pause, retry or phase change leaves nothing to carry over', () => {
  const hold = createImpactHold();
  hold.trigger();
  hold.clear();
  assert.equal(hold.holding, false);
  assert.equal(hold.afterStep(STEP), STEP);
  assert.equal(hold.consume(0.016), 0.016);
});

import { cornerSlip, RIBBON_SLIP } from '../src/speed-feel.ts';

test('hard cornering at speed slips enough for a ribbon; gentle steering and low speed do not', () => {
  const run = createRun('run', 1);
  run.speed = TOP_SPEED;
  run.lateral = 11.5;
  assert.ok(cornerSlip(run) > RIBBON_SLIP);
  run.lateral = 4;
  assert.equal(cornerSlip(run), 0);
  run.lateral = -11.5;
  run.speed = 6;
  assert.ok(cornerSlip(run) < RIBBON_SLIP);
});

import { retryRun } from '../src/game.ts';
import { crashDeck } from '../src/wipeout.ts';

test('a retry after landings and close calls starts with no presentation records', () => {
  let run: Run | undefined;
  replay(1234, 60 * 100, (driven) => { run = driven; });
  assert.ok(run?.touchdown && run.nearMiss, 'the replay landed and had a close call');
  assert.ok(run.hazardSides.some((side) => side !== 0));
  const retry = retryRun(run, run.course.seed);
  assert.notEqual(retry, run);
  assert.equal(retry.touchdown, undefined);
  assert.equal(retry.nearMiss, undefined);
  assert.ok(retry.hazardSides.every((side) => side === 0));
});

test('speed lines stay available on the connector after a delivery', () => {
  const run = createRun('run', 1);
  run.deliveries = 1;
  run.speed = TOP_SPEED;
  run.boost = 1;
  assert.equal(speedLinesTarget(run, false), 1);
});

test('crash debris sits on the rooftop when the rider crashed up there, else on the road or deck', () => {
  for (let seed = 0; seed < 400; seed++) {
    const course = createRun('run', seed).course;
    const roof = course.rooftop;
    if (!roof) continue;
    const distance = (roof.start + roof.end) / 2;
    const crash = { section: 0, distance, offset: roof.offset, height: 6, speed: 30, side: 1, time: 0 };
    const top = crashDeck(course, { ...crash, height: 99 });
    assert.ok(top > 0);
    assert.equal(crashDeck(course, { ...crash, height: top }), top);
    assert.equal(crashDeck(course, { ...crash, height: 0 }), 0, 'a street crash beside the building stays on the road');
    return;
  }
  assert.fail('no rooftop course in 400 seeds');
});
