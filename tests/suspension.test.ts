import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step } from '../src/game.ts';
import type { Touchdown } from '../src/game.ts';
import { clamp, collapseTarget, eventTarget, STEP } from '../src/stage.ts';
import {
  COMPRESS_TIME, compressionFor, createEdge, createPack, createSpring, createTouchdownTracker, hitSpring, MAX_COMPRESSION, PACK_LIMIT,
  PACK_TILT_LIMIT, packAtRest, packLanding, packRattle, packTakeoff, SETTLE_TIME, seamsCrossed, stepPack, stepSpring, suspensionOffset,
  THUMP_DOWN, THUMP_MAX, THUMP_TIME, thumpOffset, thumpSize,
} from '../src/suspension.ts';

test('the body dips at most MAX_COMPRESSION over 60 ms, rebounds once and is level by 240 ms', () => {
  for (const impact of [0.5, 3, 9, 30]) {
    const compression = compressionFor(impact);
    assert.ok(compression > 0 && compression <= MAX_COMPRESSION);
    assert.equal(suspensionOffset(0, compression), 0);
    assert.ok(Math.abs(suspensionOffset(COMPRESS_TIME, compression) + compression) < 1e-9, 'fully compressed at 60 ms');
    let lowest = 0, crossings = 0, previous = 0;
    for (let t = 0; t <= SETTLE_TIME + 0.2; t += 0.001) {
      const offset = suspensionOffset(t, compression);
      lowest = Math.min(lowest, offset);
      if (previous < 0 && offset >= 0) crossings++;
      previous = offset;
      assert.ok(offset >= -MAX_COMPRESSION - 1e-12, 'never deeper than 5 cm');
      if (t >= SETTLE_TIME) assert.equal(offset, 0, 'settled exactly at 240 ms');
    }
    assert.ok(lowest >= -MAX_COMPRESSION);
    assert.equal(crossings, 1, 'rebounds once');
  }
  assert.ok(compressionFor(30) === MAX_COMPRESSION);
  assert.equal(compressionFor(0), 0);
});

test('the spring follows elapsed time, not the number of frames', () => {
  const path = (hz: number) => {
    const spring = createSpring();
    hitSpring(spring, 9);
    const samples: number[] = [];
    for (let frame = 1; frame <= Math.round(hz * 0.3); frame++) {
      const offset = stepSpring(spring, 1 / hz);
      const t = frame / hz;
      samples.push(Math.abs(offset - suspensionOffset(t, MAX_COMPRESSION)));
    }
    assert.equal(spring.offset, 0);
    return Math.max(...samples);
  };
  for (const hz of [30, 60, 120]) assert.ok(path(hz) < 1e-9, `${hz} Hz matches the closed form`);
});

test('a second touchdown mid-rebound starts from where the body is, with no pop', () => {
  const spring = createSpring();
  hitSpring(spring, 9);
  stepSpring(spring, 0.1);
  const before = spring.offset;
  hitSpring(spring, 9);
  assert.equal(stepSpring(spring, 0), before);
  stepSpring(spring, 0.2);
  // Only the single rebound can sit above rest, and it never exceeds 30% of the deepest dip.
  assert.ok(spring.offset <= MAX_COMPRESSION * 0.3 + 1e-12);
});

test('the pizza box lifts at most 3 cm, tilts once and settles, at any frame rate', () => {
  for (const hz of [30, 60, 120]) {
    const pack = createPack();
    packTakeoff(pack, 1);
    packRattle(pack, 1);
    packRattle(pack, -1);
    let peak = 0;
    for (let i = 0; i < hz; i++) {
      stepPack(pack, 1 / hz);
      peak = Math.max(peak, Math.abs(pack.y));
      assert.ok(Math.abs(pack.y) <= PACK_LIMIT + 1e-12);
    }
    assert.ok(peak > 0.02, `${hz} Hz: takeoff lifts visibly (${peak})`);
    assert.ok(packAtRest(pack), `${hz} Hz: box is back at rest after a second`);
  }
  const landing = createPack();
  packLanding(landing, 12);
  let overshoots = 0, previous = 0, peak = 0;
  for (let t = 0; t < 1; t += 1 / 240) {
    stepPack(landing, 1 / 240);
    if (previous > 0 && landing.tilt < previous && landing.tilt < 0 && Math.sign(landing.tilt) !== Math.sign(previous)) overshoots++;
    peak = Math.max(peak, Math.abs(landing.tilt));
    previous = landing.tilt;
    assert.ok(Math.abs(landing.tilt) <= PACK_TILT_LIMIT + 1e-12);
  }
  assert.ok(peak > 0.02 && packAtRest(landing));
  assert.ok(overshoots <= 1, 'one settling tilt');
});

test('a rattle at a seam stays within a few millimetres and ramp seams count only inside the ramp', () => {
  const pack = createPack();
  packRattle(pack, 1);
  let peak = 0;
  for (let i = 0; i < 120; i++) { stepPack(pack, 1 / 120); peak = Math.max(peak, Math.abs(pack.y)); }
  assert.ok(peak > 0.002 && peak < 0.008, `rattle peak ${peak}`);
  const ramps = [{ lip: 100, length: 8, offset: 2, halfWidth: 1 }];
  assert.equal(seamsCrossed(ramps, 2, 91, 93), 1, 'start of the incline at 92');
  assert.equal(seamsCrossed(ramps, 2, 99, 101), 1, 'lip');
  assert.equal(seamsCrossed(ramps, -3, 91, 93), 0, 'beside the ramp');
  assert.equal(seamsCrossed(ramps, 2, 20, 90), 0, 'a course jump counts as none');
  assert.equal(seamsCrossed(ramps, 2, 0, 0), 0);
});

test('a touchdown responds once, never from a retry or stale state', () => {
  const track = createTouchdownTracker();
  const run = createRun('run', 1);
  const touchdown = (seq: number): Touchdown => ({ seq, time: 1, section: 0, distance: 10, offset: 0, deck: 0, surface: 'road', impact: 6, height: 1, kind: 'land' });
  assert.equal(track(run), undefined, 'first sight');
  run.touchdown = touchdown(1);
  run.jumps = 1;
  assert.equal(track(run)?.seq, 1);
  assert.equal(track(run), undefined, 'same seq, drawn again');
  assert.equal(track(run), undefined, 'several draws');
  run.touchdown = touchdown(2);
  run.jumps = 2;
  assert.equal(track(run)?.seq, 2);
  // Several simulation ticks in one draw: only the latest record is visible, still exactly one response.
  run.touchdown = touchdown(3);
  run.jumps = 3;
  assert.equal(track(run)?.seq, 3);
  assert.equal(track(run), undefined);
  // A retry is a new Run object. Its seq restarts at 0 and a stale record on it is swallowed.
  const retry = createRun('countdown', 2);
  assert.equal(track(retry), undefined);
  retry.touchdown = touchdown(1);
  retry.jumps = 0;
  assert.equal(track(retry), undefined, 'record that does not match jumps is stale');
  retry.jumps = 1;
  assert.equal(track(retry)?.seq, 1, 'the retry lands for real');
  // Back to an older run object: it is a different run again, so nothing fires.
  assert.equal(track(run), undefined);
});

test('a replayed shift produces exactly one response per scored landing', () => {
  for (const seed of [3, 42, 1234]) {
    const run = createRun('run', seed);
    const track = createTouchdownTracker();
    assert.equal(track(run), undefined, 'the first frame of the run');
    let landings = 0, responses = 0, landedSinceDraw = false;
    for (let tick = 0; tick < 60 * 100 && run.phase !== 'timeout'; tick++) {
      const ramp = run.course.truck?.ramp;
      const truck = ramp && run.distance > ramp.lip - 50 && run.distance < ramp.lip ? ramp.offset : undefined;
      const target = run.distance > 880 ? run.course.deliveryOffset
        : collapseTarget(run.course, run.distance)?.offset ?? eventTarget(run.course, run.distance)?.offset ?? truck ?? Math.sin(tick * STEP * 0.8 + seed) * 3;
      const before = run.jumps;
      step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, () => {});
      if (run.jumps > before) {
        landings++;
        landedSinceDraw = true;
      }
      // A coarse render rate: draw every 5th tick, so some frames see two landings at once and every frame is drawn twice.
      if (tick % 5 !== 0) continue;
      const first = track(run);
      // Every drawn frame that follows at least one landing responds exactly once, to the latest landing.
      assert.equal(Boolean(first), landedSinceDraw, `seed ${seed} tick ${tick}`);
      if (first) {
        assert.equal(first.seq, run.jumps);
        responses++;
      }
      landedSinceDraw = false;
      assert.equal(track(run), undefined, 'a second draw of the same frame');
    }
    assert.ok(landings > 0 && responses > 0, `seed ${seed}: ${responses} responses for ${landings} landings`);
  }
});

test('the takeoff edge fires once per rise and forgets a replaced run', () => {
  const edge = createEdge();
  const a = {}, b = {};
  assert.equal(edge(a, false), false);
  assert.equal(edge(a, true), true);
  assert.equal(edge(a, true), false);
  assert.equal(edge(a, false), false);
  assert.equal(edge(a, true), true);
  assert.equal(edge(b, true), false, 'a new run starts already airborne without a takeoff');
});

test('a touchdown drops the camera fast and returns it to exactly rest, sized by impact', () => {
  assert.equal(thumpSize(0), 0);
  assert.ok(thumpSize(3) < thumpSize(12));
  assert.equal(thumpSize(40), THUMP_MAX);
  const size = thumpSize(19);
  assert.equal(thumpOffset(0, size), 0);
  assert.ok(Math.abs(thumpOffset(THUMP_DOWN, size) + size) < 1e-12, 'full drop at THUMP_DOWN');
  let last = -size;
  for (let age = THUMP_DOWN; age < THUMP_TIME; age += 0.01) {
    const at = thumpOffset(age, size);
    assert.ok(at <= 0 && at >= last - 1e-12, `recovers monotonically at ${age}`);
    last = at;
  }
  assert.equal(thumpOffset(THUMP_TIME, size), 0);
  assert.equal(thumpOffset(-0.01, size), 0);
});
