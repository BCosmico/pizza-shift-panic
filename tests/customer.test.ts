import assert from 'node:assert/strict';
import test from 'node:test';
import { customerTime, customerApproach, customerFollow, customerGoal, customerOffset, customerPlacement, customerPose, CUSTOMER_BODY, CUSTOMER_FAR, CUSTOMER_KERB, CUSTOMER_SPEED, riderStopDistance, THROW_MAX } from '../src/customer.ts';
import { BEAT_CATCH, BEAT_THROW, createRun, step } from '../src/game.ts';
import { CUSTOMERS, deliveryVariants, RIDER_POSES } from '../src/celebration.ts';
import { BAY_SCORE_END, BAY_SCORE_START, DELIVERY_STOP_LIMIT, makeCourse, megaEvent, roadWidth } from '../src/stage.ts';

function check(section: number, seed: number) {
  const course = makeCourse(section, seed);
  const place = customerPlacement(course);
  assert.equal(place.side, Math.sign(course.deliveryOffset), 'outer kerb side: the bay side');
  assert.equal(Math.sign(place.offset), Math.sign(course.deliveryOffset));
  assert.ok(place.distance >= BAY_SCORE_START && place.distance <= BAY_SCORE_END);
  // Everywhere the customer can stand (the pad and the jog beyond it), they are on the sidewalk beyond the kerb: further out than
  // the scooter can ever steer (game.ts clamps the rider to roadWidth - 0.55) plus the body, and inside the 3 m sidewalk strip.
  for (let d = BAY_SCORE_START; d <= CUSTOMER_FAR; d += 1) {
    const offset = customerOffset(course, place.side, d);
    const width = course.roadWidth(d);
    assert.ok(Math.abs(offset) > width - 0.55 + CUSTOMER_BODY + 1, `${seed}/${section} d=${d}: customer ${offset.toFixed(2)} vs reach ${(width - 0.55).toFixed(2)}`);
    assert.ok(Math.abs(offset) > width + 0.2 + CUSTOMER_BODY && Math.abs(offset) < width + 3.2 - CUSTOMER_BODY, 'inside the sidewalk strip');
    assert.equal(Math.sign(offset), place.side);
  }
  assert.equal(CUSTOMER_KERB, 1.7);
  return course;
}

test('the customer stands on the sidewalk beyond the kerb, out of the scooter reach, on the bay side, seeds 0 to 100', () => {
  const events = new Set<string>();
  const routes = { alley: false, rooftop: false, court: false };
  const kinds = { street: false, jump: false };
  for (let seed = 0; seed <= 100; seed++) {
    for (const section of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      const course = check(section, seed);
      events.add(megaEvent(section, seed));
      kinds[course.jumps.delivery ? 'jump' : 'street'] = true;
      routes.alley ||= Boolean(course.alley);
      routes.rooftop ||= Boolean(course.rooftop);
      routes.court ||= course.finish?.kind === 'court';
    }
  }
  // Section 0 and a later section, after each mega event kind, and an alley and a rooftop route.
  assert.deepEqual([...events].sort(), ['collapse', 'flood', 'helicopter', 'truck']);
  assert.ok(routes.alley && routes.rooftop && routes.court);
  assert.ok(kinds.street && kinds.jump, 'both bay kinds');
});

test('a delivery after each mega event kind keeps the customer on the sidewalk', () => {
  for (const kind of ['truck', 'collapse', 'flood', 'helicopter']) {
    let found = 0;
    for (let seed = 0; seed <= 100 && found < 3; seed++) {
      for (let section = 1; section < 8 && found < 3; section++) {
        if (megaEvent(section - 1, seed) !== kind) continue;
        found++;
        const course = check(section, seed);
        assert.ok(course.deliveryOffset !== 0);
      }
    }
    assert.ok(found > 0, kind);
  }
});

test('the customer alternates with the bay: section 0 and a later section', () => {
  const a = customerPlacement(makeCourse(0, 7));
  const b = customerPlacement(makeCourse(1, 7));
  assert.equal(a.side, -b.side);
  assert.equal(roadWidth(a.distance) > 0, true);
});

// Plays the real simulation: the rider cruises at `speed`, lines up with the bay at distance `entry` (never before the pad's
// start), is given the delivery and brakes to a stop. The customer moves as world.ts does: 60 Hz, towards the approach
// target, then towards the rider's stop for the 0.9 s to the catch. Null when the rider never delivers.
function ride(section: number, seed: number, speed: number, entry?: number) {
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

test('the customer moves at a believable sprint at most, on the approach and in the beat', () => {
  assert.ok(CUSTOMER_SPEED >= 10 && CUSTOMER_SPEED <= 12);
  let c = 947;
  for (let i = 0; i < 600; i++) {
    const next = customerFollow(c, i < 300 ? 1000 : 900, 1 / 60);
    assert.ok(Math.abs(next - c) <= CUSTOMER_SPEED / 60 + 1e-9);
    c = next;
  }
  assert.ok(riderStopDistance(BAY_SCORE_START, 44) > BAY_SCORE_START);
  assert.ok(riderStopDistance(BAY_SCORE_END, 44) <= DELIVERY_STOP_LIMIT);
  assert.equal(riderStopDistance(BAY_SCORE_END, 80), DELIVERY_STOP_LIMIT, 'matches the brake clamp in game.ts');
  // The approach target stays on the pad's run-out, never behind the pad and never past the sidewalk.
  for (let d = 800; d <= 1000; d += 5) for (const v of [0, 30, 52]) {
    const target = customerApproach(d, v);
    assert.ok(target >= BAY_SCORE_START && target <= CUSTOMER_FAR);
  }
});

test('entries across the whole pad (928 to 973 m at 30 to 52 m/s), street and bay jump: speed, throw and catch stay within limits, seeds 0 to 100', () => {
  const kinds = { street: 0, jump: 0 };
  let fastest = 0, throwMax = 0, gap = 0, late = 0;
  for (let seed = 0; seed <= 100; seed++) {
    for (const section of [0, 1]) {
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
  console.log(`customer worst case: speed ${fastest.toFixed(2)} m/s, throw ${throwMax.toFixed(2)} m, gap to rider stop ${gap.toFixed(2)} m`);
  assert.ok(kinds.street > 100 && kinds.jump > 20, `both bay kinds exercised ${JSON.stringify(kinds)}`);
  assert.ok(late > 20, `late entries exercised (${late})`);
  assert.ok(fastest <= 11 + 1e-6 && throwMax <= 22 && gap <= 19.5, 'stated limits: 11 m/s, 22 m throw');
});

test('the late street case from the review (seed 3, entry 973 at 48 m/s) leaves a throwable gap, not 38 m', () => {
  const section = [0, 1].find((s) => !makeCourse(s, 3).jumps.delivery);
  assert.notEqual(section, undefined);
  const rider = ride(section!, 3, 48, 973)!;
  assert.ok(rider.stop > 990, `rider stops at ${rider.stop.toFixed(1)}`);
  assert.ok(rider.throwMax <= THROW_MAX, `throw ${rider.throwMax.toFixed(1)}`);
});

test('the customer only reacts once delivered, catches at the catch beat and matches the rider pose', () => {
  for (const pose of RIDER_POSES) {
    const miss = customerPose(1, 2, false, pose, false);
    assert.equal(miss.holding, false);
    assert.equal(miss.attention, 0);
    assert.equal(customerPose(1, BEAT_CATCH - 0.01, true, pose, false).holding, false);
    assert.equal(customerPose(1, BEAT_CATCH + 0.01, true, pose, false).holding, true);
    const react = customerPose(1, BEAT_CATCH + 0.5, true, pose, false);
    assert.ok(react.armL.raise > 0.3 || react.armR.raise > 0.3 || react.armL.spread > 1);
    const reduced = customerPose(1, 0, true, pose, true);
    assert.equal(reduced.holding, true, 'reduced motion: box already in hands');
    assert.equal(reduced.hop, 0);
    assert.ok(BEAT_THROW < BEAT_CATCH);
  }
  // Pose-specific reactions.
  const cheer = customerPose(0, BEAT_CATCH + 0.3, true, 'arms-up', false);
  assert.ok(cheer.armL.raise > 2.4 && cheer.box.y > 0.5, 'arms-up lifts the box overhead in the hands');
  assert.equal(customerPose(0, BEAT_CATCH + 0.3, true, 'fist-pump', false).box.y, 0);
  assert.ok(customerPose(0, BEAT_CATCH + 0.6, true, 'box-flourish', false).spin > 0);
  assert.ok(CUSTOMERS.length === 3 && deliveryVariants(1, 1).customer);
});

test('reduced motion shows static customer poses: no idle sway, a settled final pose', () => {
  for (const pose of RIDER_POSES) {
    const a = customerPose(0.3, 0, false, pose, true);
    const b = customerPose(7.9, 0, false, pose, true);
    assert.deepEqual(a, b, 'idle does not sway');
    assert.deepEqual(customerPose(0.3, 0, true, pose, true), customerPose(9, 2.5, true, pose, true), 'delivered pose is static');
  }
  assert.notDeepEqual(customerPose(0.3, 0, false, 'fist-pump', false), customerPose(7.9, 0, false, 'fist-pump', false), 'idle sways at normal motion');
});
