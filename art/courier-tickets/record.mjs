// Records the Courier Ticket clips at normal speed: `node art/courier-tickets/record.mjs <url> <out folder> [clip ...]`.
// Needs a server with the current build (`npx vite preview --port 4181`), Playwright Chromium and ffmpeg. The ride is
// the recorded truck route. Frames are stepped, two 60 Hz steps each, and the page clock advances by the same amount,
// so the 1.8 s messages last as long as they do in play. CSS animations still run in real time.
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [url = 'http://localhost:4181', folder = 'art/courier-tickets/footage', ...only] = process.argv.slice(2);
const profileKey = 'pizza-panic-shift:profile:v1';
const courses = JSON.parse(readFileSync(new URL('../../tests/fixtures/courses/truck-flood-placed.json', import.meta.url), 'utf8'));
const LANDSCAPE = { width: 1280, height: 720 }, PORTRAIT = { width: 390, height: 844 };
const wear = (rank, jacket, helmet = 'plain', paint = 'red') => ({
  balance: 0, equipped: paint, gear: { jacket: { equipped: jacket }, helmet: { equipped: helmet } },
  tickets: { rank, progress: {}, done: [] },
});
// `from` and `to` are course metres. `to` undefined: ride into the bay and through the delivery.
const CLIPS = {
  ticket: { profile: { tickets: { rank: 2, progress: { 'deliver-3-total': 2 }, done: [] } }, from: 780, size: LANDSCAPE },
  'rank-up': { profile: { tickets: { rank: 0, progress: {}, done: ['near-3', 'jumps-3'] } }, from: 780, size: PORTRAIT, after: true },
  flame: { profile: wear(5, 'flame'), from: 330, to: 560, size: LANDSCAPE },
  bolt: { profile: wear(5, 'bolt'), from: 330, to: 560, size: LANDSCAPE },
  crown: { profile: wear(5, 'crown'), from: 330, to: 560, size: LANDSCAPE },
  full: { profile: wear(5, 'crown', 'rank3', 'rank5'), from: 780, size: LANDSCAPE },
};

// The GPU, as in playwright.config.ts. Software rendering takes over a second a frame.
const browser = await chromium.launch({ args: process.platform === 'win32'
  ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader'] });
async function record(name) {
  const { profile, from, to, size, after } = CLIPS[name];
  const frames = resolve(folder, `.frames-${name}`);
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const portrait = size.height > size.width;
  const context = await browser.newContext({ viewport: size, isMobile: portrait, hasTouch: portrait });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ courses, key, profile }) => {
    Math.random = () => 448778 / 2 ** 32;
    // Recorded courses keep the profile in session storage.
    Object.assign(window, { courseRecordings: courses });
    sessionStorage.setItem(key, JSON.stringify(profile));
    let ahead = 0, held;
    const real = performance.now.bind(performance);
    performance.now = () => (held ?? real()) + ahead;
    window.holdClock = () => { held = real(); };
    window.tickClock = ms => { ahead += ms; };
  }, { courses, key: profileKey, profile });
  await page.goto(`${url}/?manualClock`);
  await page.locator('#play:enabled').waitFor();
  await page.waitForTimeout(500);
  let count = 0;
  const shoot = () => page.screenshot({ path: join(frames, `${String(count++).padStart(4, '0')}.png`) });
  // Steers like the browser tests do on this route. Returns the state after `steps`.
  const ride = steps => page.evaluate(async steps => {
    window.tickClock(steps * 1000 / 60);
    let state = window.stepSimulation(0, 0);
    for (let i = 0; i < steps; i++) {
      const d = state.distance, gap = state.bayOffset - state.offset;
      const steer = d < 478 ? 0 : d < 490 ? -1 : d < 510 ? 0 : d < 530 ? 1 : d < 905 ? 0 : Math.abs(gap) > 0.6 ? Math.sign(gap) : 0;
      state = window.stepSimulation(1, state.phase === 'run' && state.section === 0 ? steer : 0);
    }
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return state;
  }, steps);
  await page.locator('#play').click();
  await page.evaluate(() => window.holdClock());
  let state = await ride(152);
  while (state.distance < from) state = await ride(state.distance < from - 60 ? 30 : 2);
  let beat = 0;
  while (to ? state.distance < to : beat < 80) {
    state = await ride(2);
    await shoot();
    if (state.phase !== 'run' || beat) beat++;
    if (state.phase === 'timeout') throw new Error(`${name}: the ride timed out`);
  }
  if (after) {
    // Labelled in the caption: the rest of the shift is skipped, then the results and the garage at reading pace.
    for (let n = 0; n < 400 && state.phase !== 'timeout'; n++) state = await ride(20);
    const hold = async seconds => { for (let i = 0; i < seconds * 30; i++) { await ride(2); await shoot(); } };
    await hold(2.5);
    await page.locator('#open-garage').click();
    await hold(1.5);
    await page.locator('#purchase').click();
    await hold(1.5);
  }
  await context.close();
  const out = resolve(folder, `${name}.mp4`);
  const ffmpeg = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(frames, '%04d.png'),
    '-c:v', 'libx264', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { encoding: 'utf8' });
  if (ffmpeg.status !== 0) throw new Error(ffmpeg.stderr);
  if (!process.env.KEEP_FRAMES) rmSync(frames, { recursive: true, force: true });
  console.log(name, count, 'frames', errors.length ? errors : 'no page errors');
}
const names = only.length ? only : Object.keys(CLIPS);
// Three at a time keeps the GPU responsive.
await Promise.all([0, 1, 2].map(async lane => {
  for (let i = lane; i < names.length; i += 3) await record(names[i]);
}));
await browser.close();
