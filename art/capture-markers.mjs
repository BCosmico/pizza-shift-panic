// Rebuild the Oven Rush and delivery clips with node art/capture-markers.mjs.
// Only the capture build gets a staged starting point and fixed-step frame control.
import { build } from 'vite';
import { chromium } from 'playwright';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const out = join(tmpdir(), 'pizza-pad-preview');
const harness = `
  const { start: initialDistance, steerFrom, steerTo, direction = 1, time, offset, fixed } = window.capture;
  Object.assign(run, { phase: 'run', distance: initialDistance, offset, elapsed: time, totalTime: time,
    speed: 32, score: 1050, charge: 0 });
  window.tick = (frames) => {
    if (fixed) run.totalTime += frames / 60;
    else for (let i = 0; i < frames; i++) {
      const steer = run.distance >= steerFrom && run.distance < steerTo ? direction : 0;
      // Skip warnings for encounters before the staged start.
      step(run, { steer }, cue => { if (cue === 'pad' || cue === 'deliver') emit(cue); });
    }
    showPhase();
    renderHud();
    world.draw(run, 1 / 30);
    return { pads: run.usedPads.size, deliveries: run.deliveries, hits: run.hits };
  };
`;
await build({
  logLevel: 'error',
  build: { outDir: join(out, 'dist'), emptyOutDir: false },
  plugins: [{
    name: 'capture-markers', enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/src/world.ts')) return code.replace('sprites.draw();', `
        if (window.capture.fixed === 'pad') {
          const cx = center(700) + active.course.pads.find(p => p.distance === 700).offset;
          camera.position.set(cx + 0.45, elevation(700) + 4.8, 694.6);
          camera.setTarget(new Vector3(cx, elevation(700), 699.5));
          camera.fov = 0.72;
        }
        sprites.draw();`);
      if (id.endsWith('/src/main.ts')) {
        const loop = code.indexOf('  world.engine.runRenderLoop(');
        if (loop < 0) throw new Error('Cannot locate game loop');
        return code.slice(0, loop) + harness + '}\nboot();';
      }
    },
  }],
});

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const pad = { start: 662, steerFrom: 671, steerTo: 684, time: 17, offset: 0 };
const bay = { start: 876, steerFrom: 908, steerTo: 919, time: 23, offset: 0 };
async function record(key, settings, count) {
  const page = await browser.newPage({ viewport: key.startsWith('pad-')
    ? { width: 960, height: 540 } : { width: 1280, height: 720 } });
  page.on('pageerror', console.error);
  await page.addInitScript(config => {
    Math.random = () => (config.seed ?? 4) / 2 ** 32;
    window.capture = config;
  }, settings);
  await page.route('http://game/**', route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ path: join(out, 'dist', path === '/' ? 'index.html' : path) });
  });
  await page.goto('http://game/');
  await page.waitForFunction(() => window.tick !== undefined);
  if (settings.fixed) await page.addStyleTag({ content: 'body * { visibility: hidden } canvas { visibility: visible }' });
  for (let i = 0; i < 24; i++) await page.evaluate(() => window.tick(0));
  let state;
  for (let i = 0; i < count; i++) {
    state = await page.evaluate(n => window.tick(n), i ? 2 : 0);
    await page.screenshot({ path: join(out, key + String(i).padStart(3, '0') + '.png') });
  }
  console.log(key, state);
  await page.close();
  return (...args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30',
    '-t', String(count / 30), '-i', join(out, key + '%03d.png'), ...args]);
}
const video = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-movflags', '+faststart'];
const gif = filter => ['-filter_complex', filter + ',split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=3', '-loop', '0'];
try {
  const alley = await record('pad-alley', { ...pad, seed: 3, start: 354, offset: 10.1,
    steerFrom: 468, steerTo: 500, direction: -1 }, 102);
  alley(...video, 'art/dash-pads/alley.mp4');
  const detail = await record('pad-detail', { ...pad, fixed: 'pad' }, 30);
  detail(...gif('crop=630:400:165:100,scale=480:-2'), 'art/dash-pads/ovenfixed.gif');
  const ride = await record('pad-ride', pad, 63);
  ride(...video, 'art/dash-pads/ovenride.mp4');
  ride(...gif('fps=15,scale=448:-2'), 'art/dash-pads/ovenride.gif');
  const walls = await record('bay-detail', { ...bay, start: 938, offset: 1.75, fixed: 'bay' }, 60);
  walls(...gif('crop=560:314:390:204'), 'art/delivery-zone/walls-fixed.gif');
  const delivery = await record('bay-ride', bay, 216);
  delivery(...video, 'art/delivery-zone/delivery.mp4');
  delivery(...gif('trim=start_frame=39:end_frame=75,crop=640:360:320:190,setpts=4*(PTS-STARTPTS),fps=20'),
    'art/delivery-zone/walls-slow.gif');
} finally {
  await browser.close();
}
