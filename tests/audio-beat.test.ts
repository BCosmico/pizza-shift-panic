import assert from 'node:assert/strict';
import test from 'node:test';
import { createBeatTrigger, createTickLimiter, LATE_LIMIT } from '../src/audio-beat.ts';
import { createTipsBurst } from '../src/tips-burst.ts';
import { emptyTips } from '../src/tips.ts';

const times = { catch: 0.9, cheer: 1.04 };
const run = (trigger: ReturnType<typeof createBeatTrigger>, owner: object, from: number, to: number, phase = 'delivery') => {
  const events: string[] = [];
  for (let t = from; t <= to + 1e-9; t += 1 / 60) events.push(...trigger.update(owner, phase, t));
  return events;
};

test('catch and cheer each fire once while the delivery beat plays through', () => {
  const trigger = createBeatTrigger(times);
  assert.deepEqual(run(trigger, {}, 0, 5), ['catch', 'cheer']);
});

test('repeat observations at the same time and long frames never double-fire', () => {
  const trigger = createBeatTrigger(times);
  const owner = {};
  assert.deepEqual(trigger.update(owner, 'delivery', 0.85), []);
  assert.deepEqual(trigger.update(owner, 'delivery', 1.0), ['catch']);
  assert.deepEqual(trigger.update(owner, 'delivery', 1.0), []);
  assert.deepEqual(trigger.update(owner, 'delivery', 1.05), ['cheer']);
  assert.deepEqual(trigger.update(owner, 'delivery', 2), []);
});

test('a frozen delivery clock (pause) stays silent and resumes without repeats', () => {
  const trigger = createBeatTrigger(times);
  const owner = {};
  trigger.update(owner, 'delivery', 0.8);
  for (let i = 0; i < 30; i++) assert.deepEqual(trigger.update(owner, 'delivery', 0.8), []);
  assert.deepEqual(trigger.update(owner, 'delivery', 0.92), ['catch']);
});

test('it re-arms for the next delivery and for a retry', () => {
  const trigger = createBeatTrigger(times);
  const owner = {};
  assert.deepEqual(run(trigger, owner, 0, 2), ['catch', 'cheer']);
  assert.deepEqual(trigger.update(owner, 'run', 2), []);
  assert.deepEqual(run(trigger, owner, 0, 2), ['catch', 'cheer']);
  assert.deepEqual(run(trigger, owner, 0, 2), ['catch', 'cheer'], 'time moving backwards re-arms');
  assert.deepEqual(run(trigger, {}, 0, 2), ['catch', 'cheer'], 'a new run object re-arms');
});

test('outside the delivery phase (run, timeout, menu) nothing fires', () => {
  for (const phase of ['run', 'timeout', 'menu', 'countdown']) {
    assert.deepEqual(run(createBeatTrigger(times), {}, 0, 5, phase), []);
  }
});

test('observing the phase long after the beat skips the sound instead of playing it late', () => {
  const trigger = createBeatTrigger(times);
  assert.deepEqual(trigger.update({}, 'delivery', times.catch + LATE_LIMIT + 0.5), []);
  assert.deepEqual(createBeatTrigger(times).update({}, 'delivery', times.catch + 0.1), ['catch']);
});

test('tick limiter allows at most one tick per gap and climbs then resets the pitch', () => {
  const limiter = createTickLimiter(0.04, 4, 0.18);
  const played: number[] = [];
  for (let i = 0; i < 100; i++) {
    const step = limiter.take(i * 0.01);
    if (step !== undefined) played.push(step);
  }
  assert.ok(played.length >= 20 && played.length <= 25, `100 coins in one second play about 25 ticks, got ${played.length}`);
  assert.deepEqual(played.slice(0, 6), [0, 1, 2, 3, 3, 3]);
  assert.equal(limiter.take(5), 0, 'a pause resets the ladder');
  assert.equal(limiter.take(5.01), undefined);
  assert.equal(limiter.take(5.05), 1);
});

test('a 50-coin burst lands every coin once, and the limiter keeps ticks well under the coin count', () => {
  let landed = 0;
  const limiter = createTickLimiter();
  let ticks = 0;
  let now = 0;
  const burst = createTipsBurst(() => false, 7, () => { landed++; if (limiter.take(now) !== undefined) ticks++; });
  burst.earn(emptyTips(), { ...emptyTips(), deliveries: 50 }, 'delivery');
  for (let i = 0; i < 60 * 6; i++) { now += 1 / 60; burst.updateDelivery(1 / 60, true, 3); }
  assert.equal(landed, 50);
  assert.equal(burst.shown, 50);
  assert.ok(ticks > 5 && ticks <= 50);
  burst.updateDelivery(1, true, 3);
  assert.equal(landed, 50, 'no coin lands twice');
});

test('reset and reduced motion never call the landing hook', () => {
  let landed = 0;
  const burst = createTipsBurst(() => false, 7, () => { landed++; });
  burst.earn(emptyTips(), { ...emptyTips(), deliveries: 10 }, 'delivery');
  burst.updateDelivery(0.1, true, 3);
  burst.reset(0);
  for (let i = 0; i < 300; i++) burst.updateDelivery(1 / 60, true, 3);
  assert.equal(landed, 0);
  const reduced = createTipsBurst(() => true, 7, () => { landed++; });
  reduced.earn(emptyTips(), { ...emptyTips(), deliveries: 10 }, 'delivery');
  for (let i = 0; i < 300; i++) reduced.updateDelivery(1 / 60, true, 3);
  assert.equal(landed, 0);
});
