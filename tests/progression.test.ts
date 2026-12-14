import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step } from '../src/game.ts';
import { createProgression, profileKey } from '../src/progression.ts';
import { DELIVERY_START } from '../src/stage.ts';
import { totalTips } from '../src/tips.ts';

function memory(initial: string | null = null) {
  let saved = initial;
  return {
    getItem: () => saved,
    setItem(key: string, value: string) {
      assert.equal(key, profileKey);
      saved = value;
    },
  };
}

test('a scored delivery survives tally restart, repeated reads and reload without paying twice', () => {
  const store = memory();
  for (const pizzas of [1, 2]) {
    const progress = createProgression(() => store);
    const run = createRun('run');
    run.elapsed = run.totalTime = 24;
    run.truckOutcome = 'clear'; // The fixture starts beyond the truck.
    run.distance = DELIVERY_START;
    run.offset = run.course.deliveryOffset;
    step(run, { steer: 0 }, cue => progress.record(run, cue));
    assert.equal(run.phase, 'delivery');
    const result = progress.snapshot();
    assert.equal(result.profile.records.pizzas, pizzas);
    assert.equal(result.before.records.pizzas, pizzas - 1);
    assert.equal(result.profile.balance, 50 * pizzas + 50); // First Slice and Clean Start once.
    assert.deepEqual(progress.snapshot(), result);
    progress.start(run);
    assert.equal(totalTips(progress.snapshot().tips), 0);
    assert.deepEqual(progress.snapshot().profile, result.profile);
    assert.deepEqual(createProgression(() => store).snapshot().profile, result.profile);
  }
});

test('active restart saves time, a timeout and repeated results do not repay achievements', () => {
  const store = memory();
  const progress = createProgression(() => store);
  const run = createRun('run');
  run.totalTime = 19;
  progress.record(run, 'perfect');
  progress.start(run);
  assert.equal(progress.snapshot().profile.records.longestShift, 19);
  const next = createRun('timeout');
  progress.record(next, 'timeout');
  const result = progress.snapshot();
  progress.start(next);
  assert.equal(result.profile.balance, 50);
  assert.equal(result.profile.records.perfectEscapes, 1);
  assert.deepEqual(createProgression(() => store).snapshot().profile, result.profile);
});

test('malformed saves, blocked access and write failures leave play and session progress intact', () => {
  const denied = () => { throw new Error('denied'); };
  for (const open of [denied, () => memory('{'), () => ({ getItem: () => null, setItem: denied })]) {
    const progress = createProgression(open);
    const run = createRun('run');
    progress.record(run, 'truckClear');
    progress.start(run);
    progress.record(createRun('run'), 'truckClear');
    assert.equal(progress.snapshot().profile.balance, 55);
  }
  const saved = memory(JSON.stringify({
    earned: ['first-slice', 'unknown', 'first-slice'], balance: -4,
    records: { score: 'bad', bestJump: 5.2, pizzas: 4.5 },
  }));
  const { profile } = createProgression(() => saved).snapshot();
  assert.equal(profile.balance, 0);
  assert.deepEqual(profile.earned, ['first-slice']);
  assert.equal(profile.records.bestJump, 5.2);
  assert.equal(profile.records.score, 0);
  assert.equal(profile.records.pizzas, 0);
});
