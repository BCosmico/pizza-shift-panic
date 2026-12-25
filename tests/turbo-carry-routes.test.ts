import assert from 'node:assert/strict';
import test from 'node:test';
import { SUPER_SPEED, TURBO_SPEED } from '../src/game.ts';
import { MEGA_EVENTS, truckClears } from '../src/stage.ts';
import { DISTRICT_POOL, freshRun, makeCourse, outcomeOf, report, seeds, sweep, TOP_SPEED } from './support/turbo-drive.ts';
import type { Job } from './support/turbo-drive.ts';

// Entering a course straight out of the last bay, on that bay's side of the road, with turbo left that runs out on the
// way. Events start at once, the least time a rider can have. A hit-free line through the event and to the bay must exist.
const LEFT = [[0, TOP_SPEED], [0.6, TURBO_SPEED], [2, TURBO_SPEED], [4, SUPER_SPEED], [8, SUPER_SPEED]] as const;

for (const event of MEGA_EVENTS) {
  test(`${event} at the start of a course, entered with kept turbo`, () => {
    const jobs: Job[] = [];
    DISTRICT_POOL.forEach((district, d) => LEFT.forEach(([boost, speed], i) => {
      const section = 3 + (d + i) % 2;
      const seed = seeds(40, d * 50 + i * 7).find(s => {
        const course = makeCourse(section, s, district, event, 0);
        return !course.truck || truckClears(course.truck.ramp, course.elevation);
      });
      if (seed === undefined) return;
      const offset = makeCourse(section - 1, seed).deliveryOffset;
      jobs.push({
        label: `${event} / ${district} / delivery ${section + 1} / seed ${seed} / ${boost} s at ${speed.toFixed(0)} from ${offset}`,
        make: () => Object.assign(freshRun(makeCourse(section, seed, district, event, 0), section), { boost, speed, boostSpeed: speed, offset }),
        hold: () => {},
        goal: run => outcomeOf(run) === 'clear',
      });
    }));
    const result = sweep(jobs);
    report(event, result);
    assert.equal(result.failed.length, 0, result.failed.join('\n'));
  });
}
