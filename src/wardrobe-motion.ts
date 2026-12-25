// Presentation-only motion for hinged hair and hat parts: a damped spring per axis and a propeller spin. No Babylon, DOM or randomness.
import { TOP_SPEED } from './game.ts';

export type SwingKind = 'tail' | 'braids' | 'droop' | 'feelers' | 'rotor';

/** Which motion each swinging node uses. */
export const swingKinds: Record<string, SwingKind> = {
  'hair.roxy.swing': 'tail',
  'hair.luna.swing': 'braids',
  'hat.santa.swing': 'droop',
  'hat.antennae.swing': 'feelers',
  'hat.prop.swing': 'rotor',
};

/** `side` and `back` in radians, speeds in radians per second, `spin` an angle in 0..2π and `rate` its turns per second. */
export interface Swing { side: number; back: number; sideSpeed: number; backSpeed: number; spin: number; rate: number }

export const createSwing = (): Swing => ({ side: 0, back: 0, sideSpeed: 0, backSpeed: 0, spin: 0, rate: 0 });

export interface SwingInput {
  /** Rider roll in radians, right positive. */
  lean: number;
  /** m/s, 0 to about 48. */
  speed: number;
  turbo: boolean;
  /** 0 to 1 on the frame of a touchdown, otherwise 0. */
  landing: number;
  airborne: boolean;
}

const TAU = Math.PI * 2;
/** Fixed substep, so frame rate does not change the motion. */
const SUBSTEP = 1 / 240;
/** Longest frame that is integrated. */
const MAX_DT = 0.1;

// Side: parts trail the turn, so they swing toward the outside of the lean.
const SIDE_LIMIT = 0.7;
const SIDE_GAIN = 0.5;
const SIDE_OMEGA = TAU * 1.5;
const SIDE_ZETA = 0.5;

// Back: lifts with speed from LIFT_FROM m/s, floats a little in the air, and stays inside the head clearance.
const BACK_MIN = -0.15;
const BACK_MAX = 0.9;
const LIFT_FROM = 4;
const AIR_LIFT = 0.12;
/** Landing kick on the back velocity, radians per second, before each part's own scale. */
const LANDING_KICK = 2;

interface Part { max: number; omega: number; zeta: number; kick: number }
/** Back spring per part. Feelers are light and underdamped (longest wobble); braids are heavy and well damped. */
const PARTS: Record<Exclude<SwingKind, 'rotor'>, Part> = {
  tail: { max: 0.6, omega: TAU * 1.5, zeta: 0.5, kick: 1 },
  braids: { max: 0.45, omega: TAU * 1.0, zeta: 0.8, kick: 0.6 },
  droop: { max: 0.4, omega: TAU * 1.3, zeta: 0.5, kick: 0.8 },
  feelers: { max: 0.35, omega: TAU * 2.0, zeta: 0.2, kick: 1.2 },
};

// Propeller: turns per second at 5 m/s (slowing to a stop below it) and at top speed, times the turbo factor, eased with a short lag.
const ROTOR_FROM = 5;
const ROTOR_MIN = 1;
const ROTOR_MAX = 5;
const ROTOR_TURBO = 2.2;
const SPIN_EASE = 0.1;

const finite = (x: number) => Number.isFinite(x) ? x : 0;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function stepSwing(swing: Swing, kind: SwingKind, input: SwingInput, dt: number, reduced: boolean): void {
  if (reduced) {
    swing.side = swing.back = swing.sideSpeed = swing.backSpeed = swing.spin = swing.rate = 0;
    return;
  }
  // NaN and negative frames count as no time.
  const span = dt > 0 ? Math.min(dt, MAX_DT) : 0;
  const speed = finite(input.speed);
  if (kind === 'rotor') {
    spinRotor(swing, speed, input.turbo, span);
    return;
  }
  const part = PARTS[kind];
  const lean = clamp(finite(input.lean), -1.5, 1.5);
  if (input.landing > 0) swing.backSpeed += LANDING_KICK * part.kick * Math.min(1, input.landing);
  const sideTarget = clamp(-lean * SIDE_GAIN, -SIDE_LIMIT, SIDE_LIMIT);
  const lift = clamp((speed - LIFT_FROM) / (TOP_SPEED - LIFT_FROM), 0, 1);
  const backTarget = clamp(part.max * lift + (input.airborne ? AIR_LIFT : 0), BACK_MIN, BACK_MAX);

  let left = span;
  while (left > 0) {
    const h = Math.min(SUBSTEP, left);
    left -= h;
    swing.sideSpeed += (SIDE_OMEGA * SIDE_OMEGA * (sideTarget - swing.side) - 2 * SIDE_ZETA * SIDE_OMEGA * swing.sideSpeed) * h;
    swing.side += swing.sideSpeed * h;
    swing.backSpeed += (part.omega * part.omega * (backTarget - swing.back) - 2 * part.zeta * part.omega * swing.backSpeed) * h;
    swing.back += swing.backSpeed * h;
    const side = clamp(swing.side, -SIDE_LIMIT, SIDE_LIMIT);
    if (side !== swing.side) { swing.side = side; swing.sideSpeed = 0; }
    const back = clamp(swing.back, BACK_MIN, BACK_MAX);
    if (back !== swing.back) { swing.back = back; swing.backSpeed = 0; }
  }
}

function spinRotor(swing: Swing, speed: number, turbo: boolean, span: number) {
  swing.side = swing.back = swing.sideSpeed = swing.backSpeed = 0;
  const fast = clamp((speed - ROTOR_FROM) / (TOP_SPEED - ROTOR_FROM), 0, 1);
  const slow = clamp(speed / ROTOR_FROM, 0, 1);
  const target = (ROTOR_MIN * slow + (ROTOR_MAX - ROTOR_MIN) * fast) * (turbo ? ROTOR_TURBO : 1);
  let left = span;
  while (left > 0) {
    const h = Math.min(SUBSTEP, left);
    left -= h;
    swing.rate += (target - swing.rate) * (1 - Math.exp(-h / SPIN_EASE));
    swing.spin = (((swing.spin + swing.rate * TAU * h) % TAU) + TAU) % TAU;
  }
}
