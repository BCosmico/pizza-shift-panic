import assert from 'node:assert/strict';
import test from 'node:test';
import { zoneOutline, zonePulse } from '../src/danger-zone.ts';
import type { DangerZone } from '../src/danger-zone.ts';
import { makeCourse } from '../src/stage.ts';

test('danger zones follow the road through curves and hills', () => {
  let bend = 0;
  for (let seed = 0; seed < 200; seed++) {
    const course = makeCourse(seed % 4, seed, undefined, 'wreckingBall');
    for (const { distance, side } of course.crane!.passes) {
      const zone: DangerZone = { distance: distance - 2, offset: side * 2.1, halfWidth: 2.2, halfDepth: 8, safe: -side as -1 | 1, impact: distance - 2 };
      const outline = zoneOutline(course, zone);
      assert.deepEqual(outline[0], outline.at(-1));
      for (const [x, y, z] of outline) {
        assert.ok(Math.abs(Math.abs(x - course.center(z) - zone.offset) - zone.halfWidth) < 1e-9);
        assert.ok(Math.abs(y - course.elevation(z) - 0.09) < 1e-9);
        bend = Math.max(bend, Math.abs(course.center(z) - course.center(zone.distance)));
      }
    }
  }
  assert.ok(bend > 3, 'the sweep includes a sharp curve');
});

test('the pulse quickens to impact without passing three flashes a second', () => {
  const rate = (distance: number) => (zonePulse(distance + 0.32, 100) - zonePulse(distance, 100)) * 100;
  assert.ok(rate(98) > rate(50));
  for (let distance = 20; distance < 110; distance++) assert.ok(rate(distance) > 0 && rate(distance) <= 3.01);
});
