import { readFile } from 'node:fs/promises';
import { expect as strict, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { profileKey } from '../src/progression.ts';
import { LEGACY_EVENT_QUERY } from './seeds.ts';
import { openRecorded } from './support/courses.ts';

// One frame can take over 5 s while four cold browsers compile shaders, and the menu and HUD only change on a frame.
const expect = strict.configure({ timeout: 20_000 });

test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

const sizes = [{ width: 360, height: 640 }, { width: 640, height: 320 }, { width: 1280, height: 720 }];

// Seeds the profile once, so a reload keeps what the page saved.
async function seed(page: Page, profile: object) {
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, { key: profileKey, value: JSON.stringify(profile) });
}
const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), profileKey);
// The rank strip is a closed details until a player opens it, and its rows stay hidden until then.
async function openStrip(page: Page) {
  if (!(await page.locator('#tickets').evaluate((node: HTMLDetailsElement) => node.open))) {
    await page.locator('#tickets > summary').click();
  }
}
async function values(page: Page) {
  // The menu draws after the world has loaded.
  await openStrip(page);
  await page.locator('#ticket-list .ticket-value').first().waitFor();
  return page.locator('#ticket-list .ticket-value').allTextContents();
}
const fits = (page: Page) => page.evaluate(() => {
  const overlay = document.getElementById('overlay')!;
  return overlay.scrollWidth <= overlay.clientWidth && document.documentElement.scrollWidth <= innerWidth;
});

async function report(page: Page) {
  await page.click('#bests');
  const download = page.waitForEvent('download');
  await page.click('#report');
  const data = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  await page.click('#exit-history');
  return (data.events as { name: string; detail?: string }[])
    .filter(event => event.name === 'ticket' || event.name === 'rank').map(event => `${event.name} ${event.detail}`);
}

// One gamepad press, seen by the frame loop and then released.
async function pad(page: Page, index: number) {
  await page.evaluate(async index => {
    const set = (pressed: number) => Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () =>
      [{ mapping: 'standard', axes: [0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === pressed })) }] });
    const frames = async () => {
      for (let i = 0; i < 3; i++) await new Promise(resolve => requestAnimationFrame(resolve));
    };
    set(index);
    await frames();
    set(-1);
    await frames();
  }, index);
}

test('a new player sees three goals on the rank strip at every size', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#ticket-rank')).toHaveText('Rank 0');
  await expect(page.locator('#ticket-next')).toHaveText('Next: Flame print');
  await expect(page.locator('#ticket-list li > span:first-child'))
    .toHaveText(['Deliver 1 pizza', '3 close calls in a shift', '3 jumps in a shift']);
  expect(await values(page)).toEqual(['0/1', '0/3', '0/3']);
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect(page.locator('#play')).toBeInViewport({ ratio: 1 });
    expect(await fits(page)).toBe(true);
  }
  // On the short window the strip scrolls each row into view before it is checked.
  await page.setViewportSize(sizes[1]);
  for (const row of await page.locator('#ticket-list li').all()) {
    await row.scrollIntoViewIfNeeded();
    await expect(row).toBeInViewport({ ratio: 1 });
  }
  await page.setViewportSize(sizes[0]);
  for (const row of await page.locator('#ticket-list li').all()) {
    await expect(row).toBeInViewport({ ratio: 1 });
  }
});

test('skip asks first, can be cancelled, is used once and survives a reload', async ({ page }) => {
  await seed(page, { balance: 40, tickets: { rank: 2, progress: { 'jumps-15': 9 }, done: [] } });
  await page.goto('/');
  expect(await values(page)).toEqual(['0/3', '9/15', '0/5']);
  const skip = page.getByRole('button', { name: 'Skip ticket: 15 jumps in total' });
  await skip.tap();
  await expect(page.getByRole('button', { name: 'Keep' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Keep' }).tap();
  await expect(skip).toBeFocused();
  expect((await saved(page)).tickets.done).toEqual([]);

  // Gamepad: select opens the question on Keep, back cancels, and Yes is one step before Keep.
  await pad(page, 0);
  await expect(page.getByRole('button', { name: 'Keep' })).toBeFocused();
  await pad(page, 1);
  await expect(skip).toBeFocused();
  await pad(page, 0);
  await pad(page, 14);
  await expect(page.getByRole('button', { name: 'Yes, skip' })).toBeFocused();
  await pad(page, 0);
  await expect(page.locator('#play')).toBeFocused();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'menu');
  await expect(page.locator('#ticket-note')).toHaveText('Ticket skipped');
  expect(await values(page)).toEqual(['0/3', 'Skipped', '0/5']);
  await expect(page.locator('#ticket-list .skip')).toHaveCount(0);
  await expect(page.locator('#wallet')).toHaveText('40 tips');
  expect(await report(page)).toEqual(['ticket jumps-15']);
  await page.reload();
  await expect(page.locator('#play')).toBeEnabled();
  expect(await values(page)).toEqual(['0/3', 'Skipped', '0/5']);
  await expect(page.locator('#ticket-list .skip')).toHaveCount(0);
});

test('a skip that finishes the rank pays, unlocks and deals the next three', async ({ page }) => {
  await seed(page, { balance: 40, tickets: { rank: 0, progress: {}, done: ['deliver-1', 'near-3'] } });
  await page.goto('/');
  await openStrip(page);
  await page.getByRole('button', { name: 'Skip ticket: 3 jumps in a shift' }).click();
  await page.getByRole('button', { name: 'Yes, skip' }).click();
  await expect(page.locator('#ticket-note')).toHaveText('Rank 1 · Flame print unlocked · +100 tips');
  await expect(page.locator('#ticket-rank')).toHaveText('Rank 1');
  await expect(page.locator('#ticket-next')).toHaveText('Next: Bolt print');
  await expect(page.locator('#wallet')).toHaveText('140 tips');
  await expect(page.locator('#ticket-list .skip')).toHaveCount(3);
  await expect(page.locator('#play')).toBeFocused();
  expect(await report(page)).toEqual(['ticket jumps-3', 'rank 1']);
});

test('after the last rank the panel says so', async ({ page }) => {
  await seed(page, { tickets: { rank: 5, progress: {}, done: [] } });
  await page.goto('/');
  await expect(page.locator('#ticket-rank')).toHaveText('All ranks earned');
  await expect(page.locator('#ticket-next')).toHaveText('');
  await expect(page.locator('#ticket-list li')).toHaveCount(0);
});

test('the jacket tab previews locked prints and equips earned ones', async ({ page }) => {
  await seed(page, { tickets: { rank: 1, progress: {}, done: [] } });
  await page.goto('/?debug');
  await page.click('#garage');
  await page.click('#group-rider');
  await page.click('#slot-jacket');
  const name = page.locator('#paint-name');
  const buy = page.locator('#purchase');
  await expect(name).toHaveText('Pizza Slice');
  await expect(buy).toHaveText('Equipped');
  await page.click('#next');
  await expect(name).toHaveText('Flame');
  await expect(buy).toHaveText('Equip');
  await buy.click();
  await page.click('#next');
  await expect(name).toHaveText('Lightning Bolt');
  await expect(buy).toHaveText('Reach rank 2');
  await expect(buy).toBeDisabled();
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const tab of ['rider', 'outfit', 'helmet', 'jacket']) {
      const button = page.locator('#slot-' + tab);
      await expect(button).toBeInViewport({ ratio: 1 });
      expect(await button.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.locator('#exit-shop')).toBeInViewport({ ratio: 1 });
  }
  await page.reload();
  await page.click('#garage');
  await page.click('#group-rider');
  await page.click('#slot-jacket');
  await expect(name).toHaveText('Flame');
  await expect(buy).toHaveText('Equipped');
});

test('storage that throws keeps the tickets working in memory', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await openStrip(page);
  await page.getByRole('button', { name: 'Skip ticket: Deliver 1 pizza' }).click();
  await page.getByRole('button', { name: 'Yes, skip' }).click();
  expect(await values(page)).toEqual(['Skipped', '0/3', '0/3']);
  await page.click('#play');
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown');
  expect(errors).toEqual([]);
});

type SimState = { phase: string; distance: number; offset: number; bayOffset: number; section: number };
type SimWindow = Window & { stepSimulation(steps: number, steer: number): SimState };

// The proven route to the bay on the recorded truck and flood courses (delivery-overhaul.spec.ts). Stops on the
// step the delivery starts.
function deliver(page: Page) {
  return page.evaluate(async () => {
    const { stepSimulation } = window as unknown as SimWindow;
    let state = stepSimulation(152, 0);
    const to = (distance: number, steer: number) => {
      while (state.distance < distance && state.phase === 'run') state = stepSimulation(1, steer);
    };
    to(478, 0);
    to(490, -1);
    to(510, 0);
    to(530, 1);
    to(905, 0);
    for (let n = 0; state.phase === 'run' && n < 2000; n++) {
      const gap = state.bayOffset - state.offset;
      state = stepSimulation(1, Math.abs(gap) > 0.6 ? Math.sign(gap) : 0);
    }
    return state.phase;
  });
}
const toTimeout = (page: Page) => page.evaluate(() => {
  const { stepSimulation } = window as unknown as SimWindow;
  for (let n = 0; n < 8000 && stepSimulation(1, 0).phase !== 'timeout'; n++) { /* ride out the clock */ }
});

async function startRoute(page: Page, query = '') {
  await openRecorded(page, 'truck-flood-placed');
  // Start asks for fullscreen, which arrives late and blocks viewport resizing.
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', { get: () => false }));
  // Recorded courses keep the profile in session storage, so seed that one.
  await page.goto(`/?manualClock&${LEGACY_EVENT_QUERY}${query}`);
  await page.locator('#play').click();
}
async function seedRoute(page: Page, profile: object) {
  // Santa's Courier is already owned, so a run of these in December unlocks nothing extra.
  await page.addInitScript(({ key, value }) => {
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, value);
  }, { key: profileKey, value: JSON.stringify({ found: ['outfit:santa'], ...profile }) });
}

test.describe('on a delivery', () => {
  test.use({ reducedMotion: 'reduce' });

  test('a finished ticket shows on the milestone line and in the results', async ({ page }) => {
    test.setTimeout(90_000);
    await seedRoute(page, { balance: 0, tickets: { rank: 2, progress: { 'deliver-3-total': 2 }, done: [] } });
    await startRoute(page);
    expect(await deliver(page)).toBe('delivery');
    await expect(page.locator('#milestone')).toHaveText('Ticket done · +30');
    await expect(page.locator('#milestone')).toHaveText('');
    await toTimeout(page);
    await expect(page.locator('#results')).toBeVisible();
    await expect(page.locator('#result-rank')).toHaveText('Courier rank 2');
    const first = page.locator('#result-ticket-list li').first();
    await expect(first.locator('.ticket-reward')).toHaveText('+30');
    await expect(first.locator('.ticket-value')).toHaveCount(0);
    await expect(page.locator('#rank-reward')).toBeHidden();
    await expect(page.getByRole('progressbar', { name: 'Deliver 3 pizzas in total' })).toHaveAttribute('value', '3');
    await expect(page.locator('#unlock-name')).toBeHidden();
    await expect(page.locator('#open-garage')).toBeHidden();
    await expect(page.locator('#tickets')).toBeHidden();
    await expect(page.locator('#play')).toBeFocused();
  });

  test('a rank-up names the unlock and opens the garage on it and back', async ({ page }) => {
    test.setTimeout(90_000);
    await seedRoute(page, { balance: 0, tickets: { rank: 0, progress: {}, done: ['near-3', 'jumps-3'] } });
    await startRoute(page);
    expect(await deliver(page)).toBe('delivery');
    await expect(page.locator('#milestone')).toHaveText('Rank 1 · Flame print unlocked');
    await toTimeout(page);
    await expect(page.locator('#result-rank')).toHaveText('Courier rank 1 reached');
    await expect(page.locator('#rank-reward')).toHaveText('+100');
    // Two tickets were finished in earlier shifts, so only the first paid now.
    await expect(page.locator('#result-ticket-list .ticket-reward')).toHaveText(['+30']);
    await expect(page.locator('#result-ticket-list .ticket-value')).toHaveText(['3/3', '3/3']);
    await expect(page.locator('#unlock-name')).toHaveText('Flame print unlocked');
    for (const size of sizes) {
      await page.setViewportSize(size);
      expect(await fits(page)).toBe(true);
    }
    await page.setViewportSize(sizes[0]);
    await page.locator('#open-garage').tap();
    await expect(page.locator('#slot-jacket')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#paint-name')).toHaveText('Flame');
    await expect(page.locator('#exit-shop')).toHaveText('Back to results');
    // Restart must not start a shift behind the garage.
    await page.keyboard.press('r');
    await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'timeout');
    await page.locator('#purchase').tap();
    await page.keyboard.press('Escape');
    await expect(page.locator('#results')).toBeVisible();
    await expect(page.locator('#open-garage')).toBeFocused();
    await expect(page.locator('#tickets')).toBeHidden();
    await page.locator('#home-button').click();
    await expect(page.locator('#ticket-rank')).toHaveText('Rank 1');
    expect((await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!), profileKey)).gear.jacket.equipped).toBe('flame');
  });

  test('an affordable item gets the garage button, and buying it moves focus off the button', async ({ page }) => {
    test.setTimeout(90_000);
    await seedRoute(page, { balance: 250, tickets: { rank: 0, progress: {}, done: [] } });
    await startRoute(page);
    await toTimeout(page);
    await expect(page.locator('#unlock-name')).toBeHidden();
    await page.locator('#open-garage').click();
    await expect(page.locator('#slot-paint')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#paint-name')).toHaveText('Fresh Mint');
    await page.locator('#purchase').click();
    const balance = (await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!), profileKey)).balance;
    await page.locator('#exit-shop').click();
    await expect(page.locator('#open-garage')).toBeHidden();
    await expect(page.locator('#play')).toBeFocused();
    await expect(page.locator('#tip-balance')).toHaveText(String(balance));
  });

  test('a skip question left open does not follow the rider into the shift', async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await seedRoute(page, { balance: 0, tickets: { rank: 0, progress: {}, done: ['near-3', 'jumps-3'] } });
    await openRecorded(page, 'truck-flood-placed');
    await page.goto(`/?manualClock&${LEGACY_EVENT_QUERY}`);
    await openStrip(page);
    await page.getByRole('button', { name: 'Skip ticket: Deliver 1 pizza' }).tap();
    await expect(page.getByRole('group', { name: 'Skip “Deliver 1 pizza”?' })).toBeVisible();
    await page.locator('#play').click();
    await page.keyboard.press('Escape');
    expect(await deliver(page)).toBe('delivery');
    await page.keyboard.press('Escape');
    await toTimeout(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#result-rank')).toHaveText('Courier rank 1 reached');
    expect(errors).toEqual([]);
  });

  test('doubled tips that cover the next item bring up the garage button', async ({ page }) => {
    test.setTimeout(90_000);
    await seedRoute(page, { balance: 1, tickets: { rank: 1, progress: {}, done: [] } });
    await startRoute(page, '&ads=sim');
    expect(await deliver(page)).toBe('delivery');
    await toTimeout(page);
    // The results draw on a later frame than the last step.
    await expect(page.locator('#results')).toBeVisible();
    const balance = Number(await page.locator('#tip-balance').textContent());
    expect(balance).toBeLessThan(250);
    await expect(page.locator('#open-garage')).toBeHidden();
    await page.locator('#tip-boost').click();
    await page.locator('#ad-complete').click();
    await expect(page.locator('#tip-balance')).toHaveText(String(2 * balance - 1));
    expect(2 * balance - 1).toBeGreaterThanOrEqual(250);
    await expect(page.locator('#open-garage')).toBeVisible();
    await expect(page.locator('#next-paint')).toHaveText('Garage · Fresh Mint · Ready to buy');
  });
});
