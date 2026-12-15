import { expect, test } from '@playwright/test';
import type { FrameLocator, Page } from '@playwright/test';

// A portal-like host: the game runs in a cross-origin iframe at a non-standard size, and localStorage access
// throws in every frame, as it does when a browser blocks third-party storage.
const sizes = [
  { name: 'landscape', width: 800, height: 450 },
  { name: 'portrait', width: 360, height: 640 },
];

async function embed(page: Page, baseURL: string, size: { width: number; height: number }) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Storage is blocked in this embed.', 'SecurityError'); },
    });
  });
  await page.setViewportSize({ width: size.width + 40, height: size.height + 80 });
  await page.setContent(`<!doctype html><body style="margin:0;background:#222">
    <button id="host" style="margin:8px">Host page control</button>
    <iframe id="game" src="${baseURL}" width="${size.width}" height="${size.height}" allow="autoplay; fullscreen" style="border:0;display:block"></iframe>
  </body>`);
  const frame = page.frameLocator('#game');
  await expect(frame.locator('#play')).toBeEnabled({ timeout: 30_000 });
  return frame;
}

async function progress(frame: FrameLocator) {
  return frame.locator('#progress').evaluate((el: HTMLProgressElement) => el.value);
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

for (const size of sizes) {
  test.describe(`embedded at ${size.width}x${size.height} (${size.name})`, () => {
    test('renders inside the iframe without overflow or storage errors', async ({ page, baseURL }) => {
      const errors = collectErrors(page);
      const frame = await embed(page, baseURL!, size);
      const canvas = frame.locator('#road');
      await expect(canvas).toBeVisible();
      const box = await page.locator('#game').boundingBox();
      const cabinet = await frame.locator('#cabinet').boundingBox();
      expect(box).not.toBeNull();
      expect(cabinet!.width).toBeLessThanOrEqual(size.width + 1);
      expect(cabinet!.height).toBeLessThanOrEqual(size.height + 1);
      expect(await frame.locator('#road').evaluate((el: HTMLCanvasElement) => el.clientWidth)).toBeGreaterThan(0);
      expect(errors.filter(text => !/favicon/i.test(text))).toEqual([]);
    });

    test('takes focus on click, starts, pauses on blur and hide, and restarts', async ({ page, baseURL }) => {
      const frame = await embed(page, baseURL!, size);
      const cabinet = frame.locator('#cabinet');

      // Clicking the game gives its frame focus, so keyboard input reaches the window handlers.
      await frame.locator('#play').click();
      await expect(cabinet).toHaveAttribute('data-phase', 'run', { timeout: 20_000 });
      // Pause only after real movement, so the restart check below compares against a clearly advanced run.
      await expect.poll(() => progress(frame), { timeout: 20_000 }).toBeGreaterThan(10);
      expect(await frame.locator('body').evaluate(() => document.hasFocus())).toBe(true);

      // Focus moving to the host page blurs the iframe window and pauses the run. Headless focus emulation does
      // not always move focus out of the frame, so fall back to a synthetic blur in that case and say so in the log.
      await page.locator('#host').focus();
      const synthetic = await frame.locator('body').evaluate(() => document.hasFocus());
      if (synthetic) {
        console.log('Headless focus did not leave the iframe; dispatching a synthetic window blur.');
        await frame.locator('body').evaluate(() => window.dispatchEvent(new Event('blur')));
      }
      await expect(frame.locator('#callout')).toHaveText('PAUSED', { timeout: 5_000 });
      const frozen = await progress(frame);
      await page.waitForTimeout(1_000);
      expect(await progress(frame)).toBe(frozen);

      // Clicking back into the game resumes it.
      await frame.locator('#road').click();
      if (synthetic) await frame.locator('body').evaluate(() => window.dispatchEvent(new Event('focus')));
      await expect(frame.locator('#callout')).not.toHaveText('PAUSED', { timeout: 5_000 });
      await expect.poll(() => progress(frame), { timeout: 10_000 }).toBeGreaterThan(frozen);

      // Hiding the document (tab switch or portal navigation) pauses, and showing it again resumes.
      // Simulated by overriding document.hidden, since headless browsers cannot switch tabs on demand.
      await frame.locator('body').evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await expect(frame.locator('#callout')).toHaveText('PAUSED');
      const hiddenAt = await progress(frame);
      await page.waitForTimeout(1_000);
      expect(await progress(frame)).toBe(hiddenAt);
      await frame.locator('body').evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await expect(frame.locator('#callout')).not.toHaveText('PAUSED');

      // Restart from the HUD button returns to a fresh countdown with the clock reset.
      await frame.locator('#restart').click();
      // The 2.5 second countdown can finish before a slow runner checks it, so accept either phase.
      await expect(cabinet).toHaveAttribute('data-phase', /^(countdown|run)$/, { timeout: 5_000 });
      await expect(cabinet).toHaveAttribute('data-phase', 'run', { timeout: 20_000 });
      expect(await progress(frame)).toBeLessThan(frozen);
    });
  });
}
