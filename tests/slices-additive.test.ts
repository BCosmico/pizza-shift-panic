// Owner decision 2026-12-23: a slice trail adds a ramp and five slices and changes nothing else on the course.
import test from 'node:test';
import assert from 'node:assert/strict';
import { selectOrder } from '../src/orders.ts';
import { districtById, DISTRICT_POOL, makeCourse, setSliceTrails } from '../src/stage.ts';
import type { Course } from '../src/stage.ts';

const sample = (count: number) => Array.from({ length: count }, (_, i) =>
  ({ seed: Math.imul(i + 1, 0x9e3779b1) >>> 0, section: i % 6 }));

function both(section: number, seed: number, district?: Parameters<typeof makeCourse>[2], event?: Parameters<typeof makeCourse>[3]) {
  setSliceTrails('force');
  const on = makeCourse(section, seed, district, event);
  setSliceTrails('off');
  const off = makeCourse(section, seed, district, event);
  setSliceTrails();
  return { on, off };
}

/** Everything a course holds, with its road sampled, less the trail itself. */
function content({ sliceTrail, ramps, roadWidth, center, elevation, ...course }: Course) {
  return { ...course, ramps: ramps.filter(ramp => ramp !== sliceTrail?.ramp),
    road: Array.from({ length: 1001 }, (_, i) => [roadWidth(i), center(i), elevation(i)]) };
}

test('a course with a trail matches the course without one in everything but the added ramp and slices', () => {
  let trails = 0;
  for (const district of DISTRICT_POOL) {
    for (const { section, seed } of sample(250)) {
      const { on, off } = both(section, seed, districtById(district).id);
      if (on.sliceTrail) {
        trails++;
        assert.equal(on.ramps.length, off.ramps.length + 1);
      }
      assert.deepEqual(content(on), content(off), `seed ${seed} delivery ${section + 1} ${district}`);
    }
  }
  assert.ok(trails > 0);
});

test('a Cloud Hop course keeps its clouds, ramp and cleared road with a trail on it', () => {
  let trails = 0;
  for (const district of DISTRICT_POOL) {
    for (const { section, seed } of sample(120)) {
      const { on, off } = both(section, seed, districtById(district).id, 'clouds');
      assert.ok(on.clouds);
      if (on.sliceTrail) trails++;
      assert.deepEqual(content(on), content(off), `seed ${seed} delivery ${section + 1} ${district}`);
    }
  }
  assert.ok(trails > 100, String(trails));
});

test('a course with a trail offers the same optional order', () => {
  let checked = 0;
  for (const { section, seed } of sample(240)) {
    if (!section) continue;
    const { on, off } = both(section, seed);
    if (!on.sliceTrail) continue;
    checked++;
    assert.equal(selectOrder(on, section), selectOrder(off, section), `seed ${seed} delivery ${section + 1}`);
  }
  assert.ok(checked > 60, String(checked));
});
