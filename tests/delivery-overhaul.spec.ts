// Browser acceptance cases for the delivery overhaul (DELIVERY_OVERHAUL_PLAN.md, Acceptance and step 9 to 12).
// Written from the frozen interface before the implementation merges, so they fail until then. They use the
// ?manualClock hook, so time is simulated seconds (1 step = 1/60 s) and nothing sleeps.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  BEAT_CATCH, BEAT_SKIP_MIN, BEAT_TALLY_END, DELIVERY_CUT, MISSED_DELIVERY_PENALTY,
} from '../src/game.ts';
import { BAY_MISS_DISTANCE, BAY_SCORE_END, BAY_SCORE_START, STEP } from '../src/stage.ts';
import { LEGACY_EVENT_QUERY } from './seeds.ts';
import { openRecorded } from './support/courses.ts';
import { chooseGraphics } from './support/menu.ts';

// Same route as the full-delivery test in browser.spec.ts, on recorded courses: a truck, then a flood.
const FRAME_EVERY = 6;

interface SimState {
  phase: string; section: number; distance: number; offset: number; speed: number; bayOffset: number; elapsed: number;
  deliveryTime: number; tipsShift: number; tipsShown: number; coinsLive: number; coinsQueued: number;
  lastBurstCoins: number;
}
type SimWindow = Window & { stepSimulation(steps: number, steer: number): SimState };

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'Scripted manual-clock runs are covered in Chromium, like the full delivery test.');
});

async function start(page: Page, reducedMotion: 'reduce' | 'no-preference', pinned = false) {
  await page.emulateMedia({ reducedMotion });
  await openRecorded(page, pinned ? 'truck-flood' : 'truck-flood-placed');
  await page.goto(`/?manualClock&${LEGACY_EVENT_QUERY}${pinned ? '&eventAt=0' : ''}`);
  await chooseGraphics(page, 'Retro');
  await page.locator('#play').click();
}

// Steps and draws a frame every few steps, as browser.spec.ts does. Optionally stops when `until` is true.
function run(page: Page, steps: number, steer = 0, every = FRAME_EVERY) {
  return page.evaluate(async ([steps, steer, every]) => {
    const { stepSimulation } = window as unknown as SimWindow;
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    let state = stepSimulation(0, steer);
    for (let n = 1; n <= steps; n++) {
      state = stepSimulation(1, steer);
      if (n % every === 0) await frame();
    }
    await frame();
    return state;
  }, [steps, steer, every] as const);
}

function advanceTo(page: Page, distance: number, steer = 0) {
  return page.evaluate(async ([target, steer, every]) => {
    const { stepSimulation } = window as unknown as SimWindow;
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    let state = stepSimulation(0, steer);
    for (let n = 1; state.section === 0 && state.distance < target && state.phase !== 'timeout'; n++) {
      state = stepSimulation(1, steer);
      if (n % every === 0) await frame();
    }
    return state;
  }, [distance, steer, FRAME_EVERY] as const);
}

// Turns toward the bay and stops stepping on the step the delivery phase begins.
function lineUp(page: Page) {
  return page.evaluate(async (every) => {
    const { stepSimulation } = window as unknown as SimWindow;
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    let state = stepSimulation(0, 0);
    for (let n = 1; state.phase !== 'delivery' && state.phase !== 'timeout' && state.distance < 1000; n++) {
      const gap = state.bayOffset - state.offset;
      state = stepSimulation(1, Math.abs(gap) > 0.6 ? Math.sign(gap) : 0);
      if (n % every === 0) await frame();
    }
    await frame();
    return state;
  }, FRAME_EVERY);
}

// The proven route to the bay on SEED, ending just before the scoring zone.
async function driveToBay(page: Page) {
  await run(page, 152); // countdown
  await advanceTo(page, 478);
  await advanceTo(page, 490, -1);
  await advanceTo(page, 510);
  await advanceTo(page, 530, 1);
  return advanceTo(page, 905);
}

async function toDelivery(page: Page, reducedMotion: 'reduce' | 'no-preference') {
  await start(page, reducedMotion);
  await driveToBay(page);
  const arrived = await lineUp(page);
  expect(arrived.phase).toBe('delivery');
  return arrived;
}

const state = (page: Page) => run(page, 0);
const tipsText = async (page: Page) => Number((await page.locator('#tips').innerText()).replace(/\D/g, ''));

// Steps one at a time with a frame each, until `done` returns true or the cap is reached. Records every step.
function trace(page: Page, steer: number, cap: number, stopWhen: 'idle' | 'phase-run' | 'miss') {
  return page.evaluate(async ([steer, cap, stopWhen]) => {
    const { stepSimulation } = window as unknown as SimWindow;
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const log: (SimState & { route: string; tips: string; plate: boolean })[] = [];
    for (let n = 0; n < cap; n++) {
      const s = stepSimulation(1, steer);
      await frame();
      log.push({ ...s, route: document.querySelector('#route')?.textContent ?? '',
        tips: document.querySelector('#tips')?.textContent ?? '',
        plate: !!document.querySelector('#tips-plate') });
      if (stopWhen === 'idle' && s.coinsLive === 0 && s.coinsQueued === 0 && n > 0) break;
      if (stopWhen === 'phase-run' && s.phase === 'run') break;
      if (stopWhen === 'miss' && s.distance < 905) break;
    }
    return log;
  }, [steer, cap, stopWhen] as const);
}

test.describe('tips plate and coin burst', () => {
  test('the plate sits under the score and equals the shift total once each burst lands', async ({ page }) => {
    await toDelivery(page, 'no-preference');
    await expect(page.locator('#tips-plate #tips')).toBeVisible();
    const score = await page.locator('#score').boundingBox();
    const plate = await page.locator('#tips-plate').boundingBox();
    expect(plate!.y).toBeGreaterThanOrEqual(score!.y + score!.height - 1);
    const log = await trace(page, 0, 600, 'idle');
    const last = log.at(-1)!;
    expect(last.tipsShift).toBeGreaterThanOrEqual(50); // the delivery tip
    expect(last.tipsShown).toBe(last.tipsShift);
    expect(await tipsText(page)).toBe(last.tipsShift);
    // The number never runs ahead of the banked total, and only ever counts up.
    for (const [index, entry] of log.entries()) {
      expect(entry.tipsShown, `step ${index}`).toBeLessThanOrEqual(entry.tipsShift);
      if (index > 0) expect(entry.tipsShown).toBeGreaterThanOrEqual(log[index - 1].tipsShown);
    }
  });

  test('the plate equals the shift total after every tip cue and the results screen shows the same total', async ({ page }) => {
    test.setTimeout(120_000);
    await toDelivery(page, 'no-preference');
    for (let chunk = 0; chunk < 40; chunk++) {
      await run(page, 90);
      const current = await state(page);
      if (current.phase !== 'delivery') {
        expect(current.coinsQueued + current.lastBurstCoins).toBe(0);
        expect(await tipsText(page), `chunk ${chunk}`).toBe(current.tipsShift);
        expect(current.tipsShown).toBe(current.tipsShift);
      }
      if (current.phase === 'timeout') break;
    }
    await expect(page.locator('#results')).toBeVisible();
    const final = await state(page);
    expect(final.tipsShift).toBeGreaterThanOrEqual(50);
    // Results show the shift's tips before any ad doubling.
    await expect(page.locator('#tip-total')).toHaveText('+' + final.tipsShift);
  });

  test('a burst has at most 50 coins and is never larger than the tip it announces', async ({ page }) => {
    const arrived = await toDelivery(page, 'no-preference');
    expect(arrived.speed).toBeGreaterThan(0);
    expect(arrived.coinsLive).toBe(0);
    await expect(page.locator('#tip-label')).toBeHidden();
    const log = await trace(page, 0, 180, 'phase-run');
    const maxLive = Math.max(...log.map(entry => entry.coinsLive));
    expect(maxLive).toBeGreaterThan(0);
    for (const entry of log) {
      expect(entry.coinsLive).toBeLessThanOrEqual(50);
      expect(entry.lastBurstCoins).toBeLessThanOrEqual(50);
      if (entry.speed > 0) expect(entry.coinsLive).toBe(0);
    }
    // The delivery tip is 50, so its burst is exactly the cap.
    expect(Math.max(...log.map(entry => entry.lastBurstCoins))).toBe(50);
  });

  test('driving gains send coins to the plate without a burst', async ({ page }) => {
    // The truck escape counted here is the opening truck, so this run pins the event there (?eventAt=0).
    await start(page, 'no-preference', true);
    const first = await page.evaluate(() => {
      const { stepSimulation } = window as unknown as SimWindow;
      let state = stepSimulation(0, 0);
      for (let n = 0; n < 800 && state.tipsShift === 0; n++) state = stepSimulation(1, 0);
      return state;
    });
    expect(first.phase).toBe('run');
    expect(first.tipsShift).toBe(45); // Truck escape (15), its achievement (25) and the close call over it (5).
    expect(first.tipsShown).toBe(first.tipsShift);
    expect(first.coinsLive).toBe(6); // Three for the escape and three for the close call.
    expect(first.lastBurstCoins + first.coinsQueued).toBe(0);
    const hasCoins = () => page.locator('#tips-coins').evaluate((canvas: HTMLCanvasElement) =>
      canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.some(value => value > 0));
    await expect.poll(hasCoins, { intervals: [20] }).toBe(true);
    await expect(page.locator('#driving-tip')).toBeHidden();
    await expect(page.locator('#tip-label')).toBeHidden();
    await expect.poll(hasCoins).toBe(false);
    expect(await tipsText(page)).toBe(first.tipsShift);
  });

  test('achievement tips appear in the plate at scoring and are celebrated on results', async ({ page }) => {
    const arrived = await toDelivery(page, 'no-preference');
    // A fresh profile earns First Slice (25) with the delivery (50).
    expect(arrived.tipsShift).toBeGreaterThanOrEqual(75);
    expect(arrived.tipsShown).toBe(arrived.tipsShift - 50);
    expect(arrived.coinsQueued).toBe(50);
    await expect(page.locator('#bonus-tips')).toBeHidden();
    const handoff = await run(page, Math.ceil(DELIVERY_CUT / STEP) + 1, 0, 60);
    expect(handoff.phase).toBe('run');
    expect(handoff.coinsLive + handoff.coinsQueued).toBe(0);
    expect(handoff.tipsShown).toBe(handoff.tipsShift);
    await expect(page.locator('#tip-label')).toBeHidden();
    await page.evaluate(() => {
      const { stepSimulation } = window as unknown as SimWindow;
      for (let n = 0; n < 5000 && stepSimulation(1, 0).phase !== 'timeout'; n++) { /* wait for timeout */ }
    });
    await expect(page.locator('#bonus-tips')).toContainText(/incl\. \d+ from achievements/);
    await expect(page.locator('#tip-label')).toBeHidden();
  });

  test('reduced motion shows no coins and updates the counter at once', async ({ page }) => {
    await toDelivery(page, 'reduce');
    const log = await trace(page, 0, 120, 'phase-run');
    for (const entry of log) {
      expect(entry.coinsLive).toBe(0);
      expect(entry.coinsQueued).toBe(0);
    }
    const last = log.at(-1)!;
    expect(last.tipsShift).toBeGreaterThanOrEqual(50);
    expect(last.tipsShown).toBe(last.tipsShift);
    expect(await tipsText(page)).toBe(last.tipsShift);
    // The counter is already right on the first frame after the cue, not after a flight.
    const firstWithTips = log.find(entry => entry.tipsShift > 0)!;
    expect(firstWithTips.tipsShown).toBe(firstWithTips.tipsShift);
    expect(Number(firstWithTips.tips.replace(/\D/g, ''))).toBe(firstWithTips.tipsShift);
  });
});

test.describe('delivery beat', () => {
  test('lasts DELIVERY_CUT simulated seconds and control returns only after the tally finished', async ({ page }) => {
    await toDelivery(page, 'reduce');
    const label = await page.locator('#time-bonus-label').textContent();
    const seconds = Number(label?.match(/(\d+)s/)?.[1]);
    const bonus = seconds * 25;
    expect(bonus).toBeGreaterThan(0);
    const log = await trace(page, 0, 400, 'phase-run');
    const handoff = log.at(-1)!;
    expect(handoff.phase).toBe('run');
    const steps = log.length; // steps taken inside the delivery phase, including the handoff step
    expect(steps * STEP).toBeGreaterThanOrEqual(DELIVERY_CUT - 2 * STEP);
    expect(steps * STEP).toBeLessThanOrEqual(DELIVERY_CUT + 2 * STEP);
    // About 3 seconds, down from 5.
    expect(steps * STEP).toBeGreaterThanOrEqual(2.5);
    expect(steps * STEP).toBeLessThanOrEqual(3.5);
    // The tally was complete at BEAT_TALLY_END, before control returned, and the plate reads the final value.
    expect(BEAT_TALLY_END).toBeLessThanOrEqual(DELIVERY_CUT);
    const beforeHandoff = log.find(entry => entry.deliveryTime >= BEAT_TALLY_END + 2 * STEP)!;
    expect(beforeHandoff.phase).toBe('delivery');
    const finished = await page.evaluate(() => document.querySelector('#time-bonus')?.textContent);
    expect(finished).toBe(`+${bonus} / ${bonus}`);
  });

  test('the tally has not finished at the catch and has finished at BEAT_TALLY_END', async ({ page }) => {
    await toDelivery(page, 'no-preference');
    const label = await page.locator('#time-bonus-label').textContent();
    const bonus = Number(label?.match(/(\d+)s/)?.[1]) * 25;
    expect(bonus).toBeGreaterThan(0);
    await run(page, Math.floor(BEAT_CATCH / STEP) - 2);
    await expect(page.locator('#time-bonus')).not.toHaveText(`+${bonus} / ${bonus}`);
    const at = await run(page, Math.ceil((BEAT_TALLY_END - BEAT_CATCH) / STEP) + 6);
    expect(at.phase === 'delivery' || at.deliveryTime >= BEAT_TALLY_END - STEP).toBe(true);
    await expect(page.locator('#time-bonus')).toHaveText(`+${bonus} / ${bonus}`);
  });

  test('steering before BEAT_SKIP_MIN does not skip; steering after it snaps the tally to its final value', async ({ page }) => {
    await toDelivery(page, 'no-preference');
    const label = await page.locator('#time-bonus-label').textContent();
    const bonus = Number(label?.match(/(\d+)s/)?.[1]) * 25;
    expect(bonus).toBeGreaterThan(0);
    // Too early: steering through the catch moment leaves the count running.
    const early = await run(page, Math.max(1, Math.floor(BEAT_SKIP_MIN / STEP) - 6), 1);
    expect(early.deliveryTime).toBeLessThan(BEAT_SKIP_MIN);
    expect(early.phase).toBe('delivery');
    await expect(page.locator('#time-bonus')).not.toHaveText(`+${bonus} / ${bonus}`);
    // Holding the approach input past the minimum must not skip the count.
    await run(page, 10, 1);
    await expect(page.locator('#time-bonus')).not.toHaveText(`+${bonus} / ${bonus}`);
    await run(page, 1, 0);
    const late = await run(page, 1, 1);
    expect(late.deliveryTime).toBeGreaterThan(BEAT_SKIP_MIN);
    expect(late.deliveryTime).toBeLessThan(BEAT_TALLY_END - STEP);
    expect(late.phase).toBe('delivery');
    await expect(page.locator('#time-bonus')).toHaveText(`+${bonus} / ${bonus}`);
    const total = await page.locator('#delivery-total').innerText();
    await run(page, Math.ceil(DELIVERY_CUT / STEP));
    await expect(page.locator('#score')).toHaveText(total);
  });

  test('without steering the count keeps running for the whole tally window', async ({ page }) => {
    await toDelivery(page, 'no-preference');
    const label = await page.locator('#time-bonus-label').textContent();
    const bonus = Number(label?.match(/(\d+)s/)?.[1]) * 25;
    const mid = await run(page, Math.floor(((BEAT_SKIP_MIN + BEAT_TALLY_END) / 2) / STEP), 0);
    expect(mid.phase).toBe('delivery');
    if (mid.deliveryTime < BEAT_TALLY_END - 2 * STEP) {
      await expect(page.locator('#time-bonus')).not.toHaveText(`+${bonus} / ${bonus}`);
    }
  });
});

test.describe('bay overshoot', () => {
  // Miss the bay on purpose: stay far to the side of it, passing beyond the scoring range.
  async function overshoot(page: Page) {
    await start(page, 'no-preference');
    await driveToBay(page);
    return page.evaluate(async ([scoreEnd, missAt, every]) => {
      const { stepSimulation } = window as unknown as SimWindow;
      const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const log: { distance: number; elapsed: number; route: string; phase: string; offset: number }[] = [];
      let state = stepSimulation(0, 0);
      let recording = false;
      // Steer away from the bay until clear of its width, then hold straight.
      for (let n = 0; n < 4000 && state.phase === 'run'; n++) {
        const gap = state.bayOffset - state.offset;
        const steer = Math.abs(gap) < 4 ? -Math.sign(gap || 1) : 0;
        state = stepSimulation(1, steer);
        if (n % every === 0) await frame();
        // Record each step once the rider is within the overshoot window, with a frame so the DOM has caught up.
        // Keep recording once started: the reset puts the rider back before the window and must be logged.
        if (recording || state.distance > scoreEnd - 4) {
          recording = true;
          await frame();
          log.push({ distance: state.distance, elapsed: state.elapsed, phase: state.phase, offset: state.offset,
            route: document.querySelector('#route')?.textContent ?? '' });
        }
        if (state.distance > missAt + 10 || (log.length > 5 && state.distance < scoreEnd - 20)) break;
      }
      return log;
    }, [BAY_SCORE_END, BAY_MISS_DISTANCE, FRAME_EVERY] as const);
  }

  test('shows OVERSHOT · LINE UP SOONER between the scoring end and the miss reset, then costs 6 s', async ({ page }) => {
    const log = await overshoot(page);
    const hint = log.findIndex(entry => entry.route.includes('OVERSHOT · LINE UP SOONER'));
    expect(hint, 'the overshoot hint appears').toBeGreaterThanOrEqual(0);
    // On this seed the rider reaches the bay about 4 s from the end of a 32 s clock, so the 6 s penalty can use
    // up the clock (timeout) instead of resetting. The reset itself is covered in delivery-overhaul.test.ts.
    const miss = log.findIndex((entry, index) => index > 0
      && (entry.distance < log[index - 1].distance - 20 || entry.phase === 'timeout'));
    expect(miss, 'the miss is penalised (reset to the checkpoint, or timeout when under 6 s remain)').toBeGreaterThan(hint);
    // The hint is shown only past the end of the scoring range and while still short of the miss.
    for (const entry of log.slice(hint, miss)) {
      expect(entry.distance).toBeGreaterThan(BAY_SCORE_END - 0.5);
      expect(entry.distance).toBeLessThanOrEqual(BAY_MISS_DISTANCE + 0.5);
    }
    // No hint while the rider is still inside the zone.
    expect(log.filter(entry => entry.distance <= BAY_SCORE_END - 1)
      .every(entry => !entry.route.includes('OVERSHOT'))).toBe(true);
    // The miss fires only past the threshold, and costs MISSED_DELIVERY_PENALTY on top of the step that elapsed anyway.
    const before = log[miss - 1];
    expect(before.distance).toBeLessThanOrEqual(BAY_MISS_DISTANCE + 0.5);
    const penalty = log[miss].elapsed - before.elapsed;
    if (log[miss].phase === 'timeout') {
      expect(log[miss].distance).toBeGreaterThan(BAY_MISS_DISTANCE);
      expect(32 - before.elapsed, 'timeout only when less than the penalty remained').toBeLessThan(MISSED_DELIVERY_PENALTY + 2 * STEP);
    } else {
      expect(penalty).toBeGreaterThanOrEqual(MISSED_DELIVERY_PENALTY);
      expect(penalty).toBeLessThanOrEqual(MISSED_DELIVERY_PENALTY + 2 * STEP);
    }
  });
});

// Babylon is bundled without a global handle, so capture the scene when the engine registers it (as browser.spec.ts does).
function captureScene() {
  const push = Array.prototype.push;
  Array.prototype.push = function (...items) {
    for (const item of items) {
      if (item && typeof item === 'object' && 'getTransformNodeByName' in item && 'transformNodes' in item) {
        Object.assign(window, { babylonScene: item });
        Array.prototype.push = push;
      }
    }
    return push.apply(this, items);
  };
}

test.describe('painted pad', () => {
  test('the gold pad covers the same distances the simulation scores', async ({ page }) => {
    await page.addInitScript(captureScene);
    await start(page, 'no-preference');
    await driveToBay(page);
    const extent = await page.evaluate(() => {
      const scene = (window as Window & { babylonScene?: import('@babylonjs/core/scene.js').Scene }).babylonScene;
      const pads = scene?.meshes.filter(mesh => mesh.name === 'delivery pad' && mesh.isEnabled()) ?? [];
      if (!pads.length) return undefined;
      let min = Infinity; let max = -Infinity;
      for (const mesh of pads) {
        mesh.computeWorldMatrix(true);
        const box = mesh.getBoundingInfo().boundingBox;
        min = Math.min(min, box.minimumWorld.z);
        max = Math.max(max, box.maximumWorld.z);
      }
      return { min, max };
    });
    expect(extent, 'a mesh named like "delivery pad" exists').toBeDefined();
    expect(extent!.min).toBeCloseTo(BAY_SCORE_START, 0);
    expect(extent!.max).toBeCloseTo(BAY_SCORE_END, 0);
  });
});

test.describe('customer faces the road and reaches forward', () => {
  test('the pedestrian faces the bay side and both arms reach toward the rider', async ({ page }) => {
    await page.addInitScript(captureScene);
    await toDelivery(page, 'no-preference');
    // 0.6 s into the beat: the reach pose is extended before the catch at 0.9 s.
    await run(page, 36, 0, 60);
    const pose = await page.evaluate(() => {
      const scene = (window as Window & { babylonScene?: import('@babylonjs/core/scene.js').Scene }).babylonScene;
      if (!scene) return undefined;
      const customer = scene.getTransformNodeByName('customer');
      if (!customer) return undefined;
      const parts = customer.getChildMeshes();
      const model = parts.find(mesh => mesh.name === 'pedestrian model');
      const armL = parts.find(mesh => mesh.name === 'Arm.L');
      const armR = parts.find(mesh => mesh.name === 'Arm.R');
      if (!model || !armL || !armR) return undefined;
      const V = customer.getAbsolutePosition().constructor as typeof import('@babylonjs/core/Maths/math.vector.js').Vector3;
      const cPos = customer.getAbsolutePosition();
      const forward = V.TransformNormal(new V(0, 0, 1), model.getWorldMatrix());
      const handX = (arm: typeof armL) => V.TransformCoordinates(new V(0, -0.5, 0), arm.getWorldMatrix()).x - cPos.x;
      return {
        modelQuaternion: model.rotationQuaternion !== null,
        modelRotation: [model.rotation.x, model.rotation.y, model.rotation.z],
        forward: forward.asArray(),
        armRotations: [armL.rotation.x, armR.rotation.x],
        handX: [handX(armL), handX(armR)],
      };
    });
    expect(pose, 'the customer rig is in the scene').toBeDefined();
    // The glTF loader rotates imported roots 180 degrees. Clearing it aligns the figure with the customer node, whose
    // forward (+Z) points across the sidewalk toward the road (-X) on the positive bay side.
    expect(pose!.modelQuaternion).toBe(false);
    expect(pose!.modelRotation).toEqual([0, 0, 0]);
    expect(pose!.forward[0]).toBeLessThan(-0.99);
    expect(pose!.armRotations[0]).toBeLessThan(-0.5);
    expect(pose!.armRotations[1]).toBeLessThan(-0.5);
    expect(pose!.handX[0]).toBeLessThan(-0.2);
    expect(pose!.handX[1]).toBeLessThan(-0.2);
  });
});

test.describe('rider stays level during the delivery beat', () => {
  type RigWindow = Window & { riderRig?: { time: number; phase: string; riderX: number; riderY: number; riderZ: number; scooterY: number } };
  const rig = (page: Page) => page.evaluate(() => (window as unknown as RigWindow).riderRig!);

  // Enters the bay either lined up (steer 0 on the final approach) or still hard over, then samples what is drawn.
  for (const [name, hold] of [['lined up', undefined], ['turning right', 1]] as const) {
    test(`${name}: no lean, turn or pitch once the scooter has stopped, through to control returning`, async ({ page }) => {
      await start(page, 'no-preference');
      await driveToBay(page);
      if (hold === undefined) await lineUp(page);
      else {
        await page.evaluate(async (steer) => {
          const { stepSimulation } = window as unknown as SimWindow;
          for (let n = 0, s = stepSimulation(0, 0); s.phase !== 'delivery' && s.phase !== 'timeout' && n < 2000; n++) s = stepSimulation(1, steer);
        }, hold);
      }
      let at = 0;
      const early = await run(page, 3, hold ?? 0, 3);
      expect(early.phase).toBe('delivery');
      expect(Math.abs((await rig(page)).riderZ), 'still leaning from the braking skid at the start').toBeGreaterThan(0.1);
      for (const target of [0.7, 1.0, 1.5, 2.0, 2.5, DELIVERY_CUT - 0.1]) {
        await run(page, Math.round((target - (at || 0.05)) * 60), hold ?? 0, 3);
        at = target;
        const r = await rig(page);
        expect(r.phase).toBe('delivery');
        expect(Math.abs(r.riderZ), `roll at ${target}s`).toBeLessThan(0.01);
        expect(Math.abs(r.riderY), `turn at ${target}s`).toBeLessThan(0.01);
        // The braking nose dip eases out as the scooter stops (about 0.7 to 1 s), so pitch is checked after that.
        if (target >= 1.3) expect(Math.abs(r.riderX), `pitch at ${target}s`).toBeLessThan(0.02);
        // The scooter yaw is just the road direction, never the frozen lateral offset (which was 0.66 rad at most).
        expect(Math.abs(r.scooterY), `scooter yaw at ${target}s`).toBeLessThan(0.15);
      }
    });
  }
});
