import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { COUNTDOWN } from '../src/game.ts';
import { profileKey } from '../src/progression.ts';
import { LEGACY_EVENT_QUERY } from './seeds.ts';
import { openRecorded } from './support/courses.ts';

// The pizzeria title screen: the menu's layout, focus, Settings, the leave into the countdown and the daily clock.
const desktop = { width: 1280, height: 720 };
const phone = { width: 390, height: 680 };
const small = { width: 360, height: 640 };
const TOUCH = 44;

type Hooks = Window & {
  stepSimulation(steps: number, steer: number): { countdown: number; phase: string };
  riderRig?: { phase: string };
  sceneStats(): { title?: { fov: number; yaw: number; pitch: number } };
};
const frames = (page: Page, count = 3) => page.evaluate(async count => {
  for (let i = 0; i < count; i++) await new Promise(resolve => requestAnimationFrame(resolve));
}, count);
// Whether the street has been drawn, which writes riderRig. A test clears it first.
const rigPhase = (page: Page) => page.evaluate(() => (window as unknown as Hooks).riderRig?.phase);

// One gamepad press, seen by the frame loop and then released.
async function pad(page: Page, index: number) {
  await page.evaluate(async index => {
    const set = (pressed: number) => Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () =>
      [{ mapping: 'standard', axes: [0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === pressed })) }] });
    const frameWait = async () => {
      for (let i = 0; i < 3; i++) await new Promise(resolve => requestAnimationFrame(resolve));
    };
    set(index);
    await frameWait();
    set(-1);
    await frameWait();
  }, index);
}

// Every visible button, strip summary and radio label, with its smaller side in CSS pixels.
const touchTargets = (page: Page) => page.evaluate(() =>
  Array.from(document.querySelectorAll<HTMLElement>('#overlay button, #overlay summary, #settings label, #settings a'))
    .filter(el => el.getClientRects().length > 0)
    .map(el => {
      const box = el.getBoundingClientRect();
      return { label: el.id || el.textContent!.trim(), side: Math.min(box.width, box.height) };
    }));

async function expectTargetsTouchable(page: Page, state: string) {
  const short = (await touchTargets(page)).filter(target => target.side < TOUCH);
  expect(short, `${state}: targets under ${TOUCH} px`).toEqual([]);
}

async function toggleStrip(page: Page) {
  await page.locator('#tickets > summary').click();
}

async function seed(page: Page, profile: object) {
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, { key: profileKey, value: JSON.stringify(profile) });
}

// Starts the recorded truck and flood shift on the manual clock, as tests/tickets.spec.ts does.
async function openRun(page: Page) {
  await openRecorded(page, 'truck-flood-placed');
  // Start asks for fullscreen, which arrives late and blocks viewport resizing.
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', { get: () => false }));
  await page.goto(`/?manualClock&${LEGACY_EVENT_QUERY}`);
}

test('DELIVER is the one named, focused button and the phone menu fits without scrolling', async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto('/');
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'menu');
  await expect(page.locator('#play')).toHaveAccessibleName('Deliver');
  await expect(page.locator('#play')).toBeFocused();
  const overflow = await page.evaluate(() => {
    const overlay = document.getElementById('overlay')!;
    return { menu: overlay.scrollHeight <= overlay.clientHeight, page: document.documentElement.scrollHeight <= innerHeight };
  });
  expect(overflow).toEqual({ menu: true, page: true });
  for (const control of await page.locator('#overlay button:visible, #overlay summary:visible').all()) {
    await expect(control).toBeInViewport({ ratio: 1 });
  }
  await expect(page.locator('#play')).toBeInViewport({ ratio: 1 });
  await page.setViewportSize(small);
  await expect(page.locator('#play')).toBeInViewport({ ratio: 1 });
});

// The countdown to the next daily run is at its widest in the last hour, when it counts minutes.
for (const [when, time] of [['at noon', '12:00:00'], ['just before a new daily run', '23:00:30']]) {
  test(`a short landscape window shows every control without scrolling, ${when}`, async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 320 });
    await page.clock.setFixedTime(new Date(`2026-12-24T${time}Z`));
    await page.goto('/');
    await expect(page.locator('#daily')).toBeEnabled();
    for (const control of await page.locator('#overlay button:visible, #overlay summary:visible').all()) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
    expect(await page.locator('#ticket-next').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expectTargetsTouchable(page, '640x320');
  });
}

test('the picture stays put behind Settings, the rank strip and the first step of DELIVER', async ({ page }) => {
  const framing = () => page.evaluate(() => (window as unknown as Hooks).sceneStats().title);
  // Start asks for fullscreen, which would change the window under the picture.
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', { get: () => false }));
  await page.goto('/?manualClock');
  for (const size of [{ width: 640, height: 320 }, { width: 1024, height: 768 }, phone]) {
    await page.setViewportSize(size);
    await expect(page.locator('#daily')).toBeEnabled();
    await frames(page, 5);
    const start = await framing();
    expect(start).toBeDefined();
    await page.locator('#open-settings').click();
    await frames(page, 5);
    expect(await framing(), `${size.width} settings`).toEqual(start);
    await page.locator('#exit-settings').click();
    await toggleStrip(page);
    await frames(page, 5);
    expect(await framing(), `${size.width} strip`).toEqual(start);
    await toggleStrip(page);
    await frames(page, 5);
    expect(await framing(), `${size.width} menu`).toEqual(start);
  }
  const start = await framing();
  await page.locator('#play').click();
  await frames(page, 5);
  expect(await framing(), 'DELIVER, before the first step').toEqual(start);
});

test('the phone and desktop menus keep every target at least 44 px', async ({ page }) => {
  await page.goto('/');
  for (const size of [phone, desktop]) {
    await page.setViewportSize(size);
    await expect(page.locator('#daily')).toBeEnabled();
    await expectTargetsTouchable(page, `${size.width}x${size.height} strip closed`);
    await toggleStrip(page);
    await expect(page.locator('#ticket-list')).toBeVisible();
    await expectTargetsTouchable(page, `${size.width}x${size.height} strip open`);
    await toggleStrip(page);
    await page.locator('#open-settings').click();
    await expect(page.locator('#settings')).toBeVisible();
    await expectTargetsTouchable(page, `${size.width}x${size.height} settings`);
    await page.locator('#exit-settings').click();
  }
});

test('Tab follows the visual order, with DELIVER last on the phone and before the strip on desktop', async ({ page }) => {
  const order = async (size: typeof phone) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(page.locator('#daily')).toBeEnabled();
    await page.locator('#title-sound').focus();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      seen.push(await page.evaluate(() => document.activeElement!.id || document.activeElement!.tagName));
    }
    return seen;
  };
  expect(await order(phone)).toEqual(['open-settings', 'SUMMARY', 'daily', 'garage', 'bests', 'play']);
  expect(await order(desktop)).toEqual(['open-settings', 'play', 'SUMMARY', 'daily', 'garage', 'bests']);
});

test('the scene is marked on the menu, Records and Settings, and not in the garage', async ({ page }) => {
  await page.goto('/');
  const cabinet = page.locator('#cabinet');
  await expect(cabinet).toHaveAttribute('data-title', '');
  await page.locator('#bests').click();
  await expect(cabinet).toHaveAttribute('data-title', '');
  await page.locator('#exit-history').click();
  await page.locator('#open-settings').click();
  await expect(cabinet).toHaveAttribute('data-title', '');
  await page.locator('#exit-settings').click();
  await page.locator('#garage').click();
  await expect(cabinet).not.toHaveAttribute('data-title');
  await page.locator('#exit-shop').click();
  await expect(cabinet).toHaveAttribute('data-title', '');
});

test('the scene is off during a run and on the results, and returns from the Main menu', async ({ page }) => {
  test.setTimeout(90_000);
  await openRun(page);
  const cabinet = page.locator('#cabinet');
  await expect(cabinet).toHaveAttribute('data-title', '');
  await page.locator('#play').click();
  await expect(cabinet).toHaveAttribute('data-phase', 'countdown');
  await expect(cabinet).not.toHaveAttribute('data-title');
  await page.evaluate(() => {
    const { stepSimulation } = window as unknown as Hooks;
    for (let n = 0; n < 8000 && stepSimulation(1, 0).phase !== 'timeout'; n++) { /* ride out the clock */ }
  });
  await expect(cabinet).toHaveAttribute('data-phase', 'timeout', { timeout: 30_000 });
  await expect(page.locator('#results')).toBeVisible();
  await expect(cabinet).not.toHaveAttribute('data-title');
  await page.locator('#home-button').click();
  await expect(cabinet).toHaveAttribute('data-title', '');
});

test('Settings opens, Escape returns focus to its icon, and a gamepad switches Graphics', async ({ page }) => {
  await page.goto('/');
  await page.locator('#open-settings').click();
  await expect(page.locator('#settings')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#settings')).toBeHidden();
  await expect(page.locator('#open-settings')).toBeFocused();

  // A gamepad opens Settings from the icon, moves to Retro with the left stick, selects it and goes back.
  await page.evaluate(() => Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [] }));
  await page.locator('#open-settings').focus();
  await pad(page, 0);
  await expect(page.locator('#settings')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Sharp', exact: true })).toBeFocused();
  await pad(page, 14);
  await expect(page.getByRole('radio', { name: 'Retro' })).toBeFocused();
  await pad(page, 0);
  await expect(page.getByRole('radio', { name: 'Retro' })).toBeChecked();
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('cabinet')!, '::after').backgroundImage))
    .toContain('repeating-linear-gradient');
  await pad(page, 1);
  await expect(page.locator('#settings')).toBeHidden();
  await expect(page.locator('#play')).toBeVisible();
  await page.evaluate(() => Reflect.deleteProperty(navigator, 'getGamepads'));
});

test('DELIVER leaves the pizzeria for the countdown shot after 0.35 s, and steering cuts at once', async ({ page }) => {
  await page.goto('/?manualClock');
  await expect(page.locator('#cabinet')).toHaveAttribute('data-title', '');
  await page.evaluate(() => { delete (window as unknown as Hooks).riderRig; });
  await page.locator('#play').click();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown');
  // Ten steps is 1/6 s: the pizzeria is still on screen, so the street has not been drawn.
  const counted = await page.evaluate(() => (window as unknown as Hooks).stepSimulation(10, 0).countdown);
  expect(counted).toBeCloseTo(COUNTDOWN - 10 / 60, 6);
  await frames(page);
  expect(await rigPhase(page)).toBeUndefined();
  // Eleven more steps pass LEAVE_TIME (21 steps), so the street shows.
  await page.evaluate(() => (window as unknown as Hooks).stepSimulation(11, 0));
  await frames(page);
  expect(await rigPhase(page)).toBe('countdown');
});

test('steering during the leave cuts straight to the street', async ({ page }) => {
  await page.goto('/?manualClock');
  await page.evaluate(() => { delete (window as unknown as Hooks).riderRig; });
  await page.locator('#play').click();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown');
  await page.keyboard.press('ArrowLeft');
  await frames(page);
  expect(await rigPhase(page)).toBe('countdown');
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the leave is a direct cut to the street', async ({ page }) => {
    await page.goto('/?manualClock');
    await page.evaluate(() => { delete (window as unknown as Hooks).riderRig; });
    await page.locator('#play').click();
    await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown');
    await frames(page);
    expect(await rigPhase(page)).toBe('countdown');
  });
});

test('the daily ticket counts down to UTC midnight and names the next run', async ({ page }) => {
  for (const [time, text] of [
    ['2026-07-14T18:59:00Z', 'New in 5h'],
    ['2026-07-14T23:30:00Z', 'New in 30m'],
    ['2026-07-14T23:59:50Z', 'New in 1m'],
  ] as const) {
    await page.clock.setFixedTime(new Date(time));
    await page.goto('/');
    await expect(page.locator('#daily')).toHaveAttribute('data-day', '2026-07-14');
    await expect(page.locator('#daily-new')).toHaveText(text);
  }
  // Passing midnight changes the day without a reload, on the menu's own ten second refresh.
  await page.clock.setFixedTime(new Date('2026-07-14T23:59:50Z'));
  await page.goto('/');
  await expect(page.locator('#daily')).toHaveAttribute('data-day', '2026-07-14');
  await page.clock.setFixedTime(new Date('2026-07-15T00:00:05Z'));
  await expect(page.locator('#daily')).toHaveAttribute('data-day', '2026-07-15', { timeout: 15_000 });
  await expect(page.locator('#daily-new')).toHaveText('New in 23h');
});

test('with every rank earned the strip says so and does not open', async ({ page }) => {
  await seed(page, { tickets: { rank: 5, progress: {}, done: [] } });
  await page.goto('/');
  await expect(page.locator('#ticket-rank')).toHaveText('All ranks earned');
  const strip = page.locator('#tickets');
  await expect(page.locator('#tickets > summary')).toHaveAttribute('aria-disabled', 'true');
  await page.locator('#tickets > summary').click();
  expect(await strip.evaluate((node: HTMLDetailsElement) => node.open)).toBe(false);
  await page.locator('#tickets > summary').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press(' ');
  expect(await strip.evaluate((node: HTMLDetailsElement) => node.open)).toBe(false);
  await expect(page.locator('#ticket-list li')).toHaveCount(0);
});
