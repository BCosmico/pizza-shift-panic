import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { makeCourse, setEventStart } from '../src/stage.ts';
import { COMBO_TICKS } from '../src/game.ts';
import { LEGACY_EVENT_QUERY } from './seeds.ts';

type Frame = { distance: number; offset: number; bayOffset: number; section: number; phase: string };
type Clock = Window & { stepSimulation(steps: number, steer: number): Frame };

// The scripted chains were written for the event in the opening, so these routes pin it there (?eventAt=0).
async function start(page: Page, seed: number) {
  await page.addInitScript(seed => { Math.random = () => seed / 2 ** 32; }, seed);
  await page.goto(`/?manualClock&${LEGACY_EVENT_QUERY}&eventAt=0`);
  await page.getByRole('button', { name: 'Start delivery' }).click();
}

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'Deterministic manual-clock routes run in Chromium.');
});

test('a live chain expires exactly four riding seconds after the last close call', async ({ page }) => {
  await start(page, 23);
  // Countdown consumes 151 ticks. The third near miss is riding tick 964.
  const drive = (steps: number) => page.evaluate(n => (window as Clock).stepSimulation(n, 0), steps);
  await drive(151 + 964);
  await expect(page.locator('#combo-label')).toHaveText('3 chain');
  await expect(page.locator('#combo-tier')).toHaveText('×1.5');
  await drive(COMBO_TICKS - 1);
  await expect(page.locator('#combo')).toBeVisible();
  await drive(1);
  await expect(page.locator('#combo')).toBeHidden();
});

test('bank a seven-action chain, reset and multiply the next freight clear', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Seed 22179 (picked again when slice trails changed the road): a ×3 chain banked at the first bay, then one
  // action in delivery 2 before its freight, so the clear pays at ×1.5.
  await start(page, 22179);
  // Delivery 2's freight lane: the course's own district decides the obstacle.
  setEventStart(0);
  const lane = makeCourse(1, 22179).freight!.target;
  setEventStart();
  const driveTo = (section: number, distance: number) => page.evaluate(([section, distance, lane]) => {
    const { stepSimulation } = window as Clock;
    let state = stepSimulation(0, 0);
    for (let i = 0; i < 3000 && (state.section < section || state.distance < distance); i++) {
      const target = state.section ? (state.distance > 340 ? lane : 0) : (state.distance >= 890 ? state.bayOffset : 0);
      const gap = target - state.offset;
      state = stepSimulation(1, Math.abs(gap) > .6 ? Math.sign(gap) : 0);
    }
    return state;
  }, [section, distance, lane]);
  await driveTo(0, 890);
  await expect(page.locator('#combo-tier')).toHaveText('×3');
  await expect(page.locator('.combo-bar')).toBeHidden();
  await expect(page.locator('#callout')).toHaveText('CLOSE CALL +450');
  await driveTo(0, 928);
  await expect(page.locator('#combo')).toBeHidden();
  await expect(page.locator('#combo-bonus')).toHaveText('+200');
  // The total before its 50 point time bonus has counted up.
  await expect(page.locator('#delivery-total')).toHaveText('4227');
  await driveTo(1, 10);
  await expect(page.locator('#combo')).toBeHidden();
  await expect(page.locator('#combo-bank')).toBeHidden();
  await driveTo(1, 390);
  await expect(page.locator('#combo-label')).toHaveText('1 / 2');
  await expect(page.locator('#score')).toHaveText('4277');
  await driveTo(1, 425);
  await expect(page.locator('#callout')).toHaveText('CLEAR! +450');
  await expect(page.locator('#score')).toHaveText('4727');
  await expect(page.locator('#combo-tier')).toHaveText('×1.5');
});

test('Inferno appears on entry, survives a pause and gives way to the next award', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, 2);
  // Seed 2, one steering sample every 24 ticks. Close calls ten and eleven occur at 599 and 680.
  const replay = (from: number, to: number) => page.evaluate(([from, to]) => {
    const { stepSimulation } = window as Clock;
    if (!from) stepSimulation(151, 0);
    const inputs = '00024421014004411231403012342';
    for (let i = from; i < to; i++) stepSimulation(1, [-1, -.4, 0, .4, 1][Number(inputs[Math.floor(i / 24)])]);
  }, [from, to]);
  await replay(0, 599);
  await expect(page.locator('#combo-tier')).toHaveText('×5');
  await expect(page.locator('#callout')).toHaveText('PIZZA INFERNO! +750');
  const remaining = () => page.locator('#combo').evaluate(el => el.style.getPropertyValue('--life'));
  const before = await remaining();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#callout')).toHaveText('PAUSED');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('#callout')).toHaveText('PIZZA INFERNO! +750');
  expect(await remaining()).toBe(before);
  await replay(599, 680);
  await expect(page.locator('#callout')).toHaveText('CLOSE CALL +750');
  await expect(page.locator('#combo-label')).toHaveText('11 chain');
});

test('real-time riding freezes the chain on blur and resumes its countdown on focus', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 3 / 2 ** 32; });
  await page.goto(`/?${LEGACY_EVENT_QUERY}&eventAt=0`);
  await page.getByRole('button', { name: 'Start delivery' }).click();
  await page.waitForFunction(() => {
    const meter = document.querySelector<HTMLElement>('#combo')!;
    if (meter.hidden || !meter.style.getPropertyValue('--life')) return false;
    window.dispatchEvent(new Event('blur'));
    return true;
  });
  await expect(page.locator('#callout')).toHaveText('PAUSED');
  const [before, after] = await page.evaluate(async () => {
    const life = () => document.querySelector<HTMLElement>('#combo')!.style.getPropertyValue('--life');
    const before = life();
    for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
    return [before, life()];
  });
  expect(after).toBe(before);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForFunction(start => {
    const meter = document.querySelector<HTMLElement>('#combo')!;
    return !meter.hidden && Number(meter.style.getPropertyValue('--life')) < Number(start);
  }, before);
});
