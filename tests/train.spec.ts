// Browser checks for the Runaway Train mega event (prototype `train` event, see TRAIN_* in src/stage.ts and
// trainContact in src/game.ts). Uses ?manualClock, so time is simulated seconds (1 step = 1/60 s) and nothing sleeps.
// SEED draws the train at delivery one next to a truck. Its ordinary road is clear on the ramp route and holds no
// other hit on the missed-ramp route, which was checked in Node with the same steering used below.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { TRAIN_BEAT } from '../src/game.ts';
import { makeCourse, STEP, TRAIN_GATE, TRAIN_LANDING, TRAIN_RECOVER } from '../src/stage.ts';

const SEED = 21;
const EVENTS = 'train,truck';
const course = makeCourse(0, SEED, undefined, 'train', 0);
const train = course.train!;
const FRAME_EVERY = 6;

interface SimState {
  phase: string; section: number; distance: number; offset: number; elapsed: number;
}
type SimWindow = Window & { stepSimulation(steps: number, steer: number): SimState };
interface Segment { before: number; target: number }
interface Step { phase: string; distance: number; offset: number; elapsed: number }
interface Route {
  steps: Step[]; callouts: string[]; startElapsed: number; startScore: number; scoreEnd: number; end: SimState;
}

// Any problem the page reports during a test. The afterEach hook fails the test if one appears.
let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') problems.push(`console error: ${message.text()}`); });
  page.on('requestfailed', request => problems.push(`request failed: ${request.url()}`));
  page.on('response', response => { if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`); });
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

async function startDelivery(page: Page) {
  await page.addInitScript(seed => { Math.random = () => seed / 2 ** 32; }, SEED);
  await page.goto(`/?manualClock&events=${EVENTS}&eventAt=0`);
  await page.getByRole('radio', { name: 'Retro' }).check();
  await page.getByRole('button', { name: 'Start delivery' }).click();
  // Wait out the countdown with the steering centred, as the rider does before the first road.
  await page.evaluate(() => {
    const { stepSimulation } = window as unknown as SimWindow;
    for (let n = 0; n < 600; n++) {
      if (stepSimulation(1, 0).phase === 'run') return;
    }
  });
}

// Steers toward the target for the rider's distance, one step per call, and reads the HUD every few steps. It
// stops when the rider reaches `stopAt` or the phase leaves 'run'.
function drive(page: Page, segments: Segment[], stopAt: number, cap: number) {
  return page.evaluate(async ({ segments, stopAt, cap, every }) => {
    const { stepSimulation } = window as unknown as SimWindow;
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const score = () => Number(document.querySelector('#score')?.textContent);
    const callout = () => document.querySelector('#callout')?.textContent ?? '';
    const steps: { phase: string; distance: number; offset: number; elapsed: number }[] = [];
    const callouts: string[] = [];
    let state = stepSimulation(0, 0);
    const startElapsed = state.elapsed;
    const startScore = score();
    for (let n = 0; n < cap && state.phase === 'run' && state.distance < stopAt; n++) {
      const segment = segments.find(s => state.distance < s.before) ?? segments[segments.length - 1];
      const steer = Math.max(-1, Math.min(1, (segment.target - state.offset) * 1.4));
      state = stepSimulation(1, steer);
      steps.push({ phase: state.phase, distance: state.distance, offset: state.offset, elapsed: state.elapsed });
      if ((n + 1) % every === 0) {
        await frame();
        const text = callout();
        if (text && text !== callouts[callouts.length - 1]) callouts.push(text);
      }
    }
    await frame();
    const text = callout();
    if (text && text !== callouts[callouts.length - 1]) callouts.push(text);
    return { steps, callouts, startElapsed, startScore, scoreEnd: score(), end: state };
  }, { segments, stopAt, cap, every: FRAME_EVERY });
}

// The clear callout carries its points, e.g. "TRAIN JUMPED! +671", so match the start of the text.
const jumped = (route: Route) => route.callouts.some(text => text.startsWith('TRAIN JUMPED'));

// Steer onto the ramp and keep that line through the flight, then run past the landing.
const rampRoute = (page: Page) => drive(page, [{ before: Infinity, target: train.ramp.offset }], TRAIN_LANDING + 20, 1500);

test.describe('runaway train', () => {
  test('the seed draws the train at delivery one', () => {
    expect(course.event).toBe('train');
    expect(course.train?.start).toBe(0);
  });

  test('steering to the ramp clears the train with no wipeout and +300', async ({ page }) => {
    await startDelivery(page);
    const route = await rampRoute(page);
    expect(jumped(route)).toBe(true);
    expect(route.callouts.some(text => text.startsWith('TRAIN HIT'))).toBe(false);
    expect(route.callouts.some(text => text.includes('SEC'))).toBe(false);
    // Only a wipeout costs time, so the clock advances exactly one step per step taken.
    expect(route.end.elapsed - route.startElapsed).toBeCloseTo(route.steps.length * STEP, 6);
    expect(route.end.phase).toBe('run');
    expect(route.end.distance).toBeGreaterThan(TRAIN_LANDING);
    expect(route.scoreEnd - route.startScore).toBeGreaterThanOrEqual(300);
  });

  test('a missed ramp hits the gate once, the rider recovers past the rails and the delivery continues', async ({ page }) => {
    // The whole road to the bay runs here; Firefox's software WebGL takes up to about 20 s for it.
    test.setTimeout(90_000);
    await startDelivery(page);
    // Keep to the road centre until just past the rails, then steer for the bay as the normal route does.
    const route = await drive(page, [
      { before: 900, target: 0 },
      { before: Infinity, target: course.deliveryOffset },
    ], Infinity, 4000);
    expect(route.callouts.filter(text => text.startsWith('TRAIN HIT'))).toHaveLength(1);
    expect(route.callouts.filter(text => text.includes('SEC'))).toHaveLength(1);
    expect(jumped(route)).toBe(false);
    // The rider waits short of the rails for the beat: the distance stays put while the clock runs.
    let hold = { length: 0, distance: 0 };
    for (let index = 1, run = 1; index < route.steps.length; index++) {
      run = route.steps[index].distance === route.steps[index - 1].distance ? run + 1 : 1;
      if (run > hold.length) hold = { length: run, distance: route.steps[index].distance };
    }
    expect(hold.distance).toBeLessThanOrEqual(TRAIN_GATE + 1e-6);
    expect(Math.abs(hold.length * STEP - TRAIN_BEAT)).toBeLessThanOrEqual(2 * STEP);
    // After the beat the rider is put back on the road past the rails and keeps driving.
    const recovered = route.steps.find(step => step.phase === 'run' && step.distance >= TRAIN_RECOVER);
    expect(recovered).toBeDefined();
    expect(route.end.phase).toBe('delivery');
  });
});

test.describe('runaway train on a phone in portrait', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the score and the train route stay in view', async ({ page, browserName }) => {
    // Firefox reports the 390x844 viewport but lays the page out at 1366x768 here, so the layout check runs in Chromium.
    test.skip(browserName !== 'chromium', 'Firefox keeps its desktop layout width for this viewport.');
    expect(page.viewportSize()).toEqual({ width: 390, height: 844 });
    await startDelivery(page);
    const route = await rampRoute(page);
    expect(jumped(route)).toBe(true);
    const box = await page.locator('#score').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    await expect(page.locator('#road')).toBeVisible();
  });
});
