import { expect, test } from '@playwright/test';
import { profileKey } from '../src/progression.ts';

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
