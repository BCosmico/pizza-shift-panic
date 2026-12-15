import { expect, test } from '@playwright/test';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('rapid garage taps change paint without zooming the menu', async ({ page }) => {
  await page.goto('/');
  const overlay = page.locator('#overlay');
  await expect(overlay).toHaveCSS('touch-action', 'manipulation');
  const scale = () => page.evaluate(() => window.visualViewport!.scale);
  const initialScale = await scale();
  await page.locator('#garage').tap();
  await expect(overlay).toHaveCSS('touch-action', 'manipulation');
  const next = page.locator('#next');
  await next.tap();
  await next.tap();
  await expect(page.locator('#inventory')).toContainText('3/');
  await page.locator('#exit-shop').tap();
  await expect(page.locator('#garage')).toBeVisible();
  expect(await scale()).toBe(initialScale);
});
