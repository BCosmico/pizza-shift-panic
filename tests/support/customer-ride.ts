import assert from 'node:assert/strict';
import test from 'node:test';
import { customerTime, customerApproach, customerFollow, customerGoal, customerOffset, customerPlacement, CUSTOMER_BODY, CUSTOMER_SPEED, CUSTOMER_FAR, riderStopDistance, THROW_MAX } from '../../src/customer.ts';
import { BEAT_CATCH, BEAT_THROW, createRun, step } from '../../src/game.ts';
import { BAY_SCORE_START, DELIVERY_STOP_LIMIT, makeCourse } from '../../src/stage.ts';

// Plays the real simulation: the rider cruises at `speed`, lines up with the bay at distance `entry` (never before the pad's
// start), is given the delivery and brakes to a stop. The customer moves as world.ts does: 60 Hz, towards the approach
// target, then towards the rider's stop for the 0.9 s to the catch. Null when the rider never delivers.
export function ride(section: number, seed: number, speed: number, entry?: number) {
  const course = makeCourse(section, seed);
  const place = customerPlacement(course);
  const run = createRun('run', seed);
  Object.assign(run, { course, section, hazardAges: course.hazards.map(() => -1), hazardGaps: course.hazards.map(() => Infinity) });
  const jump = course.jumps.delivery;
  run.distance = jump ? jump.lip - 6 : (entry ?? BAY_SCORE_START) - 60;
  run.offset = jump ? jump.offset : 0;
  run.speed = speed;
  run.elapsed = 10;
  const dt = 1 / 60;
  let customer = customerApproach(0, 0);
  let fastest = 0;
  const walk = (target: number) => {
    const next = customerFollow(customer, target, dt);
    fastest = Math.max(fastest, Math.abs(next - customer) / dt);
    customer = next;
  };
  const silence = () => {};
  for (let i = 0; i < 1200 && run.phase !== 'delivery'; i++) {
    if (!jump || run.distance < jump.lip) run.speed = speed;
    if (jump && run.distance >= jump.landing && run.airHeight === 0) run.offset = course.deliveryOffset;
    if (!jump && run.distance >= (entry ?? BAY_SCORE_START)) run.offset = course.deliveryOffset;
    step(run, { steer: 0 }, silence);
    walk(customerApproach(run.distance, run.speed));
  }
  if (run.phase !== 'delivery') return null;
  const trigger = run.distance;
  const stop = riderStopDistance(trigger, run.speed);
  // The beat: the rider brakes (58 m/s^2, as game.ts) while the customer runs for the rider's stop; the throw is measured
  // on the ground from the rider's rack to the customer's hands, from the throw to the catch.
  let rider = trigger, v = run.speed, throwMax = 0;
  const lateral = Math.abs(customerOffset(course, place.side, stop) - course.deliveryOffset);
  for (let t = 0; t < BEAT_CATCH - 1e-9; t += dt) {
    rider = Math.min(DELIVERY_STOP_LIMIT, rider + v * dt);
    v = Math.max(0, v - 58 * dt);
    const before = customerTime(run);
    step(run, { steer: 0 }, silence);
    assert.ok(Math.abs(customerTime(run) - before - dt) < 1e-9);
    walk(customerGoal(stop));
    if (t >= BEAT_THROW) throwMax = Math.max(throwMax, Math.hypot(customer - rider, lateral));
  }
  return { place, course, trigger, speed: run.speed, customer, stop, rider, throwMax, fastest };
}

// The entry sweep is the slowest test here, so it is split over four files that node runs in parallel.
export const CUSTOMER_SHARDS = 4;
const PER_KIND = 2;

/** Every course of seeds 0 to 100 would take a minute per file, so each district, bay side and bay kind contributes
 * only its first few. Sampled by what the course holds, so a layout change cannot thin out a kind. */
function sampleCourses() {
  const found = new Map<string, number>();
  const sample: { seed: number; section: number }[] = [];
  for (let seed = 0; seed <= 100; seed++) for (const section of [0, 1]) {
    const course = makeCourse(section, seed);
    const kind = `${course.districtId}/${Math.sign(course.deliveryOffset)}/${Boolean(course.jumps.delivery)}`;
    const count = found.get(kind) ?? 0;
    if (count < PER_KIND) sample.push({ seed, section });
    found.set(kind, count + 1);
  }
  return sample;
}

export function sweepEntries(shard: number) {
  test(`entries across the whole pad (928 to 973 m at 30 to 52 m/s), street and bay jump: speed, throw and catch stay within limits, sampled from seeds 0 to 100, part ${shard + 1} of ${CUSTOMER_SHARDS}`, () => {
    const kinds = { street: 0, jump: 0 };
    let fastest = 0, throwMax = 0, gap = 0, late = 0;
    for (const [index, { seed, section }] of sampleCourses().entries()) {
      if (index % CUSTOMER_SHARDS === shard) {
        const jumpCourse = Boolean(makeCourse(section, seed).jumps.delivery);
        const entries = jumpCourse ? [undefined] : [928, 934, 940, 946, 952, 958, 962, 966, 970, 973];
        for (const entry of entries) {
          for (const speed of [30, 34, 38, 44, 48, 52]) {
            const rider = ride(section, seed, speed, entry);
            if (!rider) continue;
            kinds[jumpCourse ? 'jump' : 'street']++;
            const label = `${seed}/${section} ${jumpCourse ? 'jump' : 'street'} entry ${entry} v${speed}`;
            assert.ok(rider.fastest <= CUSTOMER_SPEED + 1e-6, `${label}: customer ran ${rider.fastest.toFixed(1)} m/s`);
            assert.ok(rider.throwMax <= THROW_MAX, `${label}: throw ${rider.throwMax.toFixed(1)} m`);
            // The box lands in the customer's hands (world.ts flies it to customerHand), so the customer at the catch is where
            // it lands: they must end within throwing range of the rider's stop, never past the sidewalk's end.
            const end = rider.customer;
            assert.ok(Math.abs(end - rider.stop) <= THROW_MAX - 3 && end <= CUSTOMER_FAR, `${label}: customer ${end.toFixed(1)} rider ${rider.stop.toFixed(1)}`);
            assert.ok(Math.abs(customerOffset(rider.course, rider.place.side, end)) > rider.course.roadWidth(end) - 0.55 + CUSTOMER_BODY, 'sidewalk');
            fastest = Math.max(fastest, rider.fastest);
            throwMax = Math.max(throwMax, rider.throwMax);
            gap = Math.max(gap, Math.abs(end - rider.stop));
            if (!jumpCourse && rider.trigger >= 960) late++;
          }
        }
      }
    }
    console.log(`customer worst case, shard ${shard}: speed ${fastest.toFixed(2)} m/s, throw ${throwMax.toFixed(2)} m, gap to rider stop ${gap.toFixed(2)} m`);
    assert.ok(kinds.street > 25 && kinds.jump > 5, `both bay kinds exercised ${JSON.stringify(kinds)}`);
    assert.ok(late > 5, `late entries exercised (${late})`);
    assert.ok(fastest <= 11 + 1e-6 && throwMax <= 22 && gap <= 19.5, 'stated limits: 11 m/s, 22 m throw');
  });
}
