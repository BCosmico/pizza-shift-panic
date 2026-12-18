import assert from 'node:assert/strict';
import test from 'node:test';
import { customerDistance, customerPlacement, customerPose, CUSTOMER_JOG_SPEED, CUSTOMER_LEAD, CUSTOMER_MARGIN, riderStopDistance } from '../src/customer.ts';
import { BEAT_CATCH, BEAT_THROW, createRun, step } from '../src/game.ts';
import { CUSTOMERS, deliveryVariants, RIDER_POSES } from '../src/celebration.ts';
import { BAY_SCORE_END, BAY_SCORE_START, DELIVERY_HALF_WIDTH, DELIVERY_STOP_LIMIT, makeCourse, megaEvent, roadWidth } from '../src/stage.ts';

function check(section: number, seed: number) {
  const course = makeCourse(section, seed);
  const place = customerPlacement(course);
  const bayEdge = course.deliveryOffset + place.side * DELIVERY_HALF_WIDTH;
  // Outside the scoring width with margin, on the same side as the bay (the outer kerb side).
  assert.ok(Math.abs(place.offset - course.deliveryOffset) >= DELIVERY_HALF_WIDTH + 0.5, `${seed}/${section} margin`);
  assert.equal(Math.sign(place.offset), Math.sign(course.deliveryOffset));
  assert.equal(place.side, Math.sign(course.deliveryOffset));
  assert.ok((place.offset - bayEdge) * place.side >= CUSTOMER_MARGIN - 1e-9, `${seed}/${section} past the bay edge`);
  // Stays on the road side of the kerb.
  assert.ok(Math.abs(place.offset) < course.roadWidth(place.distance) - 0.3, `${seed}/${section} on the road`);
  assert.ok(place.distance >= BAY_SCORE_START && place.distance <= BAY_SCORE_END);
  return course;
}

test('the customer stands outside the scoring width on the outer kerb side, seeds 0 to 100', () => {
  const events = new Set<string>();
  const routes = { alley: false, rooftop: false, court: false };
  for (let seed = 0; seed <= 100; seed++) {
    for (const section of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      const course = check(section, seed);
      events.add(megaEvent(section, seed));
      routes.alley ||= Boolean(course.alley);
      routes.rooftop ||= Boolean(course.rooftop);
      routes.court ||= course.finish?.kind === 'court';
    }
  }
  // Section 0 and a later section, after each mega event kind, and an alley and a rooftop route.
  assert.deepEqual([...events].sort(), ['collapse', 'flood', 'helicopter', 'truck']);
  assert.ok(routes.alley && routes.rooftop && routes.court);
});

test('a delivery after each mega event kind keeps the customer on the road side', () => {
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

// Plays the real simulation to the delivery trigger and on to the rider's stop; null when the rider never delivers.
function riderStop(section: number, seed: number, speed: number) {
  const course = makeCourse(section, seed);
  const run = createRun('run', seed);
  Object.assign(run, { course, section, hazardAges: course.hazards.map(() => -1), hazardGaps: course.hazards.map(() => Infinity) });
  const jump = course.jumps.delivery;
  run.distance = jump ? jump.lip - 6 : BAY_SCORE_START - 2;
  run.offset = jump ? jump.offset : course.deliveryOffset;
  run.speed = speed;
  run.elapsed = 10;
  const silence = () => {};
  for (let i = 0; i < 600 && run.phase !== 'delivery'; i++) {
    // The rider holds speed up to the lip, then drifts across to the bay once down.
    if (jump && run.distance < jump.lip) run.speed = speed;
    if (jump && run.distance >= jump.landing && run.airHeight === 0) run.offset = course.deliveryOffset;
    step(run, { steer: 0 }, silence);
  }
  if (run.phase !== 'delivery') return null;
  const trigger = run.distance;
  return { trigger, speed: run.speed, stop: riderStopDistance(trigger, run.speed) };
}

test('the jog keeps the customer within the pad and never changes the lateral offset', () => {
  const home = customerPlacement(makeCourse(0, 3)).distance;
  for (let stop = BAY_SCORE_START; stop <= BAY_SCORE_END + 3; stop += 2) {
    let last = customerDistance(home, stop, 0);
    assert.equal(last, home);
    for (let t = 0.05; t <= 3; t += 0.05) {
      const d = customerDistance(home, stop, t);
      assert.ok(d >= BAY_SCORE_START && d <= BAY_SCORE_END + 3);
      assert.ok(Math.abs(d - last) <= 9 * 0.05 * 1.6 + 1e-6, 'smooth, bounded speed');
      last = d;
    }
  }
  assert.ok(riderStopDistance(BAY_SCORE_START, 44) > BAY_SCORE_START);
  assert.ok(riderStopDistance(BAY_SCORE_END, 44) <= DELIVERY_STOP_LIMIT);
  assert.equal(riderStopDistance(BAY_SCORE_END, 80), DELIVERY_STOP_LIMIT, 'matches the brake clamp in game.ts');
});

test('at the catch the customer is beside the rider for realistic stops, street bays and bay jumps, seeds 0 to 100', () => {
  const kinds = { street: 0, jump: 0 };
  let worst = 0, fastest = 0;
  for (let seed = 0; seed <= 100; seed++) {
    for (const section of [0, 1]) {
      const course = makeCourse(section, seed);
      const place = customerPlacement(course);
      const kind = course.jumps.delivery ? 'jump' : 'street';
      for (const speed of [30, 38, 46, 52]) {
        const rider = riderStop(section, seed, speed);
        if (!rider) continue;
        kinds[kind]++;
        const stop = rider.stop;
        const end = customerDistance(place.distance, stop, BEAT_CATCH);
        // The jog reach was not exhausted by clamping: the customer ends CUSTOMER_LEAD (3 m) ahead of the rider's stop.
        assert.ok(Math.abs(end - stop - CUSTOMER_LEAD) <= 1e-9, `${seed}/${section} ${kind} v${speed}: customer ${end.toFixed(1)} rider ${stop.toFixed(1)}`);
        assert.ok(Math.abs(end - place.distance) <= CUSTOMER_JOG_SPEED * BEAT_CATCH + 1e-9, 'within jog reach');
        // Still beside the bay on the outer kerb, outside the scoring width.
        assert.ok(Math.abs(place.offset - course.deliveryOffset) >= DELIVERY_HALF_WIDTH + 0.5);
        assert.equal(Math.sign(place.offset), Math.sign(course.deliveryOffset));
        worst = Math.max(worst, Math.abs(end - stop));
        fastest = Math.max(fastest, rider.trigger);
      }
    }
  }
  assert.ok(kinds.street > 20 && kinds.jump > 20, `both bay kinds exercised ${JSON.stringify(kinds)}`);
  assert.ok(worst > 0 && fastest > BAY_SCORE_START);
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
  assert.ok(customerPose(0, BEAT_CATCH + 0.3, true, 'arms-up', false).armL.spread > 2);
  assert.ok(customerPose(0, BEAT_CATCH + 0.6, true, 'box-flourish', false).spin > 0);
  assert.ok(CUSTOMERS.length === 3 && deliveryVariants(1, 1).customer);
});
