// Slice Trail route sweep (plan slice T4). The geometry is checked here, whole deliveries in the
// slices-routes-*.test.ts files. See tests/support/slice-routes.ts for how the rider is driven.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SLICE_REACH, SLICE_RECOVER, TRUCK_LEAD } from '../src/stage.ts';
import type { SliceTrail } from '../src/stage.ts';
import { seedsFrom, trailCourse } from './support/slice-routes.ts';

/** Whether some straight path, level or slanted, passes within reach of every slice. A line `offset = a + b *
 * distance` fits when the slopes every pair of slices allows overlap. */
function straightLineTakesAll({ slices }: SliceTrail) {
  let low = -Infinity;
  let high = Infinity;
  for (const [i, from] of slices.entries()) {
    for (const to of slices.slice(i + 1)) {
      const run = to.distance - from.distance;
      low = Math.max(low, (to.offset - from.offset - 2 * SLICE_REACH) / run);
      high = Math.min(high, (to.offset - from.offset + 2 * SLICE_REACH) / run);
    }
  }
  return low <= high;
}

test('no straight line takes all five, and no slice sits in traffic, off the road or beside the mega event', () => {
  let trails = 0;
  for (const section of [0, 1, 2, 3, 4, 5]) {
    for (const seed of seedsFrom(1000, 150)) {
      const course = trailCourse(section, seed);
      const trail = course.sliceTrail;
      if (!trail) continue;
      trails++;
      const at = `seed ${seed} delivery ${section + 1}`;
      assert.ok(!straightLineTakesAll(trail), at);
      const warnedFrom = course.truck ? course.truck.ramp.lip - TRUCK_LEAD : course.eventSpan.start;
      for (const slice of trail.slices) {
        assert.ok(slice.distance < warnedFrom || slice.distance >= course.eventSpan.end + SLICE_RECOVER - 1, at);
        assert.ok(course.roadWidth(slice.distance) - Math.abs(slice.offset) >= 1.2, at);
        // Moving traffic is timed by the rider, so the route sweeps cover it.
        assert.ok(course.hazards.every(h => h.crossing || Math.abs(h.distance - slice.distance) > h.length + 0.75
          || Math.abs(h.offset - slice.offset) >= h.width + 0.52), at);
      }
    }
  }
  assert.ok(trails > 420, String(trails));
});

test('the straight-line check finds a line when one exists', () => {
  const at = (offsets: number[]) => ({ slices: offsets.map((offset, i) => ({ distance: i * 18, offset })) }) as SliceTrail;
  assert.ok(straightLineTakesAll(at([-4, -2, 0, 2, 4])));
  assert.ok(straightLineTakesAll(at([0, 2, 0, 2, 0])));
  assert.ok(!straightLineTakesAll(at([0, 3, 0, 3, 0])));
});
