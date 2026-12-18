import assert from 'node:assert/strict';
import test from 'node:test';
import { BEAT_TALLY_END, createRun, step } from '../src/game.ts';
import { emptyRecords, updateRecords } from '../src/records.ts';
import { DELIVERY_START, STEP } from '../src/stage.ts';

test('delivery banks the final score and charged time once through tally and restart', () => {
  const run = createRun('run');
  run.distance = DELIVERY_START;
  run.offset = run.course.deliveryOffset;
  run.totalTime = 20;
  run.elapsed = 22;
  let records = emptyRecords();
  for (let frame = 0; frame < Math.ceil((BEAT_TALLY_END + 0.1) / STEP); frame++) {
    step(run, { steer: 0 }, cue => { records = updateRecords(records, run, cue); });
  }
  assert.equal(run.phase, 'delivery');
  assert.deepEqual(records, {
    ...emptyRecords(), score: run.score, deliveries: 1, pizzas: 1,
    longestShift: 20.02, fastestDelivery: 22.02,
  });
  assert.equal(updateRecords(records, run, 'restart'), records);
});

test('delivery streaks reset each shift while lifetime pizzas accumulate across ties', () => {
  const first = createRun('delivery');
  first.deliveries = 1;
  first.elapsed = first.totalTime = 23;
  let records = updateRecords(emptyRecords(), first, 'deliver');
  first.deliveries++;
  first.elapsed = 21;
  first.totalTime = 45;
  records = updateRecords(records, first, 'deliver');
  const next = createRun('delivery');
  next.deliveries = 1;
  next.elapsed = next.totalTime = 21 - 1e-10;
  records = updateRecords(records, next, 'deliver');
  next.deliveries++;
  next.elapsed = 22;
  next.totalTime = 44;
  assert.deepEqual(updateRecords(records, next, 'deliver'), {
    ...emptyRecords(), pizzas: 4, deliveries: 2, fastestDelivery: 21, longestShift: 45,
  });
});

test('perfect escapes and landed jumps survive a later crash and timeout', () => {
  const run = createRun('run');
  run.bestJump = 5.25;
  run.score = 800;
  const previous = Object.freeze(emptyRecords());
  const records = updateRecords(previous, run, 'perfect');
  assert.equal(updateRecords(records, run, 'escape'), records);
  run.score -= 75;
  run.peakHeight = 7;
  run.totalTime = 30;
  const final = updateRecords(records, run, 'timeout');
  assert.deepEqual(final, {
    ...emptyRecords(), bestJump: 5.25, score: 800, perfectEscapes: 1, longestShift: 30,
  });
  assert.equal(updateRecords(final, run, 'timeout'), final);
});

test('active restart saves progress without finishing a delivery or counting a pizza catch', () => {
  const run = createRun('run');
  run.elapsed = run.totalTime = 10 + STEP;
  run.score = 200;
  const caught = updateRecords(emptyRecords(), run, 'catch');
  assert.deepEqual(caught, { ...emptyRecords(), score: 200 });
  assert.deepEqual(updateRecords(caught, run, 'restart'), { ...caught, longestShift: 10.02 });
});
