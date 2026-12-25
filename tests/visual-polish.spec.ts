// Browser acceptance checks for the visual polish plan (plans/VISUAL_POLISH_PLAN.md).
// Each case drives a deterministic seed/route through the ?manualClock hook and fake clock so frame-by-frame
// render-time effects (speed lines, FOV smoothing, landing response, close-call streak) can be asserted exactly.
// The impact pause case uses the live (non-manual) loop with the fake clock.
import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { createRun, step } from '../src/game.ts';
import { clamp, collapseTarget, setEventPool, setEventStart } from '../src/stage.ts';
import { LEGACY_EVENTS, LEGACY_EVENT_QUERY } from './seeds.ts';
import { openRecorded, playRecorded } from './support/courses.ts';
import { BOOST_FOV, cruiseFov, LINES_CRUISE } from '../src/speed-feel.ts';
import { MAX_COMPRESSION, PACK_LIMIT, PACK_TILT_LIMIT } from '../src/suspension.ts';

const FRAME_MS = 1000 / 60;

interface SimState {
  phase: string; distance: number; speed: number; offset: number; elapsed: number; deliveryTime: number;
}
type TestWindow = Window & {
  stepSimulation(steps: number, steer: number): SimState;
  riderRig?: {
    fov: number;
    contact: { spring: number; pack: { y: number; tilt: number }; particles: number; marks: number; meshes: number };
    meshes: number;
  };
};

interface PlannedEvent { n: number; cue: string; side?: number; points?: number }
interface Planned { steers: number[]; events: PlannedEvent[] }

/**
 * Autopilot used by scripts/record-delivery.mjs and tests/support/replay.ts: follow the collapse detour or truck ramp
 * while on the road, then line up with the delivery bay. From `crashFrom` it holds right until it wipes out. Returns the steering applied on every 60 Hz step.
 */
function plan(seed: number, ticks: number, crashFrom = Infinity): Planned {
  const run = createRun('countdown', seed);
  const steers: number[] = [];
  const events: PlannedEvent[] = [];
  let crashed = false;
  for (let n = 1; n <= ticks && run.phase !== 'timeout'; n++) {
    const ramp = run.course.truck?.ramp;
    const rampTarget = ramp && run.distance > ramp.lip - 50 && run.distance < ramp.lip ? ramp.offset : undefined;
    const jump = run.course.jumps.delivery;
    const target = run.distance > 900
      ? (jump && run.distance < jump.landing ? jump.offset : run.course.deliveryOffset)
      : collapseTarget(run.course, run.distance)?.offset ?? rampTarget ?? 0;
    const steer = n >= crashFrom && !crashed ? 1
      : run.phase === 'run' && run.deliveries <= run.section ? clamp((target - run.offset) * 1.4, -1, 1) : 0;
    steers.push(steer);
    const { hits } = run;
    step(run, { steer }, (cue, award) => events.push({ n, cue, side: run.nearMiss?.side, points: award?.points }));
    crashed ||= n >= crashFrom && run.hits > hits;
  }
  return { steers, events };
}

// Seed 1 route: the turbo is on from the landing at 1393, a close call adds to it at 1415, delivery beat 1535.
// Seed 2 route: cruising, then a CLOSE CALL on the right at 759 lights the turbo, and one on the left follows at 811.
// The crash route is the same up to 837, then rides into the kerb.
// Seed 42 route: CLOSE CALL 856, launch 1329, landing 1432 with no turbo running before it.
// The routes assume the event sits in the opening. The pages get the same pin from ?eventAt=0 (PINNED_QUERY).
setEventPool(LEGACY_EVENTS);
setEventStart(0);
playRecorded('shift-1', 'shift-2', 'shift-42');
const route1 = plan(1, 2000);
const route2 = plan(2, 1650);
const crashRoute = plan(2, 937, 837);
const route42 = plan(42, 1600);
const CRASH = crashRoute.events.find(({ n, cue }) => n >= 837 && cue === 'hit')!.n;
playRecorded();
setEventStart();
setEventPool();
const PINNED_QUERY = `${LEGACY_EVENT_QUERY}&eventAt=0`;

interface Snapshot {
  phase: string; distance: number; speed: number; elapsed: number; deliveryTime: number;
  fov: number; spring: number; packY: number; packTilt: number; particles: number; marks: number; meshes: number;
  lines: string; dataLines: boolean; boosting: boolean; callout: string; seed: string | null;
  streakSide: string | null; streakAnims: number; streakOpacity: string;
  streakBox: { left: number; right: number; width: number }; cabinetWidth: number; cabinetHeight: number;
  linesDisplay: string; linesOpacity: string; linesAnims: number;
  spans: { left: number; right: number; top: number; bottom: number; display: string; pseudoAnim: string }[];
}
interface Frame extends Snapshot { n: number }

async function readGame(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const w = window as any;
    const q = (selector: string) => document.querySelector(selector) as HTMLElement;
    const cabinet = q('#cabinet');
    const linesEl = q('.speed-lines');
    const streak = q('.near-streak');
    const rig = w.riderRig;
    const state = w.stepSimulation(0, 0);
    const cabBox = cabinet.getBoundingClientRect();
    const streakBox = streak.getBoundingClientRect();
    const spans = Array.from(linesEl.children).map((child) => {
      const el = child as HTMLElement;
      const box = el.getBoundingClientRect();
      return {
        left: box.left - cabBox.left, right: box.right - cabBox.left,
        top: box.top - cabBox.top, bottom: box.bottom - cabBox.top,
        display: getComputedStyle(el).display,
        pseudoAnim: getComputedStyle(el, '::before').animationName,
      };
    });
    return {
      phase: state.phase, distance: state.distance, speed: state.speed, elapsed: state.elapsed, deliveryTime: state.deliveryTime,
      fov: rig.fov, spring: rig.contact.spring, packY: rig.contact.pack.y, packTilt: rig.contact.pack.tilt,
      particles: rig.contact.particles, marks: rig.contact.marks, meshes: rig.meshes,
      lines: cabinet.style.getPropertyValue('--lines'), dataLines: cabinet.hasAttribute('data-lines'),
      boosting: cabinet.classList.contains('boosting'), callout: q('#callout').textContent ?? '', seed: cabinet.dataset.seed ?? null,
      streakSide: streak.dataset.side ?? null, streakAnims: streak.getAnimations().length,
      streakOpacity: getComputedStyle(streak).opacity,
      streakBox: { left: streakBox.left - cabBox.left, right: streakBox.right - cabBox.left, width: streakBox.width },
      cabinetWidth: cabBox.width, cabinetHeight: cabBox.height,
      linesDisplay: getComputedStyle(linesEl).display, linesOpacity: getComputedStyle(linesEl).opacity,
      linesAnims: linesEl.getAnimations({ subtree: true }).length, spans,
    };
  });
}

async function openGame(browser: Browser, options: {
  seed: 1 | 2 | 42; viewport?: { width: number; height: number }; reducedMotion?: 'reduce' | 'no-preference'; path?: string;
}) {
  const baseURL = String(test.info().project.use.baseURL ?? 'http://localhost:4173').replace(/\/$/, '');
  const context = await browser.newContext({
    viewport: options.viewport ?? { width: 1280, height: 720 },
    reducedMotion: options.reducedMotion ?? 'no-preference',
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await openRecorded(page, `shift-${options.seed}`);
  await page.goto(`${baseURL}/${options.path ?? '?manualClock'}&${PINNED_QUERY}`);
  // The game loads on this clock, so stopping it sooner would leave the menu loading.
  await expect(page.locator('#play')).toBeEnabled({ timeout: 15_000 });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:30Z'));
  await page.locator('#play').click({ timeout: 15_000 });
  // Warm up a few countdown frames so the engine delta and CSS state settle before stepping.
  for (let i = 0; i < 5; i++) await page.clock.runFor(FRAME_MS);
  return { context, page, errors };
}

async function bulk(page: Page, steers: number[]) {
  await page.evaluate((list) => {
    const sim = (window as unknown as TestWindow).stepSimulation;
    for (const steer of list) sim(1, steer);
  }, steers);
}

async function frame(page: Page, steer: number) {
  await page.evaluate((s) => { (window as unknown as TestWindow).stepSimulation(1, s); }, steer);
  await page.clock.runFor(FRAME_MS);
}

/** Steps and renders 60 Hz frames `from`..`to` inclusive (1-based tick numbers), reading the drawn state after each. */
async function scan(page: Page, steers: number[], from: number, to: number): Promise<Frame[]> {
  const frames: Frame[] = [];
  for (let n = from; n <= to; n++) {
    await frame(page, steers[n - 1]);
    frames.push({ n, ...(await readGame(page)) });
  }
  return frames;
}

test.describe('visual polish', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Scripted fake-clock runs are Chromium-only, like delivery-overhaul.spec.ts.');
  test.describe.configure({ timeout: 180_000 });

  test('speed lines: faint cruise streaks, 90 ms boost rise to full, and a 180 ms wipeout fade', async ({ browser }) => {
    const { context, page, errors } = await openGame(browser, { seed: 2 });
    try {
      await bulk(page, crashRoute.steers.slice(0, 726));
      const frames = await scan(page, crashRoute.steers, 727, CRASH + 30);
      const at = (list: Frame[], n: number) => list.find((f) => f.n === n)!;

      // Faint streaks only near top speed before the boost.
      for (let n = 742; n <= 758; n++) {
        const f = at(frames, n);
        expect(f.phase, `cruise phase ${n}`).toBe('run');
        expect(f.boosting, `cruise not boosting ${n}`).toBe(false);
        expect(f.dataLines, `cruise data-lines ${n}`).toBe(true);
        expect(Number(f.lines), `cruise --lines ${n}`).toBeCloseTo(LINES_CRUISE, 3);
        expect(f.linesDisplay, `cruise display ${n}`).toBe('block');
        expect(Number(f.linesOpacity), `cruise opacity ${n}`).toBeCloseTo(Number(f.lines), 3);
        expect(f.linesAnims, `cruise visible-span animations ${n}`).toBe(f.spans.filter((span) => span.display !== 'none').length);
      }
      // Four corner elements only; the middle 70% stays clear and visible touch prompts hide the bottom pair.
      const cruise = at(frames, 744);
      expect(cruise.spans.length, 'four corner elements').toBe(4);
      const visible = cruise.spans.filter((span) => span.display !== 'none');
      expect(visible.length, 'at least the top pair is visible').toBeGreaterThan(0);
      for (const span of visible) {
        expect(span.right - span.left, 'span is 15% wide').toBeLessThanOrEqual(cruise.cabinetWidth * 0.15 + 1);
        expect(span.left <= 1 || span.right >= cruise.cabinetWidth - 1, 'span hugs a side edge').toBe(true);
        expect(span.bottom - span.top, 'span is 27% tall').toBeLessThanOrEqual(cruise.cabinetHeight * 0.27 + 1);
        expect(span.top, 'visible span is a top corner').toBeLessThanOrEqual(1);
      }
      for (const span of cruise.spans) expect(span.pseudoAnim, 'streak drift keyframes').toBe('boost-streaks');
      expect(cruise.spans.filter((span) => span.display === 'none').length, 'bottom corner spans hidden behind touch prompts').toBeGreaterThan(0);

      // Boost entry at step 759: linear rise from cruise to full, not an instant toggle.
      const boost = frames.filter((f) => f.boosting);
      expect(boost[0].n, 'boost starts at 759').toBe(759);
      expect(boost[boost.length - 1].n, 'boost ends on the wipeout').toBe(CRASH - 1);
      expect(Number(boost[0].lines), 'first boost frame is partially risen').toBeGreaterThan(LINES_CRUISE + 0.05);
      expect(Number(boost[0].lines), 'first boost frame is not full yet').toBeLessThan(0.7);
      const fullIndex = frames.find((f) => f.n >= 759 && f.lines === '1.000')?.n ?? -1;
      expect(fullIndex, 'full lines reached').toBeGreaterThanOrEqual(759);
      expect(fullIndex - 759, 'reach full within 90 ms (+1 frame slack)').toBeLessThanOrEqual(6);
      for (let n = fullIndex; n < CRASH; n++) {
        const f = at(frames, n);
        expect(f.lines, `boost hold --lines ${n}`).toBe('1.000');
        expect(Number(f.linesOpacity), `boost hold opacity ${n}`).toBeCloseTo(1, 2);
        expect(f.dataLines, `boost hold data-lines ${n}`).toBe(true);
      }
      const rise = frames.filter((f) => f.n >= 759 && f.n <= fullIndex).map((f) => Number(f.lines));
      for (let i = 1; i < rise.length; i++) expect(rise[i], 'rise is monotonic').toBeGreaterThanOrEqual(rise[i - 1]);

      // Wipeout at the kerb clears boost: linear fade and data-lines removal within 250 ms.
      const hit = at(frames, CRASH);
      expect(hit.boosting, 'wipeout ends boost').toBe(false);
      expect(Number(hit.lines), 'fade starts on the hit frame').toBeLessThan(1);
      expect(Number(hit.lines), 'fade is gradual on the first frame').toBeGreaterThan(0.7);
      const gone = frames.find((f) => f.n >= CRASH && f.lines === '0.000')!;
      expect(gone, 'lines return to zero').toBeTruthy();
      expect(gone.n - CRASH, 'cleared within ~0.25 s').toBeLessThanOrEqual(15);
      expect(gone.n - CRASH, '180 ms fade is not a snap').toBeGreaterThanOrEqual(6);
      expect(gone.dataLines, 'data-lines removed at zero').toBe(false);
      expect(gone.linesDisplay, 'container hidden at zero').toBe('none');
      for (const f of frames.filter((x) => x.n >= gone.n)) {
        expect(f.lines, `after fade --lines ${f.n}`).toBe('0.000');
        expect(f.dataLines, `after fade data-lines ${f.n}`).toBe(false);
      }
      const fade = frames.filter((f) => f.n >= CRASH && f.n <= gone.n).map((f) => Number(f.lines));
      for (let i = 1; i < fade.length; i++) expect(fade[i], 'fade is monotonic').toBeLessThanOrEqual(fade[i - 1]);

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('speed lines stay full while turbo stacks, then clear in the delivery beat', async ({ browser }) => {
    const { context, page, errors } = await openGame(browser, { seed: 1 });
    try {
      await bulk(page, route1.steers.slice(0, 1395));
      const frames = await scan(page, route1.steers, 1396, 1561);
      // The turbo has run since the landing at 1393; the close call at 1415 must not dip or retrigger the rise.
      for (const f of frames.filter((x) => x.n >= 1405 && x.n < 1535)) { // renders were skipped before 1396, so the first frames are still rising
        expect(f.boosting, `landing boost still active ${f.n}`).toBe(true);
        expect(f.lines, `boost refresh keeps --lines at full ${f.n}`).toBe('1.000');
        expect(f.dataLines, `data-lines present ${f.n}`).toBe(true);
        expect(f.phase, `still running ${f.n}`).toBe('run');
      }
      const delivery = frames.find((f) => f.phase === 'delivery')!;
      expect(delivery.n, 'delivery beat starts at 1535').toBe(1535);
      expect(delivery.boosting, 'boost ends with the delivery brake').toBe(false);
      expect(delivery.dataLines, 'fade out begins at braking').toBe(true);
      expect(Number(delivery.lines), 'delivery fade starts from full strength').toBeLessThan(1);
      expect(Number(delivery.lines)).toBeGreaterThan(0.5);
      const cleared = frames.find((f) => f.n >= delivery.n && f.lines === '0.000')!;
      expect(cleared, 'delivery fade reaches zero').toBeTruthy();
      expect(cleared.n - delivery.n, 'cleared within ~0.25 s of the beat').toBeLessThanOrEqual(15);
      expect(cleared.n - delivery.n, 'fade is gradual, not a snap').toBeGreaterThanOrEqual(5);
      expect(cleared.dataLines, 'data-lines removed in the beat').toBe(false);
      expect(cleared.linesDisplay).toBe('none');
      for (const f of frames.filter((x) => x.n >= cleared.n)) {
        expect(f.phase, `delivery beat holds ${f.n}`).toBe('delivery');
        expect(f.lines, `delivery beat --lines ${f.n}`).toBe('0.000');
        expect(f.dataLines, `delivery beat data-lines ${f.n}`).toBe(false);
      }
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('reduced motion: no streaks, constant riding FOV and only a static landing mark', async ({ browser }) => {
    // Landscape: cruise, near miss, boost and landing.
    const land = await openGame(browser, { seed: 42, reducedMotion: 'reduce' });
    try {
      const reducedFov = cruiseFov(false, 0, true);
      await bulk(land.page, route42.steers.slice(0, 777));
      let frames = await scan(land.page, route42.steers, 778, 848);
      expect(frames.some((f) => f.boosting), 'cruising').toBe(false);
      for (const f of frames.filter((x) => x.n >= 793)) {
        expect(f.lines, `lines ${f.n}`).toBe('0.000');
        expect(f.dataLines, `data-lines ${f.n}`).toBe(false);
        expect(f.linesDisplay, `speed-lines hidden ${f.n}`).toBe('none');
        expect(f.linesAnims, `no CSS animations ${f.n}`).toBe(0);
        for (const span of f.spans) expect(span.pseudoAnim, `pseudo element animation ${f.n}`).toBe('none');
        expect(f.streakSide, `near-streak side ${f.n}`).toBeNull();
        expect(f.streakAnims, `near-streak animations ${f.n}`).toBe(0);
        expect(f.streakOpacity, `near-streak opacity ${f.n}`).toBe('0');
      }
      const settled = frames.filter((f) => f.n >= 818);
      expect(Math.max(...settled.map((f) => f.fov)) - Math.min(...settled.map((f) => f.fov)), 'FOV stable while cruising').toBeLessThan(0.001);
      for (const f of settled) expect(Math.abs(f.fov - reducedFov), `reduced FOV ${f.n}`).toBeLessThan(0.001);

      // Close call at 856: callout and side-less, unanimated suppression.
      await bulk(land.page, route42.steers.slice(848, 853));
      frames = await scan(land.page, route42.steers, 854, 883);
      const near = frames.find((f) => f.n === 856)!;
      expect(near.callout, 'close call callout still appears').toMatch(/^CLOSE CALL( \+\d+)?$/);
      for (const f of frames.filter((x) => x.n >= 856)) {
        expect(f.streakSide, `no streak side ${f.n}`).toBeNull();
        expect(f.streakAnims, `no streak animation ${f.n}`).toBe(0);
        expect(f.streakOpacity, `streak stays invisible ${f.n}`).toBe('0');
        expect(f.lines, `no lines at near/boost ${f.n}`).toBe('0.000');
        expect(f.dataLines).toBe(false);
        expect(Math.abs(f.fov - reducedFov), `FOV stays fixed ${f.n}`).toBeLessThan(0.001);
      }
      expect(frames.filter((f) => f.n >= 856).every((f) => f.boosting), 'boost holds through the checked frames').toBe(true);
      expect(Math.max(...frames.map((f) => f.fov)) - Math.min(...frames.map((f) => f.fov)), 'FOV constant across near/boost').toBeLessThan(0.001);

      // Landing at 1432: no body/box oscillation, no dust, one static contact mark.
      await bulk(land.page, route42.steers.slice(883, 1427));
      frames = await scan(land.page, route42.steers, 1428, 1457);
      expect(frames.find((f) => f.n === 1432)!.callout, 'landing callout').toMatch(/LANDING BOOST/);
      for (const f of frames) {
        expect(f.spring, `spring ${f.n}`).toBe(0);
        expect(f.packY, `packY ${f.n}`).toBe(0);
        expect(f.packTilt, `packTilt ${f.n}`).toBe(0);
        expect(f.particles, `particles ${f.n}`).toBe(0);
        expect(f.meshes, `meshes ${f.n}`).toBe(frames[0].meshes);
        expect(Math.abs(f.fov - reducedFov), `FOV at landing ${f.n}`).toBeLessThan(0.001);
      }
      for (const f of frames.filter((x) => x.n < 1432)) expect(f.marks, `no mark before landing ${f.n}`).toBe(0);
      const firstMark = frames.find((f) => f.marks > 0)!;
      expect(firstMark, 'static mark is stamped').toBeTruthy();
      expect(firstMark.n - 1432, 'mark stamped on landing').toBeLessThanOrEqual(2);
      for (const f of frames.filter((x) => x.n >= 1434)) expect(f.marks, `static mark stays ${f.n}`).toBeGreaterThanOrEqual(1);
      expect(land.errors).toEqual([]);
    } finally {
      await land.context.close();
    }

    // Portrait: same reduced riding FOV through cruise and boost, no lines or streak.
    const portrait = await openGame(browser, { seed: 1, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    try {
      const reducedFov = cruiseFov(true, 0, true);
      await bulk(portrait.page, route42.steers.slice(0, 640));
      const frames = await scan(portrait.page, route42.steers, 641, 740);
      expect(frames.some((f) => f.n >= 725 && f.boosting), 'portrait boost is active').toBe(true);
      const settled = frames.filter((f) => f.n >= 700);
      expect(Math.max(...settled.map((f) => f.fov)) - Math.min(...settled.map((f) => f.fov)), 'portrait reduced FOV constant').toBeLessThan(0.001);
      for (const f of settled) expect(Math.abs(f.fov - reducedFov), `portrait reduced FOV ${f.n}`).toBeLessThan(0.001);
      for (const f of frames) {
        expect(f.lines, `portrait lines ${f.n}`).toBe('0.000');
        expect(f.dataLines).toBe(false);
        expect(f.linesDisplay).toBe('none');
        expect(f.linesAnims).toBe(0);
        expect(f.streakSide, `portrait streak side ${f.n}`).toBeNull();
        expect(f.streakAnims, `portrait streak animations ${f.n}`).toBe(0);
      }
      expect(portrait.errors).toEqual([]);
    } finally {
      await portrait.context.close();
    }
  });

  test('boost widens the camera FOV by at most 0.10 rad above cruising, rising within 160 ms and settling, landscape and portrait', async ({ browser }) => {
    const cases = [
      { name: 'landscape', viewport: { width: 1280, height: 720 }, portrait: false },
      { name: 'portrait', viewport: { width: 390, height: 844 }, portrait: true },
    ] as const;
    for (const { name, viewport, portrait } of cases) {
      const { context, page, errors } = await openGame(browser, { seed: 2, viewport });
      try {
        await bulk(page, crashRoute.steers.slice(0, 693));
        const frames = await scan(page, crashRoute.steers, 694, CRASH + 30);
        const cruise = (speed: number) => cruiseFov(portrait, speed, false);
        const excess = (f: Frame) => f.fov - cruise(f.speed);

        // Cruising FOV settled before the boost; this course has no helicopter to frame.
        for (const f of frames.filter((x) => x.n >= 739 && x.n <= 758)) {
          expect(f.boosting, `${name} cruising ${f.n}`).toBe(false);
          expect(Math.abs(excess(f)), `${name} cruising excess ${f.n}`).toBeLessThan(0.003);
        }
        const boost = frames.filter((f) => f.boosting);
        expect(boost[0].n, `${name} boost starts at 759`).toBe(759);
        expect(boost[boost.length - 1].n, `${name} boost ends in the kerb`).toBe(CRASH - 1);

        // The lens smoothing lags one render frame behind the boost edge; from the second boost frame the widening is
        // visible but far from full (smoothing, not a snap).
        expect(excess(boost[0]), `${name} entry frame is not a snap`).toBeLessThan(0.06);
        expect(excess(boost[1]), `${name} widening is visible on the second boost frame`).toBeGreaterThan(0.008);
        expect(excess(boost[1]), `${name} second boost frame is not full`).toBeLessThan(0.06);
        // Capped at BOOST_FOV above the cruising target and approaches it during the boost.
        const excesses = boost.map(excess);
        expect(Math.max(...excesses), `${name} boost expansion cap`).toBeLessThanOrEqual(BOOST_FOV + 0.001);
        expect(Math.max(...excesses), `${name} boost expansion reaches full width`).toBeGreaterThanOrEqual(0.098);
        // 90% of the widening within 160 ms (+1 frame slack at 60 Hz).
        const reached90 = boost.findIndex((f) => excess(f) >= 0.09);
        expect(reached90, `${name} reaches 90% of the widening`).toBeGreaterThanOrEqual(0);
        expect(reached90, `${name} reaches 90% within 160 ms`).toBeLessThanOrEqual(11);
        // Literal cap: cruising FOV stops growing at 36 m/s (boost can exceed TOP_SPEED), so no frame may exceed it plus 0.10 rad.
        expect(Math.max(...frames.map((f) => f.fov)), `${name} max FOV`).toBeLessThanOrEqual(cruise(36) + BOOST_FOV + 0.001);

        // Settles after the wipeout ends boost (back within ~300 ms).
        const hit = frames.find((f) => f.n === CRASH)!;
        const hitIndex = frames.indexOf(hit);
        expect(hit.boosting, `${name} wipeout ends boost`).toBe(false);
        expect(frames[hitIndex + 10].fov, `${name} FOV falling after hit`).toBeLessThan(hit.fov - 0.05);
        for (const f of frames.filter((x) => x.n >= CRASH + 19)) {
          expect(excess(f), `${name} settled excess ${f.n}`).toBeLessThan(0.025);
        }
        expect(errors, `${name} errors`).toEqual([]);
      } finally {
        await context.close();
      }
    }
  });

  test('a scored landing gives one suspension dip and rebound, a box tilt, six dust sprites and a mark with no mesh growth', async ({ browser }) => {
    const { context, page, errors } = await openGame(browser, { seed: 42 });
    try {
      // Render across the launch (1329) so takeoff box motion settles before touchdown; skipping renders over the
      // launch would leave the packed box mid-oscillation.
      await bulk(page, route42.steers.slice(0, 1321));
      const scanned = await scan(page, route42.steers, 1322, 1497);
      const frames = scanned.filter((f) => f.n >= 1420);
      const baseMeshes = frames[0].meshes;
      for (const f of frames.filter((x) => x.n < 1432)) {
        expect(f.spring, `spring before landing ${f.n}`).toBe(0);
        expect(f.particles, `particles before landing ${f.n}`).toBe(0);
        expect(f.marks, `marks before landing ${f.n}`).toBe(0);
        expect(f.packY, `pack y before landing ${f.n}`).toBe(0);
        expect(f.packTilt, `pack tilt before landing ${f.n}`).toBe(0);
        expect(f.meshes, `meshes before landing ${f.n}`).toBe(baseMeshes);
      }
      const landing = frames.find((f) => f.spring !== 0 || f.particles > 0)!;
      expect(landing.n, 'landing response starts on touchdown').toBe(1432);
      const after = frames.filter((f) => f.n >= 1432);

      // Suspension: one dip (bounded by MAX_COMPRESSION, at least 10 cm on this 18.9 m/s landing), one rebound of at most 30%, settled by 240 ms.
      const springs = after.map((f) => f.spring);
      expect(Math.min(...springs), 'dip within MAX_COMPRESSION').toBeGreaterThanOrEqual(-MAX_COMPRESSION - 1e-4);
      expect(Math.min(...springs), 'dip is substantial on a hard landing').toBeLessThanOrEqual(-0.1);
      expect(Math.max(...springs), 'single small rebound').toBeLessThanOrEqual(MAX_COMPRESSION * 0.3 + 1e-3);
      expect(Math.max(...springs), 'rebound is above rest').toBeGreaterThan(0);
      const lastNonZero = after.filter((f) => f.spring !== 0).at(-1)!;
      expect(lastNonZero.n - 1432, 'settled by 240 ms (+ frame slack)').toBeLessThanOrEqual(16);
      expect(lastNonZero.n - 1432, 'settle takes most of 240 ms').toBeGreaterThanOrEqual(12);
      for (const f of after.filter((x) => x.n > lastNonZero.n)) expect(f.spring, `spring at rest ${f.n}`).toBe(0);
      const response = after.filter((f) => f.n <= lastNonZero.n);
      expect(response.filter((f) => f.spring === 0).length, 'one contiguous response (at most a zero crossing)').toBeLessThanOrEqual(2);

      // Pizza box: dips, tilts once, stays inside its limits and returns to rest.
      const packYs = after.map((f) => f.packY);
      const packTilts = after.map((f) => f.packTilt);
      expect(Math.min(...packYs), 'box is pressed down').toBeLessThanOrEqual(-0.005);
      expect(Math.max(...packYs.map(Math.abs)), 'box lift within 3 cm').toBeLessThanOrEqual(PACK_LIMIT + 1e-4);
      expect(Math.max(...packTilts), 'box tilts on landing').toBeGreaterThanOrEqual(0.02);
      expect(Math.max(...packTilts.map(Math.abs)), 'box tilt within limit').toBeLessThanOrEqual(PACK_TILT_LIMIT + 1e-4);
      for (const f of after.filter((x) => x.n >= 1432 + 60)) {
        expect(f.packY, `box y at rest ${f.n}`).toBe(0);
        expect(f.packTilt, `box tilt at rest ${f.n}`).toBe(0);
      }

      // Dust: six sprites once, then the pool empties.
      const particleCounts = after.map((f) => f.particles);
      expect(Math.max(...particleCounts), 'six landing dust sprites').toBe(6);
      const lastParticle = after.filter((f) => f.particles > 0).at(-1)!;
      expect(lastParticle.n - 1432, 'dust lives for a fraction of a second').toBeGreaterThanOrEqual(15);
      expect(lastParticle.n - 1432, 'dust clears well before 1 s').toBeLessThanOrEqual(48);
      for (const f of after.filter((x) => x.n > lastParticle.n)) expect(f.particles, `no dust ${f.n}`).toBe(0);

      // Landing callout, contact mark and constant mesh count.
      expect(after[0].callout, 'landing callout').toMatch(/LANDING BOOST/);
      const firstMark = after.find((f) => f.marks > 0)!;
      expect(firstMark, 'tyre mark stamped').toBeTruthy();
      expect(firstMark.n - 1432, 'mark appears on landing').toBeLessThanOrEqual(2);
      for (const f of after.filter((x) => x.n >= 1434)) expect(f.marks, `mark stays live ${f.n}`).toBeGreaterThanOrEqual(1);
      for (const f of after) {
        expect(f.meshes, `no mesh growth ${f.n}`).toBe(baseMeshes);
        expect(f.phase, `still running ${f.n}`).toBe('run');
      }
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('ten retries (KeyR and Restart) keep a stable mesh count per seed and leak no contact effects', async ({ browser }) => {
    const { context, page, errors } = await openGame(browser, { seed: 1 });
    try {
      // The pizzeria covers the first 0.35 s of the countdown, and riderRig is written only once the street shows.
      await bulk(page, Array(22).fill(0));
      await page.clock.runFor(FRAME_MS);
      const initial = await readGame(page);
      const visits: { seed: string; meshes: number }[] = [];
      for (let i = 0; i < 10; i++) {
        if (i % 2 === 0) await page.keyboard.press('KeyR');
        else await page.locator('#restart').click();
        for (let k = 0; k < 8; k++) await page.clock.runFor(FRAME_MS);
        const s = await readGame(page);
        expect(s.phase, `retry ${i} phase`).toBe('countdown');
        expect(s.spring, `retry ${i} spring`).toBe(0);
        expect(s.packY, `retry ${i} packY`).toBe(0);
        expect(s.packTilt, `retry ${i} packTilt`).toBe(0);
        expect(s.particles, `retry ${i} particles`).toBe(0);
        expect(s.marks, `retry ${i} marks`).toBe(0);
        expect(s.seed, `retry ${i} seed`).not.toBeNull();
        visits.push({ seed: s.seed!, meshes: s.meshes });
      }
      const seeds = new Set(visits.map((v) => v.seed));
      for (const seed of seeds) {
        const counts = new Set(visits.filter((v) => v.seed === seed).map((v) => v.meshes));
        expect(counts.size, `mesh count for seed ${seed} never changes`).toBe(1);
      }
      expect(Math.max(...visits.map((v) => v.meshes)), 'no runaway mesh creation').toBeLessThanOrEqual(initial.meshes + 200);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('close calls set the passed edge, fire one 140 ms ease-out edge streak and show the callout on both sides', async ({ browser }) => {
    const { context, page, errors } = await openGame(browser, { seed: 2 });
    try {
      const stepInspect = (steer: number) => page.evaluate((s) => {
        (window as unknown as TestWindow).stepSimulation(1, s);
        const streak = document.querySelector('.near-streak') as HTMLElement;
        return {
          side: streak.dataset.side ?? null,
          anims: streak.getAnimations().map((animation) => {
            const timing = animation.effect!.getTiming();
            return { duration: Number(timing.duration), easing: String(timing.easing), state: animation.playState };
          }),
        };
      }, steer);

      // Close calls inside a bulk stretch start real-time 140 ms animations; wait until none is running.
      async function settleStreak() {
        for (let i = 0; i < 40; i++) {
          const running = await page.evaluate(() => (document.querySelector('.near-streak') as HTMLElement).getAnimations().length);
          if (running === 0) return;
          await page.waitForTimeout(50);
        }
      }

      async function scanCue(from: number, to: number, cueStep: number, side: '-1' | '1') {
        for (let n = from; n <= to; n++) {
          const immediate = await stepInspect(route2.steers[n - 1]);
          await page.clock.runFor(FRAME_MS);
          const snap = await readGame(page);
          if (n === cueStep) {
            expect(immediate.side, `cue ${n} sets data-side before paint`).toBe(side);
            expect(immediate.anims.length, `cue ${n} starts one animation`).toBe(1);
            expect(immediate.anims[0].duration, `cue ${n} duration`).toBe(140);
            expect(immediate.anims[0].easing, `cue ${n} easing`).toBe('ease-out');
            expect(immediate.anims[0].state, `cue ${n} running`).toBe('running');
            expect(snap.streakSide, `cue ${n} data-side after paint`).toBe(side);
            expect(snap.callout, `cue ${n} callout`).toMatch(/^CLOSE CALL( \+\d+)?$/);
            expect(Math.abs(snap.streakBox.width - snap.cabinetWidth * 0.08), `cue ${n} streak width`).toBeLessThanOrEqual(1);
            if (side === '-1') expect(Math.abs(snap.streakBox.left), `cue ${n} left edge strip`).toBeLessThanOrEqual(1);
            else expect(Math.abs(snap.streakBox.right - snap.cabinetWidth), `cue ${n} right edge strip`).toBeLessThanOrEqual(1);
          } else if (n < cueStep) {
            expect(immediate.anims.length, `no new streak before ${cueStep} (frame ${n})`).toBe(0);
          }
        }
      }

      // Right edge first: this close call also lights the turbo, which must not touch its callout or streak.
      await bulk(page, route2.steers.slice(0, 753));
      await settleStreak();
      await scanCue(754, 765, 759, '1');

      // Left edge, stacking on the running turbo.
      await bulk(page, route2.steers.slice(765, 805));
      await settleStreak();
      await scanCue(806, 817, 811, '-1');

      await page.waitForTimeout(220);
      const final = await readGame(page);
      expect(final.streakAnims, 'streak animation finished').toBe(0);
      expect(final.streakOpacity, 'streak opacity back to zero').toBe('0');
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('optional impact pause holds the live loop for 50 ms on a major crash, resumes without catch-up, and is off by default and under reduced motion', async ({ browser }) => {
    test.setTimeout(300_000);
    const baseURL = String(test.info().project.use.baseURL ?? 'http://localhost:4173').replace(/\/$/, '');
    interface LiveFrame {
      i: number; phase: string; progress: number; speed: string; clock: string; callout: string; impact: boolean; fov: number | null;
    }
    async function liveRun(path: string, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
      const context = await browser.newContext({ viewport: { width: 640, height: 360 }, reducedMotion });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
      const log: LiveFrame[] = [];
      try {
        await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
        await openRecorded(page, 'shift-1');
        await page.goto(`${baseURL}/${path ? `${path}&` : '?'}${PINNED_QUERY}`);
        // The game loads on this clock, so stopping it sooner would leave the menu loading.
        await expect(page.locator('#play')).toBeEnabled({ timeout: 15_000 });
        await page.clock.pauseAt(new Date('2026-01-01T00:00:30Z'));
        for (let i = 0; i < 3; i++) await page.clock.runFor(FRAME_MS);
        await page.locator('#play').click({ timeout: 15_000 });
        for (let i = 0; i < 420; i++) {
          await page.clock.runFor(FRAME_MS);
          if (i < 330) continue;
          const read = await page.evaluate(() => {
            const q = (selector: string) => document.querySelector(selector) as HTMLElement;
            const rig = (window as any).riderRig;
            return {
              phase: q('#cabinet').dataset.phase,
              progress: Number((q('#progress') as HTMLProgressElement).value),
              speed: q('#speed').textContent ?? '',
              clock: q('#clock').textContent ?? '',
              callout: q('#callout').textContent ?? '',
              impact: q('#cabinet').classList.contains('impact'),
              fov: rig ? (rig.fov as number) : null,
            };
          });
          log.push({ i, ...read });
        }
      } finally {
        await context.close();
      }
      return { errors, log };
    }

    const plain = await liveRun('?debug');
    const held = await liveRun('?debug&impactPause');
    const quiet = await liveRun('?debug&impactPause', 'reduce');
    expect(plain.errors).toEqual([]);
    expect(held.errors).toEqual([]);
    expect(quiet.errors).toEqual([]);

    const hitOf = (log: LiveFrame[]) => log.findIndex((f) => f.callout.includes('CONTAINER HIT'));
    const hp = hitOf(plain.log);
    const hh = hitOf(held.log);
    const hq = hitOf(quiet.log);
    expect(hp, 'plain run records the container hit').toBeGreaterThanOrEqual(0);
    expect(hh, 'impactPause run records the container hit').toBeGreaterThanOrEqual(0);
    expect(hq, 'reduced-motion run records the container hit').toBeGreaterThanOrEqual(0);
    expect(Math.abs(hp - hh), 'hold does not move the impact tick').toBeLessThanOrEqual(1);
    expect(plain.log[hp].impact, 'major impact class set').toBe(true);
    expect(held.log[hh].impact, 'major impact class set while holding').toBe(true);

    // Same state up to the crash.
    for (let k = 0; k < Math.min(hp, hh); k++) {
      expect(held.log[k].i, 'frame indices align').toBe(plain.log[k].i);
      expect(Math.abs(held.log[k].progress - plain.log[k].progress), `pre-hit progress ${plain.log[k].i}`).toBeLessThan(1e-9);
      expect(held.log[k].speed, `pre-hit speed ${plain.log[k].i}`).toBe(plain.log[k].speed);
      expect(held.log[k].fov!, `pre-hit fov ${plain.log[k].i}`).toBeCloseTo(plain.log[k].fov!, 10);
    }

    // Without the flag there is no hold: after the crash no frame freezes the simulation, and the run advances.
    const sameFrame = (a: LiveFrame, b: LiveFrame) => a.progress === b.progress && a.speed === b.speed && a.clock === b.clock && a.fov === b.fov;
    for (let k = hp + 1; k < plain.log.length; k++) {
      expect(sameFrame(plain.log[k], plain.log[k - 1]), `no hold after crash at frame ${plain.log[k].i}`).toBe(false);
    }
    expect(plain.log.at(-1)!.progress - plain.log[hp].progress, 'plain run keeps advancing').toBeGreaterThan(10);

    // With ?impactPause: 50 ms (about 3 frames at 60 Hz) of frozen simulation and presentation right after the hit.
    let frozen = 0;
    while (hh + 1 + frozen < held.log.length && sameFrame(held.log[hh + 1 + frozen], held.log[hh + frozen])) frozen++;
    expect(frozen, '50 ms hold is 2-4 frames at 60 Hz').toBeGreaterThanOrEqual(2);
    expect(frozen, '50 ms hold is 2-4 frames at 60 Hz').toBeLessThanOrEqual(4);
    for (let k = 0; k < frozen; k++) {
      const f = held.log[hh + 1 + k];
      expect(f.progress, `frozen distance ${k}`).toBe(held.log[hh].progress);
      expect(f.fov, `frozen camera FOV ${k}`).toBe(held.log[hh].fov);
      expect(f.speed, `frozen speed readout ${k}`).toBe(held.log[hh].speed);
      expect(f.callout, `crash callout held ${k}`).toContain('CONTAINER HIT');
    }
    const resume = hh + frozen + 1; // index of the first moving frame after the hold
    expect(resume, 'hold ends inside the recorded window').toBeLessThan(held.log.length - 12);
    // After the hold the live loop resumes and keeps advancing; only a fake-clock frame with zero elapsed whole steps
    // may repeat (same as the plain run), never another hold.
    for (let k = resume; k < held.log.length; k++) {
      const cur = held.log[k];
      expect(cur.phase, `still running at frame ${cur.i}`).toBe('run');
      if (sameFrame(cur, held.log[k - 1])) {
        // A stall frame counts only if the next frame also fails to advance; single duplicate frames are clock jitter.
        expect(k + 1 < held.log.length, `no freeze at the end ${cur.i}`).toBe(true);
        expect(held.log[k + 1].progress, `stall at frame ${cur.i} recovers immediately`).toBeGreaterThan(cur.progress);
      }
    }
    expect(held.log.at(-1)!.progress - held.log[hh + frozen].progress, 'held run advances after resuming').toBeGreaterThan(9);

    // No catch-up: after resuming, the held run tracks the plain run a constant `frozen` frames behind,
    // give or take two steps of clock jitter (1.11 m at cruising speed).
    for (let k = resume; k < held.log.length; k++) {
      const shifted = plain.log.find((f) => f.i === held.log[k].i - frozen);
      expect(shifted, `plain frame ${held.log[k].i - frozen} exists`).toBeTruthy();
      expect(Math.abs(held.log[k].progress - shifted!.progress), `constant lag at frame ${held.log[k].i}`).toBeLessThan(1.15);
    }
    const tail = plain.log.slice(-12);
    const avgStep = (tail[tail.length - 1].progress - tail[0].progress) / (tail.length - 1);
    const totalLagFrames = (plain.log[plain.log.length - 1].progress - held.log[held.log.length - 1].progress) / avgStep;
    expect(totalLagFrames, 'simulation loses the held time, about 3 frames').toBeGreaterThanOrEqual(frozen - 0.6);
    expect(totalLagFrames, 'no extra time lost or catch-up').toBeLessThanOrEqual(frozen + 1.2);

    // Reduced motion disables the hold entirely: no frozen frame and the run advances after the crash.
    for (let k = hq + 1; k < quiet.log.length; k++) {
      expect(sameFrame(quiet.log[k], quiet.log[k - 1]), `reduced motion never holds at frame ${quiet.log[k].i}`).toBe(false);
    }
    expect(quiet.log.at(-1)!.progress - quiet.log[hq].progress, 'reduced-motion run keeps advancing').toBeGreaterThan(10);
  });
});
