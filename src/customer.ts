// Pure customer logic (no browser imports): where the customer stands and how they move during the delivery beat.
import { BAY_SCORE_END, BAY_SCORE_START, DELIVERY_STOP_LIMIT, TRACK_END } from './stage.ts';
import { BEAT_CATCH, BEAT_THROW } from './game.ts';
import type { RiderPose } from './celebration.ts';

/** The customer's centre line stands this far beyond the road's kerb line, in the middle of the 3 m sidewalk strip. */
export const CUSTOMER_KERB = 1.7;
/** The scooter may be steered to roadWidth - 0.55 (game.ts); the customer's body is at most this wide (half). */
export const CUSTOMER_BODY = 0.4;
/** The customer's top speed on the sidewalk, always: a believable sprint (about 40 km/h), on the approach and in the beat. */
export const CUSTOMER_SPEED = 11;
/** The customer ends the run this far ahead of the rider's stop, so the rider never hides them from the side camera. */
export const CUSTOMER_LEAD = 3;
/** The longest box throw the design allows (rider's rack to the customer's hands, ground distance, metres). A late entry
 * leaves a gap the customer cannot close at CUSTOMER_SPEED, and the throw covers the rest as a higher lob. */
export const THROW_MAX = 22;
/** The rider's fastest cruise and the slowest pad entry the customer plans for. */
const PLAN_SPEED_MIN = 30;
const PLAN_SPEED_MAX = 52;
/** Braking while the delivery beat runs (game.ts: 58 m/s^2). */
const BRAKE = 58;
/** The customer never stands past this (the sidewalk ends at TRACK_END). */
export const CUSTOMER_FAR = TRACK_END - 2;

// totalTime pauses while braking. Keep the delivery clock in the sum through the roll-out.
export function customerTime(run: { totalTime: number; deliveryTime: number }) {
  return run.totalTime + run.deliveryTime;
}

type BayCourse = { deliveryOffset: number; jumps?: { delivery?: unknown }; roadWidth: (distance: number) => number };

export interface CustomerPlacement {
  /** Distance along the course, in the home position. */
  distance: number;
  /** Lateral offset from the road centre at the home distance. */
  offset: number;
  /** +1 or -1: the side of the road that holds the bay, so the outer kerb side. */
  side: 1 | -1;
}

/** Lateral offset of the customer at `distance`: on the sidewalk beyond the kerb, never on the drivable road. */
export function customerOffset(course: { roadWidth: (distance: number) => number }, side: 1 | -1, distance: number) {
  return side * (course.roadWidth(distance) + CUSTOMER_KERB);
}

/**
 * The home position, from the same data the simulation and the painted bay use. The customer waits on the sidewalk
 * beyond the kerb on the bay's side (the outer kerb), so the scooter, which stays within roadWidth - 0.55, can never hit them.
 */
export function customerPlacement(course: BayCourse): CustomerPlacement {
  const side = course.deliveryOffset < 0 ? -1 : 1;
  const distance = expectedStop(course);
  return { distance, offset: customerOffset(course, side, distance), side };
}

/**
 * Where riders usually stop, from the course data. A street bay triggers at the pad's start and the brake (58 m/s^2)
 * stops the scooter ~9 m on at 32 m/s up to ~23 m on at 52 m/s. The bay-jump ramp lands 16 m into the pad, so those
 * riders stop 16 m further on.
 */
export function expectedStop(course: { jumps?: { delivery?: unknown } }) {
  return BAY_SCORE_START + (course.jumps?.delivery ? 35 : 19);
}

/** Where a rider who has just been given the delivery will stop (braking is constant, so this is exact until the clamp). */
export function riderStopDistance(distance: number, speed: number, limit = DELIVERY_STOP_LIMIT) {
  return Math.min(limit, distance + speed * speed / (2 * BRAKE));
}

/**
 * Where the customer should wait on the approach. The rider can line up anywhere on the pad, so their stop is anywhere
 * from "line up right now" to "line up at the far end of the pad". The customer cannot follow a scooter along the
 * sidewalk (CUSTOMER_SPEED is a sprint, not a motorway), so they wait in the middle of that range and let it narrow as the
 * rider passes: the worst remaining gap is half the range, minus what the run closes, and the throw covers the rest.
 */
export function customerApproach(distance: number, speed: number) {
  const v = Math.min(PLAN_SPEED_MAX, Math.max(PLAN_SPEED_MIN, speed));
  const soonest = riderStopDistance(Math.max(distance, BAY_SCORE_START), v);
  const latest = Math.max(soonest, riderStopDistance(BAY_SCORE_END, v));
  return Math.min(CUSTOMER_FAR, soonest + (latest - soonest) * 0.33 + CUSTOMER_LEAD);
}

/** Where the customer runs to once the delivery lands: just ahead of the rider's stop. */
export function customerGoal(stop: number) {
  return Math.min(CUSTOMER_FAR, Math.max(BAY_SCORE_START, stop + CUSTOMER_LEAD));
}

/** Moves the customer's distance towards `target` at no more than CUSTOMER_SPEED, so the walk is continuous (no teleport). */
export function customerFollow(current: number, target: number, dt: number) {
  const limit = CUSTOMER_SPEED * dt;
  return current + Math.max(-limit, Math.min(limit, target - current));
}

/** Swing amounts in radians: `raise` swings an arm forward from hanging (pi is overhead), `spread` opens it sideways. */
export interface CustomerPoseState {
  armL: { raise: number; spread: number };
  armR: { raise: number; spread: number };
  /** Vertical hop in metres. */
  hop: number;
  /** Where the held box sits relative to the default hands: up and back, metres (arms-up lifts it overhead). */
  box: { y: number; z: number };
  /** Leg swing, for the jog and the idle weight shift. */
  stride: number;
  /** Extra turn in radians, for the spin. */
  spin: number;
  /** Box in the hands. */
  holding: boolean;
  /** 0 while waiting, 1 once the rider has arrived: the customer turns from the road to the rider. */
  attention: number;
}

const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/**
 * `clock` is shift time (idle sway only). `time` is run.deliveryTime. `delivered` is false while the rider is still
 * on the way and on a miss, where the customer only sways. `reduced` shows the settled final pose from the start.
 */
export function customerPose(clock: number, time: number, delivered: boolean, pose: RiderPose, reduced: boolean): CustomerPoseState {
  // Reduced motion: a static idle pose, no sway.
  const sway = reduced ? 0 : 1;
  const idle = {
    armL: { raise: 0.05 + 0.05 * sway * Math.sin(clock * 1.7), spread: 0.08 },
    armR: { raise: 0.05 + 0.05 * sway * Math.sin(clock * 1.7 + 1.6), spread: 0.08 },
    hop: 0, box: { y: 0, z: 0 }, stride: reduced ? 0 : 0.12 * Math.sin(clock * 1.3), spin: 0, holding: false, attention: 0,
  } satisfies CustomerPoseState;
  if (!delivered) return idle;

  const t = reduced ? 99 : time;
  const jog = t < BEAT_CATCH ? Math.sin(t * 22) * 0.9 * (1 - smooth((t - 0.5 * BEAT_CATCH) / (0.5 * BEAT_CATCH))) : 0;
  // Reach: arms come up and forward to meet the box on the way in.
  const reach = smooth((t - 0.1) / Math.max(0.1, BEAT_THROW)) ;
  const caught = t >= BEAT_CATCH;
  const since = Math.max(0, t - BEAT_CATCH);
  const settle = 1 - smooth((since - 1.4) / 0.6);
  const pump = Math.abs(Math.sin(since * 7));
  const state: CustomerPoseState = {
    armL: { raise: 1.35 * reach, spread: 0.1 }, armR: { raise: 1.35 * reach, spread: 0.1 },
    hop: 0, box: { y: 0, z: 0 }, stride: jog, spin: 0, holding: caught, attention: smooth(t / BEAT_THROW),
  };
  if (!caught) return state;

  // Reaction to the rider's pose, easing back to a happy hold as the beat ends.
  const hold = { raise: 1.1, spread: 0.1 };
  if (pose === 'fist-pump') {
    state.armR = { raise: lerp(hold.raise, 2.6 + 0.35 * pump, settle), spread: 0.15 };
    state.armL = { ...hold };
    state.hop = 0.1 * pump * settle;
  } else if (pose === 'arms-up') {
    // Lifts the box overhead in both hands, so the box stays in the hands and does not float at chest height.
    const up = { raise: 2.7, spread: 0.3 };
    state.armL = { raise: lerp(hold.raise, up.raise, settle), spread: lerp(hold.spread, up.spread, settle) };
    state.armR = { ...state.armL };
    state.box = { y: 0.75 * settle, z: -0.3 * settle };
    state.hop = 0.22 * Math.abs(Math.sin(since * 8)) * settle;
  } else {
    // Hugs the box and turns a full circle.
    state.armL = { raise: 1.0, spread: -0.35 };
    state.armR = { raise: 1.0, spread: -0.35 };
    state.spin = Math.PI * 2 * smooth(since / 1.0);
    state.hop = 0.08 * Math.abs(Math.sin(since * 6)) * settle;
  }
  return state;
}

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
