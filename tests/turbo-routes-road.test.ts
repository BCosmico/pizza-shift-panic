import assert from 'node:assert/strict';
import test from 'node:test';
import { ALLEY_END, ALLEY_START, eventTarget } from '../src/stage.ts';
import type { Ramp } from '../src/stage.ts';
import { freshRun, makeCourse, report, seeds, sweep } from './support/turbo-drive.ts';
import type { Course, Job } from './support/turbo-drive.ts';

// Ordinary road with the turbo held at 56 all delivery: every ramp kind, the rooftop route, the alley and each freight.

const SECTIONS = [0, 3, 4];
const PER_KIND = 3;

function kindOf(course: Course, ramp: Ramp) {
  if ([course.collapse, course.bridge, course.truck, course.train, course.clouds].some(e => e?.ramp === ramp)) return;
  if (ramp.slices) return 'slice ramp';
  if (course.jumps.delivery?.lip === ramp.lip) return 'bay jump';
  if (course.jumps.vans === ramp.lip) return 'twin vans';
  if (course.approach?.kind !== 'roadworks' && course.approach?.kind && (course.approach as { ramp?: Ramp }).ramp?.lip === ramp.lip) return course.approach.kind;
  if (ramp.offset > 8) return 'alley ramp';
  const fork = course.rampForks.findIndex(pair => pair.includes(ramp));
  if (fork >= 0) return ramp.lip < 300 ? 'street fork' : 'market fork';
  return `ramp at ${ramp.lip} m`;
}

test('every ramp can be taken and landed with the turbo held', () => {
  const jobs: Job[] = [];
  const count = new Map<string, number>();
  for (const section of SECTIONS) for (const seed of seeds(120, 100 + section * 200)) {
    const course = makeCourse(section, seed);
    for (const ramp of course.ramps) {
      const kind = kindOf(course, ramp);
      if (!kind) continue;
      const key = `${kind} / ${Math.sign(ramp.offset)} / ${section}`;
      if ((count.get(key) ?? 0) >= PER_KIND) continue;
      count.set(key, (count.get(key) ?? 0) + 1);
      const alley = ramp.offset > 8;
      jobs.push({
        label: `${kind} (lip ${ramp.lip}, lane ${ramp.offset}) / delivery ${section + 1} / seed ${seed}`,
        make: () => freshRun(makeCourse(section, seed), section),
        lane: (run, around) => {
          const d = run.distance;
          if (alley && d > ALLEY_START - 39 && d < ramp.lip) return d < ramp.lip - 30 ? 10.65 : ramp.offset;
          // A turbo flight off the opening ramp carries past the slice ramp, so the rider keeps off it from the start.
          if (eventTarget(run.course, d)) return;
          if ((d >= ramp.lip - 60 || (ramp.slices && d < 75)) && d < ramp.lip - 16) return around(ramp.offset);
          if (d >= ramp.lip - 16 && d < ramp.lip) return ramp.offset;
        },
        goal: run => run.countedLips.has(ramp.lip),
      });
    }
  }
  const result = sweep(jobs);
  report('ramps', result);
  console.log([...new Set([...count.keys()].map(k => k.split(' / ')[0]))].join(', '));
  assert.equal(result.failed.length, 0, result.failed.join('\n'));
});

test('the rooftop route and its second jump, with the turbo held', () => {
  const jobs: Job[] = [];
  for (const section of SECTIONS) {
    let found = 0;
    for (const seed of seeds(400, 700 + section * 500)) {
      const roof = makeCourse(section, seed).rooftop;
      if (!roof) continue;
      jobs.push({
        label: `rooftop / delivery ${section + 1} / seed ${seed}`,
        make: () => freshRun(makeCourse(section, seed), section),
        lane: run => (run.distance >= roof.launch && run.distance < roof.end
          ? run.onRooftop ? roof.ramp.offset : roof.offset : undefined),
        watch: run => { if (run.onRooftop) run.seen = 'roof'; },
        goal: run => run.seen === 'roof' && run.countedLips.has(roof.ramp.lip),
      });
      if (++found === 6) break;
    }
  }
  const result = sweep(jobs);
  report('rooftop', result);
  assert.equal(result.failed.length, 0, result.failed.join('\n'));
});

test('the alley, with the turbo held', () => {
  const jobs: Job[] = [];
  for (const section of SECTIONS) {
    let found = 0;
    for (const seed of seeds(400, 2500 + section * 500)) {
      if (!makeCourse(section, seed).alley) continue;
      jobs.push({
        label: `alley / delivery ${section + 1} / seed ${seed}`,
        make: () => freshRun(makeCourse(section, seed), section),
        lane: run => (run.distance > ALLEY_START - 39 && run.distance < ALLEY_END - 4 ? 10.65 : undefined),
        goal: run => run.alley,
      });
      if (++found === 6) break;
    }
  }
  const result = sweep(jobs);
  report('alley', result);
  assert.equal(result.failed.length, 0, result.failed.join('\n'));
});

const FREIGHT = [['gates', 'downtown'], ['cargo', 'port-electric'], ['squeeze', 'night-market'], ['pullout', 'beach-boulevard']] as const;

for (const [kind, district] of FREIGHT) {
  test(`freight ${kind}, with the turbo held`, () => {
    const jobs: Job[] = [];
    for (const section of [1, 3, 4]) {
      let found = 0;
      for (const seed of seeds(400, 4500 + section * 500)) {
        if (makeCourse(section, seed, district).freight?.kind !== kind) continue;
        jobs.push({
          label: `${kind} / delivery ${section + 1} / seed ${seed}`,
          make: () => freshRun(makeCourse(section, seed, district), section),
          goal: run => run.freightOutcome === 'clear',
        });
        if (++found === 6) break;
      }
    }
    const result = sweep(jobs);
    report(kind, result);
    assert.equal(jobs.length, 18);
    assert.equal(result.failed.length, 0, result.failed.join('\n'));
  });
}
