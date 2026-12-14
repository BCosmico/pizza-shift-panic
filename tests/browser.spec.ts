import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { LIMIT, WIPEOUT_PENALTY } from '../src/game.ts';
import clips from '../src/assets/audio/clips.json' with { type: 'json' };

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
function freightPanels(page: Page, kind: 'cargo' | 'gates') {
  return page.evaluate((kind): FreightPanel[] => {
    type Node = { name: string; parent?: Node; position: { z: number }; isEnabled(checkAncestors?: boolean): boolean };
    const { babylonScene } = window as Window & { babylonScene?: { transformNodes: Node[] } };
    return (babylonScene?.transformNodes ?? []).filter(node => node.name === kind).map(node => ({
      name: node.parent!.name, own: node.isEnabled(false), shown: node.isEnabled(true),
      rootShown: node.parent!.isEnabled(true), z: node.position.z,
    }));
  }, kind);
}

function probe(page: Page) {
  return page.evaluate(() => (window as Window & {
    audioProbe(): { starts: number[]; state: string; peak: number }
  }).audioProbe());
}

test('menu music, mute, tab suspension and countdown audio reach the mixer', async ({ page }) => {
  await page.addInitScript(monitorAudio);
  await page.goto('/');
  await page.getByRole('radio', { name: 'Retro' }).check();
  await expect.poll(async () => (await probe(page)).starts).toContain(clips.music.menu[0]);
  await expect.poll(async () => (await probe(page)).peak).toBeGreaterThan(.005);
  await page.locator('#sound').click();
  await expect.poll(async () => (await probe(page)).peak).toBeLessThan(.0001);
  await page.locator('#sound').click();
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
  const scanlines = () => page.locator('#cabinet').evaluate((node) =>
    getComputedStyle(node, '::after').backgroundImage);
  await expect(sharp).toBeEnabled();
  await expect(sharp).toBeChecked();
  expect(await scanlines()).toBe('none');
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(road).toHaveAttribute('width', '1280');
  await retro.check();
  expect(await scanlines()).toContain('repeating-linear-gradient');
  await expect(road).toHaveAttribute('width', '480');
  await page.reload();
  await expect(retro).toBeEnabled();
  await expect(retro).toBeChecked();
  expect(await scanlines()).toContain('repeating-linear-gradient');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(road).toHaveAttribute('height', '360');
  await retro.press('ArrowRight');
  await expect(sharp).toBeChecked();
  expect(await scanlines()).toBe('none');
  await expect(road).toHaveAttribute('width', '390');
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
    await expect(sharp).toBeInViewport({ ratio: 1 });
    await page.getByRole('radio', { name: 'Retro' }).check();
    await sharp.check();
    await expect(road).toHaveAttribute('width', '640');
    await page.reload();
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
  const play = page.getByRole('button', { name: 'Start delivery' });
  await expect(play).toBeEnabled();
  await expect(page.getByRole('group', { name: 'Controls' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Steer left' })).toBeHidden();
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'menu');
  await expect.poll(() => skyGreen(page)).toBe(92); // Dawn panorama zenith.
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

test('a complete keyboard delivery plays the pizza beat and continues into the next course', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The full real-time run is covered in Chromium.');
  test.setTimeout(110_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(monitorAudio);
  await page.addInitScript(captureScene);
  // This shift starts with a centered truck ramp, pizza fork, and twin vans, then an underpass.
  await page.addInitScript(() => { Math.random = () => 1250 / 2 ** 32; });
  await page.goto('/');
  const speedLines = page.locator('.speed-lines');
  await expect(speedLines).toBeHidden();
  await expect.poll(() => skyGreen(page)).toBe(90);
  await page.getByRole('button', { name: 'Start delivery' }).click();
  await expect(page.locator('#route')).toHaveText(/^AIR · [\d.]+ M$/, { timeout: 14_000 });
  await expect(page.locator('#callout')).toContainText('LANDING BOOST!');
  await expect(page.locator('#cabinet')).toHaveClass(/boosting/);
  await expect(speedLines).toBeVisible();
  await expect(page.locator('#route')).toHaveText('TRUCK RAMP ↑');
  // Check every frame before the landing message replaces the truck callout.
  await page.waitForFunction(() => document.querySelector('#callout')?.textContent === 'TRUCK CLEARED!',
    null, { polling: 'raf', timeout: 5000 });
  const reach = (distance: number) => page.waitForFunction((meters) =>
    Number(document.querySelector<HTMLProgressElement>('#progress')?.value) >= meters, distance);
  await expect(page.locator('#route')).toHaveText('← PIZZA RAMP · JUMP RAMP →', { timeout: 40_000 });
  await reach(478);
  await page.keyboard.down('ArrowLeft');
  await reach(490);
  await page.keyboard.up('ArrowLeft');
  await expect(page.locator('#route')).toHaveText('CATCH PIZZA →');
  await page.keyboard.down('ArrowRight');
  await reach(530);
  await page.keyboard.up('ArrowRight');
  await expect(page.locator('#route')).toHaveText('VAN RAMP · LONG LEFT · SHORT RIGHT', { timeout: 25_000 });
  await reach(905);
  await expect(page.locator('#route')).toHaveText('DELIVERY BAY →');
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => document.querySelector('#route')?.textContent === 'LINED UP · STAY STRAIGHT',
    null, { timeout: 2000 });
  await page.keyboard.up('ArrowRight');
  await expect(page.locator('#callout')).toHaveText('PIZZA!', { timeout: 10_000 });
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'delivery');
  await expect(speedLines).toBeHidden();
  const bonusLabel = page.locator('#time-bonus-label');
  await expect(bonusLabel).toHaveText(/^Time bonus · \d+s × 25$/);
  const seconds = Number((await bonusLabel.textContent())?.match(/(\d+)s/)?.[1]);
  const bonus = seconds * 25;
  await expect(page.locator('#time-bonus')).toHaveText(`+${bonus} / ${bonus}`);
  const deliveryTotal = page.locator('#delivery-total');
  await expect(deliveryTotal).toHaveText(/^\d{5,}$/);
  const finalTotal = await deliveryTotal.innerText();
  await expect(page.locator('#route')).toHaveText('NEXT DELIVERY ↑', { timeout: 10_000 });
  // The connector already shows the preloaded delivery 2 stretch. Its cargo container must stay hidden
  // at its default position until update() moves it into range.
  await expect.poll(async () => (await freightPanels(page, 'cargo')).filter(panel => panel.rootShown).length,
    { message: 'delivery 2 stretch is built and shown by the connector' }).toBe(1);
  expect(await freightPanels(page, 'cargo')).toEqual([
    expect.objectContaining({ name: 'stretch-1', own: false, shown: false, rootShown: true }),
  ]);
  await expect(page.locator('#score')).toHaveText(finalTotal);
  await expect.poll(() => page.locator('#progress').evaluate((node: HTMLProgressElement) => node.value))
    .toBeLessThan(150);
  let nextSky = 0;
  await expect.poll(async () => {
    nextSky = await skyGreen(page);
    return nextSky === 32; // Seeded transition from daylight to violet dusk.
  }).toBe(true);
  await page.waitForFunction(() => Number(document.querySelector<HTMLProgressElement>('#progress')?.value) > 60);
  // Delivery 2 has started but the freight event at 420 m is still outside the 165 m reveal range.
  expect(await freightPanels(page, 'cargo')).toEqual([expect.objectContaining({ shown: false })]);
  await expect.poll(() => skyGreen(page)).toBe(nextSky);
  await expect.poll(() => roadColors(page)).toBeGreaterThan(35);
  await expect(page.locator('#route')).toHaveText('LOW ROAD ↑ · HIGH ROAD →', { timeout: 20_000 });
  await expect(page.locator('#route')).toHaveText(/CARGO/, { timeout: 15_000 });
  await reach(426);
  // Inside the reveal range the container is enabled and placed on the course.
  expect(await freightPanels(page, 'cargo')).toEqual([
    expect.objectContaining({ own: true, shown: true, z: expect.any(Number) }),
  ]);
  expect((await freightPanels(page, 'cargo'))[0].z).toBeGreaterThan(0);
  const { starts } = await probe(page);
  expect(starts).toContain(clips.effects.deliver[0]);
  expect(starts).toContain(clips.effects.tire[0]);
  expect(starts).toContain(clips.effects.truckWarning[0]);
  expect(starts).toContain(clips.effects.warning[0]);
  expect(starts).toContain(clips.effects.collapseWarning[0]);
  expect(starts.filter(offset => offset === clips.music.drive[0])).toHaveLength(1);
  await page.evaluate(() => { Math.random = () => 0.5; });
  await page.keyboard.press('r');
  await expect(page.locator('#cabinet')).toHaveAttribute('data-phase', 'countdown');
  await expect(page.locator('#score')).toHaveText('00000');
  await expect.poll(() => skyGreen(page)).toBe(92);
  await expect.poll(() => roadColors(page)).toBeGreaterThan(35);
  expect(errors).toEqual([]);
});

test.describe('phone controls', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Chrome DevTools dispatches the multi-touch sequence.');
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('auto throttle, simultaneous touch input, and restart work', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('group', { name: 'Controls' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Start delivery' }).tap();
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
