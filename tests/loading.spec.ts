import { expect, test } from '@playwright/test';

// The title screen while the game loads, and when a file does not arrive. Each test waits on its own page, so they run
// side by side.
test.describe.configure({ mode: 'parallel' });
const desktop = { width: 1280, height: 720 };
const phone = { width: 390, height: 680 };
type Hooks = Window & { sceneStats(): { title?: unknown; missing: string[] } };

test('the menu opens with nothing missing when files arrive late or shader files fail', async ({ page }) => {
  await page.route(/\.(vertex|fragment)-[^/]*\.js$/, route => route.abort());
  await page.route(/\.png$/, async route => {
    await new Promise(resolve => setTimeout(resolve, 1000));
    await route.continue();
  });
  // Looks on the very frame that enables DELIVER.
  await page.addInitScript(() => {
    const look = () => {
      const play = document.querySelector<HTMLButtonElement>('#play');
      const cabinet = document.querySelector<HTMLElement>('#cabinet');
      const stats = (window as unknown as Partial<Hooks>).sceneStats?.();
      if (play && !play.disabled && cabinet?.dataset.phase === 'menu' && stats?.title) {
        (window as unknown as { firstMissing: string[] }).firstMissing = stats.missing;
      } else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto('/?debug');
  const missing = await page.waitForFunction(() => (window as unknown as { firstMissing?: string[] }).firstMissing);
  expect(await missing.jsonValue()).toEqual([]);
  // Leaving at once must not outrun the street either.
  await page.locator('#play').click();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown');
  await page.waitForFunction(() => !(window as unknown as Hooks).sceneStats().title);
  expect(await page.evaluate(() => (window as unknown as Hooks).sceneStats().missing)).toEqual([]);
});

for (const [name, viewport] of [['portrait', phone], ['landscape', desktop], ['short landscape', { width: 740, height: 360 }]] as const) {
  test(`loading fills the button, explains a long wait and becomes DELIVER in place (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    let release = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(/courier.*\.glb$/, async route => { await held; await route.continue(); });
    await page.goto('/');
    const play = page.locator('#play');
    await expect(play).toBeDisabled();
    await expect(play).toHaveAccessibleName('Loading');
    await expect(page.locator('#menu-actions')).toBeHidden();
    // Everything but the courier arrives.
    await expect.poll(() => play.evaluate(node => Number(node.style.getPropertyValue('--loaded')))).toBeGreaterThan(0.6);
    await expect(page.locator('#load-slow')).toBeHidden();
    await expect(page.locator('#load-slow')).toBeVisible({ timeout: 12_000 });
    const before = (await play.boundingBox())!;
    release();
    await expect(play).toBeEnabled();
    await expect(play).toHaveAccessibleName('Deliver');
    await expect(page.locator('#load-slow')).toBeHidden();
    await expect(page.locator('#road')).toHaveCSS('opacity', '1');
    const after = (await play.boundingBox())!;
    for (const side of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(after[side] - before[side]), side).toBeLessThan(2);
  });
}

for (const [name, file] of [['the game code', /index-.*\.js$/], ['a model', /courier.*\.glb$/]] as const) {
  test(`when ${name} does not arrive the menu says so and Try again loads the game`, async ({ page }) => {
    await page.route(file, route => route.abort());
    await page.goto('/');
    await expect(page.locator('#load-error')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#load-error')).toContainText('Check your connection');
    await expect(page.locator('#play')).toBeHidden();
    await page.unroute(file);
    await page.locator('#retry').click();
    await expect(page.locator('#play')).toBeEnabled({ timeout: 15_000 });
    await expect(page.locator('#retry')).toBeHidden();
  });
}
