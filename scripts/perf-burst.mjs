// Frame budget with a 50-coin burst and the customer on screen (plan step 13). Prepared before the merge; run after.
//   node scripts/perf-burst.mjs            builds, serves :4173, runs Chromium with 4x CPU throttling on a phone viewport
//   BASE_URL=... / SKIP_BUILD=1 / CPU_RATE=6 / RUNS=3 are optional.
// Frames are timed with requestAnimationFrame deltas, one simulation step per frame (real-time pacing, the
// manual clock only fixes the route). The session report (src/session.ts) is read through the same "Save session
// report" download the Garage menu offers. It only counts frames while the phase is 'run', so the beat itself is
// measured from the rAF deltas; the report supplies the run-phase fps and slow-frame count for comparison.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { driveTo, openGame, run, startServer, startShift } from './delivery-lib.mjs';

const rate = Number(process.env.CPU_RATE ?? 4);
const runs = Number(process.env.RUNS ?? 1);

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
};
const summary = (label, values) => ({
  label, frames: values.length, p50: +percentile(values, 0.5).toFixed(1), p95: +percentile(values, 0.95).toFixed(1),
  max: +Math.max(...values).toFixed(1), over34: values.filter(ms => ms > 34).length,
});

// One simulation step per animation frame, recording the real time between frames.
function timedFrames(page, steps) {
  return page.evaluate(async (steps) => {
    const deltas = [];
    let last = await new Promise(resolve => requestAnimationFrame(resolve));
    const states = [];
    for (let n = 0; n < steps; n++) {
      const s = window.stepSimulation(1, 0);
      const now = await new Promise(resolve => requestAnimationFrame(resolve));
      deltas.push(now - last);
      last = now;
      states.push({ phase: s.phase, live: s.coinsLive, queued: s.coinsQueued, burst: s.lastBurstCoins });
    }
    return { deltas, states };
  }, steps);
}

async function once(browser, url) {
  const { context, page } = await openGame(browser, url, {
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await startShift(page);
  await driveTo(page, 'play');
  const approach = await timedFrames(page, 120);
  const arrived = await driveTo(page, 'delivery');
  if (arrived.phase !== 'delivery') throw new Error('never reached delivery: ' + arrived.phase);
  const beat = await timedFrames(page, 200); // a little past the beat so the burst and handoff are both covered
  const peak = Math.max(...beat.states.map(s => s.live));
  const burst = Math.max(...beat.states.map(s => s.burst));
  const download = page.waitForEvent('download');
  await page.evaluate(() => document.querySelector('#report')?.click());
  const file = await (await download).createReadStream();
  const chunks = [];
  for await (const chunk of file) chunks.push(chunk);
  const report = JSON.parse(Buffer.concat(chunks).toString());
  await context.close();
  return { approach: summary('approach (no burst)', approach.deltas), beat: summary('delivery beat (burst + customer)', beat.deltas),
    peakCoinsLive: peak, lastBurstCoins: burst,
    session: { frames: report.frames, slowFrames: report.slowFrames, fps: report.fps } };
}

const server = await startServer();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const results = [];
try {
  for (let n = 0; n < runs; n++) results.push(await once(browser, server.url));
} finally {
  await browser.close();
  server.stop();
}
await mkdir('test-results', { recursive: true });
await writeFile('test-results/perf-burst.json', JSON.stringify({ cpuThrottle: rate, results }, null, 2));
for (const [index, result] of results.entries()) {
  console.log(`Run ${index + 1}, CPU ${rate}x, 390x844 @2x. Burst coins ${result.lastBurstCoins}, peak live ${result.peakCoinsLive}.`);
  for (const row of [result.approach, result.beat]) {
    console.log(`  ${row.label}: ${row.frames} frames, p50 ${row.p50} ms, p95 ${row.p95} ms, max ${row.max} ms, >34 ms: ${row.over34}`);
  }
  console.log('  session report:', JSON.stringify(result.session));
  if (result.lastBurstCoins < 50) console.log('  WARNING: the burst was smaller than 50 coins, so this is not the worst case.');
  const regression = result.beat.p95 - result.approach.p95;
  console.log(`  beat p95 minus approach p95: ${regression.toFixed(1)} ms (evidence for the P7 row; judge against the v0.25.0 baseline)`);
}
