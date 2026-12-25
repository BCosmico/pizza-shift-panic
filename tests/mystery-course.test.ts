import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAY_SCORE_START, hazardOffset, makeCourse, MEGA_EVENTS, MYSTERY_MIN_OFFSET, MYSTERY_REACH, MYSTERY_WINDOW,
  setMysterySpots, setSliceTrails, surfaceAt, TRUCK_LEAD,
} from '../src/stage.ts';
import type { Course, MegaEvent } from '../src/stage.ts';

const sample = (count: number) => Array.from({ length: count }, (_, i) =>
  ({ seed: Math.imul(i + 1, 0x9e3779b1) >>> 0, section: i % 6 }));

/** Everything that must hold for a course's box, worked out from the course alone. */
function check(course: Course, label: string) {
  const { distance, offset } = course.mystery!;
  const near = (at: number, lead: number, exit = lead) => distance > at - lead && distance < at + exit;
  assert.ok(distance >= MYSTERY_WINDOW.start && distance <= MYSTERY_WINDOW.end && distance < BAY_SCORE_START - 60, label);
  assert.ok(Math.abs(offset) >= MYSTERY_MIN_OFFSET && Math.abs(offset) <= 6.5, `${label} offset ${offset}`);
  const { eventSpan, truck, rooftop, freight } = course;
  const from = truck ? truck.ramp.lip - TRUCK_LEAD : eventSpan.start;
  assert.ok(distance < from - 5 || distance > eventSpan.end + 5, `${label} in the event`);
  for (const feature of course.features) assert.ok(distance < feature.start || distance > feature.end, `${label} ${feature.kind}`);
  if (rooftop) assert.ok(distance < rooftop.launch || distance > rooftop.end, `${label} rooftop`);
  if (freight) assert.ok(distance < freight.warning || distance > freight.distance + 20, `${label} freight`);
  for (const ramp of course.ramps) {
    assert.ok(!near(ramp.lip, ramp.length, 0), `${label} on a ramp deck`);
    // Neither in the lane of a jump nor where it can carry.
    if (near(ramp.lip, ramp.length, (ramp.landing ?? ramp.lip + 40) - ramp.lip)) {
      assert.ok(Math.abs(offset - ramp.offset) > ramp.halfWidth + MYSTERY_REACH, `${label} ramp lane`);
    }
  }
  for (const pad of course.pads) assert.ok(!near(pad.distance, 10), `${label} pad`);
  for (const slice of course.sliceTrail?.slices ?? []) assert.ok(!near(slice.distance, 10), `${label} slice`);
  // A rider who holds the box's line from well before it to well after it stays on the road and out of everything.
  for (let at = distance - 16; at <= distance + 20; at += 0.5) {
    assert.ok(Math.abs(offset) <= course.roadWidth(at) - 0.55, `${label} off the road at ${at}`);
    assert.equal(surfaceAt(course, at, offset), 'road', `${label} sand`);
    for (const hazard of course.hazards) {
      const depth = hazard.crossing ? hazard.width : hazard.length;
      if (Math.abs(hazard.distance - at) > depth + 0.75) continue;
      const half = hazard.crossing ? hazard.length : hazard.width;
      for (const speed of hazard.crossing ? [33, 48, 56] : [33]) {
        const age = Math.max(0, (hazard.crossingLead ?? 70) - (hazard.distance - at)) / (hazard.kind === 'foodcart' ? 32 : speed);
        assert.ok(Math.abs(offset - hazardOffset(hazard, age)) - half >= 0.52, `${label} ${hazard.kind} at ${at}`);
      }
    }
  }
}

test('2,000 courses carry a fair box spot', () => {
  let none = 0;
  let beside = 0;
  for (const { seed, section } of sample(2000)) {
    const course = makeCourse(section, seed);
    if (!course.mystery) { none++; continue; }
    check(course, `seed ${seed} delivery ${section + 1}`);
    const { distance, offset } = course.mystery;
    if (course.hazards.some(hazard => !hazard.crossing && Math.abs(hazard.distance - distance) <= 3
      && Math.abs(Math.abs(hazard.offset - offset) - hazard.width - 1.7) < 1e-9)) beside++;
  }
  assert.ok(none <= 2, `${none} courses without a spot`);
  assert.ok(beside > 1000, `${beside} beside a hazard`);
});

test('the spot stays out of every mega event', () => {
  for (const event of MEGA_EVENTS as readonly MegaEvent[]) {
    for (const { seed, section } of sample(80)) {
      const course = makeCourse(section, seed, undefined, event);
      if (course.mystery) check(course, `${event} seed ${seed} delivery ${section + 1}`);
    }
  }
});

/** Everything a course holds but the box, with its road sampled. */
const content = ({ mystery, roadWidth, center, elevation, ...course }: Course) =>
  ({ ...course, road: Array.from({ length: 201 }, (_, i) => [roadWidth(i * 5), center(i * 5), elevation(i * 5)]) });

test('placing the box changes nothing else, and trails off do not move it', (context) => {
  context.after(() => { setMysterySpots(); setSliceTrails(); });
  for (const { seed, section } of sample(150)) {
    const on = makeCourse(section, seed);
    setMysterySpots(false);
    const off = makeCourse(section, seed);
    setMysterySpots();
    assert.ok(!('mystery' in off));
    assert.deepEqual(content(on), content(off));
    assert.deepEqual(makeCourse(section, seed).mystery, on.mystery);
    setSliceTrails('off');
    assert.deepEqual(makeCourse(section, seed).mystery, on.mystery);
    setSliceTrails();
  }
});
