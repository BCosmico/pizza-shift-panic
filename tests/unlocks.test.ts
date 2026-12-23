import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, retryRun } from '../src/game.ts';
import { createProgression } from '../src/progression.ts';
import { emptyRecords, milestones } from '../src/records.ts';
import { catalog, challenge, medalGoals, medals, nextPaint, paints, stampCard, stampCount, stampItem } from '../src/unlocks.ts';
import { makeCourse } from '../src/stage.ts';
import { totalTips } from '../src/tips.ts';

function save(data: object) {
  let json = JSON.stringify(data);
  return () => ({ getItem: () => json, setItem: (_: string, value: string) => { json = value; } });
}

test('existing balances buy paints once, locked and unknown selections cannot be equipped', () => {
  const store = save({ balance: 250, owned: ['unknown'], equipped: 'black' });
  const progress = createProgression(store);
  assert.equal(progress.snapshot().profile.equipped, 'red');
  assert.equal(progress.selectPaint('black'), false);
  assert.equal(progress.selectPaint('unknown'), false);
  assert.equal(progress.selectPaint('mint'), true);
  assert.equal(progress.selectPaint('mint'), false);
  progress.selectPaint('red');
  assert.equal(progress.selectPaint('mint'), true);
  const loaded = createProgression(store);
  const { profile } = loaded.snapshot();
  assert.equal(profile.balance, 0);
  assert.equal(profile.equipped, 'mint');
  assert.deepEqual(profile.owned, ['red', 'mint']);
  assert.match(nextPaint(profile.owned, 0), /500 more/);
  assert.match(nextPaint(profile.owned, 500), /Ready/);
  assert.equal(paints.length, 10);
  assert.match(nextPaint(paints.map(p => p.id), 0), /All paints/);
  progress.start(createRun('menu'));
  progress.record(createRun('run'), 'truckClear');
  assert.equal(progress.snapshot().profile.balance, 40);
});

test('daily routes use UTC and repeat across retries while normal retries change', () => {
  const today = challenge(new Date('2026-07-14T23:59:59Z'));
  const tomorrow = challenge(new Date('2026-07-15T00:00:00Z'));
  assert.deepEqual(today, challenge(new Date('2026-07-15T01:59:59+02:00')));
  assert.notEqual(today.seed, tomorrow.seed);
  const run = createRun('run', today.seed);
  const retry = retryRun(run, today.seed, true);
  assert.deepEqual(retry.course.sections, run.course.sections);
  const openings = (seed: number) => Array.from({ length: 5 }, (_, section) => makeCourse(section, seed).event);
  assert.ok(openings(today.seed).includes('clouds'));
  assert.deepEqual(openings(retry.course.seed), openings(run.course.seed));
  assert.equal(retry.course.seed, today.seed);
  assert.equal(retry.countdown, .8);
  assert.notEqual(retryRun(run, today.seed).course.seed, today.seed);
});

test('daily score, crash and one-time bonus survive retries, reload and rollover', () => {
  const store = save({});
  const today = challenge(new Date('2026-07-14'));
  const tomorrow = challenge(new Date('2026-07-15'));
  // The crash earns bronze and silver, so the clean retry pays only gold.
  for (const [day, hits, reward] of [[today, 1, 200], [today, 0, 500], [today, 0, 0],
    [tomorrow, 0, 700], [today, 0, 0]] as const) {
    const progress = createProgression(store);
    progress.start(createRun('menu'), day);
    const run = createRun('run', day.seed);
    run.hits = hits;
    run.score = hits ? 8000 : 7000;
    run.deliveries = 5;
    progress.record(run, 'deliver');
    progress.record(run, 'restart');
    const { profile, tips } = progress.snapshot();
    assert.equal(tips.daily, reward);
    assert.equal(profile.daily[day.key].pizzas, 5);
    assert.equal(profile.daily[today.key].score, 8000);
    assert.equal(profile.daily[day.key].won, hits === 0);
  }
  const ordinary = createProgression(store);
  const run = createRun('run');
  run.deliveries = 6;
  ordinary.record(run, 'deliver');
  assert.equal(ordinary.snapshot().tips.daily, 0);
});

test('record celebrations ignore ties, repeat improvements and lifetime counters', () => {
  const before = { ...emptyRecords(), score: 100 };
  const first = { ...before, score: 200, pizzas: 4 };
  assert.deepEqual(milestones(before, before, before), []);
  assert.deepEqual(milestones(before, before, first), ['Score']);
  assert.deepEqual(milestones(before, first, { ...first, score: 300, bestJump: 5 }), ['Jump']);
});

// A Daily attempt that delivers one pizza per cue, as the game does.
function attempt(progress: ReturnType<typeof createProgression>, date: string, pizzas: number, hits = 0) {
  const day = challenge(new Date(date));
  progress.start(createRun('menu'), day);
  const run = createRun('run', day.seed);
  run.hits = hits;
  const finished = [];
  for (run.deliveries = 1; run.deliveries <= pizzas; run.deliveries++) finished.push(progress.record(run, 'deliver'));
  return finished;
}

test('medals and stamps are derived from the day record', () => {
  assert.deepEqual(medalGoals.map(m => [m.id, m.pizzas, m.clean, m.tips]),
    [['bronze', 1, false, 50], ['silver', 3, false, 150], ['gold', 5, true, 500]]);
  assert.deepEqual(medals(), []);
  assert.deepEqual(medals({ score: 900, pizzas: 0, won: false }), []);
  assert.deepEqual(medals({ score: 0, pizzas: 2, won: false }), ['bronze']);
  assert.deepEqual(medals({ score: 0, pizzas: 9, won: false }), ['bronze', 'silver']);
  assert.deepEqual(medals({ score: 0, pizzas: 5, won: true }), ['bronze', 'silver', 'gold']);
  assert.equal(stampCount({}), 0);
  assert.equal(stampCount({ a: { score: 5, pizzas: 0, won: false }, b: { score: 0, pizzas: 4, won: false } }), 1);
  assert.deepEqual(stampItem(), { slot: 'helmet', item: catalog.helmet.find(item => item.id === 'stamps7') });
});

test('each medal and the day stamp land once, at their delivery, across retries and reload', () => {
  const store = save({});
  const first = createProgression(store);
  assert.deepEqual(attempt(first, '2026-07-14', 5).map(({ medals, stamp }) => [medals, stamp]), [
    [['bronze'], 1], [[], undefined], [['silver'], undefined], [[], undefined], [['gold'], undefined],
  ]);
  assert.equal(first.snapshot().tips.daily, 700);
  for (const progress of [first, createProgression(store)]) {
    const { balance } = progress.snapshot().profile;
    for (const finished of attempt(progress, '2026-07-14', 5)) {
      assert.deepEqual(finished.medals, []);
      assert.equal(finished.stamp, undefined);
    }
    assert.equal(progress.snapshot().tips.daily, 0);
    assert.equal(progress.snapshot().profile.balance - balance, totalTips(progress.snapshot().tips));
  }
});

test('pizzas are the best single attempt, never a sum', () => {
  const progress = createProgression(save({}));
  const paid = [2, 2, 3].map(pizzas => {
    attempt(progress, '2026-07-14', pizzas, 1);
    return [progress.snapshot().tips.daily, progress.snapshot().profile.daily['v1-2026-07-14'].pizzas];
  });
  assert.deepEqual(paid, [[50, 2], [0, 2], [150, 3]]);
});

test('an attempt counts for the day it started, even across midnight', () => {
  const progress = createProgression(save({}));
  const day = challenge(new Date('2026-07-14T23:59:59Z'));
  progress.start(createRun('menu'), day);
  const run = createRun('run', day.seed);
  run.deliveries = 1;
  run.phase = 'delivery';
  progress.record(run, 'deliver');
  progress.start(run, challenge(new Date('2026-07-15T00:00:01Z')));
  assert.deepEqual(Object.keys(progress.snapshot().profile.daily), [day.key]);
  assert.deepEqual(attempt(progress, '2026-07-15T00:00:02Z', 1)[0], { tickets: [], medals: ['bronze'], stamp: 2 });
});

test('a tip boost doubles the medals, before and after they are earned', () => {
  const store = save({});
  const progress = createProgression(store);
  attempt(progress, '2026-07-14', 1);
  const run = createRun('run', challenge(new Date('2026-07-14')).seed);
  const before = progress.snapshot();
  assert.equal(progress.grantTipBoost('ad-1'), true);
  const boosted = progress.snapshot().profile.balance;
  assert.equal(boosted, before.profile.balance + totalTips(before.tips));
  run.deliveries = 3;
  progress.record(run, 'deliver');
  const after = progress.snapshot();
  assert.equal(after.tips.daily, 200);
  assert.equal(after.profile.balance - boosted, 2 * (totalTips(after.tips) - totalTips(before.tips)));
  assert.equal(createProgression(store).snapshot().profile.balance, after.profile.balance);
});

// Days that are not consecutive, as saved by the release before medals.
const oldDays = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) =>
  ['v1-2026-06-' + String(1 + i * 3).padStart(2, '0'), { score: 100 + i, pizzas: 1, won: false }]));

test('old and damaged daily history counts only valid days with a pizza, and is left unchanged', () => {
  const daily = { ...oldDays(5), 'v1-2026-07-01': { score: 10, pizzas: 0, won: false } };
  const store = save({ daily: { ...daily, 'v1-2026-07-02': null, 'v1-2026-07-03': { score: 1, pizzas: 1.5 },
    'v1-2026-07-04': { score: -1, pizzas: 2 }, 'v1-bad': { score: 1, pizzas: 1 } } });
  const progress = createProgression(store);
  assert.deepEqual(progress.snapshot().profile.daily, daily);
  assert.equal(stampCount(progress.snapshot().profile.daily), 5);
  // A day already delivered before the update pays no bronze again.
  assert.equal(attempt(progress, '2026-06-01', 1)[0].stamp, undefined);
  assert.equal(progress.snapshot().tips.daily, 0);
  assert.equal(attempt(progress, '2026-07-01', 1)[0].stamp, 6);
  for (const [key, record] of Object.entries(oldDays(5))) {
    assert.deepEqual(progress.snapshot().profile.daily[key], record, key);
  }
});

test('the seventh stamp unlocks the helmet at once, never earlier and never as a purchase', () => {
  const store = save({ balance: 50000, daily: oldDays(5),
    gear: { helmet: { owned: ['stamps7'], equipped: 'stamps7' } } });
  const progress = createProgression(store);
  const helmet = () => progress.snapshot().profile.gear.helmet;
  for (const [date, stamp] of [['2026-07-10', 6], ['2026-07-20', stampCard]] as const) {
    assert.equal(helmet().owned.includes('stamps7'), false);
    assert.equal(helmet().equipped, 'plain');
    assert.equal(progress.selectPaint('stamps7', 'helmet'), false);
    assert.equal(attempt(progress, date, 1)[0].stamp, stamp);
  }
  assert.ok(helmet().owned.includes('stamps7'));
  const { balance } = progress.snapshot().profile;
  assert.equal(progress.selectPaint('stamps7', 'helmet'), true);
  assert.equal(progress.snapshot().profile.balance, balance);
  assert.ok(!JSON.parse(store().getItem()).gear.helmet.owned.includes('stamps7'));
  assert.equal(createProgression(store).snapshot().profile.gear.helmet.equipped, 'stamps7');
  assert.equal(attempt(progress, '2026-07-25', 1)[0].stamp, 8);

  const short = JSON.parse(store().getItem());
  short.daily = oldDays(6);
  const fallback = createProgression(save(short)).snapshot().profile.gear.helmet;
  assert.equal(fallback.equipped, 'plain');
  assert.equal(fallback.owned.includes('stamps7'), false);
});
