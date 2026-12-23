// More of the courses the wide sweep found awkward (see slices-routes-hard.test.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { complete, trailCourse } from './support/slice-routes.ts';
import type { Speed } from './support/slice-routes.ts';

const cases: [seed: number, delivery: number, speed: Speed, why: string][] = [
  [3724842645, 1, 56, 'barrels before the stretch and a taxi 10 m past the fifth slice'],
  [2436666818, 6, 32, 'a van crossing just past the stretch'],
];

for (const [seed, delivery, speed, why] of cases) {
  test(`${why}: seed ${seed}, delivery ${delivery}, ${speed} m/s`, () => {
    for (const half of [-1, 1] as const) {
      const result = complete(trailCourse(delivery - 1, seed), delivery - 1, speed, half);
      assert.ok(result.ok, result.why);
    }
  });
}
