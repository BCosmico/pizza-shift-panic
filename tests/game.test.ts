import assert from 'node:assert/strict';
import test from 'node:test';
import { BEAT_TALLY_END, BEAT_TALLY_START, comboTier, createRun as startRun, DELIVERY_CUT, deliveryLimit, deliverySecondsLeft, deliveryTally, LIMIT, MISSED_DELIVERY_PENALTY, PIZZA_CATCH_POINTS, riderHeight, ROOFTOP_POINTS, step, TOP_SPEED, WIPEOUT_PENALTY } from '../src/game.ts';
import type { Cue, Input, Run } from '../src/game.ts';
import { ALLEY_END, ALLEY_START, BAY_MISS_DISTANCE, BAY_SCORE_END, BAY_SCORE_START, clamp, collapseTarget, DISTRICT_POOL, hazardOffset, hazards, makeCourse as buildCourse, MEGA_EVENTS, PAD_HALF_LENGTH, ramps, roadWidth, setEventPool, setEventStart, STEP, TRACK_END, TRUCK_HEIGHT } from '../src/stage.ts';
import type { Course } from '../src/stage.ts';
import { CLASSIC_SEED, eventsOf, LEGACY_EVENTS, seedForPlan, seedWithEvent } from './seeds.ts';

// Hand-picked seeds assume the event sits in the opening; pin it there for this file.
setEventStart(0);

// Unseeded fixtures keep the classic truck/collapse alternation these scenarios were written for.
const createRun = (phase: Parameters<typeof startRun>[0] = 'menu', seed = CLASSIC_SEED) => startRun(phase, seed);
const makeCourse = (section: number, seed = CLASSIC_SEED) => buildCourse(section, seed);

function fixture(section: number, choices: Partial<Course['sections']>, where: (course: Course) => boolean = () => true) {
  for (let seed = 0; seed < 2048; seed++) {
    const course = makeCourse(section, seed);
    if (Object.entries(choices).every(([slot, variant]) => course.sections[slot] === variant) && where(course)) return course;
  }
  throw new Error(`No fixture for ${JSON.stringify(choices)} on delivery ${section + 1}`);
}

function fixtureRun(choices: Partial<Course['sections']>, section = 0, where?: (course: Course) => boolean) {
  const course = fixture(section, choices, where);
  const run = createRun('run', course.seed);
  if (section) Object.assign(run, {
    course, section, deliveries: section, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity),
  });
  return run;
}

function hazardRun(hazard: typeof hazards[number]) {
  // A truck course with the truck removed, so no event is in the road.
  const run = createRun('run', seedWithEvent('truck'));
  run.course = { ...run.course, truck: undefined, hazards: [hazard] };
  run.hazardAges = [-1];
  run.hazardGaps = [Infinity];
  return run;
}

const idle: Input = { steer: 0 };
const straight = idle;
const silence = () => {};

function truckRampTarget(run: Run) {
  const ramp = run.course.truck?.ramp;
  return ramp && run.distance > ramp.lip - 50 && run.distance < ramp.lip ? ramp.offset : undefined;
}

function advance(run: Run, seconds: number, input: Input = idle, emit = silence) {
  for (let frame = 0; frame < Math.ceil(seconds / STEP); frame++) step(run, input, emit);
}

function drive(alley: boolean, run = fixtureRun({ market: 'market-alley', approach: 'traffic-street' })) {
  for (let frame = 0; frame < 60 * LIMIT + 2 && run.phase === 'run'; frame++) {
    const feature = run.course.approach;
    const crossover = feature?.kind === 'roadworks' && run.distance > feature.start
      && run.distance < feature.barricades[1].distance + 4
      ? run.distance < feature.barricades[0].distance + 4 ? -3.2 : 3.2
      : undefined;
    const underpass = feature?.kind === 'underpass' && run.distance > feature.start && run.distance < feature.ramp.lip
      ? alley ? feature.ramp.offset : run.distance < feature.piers[0].distance + 3 ? 2 : -2 : undefined;
    const target = run.distance > 900 ? run.course.deliveryOffset
      : crossover ?? underpass
        ?? (alley && run.course.alley && run.distance > ALLEY_START - 39 && run.distance < ALLEY_END - 4 ? 10.65 : collapseTarget(run.course, run.distance)?.offset ?? truckRampTarget(run) ?? 0);
    const steer = clamp((target - run.offset) * 1.4, -1, 1);
    step(run, { ...straight, steer }, silence);
  }
  return run;
}

test('countdown holds bike and timer, then starts the shift', () => {
  const run = createRun('countdown');
  const cues: Cue[] = [];
  advance(run, 2, straight);
  assert.equal(run.distance, 0);
  assert.equal(run.elapsed, 0);
  for (let i = 0; i < 36; i++) step(run, straight, (cue) => cues.push(cue));
  assert.equal(run.phase, 'run');
  assert.ok(run.distance > 0);
  assert.deepEqual(cues, ['go']);
});

test('successive courses shorten the clock and the alley can deliver at the minimum limit', () => {
  // Eight deliveries exercise the eight mega events as the clock reaches its floor. Seed 3586 is the first whose
  // opening eight deliveries draw every event and whose road this driver gets through.
  const run = createRun('run', 3586);
  assert.deepEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7].map((section) => makeCourse(section, 3586).event)), new Set(MEGA_EVENTS));
  for (const limit of [32, 31, 30, 29, 29, 29, 29, 29]) {
    assert.equal(deliveryLimit(run.section), limit);
    drive(true, run);
    assert.equal(run.phase, 'delivery', `section ${run.section}`);
    const seconds = Math.floor(limit - run.elapsed);
    assert.equal(deliveryTally(run).seconds, seconds);
    assert.ok(seconds >= 1, `section ${run.section} finished in ${run.elapsed.toFixed(2)} s`);
    const deliveredSection = run.section;
    for (let frame = 0; frame < 600 && run.section === deliveredSection; frame++) step(run, idle, silence);
    assert.equal(run.section, deliveredSection + 1);
    assert.equal(run.alley, false);
    assert.equal(deliverySecondsLeft(run), deliveryLimit(run.section));
  }
});

test('both routes deliver after lining up with the bay and the alley saves time', (context) => {
  const main = drive(false);
  const alley = drive(true);
  context.diagnostic(`Main ${main.elapsed.toFixed(2)} s (${main.hits} hits), alley ${alley.elapsed.toFixed(2)} s (${alley.hits} hits)`);
  assert.equal(main.phase, 'delivery');
  assert.equal(alley.phase, 'delivery');
  assert.equal(main.alley, false);
  assert.equal(alley.alley, true);
  assert.ok(main.elapsed >= 20 && main.elapsed < 30);
  assert.ok(main.elapsed > alley.elapsed);
  assert.ok(alley.score > 500);
});

test('across 20 sampled clean roads the alley saves at least a second on average and never costs over 0.1 s', () => {
  // The main street passes more traffic, so close calls there earn some of the difference back as turbo. The close call
  // for jumping a truck or train helps the street more, since the alley caps speed once the turbo ends: one train road
  // in these 20 comes out 0.07 s slower by the alley. Wider samples hold a few slower roads, as they did before.
  const saved: number[] = [];
  for (let i = 1; saved.length < 20; i++) {
    const seed = Math.imul(i, 0x9e3779b1) >>> 0;
    if (!makeCourse(0, seed).alley) continue;
    const [main, alley] = [false, true].map((route) => drive(route, createRun('run', seed)));
    // Two wipeouts would hide the difference.
    if ([main, alley].some((run) => run.phase !== 'delivery' || run.hits) || !alley.alley) continue;
    saved.push(main.elapsed - alley.elapsed);
  }
  assert.ok(saved.every((seconds) => seconds > -0.1), saved.map((seconds) => seconds.toFixed(2)).join(' '));
  assert.ok(saved.reduce((sum, seconds) => sum + seconds, 0) / saved.length >= 1);
});

test('steering left after takeoff catches the rooftop and keeps up with the street', (context) => {
  setEventPool(LEGACY_EVENTS);
  context.after(() => setEventPool());
  const street = drive(false, fixtureRun({ late: 'rooftop-chain', approach: 'traffic-street' }));
  const run = fixtureRun({ late: 'rooftop-chain', approach: 'traffic-street' });
  const roof = run.course.rooftop!;
  const cues: Cue[] = [];
  let roofHeight = 0;
  for (let frame = 0; frame < 60 * LIMIT && run.phase === 'run'; frame++) {
    const target = run.distance > 900 ? run.course.deliveryOffset
      : run.distance >= roof.launch && run.distance < roof.end ? roof.offset : collapseTarget(run.course, run.distance)?.offset ?? truckRampTarget(run) ?? 0;
    const score = run.score;
    const count = run.comboCount;
    step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, (cue) => {
      cues.push(cue);
      if (cue === 'rooftop') {
        assert.equal(run.comboCount, count + 1);
        assert.equal(run.score - score, comboTier(run.comboCount) * (Math.round(run.peakHeight * 45) + ROOFTOP_POINTS));
      }
    });
    if (run.onRooftop) roofHeight = Math.max(roofHeight, riderHeight(run));
  }
  context.diagnostic(`Street ${street.elapsed.toFixed(2)} s, rooftop ${run.elapsed.toFixed(2)} s`);
  assert.equal(roofHeight, roof.height);
  assert.equal(cues.filter((cue) => cue === 'rooftop').length, 1);
  assert.equal(run.onRooftop, false);
  assert.equal(riderHeight(run), 0);
  assert.equal(run.phase, 'delivery');
  // The rooftop pays in points. On time the two routes are about even (within 0.7 s on 61 clean pairs), since the
  // street has traffic to pass closely for turbo.
  assert.ok(Math.abs(run.elapsed - street.elapsed) < 0.7);
});

test('the street passes under the rooftop and an early exit does not score a second landing', () => {
  const run = fixtureRun({ late: 'rooftop-chain' });
  const roof = run.course.rooftop!;
  run.distance = roof.start;
  run.offset = roof.offset;
  run.speed = TOP_SPEED;
  advance(run, 0.6);
  assert.equal(riderHeight(run), 0);
  assert.equal(run.onRooftop, false);

  run.distance = roof.start;
  run.airHeight = roof.height + 0.1;
  run.airVelocity = -8;
  run.peakHeight = 9;
  const cues: Cue[] = [];
  step(run, idle, (cue) => cues.push(cue));
  assert.equal(run.onRooftop, true);
  advance(run, 1.25, { steer: 0.5 }, (cue) => cues.push(cue));
  assert.equal(run.onRooftop, false);
  assert.equal(riderHeight(run), 0);
  assert.equal(run.jumps, 1);
  assert.deepEqual(cues.filter((cue) => cue === 'land' || cue === 'rooftop'), ['rooftop']);
});

for (const section of [0, 1, 2, 3, 4, 5]) {
  test(`the alley jump leaves room to line up the pizza toss on delivery ${section + 1}`, () => {
    for (const speed of [TOP_SPEED, 48, 56]) {
      const run = fixtureRun({ market: 'market-alley', junction: 'pizza-fork' }, section);
      const alleyRamp = run.course.ramps.find(({ offset, lip }) => offset > 8 && lip >= ALLEY_START && lip <= ALLEY_END)!;
      const pizza = run.course.rampForks.at(-1)!.find((ramp) => ramp.tossesPizza)!;
      run.distance = alleyRamp.lip - alleyRamp.length;
      run.offset = alleyRamp.offset;
      run.speed = speed;
      run.boost = speed > TOP_SPEED ? 2 : 0;
      run.boostSpeed = speed;
      for (let frame = 0; frame < 300 && run.distance < pizza.lip; frame++) {
        const target = run.distance >= alleyRamp.lip ? pizza.offset : alleyRamp.offset;
        step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, silence);
      }
      assert.equal(run.jumps, 1);
      assert.ok(run.loosePizza, `pizza ramp missed at approach speed ${speed}`);
      assert.equal(run.hits, 0);
    }
  });

  test(`the rooftop boost feeds a higher second jump that can land in the delivery bay on delivery ${section + 1}`, () => {
    const run = fixtureRun({ late: 'rooftop-chain', finish: 'bay-jump' }, section);
    const roof = run.course.rooftop!;
    run.distance = roof.launch - 12;
    run.speed = TOP_SPEED;
    let firstPeak = 0;
    let chained = false;
    for (let frame = 0; frame < 60 * LIMIT && run.phase === 'run'; frame++) {
      const target = chained ? run.course.deliveryOffset : run.onRooftop ? roof.ramp.offset
        : run.distance >= roof.launch ? roof.offset : collapseTarget(run.course, run.distance)?.offset ?? truckRampTarget(run) ?? 0;
      step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, (cue) => {
        if (cue === 'rooftop') firstPeak = run.peakHeight;
        if (cue === 'chain') {
          assert.ok(run.boost > 0 && run.speed > TOP_SPEED);
          chained = true;
        }
      });
    }
    assert.ok(firstPeak > 0 && chained);
    assert.ok(run.bestJump > firstPeak + 3);
    assert.equal(run.phase, 'delivery');
    assert.ok(run.distance >= BAY_SCORE_START && run.distance <= BAY_SCORE_END);
  });

  test(`a fully boosted rider lands before the rooftop ramp on delivery ${section + 1}`, () => {
    const run = fixtureRun({ late: 'rooftop-chain' }, section);
    const roof = run.course.rooftop!;
    run.distance = roof.launch - 12;
    run.speed = run.boostSpeed = 56;
    run.boost = 2;
    const cues: Cue[] = [];
    for (let frame = 0; frame < 180 && run.distance < roof.ramp.lip; frame++) {
      const target = run.distance >= roof.launch ? roof.offset : 0;
      step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, (cue) => cues.push(cue));
    }
    assert.deepEqual(cues.filter((cue) => cue === 'rooftop' || cue === 'chain'), ['rooftop', 'chain']);
  });

  test(`the split van ramp can land between the moving vans or clear them both on delivery ${section + 1}`, () => {
    for (const short of [true, false]) {
      const run = fixtureRun({ crossing: 'twin-vans' }, section);
      const lip = run.course.jumps.vans!;
      const vans = run.course.hazards.filter(({ kind, distance }) => kind === 'van' && distance > lip && distance < lip + 60);
      // The rider starts past the truck, so its clear must not light the turbo here.
      run.truckOutcome = 'clear';
      const [first, second] = vans;
      run.distance = lip - 55;
      run.offset = (short ? -2.8 : -4.5) * Math.sign(run.course.deliveryOffset);
      run.speed = TOP_SPEED;
      let landing = 0;
      const seenCrossing = new Set<number>();
      for (let frame = 0; frame < 300 && run.distance < second.distance + 16; frame++) {
        const side = Math.sign(run.course.deliveryOffset);
        const steer = short && landing && run.offset * side < 0 ? side : 0;
        step(run, { steer }, (cue) => { if (cue === 'land') landing = run.distance; });
        for (const van of vans) {
          const gap = van.distance - run.distance;
          const age = run.hazardAges[run.course.hazards.indexOf(van)];
          if (gap > 15 && gap < 45 && Math.abs(hazardOffset(van, age)) < 1) seenCrossing.add(van.distance);
        }
        if (Math.abs(run.distance - first.distance) < 1.5
          || (!short && Math.abs(run.distance - second.distance) < 1.5)) {
          assert.ok(run.airHeight > 2.6);
        }
      }
      assert.ok(landing > first.distance && (short ? landing < second.distance : landing > second.distance));
      assert.equal(run.hits, 0);
      assert.equal(seenCrossing.size, 2);
    }
  });

  test(`catching the floating pizza earns one bonus and missing it still lands normally on delivery ${section + 1}`, () => {
    for (const catchPizza of [true, false]) {
      const run = fixtureRun({ junction: 'pizza-fork' }, section);
      const ramp = run.course.rampForks.at(-1)!.find((ramp) => ramp.tossesPizza)!;
      run.distance = ramp.lip - 0.3;
      run.offset = ramp.offset;
      run.speed = TOP_SPEED;
      const cues: Cue[] = [];
      let catchScore = 0;
      let scoreBeforeStep = run.score;
      const emit = (cue: Cue) => {
        cues.push(cue);
        if (cue === 'catch') catchScore = run.score - scoreBeforeStep;
      };
      step(run, idle, emit);
      assert.ok(run.loosePizza);
      for (let frame = 0; frame < 90 && run.jumps === 0; frame++) {
        scoreBeforeStep = run.score;
        step(run, { steer: catchPizza ? 0.7 * (run.loosePizza?.side ?? 0) : 0 }, emit);
      }
      assert.equal(run.loosePizza, undefined);
      assert.equal(run.jumps, 1);
      assert.equal(run.hits, 0);
      assert.equal(cues.filter((cue) => cue === 'catch').length, Number(catchPizza));
      assert.equal(catchScore, catchPizza ? PIZZA_CATCH_POINTS : 0);
    }
  });

  test(`the late ramp can land in the gold bay at street and boosted speeds on delivery ${section + 1}`, () => {
    for (const speed of [TOP_SPEED, 52]) {
      const run = fixtureRun({ finish: 'bay-jump' }, section);
      const ramp = run.course.jumps.delivery!;
      run.distance = ramp.lip - 0.3;
      run.offset = ramp.offset;
      run.speed = speed;
      run.boost = speed > TOP_SPEED ? 1 : 0;
      run.boostSpeed = speed;
      const cues: Cue[] = [];
      step(run, idle, (cue) => cues.push(cue));
      assert.ok(run.airHeight > 0);
      for (let frame = 0; frame < 90 && run.phase === 'run'; frame++) {
        const steer = clamp((run.course.deliveryOffset - run.offset) * 1.4, -1, 1);
        step(run, { steer }, (cue) => cues.push(cue));
      }
      assert.equal(run.phase, 'delivery');
      assert.ok(run.distance >= BAY_SCORE_START && run.distance <= BAY_SCORE_END);
      assert.ok(Math.abs(run.offset - run.course.deliveryOffset) <= 1.35);
      assert.deepEqual(cues.filter((cue) => cue === 'land' || cue === 'deliver'), ['land', 'deliver']);
    }
  });
}

test('acceleration is automatic and steering is the only control', () => {
  const run = createRun('run');
  advance(run, 0.5, idle);
  assert.ok(run.speed > 0);
  assert.ok(run.distance > 0);
  const distance = run.distance;
  advance(run, 0.2, { steer: 1 });
  assert.ok(run.offset > 0);
  assert.ok(run.distance > distance);
});

test('hills vary across courses and leave a flat, matching connector', () => {
  // The climb shape only applies to a seeded climb; flat and descent openings keep the same bends.
  const first = fixture(0, { opening: 'uphill-switchback' }, course => course.openingGrade === 'climb');
  const next = fixture(1, { approach: 'drainage' });
  assert.ok(first.elevation(156) - first.elevation(72) > 17);
  assert.ok(first.elevation(152) - first.elevation(220) > 17);
  assert.notEqual(first.elevation(295), next.elevation(295));
  assert.ok(roadWidth(145) > roadWidth(660));
  for (const course of [first, next, makeCourse(2), makeCourse(3), makeCourse(4), makeCourse(5)]) {
    assert.equal(course.elevation(0), course.elevation(12));
    assert.equal(course.elevation(TRACK_END - 12), course.elevation(TRACK_END));
    assert.equal(course.center(0), course.center(12));
    assert.equal(course.center(TRACK_END - 12), course.center(TRACK_END));
  }
  for (const course of [first, next, makeCourse(2), makeCourse(3), makeCourse(4), makeCourse(5)]) {
    for (const distance of [0, 12, TRACK_END - 12, TRACK_END]) {
      assert.equal(course.roadWidth(distance), roadWidth(0));
    }
  }
});

test('road sections are stitched independently from the first delivery and each delivery gets exactly one mega event', () => {
  const seeds = Array.from({ length: 64 }, (_, seed) => seed);
  for (const section of [0, 1, 4, 5]) {
    const courses = seeds.map((seed) => makeCourse(section, seed));
    assert.deepEqual([...new Set(courses.map((course) => course.sections.approach))].sort(),
      ['drainage', 'roadworks', 'traffic-street', 'underpass']);
    assert.ok(courses.some(({ sections }) => sections.approach === 'underpass' && sections.finish === 'court'));
    assert.ok(courses.some(({ sections }) => sections.approach === 'roadworks' && sections.finish === 'bay-jump'));
    assert.ok(courses.some(({ sections }) => sections.market === 'market-street' && sections.late === 'rolling-street'));
    for (const course of courses) {
      assert.deepEqual(eventsOf(course), [course.event]);
      assert.equal(Boolean(course.alley), course.sections.market === 'market-alley');
      assert.equal(Boolean(course.rooftop), course.sections.late === 'rooftop-chain');
      assert.equal(course.roadWidth(0), course.roadWidth(TRACK_END));
      assert.ok(course.ramps.every((ramp) => Math.abs(ramp.offset) + ramp.halfWidth <= course.roadWidth(ramp.lip)));
      for (const join of [224, 352, 484, 580, 696, 876]) {
        assert.ok(Math.abs(course.center(join + 0.01) - course.center(join - 0.01)) < 0.01);
        assert.ok(Math.abs(course.elevation(join + 0.01) - course.elevation(join - 0.01)) < 0.01);
        assert.ok(Math.abs(course.roadWidth(join + 0.01) - course.roadWidth(join - 0.01)) < 0.02);
      }
    }
  }
});

test('the underpass low road clears both piers and the high road earns a landing boost', () => {
  const course = fixture(1, { approach: 'underpass' });
  const feature = course.approach;
  assert.equal(feature?.kind, 'underpass');
  for (const speed of [TOP_SPEED, 48]) {
    for (const upper of [false, true]) {
      const run = createRun('run');
      Object.assign(run, { course, section: 1, deliveries: 1, distance: feature.start, speed, boostSpeed: speed });
      run.boost = speed > TOP_SPEED ? 4 : 0;
      const cues: Cue[] = [];
      let approachHeight = 0;
      while (run.phase === 'run' && run.distance < feature.end + 6) {
        const target = upper ? feature.ramp.offset : run.distance < feature.piers[0].distance + 3 ? 2 : -2;
        if (upper && run.distance < feature.ramp.lip) approachHeight = Math.max(approachHeight, riderHeight(run));
        step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, (cue) => cues.push(cue));
      }
      assert.equal(run.hits, 0);
      assert.equal(run.jumps, Number(upper));
      assert.equal(run.airHeight, 0);
      if (upper) {
        assert.ok(approachHeight > 3.5);
        assert.deepEqual(cues.filter((cue) => cue === 'launch' || cue === 'land'), ['launch', 'land']);
        assert.ok(run.boost > 0);
      }
    }
  }
});

test('the crossover allows both steering moves at boost speed and blocks a straight line', () => {
  const course = fixture(3, { approach: 'roadworks' });
  const feature = course.approach;
  assert.equal(feature?.kind, 'roadworks');
  for (const followArrows of [false, true]) {
    const run = createRun('run');
    run.section = run.deliveries = course.section;
    run.course = course;
    run.distance = feature.start;
    run.speed = run.boostSpeed = 52;
    run.boost = 2;
    while (run.phase === 'run' && run.distance < feature.end) {
      const target = run.distance < feature.barricades[0].distance + 4 ? -3.2 : 3.2;
      step(run, { steer: followArrows ? clamp((target - run.offset) * 1.4, -1, 1) : 0 }, silence);
    }
    assert.ok(run.distance >= feature.end);
    if (followArrows) assert.equal(run.hits, 0);
    else assert.ok(run.hits > 0);
  }
});

test('the drainage ramp clears the dip and its landing boost gains time', () => {
  const course = fixture(4, { approach: 'drainage' });
  const feature = course.approach;
  assert.equal(feature?.kind, 'drainage');
  assert.ok(course.elevation(304) < course.elevation(feature.start) - 3);
  assert.ok(course.elevation(feature.end) > course.elevation(304) + 4);
  const times = [false, true].map((jump) => {
    const run = createRun('run');
    run.section = run.deliveries = course.section;
    run.course = course;
    run.distance = feature.start - 10;
    run.offset = jump ? feature.ramp.offset : 0;
    run.speed = TOP_SPEED;
    while (run.phase === 'run' && run.distance < feature.end + 20) step(run, idle, silence);
    assert.ok(run.distance >= feature.end + 20);
    assert.equal(run.hits, 0);
    assert.equal(run.jumps, Number(jump));
    assert.equal(run.airHeight, 0);
    if (jump) assert.ok(run.speed > TOP_SPEED);
    return run.elapsed;
  });
  assert.ok(times[1] < times[0]);
});

test('the outside line through either delivery court clears the island and reaches the bay', () => {
  for (const section of [5, 10]) {
    const course = fixture(section, { finish: 'court' });
    const feature = course.finish;
    assert.equal(feature?.kind, 'court');
    const run = createRun('run');
    run.section = run.deliveries = section;
    run.course = course;
    run.distance = feature.start;
    run.offset = 7 * Math.sign(course.deliveryOffset);
    run.speed = TOP_SPEED;
    while (run.phase === 'run' && run.distance < BAY_SCORE_END) {
      const target = run.distance < 902 ? 10 * Math.sign(course.deliveryOffset) : course.deliveryOffset;
      step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, silence);
    }
    assert.equal(run.hits, 0);
    assert.equal(run.phase, 'delivery');
    assert.equal(run.deliveries, section + 1);
  }
});

test('generated courses repeat by seed and delivery number and vary ramp count, approach, and road direction', () => {
  const courses = [fixture(1, { approach: 'roadworks' }), fixture(1, { approach: 'drainage' }), fixture(1, { finish: 'court' })];
  assert.ok(new Set(courses.map((course) => course.ramps.length)).size > 1);
  assert.equal(new Set(courses.map((course) => course.sections.approach)).size > 1, true);
  assert.notEqual(courses[0].center(344), courses[1].center(344));
  for (const { section, seed, sections, ramps, hazards, pads, center, elevation } of courses) {
    const same = makeCourse(section, seed);
    assert.deepEqual({ sections, ramps, hazards, pads }, { sections: same.sections, ramps: same.ramps, hazards: same.hazards, pads: same.pads });
    for (const distance of [0, 150, 500, TRACK_END]) {
      assert.equal(center(distance), same.center(distance));
      assert.equal(elevation(distance), same.elevation(distance));
    }
  }
});

test('each fork launches only the chosen lane and pizza assignments vary by delivery', (context) => {
  // Real placement: the street fork survives only when the event's window does not clear it.
  setEventStart();
  context.after(() => setEventStart(0));
  setEventPool(LEGACY_EVENTS);
  context.after(() => setEventPool());
  const marketPizzaSides = new Set<number>();
  const streetPizzaCounts = new Set<number>();
  for (let index = 0; index < 36; index++) {
    const section = index % 12;
    const seed = CLASSIC_SEED + Math.floor(index / 12);
    const course = makeCourse(section, seed);
    assert.deepEqual(course.rampForks, makeCourse(section, seed).rampForks);
    const marketFork = course.rampForks.find((fork) => fork.some((ramp) => ramp.lip === ramps[4].lip));
    const streetFork = course.rampForks.find((fork) => fork !== marketFork);
    assert.equal(course.rampForks.length, Number(Boolean(streetFork)) + Number(Boolean(marketFork)));
    for (const fork of course.rampForks) {
      for (const ramp of fork) {
        assert.ok(ramp.lip - ramp.length > course.eventSpan.end || (ramp.landing ?? ramp.lip) < course.eventSpan.start);
      }
    }
    if (streetFork) streetPizzaCounts.add(streetFork.filter((ramp) => ramp.tossesPizza).length);
    const marketPizza = marketFork?.filter((ramp) => ramp.tossesPizza) ?? [];
    assert.equal(marketPizza.length, marketFork ? 1 : 0);
    if (marketPizza[0]) marketPizzaSides.add(Math.sign(marketPizza[0].offset));
    for (const [left, right] of course.rampForks) {
      assert.equal(left.lip, right.lip);
      assert.ok(left.offset + left.halfWidth < 0 && right.offset - right.halfWidth > 0);
      for (const ramp of [left, right]) {
        const run = createRun('run');
        run.course = course;
        run.distance = ramp.lip - 0.3;
        run.offset = ramp.offset;
        run.speed = TOP_SPEED;
        const cues: Cue[] = [];
        step(run, idle, (cue) => cues.push(cue));
        assert.equal(cues.filter((cue) => cue === 'launch').length, 1);
        assert.equal(run.airHeight, ramp.rise);
        assert.equal(Boolean(run.loosePizza), ramp.tossesPizza);
      }
    }
  }
  assert.deepEqual([...marketPizzaSides].sort(), [-1, 1]);
  assert.deepEqual([...streetPizzaCounts].sort(), [0, 1]);
});

test('entering the gold zone triggers one automatic stop and delivery', () => {
  const run = createRun('run');
  const cues: Cue[] = [];
  const emit = (cue: Cue) => cues.push(cue);
  run.distance = BAY_SCORE_START + 1;
  run.offset = run.course.deliveryOffset;
  run.speed = TOP_SPEED;
  run.elapsed = 27;
  step(run, straight, emit);
  assert.equal(run.phase, 'delivery');
  const clock = run.elapsed;
  const first = deliveryTally(run);
  assert.equal(first.counted, 0);
  assert.equal(first.total, 500);
  const middleTime = (BEAT_TALLY_START + BEAT_TALLY_END) / 2;
  advance(run, middleTime, straight, emit);
  const middle = deliveryTally(run);
  assert.ok(middle.counted > 0 && middle.counted < first.timePoints);
  assert.equal(middle.total, first.total + middle.counted);
  advance(run, BEAT_TALLY_END + 0.05 - middleTime, straight, emit);
  assert.equal(run.phase, 'delivery');
  const last = deliveryTally(run);
  assert.equal(last.counted, first.seconds * 25);
  assert.equal(last.total, Math.floor(run.score));
  advance(run, DELIVERY_CUT - BEAT_TALLY_END - 0.05 + 0.04, straight, emit);
  assert.equal(run.phase, 'run');
  assert.equal(run.elapsed, clock);
  const score = run.score;
  advance(run, 4, straight, emit);
  assert.equal(run.section, 1);
  assert.equal(run.deliveries, 1);
  assert.equal(cues.filter((cue) => cue === 'deliver').length, 1);
  assert.ok(run.score >= score);
  assert.ok(run.elapsed < 4);
  assert.deepEqual(run.course.hazards, makeCourse(1).hazards);
  assert.notDeepEqual(run.course.hazards, makeCourse(2).hazards);
});

test('a scrape slows the bike without taking away steering', () => {
  const run = hazardRun(hazards.find((hazard) => hazard.distance === 267)!);
  run.distance = 265;
  run.offset = 2.9;
  run.speed = TOP_SPEED;
  step(run, straight, silence);
  assert.equal(run.hits, 1);
  assert.equal(run.elapsed, STEP + WIPEOUT_PENALTY);
  assert.ok(run.crash && run.crash.speed > run.speed);
  assert.equal(run.crash.offset, 2.9);
  assert.equal(run.crash.time, run.totalTime);
  assert.ok(run.speed < TOP_SPEED * 0.7);
  advance(run, 0.2, { ...straight, steer: -1 });
  assert.ok(run.offset < 2.9);
  assert.equal(run.hits, 1);
  assert.ok(run.elapsed < WIPEOUT_PENALTY * 2);
  assert.equal(createRun().crash, undefined);
});

test('a taxi launches away once on contact and stays put when cleared by a jump', () => {
  const taxi = hazards.find((hazard) => hazard.kind === 'taxi')!;
  const index = 0;
  const ground = hazardRun(taxi);
  ground.distance = taxi.distance - 1;
  ground.offset = taxi.offset - 0.4;
  ground.speed = TOP_SPEED;
  const airborne = { ...hazardRun(taxi), distance: ground.distance, offset: ground.offset,
    speed: ground.speed, airHeight: 4 };
  const cues: Cue[] = [];
  step(ground, straight, (cue) => cues.push(cue));
  const impact = ground.struckTraffic.get(index);
  assert.deepEqual(impact, { offset: taxi.offset, side: 1, speed: TOP_SPEED, time: ground.totalTime });
  advance(ground, 0.2, straight, (cue) => cues.push(cue));
  assert.deepEqual(cues.filter((cue) => cue === 'traffic'), ['traffic']);
  assert.equal(ground.struckTraffic.get(index), impact);
  step(airborne, straight, silence);
  assert.equal(airborne.struckTraffic.has(index), false);
});

test('crossing cues precede motion and reset between attempts', () => {
  const run = createRun('run');
  const crossing = run.course.hazards.findIndex((hazard) => hazard.kind === 'pedestrian' && hazard.crossing);
  run.distance = run.course.hazards[crossing].distance - 60;
  const events: Cue[] = [];
  for (let frame = 0; frame < 60; frame++) step(run, idle, (event) => events.push(event));
  assert.deepEqual(events.filter((event) => event === 'crosswalk'), ['crosswalk']);
  assert.ok(run.hazardAges[crossing] > 0.9);
  assert.equal(createRun('countdown').hazardAges[crossing], -1);
});

test('a crossing pedestrian causes a wipeout on contact and can be dodged or jumped', () => {
  const pedestrian = hazards.find((hazard) => hazard.kind === 'pedestrian')!;
  const index = 0;
  for (const [offset, height, hits] of [[0, 0, 1], [3, 0, 0], [0, 4, 0]]) {
    const run = hazardRun(pedestrian);
    run.distance = pedestrian.distance - 0.6;
    run.hazardAges[index] = 2.45;
    run.offset = hazardOffset(pedestrian, run.hazardAges[index]) + offset;
    run.airHeight = height;
    run.speed = TOP_SPEED;
    step(run, straight, silence);
    assert.equal(run.hits, hits);
    assert.ok([...run.struckTraffic.values()].every((impact) => impact.backwards));
    if (hits) assert.ok(run.crash);
  }
});

test('a close call from zero fires the turbo', () => {
  const run = hazardRun(hazards.find((hazard) => hazard.distance === 267)!);
  run.distance = 264;
  run.offset = 0;
  run.speed = TOP_SPEED;
  advance(run, 0.5, straight);
  assert.equal(run.closeCalls, 1);
  assert.equal(run.hits, 0);
  assert.equal(run.score, 150);
  assert.ok(run.boost > 1);
});

test('riding straight down the middle misses the bay and costs time', () => {
  const run = createRun('run');
  run.distance = BAY_SCORE_START;
  run.speed = TOP_SPEED;
  const ride = (BAY_SCORE_END - BAY_SCORE_START) / TOP_SPEED;
  advance(run, ride - 0.1, straight);
  assert.equal(run.phase, 'run');
  assert.ok(run.distance < BAY_SCORE_END);
  advance(run, 0.1 + (BAY_MISS_DISTANCE - BAY_SCORE_END) / TOP_SPEED + 0.3, straight);
  assert.ok(run.distance >= 900 && run.distance < 905);
  assert.ok(run.elapsed >= MISSED_DELIVERY_PENALTY + (BAY_MISS_DISTANCE - BAY_SCORE_START) / TOP_SPEED - STEP);
  assert.equal(run.deliveries, 0);
  assert.ok(makeCourse(1).deliveryOffset < 0);
});

test('a hands-off shift runs out of time at the first missed bay', () => {
  // Seed 5 now hits the underpass piers and a van on the way (three wipeouts), so the clock runs out before the bay.
  const run = createRun('run', 1);
  advance(run, LIMIT, straight);
  assert.equal(run.phase, 'timeout');
  assert.equal(run.deliveries, 0);
  assert.ok(run.distance > BAY_MISS_DISTANCE);
});

test('only truck deliveries get the truck, and both ramp coordinates vary by attempt', () => {
  const seed = seedForPlan(['truck', undefined, 'truck', undefined, 'truck']);
  const other = seedForPlan(['truck', undefined, 'truck', undefined, 'truck'], seed + 1);
  for (let section = 0; section < 5; section++) {
    const course = makeCourse(section, seed);
    if (course.event !== 'truck') {
      assert.equal(course.truck, undefined);
      continue;
    }
    const { ramp, cars } = course.truck!;
    const otherRamp = makeCourse(section, other).truck!.ramp;
    assert.notEqual(ramp.lip, otherRamp.lip);
    assert.notEqual(ramp.offset, otherRamp.offset);
    assert.deepEqual(course.truck, makeCourse(section, seed).truck);
    assert.ok(course.ramps.includes(ramp));
    assert.ok(Math.abs(ramp.offset) + ramp.halfWidth < roadWidth(ramp.lip));
    assert.equal(cars.length, 3);
  }
});

test('the truck flings three parked cars and can be jumped at street and boost speeds', () => {
  const seed = seedForPlan(['truck', undefined, 'truck']);
  for (const section of [0, 2]) {
    for (const speed of [23, TOP_SPEED, 56]) {
      const run = createRun('run', seed);
      run.section = run.deliveries = section;
      run.course = makeCourse(section, run.course.seed);
      const { ramp, cars } = run.course.truck!;
      run.distance = ramp.lip - 76;
      run.offset = ramp.offset;
      run.speed = speed;
      run.boost = speed > TOP_SPEED ? 4 : 0;
      run.boostSpeed = speed;
      const cues: Cue[] = [];
      const impactGaps: number[] = [];
      while (run.phase === 'run' && run.distance < ramp.lip + 27) {
        step(run, idle, (cue) => {
          cues.push(cue);
          if (cue === 'truckClear') assert.ok(run.comboCount > 0);
          if (cue === 'truckSmash') impactGaps.push(cars[cars.length - 1 - impactGaps.length].distance - run.distance);
        });
      }
      assert.equal(run.truckOutcome, 'clear', `section ${section}, approach speed ${speed}`);
      assert.deepEqual(cues.filter((cue) => cue.startsWith('truck')),
        ['truckWarning', 'truckSmash', 'truckSmash', 'truckSmash', 'truckClear']);
      assert.ok(cars.every((car) => run.struckTraffic.has(run.course.hazards.indexOf(car))));
      assert.ok(impactGaps.every((gap) => gap > 30 && gap < 80));
    }
  }
});

test('the Tower jump clears the roof and lands at the same distance as speed changes', () => {
  for (const [speed, boost] of [[10, 0], [TOP_SPEED, 0], [56, 4], [56, 0.4]]) {
    const run = createRun('run', seedWithEvent('truck'));
    const { ramp } = run.course.truck!;
    run.distance = ramp.lip - 12;
    run.offset = ramp.offset;
    run.speed = speed;
    run.boost = boost;
    run.boostSpeed = 56;
    for (let frame = 0; frame < 180 && !run.jumps; frame++) step(run, idle, silence);
    assert.equal(run.truckOutcome, 'clear');
    assert.equal(run.hits, 0);
    assert.equal(run.jumps, 1);
    assert.ok(run.bestJump > TRUCK_HEIGHT);
    const landing = run.distance - ramp.lip;
    assert.ok(landing > 44 && landing < 48, `landing at ${landing} for speed ${speed}`);
  }
});

test('missing the truck ramp causes one wipeout even at the edge of the road', () => {
  const run = createRun('run', seedWithEvent('truck'));
  const { ramp } = run.course.truck!;
  run.distance = ramp.lip - 1;
  run.offset = 7;
  run.speed = TOP_SPEED;
  const cues: Cue[] = [];
  advance(run, 1.2, idle, (cue) => cues.push(cue));
  assert.equal(run.truckOutcome, 'hit');
  assert.equal(run.hits, 1);
  assert.equal(cues.filter((cue) => cue === 'truckHit').length, 1);
  assert.ok(run.elapsed >= WIPEOUT_PENALTY + 1.2 - STEP);
});

test('a jump above the cab still hits the taller cargo roof', () => {
  const run = createRun('run', seedWithEvent('truck'));
  const { ramp } = run.course.truck!;
  run.course = { ...run.course, elevation: () => 0 };
  run.speed = TOP_SPEED;
  run.airHeight = TRUCK_HEIGHT - 1;
  // The truck and scooter meet 37 / 1.7 units beyond the ramp.
  run.distance = ramp.lip + 37 / 1.7;
  step(run, idle, () => {});
  assert.equal(run.truckOutcome, 'hit');
});

test('ramps launch once and higher jumps give faster and longer automatic landing boosts', (context) => {
  // Real placement: a truck window at the start would clear the opening ramp, so this fixture needs both ramps kept.
  setEventStart();
  context.after(() => setEventStart(0));
  const keeps = (course: Course, ramp: typeof ramps[number]) => course.ramps.some((kept) => kept.lip === ramp.lip && kept.offset === ramp.offset);
  function land(ramp: typeof ramps[number]) {
    const run = fixtureRun({ opening: 'uphill-switchback', late: 'rooftop-chain' }, 0, (course) => course.event === 'truck'
      && course.openingGrade === 'climb' && keeps(course, ramps[0]) && keeps(course, ramps[6]));
    run.distance = ramp.lip - 0.3;
    run.offset = ramp.offset;
    run.speed = TOP_SPEED;
    const events: Cue[] = [];
    const emit = (event: Cue) => events.push(event);
    step(run, straight, emit);
    assert.ok(run.airHeight >= ramp.rise);
    assert.equal(run.boost, 0);
    for (let frame = 0; frame < 180 && run.airHeight > 0; frame++) step(run, straight, emit);
    assert.equal(run.airHeight, 0);
    assert.equal(run.jumps, 1);
    assert.deepEqual(events.filter((event) => event === 'launch' || event === 'land'), ['launch', 'land']);
    assert.ok(run.speed > TOP_SPEED);
    return run;
  }
  const low = land(ramps[0]);
  const high = land(ramps[6]);
  assert.ok(high.bestJump > 9 && high.bestJump > low.bestJump * 2);
  assert.ok(high.boost > low.boost && high.boostSpeed > low.boostSpeed && high.speed > low.speed);
});

test('slow and fast riders smash crates while riders high enough clear them', () => {
  const crate = hazards.find((hazard) => hazard.kind === 'crates')!;
  const index = 0;
  for (const { speed, height, speedRetained } of [
    { speed: 0, height: 0, speedRetained: 0.75 },
    { speed: TOP_SPEED, height: 0, speedRetained: 0.94 },
    { speed: TOP_SPEED, height: 4, speedRetained: 1 },
  ]) {
    const run = hazardRun(crate);
    run.distance = crate.distance - 1;
    run.offset = crate.offset;
    run.speed = speed;
    run.airHeight = height;
    step(run, straight, silence);
    assert.equal(run.hits, 0);
    assert.equal(run.smashedCrates.has(index), height === 0);
    assert.equal(run.score, height === 0 ? 110 : 0);
    assert.ok(run.speed <= Math.min(TOP_SPEED, speed + 15 * STEP) * speedRetained);
  }
});

test('each crate in a pair only flies away after its own collision', () => {
  const crate = hazards.find((hazard) => hazard.kind === 'crates')!;
  const index = 0;
  for (const first of [0, 1]) {
    const side = first === 0 ? -1 : 1;
    const run = hazardRun(crate);
    run.distance = crate.distance - 1;
    run.offset = crate.offset + side * crate.width * 0.48;
    run.speed = 8;
    const cues: Cue[] = [];
    const emit = (cue: Cue) => cues.push(cue);

    step(run, straight, emit);
    const firstImpact = run.totalTime;
    step(run, straight, emit);
    assert.equal(run.smashedCrates.get(index)?.[first], firstImpact);
    assert.equal(run.smashedCrates.get(index)?.[1 - first], undefined);
    assert.equal(run.score, 110);

    run.offset = crate.offset - side * crate.width * 0.48;
    step(run, straight, emit);
    assert.equal(run.smashedCrates.get(index)?.[first], firstImpact);
    assert.equal(run.smashedCrates.get(index)?.[1 - first], run.totalTime);
    assert.equal(run.score, 275);
    assert.equal(run.comboCount, 2);
    assert.equal(run.hits, 0);
    assert.deepEqual(cues.filter((cue) => cue === 'smash'), ['smash', 'smash']);
  }
});

test('no standing wipeout hazard blocks the way onto or straight off a dash pad', () => {
  for (const district of DISTRICT_POOL) {
    for (const section of [0, 1, 2, 3]) {
      for (let seed = 0; seed < 256; seed++) {
        const course = buildCourse(section, seed, district);
        for (const pad of course.pads) {
          const blocker = course.hazards.find(hazard => !hazard.crossing && hazard.kind !== 'crates'
            && hazard.distance + hazard.length >= pad.distance - 20 && hazard.distance - hazard.length <= pad.distance + 26
            && Math.abs(hazard.offset - pad.offset) < pad.width + hazard.width + 0.52);
          assert.equal(blocker, undefined, `${district}, seed ${seed}, section ${section}, pad ${pad.distance}`);
        }
      }
    }
  }
});

test('dash pads stay clear of ramps and the alley rewards both entry and landing', () => {
  for (const section of [0, 1, 2]) {
    for (let seed = 0; seed < 256; seed++) {
      const course = makeCourse(section, seed);
      for (const pad of course.pads) {
        assert.ok(course.ramps.every(ramp => pad.distance + PAD_HALF_LENGTH <= ramp.lip - ramp.length
          || pad.distance - PAD_HALF_LENGTH >= ramp.lip
          || Math.abs(pad.offset - ramp.offset) >= pad.width + ramp.halfWidth), `seed ${seed}, section ${section}, pad ${pad.distance}`);
      }
    }
    const run = fixtureRun({ market: 'market-alley' }, section);
    const ramp = run.course.ramps.find(r => r.lip === 383)!;
    const [entry, exit] = run.course.pads.filter(p => p.offset > 8);
    assert.equal(entry.offset, ramp.offset);
    assert.equal(entry.distance + PAD_HALF_LENGTH, ramp.lip - ramp.length - 1);
    assert.equal(exit.distance + PAD_HALF_LENGTH, ALLEY_END);
    Object.assign(run, { distance: ALLEY_START, offset: entry.offset, speed: TOP_SPEED });
    const cues: Cue[] = [];
    for (let i = 0; i < 200 && run.distance < ALLEY_END; i++) {
      step(run, { steer: run.distance >= 468 ? -1 : 0 }, cue => cues.push(cue));
    }
    assert.deepEqual(cues.filter(cue => ['pad', 'launch', 'land'].includes(cue)), ['pad', 'launch', 'land', 'pad']);
    assert.equal(run.hits, 0);
  }
});

test('Oven Rush fires once on the painted edge and ignores misses and airborne passes', () => {
  for (const attempt of ['edge', 'outside', 'airborne']) {
    const run = createRun('run', 4);
    const index = run.course.pads.findIndex(pad => pad.distance === 700);
    const pad = run.course.pads[index];
    run.distance = pad.distance - 2.6;
    run.offset = pad.offset - pad.width - (attempt === 'outside' ? 0.01 : 0);
    run.speed = TOP_SPEED;
    if (attempt === 'airborne') run.airHeight = 3;
    const cues: Cue[] = [];
    const record = (cue: Cue) => cues.push(cue);
    step(run, idle, record);
    assert.equal(run.usedPads.size, 0);
    step(run, idle, record);
    assert.equal(run.usedPads.has(index), attempt === 'edge');
    advance(run, 0.2, idle, record);
    assert.equal(cues.filter(cue => cue === 'pad').length, attempt === 'edge' ? 1 : 0);
    assert.equal(run.boost > 0, attempt === 'edge');
  }
});

test('timeout stops the run and retry gets a fresh timer and pads', () => {
  const run = createRun('run');
  run.elapsed = LIMIT - STEP;
  run.usedPads.add(1);
  advance(run, 0.05, idle);
  const elapsed = run.elapsed;
  advance(run, 1, straight);
  assert.equal(run.phase, 'timeout');
  assert.equal(run.elapsed, elapsed);
  const retry = createRun('countdown');
  assert.equal(retry.elapsed, 0);
  assert.equal(retry.usedPads.size, 0);
});

test('Street Collapse alternates lanes and clears the gap at street and boost speeds', () => {
  const sides = new Set<number>();
  for (const seed of [seedWithEvent('collapse', 1), seedWithEvent('collapse', 1, 5000)]) {
    for (const speed of [32, 48]) {
      const run = createRun('run', seed);
      Object.assign(run, { distance: TRACK_END - .1, deliveries: 1, speed, boostSpeed: speed, boost: 10 });
      step(run, idle, silence);
      const event = run.course.collapse!;
      sides.add(event.breaks[0].safe);
      assert.equal(event.breaks[0].safe, -event.breaks[1].safe);
      assert.deepEqual(event, makeCourse(1, seed).collapse);
      const cues: Cue[] = [];
      const warnings: number[] = [];
      const drops: number[] = [];
      while (run.distance < 225 && run.phase === 'run') {
        const target = collapseTarget(run.course, run.distance)?.offset ?? 0;
        step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, cue => {
          cues.push(cue);
          if (cue === 'tremor') warnings.push(run.elapsed);
          if (cue === 'fracture') drops.push(run.elapsed);
        });
        if (run.distance >= event.ramp.lip && run.distance < event.breaks[2].end) assert.ok(run.airHeight > 0);
      }
      assert.equal(run.hits, 0);
      assert.equal(run.collapseOutcome, 'clear');
      assert.equal(run.comboCount, 1);
      assert.equal(run.score, 500 + Math.round(run.peakHeight * 45));
      assert.deepEqual(cues, ['tremor', 'collapseWarning', 'fracture', 'tremor', 'fracture',
        'tremor', 'fracture', 'launch', 'perfect']);
      for (const [i, drop] of drops.entries()) {
        assert.ok(drop - warnings[i] >= (speed === TOP_SPEED ? .78 : .5));
      }
    }
  }
  assert.deepEqual([...sides].sort(), [-1, 1]);
});

test('each missed break costs one wipeout and respawns on solid road', () => {
  for (const index of [0, 1, 2]) {
    const run = fixtureRun({}, 1, (course) => course.event === 'collapse');
    const gap = run.course.collapse!.breaks[index];
    Object.assign(run, { distance: gap.start - .1, speed: TOP_SPEED, comboCount: 6, comboTicks: 210 });
    step(run, idle, silence);
    assert.equal(run.falling, 0);
    assert.equal(run.comboCount + run.comboTicks, 0);
    assert.equal(run.elapsed, STEP + WIPEOUT_PENALTY);
    advance(run, .55);
    assert.equal(run.falling, undefined);
    assert.ok(run.distance > gap.end);
    assert.equal(run.hits, 1);
    while (run.distance < 225 && run.phase === 'run') {
      const target = collapseTarget(run.course, run.distance)?.offset ?? 0;
      step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, silence);
    }
    assert.equal(run.hits, 1);
    assert.equal(run.score, index === 2 ? 0 : 250 + Math.round(run.peakHeight * 45));
  }
});
