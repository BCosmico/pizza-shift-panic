import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step } from '../src/game.ts';
import { createProgression, profileKey } from '../src/progression.ts';
import { DELIVERY_START } from '../src/stage.ts';
import { totalTips } from '../src/tips.ts';
import type { Run } from '../src/game.ts';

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
    assert.equal(result.profile.balance, 50 * pizzas + 80); // First Slice, Clean Start and the first ticket once.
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

const rideWith = (change: Partial<Run>) => Object.assign(createRun('run'), change);

test('tickets and the rank pay once into the shift, unlock at once and survive reload', () => {
  const store = memory();
  const progress = createProgression(() => store);
  progress.start(createRun('menu'));
  const run = rideWith({ closeCalls: 3, jumps: 3 });
  assert.deepEqual(progress.record(run, 'land'), { tickets: ['near-3', 'jumps-3'], medals: [] });
  assert.deepEqual(progress.record(run, 'land'), { tickets: [], medals: [] });
  assert.equal(progress.snapshot().tips.tickets, 60);
  run.deliveries = 1;
  assert.deepEqual(progress.record(run, 'deliver'), { tickets: ['deliver-1'], rank: 1, medals: [] });
  const { profile, before, tips } = progress.snapshot();
  assert.equal(tips.tickets, 190);
  assert.equal(profile.balance, before.balance + totalTips(tips));
  assert.ok(profile.gear.jacket.owned.includes('flame'));
  assert.equal(profile.gear.jacket.equipped, 'slice');
  // The rest of this shift counts toward nothing.
  assert.deepEqual(progress.record(rideWith({ closeCalls: 40, comboCount: 8 }), 'truckClear'), { tickets: [], medals: [] });
  assert.deepEqual(progress.snapshot().profile.tickets, { rank: 1, progress: {}, done: [] });

  const reloaded = createProgression(() => store);
  for (const key of ['balance', 'gear', 'owned', 'tickets'] as const) {
    assert.deepEqual(reloaded.snapshot().profile[key], progress.snapshot().profile[key]);
  }
  assert.ok(!JSON.parse(store.getItem()!).gear.jacket.owned.includes('flame'), 'earned items are not saved');
  assert.equal(reloaded.selectPaint('flame', 'jacket'), true);
  assert.equal(reloaded.snapshot().profile.balance, progress.snapshot().profile.balance, 'equipping is free');
  assert.equal(createProgression(() => store).snapshot().profile.gear.jacket.equipped, 'flame');
});

test('a manual restart and a reload keep "in total" progress only', () => {
  const store = memory(JSON.stringify({ tickets: { rank: 1, progress: {}, done: [] } }));
  const progress = createProgression(() => store);
  progress.start(createRun('menu'));
  const run = rideWith({ closeCalls: 9 });
  progress.record(run, 'near');
  progress.start(run);
  assert.equal(progress.snapshot().shift.gains['near-15'], undefined);
  assert.equal(createProgression(() => store).snapshot().profile.tickets.progress['near-15'], 9);
  assert.deepEqual(progress.record(rideWith({ closeCalls: 6 }), 'near').tickets, ['near-15']);
  assert.equal(progress.snapshot().tips.tickets, 30);
});

test('a skip pays no ticket tips, and a skipped third ticket pays the rank outside the shift', () => {
  const store = memory();
  const progress = createProgression(() => store);
  assert.deepEqual(progress.skipTicket('deliver-1'), { tickets: ['deliver-1'], medals: [] });
  assert.equal(progress.skipTicket('deliver-1'), undefined);
  assert.equal(progress.skipTicket('near-3'), undefined);
  assert.equal(progress.snapshot().profile.balance, 0);
  assert.equal(createProgression(() => store).skipTicket('near-3'), undefined);

  const third = memory(JSON.stringify({ balance: 10, tickets: { rank: 0, progress: {}, done: ['near-3', 'jumps-3'] } }));
  const last = createProgression(() => third);
  assert.deepEqual(last.skipTicket('deliver-1'), { tickets: ['deliver-1'], rank: 1, medals: [] });
  assert.equal(last.skipTicket('deliver-1'), undefined);
  const { profile, tips } = last.snapshot();
  assert.equal(profile.balance, 110);
  assert.equal(totalTips(tips), 0);
  assert.ok(profile.gear.jacket.owned.includes('flame'));
  assert.equal(last.grantTipBoost('ad-1'), true);
  assert.equal(last.snapshot().profile.balance, 110, 'the ad cannot double the skip rank bonus');
  assert.equal(createProgression(() => third).snapshot().profile.balance, 110);
});

test('after a rank-up shift the menu skip applies to the upcoming three', () => {
  const store = memory(JSON.stringify({ tickets: { rank: 0, progress: {}, done: ['near-3', 'jumps-3'] } }));
  const progress = createProgression(() => store);
  progress.start(createRun('menu'));
  progress.record(rideWith({ deliveries: 1, phase: 'timeout' }), 'timeout');
  assert.equal(progress.snapshot().profile.tickets.rank, 1);
  assert.deepEqual(progress.skipTicket('fire-2'), { tickets: ['fire-2'], medals: [] });
  assert.deepEqual(progress.snapshot().profile.tickets.done, ['fire-2']);
});

test('a purchase or skip survives a later tip boost and later cues', () => {
  const store = memory(JSON.stringify({ balance: 300, tickets: { rank: 0, progress: {}, done: ['near-3', 'jumps-3'] } }));
  const progress = createProgression(() => store);
  progress.start(createRun('menu'));
  const run = createRun('timeout');
  progress.record(run, 'truckClear');
  const shiftTips = totalTips(progress.snapshot().tips);
  assert.equal(progress.selectPaint('mint'), true);
  assert.ok(progress.skipTicket('deliver-1'));
  const spent = 300 + shiftTips - 250 + 100;
  assert.equal(progress.snapshot().profile.balance, spent);
  assert.equal(progress.grantTipBoost('ad-1'), true);
  assert.equal(progress.snapshot().profile.balance, spent + shiftTips);
  progress.record(run, 'perfect');
  assert.equal(progress.snapshot().profile.balance,
    spent + shiftTips + 2 * (totalTips(progress.snapshot().tips) - shiftTips));
});

test('an old save starts at rank 0 and keeps everything, and failing storage keeps tickets in memory', () => {
  const old = { balance: 400, owned: ['mint'], equipped: 'mint', records: { pizzas: 30, score: 8000 },
    daily: { 'v1-2026-12-19': { score: 432, pizzas: 5, won: true } }, earned: ['first-slice'],
    gear: { helmet: { owned: ['checker'], equipped: 'checker' }, box: { owned: [], equipped: 'kraft' } } };
  const { profile } = createProgression(() => memory(JSON.stringify(old))).snapshot();
  assert.deepEqual(profile.tickets, { rank: 0, progress: {}, done: [] });
  assert.equal(profile.balance, 400);
  assert.equal(profile.equipped, 'mint');
  assert.equal(profile.gear.helmet.equipped, 'checker');
  assert.deepEqual(profile.gear.jacket, { owned: ['slice'], equipped: 'slice' });
  assert.deepEqual(profile.daily, old.daily);
  assert.equal(profile.records.pizzas, 30);

  const broken = createProgression(() => ({ getItem: () => null, setItem: () => { throw new Error('quota'); } }));
  broken.start(createRun('menu'));
  broken.record(rideWith({ closeCalls: 3 }), 'near');
  broken.start(createRun('menu'));
  assert.deepEqual(broken.snapshot().profile.tickets.done, ['near-3']);
});
