import assert from 'node:assert/strict';
import test from 'node:test';
import { trainContact, TOP_SPEED } from '../src/game.ts';
import { eventTarget, makeCourse, STEP, TRAIN_CARS, TRAIN_LANDING, TRAIN_LIP, trainCars, trainPath, trainProgress } from '../src/stage.ts';

const trainCourse = (section: number, seed: number, start = 0) => makeCourse(section, seed, undefined, 'train', start);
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
    const dt = speed * STEP / TOP_SPEED;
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
