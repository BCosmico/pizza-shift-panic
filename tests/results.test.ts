import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun } from '../src/game.ts';
import { createProgression } from '../src/progression.ts';
import {
  dailyStatus, garageOffer, medalGap, medalMessage, renderResults, renderTickets, renderTips, stampLine,
} from '../src/results.ts';
import { medalArt, stampArt } from '../src/medal-art.ts';
import { makeCourse, setSliceTrails } from '../src/stage.ts';
import { challenge, dailyGoal, medalGoals } from '../src/unlocks.ts';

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
  assert.equal(bonus.textContent, `incl. ${won.tips.achievements} from achievements · 700 from medals`);
  assert.equal(getElementById('tip-total').textContent, '+' + (dailyGoal * 50 + won.tips.achievements + won.tips.tickets + 700));

  progress.start(run, day);
  renderTips(progress.snapshot(), false);
  assert.equal(bonus.hidden, true);
  assert.equal(bonus.textContent, '');
  assert.equal(getElementById('tip-total').textContent, '+0');
});

// Minimal DOM: enough for renderResults to build its stat rows and read them back.
class FakeElement {
  textContent = '';
  innerHTML = '';
  hidden = false;
  className = '';
  scrollTop = 0;
  dataset: Record<string, string> = {};
  classList = { toggle() {} };
  firstChild: { textContent: string } = { textContent: '' };
  children: FakeElement[] = [];
  private selected = new Map<string, FakeElement>();
  tag: string;
  constructor(tag = '') { this.tag = tag; }
  append(...nodes: (FakeElement | string)[]) {
    for (const node of nodes) if (node instanceof FakeElement) this.children.push(node);
  }
  replaceChildren(...nodes: FakeElement[]) { this.children = nodes; }
  querySelector(selector: string) {
    if (!this.selected.has(selector)) this.selected.set(selector, new FakeElement(selector));
    return this.selected.get(selector)!;
  }
  querySelectorAll() { return [] as FakeElement[]; }
  setAttribute() {}
  focus() {}
}

test('the results breakdown shows a Pizza slices row with the shift slice tips', (t) => {
  const elements = new Map<string, FakeElement>();
  const byId = (id: string) => {
    if (!elements.has(id)) elements.set(id, new FakeElement(id));
    return elements.get(id)!;
  };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    getElementById: byId,
    querySelector: () => new FakeElement('.controls'),
    createElement: (tag: string) => new FakeElement(tag),
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'document'); });

  setSliceTrails('force');
  const course = makeCourse(0, 12);
  setSliceTrails();
  const progress = createProgression(() => ({ getItem: () => null, setItem: () => {} }));
  const run = createRun('run', 12);
  run.course = { ...course, hazards: [] };
  progress.start(createRun('menu'));
  for (let i = 0; i < course.sliceTrail!.slices.length; i++) {
    run.slicesCollected.add(i);
    progress.record(run, 'slice');
  }
  progress.record(run, 'sliceSet');
  const progressNow = progress.snapshot();
  renderResults(run, progressNow, false);

  const breakdown = byId('tip-breakdown').querySelector('dl');
  const row = breakdown.children.find(item => item.children[0]?.textContent === 'Pizza slices');
  assert.ok(row, 'a Pizza slices row is rendered');
  assert.equal(row.children[1].textContent, '20');
  assert.equal(byId('tip-total').textContent, '+' + (20 + progressNow.tips.achievements));
  assert.equal(byId('result-rank').textContent, 'Courier rank 0');
  assert.deepEqual(byId('result-ticket-list').children.map(row => row.children[1].textContent), ['0/1', '0/3', '0/3']);
});

test('tickets show what they paid this shift, and the amounts double with the tip boost', (t) => {
  const elements = new Map<string, FakeElement>();
  const byId = (id: string) => {
    if (!elements.has(id)) elements.set(id, new FakeElement(id));
    return elements.get(id)!;
  };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    getElementById: byId, createElement: (tag: string) => new FakeElement(tag),
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'document'); });
  const shown = () => byId('result-ticket-list').children.map(row => row.children[1].textContent);
  const finishPizza = (tickets: object) => {
    const json = JSON.stringify({ tickets });
    const progress = createProgression(() => ({ getItem: () => json, setItem: () => {} }));
    progress.start(createRun('menu'));
    const run = createRun('run', 12);
    run.deliveries = 1;
    progress.record(run, 'deliver');
    renderTickets(progress.snapshot());
    return progress;
  };

  // Finished now, skipped, and still open.
  finishPizza({ rank: 0, progress: {}, done: ['near-3'], skipped: 'near-3' });
  assert.deepEqual(shown(), ['+30', 'Skipped', '0/3']);
  assert.equal(byId('rank-reward').hidden, true);

  // Two finished in earlier shifts, and the third reaches the rank.
  const progress = finishPizza({ rank: 0, progress: {}, done: ['near-3', 'jumps-3'] });
  assert.deepEqual(shown(), ['+30', '3/3', '3/3']);
  assert.equal(byId('rank-reward').hidden, false);
  assert.equal(byId('rank-reward').textContent, '+100');
  assert.equal(progress.snapshot().tips.tickets, 130);

  progress.grantTipBoost('ad');
  renderTickets(progress.snapshot());
  assert.deepEqual(shown(), ['+60', '3/3', '3/3']);
  assert.equal(byId('rank-reward').textContent, '+200');
});

const day = (pizzas: number, won = false) => ({ score: 0, pizzas, won });

test('the results name the distance to the next medal', () => {
  assert.equal(medalGap(day(0)), 'Bronze: 1 more pizza');
  assert.equal(medalGap(day(1)), 'Silver: 2 more pizzas');
  assert.equal(medalGap(day(2)), 'Silver: 1 more pizza');
  assert.equal(medalGap(day(3)), 'Gold: 5 pizzas without a crash');
  assert.equal(medalGap(day(5, true)), 'All medals earned');
  assert.equal(stampLine(3), 'Stamps 3/7 · Exclusive helmet');
  assert.equal(stampLine(7), 'Card complete');
  assert.equal(stampLine(8), 'Stamps 8/14 · Bone Rattler');
  assert.equal(stampLine(14), 'Card complete');
  assert.equal(stampLine(20), 'Card complete');
});

test('the HUD line follows this attempt, skips earned medals and drops gold after a crash', () => {
  const status = (deliveries: number, hits: number, record?: ReturnType<typeof day>) =>
    dailyStatus({ deliveries, hits }, record);
  assert.equal(status(0, 0), 'Daily · Bronze · 0/1 pizzas');
  assert.equal(status(2, 0, day(2)), 'Daily · Silver · 2/3 pizzas');
  assert.equal(status(0, 0, day(3)), 'Daily · Gold · 0/5 pizzas');
  assert.equal(status(2, 1, day(2)), 'Daily · Silver · 2/3 pizzas');
  assert.equal(status(0, 1), 'Daily · Bronze · 0/1 pizzas');
  assert.equal(status(3, 1, day(3)), 'Daily · Retry for gold');
  assert.equal(status(1, 1, day(5, true)), 'Daily complete');
});

test('one milestone line names the highest medal with all the tips', () => {
  assert.equal(medalMessage([]), '');
  assert.equal(medalMessage(['bronze']), 'Bronze medal · +50');
  assert.equal(medalMessage(['bronze'], 6), 'Bronze medal · +50');
  assert.equal(medalMessage(['bronze'], 7), 'Bronze +50 · Extra Cheese unlocked');
  assert.equal(medalMessage(['bronze'], 14), 'Bronze +50 · Bone Rattler unlocked');
  assert.equal(medalMessage(['bronze', 'silver', 'gold']), 'Gold medal · +700');
});

test('medals and stamps draw a different picture for every state', () => {
  assert.equal(new Set(medalGoals.map(({ id }) => medalArt(id))).size, medalGoals.length);
  assert.notEqual(stampArt(false), stampArt(true));
});

test('the daily results show medals and the card, and the seventh stamp beside a rank names both', (t) => {
  const elements = new Map<string, FakeElement>();
  const byId = (id: string) => {
    if (!elements.has(id)) elements.set(id, new FakeElement(id));
    return elements.get(id)!;
  };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    getElementById: byId,
    querySelector: () => new FakeElement('.controls'),
    createElement: (tag: string) => new FakeElement(tag),
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'document'); });

  const daily = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`v1-2026-06-0${i + 1}`, day(1)]));
  let json = JSON.stringify({ daily, tickets: { rank: 0, progress: {}, done: ['near-3', 'jumps-3'] } });
  const progress = createProgression(() => ({ getItem: () => json, setItem: (_: string, value: string) => { json = value; } }));
  const today = challenge(new Date('2026-07-14'));
  progress.start(createRun('menu'), today);
  const run = createRun('run', today.seed);
  run.deliveries = 1;
  progress.record(run, 'deliver');
  renderResults(run, progress.snapshot(), false);
  assert.equal(byId('daily-result').hidden, false);
  assert.deepEqual(byId('daily-medal-list').children.map(item => item.dataset.state), ['earned', 'open', 'open']);
  // Said in words, so an unearned medal never differs by color alone.
  assert.deepEqual(byId('daily-medal-list').children.map(item => /Earned|Not yet/.exec(item.innerHTML)?.[0]), ['Earned', 'Not yet', 'Not yet']);
  assert.equal(byId('daily-gap').textContent, 'Silver: 2 more pizzas');
  assert.equal(byId('stamp-count').textContent, 'Card complete · Extra Cheese unlocked');
  assert.equal(byId('stamp-card').innerHTML.split('stamp-slot').length - 1, 7);
  assert.equal(byId('stamp-card').innerHTML.split('stamping').length - 1, 1);
  assert.equal(byId('unlock-name').textContent, 'Extra Cheese · Flame print unlocked');
  assert.deepEqual(garageOffer(progress.snapshot()),
    { slot: 'helmet', id: 'stamps7', unlocked: 'Extra Cheese · Flame print' });

  // The next shift that day adds no stamp and offers no unlock.
  progress.start(run, today);
  progress.record(run, 'deliver');
  renderResults(run, progress.snapshot(), false);
  assert.equal(byId('stamp-card').innerHTML.includes('stamping'), false);
  assert.equal(byId('unlock-name').hidden, true);

  progress.start(run);
  renderResults(run, progress.snapshot(), false);
  assert.equal(byId('daily-result').hidden, true);
});

test('the fourteenth stamp and a December shift are named and open in the garage', () => {
  const unlocked = (stored: object, now: string, event: 'deliver' | 'timeout') => {
    let json = JSON.stringify(stored);
    const progress = createProgression(() => ({ getItem: () => json, setItem: (_: string, value: string) => { json = value; } }),
      () => new Date(now));
    progress.start(createRun('menu'), challenge(new Date(now)));
    const run = createRun('run');
    run.deliveries = event === 'deliver' ? 1 : 0;
    progress.record(run, event);
    return garageOffer(progress.snapshot());
  };
  const daily = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`v1-2026-05-${10 + i}`, day(1)]));
  assert.deepEqual(unlocked({ daily }, '2026-07-14', 'deliver'), { slot: 'outfit', id: 'bones', unlocked: 'Bone Rattler' });
  assert.deepEqual(unlocked({}, '2026-12-05', 'timeout'), { slot: 'outfit', id: 'santa', unlocked: "Santa's Courier" });
});

