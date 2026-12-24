import assert from 'node:assert/strict';
import test from 'node:test';
import type { TurboGain } from '../src/game.ts';
import { createTurboTrace, flameLevel, MAX_CHAIN_STEP, ringFill, RING_FULL, ringOverflows, SPUTTER } from '../src/turbo-feel.ts';

const gain = (seq: number): TurboGain => ({ seq, time: 0, seconds: 1.5, source: 'near', side: 1, ignited: false });
const state = (boost = 0) => ({ boost, turboGain: undefined as TurboGain | undefined, turboLost: 0 });

test('the ring drains over the last five seconds and stays full above them', () => {
  assert.deepEqual([0, 1, 2.5, RING_FULL, 40].map(ringFill), [0, 0.2, 0.5, 1, 1]);
  assert.deepEqual([RING_FULL, RING_FULL + 0.01].map(ringOverflows), [false, true]);
});

test('the flame is steady until the last half second, then sputters lower', () => {
  assert.equal(flameLevel(0, 1), 0);
  assert.equal(flameLevel(SPUTTER, 1), 1);
  const levels = Array.from({ length: 29 }, (_, i) => flameLevel(SPUTTER - (i + 1) / 60, i / 60));
  assert.ok(levels.every(level => level > 0 && level < 0.85));
  const flips = levels.filter((level, i) => i && Math.abs(level - levels[i - 1]) > 0.1).length;
  assert.ok(flips >= 4, String(flips));
  // Reduced motion shrinks smoothly instead.
  const calm = Array.from({ length: 29 }, (_, i) => flameLevel(SPUTTER - (i + 1) / 60, i / 60, true));
  assert.ok(calm.every((level, i) => !i || (level < calm[i - 1] && calm[i - 1] - level < 0.05)));
});

test('each addition is reported once, climbing one step while the turbo runs', () => {
  const run = state();
  const read = createTurboTrace();
  assert.deepEqual(read(run), { gain: undefined, ignited: false, step: 0, lost: false });
  Object.assign(run, { boost: 1.5, turboGain: gain(1) });
  assert.deepEqual(read(run), { gain: gain(1), ignited: true, step: 0, lost: false });
  assert.equal(read(run).gain, undefined);
  for (let seq = 2; seq < 12; seq++) {
    Object.assign(run, { boost: run.boost + 1.5, turboGain: gain(seq) });
    const frame = read(run);
    assert.deepEqual([frame.ignited, frame.step], [false, Math.min(MAX_CHAIN_STEP, seq - 1)]);
  }
  run.boost = 0;
  assert.equal(read(run).step, 0, 'running out ends the chain');
  Object.assign(run, { boost: 1, turboGain: gain(20) });
  assert.equal(read(run).ignited, true);
});

test('two additions on one tick light the turbo and count both', () => {
  const run = state();
  const read = createTurboTrace();
  read(run);
  Object.assign(run, { boost: 3.5, turboGain: gain(2) });
  assert.deepEqual([read(run)].map(({ ignited, step }) => ({ ignited, step })), [{ ignited: true, step: 1 }]);
});

test('a turbo lit and lost between two frames is not reported', () => {
  const run = state();
  const read = createTurboTrace();
  read(run);
  run.turboGain = gain(1);
  assert.deepEqual(read(run), { gain: undefined, ignited: false, step: 0, lost: false });
});

test('a lost turbo is reported once, and a retry starts quiet', () => {
  const run = Object.assign(state(4), { turboGain: gain(3) });
  const read = createTurboTrace();
  assert.deepEqual(read(run), { gain: undefined, ignited: false, step: 0, lost: false });
  Object.assign(run, { boost: 0, turboLost: 1 });
  assert.equal(read(run).lost, true);
  assert.equal(read(run).lost, false);
  assert.deepEqual(read(Object.assign(state(1), { turboGain: gain(9), turboLost: 5 })), { gain: undefined, ignited: false, step: 0, lost: false });
});
