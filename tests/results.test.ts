import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun } from '../src/game.ts';
import { createProgression } from '../src/progression.ts';
import { renderResults, renderTips } from '../src/results.ts';
import { makeCourse, setSliceTrails } from '../src/stage.ts';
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
  assert.ok(bonus.textContent.includes('+' + won.tips.tickets + ' ticket tips'));
  assert.equal(bonus.hidden, false);
  assert.ok(bonus.textContent.includes('+' + dailyReward + ' daily bonus'));
  assert.equal(getElementById('tip-total').textContent, '+' + (dailyGoal * 50 + won.tips.achievements + won.tips.tickets + dailyReward));

  progress.start(run, day);
  renderTips(progress.snapshot(), false);
  assert.equal(bonus.hidden, true);
  assert.equal(bonus.textContent, '');
  assert.equal(getElementById('tip-total').textContent, '+0');
});

// Minimal DOM: enough for renderResults to build its stat rows and read them back.
class FakeElement {
  textContent = '';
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
