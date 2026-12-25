import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyMystery, eventPrizes, finishDelivery, odds, offerBox, prizes, rollEventDrop, rollPrize } from '../src/mystery.ts';
import type { MysteryState, Prize, Rarity } from '../src/mystery.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const none: ReadonlySet<string> = new Set();
const rarities: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
const keyOf = (prize: Prize) => 'id' in prize ? `${prize.slot}:${prize.id}` : undefined;
const freeze = <T>(value: T): T => {
  if (value && typeof value === 'object') Object.values(value).forEach(freeze);
  return Object.freeze(value);
};

test('the tables hold the plan\'s items, each once', () => {
  assert.equal(rarities.reduce((sum, rarity) => sum + odds[rarity], 0), 100);
  assert.deepEqual(rarities.map(rarity => prizes[rarity].length), [8, 8, 8, 4]);
  const keys = [...rarities.flatMap(rarity => prizes[rarity]), ...Object.values(eventPrizes)].map(item => `${item.slot}:${item.id}`);
  assert.equal(new Set(keys).size, 30);
});

test('the limits hold over 100,000 rolls, with no duplicate, and a complete rarity pays tips', () => {
  const random = seeded(1);
  const owned = new Set<string>();
  let state = emptyMystery();
  let boxes = 0;
  let epic = 0;
  let legendary = 0;
  let worstEpic = 0;
  let worstLegendary = 0;
  const paid = new Set<number>();
  for (let i = 0; i < 100_000; i++) {
    // A new player every 200 boxes, so the collections fill many times.
    if (i % 200 === 0) { state = emptyMystery(); owned.clear(); epic = legendary = boxes = 0; }
    const result = rollPrize(state, owned, random);
    state = { ...result.state, unopened: [] };
    boxes++;
    const { prize } = result;
    const key = keyOf(prize);
    if (key) {
      assert.ok(!owned.has(key), `duplicate ${key}`);
      owned.add(key);
    } else {
      assert.ok('tips' in prize);
      assert.equal(prize.tips, { common: 100, rare: 250, epic: 600, legendary: 1500 }[prize.rarity]);
      assert.ok(prizes[prize.rarity].every(item => owned.has(`${item.slot}:${item.id}`)));
      paid.add(prize.tips);
    }
    if (prize.rarity === 'epic' || prize.rarity === 'legendary') { worstEpic = Math.max(worstEpic, boxes - epic); epic = boxes; }
    if (prize.rarity === 'legendary') {
      worstLegendary = Math.max(worstLegendary, boxes - legendary);
      legendary = boxes;
      assert.equal(state.sinceEpic, 0);
      assert.equal(state.sinceLegendary, 0);
    }
    assert.ok(boxes - epic < 15 && boxes - legendary < 50);
  }
  assert.equal(worstEpic, 15);
  assert.equal(worstLegendary, 50);
  assert.equal(paid.size, 4);
});

test('the forced boxes: an epic on the 15th, a legendary on the 50th, which also resets the epic count', () => {
  const low = () => 0;
  const epic = rollPrize({ ...emptyMystery(), sinceEpic: 14, sinceLegendary: 20 }, none, low);
  assert.equal(epic.prize.rarity, 'epic');
  assert.deepEqual([epic.state.sinceEpic, epic.state.sinceLegendary], [0, 21]);
  const legendary = rollPrize({ ...emptyMystery(), sinceEpic: 9, sinceLegendary: 49 }, none, low);
  assert.equal(legendary.prize.rarity, 'legendary');
  assert.deepEqual([legendary.state.sinceEpic, legendary.state.sinceLegendary], [0, 0]);
});

test('without the limits the odds are within half a point', () => {
  const random = seeded(2);
  const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };
  for (let i = 0; i < 100_000; i++) counts[rollPrize(emptyMystery(), none, random).prize.rarity]++;
  for (const rarity of rarities) assert.ok(Math.abs(counts[rarity] / 1000 - odds[rarity]) < 0.5, `${rarity} ${counts[rarity]}`);
});

test('prizes waiting to be opened count as owned, and nothing is mutated', () => {
  const random = seeded(3);
  let state = emptyMystery();
  for (let i = 0; i < 300; i++) state = rollPrize(freeze(state), none, random).state;
  const keys = state.unopened.map(keyOf).filter(Boolean);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(keys.length, 28);
});

test('a box is offered a quarter of the time, decided once, and always after four deliveries without one', () => {
  assert.equal(offerBox(emptyMystery(), () => 0.2499).offered, true);
  assert.equal(offerBox(emptyMystery(), () => 0.25).offered, false);
  let state = emptyMystery();
  const never = () => 0.99;
  for (let delivery = 0; delivery < 20; delivery++) {
    state = offerBox(freeze(state), never);
    assert.equal(state.offered, delivery % 5 === 4, `delivery ${delivery + 1}`);
    assert.equal(offerBox(state, () => assert.fail('decided already')), state);
    state = finishDelivery(freeze(state));
    assert.equal(state.offered, null);
    assert.equal(state.dry, state.dry % 5);
  }
  const random = seeded(4);
  let offers = 0;
  for (let i = 0; i < 100_000; i++) if (offerBox(emptyMystery(), random).offered) offers++;
  assert.ok(Math.abs(offers / 1000 - 25) < 0.5, String(offers));
});

test('a delivery without a box means none was offered: a missed box and a grabbed one both count as a box', () => {
  const dry = { ...emptyMystery(), dry: 3 };
  const offered = offerBox(dry, () => 0);
  assert.equal(finishDelivery(offered).dry, 0, 'offered and missed');
  const grabbed = rollPrize(offered, none, () => 0).state;
  assert.equal(grabbed.offered, false);
  assert.equal(offerBox(grabbed, () => 0), grabbed, 'no second box before a finished delivery');
  assert.equal(finishDelivery(grabbed).dry, 0);
  assert.equal(finishDelivery(offerBox(dry, () => 0.9)).dry, 4);
  assert.equal(finishDelivery(dry), dry, 'the Daily run decides nothing');
});

test('an event drop comes one time in ten, on the 15th success at the latest, and never twice', () => {
  for (const event of ['flood', 'crane'] as const) {
    let state: MysteryState = emptyMystery();
    for (let i = 1; i < 15; i++) {
      const result = rollEventDrop(freeze(state), event, none, () => 0.5);
      assert.equal(result.prize, undefined);
      state = result.state;
      assert.equal(state.events[event], i);
    }
    const fifteenth = rollEventDrop(state, event, none, () => 0.5);
    assert.deepEqual(fifteenth.prize, { rarity: 'rare', ...eventPrizes[event], event });
    assert.deepEqual(fifteenth.state.unopened, [fifteenth.prize]);
    assert.equal(rollEventDrop(fifteenth.state, event, none, () => 0).prize, undefined, 'waiting to be opened');
    const owned = new Set([`helmet:${eventPrizes[event].id}`]);
    assert.equal(rollEventDrop(emptyMystery(), event, owned, () => 0).prize, undefined);
  }
  const random = seeded(5);
  let first = 0;
  for (let i = 0; i < 100_000; i++) if (rollEventDrop(emptyMystery(), 'flood', none, random).prize) first++;
  assert.ok(Math.abs(first / 1000 - 10) < 0.5, String(first));
});
