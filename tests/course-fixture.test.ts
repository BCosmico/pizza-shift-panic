import assert from 'node:assert/strict';
import test from 'node:test';
import { packCourse, unpackCourse } from '../src/course-fixture.ts';
import { makeCourse, MEGA_EVENTS, PROTOTYPE_EVENTS, TRACK_END } from '../src/stage.ts';
import type { Course } from '../src/stage.ts';
import { readRecording, RECORDINGS, type RecordingName } from './support/courses.ts';

const road = (course: Course) => Array.from({ length: TRACK_END / 5 }, (_, i) =>
  [course.roadWidth(i * 5), course.center(i * 5), course.elevation(i * 5)]);

test('a recorded course loads equal to the generated one, with shared objects still shared', () => {
  for (const event of [...MEGA_EVENTS, ...PROTOTYPE_EVENTS]) for (const section of [0, 1]) for (let seed = 0; seed < 6; seed++) {
    const course = makeCourse(section, seed, undefined, event);
    const loaded = unpackCourse(JSON.parse(JSON.stringify(packCourse(course))));
    assert.deepEqual(road(loaded), road(course), `${event} ${seed}/${section}`);
    // Packing again gives the same table only if every value and every shared reference survived.
    assert.deepEqual(packCourse(loaded), JSON.parse(JSON.stringify(packCourse(course))), `${event} ${seed}/${section}`);
  }
});

// A field every generated course has is one the game may read without checking, so recordings need it too. A new
// field like that either has to be optional in the game or be added to the recordings.
test('every recording holds its seed and every field a generated course always has', () => {
  let fields: string[] | undefined;
  for (const section of [0, 1, 2]) for (let seed = 0; seed < 20; seed++) {
    const course: object = makeCourse(section, seed);
    const present = Object.entries(course).filter(([, value]) => value !== undefined).map(([key]) => key);
    fields = fields?.filter(key => present.includes(key)) ?? present;
  }
  // Optional in the game: a course without a spot simply has no box.
  fields = fields!.filter(key => key !== 'mystery');
  for (const [name, { seed, sections }] of Object.entries(RECORDINGS)) {
    const courses = readRecording(name as RecordingName).map(unpackCourse);
    assert.equal(courses.length, sections, name);
    courses.forEach((course, section) => {
      assert.deepEqual([course.section, course.seed], [section, seed], name);
      const missing = fields!.filter(key => !(key in course));
      assert.deepEqual(missing, [], `${name}/${section}`);
    });
  }
});
