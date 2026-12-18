// Throwaway: capture current in-run HUD screenshots via the ?manualClock hook.
// Usage: node capture-hud.mjs <baseUrl> <outDir>
import { chromium } from 'file:///C:/Projects/pizza-shift-panic/node_modules/playwright-core/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [baseUrl, outDir] = process.argv.slice(2);
if (!baseUrl || !outDir) throw new Error('usage: capture-hud.mjs <baseUrl> <outDir>');
mkdirSync(outDir, { recursive: true });

const SEED = 448778; // Truck then Flash Flood, same shift as tests/browser.spec.ts
const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
  { width: 844, height: 390 },
];

const log = [];

// Mirrors simulate()/advanceTo() in tests/browser.spec.ts: step exact simulation ticks, yield a frame every 6.
function stepper(page) {
  return {
    sim: (steps, steer = 0) => page.evaluate(async ([steps, steer]) => {
      const { stepSimulation } = window;
      const next = () => new Promise(r => requestAnimationFrame(() => r()));
      let state = stepSimulation(0, steer);
      for (let n = 1; n <= steps; n++) {
        state = stepSimulation(1, steer);
        if (n % 6 === 0) await next();
      }
      return state;
    }, [steps, steer]),
    to: (section, distance, steer = 0) => page.evaluate(async ([section, target, steer]) => {
      const { stepSimulation } = window;
      const next = () => new Promise(r => requestAnimationFrame(() => r()));
      let state = stepSimulation(0, steer);
      for (let n = 1; (state.section < section || (state.section === section && state.distance < target))
        && state.phase !== 'timeout'; n++) {
        state = stepSimulation(1, steer);
        if (n % 6 === 0) await next();
      }
      return state;
    }, [section, distance, steer]),
  };
}

async function openRun(browser, viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', deviceScaleFactor: 1 });
  await context.addInitScript((seed) => { Math.random = () => seed / 2 ** 32; }, SEED);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${baseUrl}/?manualClock`);
  await page.getByRole('button', { name: 'Start delivery' }).click();
  // The manual clock does not advance on its own, so the countdown starts only when the test steps it.
  await page.locator('#cabinet[data-phase="countdown"]').waitFor({ timeout: 30_000 });
  return { context, page, errors, s: stepper(page) };
}

async function shot(page, name, file) {
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(outDir, file), fullPage: true });
  log.push({ file, state: name, ok: true });
}

const only = process.env.ONLY ? process.env.ONLY.split(',') : null;

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  for (const viewport of VIEWPORTS) {
    const vp = `${viewport.width}x${viewport.height}`;
    if (only && !only.includes(vp)) continue;

    // Run A: full scripted route. Mid-drive at the pizza ramp approach, then the tally after delivery.
    try {
      const { context, page, errors, s } = await openRun(browser, viewport);
      await s.sim(152);            // countdown
      await s.to(0, 66);
      await s.to(0, 160);
      await s.to(0, 470);          // PIZZA RAMP approach, all readouts live
      await shot(page, 'mid-drive', `${vp}-mid-drive.png`);
      await s.to(0, 478);
      await s.to(0, 490, -1);
      await s.to(0, 510);
      await s.to(0, 530, 1);
      await s.to(0, 590);
      await s.to(0, 905);
      // Same as lineUp() in tests/browser.spec.ts: steer toward the bay, then the bay brakes the rider.
      for (let n = 0; n < 2000; n++) {
        const st = await page.evaluate(() => window.stepSimulation(0, 0));
        if (st.phase === 'delivery' || st.phase === 'timeout') break;
        const gap = st.bayOffset - st.offset;
        await page.evaluate((steer) => window.stepSimulation(1, steer), Math.abs(gap) > 0.6 ? Math.sign(gap) : 0);
        if (n % 6 === 5) await page.evaluate(() => new Promise(r => requestAnimationFrame(() => r())));
      }
      await s.sim(220);            // tally complete at 3.5 s delivery time
      await page.locator('#delivery-tally').waitFor({ state: 'visible', timeout: 15_000 });
      await shot(page, 'tally', `${vp}-tally.png`);
      log.push({ vp, runA: 'ok', pageErrors: errors });
      await context.close();
    } catch (e) {
      log.push({ vp, runA: 'failed', error: String(e.message).split('\n')[0] });
    }

    // Run B: low time. Steer straight and step the clock down until it reads 3.0 s or less.
    try {
      const { context, page, errors, s } = await openRun(browser, viewport);
      await s.sim(152);
      let clock = Number(await page.locator('#clock').innerText());
      let guard = 0;
      while (clock > 3.0 && guard++ < 40) {
        const st = await s.sim(60, 0);
        clock = Number(await page.locator('#clock').innerText());
        if (st.phase === 'timeout' || st.phase === 'delivery') break;
      }
      const phase = await page.locator('#cabinet').getAttribute('data-phase');
      if (clock <= 3.0) await shot(page, `low-time (clock ${clock.toFixed(1)} s)`, `${vp}-low-time.png`);
      else log.push({ vp, lowTime: 'not reached', clock, phase });
      log.push({ vp, runB: 'ok', phase, clock, pageErrors: errors });
      await context.close();
    } catch (e) {
      log.push({ vp, runB: 'failed', error: String(e.message).split('\n')[0] });
    }
  }
} finally {
  await browser.close();
  console.log(JSON.stringify(log, null, 2));
}
