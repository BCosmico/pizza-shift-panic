import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, deliveryLimit, retryRun, step, TOP_SPEED, TRAIN_BEAT, TRAIN_CLEAR_POINTS, WIPEOUT_PENALTY } from '../src/game.ts';
import { drive } from './order-driver.ts';
import type { Award, Cue, Run } from '../src/game.ts';
import { clamp, eventTarget, makeCourse, STEP } from '../src/stage.ts';

const trainCourse = (section: number, seed: number, start = 0) => makeCourse(section, seed, undefined, 'train', start);

function seedForSide(side: 1 | -1) {
  for (let seed = 0; seed <= 100; seed++) if (trainCourse(0, seed).train!.side === side) return seed;
  throw new Error(`no seed for side ${side}`);
}

function trainRun(section: number, seed: number, start = 0, speed = TOP_SPEED) {
  const run = createRun('run', seed);
  const course = trainCourse(section, seed, start);
  Object.assign(run, {
    section, course, deliveries: section, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity), speed,
    // The rides here test the event, so they begin where it does, past the ordinary road before it.
    distance: start,
  });
  return run;
}

function ride(run: Run, aim: (run: Run) => number, until: number) {
  const events: { cue: Cue; award?: Award; distance: number; height: number }[] = [];
  let ticks = 0;
  while (run.phase === 'run' && run.distance <= until && ticks++ < 60 * 60) {
    step(run, { steer: clamp((aim(run) - run.offset) * 1.4, -1, 1) }, (cue, award) => {
      events.push({ cue, award, distance: run.distance, height: run.airHeight });
    });
  }
  return { cues: events.map(event => event.cue), events };
}

const train = (run: Run) => run.course.train!;
const guided = (run: Run) => eventTarget(run.course, run.distance)?.offset ?? 0;
const trainCues = (cues: Cue[]) => cues.filter(cue => cue.startsWith('train'));

// Whole-route drives need a seed whose ordinary road the simple driver also gets through.
function cleanRoute(side: 1 | -1, section: number, start: number) {
  for (let seed = 0; seed <= 400; seed++) {
    if (trainCourse(section, seed, start).train!.side !== side) continue;
    const run = Object.assign(trainRun(section, seed, start, 0), { distance: 0 });
    const { left } = drive(run, false);
    if (run.phase === 'delivery' && run.hits === 0) return { run, left };
  }
  throw new Error(`no clean route for side ${side}, delivery ${section + 1}, start ${start}`);
}

for (const side of [1, -1] as const) {
  const seed = seedForSide(side);

  for (const [section, start] of [[0, 0], [3, 300]] as const) {
    for (const edge of [-1, 0, 1]) {
      test(`side ${side}, start ${start}: the ramp at edge ${edge} clears the train with one award`, () => {
        for (const speed of [13, TOP_SPEED, 56]) {
          const run = trainRun(section, seed, start, speed);
          if (speed > TOP_SPEED) Object.assign(run, { boost: 10, boostSpeed: speed });
          const aim = train(run).ramp.offset + edge * (train(run).ramp.halfWidth - 0.15);
          const { cues, events } = ride(run, r => (r.distance < train(r).ramp.lip ? aim : train(r).ramp.offset), start + 200);
          assert.equal(run.trainOutcome, 'clear', `speed ${speed}`);
          assert.equal(run.hits, 0);
          assert.deepEqual(trainCues(cues), ['trainWarning', 'trainHorn', 'trainClear']);
          assert.equal(run.collapseOutcome, undefined);
          assert.ok(!cues.some(cue => cue === 'perfect' || cue === 'escape' || cue === 'land'));
          assert.equal(cues.filter(cue => cue === 'near').length, 0, 'the jump over the train is no close call');
          const clear = events.find(event => event.cue === 'trainClear')!;
          assert.ok(clear.award!.base > TRAIN_CLEAR_POINTS, 'the landing rides the clear');
          assert.ok(Math.abs(clear.distance - train(run).landing) < 2, `landed at ${clear.distance}`);
          assert.equal(run.jumps, 1);
        }
      });
    }
  }

  test(`side ${side}: a missed ramp is exactly one hit, then recovery past the rails`, () => {
    for (const offset of [0, side * 3.6, side * 6, -side * 1]) {
      const run = trainRun(0, seed);
      const before = run.elapsed;
      const { cues } = ride(run, () => offset, train(run).gate - 1);
      while (!run.trainOutcome) cues.push(...ride(run, () => offset, run.distance).cues);
      // The hit plays in view: the rider waits short of the rails while the clock keeps running.
      assert.equal(run.trainBeat, 0);
      const held = { distance: run.distance, offset: run.offset, elapsed: run.elapsed };
      assert.ok(held.distance <= train(run).gate, `held at ${held.distance}`);
      let ticks = 0;
      while (run.trainBeat !== undefined) {
        assert.deepEqual([run.distance, run.offset], [held.distance, held.offset]);
        step(run, { steer: 1 }, cue => cues.push(cue));
        ticks++;
      }
      assert.ok(Math.abs(ticks * STEP - TRAIN_BEAT) <= STEP, `beat of ${ticks} ticks`);
      assert.ok(Math.abs(run.elapsed - held.elapsed - ticks * STEP) < 1e-9);
      assert.equal(run.trainOutcome, 'hit', `offset ${offset}`);
      assert.equal(run.hits, 1);
      assert.equal(run.contact, 'train');
      assert.ok(run.crash && Math.abs(run.crash.distance - train(run).gate) < 1, 'pieces stay at the gate');
      assert.ok(run.elapsed - before > WIPEOUT_PENALTY);
      assert.ok(run.distance >= train(run).recover);
      assert.deepEqual([run.offset, run.lateral, run.airHeight], [0, 0, 0]);
      assert.equal(cues.filter(cue => cue === 'trainHit').length, 1);
      const after = ride(run, () => 0, train(run).landing + 30);
      assert.equal(run.hits, 1);
      assert.deepEqual(trainCues([...cues, ...after.cues]), ['trainWarning', 'trainHorn', 'trainHit']);
    }
  });

  test(`side ${side}: a low flight into a wagon is one hit and no clear`, () => {
    const run = trainRun(0, seed);
    ride(run, guided, train(run).crossing - 4);
    Object.assign(run, { airHeight: 0.8, airVelocity: 0 });
    const { cues } = ride(run, guided, train(run).landing + 30);
    assert.equal(run.trainOutcome, 'hit');
    assert.equal(run.hits, 1);
    assert.deepEqual(trainCues(cues), ['trainHit']);
  });

  test(`side ${side}: guided steering delivers, and the next course starts clean`, () => {
    for (const [section, start] of [[0, 0], [2, 420]] as const) {
      const { run, left } = cleanRoute(side, section, start);
      assert.equal(run.trainOutcome, 'clear', `start ${start}`);
      assert.equal(run.phase, 'delivery');
      assert.equal(run.hits, 0);
      assert.ok(left > 0);
      const cues: Cue[] = [];
      for (let frame = 0; frame < 900 && run.section === section; frame++) step(run, { steer: 0 }, cue => cues.push(cue));
      assert.equal(run.section, section + 1);
      assert.equal(run.trainOutcome, undefined);
      assert.deepEqual(trainCues(cues), []);
    }
  });
}

test('time running out during the hit beat ends the run where it waits', () => {
  const run = trainRun(0, 1);
  ride(run, () => 0, train(run).gate - 1);
  while (!run.trainOutcome) ride(run, () => 0, run.distance);
  run.elapsed = deliveryLimit(run.section);
  const cues: Cue[] = [];
  step(run, { steer: 0 }, cue => cues.push(cue));
  assert.equal(run.phase, 'timeout');
  assert.ok(run.distance <= train(run).gate);
  assert.deepEqual(cues, ['timeout']);
});

test('a retry after timing out during the hit beat starts clean on the same route', () => {
  const run = trainRun(0, 1);
  ride(run, () => 0, train(run).gate - 1);
  while (!run.trainOutcome) ride(run, () => 0, run.distance);
  run.elapsed = deliveryLimit(run.section);
  step(run, { steer: 0 }, () => {});
  assert.equal(run.phase, 'timeout');
  const retry = retryRun(run, run.course.seed);
  assert.equal(retry.trainOutcome, undefined);
  assert.equal(retry.trainBeat, undefined);
  assert.equal(retry.hits, 0);
  assert.equal(retry.distance, 0);
});

test('time running out in the air ends the run without a train result', () => {
  const run = trainRun(0, 1);
  ride(run, guided, train(run).ramp.lip + 5);
  assert.ok(run.airHeight > 0);
  run.elapsed = deliveryLimit(run.section);
  const { cues } = ride(run, guided, 400);
  assert.equal(run.phase, 'timeout');
  assert.equal(run.trainOutcome, undefined);
  assert.deepEqual(cues, ['timeout']);
});

test('a gate hit just after another wipeout still costs a wipeout and sounds', () => {
  const run = trainRun(0, seedForSide(1));
  Object.assign(run, { distance: train(run).gate - 1, offset: 0, impact: 0.5, hits: 1 });
  const { cues } = ride(run, () => 0, train(run).gate);
  assert.equal(run.trainOutcome, 'hit');
  assert.equal(run.hits, 2);
  assert.equal(run.crash!.distance >= train(run).gate - 1, true);
  assert.deepEqual(trainCues(cues).filter(cue => cue === 'trainHit'), ['trainHit']);
});
