import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step, type Cue, type Run } from '../src/game.ts';
import { DELIVERY_START } from '../src/stage.ts';
import {
  allRanksEarned, canSkip, emptyShift, emptyTickets, MAX_RANK, menuTickets, nextUnlockName, readTickets, resultTickets,
  skipTicket, ticketRanks, updateTickets, type TicketShift, type TicketState,
} from '../src/tickets.ts';
import { escapeTips } from '../src/tips.ts';

function shiftOf(rank: number, more: Partial<TicketState> = {}) {
  let state: TicketState = { ...emptyTickets(), rank, ...more };
  let shift: TicketShift = emptyShift();
  const run = createRun('run');
  return {
    run,
    get state() { return state; },
    get shift() { return shift; },
    send(event: Cue | 'restart', change: Partial<Run> = {}) {
      Object.assign(run, change);
      const result = updateTickets(state, shift, run, event);
      ({ state, shift } = result);
      return result;
    },
    view: (id: string) => resultTickets(state, shift).find(t => t.id === id)!,
  };
}

// Combo counts that give each multiplier: ×1.5 at 2, ×2 at 4, ×3 at 6.
const counts: Record<string, [Cue, (n: number) => Partial<Run>]> = {
  'deliver-1': ['deliver', n => ({ deliveries: n, hits: 1 })],
  'near-3': ['near', n => ({ closeCalls: n })],
  'jumps-3': ['land', n => ({ jumps: n })],
  'near-15': ['near', n => ({ closeCalls: n })],
  'deliver-3-total': ['deliver', n => ({ deliveries: n, hits: 1 })],
  'jumps-15': ['land', n => ({ jumps: n })],
  'order-1': ['deliver', n => ({ completedOrders: n, hits: 1 })],
  'deliver-3-shift': ['deliver', n => ({ deliveries: n, hits: 1 })],
  'score-6000': ['pad', n => ({ score: n })],
};

test('counter tickets: one below, at and above each target, with repeated cues adding nothing', () => {
  for (const [rank, tickets] of ticketRanks.entries()) {
    for (const { id, target } of tickets) {
      if (!counts[id]) continue;
      const [cue, change] = counts[id];
      const ride = shiftOf(rank);
      const below = ride.send(cue, change(target - 1));
      assert.ok(!below.finished.includes(id), id);
      for (let n = 0; n < 3; n++) assert.deepEqual(ride.send(cue).finished, [], id);
      assert.equal(ride.view(id).value, target - 1, id);
      assert.equal(ride.view(id).gain, target - 1, id);
      assert.ok(ride.send(cue, change(target)).finished.includes(id), id);
      assert.deepEqual(ride.send(cue, change(target + 1)).finished, [], id);
      assert.equal(ride.view(id).value, target, id);
      assert.equal(ride.view(id).done, true, id);
      // Above the target in one step.
      assert.ok(shiftOf(rank).send(cue, change(target + 1)).finished.includes(id), id);
    }
  }
});

test('fire tickets finish at their multiplier or higher', () => {
  for (const [rank, id, at] of [[1, 'fire-2', 4], [3, 'fire-3', 6]] as const) {
    const ride = shiftOf(rank);
    assert.deepEqual(ride.send('near', { comboCount: at - 1 }).finished, []);
    assert.equal(ride.view(id).value, 0);
    assert.ok(ride.send('smash', { comboCount: at }).finished.includes(id));
    assert.deepEqual(ride.send('smash', { comboCount: at + 2 }).finished, []);
    assert.ok(shiftOf(rank).send('near', { comboCount: at + 2 }).finished.includes(id));
  }
});

test('every escape tip cue counts as a mega event, once per course, and events-2 and events-5 reach their targets', () => {
  for (const cue of Object.values(escapeTips).flatMap(tips => Object.keys(tips)) as Cue[]) {
    const ride = shiftOf(1);
    ride.send(cue);
    ride.send(cue);
    ride.send('escape');
    assert.equal(ride.view('events-2').value, 1, cue);
    ride.run.section = 1;
    assert.ok(ride.send(cue).finished.includes('events-2'), cue);
  }
  const ride = shiftOf(2);
  for (let section = 0; section < 4; section++) ride.send('trainClear', { section });
  assert.equal(ride.view('events-5').value, 4);
  assert.deepEqual(ride.send('trainHit', { section: 4 }).finished, []);
  assert.ok(ride.send('floodClear', { section: 4 }).finished.includes('events-5'));
});

test('a clean delivery needs no hits on that course', () => {
  const ride = shiftOf(3);
  assert.deepEqual(ride.send('deliver', { hits: 2, startHits: 1, deliveries: 1 }).finished, []);
  assert.deepEqual(ride.send('pad', { startHits: 2 }).finished, []);
  assert.deepEqual(ride.send('deliver', { deliveries: 2 }).finished, ['clean-1']);
});

test('slices count once each per course, even when the cue repeats', () => {
  const ride = shiftOf(4);
  const collect = (...indexes: number[]) => {
    for (const i of indexes) ride.run.slicesCollected.add(i);
    return ride.send('slice');
  };
  collect(0, 1);
  collect();
  assert.equal(ride.view('slices-5').value, 2);
  // The next course clears the set.
  ride.run.section = 1;
  ride.run.slicesCollected.clear();
  collect(0, 1);
  assert.deepEqual(collect().finished, []);
  assert.equal(ride.view('slices-5').value, 4);
  assert.ok(collect(2).finished.includes('slices-5'));
});

test('a restart keeps "in total" progress and clears "in a shift" counts', () => {
  const ride = shiftOf(1);
  ride.send('near', { closeCalls: 7 });
  const saved = readTickets(JSON.parse(JSON.stringify(ride.state)));
  assert.equal(saved.progress['near-15'], 7);
  const next = updateTickets(saved, emptyShift(), createRun('run'), 'go');
  assert.equal(next.state, saved);
  assert.equal(menuTickets(saved).find(t => t.id === 'near-15')!.value, 7);

  const first = shiftOf(0);
  first.send('near', { closeCalls: 2 });
  assert.equal(first.view('near-3').value, 2);
  assert.deepEqual(first.state.progress, {});
  assert.equal(menuTickets(first.state).find(t => t.id === 'near-3')!.value, 0);
});

test('the restart event picks up a change whose own cue never came', () => {
  const ride = shiftOf(0);
  ride.send('restart', { jumps: 3 });
  assert.deepEqual(ride.state.done, ['jumps-3']);
});

test('a rank-up mid-shift stops all counting until the next shift and keeps both views', () => {
  const ride = shiftOf(0);
  ride.send('near', { closeCalls: 3 });
  ride.send('land', { jumps: 3 });
  const result = ride.send('deliver', { deliveries: 1 });
  assert.equal(result.rank, 1);
  assert.deepEqual(result.finished, ['deliver-1']);
  assert.deepEqual(result.state, { rank: 1, progress: {}, done: [] });
  assert.deepEqual(resultTickets(ride.state, ride.shift).map(t => [t.id, t.done]),
    [['deliver-1', true], ['near-3', true], ['jumps-3', true]]);
  assert.deepEqual(menuTickets(ride.state).map(t => [t.id, t.value]),
    [['events-2', 0], ['fire-2', 0], ['near-15', 0]]);
  const later = ride.send('truckClear', { closeCalls: 30, comboCount: 8 });
  assert.equal(later.state, result.state);
  assert.deepEqual(later.finished, []);
  // The next shift counts them, from zero.
  const run = createRun('run');
  run.closeCalls = 1;
  assert.equal(updateTickets(ride.state, emptyShift(), run, 'near').state.progress['near-15'], 1);
});

test('one skip per rank, including as the third ticket', () => {
  const start = emptyTickets();
  assert.equal(skipTicket(start, 'near-15'), undefined);
  const skipped = skipTicket(start, 'near-3')!;
  assert.deepEqual(skipped, { state: { rank: 0, progress: {}, done: ['near-3'], skipped: 'near-3' } });
  assert.equal(canSkip(skipped.state), false);
  assert.equal(skipTicket(skipped.state, 'near-3'), undefined);
  assert.equal(skipTicket(skipped.state, 'jumps-3'), undefined);
  const view = menuTickets(skipped.state).find(t => t.id === 'near-3')!;
  assert.deepEqual([view.value, view.done, view.skipped, view.gain], [3, true, true, 0]);

  const last = skipTicket({ rank: 0, progress: {}, done: ['near-3', 'jumps-3'] }, 'deliver-1')!;
  assert.deepEqual(last.state, { rank: 1, progress: {}, done: [] });
  assert.equal(last.completed!.skipped, 'deliver-1');
  // The new rank has its own skip.
  assert.equal(skipTicket(last.state, 'near-15')!.state.skipped, 'near-15');
  assert.equal(skipTicket({ rank: 0, progress: {}, done: ['near-3'] }, 'near-3'), undefined);
});

test('damaged saves fall back to a valid state', () => {
  const empty = emptyTickets();
  for (const data of [undefined, null, 4, 'x', {}, { rank: -1 }, { rank: 1.5 }, { rank: '2' }]) {
    assert.deepEqual(readTickets(data), empty, JSON.stringify(data));
  }
  assert.deepEqual(readTickets({
    rank: 1, progress: { 'near-15': 99, 'events-2': -1, 'fire-2': 1, 'jumps-3': 2, junk: 4 },
    done: ['near-3', 'fire-2', 'fire-2'], skipped: 'jumps-3',
  }), { rank: 1, progress: { 'near-15': 14 }, done: ['fire-2'] });
  // Ranks added in a later version are not taken away by an older page.
  assert.deepEqual(readTickets({ rank: 7, progress: { x: 1 }, done: ['x'] }), { rank: MAX_RANK, progress: {}, done: [] });
  for (const value of ['7', null, NaN, Infinity, 0]) {
    assert.deepEqual(readTickets({ rank: 1, progress: { 'near-15': value }, done: 'fire-2' }),
      { rank: 1, progress: {}, done: [] });
  }
  assert.deepEqual(readTickets({ rank: 1, progress: null, done: [], skipped: 'fire-2' }),
    { rank: 1, progress: {}, done: ['fire-2'], skipped: 'fire-2' });
  // All three finished cannot be saved: the rank starts over and nothing pays.
  assert.deepEqual(readTickets({ rank: 1, progress: { 'near-15': 15 }, done: ['events-2', 'fire-2', 'near-15'] }),
    { rank: 1, progress: {}, done: [] });
  assert.deepEqual(readTickets({ rank: 5, progress: { 'slices-5': 3 }, done: ['slices-5'] }),
    { rank: 5, progress: {}, done: [] });
});

test('after rank 5 nothing is left, and each rank names its unlock', () => {
  assert.equal(MAX_RANK, 5);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(rank => nextUnlockName({ ...emptyTickets(), rank })),
    ['Flame', 'Lightning Bolt', 'Courier Helmet', 'Crown', 'Courier Paint', undefined]);
  const ride = shiftOf(4, { done: ['deliver-3-shift', 'slices-5'] });
  assert.equal(ride.send('pad', { score: 6000 }).rank, 5);
  assert.ok(allRanksEarned(ride.state));
  assert.equal(resultTickets(ride.state, ride.shift).length, 3);
  assert.deepEqual(menuTickets(ride.state), []);
  assert.deepEqual(resultTickets(ride.state, emptyShift()), []);
  assert.equal(canSkip(ride.state), false);
  assert.equal(skipTicket(ride.state, 'slices-5'), undefined);
  assert.deepEqual(shiftOf(5).send('near', { closeCalls: 9 }).finished, []);
});

test('a real delivery cue finishes the first ticket', () => {
  const run = createRun('run');
  run.elapsed = run.totalTime = 24;
  run.truckOutcome = 'clear';
  run.distance = DELIVERY_START;
  run.offset = run.course.deliveryOffset;
  let state = emptyTickets();
  let shift = emptyShift();
  step(run, { steer: 0 }, cue => ({ state, shift } = updateTickets(state, shift, run, cue)));
  assert.deepEqual(state.done, ['deliver-1']);
});

test('a target lowered below saved progress finishes and pays on the next count', () => {
  const saved = readTickets({ rank: 1, progress: { 'near-15': 40 }, done: ['events-2', 'fire-2'] });
  assert.deepEqual(saved, { rank: 1, progress: { 'near-15': 14 }, done: ['events-2', 'fire-2'] });
  const result = updateTickets(saved, emptyShift(), Object.assign(createRun('run'), { closeCalls: 1 }), 'near');
  assert.deepEqual(result.finished, ['near-15']);
  assert.equal(result.rank, 2);
});

test('the landing after a missed cloud is not a jump, and jumps around it still count', () => {
  const ride = shiftOf(0);
  ride.send('land', { jumps: 1 });
  ride.send('cloudMiss', { cloudOutcome: 'miss', cloudFlight: { cloud: 1, on: false } });
  ride.send('near', { jumps: 2, cloudFlight: undefined, closeCalls: 1 });
  assert.equal(ride.view('jumps-3').value, 1);
  ride.send('near', { closeCalls: 2 });
  ride.send('land', { jumps: 3 });
  assert.equal(ride.view('jumps-3').value, 2);
  // Both at once, on the next course.
  assert.deepEqual(ride.send('land', { section: 1, jumps: 5 }).finished, ['jumps-3']);
});
