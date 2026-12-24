#!/usr/bin/env node
/**
 * Records the title screen at normal speed (30 fps, no sound) from a built game.
 * Usage: node art/menu-concepts/record.mjs --out DIR [--clips idle,deliver,return] [--sizes phone,desktop] [--intro swoop] [--reduced] [--sheet] [--port 4188]
 * Needs `npm run build` first. Clips are recorded in parallel, one page each. --sheet also saves the frames as one image.
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';

const args = process.argv.slice(2);
const opt = (name, fallback) => args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback;
const out = resolve(opt('out', '.'));
const port = Number(opt('port', 4188));
const reduced = args.includes('--reduced');
const FRAME = 1000 / 60;
const sizes = { phone: { width: 390, height: 680 }, desktop: { width: 1280, height: 720 } };
const lengths = { idle: 13, deliver: 3.6, return: 3 };
const ffmpeg = list => new Promise((done, fail) => spawn('ffmpeg', ['-y', '-loglevel', 'error', ...list], { stdio: 'inherit' })
  .on('exit', code => code ? fail(new Error(`ffmpeg ${code}`)) : done()));

async function record(clip, size) {
  const name = `${clip}-${size}${reduced ? '-reduced' : ''}`;
  const context = await browser.newContext({ viewport: sizes[size], isMobile: size === 'phone', hasTouch: size === 'phone',
    reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  page.on('pageerror', error => { console.error(name, error.message); process.exitCode = 1; });
  await page.clock.install({ time: new Date('2026-01-01T18:59:00Z') });
  await page.addInitScript(() => {
    Math.random = () => 1 / 2 ** 32;
    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
  });
  await page.goto(`http://localhost:${port}/?manualClock&intro=${opt('intro', 'swoop')}`);
  await page.locator('#play:enabled').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.clock.pauseAt(new Date('2026-01-01T19:00:00Z'));
  let stepped = 0;
  const tick = async sim => {
    if (sim) await page.evaluate(() => window.stepSimulation(1, 0));
    await page.clock.runFor(FRAME);
    // CSS animations do not follow the paused clock, so each is placed by hand.
    await page.evaluate(now => {
      const seen = window.__seen ??= new WeakMap();
      for (const animation of document.getAnimations()) {
        if (!seen.has(animation)) seen.set(animation, now);
        animation.pause();
        animation.currentTime = now - seen.get(animation);
      }
    }, stepped++ * FRAME);
  };
  if (clip === 'return') {
    await page.locator('#play').click();
    while (await page.evaluate(() => window.stepSimulation(30, 0).phase) !== 'timeout');
    for (let n = 0; n < 6; n++) await tick(false);
  }
  const frames = resolve(out, `.${name}`);
  mkdirSync(frames, { recursive: true });
  const total = lengths[clip] * 60;
  let count = 0;
  let riding = false;
  for (let n = 0; n < total; n++) {
    if (n === 36 && clip === 'deliver') { await page.locator('#play').click(); riding = true; }
    if (n === 36 && clip === 'return') await page.locator('#home-button').click();
    await tick(riding);
    if (n % 2) await page.screenshot({ path: resolve(frames, `f${String(count++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 88 });
  }
  await context.close();
  const input = ['-framerate', '30', '-i', resolve(frames, 'f%04d.jpg')];
  await ffmpeg([...input, '-c:v', 'libx264', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', resolve(out, `${name}.mp4`)]);
  if (args.includes('--sheet')) {
    const every = clip === 'deliver' ? 2 : 6;
    await ffmpeg([...input, '-vf', `select='not(mod(n\\,${every}))',scale=${size === 'phone' ? 170 : 340}:-1,tile=${size === 'phone' ? '10x3' : '5x6'}`, '-frames:v', '1', '-update', '1', resolve(out, `${name}.jpg`)]);
  }
  rmSync(frames, { recursive: true, force: true });
}

mkdirSync(out, { recursive: true });
const server = await preview({ preview: { port, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  await Promise.all(opt('clips', 'idle,deliver,return').split(',').flatMap(clip =>
    opt('sizes', 'phone,desktop').split(',').map(size => record(clip, size))));
} finally {
  await browser.close();
  await server.close();
}
process.exit();
