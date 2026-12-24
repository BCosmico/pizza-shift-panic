import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyGoal, goalsDone, newRunIn, shortUnlock } from '../src/menu-text.ts';
import { dailyGoal as goldPizzas } from '../src/unlocks.ts';

const record = (pizzas: number, won = false) => ({ score: 100, pizzas, won });

test('the daily ticket names the next goal and what it pays', () => {
  assert.deepEqual(dailyGoal(), { goal: 'Deliver 1 pizza', pay: 'Bronze · +50 tips' });
  assert.deepEqual(dailyGoal(record(1)), { goal: 'Deliver 3 pizzas', pay: 'Silver · +150 tips' });
  assert.deepEqual(dailyGoal(record(4)), { goal: 'Deliver 5 pizzas, no crash', pay: 'Gold · +500 tips' });
  assert.deepEqual(dailyGoal(record(goldPizzas, true)), { goal: 'All medals earned', pay: '' });
});

test('the next daily run counts down to UTC midnight', () => {
  const at = (time: string) => newRunIn(new Date(`2026-07-14T${time}Z`));
  assert.equal(at('00:00:00.000'), 'New in 24h');
  assert.equal(at('18:30:00.000'), 'New in 5h');
  assert.equal(at('22:00:00.000'), 'New in 2h');
  assert.equal(at('22:00:00.001'), 'New in 1h');
  assert.equal(at('23:00:00.000'), 'New in 1h');
  assert.equal(at('23:00:00.001'), 'New in 59 min');
  assert.equal(at('23:18:00.000'), 'New in 42 min');
  assert.equal(at('23:59:00.000'), 'New in 1 min');
  assert.equal(at('23:59:59.999'), 'New in 1 min');
});

test('the rank strip shortens long rewards and describes its pips', () => {
  assert.equal(shortUnlock('Lightning Bolt print'), 'Bolt print');
  assert.equal(shortUnlock('Flame print'), 'Flame print');
  assert.equal(goalsDone(1, 3), '1 of 3 goals done');
});
