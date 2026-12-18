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

test('delivery one alone reaches every customer and pose over seeds 0 to 49, with no variant starved', () => {
  const customers = new Map<string, number>();
  const poses = new Map<string, number>();
  for (let seed = 0; seed < 50; seed++) {
    const v = deliveryVariants(seed, 1);
    customers.set(v.customer, (customers.get(v.customer) ?? 0) + 1);
    poses.set(v.riderPose, (poses.get(v.riderPose) ?? 0) + 1);
  }
  assert.deepEqual([...customers.keys()].sort(), [...CUSTOMERS].sort());
  assert.deepEqual([...poses.keys()].sort(), [...RIDER_POSES].sort());
  for (const count of [...customers.values(), ...poses.values()]) assert.ok(count >= 5, `a variant appeared only ${count} times in 50 seeds`);
});

test('the answer does not depend on call order, and out-of-range deliveries behave as delivery one', () => {
  for (let seed = 0; seed < 50; seed++) {
    const forward = [1, 2, 3, 4, 5, 6].map(d => deliveryVariants(seed, d));
    const backward = [6, 5, 4, 3, 2, 1].map(d => deliveryVariants(seed, d)).reverse();
    assert.deepEqual(backward, forward);
    assert.deepEqual(deliveryVariants(seed, 0), forward[0]);
    assert.deepEqual(deliveryVariants(seed, -3), forward[0]);
  }
});

test('different shift seeds deal different sequences', () => {
  const sequence = (seed: number) => [1, 2, 3, 4, 5, 6].map(d => deliveryVariants(seed, d).customer).join();
  assert.ok(new Set(Array.from({ length: 50 }, (_, seed) => sequence(seed))).size > 10);
});
