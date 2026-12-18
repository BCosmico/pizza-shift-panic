// Acceptance cases for the delivery overhaul (plan DELIVERY_OVERHAUL_PLAN.md, roadmap P7), written from the
// frozen interface before the implementation merges. Cases that import the new constants fail to load until then.
// The no-double-pay progression regression lives in tips-no-double-pay.test.ts so it loads and runs today.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BEAT_CATCH, BEAT_SKIP_MIN, BEAT_SWEEP_IN, BEAT_SWEEP_OUT, BEAT_TALLY_END, BEAT_TALLY_START, BEAT_THROW,
  createRun, DELIVERY_CUT, deliveryTally, MISSED_DELIVERY_PENALTY, step,
} from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import { deliveryVariants } from '../src/celebration.ts';
import {
  BAY_MISS_DISTANCE, BAY_SCORE_END, BAY_SCORE_START, DELIVERY_END, DELIVERY_HALF_WIDTH, DELIVERY_START, STEP, TRACK_END,
} from '../src/stage.ts';

function lineup(distance: number, offsetShift = 0) {
  const run = createRun('run');
  run.elapsed = run.totalTime = 10;
  run.truckOutcome = 'clear'; // The fixture starts beyond the truck.
  run.distance = distance;
  run.speed = 0;
  run.offset = run.course.deliveryOffset + offsetShift;
  return run;
}

function stepOnce(run: Run) {
  const cues: Cue[] = [];
  step(run, { steer: 0 }, cue => cues.push(cue));
  return cues;
}

test('the scoring range keeps the 6 s miss, the gauge at 940 and a miss threshold inside the track', () => {
  assert.equal(DELIVERY_START, 940);
  assert.equal(MISSED_DELIVERY_PENALTY, 6);
  assert.ok(BAY_SCORE_START < BAY_SCORE_END);
  assert.equal(BAY_MISS_DISTANCE, BAY_SCORE_END + 12);
  assert.ok(BAY_MISS_DISTANCE < TRACK_END, 'the miss reset happens before the next section connector');
  // Plan: the zone grows to roughly 46 m (the old bay was 14 m).
  const length = BAY_SCORE_END - BAY_SCORE_START;
  assert.ok(length >= 30 && length <= 60, `scoring length ${length}`);
  assert.ok(BAY_SCORE_START <= DELIVERY_START && BAY_SCORE_END >= DELIVERY_END, 'the new zone contains the old bay');
  assert.ok(DELIVERY_HALF_WIDTH === 1.35);
});

test('landing at the start of the scoring range delivers; just before it does not', () => {
  const early = lineup(BAY_SCORE_START - 1);
  assert.deepEqual(stepOnce(early).includes('deliver'), false);
  assert.equal(early.phase, 'run');
  const run = lineup(BAY_SCORE_START);
  assert.ok(stepOnce(run).includes('deliver'));
  assert.equal(run.phase, 'delivery');
  assert.equal(run.deliveries, 1);
});

test('landing at the end of the scoring range delivers, and just past it does not yet reset', () => {
  const edge = lineup(BAY_SCORE_END - 0.5);
  assert.ok(stepOnce(edge).includes('deliver'));
  assert.equal(edge.phase, 'delivery');
  const past = lineup(BAY_SCORE_END + 1);
  const cues = stepOnce(past);
  assert.equal(cues.includes('deliver'), false);
  assert.equal(past.phase, 'run');
  assert.equal(past.deliveries, 0);
  assert.ok(past.distance > BAY_SCORE_END, 'no reset until the miss threshold');
  assert.ok(past.distance < BAY_MISS_DISTANCE);
});

test('a landing mid-zone scores on the old and the new part of the pad, outside the width it does not', () => {
  for (const distance of [BAY_SCORE_START + 1, (BAY_SCORE_START + BAY_SCORE_END) / 2, DELIVERY_START, DELIVERY_END]) {
    const run = lineup(distance);
    assert.ok(stepOnce(run).includes('deliver'), `distance ${distance}`);
  }
  const wide = lineup((BAY_SCORE_START + BAY_SCORE_END) / 2, DELIVERY_HALF_WIDTH + 0.3);
  assert.equal(stepOnce(wide).includes('deliver'), false);
  const edge = lineup((BAY_SCORE_START + BAY_SCORE_END) / 2, DELIVERY_HALF_WIDTH - 0.05);
  assert.ok(stepOnce(edge).includes('deliver'));
});

test('passing the miss threshold costs 6 s and resets to the checkpoint', () => {
  const run = lineup(BAY_MISS_DISTANCE + 0.5);
  run.checkpoint = 900;
  const before = run.elapsed;
  const cues = stepOnce(run);
  assert.equal(cues.includes('deliver'), false);
  assert.equal(run.phase, 'run');
  assert.ok(Math.abs(run.elapsed - (before + MISSED_DELIVERY_PENALTY + STEP)) < 1e-9, `elapsed ${run.elapsed}`);
  assert.equal(run.distance, 900);
  assert.equal(run.offset, 0);
  assert.equal(run.deliveries, 0);
});

test('just under the miss threshold has not reset yet', () => {
  const run = lineup(BAY_MISS_DISTANCE - 1);
  run.checkpoint = 900;
  stepOnce(run);
  assert.ok(run.distance > BAY_SCORE_END);
  assert.equal(run.elapsed < 10.1, true);
});

test('the beat timeline is ordered and the tally finishes at or before the control handoff', () => {
  assert.ok(BEAT_THROW > 0 && BEAT_THROW < BEAT_CATCH);
  assert.ok(BEAT_CATCH <= BEAT_TALLY_START);
  assert.ok(BEAT_TALLY_START < BEAT_TALLY_END);
  assert.ok(BEAT_TALLY_END <= DELIVERY_CUT, 'tally finished before control returns');
  assert.ok(BEAT_SKIP_MIN >= BEAT_THROW && BEAT_SKIP_MIN < BEAT_TALLY_END, 'skip allowed only after the throw');
  assert.ok(BEAT_SWEEP_IN > 0 && BEAT_SWEEP_OUT > 0);
  assert.ok(BEAT_SWEEP_IN + BEAT_SWEEP_OUT <= DELIVERY_CUT + 1e-9, 'camera sweep fits the beat');
  assert.ok(DELIVERY_CUT >= 2.5 && DELIVERY_CUT <= 3.5, `beat length ${DELIVERY_CUT} s (target about 3)`);
});

test('deliveryTally is complete from BEAT_TALLY_END on and reaches the full time bonus exactly', () => {
  const run = lineup(DELIVERY_START);
  stepOnce(run);
  assert.equal(run.phase, 'delivery');
  run.deliveryTime = 0;
  assert.equal(deliveryTally(run).counted, 0);
  run.deliveryTime = BEAT_TALLY_END;
  const done = deliveryTally(run);
  assert.equal(done.counted, done.timePoints);
  assert.equal(done.total, Math.floor(run.score));
  run.deliveryTime = BEAT_TALLY_START;
  assert.equal(deliveryTally(run).counted, 0);
  run.deliveryTime = (BEAT_TALLY_START + BEAT_TALLY_END) / 2;
  const half = deliveryTally(run);
  assert.ok(half.counted > 0 && half.counted < half.timePoints);
});

test('the delivery phase lasts DELIVERY_CUT seconds of simulation, then control returns', () => {
  const run = lineup(BAY_SCORE_START + 5);
  stepOnce(run);
  assert.equal(run.phase, 'delivery');
  let steps = 0;
  while (run.phase === 'delivery' && steps < 1000) { stepOnce(run); steps++; }
  assert.equal(run.phase, 'run');
  assert.ok(Math.abs(steps * STEP - DELIVERY_CUT) <= 2 * STEP, `${steps} steps`);
});

test('deliveryVariants is deterministic, valid, never repeats a customer and reaches every variant', () => {
  const customers = new Set(['commuter', 'market-shopper', 'record-shop-regular']);
  const poses = new Set(['fist-pump', 'arms-up', 'box-flourish']);
  const seenCustomers = new Set<string>();
  const seenPoses = new Set<string>();
  for (let seed = 0; seed < 50; seed++) {
    let previous: string | undefined;
    for (let delivery = 1; delivery <= 12; delivery++) {
      const a = deliveryVariants(seed, delivery);
      assert.deepEqual(deliveryVariants(seed, delivery), a);
      assert.ok(customers.has(a.customer) && poses.has(a.riderPose));
      assert.notEqual(a.customer, previous, `seed ${seed} delivery ${delivery}`);
      previous = a.customer;
      seenCustomers.add(a.customer);
      seenPoses.add(a.riderPose);
    }
  }
  assert.equal(seenCustomers.size, 3);
  assert.equal(seenPoses.size, 3);
});
