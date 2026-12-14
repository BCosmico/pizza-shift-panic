import { expect, test } from '@playwright/test';
import { profileKey } from '../src/progression.ts';
import { challenge } from '../src/unlocks.ts';

test('garage preview, purchase, controller return and records survive rotation and reload', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ balance: 250, records: { score: 321 } }));
  }, profileKey);
  await page.goto('/');
  await page.click('#garage');
  await expect(page.locator('#next')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#paint-name')).toHaveText('Fresh Mint');
  await page.click('#purchase');
  await expect(page.locator('#purchase')).toHaveText('Equipped');
  await page.setViewportSize({ width: 640, height: 320 });
  await page.click('#next');
  await expect(page.locator('#purchase')).toBeDisabled();
  await expect(page.locator('#exit-shop')).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => {
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 1 }));
    Object.defineProperty(navigator, 'getGamepads', { value: () => [{ mapping: 'standard', axes: [0], buttons }] });
  });
  await expect(page.locator('#garage')).toBeFocused();
  await expect(page.locator('#wallet')).toHaveText('0 tips');
  await page.reload();
  await page.click('#bests');
  await expect(page.locator('#history')).toContainText('321');
  await page.keyboard.press('Escape');
  await page.click('#garage');
  await expect(page.locator('#paint-name')).toHaveText('Fresh Mint');
  await expect(page.locator('#purchase')).toHaveText('Equipped');
});

test.use({ hasTouch: true });

test('daily retries keep the UTC seed with keyboard, restart button and gamepad', async ({ page }) => {
  test.setTimeout(80_000);
  await page.clock.setFixedTime(new Date('2026-07-14T23:59:59Z'));
  await page.goto('/');
  await page.click('#daily');
  const cabinet = page.locator('#cabinet');
  const seed = String(challenge(new Date('2026-07-14')).seed);
  await expect(cabinet).toHaveAttribute('data-seed', seed);
  await expect(page.locator('#coach')).toContainText('Auto gas');
  await page.clock.setFixedTime(new Date('2026-07-15T00:00:01Z'));
  for (const device of ['keyboard', 'restart', 'pad']) {
    await expect(cabinet).toHaveAttribute('data-phase', 'run', { timeout: 10000 });
    if (device === 'keyboard') await page.keyboard.press('r');
    if (device === 'restart') await page.tap('#restart');
    if (device === 'pad') await page.evaluate(() => {
      const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 9 }));
      Object.defineProperty(navigator, 'getGamepads', { value: () => [{ mapping: 'standard', axes: [0], buttons }] });
    });
    await expect(cabinet).toHaveAttribute('data-phase', 'countdown');
    await expect(cabinet).toHaveAttribute('data-seed', seed);
  }
  await page.keyboard.down('ArrowLeft');
  await expect(page.locator('#daily-result')).toContainText('2026-07-14', { timeout: 45000 });
  await page.keyboard.up('ArrowLeft');
  await page.click('#home-button');
  await expect(page.locator('#daily-info')).toContainText('2026-07-15');
});
