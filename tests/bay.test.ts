import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BEAT_CATCH, BEAT_END, BEAT_SKIP_MIN, BEAT_SWEEP_IN, BEAT_SWEEP_OUT, BEAT_TALLY_END, BEAT_TALLY_START, BEAT_THROW,
  createRun, DELIVERY_CUT, deliveryTally, MISSED_DELIVERY_PENALTY, TURBO_SPEED, step, TOP_SPEED,
} from '../src/game.ts';
import type { Cue, Run } from '../src/game.ts';
import {
  BAY_MISS_DISTANCE, BAY_SCORE_END, BAY_SCORE_START, bayPadExtent, clamp, DELIVERY_END, DELIVERY_HALF_WIDTH,
  DELIVERY_START, makeCourse, STEP, TRACK_END,
} from '../src/stage.ts';

const silence = () => {};
const advance = (run: Run, seconds: number, steer = 0, emit: (cue: Cue) => void = silence) => {
  for (let frame = 0; frame < Math.ceil(seconds / STEP); frame++) step(run, { steer }, emit);
};

function bayRun(distance: number, offsetFromBay = 0, speed = TOP_SPEED) {
  const run = createRun('run');
  run.distance = distance;
  run.offset = run.course.deliveryOffset + offsetFromBay;
  run.speed = speed;
  run.elapsed = 10;
  return run;
}

test('the scoring range is about 46 m, ends before the miss reset, and the gauge anchors did not move', () => {
  assert.equal(BAY_SCORE_START, 928);
  assert.equal(BAY_SCORE_END, 974);
  assert.equal(BAY_SCORE_END - BAY_SCORE_START, 46);
  assert.equal(BAY_MISS_DISTANCE, BAY_SCORE_END + 22);
  assert.ok(BAY_MISS_DISTANCE < TRACK_END, 'the reset fires before the next section connector');
  assert.equal(DELIVERY_START, 940, 'the gauge maximum and "m remaining" anchor are unchanged');
  assert.equal(DELIVERY_END, 954);
});

// The rider moves during the step that scores, so scoring follows the distance reached by the end of that step.
function scoresAfterStep(from: number, course = makeCourse(0, 3), offsetFromBay = DELIVERY_HALF_WIDTH) {
  const run = createRun('run', course.seed);
  Object.assign(run, { course, hazardAges: course.hazards.map(() => -1), hazardGaps: course.hazards.map(() => Infinity) });
  run.distance = from;
  run.offset = course.deliveryOffset + offsetFromBay;
  run.speed = TOP_SPEED;
  step(run, { steer: 0 }, silence);
  return { delivered: run.phase === 'delivery', distance: run.distance };
}

test('the drawn gold pad takes its extent from the scoring constants and the bay centre', () => {
  for (const section of [0, 1, 7]) {
    const course = makeCourse(section, 3);
    const pad = bayPadExtent(course);
    assert.equal(pad.start, BAY_SCORE_START);
    assert.equal(pad.end, BAY_SCORE_END);
    assert.equal(pad.length, BAY_SCORE_END - BAY_SCORE_START);
    assert.equal(pad.offset, course.deliveryOffset);
    assert.equal(pad.halfWidth, DELIVERY_HALF_WIDTH);
    // Sweep fine steps across both ends: a rider scores exactly when the step ends on the drawn pad, and
    // the pad edge is where the outcome flips (the lateral edge of the pad is also the scoring edge).
    let flips = 0, previous: boolean | undefined;
    for (let from = pad.start - 2; from < pad.end + 2; from += 0.05) {
      const { delivered, distance } = scoresAfterStep(from, course);
      assert.equal(delivered, distance >= pad.start && distance <= pad.end, `section ${section} from ${from.toFixed(2)} to ${distance.toFixed(2)}`);
      if (previous !== undefined && previous !== delivered) flips++;
      previous = delivered;
    }
    assert.equal(flips, 2, 'one entry edge and one exit edge');
    assert.equal(scoresAfterStep(pad.start + 5, course, pad.halfWidth + 0.05).delivered, false, 'wider than the pad');
  }
});

test('landing at the new start, the new end and just past it', () => {
  const atStart = scoresAfterStep(BAY_SCORE_START - 0.3);
  assert.ok(atStart.distance >= BAY_SCORE_START && atStart.distance < BAY_SCORE_START + 0.5);
  assert.equal(atStart.delivered, true);
  const atEnd = scoresAfterStep(BAY_SCORE_END - 0.7);
  assert.ok(atEnd.distance <= BAY_SCORE_END);
  assert.equal(atEnd.delivered, true);
  const justPast = scoresAfterStep(BAY_SCORE_END - 0.4);
  assert.ok(justPast.distance > BAY_SCORE_END);
  assert.equal(justPast.delivered, false, 'past the pad it is not a delivery');
  assert.equal(scoresAfterStep(BAY_SCORE_START - 1.5).delivered, false);
});

test('braking from the last scoring metre at boost speed stops short of the connector', () => {
  const run = bayRun(BAY_SCORE_END - 1.5, 0, TURBO_SPEED + 8);
  step(run, { steer: 0 }, silence);
  assert.equal(run.phase, 'delivery');
  advance(run, BEAT_END - 0.05);
  assert.ok(run.distance > BAY_SCORE_END - 1.5 && run.distance < TRACK_END - 1, `stopped at ${run.distance}`);
});

test('an overshoot past the pad is a miss at BAY_MISS_DISTANCE: reset to the checkpoint and a 6 s penalty', () => {
  const run = bayRun(BAY_SCORE_END - 2, 6);
  run.checkpoint = 900;
  const elapsed = run.elapsed;
  let recovered = 0, inWindow = 0, last = run.distance;
  for (let frame = 0; frame < 60 * 3 && !recovered; frame++) {
    const before = run.distance;
    step(run, { steer: 0 }, (cue) => { if (cue === 'recovery') recovered = before; });
    if (run.distance > BAY_SCORE_END && run.distance < BAY_MISS_DISTANCE) inWindow++;
    last = before;
  }
  assert.ok(last > 0 && inWindow > 10, 'the overshoot window is long enough to read the hint');
  assert.equal(run.phase, 'run');
  assert.equal(run.deliveries, 0);
  assert.equal(run.distance, 900);
  assert.ok(recovered <= BAY_MISS_DISTANCE && recovered > BAY_MISS_DISTANCE - 1, `reset after passing ${recovered}`);
  assert.ok(run.elapsed >= elapsed + MISSED_DELIVERY_PENALTY, 'time penalty applied');
});

test('a normal landing falls inside the zone with margin on bay-jump sections (seed sweep)', () => {
  const speeds = [TOP_SPEED, TURBO_SPEED, 52];
  let min = Infinity, max = -Infinity, count = 0;
  for (let seed = 0; seed < 200; seed++) {
    for (const section of [0, 1, 2, 3]) {
      const course = makeCourse(section, seed);
      const ramp = course.jumps.delivery;
      if (!ramp) continue;
      for (const speed of speeds) {
        const run = createRun('run', seed);
        Object.assign(run, { course, section, deliveries: section, hazardAges: course.hazards.map(() => -1), hazardGaps: course.hazards.map(() => Infinity) });
        run.distance = ramp.lip - 0.3;
        run.offset = ramp.offset;
        run.speed = speed;
        run.boost = speed > TOP_SPEED ? 1 : 0;
        run.boostSpeed = speed;
        let landing = 0;
        for (let frame = 0; frame < 120 && run.phase === 'run'; frame++) {
          step(run, { steer: clamp((course.deliveryOffset - run.offset) * 1.4, -1, 1) }, (cue) => { if (cue === 'land') landing = run.distance; });
        }
        assert.equal(run.phase, 'delivery', `seed ${seed} section ${section} speed ${speed}: ended in ${run.phase} at ${run.distance}`);
        assert.ok(landing >= BAY_SCORE_START + 8 && landing <= BAY_SCORE_END - 8,
          `seed ${seed} section ${section} speed ${speed}: landed at ${landing}`);
        min = Math.min(min, landing);
        max = Math.max(max, landing);
        count++;
      }
    }
  }
  assert.ok(count > 100);
  console.log(`bay-jump landings over ${count} runs: min ${min.toFixed(1)} (margin ${(min - BAY_SCORE_START).toFixed(1)}), `
    + `max ${max.toFixed(1)} (margin ${(BAY_SCORE_END - max).toFixed(1)})`);
});

test('street-bay and other road finishes line up inside the zone with margin (seed sweep)', () => {
  let min = Infinity, max = -Infinity, count = 0;
  for (let seed = 0; seed < 200; seed++) {
    for (const section of [0, 1]) {
      const course = makeCourse(section, seed);
      if (course.sections.finish !== 'street-bay') continue;
      for (const speed of [TOP_SPEED, TURBO_SPEED, 52]) {
        const run = createRun('run', seed);
        Object.assign(run, { course, section, deliveries: section, hazardAges: course.hazards.map(() => -1), hazardGaps: course.hazards.map(() => Infinity) });
        run.distance = 880;
        run.offset = course.deliveryOffset * 0.5;
        run.speed = speed;
        run.boost = speed > TOP_SPEED ? 3 : 0;
        run.boostSpeed = speed;
        for (let frame = 0; frame < 240 && run.phase === 'run'; frame++) {
          step(run, { steer: clamp((course.deliveryOffset - run.offset) * 1.4, -1, 1) }, silence);
        }
        assert.equal(run.phase, 'delivery', `seed ${seed} section ${section} speed ${speed}`);
        min = Math.min(min, run.distance);
        max = Math.max(max, run.distance);
        count++;
      }
    }
  }
  assert.ok(count > 50);
  console.log(`street-bay deliveries over ${count} runs: first scoring metre ${min.toFixed(1)}..${max.toFixed(1)} `
    + `(the pad runs ${BAY_SCORE_START}-${BAY_SCORE_END})`);
});

// ---- Delivery beat ----

function deliver() {
  const run = bayRun(BAY_SCORE_START + 1);
  run.elapsed = 5;
  run.totalTime = 5;
  step(run, { steer: 0 }, silence);
  assert.equal(run.phase, 'delivery');
  assert.ok(Math.floor(run.score) > 0);
  return run;
}

test('the beat timeline is ordered, about 3 s, and the tally finishes before control returns', () => {
  assert.ok(BEAT_THROW < BEAT_CATCH && BEAT_CATCH <= BEAT_TALLY_START);
  assert.ok(BEAT_SKIP_MIN <= BEAT_CATCH);
  assert.ok(BEAT_TALLY_START < BEAT_TALLY_END && BEAT_TALLY_END < BEAT_END);
  assert.equal(DELIVERY_CUT, BEAT_END);
  assert.ok(DELIVERY_CUT >= BEAT_TALLY_END);
  assert.ok(DELIVERY_CUT >= 2.5 && DELIVERY_CUT <= 3.2, `beat is ${DELIVERY_CUT} s`);
  assert.ok(BEAT_SWEEP_IN + BEAT_SWEEP_OUT < DELIVERY_CUT, 'the camera reaches and leaves its hero frame inside the beat');
});

test('the delivery phase lasts DELIVERY_CUT simulated seconds and the rider is stopped before the catch', () => {
  for (const speed of [TOP_SPEED, TURBO_SPEED]) {
    const run = bayRun(BAY_SCORE_START + 1, 0, speed);
    step(run, { steer: 0 }, silence);
    let frames = 0, stopped = 0;
    while (run.phase === 'delivery' && frames < 600) {
      step(run, { steer: 0 }, silence);
      frames++;
      if (!stopped && run.speed === 0) stopped = frames * STEP;
    }
    assert.ok(Math.abs(frames * STEP - DELIVERY_CUT) <= 2 * STEP, `phase length ${frames * STEP}`);
    assert.ok(stopped > 0 && stopped <= 0.85, `stopped after ${stopped} s from ${speed} m/s`);
    console.log(`beat: ${(frames * STEP).toFixed(2)} s simulated, stopped after ${stopped.toFixed(2)} s from ${speed} m/s`);
  }
});

test('the tally counts from BEAT_TALLY_START to BEAT_TALLY_END and finishes before control returns', () => {
  const run = deliver();
  const timePoints = deliveryTally(run).timePoints;
  assert.ok(timePoints > 0);
  advance(run, BEAT_TALLY_START - 0.05);
  assert.equal(deliveryTally(run).counted, 0);
  advance(run, 0.05 + (BEAT_TALLY_END - BEAT_TALLY_START) / 2);
  const half = deliveryTally(run).counted;
  assert.ok(half > 0 && half < timePoints);
  advance(run, (BEAT_TALLY_END - BEAT_TALLY_START) / 2 + 0.05);
  assert.equal(deliveryTally(run).counted, timePoints);
  assert.equal(deliveryTally(run).total, Math.floor(run.score));
});

test('steering after BEAT_SKIP_MIN snaps the tally to its final value without changing the score', () => {
  const early = deliver();
  advance(early, BEAT_SKIP_MIN - 0.1, 1);
  assert.equal(early.tallySkipped, false, 'steering before the minimum is ignored so the catch is seen');
  const run = deliver();
  const score = run.score;
  const timePoints = deliveryTally(run).timePoints;
  advance(run, BEAT_SKIP_MIN + 0.02, 0);
  assert.equal(deliveryTally(run).counted, 0);
  advance(run, 0.1, 0.1);
  assert.equal(run.tallySkipped, false, 'a drifting stick is not a skip');
  advance(run, 0.05, 1);
  assert.equal(run.tallySkipped, true);
  const tally = deliveryTally(run);
  assert.equal(tally.counted, timePoints);
  assert.equal(tally.total, Math.floor(score));
  assert.equal(run.score, score);
  assert.equal(run.phase, 'delivery', 'skipping the count does not end the beat early');
  advance(run, DELIVERY_CUT);
  assert.equal(run.phase, 'run');
  assert.equal(run.score, score);
});

test('steering held from the approach never skips: a fresh press is needed', () => {
  const run = deliver();
  advance(run, BEAT_SKIP_MIN + 0.5, 1);
  assert.equal(run.tallySkipped, false);
  advance(run, 0.05, 0);
  advance(run, 0.05, -1);
  assert.equal(run.tallySkipped, true);
});

test('the next delivery starts with the skip flag cleared', () => {
  const run = deliver();
  advance(run, 0.1, 0);
  advance(run, BEAT_SKIP_MIN, 1);
  assert.equal(run.tallySkipped, true);
  advance(run, DELIVERY_CUT);
  Object.assign(run, { section: 1, deliveries: 1 });
  run.deliveries = 0; // Pretend the next bay is still to come.
  run.distance = BAY_SCORE_START + 1;
  run.offset = run.course.deliveryOffset;
  run.speed = TOP_SPEED;
  step(run, { steer: 0 }, silence);
  assert.equal(run.phase, 'delivery');
  assert.equal(run.tallySkipped, false);
});
