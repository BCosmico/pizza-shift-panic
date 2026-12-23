import assert from 'node:assert/strict';
import test from 'node:test';
import { casesFor, describe, label, route, startRun } from './support/placement-driver.ts';
import { MEGA_EVENTS } from '../src/stage.ts';

for (const event of MEGA_EVENTS) {
  test(`boosted approach to ${event} does not fall or skip a hazard at any legal start`, () => {
    const cases = casesFor(event);
    const failures: string[] = [];
    for (const c of cases) {
      const r = route(() => startRun(c.seed, c.district, c.event, c.start), 'boosted');
      if (r.phase !== 'delivery' || r.left <= 0 || r.hits.length > 0 || r.outcome !== 'clear') {
        failures.push(`${label(c)}: ${describe(r)}`);
      }
    }
    assert.equal(failures.length, 0, `${failures.length} of ${cases.length} boosted routes failed:\n${failures.join('\n')}`);
  });
}
