import type { Run } from './game.ts';
import { TOP_SPEED } from './game.ts';

/** Speed lines ramp up over 90 ms and fade over 180 ms (linear, from elapsed render time). */
export const LINES_RISE = 0.09;
export const LINES_FADE = 0.18;
/** Faint streaks start near top speed; boost is full strength. */
export const LINES_CRUISE = 0.32;
const LINES_FROM = TOP_SPEED * 0.9;

/** Boost widens the lens by at most this much above the cruising FOV. */
export const BOOST_FOV = 0.1;
/** Exponential rates: 90% of the boost widening in 160 ms, settled back within 300 ms. */
const FOV_RISE_RATE = Math.log(10) / 0.16;
const FOV_SETTLE_RATE = Math.log(100) / 0.3;

/** Cruising FOV per orientation. Speed adds up to 0.072 rad, as before. */
export function cruiseFov(portrait: boolean, speed: number, reducedMotion: boolean) {
  const base = portrait ? 1.24 : 0.81;
  // Reduced motion keeps one riding FOV per orientation, the old cruising value at top speed.
  return base + (reducedMotion ? TOP_SPEED : Math.min(speed, 36)) * 0.002;
}

/** Target strength of the speed lines, 0 to 1. Clear while braking for the bay, crashing, falling or timed out. */
export function speedLinesTarget(run: Run, reducedMotion: boolean) {
  if (reducedMotion || run.phase !== 'run' || run.impact > 0 || run.falling !== undefined || run.deliveries > run.section) return 0;
  if (run.boost > 0) return 1;
  return LINES_CRUISE * Math.min(1, Math.max(0, (run.speed - LINES_FROM) / (TOP_SPEED - LINES_FROM)));
}

/** Linear ramp toward `target`, rising over `rise` seconds and fading over `fade` seconds for a full swing. */
export function rampToward(current: number, target: number, dt: number, rise = LINES_RISE, fade = LINES_FADE) {
  const next = target > current ? current + dt / rise : current - dt / fade;
  // Snap within rounding error so a finished fade reaches exactly the target (and the lines can switch off).
  return Math.abs(next - target) < 1e-9 || (target > current ? next > target : next < target) ? target : next;
}

/** The boost lens widening, smoothed on elapsed time. 0 to 1 of BOOST_FOV. */
export function boostWidening(current: number, boosting: boolean, dt: number) {
  const target = boosting ? 1 : 0;
  const rate = boosting ? FOV_RISE_RATE : FOV_SETTLE_RATE;
  const next = target + (current - target) * Math.exp(-rate * dt);
  return Math.abs(next - target) < 1e-4 ? target : next;
}

/** Close calls within this window share one air rush; awards are never merged, only the sound. */
export const NEAR_MERGE = 0.1;

/**
 * Decides whether a close call starts a new air rush or joins the one already playing. Joining from the other
 * side centers the pan. `side` is -1 left, 1 right, 0 unknown (centered).
 */
export function createNearMissMerge(window = NEAR_MERGE) {
  let at = -Infinity;
  let side = 0;
  return (now: number, next: number) => {
    if (now - at < window) {
      if (next !== side) side = 0;
      return { start: false, pan: side };
    }
    at = now;
    side = Math.sign(next);
    return { start: true, pan: side };
  };
}

/**
 * Tyre slip from hard cornering, 0 to 1. The tyre screech and the skid ribbon share it. Only meaningful in the
 * 'run' phase: `run.lateral` stays frozen through the delivery beat.
 */
export function cornerSlip(run: Run) {
  const steering = Math.min(1, Math.abs(run.lateral) / 11.5);
  return Math.max(0, steering - .45) / .55 * Math.min(1, run.speed / TOP_SPEED);
}
/** Slip above this lays a ribbon; the screech starts at 0.32. */
export const RIBBON_SLIP = 0.3;
