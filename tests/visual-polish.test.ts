import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { createRun, step } from '../src/game.ts';
import type { Run } from '../src/game.ts';
import { hazards } from '../src/stage.ts';
import { replay } from './support/replay.ts';

// Recorded on v0.28.0 (4392e60) before any visual polish. Presentation records must never change the simulation.
const BASELINE: Record<number, string> = {
  1: '588fc796c3d82a53', 2: 'eef9b4566086de9d', 3: '8756f8f2755e3c1d', 7: 'fa438a8c0e665dd2', 42: '882cb9e94d67c9df', 1234: 'c34b04c144c501d1',
};
const fingerprint = (seed: number) => {
  const result = replay(seed);
  return createHash('sha256').update(result.cues + JSON.stringify(result.state)).digest('hex').slice(0, 16);
};

test('seeded replays match the pre-polish simulation exactly', () => {
  for (const [seed, expected] of Object.entries(BASELINE)) assert.equal(fingerprint(Number(seed)), expected, `seed ${seed}`);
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
      assert.ok(['road', 'wet', 'metal', 'roof'].includes(touchdown.surface));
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
