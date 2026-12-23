// Node 24. Shifts needed per courier rank: `node scripts/ticket-balance.mjs [shifts per bot] [bots per skill]`.
// Every ride is counted twice, without the skip and with it (used as soon as one ticket is left after a shift).
// The defaults take about a minute on 6 workers. The numbers guide playtests; bots are not people.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { SKILLS, random, rideShift } from './ticket-bots.mjs';
import { canSkip, emptyShift, emptyTickets, MAX_RANK, skipTicket, ticketRanks, updateTickets } from '../src/tickets.ts';

if (!isMainThread) {
  parentPort.on('message', ({ skill, bot, shifts }) => {
    const rand = random(bot * 7919 + skill.length * 104729 + 1);
    const plans = [false, true].map(skip => ({ skip, state: emptyTickets(), reached: [], last: {} }));
    let deliveries = 0, ridden = 0;
    for (let shift = 1; shift <= shifts && plans.some(p => p.state.rank < MAX_RANK); shift++) {
      for (const plan of plans) plan.count = emptyShift();
      const run = rideShift((rand() * 2 ** 32) >>> 0, SKILLS[skill], rand, (ride, cue) => {
        for (const plan of plans) {
          const result = updateTickets(plan.state, plan.count, ride, cue);
          plan.state = result.state;
          plan.count = result.shift;
          for (const id of result.finished) plan.last[id] = shift;
          if (result.rank) plan.reached[result.rank] = shift;
        }
      });
      deliveries += run.deliveries;
      ridden++;
      for (const plan of plans) {
        if (!plan.skip || !canSkip(plan.state) || plan.state.done.length !== 2) continue;
        const left = ticketRanks[plan.state.rank].find(t => !plan.state.done.includes(t.id));
        plan.state = skipTicket(plan.state, left.id).state;
        plan.last[left.id] = 'skip';
        plan.reached[plan.state.rank] = shift;
      }
    }
    parentPort.postMessage({ skill, bot, deliveries, ridden, plans: plans.map(({ skip, reached, last }) => ({ skip, reached, last })) });
  });
} else {
  const shifts = Number(process.argv[2] ?? 30);
  const bots = Number(process.argv[3] ?? 6);
  const began = performance.now();
  // The slow, long-riding skill goes first so the workers finish together.
  const jobs = ['good', 'casual', 'novice'].flatMap(skill => Array.from({ length: bots }, (_, bot) => ({ skill, bot, shifts })));
  const results = [];
  await Promise.all(Array.from({ length: Math.min(6, jobs.length) }, () => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => {
      const job = jobs.shift();
      if (job) worker.postMessage(job);
      else worker.terminate().then(done);
    };
    worker.on('message', result => { results.push(result); next(); });
    worker.on('error', fail);
    next();
  })));
  const middle = values => {
    const sorted = values.map(v => v ?? Infinity).sort((a, b) => a - b);
    const value = sorted[Math.floor((sorted.length - 1) / 2)];
    return Number.isFinite(value) ? value : '-';
  };
  for (const skip of [false, true]) {
    console.log(`\n${skip ? 'With the skip' : 'Without the skip'}: median shifts spent on each rank (bots that got there)`);
    console.table(Object.fromEntries(Object.keys(SKILLS).map(skill => {
      const mine = results.filter(r => r.skill === skill).map(r => r.plans[Number(skip)].reached);
      return [skill, Object.fromEntries(ticketRanks.map((_, i) => {
        const spent = mine.map(r => r[i + 1] && r[i + 1] - (r[i] ?? 0));
        return [`rank ${i + 1}`, `${middle(spent)} (${spent.filter(Boolean).length}/${bots})`];
      }))];
    })));
  }
  console.log('\nWithout the skip: how often each ticket was the last one of its rank');
  for (const skill of Object.keys(SKILLS)) {
    const count = {};
    for (const { plans: [{ last, reached }] } of results.filter(r => r.skill === skill)) {
      ticketRanks.forEach((tickets, i) => {
        if (!reached[i + 1]) {
          // Never finished within the run: name what was missing.
          if (i === 0 || reached[i]) for (const t of tickets) if (!last[t.id]) count[t.id + ' (open)'] = (count[t.id + ' (open)'] ?? 0) + 1;
        } else for (const t of tickets) if (last[t.id] === reached[i + 1]) count[t.id] = (count[t.id] ?? 0) + 1;
      });
    }
    console.log(skill, JSON.stringify(count));
  }
  const average = skill => {
    const mine = results.filter(r => r.skill === skill);
    return mine.reduce((sum, r) => sum + r.deliveries, 0) / mine.reduce((sum, r) => sum + r.ridden, 0);
  };
  console.log(`\nDeliveries per ridden shift: ${Object.keys(SKILLS).map(s => `${s} ${average(s).toFixed(1)}`).join(', ')}`);
  console.log(`${Math.round((performance.now() - began) / 1000)} s`);
}
