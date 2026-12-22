import test from 'node:test';
import assert from 'node:assert/strict';
import { eventPayload, MEGA_EVENTS } from '../src/stage.ts';

// Every field below is a distance along the course, so it must move with `start`.
// Everything else (offsets, heights, lengths, sides) must not change.
const DISTANCE_FIELDS: Record<(typeof MEGA_EVENTS)[number], string[]> = {
  truck: ['ramp.lip', 'cars.*.distance'],
  collapse: ['ramp.lip', 'breaks.*.start', 'breaks.*.end'],
  flood: ['warning', 'surge', 'jets.*.distance', 'scaffold.start', 'scaffold.top', 'scaffold.descent',
    'scaffold.end', 'water.start', 'water.end', 'debris.*.distance'],
  helicopter: ['warning', 'swings.*.distance', 'wreck.*.distance', 'crash.distance'],
  bridge: ['warning', 'lift.start', 'lift.end', 'hinge', 'ramp.lip', 'ramp.landing', 'gap.start', 'gap.end',
    'gap.recover', 'landing', 'receivingDeck.start', 'receivingDeck.end', 'barrier.distance'],
  wreckingBall: ['warning', 'passes.*.distance', 'site.start', 'site.end', 'recover'],
};

function flatten(value: unknown, path: string[] = [], out = new Map<string, unknown>()) {
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) flatten(child, [...path, key], out);
  } else out.set(path.join('.'), value);
  return out;
}

for (const event of MEGA_EVENTS) {
  test(`${event}: every distance moves with start and nothing else does`, () => {
    for (let seed = 1; seed <= 50; seed++) {
      const base = flatten(eventPayload(event, seed % 3, seed));
      const moved = flatten(eventPayload(event, seed % 3, seed, 500));
      assert.equal(base.get('start'), 0);
      assert.equal(moved.get('start'), 500);
      assert.deepEqual([...moved.keys()], [...base.keys()]);
      for (const [path, value] of base) {
        if (path === 'start') continue;
        const shifts = DISTANCE_FIELDS[event].includes(path.replace(/\.\d+(?=\.|$)/g, '.*'));
        if (shifts) assert.ok(Math.abs((moved.get(path) as number) - (value as number) - 500) < 1e-9, path);
        else assert.equal(moved.get(path), value, path);
      }
    }
  });
}
