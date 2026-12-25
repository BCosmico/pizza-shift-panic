import { createRun, deliverySecondsLeft, step, TOP_SPEED } from '../../src/game.ts';
import type { Run } from '../../src/game.ts';
import { clamp, DISTRICT_POOL, makeCourse } from '../../src/stage.ts';
import type { Course, DistrictId } from '../../src/stage.ts';
import { route } from './placement-driver.ts';
import type { Hooks, Lane } from './placement-driver.ts';

// Turbo held at the cap from the first metre to the bay. A route is steered by the placement driver first. Where
// that fails, a search over steering alone decides whether the driver or the course is at fault.

export const BOOST_SPEED = 56;
export { DISTRICT_POOL };
export const seeds = (count: number, from = 0) => Array.from({ length: count }, (_, i) => Math.imul(from + i + 1, 0x9e3779b1) >>> 0);

export function hold(run: Run) {
  if (run.phase !== 'run') return;
  if (run.distance === 0) run.speed = Math.max(run.speed, BOOST_SPEED);
  run.boost = Math.max(run.boost, 0.5);
  run.boostSpeed = BOOST_SPEED;
}

export function freshRun(course: Course, section: number): Run {
  const run = createRun('run', course.seed);
  Object.assign(run, {
    section, course, deliveries: section, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity), hazardSides: course.hazards.map(() => 0),
  });
  return run;
}

export interface Job {
  label: string;
  make: () => Run;
  lane?: Lane;
  /** Sets the turbo before each tick, in place of holding it at the cap. */
  hold?: (run: Run) => void;
  /** Extra state seen along the way, kept on the run so the search can carry it. */
  watch?: (run: Run & { seen?: string }) => void;
  /** What the finished delivery must show, on top of arriving with no wipeout. */
  goal?: (run: Run & { seen?: string }) => boolean;
}

export const outcomeOf = (run: Run) => {
  const c = run.course;
  return c.truck ? run.truckOutcome : c.collapse ? run.collapseOutcome : c.flood ? run.floodOutcome
    : c.helicopter ? run.heliOutcome : c.bridge ? run.bridgeOutcome : c.train ? run.trainOutcome
      : c.clouds ? run.cloudOutcome : run.craneOutcome;
};

const delivered = (run: Run, job: Job) =>
  run.phase === 'delivery' && deliverySecondsLeft(run) > 0 && run.hits === 0 && (job.goal?.(run) ?? true);

function copy(run: Run): Run {
  const next = { ...run } as any;
  for (const key of ['hazardAges', 'hazardGaps', 'hazardSides']) next[key] = next[key].slice();
  for (const key of ['countedLips', 'slicesCollected', 'passedHazards', 'usedPads', 'heliHits']) next[key] = new Set(next[key]);
  next.struckTraffic = new Map(run.struckTraffic);
  next.smashedCrates = new Map([...run.smashedCrates].map(([k, v]) => [k, v.slice()]));
  for (const key of ['cloudFlight', 'sand', 'loosePizza', 'crash']) if (next[key]) next[key] = { ...next[key] };
  return next;
}

const STEERS = [-1, -0.5, -0.2, 0, 0.2, 0.5, 1];
const DECIDE = 6; // ticks a steering choice is held: a tenth of a second
// A narrow search finds most lines quickly; only a failure pays for the wide one.
const WIDTHS = [40, 200, 600];

/** Hit-free paths that differ in place, drift or height, a tenth of a second at a time. */
export function search(job: Job, widths = WIDTHS) {
  let result = beam(job, widths[0]);
  for (const width of widths.slice(1)) if (!result.ok) result = beam(job, width);
  return result;
}

function beam(job: Job, width: number) {
  let frontier: { run: Run; path: number[] }[] = [{ run: job.make(), path: [] }];
  let furthest = 0;
  while (frontier.length) {
    const next = new Map<string, { run: Run; path: number[] }>();
    for (const node of frontier) for (const steer of STEERS) {
      const run = copy(node.run);
      let missed = false;
      for (let tick = 0; tick < DECIDE && run.phase === 'run' && !missed; tick++) {
        (job.hold ?? hold)(run);
        const before = run.distance;
        step(run, { steer }, () => {});
        job.watch?.(run);
        missed = run.hits > 0 || run.distance < before - 1;
      }
      if (missed) continue;
      const path = [...node.path, steer];
      if (run.phase !== 'run') {
        if (delivered(run, job)) return { ok: true as const, path, run, furthest: run.distance };
        continue;
      }
      furthest = Math.max(furthest, run.distance);
      const key = [Math.round(run.offset * 4), Math.round(run.lateral), Math.round(run.airHeight * 2),
        Math.round(run.distance), run.jumps, [...run.countedLips].join(), (run as any).seen ?? '',
        run.freightOutcome ?? '', outcomeOf(run) ?? '', run.onRooftop, run.alley].join();
      if (!next.has(key)) next.set(key, { run, path });
    }
    frontier = [...next.values()];
    if (frontier.length > width) {
      frontier.sort((a, b) => a.run.offset - b.run.offset || a.run.lateral - b.run.lateral);
      const stride = frontier.length / width;
      frontier = Array.from({ length: width }, (_, i) => frontier[Math.floor(i * stride)]);
    }
  }
  return { ok: false as const, furthest };
}

/** Steering as run-length pairs of value and tenths of a second. */
export const steering = (path: number[]) => path.reduce<[number, number][]>((runs, s) => {
  const last = runs.at(-1);
  if (last && last[0] === s) last[1]++; else runs.push([s, 1]);
  return runs;
}, []).map(([s, n]) => `${s}x${n}`).join(' ');

/** `driver`: the simple driver made it. `search`: only the search did. `impossible`: no steering found. */
export function ride(job: Job) {
  let last!: Run & { seen?: string };
  const before: NonNullable<Hooks['before']> = run => {
    if (last === run) job.watch?.(run);
    last = run;
    (job.hold ?? hold)(run);
  };
  // `route` retries with fresh runs and returns the best, so the drive is repeated to read its final state.
  const runs: (Run & { seen?: string })[] = [];
  const result = route(() => { const run = job.make(); runs.push(run); return run; }, 'guided', { lane: job.lane, before });
  for (const run of runs) job.watch?.(run);
  const good = runs.find(run => delivered(run, job));
  if (good && result.hits.length === 0) return { how: 'driver' as const, run: good };
  const found = search(job);
  const driver = `driver: ${result.phase}, ${result.left.toFixed(2)} s left, `
    + `[${result.hits.map(h => `${h.contact} at ${h.distance.toFixed(1)}`).join('; ')}], outcome ${result.outcome}`;
  if (found.ok) return { how: 'search' as const, run: found.run, note: `${job.label}\n  ${driver}\n  steer ${steering(found.path)}` };
  return { how: 'impossible' as const, run: undefined, note: `${job.label}\n  ${driver}\n  no steering gets past ${found.furthest.toFixed(0)} m` };
}

export function sweep(jobs: Job[]) {
  const tally = { routes: jobs.length, driver: 0, search: 0, impossible: 0 };
  const searched: string[] = [], failed: string[] = [], stops: number[] = [], lefts: number[] = [];
  for (const job of jobs) {
    const result = ride(job);
    tally[result.how]++;
    if (result.run) { stops.push(result.run.distance); lefts.push(deliverySecondsLeft(result.run)); }
    if (result.how === 'search') searched.push(result.note!);
    if (result.how === 'impossible') failed.push(result.note!);
  }
  return { tally, searched, failed, leastLeft: Math.min(...lefts), stops };
}

export function report(name: string, r: ReturnType<typeof sweep>) {
  console.log(`${name}: ${r.tally.routes} routes, driver ${r.tally.driver}, search only ${r.tally.search}, `
    + `impossible ${r.tally.impossible}, least ${r.leastLeft.toFixed(1)} s left`);
  if (process.env.TURBO_VERBOSE) for (const note of r.searched) console.log(note);
}

export { clamp, makeCourse, TOP_SPEED };
export type { Course, DistrictId, Run };
