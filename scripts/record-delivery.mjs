#!/usr/bin/env node
/**
 * Records one delivery at NORMAL speed from the player's viewpoint, as a small H.264 mp4.
 *
 * Usage:
 *   node scripts/record-delivery.mjs --seed 1 --delivery 1 --viewport landscape --out art/delivery/baseline/seed-1-d1-landscape.mp4
 *     --seed <n>         shift seed (default 1)
 *     --delivery <n>     delivery to record, 1 = first course (default 1). Earlier deliveries are driven unrecorded
 *                        (the same autopilot, from the start), so the clip starts at that course's countdown.
 *     --viewport <v>     landscape (1280x720, default) | portrait (390x844, touch UI) | WxH
 *     --out <file.mp4>   output path (default art/delivery/record-<seed>-d<delivery>-<viewport>.mp4)
 *     --reducedMotion    emulate prefers-reduced-motion: reduce
 *     --tail <s>         seconds to keep recording after control returns (default 2)
 *     --port <n>         port for the built-in preview server (default 4179). Parallel worktrees must use different ports:
 *                        a busy port makes the recorder silently serve the other worktree's build.
 *     --url <url>        use a running server (e.g. http://localhost:4173) instead of building and serving dist/
 *     --no-build         with no --url, serve the existing dist/ without rebuilding
 *     --lineUpAt <m>     hold the road centre until this course distance, then line up (a late bay entry)
 *     --from start       start the clip 4 s before the delivery's course begins (connector, then the whole course)
 *                        instead of 5 s before the delivery triggers
 *     --squeezeHit       on a Neon Night Market course, steer into the first stall-squeeze awning
 *     --bus <clear|hit>  on a Beach Boulevard course, take the tour bus's open lane (default) or hold the bus side
 *     --ball <hit|under> on a Beach Boulevard course, steer onto the next beach ball's path while it is low (hit)
 *                        or high (under), otherwise leave balls alone
 *     --sand <cross|avoid> on a Beach Boulevard course, ride through each sand drift or steer around it
 *     --events <a,b>     limit the opening draw to these events (prototype events such as wreckingBall included); the same pool
 *                        is applied to the planner and to the page (?events=)
 *     --crane <clear|hit|center>  on a Wrecking Ball course, follow the guidance (clear, default), steer into the first
 *                        marked half (hit) or hold the road centre (center)
 *     --train <clear|miss>  on a Runaway Train course, jump from the loading ramp (clear, default) or hold the road centre
 *                        into the gate (miss)
 *     --eventAt <m>      start every mega event this far down the course (planner and page, ?eventAt=)
 *     --slices <full|partial|miss>  on a course with a Slice Trail, collect all five, skip two, or drive past the ramp
 *                        On a Cloud Hop course the autopilot also rides the cloud ramp and follows the clouds.
 *     --after <m>        with --until, start the clip when the rider passes this course distance
 *     --until <m>        end the clip once the rider passes this course distance (delivery is not completed)
 *     --look <a=b,...>   ride with garage items equipped, e.g. outfit=ninja,helmet=ninja,box=gift,flame=lime,paint=grape
 *     --mystery          put a Mystery Box on every course that has a spot, and steer to take it. Without it the
 *                        recorder shows no boxes.
 *     --overshoot        deliberately miss the bay (stay in the middle of the road past it) and record through the
 *                        overshoot hint and the miss reset, instead of delivering
 *
 * It plans the route headlessly with the real simulation (an autopilot that follows course targets, bay-jump ramps
 * and the bay, as the unit tests do), then replays that steering in the real game through the ?manualClock hook.
 * Capture is frame-stepped: two 60 Hz steps, then a full-page screenshot, encoded at 30 fps, so the clip plays back at
 * exactly game speed whatever this machine's frame rate and always shows the whole viewport. (Playwright's recordVideo
 * cropped 1280x720 runs to the top-left 800x600 here, which spoiled the first baseline clips.) The clip starts about
 * 5 s before the delivery triggers. There is no audio track. Seeds where the autopilot times out make it fail.
 * Requires Playwright Chromium and ffmpeg on PATH.
 * Output is H.264 crf 30, 30 fps, at most 3 MB (the script re-encodes harder if a clip is larger).
 */
import { chromium } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, renameSync, rmSync, statSync, existsSync } from 'node:fs';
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
const tail = Number(opt('tail', 2));
const overshoot = flag('overshoot');
const mystery = flag('mystery');
const lineUpAt = Number(opt('lineUpAt', '0'));
const fromStart = opt('from', '') === 'start';
const squeezeHit = flag('squeezeHit');
const busMode = opt('bus', 'clear');
const ballMode = opt('ball', '');
const sandMode = opt('sand', '');
const eventsOpt = opt('events', '');
const craneMode = opt('crane', 'clear');
const trainMode = opt('train', 'clear');
const until = Number(opt('until', '0'));
const eventAt = opt('eventAt', '');
const slicesMode = opt('slices', '');
const after = Number(opt('after', '0'));
const sizes = { landscape: { width: 1280, height: 720 }, portrait: { width: 390, height: 844 } };
let viewport = sizes[viewportName];
if (!viewport) {
  const m = /^(\d+)x(\d+)$/.exec(viewportName);
  if (!m) throw new Error(`Unknown viewport ${viewportName}`);
  viewport = { width: Number(m[1]), height: Number(m[2]) };
}
const out = resolve(opt('out', `art/delivery/record-${seed}-d${delivery}-${viewportName}.mp4`));
mkdirSync(dirname(out), { recursive: true });

const PORT = Number(opt('port', 4179));
let server;
let url = opt('url');
if (!url) {
  if (!flag('no-build') || !existsSync('dist')) {
    const build = spawnSync('npm run build', { shell: true, stdio: 'inherit' });
    if (build.status !== 0) throw new Error('build failed');
  }
  server = spawn(`npx vite preview --port ${PORT} --strictPort`, { shell: true, stdio: 'ignore' });
  url = `http://localhost:${PORT}`;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 500));
  }
}

// One folder per run, so several clips can be recorded at once.
const tmp = resolve(`art/delivery/.record-tmp-${process.pid}`);
rmSync(tmp, { recursive: true, force: true });
const browser = await chromium.launch({ args: process.platform === 'win32' && !process.env.E2E_SOFTWARE
  ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader'] });
const portrait = viewport.height > viewport.width;
const context = await browser.newContext({
  viewport, reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
  isMobile: portrait, hasTouch: portrait, deviceScaleFactor: 1,
});
const page = await context.newPage();
const t0 = Date.now();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript((s) => { Math.random = () => s / 2 ** 32; }, seed);
if (opt('look')) {
  const { profileKey } = await import('../src/progression.ts');
  const { catalog } = await import('../src/unlocks.ts');
  const look = Object.fromEntries(opt('look').split(',').map(pair => pair.split('=')));
  for (const [slot, id] of Object.entries(look)) if (!catalog[slot]?.some(item => item.id === id)) throw new Error(`No ${slot} ${id}`);
  const all = slot => catalog[slot].map(item => item.id);
  // Enough of everything earned, so any item counts as owned.
  const profile = {
    owned: all('paint'), equipped: look.paint ?? 'red',
    gear: Object.fromEntries(Object.keys(catalog).filter(slot => slot !== 'paint')
      .map(slot => [slot, { owned: all(slot), equipped: look[slot] ?? all(slot)[0] }])),
    found: Object.keys(catalog).flatMap(slot => all(slot).map(id => `${slot}:${id}`)),
    tickets: { rank: 5, progress: {}, done: [] },
    daily: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`v1-2026-01-${String(i + 1).padStart(2, '0')}`, { score: 1, pizzas: 1, won: false }])),
  };
  // The ?mystery hook keeps to the tab's own save, so the look goes there too.
  await page.addInitScript(([key, value]) => [localStorage, sessionStorage].forEach(store => store.setItem(key, value)),
    [profileKey, JSON.stringify(profile)]);
}
await page.goto(`${url}/?manualClock&mystery=${mystery ? 'on' : 'off'}${eventsOpt ? `&events=${eventsOpt}` : ''}${eventAt ? `&eventAt=${eventAt}` : ''}`);
await page.keyboard.press('KeyG'); // Sharp is the default: this picks Retro.
await page.waitForTimeout(500);

// Plan the route headlessly with the real simulation: the game is deterministic, so the same steering replayed in
// the browser through ?manualClock reproduces it exactly. The autopilot follows the course targets the way the
// unit tests do (collapse, truck ramp, then the bay) and the plan stops a few seconds after control returns.
const { createRun, step } = await import('../src/game.ts');
const { clamp, eventTarget, hazardOffset, beachBallHeight, setEventPool, setEventStart } = await import('../src/stage.ts');
if (eventAt) setEventStart(Number(eventAt));
if (eventsOpt) setEventPool(eventsOpt.split(','));
// Beach Boulevard steering for the clips: the bus lane, a ball to meet low or high, and the sand drifts.
function beachTarget(run) {
  const course = run.course;
  if (course.districtId !== 'beach-boulevard' || run.deliveries > run.section) return;
  const d = run.distance;
  const bus = course.freight?.kind === 'pullout' ? course.freight : undefined;
  if (bus && d > bus.warning - 20 && d < bus.distance + 8) return busMode === 'hit' ? bus.panels[0].side * 4.5 : bus.target;
  if (ballMode) {
    const index = course.hazards.findIndex((h, i) => h.kind === 'beachball' && h.distance > d + 1 && h.distance < d + 45 && !run.passedHazards.has(i));
    if (index >= 0 && run.hazardAges[index] >= 0) {
      const ball = course.hazards[index];
      const age = run.hazardAges[index] + (ball.distance - d) / Math.max(run.speed, 10);
      const height = beachBallHeight(age);
      if (ballMode === 'hit' ? height < 0.95 : height > 1.6) return clamp(hazardOffset(ball, age), -5.5, 5.5);
    }
  }
  if (sandMode) {
    const patch = course.sand.find(p => p.end > d && p.start < d + 30);
    if (patch) {
      const middle = (patch.from + patch.to) / 2;
      if (sandMode === 'cross') return middle;
      // Patches lie against one curb: ride the middle of the clear side.
      const edge = course.roadWidth(d) - 1.2;
      return patch.to > 0 && patch.from > -edge + 1 ? (patch.from - edge) / 2 : (patch.to + edge) / 2;
    }
  }
}
// Wrecking Ball: hit steers into pass 1's marked half, center holds the middle line, clear follows the guidance.
function craneTarget(run) {
  const crane = run.course.crane;
  if (!crane || craneMode === 'clear' || run.deliveries > run.section) return;
  if (craneMode === 'center') return 0;
  if (craneMode === 'hit' && run.distance < crane.passes[0].distance + 8) return crane.passes[0].side * 3.4;
}
// Runaway Train: miss holds the road centre from the event start to the gate.
function trainTarget(run) {
  const train = run.course.train;
  if (train && trainMode === 'miss' && run.distance >= train.start && run.distance < train.recover) return 0;
}
// Thread the roadworks barricades and the underpass piers as tests/order-driver.ts does.
function featureTarget(run) {
  const feature = run.course.approach;
  const d = run.distance;
  if (feature?.kind === 'roadworks' && d > feature.start && d < feature.barricades[1].distance + 4)
    return d < feature.barricades[0].distance + 4 ? -3.2 : 3.2;
  if (feature?.kind === 'underpass' && d > feature.start && d < feature.ramp.lip) return feature.ramp.offset;
}
// Cloud Hop: from the event start to the landing the next cloud decides the line, over anything else; the drop off the
// last cloud needs none.
function cloudTarget(run) {
  const clouds = run.course.clouds;
  if (clouds && run.distance >= clouds.start && run.distance < clouds.landing) return eventTarget(run.course, run.distance)?.offset ?? run.offset;
}
// Slice Trail: ride to the ramp, then to each slice once it is close. partial skips the 2nd and 4th; miss passes
// beside the ramp.
function sliceTarget(run) {
  const trail = run.course.sliceTrail;
  if (!slicesMode || !trail || run.section !== delivery - 1) return;
  const d = run.distance;
  const { ramp, slices } = trail;
  if (d > trail.start - 60 && d < ramp.lip) return slicesMode === 'miss' && d > ramp.lip - 30 ? ramp.offset - Math.sign(ramp.offset) * 4 : ramp.offset;
  if (d < ramp.lip) return;
  const index = slices.findIndex(s => s.distance > d + run.speed * 0.05);
  if (index < 0 || slices[index].distance - d > 35) return;
  const { offset } = slices[index];
  return slicesMode === 'partial' && index % 2 ? offset - Math.sign(offset || 1) * 3 : offset;
}
// --mystery: ride over to the box in time, and hold its line until it is taken.
function mysteryTarget(run) {
  const box = run.course.mystery;
  if (mystery && box && run.mystery !== 'carried' && run.distance > box.distance - 70 && run.distance < box.distance + 2) return box.offset;
}
function plan() {
  let overshootAt = -1;
  const run = createRun('countdown', seed);
  run.mysteryHere = mystery;
  let boxes = 0;
  const steers = [];
  let controlAt = -1;
  let trig = -1;
  let sectionStart = 0;
  let afterAt = -1;
  for (let n = 0; n < 60 * 60 * (delivery + 1); n++) {
    const ramp = run.course.truck?.ramp;
    const rampTarget = ramp && run.distance > ramp.lip - 50 && run.distance < ramp.lip ? ramp.offset : undefined;
    const jump = run.course.jumps.delivery;
    // --overshoot also chases the boost pads: a plain run reaches the miss line too late for the 6 s penalty to leave any clock.
    const padAhead = overshoot ? run.course.pads.find((p, i) => p.distance > run.distance - 5 && p.distance < run.distance + 80 && !run.usedPads.has(i)) : undefined;
    const target = run.distance > 900 ? (overshoot || (lineUpAt && run.distance < lineUpAt) ? 0 : jump && run.distance < jump.landing ? jump.offset : run.course.deliveryOffset)
      : cloudTarget(run) ?? sliceTarget(run) ?? craneTarget(run) ?? trainTarget(run) ?? rampTarget ?? eventTarget(run.course, run.distance)?.offset ?? mysteryTarget(run) ?? featureTarget(run) ?? beachTarget(run) ?? padAhead?.offset ?? 0;
    const squeeze = squeezeHit && run.section === delivery - 1 && run.course.freight?.kind === 'squeeze' ? run.course.freight : undefined;
    const aim = squeeze && run.distance > squeeze.warning + 40 && run.distance < squeeze.panels[0].distance + 2 ? -squeeze.lanes[0].offset : target;
    const steer = run.phase === 'run' && run.deliveries <= run.section ? clamp((aim - run.offset) * 1.4, -1, 1) : 0;
    steers.push(steer);
    const before = run.section;
    const d0 = run.deliveries;
    let missed = false;
    step(run, { steer }, (cue) => {
      if (cue === 'recovery') missed = true;
      if (cue === 'mysteryGrab') boxes++;
      // As the game does: the next course has its own box.
      if (cue === 'deliver') run.mysteryHere = mystery;
    });
    if (after && afterAt < 0 && run.section === delivery - 1 && run.distance >= after) afterAt = steers.length;
    if (overshoot && missed) overshootAt = steers.length;
    if (overshoot && overshootAt >= 0) {
      if (steers.length - overshootAt >= tail * 60) return { steers, sectionStart, trig: overshootAt, boxes };
      continue;
    }
    if (until && run.section === delivery - 1 && run.distance >= until) return { steers, sectionStart, boxes, trig: 0, afterAt, collected: run.slicesCollected.size, hits: run.hits };
    if (run.phase === 'timeout') throw new Error(`seed ${seed}: timed out in delivery ${run.section + 1} (autopilot failed)`);
    if (run.section > before && run.section === delivery - 1) sectionStart = steers.length;
    if (run.section === delivery - 1 && run.deliveries > d0 && trig < 0) trig = steers.length;
    if (run.section === delivery && controlAt < 0) controlAt = steers.length;
    if (controlAt >= 0 && steers.length - controlAt >= tail * 60) return { steers, sectionStart, trig, boxes };
  }
  throw new Error(`seed ${seed}: no delivery ${delivery} within the plan limit`);
}
const { steers, sectionStart, trig, afterAt, collected, hits, boxes } = plan();
if (mystery) console.log(JSON.stringify({ plannedBoxes: boxes }));
if (slicesMode) console.log(JSON.stringify({ plannedSlices: collected, plannedHits: hits }));

await page.locator('#play').click();
// Earlier deliveries run unpaced and unrecorded; the clip starts when the target course begins.
const replay = (from, to, paced) => page.evaluate(async ([steers, from, to, paced]) => {
  const w = window;
  const STEP_MS = 1000 / 60;
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  let done = from;
  let maxLag = 0;
  let begin = performance.now();
  let state = w.stepSimulation(0, 0);
  while (done < to) {
    await nextFrame();
    let n = 6;
    if (paced) {
      const due = Math.floor((performance.now() - begin) / STEP_MS) - (done - from);
      maxLag = Math.max(maxLag, due * STEP_MS);
      if (due > 12) begin += (due - 12) * STEP_MS; // never sprint to catch up: a slow machine gives a slow clip
      n = Math.min(due, 6);
    }
    for (let i = 0; i < n && done < to; i++) state = w.stepSimulation(1, steers[done++]);
  }
  return { state, maxLag };
}, [steers, from, to, paced]);
const fsx = await import('node:fs');
fsx.mkdirSync(tmp, { recursive: true });
const from = afterAt >= 0 ? afterAt : fromStart || until ? Math.max(0, sectionStart - (until ? 0 : 4 * 60)) : Math.max(sectionStart, trig - 5 * 60), to = steers.length;
await replay(0, from, false);
await page.waitForTimeout(300);
let n = 0, done = from;
const pad = (v) => String(v).padStart(5, '0');
while (done < to) {
  // One 30 fps frame per two 60 Hz steps: plays back at exactly game speed.
  await page.evaluate(async ([a, b]) => {
    window.stepSimulation(1, a); window.stepSimulation(1, b);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, [steers[done], steers[Math.min(done + 1, to - 1)]]);
  done += 2;
  await page.screenshot({ path: resolve(tmp, `f${pad(n++)}.jpg`), type: 'jpeg', quality: 88 });
}
const state = await page.evaluate(() => window.stepSimulation(0, 0));
const result = { state, maxLag: 0, steps: to - from };
await page.close(); await context.close(); await browser.close();
// On Windows take down the whole tree while the shell still parents the preview server.
if (server && process.platform === 'win32') spawnSync(`taskkill /pid ${server.pid} /T /F`, { shell: true, stdio: 'ignore' });
else server?.kill();
const encode = (crf) => spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', resolve(tmp, 'f%05d.jpg'), '-c:v', 'libx264', '-crf', String(crf), '-preset', 'slow', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', out], { stdio: 'inherit' });
let crf = 30;
encode(crf);
while (statSync(out).size > 3 * 1024 * 1024 && crf < 42) encode(crf += 3);
rmSync(tmp, { recursive: true, force: true });
const clipStart = 0, clipEnd = 0;
const sim = result.steps / 60;
console.log(JSON.stringify({
  out, sizeKB: Math.round(statSync(out).size / 1024), crf, simSeconds: +sim.toFixed(2), wallSeconds: +(clipEnd - clipStart).toFixed(2),
  maxLagSeconds: +(result.maxLag / 1000).toFixed(2), finalPhase: result.state.phase, section: result.state.section, finalState: result.state,
  pageErrors: errors,
}));
if (!overshoot && !until && result.state.section !== delivery) { console.error('Replay did not reach the next course (browser diverged from the plan).'); process.exitCode = 1; }
