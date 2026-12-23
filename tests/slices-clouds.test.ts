// Slice Trail on Cloud Hop courses: the trail stays out of the event, and riding one does not change the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/game.ts';
import type { Cue } from '../src/game.ts';
import { clamp, eventTarget, makeCourse, setSliceTrails, SLICE_LEAD, SLICE_RECOVER } from '../src/stage.ts';
import { complete, seedsFrom } from './support/slice-routes.ts';

function cloudCourse(section: number, seed: number) {
  setSliceTrails('force');
  const course = makeCourse(section, seed, undefined, 'clouds');
  setSliceTrails();
  return course;
}

const trails = (count: number) => [0, 1, 2, 3, 4, 5].flatMap(section => seedsFrom(0, count)
  .map(seed => ({ seed, section, course: cloudCourse(section, seed) })).filter(c => c.course.sliceTrail));

test('the slice ramp, its jump and every slice stay clear of Cloud Hop', () => {
  const found = trails(100);
  assert.ok(found.length > 200, String(found.length));
  for (const { seed, section, course } of found) {
    const { ramp, slices } = course.sliceTrail!;
    const { start } = course.clouds!;
    const { end } = course.eventSpan;
    const at = `seed ${seed} delivery ${section + 1}`;
    assert.ok(ramp.landing! + 10 <= start || ramp.lip - ramp.length >= end, at);
    for (const slice of slices) {
      assert.ok(slice.distance <= start - SLICE_LEAD || slice.distance >= end + SLICE_RECOVER - 1, `${at}: ${slice.distance}`);
    }
  }
});

test('a rider collects all five and still enters, flies and lands Cloud Hop, or misses a cloud and rides on', () => {
  let rides = 0;
  for (const { seed, section, course } of trails(8)) {
    for (const speed of [32, 56]) {
      for (const miss of [false, true]) {
        const run = createRun('run', seed);
        const { ramp, slices } = course.sliceTrail!;
        const clouds = course.clouds!;
        // Traffic and the other ramps are left out, so only the trail and the clouds decide what happens.
        Object.assign(run, { section, deliveries: section, hazardAges: [], hazardGaps: [], hazardSides: [] });
        run.course = { ...course, freight: undefined, hazards: [], ramps: course.ramps.filter(r => r === ramp || r === clouds.ramp) };
        run.offset = ramp.offset;
        const cues: Cue[] = [];
        const to = Math.max(course.sliceTrail!.end, course.eventSpan.end);
        while (run.distance < to && run.phase === 'run') {
          run.elapsed = 0; // The clock is the whole-delivery test's business.
          if (speed > 32) Object.assign(run, { boost: 1, boostSpeed: speed, speed: Math.max(run.speed, speed) });
          const d = run.distance;
          const next = slices.findIndex(s => s.distance > d + run.speed * 0.05);
          const index = next < 0 ? 4 : next;
          const beside = (slices[Math.max(0, index - 1)].offset + slices[Math.min(4, index + 1)].offset) / 2;
          const cloud = d >= clouds.start && d < clouds.landing ? eventTarget(course, d) : undefined;
          const target = cloud ? (miss ? cloud.offset - 4 * (Math.sign(cloud.offset) || 1) : cloud.offset)
            : d < ramp.lip ? ramp.offset : slices[index].offset + 0.5 * Math.sign(beside - slices[index].offset);
          step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, cue => cues.push(cue));
        }
        const at = `seed ${seed} delivery ${section + 1} at ${speed}${miss ? ' missing' : ''}`;
        const count = (cue: Cue) => cues.filter(c => c === cue).length;
        assert.equal(run.slicesCollected.size, 5, at);
        assert.equal(count('sliceRamp'), 1, at);
        assert.equal(count('cloudLaunch'), 1, at);
        assert.equal(count(miss ? 'cloudMiss' : 'cloudClear'), 1, at);
        assert.equal(run.cloudFlight, undefined, at);
        assert.equal(run.hits, miss ? 1 : 0, at);
        rides++;
      }
    }
  }
  assert.ok(rides > 60, String(rides));
});

test('whole Cloud Hop deliveries with a trail are collected and delivered without a wipeout', () => {
  const failures: string[] = [];
  let routes = 0;
  for (const { seed, section, course } of trails(2)) {
    for (const speed of [32, 56] as const) {
      for (const half of [-1, 1] as const) {
        routes++;
        const result = complete(course, section, speed, half);
        if (!result.ok) failures.push(`seed ${seed} delivery ${section + 1} at ${speed} from ${half}: ${result.why}`);
      }
    }
  }
  assert.ok(routes > 16, String(routes));
  assert.deepEqual(failures, []);
});
