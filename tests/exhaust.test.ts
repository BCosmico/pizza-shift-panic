import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKFIRE_DURATION, backfire, boostCore, boostEntry, CORE_FULL_BOOST, CORE_MIN_BOOST,
  createExhaustFx, IGNITION_DURATION, ignition, noBoost,
} from '../src/exhaust.ts';

const STEP = 1 / 60;

test('a boost entry fires once, never on a refresh while already boosting', () => {
  const run = { boost: 0 };
  const trace = noBoost();
  // The first frame ever drawn has no previous Run, so a mid-boost start is not an entry.
  assert.equal(boostEntry(trace, run), false);
  trace.run = run;
  trace.boost = 0;

  run.boost = STEP;
  assert.equal(boostEntry(trace, run), true, '0 to >0 on the same Run');
  trace.run = run;
  trace.boost = 1.4;
  run.boost = 2.45;
  assert.equal(boostEntry(trace, run), false, 'a refresh while boosting is not an entry');
  trace.boost = 0.5;
  run.boost = 0.5;
  assert.equal(boostEntry(trace, run), false);

  trace.boost = 0;
  run.boost = 1;
  assert.equal(boostEntry(trace, run), true, 'a fresh entry after the boost drained');
});

test('a new Run (retry) never counts as an entry', () => {
  const first = { boost: 0 };
  const retry = { boost: 0.5 };
  const trace = { run: first, boost: 0.5 };
  assert.equal(boostEntry(trace, retry), false, 'different Run object');
  assert.equal(boostEntry(trace, { boost: 0 }), false);
});

test('the backfire and the ignition puff re-arm on entry and count down by step', () => {
  assert.equal(BACKFIRE_DURATION, 0.07);
  assert.equal(backfire(0, true, STEP), BACKFIRE_DURATION);
  assert.equal(backfire(0.05, false, STEP), 0.05 - STEP);
  assert.equal(backfire(0.01, false, STEP), 0, 'never negative');
  assert.equal(backfire(0.04, true, STEP), BACKFIRE_DURATION, 'a later entry re-arms it');
  assert.equal(backfire(0.05, false, 0), 0.05, 'a zero step leaves it alone');

  assert.equal(ignition(0, true, STEP), IGNITION_DURATION);
  assert.equal(ignition(0.2, false, STEP), 0.2 - STEP);
  assert.equal(ignition(0.001, false, STEP), 0);
  assert.ok(IGNITION_DURATION > BACKFIRE_DURATION);
});

test('the warm core only lights at high boost', () => {
  assert.equal(boostCore(0), 0);
  assert.equal(boostCore(CORE_MIN_BOOST), 0);
  assert.equal(boostCore(CORE_FULL_BOOST), 1);
  assert.equal(boostCore(2.45), 1);
  const half = boostCore((CORE_MIN_BOOST + CORE_FULL_BOOST) / 2);
  assert.ok(half > 0.4 && half < 0.6);
});

test('the frame tracker draws the backfire for about 70 ms and one ignition puff per entry', () => {
  const tracker = createExhaustFx();
  const run = { boost: 0 };
  assert.deepEqual(tracker.frame(run, STEP), { entry: false, backfire: 0, ignition: 0 });

  run.boost = 2.05;
  let flashFrames = 0;
  let puffFrames = 0;
  for (let i = 0; i < 60; i++) {
    const fx = tracker.frame(run, STEP);
    if (fx.entry) assert.equal(i, 0, 'entry only on the first boosting frame');
    if (fx.backfire > 0) flashFrames++;
    if (fx.ignition > 0) puffFrames++;
    // A refresh mid-boost must neither retrigger nor extend either timer.
    if (i === 10) run.boost = 2.45;
  }
  assert.equal(flashFrames, Math.ceil(BACKFIRE_DURATION / STEP), '70 ms at 60 Hz');
  assert.equal(puffFrames, Math.ceil(IGNITION_DURATION / STEP));
  assert.deepEqual(tracker.frame(run, STEP), { entry: false, backfire: 0, ignition: 0 });

  // Drain, then enter again: the trackers re-arm for the second entry only.
  run.boost = 0;
  tracker.frame(run, STEP);
  run.boost = 1.5;
  assert.equal(tracker.frame(run, STEP).entry, true);
});
