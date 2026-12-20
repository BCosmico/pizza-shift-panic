// Node 24. Pass the original checkout directory to compare every riding tick.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import * as game from '../src/game.ts';
import { makeCourse } from '../src/stage.ts';

const baseline = process.argv[2] && await import(pathToFileURL(resolve(process.argv[2], 'src/game.ts')));
// Optimized steering samples, 24 ticks per digit. Blank samples use a straight approach.
const routes = [
  [0, 0, '0002222222304140414440012222224112244013440121031341022344220'],
  [1, 3, '0002223440440202014240024400223022344102340410024400314'],
  [4, 0, '0002343101212443000104423014430420014442043001334014404034'],
  [5, 3, '000222222221222232244004434430000044333024213040004332201'],
  [2, 0, ''], [3, 0, ''], [5, 3, ''], [7, 3, ''],
];
let banks = 0, deliveries = 0;
for (const [seed, section, inputs] of routes) {
  function start(api) {
    const course = makeCourse(section, seed);
    return Object.assign(api.createRun('run', seed), {
      course, section, deliveries: section, hazardAges: course.hazards.map(() => -1),
      hazardGaps: course.hazards.map(() => Infinity),
    });
  }
  const run = start(game), original = baseline && start(baseline);
  const gaps = [];
  let last, peak = 0, extra = 0, tick = 0;
  while (run.phase === 'run' && tick < 2000) {
    const gap = run.course.deliveryOffset - run.offset;
    const steer = inputs ? [-1, -.4, 0, .4, 1][inputs[Math.floor(tick / 24)]]
      : run.distance >= 890 && Math.abs(gap) > .6 ? Math.sign(gap) : 0;
    assert.ok(Number.isFinite(steer));
    game.step(run, { steer }, (_, award) => {
      if (!award?.count) return;
      if (last !== undefined) gaps.push(tick - last);
      last = tick;
      peak = Math.max(peak, award.count);
      extra += award.points - award.base;
    });
    if (original) {
      baseline.step(original, { steer }, () => {});
      for (const key of ['phase', 'distance', 'offset', 'speed', 'elapsed', 'hits', 'deliveries', 'airHeight']) {
        assert.equal(run[key], original[key], key);
      }
    }
    tick++;
  }
  const delivered = run.phase === 'delivery';
  if (inputs) assert.ok(delivered && peak >= 10 && run.comboBonus === 400);
  if (delivered) deliveries++;
  if (run.comboBonus) banks++;
  console.log({ seed, delivery: section + 1, event: run.course.event, alley: run.alley, optimized: !!inputs,
    phase: run.phase, hits: run.hits, gaps, peak, approachTicks: delivered && last !== undefined ? tick - last - 1 : null,
    baseline: original?.score, extra, bank: run.comboBonus, score: run.score,
    bonusShare: (extra + run.comboBonus) / Math.max(1, run.score) });
}
console.log({ banks, deliveries });
