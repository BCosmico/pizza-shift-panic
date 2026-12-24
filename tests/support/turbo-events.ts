import assert from 'node:assert/strict';
import test from 'node:test';
import { truckClears } from '../../src/stage.ts';
import type { MegaEvent } from '../../src/stage.ts';
import { casesFor, SECTION, startRun } from './placement-driver.ts';
import { DISTRICT_POOL, freshRun, makeCourse, outcomeOf, report, seeds, sweep } from './turbo-drive.ts';
import type { Job } from './turbo-drive.ts';

/** Delivery 1 (right bay), 4 (left bay) and 5 (right bay, the 29 s clock). */
const SECTIONS = [0, 3, 4];
const goal = (run: Parameters<NonNullable<Job['goal']>>[0]) => outcomeOf(run) === 'clear';

/** Each event where the seed places it, as a shift would. */
export function seededTests(events: readonly MegaEvent[]) {
  for (const event of events) {
    test(`${event}, seeded place, turbo held all delivery`, () => {
      const jobs: Job[] = SECTIONS.flatMap(section => DISTRICT_POOL.flatMap(district => seeds(3, section * 10).map(seed => ({
        label: `${event} / ${district} / delivery ${section + 1} / seed ${seed} / seeded start`,
        make: () => freshRun(makeCourse(section, seed, district, event), section),
        goal,
      }))));
      const result = sweep(jobs);
      report(event, result);
      assert.equal(result.failed.length, 0, result.failed.join('\n'));
    });
  }
}

/** Each event at control 0 and the early, middle and late legal starts, on every opening grade. */
export function startTests(events: readonly MegaEvent[]) {
  for (const event of events) {
    test(`${event}, legal starts, turbo held all delivery`, () => {
      // Forcing a start skips the truck's clearance check, so unclearable forced truck starts are left out.
      const cases = casesFor(event).filter(c => {
        const truck = makeCourse(SECTION, c.seed, c.district, c.event, c.start).truck;
        return !truck || truckClears(truck.ramp, makeCourse(SECTION, c.seed, c.district, c.event, c.start).elevation);
      });
      const result = sweep(cases.map(c => ({
        label: `${event} / ${c.district} / delivery ${SECTION + 1} / seed ${c.seed} (${c.grade}) / start ${c.start} (${c.band})`,
        make: () => startRun(c.seed, c.district, c.event, c.start),
        goal,
      })));
      report(event, result);
      assert.equal(result.failed.length, 0, `${result.failed.length} of ${cases.length}:\n${result.failed.join('\n')}`);
    });
  }
}
