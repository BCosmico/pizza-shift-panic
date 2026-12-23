// Node 24. Bots that ride whole shifts on the real simulation, for scripts/ticket-balance.mjs.
// Each bot looks ahead by stepping copies of the run toward a few lanes and steers for the best one. Skill is how far
// it looks, how often it decides, how late it reacts and how badly it holds the lane it chose.
import { createRun, step } from '../src/game.ts';
import { clamp, eventTarget } from '../src/stage.ts';

export const SKILLS = {
  novice: { look: 0.75, every: 34, late: 14, wobble: 1.5, lapse: 0.22, slices: 0.25 },
  casual: { look: 1.0, every: 24, late: 10, wobble: 0.95, lapse: 0.1, slices: 0.5 },
  good: { look: 1.5, every: 14, late: 5, wobble: 0.4, lapse: 0.02, slices: 0.9 },
};
const LANES = [-6, -4, -2, 0, 2, 4, 6];
const silent = () => {};

export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A copy the lookahead can step without touching the real run. The course itself is never changed by a step. */
export function copyRun(run) {
  const copy = { ...run };
  for (const key of ['hazardAges', 'hazardGaps', 'hazardSides']) copy[key] = run[key].slice();
  for (const key of ['countedLips', 'slicesCollected', 'passedHazards', 'usedPads', 'heliHits']) copy[key] = new Set(run[key]);
  for (const key of ['smashedCrates', 'struckTraffic']) copy[key] = new Map(run[key]);
  for (const key of ['cloudFlight', 'sand', 'loosePizza']) if (run[key]) copy[key] = { ...run[key] };
  return copy;
}

const toward = (run, lane) => ({ steer: clamp((lane - run.offset) * 1.4, -1, 1) });

function value(run, lane, look, wantsSlices) {
  const copy = copyRun(run);
  const { hits, deliveries, score } = run;
  const slices = run.slicesCollected.size;
  for (let tick = 0; tick < look * 60 && copy.phase === 'run'; tick++) step(copy, toward(copy, lane), silent);
  let worth = (copy.score - score) / 400 - (copy.hits - hits) * 6 - (copy.elapsed - run.elapsed) + (copy.distance - run.distance) / 40;
  if (copy.deliveries > deliveries) worth += 12;
  if (wantsSlices) worth += (copy.slicesCollected.size - slices) * 4;
  if (copy.distance > 780) worth -= Math.abs(copy.offset - copy.course.deliveryOffset) * 0.8;
  return worth - Math.abs(lane) * 0.02;
}

/** Rides one shift from the countdown to the timeout. `onCue(run, cue)` sees every cue in order. */
export function rideShift(seed, skill, rand, onCue) {
  const run = createRun('countdown', seed);
  let lane = 0;
  let next = 0;
  let due = -1;
  let wantsSlices = false;
  let section = -1;
  const emit = cue => onCue(run, cue);
  const normal = () => (rand() + rand() + rand() - 1.5) * 1.15;
  for (let tick = 0; tick < 60 * 900 && run.phase !== 'timeout'; tick++) {
    if (run.section !== section) {
      section = run.section;
      wantsSlices = rand() < skill.slices;
    }
    if (run.phase === 'run' && run.deliveries === run.section && tick % skill.every === 0 && rand() >= skill.lapse) {
      const goal = eventTarget(run.course, run.distance)?.offset;
      const slice = wantsSlices && run.sliceLaunch
        ? run.course.sliceTrail?.slices.find(s => s.distance > run.distance + 2)?.offset : undefined;
      const ramp = wantsSlices && run.course.sliceTrail && run.course.sliceTrail.ramp.lip > run.distance
        && run.course.sliceTrail.ramp.lip - run.distance < 60 ? run.course.sliceTrail.ramp.offset : undefined;
      const bay = run.distance > 780 ? run.course.deliveryOffset : undefined;
      let best = -Infinity;
      for (const option of [...LANES, goal, slice, ramp, bay]) {
        if (option === undefined) continue;
        let worth = value(run, option, skill.look, wantsSlices);
        // The road markings tell a rider where to go before the lookahead can.
        if (option === goal) worth += 3;
        if (option === slice) worth += 2;
        if (option === ramp) worth += 3;
        if (worth > best) { best = worth; next = option; }
      }
      next += normal() * skill.wobble;
      due = tick + skill.late;
    }
    if (tick === due) lane = next;
    step(run, run.phase === 'run' ? toward(run, run.deliveries > run.section ? 0 : lane) : { steer: 0 }, emit);
  }
  return run;
}

// Direct use: `node scripts/ticket-bots.mjs [shifts]` prints how well each skill rides, to judge the bots themselves.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) {
  for (const [name, skill] of Object.entries(SKILLS)) {
    const began = performance.now();
    const rand = random(7);
    const rows = [];
    for (let i = 0; i < Number(process.argv[2] ?? 6); i++) {
      let near = 0, slices = 0;
      const run = rideShift((rand() * 2 ** 32) >>> 0, skill, rand, (_, cue) => { near += cue === 'near'; slices += cue === 'slice'; });
      rows.push([run.deliveries, run.hits, near, run.jumps, slices, run.score, Math.round(run.totalTime)]);
    }
    console.log(name, Math.round(performance.now() - began) + ' ms', 'deliveries/hits/near/jumps/slices/score/seconds');
    console.log(rows.map(r => r.join('/')).join('  '));
  }
}
