import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, deliveryTally, retryRun, step, type Run } from '../src/game.ts';
import { BAY_MISS_DISTANCE, BAY_SCORE_START, hazards } from '../src/stage.ts';
import { createProgression } from '../src/progression.ts';
import { challenge } from '../src/unlocks.ts';

const idle = { steer: 0 };
const quiet = () => {};

function ride(count = 0) {
  const run = createRun('run');
  Object.assign(run, { comboCount: count, comboTicks: count ? 240 : 0, speed: 20 });
  Object.assign(run.course, { hazards: [], pads: [], ramps: [], flood: undefined, truck: undefined,
    helicopter: undefined, freight: undefined, collapse: undefined });
  return run;
}

function contacts(run: Run, ...actions: ('near' | 'crates' | 'taxi')[]) {
  run.course.hazards = actions.map(kind => ({
    ...hazards.find(h => h.kind === 'crates')!, kind: kind === 'near' ? 'taxi' : kind,
    distance: run.distance + (kind === 'near' ? -10 : 0), offset: run.offset,
  }));
  run.hazardGaps = actions.map(() => 1);
}

function bay(run: Run) {
  run.distance = BAY_SCORE_START;
  run.offset = run.course.deliveryOffset;
}

test('same tick awards use their own tier and bank once through tally skip and connector', () => {
  const r = ride();
  contacts(r, 'near', 'crates', 'near', 'crates');
  const paid: number[] = [];
  step(r, idle, (_, a) => { if (a) paid.push(a.points); });
  assert.deepEqual(paid, [150, 165, 225, 220]);
  assert.equal(r.score, 760);
  bay(r);
  r.elapsed = 26.5;
  step(r, idle, quiet);
  assert.equal(r.comboCount, 0);
  assert.equal(deliveryTally(r).comboBonus, 100);
  assert.equal(deliveryTally(r).total, 1360);
  step(r, idle, quiet); // Release steering to arm skip.
  for (let i = 0; i < 60; i++) step(r, { steer: 1 }, quiet);
  assert.equal(r.tallySkipped, true);
  assert.equal(deliveryTally(r).total, 1485);
  while (r.phase === 'delivery') step(r, idle, quiet);
  assert.equal(r.comboBonus, 0);
  assert.equal(r.score, 1485);
  assert.equal(r.comboCount, 0);
});

test('each threshold promotes immediately and Inferno caps at five', () => {
  const r = ride();
  contacts(r, ...Array(11).fill('near'));
  const tiers: number[] = [];
  step(r, idle, (_, a) => { if (a) tiers.push(a.tier); });
  assert.deepEqual(tiers, [1, 1.5, 1.5, 2, 2, 3, 3, 4, 4, 5, 5]);
  bay(r);
  step(r, idle, quiet);
  assert.equal(r.comboBonus, 400);
});

test('expiry precedes scoring and banking at exactly 240 active ticks', () => {
  for (const ticks of [239, 240]) for (const deliver of [true, false]) {
    const r = ride(deliver ? 2 : 1);
    for (let i = 1; i < ticks; i++) step(r, idle, quiet);
    if (deliver) bay(r);
    else contacts(r, 'crates');
    step(r, idle, quiet);
    if (deliver) assert.equal(r.comboBonus, ticks === 239 ? 50 : 0);
    else assert.equal(r.score, ticks === 239 ? 165 : 110);
  }
});

test('impact preserves peak, suppresses later promotions and saves daily records through reload', () => {
  let saved = '';
  const store = () => ({ getItem: () => saved, setItem: (_: string, value: string) => { saved = value; } });
  const progress = createProgression(store);
  const daily = challenge();
  progress.start(createRun(), daily);
  const r = ride(1);
  contacts(r, 'near', 'taxi', 'taxi');
  const tick = () => step(r, idle, cue => progress.record(r, cue));
  tick();
  assert.equal(r.score, 150);
  assert.equal(r.hits, 1);
  assert.equal(r.comboCount, 0);
  const check = (expected: number) => {
    const profile = createProgression(store).snapshot().profile;
    assert.equal(profile.records.score, expected);
    assert.equal(profile.daily[daily.key].score, expected);
  };
  check(225);
  r.passedHazards.clear();
  contacts(r, 'crates');
  tick();
  assert.equal(r.score, 260);
  assert.equal(r.comboCount, 0);
  while (r.impact) tick();
  r.passedHazards.clear();
  r.smashedCrates.clear();
  contacts(r, 'near', 'near');
  tick();
  bay(r);
  tick();
  assert.equal(r.comboBonus, 50);
  check(r.score);
});

test('landing rounds base before multiplying, timeout beats banking', () => {
  for (const timeout of [false, true]) {
    const r = ride(1);
    bay(r);
    Object.assign(r, { peakHeight: 3.03, airHeight: .01, airVelocity: -4, elapsed: timeout ? 31.999 : 0 });
    step(r, idle, quiet);
    assert.equal(r.score, timeout ? 204 : 204 + 50 + 500 + 31 * 25);
    assert.equal(r.comboBonus, timeout ? 0 : 50);
    assert.equal(r.comboCount, 0);
  }
});

test('miss, fatal miss and retry discard live streaks', () => {
  for (const elapsed of [5, 30]) {
    const r = ride(10);
    assert.equal(retryRun(r, 1).comboCount, 0);
    r.distance = BAY_MISS_DISTANCE + 1;
    r.elapsed = elapsed;
    step(r, idle, quiet);
    assert.equal(r.phase, elapsed === 5 ? 'run' : 'timeout');
    assert.equal(r.comboCount + r.comboTicks + r.comboBonus, 0);
  }
});
