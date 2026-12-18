// Layout matrix (plan step 11). Saves screenshots under test-results/layout/ for human review of overlap between
// the tips plate, callouts, the score plates and the customer, in play and during the delivery beat.
//   node scripts/layout-matrix.mjs            builds, serves the production bundle on :4173 and captures
//   BASE_URL=http://localhost:4173 node scripts/layout-matrix.mjs     reuse a running server
//   SKIP_BUILD=1 ...                          reuse dist/
// Beat shots are taken at the throw, the catch, mid-tally, and just before control returns, using the frozen
// BEAT_* constants. Output files: <size>-<phase>[-<beat moment>].png plus overlaps.json (automatic bounding-box
// overlap report for the HUD plates, which is a hint for the reviewer, not a verdict).
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { BEAT_CATCH, BEAT_THROW, BEAT_TALLY_END, DELIVERY_CUT } from '../src/game.ts';
import { openGame, run, driveTo, startServer, startShift } from './delivery-lib.mjs';

const SIZES = [
  { name: '360x640', width: 360, height: 640 },
  { name: '390x844', width: 390, height: 844 },
  { name: '820x1180', width: 820, height: 1180 },
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '900x420-short-landscape', width: 900, height: 420 },
];
const out = 'test-results/layout';
const STEP = 1 / 60;
const HUD = ['#tips-plate', '.score-plate', '#callout', '#route', '#delivery-tally'];

async function boxes(page) {
  return page.evaluate((selectors) => {
    const result = {};
    for (const selector of selectors) {
      const node = document.querySelector(selector);
      if (!node) { result[selector] = null; continue; }
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      result[selector] = style.display === 'none' || node.hidden || !rect.width ? null
        : { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    }
    return result;
  }, HUD);
}

function overlaps(map) {
  const names = Object.keys(map).filter(name => map[name]);
  const found = [];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const a = map[names[i]]; const b = map[names[j]];
      if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) {
        found.push([names[i], names[j]]);
      }
    }
  }
  return found;
}

await mkdir(out, { recursive: true });
const server = await startServer();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const report = {};
try {
  for (const size of SIZES) {
    const { context, page } = await openGame(browser, server.url, {
      viewport: { width: size.width, height: size.height }, hasTouch: size.width < 900,
    });
    const shot = async (label) => {
      await page.screenshot({ path: `${out}/${size.name}-${label}.png` });
      const map = await boxes(page);
      report[`${size.name}-${label}`] = { boxes: map, overlaps: overlaps(map) };
    };
    await startShift(page);
    await driveTo(page, 'play');
    await shot('play');
    const arrived = await driveTo(page, 'delivery');
    if (arrived.phase !== 'delivery') { report[`${size.name}-beat`] = { error: `never reached delivery: ${arrived.phase}` }; await context.close(); continue; }
    let elapsed = 0;
    for (const [label, at] of [['throw', BEAT_THROW], ['catch', BEAT_CATCH + 0.05],
      ['mid-tally', (BEAT_CATCH + BEAT_TALLY_END) / 2], ['tally-done', BEAT_TALLY_END + 0.1], ['before-control', DELIVERY_CUT - 0.1]]) {
      const steps = Math.max(0, Math.round((at - elapsed) / STEP));
      await run(page, steps);
      elapsed += steps * STEP;
      await shot(`beat-${label}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.stop();
}
await writeFile(`${out}/overlaps.json`, JSON.stringify(report, null, 2));
const flagged = Object.entries(report).filter(([, value]) => value.overlaps?.length);
console.log(`Saved ${Object.keys(report).length} views under ${out}/. HUD box overlaps flagged in ${flagged.length}:`);
for (const [name, value] of flagged) console.log(' ', name, JSON.stringify(value.overlaps));
console.log('Review the customer position in the beat-* images by eye: it is a 3D mesh, not a DOM box.');
