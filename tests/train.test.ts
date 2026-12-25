import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step, trainContact, TOP_SPEED } from '../src/game.ts';
import { ARC_SPEED, ALLEY_END, ALLEY_START, BAY_SCORE_START, clamp, DISTRICT_POOL, eventTarget, legalEventStarts, makeCourse, STEP, TRAIN_CARS, TRAIN_LANDING, TRAIN_LIP, trainCars, trainPath, trainProgress } from '../src/stage.ts';

const trainCourse = (section: number, seed: number, start = 0, district?: (typeof DISTRICT_POOL)[number]) =>
  makeCourse(section, seed, district, 'train', start);
const SEEDS = Array.from({ length: 12 }, (_, seed) => seed);

// The loading ramp's arc: the same integration as the simulation, which steps it by rider distance.
function arc(course: ReturnType<typeof trainCourse>, speed: number) {
  const { ramp } = course.train!;
  const points: { distance: number; height: number }[] = [];
  let distance = ramp.lip;
  let height = ramp.rise;
  let velocity = ramp.kick;
  while (height > 0) {
    points.push({ distance, height });
    const dt = speed * STEP / ARC_SPEED;
    velocity -= 20 * dt;
    height += velocity * dt;
    distance += speed * STEP;
  }
  return { points, landing: distance };
}

test('train layout is deterministic per seed and both sides occur', () => {
  for (const seed of SEEDS) {
    for (const section of [0, 3]) {
      const course = trainCourse(section, seed);
      assert.equal(course.event, 'train');
      assert.deepEqual(course.train, trainCourse(section, seed).train, `seed ${seed}, section ${section}`);
      assert.equal(course.train!.ramp.offset, -course.train!.side * 3.6);
      assert.ok(course.ramps.includes(course.train!.ramp));
    }
  }
  assert.deepEqual([...new Set(SEEDS.map(seed => trainCourse(0, seed).train!.side))].sort(), [-1, 1]);
});

test('the flight arc clears every car at top speed and boosted, anywhere in the ramp lane', () => {
  for (const seed of SEEDS) {
    for (const start of [0, 300]) {
      const course = trainCourse(0, seed, start);
      const train = course.train!;
      for (const speed of [13, TOP_SPEED, 44, 56]) {
        const flight = arc(course, speed);
        for (const edge of [-1, 0, 1]) {
          const offset = train.ramp.offset + edge * train.ramp.halfWidth;
          for (const { distance, height } of flight.points) {
            assert.equal(trainContact(train, distance, offset, height), false,
              `seed ${seed}, speed ${speed}, offset ${offset}, distance ${distance.toFixed(1)}`);
          }
        }
        assert.ok(Math.abs(flight.landing - (start + TRAIN_LANDING)) < 2, `landing ${flight.landing} at ${speed}`);
      }
    }
  }
});

test('the flatbed spans the ramp lane while the rider passes the crossing', () => {
  for (const seed of SEEDS) {
    const train = trainCourse(0, seed).train!;
    for (let distance = train.crossing - 1; distance <= train.crossing + 1; distance += 0.25) {
      const flat = trainCars(train, distance).find(car => car.kind === 'flat')!;
      assert.ok(flat.out);
      assert.ok(Math.abs(flat.distance - train.crossing) < 1e-6, 'on the straight across the road');
      for (const edge of [-1, 1]) {
        const offset = train.ramp.offset + edge * train.ramp.halfWidth;
        assert.ok(Math.abs(offset - flat.offset) <= flat.length / 2, `seed ${seed}, distance ${distance}, offset ${offset}`);
      }
    }
  }
});

test('no two cars overlap, and the couplings beside the flatbed are too narrow to slip through', () => {
  const ordered = [...TRAIN_CARS].sort((a, b) => a.at - b.at);
  ordered.slice(1).forEach((car, index) => {
    const behind = ordered[index];
    assert.ok(car.at - car.length / 2 > behind.at + behind.length / 2, `${behind.kind} to ${car.kind}`);
  });
  for (const seed of SEEDS) {
    const train = trainCourse(0, seed).train!;
    for (const at of [-7, 7]) {
      const coupling = trainPath(train, trainProgress(train, train.crossing) + at);
      assert.equal(trainContact(train, train.crossing, coupling.offset, 0), true, `seed ${seed}, at ${at}`);
    }
  }
});

test('cars still in the tunnel cannot be struck, and a car above the rider is missed', () => {
  const train = trainCourse(0, 1).train!;
  const flat = trainCars(train, train.crossing).find(car => car.kind === 'flat')!;
  assert.equal(trainContact(train, train.crossing, flat.offset, 0), true);
  assert.equal(trainContact(train, train.crossing, flat.offset, flat.height), false);
  assert.ok(trainCars(train, train.start).some(car => !car.out));
});

test('the engine is struck at cab height but not above its lower hood', () => {
  const train = trainCourse(0, 1).train!;
  const engine = trainCars(train, train.crossing).find(car => car.kind === 'engine')!;
  const at = (forward: number) => [engine.distance + forward * Math.cos(engine.heading),
    engine.offset + forward * Math.sin(engine.heading)] as const;
  assert.equal(trainContact(train, ...at(3), 3.2), false);
  assert.equal(trainContact(train, ...at(3), 2.9), true);
  assert.equal(trainContact(train, ...at(0), 3.2), true);
  assert.equal(trainContact(train, ...at(-3), 3.2), true);
});

test('guidance holds the ramp lane with jump enabled from the event start to the landing', () => {
  for (const seed of SEEDS) {
    const course = trainCourse(2, seed, 300);
    const train = course.train!;
    for (const distance of [train.start, train.start + TRAIN_LIP, train.landing - 1]) {
      assert.deepEqual(eventTarget(course, distance), { offset: train.ramp.offset, jump: true });
    }
    assert.equal(eventTarget(course, train.start - 1), undefined);
    assert.equal(eventTarget(course, train.landing + 1), undefined);
  }
});

// The train joins the shipped pool, so it lands wherever placement puts it. Every legal start is checked.
const placements = () => {
  const list: { course: ReturnType<typeof trainCourse>; label: string }[] = [];
  for (let index = 0; index < 48; index++) {
    const seed = Math.imul(index + 1, 0x9e3779b1) >>> 0;
    const section = [0, 3, 4, 7][index % 4];
    const district = DISTRICT_POOL[Math.floor(index / 4) % DISTRICT_POOL.length];
    const natural = makeCourse(section, seed, district, 'train');
    const structures = [
      ...natural.features.map(feature => ({ start: feature.start, end: feature.end + 8 })),
      ...(natural.alley ? [{ start: ALLEY_START - 20, end: ALLEY_END + 20 }] : []),
      ...(natural.rooftop ? [{ start: natural.rooftop.launch - 15, end: natural.rooftop.end + 6 }] : []),
    ];
    for (const start of legalEventStarts('train', section, seed, structures, natural.elevation)) {
      list.push({ course: trainCourse(section, seed, start, district), label: `seed ${seed} delivery ${section + 1} ${district} start ${start}` });
    }
  }
  return list;
};
const PLACEMENTS = placements();

test('no legal placement puts the rails, tunnel or flight across another structure, obstacle or the bay', () => {
  for (const { course, label } of PLACEMENTS) {
    const train = course.train!;
    // Tunnel shed to the far end of the back row, and the flight down to the recovery road.
    const [from, to] = [train.tunnel - 18, train.landing + 8];
    const clear = (a: number, b: number) => b < from || a > to;
    assert.ok(to < BAY_SCORE_START - 45, label);
    for (const feature of course.features) assert.ok(clear(feature.start, feature.end), `${feature.kind}, ${label}`);
    if (course.rooftop) assert.ok(clear(course.rooftop.launch, course.rooftop.end), `rooftop, ${label}`);
    // The alley arch stands at 336 m. No stretch of road beside the corridor is wider than the opening's own bulge,
    // so the alley's extra width never reaches the fence.
    if (course.alley) assert.ok(clear(336, 337), `alley arch, ${label}`);
    for (let z = from; z <= to; z += 2) assert.ok(course.roadWidth(z) <= 9.7, `road half width ${course.roadWidth(z)} at ${z}, ${label}`);
    if (course.freight) assert.ok(clear(course.freight.warning, course.freight.distance), `freight, ${label}`);
    for (const hazard of course.hazards) assert.ok(clear(hazard.distance, hazard.distance), `${hazard.kind}, ${label}`);
    for (const pad of course.pads) assert.ok(clear(pad.distance, pad.distance), `pad, ${label}`);
    for (const kerb of course.kerbs) assert.ok(clear(kerb.start, kerb.end), `kerb, ${label}`);
    for (const patch of course.sand) assert.ok(clear(patch.start, patch.end), `sand, ${label}`);
    for (const ramp of course.ramps) {
      if (ramp !== train.ramp) assert.ok(clear(ramp.lip - ramp.length, ramp.landing ?? ramp.lip), `ramp ${ramp.lip}, ${label}`);
    }
    // Dash pads: none inside the event or boosting into the ramp's run-up, and no standing wipeout around any pad.
    for (const pad of course.pads) {
      assert.ok(pad.distance + 26 < train.ramp.lip - train.ramp.length || pad.distance - 20 > to, `pad clear zone, ${label}`);
      for (const hazard of course.hazards) {
        if (hazard.crossing || hazard.kind === 'crates') continue;
        assert.ok(hazard.distance + hazard.length < pad.distance - 20 || hazard.distance - hazard.length > pad.distance + 26
          || Math.abs(hazard.offset - pad.offset) >= pad.width + hazard.width + 0.52, `${hazard.kind} on a pad, ${label}`);
      }
    }
    // The ramp fits on the road it is placed on.
    assert.ok(Math.abs(train.ramp.offset) + train.ramp.halfWidth <= course.roadWidth(train.ramp.lip) - 0.5, label);
    assert.ok(Math.abs(train.ramp.offset) + train.ramp.halfWidth <= course.roadWidth(train.landing) - 0.5, label);
  }
});

test('the jump clears at every legal placement, on both sides, from either edge of the ramp', () => {
  const sides = new Set<number>();
  // Every ninth legal start by default; TRAIN_SWEEP=all runs every one (about 3 minutes).
  const sample = PLACEMENTS.filter((_, index) => process.env.TRAIN_SWEEP === 'all' || index % 9 === 0);
  for (const { course, label } of sample) {
    const train = course.train!;
    sides.add(train.side);
    for (const [speed, edge] of [[13, -1], [TOP_SPEED, 1], [56, 0]]) {
      // Start on the ordinary road before the event, so an earlier jump that overshot the ramp lip would show.
      const run = createRun('run', course.seed);
      const offset = train.ramp.offset + edge * (train.ramp.halfWidth - 0.15);
      Object.assign(run, {
        section: course.section, deliveries: course.section, course, speed, offset,
        distance: Math.max(0, train.start - 90),
        hazardAges: course.hazards.map(() => -1), hazardGaps: course.hazards.map(() => Infinity),
        ...(speed > TOP_SPEED ? { boost: 20, boostSpeed: speed } : {}),
      });
      for (let tick = 0; tick < 60 * 40 && run.phase === 'run' && run.distance < train.landing + 4; tick++) {
        const aim = run.distance < train.start ? train.ramp.offset : offset;
        step(run, { steer: clamp((aim - run.offset) * 1.4, -1, 1) }, () => {});
      }
      assert.equal(run.trainOutcome, 'clear', `speed ${speed}, edge ${edge}, ${label}`);
    }
  }
  assert.deepEqual([...sides].sort(), [-1, 1]);
  console.log(`train placement: ${sample.length} of ${PLACEMENTS.length} legal placements flown`);
});
