/**
 * Free orbit camera for the garage. Plain numbers only: no Babylon or DOM imports.
 * Angles are radians. Yaw 0 puts the eye on the +z side of the focus; pitch rises toward +y.
 */

export type Slot = 'paint' | 'helmet' | 'box' | 'jacket' | 'outfit' | 'flame' | 'rider';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CameraState {
  slot: Slot;
  /** Displayed values. */
  yaw: number;
  pitch: number;
  distance: number;
  focus: Vec3;
  /** Values the displayed ones ease toward after a tab change. */
  targetYaw: number;
  targetPitch: number;
  targetDistance: number;
  targetFocus: Vec3;
  /** Glide velocities in rad/s, used only after release. */
  yawVelocity: number;
  pitchVelocity: number;
  gliding: boolean;
}

export interface SlotDefaults {
  focus: Vec3;
  distance: number;
  yaw: number;
  pitch: number;
}

export interface StepOptions {
  reducedMotion?: boolean;
}

/** Drag rotation: 0.35 degrees per CSS pixel on both axes. */
export const DEG_PER_PX = 0.35 * Math.PI / 180;
/** Pitch range, in radians: 5 to 55 degrees. */
export const MIN_PITCH = 5 * Math.PI / 180;
export const MAX_PITCH = 55 * Math.PI / 180;
/** Pointer events are assumed to arrive at about 60 Hz when converting a move into glide velocity. */
const POINTER_RATE = 60;
/** Glide velocity is capped so a fast flick cannot fling the view. */
export const MAX_GLIDE_SPEED = 8;
/** After release, glide velocity falls to 1% within 0.4 s. */
const GLIDE_RATE = Math.log(100) / 0.4;
const GLIDE_STOP = 0.002;
/** Tab easing reaches 99% of the way to the slot defaults in 0.35 s. */
const EASE_RATE = Math.log(100) / 0.35;
const EASE_SNAP = 1e-4;
/** A gesture is a drag only once its total movement exceeds this many CSS pixels. */
export const DRAG_DEAD_ZONE = 6;

const TAU = Math.PI * 2;

const DEFAULTS: Record<Slot, SlotDefaults> = {
  // Paint matches the pre-orbit garage shot: eye 3.2 m right and 1.9 m behind the scooter, 0.95 m above the focus.
  paint: { focus: { x: 0, y: 0.7, z: 0 }, distance: 3.84, yaw: 2.1, pitch: 0.25 },
  helmet: { focus: { x: 0, y: 1.2, z: 0 }, distance: 1.3, yaw: 0.6, pitch: 0.3 },
  box: { focus: { x: 0, y: 1.035, z: -0.91 }, distance: 1.4, yaw: 2.5, pitch: 0.5 },
  // Seen from behind, high enough to look over the pizza box at the whole back, with the helmet in frame.
  jacket: { focus: { x: 0, y: 1.25, z: -0.2 }, distance: 2.2, yaw: Math.PI, pitch: 0.4 },
  // Behind and to the side, far enough back for the jacket, legs and shoes.
  outfit: { focus: { x: 0, y: 0.7, z: -0.1 }, distance: 3.5, yaw: 2.2, pitch: 0.25 },
  // From the front quarter, where the face and the hair both show.
  rider: { focus: { x: 0, y: 1.2, z: 0 }, distance: 2.4, yaw: 0.75, pitch: 0.2 },
  // Side on enough that the flame trails beside the scooter and does not hide it.
  flame: { focus: { x: 0, y: 0.55, z: -1.1 }, distance: 5.2, yaw: 2.05, pitch: 0.25 },
};

/** Current focus overrides; the renderer can set the helmet or box focus from mesh positions. */
const focusOverrides: Partial<Record<Slot, Vec3>> = {};

/** Sets the focus point for a slot, relative to rider space. Takes effect for later setSlot calls. */
export function setSlotFocus(slot: Slot, focus: Vec3) {
  focusOverrides[slot] = { x: focus.x, y: focus.y, z: focus.z };
}

/** Focus for a slot: the override if one is set, otherwise the default. */
export function slotFocus(slot: Slot): Vec3 {
  const focus = focusOverrides[slot] ?? DEFAULTS[slot].focus;
  return { ...focus };
}

/** Slot defaults with the current focus applied. */
export function slotDefaults(slot: Slot): SlotDefaults {
  return { ...DEFAULTS[slot], focus: slotFocus(slot) };
}

/** Wraps an angle into (-PI, PI]. */
export function wrapYaw(angle: number) {
  const r = ((((angle + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
  return r === -Math.PI ? Math.PI : r;
}

export function clampPitch(pitch: number) {
  return Math.min(MAX_PITCH, Math.max(MIN_PITCH, pitch));
}

export function createCamera(slot: Slot = 'paint'): CameraState {
  const d = slotDefaults(slot);
  return {
    slot,
    yaw: d.yaw,
    pitch: d.pitch,
    distance: d.distance,
    focus: d.focus,
    targetYaw: d.yaw,
    targetPitch: d.pitch,
    targetDistance: d.distance,
    targetFocus: { ...d.focus },
    yawVelocity: 0,
    pitchVelocity: 0,
    gliding: false,
  };
}

/** Drag the view: yaw follows dx, pitch follows dy (drag down raises the eye). Cancels any tab easing. */
export function orbit(state: CameraState, dxPx: number, dyPx: number) {
  const dYaw = dxPx * DEG_PER_PX;
  const dPitch = dyPx * DEG_PER_PX;
  state.yaw = wrapYaw(state.yaw + dYaw);
  state.pitch = clampPitch(state.pitch + dPitch);
  state.targetYaw = state.yaw;
  state.targetPitch = state.pitch;
  state.yawVelocity = clampGlide(dYaw * POINTER_RATE);
  state.pitchVelocity = clampGlide(dPitch * POINTER_RATE);
  state.gliding = false;
}

/** Pointer released: the last orbit velocity carries on and decays. */
export function release(state: CameraState) {
  state.gliding = state.yawVelocity !== 0 || state.pitchVelocity !== 0;
}

/** Advances easing and glide by dtSeconds. Reduced motion skips glide and snaps easing to its targets. */
export function step(state: CameraState, dtSeconds: number, options: StepOptions = {}) {
  if (options.reducedMotion) {
    stopGlide(state);
    snapToTargets(state);
    return;
  }
  if (state.gliding) glide(state, Math.max(0, dtSeconds));
  ease(state, dtSeconds);
}

/** Switches to a slot. Focus, distance, pitch and default yaw ease over about 0.35 s; reduced motion is instant. */
export function setSlot(state: CameraState, slot: Slot, reducedMotion = false) {
  const d = slotDefaults(slot);
  state.slot = slot;
  state.targetYaw = d.yaw;
  state.targetPitch = d.pitch;
  state.targetDistance = d.distance;
  state.targetFocus = d.focus;
  stopGlide(state);
  if (reducedMotion) snapToTargets(state);
}

/** Eye and target points in world space. The eye sits at focus plus the spherical offset. */
export function eyeFromState(state: CameraState) {
  const cosPitch = Math.cos(state.pitch);
  const f = state.focus;
  const eye = {
    x: f.x + state.distance * cosPitch * Math.sin(state.yaw),
    y: f.y + state.distance * Math.sin(state.pitch),
    z: f.z + state.distance * cosPitch * Math.cos(state.yaw),
  };
  return { eye, target: { ...f } };
}

/** True once the total movement of a gesture exceeds the dead zone. */
export function isDrag(totalDx: number, totalDy: number) {
  return Math.hypot(totalDx, totalDy) > DRAG_DEAD_ZONE;
}

/**
 * Tracks one pointer gesture. Moves inside the dead zone return no delta. Once the gesture
 * counts as a drag, the first call returns all movement since pointer down, so none is lost.
 */
export function createDragTracker() {
  let totalDx = 0;
  let totalDy = 0;
  let dragging = false;
  return {
    move(dx: number, dy: number): { dragging: boolean; dx: number; dy: number } {
      totalDx += dx;
      totalDy += dy;
      if (!dragging && isDrag(totalDx, totalDy)) {
        dragging = true;
        return { dragging, dx: totalDx, dy: totalDy };
      }
      return dragging ? { dragging, dx, dy } : { dragging, dx: 0, dy: 0 };
    },
    get dragging() {
      return dragging;
    },
  };
}

function clampGlide(v: number) {
  return Math.max(-MAX_GLIDE_SPEED, Math.min(MAX_GLIDE_SPEED, v));
}

function stopGlide(state: CameraState) {
  state.yawVelocity = 0;
  state.pitchVelocity = 0;
  state.gliding = false;
}

/** Exact integral of exponentially decaying velocity: the angle moved and the velocity left. */
function glide(state: CameraState, dt: number) {
  const decay = Math.exp(-GLIDE_RATE * dt);
  const travel = (1 - decay) / GLIDE_RATE;
  const dYaw = state.yawVelocity * travel;
  const dPitch = state.pitchVelocity * travel;
  state.yaw = wrapYaw(state.yaw + dYaw);
  state.targetYaw = wrapYaw(state.targetYaw + dYaw);
  state.pitch = clampPitch(state.pitch + dPitch);
  state.targetPitch = clampPitch(state.targetPitch + dPitch);
  state.yawVelocity *= decay;
  state.pitchVelocity *= decay;
  if (Math.abs(state.yawVelocity) < GLIDE_STOP) state.yawVelocity = 0;
  if (Math.abs(state.pitchVelocity) < GLIDE_STOP) state.pitchVelocity = 0;
  if (state.pitch <= MIN_PITCH || state.pitch >= MAX_PITCH) state.pitchVelocity = 0;
  state.gliding = state.yawVelocity !== 0 || state.pitchVelocity !== 0;
}

function ease(state: CameraState, dt: number) {
  const a = 1 - Math.exp(-EASE_RATE * Math.max(0, dt));
  const dYaw = wrapYaw(state.targetYaw - state.yaw);
  state.yaw = Math.abs(dYaw) < EASE_SNAP ? state.targetYaw : wrapYaw(state.yaw + dYaw * a);
  state.pitch = settle(state.pitch, state.targetPitch, a);
  state.distance = settle(state.distance, state.targetDistance, a);
  state.focus = {
    x: settle(state.focus.x, state.targetFocus.x, a),
    y: settle(state.focus.y, state.targetFocus.y, a),
    z: settle(state.focus.z, state.targetFocus.z, a),
  };
}

function settle(value: number, target: number, a: number) {
  const next = value + (target - value) * a;
  return Math.abs(target - next) < EASE_SNAP ? target : next;
}

function snapToTargets(state: CameraState) {
  state.yaw = state.targetYaw;
  state.pitch = state.targetPitch;
  state.distance = state.targetDistance;
  state.focus = { ...state.targetFocus };
}
