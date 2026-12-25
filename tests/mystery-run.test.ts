import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createRun, deliveryLimit, retryRun, step, SUPER_SPEED, TOP_SPEED, TURBO_SPEED,
} from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import {
  BAY_MISS_DISTANCE, BAY_SCORE_START, clamp, makeCourse, MYSTERY_HEIGHT, MYSTERY_REACH, TRACK_END,
} from '../src/stage.ts';
import { simulationState } from './support/replay.ts';

const sample = (count: number) => Array.from({ length: count }, (_, i) =>
  ({ seed: Math.imul(i + 1, 0x9e3779b1) >>> 0, section: i % 6 }));

function enter(seed: number, section = 0) {
  const course = makeCourse(section, seed);
  const run = createRun('run', seed);
  Object.assign(run, {
    section, course, deliveries: section, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity), hazardSides: course.hazards.map(() => 0),
  });
  return run;
}

/** A rider `back` metres short of the box, on its line. */
function lineUp(speed = TOP_SPEED, back = 12, aside = 0, seed = 7) {
  const run = enter(seed);
  const box = run.course.mystery!;
  run.mysteryHere = true;
  Object.assign(run, { distance: box.distance - back, offset: box.offset + aside, speed });
  if (speed > TOP_SPEED) Object.assign(run, { boost: 8, boostSpeed: speed });
  return run;
}

/** Rides `ticks`, holding the current line unless `aim` says otherwise. */
function ride(run: Run, ticks = 40, cues: Cue[] = [], aim = run.offset) {
  for (let i = 0; i < ticks; i++) step(run, { steer: clamp((aim - run.offset) * 2, -1, 1) }, cue => cues.push(cue));
  return cues;
}
const grabs = (cues: Cue[]) => cues.filter(cue => cue === 'mysteryGrab').length;

test('the box is taken once, at cruising speed, turbo and Super Turbo', () => {
  for (const speed of [TOP_SPEED, TURBO_SPEED, SUPER_SPEED]) {
    for (const aside of [0, MYSTERY_REACH - 0.05]) {
      const run = lineUp(speed, 12, 0);
      // Toward the middle of the road, away from the hazard it stands beside.
      run.offset -= Math.sign(run.offset) * aside;
      assert.equal(grabs(ride(run)), 1, `${speed} ${aside}`);
      assert.equal(run.mystery, 'carried');
      assert.equal(run.hits, 0);
    }
  }
  const wide = lineUp();
  wide.offset -= Math.sign(wide.offset) * (MYSTERY_REACH + 0.1);
  assert.equal(grabs(ride(wide)), 0);
});

test('no box is taken unless the delivery has one', () => {
  const run = lineUp();
  run.mysteryHere = false;
  assert.equal(grabs(ride(run)), 0);
  assert.equal(run.mystery, 'none');
});

test('a rider passes over the box in the air, and takes it in a low hop', () => {
  for (const [height, taken] of [[MYSTERY_HEIGHT + 2, 0], [MYSTERY_HEIGHT - 0.5, 1]]) {
    const run = lineUp(TOP_SPEED, 0.2);
    Object.assign(run, { airHeight: height, airVelocity: 0, peakHeight: 0 });
    assert.equal(grabs(ride(run, 1)), taken, `height ${height}`);
  }
});

test('nothing that happens after the grab takes the box back or gives it twice', () => {
  const carried = () => {
    const run = lineUp();
    assert.equal(grabs(ride(run)), 1);
    return run;
  };
  const again = (run: Run) => {
    const box = run.course.mystery!;
    Object.assign(run, { distance: box.distance - 5, offset: box.offset });
    const cues = ride(run, 20);
    assert.equal(grabs(cues), 0);
    assert.equal(run.mystery, 'carried');
  };

  const crash = carried();
  assert.ok(ride(crash, 180, [], 20).includes('hit'));
  again(crash);

  // The game only ever resets to past the box (900 m). `again` then puts the rider back before it regardless.
  const missed = carried();
  Object.assign(missed, { distance: BAY_MISS_DISTANCE - 0.1, offset: 0 });
  assert.ok(ride(missed, 1).includes('recovery'));
  again(missed);

  const late = carried();
  late.elapsed = deliveryLimit(0);
  assert.deepEqual(ride(late, 5), ['timeout']);
  assert.equal(late.mystery, 'carried');

  const restarted = retryRun(carried(), 7);
  assert.equal(restarted.mystery, 'none');
  assert.equal(restarted.mysteryHere, false);
});

test('the delivery ends the box: the caller sets the next one at the deliver cue', () => {
  const run = lineUp();
  ride(run);
  Object.assign(run, { distance: BAY_SCORE_START + 1, offset: run.course.deliveryOffset, airHeight: 0 });
  let delivered = false;
  step(run, { steer: 0 }, cue => {
    if (cue !== 'deliver') return;
    delivered = true;
    assert.equal(run.mysteryHere, false);
    run.mysteryHere = true;
  });
  assert.ok(delivered);
  assert.equal(run.mystery, 'carried');
  for (let i = 0; i < 2000 && run.section === 0; i++) ride(run, 1, [], run.course.deliveryOffset);
  assert.equal(run.section, 1);
  assert.equal(run.mystery, 'none');
  assert.equal(run.mysteryHere, true);
  assert.ok(run.distance < TRACK_END);
  const box = run.course.mystery!;
  Object.assign(run, { distance: box.distance - 3, offset: box.offset });
  assert.equal(grabs(ride(run, 10)), 1);
});

test('a box on the road changes nothing in the simulation but its own cue', () => {
  for (const seed of [1, 2, 3, 7, 42]) {
    const [plain, boxed] = [false, true].map(here => {
      const run = createRun('run', seed);
      run.mysteryHere = here;
      const cues: Cue[] = [];
      for (let tick = 0; tick < 1800; tick++) {
        const target = run.course.mystery && run.distance < run.course.mystery.distance
          ? run.course.mystery.offset : Math.sin(tick / 75) * 3;
        step(run, { steer: clamp(target - run.offset, -1, 1) }, cue => cues.push(cue));
      }
      return { state: simulationState(run), cues };
    });
    assert.deepEqual(boxed.state, plain.state);
    assert.deepEqual(boxed.cues.filter(cue => cue !== 'mysteryGrab'), plain.cues);
  }
});

test('riding the box line takes it without a crash', () => {
  const failed: string[] = [];
  for (const speed of [TOP_SPEED, SUPER_SPEED]) {
    for (const { seed, section } of sample(300)) {
      const run = enter(seed, section);
      const box = run.course.mystery;
      if (!box) continue;
      run.mysteryHere = true;
      Object.assign(run, { distance: box.distance - 18, offset: box.offset, speed });
      if (speed > TOP_SPEED) Object.assign(run, { boost: 8, boostSpeed: speed });
      // Crossing traffic already on its way gets the age it would have on a ride from further back.
      run.course.hazards.forEach((hazard, index) => {
        const into = (hazard.crossingLead ?? 70) - (hazard.distance - run.distance);
        if (hazard.crossing && into > 0) run.hazardAges[index] = into / speed;
      });
      while (run.distance < box.distance + 20) ride(run, 1, [], box.offset);
      if (run.hits || run.mystery !== 'carried') failed.push(`${speed} ${seed}/${section} ${run.contact} ${run.mystery}`);
    }
  }
  assert.deepEqual(failed, []);
});
