#!/usr/bin/env node
/**
 * Records the countdown shots at normal speed (30 fps, no sound) from a built game.
 * Usage: node art/countdown-camera/record.mjs --out DIR [--shots swoop,slam,crane,cuts,retry] [--portrait] [--reduced] [--seed 1] [--port 4187]
 * Needs `npm run build` first. Shots are recorded in parallel, one page each.
 */
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';

const args = process.argv.slice(2);
const opt = (name, fallback) => args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback;
const out = resolve(opt('out', '.'));
const portrait = args.includes('--portrait');
const seed = Number(opt('seed', 1));
const shots = opt('shots', 'swoop,slam,crane,cuts,retry').split(',');
const suffix = portrait ? '-portrait' : '';
const FRAME = 1000 / 60;
const server = await preview({ preview: { port: Number(opt('port', 4187)), strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
mkdirSync(out, { recursive: true });

async function record(shot) {
  const context = await browser.newContext({ viewport: portrait ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    isMobile: portrait, hasTouch: portrait, reducedMotion: args.includes('--reduced') ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  page.on('pageerror', error => { console.error(shot, error.message); process.exitCode = 1; });
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.addInitScript(s => {
    Math.random = () => s / 2 ** 32;
    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
  }, seed);
  await page.goto(`http://localhost:${opt('port', 4187)}/?manualClock&intro=${shot}`);
  await page.getByRole('button', { name: 'Start delivery' }).waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  await page.getByRole('button', { name: 'Start delivery' }).click();
  const tick = async n => {
    await page.evaluate(() => window.stepSimulation(1, 0));
    await page.clock.runFor(FRAME);
    await page.evaluate(n => {
      const seen = window.__seen ??= new WeakMap();
      for (const animation of document.getAnimations()) {
        if (!seen.has(animation)) seen.set(animation, n);
        animation.pause();
        animation.currentTime = (n - seen.get(animation)) * 1000 / 60;
      }
    }, n);
  };
  if (shot === 'retry') {
    for (let n = 0; n < 200; n++) await tick(n);
    await page.keyboard.press('KeyR');
  }
  const frames = resolve(out, `.${shot}${suffix}`);
  mkdirSync(frames, { recursive: true });
  const total = shot === 'retry' ? 120 : 228;
  let count = 0;
  for (let n = 0; n < total; n++) {
    await tick(1000 + n);
    if (n % 2) await page.screenshot({ path: resolve(frames, `f${String(count++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 88 });
  }
  await context.close();
  const input = ['-y', '-loglevel', 'error', '-framerate', '30', '-i', resolve(frames, 'f%04d.jpg')];
  spawnSync('ffmpeg', [...input, '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', resolve(out, `${shot}${suffix}.mp4`)], { stdio: 'inherit' });
  if (args.includes('--sheet')) spawnSync('ffmpeg', [...input, '-vf', `select='not(mod(n\\,4))',scale=${portrait ? 200 : 400}:-1,tile=${portrait ? '10x3' : '5x6'}`, '-frames:v', '1', '-update', '1', resolve(out, `${shot}${suffix}.jpg`)], { stdio: 'inherit' });
  rmSync(frames, { recursive: true, force: true });
}

try { await Promise.all(shots.map(record)); }
finally {
  await browser.close();
  await server.close();
}
process.exit();
