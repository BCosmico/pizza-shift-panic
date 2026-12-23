import assert from 'node:assert/strict';
import test from 'node:test';
import { casesFor, describe, label, route, SECTION, startRun } from './support/placement-driver.ts';
import { deliveryLimit } from '../src/game.ts';
import { DISTRICT_POOL, makeCourse, MEGA_EVENTS, OPENING_GRADES } from '../src/stage.ts';

test('the shortest clock applies: delivery 4 runs on the 29 s floor', () => {
  assert.equal(deliveryLimit(SECTION), 29);
});

test('the sweep covers every event, district, opening grade and start band with grade-matched seeds', () => {
  const all = MEGA_EVENTS.flatMap(casesFor);
  assert.deepEqual([...new Set(all.map(c => c.event))].sort(), [...MEGA_EVENTS].sort());
  assert.deepEqual([...new Set(all.map(c => c.district))].sort(), [...DISTRICT_POOL].sort());
  assert.deepEqual([...new Set(all.map(c => c.grade))].sort(), [...OPENING_GRADES].sort());
  for (const band of ['control', 'early', 'middle', 'late']) assert.ok(all.some(c => c.band === band), band);
  for (const c of all) assert.equal(makeCourse(SECTION, c.seed).openingGrade, c.grade, label(c));
  console.log(`placement sweep: ${all.length} routes per mode`);
});

for (const event of MEGA_EVENTS) {
  test(`steering-only rider clears ${event} at every legal start and reaches the bay with time left`, () => {
    const cases = casesFor(event);
    const failures: string[] = [];
    for (const c of cases) {
      const r = route(() => startRun(c.seed, c.district, c.event, c.start), 'guided');
      if (r.phase !== 'delivery' || r.left <= 0 || r.hits.length > 0 || r.outcome !== 'clear') {
        failures.push(`${label(c)}: ${describe(r)}`);
      }
    }
    assert.equal(failures.length, 0, `${failures.length} of ${cases.length} routes failed:\n${failures.join('\n')}`);
  });
}
