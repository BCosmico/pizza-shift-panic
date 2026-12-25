import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, type Cue } from '../src/game.ts';
import { emptyMystery, eventPrizes, prizes } from '../src/mystery.ts';
import { createProgression, profileKey } from '../src/progression.ts';
import { challenge, catalog, type Slot } from '../src/unlocks.ts';

function memory(initial?: object) {
  let saved = initial ? JSON.stringify(initial) : null;
  return { open: () => ({ getItem: () => saved, setItem(key: string, value: string) { assert.equal(key, profileKey); saved = value; } }),
    data: () => JSON.parse(saved ?? '{}') };
}
const july = () => new Date('2026-07-10T12:00:00Z');
const load = (store: ReturnType<typeof memory>, random: () => number = Math.random) => createProgression(store.open, july, random);
const run = createRun('run');
const always = () => 0;
const never = () => 0.999;
const boxes = (progress: ReturnType<typeof load>) => progress.snapshot().profile.mystery.unopened;

test('a prize is saved at the grab, survives a reload and is opened once', () => {
  const store = memory();
  const progress = load(store, always);
  assert.equal(progress.offerBox(), true);
  assert.equal(progress.record(run, 'mysteryGrab').box, 'road');
  const [prize] = boxes(progress);
  // The tab closes, and the dice would now fall differently.
  const again = load(store, never);
  assert.deepEqual(boxes(again), [prize]);
  assert.equal(again.offerBox(), false);
  assert.deepEqual(again.openBox(), prize);
  assert.equal(again.openBox(), undefined);
  assert.ok('id' in prize);
  assert.deepEqual(load(store).snapshot().profile.found, [`${prize.slot}:${prize.id}`]);
  assert.equal(load(store).openBox(), undefined);
});

test('nothing after the grab takes the box away', () => {
  const store = memory();
  const progress = load(store, always);
  progress.offerBox();
  progress.record(run, 'mysteryGrab');
  const [prize] = boxes(progress);
  for (const cue of ['hit', 'traffic', 'fall', 'recovery', 'timeout'] as Cue[]) {
    progress.record(run, cue);
    assert.deepEqual(boxes(progress), [prize], cue);
  }
  progress.start(run);
  assert.deepEqual(boxes(progress), [prize]);
  assert.deepEqual(boxes(load(store)), [prize]);
});

test('fifty restarts in a row give at most one box, and reloads do not ask again', () => {
  const store = memory();
  for (const random of [always, never]) {
    let progress = load(store, random);
    for (let i = 0; i < 50; i++) {
      if (i % 5 === 0) progress = load(store, always);
      progress.start(run);
      if (progress.offerBox()) progress.record(run, 'mysteryGrab');
      // A second grab cue on the same course pays nothing.
      assert.equal(progress.record(run, 'mysteryGrab').box, undefined);
    }
    assert.equal(boxes(progress).length, 1);
  }
  const progress = load(store, always);
  progress.record(run, 'deliver');
  assert.equal(progress.offerBox(), true);
});

test('a box that was offered stays on offer through restarts until the delivery ends', () => {
  const store = memory();
  load(store, always).offerBox();
  for (let i = 0; i < 5; i++) assert.equal(load(store, never).offerBox(), true);
  const progress = load(store, never);
  progress.record(run, 'deliver');
  assert.equal(progress.offerBox(), false);
});

test('the Daily run has no boxes, no event drops and leaves the offer alone', () => {
  const store = memory();
  const progress = load(store, always);
  progress.start(run, challenge(july()));
  assert.equal(progress.offerBox(), false);
  for (const cue of ['mysteryGrab', 'floodClear', 'craneClear', 'deliver'] as Cue[]) assert.equal(progress.record(run, cue).box, undefined);
  assert.deepEqual(progress.snapshot().profile.mystery, emptyMystery());
});

test('events drop their hat once, at the latest on the fifteenth success', () => {
  const progress = load(memory(), never);
  for (const [cue, event] of [['floodClear', 'flood'], ['craneClear', 'crane']] as const) {
    for (let i = 1; i < 15; i++) assert.equal(progress.record(run, cue).box, undefined);
    assert.equal(progress.record(run, cue).box, event);
    for (let i = 0; i < 20; i++) assert.equal(progress.record(run, cue).box, undefined);
    const prize = progress.openBox();
    assert.ok(prize && 'id' in prize && prize.id === eventPrizes[event].id);
    assert.equal(progress.record(run, cue).box, undefined);
    assert.ok(progress.snapshot().profile.gear.helmet.owned.includes(prize.id));
  }
});

test('a complete rarity pays tips into the balance, apart from the shift', () => {
  const found = prizes.common.map(({ slot, id }) => `${slot}:${id}`);
  const store = memory({ balance: 40, found });
  const progress = load(store, always);
  progress.offerBox();
  progress.record(run, 'mysteryGrab');
  const { balance, mystery } = progress.snapshot().profile;
  assert.deepEqual(mystery.unopened, [{ rarity: 'common', tips: 100 }]);
  const { tips } = progress.snapshot();
  progress.openBox();
  assert.equal(progress.snapshot().profile.balance, balance + 100);
  assert.deepEqual(progress.snapshot().tips, tips);
  assert.equal(load(store).snapshot().profile.balance, balance + 100);
});

test('every prize is a found item in the garage', () => {
  for (const { slot, id } of [...Object.values(prizes).flat(), ...Object.values(eventPrizes)]) {
    const item = catalog[slot as Slot].find(item => item.id === id);
    assert.ok(item?.unlock && 'found' in item.unlock, `${slot}:${id}`);
  }
  const listed = [...Object.values(prizes).flat(), ...Object.values(eventPrizes)].length;
  const all = Object.values(catalog).flat().filter(item => item.unlock && 'found' in item.unlock);
  assert.equal(all.length, listed + 1); // Santa's Courier comes from December.
});

test('a damaged save falls back and keeps what is still good', () => {
  const good = { rarity: 'epic', slot: 'helmet', id: 'wizard' };
  const cases: [unknown, object][] = [
    [undefined, emptyMystery()], ['x', emptyMystery()], [null, emptyMystery()], [[], emptyMystery()],
    [{ offered: 'yes', dry: 99, sinceEpic: -1, sinceLegendary: 1.5, unopened: 'x', events: 7 }, emptyMystery()],
    [{ offered: null, dry: -1 }, emptyMystery()],
    [{ offered: true, dry: -1, sinceEpic: 3, sinceLegendary: 20, events: { flood: 4, crane: 200 }, unopened: [
      null, 3, good, good, { rarity: 'common', slot: 'helmet', id: 'wizard' }, { rarity: 'legendary', tips: 99999 },
      { rarity: 'toString', tips: 1 }, { rarity: 'common', slot: 'helmet', id: 'party' }, { rarity: 'rare', tips: 250 },
    ] }, { offered: true, dry: -1, sinceEpic: 3, sinceLegendary: 20, events: { flood: 4, crane: 0 },
      // The party hat is already owned.
      unopened: [good, { rarity: 'rare', tips: 250 }] }],
  ];
  for (const [mystery, expected] of cases) {
    const { profile } = load(memory({ balance: 7, found: ['helmet:party'], mystery })).snapshot();
    assert.equal(profile.balance, 7);
    assert.deepEqual(profile.mystery, expected);
  }
});
