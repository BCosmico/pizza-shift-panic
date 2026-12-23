/**
 * Recorded courses for tests: a whole `Course` as JSON, so a test keeps its road when course generation changes.
 * The road's functions are rebuilt from `Course.shape`. Objects that appear twice (a ramp that is also an event's
 * ramp) stay one object after loading, because the simulation compares them by identity.
 */
import { roadShape, setCourseSource } from './stage.ts';
import type { Course } from './stage.ts';

const DERIVED = ['roadWidth', 'center', 'elevation'];

/** A table of objects and arrays; `{ "@": index }` points into it. Entry 0 is the course. */
export type CourseRecording = unknown[];

export function packCourse(course: Course): CourseRecording {
  const table: unknown[] = [];
  const seen = new Map<object, number>();
  const pack = (value: unknown): unknown => {
    if (typeof value === 'number' && !Number.isFinite(value)) return { '#': String(value) };
    if (typeof value === 'function') throw new Error('A recorded course cannot hold a function');
    if (typeof value !== 'object' || value === null) return value;
    let index = seen.get(value);
    if (index === undefined) {
      index = table.length;
      seen.set(value, index);
      table.push(undefined);
      table[index] = Array.isArray(value) ? value.map(pack)
        : Object.fromEntries(Object.entries(value)
          .filter(([key, entry]) => entry !== undefined && !(value === course && DERIVED.includes(key)))
          .map(([key, entry]) => [key, pack(entry)]));
    }
    return { '@': index };
  };
  pack(course);
  return table;
}

export function unpackCourse(table: CourseRecording): Course {
  const objects = table.map(entry => (Array.isArray(entry) ? [] : {}) as Record<string, unknown>);
  const unpack = (value: unknown): unknown => {
    if (typeof value !== 'object' || value === null) return value;
    const { '@': index, '#': special } = value as { '@'?: number; '#'?: string };
    return index !== undefined ? objects[index] : Number(special);
  };
  table.forEach((entry, index) => {
    for (const [key, value] of Object.entries(entry as object)) objects[index][key] = unpack(value);
  });
  const course = objects[0] as unknown as Course;
  return Object.assign(course, roadShape(course));
}

/** Serve these recordings from `makeCourse`. Each call loads a fresh copy. Call with nothing to restore. */
export function useRecordedCourses(recordings?: readonly CourseRecording[]) {
  if (!recordings) return setCourseSource();
  const byCourse = new Map(recordings.map((table) => {
    const course = unpackCourse(table);
    return [`${course.section}/${course.seed}`, table];
  }));
  setCourseSource((section, seed) => {
    const table = byCourse.get(`${section}/${seed}`);
    return table && unpackCourse(table);
  });
}
