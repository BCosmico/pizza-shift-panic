import { test, expect } from '@playwright/test';
import { createRun, step } from '../src/game.ts';
import { profileKey } from '../src/progression.ts';
import { drive } from './order-driver.ts';
import { findSeed } from './support/find-seed.ts';

// The shift through delivery 2 by steering alone: the inputs before, during and after the first delivery beat.
function playTwo(seed: number) {
  const run = createRun('run', seed);
  const approach: number[] = [];
  drive(run, true, approach);
  while (run.phase === 'delivery') {
    step(run, { steer: 0 }, () => {});
    approach.push(0);
  }
  const delivery: number[] = [];
  while (run.section === 0 && delivery.length < 300) {
    step(run, { steer: 0 }, () => {});
    delivery.push(0);
  }
  const smash = run.order === 'smash';
  const order = run.order;
  drive(run, !smash, delivery, smash);
  return { run, approach, delivery, order };
}

// Seeds known to win each order on delivery 2. Another is searched for if a layout change breaks one.
const seedFor = (wanted: 'alley' | 'smash', preferred: number) => findSeed(seed => {
  const { run, order } = playTwo(seed);
  return order === wanted && run.orderWon && run.phase === 'delivery';
}, { preferred, tries: 2000 })!;
const alley = seedFor('alley', 25);
const smash = seedFor('smash', 37);

for (const [seed, equipped] of [[alley, false], [alley, true], [smash, true]] as const)
test(`order and award survive rotation, seed ${seed}, gear ${equipped}`, async ({ page }) => {
  const { run, approach, delivery } = playTwo(seed);
  if (equipped) await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ gear: {
      helmet: { owned: ['checker'], equipped: 'checker' },
      box: { owned: ['midnight'], equipped: 'midnight' },
    } }));
  }, profileKey);
  expect(run.orderWon).toBe(true);
  await page.addInitScript(seed => { Math.random = () => seed / 2 ** 32; }, seed);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/?manualClock');
  await page.locator('#play').click();
  const play = (inputs: number[]) => page.evaluate(inputs => {
    const { stepSimulation } = window as unknown as {
      stepSimulation(n: number, steer: number): { phase: string };
    };
    for (let i = 0; i < 180 && stepSimulation(0, 0).phase === 'countdown'; i++) stepSimulation(1, 0);
    for (const input of inputs) stepSimulation(1, input);
  }, inputs);
  await play(approach);
  await expect(page.locator('#coach')).toContainText('Optional');
  await play(delivery);
  await expect(page.locator('#coach')).toContainText('Order complete');
  for (let i = 0; i < 2400; i++) step(run, { steer: -1 }, () => {});
  await play(Array(2400).fill(-1));
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#shift-stats div').nth(1).locator('dd').first()).toHaveText(String(run.score));
  await page.evaluate(async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
  });
  for (const [width, height] of [[360, 640], [640, 320]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('#headline')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#play')).toBeInViewport({ ratio: 1 });
  }
  await page.locator('#tip-breakdown summary').click();
  await expect(page.locator('#tip-breakdown')).toContainText(seed === smash ? 'Special orders25' : 'Special orders10');
});
