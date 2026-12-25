// Mystery Boxes in the running game: the grab, the strapped box, the opening and the garage. ?mystery=on offers a box
// on every delivery it may, and the ?manualClock hook makes the drive the same on every machine.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRun, step } from '../src/game.ts';
import { prizes } from '../src/mystery.ts';
import { profileKey } from '../src/progression.ts';
import { clamp, eventTarget } from '../src/stage.ts';

const SEED = 11;

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'Scripted manual-clock runs are covered in Chromium.');
});

/** The steering that takes each course's box and delivers, planned with the real simulation. */
function plan(deliveries: number) {
  const run = createRun('countdown', SEED);
  run.mysteryHere = true;
  const steers: number[] = [], grabs: number[] = [], delivered: number[] = [];
  while (run.section < deliveries && run.phase !== 'timeout' && steers.length < 60 * 60 * 5) {
    const box = run.course.mystery, jump = run.course.jumps.delivery;
    const toBox = box && run.mystery !== 'carried' && run.distance > box.distance - 70 && run.distance < box.distance + 2;
    const target = run.distance > 900 ? (jump && run.distance < jump.landing ? jump.offset : run.course.deliveryOffset)
      : eventTarget(run.course, run.distance)?.offset ?? (toBox ? box.offset : 0);
    const steer = run.phase === 'run' && run.deliveries <= run.section ? clamp((target - run.offset) * 1.4, -1, 1) : 0;
    steers.push(steer);
    step(run, { steer }, cue => {
      if (cue === 'mysteryGrab') grabs.push(steers.length);
      if (cue === 'deliver') { delivered.push(steers.length); run.mysteryHere = true; }
    });
  }
  return { steers, grabs, delivered };
}

interface Rig { meshes: number; materials: number; textures: number; mystery: { road: boolean; strapped: boolean; y: number } }
type Hooks = Window & { stepSimulation(steps: number, steer: number): { hits: number; phase: string }; riderRig: Rig };

/** Steps through the steering, drawing a frame every 30 steps so the next course is built as in play. */
async function replay(page: Page, steers: number[]) {
  return page.evaluate(async steers => {
    const hooks = window as unknown as Hooks;
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    let state = hooks.stepSimulation(0, 0);
    for (let i = 0; i < steers.length; i++) {
      state = hooks.stepSimulation(1, steers[i]);
      if (i % 30 === 29) await frame();
    }
    await frame();
    await frame();
    return state;
  }, steers);
}
const rig = (page: Page) => page.evaluate(() => (window as unknown as Hooks).riderRig);
const saved = (page: Page, store = 'sessionStorage') => page.evaluate(([key, store]) =>
  JSON.parse((window as unknown as Record<string, Storage>)[store].getItem(key)!), [profileKey, store]);

async function start(page: Page, query = 'mystery=on') {
  await page.addInitScript(seed => { Math.random = () => seed / 2 ** 32; }, SEED);
  await page.goto(`/?manualClock&${query}`);
  await page.locator('#play').click();
}

const waiting = [
  { rarity: 'epic', slot: 'outfit', id: 'dino' },
  { rarity: 'legendary', slot: 'paint', id: 'galaxy' },
];

/** Opens the menu with boxes waiting in the real save. */
async function withBoxes(page: Page, unopened: object[] = waiting) {
  await page.addInitScript(([key, value]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, [profileKey, JSON.stringify({ mystery: { offered: false, dry: -1, unopened } })]);
  await page.addInitScript(() => { Math.random = () => 0.5; });
  await page.goto('/?manualClock');
}

async function toResults(page: Page) {
  await page.locator('#play').click();
  await page.evaluate(() => {
    const hooks = window as unknown as Hooks;
    for (let i = 0; i < 6000 && hooks.stepSimulation(1, 0).phase !== 'timeout'; i++);
  });
  await expect(page.locator('#results')).toBeVisible();
}

test('a grab straps the box on, a crash keeps it and a reload keeps the prize', async ({ page }) => {
  const { steers, grabs } = plan(1);
  const grab = grabs[0];
  await start(page);
  await replay(page, steers.slice(0, grab - 40));
  expect((await rig(page)).mystery).toMatchObject({ road: true, strapped: false });
  await expect(page.locator('#route')).toContainText('MYSTERY BOX');
  await replay(page, steers.slice(grab - 40, grab + 2));
  await expect(page.locator('#milestone')).toHaveText('MYSTERY BOX SAVED!\nYours to keep · Opens after the shift');
  expect((await rig(page)).mystery).toMatchObject({ road: false, strapped: true });
  const prize = (await saved(page)).mystery.unopened;
  expect(prize).toHaveLength(1);

  // Into the kerb: the box stays up at the scooter while the rider is hidden.
  const before = await rig(page);
  const hits = (await replay(page, [])).hits;
  let state = { hits };
  for (let i = 0; i < 20 && state.hits === hits; i++) state = await replay(page, Array(15).fill(1));
  expect(state.hits).toBeGreaterThan(hits);
  for (const steps of [3, 20, 60]) {
    await replay(page, Array(steps).fill(0));
    const now = (await rig(page)).mystery;
    expect(now.strapped).toBe(true);
    expect(now.y).toBeGreaterThan(before.mystery.y - 2);
  }

  await page.reload();
  await expect(page.locator('#garage-badge')).toBeVisible();
  expect((await saved(page)).mystery.unopened).toEqual(prize);
});

test('meshes, materials and textures stay flat, with a box and without', async ({ browser }) => {
  test.setTimeout(150_000);
  const { steers, delivered, grabs } = plan(3);
  expect(delivered).toHaveLength(3);
  expect(grabs.length).toBeGreaterThan(1);
  const counts = async (mode: string) => {
    const page = await browser.newPage();
    await start(page, `mystery=${mode}`);
    const seen: number[][] = [];
    let done = 0;
    // Well into each course, when the last one is gone and the next is not yet queued.
    for (const at of [400, delivered[0] + 600, delivered[1] + 600]) {
      await replay(page, steers.slice(done, at));
      done = at;
      const { meshes, materials, textures } = await rig(page);
      seen.push([meshes, materials, textures]);
    }
    await page.close();
    return seen;
  };
  const on = await counts('on');
  console.log('meshes, materials, textures on three courses', JSON.stringify(on));
  expect(on).toEqual(await counts('off'));
});

test('open by keyboard on the results, one box after another', async ({ page }) => {
  await withBoxes(page);
  await toResults(page);
  const open = page.locator('#mystery-open');
  await expect(page.locator('#play')).toBeFocused();
  await expect(page.locator('#mystery-count')).toHaveText('2 boxes waiting');
  await expect(page.locator('#mystery-odds')).toHaveText('Common 60% · Rare 28% · Epic 10% · Legendary 2%');
  await open.focus();
  await page.keyboard.press('Enter');
  // Saved at once, shown after the shake.
  expect((await saved(page, 'localStorage')).found).toContain('outfit:dino');
  await expect(page.locator('#mystery-name')).toHaveText('Dino Dash');
  await expect(page.locator('#mystery-rarity')).toHaveText('Epic');
  await expect(open).toBeFocused();
  await expect(open).toHaveText('Open next · 1 left');
  await page.keyboard.press('Enter');
  await expect(page.locator('#mystery-name')).toHaveText('Galaxy');
  await expect(open).toHaveText('See it in the garage');
  await expect(open).toBeFocused();
  await expect(page.locator('#unlock-name')).toHaveText('Galaxy unlocked');
  await page.keyboard.press('Enter');
  await expect(page.locator('#paint-name')).toHaveText('Galaxy');
  await page.locator('#exit-shop').click();
  await expect(page.locator('#open-garage')).toBeVisible();
  expect((await saved(page, 'localStorage')).mystery.unopened).toEqual([]);
});

test('leaving early loses nothing, and tips say why', async ({ page }) => {
  const item = prizes.epic[0];
  await withBoxes(page, [{ rarity: 'epic', ...item }, { rarity: 'epic', tips: 600 }]);
  await toResults(page);
  const balance = (await saved(page, 'localStorage')).balance;
  await page.locator('#mystery-open').click();
  await page.locator('#play').click();
  await expect(page.locator('#results')).toBeHidden();
  expect((await saved(page, 'localStorage')).found).toContain(`${item.slot}:${item.id}`);
  await page.evaluate(() => {
    const hooks = window as unknown as Hooks;
    for (let i = 0; i < 6000 && hooks.stepSimulation(1, 0).phase !== 'timeout'; i++);
  });
  await expect(page.locator('#results')).toBeVisible();
  await page.locator('#mystery-open').click();
  await expect(page.locator('#mystery-name')).toHaveText('+600 tips');
  await expect(page.locator('#mystery-note')).toHaveText('You have them all');
  expect((await saved(page, 'localStorage')).balance).toBeGreaterThanOrEqual(balance + 600);
  await page.locator('#mystery-open').click();
  await expect(page.locator('#mystery-card')).toBeHidden();
  await expect(page.locator('#play')).toBeFocused();
});

for (const viewport of [{ width: 360, height: 640 }, { width: 640, height: 320 }]) {
  test.describe(`${viewport.width}x${viewport.height} by touch`, () => {
    test.use({ viewport, hasTouch: true });
    test('the garage opens a box and the results still fit', async ({ page }) => {
      await withBoxes(page);
      await expect(page.locator('#garage-badge')).toBeVisible();
      await page.locator('#garage').tap();
      const tall = async (id: string) => expect((await page.locator(id).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await tall('#shop-box');
      await page.locator('#shop-box').tap();
      await tall('#mystery-open');
      await tall('#mystery-close');
      await expect(page.locator('#prev')).toBeHidden();
      await page.locator('#mystery-open').tap();
      await expect(page.locator('#mystery-name')).toHaveText('Dino Dash');
      await page.locator('#mystery-close').tap();
      await expect(page.locator('#prev')).toBeVisible();
      await expect(page.locator('#shop-box')).toBeFocused();
      await page.locator('#exit-shop').tap();
      await toResults(page);
      await expect(page.getByRole('button', { name: 'Play Again' })).toBeInViewport({ ratio: 1 });
      await tall('#mystery-open');
      await page.locator('#mystery-open').tap();
      await expect(page.locator('#mystery-name')).toHaveText('Galaxy');
      await expect(page.locator('#garage-badge')).toBeHidden();
    });
  });
}

test('a gamepad opens a box, and reduced motion shows the prize at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await withBoxes(page);
  await toResults(page);
  const press = async (button: number) => {
    for (const pressed of [button, -1]) {
      await page.evaluate(async pressed => {
        Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [{ mapping: 'standard', axes: [0],
          buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === pressed })) }] });
        for (let i = 0; i < 3; i++) await new Promise(resolve => requestAnimationFrame(resolve));
      }, pressed);
    }
  };
  // Down from Play Again reaches Open.
  for (let i = 0; i < 8 && !await page.locator('#mystery-open').evaluate(node => node === document.activeElement); i++) await press(13);
  await expect(page.locator('#mystery-open')).toBeFocused();
  await press(0);
  await expect(page.locator('#mystery-card')).toHaveAttribute('data-state', 'open', { timeout: 500 });
  await expect(page.locator('#mystery-name')).toHaveText('Dino Dash');
});

test('the Daily run has no box', async ({ page }) => {
  await page.goto('/?manualClock&mystery=on');
  await page.locator('#daily').click();
  for (let i = 0; i < 5; i++) {
    await replay(page, Array(90).fill(0));
    expect((await rig(page)).mystery.road).toBe(false);
  }
});
