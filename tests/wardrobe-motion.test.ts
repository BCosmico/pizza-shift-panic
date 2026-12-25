import assert from 'node:assert/strict';
import test from 'node:test';
import { TOP_SPEED } from '../src/game.ts';
import { createSwing, stepSwing, swingKinds } from '../src/wardrobe-motion.ts';
import type { Swing, SwingInput, SwingKind } from '../src/wardrobe-motion.ts';

const TAU = Math.PI * 2;
const SWINGING = ['tail', 'braids', 'droop', 'feelers'] as const;
const ALL: SwingKind[] = [...SWINGING, 'rotor'];
const MAX = { tail: 0.6, braids: 0.45, droop: 0.4, feelers: 0.35 };
const calm: SwingInput = { lean: 0, speed: 0, turbo: false, landing: 0, airborne: false };

function run(swing: Swing, kind: SwingKind, input: SwingInput, seconds: number, hz: number) {
  const frames = Math.round(seconds * hz);
  for (let i = 0; i < frames; i++) stepSwing(swing, kind, input, 1 / hz, false);
}

test('the mapping names every swinging part with one of the five kinds', () => {
  assert.equal(swingKinds['hair.roxy.swing'], 'tail');
  assert.equal(swingKinds['hair.luna.swing'], 'braids');
  assert.equal(swingKinds['hat.santa.swing'], 'droop');
  assert.equal(swingKinds['hat.antennae.swing'], 'feelers');
  assert.equal(swingKinds['hat.prop.swing'], 'rotor');
});

test('constant input settles within 1.5 s, and a part at rest returns to 0', () => {
  const input = { lean: 0.2, speed: 30, turbo: false, landing: 0, airborne: false };
  for (const kind of SWINGING) {
    const s = createSwing();
    run(s, kind, input, 1.5, 60);
    const at15 = { side: s.side, back: s.back };
    run(s, kind, input, 1.5, 60);
    assert.ok(Math.abs(s.side - at15.side) < 0.01, `${kind} side settled`);
    assert.ok(Math.abs(s.back - at15.back) < 0.01, `${kind} back settled`);
    assert.ok(Math.abs(s.side - -0.1) < 0.01, `${kind} side trails the lean`);
    assert.ok(Math.abs(s.back - MAX[kind] * (30 - 4) / (TOP_SPEED - 4)) < 0.01, `${kind} back at 30 m/s`);
    run(s, kind, calm, 1.5, 60);
    assert.ok(Math.abs(s.side) < 0.01 && Math.abs(s.back) < 0.01, `${kind} back to rest`);
  }
});

test('the back lift reaches its part maximum at top speed and never more', () => {
  for (const kind of SWINGING) {
    const s = createSwing();
    run(s, kind, { ...calm, speed: TOP_SPEED }, 2, 60);
    assert.ok(Math.abs(s.back - MAX[kind]) < 0.01, `${kind} streams back to ${MAX[kind]}`);
  }
});

test('the result is the same at 30, 60 and 144 Hz', () => {
  const input = { lean: 0.3, speed: 25, turbo: false, landing: 1, airborne: false };
  for (const kind of ALL) {
    const results = [30, 60, 144].map((hz) => {
      const s = createSwing();
      stepSwing(s, kind, input, 1 / hz, false);
      for (let i = 1; i < hz; i++) stepSwing(s, kind, { ...input, landing: 0 }, 1 / hz, false);
      return s;
    });
    for (const key of ['side', 'back', 'spin'] as const) {
      const [a, b, c] = results.map((r) => r[key]);
      for (const other of [b, c]) {
        assert.ok(Math.abs(a - other) <= 0.02 * Math.max(Math.abs(a), 0.05), `${kind} ${key} matches across rates`);
      }
    }
  }
});

test('abusive input never pushes a part past its limits or produces NaN', () => {
  const DTS = [1 / 60, 1 / 144, 5, 0.2, 0, 1 / 30];
  for (const kind of ALL) {
    const s = createSwing();
    let clock = 0;
    for (let i = 0; i < 4000; i++) {
      const dt = DTS[i % DTS.length];
      clock += Math.min(Math.max(dt, 0), 0.1);
      stepSwing(s, kind, {
        lean: Math.floor(clock / 0.2) % 2 === 0 ? 0.6 : -0.6,
        speed: (i * 7) % 49,
        turbo: i % 50 < 25,
        landing: i % 18 === 0 ? 1 : 0,
        airborne: i % 40 < 10,
      }, dt, false);
      assert.ok(Number.isFinite(s.side) && Number.isFinite(s.back) && Number.isFinite(s.spin), 'finite');
      assert.ok(Math.abs(s.side) <= 0.7 + 1e-12, `${kind} side within 0.7`);
      assert.ok(s.back >= -0.15 - 1e-12 && s.back <= 0.9 + 1e-12, `${kind} back within -0.15..0.9`);
      assert.ok(s.spin >= 0 && s.spin < TAU, `${kind} spin wrapped`);
    }
  }
});

test('reduced motion holds every part at exactly 0, spin included', () => {
  const busy = { lean: 0.6, speed: 40, turbo: true, landing: 1, airborne: true };
  for (const kind of ALL) {
    const s = createSwing();
    run(s, kind, busy, 0.5, 60);
    stepSwing(s, kind, busy, 1 / 60, true);
    assert.deepEqual({ ...s }, createSwing(), `${kind} zero at once`);
    for (let i = 0; i < 60; i++) stepSwing(s, kind, busy, 1 / 60, true);
    assert.deepEqual({ ...s }, createSwing(), `${kind} stays zero`);
  }
});

/** Total rotation in turns, summing forward steps of the wrapped spin angle. */
function turnsOf(kind: SwingKind, input: SwingInput, seconds: number) {
  const s = createSwing();
  // Up to speed first.
  for (let i = 0; i < 60; i++) stepSwing(s, kind, input, 1 / 60, false);
  let total = 0;
  let prev = s.spin;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    stepSwing(s, kind, input, 1 / 60, false);
    total += (s.spin - prev + TAU) % TAU;
    prev = s.spin;
  }
  return total / TAU;
}

test('the propeller spins about 1 turn/s at 5 m/s, 5 at top speed, and faster in turbo', () => {
  const at = (speed: number, turbo = false) => ({ lean: 0.4, speed, turbo, landing: 0, airborne: false });
  assert.ok(Math.abs(turnsOf('rotor', at(5), 1) - 1) < 0.05);
  assert.ok(Math.abs(turnsOf('rotor', at(TOP_SPEED), 1) - 5) < 0.1);
  assert.equal(turnsOf('rotor', at(0), 1), 0, 'still on a parked scooter');
  const plain = turnsOf('rotor', at(30), 1);
  const turbo = turnsOf('rotor', at(30, true), 1);
  assert.ok(turbo / plain > 2.1 && turbo / plain < 2.3, `turbo ratio ${turbo / plain}`);
  const s = createSwing();
  run(s, 'rotor', at(TOP_SPEED, true), 1, 144);
  assert.ok(s.spin >= 0 && s.spin < TAU);
  assert.equal(s.side, 0);
  assert.equal(s.back, 0);
});

test('feelers wobble longer than braids after a landing', () => {
  // Time from the landing until the back part is within 0.02 rad of rest.
  const wobble = (kind: SwingKind) => {
    const s = createSwing();
    stepSwing(s, kind, { ...calm, landing: 1 }, 1 / 120, false);
    let last = 0;
    for (let i = 1; i <= 600; i++) {
      stepSwing(s, kind, calm, 1 / 120, false);
      if (Math.abs(s.back) > 0.02) last = i / 120;
    }
    return last;
  };
  const feelers = wobble('feelers');
  const braids = wobble('braids');
  assert.ok(feelers > braids, `feelers ${feelers}s, braids ${braids}s`);
  assert.ok(feelers > 0.5 && feelers < 3, `feelers wobble ${feelers}s`);
});

test('no NaN with dt 0, odd inputs or a zero-length frame', () => {
  for (const kind of ALL) {
    const s = createSwing();
    for (let i = 0; i < 20; i++) {
      stepSwing(s, kind, { lean: NaN, speed: NaN, turbo: false, landing: 1, airborne: true }, 0, false);
      stepSwing(s, kind, { lean: Infinity, speed: -3, turbo: true, landing: NaN, airborne: false }, 0, false);
    }
    assert.ok(Number.isFinite(s.side) && Number.isFinite(s.back) && Number.isFinite(s.spin) && Number.isFinite(s.backSpeed));
  }
});
