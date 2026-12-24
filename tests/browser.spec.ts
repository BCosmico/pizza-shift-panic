import { expect, test } from '@playwright/test';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import type { Page } from '@playwright/test';
import { BEAT_TALLY_END, BEAT_TALLY_START, DELIVERY_CUT, LIMIT, WIPEOUT_PENALTY } from '../src/game.ts';
import clips from '../src/assets/audio/clips.json' with { type: 'json' };
import { eventTarget, makeCourse, megaEvent, PAD_HALF_LENGTH, setEventStart } from '../src/stage.ts';
import { LEGACY_EVENT_QUERY, seedWithEvent } from './seeds.ts';
import { openRecorded, readRecording } from './support/courses.ts';
import { unpackCourse } from '../src/course-fixture.ts';
import { chooseGraphics } from './support/menu.ts';

// The truck-flood recording: delivery 1 is a truck in Port Electric with a centered truck ramp, delivery 2 a Flash Flood
// on Beach Boulevard.
const warningClip = {
  truck: clips.effects.truckWarning, collapse: clips.effects.collapseWarning,
  flood: clips.effects.floodWarning, helicopter: clips.effects.heliWarning,
} as const;

// Inspect the actual decoded buffers and the signal reaching the speakers.
function monitorAudio() {
  const starts: number[] = [];
  let meter: AnalyserNode;
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
    if (offset !== undefined) starts.push(offset);
    start.call(this, when, offset, duration);
  };
  const create = AudioContext.prototype.createDynamicsCompressor;
  AudioContext.prototype.createDynamicsCompressor = function () {
    const limiter = create.call(this);
    meter = this.createAnalyser();
    limiter.connect(meter);
    return limiter;
  };
  Object.assign(window, { audioProbe: () => {
    const samples = new Float32Array(2048);
    meter?.getFloatTimeDomainData(samples);
    return { starts, state: meter?.context.state, peak: Math.max(...samples.map(Math.abs)) };
  } });
}

type FreightPanel = { name: string; own: boolean; shown: boolean; rootShown: boolean; z: number };

// Babylon is bundled without a global handle, so capture the scene when the engine registers it.
function captureScene() {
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
}

// Freight panels belong to the stretch built for the next delivery: report their own enabled flag,
// their effective visibility, and whether the stretch root is already showing them through the connector.
function freightPanels(page: Page, kind: 'cargo' | 'gates' | 'squeeze' | 'pullout') {
  return page.evaluate((kind): FreightPanel[] => {
    type Node = { name: string; parent?: Node; position: { z: number }; isEnabled(checkAncestors?: boolean): boolean };
    const { babylonScene } = window as Window & { babylonScene?: { transformNodes: Node[] } };
    return (babylonScene?.transformNodes ?? []).filter(node => node.name === kind).map(node => ({
      name: node.parent!.name, own: node.isEnabled(false), shown: node.isEnabled(true),
      rootShown: node.parent!.isEnabled(true), z: node.position.z,
    }));
  }, kind);
}

type SceneNode = { name: string; isEnabled(checkAncestors?: boolean): boolean };

// Event props are TransformNodes or meshes in the shared scene. `own` is the node's own flag and
// `shown` includes its ancestors, which is what separates the connector preload from a visible prop.
function sceneNodes(page: Page, name: string) {
  return page.evaluate((name) => {
    const { babylonScene } = window as Window & { babylonScene?: { transformNodes: SceneNode[]; meshes: SceneNode[] } };
    return [...(babylonScene?.transformNodes ?? []), ...(babylonScene?.meshes ?? [])]
      .filter(node => node.name === name).map(node => ({ own: node.isEnabled(false), shown: node.isEnabled(true) }));
  }, name);
}

// Scripted runs step the simulation through the ?manualClock hook. Each step is exact, and the page draws a
// frame every six steps, the way play samples audio and visuals, so skids and cues are not skipped. Waits on the
// page then only observe steps that have already happened, so a slow browser frame cannot move the rider.
type SimWindow = Window & {
  stepSimulation(steps: number, steer: number): {
    phase: string; section: number; distance: number; offset: number; bayOffset: number;
  };
};

const FRAME_EVERY_STEPS = 6;

function simulate(page: Page, steps: number, steer = 0) {
  return page.evaluate(async ([steps, steer, every]) => {
    const { stepSimulation } = window as SimWindow;
    const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    let state = stepSimulation(0, steer);
    for (let n = 1; n <= steps; n++) {
      state = stepSimulation(1, steer);
      if (n % every === 0) await nextFrame();
    }
    return state;
  }, [steps, steer, FRAME_EVERY_STEPS] as const);
}

// Steps until the rider reaches a distance in the given section, which may be later than the current one.
function advanceToIn(page: Page, section: number, distance: number, steer = 0) {
  return page.evaluate(async ([section, target, steer, every]) => {
    const { stepSimulation } = window as SimWindow;
    const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    let state = stepSimulation(0, steer);
    for (let n = 1; (state.section < section || (state.section === section && state.distance < target))
      && state.phase !== 'timeout'; n++) {
      state = stepSimulation(1, steer);
      if (n % every === 0) await nextFrame();
    }
    return state;
  }, [section, distance, steer, FRAME_EVERY_STEPS] as const);
}

// Steps through the first delivery's section until the rider reaches a distance, holding one steering value.
function advanceTo(page: Page, distance: number, steer = 0) {
  return advanceToIn(page, 0, distance, steer);
}

// Turns toward the delivery bay until the rider is lined up, then straightens until the bay brakes them.
function lineUp(page: Page) {
  return page.evaluate(async (every) => {
    const { stepSimulation } = window as SimWindow;
    const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    let state = stepSimulation(0, 0);
    for (let n = 1; state.phase !== 'delivery' && state.phase !== 'timeout' && state.distance < 1000; n++) {
      const gap = state.bayOffset - state.offset;
      state = stepSimulation(1, Math.abs(gap) > 0.6 ? Math.sign(gap) : 0);
      if (n % every === 0) await nextFrame();
    }
    return state;
  }, FRAME_EVERY_STEPS);
}

// Follows the on-screen guide the way a player does: hold the arrow it shows, release on the up arrow.
function steerByHint(page: Page) {
  return page.evaluate(() => {
    let held = '';
    const press = (code: string) => {
      if (held === code) return;
      if (held) window.dispatchEvent(new KeyboardEvent('keyup', { code: held }));
      held = code;
      if (held) window.dispatchEvent(new KeyboardEvent('keydown', { code: held }));
    };
    const hints: string[] = [];
    let stopped = false;
    Object.assign(window, { stopHint: () => { stopped = true; press(''); } });
    const tick = () => {
      if (stopped) return;
      const text = document.querySelector('#route')?.textContent ?? '';
      if (/→/.test(text) && !/↑/.test(text)) press('ArrowRight');
      else if (/←/.test(text) && !/↑/.test(text)) press('ArrowLeft');
      else press('');
      if (text && hints.at(-1) !== text) hints.push(text);
      Object.assign(window, { hints });
      requestAnimationFrame(tick);
    };
    tick();
  });
}

function probe(page: Page) {
  return page.evaluate(() => (window as Window & {
    audioProbe(): { starts: number[]; state: string; peak: number }
  }).audioProbe());
}

test('menu music, mute, tab suspension and countdown audio reach the mixer', async ({ page }) => {
  await page.addInitScript(monitorAudio);
  await page.goto('/');
  await chooseGraphics(page, 'Retro');
  await expect.poll(async () => (await probe(page)).starts).toContain(clips.music.menu[0]);
  await expect.poll(async () => (await probe(page)).peak).toBeGreaterThan(.005);
  await page.locator('#title-sound').click();
  await expect.poll(async () => (await probe(page)).peak).toBeLessThan(.0001);
  await page.locator('#title-sound').click();
  await expect.poll(async () => (await probe(page)).peak).toBeGreaterThan(.005);
  for (const hidden of [true, false]) {
    await page.evaluate(value => {
      Object.defineProperty(document, 'hidden', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await expect.poll(async () => (await probe(page)).state).toBe(hidden ? 'suspended' : 'running');
  }
  await page.locator('#play').click();
  await expect.poll(async () => (await probe(page)).starts).toContain(clips.effects.count[0]);
  await expect.poll(async () => (await probe(page)).starts, { timeout: 10000 }).toContain(clips.music.drive[0]);
  expect((await probe(page)).starts).toContain(clips.effects.go[0]);
});

function roadColors(page: Page) {
  return page.locator('#road').evaluate((node: HTMLCanvasElement) =>
    new Promise<number>((resolve) => requestAnimationFrame(() => {
      const gl = node.getContext('webgl2');
      if (!gl) {
        resolve(0);
        return;
      }
      const pixels = new Uint8Array(4 * node.width * node.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, node.width, node.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const colors = new Set<number>();
      for (let i = 0; i < pixels.length; i += 28) {
        colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
      }
      resolve(colors.size);
    })));
}

function skyGreen(page: Page) {
  return page.locator('#road').evaluate((node: HTMLCanvasElement) =>
    new Promise<number>((resolve) => requestAnimationFrame(() => {
      const gl = node.getContext('webgl2')!;
      const pixel = new Uint8Array(4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(Math.floor(node.width / 2), node.height - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      resolve(pixel[1]);
    })));
}

test('graphics preview persists across reload, rotation and starting a delivery', async ({ page }) => {
  await page.goto('/');
  const road = page.locator('#road');
  const sharp = page.getByRole('radio', { name: 'Sharp' });
  const retro = page.getByRole('radio', { name: 'Retro' });
  // Graphics live in Settings, so open it before reading the radios.
  const openSettings = () => page.locator('#open-settings').click();
  const scanlines = () => page.locator('#cabinet').evaluate((node) =>
    getComputedStyle(node, '::after').backgroundImage);
  await openSettings();
  await expect(sharp).toBeEnabled();
  await expect(sharp).toBeChecked();
  expect(await scanlines()).toBe('none');
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(road).toHaveAttribute('width', '1280');
  await retro.check();
  expect(await scanlines()).toContain('repeating-linear-gradient');
  await expect(road).toHaveAttribute('width', '480');
  await page.reload();
  await openSettings();
  await expect(retro).toBeEnabled();
  await expect(retro).toBeChecked();
  expect(await scanlines()).toContain('repeating-linear-gradient');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(road).toHaveAttribute('height', '360');
  await retro.press('ArrowRight');
  await expect(sharp).toBeChecked();
  expect(await scanlines()).toBe('none');
  await expect(road).toHaveAttribute('width', '390');
  await page.locator('#exit-settings').click();
  await page.locator('#play').click();
  await expect(page.locator('#graphics')).toBeHidden();
  // Fullscreen may switch back to landscape.
  await expect.poll(() => road.evaluate((canvas: HTMLCanvasElement) =>
    canvas.height === canvas.clientHeight && canvas.width === canvas.clientWidth)).toBe(true);
  const toggle = page.locator('#toggle-graphics');
  await expect(toggle).toHaveText('Sharp');
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'run', { timeout: 10_000 });
  const distance = () => page.locator('#progress').evaluate((node: HTMLProgressElement) => node.value);
  await expect.poll(distance).toBeGreaterThan(5);
  const before = await distance();
  await toggle.click();
  await expect(toggle).toHaveText('Retro');
  expect(await scanlines()).toContain('repeating-linear-gradient');
  await expect.poll(() => road.evaluate((canvas: HTMLCanvasElement) =>
    canvas.clientHeight > canvas.clientWidth ? canvas.height === 360 : canvas.width === 480)).toBe(true);
  await page.keyboard.down('g');
  await page.keyboard.down('g');
  await page.keyboard.up('g');
  await expect(toggle).toHaveText('Sharp');
  expect(await scanlines()).toBe('none');
  await expect.poll(distance).toBeGreaterThan(before);
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'run');
  await page.keyboard.press('g');
  await page.reload();
  await openSettings();
  await expect(retro).toBeEnabled({ timeout: 10_000 });
  await expect(retro).toBeChecked();
  await expect(toggle).toBeHidden();
});

test.describe('Sharp graphics', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 320, height: 640 } });

  test('matches display pixels and fits the Full HD bounds in either orientation', async ({ page }) => {
    await page.goto('/');
    const sharp = page.getByRole('radio', { name: 'Sharp', exact: true });
    const road = page.locator('#road');
    // Graphics sit in Settings, so the panel scrolls to the graphics choice on this short window.
    await page.locator('#open-settings').click();
    await sharp.scrollIntoViewIfNeeded();
    await expect(sharp).toBeInViewport({ ratio: 1 });
    await page.getByRole('radio', { name: 'Retro' }).check();
    await sharp.check();
    await expect(road).toHaveAttribute('width', '640');
    await page.reload();
    await page.locator('#open-settings').click();
    await expect(sharp).toBeEnabled({ timeout: 10_000 });
    await expect(sharp).toBeChecked();
    await expect(road).toHaveAttribute('width', '640');
    await page.setViewportSize({ width: 540, height: 1200 });
    await expect(road).toHaveAttribute('height', '1920');
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(road).toHaveAttribute('height', '1080');
    const size = await road.evaluate((canvas: HTMLCanvasElement) => ({
      width: canvas.width, aspect: canvas.clientWidth / canvas.clientHeight,
    }));
    expect(size.width).toBeLessThanOrEqual(1920);
    expect(size.width / 1080).toBeCloseTo(size.aspect, 2);
    await page.getByRole('radio', { name: 'Retro' }).check();
    await expect(road).toHaveAttribute('width', '480');
  });
});

// The second acceleration tick (0.5 m/s, displayed as 2 km/h) enables steering.
// Measure inside the browser so Playwright polling delays don't affect the result.
async function timeRetry(page: Page, device: 'keyboard' | 'touch' | 'gamepad') {
  await page.evaluate(device => {
    const speed = document.querySelector('#speed')!;
    const cabinet = document.querySelector('#cabinet')!;
    const begin = () => {
      const start = performance.now();
      // Capture the first countdown frame before a slow browser round trip
      // can miss it. The retry is intentionally shorter than a second.
      const countdown = new MutationObserver(() => {
        if (cabinet.getAttribute('data-phase') !== 'countdown') return;
        countdown.disconnect();
        speed.setAttribute('data-retry-start', [
          document.querySelector('#clock')!.textContent,
          document.querySelector('#callout')!.textContent,
          cabinet.matches('.impact, .boosting'),
        ].join('/'));
      });
      countdown.observe(cabinet, { attributes: true, attributeFilter: ['data-phase'] });
      const observer = new MutationObserver(() => {
        if (Number(speed.textContent) < 2) return;
        observer.disconnect();
        speed.setAttribute('data-retry-ms', String(performance.now() - start));
      });
      observer.observe(speed, { childList: true });
    };
    speed.removeAttribute('data-retry-ms');
    speed.removeAttribute('data-retry-start');
    if (device === 'gamepad') {
      const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 9 }));
      const pad = { mapping: 'standard', axes: [-1], buttons };
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
      begin();
    } else {
      const target = device === 'keyboard' ? window : document.querySelector('#restart')!;
      target.addEventListener(device === 'keyboard' ? 'keydown' : 'touchstart', begin, { once: true, capture: true });
    }
  }, device);
}

async function checkRetry(page: Page, device: string) {
  const speed = page.locator('#speed');
  await expect(speed).toHaveAttribute('data-retry-start', `${LIMIT.toFixed(1)}/1/false`);
  await expect(speed).toHaveAttribute('data-retry-ms', /\d/);
  const ms = Number(await speed.getAttribute('data-retry-ms'));
  console.log(`${device} retry to steering: ${Math.round(ms)} ms`);
  expect(ms).toBeLessThan(2000);
  // Holding a direction from countdown must take the scooter to the road edge.
  await expect(page.locator('#callout')).toHaveText(`WIPEOUT! −${WIPEOUT_PENALTY} SEC`);
}

test('production build renders the stage, accepts keyboard input and restarts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(() => { Math.random = () => 0.5; });
  await page.goto('/');
  const play = page.locator('#play');
  await expect(play).toBeEnabled();
  await page.locator('#open-settings').click();
  await expect(page.getByRole('group', { name: 'Controls' })).toBeVisible();
  await page.locator('#exit-settings').click();
  await expect(page.getByRole('button', { name: 'Steer left' })).toBeHidden();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'menu');
  // The title scene draws its own pavement at the bottom edge, not the dawn sky of the old menu.
  await expect.poll(() => skyGreen(page)).toBe(49);
  // Sample the canvas during a frame and confirm the city and road draw beyond the clear color.
  await expect.poll(() => roadColors(page), { timeout: 10_000 }).toBeGreaterThan(35);
  await play.click();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown');
  await expect(page.getByRole('button', { name: 'Steer left' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Steer right' })).toBeVisible();
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await expect.poll(() => page.evaluate(() => document.fullscreenElement?.tagName)).toBe('MAIN');
  }
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'run', { timeout: 10_000 });
  await expect.poll(async () => Number(await page.locator('#speed').textContent())).toBeGreaterThan(20);
  await page.keyboard.down('ArrowRight');
  await expect(page.locator('#callout')).toHaveText(`WIPEOUT! −${WIPEOUT_PENALTY} SEC`);
  await page.keyboard.up('ArrowRight');
  await expect.poll(() => roadColors(page)).toBeGreaterThan(35);
  await timeRetry(page, 'keyboard');
  await page.keyboard.press('r');
  await page.keyboard.down('ArrowLeft');
  await checkRetry(page, 'keyboard');
  await page.keyboard.up('ArrowLeft');
  await timeRetry(page, 'gamepad');
  await checkRetry(page, 'gamepad');
  await page.getByRole('button', { name: 'Sound on' }).click();
  await expect(page.getByRole('button', { name: 'Sound off' })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

// Real-time run: the scripted route and the 32 second clock share one browser frame loop, so an occasional
// slow frame can move a crossing or the bay by a few metres. Retries keep that from failing the suite;
// Playwright still reports a retried pass as flaky.
test('a complete keyboard delivery plays the pizza beat and continues into the next course', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The full run is covered in Chromium.');
  test.setTimeout(110_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(monitorAudio);
  await page.addInitScript(captureScene);
  // This shift starts with a centered truck ramp, pizza fork, and twin vans, then a flood and an underpass.
  expect(readRecording('truck-flood').slice(0, 2).map(course => unpackCourse(course).event)).toEqual(['truck', 'flood']);
  await openRecorded(page, 'truck-flood');
  // ?manualClock: the simulation moves only through the steps this test asks for.
  await page.goto(`/?manualClock&${LEGACY_EVENT_QUERY}&eventAt=0`);
  // Retro draws about a fifth as many pixels as Sharp, which keeps frames quick on software WebGL.
  await chooseGraphics(page, 'Retro');
  const speedLines = page.locator('.speed-lines');
  await expect(speedLines).toBeHidden();
  // The title scene's pavement at the bottom edge in Retro (the dawn sky returns after DELIVER).
  await expect.poll(() => skyGreen(page)).toBe(47);
  await page.locator('#play').click();
  // The countdown is 2.5 seconds of simulation, then the rider drives into the truck ramp.
  await simulate(page, 145);
  // Back in the chase view before GO, under the same dawn sky as if the pizzeria had never been there.
  await expect.poll(() => skyGreen(page)).toBe(90);
  await simulate(page, 7);
  await advanceTo(page, 66);
  await expect(page.locator('#route')).toHaveText(/^AIR · [\d.]+ M$/);
  await advanceTo(page, 96);
  // The landing lights the meter but does not displace a live truck warning.
  await expect(page.locator('#callout')).toHaveText('ONCOMING TRUCK!');
  await expect(page.locator('#combo-label')).toHaveText('1 / 2');
  await expect(page.locator('#cabinet')).toHaveClass(/boosting/);
  // This run emulates reduced motion, which suppresses the speed-line streaks (VISUAL_POLISH_PLAN.md section 1).
  await expect(speedLines).toBeHidden();
  await expect(page.locator('#route')).toHaveText('TRUCK RAMP ↑');
  await advanceTo(page, 160);
  // The zero-point truck clear advances the streak while traffic has priority.
  await expect(page.locator('#callout')).toHaveText('CROSS TRAFFIC!');
  await expect(page.locator('#combo-tier')).toHaveText('×1.5');
  await advanceTo(page, 470);
  await expect(page.locator('#route')).toHaveText('← PIZZA RAMP · JUMP RAMP →');
  // Steer through the pizza fork and the van ramp, then let go.
  await advanceTo(page, 478);
  await advanceTo(page, 490, -1);
  // The pizza is tossed at the ramp lip, 505 m, and flies ahead of a boosting rider, so the hint soon follows it.
  await advanceTo(page, 516);
  await expect(page.locator('#route')).toHaveText('CATCH PIZZA →');
  await advanceTo(page, 536, 1);
  // The van hint shows for the 30 metres before the vans at 608 m.
  await advanceTo(page, 590);
  await expect(page.locator('#route')).toHaveText('VAN RAMP · LONG LEFT · SHORT RIGHT');
  const bayState = () => page.evaluate(() => {
    const scene = (window as Window & { babylonScene?: import('@babylonjs/core/scene.js').Scene }).babylonScene;
    const lights = scene?.getMeshByName('delivery lights');
    const material = lights?.material as import('@babylonjs/core/Materials/standardMaterial.js').StandardMaterial;
    const bands = material.opacityTexture as Texture;
    return { color: lights?.isEnabled() && material.emissiveColor.toHexString(),
      offset: bands.vOffset, wrap: bands.wrapV, alpha: material.alpha };
  });
  const padFrame = () => page.evaluate(() => {
    const scene = (window as Window & { babylonScene?: import('@babylonjs/core/scene.js').Scene }).babylonScene;
    const mat = scene?.getMeshByName('dash pad')?.material as import('@babylonjs/core/Materials/standardMaterial.js').StandardMaterial;
    const atlas = mat.emissiveTexture as Texture;
    return [atlas.uOffset, atlas.vOffset];
  });
  expect(await padFrame()).toEqual([0, 0]);
  const alleyPad = await page.evaluate(() => {
    const scene = (window as Window & { babylonScene?: import('@babylonjs/core/scene.js').Scene }).babylonScene;
    return scene?.meshes.filter(mesh => mesh.name === 'dash pad')
      .map(mesh => Array.from(mesh.getVerticesData('position') ?? []))
      .find(vertices => vertices[2] === 366);
  });
  const course = unpackCourse(readRecording('truck-flood')[0]);
  const ramp = course.ramps.find(r => r.lip === 383)!;
  expect(alleyPad).toBeDefined();
  expect(alleyPad!.at(-1)).toBe(ramp.lip - ramp.length - 1);
  expect(alleyPad!.at(-1)! - alleyPad![2]).toBe(2 * PAD_HALF_LENGTH);
  for (let i = 0; i < alleyPad!.length; i += 6) {
    const z = alleyPad![i + 2];
    expect((alleyPad![i] + alleyPad![i + 3]) / 2).toBeCloseTo(course.center(z) + ramp.offset, 4);
  }
  // Motion needs simulation steps: the bay and pads animate from the run's own clock.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Scene values change when the next frame draws, so each check waits for that frame.
  await simulate(page, 30);
  await expect.poll(padFrame).not.toEqual([0, 0]);
  expect((await bayState()).wrap).toBe(Texture.WRAP_ADDRESSMODE);
  await expect.poll(async () => (await bayState()).offset).toBeLessThan(0);
  const moving = await bayState();
  await simulate(page, 6);
  await expect.poll(async () => (await bayState()).offset).not.toBe(moving.offset);
  await expect.poll(async () => (await bayState()).alpha).not.toBe(moving.alpha);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await advanceTo(page, 905);
  await expect.poll(padFrame).toEqual([0, 0]);
  await expect.poll(bayState).toMatchObject({ color: '#FFDA30', offset: 0, alpha: 1 });
  await expect(page.locator('#route')).toHaveText('DELIVERY BAY →');
  // Turn toward the bay until lined up; the bay then brakes the rider into the delivery.
  const arrived = await lineUp(page);
  expect(arrived.phase).toBe('delivery');
  await expect(page.locator('#callout')).toHaveText('PIZZA!');
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'delivery');
  await expect.poll(bayState).toMatchObject({ color: '#50FF99', offset: 0, alpha: 1 });
  await expect(speedLines).toBeHidden();
  const bonusLabel = page.locator('#time-bonus-label');
  await expect(bonusLabel).toHaveText(/^Time bonus · \d+s × 25$/);
  const seconds = Number((await bonusLabel.textContent())?.match(/(\d+)s/)?.[1]);
  const bonus = seconds * 25;
  // The tally counts up from zero once BEAT_TALLY_START has passed, while the lights keep moving.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(async () => (await bayState()).offset).toBeLessThan(0);
  const tallyLights = await bayState();
  await simulate(page, 30);
  await expect.poll(async () => (await bayState()).offset).not.toBe(tallyLights.offset);
  await expect.poll(async () => (await bayState()).alpha).not.toBe(tallyLights.alpha);
  // 90 steps in total: after the catch and the tally start, before the tally ends.
  const afterTallyStart = 90;
  expect(afterTallyStart / 60).toBeGreaterThan(BEAT_TALLY_START);
  expect(afterTallyStart / 60).toBeLessThan(BEAT_TALLY_END);
  await simulate(page, afterTallyStart - 30);
  if (bonus > 0) await expect(page.locator('#time-bonus')).not.toHaveText(`+0 / ${bonus}`);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The tally is complete at BEAT_TALLY_END. The tally display only redraws in the delivery phase, so read it
  // there (before DELIVERY_CUT), then run on to the cut where the shift moves to the connector.
  const tallyDoneStep = Math.ceil(BEAT_TALLY_END * 60) + 2;
  expect(tallyDoneStep / 60).toBeLessThan(DELIVERY_CUT);
  await simulate(page, tallyDoneStep - afterTallyStart);
  await expect(page.locator('#time-bonus')).toHaveText(`+${bonus} / ${bonus}`);
  const deliveryTotal = page.locator('#delivery-total');
  await expect(deliveryTotal).toHaveText(/^\d+$/);
  const finalTotal = await deliveryTotal.innerText();
  await simulate(page, Math.ceil(DELIVERY_CUT * 60) - tallyDoneStep + 6);
  await expect(page.locator('#route')).toHaveText('NEXT DELIVERY ↑');
  // The connector already shows the preloaded delivery 2 stretch. Its tour bus must stay hidden
  // at their default positions until update() moves them into range.
  const beach = unpackCourse(readRecording('truck-flood')[1]);
  expect(beach.districtId).toBe('beach-boulevard');
  await expect.poll(async () => (await freightPanels(page, 'pullout')).filter(panel => panel.rootShown).length,
    { message: 'delivery 2 stretch is built and shown by the connector' }).toBe(1);
  expect(await freightPanels(page, 'pullout')).toEqual([
    expect.objectContaining({ name: 'stretch-1', own: false, shown: false, rootShown: true })]);
  await expect(page.locator('#score')).toHaveText(finalTotal);
  // Delivery 2's flood props are built by the connector but stay hidden until the rider is in range.
  for (const name of ['flood surface', 'manhole']) {
    const nodes = await sceneNodes(page, name);
    expect(nodes.length, name).toBeGreaterThan(0);
    expect(nodes.every(node => !node.own && !node.shown), name).toBe(true);
  }
  await advanceToIn(page, 1, 0);
  await expect.poll(() => page.locator('#progress').evaluate((node: HTMLProgressElement) => node.value))
    .toBeLessThan(150);
  // The connector blends from daylight into violet dusk over its first 30 metres.
  await advanceToIn(page, 1, 30);
  let nextSky = 0;
  await expect.poll(async () => {
    nextSky = await skyGreen(page);
    return nextSky === 32; // Seeded transition from daylight to violet dusk.
  }).toBe(true);
  await advanceToIn(page, 1, 61);
  // Delivery 2 has started but the bus at 420 m is still outside the 165 m reveal range.
  expect(await freightPanels(page, 'pullout')).toEqual([expect.objectContaining({ shown: false })]);
  await expect.poll(() => skyGreen(page)).toBe(nextSky);
  await expect.poll(() => roadColors(page)).toBeGreaterThan(35);
  await advanceToIn(page, 1, 100);
  await expect.poll(async () => (await sceneNodes(page, 'flood surface')).some(node => node.own && node.shown)).toBe(true);
  // The underpass hint shows from 224 m to the ramp at 316 m.
  await advanceToIn(page, 1, 230);
  await expect(page.locator('#route')).toHaveText('LOW ROAD ↑ · HIGH ROAD →');
  await advanceToIn(page, 1, 400);
  await expect(page.locator('#route')).toHaveText('BUS PULLING OUT · KEEP ' + (beach.freight!.target < 0 ? 'LEFT' : 'RIGHT'));
  await advanceToIn(page, 1, 426);
  // Inside the reveal range the bus is enabled and sits at the simulated distance along the stretch.
  const buses = await freightPanels(page, 'pullout');
  expect(buses).toEqual([expect.objectContaining({ own: true, shown: true })]);
  expect(buses[0].z).toBeCloseTo(beach.freight!.panels[0].distance, 1);
  const { starts } = await probe(page);
  expect(starts).toContain(clips.effects.deliver[0]);
  expect(starts).toContain(clips.effects.tire[0]);
  // Each delivery announces whichever mega event it actually drew.
  for (const section of [0, 1]) {
    const opening = section === 0 ? 'truck' : 'flood';
    expect(starts, `delivery ${section + 1} ${opening} warning`).toContain(warningClip[opening][0]);
  }
  expect(starts).toContain(clips.effects.warning[0]);
  expect(starts.filter(offset => offset === clips.music.drive[0])).toHaveLength(1);
  await page.evaluate(() => { Math.random = () => 0.5; });
  await page.keyboard.press('r');
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown');
  await expect(page.locator('#score')).toHaveText('0');
  await expect.poll(() => skyGreen(page)).toBe(92);
  await expect.poll(() => roadColors(page)).toBeGreaterThan(35);
  expect(errors).toEqual([]);
});

const eventSpecs = [
  { kind: 'flood', nodes: ['flood surface'], warning: 'FLASH FLOOD!', clear: 'HIGH AND DRY! +300', clearAt: 207 },
  { kind: 'helicopter', nodes: ['helicopter disaster'], warning: 'CONTAINER DROP!', clear: 'DODGED THE DROP! +300', clearAt: 180 },
] as const;

for (const { kind, nodes, warning, clear, clearAt } of eventSpecs) {
  test(`a ${kind} on delivery 1 stays hidden until in range and is cleared by following the guide`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'The real-time event run is covered in Chromium.');
    test.setTimeout(60_000);
    const seed = seedWithEvent(kind);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(captureScene);
    await page.addInitScript((seed) => { Math.random = () => seed / 2 ** 32; }, seed);
    // The event is pinned to the opening (?eventAt=0), where these scripted sightings and clears were written.
    await page.goto('/?eventAt=0');
    await page.locator('#play').click();
    // Sample at the start line. By the time Playwright observes "run" the
    // scooter can already be past the helicopter's 4 m visibility threshold.
    await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown', { timeout: 10_000 });
    await expect(page.locator('#cabinet')).toHaveAttribute('data-seed', String(seed));
    const reach = (distance: number) => page.waitForFunction((meters) =>
      Number(document.querySelector<HTMLProgressElement>('#progress')?.value) >= meters, distance);
    // Before the warning range the event props exist but their own flag is off.
    for (const name of nodes) {
      const found = await sceneNodes(page, name);
      expect(found.length, name).toBeGreaterThan(0);
      expect(found.every(node => !node.shown), name).toBe(true);
    }
    await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'run', { timeout: 10_000 });
    await steerByHint(page);
    await page.waitForFunction((text) => document.querySelector('#callout')?.textContent === text, warning,
      { polling: 'raf', timeout: 15_000 });
    await reach(kind === 'flood' ? 75 : 40);
    expect((await sceneNodes(page, nodes[0])).some(node => node.own && node.shown), nodes[0]).toBe(true);
    await page.waitForFunction((text) => document.querySelector('#callout')?.textContent === text, clear,
      { polling: 'raf', timeout: 25_000 });
    await reach(clearAt);
    await expect(page.locator('#cabinet')).not.toHaveClass(/wipeout/);
    const hints = await page.evaluate(() => (window as Window & { hints: string[] }).hints);
    const label = kind === 'flood' ? 'SCAFFOLD' : 'SAFE SIDE';
    expect(hints.some(hint => hint.includes(label))).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('the helicopter guide arrow points at the lane the container is not in at contact', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The real-time event run is covered in Chromium.');
  test.setTimeout(60_000);
  const seed = seedWithEvent('helicopter');
  // Pinned to the opening, matching the page's ?eventAt=0.
  setEventStart(0);
  const course = makeCourse(0, seed);
  setEventStart();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((seed) => { Math.random = () => seed / 2 ** 32; }, seed);
  await page.goto('/?eventAt=0');
  await page.locator('#play').click();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'run', { timeout: 10_000 });
  await steerByHint(page);
  const arrow = (text: string) => text.includes('→') ? 1 : text.includes('←') ? -1 : 0;
  // The first arrow shown for each swing must point from the center toward eventTarget's lane.
  const first = course.helicopter!.swings[0];
  await page.waitForFunction(() => (window as Window & { hints?: string[] }).hints?.some(hint => hint.includes('SAFE SIDE')),
    null, { timeout: 15_000 });
  const hints = await page.evaluate(() => (window as Window & { hints: string[] }).hints);
  const shown = hints.find(hint => hint.includes('SAFE SIDE'))!;
  expect(arrow(shown)).toBe(Math.sign(eventTarget(course, 0)!.offset));
  expect(arrow(shown)).toBe(-first.side);
  await page.waitForFunction(() => document.querySelector('#callout')?.textContent === 'DODGED THE DROP! +300',
    null, { polling: 'raf', timeout: 25_000 });
});

test.describe('phone controls', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Chrome DevTools dispatches the multi-touch sequence.');
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('auto throttle, simultaneous touch input, and restart work', async ({ page }) => {
    await page.goto('/');
    await page.locator('#open-settings').tap();
    await page.getByRole('group', { name: 'Controls' }).scrollIntoViewIfNeeded();
    await expect(page.getByRole('group', { name: 'Controls' })).toBeInViewport({ ratio: 1 });
    await page.locator('#exit-settings').tap();
    await page.locator('#play').tap();
    const selection = await page.locator('.hud-top').evaluate((node) => ({
      style: getComputedStyle(node).userSelect,
      blocked: !node.dispatchEvent(new Event('selectstart', { bubbles: true, cancelable: true })),
      calloutBlocked: !node.dispatchEvent(new Event('contextmenu', { bubbles: true, cancelable: true })),
    }));
    expect(selection).toEqual({ style: 'none', blocked: true, calloutBlocked: true });
    const right = page.getByRole('button', { name: 'Steer right' });
    const left = page.getByRole('button', { name: 'Steer left' });
    await expect(right).toBeVisible();
    await expect(page.locator('[data-drive]')).toHaveCount(2);
    const canvas = page.locator('#road');
    const controls = page.locator('.touch-controls');
    await page.keyboard.press('ArrowLeft');
    await expect(controls).toHaveCSS('opacity', '0');
    await expect(controls).toBeHidden();
    await canvas.tap();
    await expect(controls).toHaveCSS('opacity', '1');

    await page.evaluate(() => {
      const pad = { mapping: 'standard', axes: [0.8], buttons: [] };
      Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        value: () => [pad],
      });
    });
    await expect(controls).toHaveCSS('opacity', '0');
    await canvas.tap();
    await expect(controls).toHaveCSS('opacity', '1');
    await page.evaluate(() => Reflect.deleteProperty(navigator, 'getGamepads'));

    const canvasSize = () => canvas.evaluate((node: HTMLCanvasElement) => ({
      width: node.width, height: node.height, visibleRatio: node.clientWidth / node.clientHeight,
      visibleHeight: node.clientHeight,
    }));
    await expect.poll(async () => {
      const { width, height, visibleRatio, visibleHeight } = await canvasSize();
      return height > width && Math.abs(width / height - visibleRatio) < 0.02 && visibleHeight > 844 * 0.7;
    }).toBe(true);
    await expect.poll(async () => Number(await page.locator('#speed').textContent()),
      { timeout: 12_000 }).toBeGreaterThan(20);
    const center = async (control: typeof right, id: number) => {
      const bounds = await control.boundingBox();
      if (!bounds) throw new Error('Touch control is outside the page.');
      return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2, id };
    };
    const steeringTouch = await center(right, 1);
    const otherTouch = await center(left, 2);
    await right.evaluate((node) => {
      document.addEventListener('touchstart', (event) => {
        node.setAttribute('data-touch-start-handled', String(!event.cancelable || event.defaultPrevented));
      }, { once: true });
    });
    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [steeringTouch] });
    await expect(right).toHaveAttribute('data-touch-start-handled', 'true');
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [steeringTouch, otherTouch] });
    await expect(right).toHaveAttribute('data-held', '');
    await expect(left).toHaveAttribute('data-held', '');
    // Keep both contacts down beyond the native long-press threshold.
    await page.waitForTimeout(800);
    await expect(right).toHaveAttribute('data-held', '');
    await expect(left).toHaveAttribute('data-held', '');
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(right).not.toHaveAttribute('data-held', '');
    await expect(left).not.toHaveAttribute('data-held', '');
    await expect.poll(async () => Number(await page.locator('#speed').textContent())).toBeGreaterThan(20);
    const actions = page.locator('.game-actions');
    await expect(actions.getByRole('button', { name: 'Sound on' })).toBeVisible();
    await expect(page.locator('.touch-controls').getByRole('button')).toHaveCount(2);
    await timeRetry(page, 'touch');
    await actions.getByRole('button', { name: 'Restart', exact: true }).tap();
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [steeringTouch] });
    await checkRetry(page, 'touch');
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.evaluate(async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
    });
    await page.setViewportSize({ width: 360, height: 565 });
    await page.getByRole('button', { name: 'Sharp graphics, switch mode' }).tap();
    await expect(page.locator('#toggle-graphics')).toHaveText('Retro');
    await expect(canvas).toHaveAttribute('height', '360');
    await expect(actions.getByRole('button', { name: 'Sound on' })).toBeInViewport({ ratio: 1 });
    await expect(left).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => {
      const { width, height } = await canvasSize();
      return height > width;
    }).toBe(true);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(left).toBeInViewport({ ratio: 1 });
    const layout = await page.locator('#cabinet').evaluate((cabinet) => {
      const road = cabinet.querySelector('#road')!.getBoundingClientRect();
      const controls = cabinet.querySelector('.touch-controls')!.getBoundingClientRect();
      const hud = cabinet.querySelector('.hud-bottom')!.getBoundingClientRect();
      return {
        fullWidth: road.left === 0 && road.right === innerWidth,
        fullHeight: road.bottom === innerHeight,
        controlsAtBottom: road.bottom - controls.bottom <= 8 && controls.top >= hud.bottom,
      };
    });
    expect(layout).toEqual({ fullWidth: true, fullHeight: true, controlsAtBottom: true });
    await expect.poll(async () => {
      const { width, height } = await canvasSize();
      return width > height;
    }).toBe(true);
  });
});
