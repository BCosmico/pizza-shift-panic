#!/usr/bin/env node
/**
 * Records one delivery at NORMAL speed for visual-polish review, driving the game with Playwright's fake clock.
 *
 * Unlike scripts/record-delivery.mjs (frame-stepped with the browser's real frame delta), this installs `page.clock`
 * before load and advances it exactly 1000/60 ms per 60 Hz step, so render-time effects (speed-line ramps, FOV
 * smoothing, suspension, dust, litter) run at game speed. CSS/Web animations (speed-line drift, the 140 ms near-miss
 * streak) follow the document timeline, not the fake clock, so each one is paused and its currentTime is set from the
 * stepped tick count. Screenshots are taken every other tick and encoded at 30 fps. No audio track.
 *
 * Usage:
 *   node scripts/record-polish.mjs --seed 1 --delivery 1 --viewport landscape --out clip.mp4 [--port 4186]
 *     --viewport landscape (1280x720) | portrait (390x844, touch) | WxH
 *     --reducedMotion        emulate prefers-reduced-motion: reduce
 *     --impactPause          add ?impactPause (ignored by ?manualClock; recorded only for completeness)
 *     --from <tick> --to <tick>   clip window in ticks since the start of that course (default: whole course)
 *     --list                 print the cue timeline of the chosen delivery and exit
 *     --no-build             serve the existing dist/
 * Writes <out> and <out>.json (cue timeline in clip time).
 */
import { chromium } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};
const seed = Number(opt('seed', 1));
const delivery = Number(opt('delivery', 1));
const viewportName = opt('viewport', 'landscape');
const reducedMotion = flag('reducedMotion');
const sizes = { landscape: { width: 1280, height: 720 }, portrait: { width: 390, height: 844 } };
let viewport = sizes[viewportName];
if (!viewport) {
  const m = /^(\d+)x(\d+)$/.exec(viewportName);
  if (!m) throw new Error(`Unknown viewport ${viewportName}`);
  viewport = { width: Number(m[1]), height: Number(m[2]) };
}
const out = resolve(opt('out', `record-${seed}-d${delivery}-${viewportName}.mp4`));
const PORT = Number(opt('port', 4186));

const { createRun, step } = await import('../src/game.ts');
const { clamp, collapseTarget } = await import('../src/stage.ts');

/** Same autopilot as record-delivery.mjs; returns steering for every tick plus the cue timeline. */
function plan() {
  const run = createRun('countdown', seed);
  const steers = [];
  const cues = [];
  let sectionStart = 0, sectionEnd = -1;
  for (let n = 0; n < 60 * 60 * (delivery + 1); n++) {
    const ramp = run.course.truck?.ramp;
    const rampTarget = ramp && run.distance > ramp.lip - 50 && run.distance < ramp.lip ? ramp.offset : undefined;
    const jump = run.course.jumps.delivery;
    const target = run.distance > 900
      ? (jump && run.distance < jump.landing ? jump.offset : run.course.deliveryOffset)
      : collapseTarget(run.course, run.distance)?.offset ?? rampTarget ?? 0;
    const steer = run.phase === 'run' && run.deliveries <= run.section ? clamp((target - run.offset) * 1.4, -1, 1) : 0;
    steers.push(steer);
    const before = run.section;
    const tick = steers.length;
    step(run, { steer }, (cue, award) => cues.push({ tick, cue, section: run.section, points: award?.points, side: run.nearMiss?.side }));
    if (run.phase === 'timeout') throw new Error(`seed ${seed}: timed out in delivery ${run.section + 1}`);
    if (run.section > before && run.section === delivery - 1) sectionStart = steers.length;
    if (run.section > before && run.section === delivery) sectionEnd = steers.length;
    if (sectionEnd >= 0 && steers.length - sectionEnd >= 90) break;
  }
  if (sectionEnd < 0) throw new Error(`seed ${seed}: delivery ${delivery} never completed`);
  return { steers, cues, sectionStart, sectionEnd };
}
const { steers, cues, sectionStart, sectionEnd } = plan();
const from = sectionStart + Number(opt('from', 0));
const to = Math.min(steers.length, opt('to') ? sectionStart + Number(opt('to')) : sectionEnd + 60);
const timeline = cues.filter((c) => c.tick > from && c.tick <= to).map((c) => ({ ...c, clipTick: c.tick - from, clipSeconds: +((c.tick - from) / 60).toFixed(2) }));
if (flag('list')) {
  console.log(JSON.stringify({ seed, delivery, sectionStart, sectionEnd, from, to, timeline }, null, 1));
  process.exit(0);
}

mkdirSync(dirname(out), { recursive: true });
let server;
if (!flag('no-build') || !existsSync('dist')) {
  const build = spawnSync('npm run build', { shell: true, stdio: 'inherit' });
  if (build.status !== 0) throw new Error('build failed');
}
server = spawn(`npx vite preview --port ${PORT} --strictPort`, { shell: true, stdio: 'ignore' });
const base = `http://localhost:${PORT}`;
for (let i = 0; i < 60; i++) {
  try { if ((await fetch(base)).ok) break; } catch { /* not up yet */ }
  await new Promise((r) => setTimeout(r, 500));
}

const tmp = resolve(dirname(out), `.tmp-${Date.now()}`);
mkdirSync(tmp, { recursive: true });
const portrait = viewport.height > viewport.width;
const FRAME_MS = 1000 / 60;
let browser;
const errors = [];
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({
    viewport, reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
    isMobile: portrait, hasTouch: portrait, deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.addInitScript((s) => { Math.random = () => s / 2 ** 32; }, seed);
  await page.goto(`${base}/?manualClock${flag('impactPause') ? '&impactPause' : ''}`);
  await page.locator('#play:enabled').waitFor({ timeout: 30_000 });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:30Z'));
  await page.locator('#play').click({ timeout: 15_000 });
  for (let i = 0; i < 5; i++) await page.clock.runFor(FRAME_MS);

  // Drive every document animation from the stepped tick count (they otherwise run on wall-clock time).
  await page.evaluate(() => {
    const seen = new WeakMap();
    window.__driveAnimations = (tick) => {
      for (const animation of document.getAnimations()) {
        if (!seen.has(animation)) seen.set(animation, tick);
        animation.pause();
        animation.currentTime = (tick - seen.get(animation)) * (1000 / 60);
      }
    };
  });
  const tickOnce = async (n, steer) => {
    await page.evaluate((s) => window.stepSimulation(1, s), steer);
    await page.clock.runFor(FRAME_MS);
    await page.evaluate((t) => window.__driveAnimations(t), n);
  };

  // Unrecorded lead-in: run the earlier courses with rendering so the effect state matches a real ride.
  const lead = Math.max(0, from - 120);
  await page.evaluate((list) => { for (const s of list) window.stepSimulation(1, s); }, steers.slice(0, lead));
  for (let n = lead; n < from; n++) await tickOnce(n, steers[n]);

  let frames = 0;
  const pad = (v) => String(v).padStart(5, '0');
  for (let n = from; n < to; n++) {
    await tickOnce(n, steers[n]);
    if ((n - from) % 2 === 1) await page.screenshot({ path: resolve(tmp, `f${pad(frames++)}.jpg`), type: 'jpeg', quality: 88 });
  }
  const state = await page.evaluate(() => window.stepSimulation(0, 0));
  await context.close();

  const encode = (crf) => spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', resolve(tmp, 'f%05d.jpg'), '-c:v', 'libx264', '-crf', String(crf), '-preset', 'slow', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', out], { stdio: 'inherit' });
  let crf = 26;
  encode(crf);
  while (statSync(out).size > 6 * 1024 * 1024 && crf < 40) encode(crf += 3);
  const info = { out, sizeKB: Math.round(statSync(out).size / 1024), crf, frames, seconds: +(frames / 30).toFixed(2), seed, delivery, viewport, reducedMotion, from, to, finalPhase: state.phase, finalSection: state.section, pageErrors: errors, timeline };
  writeFileSync(`${out}.json`, JSON.stringify(info, null, 1));
  console.log(JSON.stringify({ ...info, timeline: undefined }));
  if (state.phase === 'timeout') process.exitCode = 1;
} finally {
  await browser?.close();
  server?.kill();
  if (process.platform === 'win32') spawnSync(`taskkill /pid ${server.pid} /T /F`, { shell: true, stdio: 'ignore' });
  rmSync(tmp, { recursive: true, force: true });
}
