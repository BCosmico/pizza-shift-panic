import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, deliveryLimit, retryRun, step } from '../src/game.ts';
import { meetsOrder, orderHint } from '../src/orders.ts';
import { achievements } from '../src/achievements.ts';
import { shiftAward } from '../src/results.ts';
import { createProgression } from '../src/progression.ts';
import { BAY_MISS_DISTANCE, BAY_SCORE_START, STEP } from '../src/stage.ts';
import { challenge, dailyGoal } from '../src/unlocks.ts';
import { totalTips } from '../src/tips.ts';

test('order thresholds use raw time, individual halves and current-course counters', () => {
  const run = createRun('run');
  run.startNear = 10;
  run.startHits = run.hits = 3;
  assert.ok(meetsOrder(run, 'care'));
  run.hits++;
  assert.equal(meetsOrder(run, 'care'), false);
  for (const delta of [-1, 0, 1]) {
    run.airTicks = 180 + delta;
    run.crateCount = 6 + delta;
    run.closeCalls = 14 + delta;
    run.elapsed = deliveryLimit(0) - 5 - STEP * delta;
    for (const id of ['air', 'danger', 'smash', 'express'] as const)
      assert.equal(meetsOrder(run, id), delta >= 0);
  }
  run.order = 'air';
  assert.match(orderHint(run), /Deliver to earn/);
});

test('miss retains progress, timeout discards it and retry clears awards', () => {
  const run = createRun('run');
  run.order = 'alley';
  run.alley = true;
  run.checkpoint = 900;
  run.distance = BAY_MISS_DISTANCE + 1;
  run.completedOrders = 3;
  step(run, { steer: 0 }, () => {});
  assert.equal(run.distance, 900);
  assert.ok(meetsOrder(run, 'alley'));
  run.elapsed = deliveryLimit(0);
  step(run, { steer: 0 }, () => {});
  assert.equal(run.order, undefined);
  assert.equal(run.completedOrders, 3);
  assert.match(shiftAward(retryRun(run, 12)), /^First Slice/);
});

test('one alley order pays 75, plus 30 for the first ticket, even with duplicate cues, doubles once and stays banked', () => {
  const saved = JSON.stringify({ earned: achievements.map(item => item.id) });
  const progress = createProgression(() => ({ getItem: () => saved, setItem() {} }));
  progress.start(createRun());
  const run = createRun('run');
  run.distance = BAY_SCORE_START;
  run.offset = run.course.deliveryOffset;
  run.order = 'alley';
  run.alley = true;
  step(run, { steer: 0 }, cue => progress.record(run, cue));
  assert.equal(run.alleyDeliveries, 1);
  assert.equal(run.completedOrders, 1);
  progress.record(run, 'deliver');
  assert.equal(totalTips(progress.snapshot().tips), 105);
  assert.equal(progress.snapshot().profile.balance, 105);
  assert.ok(progress.grantTipBoost('one'));
  assert.equal(progress.grantTipBoost('two'), false);
  assert.equal(progress.snapshot().profile.balance, 210);
  progress.start(run);
  assert.equal(progress.snapshot().profile.balance, 210);
  assert.equal(progress.snapshot().tips.orders, 0);
});

test('award priority includes unfinished riding and ignores lifetime and tip totals', () => {
  const run = createRun('timeout');
  const title = () => shiftAward(run).split(' · ')[0];
  run.closeCalls = 4;
  assert.equal(title(), 'First Slice');
  run.deliveries = 1;
  assert.equal(title(), 'Pizza Runner');
  run.closeCalls++;
  assert.equal(title(), 'Traffic Menace');
  run.deliveries = 2;
  run.closeCalls = 9;
  assert.equal(title(), 'Traffic Menace');
  run.closeCalls++;
  run.jumps = 5;
  assert.equal(title(), 'Reckless Professional');
  run.jumps++;
  run.alleyDeliveries = 1;
  assert.equal(title(), 'Airborne Chef');
  run.alleyDeliveries++;
  run.completedOrders = 2;
  assert.equal(title(), 'Shortcut King');
  run.completedOrders++;
  run.deliveries = 3;
  run.hits = 1;
  assert.equal(title(), 'Special Delivery');
  run.hits = 0;
  assert.equal(title(), 'Flawless Courier');
});

test('the final crate on the scoring tick counts alongside the daily win, even across midnight', () => {
  const day = challenge(new Date('2026-12-20T23:59:59Z'));
  const progress = createProgression(() => ({ getItem: () => null, setItem() {} }));
  progress.start(createRun(), day);
  const run = createRun('run', day.seed);
  run.section = run.deliveries = dailyGoal - 1;
  run.distance = BAY_SCORE_START;
  run.offset = run.course.deliveryOffset;
  run.course = { ...run.course, hazards: [
    { kind: 'crates', distance: run.distance, offset: run.offset, length: 1, width: 1 },
  ] };
  run.order = 'smash';
  run.crateCount = 5;
  step(run, { steer: 0 }, cue => progress.record(run, cue));
  assert.equal(run.crateCount, 6);
  assert.equal(run.orderWon, true);
  assert.equal(progress.snapshot().tips.daily, 700); // Bronze, silver and gold land on this one cue.
  assert.equal(progress.snapshot().tips.orders, 25);
  const balance = progress.snapshot().profile.balance;
  const tomorrow = challenge(new Date('2026-12-21T00:00:01Z'));
  assert.notEqual(tomorrow.seed, run.course.seed);
  progress.start(run, day);
  assert.equal(progress.snapshot().daily?.seed, day.seed);
  assert.equal(progress.snapshot().profile.balance, balance);
  progress.start(createRun(), tomorrow);
  assert.equal(progress.snapshot().profile.daily[day.key].won, true);
  assert.equal(progress.snapshot().profile.daily[tomorrow.key], undefined);
});

test('a repeated bay jump cannot farm Air Mail ticks', () => {
  const run = createRun('run');
  run.order = 'air';
  const ramp = run.course.ramps.find(item => item.lip === 922)!;
  const approach = () => {
    run.distance = ramp.lip - .1;
    run.offset = ramp.offset;
    run.speed = 32;
    step(run, { steer: 0 }, () => {});
  };
  approach();
  assert.equal(run.airTicks, 1);
  run.distance = BAY_MISS_DISTANCE + 1;
  step(run, { steer: 0 }, () => {});
  const ticks = run.airTicks;
  approach();
  assert.ok(run.airHeight > 0);
  assert.equal(run.airTicks, ticks);
});
