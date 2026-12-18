import assert from 'node:assert/strict';
import test from 'node:test';
import { customerApproach, customerDistance, customerFollow, customerOffset, customerPlacement, customerPose, CUSTOMER_BODY, CUSTOMER_FAR, CUSTOMER_JOG_SPEED, CUSTOMER_KERB, CUSTOMER_LEAD, riderStopDistance } from '../src/customer.ts';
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
// start), is given the delivery and brakes to a stop. The customer walks the sidewalk meanwhile as world.ts does (60 Hz
// follow towards the approach target from home). Null when the rider never delivers.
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
  let customer = place.distance;
  const silence = () => {};
  for (let i = 0; i < 1200 && run.phase !== 'delivery'; i++) {
    // The rider holds speed (up to the lip for a bay jump), then lines up with the bay.
    if (!jump || run.distance < jump.lip) run.speed = speed;
    if (jump && run.distance >= jump.landing && run.airHeight === 0) run.offset = course.deliveryOffset;
    if (!jump && run.distance >= (entry ?? BAY_SCORE_START)) run.offset = course.deliveryOffset;
    step(run, { steer: 0 }, silence);
    customer = customerFollow(customer, customerApproach(place.distance, run.distance, run.speed), 1 / 60);
  }
  if (run.phase !== 'delivery') return null;
  const trigger = run.distance;
  return { place, course, trigger, speed: run.speed, customer, stop: riderStopDistance(trigger, run.speed) };
}

test('the jog keeps the customer within the pad and never changes the lateral offset', () => {
  const home = customerPlacement(makeCourse(0, 3)).distance;
  for (let stop = BAY_SCORE_START; stop <= BAY_SCORE_END + 3; stop += 2) {
    let last = customerDistance(home, stop, 0);
    assert.equal(last, home);
    assert.ok(CUSTOMER_FAR < DELIVERY_STOP_LIMIT + 6);
    for (let t = 0.05; t <= 3; t += 0.05) {
      const d = customerDistance(home, stop, t);
      assert.ok(d >= BAY_SCORE_START && d <= CUSTOMER_FAR);
      assert.ok(Math.abs(d - last) <= 9 * 0.05 * 1.6 + 1e-6, 'smooth, bounded speed');
      last = d;
    }
  }
  assert.ok(riderStopDistance(BAY_SCORE_START, 44) > BAY_SCORE_START);
  assert.ok(riderStopDistance(BAY_SCORE_END, 44) <= DELIVERY_STOP_LIMIT);
  assert.equal(riderStopDistance(BAY_SCORE_END, 80), DELIVERY_STOP_LIMIT, 'matches the brake clamp in game.ts');
});

test('the customer meets the rider for street entries across the whole pad (928 to 974 m at 30 to 52 m/s) and bay jumps, seeds 0 to 100', () => {
  const kinds = { street: 0, jump: 0 };
  let worst = 0, late = 0;
  for (let seed = 0; seed <= 100; seed++) {
    for (const section of [0, 1]) {
      const jumpCourse = Boolean(makeCourse(section, seed).jumps.delivery);
      const entries = jumpCourse ? [undefined] : [928, 940, 952, 960, 968, 973];
      for (const entry of entries) {
        for (const speed of [30, 38, 44, 48, 52]) {
          const rider = ride(section, seed, speed, entry);
          if (!rider) continue;
          kinds[jumpCourse ? 'jump' : 'street']++;
          const end = customerDistance(rider.customer, rider.stop, BEAT_CATCH);
          const label = `${seed}/${section} ${jumpCourse ? 'jump' : 'street'} entry ${entry} v${speed}: customer ${end.toFixed(1)} rider ${rider.stop.toFixed(1)}`;
          // The customer finishes CUSTOMER_LEAD ahead of the rider's stop: never behind, never far ahead.
          assert.ok(Math.abs(end - rider.stop - CUSTOMER_LEAD) <= 1, label);
          assert.ok(Math.abs(customerOffset(rider.course, rider.place.side, end)) > rider.course.roadWidth(end) - 0.55 + CUSTOMER_BODY);
          worst = Math.max(worst, Math.abs(end - rider.stop - CUSTOMER_LEAD));
          if (!jumpCourse && rider.trigger >= 960) late++;
        }
      }
    }
  }
  assert.ok(kinds.street > 100 && kinds.jump > 20, `both bay kinds exercised ${JSON.stringify(kinds)}`);
  assert.ok(late > 20, `late entries exercised (${late})`);
  assert.ok(worst <= 1);
});

test('the late street case from the review (seed 3, entry 973 at 48 m/s) puts the customer at the rider, not 38 m behind', () => {
  const section = [0, 1].find((s) => !makeCourse(s, 3).jumps.delivery);
  assert.notEqual(section, undefined);
  const rider = ride(section!, 3, 48, 973)!;
  assert.ok(rider.stop > 990, `rider stops at ${rider.stop.toFixed(1)}`);
  const end = customerDistance(rider.customer, rider.stop, BEAT_CATCH);
  assert.ok(Math.abs(end - rider.stop) <= CUSTOMER_LEAD + 1, `customer ${end.toFixed(1)} rider ${rider.stop.toFixed(1)}`);
  assert.ok(end > rider.stop - 1, 'never behind the rider');
});

test('the walk keeps pace with a rider at 52 m/s and goes back without a jump after a miss', () => {
  const dt = 1 / 60;
  let c = 947;
  for (let i = 0; i < 60; i++) {
    const next = customerFollow(c, customerApproach(947, 928 + i * 52 * dt, 52), dt);
    assert.ok(Math.abs(next - c) <= 70 * dt + 1e-9);
    c = next;
  }
  assert.ok(c > 960);
  const back = customerFollow(c, customerApproach(947, 900, 7), dt);
  assert.ok(c - back <= 14 * dt + 1e-9);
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
