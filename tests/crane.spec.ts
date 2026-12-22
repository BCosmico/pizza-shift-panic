import { expect, test, type Page } from '@playwright/test';
import { makeCourse, setEventPool, setEventStart } from '../src/stage.ts';
import { seedForPlan } from './seeds.ts';

// Wrecking Ball is a prototype event, outside the shipped pool. Build the seed and course with its two-event pool,
// then restore the shipped pool so other Node tests in this process are unaffected. The crane is pinned to the
// opening (the page gets ?eventAt=0), and the start is restored the same way.
setEventPool(['wreckingBall', 'truck']);
setEventStart(0);
const seed = seedForPlan(['wreckingBall']);
const crane = makeCourse(0, seed, undefined, 'wreckingBall').crane!;
setEventStart();
setEventPool();

type TestWindow = Window & {
  stepSimulation(steps: number, steer: number): { distance: number; offset: number; phase: string };
};

const END = crane.passes[1].distance + 20;
const LANE = 3.6;
const MARKED = 3.4;

test.use({ hasTouch: true });

// Success score, kept for the failure test's comparison. Tests run in file order with one worker.
let successScore: number | undefined;

async function startDelivery(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(value => { Math.random = () => value / 2 ** 32; }, seed);
  await page.goto('/?manualClock&events=wreckingBall,truck&eventAt=0');
  await page.getByRole('radio', { name: 'Retro' }).check();
  await page.getByRole('button', { name: 'Start delivery' }).click();
}

test('dodging the wrecking ball through both passes', async ({ page }) => {
  await startDelivery(page);
  const outcome = await page.evaluate(async ({ passes, end, lane }) => {
    const { stepSimulation } = window as TestWindow;
    let state = stepSimulation(0, 0);
    let warning = false;
    let dodged = false;
    let callout = '';
    for (let frame = 0; frame < 3000 && state.distance < end; frame++) {
      // Aim at the safe lane for the first pass the rider has not yet cleared, or the centre once both are behind.
      const next = passes.find(pass => state.distance < pass.distance + 2);
      const target = next ? -next.side * lane : 0;
      state = stepSimulation(1, Math.max(-1, Math.min(1, (target - state.offset) * 1.4)));
      if (frame % 12 === 0) await new Promise(resolve => requestAnimationFrame(resolve));
      callout = document.querySelector('#callout')?.textContent ?? '';
      if (callout.includes('WRECKING BALL')) warning = true;
      if (callout.includes('BALL DODGED')) {
        dodged = true;
        break;
      }
    }
    return {
      warning, dodged, callout, phase: state.phase, distance: state.distance,
      score: Number(document.querySelector('#score')?.textContent),
    };
  }, { passes: crane.passes, end: END, lane: LANE });
  expect(outcome.warning).toBe(true);
  expect(outcome.dodged).toBe(true);
  expect(outcome.callout).toContain('BALL DODGED');
  expect(outcome.phase).toBe('run');
  expect(outcome.score).toBeGreaterThan(0);
  successScore = outcome.score;
});

test('steering into the marked half of the first pass is a ball hit', async ({ page }) => {
  await startDelivery(page);
  const outcome = await page.evaluate(async ({ passes, end, lane, marked }) => {
    const { stepSimulation } = window as TestWindow;
    let state = stepSimulation(0, 0);
    let hit = false;
    let dodged = false;
    let callout = '';
    for (let frame = 0; frame < 3000 && state.distance < end; frame++) {
      // Steer into the marked half while still before 100 m, then drive the same safe-lane guidance as the success run.
      const next = passes.find(pass => state.distance < pass.distance + 2);
      const target = state.distance < 100 ? passes[0].side * marked : next ? -next.side * lane : 0;
      state = stepSimulation(1, Math.max(-1, Math.min(1, (target - state.offset) * 1.4)));
      if (frame % 12 === 0) await new Promise(resolve => requestAnimationFrame(resolve));
      callout = document.querySelector('#callout')?.textContent ?? '';
      if (callout.includes('BALL HIT')) hit = true;
      if (callout.includes('BALL DODGED')) dodged = true;
    }
    return {
      hit, dodged, callout, phase: state.phase, distance: state.distance,
      score: Number(document.querySelector('#score')?.textContent),
    };
  }, { passes: crane.passes, end: END, lane: LANE, marked: MARKED });
  expect(outcome.hit).toBe(true);
  expect(outcome.dodged).toBe(false);
  expect(outcome.score === 0 || outcome.score < (successScore ?? Infinity)).toBe(true);
});
