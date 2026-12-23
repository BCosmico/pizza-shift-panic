import assert from 'node:assert/strict';
import test from 'node:test';
import type { Run } from '../src/game.ts';
import { cells, cloudRoute, firstDrivable, SPEEDS } from './support/clouds-sweep.ts';
import type { Speed } from './support/clouds-sweep.ts';
import { describe } from './support/placement-driver.ts';
import type { Hooks } from './support/placement-driver.ts';

// The ways onto the cloud ramp, followed to the bay: from both road edges, and already in the air. Every district,
// opening grade and cloud count, early and at the latest legal start. Deliveries 4 and 5 alternate between cells.

const sweepCells = () => cells([3]).map((cell, number) => ({ ...cell, section: cell.section + number % 2 }));

/** Holds one road edge on the approach and lets go `release` metres before the lip. */
const fromEdge = (side: -1 | 1, release: number): NonNullable<Hooks['lane']> => (run: Run) => {
  const { lip } = run.course.clouds!.ramp;
  if (run.distance < lip - 70 || run.distance >= lip - release) return;
  // Creep out to the edge, and come in ahead of a narrowing: a hard swing overshoots into the kerb.
  const edge = Math.min(run.course.roadWidth(run.distance), run.course.roadWidth(run.distance + 12)) - 0.8;
  return side * Math.min(edge, side * run.offset + 0.4);
};

function edgeSweep(release: Record<Speed, number>) {
  const failures: string[] = [];
  const by = { ordinary: 0, boosted: 0 };
  let routes = 0, widest = 0;
  for (const cell of sweepCells()) {
    const found = firstDrivable(cell, ({ seed, starts }) => (['early', 'late'] as const).flatMap(band =>
      SPEEDS.flatMap(speed => ([-1, 1] as const).map(side => {
        let gap = 0, previous = 0;
        const watch = (run: Run) => {
          const { lip } = run.course.clouds!.ramp;
          if (previous < lip && run.distance >= lip) gap = Math.abs(run.offset - run.course.clouds!.clouds[0].offset);
          previous = run.distance;
        };
        const lane = fromEdge(side, release[speed]);
        return { band, speed, side, ...cloudRoute(seed, cell, starts[band], speed, { lane, before: watch }), launchGap: () => gap };
      }))));
    for (const result of found.results) {
      routes++;
      widest = Math.max(widest, result.launchGap());
      if (result.outcome === 'clear' && result.hits.length === 0 && result.phase === 'delivery') continue;
      by[result.speed]++;
      failures.push(`${cell.district} ${cell.grade} ${cell.count} clouds, delivery ${cell.section + 1}, seed ${found.seed}, start `
        + `${found.starts[result.band]}, ${result.speed}, edge ${result.side}, ${result.launchGap().toFixed(2)} m from the first `
        + `cloud at the lip: ${describe(result)}`);
    }
  }
  console.log(`release ${release.ordinary}/${release.boosted} m: ${routes} edge routes, ${failures.length} failed (ordinary ${by.ordinary}, boosted ${by.boosted}), `
    + `widest launch ${widest.toFixed(2)} m from the first cloud`);
  assert.equal(failures.length, 0, `${failures.length} of ${routes}:\n${failures.slice(0, 5).join('\n')}`);
}

test('a rider who holds either road edge until just short of the lip still clears and delivers', () => {
  edgeSweep({ ordinary: 12, boosted: 20 });
});

test('a rider launching off either road edge can still reach the first cloud', {
  todo: 'defect: steering that starts at the lip cannot cross from the edge to the first cloud at boosted speed',
}, () => edgeSweep({ ordinary: 0, boosted: 0 }));

test('a rider arriving airborne is launched, clears and delivers', () => {
  // Height above the road and climb rate, set 2 m before the lip: barely off, ramp height, high and falling.
  const arrivals: readonly [number, number][] = [[0.2, -3], [3, 8], [9, 0], [20, -12]];
  let routes = 0;
  for (const cell of sweepCells()) {
    const found = firstDrivable(cell, ({ seed, starts }) => (['early', 'late'] as const).flatMap(band =>
      SPEEDS.flatMap(speed => arrivals.map(([height, velocity]) => {
        const lifted = new WeakSet<Run>();
        let launches = 0, flying = false;
        const before = (run: Run) => {
          if (run.distance === 0) { launches = 0; flying = false; }
          if (run.cloudFlight && !flying) launches++;
          flying = !!run.cloudFlight;
          if (lifted.has(run) || run.distance < run.course.clouds!.ramp.lip - 2) return;
          lifted.add(run);
          Object.assign(run, { airHeight: height, airVelocity: velocity, peakHeight: height, countingJump: true });
        };
        const result = cloudRoute(seed, cell, starts[band], speed, { before });
        return { band, speed, height, launches, ...result };
      }))));
    for (const result of found.results) {
      const label = `${cell.district} ${cell.grade} ${cell.count} clouds, delivery ${cell.section + 1}, seed ${found.seed}, start `
        + `${found.starts[result.band]}, ${result.speed}, arriving ${result.height} m up: ${describe(result)}`;
      assert.equal(result.outcome, 'clear', label);
      assert.equal(result.hits.length, 0, label);
      assert.equal(result.phase, 'delivery', label);
      assert.equal(result.launches, 1, label);
      assert.equal(result.run.airHeight, 0, label);
      routes++;
    }
  }
  console.log(`${routes} airborne routes`);
});
