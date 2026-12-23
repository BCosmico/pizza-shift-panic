import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, retryRun, step, TOP_SPEED, WIPEOUT_PENALTY } from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import {
  BALL_BOUNCES, BALL_CONTACT_HEIGHT, BALL_CROSSING, BALL_LEAD, BALL_PUSH, BALL_RADIUS, BAY_SCORE_START, BUS_HALF_ACROSS,
  BUS_REACH, busContact, roadHeading, clamp, districtFor, FREIGHT_SETTLE, freightContact, freightPose, hazardOffset, beachBallHeight, makeCourse,
  PAD_HALF_LENGTH, SAND_SLOW, SAND_SPEED_SCALE, STEP, surfaceAt, setEventStart, TRACK_END,
  setSliceTrails,
} from '../src/stage.ts';
import type { Course, Hazard } from '../src/stage.ts';

// The Slice Trail only adds its own ramp, which differs with the road around it (tests/slices-additive.test.ts).
setSliceTrails('off');
import { drive } from './order-driver.ts';

// Hand-picked seeds assume the event sits in the opening; pin it there for this file.
setEventStart(0);

const SEEDS = Array.from({ length: 300 }, (_, seed) => seed);
// The freight side is the first draw of a seed-XOR stream, so neighbouring small seeds share it. Shift seeds are
// full 32-bit values: spread the bus tests the same way.
const WIDE = SEEDS.map(seed => Math.imul(seed + 1, 0x9e3779b1) >>> 0);
const BEACH = 'beach-boulevard';

/** First seed from `from` whose given delivery is a Beach Boulevard course. */
function beachSeed(section: number, from = 0) {
  for (let seed = from; ; seed++) if (districtFor(section, seed) === BEACH) return seed;
}

function place(course: Course, section: number, distance: number, offset = 0, speed = TOP_SPEED) {
  const run = createRun('run', course.seed);
  Object.assign(run, {
    section, deliveries: section, course, distance, offset, speed,
    hazardAges: course.hazards.map(() => -1), hazardGaps: course.hazards.map(() => Infinity),
    hazardSides: course.hazards.map(() => 0), truckOutcome: 'clear',
  });
  return run;
}

/** A beach course reduced to the given hazards, with no mega event or freight in the way. */
function ballRun(balls: Hazard[], distance: number, offset: number) {
  const base = makeCourse(2, beachSeed(2), BEACH);
  const course = { ...base, truck: undefined, collapse: undefined, flood: undefined, helicopter: undefined,
    freight: undefined, sand: [], hazards: balls, ramps: [], pads: [], rampForks: [] };
  const run = place(course, 2, distance, offset);
  run.charge = 0;
  return run;
}

function ball(distance: number, side: -1 | 1 = -1): Hazard {
  const reach = 9.5;
  return { kind: 'beachball', distance, offset: side * reach, crossing: -side * 2 * reach, crossingLead: BALL_LEAD,
    crossingDuration: BALL_CROSSING, width: BALL_RADIUS, length: BALL_RADIUS };
}

/** Start a ball `age` seconds into its crossing, one tick before the rider reaches it, with the rider on its path. */
function meet(run: Run, index: number, age: number, lateral = 0) {
  const hazard = run.course.hazards[index];
  run.hazardAges[index] = age - STEP;
  run.distance = hazard.distance - 1.1 - run.speed * STEP;
  run.offset = hazardOffset(hazard, age) + lateral;
}

function ride(run: Run, until: number, aim?: (run: Run) => number) {
  const cues: Cue[] = [];
  while (run.phase === 'run' && run.distance < until) {
    const steer = aim ? clamp((aim(run) - run.offset) * 2, -1, 1) : 0;
    step(run, { steer }, cue => cues.push(cue));
  }
  return cues;
}

test('the beach ball bounces three times, each lower, and rests on the ground', () => {
  assert.equal(beachBallHeight(-1), BALL_RADIUS);
  assert.equal(beachBallHeight(0), BALL_RADIUS);
  const peaks: number[] = [];
  let previous = beachBallHeight(0), rising = true, landings = 0;
  for (let age = STEP; age < BALL_CROSSING + 1; age += STEP / 4) {
    const height = beachBallHeight(age);
    if (rising && height < previous) peaks.push(previous);
    if (!rising && height > previous) landings++;
    rising = height >= previous;
    previous = height;
  }
  assert.equal(peaks.length, 3);
  assert.ok(Math.abs(peaks[0] - BALL_RADIUS - 2.2) < 0.01, String(peaks[0]));
  assert.ok(peaks[0] > peaks[1] && peaks[1] > peaks[2]);
  peaks.forEach((peak, i) => assert.ok(Math.abs(peak - BALL_RADIUS - BALL_BOUNCES[i]) < 0.01));
  assert.equal(landings, 2);
  assert.equal(beachBallHeight(BALL_CROSSING + 0.5), BALL_RADIUS);
  assert.ok(BALL_CROSSING > 3 && BALL_CROSSING < 3.4, String(BALL_CROSSING));
});

test('a low ball shoves the rider sideways and breaks the streak with no wipeout or time penalty', () => {
  // 1.25 s into the first arc the ball is dropping through 1 m.
  assert.ok(beachBallHeight(1.25) < BALL_CONTACT_HEIGHT);
  for (const lateral of [-0.3, 0.3]) {
    const run = ballRun([ball(500)], 0, 0);
    meet(run, 0, 1.25, lateral);
    Object.assign(run, { comboCount: 5, comboTicks: 100, score: 1000 });
    const before = { offset: run.offset, elapsed: run.elapsed, hits: run.hits, score: run.score };
    const cues: Cue[] = [];
    for (let i = 0; i < 30; i++) step(run, { steer: 0 }, cue => cues.push(cue));
    assert.deepEqual(cues, ['ballBoing']);
    assert.equal(run.hits, before.hits, 'not a wipeout');
    assert.equal(run.impact, 0);
    assert.equal(run.crash, undefined);
    assert.equal(run.comboCount, 0, 'streak broken');
    assert.equal(run.score, before.score, 'no deduction');
    assert.ok(Math.abs(run.elapsed - before.elapsed - 30 * STEP) < 1e-9, 'no time penalty');
    assert.equal(run.ballBumps, 1);
    assert.equal(run.ballBump?.side, Math.sign(lateral));
    assert.ok(Math.abs(run.offset - before.offset - Math.sign(lateral) * BALL_PUSH) < 1e-6, `pushed ${run.offset - before.offset}`);
    assert.equal(run.ballPush, 0);
    assert.equal(run.closeCalls, 0, 'a bump is not also a close call');
  }
});

test('the streak restarts on the next action after a ball bump', () => {
  const run = ballRun([ball(500), ball(560)], 0, 0);
  meet(run, 0, 1.25);
  run.comboCount = 3;
  run.comboTicks = 100;
  for (let i = 0; i < 20; i++) step(run, { steer: 0 }, () => {});
  assert.equal(run.comboCount, 0);
  // The second ball is high when the rider passes under it: a close call that starts a fresh streak.
  meet(run, 1, 0.67);
  run.hazardAges[0] = 10;
  const cues: Cue[] = [];
  for (let i = 0; i < 20; i++) step(run, { steer: 0 }, cue => cues.push(cue));
  assert.deepEqual(cues, ['near']);
  assert.equal(run.comboCount, 1);
  assert.equal(run.closeCalls, 1);
});

test('riding under a high ball is a close call, and a jump over a low ball is not a bump', () => {
  assert.ok(beachBallHeight(0.67) > BALL_CONTACT_HEIGHT + 1);
  const under = ballRun([ball(500)], 0, 0);
  meet(under, 0, 0.67);
  const cues: Cue[] = [];
  for (let i = 0; i < 20; i++) step(under, { steer: 0 }, cue => cues.push(cue));
  assert.deepEqual(cues, ['near']);
  assert.equal(under.ballBumps, 0);
  assert.ok(under.nearMiss);

  const air = ballRun([ball(500)], 0, 0);
  meet(air, 0, 1.25);
  Object.assign(air, { airHeight: 1.6, airVelocity: 3 });
  for (let i = 0; i < 20; i++) step(air, { steer: 0 }, () => {});
  assert.equal(air.ballBumps, 0);
});

test('a ball well to the side is neither a bump nor a close call', () => {
  const run = ballRun([ball(500)], 0, 0);
  meet(run, 0, 1.25, 3);
  const cues: Cue[] = [];
  for (let i = 0; i < 20; i++) step(run, { steer: 0 }, cue => cues.push(cue));
  assert.deepEqual(cues, []);
});

test('a ball resting on the pavement gives no close call to a rider hugging the curb', () => {
  const run = ballRun([ball(500)], 480, 0);
  const edge = run.course.roadWidth(500) - 0.6;
  // Crossed from the left pavement to the right one long ago.
  run.hazardAges[0] = 10;
  run.offset = edge;
  run.speed = 20;
  const cues: Cue[] = [];
  while (run.distance < 510) step(run, { steer: 1 }, cue => cues.push(cue));
  assert.equal(run.closeCalls, 0);
  assert.ok(!cues.includes('near'));
});

test('the ball shove never pushes the rider into the road edge', () => {
  const run = ballRun([ball(500, 1)], 0, 0);
  const edge = run.course.roadWidth(500) - 0.55;
  meet(run, 0, 1.25, 0.4);
  run.offset = clamp(run.offset, -edge + 0.3, edge - 0.3);
  run.hazardAges[0] = 1.25 - STEP;
  // Put the ball right beside a rider hugging the right curb.
  run.course.hazards[0] = { ...run.course.hazards[0] };
  for (let i = 0; i < 30; i++) step(run, { steer: 0 }, () => {});
  assert.equal(run.hits, 0);
});

test('beach courses keep the shared layout and add balls, sand and the bus only on the beach', () => {
  for (const seed of SEEDS.slice(0, 100)) {
    for (const section of [1, 4]) {
      const town = makeCourse(section, seed, 'downtown');
      const beach = makeCourse(section, seed, BEACH);
      assert.deepEqual(beach.sections, town.sections);
      assert.deepEqual(beach.ramps, town.ramps);
      assert.deepEqual(beach.pads, town.pads);
      assert.equal(beach.event, town.event);
      for (let d = 0; d <= TRACK_END; d += 9) {
        assert.equal(beach.roadWidth(d), town.roadWidth(d));
        assert.equal(beach.center(d), town.center(d));
      }
      // The pull-out sits in the shared 420 m freight window, so the same traffic stays.
      assert.deepEqual(beach.hazards.filter(h => h.kind !== 'beachball'), town.hazards);
      assert.equal(beach.freight!.kind, 'pullout');
      for (const other of ['downtown', 'port-electric', 'night-market'] as const) {
        const course = makeCourse(section, seed, other);
        assert.equal(course.sand.length, 0);
        assert.ok(course.hazards.every(h => h.kind !== 'beachball'));
      }
    }
  }
});

test('balls and sand keep clear of ramps, landings, pads, the bay, crossings, the freight window and the mega event', () => {
  let balls = 0, drifts = 0, courses = 0, enough = 0;
  for (const seed of SEEDS) {
    for (const section of [0, 1, 3, 6]) {
      const course = makeCourse(section, seed, BEACH);
      courses++;
      const trace = `seed ${seed}, delivery ${section + 1}`;
      const ballList = course.hazards.filter(h => h.kind === 'beachball');
      balls += ballList.length;
      drifts += course.sand.length;
      if (ballList.length >= 2) enough++;
      const freight = course.freight;
      const spans = [
        ...course.ramps.map(r => [r.lip - r.length - 10, (r.landing ?? r.lip) + 6]),
        ...course.pads.map(p => [p.distance - PAD_HALF_LENGTH - 4, p.distance + PAD_HALF_LENGTH + 4]),
        ...course.features.map(f => [f.start - 10, f.end + 8]),
        ...(freight ? [[freight.warning - 8, freight.distance + 32]] : []),
        [BAY_SCORE_START - 68, TRACK_END], [0, 230],
      ];
      const truck = course.truck?.ramp;
      if (truck) spans.push([truck.lip - 75, truck.lip + 60]);
      if (course.flood) spans.push([36, course.flood.scaffold.end + 8]);
      if (course.collapse) spans.push([40, course.collapse.ramp.lip + 36]);
      if (course.helicopter) spans.push([50, course.helicopter.crash.distance + 12]);
      const crossings = course.hazards.filter(h => h.crossing && h.kind !== 'beachball');
      for (const b of ballList) {
        assert.ok(spans.every(([a, z]) => b.distance < a || b.distance > z), trace + ' ball ' + b.distance);
        assert.ok(crossings.every(h => Math.abs(h.distance - b.distance) >= 30), trace + ' crossing near ball');
        assert.ok(ballList.every(o => o === b || Math.abs(o.distance - b.distance) >= 30), trace + ' balls apart');
        // Pavement to pavement: a ball at rest lies off the road on both sides.
        assert.ok(Math.abs(b.offset) > course.roadWidth(b.distance));
        assert.ok(Math.abs(b.offset + b.crossing!) > course.roadWidth(b.distance));
      }
      const landings = course.ramps.map(r => [r.lip - r.length - 10, (r.landing ?? r.lip) + 51]);
      for (const patch of course.sand) {
        assert.ok([...spans, ...landings].every(([a, z]) => patch.end < a || patch.start > z), trace + ' sand ' + JSON.stringify(patch));
        assert.ok(patch.end - patch.start >= 14 && patch.to > patch.from);
        // A clean line: at least 3.6 m of road clear beside the patch along its whole length.
        for (let d = patch.start; d <= patch.end; d++) {
          const edge = course.roadWidth(d) - 0.55;
          const clear = Math.max(patch.from + edge, edge - patch.to);
          assert.ok(clear >= 3.6 - 1e-6, trace + ` clear ${clear} at ${d}`);
          assert.ok(course.pads.every(p => Math.abs(p.distance - d) > PAD_HALF_LENGTH + 4));
        }
        assert.equal(surfaceAt(course, (patch.start + patch.end) / 2, (patch.from + patch.to) / 2), 'sand');
        assert.equal(surfaceAt(course, patch.start - 1, (patch.from + patch.to) / 2), 'road');
      }
    }
  }
  // Two or three wherever the gaps between crossings allow; about one course in ten has room for one.
  assert.ok(enough / courses > 0.85, `courses with two or three balls: ${enough}/${courses}`);
  assert.ok(balls / courses >= 2 && balls / courses <= 3, String(balls / courses));
  assert.ok(drifts / courses >= 1.5, String(drifts / courses));
});

test('the tour bus settles across its half before 405 m and reaches just past the centre', () => {
  const sides = new Set<number>();
  for (const seed of WIDE.slice(0, 80)) {
    const event = makeCourse(2, seed, BEACH).freight!;
    assert.equal(event.kind, 'pullout');
    const [panel] = event.panels;
    sides.add(panel.side!);
    assert.equal(Math.sign(event.target), -panel.side!);
    assert.deepEqual(freightPose(event, FREIGHT_SETTLE), freightPose(event, event.distance));
    assert.deepEqual(freightPose(event, FREIGHT_SETTLE), freightPose(event, event.distance + 30));
    const parked = freightPose(event, event.warning)[0];
    assert.equal(Math.abs(parked.yaw), 0);
    assert.ok(Math.abs(parked.offset) > 10, 'waits in the hotel bay off the road');
    const settled = freightPose(event, FREIGHT_SETTLE)[0];
    // The footprint spans from the centre line (plus the overlap) to the curb.
    assert.ok(Math.abs(Math.abs(settled.offset) - BUS_HALF_ACROSS + BUS_REACH) < 1e-9);
    assert.ok(Math.abs(settled.offset) + BUS_HALF_ACROSS > 7.1);
    // A rider holding any line from the centre to the curb on the bus side meets it; the open lane does not.
    const meets = (x: number) => Array.from({ length: 141 }, (_, i) => i / 10 - 7)
      .some(dz => freightContact(settled, x - settled.offset, dz));
    for (let x = 0; x <= 7; x += 0.25) assert.ok(meets(panel.side! * x), `line ${panel.side! * x}`);
    assert.ok(!meets(event.target));
    // 0.3 m past the centre plus the rider's reach, turned with the bus: an open lane over 6 m wide.
    assert.ok(!meets(-panel.side! * 1.2));
  }
  assert.deepEqual([...sides].sort(), [-1, 1]);
});

test('the bus pull-out clears once in the open lane and hits on the bus side, on both sides', () => {
  const seen = new Set<number>();
  for (const seed of WIDE) {
    const course = makeCourse(2, seed, BEACH);
    const event = course.freight!;
    const side = event.panels[0].side!;
    if (seen.has(side) || course.alley) continue;
    seen.add(side);
    for (const lane of ['open', 'centre', 'bus'] as const) {
      const offset = lane === 'open' ? event.target : lane === 'centre' ? 0 : side * 5;
      const run = place(course, 2, event.warning - 1, offset);
      run.hazardAges = run.hazardAges.map(() => 99);
      const cues = ride(run, event.distance + 12, () => offset);
      const freight = cues.filter(c => c.startsWith('freight') || c === 'busPullout');
      const trace = `seed ${seed}, side ${side}, ${lane}`;
      assert.deepEqual(freight, ['freightWarning', 'busPullout', lane === 'open' ? 'freightClear' : 'freightHit'], trace);
      assert.equal(run.hits, lane === 'open' ? 0 : 1, trace);
      if (lane !== 'open') {
        assert.equal(run.contact, 'pullout');
        assert.ok(Math.abs(run.elapsed - run.totalTime - WIPEOUT_PENALTY) < .001);
        assert.ok(Math.abs(run.crash!.distance - event.distance) < 7, trace + ' at ' + run.crash!.distance);
      } else {
        assert.equal(run.score, 300);
      }
      assert.equal(retryRun(run, course.seed, true).freightOutcome, undefined);
    }
    if (seen.size === 2) break;
  }
  assert.equal(seen.size, 2);
});

test('on a bend the bus is hit and cleared where it is drawn: turned by the road heading', () => {
  // Courses whose road is turned well away from straight at 420 m: the drawn bus is rigid, so a road-frame box
  // would be up to 2 m off at its corners.
  const bent = WIDE.map(seed => makeCourse(2, seed, BEACH)).filter(course => !course.alley
    && Math.abs(roadHeading(course.center, course.freight!.distance)) > 0.4).slice(0, 6);
  assert.ok(bent.length >= 4, String(bent.length));
  for (const course of bent) {
    const event = course.freight!;
    const side = event.panels[0].side!;
    for (const lane of ['open', 'centre', 'curb'] as const) {
      const offset = lane === 'open' ? event.target : lane === 'centre' ? 0 : side * 6.6;
      const run = place(course, 2, event.warning - 1, offset);
      run.hazardAges = run.hazardAges.map(() => 99);
      const cues = ride(run, event.distance + 12, () => offset);
      assert.ok(cues.includes(lane === 'open' ? 'freightClear' : 'freightHit'), `seed ${course.seed} ${lane}`);
    }
    // The contact test agrees with the drawn box: a world point inside the turned rectangle touches it.
    const panel = freightPose(event, FREIGHT_SETTLE)[0];
    const turn = roadHeading(course.center, panel.distance) + panel.yaw;
    const x0 = course.center(panel.distance) + panel.offset;
    for (const [u, w] of [[4.5, 0], [-4.5, 0], [0, 0.9], [5, -1]]) {
      const x = x0 + u * Math.sin(turn) + w * Math.cos(turn);
      const z = panel.distance + u * Math.cos(turn) - w * Math.sin(turn);
      assert.ok(busContact(course, panel, z, x - course.center(z)), `inside at ${u}, ${w}`);
    }
    const far = x0 + 3 * Math.cos(turn);
    assert.ok(!busContact(course, panel, panel.distance - 3 * Math.sin(turn), far - course.center(panel.distance - 3 * Math.sin(turn))));
  }
});

test('the bus clears at pad-boost speed in the open lane', () => {
  const course = makeCourse(3, beachSeed(3), BEACH);
  const event = course.freight!;
  const run = place(course, 3, event.warning - 1, event.target, 52);
  Object.assign(run, { boost: 5, boostSpeed: 52 });
  run.hazardAges = run.hazardAges.map(() => 99);
  const cues = ride(run, event.distance + 12, () => event.target);
  assert.ok(cues.includes('freightClear'));
  assert.equal(run.hits, 0);
});

test('a sand drift slows the scooter to about 80% over 0.4 s, cues once, and the scooter recovers', () => {
  const course = makeCourse(2, beachSeed(2), BEACH);
  const patch = { start: 500, end: 524, from: -2, to: 2 };
  const sandy = { ...course, sand: [patch], hazards: [], freight: undefined };
  const run = place(sandy, 2, 480, 0);
  const cues: Cue[] = [];
  let entry = 0, ticks = 0, at04 = 0, exitSpeed = 0;
  while (run.distance < 600) {
    const before = run.distance;
    const speed = run.speed;
    step(run, { steer: 0 }, cue => cues.push(cue));
    if (run.sand && !entry) entry = speed;
    if (run.sand && ++ticks === Math.round(SAND_SLOW / STEP)) at04 = run.speed;
    if (before < patch.end && run.distance >= patch.end) exitSpeed = run.speed;
    // The drift is read where the scooter starts each tick.
    if (before >= patch.start && before < patch.end) assert.ok(run.sand, 'in the drift');
  }
  assert.deepEqual(cues, ['sand']);
  assert.ok(Math.abs(at04 / entry - SAND_SPEED_SCALE) < 0.03, `${at04} of ${entry}`);
  assert.ok(Math.abs(exitSpeed - SAND_SPEED_SCALE * entry) < 0.2, `held at ${exitSpeed}`);
  assert.equal(run.sand, undefined);
  assert.ok(run.speed > TOP_SPEED - 0.01, 'recovers to top speed');
  assert.equal(run.hits, 0);

  // Beside the patch, or flying over it, the scooter keeps its speed.
  for (const setup of [{ offset: 4 }, { offset: 0, airHeight: 2, airVelocity: 6 }]) {
    const clear = place(sandy, 2, 495, setup.offset);
    Object.assign(clear, setup);
    const quiet: Cue[] = [];
    for (let i = 0; i < 20; i++) step(clear, { steer: 0 }, cue => quiet.push(cue));
    assert.ok(!quiet.includes('sand'));
    assert.ok(clear.speed >= TOP_SPEED - 0.01);
  }
});

test('a landing in sand reports a sand touchdown', () => {
  const course = makeCourse(2, beachSeed(2), BEACH);
  const sandy = { ...course, sand: [{ start: 500, end: 540, from: -3, to: 3 }], hazards: [], freight: undefined };
  const run = place(sandy, 2, 505, 0);
  Object.assign(run, { airHeight: 1, airVelocity: 0, peakHeight: 1 });
  for (let i = 0; i < 30 && !run.touchdown; i++) step(run, { steer: 0 }, () => {});
  assert.equal(run.touchdown?.surface, 'sand');
});

test('retry and the connector reset the shove and the sand state', () => {
  const run = ballRun([ball(500)], 0, 0);
  meet(run, 0, 1.25);
  step(run, { steer: 0 }, () => {});
  assert.notEqual(run.ballPush, 0);
  run.sand = { cap: 20, rate: 10, start: 500, limit: 25 };
  const fresh = retryRun(run, run.course.seed, true);
  assert.equal(fresh.ballPush, 0);
  assert.equal(fresh.sand, undefined);
  assert.equal(fresh.ballBumps, 0);
});

test('early and later beach deliveries are completed under two seeds and reset through the connector', () => {
  const plans = [[0, beachSeed(0)], [3, beachSeed(3, 40)]] as const;
  const seeds = new Set<number>();
  for (const [section, seed] of plans) {
    seeds.add(seed);
    const course = makeCourse(section, seed);
    assert.equal(course.districtId, BEACH);
    const run = place(course, section, 0);
    run.speed = 0;
    if (!section) run.truckOutcome = undefined;
    const { run: done } = drive(run, false);
    assert.equal(done.phase, 'delivery', `seed ${seed}, delivery ${section + 1}`);
    while (run.phase === 'delivery') step(run, { steer: 0 }, () => {});
    for (let frame = 0; frame < 600 && run.section === section; frame++) step(run, { steer: 0 }, () => {});
    assert.equal(run.section, section + 1);
    assert.notEqual(run.course.districtId, BEACH, 'never twice in a row');
    assert.equal(run.ballPush, 0);
    assert.equal(run.sand, undefined);
    assert.equal(run.freightOutcome, undefined);
    // A bump record from the last course would otherwise match a ball with the same index in a later one.
    assert.equal(run.ballBump, undefined);
  }
  assert.equal(seeds.size, 2);
});
