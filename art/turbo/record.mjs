#!/usr/bin/env node
/**
 * Records the stacking turbo at normal speed (30 fps, no sound) from a built game, replaying the rides in scenes.mjs.
 * Usage: node art/turbo/record.mjs --out DIR [--scenes first,chain,super,runout,wipeout,fire,container,ball,hole,freight,planter] [--portrait] [--reduced]
 *        [--sheet] [--dist DIR] [--port 4188]
 * Needs `npm run build` first. Scenes are recorded in parallel, one page each. --sheet adds a contact sheet, 10 frames
 * a second, for checking details; judge the motion from the clip.
 */
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { findScene } from './scenes.mjs';

// The first ride each scene is found in, so a recording does not search again. A rule change searches on from there.
const FROM = { first: 13, chain: 9, super: 0, runout: 0, wipeout: 2, fire: 0, container: 1, ball: 55, hole: 0, freight: 0, planter: 76 };
const args = process.argv.slice(2);
const opt = (name, fallback) => args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback;
const out = resolve(opt('out', '.'));
const portrait = args.includes('--portrait');
const reduced = args.includes('--reduced');
const suffix = (portrait ? '-portrait' : '') + (reduced ? '-reduced' : '');
const port = Number(opt('port', 4188));
const FRAME = 1000 / 60;
const server = await preview({ preview: { port, strictPort: true }, build: { outDir: opt('dist', 'dist') }, logLevel: 'error' });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
mkdirSync(out, { recursive: true });

async function record(name) {
  const scene = findScene(name, FROM[name]);
  if (!scene) throw new Error(`no ride has the ${name} scene`);
  const [from, to] = scene.span;
  const context = await browser.newContext({ viewport: portrait ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    isMobile: portrait, hasTouch: portrait, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  page.on('pageerror', error => { console.error(name, error.message); process.exitCode = 1; });
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.addInitScript(seed => {
    Math.random = () => seed / 2 ** 32;
    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
  }, scene.seed);
  await page.goto(`http://localhost:${port}/?manualClock`);
  await page.locator('#play:enabled').waitFor({ timeout: 30_000 });
  // The scooter model needs real time to load before the clock stops.
  await page.waitForTimeout(1500);
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  await page.locator('#play').click();
  // A key press fades the touch buttons, as for anyone riding with a keyboard.
  if (!portrait) await page.keyboard.press('ArrowLeft');
  // Skip ahead without drawing, then let the camera and the effects settle over the last second.
  const lead = Math.max(0, from - 60);
  for (let tick = 0; tick < lead; tick += 30) {
    await page.evaluate(steers => { for (const steer of steers) window.stepSimulation(1, steer); }, scene.steers.slice(tick, Math.min(lead, tick + 30)));
    await page.clock.runFor(FRAME);
  }
  const frames = resolve(out, `.${name}${suffix}`);
  mkdirSync(frames, { recursive: true });
  let count = 0;
  for (let tick = lead; tick < to; tick++) {
    const boost = await page.evaluate(steer => window.stepSimulation(1, steer).boost, scene.steers[tick]);
    if (Math.abs(boost - scene.log[tick].boost) > 1e-6) throw new Error(`${name}: the page left the planned ride at tick ${tick}`);
    await page.clock.runFor(FRAME);
    // CSS and Web Animations run on real time, so seek them to the frame.
    await page.evaluate(n => {
      const seen = window.__seen ??= new WeakMap();
      for (const animation of document.getAnimations()) {
        if (!seen.has(animation)) seen.set(animation, n);
        animation.pause();
        const at = (n - seen.get(animation)) * 1000 / 60;
        const end = animation.effect?.getComputedTiming().endTime;
        if (Number.isFinite(end) && at >= end) animation.finish();
        else animation.currentTime = at;
      }
    }, tick);
    if (tick >= from && (tick - from) % 2 === 0) {
      await page.screenshot({ path: resolve(frames, `f${String(count++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 88 });
    }
  }
  await context.close();
  const input = ['-y', '-loglevel', 'error', '-framerate', '30', '-i', resolve(frames, 'f%04d.jpg')];
  spawnSync('ffmpeg', [...input, '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', resolve(out, `${name}${suffix}.mp4`)], { stdio: 'inherit' });
  if (args.includes('--sheet')) {
    spawnSync('ffmpeg', [...input, '-vf', `select='not(mod(n\\,3))',scale=${portrait ? 200 : 420}:-1,tile=${portrait ? '10x6' : '5x9'}`, '-frames:v', '1', '-update', '1', resolve(out, `${name}${suffix}.jpg`)], { stdio: 'inherit' });
  }
  if (!args.includes('--keep')) rmSync(frames, { recursive: true, force: true });
  console.log(`${name}${suffix}: seed ${scene.seed}, delivery ${scene.log[from].delivery}, ${scene.log[from].distance} to ${scene.log[to - 1].distance} m, ${((to - from) / 60).toFixed(1)} s`);
}

try { await Promise.all(opt('scenes', Object.keys(FROM).join(',')).split(',').map(record)); }
finally {
  await browser.close();
  await server.close();
}
process.exit();
