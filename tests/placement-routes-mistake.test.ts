import assert from 'node:assert/strict';
import test from 'node:test';
import { casesFor, describe, HIT_TOLERANCE, label, route, startRun } from './support/placement-driver.ts';
import { MEGA_EVENTS } from '../src/stage.ts';

for (const event of MEGA_EVENTS) {
  test(`a wrong lane on ${event} costs one wipeout and the rider recovers on road`, () => {
    const cases = casesFor(event);
    const failures: string[] = [];
    const reached: Record<string, [number, number]> = { control: [0, 0], early: [0, 0], middle: [0, 0], late: [0, 0] };
    for (const c of cases) {
      const r = route(() => startRun(c.seed, c.district, c.event, c.start), 'mistake');
      // Hits counted while the event is still under way: the wrong lane's own wipeout.
      const eventHits = r.hits.filter(h => h.distance <= r.eventEnd + HIT_TOLERANCE).length;
      const recovered = r.falling === undefined && r.distance > r.eventEnd;
      reached[c.band][1]++;
      if (r.phase === 'delivery' && r.left > 0) reached[c.band][0]++;
      if (eventHits !== 1 || !recovered) failures.push(`${label(c)}: ${describe(r)}, event hits ${eventHits}, recovered ${recovered}`);
    }
    // Recorded, not asserted: whether a late wrong lane can still reach the bay.
    console.log(`${event} wrong lane reaches the bay (reached/total): ${Object.entries(reached).map(([b, [ok, n]]) => `${b} ${ok}/${n}`).join(', ')}`);
    assert.equal(failures.length, 0, `${failures.length} of ${cases.length} wrong-lane routes failed:\n${failures.join('\n')}`);
  });
}
