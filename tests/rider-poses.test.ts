import assert from 'node:assert/strict';
import test from 'node:test';
import { BEAT_CATCH, BEAT_THROW, DELIVERY_CUT } from '../src/game.ts';
import { RIDER_POSES } from '../src/celebration.ts';
import { confettiPiece, CONFETTI_DURATION, deliveryBox, POSE_RELEASE, riderLean, riderPoseState, TILT_SETTLED, BEAT_SETTLE, throwArc } from '../src/rider-poses.ts';

test('the box rides the rack, is thrown at BEAT_THROW, lands at BEAT_CATCH and stays held', () => {
  for (const pose of ['fist-pump', 'arms-up'] as const) {
    assert.equal(deliveryBox(pose, 0, false).stage, 'rack');
    assert.equal(deliveryBox(pose, BEAT_THROW - 0.01, false).stage, 'rack');
  }
  for (const pose of RIDER_POSES) {
    assert.equal(deliveryBox(pose, BEAT_THROW + 0.01, false).stage, 'flight');
    assert.ok(deliveryBox(pose, BEAT_THROW + 0.01, false).u < 0.1);
    assert.ok(deliveryBox(pose, BEAT_CATCH - 0.01, false).u > 0.9);
    assert.equal(deliveryBox(pose, BEAT_CATCH, false).stage, 'held');
    assert.equal(deliveryBox(pose, DELIVERY_CUT, false).stage, 'held');
    assert.equal(deliveryBox(pose, 0, true).stage, 'held', 'reduced motion');
  }
});

test('the flourish tosses and re-catches the box before the throw', () => {
  assert.equal(deliveryBox('box-flourish', 0.01, false).stage, 'toss');
  let peak = 0;
  for (let t = 0; t < BEAT_THROW; t += 0.01) peak = Math.max(peak, deliveryBox('box-flourish', t, false).lift);
  assert.ok(peak > 0.8);
  assert.ok(deliveryBox('box-flourish', BEAT_THROW - 0.005, false).lift < 0.1, 'back in the hands');
});

test('the throw arc starts and ends on the line between the rack and the hands', () => {
  assert.equal(throwArc(0, 5), 0);
  assert.equal(throwArc(1, 5), 0);
  assert.ok(throwArc(0.5, 5) > 0.9);
  assert.ok(throwArc(0.5, 22) > throwArc(0.5, 14) + 0.5, 'a long lob goes higher');
  assert.equal(throwArc(0.5, 40), throwArc(0.5, 22), 'capped at the longest allowed throw');
});

test('each pose reaches its final form and confetti only belongs to arms-up', () => {
  const fist = riderPoseState('fist-pump', BEAT_CATCH + 0.2, false);
  for (const pose of RIDER_POSES) { const s = riderPoseState(pose, TILT_SETTLED, false); assert.ok(s.wheelie === 0 && s.yaw === 0, `${pose} level once stopped`); }
  assert.ok(fist.armR.raise > 0.7 && fist.armL.raise === 0 && fist.wheelie === 0);
  const v = riderPoseState('arms-up', BEAT_CATCH + 0.2, false);
  assert.ok(v.armL.raise > 0.8 && v.armR.raise > 0.8 && v.armL.spread > 0.4 && v.yaw === 0 && v.confetti);
  assert.equal(riderPoseState('fist-pump', BEAT_CATCH + 0.2, false).confetti, false);
  assert.equal(riderPoseState('box-flourish', BEAT_CATCH + 0.2, false).confetti, false);
  assert.equal(riderPoseState('arms-up', BEAT_CATCH + CONFETTI_DURATION + 0.1, false).confetti, false);
  assert.equal(riderPoseState('arms-up', BEAT_CATCH - 0.01, false).confetti, false);
});

test('two fist pumps happen after the catch', () => {
  let peaks = 0;
  let prev = 0, rising = false;
  for (let t = BEAT_CATCH; t < BEAT_CATCH + 0.9; t += 0.01) {
    const r = riderPoseState('fist-pump', t, false).armR.raise;
    if (r > prev) rising = true;
    else if (rising && r < prev) { peaks++; rising = false; }
    prev = r;
  }
  assert.equal(peaks, 2);
});

test('reduced motion: static final poses, no confetti, no motion over time', () => {
  for (const pose of RIDER_POSES) {
    const a = riderPoseState(pose, 0, true);
    const b = riderPoseState(pose, 2, true);
    assert.deepEqual(a, b);
    assert.equal(a.confetti, false);
    assert.ok(a.armL.raise > 0 || a.armR.raise > 0);
  }
});

test('confetti is deterministic and falls', () => {
  assert.deepEqual(confettiPiece(3, 0.5), confettiPiece(3, 0.5));
  assert.ok(confettiPiece(3, 1.3).y < confettiPiece(3, 0.3).y);
});

test('the rider is back on the bars when control returns: arms, wheelie and yaw are neutral at DELIVERY_CUT and after', () => {
  for (const pose of RIDER_POSES) {
    for (const reduced of [false, true]) {
      for (const time of [DELIVERY_CUT, DELIVERY_CUT + 0.5, DELIVERY_CUT + 10]) {
        const s = riderPoseState(pose, time, reduced);
        assert.deepEqual([s.armL, s.armR, s.wheelie, s.yaw], [{ raise: 0, spread: 0 }, { raise: 0, spread: 0 }, 0, 0], `${pose} reduced=${reduced} t=${time}`);
      }
      // The pose is still shown before the release begins, and eases monotonically back to rest.
      const held = riderPoseState(pose, DELIVERY_CUT - POSE_RELEASE - 0.05, reduced);
      assert.ok(held.armL.raise > 0.5 || held.armR.raise > 0.5, `${pose} reduced=${reduced} held`);
      if (!reduced) {
        let last = Infinity;
        for (let t = DELIVERY_CUT - POSE_RELEASE; t <= DELIVERY_CUT; t += 0.02) {
          const r = riderPoseState(pose, t, false);
          const lift = r.armL.raise + r.armR.raise + r.armL.spread + r.armR.spread;
          assert.ok(lift <= last + 1e-9, 'no pop while easing');
          last = lift;
        }
      }
    }
  }
});

test('the frozen braking lean and turn are level soon after the delivery beat starts, whatever the entry', () => {
  for (const pose of RIDER_POSES) {
    for (const skid of [-1, 1]) {
      for (const lateral of [-12, -5.5, 0, 5.5, 12]) {
        const start = riderLean(skid, lateral, true, 0, 0);
        assert.ok(Math.abs(start.roll) > 0 || lateral === 0, 'still leaning when braking starts');
        for (let t = Math.max(BEAT_SETTLE, TILT_SETTLED); t <= DELIVERY_CUT; t += 0.05) {
          const poseYaw = riderPoseState(pose, t, false).yaw;
          const lean = riderLean(skid, lateral, true, t, poseYaw);
          const label = `${pose} skid=${skid} lateral=${lateral} t=${t.toFixed(2)}`;
          assert.ok(Math.abs(lean.roll) < 1e-9 && Math.abs(lean.lateral) < 1e-9, `roll/lateral ${label}`);
          assert.ok(Math.abs(lean.yaw) < 1e-9, `yaw ${label}`);
        }
      }
    }
  }
  // Driving is unchanged: the full lean applies.
  assert.deepEqual(riderLean(1, 5, false, 0, 0), { lateral: 5, yaw: 0.72, roll: -5 * 0.044 - 0.22 });
});
