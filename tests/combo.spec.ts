import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { makeCourse } from '../src/stage.ts';
import { COMBO_TICKS } from '../src/game.ts';
import { LEGACY_EVENT_QUERY } from './seeds.ts';
import { openRecorded, playRecorded, RECORDINGS, type RecordingName } from './support/courses.ts';

type Frame = { distance: number; offset: number; bayOffset: number; section: number; phase: string };
type Clock = Window & { stepSimulation(steps: number, steer: number): Frame };

// The scripted chains were written for the event in the opening, so these routes pin it there (?eventAt=0).
async function start(page: Page, name: RecordingName) {
  await openRecorded(page, name);
  await page.goto(`/?manualClock&${LEGACY_EVENT_QUERY}&eventAt=0`);
  await page.locator('#play').click();
}

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'Deterministic manual-clock routes run in Chromium.');
});

test('a live chain expires exactly four riding seconds after the last close call', async ({ page }) => {
  await start(page, 'shift-2');
  // Countdown consumes 151 ticks. The third near miss is riding tick 971.
  const drive = (steps: number) => page.evaluate(n => (window as Clock).stepSimulation(n, 0), steps);
  await drive(151 + 971);
  await expect(page.locator('#combo-label')).toHaveText('3 chain');
  await expect(page.locator('#combo-tier')).toHaveText('×1.5');
  await drive(COMBO_TICKS - 1);
  await expect(page.locator('#combo')).toBeVisible();
  await drive(1);
  await expect(page.locator('#combo')).toBeHidden();
});

test('bank a five-action chain, reset and multiply the next freight clear', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // This route banks a ×2 chain at the first bay, then makes one action in delivery 2 before its freight, so the clear
  // pays at ×1.5.
  await start(page, 'freight-chain');
  // Delivery 2's freight lane: the course's own district decides the obstacle.
  playRecorded('freight-chain');
  const lane = makeCourse(1, RECORDINGS['freight-chain'].seed).freight!.target;
  playRecorded();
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
  await driveTo(0, 640);
  await expect(page.locator('#callout')).toHaveText('CLOSE CALL +225');
  await driveTo(0, 890);
  await expect(page.locator('#combo-tier')).toHaveText('×2');
  await expect(page.locator('.combo-bar')).toBeHidden();
  await driveTo(0, 928);
  await expect(page.locator('#combo')).toBeHidden();
  await expect(page.locator('#combo-bonus')).toHaveText('+100');
  // The time bonus of 2 s × 25 has not started counting up yet.
  await expect(page.locator('#delivery-total')).toHaveText('1999');
  await driveTo(1, 10);
  await expect(page.locator('#combo')).toBeHidden();
  await expect(page.locator('#combo-bank')).toBeHidden();
  await driveTo(1, 390);
  await expect(page.locator('#combo-label')).toHaveText('1 / 2');
  // Two containers skimmed on the way each paid a close call.
  await expect(page.locator('#score')).toHaveText('2349');
  await driveTo(1, 425);
  await expect(page.locator('#callout')).toHaveText('CLEAR! +450');
  await expect(page.locator('#score')).toHaveText('2799');
  await expect(page.locator('#combo-tier')).toHaveText('×1.5');
});

test('Inferno appears on entry, survives a pause and gives way to the next award', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, 'shift-2');
  // Seed 2, one steering sample every 24 ticks. The jump over the truck is a close call too, so the tenth and eleventh actions occur at 556 and 601.
  const replay = (from: number, to: number) => page.evaluate(([from, to]) => {
    const { stepSimulation } = window as Clock;
    if (!from) stepSimulation(151, 0);
    const inputs = '3014332003243303131413011214';
    for (let i = from; i < to; i++) stepSimulation(1, [-1, -.4, 0, .4, 1][Number(inputs[Math.floor(i / 24)])]);
  }, [from, to]);
  await replay(0, 556);
  await expect(page.locator('#combo-tier')).toHaveText('×5');
  await expect(page.locator('#callout')).toHaveText('PIZZA INFERNO! +750');
  const remaining = () => page.locator('#combo').evaluate(el => el.style.getPropertyValue('--life'));
  const before = await remaining();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#callout')).toHaveText('PAUSED');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('#callout')).toHaveText('PIZZA INFERNO! +750');
  expect(await remaining()).toBe(before);
  await replay(556, 601);
  await expect(page.locator('#callout')).toHaveText('CLOSE CALL +750');
  await expect(page.locator('#combo-label')).toHaveText('11 chain');
});

test('real-time riding freezes the chain on blur and resumes its countdown on focus', async ({ page }) => {
  await openRecorded(page, 'shift-3');
  await page.goto(`/?${LEGACY_EVENT_QUERY}&eventAt=0`);
  await page.locator('#play').click();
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
