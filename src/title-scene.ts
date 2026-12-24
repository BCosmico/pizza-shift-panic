/**
 * Timing and framing of the title screen (src/pizzeria.ts draws it, src/world.ts shows it). Pure functions of time and
 * window shape: no Babylon or DOM imports.
 *
 * Shop coordinates: x right, y up, z away from the camera, in metres, with the road surface at y 0. They match
 * art/menu-concepts/scene.py as (X, Z, Y). The scooter stays where the run put it, so the renderer places the shop
 * around it with titleHero and TITLE_HEADING.
 */
import type { Point, View } from './intro-camera.ts';

export interface TitlePose {
  /** Brightness of the sign and its painted glow, 0 to 1. */
  neon: number;
  /** Age of each steam puff, 0 to 1. Empty when there is no steam. */
  steam: number[];
  /** Turn of the courier's head in radians. Positive looks toward the rider's right. */
  look: number;
  /** 0 breathed out, 1 breathed in. */
  breathe: number;
  /** Centre of the passing vehicle along the street in shop x, or undefined when the road is empty. */
  traffic?: number;
}

/** Part of the window the menu leaves free, as fractions from the left and the top. */
export interface FreeArea { left: number; right: number; top: number; bottom: number }

/** Seconds the camera pushes in after DELIVER, before the cut to the countdown shot. */
export const LEAVE_TIME = 0.35;
/** Seconds between neon flickers, and how long one lasts. */
export const FLICKER_EVERY = 9;
export const FLICKER_TIME = 0.7;
export const STEAM_PUFFS = 4;
/** Seconds between vehicles, their speed in m/s and how far past the middle of the shop they start and end. */
export const TRAFFIC_EVERY = 17;
export const TRAFFIC_SPEED = 13;
export const TRAFFIC_REACH = 24;
/** The parked scooter's heading in the shop frame: it faces left and toward the camera. */
export const TITLE_HEADING = -128 * Math.PI / 180;
/** What the picture must show: the sign's corners and the space the scooter and courier fill. */
export const SIGN = { left: -3.12, right: 3.12, bottom: 3.72, top: 5.38, z: 3.7 };
export const HERO_SIZE = { half: 1.2, height: 2.1 };

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where the scooter stands. Wide screens have room to put it beside the middle of the shop. */
export const titleHero = (aspect: number): Point => ({ x: aspect >= 1 ? 0.75 : 0, y: 0, z: -2.3 });

/** Two short dips. The first comes a whole period after the menu opens. */
function flicker(time: number) {
  const t = time % FLICKER_EVERY;
  if (time < FLICKER_EVERY || t > FLICKER_TIME) return 1;
  return t < 0.12 ? 0.15 : t < 0.4 ? 1 : t < 0.5 ? 0.45 : 1;
}

/** Glances: hold left, back, right, back. */
function glance(time: number) {
  const t = time % 11;
  const hold = (from: number, to: number) => smooth((t - from) / 0.5) * (1 - smooth((t - to) / 0.6));
  return -0.5 * hold(2, 4) + 0.38 * hold(6.5, 8.2);
}

/** Everything that moves on the title screen, `time` seconds after it opened. */
export function titlePose(time: number, reduced: boolean): TitlePose {
  if (reduced) return { neon: 1, steam: [], look: 0, breathe: 0 };
  const pose: TitlePose = {
    neon: flicker(time),
    steam: Array.from({ length: STEAM_PUFFS }, (_, i) => (time / 3.6 + i / STEAM_PUFFS) % 1),
    look: glance(time),
    breathe: 0.5 - 0.5 * Math.cos(time * Math.PI * 2 / 3.4),
  };
  // The first vehicle passes a few seconds after the menu opens.
  const x = ((time + TRAFFIC_EVERY - 5) % TRAFFIC_EVERY) * TRAFFIC_SPEED - TRAFFIC_REACH;
  if (time >= 5 && x <= TRAFFIC_REACH) pose.traffic = x;
  return pose;
}

/** The free area of the shipped layout, for when the menu has not been measured. */
export function titleArea(aspect: number): FreeArea {
  return aspect >= 1 ? { left: 0.4, right: 0.98, top: 0.11, bottom: 0.97 }
    : { left: 0.05, right: 0.95, top: 0.17, bottom: Math.min(0.68, Math.max(0.45, 1 - 0.84 * aspect)) };
}

/**
 * The still camera: it stands across the street and turns and zooms until the sign and the scooter fill the free area.
 * As everywhere in the renderer, `fov` is vertical when `aspect` is 1 or more and horizontal below that.
 */
export function titleView(aspect: number, area: FreeArea = titleArea(aspect)): View {
  const hero = titleHero(aspect);
  const eye: Point = aspect >= 1 ? { x: 0.1, y: 1.75, z: -9.6 } : { x: -0.2, y: 1.7, z: -10.4 };
  const subject: Point[] = [];
  for (const x of [SIGN.left, SIGN.right]) for (const y of [SIGN.bottom, SIGN.top]) subject.push({ x, y, z: SIGN.z });
  for (const x of [-HERO_SIZE.half, HERO_SIZE.half]) for (const y of [0, HERO_SIZE.height]) subject.push({ x: hero.x + x, y, z: hero.z });
  const width = Math.max(0.1, area.right - area.left);
  const height = Math.max(0.1, area.bottom - area.top);
  let pan = 0, tilt = 0, half = 0.3;
  // Turning the camera changes the outline a little, so settle on it in a few rounds.
  for (let round = 0; round < 24; round++) {
    const seen = subject.map(point => project(point, eye, pan, tilt));
    const xs = seen.map(point => point.x), ys = seen.map(point => point.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    half = Math.max((y1 - y0) / (2 * height), (x1 - x0) / (2 * width * aspect));
    const wantX = (area.left + area.right - 1) * half * aspect;
    const wantY = (1 - area.top - area.bottom) * half;
    pan += Math.atan((x0 + x1) / 2) - Math.atan(wantX);
    tilt += Math.atan((y0 + y1) / 2) - Math.atan(wantY);
  }
  const reach = Math.hypot(eye.x - hero.x, eye.z - hero.z);
  const aim = local({ x: eye.x + Math.sin(pan) * Math.cos(tilt) * reach, y: eye.y + Math.sin(tilt) * reach,
    z: eye.z + Math.cos(pan) * Math.cos(tilt) * reach }, hero);
  const from = local(eye, hero);
  return { yaw: Math.atan2(from.x, from.z), radius: reach, height: eye.y, aim,
    fov: 2 * Math.atan(aspect >= 1 ? half : half * aspect), roll: 0 };
}

/** A shop point on the image plane of a camera at `eye`, in tangents from its axis. */
function project(point: Point, eye: Point, pan: number, tilt: number) {
  const dx = point.x - eye.x, dy = point.y - eye.y, dz = point.z - eye.z;
  const forward = dx * Math.sin(pan) + dz * Math.cos(pan);
  const depth = forward * Math.cos(tilt) + dy * Math.sin(tilt);
  return { x: (dx * Math.cos(pan) - dz * Math.sin(pan)) / depth, y: (dy * Math.cos(tilt) - forward * Math.sin(tilt)) / depth };
}

/** From the shop's frame to the scooter's. */
function local(point: Point, hero: Point): Point {
  const dx = point.x - hero.x, dz = point.z - hero.z;
  const cos = Math.cos(TITLE_HEADING), sin = Math.sin(TITLE_HEADING);
  return { x: dx * cos - dz * sin, y: point.y, z: dx * sin + dz * cos };
}

/** The push in after DELIVER, `t` seconds after it was pressed. At LEAVE_TIME the renderer cuts to the countdown shot. */
export function leaveView(view: View, t: number): View {
  const push = clamp01(t / LEAVE_TIME) ** 2;
  return { ...view, radius: lerp(view.radius, view.radius * 0.45, push), height: lerp(view.height, 1.35, push), roll: 0.05 * push,
    aim: { x: lerp(view.aim.x, 0, push), y: lerp(view.aim.y, 1.1, push), z: lerp(view.aim.z, 0, push) } };
}

/** Ages the title screen. main.ts owns one: it says when the screen is open and when a run leaves it. */
export function createTitle() {
  let time = 0;
  let leaving = false;
  return {
    /** Starts the push in. Call it when the countdown starts from the menu. */
    leave() { leaving = true; },
    /** Steering or tapping cuts straight to the countdown shot. */
    skip() { leaving = false; },
    /**
     * Once per drawn frame. Undefined when the shop is not on screen. `counted` is how much of the countdown has passed,
     * so the push in follows the countdown's own clock and can never outlast it. `leave` is seconds into the push in.
     */
    frame(open: boolean, delta: number, reduced: boolean, counted?: number): { pose: TitlePose; leave?: number } | undefined {
      // The countdown is a sum of 60ths, so 21 of them can fall just short of 0.35.
      if (counted === undefined || counted > LEAVE_TIME - 1e-6 || reduced) leaving = false;
      if (!open && !leaving) { time = 0; return undefined; }
      time += delta;
      return { pose: titlePose(time, reduced), leave: leaving ? counted : undefined };
    },
  };
}
