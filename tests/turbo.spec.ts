import { expect, test, type Page } from '@playwright/test';
import { openRecorded, playRecorded, RECORDINGS } from './support/courses.ts';
import { setEventStart } from '../src/stage.ts';
import { ride } from '../art/turbo/scenes.mjs';

// One real ride on a recorded course: a close call lights the turbo, more sources stack on it and a wipeout ends it.
const NAME = 'shift-1';
type Tick = { before: number; boost: number; seq: number; source?: string; side: number; lost: number; cues: string[] };
let steers: number[];
let log: Tick[];
/** Ticks of the ride: the close call that lights the turbo, the next addition, the wipeout. */
let lit: number, stacked: number, lost: number;

type Look = { level: number; step: number; sparks: number; side: number; ring: boolean; puff: boolean; flare: boolean };
type Sim = Window & { stepSimulation(steps: number, steer: number): { boost: number }; riderRig: { turbo: Look } };

test.beforeAll(() => {
  setEventStart(0);
  playRecorded(NAME);
  ({ steers, log } = ride(RECORDINGS[NAME].seed, { care: 0, seconds: 25 }));
  playRecorded();
  setEventStart();
  lost = log.findIndex((t, i) => i > 0 && t.lost > log[i - 1].lost && t.before > 1);
  lit = log.findLastIndex((t, i) => i < lost && t.before === 0 && t.boost > 0);
  stacked = log.findIndex((t, i) => i > lit && t.seq > log[lit].seq);
  expect(log[lit].source).toBe('near');
  expect(stacked).toBeLessThan(lost);
});

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'Deterministic manual-clock routes run in Chromium.');
});

async function start(page: Page) {
  await openRecorded(page, NAME);
  await page.goto('/?manualClock&eventAt=0');
  await page.getByRole('button', { name: 'Start delivery' }).click();
}

/** Plays the ride from tick `from` up to and including `to`, then draws and reads the scooter and the dial. */
async function play(page: Page, from: number, to: number) {
  // A frame every few ticks keeps the presentation following along, as when riding.
  const look = await page.evaluate(async ({ steers }) => {
    const sim = window as unknown as Sim;
    const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()));
    let boost = 0;
    for (let i = 0; i < steers.length; i++) {
      ({ boost } = sim.stepSimulation(1, steers[i]));
      if (i % 20 === 19 || i >= steers.length - 2) await frame();
    }
    await frame();
    const dial = document.querySelector<HTMLElement>('#turbo-ring')!;
    return { boost, turbo: { ...sim.riderRig.turbo }, fill: Number(dial.style.getPropertyValue('--turbo-fill')),
      over: dial.hasAttribute('data-over'), popping: dial.getAnimations().length > 0, callout: document.querySelector('#callout')!.textContent };
  }, { steers: steers.slice(from, to + 1) });
  expect(look.boost).toBeCloseTo(log[to].boost, 6);
  return look;
}

test('a close call lights the turbo, stacking builds it and a wipeout puts it out', async ({ page }) => {
  await start(page);
  const before = await play(page, 0, lit - 1);
  expect([before.turbo.level, before.fill]).toEqual([0, 0]);

  const on = await play(page, lit, lit);
  expect(on.turbo).toMatchObject({ step: 0, side: log[lit].side, ring: true, puff: false, flare: true });
  expect(on.turbo.sparks).toBeGreaterThan(0);
  expect(on.turbo.level).toBeGreaterThan(1);
  expect(on.fill).toBeCloseTo(log[lit].boost / 5, 3);
  expect(on.popping).toBe(true);

  const more = await play(page, lit + 1, stacked);
  expect(more.turbo.step).toBeGreaterThan(0);
  expect(more.fill).toBeCloseTo(Math.min(1, log[stacked].boost / 5), 3);
  expect(more.fill).toBeGreaterThan(on.fill);

  await play(page, stacked + 1, lost - 1);
  const out = await play(page, lost, lost);
  expect(out.turbo).toMatchObject({ level: 0, step: 0, sparks: 0, ring: false, puff: true });
  expect([out.fill, out.popping]).toEqual([0, false]);
});

test('the close call callout keeps its words, and nothing says FULL SEND', async ({ page }) => {
  // Warnings and crashes hold the callout, as they always have, so take a close call with none before it.
  const loud = (cue: string) => /warning|crosswalk|cartBell|floodSurge|hit|traffic|fall|miss/i.test(cue);
  const call = log.findIndex((t, i) => t.cues.includes('near') && !log.slice(Math.max(0, i - 125), i + 1).some(u => u.cues.some(loud)));
  expect(call).toBeGreaterThan(0);
  await start(page);
  await play(page, 0, call - 1);
  const on = await play(page, call, call);
  expect(on.callout).toMatch(/^CLOSE CALL \+\d+$/);
  expect((await page.content()).includes('FULL SEND')).toBe(false);
});

test('reduced motion shows the flame and the ring without anything flying or pulsing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  await play(page, 0, lit - 1);
  const on = await play(page, lit, lit);
  expect(on.turbo).toMatchObject({ level: 1, sparks: 0, ring: false, flare: false, puff: false });
  expect(on.fill).toBeCloseTo(log[lit].boost / 5, 3);
  expect(on.popping).toBe(false);
  await play(page, lit + 1, lost - 1);
  const out = await play(page, lost, lost);
  expect(out.turbo).toMatchObject({ level: 0, puff: false });
  expect(out.fill).toBe(0);
});
