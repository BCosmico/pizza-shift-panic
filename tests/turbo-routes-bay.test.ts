import assert from 'node:assert/strict';
import test from 'node:test';
import { step } from '../src/game.ts';
import { BAY_SCORE_END, BAY_SCORE_START, clamp, DELIVERY_STOP_LIMIT } from '../src/stage.ts';
import { freshRun, hold, makeCourse, seeds } from './support/turbo-drive.ts';
import type { Course } from './support/turbo-drive.ts';

// The bay entered at 56: from anywhere on the road, off the bay jump, and through the automatic braking.

/** Rides from `from` at `offset`, holding the lane until `commit` and then steering for the bay. */
function approach(course: Course, section: number, speed: 32 | 56, from: number, offset: number, commit = from) {
  const run = freshRun({ ...course, hazards: [], pads: [] }, section);
  Object.assign(run, { distance: from, offset, speed });
  const cues: string[] = [];
  for (let tick = 0; tick < 600 && run.phase === 'run' && !cues.includes('recovery'); tick++) {
    if (speed === 56) hold(run);
    const target = run.distance >= commit ? course.deliveryOffset : offset;
    step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, cue => cues.push(cue));
  }
  return { run, cues, delivered: run.phase === 'delivery' };
}

/** Rides the braking beat to its end and returns where the scooter stopped. */
function stop(run: ReturnType<typeof approach>['run']) {
  const entry = run.distance;
  while (run.speed > 0) step(run, { steer: 0 }, () => {});
  return { entry, stop: run.distance };
}

test('at 56 the bay is reached from any lane at the start of the last 55 m, on both sides', () => {
  const latest: Record<number, number[]> = { 32: [], 56: [] };
  const stops: number[] = [];
  for (let section = 0; section < 6; section++) for (const seed of seeds(5, 9000)) {
    const course = makeCourse(section, seed);
    if (course.jumps.delivery) continue;
    const edge = course.roadWidth(BAY_SCORE_START - 55) - 0.6;
    for (const offset of [-edge, -4, 0, 4, edge]) {
      const r = approach(course, section, 56, BAY_SCORE_START - 55, offset);
      assert.ok(r.delivered, `delivery ${section + 1}, seed ${seed}, from offset ${offset.toFixed(1)}: ${r.cues.join()}`);
      const s = stop(r.run);
      assert.ok(s.stop <= DELIVERY_STOP_LIMIT);
      stops.push(s.stop);
    }
    // The last place a rider in the opposite lane can still turn for the bay.
    for (const speed of [32, 56] as const) {
      let commit = BAY_SCORE_END;
      while (!approach(course, section, speed, 800, -course.deliveryOffset, commit).delivered) commit--;
      latest[speed].push(commit);
    }
  }
  for (const speed of [32, 56]) {
    console.log(`latest turn from the opposite lane at ${speed}: ${Math.min(...latest[speed])} to ${Math.max(...latest[speed])} m (${latest[speed].length} courses)`);
  }
  console.log(`braking from 56 stops at ${Math.min(...stops).toFixed(1)} to ${Math.max(...stops).toFixed(1)} m (${stops.length} deliveries)`);
});

test('the bay jump taken at 56 still lands in the bay', () => {
  let rides = 0;
  const entries: number[] = [], stops: number[] = [];
  for (let section = 0; section < 6; section++) {
    let found = 0;
    for (const seed of seeds(400, 12000 + section * 500)) {
      const course = makeCourse(section, seed);
      const ramp = course.jumps.delivery;
      if (!ramp) continue;
      // Both halves of the ramp, then straight on for the bay.
      for (const inset of [-ramp.halfWidth * 0.6, 0, ramp.halfWidth * 0.6]) {
        const r = approach(course, section, 56, ramp.lip - 30, ramp.offset + inset, ramp.lip);
        const label = `delivery ${section + 1}, seed ${seed}, ramp offset ${(ramp.offset + inset).toFixed(2)}: ${r.cues.join()}, ${r.run.distance.toFixed(1)} m`;
        assert.ok(r.cues.includes('land'), label);
        assert.ok(r.delivered, label);
        const s = stop(r.run);
        entries.push(s.entry);
        stops.push(s.stop);
        rides++;
      }
      if (++found === 3) break;
    }
  }
  console.log(`${rides} bay jumps: delivered at ${Math.min(...entries).toFixed(1)} to ${Math.max(...entries).toFixed(1)} m, `
    + `stopped at ${Math.min(...stops).toFixed(1)} to ${Math.max(...stops).toFixed(1)} m`);
});
