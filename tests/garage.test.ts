import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProgression } from '../src/progression.ts';
import {
  catalog, forSaleSlots, isStarter, matchingHelmet, nextPaint, rankItem, stampItem, stampItemAt,
} from '../src/unlocks.ts';
import { createRun } from '../src/game.ts';

function store(data: object) {
  let json = JSON.stringify(data);
  return () => ({ getItem: () => json, setItem: (_: string, value: string) => { json = value; } });
}

test('legacy saves can buy independent gear and reload with all existing progress', () => {
  const daily = { 'v1-2026-12-19': { score: 432, pizzas: 5, won: true } };
  const load = store({ balance: 850, owned: ['mint'], equipped: 'mint', records: { score: 999 },
    daily, earned: ['first-slice'] });
  const progress = createProgression(load);
  const old = progress.snapshot().profile;
  assert.equal(old.gear.box.equipped, 'kraft');
  assert.match(nextPaint(old.owned, 0, old.gear), /Checker Stripe.*350 more/);
  assert.equal(progress.selectPaint('hotrod', 'helmet'), false);
  assert.equal(progress.selectPaint('checker', 'box'), false);
  assert.equal(progress.selectPaint('checker', 'helmet'), true);
  assert.equal(progress.selectPaint('checker', 'helmet'), false);
  assert.match(nextPaint(old.owned, 0, progress.snapshot().profile.gear), /Blue Rush/);
  assert.equal(progress.selectPaint('pizzeria', 'box'), true);
  assert.equal(progress.selectPaint('plain', 'helmet'), true);
  assert.equal(progress.selectPaint('checker', 'helmet'), true);
  const { profile } = createProgression(load).snapshot();
  assert.equal(profile.balance, 0);
  assert.equal(profile.gear.helmet.equipped, 'checker');
  assert.equal(profile.gear.box.equipped, 'pizzeria');
  assert.equal(profile.equipped, 'mint');
  assert.deepEqual(profile.daily, daily);
  assert.deepEqual(profile.earned, ['first-slice']);
  assert.equal(profile.records.score, 999);
});

test('invalid equipment falls back independently and failed saves retain in-memory purchases', () => {
  const progress = createProgression(() => ({
    getItem: () => JSON.stringify({ balance: 1200, gear: {
      helmet: { owned: ['checker', 'invalid', 'checker'], equipped: 'checker' },
      box: { owned: 'midnight', equipped: 'midnight' },
    } }),
    setItem: () => { throw new Error('quota'); },
  }));
  const { gear } = progress.snapshot().profile;
  assert.deepEqual(gear.helmet, { owned: ['plain', 'none', 'bolt', 'checker'], equipped: 'checker' });
  assert.deepEqual(gear.box, { owned: ['kraft'], equipped: 'kraft' });
  assert.equal(progress.selectPaint('midnight', 'box'), true);
  assert.equal(progress.snapshot().profile.balance, 0);
  assert.equal(progress.snapshot().profile.gear.box.equipped, 'midnight');
});

test('the full garage has no remaining unlock', () => {
  const progress = createProgression(store({ balance: 1000000 }));
  for (const slot of forSaleSlots) {
    for (const item of catalog[slot]) if (item.price) assert.ok(progress.selectPaint(item.id, slot));
  }
  const { owned, balance, gear } = progress.snapshot().profile;
  assert.match(nextPaint(owned, balance, gear), /collection complete/);
});

const earned = [['jacket', 'flame', 1], ['jacket', 'bolt', 2], ['helmet', 'rank3', 3], ['jacket', 'crown', 4],
  ['paint', 'rank5', 5]] as const;

test('earned items follow the rank alone: never bought, early or from a damaged save', () => {
  for (const [slot, id, rank] of earned) {
    assert.equal(isStarter(catalog[slot].find(item => item.id === id)!), false);
    for (const at of [rank - 1, rank, rank + 1].filter(n => n <= 5)) {
      // A save claiming to own everything.
      const load = store({ balance: 50000, tickets: { rank: at }, owned: [id], equipped: id, gear: {
        helmet: { owned: [id], equipped: id }, jacket: { owned: [id], equipped: id },
      } });
      const progress = createProgression(load);
      const { profile } = progress.snapshot();
      const inventory = slot === 'paint' ? profile : profile.gear[slot];
      assert.equal(inventory.owned.includes(id), at >= rank, `${id} at rank ${at}`);
      assert.equal(inventory.equipped === id, at >= rank, `${id} at rank ${at}`);
      if (at < rank) assert.equal(progress.selectPaint(id, slot), false);
      assert.equal(progress.snapshot().profile.balance, 50000);
    }
  }
});

test('earned items are neither suggested nor needed for a full collection', () => {
  const progress = createProgression(store({ balance: 1000000 }));
  for (const slot of forSaleSlots) {
    for (const item of catalog[slot]) if (item.price) assert.ok(progress.selectPaint(item.id, slot));
  }
  const { owned, gear } = progress.snapshot().profile;
  assert.match(nextPaint(owned, 0, gear), /collection complete/);
  assert.match(nextPaint(owned, 0), /All paints collected/);
});

// A store that also shows what was written.
function memory(data: object) {
  let json = JSON.stringify(data);
  const open = () => ({ getItem: () => json, setItem: (_: string, value: string) => { json = value; } });
  return { open, saved: () => JSON.parse(json) };
}
const july = () => new Date('2026-07-01T12:00:00Z');
const stamps = (days: number) => Object.fromEntries(Array.from({ length: days },
  (_, i) => [`v1-2026-07-${String(i + 1).padStart(2, '0')}`, { score: 1, pizzas: 1, won: false }]));

test('a v0.48 save keeps its tips, items and look, with starters in the new slots', () => {
  const gear = {
    helmet: { owned: ['plain', 'checker'], equipped: 'checker' },
    box: { owned: ['kraft', 'midnight'], equipped: 'midnight' },
    jacket: { owned: ['slice'], equipped: 'slice' },
  };
  const load = memory({ balance: 1234, owned: ['red', 'taxi'], equipped: 'taxi', gear, tickets: { rank: 1 } });
  const { profile } = createProgression(load.open, july).snapshot();
  assert.equal(profile.balance, 1234);
  assert.deepEqual(profile.owned, ['red', 'taxi']);
  assert.equal(profile.equipped, 'taxi');
  assert.deepEqual(profile.gear.helmet, { owned: ['plain', 'none', 'bolt', 'checker'], equipped: 'checker' });
  assert.deepEqual(profile.gear.rider, { owned: ['marco', 'pepper'], equipped: 'marco' });
  assert.deepEqual(profile.gear.box, gear.box);
  assert.deepEqual(profile.gear.jacket, { owned: ['slice', 'flame'], equipped: 'slice' });
  assert.deepEqual(profile.gear.outfit, { owned: ['own'], equipped: 'own' });
  assert.deepEqual(profile.gear.flame, { owned: ['orange'], equipped: 'orange' });
  assert.deepEqual(profile.found, []);
});

test('only known found keys survive a load, once each', () => {
  const load = memory({ found: ['outfit:chef', 'outfit:santa', 'santa', 'box:santa', 7, null, 'outfit:santa'] });
  assert.deepEqual(createProgression(load.open, july).snapshot().profile.found, ['outfit:santa']);
  for (const found of ['outfit:santa', { 'outfit:santa': true }, null]) {
    assert.deepEqual(createProgression(memory({ found }).open, july).snapshot().profile.found, []);
  }
});

test('a found item is never bought, and a grant adds it once for good', () => {
  const load = memory({ balance: 100000 });
  const progress = createProgression(load.open, july);
  assert.equal(progress.selectPaint('santa', 'outfit'), false);
  assert.equal(progress.snapshot().profile.balance, 100000);
  assert.equal(progress.grant('outfit', 'chef'), false);
  assert.equal(progress.grant('box', 'santa'), false);
  assert.equal(progress.grant('outfit', 'santa'), true);
  assert.equal(progress.grant('outfit', 'santa'), false);
  assert.deepEqual(load.saved().found, ['outfit:santa']);
  assert.ok(!load.saved().gear.outfit.owned.includes('santa'), 'earned items are not saved');
  const again = createProgression(load.open, july);
  assert.equal(again.grant('outfit', 'santa'), false);
  assert.equal(again.selectPaint('santa', 'outfit'), true);
  assert.equal(again.snapshot().profile.balance, 100000);
});

test('an outfit brings its matching helmet, which is derived and never saved', () => {
  const load = memory({ balance: 100000 });
  const progress = createProgression(load.open, july);
  assert.equal(progress.selectPaint('bee', 'helmet'), false);
  assert.equal(progress.selectPaint('bee', 'outfit'), true);
  assert.equal(matchingHelmet('bee')!.name, 'Buzz helmet');
  assert.ok(progress.snapshot().profile.gear.helmet.owned.includes('bee'));
  assert.equal(progress.snapshot().profile.gear.helmet.equipped, 'plain');
  assert.equal(progress.selectPaint('bee', 'helmet'), true);
  assert.equal(progress.snapshot().profile.balance, 100000 - 3500);
  const { helmet, outfit } = createProgression(load.open, july).snapshot().profile.gear;
  assert.equal(outfit.equipped, 'bee');
  assert.equal(helmet.equipped, 'bee');
  assert.ok(helmet.owned.includes('bee'));
  assert.ok(!load.saved().gear.helmet.owned.includes('bee'));
  assert.equal(matchingHelmet('own'), undefined);
});

test('the Chef Hat is for sale and also comes with Head Chef, and the Santa Hat follows its outfit', () => {
  const load = memory({ balance: 2300 });
  const progress = createProgression(load.open, july);
  assert.equal(matchingHelmet('chef')!.id, 'chef');
  assert.equal(progress.selectPaint('chef', 'helmet'), true);
  assert.equal(progress.snapshot().profile.balance, 1500);
  const other = createProgression(memory({ balance: 1500 }).open, july);
  assert.equal(other.selectPaint('chef', 'outfit'), true);
  assert.equal(other.selectPaint('chef', 'helmet'), true);
  assert.equal(other.snapshot().profile.balance, 0);
  // Also for a courier who found the outfit before the hat existed.
  const santa = createProgression(memory({ found: ['outfit:santa'] }).open, july).snapshot().profile.gear;
  assert.ok(santa.helmet.owned.includes('santa'));
});

test('the fourteenth stamp brings Bone Rattler and its helmet at once', () => {
  const short = createProgression(memory({ daily: stamps(13) }).open, july).snapshot().profile.gear;
  assert.ok(!short.outfit.owned.includes('bones') && !short.helmet.owned.includes('bones'));
  const load = memory({ daily: stamps(13) });
  const progress = createProgression(load.open, july);
  const run = createRun('run');
  run.deliveries = 1;
  progress.start(createRun('menu'), { day: '2026-07-20', key: 'v1-2026-07-20', seed: 1 });
  assert.equal(progress.record(run, 'deliver').stamp, 14);
  for (const { gear } of [progress.snapshot().profile, createProgression(load.open, july).snapshot().profile]) {
    assert.ok(gear.outfit.owned.includes('bones') && gear.helmet.owned.includes('bones'));
  }
  assert.equal(stampItem()!.item.id, 'stamps7');
  assert.equal(stampItemAt(14)!.item.id, 'bones');
  assert.equal(rankItem(3)!.item.id, 'rank3');
});

test("finishing a shift in December, by UTC, earns Santa's Courier for good", () => {
  for (const [time, given] of [['2026-11-30T23:59:59.999Z', false], ['2026-12-01T00:00:00.000Z', true],
    ['2026-12-31T23:59:59.999Z', true], ['2027-01-01T00:00:00.000Z', false]] as const) {
    const load = memory({});
    const progress = createProgression(load.open, () => new Date(time));
    const finished = progress.record(createRun('timeout'), 'timeout');
    assert.deepEqual(finished.found, given ? ['outfit:santa'] : undefined, time);
    assert.equal(progress.record(createRun('timeout'), 'timeout').found, undefined);
    const { profile } = createProgression(load.open, july).snapshot();
    assert.equal(profile.gear.outfit.owned.includes('santa'), given, time);
  }
});

test('a restarted shift does not count as finished in December', () => {
  const load = memory({});
  const progress = createProgression(load.open, () => new Date('2026-12-10T12:00:00Z'));
  const run = createRun('run');
  run.totalTime = 12;
  progress.start(run);
  assert.deepEqual(progress.snapshot().profile.found, []);
  assert.ok(!progress.snapshot().profile.gear.outfit.owned.includes('santa'));
});
