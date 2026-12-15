import assert from 'node:assert/strict';
import test from 'node:test';
import { achievements, nextAchievement, updateAchievements } from '../src/achievements.ts';
import { createRun, deliveryLimit } from '../src/game.ts';
import type { Cue } from '../src/game.ts';
import { emptyRecords } from '../src/records.ts';
import { STEP } from '../src/stage.ts';

test('results count down to the next lifetime unlock and retire completed goals', () => {
  const saved = { ...emptyRecords(), pizzas: 9 };
  assert.equal(nextAchievement(['first-slice'], saved)?.goal, '1 pizza to go.');
  assert.equal(nextAchievement(['first-slice', 'regular'], saved)?.goal, '10 perfect escapes to go.');
  assert.equal(nextAchievement(achievements.map(a => a.id), saved), undefined);
});

const records = emptyRecords();

test('all 17 achievements unlock once, preserving earlier saves and simultaneous awards', () => {
  const run = createRun('run');
  Object.assign(run, { deliveries: 1, elapsed: 22, bestJump: 12, closeCalls: 5 });
  const totals = { ...records, pizzas: 100, perfectEscapes: 10 };
  let saved: string[] = [];
  function award(event: Cue, ...ids: string[]) {
    Object.freeze(saved);
    const updated = updateAchievements(saved, run, event, totals);
    assert.deepEqual(updated, [...saved, ...ids]);
    assert.equal(updateAchievements(updated, run, event, totals), updated);
    saved = updated;
  }
  award('truckClear', 'overdrive');
  award('floodClear', 'high-and-dry');
  award('heliClear', 'wrecking-ball-dodger');
  award('land', 'air-delivery');
  award('near', 'close-shave');
  award('catch', 'safe-hands');
  award('rooftop', 'penthouse');
  award('chain', 'double-jump');
  award('deliver', 'first-slice', 'still-hot', 'clean-start', 'regular', 'employee-of-the-month');
  award('perfect', 'solid-ground', 'escape-artist');
  run.deliveries = 5;
  award('deliver', 'rush-hour');
  run.deliveries = 15;
  award('deliver', 'unpaid-overtime');
  assert.equal(saved.length, 17);
  assert.deepEqual(saved.sort(), achievements.map(a => a.id).sort());
});

test('only successful cues count, with no awards for collisions, restarts or timeouts', () => {
  const run = createRun('run');
  Object.assign(run, { deliveries: 15, bestJump: 12, closeCalls: 5 });
  const saved: string[] = [];
  for (const event of ['go', 'launch', 'hit', 'fall', 'truckHit', 'floodHit', 'heliHit', 'traffic', 'restart', 'timeout'] as const) {
    assert.equal(updateAchievements(saved, run, event, { ...records, pizzas: 100, perfectEscapes: 10 }), saved);
  }
});

test('delivery awards follow the current clock, shift totals and lifetime totals independently', () => {
  const run = createRun('delivery');
  function deliver(count: number, pizzas: number, left = 9) {
    run.deliveries = count;
    run.section = count - 1;
    run.elapsed = deliveryLimit(run.section) - left;
    return updateAchievements(['first-slice'], run, 'deliver', { ...records, pizzas }).slice(1);
  }
  run.hits = 1;
  assert.deepEqual(deliver(1, 9), []);
  run.hits = 0;
  assert.deepEqual(deliver(1, 10), ['clean-start', 'regular']);
  assert.deepEqual(deliver(4, 9, 10 - STEP), []);
  assert.deepEqual(deliver(5, 9, 10), ['still-hot', 'rush-hour']);
  assert.deepEqual(deliver(14, 99), ['rush-hour', 'regular']);
  assert.deepEqual(deliver(15, 100), ['rush-hour', 'unpaid-overtime', 'regular', 'employee-of-the-month']);
});

test('jump, close call and perfect escape thresholds require the matching cue', () => {
  const run = createRun('run');
  run.bestJump = 11.99;
  run.closeCalls = 4;
  assert.deepEqual(updateAchievements([], run, 'land', records), []);
  assert.deepEqual(updateAchievements([], run, 'near', records), []);
  assert.deepEqual(updateAchievements([], run, 'perfect', { ...records, perfectEscapes: 9 }), ['solid-ground']);
  assert.deepEqual(updateAchievements([], run, 'escape', { ...records, perfectEscapes: 10 }), []);
  run.bestJump = 12;
  for (const event of ['land', 'rooftop', 'escape', 'perfect'] as const) {
    assert.ok(updateAchievements([], run, event, records).includes('air-delivery'));
  }
});
