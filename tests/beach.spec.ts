import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRun, step } from '../src/game.ts';
import type { Run } from '../src/game.ts';
import { districtFor, freightPose, hazardOffset, makeCourse, roadHeading, setEventPool, setEventStart } from '../src/stage.ts';
import { drive } from './order-driver.ts';
import { LEGACY_EVENTS, LEGACY_EVENT_QUERY } from './seeds.ts';

// Delivery 1 is a Street Collapse in the Neon Night Market, delivery 2 Beach Boulevard with a flood, two beach balls
// (492 and 682 m), two sand drifts and the tour bus at 420 m. The order driver delivers both without a wipeout.
const SEED = 1002;

type Stats = {
  pullout: { enabled: boolean; x: number; z: number; yaw: number; indicators: boolean[] }[];
  beachballs: { enabled: boolean; x: number; z: number }[];
};
type Panel = { parent: string; own: boolean; shown: boolean; rootShown: boolean };

/** One steering value per simulation step from the countdown on, with the Node run's state after each step. */
function plan() {
  const run = createRun('countdown', SEED);
  const steers: number[] = [];
  const states: Run[] = [];
  const push = (steer: number) => {
    steers.push(steer);
    step(run, { steer }, () => {});
    states.push(structuredClone({ ...run, course: undefined, incoming: undefined, preparation: undefined }) as unknown as Run);
  };
  while (run.phase === 'countdown') push(0);
  for (const section of [0, 1]) {
    const inputs: number[] = [];
    const probe = createRun('run', SEED);
    Object.assign(probe, structuredClone({ ...run, course: undefined, incoming: undefined, preparation: undefined }), {
      course: run.course, incoming: run.incoming, preparation: undefined,
    });
    drive(probe, false, inputs);
    for (const steer of inputs) push(steer);
    if (section === 0) {
      // The delivery beat and the connector, hands off.
      for (let frame = 0; frame < 900 && run.section === 0; frame++) push(0);
      expect(run.section).toBe(1);
    }
  }
  return { steers, states, run };
}

async function play(page: Page, steers: number[], from: number, to: number) {
  return page.evaluate(async ([steers, every]) => {
    const { stepSimulation } = window as unknown as { stepSimulation(steps: number, steer: number): { distance: number; section: number; phase: string } };
    let state = stepSimulation(0, 0);
    for (let n = 0; n < steers.length; n++) {
      state = stepSimulation(1, steers[n]);
      if ((n + 1) % every === 0) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return state;
  }, [steers.slice(from, to), 6] as const);
}

const stats = (page: Page) => page.evaluate(() => (window as unknown as { sceneStats(): Stats }).sceneStats());

function pulloutPanels(page: Page) {
  return page.evaluate((): Panel[] => {
    type Node = { name: string; parent?: Node; isEnabled(checkAncestors?: boolean): boolean };
    const scene = (window as Window & { babylonScene?: { transformNodes: Node[] } }).babylonScene;
    return (scene?.transformNodes ?? []).filter(node => node.name === 'pullout').map(node => ({
      parent: node.parent!.name, own: node.isEnabled(false), shown: node.isEnabled(true), rootShown: node.parent!.isEnabled(true),
    }));
  });
}

test('the tour bus and beach balls are drawn where the simulation has them, and the connector hides the bus', async ({ page }) => {
  setEventPool(LEGACY_EVENTS);
  // The event is pinned to the opening (?eventAt=0), so it does not take the bus's place.
  setEventStart(0);
  test.setTimeout(240_000);
  expect(districtFor(1, SEED)).toBe('beach-boulevard');
  const beach = makeCourse(1, SEED);
  const event = beach.freight!;
  expect(event.kind).toBe('pullout');
  let route: ReturnType<typeof plan>;
  try {
    route = plan();
  } finally {
    setEventPool();
    setEventStart();
  }
  const { steers, states } = route;
  const at = (section: number, distance: number) => states.findIndex(s => s.section === section && s.phase === 'run'
    && s.deliveries === section && s.distance >= distance);
  // Last step of the connector, still in delivery 1's section after the beat.
  const connector = states.findLastIndex(s => s.section === 0 && s.deliveries === 1 && s.phase === 'run');
  const checkpoints = [connector, at(1, 380), at(1, 415), at(1, 486)];
  expect(checkpoints.every(index => index > 0)).toBe(true);

  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const push = Array.prototype.push;
    Array.prototype.push = function (...items) {
      for (const item of items) {
        if (item && typeof item === 'object' && 'getTransformNodeByName' in item && 'transformNodes' in item) {
          Object.assign(window, { babylonScene: item });
          Array.prototype.push = push;
        }
      }
      return push.apply(this, items);
    };
  });
  await page.addInitScript(seed => { Math.random = () => seed / 2 ** 32; }, SEED);
  await page.goto(`/?manualClock&${LEGACY_EVENT_QUERY}&eventAt=0`);
  await page.getByRole('radio', { name: 'Retro' }).check();
  await page.getByRole('button', { name: 'Start delivery' }).click();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-seed', String(SEED));

  // Through delivery 1 into the connector: delivery 2's stretch is built and shown, its bus stays hidden.
  let state = await play(page, steers, 0, connector + 1);
  expect(state).toMatchObject({ section: 0 });
  expect(states[connector].deliveries).toBe(1);
  await expect.poll(async () => (await pulloutPanels(page)).filter(panel => panel.rootShown).length,
    { message: 'delivery 2 stretch is built and shown by the connector' }).toBe(1);
  expect(await pulloutPanels(page)).toEqual([expect.objectContaining({ parent: 'stretch-1', own: false, shown: false, rootShown: true })]);

  // The pull-out: mid-swing out of the hotel bay, then settled across its half.
  for (const [index, label] of [[checkpoints[1], 'pulling out'], [checkpoints[2], 'settled']] as const) {
    const previous = index === checkpoints[1] ? connector + 1 : checkpoints[1] + 1;
    state = await play(page, steers, previous, index + 1);
    expect(state.section).toBe(1);
    const pose = freightPose(event, state.distance)[0];
    const [bus] = (await stats(page)).pullout.filter(node => node.enabled);
    expect(bus, label).toBeTruthy();
    expect(bus.z, label).toBeCloseTo(pose.distance, 3);
    expect(bus.x, label).toBeCloseTo(beach.center(pose.distance) + pose.offset, 2);
    expect(bus.yaw, label).toBeCloseTo(roadHeading(beach.center, pose.distance) + pose.yaw, 3);
    if (label === 'settled') expect(Math.abs(pose.yaw)).toBeGreaterThan(0.45);
  }

  // A ball on its way across, at the simulated offset.
  state = await play(page, steers, checkpoints[2] + 1, checkpoints[3] + 1);
  const ballRun = states[checkpoints[3]];
  expect(state.distance).toBeCloseTo(ballRun.distance, 6);
  const ballIndex = beach.hazards.findIndex(h => h.kind === 'beachball' && h.distance === 492);
  expect(ballRun.hazardAges[ballIndex]).toBeGreaterThan(0);
  const balls = (await stats(page)).beachballs.filter(ball => ball.enabled && Math.abs(ball.z - 492) < 0.01);
  expect(balls).toHaveLength(1);
  expect(balls[0].x).toBeCloseTo(beach.center(492) + hazardOffset(beach.hazards[ballIndex], ballRun.hazardAges[ballIndex]), 2);

  // The order driver keeps to the open lane: the bus is cleared, as in the Node run.
  state = await play(page, steers, checkpoints[3] + 1, steers.length);
  expect(state.phase).toBe('delivery');
  await expect(page.locator('#score')).not.toHaveText('0');
  expect(errors).toEqual([]);
});
