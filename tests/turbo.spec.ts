import { expect, test, type Page } from '@playwright/test';
import { openRecorded, playRecorded, RECORDINGS } from './support/courses.ts';
import { createRun, step } from '../src/game.ts';
import { clamp, eventTarget, setEventStart } from '../src/stage.ts';
import { ride } from '../art/turbo/scenes.mjs';

// One real ride on a recorded course: a close call lights the turbo, more sources stack on it and a wipeout ends it.
const NAME = 'shift-1';
type Tick = { before: number; boost: number; seq: number; source?: string; side: number; lost: number; cues: string[]; super: boolean };
let steers: number[];
let log: Tick[];
/** Ticks of the ride: the close call that lights the turbo, the next addition, the wipeout. */
let lit: number, stacked: number, lost: number;
/** The tick that fills the ring. */
let blue: number;

type Look = { blue: boolean; level: number; step: number; sparks: number; side: number; ring: boolean; puff: boolean; flare: boolean };
type Sim = Window & { stepSimulation(steps: number, steer: number): { boost: number }; riderRig: { turbo: Look } };

test.beforeAll(() => {
  setEventStart(0);
  playRecorded(NAME);
  ({ steers, log } = ride(RECORDINGS[NAME].seed, { care: -2, seconds: 25 }));
  playRecorded();
  setEventStart();
  // The first turbo that a close call lights, something else adds to and a wipeout ends.
  lit = log.findIndex((t, i) => {
    if (t.before > 0 || t.boost <= 0 || t.source !== 'near') return false;
    const out = log.findIndex((u, j) => j > i && u.boost === 0);
    lost = out;
    stacked = log.findIndex((u, j) => j > i && u.seq > t.seq);
    return stacked > i && stacked < out && log[out].lost > log[out - 1].lost && log[out].before > 1;
  });
  blue = log.findIndex(t => t.super);
  expect(lit).toBeGreaterThan(0);
  expect(stacked).toBeLessThan(lost);
});

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'Deterministic manual-clock routes run in Chromium.');
});

async function start(page: Page) {
  await openRecorded(page, NAME);
  await page.goto('/?manualClock&eventAt=0');
  await page.locator('#play').click();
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
      over: dial.hasAttribute('data-over'), popping: dial.getAnimations().length > 0,
      superTurbo: document.querySelector('#cabinet')!.classList.contains('super-turbo'), callout: document.querySelector('#callout')!.textContent };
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

test('filling the ring turns the turbo blue, and the color leaves with it', async ({ page }) => {
  expect(blue).toBeGreaterThan(0);
  const end = log.findIndex((t, i) => i > blue && !t.super);
  expect(end).toBeGreaterThan(blue);
  await start(page);
  const before = await play(page, 0, blue - 1);
  expect([before.turbo.blue, before.superTurbo]).toEqual([false, false]);
  const on = await play(page, blue, blue);
  expect([on.turbo.blue, on.superTurbo, on.fill, on.turbo.ring]).toEqual([true, true, 1, true]);
  const after = await play(page, blue + 1, end);
  expect([after.turbo.blue, after.superTurbo]).toEqual([false, false]);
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

test('turbo kept through a delivery burns and flickers in the tunnel without being used', async ({ page }) => {
  // Drive delivery 1 to the bay, which it reaches with turbo left, then on to the tick control returns.
  setEventStart(0);
  playRecorded(NAME);
  const run = createRun('countdown', RECORDINGS[NAME].seed);
  const drive: number[] = [];
  let bay = 0;
  while (!run.deliveries || run.phase === 'delivery') {
    const target = run.distance > 900 ? run.course.deliveryOffset : eventTarget(run.course, run.distance)?.offset ?? 0;
    const steer = run.phase === 'run' ? clamp((target - run.offset) * 1.4, -1, 1) : 0;
    step(run, { steer }, () => {});
    drive.push(steer);
    if (!run.deliveries) bay = drive.length;
    expect(drive.length).toBeLessThan(4000);
  }
  playRecorded();
  setEventStart();
  expect(run.boost).toBeGreaterThan(1);

  await start(page);
  const seen = await page.evaluate(async ({ drive, bay }) => {
    const sim = window as unknown as Window & {
      stepSimulation(steps: number, steer: number): { boost: number; section: number };
      riderRig: { turbo: Look; flameFrame: number };
    };
    const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()));
    for (let i = 0; i < drive.length; i++) {
      sim.stepSimulation(1, drive[i]);
      if (i % 20 === 19 || i === bay + 30) await frame();
    }
    const tunnel: { boost: number; level: number; flameFrame: number }[] = [];
    for (;;) {
      await frame();
      await frame();
      const { boost, section } = sim.stepSimulation(0, 0);
      if (section > 0) return tunnel;
      tunnel.push({ boost, level: sim.riderRig.turbo.level, flameFrame: sim.riderRig.flameFrame });
      sim.stepSimulation(4, 0);
    }
  }, { drive, bay });
  expect(seen.length).toBeGreaterThan(5);
  for (const [i, now] of seen.entries()) {
    expect(now.boost).toBeCloseTo(run.boost, 6);
    expect(now.level).toBeGreaterThan(0);
    if (i) expect(now.flameFrame, `sample ${i}`).toBeGreaterThan(seen[i - 1].flameFrame);
  }
});
