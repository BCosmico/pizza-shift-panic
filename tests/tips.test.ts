import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step } from '../src/game.ts';
import { clamp, STEP } from '../src/stage.ts';
import { emptyTips, totalTips, updateTips } from '../src/tips.ts';

test('each shortcut pays once per course, with alley tips conditional on delivery', () => {
  const run = createRun('run');
  run.alley = true;
  const start = Object.freeze(emptyTips());
  assert.equal(updateTips(start, run, 'timeout', 0), start);
  const roof = updateTips(start, run, 'rooftop', 0);
  assert.equal(roof.shortcuts, 15);
  assert.equal(updateTips(roof, run, 'chain', 0), roof);
  assert.equal(updateTips(roof, run, 'rooftop', 0), roof);
  run.deliveries++;
  const first = updateTips(roof, run, 'deliver', 1);
  assert.equal(first.shortcuts, 30);
  assert.equal(first.achievements, 25);
  assert.equal(first.deliveries, 50);
  assert.equal(updateTips(first, run, 'deliver', 0), first);
  run.section++;
  run.alley = false;
  const next = updateTips(first, run, 'rooftop', 0);
  run.deliveries++;
  const second = updateTips(next, run, 'deliver', 0);
  assert.equal(second.shortcuts, 45);
  assert.equal(totalTips(second), 170);
  assert.equal(totalTips(first), 105);
});

test('one escape per course, distinct close calls and only newly earned achievements pay', () => {
  const run = createRun('run');
  const start = emptyTips();
  assert.equal(updateTips(start, run, 'truckHit', 0), start);
  let tips = updateTips(start, run, 'truckClear', 0);
  assert.equal(tips.escapes, 15);
  run.section = 1;
  assert.equal(updateTips(tips, run, 'fall', 0), tips);
  tips = updateTips(tips, run, 'escape', 0);
  assert.equal(tips.escapes, 30);
  run.section = 3;
  tips = updateTips(tips, run, 'perfect', 0);
  assert.equal(tips.escapes, 55);
  assert.equal(updateTips(tips, run, 'perfect', 0), tips);
  run.section = 4;
  assert.equal(updateTips(tips, run, 'floodHit', 0), tips);
  tips = updateTips(tips, run, 'floodClear', 0);
  assert.equal(tips.escapes, 70);
  assert.equal(updateTips(tips, run, 'heliClear', 0), tips);
  run.section = 5;
  tips = updateTips(tips, run, 'heliClear', 0);
  assert.equal(tips.escapes, 85);
  run.closeCalls++;
  tips = updateTips(tips, run, 'near', 0);
  assert.equal(updateTips(tips, run, 'near', 0), tips);
  run.closeCalls++;
  tips = updateTips(tips, run, 'near', 0);
  assert.equal(tips.closeCalls, 10);
  tips = updateTips(tips, run, 'timeout', 2);
  assert.equal(tips.achievements, 50);
  assert.equal(totalTips(tips), 145);
  assert.equal(updateTips(tips, run, 'timeout', 0), tips);
  assert.equal(updateTips(tips, run, 'restart', 0), tips);
  assert.equal(totalTips(emptyTips()), 0);
});

test('basic steering reaches 250 tips within five minutes without achievements', (context) => {
  let bank = 0;
  let frames = 0;
  let attempts = 0;
  while (bank < 250 && frames * STEP < 300) {
    const run = createRun('countdown', attempts++);
    let tips = emptyTips();
    while (run.phase !== 'timeout' && frames * STEP < 300 && bank + totalTips(tips) < 250) {
      const target = run.distance > 900 ? run.course.deliveryOffset : 0;
      step(run, { steer: clamp(target - run.offset, -1, 1) }, cue => {
        tips = updateTips(tips, run, cue, 0);
      });
      frames++;
    }
    bank += totalTips(tips);
  }
  context.diagnostic(`${bank} tips after ${(frames * STEP).toFixed(1)} s across ${attempts} shifts`);
  assert.ok(bank >= 250);
});
