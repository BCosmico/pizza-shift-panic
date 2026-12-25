import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, DELIVERY_CUT, step, superTurbo, SUPER_SPEED, TOP_SPEED, TURBO_SPEED } from '../src/game.ts';
import type { Run } from '../src/game.ts';
import { createExhaustFx } from '../src/exhaust.ts';
import { RELAUNCH_TIME, RELAUNCH_WHEELIE, relaunchKick } from '../src/intro-camera.ts';
import { BAY_SCORE_END, BAY_SCORE_START, STEP } from '../src/stage.ts';

// Turbo and speed kept through a delivery: out of the bay at the speed the rider braked from, turbo paused until the
// next course begins.

const tick = (run: Run) => step(run, { steer: 0 }, () => {});

/** A run on the tick its delivery scores. */
function deliver(at: Partial<Run>) {
  const run = createRun('run', 1);
  Object.assign(run, { distance: BAY_SCORE_START + 1, offset: run.course.deliveryOffset, speed: TOP_SPEED, ...at });
  tick(run);
  assert.equal(run.phase, 'delivery');
  return run;
}
function untilControl(run: Run) {
  while (run.phase === 'delivery') tick(run);
}

for (const [name, speed] of [['turbo', TURBO_SPEED], ['Super Turbo', SUPER_SPEED]] as const) {
  test(`${name}: full speed on the tick control returns, and no turbo is used before the next course`, () => {
    for (const distance of [BAY_SCORE_START + 1, BAY_SCORE_END - 1]) {
      const run = deliver({ distance, speed, boost: 3, boostSpeed: speed });
      const kept = run.boost;
      let ticks = 0, stopped = false;
      while (run.phase === 'delivery') {
        tick(run);
        ticks++;
        stopped ||= run.speed === 0;
        assert.equal(run.boost, kept);
      }
      assert.ok(stopped, 'the scooter still stops for the customer');
      assert.ok(Math.abs(ticks * STEP - DELIVERY_CUT) <= 2 * STEP);
      assert.equal(run.speed, speed);
      while (run.section === 0) {
        tick(run);
        assert.equal(run.boost, kept);
        assert.equal(run.speed, speed);
      }
      assert.equal(run.elapsed, 0);
      assert.equal(superTurbo(run), speed === SUPER_SPEED);
      tick(run);
      assert.ok(Math.abs(run.boost - (kept - STEP)) < 1e-9, 'it drains with the new clock');
      assert.ok(Math.abs(run.elapsed - STEP) < 1e-9);
      assert.equal(run.turboLost, 0);
    }
  });
}

test('without turbo the rider leaves at cruising speed, even after a slow arrival', () => {
  for (const speed of [12, TOP_SPEED]) {
    const run = deliver({ speed });
    untilControl(run);
    assert.equal(run.speed, TOP_SPEED);
    assert.equal(run.boost, 0);
    while (run.section === 0) tick(run);
    assert.ok(run.speed <= TOP_SPEED + 1e-9);
  }
});

test('the wheelie is up at once, over quickly, and bigger with turbo', () => {
  assert.ok(relaunchKick(0, true).wheelie >= RELAUNCH_WHEELIE / 2, 'visible on its first frame');
  assert.equal(relaunchKick(0.06, true).wheelie, RELAUNCH_WHEELIE);
  assert.ok(relaunchKick(0.06, false).wheelie < relaunchKick(0.06, true).wheelie);
  for (const t of [-1, NaN, RELAUNCH_TIME, 9]) assert.deepEqual(relaunchKick(t, true), { wheelie: 0, flame: 0, smoke: 0, fov: 0 });
  assert.ok(RELAUNCH_TIME <= 0.5);
});

test('the exhaust is quiet through the beat and fires again on the way out', () => {
  const fx = createExhaustFx();
  const run = { boost: 0 };
  fx.frame(run, STEP);
  run.boost = 2;
  assert.equal(fx.frame(run, STEP).entry, true);
  assert.equal(fx.frame(run, STEP, true).entry, false);
  assert.equal(fx.frame(run, STEP, true).entry, false);
  assert.equal(fx.frame(run, STEP).entry, true);
  assert.equal(fx.frame(run, STEP).entry, false);
});
