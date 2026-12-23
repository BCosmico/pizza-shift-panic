import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, retryRun, step, SLICE_POINTS, SLICE_SET_POINTS } from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import {
  ALLEY_END, ALLEY_START, clamp, EVENT_END, makeCourse, PAD_HALF_LENGTH, setSliceTrails, SLICE_DISTANCES, SLICE_LANDING,
  SLICE_LIP, SLICE_REACH, TRACK_END, TRUCK_LEAD,
} from '../src/stage.ts';

const sample = (count: number) => Array.from({ length: count }, (_, i) =>
  ({ seed: Math.imul(i + 1, 0x9e3779b1) >>> 0, section: i % 4 }));

function forced(section: number, seed: number) {
  setSliceTrails('force');
  const course = makeCourse(section, seed);
  setSliceTrails();
  return course;
}

test('about half of courses get a trail from delivery one, the same every time', () => {
  const courses = sample(800).map(({ section, seed }) => ({ section, seed, course: makeCourse(section, seed) }));
  for (const section of [0, 1, 2, 3]) {
    const own = courses.filter(c => c.section === section);
    const share = own.filter(c => c.course.sliceTrail).length / own.length;
    assert.ok(share > 0.4 && share < 0.6, `section ${section}: ${share}`);
  }
  for (const { section, seed, course } of courses.slice(0, 100)) {
    assert.deepEqual(makeCourse(section, seed).sliceTrail, course.sliceTrail);
  }
  for (const { section, seed, course } of courses.slice(0, 100)) {
    for (const district of ['downtown', 'night-market', 'beach-boulevard'] as const) {
      assert.deepEqual(makeCourse(section, seed, district).sliceTrail, course.sliceTrail, `seed ${seed} ${district}`);
    }
  }
  for (const { section, seed } of sample(200)) assert.ok(forced(section, seed).sliceTrail, `seed ${seed} has no room`);
});

test('a trail keeps clear of everything it must and lays out five collectible slices', () => {
  for (const { section, seed } of sample(800)) {
    const course = forced(section, seed);
    const trail = course.sliceTrail!;
    const at = `seed ${seed} section ${section}`;
    const { start, end, ramp, slices } = trail;
    assert.ok(start >= 0 && end <= EVENT_END, at);
    const clear = (from: number, to: number) => assert.ok(end <= from || start >= to, `${at}: ${start} over ${from}-${to}`);
    clear(course.truck ? course.truck.ramp.lip - TRUCK_LEAD : course.eventSpan.start, course.eventSpan.end);
    for (const feature of course.features) clear(feature.start, feature.end);
    if (course.alley) clear(ALLEY_START, ALLEY_END);
    if (course.rooftop) clear(course.rooftop.launch, course.rooftop.end);
    if (course.freight) clear(course.freight.warning, course.freight.distance + 32);

    assert.equal(ramp.lip, start + SLICE_LIP);
    assert.equal(ramp.landing, start + SLICE_LANDING);
    assert.equal(ramp.offset, slices[0].offset);
    assert.deepEqual(course.ramps.filter(r => r.lip - r.length <= end && (r.landing ?? r.lip) >= start), [ramp], at);
    assert.ok(course.rampForks.flat().every(r => course.ramps.includes(r)), at);
    assert.ok(course.pads.every(p => p.distance + PAD_HALF_LENGTH < start || p.distance - PAD_HALF_LENGTH > end), at);
    assert.ok(course.kerbs.every(k => k.end < start || k.start > end), at);
    assert.ok(course.sand.every(s => s.end < start || s.start > end), at);
    assert.ok(course.hazards.every(h => !h.crossing || h.distance < start || h.distance > end), at);
    // Cars may stand between slices, but never on one or on the straight line to the next.
    for (const [index, from] of slices.slice(0, -1).entries()) {
      const to = slices[index + 1];
      for (let t = 0; t <= 1; t += 0.05) {
        const distance = from.distance + (to.distance - from.distance) * t;
        const offset = from.offset + (to.offset - from.offset) * t;
        assert.ok(course.hazards.every(h => Math.hypot(Math.max(0, Math.abs(h.distance - distance) - h.length),
          Math.max(0, Math.abs(h.offset - offset) - h.width)) >= 1.45), at);
      }
    }

    assert.deepEqual(slices.map(s => s.distance - start), [...SLICE_DISTANCES]);
    const steps = slices.slice(1).map((s, i) => s.offset - slices[i].offset);
    assert.ok(steps.every(s => Math.abs(s) >= 2 && Math.abs(s) <= 3.5), at);
    assert.ok(steps.filter((s, i) => i && Math.sign(s) !== Math.sign(steps[i - 1])).length >= 2, at);
    assert.ok(slices.every(s => Math.abs(s.offset) <= 4.5 && course.roadWidth(s.distance) - Math.abs(s.offset) >= 1.2), at);
    const offsets = slices.map(s => s.offset);
    assert.ok(Math.max(...offsets) - Math.min(...offsets) > 2 * SLICE_REACH, `${at}: a straight line collects all five`);
  }
});

test('a course without a trail is the course with trails switched off', () => {
  let without = 0;
  for (const { section, seed } of sample(200)) {
    const course = makeCourse(section, seed);
    if (course.sliceTrail) continue;
    setSliceTrails('off');
    const off = makeCourse(section, seed);
    setSliceTrails();
    assert.deepEqual([course.hazards, course.ramps, course.pads, course.kerbs, course.sand, course.rampForks, course.jumps],
      [off.hazards, off.ramps, off.pads, off.kerbs, off.sand, off.rampForks, off.jumps]);
    without++;
  }
  assert.ok(without > 50);
});

/** A rider 20 m before the trail's start, on an empty street so only the trail decides the outcome. */
function approach(speed = 32, seed = 12) {
  const run = createRun('run', seed);
  run.course = { ...forced(0, seed), hazards: [] };
  const trail = run.course.sliceTrail!;
  run.distance = Math.max(0, trail.start - 20);
  run.offset = trail.ramp.offset;
  run.speed = speed;
  if (speed > 32) {
    run.boost = 100;
    run.boostSpeed = speed;
  }
  return run;
}

/** A rider who reads the trail: turns a little early and takes the inside edge of each slice. Aiming at each center in
 * turn is enough at cruising speed, but not at full boost. */
function weave(run: Run) {
  const { slices } = run.course.sliceTrail!;
  const index = slices.findIndex(s => s.distance > run.distance + run.speed * 0.05);
  if (index < 0) return slices[slices.length - 1].offset;
  const { offset } = slices[index];
  const beside = (slices[Math.max(0, index - 1)].offset + slices[Math.min(slices.length - 1, index + 1)].offset) / 2;
  return offset + 0.5 * Math.sign(beside - offset);
}

const steerTo = (run: Run, offset: number) => ({ steer: clamp((offset - run.offset) * 1.4, -1, 1) });

function ride(run: Run, target: (run: Run) => number, to = run.course.sliceTrail!.end) {
  const cues: Cue[] = [];
  while (run.distance < to) step(run, steerTo(run, target(run)), cue => cues.push(cue));
  return cues;
}

const count = (cues: Cue[], cue: Cue) => cues.filter(c => c === cue).length;

test('all five pay flat points each and the set bonus once, at cruising and boosted speed', () => {
  for (const speed of [32, 44, 56]) {
    for (let seed = 1; seed <= 25; seed++) {
      const run = approach(speed, seed);
      const { start } = run.course.sliceTrail!;
      let landed = 0;
      let before = 0;
      const cues: Cue[] = [];
      while (run.distance < run.course.sliceTrail!.end) {
        step(run, steerTo(run, weave(run)), (cue, award) => {
          cues.push(cue);
          if (cue === 'land') landed = run.distance - start;
          if (cue === 'slice') assert.equal(award, undefined);
          if (cue === 'sliceSet') {
            assert.equal(award!.base, SLICE_SET_POINTS);
            assert.equal(run.score - before, SLICE_POINTS + award!.points);
          }
        });
        before = run.score;
      }
      const at = `seed ${seed} at ${speed}`;
      assert.equal(count(cues, 'sliceRamp'), 1, at);
      assert.equal(count(cues, 'slice'), 5, at);
      assert.equal(count(cues, 'sliceSet'), 1, at);
      assert.equal(run.slicesCollected.size, 5, at);
      assert.equal(run.sliceCatch!.seq, 5);
      assert.ok(landed >= SLICE_LANDING - 0.1 && landed < SLICE_LANDING + 2, `${at} landed at ${landed}`);
    }
  }
});

test('a partial set and a full miss pay only what was collected and keep the streak', () => {
  const some = approach();
  const first = some.course.sliceTrail!.slices[0].offset;
  const cues = ride(some, () => first);
  const got = some.slicesCollected.size;
  assert.ok(got >= 1 && got < 5);
  assert.equal(count(cues, 'slice'), got);
  assert.equal(count(cues, 'sliceSet'), 0);

  const none = approach();
  const { ramp, slices } = none.course.sliceTrail!;
  ride(none, () => ramp.offset, ramp.lip + 1);
  none.comboCount = 3;
  none.comboTicks = 1000;
  const score = none.score;
  const away = Math.sign(-slices[0].offset || 1) * 6.5;
  none.offset = away;
  const missed = ride(none, () => away);
  assert.equal(count(missed, 'slice'), 0);
  assert.equal(none.comboCount, 4, 'only the touchdown raises the streak');
  assert.ok(none.score > score);
});

test('missing the ramp releases no slices', () => {
  const run = approach();
  const { ramp } = run.course.sliceTrail!;
  run.offset = ramp.offset > 0 ? ramp.offset - 3 : ramp.offset + 3;
  const beside = run.offset;
  const cues = [...ride(run, () => beside, ramp.lip + 1), ...ride(run, weave)];
  assert.equal(count(cues, 'sliceRamp') + count(cues, 'slice'), 0);
  assert.equal(run.sliceLaunch, undefined);
  assert.equal(run.slicesCollected.size, 0);
});

test('a rider above the slice height passes over it', () => {
  const run = approach();
  const [slice] = run.course.sliceTrail!.slices;
  run.sliceLaunch = { time: 0, distance: 0 };
  run.distance = slice.distance - 0.1;
  run.offset = slice.offset;
  run.airHeight = 3;
  step(run, { steer: 0 }, () => {});
  assert.ok(run.distance > slice.distance);
  assert.equal(run.slicesCollected.size, 0);
});

test('retry and the next connector start with no slices', () => {
  const run = approach();
  ride(run, weave);
  assert.equal(run.slicesCollected.size, 5);
  const retry = retryRun(run, run.course.seed);
  assert.equal(retry.slicesCollected.size, 0);
  assert.equal(retry.sliceLaunch, undefined);

  run.deliveries = 1;
  run.distance = TRACK_END - 0.1;
  step(run, { steer: 0 }, () => {});
  assert.equal(run.section, 1);
  assert.equal(run.slicesCollected.size, 0);
  assert.equal(run.sliceLaunch, undefined);
  assert.equal(run.sliceCatch, undefined);
});
