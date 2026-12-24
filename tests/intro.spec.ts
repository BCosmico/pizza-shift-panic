import { expect, test, type Page } from '@playwright/test';

interface Intro { chase: number; drop?: number; fov: number; eye: [number, number, number]; kick: { wheelie: number } }
type Hooks = Window & { stepSimulation(steps: number, steer: number): { phase: string; countdown: number }; riderRig: { intro: Intro } };

async function open(page: Page, shot = 'swoop') {
  await page.addInitScript(() => {
    Math.random = () => 1 / 2 ** 32;
    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
  });
  await page.goto(`/?manualClock&intro=${shot}`);
  await page.locator('#play').click();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown', { timeout: 20_000 });
}
/** Steps exactly, lets a frame draw, and reads what was drawn. */
const run = (page: Page, steps: number, steer = 0) => page.evaluate(async ([steps, steer]) => {
  const hooks = window as unknown as Hooks;
  const state = hooks.stepSimulation(steps, steer);
  for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  return { ...state, ...hooks.riderRig.intro };
}, [steps, steer]);

for (const shot of ['swoop', 'slam', 'crane', 'cuts']) {
  test(`the ${shot} shot ends in the chase view before GO`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await open(page, shot);
    // The pizzeria covers the first 0.35 s of the countdown and riderRig is written only once the street shows, so
    // the first readable shot is 22 steps in.
    const first = await run(page, 22);
    expect(first.chase).toBeLessThan(0.1);
    if (shot === 'slam') expect(first.drop).toBeGreaterThan(0.5);
    const ready = await run(page, 112);
    expect(ready.phase).toBe('countdown');
    expect(ready.chase).toBe(1);
    expect(ready.drop).toBeUndefined();
    const chase = ready.eye;
    expect(chase[2]).toBeLessThan(-8);
    expect(Math.abs(chase[0])).toBeLessThan(0.5);
    // Nothing moves between the settled view and GO, and the scooter kicks off the line.
    const go = await run(page, 18);
    expect(go.phase).toBe('run');
    go.eye.forEach((value, i) => expect(Math.abs(value - chase[i])).toBeLessThan(0.4));
    expect((await run(page, 10)).kick.wheelie).toBeGreaterThan(0.5);
    expect((await run(page, 40)).kick.wheelie).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('steering or a tap returns to the chase view without shortening the countdown', async ({ page }) => {
  await open(page);
  // As in the shot tests, the first readable state is after the 22 steps the pizzeria takes.
  expect((await run(page, 22)).chase).toBeLessThan(0.1);
  await run(page, 1, 1);
  await expect.poll(async () => (await run(page, 0)).chase).toBe(1);
  const state = await run(page, 0);
  expect(state.phase).toBe('countdown');
  expect(state.countdown).toBeCloseTo(2.5 - 23 / 60, 3);
  await page.keyboard.press('KeyR');
  await expect.poll(async () => (await run(page, 0)).countdown).toBeCloseTo(0.8, 3);
  expect((await run(page, 1)).chase).toBeLessThan(0.1);
  await page.locator('canvas').first().click({ position: { x: 300, y: 300 } });
  await expect.poll(async () => (await run(page, 0)).chase).toBe(1);
});

test('reduced motion keeps the still chase view and a level start', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'cuts');
  const first = await run(page, 1);
  expect(first.chase).toBe(1);
  expect(first.eye[2]).toBeLessThan(-8);
  await run(page, 149);
  expect((await run(page, 10)).kick.wheelie).toBe(0);
});
