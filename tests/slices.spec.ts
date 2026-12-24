// Slice Trail in the running game (plans/SLICE_TRAIL_PLAN.md, slices T5 and T6): what is drawn matches where it is
// collected, the counter follows the run, and a missed ramp shows no slices. Uses the ?manualClock hook.
// Screenshots go to test-results/slices-shots/.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRun, step } from '../src/game.ts';
import { makeCourse } from '../src/stage.ts';
import type { SliceTrail } from '../src/stage.ts';
import { openRecorded, playRecorded, RECORDINGS } from './support/courses.ts';
import { chooseGraphics } from './support/menu.ts';

interface SimState { phase: string; section: number; distance: number; offset: number }
interface DrawnSlice { shown: boolean; x: number; y: number; z: number; yaw: number; dim: boolean }
interface Rig { meshes: number; slices?: { sign: boolean; slices: DrawnSlice[];
  ribbons: number; stars: number; } }
type SimWindow = Window & { stepSimulation(steps: number, steer: number): SimState; riderRig: Rig };

const steerToward = (target: number, offset: number) => Math.abs(target - offset) > 0.3 ? Math.sign(target - offset) : 0;
const target = (trail: SliceTrail, distance: number) => distance < trail.ramp.lip ? trail.ramp.offset
  : (trail.slices.find(slice => slice.distance > distance) ?? trail.slices.at(-1)!).offset;

// Recorded courses (tests/support/courses.ts), so generation changes cannot move the trail under these tests.
const NAME = 'slice-trail';
const { seed } = RECORDINGS[NAME];

function courseWithTrail() {
  playRecorded(NAME);
  const course = makeCourse(0, seed);
  playRecorded();
  return course;
}

const trail = courseWithTrail().sliceTrail!;

test.beforeEach(async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Scripted manual-clock runs are covered in Chromium.');
  await openRecorded(page, NAME);
});

async function start(page: Page, reducedMotion: 'reduce' | 'no-preference') {
  await page.emulateMedia({ reducedMotion });
  await page.goto('/?manualClock');
  await chooseGraphics(page, 'Sharp');
  await page.locator('#play').click();
}

/** Drives until `until` metres. `aim` 'trail' follows ramp and slices; a number holds that offset after the approach. */
async function drive(page: Page, until: number, aim: 'trail' | number = 'trail') {
  const result = await page.evaluate(async ([until, aim, ramp, slices]) => {
    const { stepSimulation } = window as unknown as SimWindow;
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    let state = stepSimulation(0, 0);
    for (let n = 1; state.distance < until && state.phase !== 'timeout' && n < 3000; n++) {
      // A rider who misses the ramp follows the same line until just short of it.
      const goal = state.distance < ramp.lip - (aim === 'trail' ? 0 : 30) ? ramp.offset
        : aim !== 'trail' ? aim : state.distance < ramp.lip ? ramp.offset
          : (slices.find(slice => slice.distance > state.distance) ?? slices[slices.length - 1]).offset;
      state = stepSimulation(1, Math.abs(goal - state.offset) > 0.3 ? Math.sign(goal - state.offset) : 0);
      if (n % 6 === 0) await frame();
    }
    await frame();
    await frame();
    return state;
  }, [until, aim, trail.ramp, trail.slices] as const);
  expect(result.distance).toBeGreaterThanOrEqual(until);
  return result;
}

/** Steps straight on for a fixed time, so an effect can be caught part way through its fade. */
const wait = (page: Page, steps: number) => page.evaluate(async (steps) => {
  const { stepSimulation } = window as unknown as SimWindow;
  for (let n = 0; n < steps; n++) stepSimulation(1, 0);
  for (let n = 0; n < 2; n++) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}, steps);
const rig = (page: Page) => page.evaluate(() => (window as unknown as SimWindow).riderRig);
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/slices-shots/${name}.png` });
// A course with no room for a trail has none to draw, even with ?slices=1.
const shown = async (page: Page) => (await rig(page)).slices?.slices.filter(slice => slice.shown) ?? [];

function expectInPlace(drawn: DrawnSlice[]) {
  const course = courseWithTrail();
  for (const slice of drawn) {
    const own = trail.slices.find(s => Math.abs(s.distance - slice.z) < 0.01)!;
    expect(own, `a slice at ${slice.z}`).toBeTruthy();
    expect(slice.x).toBeCloseTo(course.center(own.distance) + own.offset, 2);
    // Within the collect window: a grounded rider passes through it.
    expect(slice.y - course.elevation(own.distance)).toBeGreaterThan(0.3);
    expect(slice.y - course.elevation(own.distance)).toBeLessThan(1.5);
  }
}

const sizes = { landscape: { width: 960, height: 540 }, portrait: { width: 390, height: 844 } };

for (const [name, viewport] of Object.entries(sizes)) {
  test(`${name}: burst, weave, full set and retry`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    await start(page, 'no-preference');
    const counter = page.locator('#slice-counter');

    await drive(page, trail.ramp.lip - 45);
    expect((await rig(page)).slices!.sign).toBe(true);
    expect(await shown(page)).toHaveLength(0);
    await expect(counter).toBeHidden();
    await expect(page.locator('#route')).toContainText('SLICE RAMP');
    await shot(page, `${name}-1-before-ramp`);
    await drive(page, trail.ramp.lip - 14);
    await shot(page, `${name}-2-ramp`);

    await drive(page, trail.ramp.lip + 3);
    await shot(page, `${name}-3a-burst`);
    await drive(page, trail.ramp.lip + 13);
    expect(await shown(page)).toHaveLength(5);
    expect((await rig(page)).slices!.ribbons).toBe(5);
    await expect(counter).toBeVisible();
    await expect(counter.locator('#slice-count')).toHaveText('0/5');
    await shot(page, `${name}-3b-fan`);
    await drive(page, trail.ramp.lip + 24);
    await shot(page, `${name}-3c-away`);

    await drive(page, trail.slices[0].distance - 9);
    expectInPlace(await shown(page));
    await drive(page, trail.slices[0].distance - 2);
    expect((await rig(page)).slices!.stars).toBe(0);
    await shot(page, `${name}-4-landed`);
    await drive(page, trail.slices[0].distance + 0.5);
    // About 0.4 s on: the ring is fading. Following the trail keeps the next slice reachable.
    await drive(page, trail.slices[0].distance + 16);
    expect((await rig(page)).slices!.stars).toBeGreaterThan(0);
    await shot(page, `${name}-4b-collect-fade`);
    await drive(page, trail.slices[1].distance + 2);
    await expect(counter.locator('#slice-count')).toHaveText('2/5');
    expect(await shown(page)).toHaveLength(3);
    expect((await rig(page)).slices!.stars).toBeGreaterThan(0);
    await shot(page, `${name}-5-collect`);
    await drive(page, trail.slices[2].distance - 7);
    await shot(page, `${name}-6-mid-weave`);

    await drive(page, trail.slices[4].distance + 0.5);
    // Part way through the star ring's fade; the full set plays on the counter, not over the road.
    await wait(page, 20);
    expect((await rig(page)).slices!.stars).toBeGreaterThan(0);
    await shot(page, `${name}-7a-star-fade`);
    await expect(counter.locator('#slice-count')).toHaveText('5/5');
    await expect(counter).toHaveAttribute('data-full', '');
    expect(await shown(page)).toHaveLength(0);
    await shot(page, `${name}-7-full-set`);

    // The counter does not touch any other HUD element.
    const box = (await counter.boundingBox())!;
    for (const id of ['#time-plate', '#score', '#tips-plate', '#route', '#callout', '#coach', '.hud-bottom']) {
      const other = await page.locator(id).boundingBox();
      if (!other || !other.width || !other.height) continue;
      const apart = box.x + box.width <= other.x || other.x + other.width <= box.x
        || box.y + box.height <= other.y || other.y + other.height <= box.y;
      expect(apart, id).toBe(true);
    }

    await wait(page, 36);
    await expect(page.locator('#slice-counter')).toHaveAttribute('data-full', '');
    await shot(page, `${name}-7b-counter-late`);
    await drive(page, trail.end + 12);
    await shot(page, `${name}-8-full-set-late`);

    await page.keyboard.press('KeyR');
    // The retried shift has a new course, whose ramp is never before 28 m.
    await drive(page, 20);
    await expect(counter).toBeHidden();
    expect(await shown(page)).toHaveLength(0);
  });
}

for (const [name, viewport] of Object.entries(sizes)) {
  test(`${name}: a missed ramp shows no slices`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await start(page, 'no-preference');
    const away = trail.ramp.offset > 0 ? trail.ramp.offset - 4.5 : trail.ramp.offset + 4.5;
    await drive(page, trail.ramp.lip + 8, away);
    expect(await shown(page)).toHaveLength(0);
    await expect(page.locator('#slice-counter')).toBeHidden();
    await shot(page, `${name}-9-missed-ramp`);
    await drive(page, trail.slices[0].distance - 8, away);
    expect(await shown(page)).toHaveLength(0);
  });
}

test('a missed slice stays behind, dimmed', async ({ page }) => {
  await start(page, 'no-preference');
  await drive(page, trail.slices[0].distance - 12);
  const first = trail.slices[0].offset;
  await drive(page, trail.slices[0].distance + 1, first > 0 ? first - 3 : first + 3);
  const passed = (await shown(page)).filter(slice => slice.dim);
  expect(passed).toHaveLength(1);
  await expect(page.locator('#slice-count')).toHaveText('0/5');
});

test('reduced motion puts the slices straight in place and stops the spin', async ({ page }) => {
  await start(page, 'reduce');
  await drive(page, trail.ramp.lip + 1);
  const drawn = await shown(page);
  expect(drawn).toHaveLength(5);
  expectInPlace(drawn);
  expect((await rig(page)).slices!.ribbons).toBe(0);
  expect(drawn.every(slice => slice.yaw === 0)).toBe(true);
  await shot(page, 'landscape-10-reduced-launch');
  await drive(page, trail.slices[0].distance - 8);
  await shot(page, 'landscape-11-reduced-weave');
  await drive(page, trail.slices[4].distance + 8);
  await expect(page.locator('#slice-counter')).toHaveAttribute('data-full', '');
  await shot(page, 'landscape-11b-reduced-full-set');
});

/** Steering for a whole first delivery (wipeouts allowed) and on to the second trail, recorded from the simulation. */
function secondDelivery() {
  playRecorded(NAME);
  try {
    const run = createRun('countdown', seed);
    const steers: number[] = [];
    let second: SliceTrail | undefined;
    while (run.phase !== 'timeout' && steers.length < 5000) {
      const trail = run.course.sliceTrail!;
      if (run.section === 1) {
        second = trail;
        if (run.distance > trail.ramp.lip + 20) break;
      }
      const goal = run.distance > 880 ? run.course.deliveryOffset
        : run.distance > trail.start - 60 && run.distance < trail.end ? target(trail, run.distance) : 0;
      steers.push(steerToward(goal, run.offset));
      step(run, { steer: steers.at(-1)! }, () => {});
    }
    expect(run.sliceLaunch, 'the simple rider takes the second ramp').toBeTruthy();
    return { steers, second: second! };
  } finally {
    playRecorded();
  }
}

test('the next delivery starts clean and shows its own slices', async ({ page }) => {
  test.setTimeout(90_000);
  const { steers, second } = secondDelivery();
  await start(page, 'no-preference');
  const result = await page.evaluate(async (steers) => {
    const { stepSimulation } = window as unknown as SimWindow;
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    let state = stepSimulation(0, 0);
    let early: { shown: number; counter: boolean } | undefined;
    for (let n = 0; n < steers.length; n++) {
      state = stepSimulation(1, steers[n]);
      if (n % 6 === 0) await frame();
      if (!early && state.section === 1 && state.distance > 1) {
        await frame();
        await frame();
        early = {
          shown: (window as unknown as SimWindow).riderRig.slices?.slices.filter(slice => slice.shown).length ?? -1,
          counter: !document.querySelector<HTMLElement>('#slice-counter')!.hidden,
        };
      }
    }
    await frame();
    await frame();
    return { state, early };
  }, steers);
  expect(result.state.section).toBe(1);
  expect(result.early).toEqual({ shown: 0, counter: false });
  const drawn = await shown(page);
  expect(drawn).toHaveLength(5);
  expect(drawn.map(slice => Math.round(slice.z)).every(z => z <= second.slices[4].distance)).toBe(true);
  await expect(page.locator('#slice-count')).toHaveText('0/5');
  await shot(page, 'landscape-12-second-delivery');
});
