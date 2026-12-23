import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, retryRun } from '../src/game.ts';
import { createProgression } from '../src/progression.ts';
import { emptyRecords, milestones } from '../src/records.ts';
import { challenge, dailyReward, nextPaint, paints } from '../src/unlocks.ts';
import { makeCourse } from '../src/stage.ts';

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
  for (const [day, hits, reward] of [[today, 1, 0], [today, 0, dailyReward], [today, 0, 0],
    [tomorrow, 0, dailyReward], [today, 0, 0]] as const) {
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
