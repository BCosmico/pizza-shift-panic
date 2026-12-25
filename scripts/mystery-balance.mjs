// Node 24. Pacing study for Mystery Boxes (plans/MYSTERY_BOX_PLAN.md, slice M6):
// `node scripts/mystery-balance.mjs [shifts] [bots] [skills] [players] [horizon]`
// Defaults: 10 shifts per bot, 6 bots per skill, casual and novice, 4000 players, 600 shifts. At most 6 workers.
// Step 1 rides real shifts with a box on every delivery: no box (baseline), a box the bot ignores, and a box it goes for.
// Step 2 feeds the measured rates into simulated players, who use the real offer, prize and event rules in src/mystery.ts.
// Every random stream is seeded, so the same options print the same tables. Bots are not people: use the numbers to tune.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createRun, step } from '../src/game.ts';
import { MYSTERY_REACH, clamp, eventTarget } from '../src/stage.ts';
import { emptyMystery, eventPrizes, finishDelivery, offerBox, prizes, rollEventDrop, rollPrize } from '../src/mystery.ts';
import { SKILLS, copyRun, random } from './ticket-bots.mjs';

const WORKERS = 6;
const LANES = [-6, -4, -2, 0, 2, 4, 6];
const silent = () => {};
/** none is the baseline with no box. ignore and goFor both ride with a box on every delivery. */
const BEHAVIORS = ['none', 'ignore', 'goFor'];
/** Items a player can find: every prize in the tables plus the two event drops. */
const TOTAL = Object.values(prizes).reduce((sum, list) => sum + list.length, 0) + Object.keys(eventPrizes).length;
/** A goFor bot turns for the box within this many metres, unless a hazard in its own lane is closer. */
const SPOT_AHEAD = 60;
const AVOID_AHEAD = 30;

const nameSum = name => [...name].reduce((sum, c) => sum + c.charCodeAt(0), 0);
const toward = (run, lane) => ({ steer: clamp((lane - run.offset) * 1.4, -1, 1) });

// The lookahead from scripts/ticket-bots.mjs, unchanged.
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

/** A hazard close ahead in the lane the bot is in: it is dodging, so it does not turn for the box. */
const avoiding = run => run.course.hazards.some(h => h.distance > run.distance && h.distance - run.distance < AVOID_AHEAD
  && Math.abs(h.offset - run.offset) < h.width / 2 + 1.5);

/**
 * Rides one shift like rideShift in scripts/ticket-bots.mjs, with the same decisions and random draws. Adds a box on
 * every delivery and counts it: a course is offered a box, reached when the scooter passes its spot, and taken on a grab.
 * 'goFor' steers to the spot when it is within SPOT_AHEAD and the rider is not avoiding a hazard.
 */
export function rideBoxes(seed, skill, rand, mode) {
  const run = createRun('countdown', seed);
  const boxes = mode !== 'none';
  const out = { courses: 0, reached: 0, taken: 0, flood: 0, crane: 0 };
  let course = run.course;
  let reached = false;
  let lane = 0, next = 0, due = -1, wantsSlices = false, section = -1;
  const settle = () => {
    if (!boxes) return;
    out.courses++;
    out.reached += reached ? 1 : 0;
  };
  run.mysteryHere = boxes;
  const emit = cue => {
    // The game clears the flag at the delivery; the caller sets it again for the next course.
    if (cue === 'deliver') run.mysteryHere = boxes;
    if (cue === 'mysteryGrab') out.taken++;
    if (cue === 'floodClear') out.flood++;
    if (cue === 'craneClear') out.crane++;
  };
  for (let tick = 0; tick < 60 * 900 && run.phase !== 'timeout'; tick++) {
    if (run.course !== course) {
      settle();
      course = run.course;
      reached = false;
    }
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
        if (option === goal) worth += 3;
        if (option === slice) worth += 2;
        if (option === ramp) worth += 3;
        if (worth > best) { best = worth; next = option; }
      }
      const spot = run.course.mystery;
      if (mode === 'goFor' && run.mystery !== 'carried' && spot && spot.distance > run.distance
        && spot.distance - run.distance <= SPOT_AHEAD && !avoiding(run)) next = spot.offset;
      next += (rand() + rand() + rand() - 1.5) * 1.15 * skill.wobble;
      due = tick + skill.late;
    }
    if (tick === due) lane = next;
    const before = run.distance, beforeOffset = run.offset;
    step(run, run.phase === 'run' ? toward(run, run.deliveries > run.section ? 0 : lane) : { steer: 0 }, emit);
    // Reached: the scooter passes the spot's distance within reach of its offset, as the grab needs (height aside).
    const spot = course.mystery;
    if (boxes && !reached && run.course === course && spot && before < spot.distance && run.distance >= spot.distance) {
      const t = (spot.distance - before) / (run.distance - before);
      reached = Math.abs(beforeOffset + (run.offset - beforeOffset) * t - spot.offset) <= MYSTERY_REACH;
    }
  }
  settle();
  return { deliveries: run.deliveries, hits: run.hits, time: run.totalTime, ...out };
}

/** The shifts of one bot: the same seeds and bot stream for every behavior, so the rides pair up. */
function rideJob({ skill, bot, shifts }) {
  const master = random(bot * 6007 + nameSum(skill) * 15485863 + 9);
  return Array.from({ length: shifts }, () => {
    const seed = (master() * 2 ** 32) >>> 0;
    return Object.fromEntries(BEHAVIORS.map(mode => [mode, rideBoxes(seed, SKILLS[skill], random(seed ^ 0x5bd1e995), mode)]));
  });
}

/**
 * One player over `horizon` shifts, using the real rules. Each shift has the measured number of deliveries. Each course
 * is an attempt: offer, grab, event drops, then the delivery. The last attempt of a shift times out and does not
 * finish, so an unclaimed box carries over, as in the game. Prizes open at once, as on the results screen.
 */
function play(rates, rand, horizon, acc) {
  let state = emptyMystery();
  const owned = new Set();
  const first = {};
  let found = 0, shiftTips = 0, shiftBoxes = 0;
  const open = (prize, shift, box) => {
    if (box) {
      shiftBoxes++;
      first.box ??= shift;
      if (prize.rarity === 'epic' || prize.rarity === 'legendary') first.epic ??= shift;
      if (prize.rarity === 'legendary') first.legendary ??= shift;
    }
    if ('tips' in prize) { shiftTips += prize.tips; return; }
    owned.add(`${prize.slot}:${prize.id}`);
    found++;
    if (prize.event) first[prize.event === 'flood' ? 'duck' : 'cone'] ??= shift;
    if (found === TOTAL) first.all ??= shift;
  };
  for (let shift = 1; shift <= horizon; shift++) {
    const deliveries = rates.deliveries[Math.floor(rand() * rates.deliveries.length)];
    shiftTips = 0;
    shiftBoxes = 0;
    for (let attempt = 0; attempt <= deliveries; attempt++) {
      state = offerBox(state, rand);
      if (state.offered === true && rand() < rates.take) {
        const rolled = rollPrize(state, owned, rand);
        state = { ...rolled.state, unopened: [] };
        open(rolled.prize, shift, true);
      }
      if (rand() < rates.flood) {
        const rolled = rollEventDrop(state, 'flood', owned, rand);
        state = { ...rolled.state, unopened: [] };
        if (rolled.prize) open(rolled.prize, shift, false);
      }
      if (rand() < rates.crane) {
        const rolled = rollEventDrop(state, 'crane', owned, rand);
        state = { ...rolled.state, unopened: [] };
        if (rolled.prize) open(rolled.prize, shift, false);
      }
      if (attempt < deliveries) state = finishDelivery(state);
    }
    acc.found[shift] += found;
    acc.tips[shift] += shiftTips;
    acc.boxes[shift] += shiftBoxes;
  }
  return first;
}

function playJob({ skill, rates, from, to, horizon }) {
  const acc = { found: new Array(horizon + 1).fill(0), tips: new Array(horizon + 1).fill(0), boxes: new Array(horizon + 1).fill(0), players: [] };
  for (let p = from; p < to; p++) acc.players.push(play(rates, random(p * 7919 + nameSum(skill) * 104729 + 3), horizon, acc));
  return acc;
}

if (!isMainThread) {
  parentPort.postMessage(workerData.map(job => ({ id: job.id, result: job.kind === 'ride' ? rideJob(job) : playJob(job) })));
}

/** Runs jobs on at most WORKERS threads. Results come back sorted by job id, so the sums are the same every run. */
function runJobs(jobs) {
  const count = Math.min(WORKERS, jobs.length);
  const lanes = Array.from({ length: count }, (_, i) => jobs.filter((_, at) => at % count === i));
  return Promise.all(lanes.map(lane => new Promise((done, fail) => {
    const got = [];
    const worker = new Worker(new URL(import.meta.url), { workerData: lane });
    worker.on('message', list => got.push(...list));
    worker.on('error', fail);
    worker.on('exit', () => done(got));
  }))).then(lists => lists.flat().sort((a, b) => a.id - b.id));
}

const mean = values => values.reduce((sum, v) => sum + v, 0) / values.length;
const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;

/** Median shift of the players who got it, with the share who did when it is not everyone. */
function cell(values, horizon) {
  const got = values.filter(v => v !== undefined).sort((a, b) => a - b);
  if (!got.length) return `not by ${horizon}`;
  const share = got.length / values.length;
  return `${got[Math.floor(got.length / 2)]}${share < 1 ? ` (${Math.round(share * 100)}% got it)` : ''}`;
}

async function main() {
  const began = performance.now();
  const shifts = Number(process.argv[2] ?? 10);
  const bots = Number(process.argv[3] ?? 6);
  const skills = (process.argv[4] ?? 'casual,novice').split(',');
  const players = Number(process.argv[5] ?? 4000);
  const horizon = Number(process.argv[6] ?? 600);
  for (const skill of skills) if (!SKILLS[skill]) throw new Error(`Unknown skill ${skill}`);

  // Step 1: rides.
  const rideJobs = skills.flatMap(skill => Array.from({ length: bots }, (_, bot) => ({ kind: 'ride', skill, bot, shifts })))
    .map((job, id) => ({ ...job, id }));
  const rides = await runJobs(rideJobs);
  const rowsOf = skill => rides.filter(r => rideJobs[r.id].skill === skill).flatMap(r => r.result);
  const perShift = (rows, mode, key) => mean(rows.map(row => row[mode][key]));

  const rideTable = {};
  const rates = {};
  for (const skill of skills) {
    const rows = rowsOf(skill);
    for (const [mode, label] of [['ignore', 'ignores box'], ['goFor', 'goes for box']]) {
      const none = perShift(rows, 'none', 'deliveries');
      const box = perShift(rows, mode, 'deliveries');
      rideTable[`${skill}, ${label}`] = {
        shifts: rows.length,
        'deliveries, no box': round(none, 2),
        'deliveries, box': round(box, 2),
        'change %': round((box - none) / none * 100),
        'crashes, no box': round(perShift(rows, 'none', 'hits'), 2),
        'crashes, box': round(perShift(rows, mode, 'hits'), 2),
        'boxes offered': round(perShift(rows, mode, 'courses'), 2),
        'boxes reached': round(perShift(rows, mode, 'reached'), 2),
        'boxes taken': round(perShift(rows, mode, 'taken'), 2),
        'flood clears': round(perShift(rows, mode, 'flood'), 2),
        'crane clears': round(perShift(rows, mode, 'crane'), 2),
      };
    }
    // Rates per course for the simulation, from the goes-for-it rides.
    const sum = key => rows.reduce((total, row) => total + row.goFor[key], 0);
    const courses = sum('courses');
    rates[skill] = {
      deliveries: rows.map(row => row.goFor.deliveries),
      take: sum('taken') / courses,
      flood: sum('flood') / courses,
      crane: sum('crane') / courses,
    };
  }

  // Step 2: simulated players, split across workers. Integer sums, so the order of the jobs does not matter.
  const playJobs = [];
  for (const skill of skills) {
    for (let w = 0; w < WORKERS; w++) {
      const from = Math.floor(players * w / WORKERS), to = Math.floor(players * (w + 1) / WORKERS);
      playJobs.push({ kind: 'play', id: playJobs.length, skill, rates: rates[skill], from, to, horizon });
    }
  }
  const played = await runJobs(playJobs);
  const simTable = {};
  for (const skill of skills) {
    const chunks = played.filter(r => playJobs[r.id].skill === skill).map(r => r.result);
    const sumAt = key => chunks.map(c => c[key]).reduce((total, arr) => total.map((v, i) => v + arr[i]));
    const found = sumAt('found');
    const tips = sumAt('tips');
    const boxes = sumAt('boxes');
    const all = chunks.flatMap(c => c.players);
    const n = all.length;
    const at = shift => round(found[shift] / n, 1);
    // Tips paid in the ten shifts ending at `end`, per shift and per player.
    const tipsOver = end => round(tips.slice(end - 9, end + 1).reduce((s, v) => s + v, 0) / (10 * n), 0);
    const pick = key => all.map(p => p[key]);
    simTable[skill] = {
      players: n,
      'boxes per shift': round(boxes.slice(1).reduce((s, v) => s + v, 0) / (horizon * n), 2),
      'first box': cell(pick('box'), horizon),
      'first epic or better': cell(pick('epic'), horizon),
      'first legendary': cell(pick('legendary'), horizon),
      Duck: cell(pick('duck'), horizon),
      Cone: cell(pick('cone'), horizon),
      [`items by 10 (of ${TOTAL})`]: at(10),
      'items by 25': at(25),
      'items by 50': at(50),
      'items by 100': at(100),
      [`all ${TOTAL} found`]: cell(pick('all'), horizon),
      'tips per shift at 100': horizon >= 100 ? tipsOver(100) : 'n/a',
      'tips per shift at 300': horizon >= 300 ? tipsOver(300) : 'n/a',
    };
  }

  console.log(`Rides: ${bots} bots x ${shifts} shifts per behavior for ${skills.join(', ')}. Simulated players: ${players} per skill over ${horizon} shifts.`);
  console.log('Rates per course, from the goes-for-it rides (take = box grabbed, flood and crane = event clears):');
  console.table(Object.fromEntries(skills.map(skill => [skill, {
    'deliveries per shift': round(mean(rates[skill].deliveries), 2),
    take: round(rates[skill].take, 3),
    flood: round(rates[skill].flood, 4),
    crane: round(rates[skill].crane, 4),
  }])));
  console.log('Step 1: rides with a box on every delivery.');
  console.table(rideTable);
  console.log('Step 2: simulated players who go for the box (per shift; "first" is the shift it happened):');
  console.table(simTable);
  console.log(`Run time ${((performance.now() - began) / 1000).toFixed(1)} s`);
}

if (isMainThread && process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) {
  await main();
}
