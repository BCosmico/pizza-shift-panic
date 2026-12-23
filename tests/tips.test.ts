import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step } from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import { clamp, makeCourse, setSliceTrails, STEP } from '../src/stage.ts';
import { emptyTips, rankTips, ticketTips, totalTips, updateTips } from '../src/tips.ts';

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

test('ticket pay adds to the shift total beside the cue tips', () => {
  assert.deepEqual([ticketTips, rankTips], [30, 100]);
  const run = createRun('run');
  const start = emptyTips();
  const tips = updateTips(start, run, 'land', 0, ticketTips);
  assert.equal(tips.tickets, 30);
  assert.equal(totalTips(tips), 30);
  assert.equal(updateTips(tips, run, 'land', 0), tips);
  assert.equal(totalTips(updateTips(tips, run, 'truckClear', 0, ticketTips + rankTips)), 175);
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

// Slice Trail: a steering-only ride through one trail, paying tips from the same cues progression receives.
/** Seeds whose trail is over before the mega event starts, so only the trail decides what is collected. */
function trailSeeds(count: number) {
  const seeds: number[] = [];
  setSliceTrails('force');
  for (let seed = 1; seeds.length < count; seed++) {
    const course = makeCourse(0, seed);
    const trail = course.sliceTrail;
    // No other ramp on the way either, so steering from slice to slice is enough.
    if (trail && trail.end < course.eventSpan.start - 100
      && !course.ramps.some(r => !r.slices && r.lip > trail.start - 130 && r.lip < trail.end)) seeds.push(seed);
  }
  setSliceTrails();
  return seeds;
}

function trailRun(seed: number, section = 0) {
  setSliceTrails('force');
  const course = makeCourse(section, seed);
  setSliceTrails();
  const run = createRun('run', seed);
  run.section = section;
  run.course = { ...course, hazards: [] };
  const trail = run.course.sliceTrail!;
  run.distance = Math.max(0, trail.start - 20);
  run.offset = trail.ramp.offset;
  run.speed = 32;
  return run;
}

function sliceAim(run: Run, first?: number) {
  const { ramp, slices } = run.course.sliceTrail!;
  if (run.distance < ramp.lip) return ramp.offset;
  const index = slices.findIndex(s => s.distance > run.distance + run.speed * 0.05);
  if (index < 0) return slices[slices.length - 1].offset;
  if (first !== undefined) return first;
  const { offset } = slices[index];
  const beside = (slices[Math.max(0, index - 1)].offset + slices[Math.min(slices.length - 1, index + 1)].offset) / 2;
  return offset + 0.5 * Math.sign(beside - offset);
}

function rideTrail(run: Run, first?: number) {
  let tips = emptyTips();
  const cues: Cue[] = [];
  const to = run.course.sliceTrail!.end;
  while (run.distance < to) {
    const target = sliceAim(run, first);
    step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, cue => {
      cues.push(cue);
      tips = updateTips(tips, run, cue, 0);
    });
  }
  return { tips, cues };
}

test('each slice pays 2 and a full set pays 20 in total, all on the slice cues', () => {
  for (const seed of trailSeeds(6)) {
    const run = trailRun(seed);
    const { tips, cues } = rideTrail(run);
    assert.equal(cues.filter(c => c === 'slice').length, 5, `seed ${seed}`);
    assert.equal(tips.slices, 20, `seed ${seed}`);
    assert.equal(totalTips(tips), 20, `seed ${seed}`);
  }
});

test('a partial set pays 2 per slice and no bonus, and a retry starts from zero', () => {
  const [seed] = trailSeeds(1);
  const run = trailRun(seed);
  const first = run.course.sliceTrail!.slices[0].offset;
  const { tips, cues } = rideTrail(run, first);
  const got = cues.filter(c => c === 'slice').length;
  assert.ok(got >= 1 && got < 5, `got ${got}`);
  assert.equal(cues.includes('sliceSet'), false);
  assert.equal(tips.slices, got * 2);
  assert.equal(totalTips(tips), got * 2);
  // A retry is a fresh run: the same trail pays again from zero in its own shift.
  const retry = trailRun(seed);
  assert.equal(rideTrail(retry).tips.slices, 20);
});
