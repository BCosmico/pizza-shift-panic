// Node 24. Tips per shift and how often a casual rider can buy something new: `node scripts/tips-balance.mjs [shifts] [bots] [skills]`.
// Real profiles ride real shifts, so achievements, tickets and orders pay as in the game. No Daily runs and no ad doubling.
// The defaults take about a minute on 6 workers. Add `good` to the skills for long rides, about six times slower each.
// The numbers guide prices; bots are not people.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createProgression } from '../src/progression.ts';
import { SKILLS, random, rideShift } from './ticket-bots.mjs';
import { catalog, forSaleSlots } from '../src/unlocks.ts';

if (!isMainThread) {
  for (const { skill, bot, shifts } of workerData) {
    const rand = random(bot * 6007 + skill.length * 15485863 + 5);
    // A fixed day outside December, so the free outfit does not depend on when this runs.
    const progress = createProgression(() => ({ getItem: () => null, setItem() {} }), () => new Date(Date.UTC(2026, 5, 1)));
    const paid = [];
    let previous = { phase: 'menu' };
    for (let shift = 0; shift < shifts; shift++) {
      progress.start(previous);
      const before = progress.snapshot().profile.balance;
      previous = rideShift((rand() * 2 ** 32) >>> 0, SKILLS[skill], rand, (run, cue) => progress.record(run, cue));
      paid.push(progress.snapshot().profile.balance - before);
    }
    parentPort.postMessage({ skill, paid });
  }
} else {
  const shifts = Number(process.argv[2] ?? 10);
  const bots = Number(process.argv[3] ?? 6);
  const skills = (process.argv[4] ?? 'casual,novice').split(',');
  const jobs = skills.flatMap(skill => Array.from({ length: bots }, (_, bot) => ({ skill, bot, shifts })));
  const lanes = Array.from({ length: 6 }, (_, i) => jobs.filter((_, at) => at % 6 === i));
  const results = [];
  await Promise.all(lanes.map(workerData => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData });
    worker.on('message', result => results.push(result));
    worker.on('error', fail);
    worker.on('exit', done);
  })));
  const prices = forSaleSlots.flatMap(slot => catalog[slot].filter(item => item.price).map(item => item.price)).sort((a, b) => a - b);
  const mean = values => values.reduce((sum, v) => sum + v, 0) / values.length;
  console.log(`${prices.length} items for sale, ${prices.reduce((sum, p) => sum + p, 0)} tips in all`);
  console.table(Object.fromEntries(skills.map(skill => {
    const mine = results.filter(r => r.skill === skill).map(r => r.paid);
    const steady = mean(mine.map(paid => mean(paid.slice(shifts / 2))));
    const curve = Array.from({ length: shifts }, (_, i) => mean(mine.map(paid => paid[i])));
    // Buying the cheapest item left as soon as it is affordable; the steady rate carries on after the ridden shifts.
    const bought = [];
    let balance = 0, next = 0;
    for (let shift = 0; next < prices.length; shift++) {
      balance += curve[shift] ?? steady;
      while (next < prices.length && balance >= prices[next]) { balance -= prices[next++]; bought.push(shift + 1); }
    }
    const by = shift => bought.filter(at => at <= shift).length;
    return [skill, { 'first 5 shifts': Math.round(mean(curve.slice(0, 5))), 'later shifts': Math.round(steady),
      'items by shift 10': by(10), 'by 25': by(25), 'by 50': by(50), 'by 100': by(100), 'all by shift': bought.at(-1) }];
  })));
}
