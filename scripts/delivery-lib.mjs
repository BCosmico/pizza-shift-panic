// Shared helpers for the delivery-overhaul layout and performance scripts (run after the overhaul merges).
// Starts a production preview server unless BASE_URL is given, and drives the proven seed route through the
// ?manualClock hook so the scooter reaches the bay deterministically.
import { spawn, spawnSync } from 'node:child_process';

export const SEED = 448778; // A truck, then a flood: the route used by tests/browser.spec.ts
const FRAME_EVERY = 6;

export async function startServer() {
  if (process.env.BASE_URL) return { url: process.env.BASE_URL, stop() {} };
  const shell = process.platform === 'win32';
  if (!process.env.SKIP_BUILD) {
    const build = spawnSync('npm', ['run', 'build'], { stdio: 'inherit', shell });
    if (build.status !== 0) throw new Error('npm run build failed');
  }
  const child = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'ignore', shell });
  const url = 'http://localhost:4173';
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  return { url, stop() { if (shell) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']); else child.kill(); } };
}

export async function openGame(browser, url, options = {}) {
  const context = await browser.newContext({ reducedMotion: 'no-preference', ...options });
  const page = await context.newPage();
  await page.addInitScript((seed) => { Math.random = () => seed / 2 ** 32; }, SEED);
  await page.goto(url + '/?manualClock');
  await page.getByRole('radio', { name: 'Retro' }).check();
  return { context, page };
}

// Steps the simulation and draws a frame every few steps. Returns the hook's state object.
export function run(page, steps, steer = 0) {
  return page.evaluate(async ([steps, steer, every]) => {
    const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
    let state = window.stepSimulation(0, steer);
    for (let n = 1; n <= steps; n++) {
      state = window.stepSimulation(1, steer);
      if (n % every === 0) await frame();
    }
    await frame();
    return state;
  }, [steps, steer, FRAME_EVERY]);
}

export function advanceTo(page, distance, steer = 0) {
  return page.evaluate(async ([target, steer, every]) => {
    const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
    let state = window.stepSimulation(0, steer);
    for (let n = 1; state.section === 0 && state.distance < target && state.phase !== 'timeout'; n++) {
      state = window.stepSimulation(1, steer);
      if (n % every === 0) await frame();
    }
    return state;
  }, [distance, steer, FRAME_EVERY]);
}

export function lineUp(page) {
  return page.evaluate(async (every) => {
    const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
    let state = window.stepSimulation(0, 0);
    for (let n = 1; state.phase !== 'delivery' && state.phase !== 'timeout' && state.distance < 1000; n++) {
      const gap = state.bayOffset - state.offset;
      state = window.stepSimulation(1, Math.abs(gap) > 0.6 ? Math.sign(gap) : 0);
      if (n % every === 0) await frame();
    }
    await frame();
    return state;
  }, FRAME_EVERY);
}

export async function startShift(page) {
  await page.getByRole('button', { name: 'Start delivery' }).click();
  await run(page, 152); // countdown
}

// Drives to the middle of the approach (play) or all the way into the delivery phase.
export async function driveTo(page, where) {
  if (where === 'play') return advanceTo(page, 700);
  await advanceTo(page, 478);
  await advanceTo(page, 490, -1);
  await advanceTo(page, 510);
  await advanceTo(page, 530, 1);
  await advanceTo(page, 905);
  return lineUp(page);
}
