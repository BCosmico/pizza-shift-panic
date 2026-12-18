import assert from 'node:assert/strict';
import test from 'node:test';
import { createTipsBurst, MAX_COINS } from '../src/tips-burst.ts';
import { emptyTips } from '../src/tips.ts';

test('driving gains immediately count up and share one rising label and tick', () => {
  let ticks = 0;
  const burst = createTipsBurst(() => false, 7, () => { ticks++; });
  const first = { ...emptyTips(), shortcuts: 15 };
  burst.earn(emptyTips(), first, 'run');
  assert.equal(burst.shown, 15);
  assert.equal(burst.drivingLabel()?.text, '+15');
  assert.ok(burst.bump > 0 && burst.bump < 0.3);
  burst.updateDriving(0.35);
  assert.ok(burst.drivingLabel()!.rise > 0);
  assert.ok(burst.drivingLabel()!.alpha < 1);

  const second = { ...first, closeCalls: 5, escapes: 15, achievements: 25 };
  burst.earn(first, second, 'run');
  assert.equal(burst.shown, 60);
  assert.equal(burst.drivingLabel()?.text, '+35');
  assert.equal(ticks, 1);
  assert.equal(burst.queued + burst.live, 0);
  assert.equal(burst.label(), undefined);
  burst.updateDriving(0.599);
  assert.ok(burst.drivingLabel());
  burst.updateDriving(0.001);
  assert.equal(burst.drivingLabel(), undefined);
  burst.earn(second, { ...second, closeCalls: 10 }, 'run');
  assert.equal(ticks, 2);
  assert.equal(burst.drivingLabel()?.text, '+5');
});

test('achievement and daily tips count immediately and silently', () => {
  const burst = createTipsBurst(() => false, 7, () => assert.fail('unexpected tick'));
  const achievement = { ...emptyTips(), achievements: 25 };
  burst.earn(emptyTips(), achievement, 'run');
  assert.equal(burst.shown, 25);
  burst.earn(achievement, { ...achievement, daily: 137 }, 'timeout');
  assert.equal(burst.shown, 162);
  assert.equal(burst.queued + burst.live, 0);
  assert.equal(burst.bump, 0);
  assert.equal(burst.drivingLabel(), undefined);
  assert.equal(burst.label(), undefined);
});

test('the delivery shower waits for a complete stop and lands before the handoff', () => {
  let ticks = 0;
  const burst = createTipsBurst(() => false, 7, () => { ticks++; });
  const before = { ...emptyTips(), closeCalls: 5 };
  burst.earn(emptyTips(), before, 'run');
  burst.earn(before, { ...before, deliveries: 50, achievements: 25 }, 'delivery');
  burst.updateDelivery(0.8, false, 2);
  assert.equal(burst.queued, MAX_COINS);
  assert.equal(burst.live, 0);
  assert.equal(burst.shown, 30);
  assert.equal(burst.label(), undefined);
  assert.equal(burst.drivingLabel(), undefined);
  assert.equal(ticks, 1);

  const seen = new Set<number>();
  for (let frame = 0; frame < 118; frame++) {
    burst.updateDelivery(1 / 60, true, 118 / 60);
    seen.add(burst.shown);
    assert.ok(burst.shown <= 80);
    assert.ok(burst.live <= MAX_COINS);
    if (frame === 0) {
      assert.equal(burst.live, MAX_COINS);
      assert.equal(burst.label()?.text, '+50 TIP');
    }
  }
  assert.ok(seen.size > 20);
  assert.equal(burst.shown, 80);
  assert.equal(ticks, 51);
  assert.equal(burst.live, 0);
  assert.equal(burst.label(), undefined);
});

test('capped showers still count every tip with uneven coin values', () => {
  const burst = createTipsBurst(() => false);
  burst.earn(emptyTips(), { ...emptyTips(), deliveries: 137 }, 'delivery');
  burst.updateDelivery(0.5, true, 3);
  const geometry = { cx: 240, cy: 135, tx: 420, ty: 40, unit: 1 };
  const coins = burst.coins(geometry);
  assert.equal(coins.length, MAX_COINS);
  for (const pose of coins) assert.ok(Math.hypot(pose.x - geometry.cx, pose.y - geometry.cy) <= 35);
  burst.updateDelivery(3, true, 3);
  assert.equal(burst.shown, 137);
  assert.equal(burst.live, 0);
});

test('pause preserves driving feedback and reset clears driving and delivery effects', () => {
  const burst = createTipsBurst(() => false);
  const before = { ...emptyTips(), escapes: 15 };
  burst.earn(emptyTips(), before, 'run');
  burst.updateDriving(0.2);
  const pose = burst.drivingLabel();
  burst.updateDriving(0);
  assert.deepEqual(burst.drivingLabel(), pose);
  burst.earn(before, { ...before, deliveries: 50 }, 'delivery');
  burst.updateDelivery(0.8, true, 2);
  assert.ok(burst.live > 0);
  burst.reset(0);
  assert.equal(burst.shown, 0);
  assert.equal(burst.live + burst.queued, 0);
  assert.equal(burst.drivingLabel(), undefined);
  assert.equal(burst.label(), undefined);
  burst.updateDelivery(3, true, 3);
  assert.equal(burst.shown, 0);
});

test('reduced motion silently settles both presentations', () => {
  let reduced = false;
  let ticks = 0;
  const burst = createTipsBurst(() => reduced, 7, () => { ticks++; });
  const driving = { ...emptyTips(), shortcuts: 15 };
  burst.earn(emptyTips(), driving, 'run');
  reduced = true;
  burst.updateDriving(0);
  assert.equal(burst.drivingLabel(), undefined);
  assert.equal(burst.shown, 15);
  const delivered = { ...driving, deliveries: 50 };
  burst.earn(driving, delivered, 'delivery');
  assert.equal(burst.shown, 65);
  assert.equal(burst.live + burst.queued, 0);

  reduced = false;
  burst.earn(delivered, { ...delivered, deliveries: 100 }, 'delivery');
  burst.updateDelivery(0.3, true, 2);
  assert.equal(burst.live, 50);
  reduced = true;
  burst.updateDriving(0);
  assert.equal(burst.shown, 115);
  assert.equal(burst.live + burst.queued, 0);
  assert.equal(burst.label(), undefined);
  assert.equal(ticks, 1);
});

test('alley, achievement and daily bonuses at delivery never join the 50-coin shower', () => {
  let ticks = 0;
  const burst = createTipsBurst(() => false, 7, () => { ticks++; });
  const earned = { ...emptyTips(), deliveries: 50, shortcuts: 15, achievements: 25, daily: 100 };
  burst.earn(emptyTips(), earned, 'delivery');
  assert.equal(burst.shown, 140);
  assert.equal(burst.queued, 50);
  assert.equal(burst.drivingLabel()?.text, '+15');
  assert.equal(ticks, 1);
  burst.updateDriving(0.6);
  assert.equal(burst.drivingLabel(), undefined);
  burst.updateDelivery(0.1, true, 2);
  assert.equal(burst.label()?.text, '+50 TIP');
  burst.updateDelivery(2, true, 1.9);
  assert.equal(burst.shown, 190);
  assert.equal(burst.live + burst.queued, 0);
});
