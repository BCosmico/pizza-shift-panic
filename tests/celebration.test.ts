import assert from 'node:assert/strict';
import test from 'node:test';
import { CUSTOMERS, deliveryVariants, RIDER_POSES } from '../src/celebration.ts';

test('delivery variants are deterministic', () => {
  for (let seed = 0; seed < 50; seed++) {
    for (let d = 1; d <= 12; d++) assert.deepEqual(deliveryVariants(seed, d), deliveryVariants(seed, d));
  }
});

test('the customer never repeats on consecutive deliveries', () => {
  for (let seed = 0; seed < 50; seed++) {
    for (let d = 2; d <= 30; d++) assert.notEqual(deliveryVariants(seed, d).customer, deliveryVariants(seed, d - 1).customer);
  }
});

test('every customer and pose is reachable over seeds 0 to 49', () => {
  const customers = new Set<string>();
  const poses = new Set<string>();
  for (let seed = 0; seed < 50; seed++) {
    for (let d = 1; d <= 3; d++) {
      const v = deliveryVariants(seed, d);
      customers.add(v.customer);
      poses.add(v.riderPose);
    }
  }
  assert.deepEqual([...customers].sort(), [...CUSTOMERS].sort());
  assert.deepEqual([...poses].sort(), [...RIDER_POSES].sort());
});
