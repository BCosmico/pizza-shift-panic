import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, retryRun, sliceCounterShown, step, SLICE_POINTS, SLICE_SET_POINTS, SLICE_SET_SECONDS } from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import {
  BAY_MISS_DISTANCE, clamp, EVENT_END, makeCourse, setSliceTrails, SLICE_EDGE, SLICE_FIRST_GAP, SLICE_GAP, SLICE_KICK, SLICE_LANDING,
  SLICE_LEAD, SLICE_LIP, SLICE_MAX_OFFSET, SLICE_MIN_START, SLICE_REACH, SLICE_RECOVER, SLICE_SKIP, SLICE_SLOPE,
  SLICE_STEP, TRACK_END, TRUCK_LEAD,
} from '../src/stage.ts';

const sample = (count: number) => Array.from({ length: count }, (_, i) =>
  ({ seed: Math.imul(i + 1, 0x9e3779b1) >>> 0, section: i % 4 }));

function forced(section: number, seed: number) {
  setSliceTrails('force');
  const course = makeCourse(section, seed);
  setSliceTrails();
  return course;
}

/** Seeds from 1 whose first delivery can hold a trail. */
function trailSeeds(count: number) {
  const seeds: number[] = [];
  for (let seed = 1; seeds.length < count; seed++) if (forced(0, seed).sliceTrail) seeds.push(seed);
  return seeds;
}

test('a little under half of courses get a trail from delivery one, the same every time', () => {
  const courses = sample(1200).map(({ section, seed }) => ({ section, seed, course: makeCourse(section, seed) }));
  const share = courses.filter(c => c.course.sliceTrail).length / courses.length;
  assert.ok(share > 0.4 && share < 0.52, `${share}`);
  for (const section of [0, 1, 2, 3]) {
    const own = courses.filter(c => c.section === section);
    const rate = own.filter(c => c.course.sliceTrail).length / own.length;
    assert.ok(rate > 0.3 && rate < 0.72, `section ${section}: ${rate}`);
  }
  for (const { section, seed, course } of courses.slice(0, 100)) {
    setSliceTrails(); // forget the last searches
    assert.deepEqual(makeCourse(section, seed).sliceTrail, course.sliceTrail);
  }
});

test('a trail fits the road it is on: five slices to ride to, clear of obstacles and the set pieces', () => {
  let trails = 0;
  for (const { section, seed } of sample(800)) {
    const course = forced(section, seed);
    if (!course.sliceTrail) continue;
    trails++;
    const at = `seed ${seed} section ${section}`;
    const { start, end, ramp, slices } = course.sliceTrail;
    assert.ok(start >= SLICE_MIN_START && end <= EVENT_END, at);
    assert.equal(ramp.lip, start + SLICE_LIP);
    assert.equal(ramp.landing, start + SLICE_LANDING);
    assert.equal(slices.length, 5);
    assert.equal(end, slices[4].distance + 10);

    const stretches = [
      { start: course.truck ? course.truck.ramp.lip - TRUCK_LEAD : course.eventSpan.start, end: course.eventSpan.end },
      ...course.features,
      ...(course.rooftop ? [{ start: course.rooftop.launch, end: course.rooftop.end }] : []),
      ...(course.freight ? [{ start: course.freight.warning, end: course.freight.distance + 32 }] : []),
    ];
    for (const stretch of stretches) {
      assert.ok(ramp.landing! + 10 <= stretch.start || start >= stretch.end, `${at}: ramp beside ${stretch.start}`);
      for (const slice of slices) {
        assert.ok(slice.distance <= stretch.start - SLICE_LEAD || slice.distance >= stretch.end + SLICE_RECOVER - 1,
          `${at}: slice at ${slice.distance} beside ${stretch.start}-${stretch.end}`);
      }
    }

    let from: { distance: number; offset: number } = { distance: ramp.landing!, offset: ramp.offset };
    for (const [index, slice] of slices.entries()) {
      const gap = slice.distance - from.distance;
      assert.ok(gap >= (index ? SLICE_GAP.min : SLICE_FIRST_GAP.min) - 1, `${at}: gap ${gap}`);
      if (gap < SLICE_SKIP) {
        assert.ok(Math.abs(slice.offset - from.offset) <= Math.min(SLICE_STEP, SLICE_SLOPE * gap) + 1e-9, `${at}: step`);
      }
      assert.ok(Math.abs(slice.offset) <= SLICE_MAX_OFFSET
        && course.roadWidth(slice.distance) - Math.abs(slice.offset) >= SLICE_EDGE, at);
      // Never in an obstacle. Moving traffic is timed by the rider, so the route sweeps cover it.
      assert.ok(course.hazards.every(h => h.crossing || Math.abs(h.distance - slice.distance) > h.length + 0.75
        || Math.abs(h.offset - slice.offset) >= h.width + 0.52), at);
      from = slice;
    }
    let low = -Infinity;
    let high = Infinity;
    for (const [i, a] of slices.entries()) {
      for (const b of slices.slice(i + 1)) {
        low = Math.max(low, (b.offset - a.offset - 2 * SLICE_REACH) / (b.distance - a.distance));
        high = Math.min(high, (b.offset - a.offset + 2 * SLICE_REACH) / (b.distance - a.distance));
      }
    }
    assert.ok(low > high, `${at}: a straight line collects all five`);
  }
  assert.ok(trails > 330, String(trails));
});

test('a rider who drives onto the slice ramp is not hit by anything they would have missed on the road', () => {
  let ramps = 0;
  for (const { section, seed } of sample(600)) {
    const course = forced(section, seed);
    if (!course.sliceTrail) continue;
    ramps++;
    const { ramp } = course.sliceTrail;
    const near = course.hazards.filter(h => h.distance > ramp.lip - 15 && h.distance < ramp.landing! + 8);
    for (const speed of [32, 56]) {
      for (const steer of [-0.4, 0, 0.4]) {
        // The same inputs with and without the ramp: steering from the lip to the touchdown.
        const [jumped, stayed] = [course.ramps.filter(r => r.slices), []].map(ramps => {
          const run = createRun('run', seed);
          run.course = { ...course, ramps, hazards: near };
          Object.assign(run, { hazardAges: near.map(() => -1), hazardGaps: near.map(() => Infinity) });
          Object.assign(run, { distance: ramp.lip - 9, offset: ramp.offset, speed, boostSpeed: speed, boost: 100 });
          while (run.distance < ramp.landing! + 8) {
            step(run, { steer: run.distance > ramp.lip && run.distance < ramp.landing! ? steer : 0 }, () => {});
          }
          return run;
        });
        // Steering hard outward from the ramp can still find the curb, as anywhere.
        assert.ok(jumped.hits <= stayed.hits || jumped.contact === 'Road edge',
          `seed ${seed} section ${section} at ${speed} steering ${steer}: ${jumped.contact}`);
        if (!steer) assert.equal(jumped.hits, 0, `seed ${seed} section ${section} at ${speed}`);
      }
    }
  }
  assert.ok(ramps > 250, String(ramps));
});

/** A trail that is over before the mega event starts. */
function earlySeed() {
  const seed = trailSeeds(200).find(seed => {
    const course = forced(0, seed);
    return course.sliceTrail!.end < course.eventSpan.start - 100;
  });
  assert.ok(seed);
  return seed;
}

/** A rider 20 m before the trail's start, on an empty street so only the trail decides the outcome. */
function approach(speed = 32, seed = earlySeed()) {
  const run = createRun('run', seed);
  run.course = { ...forced(0, seed), hazards: [] };
  run.hazardAges = run.hazardGaps = [];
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
  const { ramp, slices } = run.course.sliceTrail!;
  if (run.distance < ramp.lip) return ramp.offset;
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
    for (const seed of trailSeeds(25)) {
      const run = approach(speed, seed);
      const { start } = run.course.sliceTrail!;
      let landed = 0;
      let before = 0;
      const cues: Cue[] = [];
      while (run.distance < run.course.sliceTrail!.end) {
        step(run, steerTo(run, weave(run)), (cue, award) => {
          cues.push(cue);
          if (cue === 'land' && !landed) landed = run.distance - start;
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
  const trail = some.course.sliceTrail!;
  const cues = ride(some, () => some.distance < trail.ramp.lip ? trail.ramp.offset : trail.slices[0].offset);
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
  // Well to one side of each slice in turn.
  const wide = () => {
    const { offset } = slices.find(slice => slice.distance > none.distance) ?? slices[4];
    return offset > 0 ? offset - 3 : offset + 3;
  };
  none.offset = wide();
  none.comboTicks = 100000;
  const touchdown = ride(none, wide, none.course.sliceTrail!.ramp.landing! + 2);
  assert.equal(none.comboCount, 4, 'only the touchdown raises the streak');
  assert.ok(none.score > score);
  assert.equal(count([...touchdown, ...ride(none, wide)], 'slice'), 0);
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

/** Whether a rider boosted to 56 m/s from the start of the course, on the other side of the road, makes the ramp. */
function makesRamp(run: Run, offset: number) {
  run.course = { ...run.course, hazards: [] };
  const { ramp } = run.course.sliceTrail!;
  Object.assign(run, { distance: 0, offset, speed: 56, boostSpeed: 56, boost: 100, hazardAges: [], hazardGaps: [] });
  while (run.distance < ramp.lip) step(run, { steer: Math.abs(ramp.offset - run.offset) > 0.3 ? Math.sign(ramp.offset - run.offset) : 0 }, () => {});
  return !!run.sliceLaunch;
}

test('every trail can be reached at 56 m/s from either bay side at the start of the course', () => {
  let early = 0;
  for (const { section, seed } of sample(1500)) {
    const course = forced(section, seed);
    if (!course.sliceTrail || course.sliceTrail.start >= 80) continue;
    early++;
    for (const bay of [-4, 4]) {
      const run = createRun('run', seed);
      // Without the other ramps: a rider crossing the road can always pass beside them.
      run.course = { ...course, ramps: [course.sliceTrail.ramp] };
      assert.ok(makesRamp(run, bay), `seed ${seed} section ${section}: start ${course.sliceTrail.start} from ${bay}`);
    }
  }
  assert.ok(early > 50);

  // The worst a trail can be: the ramp at the far limit, and the minimum is the first start that reaches it.
  const worst = (start: number, side: number) => {
    const run = createRun('run', 1);
    const course = forced(0, trailSeeds(1)[0]);
    const trail = course.sliceTrail!;
    const ramp = { ...trail.ramp, offset: -side * 4.5, lip: start + SLICE_LIP, landing: start + SLICE_LANDING };
    run.course = { ...course, sliceTrail: { ...trail, start, ramp }, ramps: [ramp] };
    return makesRamp(run, side * 4);
  };
  for (const side of [-1, 1]) assert.ok(worst(SLICE_MIN_START, side), `side ${side}`);
  assert.ok(![-1, 1].every(side => worst(SLICE_MIN_START - 1, side)), 'the minimum is as small as it can be');
});

test('the slice count does not come back after a missed bay sends the rider to 900 m', () => {
  const run = approach();
  // A late trail, whose 40 m reading time runs past the checkpoint.
  const trail = run.course.sliceTrail!;
  run.course = { ...run.course, sliceTrail: { ...trail, end: EVENT_END } };
  run.sliceLaunch = { time: 0, distance: run.distance };
  run.distance = EVENT_END;
  assert.ok(sliceCounterShown(run), 'shown just past the last slice');
  Object.assign(run, { distance: BAY_MISS_DISTANCE - 0.1, offset: -run.course.deliveryOffset, speed: 32, checkpoint: 900 });
  const cues: Cue[] = [];
  step(run, { steer: 0 }, cue => cues.push(cue));
  assert.ok(cues.includes('recovery'));
  assert.equal(run.distance, 900);
  assert.ok(!sliceCounterShown(run));
});

test('a full set keeps the counter up for its celebration, even past the trail', () => {
  const run = approach();
  const trail = run.course.sliceTrail!;
  run.sliceLaunch = { time: 0, distance: run.distance };
  trail.slices.forEach((_, index) => run.slicesCollected.add(index));
  run.sliceCatch = { seq: 5, time: run.totalTime, index: 4 };
  run.distance = trail.end + 60;
  assert.ok(sliceCounterShown(run));
  run.totalTime += SLICE_SET_SECONDS;
  assert.ok(!sliceCounterShown(run));
});
