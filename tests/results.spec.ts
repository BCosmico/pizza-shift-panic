import { expect, test } from '@playwright/test';
import { achievements } from '../src/achievements.ts';
import { profileKey } from '../src/progression.ts';

test('timeout, records, tip details and Play Again work on small screens', async ({ page, browserName }) => {
  test.setTimeout(90_000);
  const completed = browserName === 'firefox';
  await page.setViewportSize({ width: 360, height: 640 });
  await page.addInitScript(({ key, earned }) => {
    Math.random = () => 0.5;
    if (earned.length && !localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({ earned, balance: 375 }));
    }
  }, { key: profileKey, earned: completed ? achievements.map(a => a.id) : [] });
  await page.goto('/');
  const feedback = page.getByRole('link', { name: /Feedback.*Public.*GitHub sign-in required/i });
  const draft = async () => {
    await expect(feedback).toHaveAttribute('target', '_blank');
    const url = new URL((await feedback.getAttribute('href'))!);
    expect(url.origin + url.pathname).toBe('https://github.com/BCosmico/pizza-shift-panic/issues/new');
    const body = url.searchParams.get('body')!;
    expect(body).toContain('Game version: ' + await page.locator('#version').textContent());
    return body;
  };
  // The menu's feedback link lives in Settings.
  await page.locator('#open-settings').click();
  await expect(feedback).toBeVisible({ timeout: 10_000 });
  expect(await draft()).not.toContain('Shift seed');
  await page.locator('#exit-settings').click();
  await page.locator('#play').click();
  await expect(feedback).toBeHidden();
  await page.keyboard.down('ArrowLeft');
  await expect(page.locator('#results')).toBeVisible({ timeout: 65_000 });
  await page.keyboard.up('ArrowLeft');
  const play = page.getByRole('button', { name: 'Play Again' });
  await expect(play).toBeFocused();
  expect(await draft()).toContain('Shift seed: 2147483648\nDelivery at timeout: 1');
  await expect(play).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#shift-stats dd').first()).toHaveText('0');
  await expect(page.locator('#result-ticket-list progress')).toHaveCount(3);
  const saved = () => page.evaluate(key => localStorage.getItem(key), profileKey);
  const initial = await saved();
  const profile = JSON.parse(initial!);
  await expect(page.locator('#tip-balance')).toHaveText(String(profile.balance));
  await expect(page.locator('#tip-total')).toHaveText('+' + (profile.balance - (completed ? 375 : 0)));
  await page.evaluate(async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
  });
  await page.setViewportSize({ width: 640, height: 320 });
  await expect(play).toBeInViewport({ ratio: 1 });
  for (const id of ['records', 'tip-breakdown', 'achievements']) {
    await page.locator('#' + id + ' summary').click();
  }
  await expect(page.locator('[data-record="longestShift"].new-best')).toBeVisible();
  await expect(page.locator('#achievements li')).toHaveCount(achievements.length);
  expect(await saved()).toBe(initial);
  await expect(page.locator('#next-paint')).toContainText('Fresh Mint');
  await play.click();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'run');
  await page.reload();
  await expect(page.locator('#play')).toBeEnabled();
  expect(await saved()).toBe(initial);
});
