import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { createRun } from '../src/game.ts';
import type { Run, TurboGain, TurboSource } from '../src/game.ts';
import { createTurboFx, FLARE_LIFE, PUFF_LIFE, RING_LIFE, SPARK_LIFE, SPARK_POOL, sparkPath } from '../src/turbo-fx.ts';

// The bundler resolves the atlas image; Node cannot.
registerHooks({
  load: (url, context, next) => url.endsWith('.png') ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, context),
});
const { mintRow } = await import('../src/effects.ts');

const DT = 1 / 60;
const frames = { mintFlame: 48, mintSpark: 54, smoke: 8, shadow: 47 };
const riding = { held: false, reduced: false };
const still = { held: false, reduced: true };

function scene() {
  const drawn: number[] = [];
  const fx = createTurboFx({ add: frame => { drawn.push(frame); }, free: () => 400 }, frames);
  const run = createRun('run', 1);
  fx.frame(run, DT, 0, riding);
  const draw = () => { drawn.length = 0; const place = (x: number, y: number, z: number) => ({ x, y, z }); fx.draw(place, place); return [...drawn]; };
  return { fx, run, draw };
}
const add = (run: Run, source: TurboSource = 'near', side = 1) => {
  const seq = (run.turboGain?.seq ?? 0) + 1;
  run.turboGain = { seq, time: 0, seconds: 1.5, source, side, ignited: run.boost <= 0 } satisfies TurboGain;
  run.boost += 1.5;
};

test('a close call from zero throws sparks from its side, opens the ring and flares the flame', () => {
  for (const side of [-1, 1]) {
    const { fx, run, draw } = scene();
    add(run, 'near', side);
    const flared = fx.frame(run, DT, 0, riding);
    const { level, ...seen } = fx.inspect();
    assert.deepEqual(seen, { step: 0, sparks: 9, side, ring: true, puff: false, flare: true });
    assert.ok(flared > 1.4 && level === flared);
    assert.ok(draw().every(frame => frame === 54 || frame === 55));
    for (let t = 0; t < Math.max(SPARK_LIFE, RING_LIFE, FLARE_LIFE); t += DT) fx.frame(run, DT, 0, riding);
    assert.deepEqual([fx.inspect().sparks, fx.ring, fx.inspect().level], [0, undefined, 1]);
  }
});

test('sparks start beside the scooter and end in the exhaust', () => {
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
    const [x, y] = sparkPath(side, i, 0);
    assert.ok(x * side >= 1.5 && y > 0.3);
    const [endX, endY, endZ] = sparkPath(side, i, 1);
    assert.deepEqual([endX, endY, endZ].map(value => Math.round(value * 100) / 100 || 0), [0, 0.6, -1.5]);
  }
});

test('stacking grows the flame a step without a second ring, and only close calls spark', () => {
  const { fx, run } = scene();
  add(run, 'pad', 0);
  fx.frame(run, DT, 0, riding);
  assert.equal(fx.inspect().sparks, 0);
  let last = 0;
  for (let i = 0; i < 5; i++) {
    for (let t = 0; t < RING_LIFE; t += DT) last = fx.frame(run, DT, 0, riding);
    add(run, 'clear', 0);
    fx.frame(run, DT, 0, riding);
    assert.equal(fx.ring, undefined);
    let settled = 0;
    for (let t = 0; t < FLARE_LIFE + DT; t += DT) settled = fx.frame(run, DT, 0, riding);
    assert.ok(settled > last, `step ${i}`);
  }
  assert.equal(last <= 1.4, true);
});

test('a wipeout with the turbo running puffs once and puts the flame out', () => {
  const { fx, run, draw } = scene();
  add(run);
  fx.frame(run, DT, 0, riding);
  Object.assign(run, { boost: 0, turboLost: 1 });
  assert.equal(fx.frame(run, DT, 0, riding), 0);
  assert.deepEqual([fx.inspect().puff, fx.inspect().sparks, fx.ring], [true, 0, undefined]);
  assert.ok(draw().every(frame => (frame >= 8 && frame <= 10) || frame === 47));
  for (let t = 0; t < PUFF_LIFE + DT; t += DT) fx.frame(run, DT, 0, riding);
  assert.deepEqual(draw(), []);
});

test('a touchdown holds the flame, and the addition shows when the hold ends', () => {
  const { fx, run } = scene();
  add(run, 'near');
  assert.equal(fx.frame(run, DT, 0, { held: true, reduced: false }), 0);
  assert.equal(fx.inspect().sparks, 0);
  fx.frame(run, DT, 0, riding);
  assert.equal(fx.inspect().sparks, 9);
});

test('many close calls at once stay inside the pool', () => {
  const { fx, run, draw } = scene();
  for (let i = 0; i < 12; i++) { add(run); fx.frame(run, DT / 10, 0, riding); }
  assert.equal(fx.inspect().sparks, SPARK_POOL);
  assert.ok(draw().length <= SPARK_POOL * 2);
});

test('reduced motion keeps only a steady flame, and a new run starts clean', () => {
  const { fx, run, draw } = scene();
  add(run);
  assert.equal(fx.frame(run, DT, 0, still), 1);
  Object.assign(run, { boost: 0, turboLost: 1 });
  fx.frame(run, DT, 0, still);
  assert.deepEqual([draw(), fx.ring, fx.inspect().puff], [[], undefined, false]);

  const other = scene();
  add(other.run);
  other.fx.frame(other.run, DT, 0, riding);
  other.fx.frame(createRun('run', 2), DT, 0, riding);
  assert.deepEqual([other.draw(), other.fx.ring], [[], undefined]);
});

test('the mint row turns orange pixels mint, hot ones white, and keeps their alpha', () => {
  const [rim, orange, core] = [[110, 10, 20, 255], [255, 140, 20, 200], [255, 255, 255, 90]];
  const row = mintRow(new Uint8ClampedArray([...rim, ...orange, ...core]));
  const [r, g, b, a] = row.subarray(4, 8);
  assert.ok(g > r * 1.5 && g > b, `${r} ${g} ${b}`);
  assert.equal(a, 200);
  assert.ok(row[1] > row[0], 'the red rim goes teal');
  assert.deepEqual([...row.subarray(8)], core);
});
