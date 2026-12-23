import { createRun, deliverySecondsLeft, step, type Run } from './game.ts';
import { ALLEY_END, ALLEY_START, clamp, collapseTarget, type Course } from './stage.ts';

export const orders = {
  care: ['Handle With Care', 'No crashes', 15],
  alley: ['Backstreet Special', 'Take Market Alley', 10],
  express: ['Express Order', 'Finish with 5 s', 20],
  air: ['Air Mail', '3 s airborne', 20],
  danger: ['Danger Pay', '4 close calls', 25],
  smash: ['Demolition Dinner', 'Smash 6 crates', 25],
} as const;
export type OrderId = keyof typeof orders;

export function meetsOrder(run: Run, id: OrderId) {
  switch (id) {
    case 'care': return run.hits === run.startHits;
    case 'alley': return run.alley;
    case 'express': return deliverySecondsLeft(run) >= 5;
    case 'air': return run.airTicks >= 180;
    case 'danger': return run.closeCalls - run.startNear >= 4;
    case 'smash': return run.crateCount >= 6;
  }
}

export function orderHint(run: Run) {
  const preview = run.deliveries > run.section;
  const id = preview ? run.incoming?.order : run.order;
  if (!id) return '';
  const [name, goal, reward] = orders[id];
  if (preview) return `Optional · ${goal} · +${reward} tips`;
  if (id === 'care' && !meetsOrder(run, id)) return '';
  const status = id !== 'care' && id !== 'express' && meetsOrder(run, id) ? 'Deliver to earn'
    : id === 'air' ? Math.floor(run.airTicks / 6) / 10 + '/3 s air'
    : id === 'danger' ? (run.closeCalls - run.startNear) + '/4 close calls'
    : id === 'smash' ? run.crateCount + '/6 crates' : goal;
  return `${name} · ${status} · +${reward}`;
}

// Prove feasibility on one continuous path. No cues reach progression or the live rider.
function* probe(course: Course, section: number, takeAlley: boolean, smash = false) {
  const run = createRun('run', course.seed);
  // The Slice Ramp is optional and adds no order: prove each one on the road as it is without it.
  run.course = { ...course, sliceTrail: undefined, ramps: course.ramps.filter(ramp => !ramp.slices) };
  run.section = run.deliveries = section;
  run.hazardAges = course.hazards.map(() => -1);
  run.hazardGaps = course.hazards.map(() => Infinity);
  let ticks = 0;
  while (run.phase === 'run') {
    if (++ticks % 40 === 0) yield;
    const d = run.distance;
    const { approach, flood, helicopter, truck } = course;
    const swing = helicopter && d >= helicopter.start ? helicopter.swings.find(s => s.distance + 3 > d) : undefined;
    let target = collapseTarget(course, d)?.offset ?? 0;
    if (flood && d >= flood.start && d < flood.scaffold.end) target = flood.scaffold.offset;
    if (swing) target = -3 * swing.side;
    if (truck && d > truck.ramp.lip - 50 && d < truck.ramp.lip) target = truck.ramp.offset;
    if (approach?.kind === 'roadworks' && d > approach.start && d < approach.barricades[1].distance + 4)
      target = d < approach.barricades[0].distance + 4 ? -3.2 : 3.2;
    if (approach?.kind === 'underpass' && d > approach.start && d < approach.ramp.lip)
      target = approach.ramp.offset;
    if (takeAlley && course.alley && d > ALLEY_START - 39 && d < ALLEY_END - 4) target = 10.65;
    if (d > 900) target = course.deliveryOffset;
    if (smash) {
      // Approach left of centre, then cross the seam during contact to hit both halves.
      const crate = course.hazards.find(h => h.kind === 'crates' && h.distance > d - 2 && h.distance < d + 38);
      if (crate) target = crate.offset + (crate.distance - d < run.speed * .135 ? 1.5 : -.75);
    }
    step(run, { steer: clamp((target - run.offset) * 1.4, -1, 1) }, () => {});
  }
  return run;
}

export function* prepareOrder(course: Course, section: number, previous?: OrderId) {
  if (!section) return;
  const paths = [yield* probe(course, section, false)];
  if (course.alley) paths.push(yield* probe(course, section, true));
  const enabled: OrderId[] = ['care', 'alley', 'express', 'air', 'danger'];
  const eligible = enabled.filter(id =>
    paths.some(run => run.phase === 'delivery' && meetsOrder(run, id)));
  if (course.hazards.filter(h => h.kind === 'crates').length >= 3) {
    const crates = yield* probe(course, section, false, true);
    if (crates.phase === 'delivery' && meetsOrder(crates, 'smash')) eligible.push('smash');
  }
  if (!eligible.length) return;
  const choices = eligible.length > 1 ? eligible.filter(id => id !== previous) : eligible;
  // Order salt v1, independent of the course generator.
  const hash = Math.imul(course.seed ^ 0x4f524401 ^ Math.imul(section + 1, 0x9e3779b1), 0x85ebca6b);
  return choices[((hash ^ (hash >>> 16)) >>> 0) % choices.length];
}

export function selectOrder(course: Course, section: number, previous?: OrderId) {
  const preparation = prepareOrder(course, section, previous);
  let result = preparation.next();
  while (!result.done) result = preparation.next();
  return result.value;
}
