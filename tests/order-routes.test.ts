import { drive } from './order-driver.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { selectOrder } from '../src/orders.ts';
import { createRun, step } from '../src/game.ts';
import { makeCourse } from '../src/stage.ts';

// Replay a single course from rest with steering only. No injected jumps, clock or rewards.
function replay(seed: number, section: number, takeAlley: boolean) {
  const course = makeCourse(section, seed);
  const run = createRun('run', seed);
  Object.assign(run, {
    section, course, deliveries: section, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity),
  });
  return drive(run, takeAlley);
}

// Zero-based section, shift seed, mega event. Each row uses the steering trace above.
// Sections 3 and 6 both run at the minimum limit, on opposite sides of the street.
const cleanRoutes = [
  [1, 101, 'truck'], [1, 0, 'collapse'], [1, 37, 'helicopter'], [1, 184, 'flood'], [1, 135, 'bridge'], [1, 266, 'wreckingBall'], [1, 5, 'train'],
  [2, 119, 'truck'], [2, 73, 'collapse'], [2, 6, 'helicopter'], [2, 442, 'flood'], [2, 129, 'bridge'], [2, 38, 'wreckingBall'], [2, 29, 'train'],
  [3, 27, 'truck'], [3, 40, 'collapse'], [3, 315, 'helicopter'], [3, 56, 'flood'], [3, 138, 'bridge'], [3, 14, 'wreckingBall'], [3, 189, 'train'],
  [6, 251, 'truck'], [6, 106, 'collapse'], [6, 168, 'helicopter'], [6, 438, 'flood'], [6, 31, 'bridge'], [6, 69, 'wreckingBall'], [6, 10, 'train'],
] as const;

test('clean alley deliveries are achievable across mega events, clock tiers and bay sides', () => {
  for (const [section, seed, event] of cleanRoutes) {
    const { run } = replay(seed, section, true);
    const trace = 'seed ' + seed + ', delivery ' + (section + 1);
    assert.equal(run.course.event, event, trace);
    assert.equal(run.phase, 'delivery', trace);
    assert.equal(run.hits, 0, trace);
    assert.equal(run.alley, true, trace);
  }
});

// These seeds cover all six orders with the seven-event opening pool.
// Neutral steering throughout the celebration and connector preserves normal carry-in speed.
test('connector previews survive the boundary and steering alone wins every enabled order', () => {
  const wins = new Set<string>();
  for (const [seed, deliveries] of [[26, 3], [970, 4], [28, 4]]) {
    const run = createRun('run', seed);
    assert.equal(run.order, undefined);
    assert.equal(selectOrder(run.course, 0), undefined);
    for (let section = 0; section < deliveries; section++) {
      const trace = 'seed ' + seed + ', delivery ' + (section + 1);
      const hits = run.hits;
      const near = run.closeCalls;
      const smash = run.order === 'smash';
      const { ticks, left } = drive(run, !smash, undefined, smash);
      assert.equal(run.phase, 'delivery', trace);
      assert.equal(run.airTicks, ticks, trace);
      if (section) {
        assert.ok(run.order, trace);
        assert.equal(run.orderWon, true, trace);
        wins.add(run.order);
        if (smash) {
          assert.ok(run.crateCount >= 6, trace);
          assert.equal(run.crateCount, [...run.smashedCrates.values()].flat().length);
        }
        if (run.order === 'care') assert.equal(run.hits, hits, trace);
        if (run.order === 'alley') assert.equal(run.alley, true, trace);
        if (run.order === 'express') assert.ok(left >= 5, trace);
        if (run.order === 'air') assert.ok(ticks >= 180, trace);
        if (run.order === 'danger') assert.ok(run.closeCalls - near >= 4, trace);
      }
      assert.equal(run.completedOrders, section, trace);
      if (section + 1 === deliveries) break;
      while (run.phase === 'delivery') step(run, { steer: 0 }, () => {});
      const preview = run.incoming;
      assert.ok(preview, trace);
      const retryCourse = makeCourse(section + 1, seed);
      assert.equal(preview.order, selectOrder(retryCourse, section + 1, run.lastOffer), trace);
      assert.deepEqual(preview.course.sections, retryCourse.sections);
      assert.deepEqual(preview.course.hazards, retryCourse.hazards);
      assert.deepEqual(preview.course.ramps, retryCourse.ramps);
      for (let frame = 0; frame < 600 && run.section === section; frame++)
        step(run, { steer: 0 }, () => {});
      assert.equal(run.section, section + 1, trace);
      assert.equal(run.course, preview.course, trace);
      assert.equal(run.order, preview.order, trace);
      assert.equal(run.airTicks, 0, trace);
      assert.equal(run.orderWon, false, trace);
    }
  }
  assert.deepEqual(wins, new Set(['care', 'alley', 'express', 'air', 'danger', 'smash']));
});
