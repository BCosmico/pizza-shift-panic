import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun } from '../src/game.ts';
import { createProgression } from '../src/progression.ts';
import { renderTips } from '../src/results.ts';
import { challenge, dailyGoal, dailyReward } from '../src/unlocks.ts';

test('daily results highlight the reward once and clear it on the next shift', (t) => {
  const elements = new Map<string, { textContent: string; hidden: boolean }>();
  const getElementById = (id: string) => {
    if (!elements.has(id)) elements.set(id, { textContent: '', hidden: false });
    return elements.get(id)!;
  };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { getElementById } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'document'); });
  const progress = createProgression(() => ({ getItem: () => null, setItem: () => {} }));
  const day = challenge(new Date('2026-12-18'));
  progress.start(createRun('menu'), day);
  const run = createRun('run', day.seed);
  run.deliveries = dailyGoal;
  progress.record(run, 'deliver');
  const won = progress.snapshot();
  renderTips(won, false);
  const bonus = getElementById('bonus-tips');
  assert.equal(bonus.hidden, false);
  assert.ok(bonus.textContent.includes('+' + dailyReward + ' daily bonus'));
  assert.equal(getElementById('tip-total').textContent, '+' + (dailyGoal * 50 + won.tips.achievements + dailyReward));

  progress.start(run, day);
  renderTips(progress.snapshot(), false);
  assert.equal(bonus.hidden, true);
  assert.equal(bonus.textContent, '');
  assert.equal(getElementById('tip-total').textContent, '+0');
});
