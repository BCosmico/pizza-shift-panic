import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, deliveryLimit, deliverySecondsLeft, step, TOP_SPEED } from '../src/game.ts';
import type { Run } from '../src/game.ts';
import {
  ALLEY_END, ALLEY_START, BUS_HALF_ACROSS, clamp, CRANE_REACH, DISTRICT_POOL, eventTarget, freightPose, hazardOffset,
  legalEventStarts, makeCourse, MEGA_EVENTS, OPENING_GRADES,
} from '../src/stage.ts';
import type { Course, DistrictId, MegaEvent } from '../src/stage.ts';

// Event placement sweep. Every event is run at its legal starts (control 0, early, middle, late) on every district,
// on each opening grade (climb, flat, descent) and at delivery 4, which is the 29 s floor. Routes are steered by
// the driver below and nothing else: it follows `eventTarget` and steers around ordinary hazards and freight.

const SECTION = 3;
const PER_GRADE = 2;
const EARLY_TARGET = 60;
const MIDDLE_TARGET = 300;
const HIT_TOLERANCE = 2;

type Mode = 'guided' | 'boosted' | 'mistake';

// The opening grade depends only on the seed, section and not on district or event. Two seeds per grade.
function seedsByGrade() {
  const found = new Map<string, number[]>(OPENING_GRADES.map(grade => [grade, []]));
  for (let seed = 0; seed < 500 && [...found.values()].some(list => list.length < PER_GRADE); seed++) {
    const grade = makeCourse(SECTION, seed, 'downtown', undefined, 0).openingGrade;
    const list = found.get(grade)!;
    if (list.length < PER_GRADE) list.push(seed);
  }
  return found;
}
const SEEDS = seedsByGrade();

// Same structure list makeCourse uses to decide legal starts, read from the course.
function structuresOf(course: Course) {
  return [
    ...course.features.map(feature => ({ start: feature.start, end: feature.end + 8 })),
    ...(course.freight ? [{ start: course.freight.warning - 8, end: course.freight.distance + 32 }] : []),
    ...(course.alley ? [{ start: ALLEY_START - 20, end: ALLEY_END + 20 }] : []),
    ...(course.rooftop ? [{ start: course.rooftop.launch - 15, end: course.rooftop.end + 6 }] : []),
  ];
}

function startRun(seed: number, district: DistrictId, event: MegaEvent, start: number): Run {
  const course = makeCourse(SECTION, seed, district, event, start);
  const run = createRun('run', seed);
  Object.assign(run, {
    section: SECTION, course, deliveries: SECTION, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity), hazardSides: course.hazards.map(() => 0),
  });
  return run;
}

// The lane a rider deliberately gets wrong for one event: the wrong side of the ramp, break, flood, swing or pass.
function wrongLane(run: Run): number | undefined {
  const { course } = run;
  const d = run.distance;
  const truck = course.truck;
  if (truck && d > truck.ramp.lip - 50 && d < truck.ramp.lip) return -truck.ramp.offset;
  const mega = eventTarget(course, d);
  if (!mega) return undefined;
  if (course.crane) return -Math.sign(mega.offset) * CRANE_REACH;
  return -mega.offset;
}

// Lateral offsets of a rider's per-tick speed model. Boosts bleed off at 19 m/s^2 toward top speed.
const DT = 0.02;
function speedAfter(speed: number, seconds: number) {
  return speed > TOP_SPEED ? Math.max(TOP_SPEED, speed - 19 * seconds) : Math.min(TOP_SPEED, speed + 15 * seconds);
}
function timeFor(metres: number, speed: number) {
  let seconds = 0;
  let travelled = 0;
  while (travelled < metres && seconds < 6) {
    travelled += Math.max(speedAfter(speed, seconds), 6) * DT;
    seconds += DT;
  }
  return seconds;
}
function signedTime(metres: number, speed: number) {
  return metres >= 0 ? timeFor(metres, speed) : -timeFor(-metres, speed);
}

const LOOK = 45;
const CROSS_LOOK = 45;

// Lanes blocked by ordinary hazards and freight near the rider. Each band is the lateral range a hazard can reach
// while the game checks it, plus the rider's half width and a margin. The rider takes the nearest free lane.
function avoid(run: Run, want: number): number {
  const { course } = run;
  const d = run.distance;
  const speed = Math.max(run.speed, 10);
  const blocked: [number, number][] = [];
  course.hazards.forEach((h, index) => {
    if (run.passedHazards.has(index) || h.kind === 'beachball') return;
    const crossing = h.crossing !== undefined;
    const halfDepth = crossing ? h.width : h.length;
    const halfWidth = crossing ? h.length : h.width;
    const gap = h.distance - d;
    if (gap < -(halfDepth + 0.75) || gap > (crossing ? CROSS_LOOK : LOOK)) return;
    const need = halfWidth + 0.52 + 0.6;
    if (!crossing) {
      blocked.push([h.offset - need, h.offset + need]);
      return;
    }
    // The game checks a crossing hazard from halfDepth + 0.75 before it until the same distance past it.
    const lead = h.crossingLead ?? 70;
    const age = run.hazardAges[index];
    const reach = halfDepth + 0.75;
    const ageAt = (gapX: number) => {
      // A food cart rolls on distance, timed at top speed, so boosts cannot move its pass point.
      if (h.kind === 'foodcart') return Math.max(0, lead - gapX) / TOP_SPEED;
      if (age >= 0) return age + signedTime(gap - gapX, run.speed);
      const entry = gap - lead;
      const entrySpeed = entry > 0 ? speedAfter(run.speed, timeFor(entry, run.speed)) : run.speed;
      return timeFor(lead - gapX, entrySpeed);
    };
    const samples = [reach, 0, -reach].map(gapX => hazardOffset(h, ageAt(gapX)));
    blocked.push([Math.min(...samples) - need, Math.max(...samples) + need]);
  });
  const freight = course.freight;
  if (freight && freight.kind !== 'squeeze') {
    // Freight settles into its final pose by `settle`. Contact is tested against the road centre at each distance
    // across the panel's depth, so the band covers the bend over that window.
    for (const panel of freightPose(freight, freight.settle)) {
      const gap = panel.distance - d;
      const reach = panel.depth / 2 + 0.75;
      if (gap < -reach || gap > LOOK) continue;
      const half = freight.kind === 'pullout' ? BUS_HALF_ACROSS : panel.width / 2;
      const ats = [-reach, 0, reach].map(dz => panel.offset + course.center(panel.distance) - course.center(panel.distance + dz));
      blocked.push([Math.min(...ats) - half - 0.52 - 0.6, Math.max(...ats) + half + 0.52 + 0.6]);
    }
  }
  const limit = course.roadWidth(d) - 1.3;
  const pick = (margin: number) => {
    const free = (lane: number) => Math.abs(lane) <= limit && blocked.every(([lo, hi]) => lane <= lo - margin || lane >= hi + margin);
    const candidates = [want, ...blocked.flatMap(([lo, hi]) => [lo - margin - 0.001, hi + margin + 0.001])];
    const options = candidates.filter(free);
    return options.length ? options.reduce((best, lane) => (Math.abs(lane - want) < Math.abs(best - want) ? lane : best)) : undefined;
  };
  // Prefer a lane with room to spare when it is close to the nearest free one; otherwise take the nearest.
  const near = pick(0);
  const roomy = pick(0.3);
  if (near === undefined) return roomy ?? want;
  return roomy !== undefined && Math.abs(roomy - near) <= 1.5 ? roomy : near;
}

/** A lane to hold on the approach to an ordinary obstacle the driver could not work out by itself. */
interface Detour { at: number; lane: number; lead: number }

function aim(run: Run, mode: Mode, detours: readonly Detour[] = []): number {
  const { course } = run;
  const d = run.distance;
  const truck = course.truck;
  const mega = eventTarget(course, d);
  const rampWindow = Boolean(truck && d > truck.ramp.lip - 50 && d < truck.ramp.lip);
  if (mode === 'mistake' && run.hits === 0) {
    const wrong = wrongLane(run);
    if (wrong !== undefined) return clamp(wrong, -limitOf(run), limitOf(run));
  }
  let want = 0;
  if (rampWindow) want = truck!.ramp.offset;
  else if (mega) want = mega.offset;
  else if (d > 900) want = course.deliveryOffset;
  // An event's lane is the rider's job and wins over ordinary hazards. Other road is steered around them.
  const guided = rampWindow || mega !== undefined || d > 900;
  if (!guided) {
    const detour = detours.find(({ at, lead }) => run.distance > at - lead && run.distance < at + 3);
    want = detour ? detour.lane : avoid(run, want);
  }
  return clamp(want, -limitOf(run), limitOf(run));
}

const limitOf = (run: Run) => run.course.roadWidth(run.distance) - 1.3;

interface Hit { distance: number; contact: string }

// Steering-only route to the end of the delivery, or the run's end. Hits are recorded as the run counts them.
function drive(run: Run, mode: Mode, detours: readonly Detour[]) {
  if (mode === 'boosted') Object.assign(run, { speed: 40, boost: 3, boostSpeed: 40 });
  const hits: Hit[] = [];
  let ticks = 0;
  while (run.phase === 'run' && ticks++ < 60 * 40) {
    const before = run.hits;
    const target = aim(run, mode, detours);
    step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, () => {});
    if (run.hits > before) hits.push({ distance: run.distance, contact: run.contact ?? '' });
  }
  const { course } = run;
  const outcome = course.truck ? run.truckOutcome : course.collapse ? run.collapseOutcome
    : course.flood ? run.floodOutcome : course.helicopter ? run.heliOutcome
      : course.bridge ? run.bridgeOutcome : run.craneOutcome;
  return {
    phase: run.phase, left: deliverySecondsLeft(run), hits, outcome, distance: run.distance,
    falling: run.falling, eventEnd: course.eventSpan.end,
  };
}

// Hits on ordinary road are retried with a held lane. A route only fails there if no lane gets past the obstacle.
function route(make: () => Run, mode: Mode) {
  const detours: Detour[] = [];
  let best = drive(make(), mode, detours);
  for (let attempt = 0; attempt < 4; attempt++) {
    const { start, end } = make().course.eventSpan;
    const blocker = best.hits.find(hit => hit.distance < start || hit.distance > end);
    if (!blocker) break;
    let fixed: ReturnType<typeof drive> | undefined;
    // A crossing vehicle can need the lane taken early, so a longer approach is tried after the short one.
    search: for (const lead of [45, 90]) {
      for (const lane of [0, -1, 1, -2, 2, -2.75, 2.75, -3.5, 3.5, -4.25, 4.25, -5, 5, -5.75, 5.75, -6.5, 6.5]) {
        const retry = drive(make(), mode, [...detours, { at: blocker.distance, lane, lead }]);
        if (retry.hits.every(hit => Math.abs(hit.distance - blocker.distance) > 15) && retry.hits.length < best.hits.length) {
          detours.push({ at: blocker.distance, lane, lead });
          fixed = retry;
          break search;
        }
      }
    }
    if (!fixed) break;
    best = fixed;
  }
  return best;
}

const label = (c: Case) => `${c.event} / ${c.district} / delivery ${SECTION + 1} / seed ${c.seed} (${c.grade}) / start ${c.start} (${c.band})`;
const describe = (r: ReturnType<typeof route>) => `phase ${r.phase}, ${r.left.toFixed(2)} s left, ${r.hits.length} hits `
  + `[${r.hits.map(h => `${h.contact} at ${h.distance.toFixed(1)} m`).join('; ')}], outcome ${r.outcome ?? 'none'}`;

interface Case { event: MegaEvent; district: DistrictId; grade: string; seed: number; start: number; band: string }

// Legal starts for one event: control 0, the legal start nearest 60 m (early), nearest 300 m (middle) and the last
// legal start (late). Each seed from each grade is paired with each district.
function casesFor(event: MegaEvent): Case[] {
  const cases: Case[] = [];
  for (const district of DISTRICT_POOL) for (const [grade, seeds] of SEEDS) for (const seed of seeds) {
    const base = makeCourse(SECTION, seed, district, event, 0);
    const legal = legalEventStarts(event, SECTION, seed, structuresOf(base), base.elevation);
    const nearest = (target: number) => legal.reduce((best, s) => (Math.abs(s - target) < Math.abs(best - target) ? s : best));
    const picks: [string, number][] = [
      ['control', 0], ['early', nearest(EARLY_TARGET)], ['middle', nearest(MIDDLE_TARGET)], ['late', legal[legal.length - 1]],
    ];
    const seen = new Set<number>();
    for (const [band, start] of picks) {
      if (seen.has(start)) continue;
      seen.add(start);
      cases.push({ event, district, grade, seed, start, band });
    }
  }
  return cases;
}

test('the shortest clock applies: delivery 4 runs on the 29 s floor', () => {
  assert.equal(deliveryLimit(SECTION), 29);
});

test('the sweep covers every event, district, opening grade and start band with grade-matched seeds', () => {
  const all = MEGA_EVENTS.flatMap(casesFor);
  assert.deepEqual([...new Set(all.map(c => c.event))].sort(), [...MEGA_EVENTS].sort());
  assert.deepEqual([...new Set(all.map(c => c.district))].sort(), [...DISTRICT_POOL].sort());
  assert.deepEqual([...new Set(all.map(c => c.grade))].sort(), [...OPENING_GRADES].sort());
  for (const band of ['control', 'early', 'middle', 'late']) assert.ok(all.some(c => c.band === band), band);
  for (const c of all) assert.equal(makeCourse(SECTION, c.seed).openingGrade, c.grade, label(c));
  console.log(`placement sweep: ${all.length} routes per mode`);
});

for (const event of MEGA_EVENTS) {
  test(`steering-only rider clears ${event} at every legal start and reaches the bay with time left`, () => {
    const cases = casesFor(event);
    const failures: string[] = [];
    for (const c of cases) {
      const r = route(() => startRun(c.seed, c.district, c.event, c.start), 'guided');
      if (r.phase !== 'delivery' || r.left <= 0 || r.hits.length > 0 || r.outcome !== 'clear') {
        failures.push(`${label(c)}: ${describe(r)}`);
      }
    }
    assert.equal(failures.length, 0, `${failures.length} of ${cases.length} routes failed:\n${failures.join('\n')}`);
  });

  test(`boosted approach to ${event} does not fall or skip a hazard at any legal start`, () => {
    const cases = casesFor(event);
    const failures: string[] = [];
    for (const c of cases) {
      const r = route(() => startRun(c.seed, c.district, c.event, c.start), 'boosted');
      if (r.phase !== 'delivery' || r.left <= 0 || r.hits.length > 0 || r.outcome !== 'clear') {
        failures.push(`${label(c)}: ${describe(r)}`);
      }
    }
    assert.equal(failures.length, 0, `${failures.length} of ${cases.length} boosted routes failed:\n${failures.join('\n')}`);
  });

  test(`a wrong lane on ${event} costs one wipeout and the rider recovers on road`, () => {
    const cases = casesFor(event);
    const failures: string[] = [];
    const reached: Record<string, [number, number]> = { control: [0, 0], early: [0, 0], middle: [0, 0], late: [0, 0] };
    for (const c of cases) {
      const r = route(() => startRun(c.seed, c.district, c.event, c.start), 'mistake');
      // Hits counted while the event is still under way: the wrong lane's own wipeout.
      const eventHits = r.hits.filter(h => h.distance <= r.eventEnd + HIT_TOLERANCE).length;
      const recovered = r.falling === undefined && r.distance > r.eventEnd;
      reached[c.band][1]++;
      if (r.phase === 'delivery' && r.left > 0) reached[c.band][0]++;
      if (eventHits !== 1 || !recovered) failures.push(`${label(c)}: ${describe(r)}, event hits ${eventHits}, recovered ${recovered}`);
    }
    // Recorded, not asserted: whether a late wrong lane can still reach the bay.
    console.log(`${event} wrong lane reaches the bay (reached/total): ${Object.entries(reached).map(([b, [ok, n]]) => `${b} ${ok}/${n}`).join(', ')}`);
    assert.equal(failures.length, 0, `${failures.length} of ${cases.length} wrong-lane routes failed:\n${failures.join('\n')}`);
  });
}
