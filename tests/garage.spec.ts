import { expect, test } from '@playwright/test';
import { profileKey } from '../src/progression.ts';
import { createRun, step, type Run } from '../src/game.ts';
import { findSeed } from './support/find-seed.ts';

test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

test('helmet and box tabs preview without saving and restore purchases after reload', async ({ page }) => {
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ balance: 850 }));
  }, profileKey);
  await page.goto('/');
  await page.locator('#garage').tap();
  await page.locator('#slot-helmet').tap();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#paint-name')).toHaveText('Checker Stripe');
  await page.keyboard.press('Escape');
  await expect(page.locator('#wallet')).toHaveText('850 tips');
  await page.click('#garage');
  await page.click('#slot-helmet');
  await expect(page.locator('#paint-name')).toHaveText('Original helmet');
  await page.click('#next');
  await page.click('#purchase');
  await page.setViewportSize({ width: 640, height: 320 });
  await page.click('#slot-box');
  await page.click('#next');
  await expect(page.locator('#purchase')).toContainText('Buy & Equip');
  await expect(page.locator('#exit-shop')).toBeInViewport({ ratio: 1 });
  await page.click('#purchase');
  await page.reload();
  await expect(page.locator('#wallet')).toHaveText('0 tips');
  await page.click('#garage');
  await page.click('#slot-box');
  await expect(page.locator('#paint-name')).toHaveText('Pizzeria Special');
  await page.click('#slot-helmet');
  await expect(page.locator('#paint-name')).toHaveText('Checker Stripe');
});

type Rig = { garageCamera?: { slot: string; yaw: number; pitch: number; distance: number; eye: number[]; target: number[] } };
const camera = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { riderRig?: Rig }).riderRig?.garageCamera);

for (const view of [{ name: 'portrait', width: 360, height: 640, x: 140, y: 220 }, { name: 'landscape', width: 640, height: 320, x: 440, y: 180 }]) {
  test(`garage drag orbits the camera and taps do not (${view.name})`, async ({ page }, info) => {
    await page.setViewportSize({ width: view.width, height: view.height });
    await page.goto('/?debug');
    await page.click('#garage');
    await expect.poll(() => camera(page)).toMatchObject({ slot: 'paint' });
    const start = (await camera(page))!;
    const name = await page.locator('#paint-name').textContent();
    const wallet = await page.locator('#inventory').textContent();
    // A tap on the empty area and on a drawer button must not orbit.
    await page.mouse.click(view.x, view.y);
    await page.click('#slot-paint');
    expect((await camera(page))!.yaw).toBeCloseTo(start.yaw, 3);
    // A mouse drag over the transparent overlay turns the view.
    await page.mouse.move(view.x, view.y);
    await page.mouse.down();
    await page.mouse.move(view.x + 120, view.y + 20, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => Math.abs((await camera(page))!.yaw - start.yaw)).toBeGreaterThan(0.3);
    await expect(page.locator('#paint-name')).toHaveText(name!);
    await expect(page.locator('#inventory')).toHaveText(wallet!);
    await expect(page.locator('#orbit-hint')).toBeHidden();
    await page.screenshot({ path: info.outputPath(`paint-${view.name}.png`) });
    // Helmet and box move the focus close to the item.
    await page.click('#slot-helmet');
    await expect.poll(async () => (await camera(page))!.distance).toBeLessThan(1.5);
    const helmet = (await camera(page))!;
    expect(helmet.slot).toBe('helmet');
    await page.screenshot({ path: info.outputPath(`helmet-${view.name}.png`) });
    await page.click('#slot-box');
    await expect.poll(async () => (await camera(page))?.slot).toBe('box');
    await page.waitForTimeout(600);
    await page.screenshot({ path: info.outputPath(`box-${view.name}.png`) });
    // Leaving the garage clears the garage camera; re-entering starts on Paint.
    await page.click('#exit-shop');
    await expect.poll(() => camera(page)).toBeUndefined();
    await page.click('#garage');
    await expect.poll(async () => (await camera(page))?.slot).toBe('paint');
  });
}

test('garage touch slide orbits and keyboard still changes items', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Touch input is injected through the Chromium DevTools protocol');
  await page.goto('/?debug');
  await page.click('#garage');
  await expect.poll(() => camera(page)).toMatchObject({ slot: 'paint' });
  const start = (await camera(page))!;
  const client = await page.context().newCDPSession(page);
  const touch = (type: string, x: number, y: number) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
  });
  await touch('touchStart', 80, 60);
  for (let i = 1; i <= 8; i++) await touch('touchMove', 80 + i * 15, 60 + i * 3);
  await touch('touchEnd', 0, 0);
  await expect.poll(async () => Math.abs((await camera(page))!.yaw - start.yaw)).toBeGreaterThan(0.3);
  const before = await page.locator('#paint-name').textContent();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#paint-name')).not.toHaveText(before!);
});

/** A shift with the steering untouched, up to the timeout. */
function untouched(seed: number) {
  const run = createRun('countdown', seed);
  let steps = 0;
  while (run.phase !== 'timeout' && steps < 6000) {
    step(run, { steer: 0 }, () => {});
    steps++;
  }
  return { run, steps };
}

const endings = {
  'falling into a gap': { preferred: 379, ended: (run: Run) => (run.falling ?? 0) > 0.25 },
  'high in the air': { preferred: 179, ended: (run: Run) => run.airHeight > 5 && !run.cloudFlight },
  'on a cloud hop': { preferred: 374, ended: (run: Run) => !!run.cloudFlight && run.airHeight > 1 },
};
for (const [name, { preferred, ended }] of Object.entries(endings)) {
  test(`the garage parks the scooter at the start after a shift ends ${name}`, async ({ page }, info) => {
    const seed = findSeed(seed => ended(untouched(seed).run), { preferred, tries: 2000 })!;
    expect(seed).toBeDefined();
    const nextSeed = 1234;
    await page.setViewportSize({ width: 960, height: 540 });
    await page.addInitScript(({ key, seed }) => {
      localStorage.setItem(key, JSON.stringify({ balance: 5000 }));
      Math.random = () => seed / 2 ** 32;
      Object.defineProperty(document, 'fullscreenEnabled', { get: () => false });
    }, { key: profileKey, seed });
    await page.goto('/?manualClock');
    await page.click('#play');
    await expect(page.locator('#cabinet')).toHaveAttribute('data-seed', String(seed));
    await page.evaluate(({ steps, next }) => {
      (window as unknown as { stepSimulation(steps: number, steer: number): void }).stepSimulation(steps, 0);
      Math.random = () => next / 2 ** 32;
    }, { steps: untouched(seed).steps, next: nextSeed });
    await expect(page.locator('#results')).toBeVisible();
    const results = await page.locator('#results').innerText();
    await page.click('#open-garage');
    await page.click('#slot-paint');
    const drawn = () => page.evaluate(() => (window as unknown as { riderRig: Rig & { phase: string; riderX: number; riderZ: number } }).riderRig);
    await expect.poll(async () => (await drawn()).phase).toBe('menu');
    // Upright at the start of the road, with the camera above it and beside the scooter as in the menu's garage.
    await expect.poll(async () => Math.abs((await drawn()).riderX)).toBeLessThan(0.1);
    await expect.poll(async () => (await camera(page))!.distance).toBeCloseTo(3.84, 1);
    expect((await drawn()).riderZ).toBeCloseTo(0, 2);
    const { eye, target } = (await camera(page))!;
    expect(Math.abs(target[2])).toBeLessThan(2);
    expect(target[1]).toBeGreaterThan(0.8);
    expect(eye[1] - target[1]).toBeGreaterThan(0.2);
    expect(eye[1] - target[1]).toBeLessThan(1);
    await page.screenshot({ path: info.outputPath('parked.png') });
    // The results still describe the finished shift, and the next one rides the course shown in the garage.
    await page.click('#exit-shop');
    expect(await page.locator('#results').innerText()).toBe(results);
    expect((await drawn()).phase).toBe('menu');
    await page.screenshot({ path: info.outputPath('results.png') });
    await page.evaluate(() => { Math.random = () => 0.5; });
    await page.click('#play');
    await expect(page.locator('#cabinet')).toHaveAttribute('data-seed', String(nextSeed));
    await expect.poll(async () => (await drawn()).phase).toBe('countdown');
  });
}

test('the garage after a daily run keeps the daily course for the retry', async ({ page }) => {
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ balance: 5000 }));
    Object.defineProperty(document, 'fullscreenEnabled', { get: () => false });
  }, profileKey);
  await page.goto('/?manualClock');
  await page.click('#daily');
  const seed = await page.locator('#cabinet').getAttribute('data-seed');
  await page.evaluate(() => {
    const { stepSimulation } = window as unknown as { stepSimulation(steps: number, steer: number): { phase: string } };
    for (let i = 0; i < 1000 && stepSimulation(60, 0).phase !== 'timeout'; i++);
  });
  await page.click('#open-garage');
  await expect.poll(() => page.evaluate(() => (window as unknown as { riderRig: { phase: string } }).riderRig.phase)).toBe('menu');
  await page.click('#exit-shop');
  await page.click('#play');
  await expect(page.locator('#cabinet')).toHaveAttribute('data-seed', seed!);
  await expect(page.locator('#cabinet')).toHaveAttribute('data-mode', 'daily');
});
