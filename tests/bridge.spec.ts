import { expect, test } from '@playwright/test';
import { makeCourse, setEventStart } from '../src/stage.ts';
import { seedWithEvent } from './seeds.ts';

// The bridge is pinned to the opening, matching the page's ?eventAt=0. Restored after the Node-side course is built.
setEventStart(0);
const seed = seedWithEvent('bridge');
const bridge = makeCourse(0, seed).bridge!;
setEventStart();
type TestWindow = Window & {
  stepSimulation(steps: number, steer: number): { distance: number; offset: number; phase: string };
  bridgeScene?: { getMeshByName(name: string): { isEnabled(): boolean } | null };
};

test.use({ hasTouch: true });

for (const miss of [false, true]) {
  test(`live Bridge Opening ${miss ? 'splash' : 'landing'} on a mobile viewport`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: miss ? 'no-preference' : 'reduce' });
    await page.addInitScript(value => { Math.random = () => value / 2 ** 32; }, seed);
    await page.addInitScript(() => {
      const push = Array.prototype.push;
      Array.prototype.push = function (...entries) {
        const scene = entries.find(entry => entry && typeof entry === 'object' && 'getMeshByName' in entry && 'meshes' in entry);
        if (scene) {
          (window as TestWindow).bridgeScene = scene;
          Array.prototype.push = push;
        }
        return push.apply(this, entries);
      };
    });
    await page.goto('/?manualClock&eventAt=0');
    await page.getByRole('radio', { name: 'Retro' }).check();
    await page.getByRole('button', { name: 'Start delivery' }).click();
    const outcome = await page.evaluate(async ({ ramp, receivingDeck, miss }) => {
      const { stepSimulation } = window as TestWindow;
      let state = stepSimulation(0, 0);
      let callout = '';
      for (let frame = 0; frame < 800 && state.distance < receivingDeck.end + 1; frame++) {
        const target = state.distance < ramp.lip ? ramp.offset
          : miss ? Math.sign(ramp.offset) * (receivingDeck.halfWidth + 2.5) : 0;
        state = stepSimulation(1, Math.max(-1, Math.min(1, (target - state.offset) * 1.4)));
        if (frame % 12 === 0) await new Promise(resolve => requestAnimationFrame(resolve));
        callout = document.querySelector('#callout')?.textContent ?? '';
        if (callout.includes('ACROSS THE CANAL') || callout.includes('IN THE CANAL')) break;
      }
      return { callout, score: Number(document.querySelector('#score')?.textContent) };
    }, { ramp: bridge.ramp, receivingDeck: bridge.receivingDeck, miss });
    expect(outcome.callout).toContain(miss ? 'IN THE CANAL' : 'ACROSS THE CANAL');
    if (miss) {
      expect(outcome.score).toBe(0);
      const rippleVisible = () => page.evaluate(() => (window as TestWindow).bridgeScene?.getMeshByName('bridge splash ripple')?.isEnabled());
      await page.evaluate(() => (window as TestWindow).stepSimulation(16, 0));
      await expect.poll(rippleVisible).toBe(true);
      await page.evaluate(() => (window as TestWindow).stepSimulation(40, 0));
      await expect.poll(rippleVisible).toBe(false);
    } else {
      expect(outcome.score).toBeGreaterThan(300);
    }
  });
}
