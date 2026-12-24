import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { LEGACY_EVENT_QUERY } from './seeds.ts';
import { openRecorded } from './support/courses.ts';
import { chooseGraphics } from './support/menu.ts';

// Delivery 1 of the truck-flood recording is a truck ramp with a pizza fork, as in tests/browser.spec.ts. Delivering the
// pizza is the cheapest reliable tip source, so the shift runs the same scripted approach until the bay pays out.

// Follows the on-screen guide the way a player does: hold the arrow it shows, release on the up arrow.
function steerByHint(page: Page) {
  return page.evaluate(() => {
    let held = '';
    const press = (code: string) => {
      if (held === code) return;
      if (held) window.dispatchEvent(new KeyboardEvent('keyup', { code: held }));
      held = code;
      if (held) window.dispatchEvent(new KeyboardEvent('keydown', { code: held }));
    };
    let stopped = false;
    Object.assign(window, { stopHint: () => { stopped = true; press(''); } });
    const tick = () => {
      if (stopped) return;
      const text = document.querySelector('#route')?.textContent ?? '';
      if (/→/.test(text) && !/↑/.test(text)) press('ArrowRight');
      else if (/←/.test(text) && !/↑/.test(text)) press('ArrowLeft');
      else press('');
      requestAnimationFrame(tick);
    };
    tick();
  });
}

// Holding left wipes the rider out until the clock runs down, which ends the shift on the results screen.
async function driveIntoResults(page: Page) {
  await page.keyboard.down('ArrowLeft');
  await expect(page.locator('#results')).toBeVisible({ timeout: 120_000 });
  await page.keyboard.up('ArrowLeft');
}

function tipTotal(page: Page) {
  return page.locator('#tip-total').textContent().then(text => Number(text!.replace(/\D/g, '')));
}

test('a zero-tip shift hides the tip boost, and Play Again starts with no ad panel', async ({ page }) => {
  test.setTimeout(150_000);
  // A recorded course keeps the wipeout route deterministic. Random shifts can pay close-call tips.
  await openRecorded(page, 'no-tips');
  await page.goto(`/?ads=sim&${LEGACY_EVENT_QUERY}`);
  await expect(page.locator('#play')).toBeEnabled();
  await page.locator('#play').click();
  // The first frame of a ride can take over 5 s in a cold browser while three others start.
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'run', { timeout: 20_000 });
  await driveIntoResults(page);

  // Nothing to double, so the rewarded button stays hidden and no ad can start.
  await expect(page.locator('#tip-total')).toHaveText('+0');
  await expect(page.locator('#tip-boost')).toBeHidden();
  await expect(page.locator('#ad-break')).toBeHidden();

  await page.getByRole('button', { name: 'Play Again' }).click();
  // The 2.5 second countdown can finish before a slow runner checks it, so accept either phase.
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', /^(countdown|run)$/);
  await expect(page.locator('#ad-break')).toBeHidden();
});

test('a shift with tips offers one boost: Close keeps it, Finish doubles it once, Play Again ignores ads', async ({ page }) => {
  test.setTimeout(260_000);
  await openRecorded(page, 'truck-flood');
  await page.goto(`/?ads=sim&${LEGACY_EVENT_QUERY}&eventAt=0`);
  // Retro draws fewer pixels, so software WebGL keeps the scripted approach near real time.
  await chooseGraphics(page, 'Retro');
  await expect(page.locator('#play')).toBeEnabled();
  await page.locator('#play').click();
  // The first frame of a ride can take over 5 s in a cold browser while three others start.
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'run', { timeout: 20_000 });
  // The same keyboard approach as browser.spec's complete delivery, up to the bay.
  const reach = (distance: number) => page.waitForFunction((meters) =>
    Number(document.querySelector<HTMLProgressElement>('#progress')?.value) >= meters, distance, { timeout: 120_000 });
  await expect(page.locator('#route')).toHaveText('← PIZZA RAMP · JUMP RAMP →', { timeout: 60_000 });
  await reach(478);
  await page.keyboard.down('ArrowLeft');
  await reach(490);
  await page.keyboard.up('ArrowLeft');
  await expect(page.locator('#route')).toHaveText('CATCH PIZZA →');
  await page.keyboard.down('ArrowRight');
  await reach(530);
  await page.keyboard.up('ArrowRight');
  await expect(page.locator('#route')).toHaveText('VAN RAMP · LONG LEFT · SHORT RIGHT', { timeout: 60_000 });
  await reach(905);
  await expect(page.locator('#route')).toHaveText('DELIVERY BAY →');
  await steerByHint(page);
  // The scoring range starts at BAY_SCORE_START (928), so lining up inside it delivers on the same step and the
  // LINED UP hint can be skipped. Accept either.
  await page.waitForFunction(() => document.querySelector('#route')?.textContent === 'LINED UP · STAY STRAIGHT'
    || document.querySelector('#cabinet')?.getAttribute('data-phase') === 'delivery', null, { timeout: 10_000 });
  await page.evaluate(() => (window as Window & { stopHint(): void }).stopHint());
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'delivery', { timeout: 30_000 });
  await driveIntoResults(page);

  const boost = page.getByRole('button', { name: 'Watch ad: double tips' });
  const adBreak = page.locator('#ad-break');
  const balance = () => page.locator('#tip-balance').textContent().then(text => Number(text));
  await expect(boost).toBeVisible();
  await expect(adBreak).toBeHidden();
  const tips = await tipTotal(page);
  expect(tips).toBeGreaterThan(0);
  const balanceBefore = await balance();

  // Close: nothing is granted, the total and the offer stay, and the overlay closes.
  await boost.click();
  await expect(adBreak).toBeVisible();
  await page.getByRole('button', { name: 'Close ad' }).click();
  await expect(adBreak).toBeHidden();
  await expect(boost).toBeVisible();
  await expect(page.locator('#tip-total')).toHaveText(`+${tips}`);
  expect(await balance()).toBe(balanceBefore);

  // Finish: the grant is applied once, the total doubles, and the offer goes away for this shift.
  await boost.click();
  await expect(adBreak).toBeVisible();
  await page.getByRole('button', { name: 'Finish ad' }).click();
  await expect(adBreak).toBeHidden();
  await expect(boost).toBeHidden();
  await expect(page.locator('#tip-total')).toHaveText(`+${tips * 2}`);
  await expect.poll(balance).toBe(balanceBefore + tips);

  // Play Again starts a fresh run with no ad on screen.
  await page.getByRole('button', { name: 'Play Again' }).click();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown');
  await expect(adBreak).toBeHidden();
});
