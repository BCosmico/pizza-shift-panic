import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step, TOP_SPEED } from '../src/game.ts';
import { drive } from './order-driver.ts';
import type { Award, Cue, Run } from '../src/game.ts';
import {
  CRANE_LANE, CRANE_REACH, CRANE_RADIUS, CRANE_RIDER_HALF, clamp, craneBall, eventTarget, makeCourse, megaEvent, setEventPool,
  setEventStart,
} from '../src/stage.ts';

// Hand-picked seeds assume the event sits in the opening; pin it there for this file.
setEventStart(0);

const POOL = ['wreckingBall', 'truck'] as const;

// Seeds for each crane side, found under the Wrecking Ball pool. Delivery one draws from the pool, so the
// search has to run with the same pool the tests use.
function findCraneSeeds() {
  setEventPool(POOL);
  try {
    const bySide = new Map<number, number>();
    for (let seed = 0; seed <= 200 && bySide.size < 2; seed++) {
      if (megaEvent(0, seed) !== 'wreckingBall') continue;
      const side = makeCourse(0, seed).crane!.side;
      if (!bySide.has(side)) bySide.set(side, seed);
    }
    return bySide;
  } finally {
    setEventPool();
  }
}

const CRANE_SEEDS = findCraneSeeds();
const SIDES = [1, -1] as const;
const RIDE_UNTIL = 230;

function craneRun(seed: number, speed = TOP_SPEED) {
  const run = createRun('run', seed);
  assert.equal(run.course.event, 'wreckingBall');
  Object.assign(run, { speed, boostSpeed: speed, boost: 0, charge: 0 });
  return run;
}

// Steering-only driver: the target is a function of the run, and the steer is the proportional controller.
function ride(run: Run, aim: (run: Run) => number, until = RIDE_UNTIL) {
  const events: { cue: Cue; award?: Award }[] = [];
  let ticks = 0;
  while (run.phase === 'run' && run.distance <= until && ticks++ < 60 * 60) {
    step(run, { steer: clamp((aim(run) - run.offset) * 1.4, -1, 1) }, (cue, award) => {
      events.push({ cue, award });
    });
  }
  return { cues: events.map(event => event.cue), events };
}

const guided = (run: Run) => eventTarget(run.course, run.distance)?.offset ?? 0;
const crane = (run: Run) => run.course.crane!;
const craneCues = (cues: Cue[]) => cues.filter(cue => cue.startsWith('crane'));

for (const side of SIDES) {
  test(`guided rider clears the wrecking ball on crane side ${side} with one clear`, (context) => {
    setEventPool(POOL);
    context.after(() => setEventPool());
    const run = craneRun(CRANE_SEEDS.get(side)!);
    assert.equal(crane(run).side, side);
    const before = run.score;
    const { cues, events } = ride(run, guided);
    assert.equal(run.craneOutcome, 'clear');
    assert.equal(run.hits, 0);
    assert.deepEqual(craneCues(cues), ['craneWarning', 'craneSwing', 'craneSwing', 'craneClear']);
    const clears = events.filter(event => event.cue === 'craneClear').map(event => event.award!);
    // Exactly one clear cue, paid at least its base value (the combo multiplier may raise it).
    assert.equal(clears.length, 1);
    assert.ok(clears[0].points >= 300, `clear paid ${clears[0].points}`);
    assert.ok(run.score - before >= 300, `score rose by ${run.score - before}`);
  });

  test(`holding the marked half of pass 1 on crane side ${side} is one hit and no clear`, (context) => {
    setEventPool(POOL);
    context.after(() => setEventPool());
    const run = craneRun(CRANE_SEEDS.get(side)!);
    const marked = crane(run).passes[0].side * CRANE_REACH;
    const { cues } = ride(run, r => (r.distance < 100 ? marked : guided(r)));
    assert.equal(run.craneOutcome, 'hit');
    assert.equal(craneCues(cues).filter(cue => cue === 'craneHit').length, 1);
    assert.equal(cues.includes('craneClear'), false);
    assert.equal(run.hits, 1);
  });

  test(`after the hit on crane side ${side}, pass 2's marked half cannot strike again`, (context) => {
    setEventPool(POOL);
    context.after(() => setEventPool());
    const run = craneRun(CRANE_SEEDS.get(side)!);
    const first = crane(run).passes[0].side * CRANE_REACH;
    const second = crane(run).passes[1].side * CRANE_REACH;
    const { cues } = ride(run, r => (r.distance < 100 ? first : second));
    assert.equal(run.craneOutcome, 'hit');
    assert.equal(craneCues(cues).filter(cue => cue === 'craneHit').length, 1);
    assert.equal(run.hits, 1);
    assert.equal(run.phase, 'run');
  });

  test(`a boosted rider on crane side ${side} still cannot skip the ball`, (context) => {
    setEventPool(POOL);
    context.after(() => setEventPool());
    const run = createRun('run', CRANE_SEEDS.get(side)!);
    Object.assign(run, { speed: 40, boost: 3, boostSpeed: 40 });
    const marked = crane(run).passes[0].side * CRANE_REACH;
    const { cues } = ride(run, r => (r.distance < 100 ? marked : 0));
    assert.equal(run.craneOutcome, 'hit');
    assert.equal(craneCues(cues).filter(cue => cue === 'craneHit').length, 1);
    assert.equal(run.hits, 1);
  });
}

test('the second lane arrow leaves enough time for a full lane change before pass 2 turns dangerous', () => {
  // Both sides share the timing: the ball's pose depends only on rider distance, not on which half it marks.
  const seed = CRANE_SEEDS.get(1)!;
  setEventPool(POOL);
  let course;
  try {
    course = makeCourse(0, seed);
  } finally {
    setEventPool();
  }
  const { crane: event } = course;
  assert.ok(event);
  let switchDistance = -1;
  for (let d = 50; d < 200 && switchDistance < 0; d += 0.01) {
    if (eventTarget(course, d)?.offset !== eventTarget(course, d - 0.01)?.offset) switchDistance = d;
  }
  let dangerStart = -1;
  for (let d = 120.01; d < 200 && dangerStart < 0; d += 0.01) {
    if (craneBall(event, d).height - CRANE_RADIUS < 2.4) dangerStart = d;
  }
  assert.ok(switchDistance > 90 && switchDistance < 95, `switch at ${switchDistance.toFixed(2)} m`);
  assert.ok(dangerStart > 150 && dangerStart < 165, `danger at ${dangerStart.toFixed(2)} m`);
  const seconds = (dangerStart - switchDistance) / TOP_SPEED;
  assert.ok(seconds >= 1.2, `${seconds.toFixed(2)} s between the arrow and pass 2's danger`);
});

// Holds one fixed lateral offset through pass 1, then returns to the center. Returns whether the wrecking ball
// struck. The rider's offset is measured from the road center on the pass 1 side.
function strikesAtOffset(seed: number, offset: number) {
  const run = craneRun(seed);
  const side = crane(run).passes[0].side;
  const { cues } = ride(run, r => (r.distance < 100 ? side * offset : 0), 120);
  return cues.includes('craneHit');
}

for (const side of SIDES) {
  test(`the ball's strike zone on crane side ${side} spans the center line out to a measured outer rim`, (context) => {
    setEventPool(POOL);
    context.after(() => setEventPool());
    const seed = CRANE_SEEDS.get(side)!;
    // The center line is inside the zone: riding straight down the middle no longer clears the event.
    assert.equal(strikesAtOffset(seed, 0), true);
    assert.equal(strikesAtOffset(seed, 2), true);
    // Bisect between a rider 3 m out on the pass side (struck) and one 6 m out (clear).
    let low = 3;
    let high = 6;
    assert.equal(strikesAtOffset(seed, low), true);
    assert.equal(strikesAtOffset(seed, high), false);
    for (let step = 0; step < 30; step++) {
      const mid = (low + high) / 2;
      if (strikesAtOffset(seed, mid)) low = mid;
      else high = mid;
    }
    // Measured: the outer rim is CRANE_REACH + (CRANE_RADIUS + CRANE_RIDER_HALF - 0.35) = 4.17 m from center.
    const threshold = (low + high) / 2;
    assert.ok(threshold >= 3.9 && threshold <= 4.5, `outer rim ${threshold.toFixed(3)} m`);
    assert.ok(Math.abs(threshold - (CRANE_REACH + (CRANE_RADIUS + CRANE_RIDER_HALF - 0.35))) < 0.01);
    assert.equal(strikesAtOffset(seed, threshold - 0.05), true);
    assert.equal(strikesAtOffset(seed, threshold + 0.05), false);
  });

  test(`the safe lane opposite the marked half on crane side ${side} is clear of the ball by a wide margin`, (context) => {
    setEventPool(POOL);
    context.after(() => setEventPool());
    const seed = CRANE_SEEDS.get(side)!;
    // The guidance lane (-side * CRANE_LANE) is 5.6 m from the ball's low point, far outside the zone.
    assert.equal(strikesAtOffset(seed, -CRANE_LANE), false);
    assert.equal(strikesAtOffset(seed, -1), false);
  });
}

// Release sweep: every district at delivery 1 and at the 29 s floor (delivery 7), both crane sides and both opening
// profiles. Each row is a seed whose course has a clean steering-only route to the bay with time to spare.
const SWEEP: readonly (readonly [string, number, number, boolean])[] = [
  ['downtown', 0, 4, true],
  ['downtown', 0, 13, true],
  ['downtown', 0, 402, true],
  ['downtown', 0, 394, true],
  ['downtown', 6, 2, true],
  ['downtown', 6, 16, true],
  ['downtown', 6, 278, true],
  ['downtown', 6, 288, false],
  ['port-electric', 0, 4, true],
  ['port-electric', 0, 13, true],
  ['port-electric', 0, 402, true],
  ['port-electric', 0, 394, true],
  ['port-electric', 6, 16, true],
  ['port-electric', 6, 31, true],
  ['port-electric', 6, 281, true],
  ['port-electric', 6, 293, true],
  ['night-market', 0, 4, true],
  ['night-market', 0, 13, true],
  ['night-market', 0, 402, true],
  ['night-market', 0, 394, true],
  ['night-market', 6, 2, true],
  ['night-market', 6, 16, true],
  ['night-market', 6, 278, true],
  ['night-market', 6, 290, true],
  ['beach-boulevard', 0, 4, true],
  ['beach-boulevard', 0, 13, true],
  ['beach-boulevard', 0, 392, true],
  ['beach-boulevard', 0, 394, true],
  ['beach-boulevard', 6, 16, true],
  ['beach-boulevard', 6, 31, true],
  ['beach-boulevard', 6, 281, true],
  ['beach-boulevard', 6, 293, true],
];

test('every district, side and opening profile has a steering-only clear of both passes and a bay delivery with time left', () => {
  const covered = new Set<string>();
  for (const [districtId, section, seed, alley] of SWEEP) {
    const course = makeCourse(section, seed, districtId, 'wreckingBall');
    const trace = `${districtId}, delivery ${section + 1}, seed ${seed}`;
    covered.add([districtId, section, course.crane!.side, course.sections.opening].join('|'));
    const run = createRun('run', seed);
    Object.assign(run, {
      section, course, deliveries: section, hazardAges: course.hazards.map(() => -1),
      hazardGaps: course.hazards.map(() => Infinity),
    });
    const { left } = drive(run, alley);
    assert.equal(run.craneOutcome, 'clear', trace);
    assert.equal(run.phase, 'delivery', trace);
    assert.equal(run.hits, 0, trace);
    assert.ok(left > 0, trace);
  }
  assert.equal(covered.size, 32);
});

test('the crane result is cleared by the next course and never awarded twice across the connector', () => {
  const [districtId, section, seed, alley] = SWEEP[0];
  const course = makeCourse(section, seed, districtId, 'wreckingBall');
  const run = createRun('run', seed);
  Object.assign(run, {
    section, course, deliveries: section, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity),
  });
  drive(run, alley);
  assert.equal(run.craneOutcome, 'clear');
  const cues: Cue[] = [];
  while (run.phase === 'delivery') step(run, { steer: 0 }, cue => cues.push(cue));
  for (let frame = 0; frame < 600 && run.section === section; frame++) step(run, { steer: 0 }, cue => cues.push(cue));
  assert.equal(run.section, section + 1);
  assert.equal(run.craneOutcome, undefined);
  assert.equal(cues.filter(cue => cue === 'craneClear').length, 0);
});
