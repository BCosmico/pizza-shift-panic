import assert from 'node:assert/strict';
import test from 'node:test';
import { closeUpAmount, closeUpView } from '../src/delivery-camera.ts';
import { BEAT_CATCH, BEAT_TALLY_END, BEAT_THROW, DELIVERY_CUT } from '../src/game.ts';
import { STEP } from '../src/stage.ts';

test('the close-up starts and ends on the chase camera, holds while the courier cheers and never jumps', () => {
  for (const gap of [3, 10, 22]) {
    assert.equal(closeUpAmount(0, gap), 0);
    assert.equal(closeUpAmount(DELIVERY_CUT, gap), 0);
    assert.equal(closeUpAmount(1.5, gap), 1);
    for (let t = 0; t < DELIVERY_CUT; t += STEP) {
      assert.ok(Math.abs(closeUpAmount(t + STEP, gap) - closeUpAmount(t, gap)) < 0.05, `${t}`);
    }
  }
  assert.ok(closeUpAmount(BEAT_CATCH, 3) > 0.8 && closeUpAmount(BEAT_TALLY_END, 3) > 0.8);
});

test('a late entry keeps the wide view through the throw', () => {
  assert.equal(closeUpAmount(BEAT_THROW + 0.2, 22), 0);
  assert.ok(closeUpAmount(BEAT_THROW + 0.2, 3) > 0.2);
});

/** Screen position from -1 to 1, right and up. */
function project(side: 1 | -1, aspect: number, p: { x: number; y: number; z: number }, time = 2) {
  const v = closeUpView(side, aspect, time);
  const eye = [Math.sin(v.yaw) * v.radius, v.height, Math.cos(v.yaw) * v.radius];
  const f = [v.aim.x - eye[0], v.aim.y - eye[1], v.aim.z - eye[2]], length = Math.hypot(...f);
  f.forEach((_, i) => { f[i] /= length; });
  const flat = Math.hypot(f[0], f[2]), r = [f[2] / flat, 0, -f[0] / flat];
  const u = [-f[0] * f[1] / flat, flat, -f[2] * f[1] / flat];
  const d = [p.x - eye[0], p.y - eye[1], p.z - eye[2]];
  const dot = (a: number[]) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
  const t = Math.tan(v.fov / 2) * dot(f);
  return { x: dot(r) / (aspect < 1 ? t : t * aspect), y: dot(u) / (aspect < 1 ? t / aspect : t) };
}

test('the courier is large and whole on phones and desktops, on both sides of the road', () => {
  for (const side of [1, -1] as const) for (const aspect of [390 / 844, 360 / 640, 4 / 3, 16 / 9, 844 / 390]) {
    const name = `side ${side}, aspect ${aspect.toFixed(2)}`;
    const feet = project(side, aspect, { x: 0, y: 0, z: 0 }), head = project(side, aspect, { x: 0, y: 1.9, z: 0 });
    // Before the close-up the courier took up about 0.15 of a portrait screen and 0.2 of a landscape one.
    assert.ok((head.y - feet.y) / 2 > (aspect < 1 ? 0.28 : 0.45), `${name}: height`);
    for (const z of [-0.9, 0.9]) for (const y of [0, 1.9]) {
      const at = project(side, aspect, { x: 0, y, z });
      assert.ok(Math.abs(at.x) < 1 && Math.abs(at.y) < 1, `${name}: ${at.x.toFixed(2)}, ${at.y.toFixed(2)}`);
    }
    // Landscape leaves the middle of the screen to the score card.
    if (aspect > 1.7) assert.ok(Math.abs(feet.x) > 0.45, `${name}: beside the card`);
  }
});

test('portrait shows the courier and the customer together for the catch', () => {
  for (const side of [1, -1] as const) for (const aspect of [390 / 844, 360 / 640]) {
    for (const time of [BEAT_CATCH, 1.2]) for (const z of [-0.9, 0.9]) {
      assert.ok(Math.abs(project(side, aspect, { x: 0, y: 1, z }, time).x) < 1, `courier at ${time}`);
    }
    // The customer stands on the sidewalk, about 3 m ahead of the stop.
    const customer = project(side, aspect, { x: -side * 3.7, y: 1, z: 3 }, 1.2);
    assert.ok(Math.abs(customer.x) < 0.85, `customer ${customer.x.toFixed(2)}`);
    assert.ok(Math.abs(customer.x - project(side, aspect, { x: 0, y: 1, z: 0 }, 1.2).x) > 0.5, 'side by side');
  }
});
