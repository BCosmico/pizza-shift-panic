/**
 * The close-up of the courier during the delivery stop. Pure functions: no Babylon or DOM imports.
 * Views use the scooter's own frame, as in intro-camera.ts: yaw 0 is in front, positive yaw is the rider's right.
 */
import { BEAT_SWEEP_OUT, DELIVERY_CUT } from './game.ts';
import type { View } from './intro-camera.ts';

/** The push-in starts just before the throw and lands just after the catch. */
export const CLOSE_START = 0.3;
export const CLOSE_TIME = 0.75;
/** A late entry leaves the customer far ahead. The push-in then waits up to this long, so the throw is still seen. */
const LATE_WAIT = 0.4;

/** Portrait is too narrow for the cheer and the customer at once: it holds both for the catch, then moves to the courier. */
export const SOLO_START = 1.2;
export const SOLO_TIME = 0.6;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c); };

/** 0 is the chase camera, 1 the close-up. `gap` is the distance in metres from the rider to the customer. */
export function closeUpAmount(time: number, gap: number) {
  const start = CLOSE_START + LATE_WAIT * clamp01((gap - 6) / 10);
  return smooth((time - start) / CLOSE_TIME) * smooth((DELIVERY_CUT - time) / BEAT_SWEEP_OUT);
}

/** How far the courier turns their head to the camera in the close-up, in radians, so the grin is seen from the front. */
export const HEAD_TURN = 0.62;
/** Head turn toward the camera on `side`, positive to the rider's right. `amount` is closeUpAmount. */
export const headTurn = (side: 1 | -1, amount: number) => side * HEAD_TURN * smooth(amount);

/**
 * A three-quarter front view from the road. `side` is 1 when the road is on the rider's right, else -1. Landscape puts
 * the rider beside the score card, with the customer on its other side. Portrait shows both people until
 * SOLO_START, then centers the rider above the card. Without a `time` (the still shot of reduced motion) it keeps both.
 */
export function closeUpView(side: 1 | -1, aspect: number, time = 0): View {
  const portrait = aspect < 1;
  const solo = smooth((time - SOLO_START) / SOLO_TIME);
  const mix = (both: number, alone: number) => both + (alone - both) * solo;
  const angle = portrait ? mix(1.7, 0.8) : 1;
  // Metres the aim moves from the rider toward the customer, across the screen. The card is wider on a sideways phone.
  const shift = portrait ? mix(0.62, 0.2) : Math.min(2.4, aspect + 2 * Math.max(0, aspect - 1.8));
  return {
    yaw: side * angle,
    radius: portrait ? mix(4.2, 3.4) : 4.4,
    height: portrait ? 1.35 : 1.15,
    aim: { x: -side * Math.cos(angle) * shift, y: portrait ? 1.3 : 1.2, z: Math.sin(angle) * shift },
    // Horizontal in portrait and vertical in landscape, like the chase camera's.
    fov: portrait ? 0.82 : 0.78,
    roll: 0,
  };
}
