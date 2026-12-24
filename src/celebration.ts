// Delivery numbering: delivery one is the first course, so delivery = run.section + 1 (a caller derives it from a Run that way).
export type CustomerId = 'commuter' | 'market-shopper' | 'record-shop-regular';
export type RiderPose = 'fist-pump' | 'arms-up' | 'box-flourish';

export const CUSTOMERS: readonly CustomerId[] = ['commuter', 'market-shopper', 'record-shop-regular'];
export const RIDER_POSES: readonly RiderPose[] = ['fist-pump', 'arms-up', 'box-flourish'];

export function hash(seed: number, salt: number) {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(salt | 0, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Pure and deterministic. The customer always differs from the one for delivery - 1 of the same seed. */
export function deliveryVariants(seed: number, delivery: number): { customer: CustomerId; riderPose: RiderPose } {
  const n = Math.max(1, Math.floor(delivery));
  let customer = hash(seed, 0) % CUSTOMERS.length;
  for (let d = 2; d <= n; d++) customer = (customer + 1 + (hash(seed, d) % (CUSTOMERS.length - 1))) % CUSTOMERS.length;
  return { customer: CUSTOMERS[customer], riderPose: RIDER_POSES[hash(seed, 1000 + n) % RIDER_POSES.length] };
}
