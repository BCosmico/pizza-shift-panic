import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Graphics live in the Settings panel, which opens from the gear icon on the main menu. */
export async function chooseGraphics(page: Page, mode: 'Retro' | 'Sharp') {
  await page.locator('#open-settings').click();
  await page.getByRole('radio', { name: mode, exact: true }).check();
  await page.locator('#exit-settings').click();
  await expect(page.locator('#home')).toBeVisible();
}
