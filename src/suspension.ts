import type { Touchdown } from './game.ts';

/**
 * Presentation-only weight for the scooter: a sprung body, a rattling pizza box and the touchdown dedupe that
 * drives them. Nothing here reads or changes the simulation, and every function takes elapsed render time so it
 * behaves the same at 30, 60 and 120 Hz.
 */

export const MAX_COMPRESSION = 0.12;
export const COMPRESS_TIME = 0.06;
export const REBOUND_TIME = 0.15;
export const SETTLE_TIME = 0.24;
/** Upward overshoot of the single rebound, as a fraction of the compression. */
const REBOUND = 0.3;

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** Largest drop of the chase camera on a touchdown, in metres. */
export const THUMP_MAX = 0.3;
/** The camera drops over THUMP_DOWN and is back at rest by THUMP_TIME. */
export const THUMP_DOWN = 0.05;
export const THUMP_TIME = 0.26;
/** Seconds the boost flame waits after a touchdown so the impact reads before the boost. */
export const FLAME_DELAY = 0.12;

/** Camera drop for a touchdown: 0 for a graze, otherwise 35% to 100% of THUMP_MAX by about 12 m/s of downward speed. */
export const thumpSize = (impact: number) => impact > 0 ? THUMP_MAX * (0.35 + 0.65 * Math.min(1, impact / 12)) : 0;

/** Camera offset (<= 0) `age` seconds after a touchdown of drop `size`: a fast dip, then a smooth recovery to exactly 0. */
export function thumpOffset(age: number, size: number) {
  if (!(age >= 0) || age >= THUMP_TIME) return 0;
  if (age < THUMP_DOWN) return age > 0 ? -size * smooth(age / THUMP_DOWN) : 0;
  return -size * (1 - smooth((age - THUMP_DOWN) / (THUMP_TIME - THUMP_DOWN)));
}

/** Compression in metres for a touchdown: 0 for a graze, MAX_COMPRESSION from about 9 m/s of downward speed. */
export function compressionFor(impact: number) {
  if (!(impact > 0)) return 0;
  return MAX_COMPRESSION * (0.25 + 0.75 * Math.min(1, impact / 9));
}

/**
 * Vertical offset of the sprung body `age` seconds after contact. It dips by `compression` over COMPRESS_TIME,
 * rebounds once above rest and is back at exactly 0 by SETTLE_TIME. `from` lets a second touchdown start from
 * wherever the first one left the body, so there is no pop.
 */
export function suspensionOffset(age: number, compression: number, from = 0) {
  if (age <= 0) return from;
  if (age >= SETTLE_TIME) return 0;
  const low = -compression;
  if (age < COMPRESS_TIME) return from + (low - from) * smooth(age / COMPRESS_TIME);
  const high = compression * REBOUND;
  if (age < REBOUND_TIME) return low + (high - low) * smooth((age - COMPRESS_TIME) / (REBOUND_TIME - COMPRESS_TIME));
  return high * (1 - smooth((age - REBOUND_TIME) / (SETTLE_TIME - REBOUND_TIME)));
}

export interface Spring {
  /** Seconds since the last touchdown, or Infinity at rest. */
  age: number;
  compression: number;
  from: number;
  offset: number;
}

export const createSpring = (): Spring => ({ age: Infinity, compression: 0, from: 0, offset: 0 });

export function hitSpring(spring: Spring, impact: number) {
  spring.from = spring.offset;
  spring.compression = compressionFor(impact);
  spring.age = 0;
}

/** Advance by elapsed render time and return the body offset in metres (<= 0 during the dip, never below -MAX_COMPRESSION). */
export function stepSpring(spring: Spring, dt: number) {
  if (spring.age === Infinity) return spring.offset = 0;
  spring.age += Math.max(0, dt);
  spring.offset = suspensionOffset(spring.age, spring.compression, spring.from);
  if (spring.age >= SETTLE_TIME) {
    spring.age = Infinity;
    spring.offset = 0;
  }
  return spring.offset;
}

export function resetSpring(spring: Spring) {
  spring.age = Infinity;
  spring.compression = spring.from = spring.offset = 0;
}

/** Longest lift or dip of the pizza box on its rack, in metres. */
export const PACK_LIMIT = 0.03;
/** Largest settling tilt, in radians (about 3.4 degrees). */
export const PACK_TILT_LIMIT = 0.06;
const PACK_OMEGA = 2 * Math.PI * 7;
const PACK_DAMPING = 0.35;
const TILT_OMEGA = 2 * Math.PI * 5;
const TILT_DAMPING = 0.7;
const SUBSTEP = 1 / 240;

export interface Pack {
  y: number;
  vy: number;
  tilt: number;
  vtilt: number;
}

export const createPack = (): Pack => ({ y: 0, vy: 0, tilt: 0, vtilt: 0 });

export function resetPack(pack: Pack) {
  pack.y = pack.vy = pack.tilt = pack.vtilt = 0;
}

/** Peak of a damped oscillator launched from rest with initial speed v: used to size impulses so the lift stays under the limit. */
const impulse = (peak: number, omega: number, damping: number) =>
  peak * omega * Math.exp(damping / Math.sqrt(1 - damping * damping) * Math.atan2(Math.sqrt(1 - damping * damping), damping));

/** The box leaves the rack: a short lift of up to 3 cm that falls back and settles. */
export function packTakeoff(pack: Pack, strength = 1) {
  pack.vy += impulse(PACK_LIMIT * 0.9 * Math.min(1, Math.max(0, strength)), PACK_OMEGA, PACK_DAMPING);
}

/** A ramp seam: a quick rattle of a few millimetres. `sign` alternates between seams. */
export function packRattle(pack: Pack, sign: number) {
  pack.vy += Math.sign(sign || 1) * impulse(0.005, PACK_OMEGA, PACK_DAMPING);
}

/** Landing: the box is pressed down and tips once, then settles. */
export function packLanding(pack: Pack, impact: number) {
  const scale = Math.min(1, Math.max(0, impact) / 9);
  pack.vy -= impulse(PACK_LIMIT * 0.6 * scale, PACK_OMEGA, PACK_DAMPING);
  pack.vtilt += impulse(PACK_TILT_LIMIT * 0.8 * (0.3 + 0.7 * scale), TILT_OMEGA, TILT_DAMPING);
}

/** Integrate the rack offset and tilt over elapsed render time in fixed substeps, so frame rate does not change the motion. */
export function stepPack(pack: Pack, dt: number) {
  let left = Math.min(Math.max(0, dt), 0.1);
  while (left > 1e-9) {
    const h = Math.min(SUBSTEP, left);
    left -= h;
    pack.vy += (-PACK_OMEGA * PACK_OMEGA * pack.y - 2 * PACK_DAMPING * PACK_OMEGA * pack.vy) * h;
    pack.y += pack.vy * h;
    pack.vtilt += (-TILT_OMEGA * TILT_OMEGA * pack.tilt - 2 * TILT_DAMPING * TILT_OMEGA * pack.vtilt) * h;
    pack.tilt += pack.vtilt * h;
  }
  if (pack.y > PACK_LIMIT) { pack.y = PACK_LIMIT; pack.vy = Math.min(0, pack.vy); }
  if (pack.y < -PACK_LIMIT) { pack.y = -PACK_LIMIT; pack.vy = Math.max(0, pack.vy); }
  if (pack.tilt > PACK_TILT_LIMIT) { pack.tilt = PACK_TILT_LIMIT; pack.vtilt = Math.min(0, pack.vtilt); }
  if (pack.tilt < -PACK_TILT_LIMIT) { pack.tilt = -PACK_TILT_LIMIT; pack.vtilt = Math.max(0, pack.vtilt); }
  if (Math.abs(pack.y) < 1e-5 && Math.abs(pack.vy) < 1e-3) pack.y = pack.vy = 0;
  if (Math.abs(pack.tilt) < 1e-4 && Math.abs(pack.vtilt) < 1e-3) pack.tilt = pack.vtilt = 0;
  return pack;
}

export const packAtRest = (pack: Pack) => pack.y === 0 && pack.vy === 0 && pack.tilt === 0 && pack.vtilt === 0;

/**
 * Returns each touchdown exactly once. A new Run object (retry) never replays whatever the previous run
 * or the new run already carries, and a record that does not match `run.jumps` is stale.
 */
export function createTouchdownTracker() {
  let lastRun: object | undefined;
  let lastSeq = 0;
  return (run: { touchdown?: Touchdown; jumps: number }): Touchdown | undefined => {
    if (run !== lastRun) {
      lastRun = run;
      lastSeq = run.touchdown?.seq ?? 0;
      return undefined;
    }
    const touchdown = run.touchdown;
    if (!touchdown || touchdown.seq === lastSeq || touchdown.seq !== run.jumps) return undefined;
    lastSeq = touchdown.seq;
    return touchdown;
  };
}

/** Edge detector for a boolean that must also forget its state when the run changes. */
export function createEdge() {
  let lastRun: object | undefined;
  let last = false;
  return (run: object, value: boolean) => {
    const rising = run === lastRun && value && !last;
    lastRun = run;
    last = value;
    return rising;
  };
}

export interface Seam { lip: number; length: number; offset: number; halfWidth: number }

/**
 * How many ramp seams (where each ramp's incline starts, and its lip) the rider crossed between two distances
 * while inside the ramp's width. Used to rattle the box; a jump in distance (new course, recovery) counts as none.
 */
export function seamsCrossed(ramps: readonly Seam[], offset: number, from: number, to: number) {
  if (!(to > from) || to - from > 6) return 0;
  let count = 0;
  for (const ramp of ramps) {
    if (Math.abs(offset - ramp.offset) > ramp.halfWidth + 0.3) continue;
    if (ramp.lip - ramp.length > from && ramp.lip - ramp.length <= to) count++;
    if (ramp.lip > from && ramp.lip <= to) count++;
  }
  return count;
}
