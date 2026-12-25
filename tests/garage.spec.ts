import { expect, test } from '@playwright/test';
import { profileKey } from '../src/progression.ts';
import { createRun, step, type Run } from '../src/game.ts';
import { findSeed } from './support/find-seed.ts';

test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

test('helmet and box tabs preview without saving and restore purchases after reload', async ({ page }) => {
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ balance: 850 }));
  }, profileKey);
  await page.goto('/');
  await page.locator('#garage').tap();
  await page.locator('#group-rider').tap();
  await page.locator('#slot-helmet').tap();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('#paint-name')).toHaveText('Checker Stripe');
  await page.keyboard.press('Escape');
  await expect(page.locator('#wallet')).toHaveText('850 tips');
  await page.click('#garage');
  await page.click('#group-rider');
  await page.click('#slot-helmet');
  await expect(page.locator('#paint-name')).toHaveText("Rider's own");
  for (let i = 0; i < 3; i++) await page.click('#next');
  await page.click('#purchase');
  await page.setViewportSize({ width: 640, height: 320 });
  await page.click('#group-scooter');
  await page.click('#slot-box');
  await page.click('#next');
  await expect(page.locator('#purchase')).toContainText('Buy & Equip');
  await expect(page.locator('#exit-shop')).toBeInViewport({ ratio: 1 });
  await page.click('#purchase');
  await page.reload();
  await expect(page.locator('#wallet')).toHaveText('0 tips');
  await page.click('#garage');
  await page.click('#group-scooter');
  await page.click('#slot-box');
  await expect(page.locator('#paint-name')).toHaveText('Pizzeria Special');
  await page.click('#group-rider');
  await page.click('#slot-helmet');
  await expect(page.locator('#paint-name')).toHaveText('Checker Stripe');
});

test('a bought courier is worn after a reload, with their own jacket and headgear', async ({ page }) => {
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ balance: 1000 }));
  }, profileKey);
  const worn = () => page.evaluate(() => (window as unknown as { riderRig?: { wardrobe: object } }).riderRig?.wardrobe);
  await page.goto('/?debug');
  await page.click('#garage');
  await page.click('#group-rider');
  await expect(page.locator('#paint-name')).toHaveText('Marco');
  await page.click('#next');
  await expect(page.locator('#purchase')).toHaveText('Equip');
  await page.click('#next');
  await expect(page.locator('#paint-name')).toHaveText('Roxy');
  await page.click('#purchase');
  await expect(page.locator('#purchase')).toHaveText('Equipped');
  await page.reload();
  await expect(page.locator('#wallet')).toHaveText('0 tips');
  await page.click('#garage');
  await page.click('#group-rider');
  await expect(page.locator('#paint-name')).toHaveText('Roxy');
  await expect.poll(worn).toMatchObject({ rider: 'roxy', helmet: 'rider' });
  await page.click('#slot-jacket');
  await expect(page.locator('#paint-name')).toHaveText("Rider's own");
  await page.click('#slot-helmet');
  await page.click('#next');
  await expect(page.locator('#paint-name')).toHaveText('No headgear');
  await page.click('#purchase');
  await expect.poll(worn).toMatchObject({ rider: 'roxy', nodes: { hair: 'hair.roxy', hairSwing: 'hair.roxy.swing' } });
});

test('a bought pattern is equipped and still worn after a reload', async ({ page }) => {
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ balance: 2000 }));
  }, profileKey);
  const pattern = () => page.evaluate(() => (window as unknown as { riderRig?: { pattern?: string } }).riderRig?.pattern);
  await page.goto('/?debug');
  await page.click('#garage');
  await page.click('#group-scooter');
  for (let i = 0; i < 9; i++) await page.click('#next');
  await expect(page.locator('#paint-name')).toHaveText('Racing Stripes');
  await page.click('#purchase');
  await expect(page.locator('#purchase')).toHaveText('Equipped');
  await expect.poll(pattern).toBe('stripes');
  await page.reload();
  await expect(page.locator('#wallet')).toHaveText('0 tips');
  await page.click('#garage');
  await page.click('#group-scooter');
  await expect(page.locator('#paint-name')).toHaveText('Racing Stripes');
  await expect.poll(pattern).toBe('stripes');
});

type Rig = { garageCamera?: { slot: string; yaw: number; pitch: number; distance: number; eye: number[]; target: number[] } };
const camera = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { riderRig?: Rig }).riderRig?.garageCamera);

for (const view of [{ name: 'portrait', width: 360, height: 640, x: 140, y: 220 }, { name: 'landscape', width: 640, height: 320, x: 440, y: 180 }]) {
  test(`garage drag orbits the camera and taps do not (${view.name})`, async ({ page }, info) => {
    await page.setViewportSize({ width: view.width, height: view.height });
    await page.goto('/?debug');
    await page.click('#garage');
    await expect.poll(() => camera(page)).toMatchObject({ slot: 'paint' });
    const start = (await camera(page))!;
    const name = await page.locator('#paint-name').textContent();
    const wallet = await page.locator('#inventory').textContent();
    // A tap on the empty area and on a drawer button must not orbit.
    await page.mouse.click(view.x, view.y);
    await page.click('#slot-paint');
    expect((await camera(page))!.yaw).toBeCloseTo(start.yaw, 3);
    // A mouse drag over the transparent overlay turns the view.
    await page.mouse.move(view.x, view.y);
    await page.mouse.down();
    await page.mouse.move(view.x + 120, view.y + 20, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => Math.abs((await camera(page))!.yaw - start.yaw)).toBeGreaterThan(0.3);
    await expect(page.locator('#paint-name')).toHaveText(name!);
    await expect(page.locator('#inventory')).toHaveText(wallet!);
    await expect(page.locator('#orbit-hint')).toBeHidden();
    await page.screenshot({ path: info.outputPath(`paint-${view.name}.png`) });
    // Helmet and box move the focus close to the item.
    await page.click('#group-rider');
    await page.click('#slot-helmet');
    await expect.poll(async () => (await camera(page))!.distance).toBeLessThan(1.5);
    const helmet = (await camera(page))!;
    expect(helmet.slot).toBe('helmet');
    await page.screenshot({ path: info.outputPath(`helmet-${view.name}.png`) });
    await page.click('#group-scooter');
    await page.click('#slot-box');
    await expect.poll(async () => (await camera(page))?.slot).toBe('box');
    await page.waitForTimeout(600);
    await page.screenshot({ path: info.outputPath(`box-${view.name}.png`) });
    // Leaving the garage clears the garage camera; re-entering starts on Paint.
    await page.click('#exit-shop');
    await expect.poll(() => camera(page)).toBeUndefined();
    await page.click('#garage');
    await expect.poll(async () => (await camera(page))?.slot).toBe('paint');
  });
}

test('garage touch slide orbits and keyboard still changes items', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Touch input is injected through the Chromium DevTools protocol');
  await page.goto('/?debug');
  await page.click('#garage');
  await expect.poll(() => camera(page)).toMatchObject({ slot: 'paint' });
  const start = (await camera(page))!;
  const client = await page.context().newCDPSession(page);
  const touch = (type: string, x: number, y: number) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
  });
  await touch('touchStart', 80, 60);
  for (let i = 1; i <= 8; i++) await touch('touchMove', 80 + i * 15, 60 + i * 3);
  await touch('touchEnd', 0, 0);
  await expect.poll(async () => Math.abs((await camera(page))!.yaw - start.yaw)).toBeGreaterThan(0.3);
  const before = await page.locator('#paint-name').textContent();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#paint-name')).not.toHaveText(before!);
});

/** A shift with the steering untouched, up to the timeout. */
function untouched(seed: number) {
  const run = createRun('countdown', seed);
  let steps = 0;
  while (run.phase !== 'timeout' && steps < 6000) {
    step(run, { steer: 0 }, () => {});
    steps++;
  }
  return { run, steps };
}

const endings = {
  'falling into a gap': { preferred: 379, ended: (run: Run) => (run.falling ?? 0) > 0.25 },
  'high in the air': { preferred: 179, ended: (run: Run) => run.airHeight > 5 && !run.cloudFlight },
  'on a cloud hop': { preferred: 374, ended: (run: Run) => !!run.cloudFlight && run.airHeight > 1 },
};
for (const [name, { preferred, ended }] of Object.entries(endings)) {
  test(`the garage parks the scooter at the start after a shift ends ${name}`, async ({ page }, info) => {
    const seed = findSeed(seed => ended(untouched(seed).run), { preferred, tries: 2000 })!;
    expect(seed).toBeDefined();
    const nextSeed = 1234;
    await page.setViewportSize({ width: 960, height: 540 });
    await page.addInitScript(({ key, seed }) => {
      localStorage.setItem(key, JSON.stringify({ balance: 5000 }));
      Math.random = () => seed / 2 ** 32;
      Object.defineProperty(document, 'fullscreenEnabled', { get: () => false });
    }, { key: profileKey, seed });
    await page.goto('/?manualClock');
    await page.click('#play');
    await expect(page.locator('#cabinet')).toHaveAttribute('data-seed', String(seed));
    await page.evaluate(({ steps, next }) => {
      (window as unknown as { stepSimulation(steps: number, steer: number): void }).stepSimulation(steps, 0);
      Math.random = () => next / 2 ** 32;
    }, { steps: untouched(seed).steps, next: nextSeed });
    await expect(page.locator('#results')).toBeVisible();
    const results = await page.locator('#results').innerText();
    await page.click('#open-garage');
    await page.click('#group-scooter');
    await page.click('#slot-paint');
    const drawn = () => page.evaluate(() => (window as unknown as { riderRig: Rig & { phase: string; riderX: number; riderZ: number } }).riderRig);
    await expect.poll(async () => (await drawn()).phase).toBe('menu');
    // Upright at the start of the road, with the camera above it and beside the scooter as in the menu's garage.
    await expect.poll(async () => Math.abs((await drawn()).riderX)).toBeLessThan(0.1);
    await expect.poll(async () => (await camera(page))!.distance).toBeCloseTo(3.84, 1);
    expect((await drawn()).riderZ).toBeCloseTo(0, 2);
    const { eye, target } = (await camera(page))!;
    expect(Math.abs(target[2])).toBeLessThan(2);
    expect(target[1]).toBeGreaterThan(0.8);
    expect(eye[1] - target[1]).toBeGreaterThan(0.2);
    expect(eye[1] - target[1]).toBeLessThan(1);
    await page.screenshot({ path: info.outputPath('parked.png') });
    // The results still describe the finished shift, and the next one rides the course shown in the garage.
    await page.click('#exit-shop');
    expect(await page.locator('#results').innerText()).toBe(results);
    expect((await drawn()).phase).toBe('menu');
    await page.screenshot({ path: info.outputPath('results.png') });
    await page.evaluate(() => { Math.random = () => 0.5; });
    await page.click('#play');
    await expect(page.locator('#cabinet')).toHaveAttribute('data-seed', String(nextSeed));
    await expect.poll(async () => (await drawn()).phase).toBe('countdown');
  });
}

test('the garage after a daily run keeps the daily course for the retry', async ({ page }) => {
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ balance: 5000 }));
    Object.defineProperty(document, 'fullscreenEnabled', { get: () => false });
  }, profileKey);
  await page.goto('/?manualClock');
  await page.click('#daily');
  const seed = await page.locator('#cabinet').getAttribute('data-seed');
  await page.evaluate(() => {
    const { stepSimulation } = window as unknown as { stepSimulation(steps: number, steer: number): { phase: string } };
    for (let i = 0; i < 1000 && stepSimulation(60, 0).phase !== 'timeout'; i++);
  });
  await page.click('#open-garage');
  await expect.poll(() => page.evaluate(() => (window as unknown as { riderRig: { phase: string } }).riderRig.phase)).toBe('menu');
  await page.click('#exit-shop');
  await page.click('#play');
  await expect(page.locator('#cabinet')).toHaveAttribute('data-seed', seed!);
  await expect(page.locator('#cabinet')).toHaveAttribute('data-mode', 'daily');
});

const sizes = [{ width: 360, height: 640 }, { width: 640, height: 320 }, { width: 1280, height: 720 }];
const tabs = { rider: ['outfit', 'helmet', 'jacket'], scooter: ['paint', 'box'], effects: ['flame'] };
type Page = import('@playwright/test').Page;

async function seedProfile(page: Page, profile: object) {
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    Object.defineProperty(document, 'fullscreenEnabled', { get: () => false });
  }, { key: profileKey, value: JSON.stringify(profile) });
}
const savedProfile = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), profileKey);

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
async function padTo(page: Page, id: string) {
  for (let i = 0; i < 16; i++) {
    if (await page.evaluate(() => document.activeElement?.id) === id) break;
    await pad(page, 12);
  }
  await expect(page.locator('#' + id)).toBeFocused();
  await pad(page, 0);
}

test('groups and tabs work by touch, keyboard and gamepad, and remember the last tab', async ({ page }) => {
  await seedProfile(page, {});
  await page.goto('/');
  await page.locator('#garage').tap();
  const pressed = (id: string) => expect(page.locator('#' + id)).toHaveAttribute('aria-pressed', 'true');
  await pressed('group-scooter');
  await pressed('slot-paint');
  await expect(page.locator('#slot-outfit')).toBeHidden();
  await page.locator('#group-rider').tap();
  await pressed('slot-rider');
  await page.locator('#slot-jacket').tap();
  await page.locator('#group-effects').tap();
  await pressed('slot-flame');
  await expect(page.locator('#paint-name')).toHaveText('Original');
  await page.locator('#group-rider').tap();
  await pressed('slot-jacket');

  await page.locator('#group-scooter').focus();
  await page.keyboard.press('Enter');
  await pressed('slot-paint');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.locator('#slot-paint')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await pressed('slot-box');

  await page.locator('#next').focus();
  await padTo(page, 'group-rider');
  await pressed('slot-jacket');
  await padTo(page, 'slot-helmet');
  await pressed('slot-helmet');
  await pad(page, 15);
  await expect(page.locator('#paint-name')).toHaveText('No headgear');
  await padTo(page, 'group-effects');
  await pressed('slot-flame');
  await pad(page, 1);
  await expect(page.locator('#garage')).toBeFocused();
});

test('wear full set is the only way the outfit changes the headgear', async ({ page }) => {
  await seedProfile(page, { balance: 100, gear: { outfit: { owned: ['own', 'racer'], equipped: 'own' } } });
  await page.goto('/');
  await page.click('#garage');
  await page.click('#group-rider');
  await page.click('#slot-outfit');
  const set = page.locator('#wear-set');
  const buy = page.locator('#purchase');
  await expect(set).toBeHidden();
  const at = await buy.boundingBox();
  await page.click('#next');
  await page.click('#next');
  await expect(page.locator('#paint-name')).toHaveText('Lucky Seven');
  await expect(set).toBeVisible();
  expect(await buy.boundingBox()).toEqual(at);
  await buy.click();
  await expect(buy).toHaveText('Equipped');
  expect((await savedProfile(page)).gear.helmet.equipped).toBe('plain');

  await page.click('#slot-jacket');
  await expect(page.locator('#jacket-note')).toHaveText('Shows on your own clothes');
  await expect(page.locator('#jacket-note')).toBeInViewport({ ratio: 1 });
  await page.click('#slot-outfit');
  await expect(page.locator('#jacket-note')).toBeHidden();
  await set.click();
  await expect(set).toBeHidden();
  await expect(page.locator('#next')).toBeFocused();
  await page.reload();
  const gear = (await savedProfile(page)).gear;
  expect([gear.outfit.equipped, gear.helmet.equipped]).toEqual(['racer', 'racer']);
  await page.click('#garage');
  await page.click('#group-rider');
  await page.click('#slot-outfit');
  await expect(page.locator('#paint-name')).toHaveText('Lucky Seven');
  await expect(set).toBeHidden();
});

test('wear full set equips an owned outfit with its helmet, and prints can still be equipped', async ({ page }) => {
  await seedProfile(page, { tickets: { rank: 1, progress: {}, done: [] },
    gear: { outfit: { owned: ['own', 'racer', 'bee'], equipped: 'racer' } } });
  await page.goto('/');
  await page.click('#garage');
  await page.click('#group-rider');
  await page.click('#slot-outfit');
  await page.click('#next');
  await expect(page.locator('#paint-name')).toHaveText('Buzz Delivery');
  await page.click('#wear-set');
  const gear = (await savedProfile(page)).gear;
  expect([gear.outfit.equipped, gear.helmet.equipped]).toEqual(['bee', 'bee']);
  await page.click('#slot-jacket');
  await page.click('#next');
  await page.click('#purchase');
  await expect(page.locator('#purchase')).toHaveText('Equipped');
  await expect(page.locator('#jacket-note')).toBeVisible();
});

test('earned items say how to get them', async ({ page }) => {
  const daily = Object.fromEntries([1, 2, 3].map(n => [`v1-2026-06-0${n}`, { score: 0, pizzas: 1, won: false }]));
  await seedProfile(page, { daily });
  await page.goto('/');
  await page.click('#garage');
  await page.click('#group-rider');
  await page.click('#slot-outfit');
  const name = page.locator('#paint-name');
  const buy = page.locator('#purchase');
  // The Mystery Box finds come after Santa's Courier, so the list wraps to them first.
  await page.click('#prev');
  await expect(name).toHaveText('Dino Dash');
  await expect(buy).toHaveText('Mystery Boxes · Epic 10%');
  for (let i = 0; i < 4; i++) await page.click('#prev');
  await expect(name).toHaveText("Santa's Courier");
  await expect(buy).toHaveText('Finish a shift in December');
  await page.click('#prev');
  await expect(buy).toHaveText('Collect 14 daily stamps · 3/14');
  await page.click('#slot-helmet');
  await page.click('#prev');
  await expect(name).toHaveText('Shark helmet');
  await expect(buy).toHaveText('Comes with Big Bite');
  await expect(buy).toBeDisabled();
});

test('a shift finished in December gives the outfit, and the results open the garage on it', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
  await seedProfile(page, {});
  await page.goto('/?manualClock');
  await page.click('#play');
  await page.evaluate(() => {
    const { stepSimulation } = window as unknown as { stepSimulation(steps: number, steer: number): { phase: string } };
    for (let i = 0; i < 1000 && stepSimulation(60, 0).phase !== 'timeout'; i++);
  });
  await expect(page.locator('#unlock-name')).toHaveText("Santa's Courier unlocked");
  await page.click('#open-garage');
  await expect(page.locator('#group-rider')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#paint-name')).toHaveText("Santa's Courier");
  await expect(page.locator('#purchase')).toHaveText('Equip');
});

test('a save from before the groups keeps everything equipped', async ({ page }) => {
  const equipped = { helmet: 'checker', box: 'pizzeria', jacket: 'flame' };
  await seedProfile(page, { balance: 40, owned: ['red', 'mint'], equipped: 'mint', tickets: { rank: 1, progress: {}, done: [] },
    gear: Object.fromEntries(Object.entries(equipped).map(([slot, id]) => [slot, { owned: [id], equipped: id }])) });
  await page.goto('/');
  await page.click('#garage');
  for (const [group, slot, name] of [['scooter', 'paint', 'Fresh Mint'], ['scooter', 'box', 'Pizzeria Special'],
    ['rider', 'outfit', 'Own clothes'], ['rider', 'helmet', 'Checker Stripe'], ['rider', 'jacket', 'Flame'],
    ['effects', 'flame', 'Original']]) {
    await page.click('#group-' + group);
    await page.click('#slot-' + slot);
    await expect(page.locator('#paint-name')).toHaveText(name);
    await expect(page.locator('#purchase')).toHaveText('Equipped');
  }
});

test('every tab fits with no overlapping buttons at every size', async ({ page }) => {
  // The widest labels: a 14-stamp price and both last-row buttons.
  await seedProfile(page, { gear: { outfit: { owned: ['own', 'racer'], equipped: 'racer' } } });
  await page.goto('/');
  await page.click('#garage');
  const problems = () => page.evaluate(() => {
    const shown = [...document.querySelectorAll<HTMLElement>('#shop button, #shop .shop-notes p')]
      .filter(el => el.getClientRects().length);
    return shown.flatMap((el, i) => {
      const a = el.getBoundingClientRect();
      const found = [];
      if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) found.push(el.id + ' outside');
      if (el.scrollWidth > el.clientWidth + 1) found.push(el.id + ' clipped');
      if (el.tagName === 'BUTTON' && a.height < 44) found.push(el.id + ' low');
      for (const other of shown.slice(i + 1)) {
        const b = other.getBoundingClientRect();
        if (a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5) {
          found.push(el.id + ' over ' + other.id);
        }
      }
      return found;
    });
  });
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const [group, slots] of Object.entries(tabs)) {
      await page.click('#group-' + group);
      for (const slot of slots) {
        await page.click('#slot-' + slot);
        expect(await problems(), `${size.width} ${slot}`).toEqual([]);
      }
    }
    await page.click('#group-rider');
  await page.click('#slot-outfit');
    await page.click('#slot-outfit');
    await expect(page.locator('#paint-name')).toHaveText('Lucky Seven');
    await expect(page.locator('#wear-set')).toBeVisible();
    expect(await problems(), `${size.width} wear`).toEqual([]);
    // Eight steps back reach Bone Rattler, the 14-stamp price, past the new outfits.
    for (let i = 0; i < 8; i++) await page.click('#prev');
    await expect(page.locator('#purchase')).toContainText('Collect 14 daily stamps');
    expect(await problems(), `${size.width} long`).toEqual([]);
    for (let i = 0; i < 8; i++) await page.click('#next');
  }
});
