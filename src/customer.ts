// Pure customer logic (no browser imports): where the customer stands and how they move during the delivery beat.
import { BAY_SCORE_END, BAY_SCORE_START, DELIVERY_HALF_WIDTH, DELIVERY_STOP_LIMIT } from './stage.ts';
import { BEAT_CATCH, BEAT_THROW } from './game.ts';
import type { RiderPose } from './celebration.ts';

/** Gap between the scoring width and the customer's centre line. */
export const CUSTOMER_MARGIN = 1.15;
/** The customer jogs along the kerb at most this fast to meet the rider. */
export const CUSTOMER_JOG_SPEED = 9;
/** The customer ends the jog this far ahead of the rider's stop, so the rider never hides them from the side camera. */
export const CUSTOMER_LEAD = 3;
/** Braking while the delivery beat runs (game.ts: 58 m/s^2). */
const BRAKE = 58;

export interface CustomerPlacement {
  /** Distance along the course, in the home position. */
  distance: number;
  /** Lateral offset from the road centre. */
  offset: number;
  /** +1 or -1: the side of the road that holds the bay, so the outer kerb side. */
  side: 1 | -1;
}

/**
 * The home position, from the same data the simulation and the painted bay use. It sits just outside the
 * scoring width on the outer kerb side, at the middle of where riders stop for this bay kind. Never inside `deliveryOffset ± DELIVERY_HALF_WIDTH`.
 */
export function customerPlacement(course: { deliveryOffset: number; jumps?: { delivery?: unknown } }): CustomerPlacement {
  const side = course.deliveryOffset < 0 ? -1 : 1;
  return {
    distance: expectedStop(course),
    offset: course.deliveryOffset + side * (DELIVERY_HALF_WIDTH + CUSTOMER_MARGIN),
    side,
  };
}

/**
 * Where riders usually stop, from the course data. A street bay triggers at the pad's start and the brake (58 m/s^2)
 * stops the scooter ~9 m on at 32 m/s up to ~23 m on at 52 m/s. The bay-jump ramp lands 16 m into the pad, so those
 * riders stop 16 m further on. The customer's home is the middle of that range, so the jog covers the rest.
 */
export function expectedStop(course: { jumps?: { delivery?: unknown } }) {
  return BAY_SCORE_START + (course.jumps?.delivery ? 35 : 19);
}

/** Where a rider who has just been given the delivery will stop (braking is constant, so this is exact until the clamp). */
export function riderStopDistance(distance: number, speed: number, limit = DELIVERY_STOP_LIMIT) {
  return Math.min(limit, distance + speed * speed / (2 * BRAKE));
}

/** The customer's distance along the road at `time` into the beat: a short jog from home towards the rider's stop. */
export function customerDistance(home: number, stop: number, time: number) {
  const reach = CUSTOMER_JOG_SPEED * BEAT_CATCH;
  const goal = Math.min(BAY_SCORE_END + 3, Math.max(BAY_SCORE_START, stop + CUSTOMER_LEAD));
  const travel = Math.max(-reach, Math.min(reach, goal - home));
  const t = Math.min(1, Math.max(0, time / BEAT_CATCH));
  return home + travel * t * t * (3 - 2 * t);
}

/** Swing amounts in radians: `raise` swings an arm forward from hanging (pi is overhead), `spread` opens it sideways. */
export interface CustomerPoseState {
  armL: { raise: number; spread: number };
  armR: { raise: number; spread: number };
  /** Vertical hop in metres. */
  hop: number;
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
  const idle = {
    armL: { raise: 0.05 + 0.05 * Math.sin(clock * 1.7), spread: 0.08 },
    armR: { raise: 0.05 + 0.05 * Math.sin(clock * 1.7 + 1.6), spread: 0.08 },
    hop: 0, stride: 0.12 * Math.sin(clock * 1.3), spin: 0, holding: false, attention: 0,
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
    hop: 0, stride: jog, spin: 0, holding: caught, attention: smooth(t / BEAT_THROW),
  };
  if (!caught) return state;

  // Reaction to the rider's pose, easing back to a happy hold as the beat ends.
  const hold = { raise: 1.1, spread: 0.1 };
  if (pose === 'fist-pump') {
    state.armR = { raise: lerp(hold.raise, 2.6 + 0.35 * pump, settle), spread: 0.15 };
    state.armL = { ...hold };
    state.hop = 0.1 * pump * settle;
  } else if (pose === 'arms-up') {
    const up = { raise: 0.4, spread: 2.5 };
    state.armL = { raise: lerp(hold.raise, up.raise, settle), spread: lerp(hold.spread, up.spread, settle) };
    state.armR = { ...state.armL };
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
