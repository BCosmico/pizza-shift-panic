import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALLEY_END, ALLEY_START, CLOUD_DROP, CLOUD_HALF_WIDTH, CLOUD_LAST_TOUCHDOWN, CLOUD_PEAK, CLOUD_RECOVERY, CLOUD_ROLL,
  ARC_SPEED, clamp, cloudPath, DISTRICT_POOL, eventPayload, eventTarget, legalEventStarts, makeCourse, OPENING_GRADES, STEP, TOP_SPEED,
} from '../src/stage.ts';
import type { CloudCount, CloudEvent, Course } from '../src/stage.ts';
import {
  CLOUD_CLEAR_POINTS, CLOUD_HOP_POINTS, COMBO_TICKS, createRun, deliveryLimit, retryRun, step, CLEAR_TURBO, SUPER_SPEED, TURBO_SPEED, WIPEOUT_PENALTY,
} from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import { drive } from './order-driver.ts';
import { findSeed } from './support/find-seed.ts';

const cloudCourse = (section: number, seed: number, start?: number, district?: (typeof DISTRICT_POOL)[number]) =>
  makeCourse(section, seed, district, 'clouds', start);
const SECTIONS = [0, 1, 3, 5];
const SEEDS = Array.from({ length: 600 }, (_, index) => Math.imul(index + 1, 0x9e3779b1) >>> 0);
const REACH = { 3: 205, 4: 243, 5: 281 };
const seeded = (section: number, seed: number) => (eventPayload('clouds', section, seed) as CloudEvent).count;
const structuresOf = (course: Course) => [
  ...course.features.map(feature => ({ start: feature.start, end: feature.end + 8 })),
  ...(course.alley ? [{ start: ALLEY_START - 20, end: ALLEY_END + 20 }] : []),
  ...(course.rooftop ? [{ start: course.rooftop.launch - 15, end: course.rooftop.end + 6 }] : []),
];
const within = (value: number, from: number, to: number) => value >= from - 1e-9 && value <= to + 1e-9;

test('every sampled course has a legal, deterministic Cloud Hop that lands in time', () => {
  const counts = new Map<number, number>();
  let reduced = 0;
  for (const section of SECTIONS) for (const seed of SEEDS) {
    const course = cloudCourse(section, seed);
    const event = course.clouds!;
    const label = `seed ${seed} delivery ${section + 1}`;
    assert.equal(course.event, 'clouds', label);
    assert.deepEqual(cloudCourse(section, seed).clouds, event, label);
    // The district does not move it: the game and the scene build the same event.
    assert.deepEqual(cloudCourse(section, seed, undefined, 'night-market').clouds!.clouds, event.clouds, label);
    const legal = legalEventStarts('clouds', section, seed, structuresOf(course), course.elevation);
    assert.ok(legal.includes(event.start), label);
    assert.ok(event.landing <= CLOUD_LAST_TOUCHDOWN, label);
    assert.equal(event.landing, event.start + REACH[event.count], label);
    assert.deepEqual(course.eventSpan, { start: event.start, end: event.landing + CLOUD_RECOVERY }, label);
    for (const other of structuresOf(course)) {
      assert.ok(course.eventSpan.end < other.start || course.eventSpan.start > other.end, label);
    }
    assert.ok(event.count <= seeded(section, seed), label);
    if (event.count < seeded(section, seed)) reduced++;
    counts.set(event.count, (counts.get(event.count) ?? 0) + 1);
  }
  const total = SECTIONS.length * SEEDS.length;
  console.log(`cloud counts ${[...counts].sort().join(' ')}; ${reduced} of ${total} lost a cloud`);
  assert.deepEqual([...counts.keys()].sort(), [3, 4, 5]);
  assert.ok(reduced > 0 && reduced < total * 0.2);
});

test('gaps, heights and shifts stay within the planned ranges', () => {
  for (const seed of SEEDS) for (const count of [3, 4, 5] as CloudCount[]) {
    const event = eventPayload('clouds', seed % 6, seed, 0, count) as CloudEvent;
    const label = `seed ${seed}, ${count} clouds`;
    const { clouds, ramp } = event;
    assert.equal(event.count, count, label);
    assert.equal(clouds.length, count, label);
    assert.equal(event.halfWidth, CLOUD_HALF_WIDTH, label);
    assert.equal(ramp.lip, 54, label);
    assert.equal(ramp.landing, event.landing, label);
    assert.equal(clouds[0].touchdown, 96, label);
    assert.ok(Math.abs(clouds[0].offset) <= 1.5, label);
    assert.ok(Math.abs(event.landing - clouds[count - 1].leave - CLOUD_DROP) < 1e-9, label);
    clouds.forEach((cloud, index) => {
      assert.ok(Math.abs(cloud.leave - cloud.touchdown - CLOUD_ROLL) < 1e-9, label);
      assert.ok(within(cloud.height, 11, 14) && within(cloud.offset, -4, 4), label);
      const last = clouds[index - 1];
      if (!last) return;
      assert.ok(within(cloud.touchdown - last.leave, 24, 34), label);
      assert.ok(Math.abs(cloud.height - last.height) <= 2 + 1e-9, label);
      assert.ok(within(Math.abs(cloud.offset - last.offset), 1.5, 3), label);
    });
  }
});

test('the flight path leaves the lip, peaks at 18 m, rests on each cloud and lands at the end', () => {
  for (const seed of SEEDS.slice(0, 200)) {
    const event = cloudCourse(seed % 4, seed).clouds!;
    const { ramp, clouds, landing } = event;
    const label = `seed ${seed}`;
    assert.equal(cloudPath(event, ramp.lip - 0.01), 0, label);
    assert.equal(cloudPath(event, ramp.lip), ramp.rise, label);
    assert.equal(cloudPath(event, landing), 0, label);
    assert.ok(cloudPath(event, landing - 0.01) < 0.05, label);
    let peak = 0, previous = ramp.rise;
    for (let distance = ramp.lip; distance < landing; distance += 0.05) {
      const height = cloudPath(event, distance);
      // No jumps in the path. The launch is the steepest part.
      assert.ok(Math.abs(height - previous) < 0.1 && height >= 0, `${label} at ${distance}`);
      previous = height;
      if (distance < clouds[0].touchdown) peak = Math.max(peak, height);
    }
    assert.ok(Math.abs(peak - CLOUD_PEAK) < 0.01, label);
    // The launch arc leaves at the ramp's kick.
    const step = 1e-4;
    assert.ok(Math.abs((cloudPath(event, ramp.lip + step) - ramp.rise) / step * ARC_SPEED - ramp.kick) < 0.01, label);
    clouds.forEach((cloud, index) => {
      for (const distance of [cloud.touchdown, cloud.touchdown + 3, cloud.leave - 0.01]) {
        assert.equal(cloudPath(event, distance), cloud.height, label);
      }
      assert.ok(Math.abs(cloudPath(event, cloud.touchdown - 0.001) - cloud.height) < 0.01, label);
      if (!index) return;
      let top = 0;
      for (let d = clouds[index - 1].leave; d < cloud.touchdown; d += 0.05) top = Math.max(top, cloudPath(event, d));
      assert.ok(within(top - cloud.height, 2.5, 9.5), `${label} hop ${index}: ${top - cloud.height}`);
    });
  }
});

test('the ramp spans the road at its lip and is the only ramp or hazard under the event', () => {
  for (const seed of SEEDS.slice(0, 200)) for (const district of DISTRICT_POOL) {
    const course = cloudCourse(seed % 4, seed, undefined, district);
    const { ramp } = course.clouds!;
    const { start, end } = course.eventSpan;
    const label = `seed ${seed} ${district}`;
    assert.equal(ramp.offset, 0, label);
    assert.equal(ramp.halfWidth, course.roadWidth(ramp.lip), label);
    assert.ok(course.ramps.includes(ramp), label);
    assert.ok(course.ramps.every(r => r === ramp || r.lip - r.length > end || (r.landing ?? r.lip) < start), label);
    assert.ok(course.hazards.every(h => h.distance < start || h.distance > end), label);
  }
});

test('a forced start moves the whole event and takes fewer clouds where there is no room', () => {
  for (const seed of SEEDS.slice(0, 200)) {
    const natural = cloudCourse(seed % 4, seed);
    const opening = cloudCourse(seed % 4, seed, 0);
    const { eventSpan } = opening;
    assert.equal(opening.clouds!.start, 0);
    for (const other of structuresOf(opening)) assert.ok(eventSpan.end < other.start, `seed ${seed}`);
    const again = cloudCourse(seed % 4, seed, natural.clouds!.start);
    assert.deepEqual(again.clouds, natural.clouds, `seed ${seed}`);
  }
});

// Rides begin at the event start, past the ordinary road before it, on a course forced to its opening.
function cloudRun(seed: number, speed = TOP_SPEED, section = 0, start = 0) {
  const run = createRun('run', seed);
  const course = cloudCourse(section, seed, start);
  Object.assign(run, {
    section, course, deliveries: section, distance: start, speed, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity),
    ...(speed > TOP_SPEED ? { boost: 30, boostSpeed: speed } : {}),
  });
  return run;
}

const clouds = (run: Run) => run.course.clouds!;
const guided = (run: Run) => eventTarget(run.course, run.distance)?.offset ?? 0;
type Event = { cue: Cue; distance: number; points?: number };

function tick(run: Run, steer: number, events: Event[]) {
  step(run, { steer }, (cue, award) => events.push({ cue, distance: run.distance, points: award?.points }));
}

function ride(run: Run, aim: (run: Run) => number = guided, until = clouds(run).landing + 8, each?: () => void) {
  const events: Event[] = [];
  for (let ticks = 0; ticks < 3600 && run.phase === 'run' && run.distance < until; ticks++) {
    tick(run, clamp((aim(run) - run.offset) * 1.4, -1, 1), events);
    each?.();
  }
  return events;
}

/** Aims clear of cloud `index`, once every cloud before it has been left. */
const missing = (index: number) => (run: Run) => {
  const event = clouds(run);
  if (index && !(run.cloudFlight && run.cloudFlight.cloud >= index)) return guided(run);
  const cloud = event.clouds[index];
  const previous = index ? event.clouds[index - 1].offset : cloud.offset > 0 ? -4 : 4;
  return cloud.offset + Math.sign(previous - cloud.offset) * 4;
};

const cloudCues = (events: Event[]) => events.map(event => event.cue).filter(cue => cue.startsWith('cloud'));
// Five clouds from the start of each opening hill.
const HILLS = OPENING_GRADES.map(grade => {
  const seed = SEEDS.find(seed => {
    const course = cloudCourse(0, seed, 0);
    return course.openingGrade === grade && course.clouds!.count === 5;
  })!;
  return { grade, seed };
});
const SPEEDS = [TOP_SPEED, 48, 56];

test('a guided rider clears every cloud on each hill at cruising and boosted speed', () => {
  for (const { grade, seed } of HILLS) for (const speed of SPEEDS) {
    const run = cloudRun(seed, speed);
    const event = clouds(run);
    const label = `${grade} at ${speed}`;
    let slowest = Infinity;
    const events = ride(run, guided, event.landing + 8, () => {
      const flight = run.cloudFlight;
      if (!flight) return;
      slowest = Math.min(slowest, run.speed);
      assert.equal(run.airHeight, cloudPath(event, run.distance), label);
      if (flight.on) assert.equal(run.airHeight, event.clouds[flight.cloud].height, label);
    });
    assert.deepEqual(cloudCues(events), ['cloudWarning', 'cloudLaunch', ...Array(5).fill('cloudHop'), 'cloudClear'], label);
    assert.ok(!events.some(({ cue }) => cue === 'launch' || cue === 'land' || cue === 'near'), label);
    assert.equal(run.cloudOutcome, 'clear', label);
    assert.equal(run.cloudFlight, undefined, label);
    assert.ok(slowest >= TOP_SPEED, label);
    assert.equal(run.hits, 0, label);
    assert.equal(run.score, CLOUD_CLEAR_POINTS + 5 * CLOUD_HOP_POINTS, label);
    const clear = events.find(({ cue }) => cue === 'cloudClear')!;
    assert.equal(clear.points, CLOUD_CLEAR_POINTS, label);
    assert.ok(clear.distance >= event.landing && clear.distance < event.landing + 1, label);
    // No jump record, order or landing boost, though the landing is drawn.
    assert.deepEqual([run.bestJump, run.airTicks, run.airHeight, run.jumps], [0, 0, 0, 1], label);
    assert.equal(run.touchdown!.seq, run.jumps, label);
    assert.ok(run.speed <= speed === TOP_SPEED ? TURBO_SPEED : SUPER_SPEED, label);
    // The clear is the only turbo earned: the landing adds none of its own.
    assert.deepEqual([run.turboGain!.seq, run.turboGain!.source, run.turboGain!.seconds], [1, 'clear', CLEAR_TURBO], label);
    assert.ok(run.boost <= (speed === TOP_SPEED ? 0 : 30) + CLEAR_TURBO, label);
  }
});

test('missing any cloud costs one wipeout and lands on the cleared road', () => {
  for (const { grade, seed } of HILLS) for (const speed of SPEEDS) for (let index = 0; index < 5; index++) {
    const run = cloudRun(seed, speed);
    const event = clouds(run);
    const label = `${grade} at ${speed}, cloud ${index}`;
    run.score = 1000;
    let ticks = 0, fallFrom = 0;
    const events = ride(run, missing(index), event.landing + 8, () => {
      ticks++;
      if (run.cloudFlight?.fall) fallFrom ||= run.cloudFlight.fall.distance;
      assert.equal(run.crash, undefined, label);
    });
    assert.deepEqual(cloudCues(events), ['cloudWarning', 'cloudLaunch', ...Array(index).fill('cloudHop'), 'cloudMiss'], label);
    assert.equal(run.cloudOutcome, 'miss', label);
    assert.equal(run.cloudFlight, undefined, label);
    assert.equal(run.hits, 1, label);
    assert.equal(run.contact, 'cloud', label);
    assert.equal(run.score, 1000 - 75 + index * CLOUD_HOP_POINTS, label);
    assert.ok(Math.abs(run.elapsed - ticks * STEP - WIPEOUT_PENALTY) < 1e-9, label);
    assert.ok(!events.some(({ cue }) => cue === 'hit' || cue === 'traffic' || cue === 'land'), label);
    const miss = events.find(({ cue }) => cue === 'cloudMiss')!;
    assert.ok(miss.distance >= event.clouds[index].touchdown && miss.distance <= event.clouds[index].leave + 1, label);
    // The fall follows distance, so it ends inside the cleared stretch.
    assert.ok(fallFrom + 38 < run.course.eventSpan.end, label);
    assert.equal(run.airHeight, 0, label);
  }
});

test('the fall covers the same road at any speed', () => {
  const landed = [13, TOP_SPEED, 56].map(speed => {
    const run = cloudRun(HILLS[0].seed, TOP_SPEED);
    const events = ride(run, missing(2), clouds(run).clouds[2].touchdown);
    while (!run.cloudFlight?.fall) tick(run, clamp((missing(2)(run) - run.offset) * 1.4, -1, 1), events);
    const { distance, height } = run.cloudFlight.fall!;
    Object.assign(run, { speed, boost: speed > TOP_SPEED ? 30 : 0, boostSpeed: speed });
    while (run.cloudFlight) tick(run, 0, events);
    assert.equal(run.hits, 1);
    return run.distance - distance - ARC_SPEED * Math.sqrt(2 * height / 20);
  });
  for (const over of landed) assert.ok(over >= 0 && over < 1, `${over}`);
});

test('the road edge only clamps in flight, and after the drop until the rider is clear of it', () => {
  for (const side of [-1, 1]) {
    const run = cloudRun(HILLS[1].seed);
    const events = ride(run, r => (r.distance < clouds(r).ramp.lip ? 0 : side * 20), clouds(run).landing + 8);
    assert.deepEqual(cloudCues(events), ['cloudWarning', 'cloudLaunch', 'cloudMiss']);
    assert.equal(run.hits, 1, 'no second crash on landing');
    assert.ok(Math.abs(Math.abs(run.offset) - (run.course.roadWidth(run.distance) - 0.55)) < 0.1);
    ride(run, () => 0, run.distance + 12);
    assert.equal(run.cloudCurb, false);
    ride(run, () => side * 20, run.distance + 20);
    assert.equal(run.hits, 2);
  }
});

test('a rider arriving airborne or slowly is launched and can still clear', () => {
  const { seed } = HILLS[2];
  const airborne = cloudRun(seed);
  ride(airborne, guided, clouds(airborne).ramp.lip - 2);
  Object.assign(airborne, { airHeight: 7, airVelocity: 4, peakHeight: 7, countingJump: true });
  const events = ride(airborne);
  assert.equal(airborne.cloudOutcome, 'clear');
  assert.ok(events.some(({ cue }) => cue === 'cloudLaunch'));
  assert.deepEqual([airborne.jumps, airborne.bestJump], [1, 0]);

  const slow = cloudRun(seed, 13);
  ride(slow);
  assert.equal(slow.cloudOutcome, 'clear');
});

test('a cloud landing pays flat points and refreshes the streak without raising it', () => {
  const run = cloudRun(HILLS[0].seed);
  ride(run, guided, clouds(run).clouds[0].touchdown - 2);
  Object.assign(run, { comboCount: 4, comboTicks: 30, score: 0 });
  ride(run, guided, clouds(run).clouds[0].leave);
  assert.equal(run.score, CLOUD_HOP_POINTS);
  assert.equal(run.comboCount, 4);
  assert.ok(run.comboTicks > COMBO_TICKS - 12);
});

test('time can run out in the air, and a retry starts clean', () => {
  for (const miss of [false, true]) {
    const run = cloudRun(HILLS[0].seed);
    const aim = miss ? missing(1) : guided;
    ride(run, aim, clouds(run).clouds[0].leave);
    run.elapsed = deliveryLimit(0) - (miss ? WIPEOUT_PENALTY : 0.3);
    const events = ride(run, aim);
    assert.equal(run.phase, 'timeout');
    assert.ok(run.airHeight > 0);
    assert.equal(run.cloudOutcome, miss ? 'miss' : undefined);
    assert.ok(events.some(({ cue }) => cue === 'timeout') && !events.some(({ cue }) => cue === 'cloudClear'));
    const retry = retryRun(run, run.course.seed);
    assert.deepEqual([retry.cloudOutcome, retry.cloudFlight, retry.cloudCurb, retry.airHeight], [undefined, undefined, undefined, 0]);
  }
});

test('a clean route delivers after the clouds, and the next course starts fresh', () => {
  for (const section of [0, 2]) {
    let run!: Run;
    const seed = findSeed(seed => {
      run = cloudRun(seed, 0, section, cloudCourse(section, seed).clouds!.start);
      run.distance = 0;
      drive(run, false);
      return run.phase === 'delivery' && run.hits === 0 && run.cloudOutcome === 'clear';
    }, { preferred: section ? 1 : 0 });
    assert.notEqual(seed, undefined, `delivery ${section + 1}`);
    for (let frame = 0; frame < 900 && run.section === section; frame++) step(run, { steer: 0 }, () => {});
    assert.equal(run.section, section + 1);
    assert.deepEqual([run.cloudOutcome, run.cloudFlight, run.cloudCurb], [undefined, undefined, false]);
  }
});

test('guidance points at the next cloud until the final drop', () => {
  for (const seed of SEEDS.slice(0, 20)) {
    const course = cloudCourse(seed % 3, seed);
    const { start, clouds: list } = course.clouds!;
    assert.equal(eventTarget(course, start - 1), undefined);
    let from = start;
    for (const cloud of list) {
      for (const distance of [from, cloud.leave - 0.01]) {
        assert.deepEqual(eventTarget(course, distance), { offset: cloud.offset, jump: true }, `seed ${seed}`);
      }
      from = cloud.leave;
    }
    assert.equal(eventTarget(course, from), undefined);
  }
});

test('steering alone clears seeded layouts of every length, cruising and fully boosted', () => {
  const counts = new Set<number>();
  for (const seed of SEEDS.slice(0, 60)) for (const speed of [TOP_SPEED, 56]) {
    const section = seed % 4;
    const run = cloudRun(seed, speed, section, cloudCourse(section, seed).clouds!.start);
    counts.add(clouds(run).count);
    ride(run);
    assert.equal(run.cloudOutcome, 'clear', `seed ${seed} at ${speed}`);
  }
  assert.equal(counts.size, 3);
});
