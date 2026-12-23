// Regression for the delivery overhaul (plan Acceptance: no cue pays twice across retry, reload and repeated
// results rendering). Uses only the existing progression API, so it runs before the overhaul merges.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step } from '../src/game.ts';
import type { Cue } from '../src/game.ts';
import { createProgression, profileKey } from '../src/progression.ts';
import { totalTips } from '../src/tips.ts';
import { BAY_MISS_DISTANCE, BAY_SCORE_START, makeCourse, setSliceTrails, TRACK_END } from '../src/stage.ts';

function memory() {
  let saved: string | null = null;
  return {
    getItem: () => saved,
    setItem(key: string, value: string) { assert.equal(key, profileKey); saved = value; },
  };
}

const tipRun = (section: number, deliveries: number) => {
  const run = createRun('run');
  run.section = section;
  run.deliveries = deliveries;
  return run;
};

test('tip cues repeated in one shift pay once per course and per event', () => {
  const store = memory();
  const progress = createProgression(() => store);
  const run = tipRun(0, 1);
  for (const cue of ['deliver', 'deliver', 'rooftop', 'rooftop', 'truckClear', 'perfect', 'escape'] as Cue[]) {
    progress.record(run, cue);
  }
  const tips = progress.snapshot().tips;
  assert.equal(tips.deliveries, 50);
  assert.equal(tips.shortcuts, 15);
  assert.equal(tips.escapes, 15, 'one escape per course, whichever cue lands first');
  const total = totalTips(tips);
  for (let n = 0; n < 5; n++) progress.record(run, 'deliver'); // repeated results rendering or cue replay
  assert.equal(totalTips(progress.snapshot().tips), total);
  assert.equal(progress.snapshot().profile.balance, progress.snapshot().before.balance + total);
});

test('retry and reload never re-pay a banked shift', () => {
  const store = memory();
  const first = createProgression(() => store);
  const run = tipRun(0, 1);
  first.record(run, 'deliver');
  first.record(run, 'rooftop');
  const afterFirst = first.snapshot();
  const banked = afterFirst.profile.balance;
  assert.ok(banked >= 65, `delivery 50 + shortcut 15 (+ achievements), got ${banked}`);
  // Reading the same results many times does not move the balance.
  for (let n = 0; n < 10; n++) assert.equal(first.snapshot().profile.balance, banked);
  // Retry: a new shift starts at zero tips and the balance stays.
  first.start(run);
  assert.equal(totalTips(first.snapshot().tips), 0);
  assert.equal(first.snapshot().profile.balance, banked);
  // The same cues replayed on a fresh run pay only the new shift, once.
  const retry = tipRun(0, 1);
  first.record(retry, 'deliver');
  first.record(retry, 'deliver');
  const retryTips = totalTips(first.snapshot().tips);
  assert.equal(first.snapshot().profile.balance, banked + retryTips);
  // Reload: the saved profile is read back and nothing is added.
  const reloaded = createProgression(() => store);
  assert.equal(reloaded.snapshot().profile.balance, banked + retryTips);
  assert.equal(totalTips(reloaded.snapshot().tips), 0);
  assert.equal(createProgression(() => store).snapshot().profile.balance, banked + retryTips);
});

test('the ad boost doubles the shift once and a repeated grant or results render does not double again', () => {
  const store = memory();
  const progress = createProgression(() => store);
  const run = tipRun(0, 1);
  progress.record(run, 'deliver');
  const snapshot = progress.snapshot();
  const shift = totalTips(snapshot.tips);
  assert.equal(progress.grantTipBoost('ad-1'), true);
  assert.equal(progress.grantTipBoost('ad-1'), false);
  assert.equal(progress.grantTipBoost('ad-2'), false);
  // The shift total shown on the tips plate stays the undoubled amount; only the bank doubles.
  assert.equal(totalTips(progress.snapshot().tips), shift);
  assert.equal(progress.snapshot().profile.balance, snapshot.before.balance + shift * 2);
});

test('slice cues pay once each, the set bonus once, and repeated replays or results renders add nothing', () => {
  setSliceTrails('force');
  const course = makeCourse(0, 12);
  setSliceTrails();
  const store = memory();
  const progress = createProgression(() => store);
  const run = createRun('run', 168);
  run.course = { ...course, hazards: [] };
  progress.start(createRun('menu'));
  const { slices } = course.sliceTrail!;
  for (let i = 0; i < slices.length; i++) {
    run.slicesCollected.add(i);
    progress.record(run, 'slice');
    progress.record(run, 'slice');
  }
  assert.equal(progress.snapshot().tips.slices, 10, 'five slices at 2 each, repeats add nothing');
  progress.record(run, 'sliceSet');
  const set = totalTips(progress.snapshot().tips);
  assert.equal(progress.snapshot().tips.slices, 20);
  for (let n = 0; n < 5; n++) {
    progress.record(run, 'sliceSet');
    progress.record(run, 'slice');
  }
  const after = progress.snapshot();
  assert.equal(totalTips(after.tips), set, 'replays do not add tips');
  assert.equal(after.profile.balance, after.before.balance + set);
});

test('a partial set, a missed bay and the next delivery each pay their own slices once in one shift', (context) => {
  setSliceTrails('force');
  context.after(() => setSliceTrails());
  const store = memory();
  const progress = createProgression(() => store);
  const run = createRun('run', 8);
  progress.start(createRun('menu'));
  const cues: Cue[] = [];
  const emit = (cue: Cue) => {
    cues.push(cue);
    progress.record(run, cue);
  };
  // Traffic is left out so only the trail and the bay decide what happens.
  const clearStreet = () => {
    run.course = { ...run.course, hazards: [] };
    run.hazardAges = run.hazardGaps = run.hazardSides = [];
  };
  // Rides the trail from just before its ramp, taking `count` slices and then keeping wide of the rest.
  const ride = (count: number) => {
    const { ramp, slices, end } = run.course.sliceTrail!;
    Object.assign(run, { distance: ramp.lip - 1, offset: ramp.offset, speed: 32 });
    while (run.distance < end) {
      const next = slices.find(slice => slice.distance > run.distance);
      const target = run.slicesCollected.size < count && next ? next.offset : 6.5;
      step(run, { steer: Math.max(-1, Math.min(1, (target - run.offset) * 1.4)) }, emit);
    }
    assert.equal(run.slicesCollected.size, count);
  };

  clearStreet();
  ride(2);
  assert.equal(progress.snapshot().tips.slices, 4);

  Object.assign(run, { distance: BAY_MISS_DISTANCE - 0.1, offset: -run.course.deliveryOffset, checkpoint: 900 });
  step(run, { steer: 0 }, emit);
  assert.ok(cues.includes('recovery'));
  assert.equal(run.distance, 900);
  assert.equal(progress.snapshot().tips.slices, 4);

  Object.assign(run, { distance: BAY_SCORE_START, offset: run.course.deliveryOffset });
  step(run, { steer: 0 }, emit);
  assert.ok(cues.includes('deliver'));
  while (run.phase === 'delivery') step(run, { steer: 0 }, emit);
  run.distance = TRACK_END - 0.1;
  step(run, { steer: 0 }, emit);
  assert.equal(run.section, 1);
  assert.equal(progress.snapshot().tips.slices, 4);

  clearStreet();
  ride(5);
  assert.equal(progress.snapshot().tips.slices, 4 + 20);
  assert.equal(cues.filter(cue => cue === 'slice').length, 7);
  const { profile, before, tips } = progress.snapshot();
  assert.equal(profile.balance, before.balance + totalTips(tips));
});

test('a ticket and its rank pay once across repeats, results reads, boost, restart and reload', () => {
  const store = memory();
  const progress = createProgression(() => store);
  progress.start(createRun('menu'));
  const run = tipRun(0, 1);
  run.closeCalls = run.jumps = 3;
  for (let n = 0; n < 3; n++) progress.record(run, 'deliver');
  assert.equal(progress.snapshot().tips.tickets, 190);
  const shift = totalTips(progress.snapshot().tips);
  for (let n = 0; n < 5; n++) assert.equal(progress.snapshot().profile.balance, shift);
  assert.equal(progress.grantTipBoost('ad-1'), true);
  assert.equal(progress.snapshot().profile.balance, shift * 2, 'the ad boost doubles ticket tips too');
  progress.start(run);
  const reloaded = createProgression(() => store);
  assert.equal(reloaded.snapshot().profile.balance, shift * 2);
  reloaded.start(createRun('menu'));
  reloaded.record(tipRun(0, 1), 'deliver');
  assert.equal(reloaded.snapshot().tips.tickets, 0);
});
