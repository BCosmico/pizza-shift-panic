import test from 'node:test';
import assert from 'node:assert/strict';
import { eventPayload, makeCourse, MEGA_EVENTS, OPENING_GRADES, setSliceTrails } from '../src/stage.ts';
import type { OpeningGrade } from '../src/stage.ts';

// The Slice Trail only adds its own ramp, which differs with the road around it (tests/slices-additive.test.ts).
setSliceTrails('off');

// Every field below is a distance along the course, so it must move with `start`.
// Everything else (offsets, heights, lengths, sides) must not change.
const DISTANCE_FIELDS: Record<(typeof MEGA_EVENTS)[number], string[]> = {
  truck: ['ramp.lip', 'cars.*.distance'],
  collapse: ['ramp.lip', 'breaks.*.start', 'breaks.*.end'],
  flood: ['warning', 'surge', 'jets.*.distance', 'scaffold.start', 'scaffold.top', 'scaffold.descent',
    'scaffold.end', 'water.start', 'water.end', 'debris.*.distance'],
  helicopter: ['warning', 'swings.*.distance', 'wreck.*.distance', 'crash.distance'],
  bridge: ['warning', 'lift.start', 'lift.end', 'hinge', 'ramp.lip', 'ramp.landing', 'gap.start', 'gap.end',
    'gap.recover', 'landing', 'receivingDeck.start', 'receivingDeck.end', 'barrier.distance'],
  wreckingBall: ['warning', 'passes.*.distance', 'site.start', 'site.end', 'recover'],
  train: ['warning', 'tunnel', 'gate', 'crossing', 'recover', 'landing', 'ramp.lip', 'ramp.landing'],
  clouds: ['landing', 'ramp.lip', 'ramp.landing', 'clouds.*.touchdown', 'clouds.*.leave'],
};

function flatten(value: unknown, path: string[] = [], out = new Map<string, unknown>()) {
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) flatten(child, [...path, key], out);
  } else out.set(path.join('.'), value);
  return out;
}

for (const event of MEGA_EVENTS) {
  test(`${event}: every distance moves with start and nothing else does`, () => {
    for (let seed = 1; seed <= 50; seed++) {
      const base = flatten(eventPayload(event, seed % 3, seed));
      const moved = flatten(eventPayload(event, seed % 3, seed, 500));
      assert.equal(base.get('start'), 0);
      assert.equal(moved.get('start'), 500);
      assert.deepEqual([...moved.keys()], [...base.keys()]);
      for (const [path, value] of base) {
        if (path === 'start') continue;
        const shifts = DISTANCE_FIELDS[event].includes(path.replace(/\.\d+(?=\.|$)/g, '.*'));
        if (shifts) assert.ok(Math.abs((moved.get(path) as number) - (value as number) - 500) < 1e-9, path);
        else assert.equal(moved.get(path), value, path);
      }
    }
  });
}

test('the course outside the event stretch does not depend on the event or where it sits', () => {
  for (let index = 0; index < 120; index++) {
    const seed = Math.imul(index + 1, 0x9e3779b1) >>> 0;
    const section = index % 3;
    for (const district of [undefined, 'night-market', 'beach-boulevard'] as const) {
      const variants = MEGA_EVENTS.flatMap(event => [0, 500].map(start => makeCourse(section, seed, district, event, start)));
      for (const a of variants) {
        const b = variants[0];
        const outside = (from: number, to = from) =>
          [a.eventSpan, b.eventSpan].every(span => to < span.start || from > span.end);
        const view = (course: typeof a) => ({
          sections: course.sections,
          road: Array.from({ length: 101 }, (_, i) => [course.center(i * 10), course.elevation(i * 10)]),
          hazards: course.hazards.filter(h => outside(h.distance) && !course.truck?.cars.includes(h)),
          ramps: course.ramps.filter(r => outside(r.lip - r.length, r.landing ?? r.lip)
            && r !== (course.collapse ?? course.bridge ?? course.truck)?.ramp),
          pads: course.pads.filter(p => outside(p.distance - 6, p.distance + 6)),
          kerbs: course.kerbs.filter(k => outside(k.start, k.end)),
          sand: course.sand.filter(k => outside(k.start, k.end)),
        });
        assert.deepEqual(view(a), view(b), `seed ${seed} section ${section} ${district} ${a.event} ${a.eventSpan.start}`);
      }
      for (const course of variants) {
        const own = new Set(course.truck?.cars ?? []);
        const { start, end } = course.eventSpan;
        assert.ok(course.hazards.every(h => own.has(h) || h.distance < start || h.distance > end));
      }
    }
  }
});

test('the opening hill is a seeded climb, flat or descent', () => {
  const seen = new Set<OpeningGrade>();
  for (let seed = 1; seed <= 300; seed++) {
    const course = makeCourse(seed % 3, seed);
    seen.add(course.openingGrade);
    const rise = course.elevation(150) - course.elevation(0);
    if (course.openingGrade === 'flat') assert.equal(rise, 0, `seed ${seed} flat`);
    else if (course.openingGrade === 'climb') assert.ok(rise > 0, `seed ${seed} climb`);
    else assert.ok(rise < 0, `seed ${seed} descent`);
  }
  assert.deepEqual([...seen].sort(), [...OPENING_GRADES].sort());
});

// The section choices come from the shared course stream. These were recorded before the opening grade got
// its own draw, so they also prove the new stream left the existing picks and their order alone.
const RECORDED_SECTIONS: [number, ReturnType<typeof makeCourse>['sections']][] = [
  [1, { opening: 'uphill-switchback', approach: 'drainage', market: 'market-street', junction: 'pizza-fork',
    crossing: 'narrow-street', late: 'rooftop-chain', finish: 'court' }],
  [2, { opening: 'uphill-switchback', approach: 'roadworks', market: 'market-alley', junction: 'pizza-fork',
    crossing: 'narrow-street', late: 'rooftop-chain', finish: 'bay-jump' }],
  [3, { opening: 'uphill-switchback', approach: 'drainage', market: 'market-alley', junction: 'pizza-fork',
    crossing: 'twin-vans', late: 'rolling-street', finish: 'street-bay' }],
  [7, { opening: 'uphill-switchback', approach: 'underpass', market: 'market-street', junction: 'pizza-fork',
    crossing: 'narrow-street', late: 'rolling-street', finish: 'street-bay' }],
  [18, { opening: 'uphill-switchback', approach: 'underpass', market: 'market-street', junction: 'crosswalk',
    crossing: 'narrow-street', late: 'rooftop-chain', finish: 'court' }],
  [1250, { opening: 'boulevard', approach: 'roadworks', market: 'market-alley', junction: 'pizza-fork',
    crossing: 'narrow-street', late: 'rooftop-chain', finish: 'court' }],
  [448778, { opening: 'boulevard', approach: 'traffic-street', market: 'market-alley', junction: 'crosswalk',
    crossing: 'twin-vans', late: 'rooftop-chain', finish: 'street-bay' }],
];

test('the opening grade leaves every other course choice as it was', () => {
  for (const [seed, sections] of RECORDED_SECTIONS) {
    assert.deepEqual(makeCourse(seed % 3, seed).sections, sections, `seed ${seed}`);
  }
});

