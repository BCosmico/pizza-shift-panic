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
