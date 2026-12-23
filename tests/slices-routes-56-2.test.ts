import test from 'node:test';
import assert from 'node:assert/strict';
import { seedsFrom, sweep } from './support/slice-routes.ts';

test('every trail is collected in full and delivered without a wipeout, arriving at 56 m/s from either half (2 of 2)', () => {
  const { failures, routes } = sweep(seedsFrom(3, 7), 56);
  assert.ok(routes > 20, String(routes));
  assert.equal(failures.length, 0, `${failures.length} of ${routes} routes failed:\n${failures.join('\n')}`);
});
