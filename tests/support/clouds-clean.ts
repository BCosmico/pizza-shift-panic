import assert from 'node:assert/strict';
import { deliveryLimit } from '../../src/game.ts';
import { DELIVERY_HALF_WIDTH } from '../../src/stage.ts';
import { cells, cloudRoute, firstDrivable, SPEEDS } from './clouds-sweep.ts';
import { describe } from './placement-driver.ts';

// Clean routes: every district, opening grade and cloud count, from the start, early, middle and the latest legal
// start of all, at ordinary speed and held at the boost cap. One file per delivery, which also sets the bay side.
export function cleanSweep(section: number, side: -1 | 1) {
  assert.equal(deliveryLimit(section), 29);
  const tightest = new Map<string, number>();
  let routes = 0, skipped = 0;
  for (const cell of cells([section])) {
    const found = firstDrivable(cell, ({ seed, starts }) => Object.entries(starts).flatMap(([band, start]) =>
      SPEEDS.map(speed => ({ band, start, speed, ...cloudRoute(seed, cell, start, speed) }))));
    skipped += found.skipped;
    for (const result of found.results) {
      const label = `${cell.district} ${cell.grade} ${cell.count} clouds, delivery ${section + 1}, seed ${found.seed}, `
        + `start ${result.start} (${result.band}), ${result.speed}: ${describe(result)}`;
      assert.equal(result.outcome, 'clear', label);
      assert.equal(result.hits.length, 0, label);
      assert.equal(result.phase, 'delivery', label);
      const bay = result.run.course.deliveryOffset;
      assert.equal(Math.sign(bay), side, label);
      assert.ok(Math.abs(result.run.offset - bay) <= DELIVERY_HALF_WIDTH, label);
      const key = `${result.band} ${result.speed}`;
      tightest.set(key, Math.min(tightest.get(key) ?? Infinity, result.left));
      routes++;
    }
  }
  console.log(`delivery ${section + 1}: ${routes} clean routes, ${skipped} seeds skipped for ordinary traffic; least time left: `
    + [...tightest].map(([key, left]) => `${key} ${left.toFixed(2)} s`).join(', '));
}
