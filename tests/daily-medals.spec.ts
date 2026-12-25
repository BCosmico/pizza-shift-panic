import { readFile } from 'node:fs/promises';
import { expect as strict, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { profileKey } from '../src/progression.ts';
import { challenge } from '../src/unlocks.ts';
import { LEGACY_EVENT_QUERY } from './seeds.ts';
import { readRecording, RECORDINGS } from './support/courses.ts';

// One frame can take over 5 s while four cold browsers compile shaders, and the menu and HUD only change on a frame.
const expect = strict.configure({ timeout: 20_000 });

test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

const sizes = [{ width: 360, height: 640 }, { width: 640, height: 320 }, { width: 1280, height: 720 }];
const today = new Date('2026-07-14T12:00:00Z');
// Days that are not consecutive.
const oldDays = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) =>
  [`v1-2026-06-${String(1 + i * 3).padStart(2, '0')}`, { score: 100, pizzas: 1, won: false }]));

// Recorded courses keep the profile in session storage. Seeded once, so a reload keeps what the page saved.
async function seed(page: Page, profile: object) {
  await page.addInitScript(({ key, value }) => {
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, value);
  }, { key: profileKey, value: JSON.stringify(profile) });
}

/**
 * Opens the menu on a fixed day. The truck and flood recording is filed under that day's seed, so the Daily button
 * rides the proven delivery route.
 */
async function open(page: Page) {
  const { seed: recorded } = RECORDINGS['truck-flood-placed'];
  const courses = JSON.parse(JSON.stringify(readRecording('truck-flood-placed'))
    .replaceAll(`"seed":${recorded}`, `"seed":${challenge(today).seed}`));
  await page.clock.setFixedTime(today);
  await page.addInitScript(courses => {
    Object.assign(window, { courseRecordings: courses });
    // Start asks for fullscreen, which arrives late and blocks viewport resizing.
    Object.defineProperty(document, 'fullscreenEnabled', { get: () => false });
  }, courses);
  await page.goto(`/?manualClock&${LEGACY_EVENT_QUERY}`);
  await expect(page.locator('#daily')).toBeEnabled();
}

type SimState = { phase: string; distance: number; offset: number; bayOffset: number };
type SimWindow = Window & { stepSimulation(steps: number, steer: number): SimState };

// The route to the bay on the recorded truck course (tickets.spec.ts). Stops on the step the delivery starts.
function deliver(page: Page) {
  return page.evaluate(() => {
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
const saved = (page: Page) => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!), profileKey);
const fits = (page: Page) => page.evaluate(() => {
  const overlay = document.getElementById('overlay')!;
  return overlay.scrollWidth <= overlay.clientWidth && document.documentElement.scrollWidth <= innerWidth;
});
const stampAnimations = (page: Page) => page.locator('#stamp-card .stamp').evaluateAll(
  stamps => stamps.flatMap(stamp => stamp.getAnimations().map(a => (a as CSSAnimation).animationName)));

test('the menu shows the medals and stamps at every size and rolls over at UTC midnight', async ({ page }) => {
  test.setTimeout(80_000);
  await seed(page, { daily: { ...oldDays(2), 'v1-2026-07-14': { score: 900, pizzas: 3, won: false } } });
  await open(page);
  await expect(page.locator('#daily')).toHaveAttribute('data-day', '2026-07-14');
  await expect(page.locator('#daily-info')).toHaveText('Deliver 5 pizzas, no crash');
  await expect(page.locator('#daily-pay')).toHaveText('Gold · +500 tips');
  await expect(page.locator('#daily-score')).toHaveText('Best 900');
  await expect(page.locator('#daily-stamps .sr-only')).toHaveText('3 of 7 stamps. A full card gives the Extra Cheese helmet.');
  await expect(page.locator('#daily-medals .sr-only')).toHaveText('Medals earned: Bronze, Silver.');
  await expect(page.locator('#daily-medals .medal')).toHaveCount(3);
  // Earned medals carry a check mark, so they never differ by color alone.
  await expect(page.locator('#daily-medals .check')).toHaveCount(2);
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect(page.locator('#play')).toBeInViewport({ ratio: 1 });
    expect(await fits(page)).toBe(true);
    expect((await page.locator('#daily').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await page.clock.setFixedTime(new Date('2026-07-15T00:00:01Z'));
  await expect(page.locator('#daily')).toHaveAttribute('data-day', '2026-07-15');
  await expect(page.locator('#daily-info')).toHaveText('Deliver 1 pizza');
  await expect(page.locator('#daily-pay')).toHaveText('Bronze · +50 tips');
  await expect(page.locator('#daily-score')).toHaveText('');
  await expect(page.locator('#daily-medals .sr-only')).toHaveText('Medals earned: none.');
  await expect(page.locator('#daily-stamps .sr-only')).toHaveText('3 of 7 stamps. A full card gives the Extra Cheese helmet.');
});

test('a first Daily delivery earns bronze and a stamp beside a ticket', async ({ page }) => {
  test.setTimeout(90_000);
  await seed(page, { tickets: { rank: 2, progress: { 'deliver-3-total': 2 }, done: [] } });
  await open(page);
  await page.click('#daily');
  expect(await deliver(page)).toBe('delivery');
  await expect(page.locator('#milestone')).toHaveText('Bronze medal · +50 Ticket done · +30');
  await toTimeout(page);
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#daily-best')).toContainText('2026-07-14 · Daily best');
  await expect(page.locator('#daily-medal-list li')).toHaveText(['BronzeEarned', 'SilverNot yet', 'GoldNot yet']);
  await expect(page.locator('#daily-gap')).toHaveText('Silver: 2 more pizzas');
  await expect(page.locator('#stamp-count')).toHaveText('Stamps 1/7 · Exclusive helmet');
  await expect(page.locator('.stamp-slot')).toHaveCount(7);
  await expect(page.locator('.stamp-slot.stamping')).toHaveCount(1);
  await expect(page.locator('#bonus-tips')).toContainText('50 from medals');
  await expect(page.locator('#play')).toBeFocused();
  for (const size of sizes) {
    await page.setViewportSize(size);
    expect(await fits(page)).toBe(true);
  }
  await page.locator('#home-button').click();
  await expect(page.locator('#daily-info')).toHaveText('Deliver 3 pizzas');
  await expect(page.locator('#daily-pay')).toHaveText('Silver · +150 tips');

  await page.click('#bests');
  const download = page.waitForEvent('download');
  await page.click('#report');
  const report = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect((report.events as { name: string; detail?: string }[])
    .filter(event => event.name === 'medal' || event.name === 'stamp').map(event => `${event.name} ${event.detail}`))
    .toEqual(['medal bronze', 'stamp 1']);
});

test('the HUD names the next open medal, and an ordinary shift shows no daily results', async ({ page }) => {
  test.setTimeout(90_000);
  await seed(page, { records: { pizzas: 4 }, daily: { 'v1-2026-07-14': { score: 1, pizzas: 1, won: false } } });
  await open(page);
  await page.click('#daily');
  await page.evaluate(() => {
    const { stepSimulation } = window as unknown as SimWindow;
    for (let n = 0; n < 900 && !document.getElementById('coach')!.textContent!.startsWith('Daily'); n++) {
      stepSimulation(1, 0);
    }
  });
  await expect(page.locator('#coach')).toHaveText('Daily · Silver · 0/3 pizzas');
  await toTimeout(page);
  await page.locator('#home-button').click();
  await page.locator('#play').click();
  await toTimeout(page);
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#daily-result')).toBeHidden();
});

test('the seventh stamp unlocks Extra Cheese beside a rank, and it can be worn after a reload', async ({ page }) => {
  test.setTimeout(90_000);
  await seed(page, { daily: oldDays(6), tickets: { rank: 0, progress: {}, done: ['near-3', 'jumps-3'] } });
  await open(page);
  await page.click('#daily');
  expect(await deliver(page)).toBe('delivery');
  // The rank and the helmet are both named while riding, and an older ticket line makes room.
  await expect(page.locator('#milestone')).toHaveText('Rank 1 · Flame print unlocked Bronze +50 · Extra Cheese unlocked');
  await toTimeout(page);
  await expect(page.locator('#stamp-count')).toHaveText('Card complete · Extra Cheese unlocked');
  await expect.poll(() => stampAnimations(page)).toEqual(['stamp-in']);
  await expect(page.locator('#unlock-name')).toHaveText('Extra Cheese · Flame print unlocked');
  await page.locator('#open-garage').tap();
  await expect(page.locator('#slot-helmet')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#paint-name')).toHaveText('Extra Cheese');
  // The garage opens straight on the helmet, so the camera must already know where it is (about 1.94 m up).
  await expect.poll(() => page.evaluate(() => (window as unknown as
    { riderRig?: { garageCamera?: { focus: { y: number } } } }).riderRig?.garageCamera?.focus.y ?? 0)).toBeGreaterThan(1.8);
  await page.locator('#purchase').tap();
  await expect(page.locator('#purchase')).toHaveText('Equipped');
  await page.locator('#exit-shop').tap();
  await expect(page.locator('#results')).toBeVisible();
  // Coming back from the garage does not stamp again.
  expect(await stampAnimations(page)).toEqual([]);
  await page.reload();
  await expect(page.locator('#daily-stamps .sr-only')).toHaveText('Stamp card complete. Extra Cheese helmet unlocked.');
  await page.click('#garage');
  await page.click('#group-rider');
  await page.click('#slot-helmet');
  await expect(page.locator('#paint-name')).toHaveText('Extra Cheese');
  await expect(page.locator('#purchase')).toHaveText('Equipped');
  expect((await saved(page)).gear.helmet).toEqual({ owned: ['plain', 'none', 'bolt'], equipped: 'stamps7' });
});

test('the locked helmet previews with the stamp count and cannot be bought', async ({ page }) => {
  await seed(page, { balance: 50000, daily: oldDays(3) });
  await open(page);
  await page.click('#garage');
  await page.click('#group-rider');
  await page.click('#slot-helmet');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('#paint-name')).toHaveText('Extra Cheese');
  const buy = page.locator('#purchase');
  await expect(buy).toHaveText('Collect 7 daily stamps · 3/7');
  await expect(buy).toBeDisabled();
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect(page.locator('#exit-shop')).toBeInViewport({ ratio: 1 });
    await expect(buy).toBeInViewport({ ratio: 1 });
    expect(await buy.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect((await buy.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await fits(page)).toBe(true);
  }
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the new stamp is already in place', async ({ page }) => {
    test.setTimeout(90_000);
    await open(page);
    await page.click('#daily');
    expect(await deliver(page)).toBe('delivery');
    await toTimeout(page);
    await expect(page.locator('#stamp-count')).toHaveText('Stamps 1/7 · Exclusive helmet');
    expect(await stampAnimations(page)).toEqual([]);
    await expect(page.locator('.stamp-slot.stamping .stamp')).toHaveCSS('opacity', '1');
  });
});

test('storage that throws keeps medals and stamps working in memory', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, { get() { throw new Error('blocked'); } });
    }
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page);
  await page.click('#daily');
  expect(await deliver(page)).toBe('delivery');
  await toTimeout(page);
  await expect(page.locator('#stamp-count')).toHaveText('Stamps 1/7 · Exclusive helmet');
  await page.locator('#home-button').click();
  await expect(page.locator('#daily-stamps .sr-only')).toHaveText('1 of 7 stamps. A full card gives the Extra Cheese helmet.');
  expect(errors).toEqual([]);
});
