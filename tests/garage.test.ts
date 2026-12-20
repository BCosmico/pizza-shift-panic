import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProgression } from '../src/progression.ts';
import { catalog, nextPaint } from '../src/unlocks.ts';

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
  assert.deepEqual(gear.helmet, { owned: ['plain', 'checker'], equipped: 'checker' });
  assert.deepEqual(gear.box, { owned: ['kraft'], equipped: 'kraft' });
  assert.equal(progress.selectPaint('midnight', 'box'), true);
  assert.equal(progress.snapshot().profile.balance, 0);
  assert.equal(progress.snapshot().profile.gear.box.equipped, 'midnight');
});

test('the full garage has no remaining unlock', () => {
  const progress = createProgression(store({ balance: 50000 }));
  for (const slot of ['paint', 'helmet', 'box'] as const) {
    for (const item of catalog[slot]) if (item.price) assert.ok(progress.selectPaint(item.id, slot));
  }
  const { owned, balance, gear } = progress.snapshot().profile;
  assert.match(nextPaint(owned, balance, gear), /collection complete/);
});
