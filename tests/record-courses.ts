// `npm run test:record` writes the recordings in tests/support/courses.ts that have no file yet. It never replaces
// one: a recording is there to stay the same when generation changes. To record one again on purpose, delete its file.
import { writeFileSync } from 'node:fs';
import { packCourse } from '../src/course-fixture.ts';
import { makeCourse, setEventPool, setEventStart } from '../src/stage.ts';
import { hasRecording, recordingFile, RECORDINGS, RECORDING_EVENTS, type RecordingName } from './support/courses.ts';

setEventPool(RECORDING_EVENTS);
for (const [name, { seed, pinned, sections }] of Object.entries(RECORDINGS)) {
  if (hasRecording(name as RecordingName)) continue;
  setEventStart(pinned ? 0 : undefined);
  const courses = Array.from({ length: sections }, (_, section) => packCourse(makeCourse(section, seed)));
  writeFileSync(recordingFile(name as RecordingName), JSON.stringify(courses) + '\n');
  console.log(`recorded ${name}`);
}
