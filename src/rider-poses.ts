// Pure rider win poses and the pizza box's trip from the rack to the customer's hands (no browser imports).
import { BEAT_CATCH, BEAT_THROW, DELIVERY_CUT } from './game.ts';
import type { RiderPose } from './celebration.ts';

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** `raise` lifts an arm from its handlebar grip (1 is straight overhead), `spread` opens it sideways. */
export interface ArmState { raise: number; spread: number }
export interface RiderPoseState {
  armL: ArmState;
  armR: ArmState;
  /** 0 to 1 amount of wheelie (world.ts scales it to a pitch and a lift). */
  wheelie: number;
  /** Extra yaw in radians on top of the braking skid, for the sideways skid. */
  yaw: number;
  /** Confetti is bursting. */
  confetti: boolean;
  /** Seconds since the confetti began (0 when it is not). */
  confettiAge: number;
}

export const CONFETTI_DURATION = 1.4;
/** The pose eases back to both hands on the bars over this long before control returns (DELIVERY_CUT). */
export const POSE_RELEASE = 0.4;
/** The wheelie and skid tilt ease back to level between these times, about when braking ends (stopped by ~0.7 s). */
export const TILT_SETTLE_START = 0.3;
export const TILT_SETTLED = 0.55;
const rest: ArmState = { raise: 0, spread: 0 };

/** Pose of the rider's arms and body, a pure function of the pose id and time into the delivery beat. */
export function riderPoseState(pose: RiderPose, time: number, reduced: boolean): RiderPoseState {
  const t = reduced ? 99 : time;
  const since = Math.max(0, t - BEAT_CATCH);
  // Fades the motion out so the beat ends on a held pose.
  const live = reduced ? 0 : 1 - smooth((since - 1.3) / 0.7);
  const cheer = smooth((t - BEAT_THROW) / (BEAT_CATCH - BEAT_THROW + 0.15));
  const state: RiderPoseState = { armL: rest, armR: rest, wheelie: 0, yaw: 0, confetti: false, confettiAge: 0 };
  posed(pose, state, t, since, live, cheer, reduced);
  // The body tilt (wheelie, sideways skid) belongs to the braking: it settles level as the scooter comes to a stop,
  // while the arms keep celebrating. Reduced motion holds its static pose.
  if (!reduced) {
    const level = 1 - smooth((time - TILT_SETTLE_START) / (TILT_SETTLED - TILT_SETTLE_START));
    state.wheelie *= level;
    state.yaw *= level;
  }
  // Back on the bars when control returns: arms, wheelie and yaw ease to rest over the last POSE_RELEASE of the beat.
  // Reduced motion holds the static pose, then drops it in one step at the same moment.
  const release = reduced ? (time >= DELIVERY_CUT - POSE_RELEASE ? 1 : 0) : smooth((time - (DELIVERY_CUT - POSE_RELEASE)) / POSE_RELEASE);
  if (release > 0) {
    const keep = 1 - release;
    state.armL = { raise: state.armL.raise * keep, spread: state.armL.spread * keep };
    state.armR = { raise: state.armR.raise * keep, spread: state.armR.spread * keep };
    state.wheelie *= keep;
    state.yaw *= keep;
  }
  return state;
}

function posed(pose: RiderPose, state: RiderPoseState, t: number, since: number, live: number, cheer: number, reduced: boolean) {
  if (pose === 'fist-pump') {
    // Right arm up with two pumps, a small wheelie.
    const pump = Math.abs(Math.sin(Math.min(since, 0.9) / 0.9 * Math.PI * 2)) * (reduced ? 0 : 1);
    state.armR = { raise: lerp(0, 0.72 + 0.28 * pump, cheer), spread: 0.1 };
    state.wheelie = reduced ? 0.35 : smooth((t - BEAT_THROW) / 0.5) * (1 - smooth((since - 0.9) / 0.5)) * 0.6;
  } else if (pose === 'arms-up') {
    // A "V" with a sideways skid and confetti.
    state.armL = { raise: lerp(0, 0.82, cheer), spread: 0.55 * cheer };
    state.armR = { ...state.armL };
    state.yaw = reduced ? 0.3 : 0.5 * smooth((t - BEAT_THROW) / 0.4) * (0.4 + 0.6 * live);
    state.confetti = !reduced && t >= BEAT_CATCH && since < CONFETTI_DURATION;
    state.confettiAge = state.confetti ? since : 0;
  } else {
    // Box flourish: before the throw the box is tossed and re-caught (see deliveryBox). Afterwards a ta-da.
    const toss = t < BEAT_THROW ? Math.sin(clamp01(t / BEAT_THROW) * Math.PI) : 0;
    state.armL = { raise: lerp(0, 0.9, Math.max(toss, cheer)), spread: 0.35 * cheer };
    state.armR = { raise: lerp(0, 0.9, Math.max(toss, cheer)), spread: 0.35 * cheer };
  }
}

export type BoxStage = 'rack' | 'toss' | 'flight' | 'held';
export interface BoxState {
  stage: BoxStage;
  /** 'toss': metres above the rack. 'flight': 0 to 1 along the throw. */
  lift: number;
  u: number;
  /** Radians of spin around y and x. */
  spinY: number;
  spinX: number;
}

/** Where the pizza box is: on the rack, tossed above it (flourish), flying to the customer, or in their hands. */
export function deliveryBox(pose: RiderPose, time: number, reduced: boolean): BoxState {
  if (reduced) return { stage: 'held', lift: 0, u: 1, spinY: 0, spinX: 0 };
  if (time >= BEAT_CATCH) return { stage: 'held', lift: 0, u: 1, spinY: 0, spinX: 0 };
  if (time >= BEAT_THROW) {
    const u = (time - BEAT_THROW) / (BEAT_CATCH - BEAT_THROW);
    return { stage: 'flight', lift: 0, u, spinY: u * Math.PI * 4, spinX: u * Math.PI * 2 };
  }
  if (pose === 'box-flourish') {
    const u = clamp01(time / BEAT_THROW);
    // The box leaves the rack, rises 1.1 m, drops back into the rider's hands and is ready to throw.
    return { stage: 'toss', lift: 1.1 * Math.sin(u * Math.PI), u, spinY: u * Math.PI * 2, spinX: 0 };
  }
  return { stage: 'rack', lift: 0, u: 0, spinY: 0, spinX: 0 };
}

/** Arc height in metres at progress u of a throw covering `span` metres. */
export function throwArc(u: number, span: number) {
  return 4 * u * (1 - u) * (0.9 + Math.min(span, 22) * 0.1);
}

/** Confetti piece i at `age` seconds: offset from the rider in metres. Deterministic, no randomness. */
export function confettiPiece(i: number, age: number) {
  const a = i * 2.399963;
  const speed = 2.2 + (i * 7 % 5) * 0.55;
  const up = 3.2 + (i * 3 % 4) * 0.7;
  return {
    x: Math.cos(a) * speed * age * 0.9 + Math.sin(age * 5 + i) * 0.15,
    y: 1.3 + up * age - 4.2 * age * age,
    z: Math.sin(a) * speed * age * 0.9,
    spin: age * (6 + i % 5),
  };
}

/** Seconds into the delivery beat over which the frozen braking lean and turn ease out. */
export const BEAT_SETTLE = 0.45;

/**
 * 1 while driving; eases to 0 over BEAT_SETTLE once the delivery beat starts. run.lateral and run.skid stay frozen at
 * their braking values for the whole beat, so anything drawn from them must be scaled by this or it stays tilted.
 */
export function beatSettle(cutting: boolean, deliveryTime: number): number {
  return cutting ? 1 - smooth(deliveryTime / BEAT_SETTLE) : 1;
}

/** Turn (y) and roll (z) of the rider rig, plus the settled lateral that steers the scooter's yaw. */
export function riderLean(skid: number, lateral: number, cutting: boolean, deliveryTime: number, poseYaw: number) {
  const settle = beatSettle(cutting, deliveryTime);
  return {
    lateral: lateral * settle,
    yaw: skid * 0.72 * settle + poseYaw * Math.sign(skid || 1),
    roll: -lateral * settle * 0.044 - skid * 0.22 * settle,
  };
}
