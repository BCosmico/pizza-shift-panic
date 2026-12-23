import assert from 'node:assert/strict';
import type { Run } from '../../src/game.ts';
import { cells, cloudRoute, firstDrivable, SPEEDS } from './clouds-sweep.ts';
import { describe } from './placement-driver.ts';
import type { Hooks } from './placement-driver.ts';

// Deliberate misses at every cloud, followed to the bay: every district, opening grade and cloud count, at ordinary
// speed and at the boost cap. One file each for the early and the latest legal start. Deliveries 4 and 5 (the two bay sides) alternate between cells.

/** Aims clear of cloud `index` once every cloud before it has been left. */
function missing(index: number): NonNullable<Hooks['lane']> {
  return (run: Run) => {
    const event = run.course.clouds!;
    const flight = run.cloudFlight;
    if (run.cloudOutcome || run.distance < event.start || (index && !(flight && flight.cloud >= index))) return;
    const cloud = event.clouds[index];
    const previous = index ? event.clouds[index - 1].offset : cloud.offset > 0 ? -4 : 4;
    return cloud.offset + Math.sign(previous - cloud.offset) * 4;
  };
}

export function missSweep(band: 'early' | 'late') {
  const tightest = new Map<string, number>();
  const timeouts = new Map<string, number>();
  let routes = 0, skipped = 0;
  for (const [number, cell] of cells([3]).entries()) {
    cell.section += number % 2;
    const found = firstDrivable(cell, ({ seed, starts }) => [band].flatMap(band =>
      SPEEDS.flatMap(speed => Array.from({ length: cell.count }, (_, index) => {
        let cloud: number | undefined, fell = 0, landed = 0;
        const watch = (run: Run) => {
          const fall = run.cloudFlight?.fall;
          if (fall) { cloud = run.cloudFlight!.cloud; fell = fall.distance; }
          else if (fell && !landed && !run.cloudFlight) landed = run.distance;
        };
        const result = cloudRoute(seed, cell, starts[band], speed, { lane: missing(index), before: watch });
        return { band, speed, index, cloud, fell, landed, ...result };
      }))));
    skipped += found.skipped;
    for (const result of found.results) {
      const label = `${cell.district} ${cell.grade} ${cell.count} clouds, delivery ${cell.section + 1}, seed ${found.seed}, ${result.band} start `
        + `${found.starts[result.band]}, ${result.speed}, miss ${result.index}: ${describe(result)}`;
      assert.equal(result.cloud, result.index, label);
      assert.equal(result.outcome, 'miss', label);
      assert.deepEqual(result.hits.map(hit => hit.contact), ['cloud'], label);
      assert.ok(result.landed > result.fell && result.landed < result.eventEnd, label);
      const key = `${result.band} ${result.speed}`;
      // A rider with no boost has under 2 s to spare on this clock, so a miss may cost the delivery. The ride still
      // goes on down the road until the clock does that. A boosted rider always delivers.
      if (result.phase === 'timeout' && result.speed === 'ordinary') {
        assert.ok(result.distance > result.eventEnd, label);
        timeouts.set(key, (timeouts.get(key) ?? 0) + 1);
      } else {
        assert.equal(result.phase, 'delivery', label);
        tightest.set(key, Math.min(tightest.get(key) ?? Infinity, result.left));
      }
      routes++;
    }
  }
  console.log(`${band} start: ${routes} missed routes, ${skipped} seeds skipped for ordinary traffic; least time left: `
    + [...tightest].map(([key, left]) => `${key} ${left.toFixed(2)} s`).join(', ')
    + `; timed out: ${[...timeouts].map(([key, count]) => `${key} ${count}`).join(', ') || 'none'}`);
}
