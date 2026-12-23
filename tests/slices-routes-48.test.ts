import test from 'node:test';
import assert from 'node:assert/strict';
import { seedsFrom, sweep } from './support/slice-routes.ts';

test('every trail is collected in full and delivered without a wipeout, arriving at 48 m/s from either half', () => {
  const { failures, routes } = sweep(seedsFrom(0, 10), 48);
  assert.equal(routes, 80);
  assert.equal(failures.length, 0, `${failures.length} of ${routes} routes failed:\n${failures.join('\n')}`);
});
