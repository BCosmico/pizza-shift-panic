// Courses the wide sweep found awkward: traffic just inside the stretch or just past the fifth slice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun } from '../src/game.ts';
import { route, describe } from './support/placement-driver.ts';
import { complete, search, trailCourse } from './support/slice-routes.ts';
import type { Speed } from './support/slice-routes.ts';

const cases: [seed: number, delivery: number, speed: Speed, why: string][] = [
  [3428989595, 1, 56, 'a taxi 4 m into the stretch'],
  [443779575, 1, 32, 'a taxi in the left half before the ramp'],
];

for (const [seed, delivery, speed, why] of cases) {
  test(`${why}: seed ${seed}, delivery ${delivery}, ${speed} m/s`, () => {
    for (const half of [-1, 1] as const) {
      const result = complete(trailCourse(delivery - 1, seed), delivery - 1, speed, half);
      assert.ok(result.ok, result.why);
    }
  });
}

// No habit of the driver gets this one at cruising speed, so the steering itself is searched.
test('a van crossing 10 m past the fifth slice: seed 4260046087, delivery 2, cruising', () => {
  const course = trailCourse(1, 4260046087);
  const trail = course.sliceTrail!;
  const start = createRun('run', course.seed);
  Object.assign(start, {
    section: 1, deliveries: 1, course, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity), hazardSides: course.hazards.map(() => 0),
    distance: trail.start - 20, offset: trail.ramp.offset, speed: 32, charge: 0,
  });
  const through = search(start, trail.end + 25, 120);
  assert.ok(through, 'no steering gets all five past the van');
  assert.equal(through.slicesCollected.size, 5);
  const result = route(() => {
    const { course: _, ...state } = through;
    return { ...structuredClone(state), course };
  }, 'guided');
  assert.equal(result.phase, 'delivery', describe(result));
  assert.equal(result.hits.length, 0, describe(result));
});
