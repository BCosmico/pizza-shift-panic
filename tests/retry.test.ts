import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, deliverySecondsLeft, LIMIT, retryRun, step } from '../src/game.ts';
import { STEP } from '../src/stage.ts';

test('retry clears a wipeout and restores steering in under one second without charging the clock', () => {
  const previous = createRun('run', 1250);
  for (let tick = 0; tick < 120 && !previous.crash; tick++) step(previous, { steer: 1 }, () => {});
  assert.ok(previous.crash);
  previous.boost = 1;
  previous.usedPads.add(0);
  const run = retryRun(previous, 61);
  assert.equal(run.course.seed, 61);
  assert.equal(run.phase, 'countdown');
  assert.equal(run.crash, undefined);
  assert.equal(run.impact, 0);
  assert.equal(run.boost, 0);
  assert.equal(run.usedPads.size, 0);
  assert.equal(run.score, 0);
  assert.equal(run.distance, 0);
  assert.equal(run.offset, 0);
  const cues: string[] = [];
  let ticks = 0;
  while (run.offset === 0 && ticks < 60) {
    if (run.phase === 'countdown') assert.equal(deliverySecondsLeft(run), LIMIT);
    step(run, { steer: -1 }, cue => cues.push(cue));
    ticks++;
  }
  assert.deepEqual(cues, ['go']);
  assert.ok(run.offset < 0);
  assert.ok(ticks * STEP < 1);
  assert.equal(run.elapsed, 2 * STEP);
});

test('timeout retry starts delivery one with a fresh seed even if the random draw repeats', () => {
  const previous = createRun('countdown', 0xffffffff);
  assert.equal(previous.countdown, 2.5);
  previous.phase = 'timeout';
  previous.section = previous.deliveries = 4;
  previous.elapsed = LIMIT;
  const run = retryRun(previous, previous.course.seed);
  assert.equal(run.course.seed, 0);
  assert.equal(run.section, 0);
  assert.equal(run.deliveries, 0);
  assert.equal(deliverySecondsLeft(run), LIMIT);
});
