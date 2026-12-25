// Captures the live title scene beside today's menu background, with its cost.
// node art/menu-concepts/capture.mjs --out DIR [--sizes 390x680@2,1280x720@1.5] [--modes sharp,retro]
//   [--time 1] [--leave 0.2] [--paint ID] [--rider ID] [--helmet ID] [--jacket ID] [--box ID] [--menu 0] [--seed 12345]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const { values } = parseArgs({ options: {
  out: { type: 'string' }, sizes: { type: 'string', default: '390x680@2,1280x720@1.5' },
  modes: { type: 'string', default: 'sharp,retro' }, time: { type: 'string', default: '1' }, leave: { type: 'string' },
  paint: { type: 'string', default: '' }, rider: { type: 'string', default: '' }, helmet: { type: 'string', default: '' }, jacket: { type: 'string', default: '' },
  box: { type: 'string', default: '' }, menu: { type: 'string', default: '1' }, seed: { type: 'string', default: '12345' },
} });
if (!values.out) throw new Error('Pass --out DIR');
const out = resolve(values.out);
mkdirSync(out, { recursive: true });

const port = 4391;
const server = await createServer({ root: fileURLToPath(new URL('../..', import.meta.url)), logLevel: 'error',
  server: { host: 'localhost', port, strictPort: true, hmr: false } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const shell = '<!doctype html><style>html,body{margin:0;height:100%;background:#000}canvas{display:block;width:100vw;height:100vh;image-rendering:pixelated}</style><canvas></canvas>';

async function capture(size, mode) {
  const [, width, height, scale] = size.match(/^(\d+)x(\d+)(?:@([\d.]+))?$/);
  const context = await browser.newContext({ viewport: { width: +width, height: +height }, deviceScaleFactor: +(scale ?? 1) });
  const page = await context.newPage();
  page.on('pageerror', error => { throw error; });
  page.on('console', message => { if (message.type() === 'error') console.log(message.text()); });
  await page.route('**/__title', route => route.fulfill({ contentType: 'text/html', body: shell }));
  await page.goto(`http://localhost:${port}/__title`);
  await page.evaluate(async ({ mode, options }) => {
    const [{ createWorld }, { createRun }, { titlePose }] = await Promise.all(
      ['/src/world.ts', '/src/game.ts', '/src/title-scene.ts'].map(path => import(path)));
    const run = createRun('menu', +options.seed);
    const world = await createWorld(document.querySelector('canvas'), run.course);
    world.setGraphicsMode(mode);
    world.paint({ paint: options.paint, rider: options.rider, helmet: options.helmet, jacket: options.jacket, box: options.box, outfit: 'own', flame: 'orange', garage: false });
    window.title = { world, run, pose: titlePose(+options.time, false), leave: options.leave === undefined ? undefined : +options.leave };
  }, { mode, options: values });
  const measure = title => page.evaluate(async title => {
    const { world, run, pose, leave } = window.title;
    const engine = world.engine, gl = engine._gl, pixel = new Uint8Array(4);
    const frame = () => new Promise(requestAnimationFrame);
    const draw = () => {
      world.setTitle(title ? { pose, leave } : undefined);
      world.draw(run, 1);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    };
    const start = performance.now();
    draw();
    const first = performance.now() - start;
    // Meshes are skipped while their shaders compile.
    while (performance.now() - start < 1500) { await frame(); draw(); }
    const times = [];
    let calls = 0;
    for (let i = 0; i < 60; i++) {
      await frame();
      engine._drawCalls.fetchNewFrame();
      const from = performance.now();
      draw();
      times.push(performance.now() - from);
      calls = engine._drawCalls.current;
    }
    times.sort((a, b) => a - b);
    return { calls, meshes: engine.scenes[0].getActiveMeshes().length, ms: +times[30].toFixed(2), first: +first.toFixed(0),
      pixels: `${engine.getRenderWidth()}x${engine.getRenderHeight()}` };
  }, title);
  const name = `${width}x${height}-${mode}`;
  const report = async (label, title) => {
    const stats = await measure(title);
    await page.screenshot({ path: resolve(out, `${label}-${name}.png`) });
    console.log(`${label.padEnd(5)} ${name.padEnd(15)} ${stats.pixels.padEnd(9)} draw calls ${stats.calls}, active meshes ${stats.meshes}, `
      + `median frame ${stats.ms} ms, first ${stats.first} ms`);
  };
  if (values.menu !== '0') await report('menu', false);
  await report('title', true);
  await context.close();
}

try {
  // One at a time, so the frame times do not include a neighbour's GPU work.
  for (const size of values.sizes.split(',')) for (const mode of values.modes.split(',')) await capture(size, mode);
} finally {
  await browser.close();
  await server.close();
}
