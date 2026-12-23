import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLEY_END, ALLEY_START, DISTRICT_POOL, EVENT_END, makeCourse, MEGA_EVENTS, PROTOTYPE_EVENTS } from '../src/stage.ts';

test('events start anywhere that keeps their stretch off the course structures', () => {
  const events = [...MEGA_EVENTS, ...PROTOTYPE_EVENTS];
  const bands = new Map<string, number[]>(events.map(event => [event, [0, 0, 0]]));
  for (let index = 0; index < 600; index++) {
    const seed = Math.imul(index + 1, 0x9e3779b1) >>> 0;
    const section = index % 4;
    for (const district of DISTRICT_POOL) for (const event of events) {
      const course = makeCourse(section, seed, district, event);
      const { start, end } = course.eventSpan;
      const label = `${event} seed ${seed} delivery ${section + 1} ${district} ${start}-${end}`;
      const origin = (course.collapse ?? course.bridge ?? course.flood ?? course.helicopter ?? course.crane ?? course.train ?? course.clouds ?? course.truck)!.start;
      assert.ok(end <= EVENT_END, label);
      assert.equal(makeCourse(section, seed, district, event).eventSpan.start, start, label);
      for (const feature of course.features) assert.ok(end < feature.start || start > feature.end, label);
      if (course.freight) assert.ok(end < course.freight.warning || start > course.freight.distance, label);
      if (course.rooftop) assert.ok(end < course.rooftop.launch || start > course.rooftop.end, label);
      if (course.alley && origin) assert.ok(end < ALLEY_START || start > ALLEY_END, label);
      bands.get(event)![origin < 150 ? 0 : origin < 450 ? 1 : 2]++;
    }
  }
  for (const [event, [early, mid, late]] of bands) {
    const total = early + mid + late;
    console.log(`${event}: early ${early}, mid ${mid}, late ${late} of ${total}`);
    for (const count of [early, mid, late]) assert.ok(count > total * 0.05, event);
  }
});

test('an opening truck still follows the opening ramp', () => {
  for (let index = 0; index < 100; index++) {
    const { ramps, truck } = makeCourse(index % 4, Math.imul(index + 1, 0x9e3779b1) >>> 0, undefined, 'truck', 0);
    assert.ok(ramps.some(ramp => ramp.lip < 70 && !ramp.truckJump), `seed index ${index}`);
    assert.ok(truck!.ramp.lip >= 119);
  }
});

test('events start mid-course on later deliveries, replacing the freight obstacle they reach', () => {
  let mid = 0, replaced = 0;
  for (let index = 0; index < 600; index++) {
    const seed = Math.imul(index + 1, 0x9e3779b1) >>> 0;
    const course = makeCourse(1 + index % 3, seed, undefined, MEGA_EVENTS[index % MEGA_EVENTS.length]);
    const { start, end } = course.eventSpan;
    if (start >= 150 && start < 450) mid++;
    if (!course.freight) replaced++;
    else assert.ok(end < course.freight.warning - 8 || start > course.freight.distance + 32, `seed ${seed}`);
  }
  console.log(`later deliveries: ${mid} of 600 start mid-course, ${replaced} replace the freight obstacle`);
  assert.ok(mid > 60);
  assert.ok(replaced > 0 && replaced < 600);
});
