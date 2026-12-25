/**
 * Opening shots for the countdown and the kick when the run starts. Pure functions of time: no Babylon or DOM imports.
 * Views are in the scooter's own frame: yaw 0 puts the eye in front of the scooter, and positive yaw moves it toward
 * the rider's right. Nothing here reads or changes the simulation, and the countdown keeps its length.
 */
import { hash } from './celebration.ts';

export type Shot = 'swoop' | 'slam' | 'crane' | 'cuts';
export type Intro = Shot | 'retry';
export const SHOTS: readonly Shot[] = ['swoop', 'slam', 'crane', 'cuts'];

export interface Point { x: number; y: number; z: number }
export interface View {
  yaw: number;
  /** Horizontal distance from the scooter's origin, and height above its ground. */
  radius: number;
  height: number;
  aim: Point;
  fov: number;
  roll: number;
}

export interface IntroPose {
  view: View;
  /** 0 holds the shot, 1 is exactly the chase camera. */
  chase: number;
  /** Throttle, 0 to 1: the engine note and the shaking body. */
  rev: number;
  /** Rear wheel spin in radians per second. */
  spin: number;
  /** Metres the pizza box still has to fall to the rack, or undefined once it has landed. */
  drop?: number;
  /** Rider arm lifts, as in rider-poses.ts. Negative swings the arm down and back toward the rack. */
  armL: number;
  armR: number;
}

/** The chase view is back this long before GO, so the road can be read. */
export const READ_TIME = 0.3;
/** Seconds the camera takes to reach the chase view after the player steers or taps. */
export const SKIP_TIME = 0.18;
/** The box lands on the rack as the count changes to 2. */
export const SLAM_TIME = 0.5;
/** The rider's hand slaps the lid. */
export const PAT_TIME = 0.95;
/** Duration of the launch kick after GO. */
export const KICK_TIME = 0.6;

const TAU = Math.PI * 2;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c); };
const smoother = (t: number) => { const c = clamp01(t); return c * c * c * (c * (6 * c - 15) + 10); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const between = (t: number, start: number, end: number) => clamp01((t - start) / (end - start));
/** A throttle blip: a quick rise at `at` and a slower fall. */
const blip = (t: number, at: number, length = 0.42) => smooth((t - at) / 0.08) * (1 - smooth((t - at - 0.1) / (length - 0.1)));

/** The shift seed picks the shot. The one used last time is never repeated. */
export function pickShot(seed: number, last?: Shot): Shot {
  const pool = SHOTS.filter(shot => shot !== last);
  return pool[hash(seed, 7001) % pool.length];
}

/** The shot `t` seconds into a countdown of `duration`. `side` is -1 or 1 and mirrors it. */
export function introPose(kind: Intro, t: number, duration: number, side: 1 | -1, portrait: boolean): IntroPose {
  const end = duration - READ_TIME;
  // Portrait screens are narrow, so close shots step back.
  const room = portrait ? 1.25 : 1;
  const fov = portrait ? 0.86 : 0.8;
  const pose: IntroPose = {
    view: { yaw: 0, radius: 2, height: 0.5, aim: { x: 0, y: 0.7, z: 0 }, fov, roll: 0 },
    chase: 1, rev: 0, spin: 0, armL: 0, armR: 0,
  };
  const { view } = pose;
  if (kind === 'retry') {
    // Low behind one shoulder, then straight up to the chase view.
    Object.assign(view, { yaw: Math.PI - side * 0.62, radius: 4.2 * room, height: 0.9, fov: fov + 0.06, roll: side * 0.05 });
    view.aim = { x: 0, y: 1, z: 0.4 };
    pose.chase = smoother(t / end);
    pose.rev = blip(t, 0, 0.6);
    pose.spin = 30 * pose.rev;
  } else if (kind === 'swoop') {
    // Slides low across the front wheel, then sweeps round the side and up behind the rider.
    const drift = between(t, 0, end);
    Object.assign(view, { yaw: side * lerp(0.25, 1.15, drift), radius: lerp(2.05, 2.7, drift) * room, height: lerp(0.32, 0.7, drift), roll: side * 0.09 * (1 - drift) });
    view.aim = { x: 0, y: lerp(0.62, 0.8, drift), z: lerp(0.45, 0, drift) };
    pose.chase = smoother(between(t, 0.55, end));
    pose.rev = Math.max(blip(t, 0.05), blip(t, 0.5), blip(t, 1.5, 0.7));
  } else if (kind === 'slam') {
    // Close on the rack: the box drops in, the rider slaps it and the camera pulls back.
    const drift = between(t, 0, end);
    Object.assign(view, { yaw: Math.PI - side * lerp(0.95, 0.7, drift), radius: lerp(2.5, 2.9, drift) * room, height: lerp(1.35, 1.6, drift) });
    view.aim = { x: 0, y: 1.12, z: -0.55 };
    pose.chase = smoother(between(t, 1.05, end));
    const left = SLAM_TIME - t;
    if (left > 0) pose.drop = 1.7 * (1 - (1 - left / SLAM_TIME) ** 2);
    // The near hand reaches back over the lid, then slaps it at PAT_TIME.
    const arm = -lerp(1.02, 0.77, smooth((t - PAT_TIME + 0.07) / 0.07))
      * smooth((t - 0.55) / 0.25) * (1 - smooth((t - PAT_TIME - 0.2) / 0.3));
    if (side > 0) pose.armR = arm; else pose.armL = arm;
    pose.rev = blip(t, 1.5, 0.7);
  } else if (kind === 'crane') {
    // High over the street, then a dive to the scooter.
    const drift = between(t, 0, end);
    Object.assign(view, { yaw: Math.PI - side * lerp(0.5, 0.25, drift), radius: lerp(15, 12, drift), height: lerp(23, 17, drift), fov: portrait ? 1.1 : 0.95, roll: side * 0.12 * (1 - drift) });
    view.aim = { x: 0, y: 0, z: lerp(16, 6, drift) };
    pose.chase = smoother(between(t, 0.15, end));
    pose.armL = 0.85 * smooth((t - 1.35) / 0.2) * (1 - smooth((t - 1.95) / 0.25));
    pose.rev = blip(t, 1.5, 0.7);
  } else if (t < 0.5) {
    // Hard cuts on the count: 3 is the spinning rear wheel.
    const drift = t / 0.5;
    Object.assign(view, { yaw: Math.PI - side * 1.15, radius: lerp(2.0, 1.8, drift) * room, height: 0.42, roll: side * 0.12 });
    view.aim = { x: 0, y: 0.42, z: -0.7 };
    pose.chase = 0;
    pose.rev = smooth(t / 0.1);
    pose.spin = 45;
  } else if (t < 1.5) {
    // 2 is the visor.
    const drift = t - 0.5;
    Object.assign(view, { yaw: -side * lerp(0.7, 0.3, drift), radius: lerp(1.75, 1.5, drift) * room, height: 1.5, roll: -side * 0.07 });
    // Aimed over the helmet, so the count does not cover the face.
    view.aim = { x: 0, y: 1.72, z: 0 };
    pose.chase = 0;
    pose.rev = Math.max(blip(t, 0.5), blip(t, 1));
  } else {
    // 1 starts tight behind the box and snaps out to the chase view.
    Object.assign(view, { yaw: Math.PI, radius: 2.4 * room, height: 1.7, fov });
    view.aim = { x: 0, y: 1.3, z: 0 };
    pose.chase = 1 - (1 - between(t, 1.5, 2)) ** 3;
    pose.rev = blip(t, 1.5, 0.7);
  }
  if (t >= end) pose.chase = 1;
  return pose;
}

/** Turns through the shorter way round. */
function turn(from: number, to: number, t: number) {
  const delta = ((to - from + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return from + delta * t;
}

/** Swings from a shot to the chase view around the scooter, so the camera never cuts through the rider. */
export function blendView(shot: View, chase: View, t: number): View {
  return {
    yaw: turn(shot.yaw, chase.yaw, t),
    radius: lerp(shot.radius, chase.radius, t),
    height: lerp(shot.height, chase.height, t),
    aim: { x: lerp(shot.aim.x, chase.aim.x, t), y: lerp(shot.aim.y, chase.aim.y, t), z: lerp(shot.aim.z, chase.aim.z, t) },
    fov: lerp(shot.fov, chase.fov, t),
    roll: lerp(shot.roll, chase.roll, t),
  };
}

/** Skipping only ever moves toward the chase view. `skipped` is the time since the player asked. */
export const skipToChase = (chase: number, skipped: number) => 1 - (1 - chase) * (1 - smooth(skipped / SKIP_TIME));

/** The start kick, `t` seconds after GO: a small wheelie, exhaust flame, tire smoke and a wider lens, all back to 0 by KICK_TIME. */
export function launchKick(t: number) {
  if (!(t >= 0) || t >= KICK_TIME) return { wheelie: 0, flame: 0, smoke: 0, fov: 0 };
  return {
    wheelie: smooth(t / 0.12) * (1 - smooth((t - 0.2) / (KICK_TIME - 0.2))),
    flame: 1 - smooth(t / 0.22),
    smoke: 1 - smooth(t / 0.45),
    fov: 0.07 * smooth(t / 0.1) * (1 - smooth((t - 0.15) / (KICK_TIME - 0.15))),
  };
}

/** How long the wheelie out of the bay lasts. */
export const RELAUNCH_TIME = 0.45;
/** Much steeper than the kick at GO, or the flame and the view from behind hide it. */
export const RELAUNCH_WHEELIE = 2.2;
/** The wheelie out of the bay, `t` seconds after the beat ends: up almost at once, then down. Bigger with turbo left. */
export function relaunchKick(t: number, turbo: boolean) {
  if (!(t >= 0) || t >= RELAUNCH_TIME) return { wheelie: 0, flame: 0, smoke: 0, fov: 0 };
  const size = turbo ? 1 : 0.7;
  return {
    wheelie: RELAUNCH_WHEELIE * size * (0.5 + 0.5 * smooth(t / 0.05)) * (1 - smooth((t - 0.16) / (RELAUNCH_TIME - 0.16))),
    flame: 1 - smooth(t / 0.22),
    smoke: 1 - smooth(t / 0.3),
    fov: 0.07 * size * smooth(t / 0.06) * (1 - smooth((t - 0.1) / (RELAUNCH_TIME - 0.1))),
  };
}

/** Chooses and runs the shot for each start. main.ts owns one and passes its pose to the renderer and the engine sound. */
export function createIntro(forced?: string | null) {
  let kind: Intro | undefined;
  let last: Shot | undefined;
  let side: 1 | -1 = 1;
  let duration = 0;
  let skipped = -1;
  let landed = false;
  return {
    get kind() { return kind; },
    /** `retry` uses the short move. A full countdown gets one of the four shots. */
    start(seed: number, countdown: number, retry: boolean) {
      if (retry) kind = 'retry';
      else kind = last = SHOTS.find(shot => shot === forced) ?? pickShot(seed, last);
      side = side === 1 ? -1 : 1;
      duration = countdown;
      skipped = -1;
      landed = false;
    },
    /** Steering or a tap during the countdown returns to the chase view early. The countdown itself keeps running. */
    skip() { if (kind && skipped < 0) skipped = 0; },
    /** Call once per drawn frame. Undefined outside the countdown and under reduced motion. */
    frame(countdown: number | undefined, delta: number, portrait: boolean, reduced: boolean): (IntroPose & { slammed: boolean }) | undefined {
      if (countdown === undefined || !kind) { kind = undefined; return undefined; }
      if (reduced) return undefined;
      const t = Math.max(0, duration - countdown);
      const pose = introPose(kind, t, duration, side, portrait);
      if (skipped >= 0) pose.chase = skipToChase(pose.chase, skipped += delta);
      const slammed = kind === 'slam' && !landed && pose.drop === undefined;
      if (slammed) landed = true;
      return { ...pose, slammed };
    },
  };
}
