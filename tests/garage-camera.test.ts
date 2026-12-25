import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampPitch, createCamera, createDragTracker, DEG_PER_PX, eyeFromState, isDrag, MAX_PITCH, MIN_PITCH, orbit, release, setSlot,
  setSlotFocus, slotDefaults, slotFocus, step, wrapYaw,
} from '../src/garage-camera.ts';
import type { Slot, Vec3 } from '../src/garage-camera.ts';

const DEG = Math.PI / 180;

function withFocus(slot: Slot, focus: Vec3, run: () => void) {
  const original = slotFocus(slot);
  setSlotFocus(slot, focus);
  try {
    run();
  } finally {
    setSlotFocus(slot, original);
  }
}

test('pitch clamps to 5 and 55 degrees at both limits', () => {
  const camera = createCamera('paint');
  orbit(camera, 0, 100000);
  assert.equal(camera.pitch, MAX_PITCH);
  assert.ok(Math.abs(camera.pitch - 55 * DEG) < 1e-12);

  orbit(camera, 0, -100000);
  assert.equal(camera.pitch, MIN_PITCH);
  assert.ok(Math.abs(camera.pitch - 5 * DEG) < 1e-12);

  assert.equal(clampPitch(0), 5 * DEG);
  assert.equal(clampPitch(3), 55 * DEG);
});

test('orbit turns 0.35 degrees per CSS pixel on both axes', () => {
  const camera = createCamera('paint');
  camera.pitch = 0.5; // mid-range, so the drag does not hit the clamp
  const yaw = camera.yaw;
  const pitch = camera.pitch;
  orbit(camera, 100, -40);
  assert.ok(Math.abs(camera.yaw - (yaw + 100 * 0.35 * DEG)) < 1e-12);
  assert.ok(Math.abs(camera.pitch - (pitch - 40 * 0.35 * DEG)) < 1e-12);
  assert.equal(DEG_PER_PX, 0.35 * DEG);
});

test('yaw wraps into (-PI, PI]', () => {
  assert.equal(wrapYaw(Math.PI), Math.PI);
  assert.equal(wrapYaw(-Math.PI), Math.PI);
  assert.ok(Math.abs(wrapYaw(3 * Math.PI / 2) - (-Math.PI / 2)) < 1e-12);
  assert.ok(Math.abs(wrapYaw(-3 * Math.PI / 2) - (Math.PI / 2)) < 1e-12);
  assert.ok(Math.abs(wrapYaw(0.25 + 4 * Math.PI) - 0.25) < 1e-12);

  const camera = createCamera('paint');
  camera.yaw = 3.1;
  orbit(camera, 200, 0);
  assert.ok(camera.yaw > -Math.PI && camera.yaw <= Math.PI);
  assert.ok(camera.yaw < 0, 'a turn past PI lands on the negative side');
});

test('glide decays to rest within 0.4 s after release', () => {
  const camera = createCamera('paint');
  orbit(camera, 30, 0);
  const v0 = camera.yawVelocity;
  assert.ok(v0 > 0.5);
  release(camera);
  assert.equal(camera.gliding, true);

  step(camera, 0.4);
  assert.ok(Math.abs(camera.yawVelocity) <= v0 * 0.011, `velocity ${camera.yawVelocity} still too high after 0.4 s`);

  for (let i = 0; i < 120 && camera.gliding; i++) step(camera, 1 / 60);
  assert.equal(camera.yawVelocity, 0);
  assert.equal(camera.gliding, false, 'glide stops for good within a couple of seconds');
});

test('glide carries the view on after release and stops moving once at rest', () => {
  const camera = createCamera('paint');
  orbit(camera, 30, 0);
  release(camera);
  const before = camera.yaw;
  step(camera, 1 / 60);
  assert.ok(camera.yaw > before, 'the view keeps turning after release');
  for (let i = 0; i < 60; i++) step(camera, 1 / 60);
  const rest = camera.yaw;
  step(camera, 1 / 60);
  assert.equal(camera.yaw, rest);
});

test('no glide without release, and reduced motion zeroes glide', () => {
  const held = createCamera('paint');
  orbit(held, 30, 0);
  const heldYaw = held.yaw;
  step(held, 0.2);
  assert.equal(held.yaw, heldYaw, 'a held drag does not glide');

  const reduced = createCamera('paint');
  orbit(reduced, 30, 20);
  release(reduced);
  step(reduced, 0.05, { reducedMotion: true });
  assert.equal(reduced.yawVelocity, 0);
  assert.equal(reduced.pitchVelocity, 0);
  assert.equal(reduced.gliding, false);
  const settled = reduced.yaw;
  step(reduced, 0.5, { reducedMotion: true });
  assert.equal(reduced.yaw, settled);
});

test('a tab change eases focus, distance and pitch to the slot within 0.35 s and resets yaw offset', () => {
  const camera = createCamera('paint');
  orbit(camera, 80, -60);
  assert.notEqual(camera.yaw, slotDefaults('paint').yaw);
  // Yaw offset from the paint default is what a tab change must reset.

  setSlot(camera, 'box');
  const box = slotDefaults('box');
  const start = { yaw: camera.yaw, pitch: camera.pitch, distance: camera.distance, focusY: camera.focus.y, focusZ: camera.focus.z };
  step(camera, 0.35 / 2);
  step(camera, 0.35 / 2);

  // Each start-to-target gap must have closed to within 1% by 0.35 s.
  const near = (now: number, from: number, to: number) => Math.abs(now - to) <= 0.01 * Math.abs(from - to) + 1e-9;
  assert.ok(near(camera.distance, start.distance, box.distance));
  assert.ok(near(camera.focus.y, start.focusY, box.focus.y));
  assert.ok(near(camera.focus.z, start.focusZ, box.focus.z));
  assert.ok(near(camera.pitch, start.pitch, box.pitch));
  assert.ok(near(camera.yaw, start.yaw, box.yaw));
  assert.equal(camera.slot, 'box');
});

test('tab change with reduced motion is instant', () => {
  const camera = createCamera('paint');
  setSlot(camera, 'helmet', true);
  const helmet = slotDefaults('helmet');
  assert.equal(camera.distance, helmet.distance);
  assert.equal(camera.yaw, helmet.yaw);
  assert.equal(camera.pitch, helmet.pitch);
  assert.deepEqual(camera.focus, helmet.focus);
});

test('yaw eases the short way round the circle', () => {
  const camera = createCamera('paint');
  camera.yaw = -2.0;
  setSlot(camera, 'paint');
  const paintYaw = slotDefaults('paint').yaw;
  // paint default is 2.1, so the shortest path from -2.0 runs downward through -PI.
  step(camera, 0.05);
  assert.ok(wrapYaw(camera.yaw - -2.0) < 0, `expected to turn the short way (negative), got ${camera.yaw}`);
  assert.ok(Math.abs(wrapYaw(paintYaw - camera.yaw)) < Math.abs(wrapYaw(paintYaw - -2.0)));
});

test('helmet and box focus can be overridden from outside', () => {
  const override = { x: 0.1, y: 1.6, z: 0.2 };
  withFocus('helmet', override, () => {
    assert.deepEqual(slotDefaults('helmet').focus, override);
    const camera = createCamera('paint');
    setSlot(camera, 'helmet', true);
    assert.deepEqual(camera.focus, override);
  });
  assert.deepEqual(slotFocus('helmet'), slotDefaults('helmet').focus);
});

test('per-slot defaults match the garage layout', () => {
  assert.equal(slotDefaults('paint').distance, 3.84);
  assert.equal(slotDefaults('helmet').distance, 1.3);
  assert.equal(slotDefaults('box').distance, 1.4);
  assert.equal(slotDefaults('paint').focus.y, 0.7);
  assert.deepEqual(slotDefaults('box').focus, { x: 0, y: 1.035, z: -0.91 });
});

test('a drag starts only after the total movement exceeds 6 px', () => {
  assert.equal(isDrag(0, 0), false);
  assert.equal(isDrag(3, 4), false, 'exactly 5 px is inside the dead zone');
  assert.equal(isDrag(4, 4), false, 'about 5.66 px is inside the dead zone');
  assert.equal(isDrag(6, 0), false, 'exactly 6 px is still a tap');
  assert.equal(isDrag(5, 5), true, 'about 7.07 px is a drag');
  assert.equal(isDrag(-7, 0), true);

  const tracker = createDragTracker();
  assert.deepEqual(tracker.move(2, 2), { dragging: false, dx: 0, dy: 0 });
  assert.deepEqual(tracker.move(1, 1), { dragging: false, dx: 0, dy: 0 });
  assert.deepEqual(tracker.move(3, 1), { dragging: true, dx: 6, dy: 4 }, 'the whole gesture is handed over once it becomes a drag');
  assert.deepEqual(tracker.move(-2, 0), { dragging: true, dx: -2, dy: 0 });
});

test('eye sits at spherical offset from focus and is distance from focus', () => {
  for (const slot of ['paint', 'helmet', 'box', 'jacket'] as const) {
    const camera = createCamera(slot);
    orbit(camera, 37, -12);
    const { eye, target } = eyeFromState(camera);
    assert.deepEqual(target, camera.focus);
    const d = Math.hypot(eye.x - camera.focus.x, eye.y - camera.focus.y, eye.z - camera.focus.z);
    assert.ok(Math.abs(d - camera.distance) < 1e-12);
  }
  const level = createCamera('paint');
  level.pitch = 0;
  level.yaw = 0;
  const { eye } = eyeFromState(level);
  assert.ok(Math.abs(eye.z - (level.focus.z + level.distance)) < 1e-12);
  assert.ok(Math.abs(eye.x - level.focus.x) < 1e-12);
  assert.ok(Math.abs(eye.y - level.focus.y) < 1e-12);
});

test('the jacket view looks from straight behind and over the pizza box', () => {
  const camera = createCamera('jacket');
  const { eye, target } = eyeFromState(camera);
  assert.ok(Math.abs(eye.x - target.x) < 1e-12 && eye.z < target.z, 'straight behind the rider');
  // In rider space the box on the rack ends at about y 1.15 and z -0.68, and the bottom of the back is at
  // y 1.09, z -0.30. The line of sight to it has to clear the box's edge nearest the rider.
  const back = { y: 1.09, z: -0.3 };
  const t = (-0.68 - eye.z) / (back.z - eye.z);
  assert.ok(eye.y + (back.y - eye.y) * t > 1.15);
});

test('the outfit and flame views look from behind the parked scooter', () => {
  for (const slot of ['outfit', 'flame'] as const) {
    const { eye, target } = eyeFromState(createCamera(slot));
    assert.ok(eye.z < target.z, `${slot} shows the back`);
  }
});
