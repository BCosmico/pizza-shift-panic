import { existsSync, readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { useRecordedCourses, type CourseRecording } from '../../src/course-fixture.ts';
import { LEGACY_EVENTS } from '../seeds.ts';

/**
 * Courses recorded in tests/fixtures/courses, one file per name. Tests drive these so that a change to course
 * generation cannot move their road. `pinned` means the mega event sits in the opening, as with ?eventAt=0.
 * The settings only matter to `npm run test:record`, which writes the missing files.
 */
export const RECORDINGS = {
  // A truck, then a flood: the complete delivery route.
  'truck-flood': { seed: 448778, pinned: true, sections: 3 },
  'truck-flood-placed': { seed: 448778, pinned: false, sections: 3 },
  'shift-1': { seed: 1, pinned: true, sections: 6 },
  'shift-2': { seed: 2, pinned: true, sections: 6 },
  'shift-3': { seed: 3, pinned: true, sections: 6 },
  'shift-7': { seed: 7, pinned: true, sections: 6 },
  'shift-42': { seed: 42, pinned: true, sections: 6 },
  'shift-1234': { seed: 1234, pinned: true, sections: 6 },
  'freight-chain': { seed: 36270, pinned: true, sections: 3 },
  'no-tips': { seed: 2 ** 31, pinned: false, sections: 2 },
  // Slice trails on the first two deliveries, the first one early.
  'slice-trail': { seed: 1054, pinned: false, sections: 2 },
} satisfies Record<string, { seed: number; pinned: boolean; sections: number }>;

export type RecordingName = keyof typeof RECORDINGS;
export const RECORDING_EVENTS = LEGACY_EVENTS;
export const recordingFile = (name: RecordingName) => new URL(`../fixtures/courses/${name}.json`, import.meta.url);
export const hasRecording = (name: RecordingName) => existsSync(recordingFile(name));
export const readRecording = (name: RecordingName): CourseRecording[] => JSON.parse(readFileSync(recordingFile(name), 'utf8'));

/** In Node: serve these recordings from `makeCourse`. Call with no names to restore generation. */
export function playRecorded(...names: RecordingName[]) {
  useRecordedCourses(names.length ? names.flatMap(readRecording) : undefined);
}

/** In the browser: the page opens on this recording's seed and drives its recorded courses. Call before `goto`. */
export async function openRecorded(page: Page, name: RecordingName) {
  await page.addInitScript(({ seed, courses }) => {
    Math.random = () => seed / 2 ** 32;
    Object.assign(window, { courseRecordings: courses });
  }, { seed: RECORDINGS[name].seed, courses: readRecording(name) });
}
