import { createRun } from '../../src/game.ts';
import type { Cue, Run } from '../../src/game.ts';
import { clamp, eventTarget, makeCourse, setSliceTrails, SLICE_RECOVER } from '../../src/stage.ts';
import type { Course } from '../../src/stage.ts';
import { describe, route } from './placement-driver.ts';
import type { Lane } from './placement-driver.ts';

// Slice Trail route sweep. Whole deliveries with their traffic, hazards, mega event and freight, ridden by steering
// alone. The only staging is the state a player could arrive in: an empty or a running boost near the trail, and the
// half of the road they happen to be in when the SLICE RAMP label shows.

/** Deliveries 1, 2, 4 and 6 (the last two are at or near the 29 s clock). */
export const SECTIONS = [0, 1, 3, 5];
/** 32: no boost on the way in. 48: a charge boost. 56: the fastest the game goes. */
export type Speed = 32 | 48 | 56;
export type Half = -1 | 1;

export const seedsFrom = (first: number, count: number) =>
  Array.from({ length: count }, (_, i) => Math.imul(first + i + 1, 0x9e3779b1) >>> 0);

/** The course with a trail forced on. A seeded trail is the same one: forcing only skips the half-of-courses roll. */
export function trailCourse(section: number, seed: number) {
  setSliceTrails('force');
  const course = makeCourse(section, seed);
  setSliceTrails();
  return course;
}

/** Where the arriving speed is set, metres before the trail's start. */
const HOLD_UNTIL = 20;

// A rider's habits: how early they turn for the next slice, how far inside it they cut, and how far off its center
// they will take it to set up for traffic beyond.
interface Habit { early: number; inside: number; give: number }
const HABITS: readonly Habit[] = [
  [0.05, 0.5, 0], [0.05, 0.5, 0.8], [0.1, 0.5, 0], [0.02, 0.5, 0], [0.05, 0, 0.8], [0.15, 0.5, 0], [0.05, -0.6, 0],
].map(([early, inside, give]) => ({ early, inside, give }));

/** A rider's plan for one course. All of it is where and when to steer. */
interface Plan extends Habit {
  /** How far before the trail's start they leave the half of the road they are in. */
  release: number;
  /** How far off the fifth slice's center they take it. */
  bias: number;
  /** A lane to head for after the fifth slice, to clear what comes next. */
  exit?: number;
  /** Lanes held ahead of ordinary obstacles, learned from hitting them once, as a player does. */
  holds: readonly { at: number; lane: number; lead: number }[];
}

const RELEASE = [20, 45, 70, 100] as const;
const BIAS = [0, 1, -1] as const;
const EXIT = [undefined, 0, 3, -3, 5.5, -5.5] as const;
const LANES = [0, -2, 2, -3.5, 3.5, -5, 5, -6.5, 6.5] as const;

function lane(speed: Speed, half: Half, plan: Plan, seen: Seen): Lane {
  return (run, around) => {
    if (run.hits > seen.hitAt.length) seen.hitAt.push({ distance: run.distance });
    const trail = run.course.sliceTrail!;
    const { start, ramp, slices } = trail;
    const d = run.distance;
    const last = slices[slices.length - 1];
    if (slices.some(s => Math.abs(s.distance - d) < 1)) seen.slowest = Math.min(seen.slowest ?? Infinity, run.speed);
    if (seen.staged && speed !== 32) run.boost = d < last.distance ? Math.max(run.boost, 0.1) : run.boost;
    if (d >= start - HOLD_UNTIL && d < ramp.lip && !seen.staged) {
      // The state the rider arrives in: no boost, a charge boost, or the fastest the game goes.
      run.charge = speed === 56 ? run.charge : 0;
      run.boost = speed === 32 ? 0 : 2.05;
      run.boostSpeed = speed === 32 ? run.boostSpeed : speed;
      run.speed = speed === 32 ? Math.min(run.speed, 32) : speed;
      seen.staged = true;
    }
    const hold = plan.holds.find(h => d > h.at - h.lead && d < h.at + 3);
    if (hold) return hold.lane;
    if (d > last.distance) return plan.exit !== undefined && d < last.distance + 30 ? around(plan.exit) : undefined;
    // A mega event or awning squeeze still running on the approach is ridden first.
    if (d < start - 80 || (d < start && eventTarget(run.course, d))) return;
    if (d < start - plan.release) return around(half * 4);
    if (d < ramp.lip - 16) return around(ramp.offset);
    if (d < ramp.lip) return ramp.offset;
    // Past a long gap, or before one, the rider takes their own way until the next slice is close.
    const coming = slices.find(s => s.distance > d);
    if (coming && coming.distance - d > SLICE_RECOVER + 5) return;
    const index = slices.findIndex(s => s.distance > d + run.speed * plan.early);
    const next = index < 0 ? slices.length - 1 : index;
    const { offset } = slices[next];
    const beside = (slices[Math.max(0, next - 1)].offset + slices[Math.min(slices.length - 1, next + 1)].offset) / 2;
    const want = next === slices.length - 1 && plan.bias ? offset + plan.bias
      : index < 0 ? offset : offset + plan.inside * Math.sign(beside - offset);
    return plan.give ? clamp(around(want), offset - plan.give, offset + plan.give) : want;
  };
}

interface Seen { staged?: boolean; run?: Run; slowest?: number; hitAt: { distance: number }[] }

export interface Attempt {
  ok: boolean;
  /** How hard the rider had to look: 0 the first habit, 1 another habit, 2 a planned approach or exit, 3 a learned lane. */
  effort: number;
  why: string;
}

function attempt(course: Course, section: number, speed: Speed, half: Half, plan: Plan) {
  // `route` also replays around obstacles on its own, so keep every replay and look for one that did it all.
  const replays: Seen[] = [];
  let seen: Seen = { hitAt: [] };
  const make = () => {
    seen = { hitAt: [] };
    replays.push(seen);
    const run = createRun('run', course.seed);
    Object.assign(run, {
      section, course, deliveries: section, hazardAges: course.hazards.map(() => -1),
      hazardGaps: course.hazards.map(() => Infinity), hazardSides: course.hazards.map(() => 0),
    });
    seen.run = run;
    return run;
  };
  const result = route(make, 'guided', { lane: (run, around) => lane(speed, half, plan, seen)(run, around) });
  const ok = result.phase === 'delivery' && result.hits.length === 0 && result.left > 0
    // The stated speed is real: a boosted ride is still that fast at the slices.
    && replays.some(r => r.run!.phase === 'delivery' && r.run!.hits === 0 && r.run!.slicesCollected.size === 5
      && (speed === 32 || r.slowest! > speed - 0.5));
  // The hits to learn from are the first ride's: a replay around them may have missed the trail.
  return { ok, hits: replays[0].hitAt, why: `${describe(result)}, ${replays[0].run!.slicesCollected.size}/5` };
}

/** Looks for a ride that collects all five and delivers without a wipeout, from the simplest habit up. */
export function complete(course: Course, section: number, speed: Speed, half: Half): Attempt {
  const plain: Plan = { ...HABITS[0], release: RELEASE[0], bias: 0, holds: [] };
  const first = attempt(course, section, speed, half, plain);
  if (first.ok) return { ok: true, effort: 0, why: first.why };
  for (const habit of HABITS.slice(1)) {
    if (attempt(course, section, speed, half, { ...plain, ...habit }).ok) return { ok: true, effort: 1, why: first.why };
  }
  const plans: Plan[] = [];
  // One lane held up to the ramp: past traffic on the way in, or past an earlier ramp whose jump would carry the
  // rider over the slice ramp.
  const { ramp } = course.sliceTrail!;
  const passed = course.ramps.filter(r => !r.slices && r.lip < ramp.lip && r.lip > ramp.lip - 160);
  for (const side of [ramp.offset, ...LANES]) {
    plans.push({ ...plain, holds: [{ at: ramp.lip - 33, lane: side, lead: 160 }] });
    plans.push({ ...plain, ...HABITS[HABITS.length - 1], holds: [{ at: ramp.lip - 33, lane: side, lead: 160 }] });
    if (passed.length) plans.push({ ...plain, holds: passed.map(r => ({ at: r.lip, lane: side, lead: 45 })) });
  }
  const tried = plans.length;
  for (const plan of plans) {
    if (attempt(course, section, speed, half, plan).ok) return { ok: true, effort: 2, why: first.why };
  }
  // Ordinary road the driver cannot read by itself, inside an event's span included: hold a lane ahead of each hit.
  const bases: Plan[] = [
    { ...plain, holds: [{ at: ramp.lip - 33, lane: ramp.offset, lead: 160 }] },
    ...RELEASE.map(release => ({ ...plain, release })),
  ];
  for (let plan of bases) {
    let hits = attempt(course, section, speed, half, plan).hits;
    for (let round = 0; round < 3 && hits.length; round++) {
      let found = false;
      search: for (const lead of [15, 30, 60, 110]) for (const held of LANES) {
        const next: Plan = { ...plan, holds: [...plan.holds, { at: hits[0].distance, lane: held, lead }] };
        for (const habit of HABITS.slice(0, 2)) {
          const result = attempt(course, section, speed, half, { ...next, ...habit });
          if (result.ok) return { ok: true, effort: 3, why: first.why };
          if (result.hits.length && result.hits[0].distance > hits[0].distance + 15) {
            plan = next;
            hits = result.hits;
            found = true;
            break search;
          }
        }
      }
      if (!found) break;
    }
  }
  // Last, every combination of when they turn in, how they take the fifth slice and where they go after it.
  for (const release of RELEASE) for (const habit of HABITS.slice(0, 2)) for (const bias of BIAS) for (const exit of EXIT) {
    plans.push({ ...habit, release, bias, exit, holds: [] });
  }
  for (const plan of plans.splice(tried)) {
    if (attempt(course, section, speed, half, plan).ok) return { ok: true, effort: 2, why: first.why };
  }
  return { ok: false, effort: 4, why: first.why };
}

export function sweep(seeds: readonly number[], speed: Speed) {
  const failures: string[] = [];
  const efforts = [0, 0, 0, 0];
  let routes = 0;
  let trails = 0;
  for (const section of SECTIONS) {
    for (const seed of seeds) {
      const course = trailCourse(section, seed);
      if (!course.sliceTrail) continue;
      trails++;
      for (const half of [-1, 1] as const) {
        routes++;
        const result = complete(course, section, speed, half);
        if (result.ok) efforts[result.effort]++;
        else failures.push(`seed ${seed} delivery ${section + 1} ${course.event} ${course.districtId} speed ${speed} `
          + `from ${half < 0 ? 'left' : 'right'}, trail at ${course.sliceTrail.start}: ${result.why}`);
      }
    }
  }
  return { failures, efforts, routes, trails };
}

