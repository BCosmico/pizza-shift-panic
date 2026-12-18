// Regression for the delivery overhaul (plan Acceptance: no cue pays twice across retry, reload and repeated
// results rendering). Uses only the existing progression API, so it runs before the overhaul merges.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun } from '../src/game.ts';
import type { Cue } from '../src/game.ts';
import { createProgression, profileKey } from '../src/progression.ts';
import { totalTips } from '../src/tips.ts';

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
