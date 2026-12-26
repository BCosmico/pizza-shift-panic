import { expect, test, type Page } from '@playwright/test';
import { profileKey } from '../src/progression.ts';

// The look is drawn, not just saved: riderRig reports what world.ts has put on the scooter.
interface Rig {
  meshes: number; textures: number; materials: number; geometries: number;
  wardrobe: { rider: string; helmet?: string; nodes: Record<string, string> };
  look: { outfit: string; repainted: boolean; box?: string; flame: string; garageFlame: boolean };
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => {
    const worn = (id: string) => ({ owned: [id], equipped: id });
    localStorage.setItem(key, JSON.stringify({ balance: 0, gear: { outfit: worn('ninja'), box: worn('gift'), flame: worn('lime') } }));
  }, profileKey);
  await page.goto('/?manualClock');
});

/** The rig after two drawn frames. */
const rig = (page: Page) => page.evaluate(async () => {
  const frame = () => new Promise(done => requestAnimationFrame(done));
  await frame();
  await frame();
  return (window as unknown as { riderRig?: Rig }).riderRig;
});

test('the equipped outfit, box and flame are on the scooter when a shift starts', async ({ page }) => {
  await page.locator('#play').click();
  // Into the countdown, past the title screen, where the street is drawn.
  await page.evaluate(() => (window as unknown as { stepSimulation(steps: number, steer: number): void }).stepSimulation(200, 0));
  // The first frames of the street can be slow on a busy machine.
  await expect.poll(async () => (await rig(page))?.look, { timeout: 20_000 })
    .toEqual({ outfit: 'ninja', repainted: true, box: 'gift', flame: 'lime', garageFlame: false });
});

test('switching looks in the garage adds no textures, materials or meshes', async ({ page }) => {
  await page.locator('#garage').click();
  const tabs = [['#group-rider', '#slot-outfit'], ['#group-scooter', '#slot-box'], ['#group-effects']];
  /** `count` steps through each tab's items, with a frame drawn after every one. */
  async function browse(count: number) {
    for (const tab of tabs) {
      for (const button of tab) await page.locator(button).click();
      for (let i = 0; i < count; i++) {
        await page.locator('#next').click();
        await rig(page);
      }
    }
  }
  const counts = async () => {
    const { meshes, textures, materials } = (await rig(page))!;
    return { meshes, textures, materials };
  };
  // Once through every item first: the repainted copies are made when first needed.
  await browse(9);
  await expect.poll(async () => (await rig(page))?.look.garageFlame).toBe(true);
  const before = await counts();
  await browse(10);
  expect(await counts()).toEqual(before);
  await page.locator('#group-rider').click();
  expect((await rig(page))!.look.garageFlame).toBe(false);
});

test('the saved rider is dressed at once, and 30 more switches add no scene objects', async ({ page }) => {
  await page.locator('#play').click();
  await page.evaluate(() => (window as unknown as { stepSimulation(steps: number, steer: number): void }).stepSimulation(200, 0));
  const tryOn = (rider: string, helmet: string, outfit = 'own') => page.evaluate(items =>
    (window as unknown as { tryOn(items: object): void }).tryOn(items), { rider, helmet, outfit });
  await tryOn('luna', 'none');
  await expect.poll(async () => (await rig(page))?.wardrobe.nodes)
    .toEqual({ head: 'head.luna', ears: 'ears.luna', hair: 'hair.luna', hairSwing: 'hair.luna.swing' });

  const looks = [['marco', 'plain'], ['roxy', 'santa'], ['sal', 'dino'], ['viggo', 'chef'], ['luna', 'prop'],
    ['bianca', 'plain'], ['pepper', 'antennae'], ['rosa', 'none'], ['coco', 'checker'], ['dex', 'none']];
  const counts = async () => {
    const { meshes, textures, materials, geometries } = (await rig(page))!;
    return { meshes, textures, materials, geometries };
  };
  async function browse() {
    for (const [rider, helmet] of looks) {
      await tryOn(rider, helmet);
      await rig(page);
    }
  }
  await browse();
  const before = await counts();
  for (let i = 0; i < 3; i++) await browse();
  await expect.poll(async () => (await rig(page))?.wardrobe.rider).toBe('dex');
  expect(await counts()).toEqual(before);
});

test('patterned paints go on and off without adding scene objects', async ({ page }) => {
  await page.locator('#play').click();
  await page.evaluate(() => (window as unknown as { stepSimulation(steps: number, steer: number): void }).stepSimulation(200, 0));
  const worn = () => page.evaluate(() => (window as unknown as { riderRig?: { pattern?: string } }).riderRig?.pattern);
  // Held-back patterns and catalog ones, between plain paints.
  const paints = ['mint', 'stripes', 'galaxy', 'red', 'flames', 'tiger', 'gold', 'cow'];
  async function browse() {
    for (const paint of paints) {
      await page.evaluate(paint => (window as unknown as { tryOn(items: object): void }).tryOn({ paint }), paint);
      await rig(page);
      expect(await worn()).toBe(['mint', 'red', 'gold'].includes(paint) ? undefined : paint);
    }
  }
  const counts = async () => {
    const { meshes, textures, materials, geometries } = (await rig(page))!;
    return { meshes, textures, materials, geometries };
  };
  await browse();
  const before = await counts();
  for (let i = 0; i < 3; i++) await browse();
  expect(await counts()).toEqual(before);
});
