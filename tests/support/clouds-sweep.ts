import { TOP_SPEED } from '../../src/game.ts';
import type { Run } from '../../src/game.ts';
import {
  ALLEY_END, ALLEY_START, CLOUD_LAST_TOUCHDOWN, DISTRICT_POOL, eventPayload, legalEventStarts, makeCourse, OPENING_GRADES,
} from '../../src/stage.ts';
import type { CloudCount, CloudEvent, Course, DistrictId } from '../../src/stage.ts';
import { route, startRun } from './placement-driver.ts';
import type { Hooks } from './placement-driver.ts';

// Cloud Hop full-route sweep: whole deliveries on the 29 s clock, steered by the placement driver. The bay side
// follows the delivery number, so delivery 4 finishes on the left and delivery 5 on the right.

export const BOOST_SPEED = 56;
export type Speed = 'ordinary' | 'boosted';
export const SPEEDS: readonly Speed[] = ['ordinary', 'boosted'];
export interface Cell { district: DistrictId; grade: string; count: CloudCount; section: number }
export const SECTIONS = [3, 4];

export function cells(sections: readonly number[] = SECTIONS): Cell[] {
  return DISTRICT_POOL.flatMap(district => OPENING_GRADES.flatMap(grade => ([3, 4, 5] as CloudCount[])
    .flatMap(count => sections.map(section => ({ district, grade, count, section })))));
}

const structuresOf = (course: Course) => [
  ...course.features.map(feature => ({ start: feature.start, end: feature.end + 8 })),
  ...(course.alley ? [{ start: ALLEY_START - 20, end: ALLEY_END + 20 }] : []),
  ...(course.rooftop ? [{ start: course.rooftop.launch - 15, end: course.rooftop.end + 6 }] : []),
];

/** Final touchdown from the start, so the latest start any course allows is `CLOUD_LAST_TOUCHDOWN - reach`. */
export const reachOf = (count: CloudCount) => (eventPayload('clouds', 0, 0, 0, count) as CloudEvent).landing;

/** Seeds of this cell whose course can start the event at the very latest point, in seed order. */
export function* seedsOf({ district, grade, count, section }: Cell) {
  const latest = CLOUD_LAST_TOUCHDOWN - reachOf(count);
  for (let seed = 0; seed < 4000; seed++) {
    if ((eventPayload('clouds', section, seed) as CloudEvent).count !== count) continue;
    const course = makeCourse(section, seed, district, 'clouds', 0);
    if (course.openingGrade !== grade) continue;
    const legal = legalEventStarts('clouds', section, seed, structuresOf(course), course.elevation);
    if (legal.at(-1) !== latest || makeCourse(section, seed, district, 'clouds', latest).clouds!.count !== count) continue;
    const near = (target: number) => legal.reduce((best, s) => (Math.abs(s - target) < Math.abs(best - target) ? s : best));
    yield { seed, starts: { zero: 0, early: near(60), middle: near(300), late: latest } };
  }
}

/** Holds the boost cap from the event start to the end of the delivery. */
export const boost: NonNullable<Hooks['before']> = (run: Run) => {
  if (run.distance < run.course.clouds!.start) return;
  if (run.boost === 0) run.speed = Math.max(run.speed, TOP_SPEED);
  run.boost = Math.max(run.boost, 0.5);
  run.boostSpeed = BOOST_SPEED;
};

export function cloudRoute(seed: number, { district, section }: Cell, start: number, speed: Speed, hooks: Hooks = {}) {
  let last!: Run;
  const before = (run: Run) => {
    last = run;
    if (speed === 'boosted') boost(run);
    hooks.before?.(run);
  };
  const result = route(() => startRun(seed, district, 'clouds', start, section), 'guided', { ...hooks, before });
  // Hits on road outside the event's stretch are the simple driver against ordinary traffic.
  const { start: from, end } = last.course.eventSpan;
  const traffic = result.hits.some(hit => hit.distance < from || hit.distance > end);
  return { ...result, run: last, traffic };
}

/**
 * The first seed of a cell on which `drive` gets through the ordinary road on every route it makes. Only ordinary
 * road rejects a seed: the event's own result is returned as it came, for the caller to assert.
 */
export function firstDrivable<T extends { traffic: boolean }>(cell: Cell, drive: (found: ReturnType<typeof seedsOf> extends Generator<infer F> ? F : never) => T[]) {
  let skipped = 0;
  for (const found of seedsOf(cell)) {
    const results = drive(found);
    if (results.every(result => !result.traffic)) return { ...found, results, skipped };
    if (++skipped >= 25) break;
  }
  throw new Error(`no drivable seed for ${cell.district} ${cell.grade} ${cell.count} clouds, delivery ${cell.section + 1}`);
}
