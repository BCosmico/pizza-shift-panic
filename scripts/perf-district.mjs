// Frame timing for delivery 1 on two seeds, for example a Downtown and a Night Market seed with the same mega event
// and sky bucket. Phone viewport, 4x CPU throttle, one simulation step per animation frame from 0 to 900 m, 3 runs each.
// Usage: node scripts/perf-district.mjs <url of a running preview> <seed> [<seed> ...]
import { chromium } from '@playwright/test';
const [url, ...seeds] = process.argv.slice(2);
const runs = 3;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const out = {};
for (const seed of seeds) {
  out[seed] = [];
  for (let r = 0; r < runs; r++) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.addInitScript((s) => { Math.random = () => s / 2 ** 32; }, Number(seed));
    await page.goto(url + '/?manualClock');
    await page.getByRole('radio', { name: 'Retro' }).check().catch(() => {});
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.getByRole('button', { name: 'Start delivery' }).click();
    const res = await page.evaluate(async () => {
      const frame = () => new Promise(r => requestAnimationFrame(r));
      for (let n = 0; n < 152; n++) window.stepSimulation(1, 0);
      let last = await frame(); const deltas = []; let s = window.stepSimulation(0, 0);
      while (s.distance < 900 && s.section === 0 && s.phase === 'run') {
        s = window.stepSimulation(1, 0); const now = await frame(); deltas.push(now - last); last = now;
      }
      return { deltas, district: document.body.innerText.includes('Night Market') };
    });
    const d = res.deltas.slice(30);
    const sorted = [...d].sort((a, b) => a - b);
    out[seed].push({ frames: d.length, over34pct: +(100 * d.filter(x => x > 34).length / d.length).toFixed(2), p50: +sorted[Math.floor(d.length / 2)].toFixed(1), p95: +sorted[Math.floor(d.length * .95)].toFixed(1) });
    await context.close();
  }
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
