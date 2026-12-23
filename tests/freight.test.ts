import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun as startRun, retryRun, step, TOP_SPEED, WIPEOUT_PENALTY, type Cue } from '../src/game.ts';
import { DISTRICTS, districtFor, freightPose, FREIGHT_SETTLE, makeCourse, MEGA_EVENTS, TRACK_END, setEventStart } from '../src/stage.ts';
import { createSession, frameBudget } from '../src/session.ts';
import { CLASSIC_SEED, eventsOf, seedWithEvent } from './seeds.ts';

// Hand-picked seeds assume the event sits in the opening; pin it there for this file.
setEventStart(0);

// Unseeded runs use the classic truck opening so the scenarios below see the same course.
const createRun = (phase: Parameters<typeof startRun>[0] = 'menu', seed = CLASSIC_SEED) => startRun(phase, seed);

const FREIGHT_OF = { downtown: 'gates', 'port-electric': 'cargo', 'night-market': 'squeeze', 'beach-boulevard': 'pullout' } as const;

test('seeded freight follows the district without changing the opening schedule or connector', () => {
  assert.equal(makeCourse(0).freight, undefined);
  for (let section = 1; section <= 6; section++) {
    for (const seed of [0, 1, 1250, 0xffffffff]) {
      const course = makeCourse(section, seed);
      const id = districtFor(section, seed);
      assert.equal(course.districtId, id);
      assert.equal(course.district, DISTRICTS.find(district => district.id === id)!.name);
      assert.deepEqual(eventsOf(course), [course.event]);
      const event = course.freight!;
      assert.equal(event.kind, FREIGHT_OF[id as keyof typeof FREIGHT_OF]);
      assert.deepEqual(event, makeCourse(section, seed).freight);
      assert.equal(course.center(TRACK_END), course.center(TRACK_END - 20));
      assert.equal(course.elevation(0), course.elevation(20));
      assert.ok(course.hazards.every(h => h.distance < event.warning || h.distance > event.distance + 30));
      assert.notDeepEqual(freightPose(event, event.warning), freightPose(event, event.distance));
      assert.deepEqual(freightPose(event, FREIGHT_SETTLE), freightPose(event, event.distance));
    }
  }
});

for (const [section, district] of [[1, 'port-electric'], [2, 'downtown']] as const) {
  test('delivery ' + (section + 1) + ' ' + district + ' warns once, rewards the safe path and recovers after contact', () => {
    for (const safe of [true, false]) {
      const run = createRun('run', 1250);
      const course = makeCourse(section, run.course.seed, district);
      const event = course.freight!;
      Object.assign(run, { section, deliveries: section, course, distance: event.warning - 1, speed: TOP_SPEED,
        offset: safe ? event.target : event.panels[0].offset, hazardAges: course.hazards.map(() => -1),
        hazardGaps: course.hazards.map(() => Infinity), truckOutcome: 'clear' });
      const cues: Cue[] = [];
      while (run.distance < event.distance + 10 && run.phase === 'run') step(run, { steer: 0 }, cue => cues.push(cue));
      assert.deepEqual(cues.filter(c => c.startsWith('freight')), ['freightWarning', safe ? 'freightClear' : 'freightHit']);
      assert.equal(run.hits, safe ? 0 : 1);
      assert.equal(run.score, safe ? 300 : 0);
      assert.ok(Math.abs(run.elapsed - run.totalTime - run.hits * WIPEOUT_PENALTY) < .001);
      assert.equal(run.phase, 'run');
      assert.equal(retryRun(run, 1250, true).freightOutcome, undefined);
    }
  });
}

test('airborne scooter clears a drum above its lid and contacts it below', () => {
  for (const height of [1.5, 1.8]) {
    const run = createRun('run');
    run.course = { ...run.course, truck: undefined, hazards: [{ kind: 'barrels', distance: 45, offset: 0, width: 1, length: 1 }] };
    run.distance = 44;
    run.airHeight = height;
    run.speed = TOP_SPEED;
    step(run, { steer: 0 }, () => {});
    assert.equal(run.hits, height < 1.65 ? 1 : 0);
    if (run.hits) assert.equal(run.contact, 'barrels');
  }
});

test('session report excludes hidden time and separates restart, timeout and retry', () => {
  let ms = 0;
  const session = createSession('test', true, () => ms);
  const run = createRun('run', seedWithEvent('truck'));
  session.device('keyboard');
  session.start(run, 'menu', false);
  session.cue(run, 'go');
  session.frame(run, 1, 20);
  session.frame(run, 1, 40);
  ms = 200;
  session.riding(false);
  ms = 9200;
  session.riding(true);
  ms += 300;
  session.start(run, 'run', false);
  session.cue(run, 'go');
  run.hits++;
  session.cue(run, 'hit');
  ms += 500;
  session.cue(run, 'timeout');
  session.start(run, 'timeout', false);
  const report = session.report();
  assert.equal(report.activeMs, 1000);
  assert.equal(report.attempts, 3);
  assert.equal(report.segments.truck.slow, 1);
  assert.deepEqual(report.events.map(e => (e as { name: string }).name),
    ['entry', 'start', 'go', 'steer', 'restart', 'go', 'wipeout', 'hit', 'timeout', 'retry']);
});

test('resolution responds to sustained slow frames and ignores isolated stalls', () => {
  const slow = frameBudget();
  assert.equal(slow(500), false);
  for (let i = 0; i < 40; i++) assert.equal(slow(50), false);
  for (let i = 0; i < 100; i++) assert.equal(slow(20), false);
  for (let i = 0; i < 79; i++) assert.equal(slow(50), false);
  assert.equal(slow(50), true);
});

test('market alley safely bypasses both settled panels at high speed', () => {
  for (const section of [1, 2]) {
    const run = createRun('run', 1250);
    for (const district of ['downtown', 'port-electric', 'night-market'] as const) {
    const course = makeCourse(section, 1250, district);
    assert.ok(course.alley);
    Object.assign(run, { section, deliveries: section, course, distance: 396, offset: 10.5, speed: 52,
      boost: 1, boostSpeed: 52, hazardAges: course.hazards.map(() => -1),
      hazardGaps: course.hazards.map(() => Infinity), truckOutcome: 'clear' });
    for (let frame = 0; frame < 42; frame++) step(run, { steer: 0 }, () => {});
    assert.equal(run.freightOutcome, 'clear');
    assert.equal(run.hits, 0);
    assert.equal(run.score, 300, district);
    }
  }
});

test('a session records one shortcut per delivery, even on the connector', () => {
  const session = createSession('test', true, () => 0);
  const run = createRun('run');
  session.start(run, 'menu', false);
  run.alley = true;
  session.frame(run, 1, 20);
  run.deliveries++;
  session.cue(run, 'deliver');
  session.frame(run, 0, 20);
  run.section++;
  session.frame(run, 0, 20);
  assert.equal(session.report().events.filter(e => (e as { name: string }).name === 'alley').length, 2);
});

test('a jump can clear the low barricade wing while the center sign still blocks it', () => {
  for (const offset of [0, 2.5]) {
    const run = createRun('run');
    run.course = { ...run.course, truck: undefined, hazards: [{ kind: 'barricade', distance: 45, offset: 0, width: 4, length: 2 }] };
    Object.assign(run, { distance: 44, offset, airHeight: 1.6, speed: TOP_SPEED });
    step(run, { steer: 0 }, () => {});
    assert.equal(run.hits, offset ? 0 : 1);
  }
});

test('both edges of the mint guide stay clear through bends at every contact depth', () => {
  for (const district of ['downtown', 'port-electric'] as const) {
    for (let seed = 0; seed < 512; seed++) {
      const section = 1 + seed % 2;
      const course = makeCourse(section, seed, district);
      const event = course.freight!;
      for (const panel of event.panels) {
        const extent = panel.depth / 2 + .75;
        for (const depth of [-extent, 0, extent]) {
          const bend = course.center(event.distance + depth) - course.center(event.distance);
          for (const edge of [-1.8, 1.8]) {
            assert.ok(Math.abs(event.target + edge + bend - panel.offset) >= panel.width / 2 + .52,
              'section ' + section + ', seed ' + seed + ', depth ' + depth + ', guide edge ' + edge);
          }
        }
      }
    }
  }
});
