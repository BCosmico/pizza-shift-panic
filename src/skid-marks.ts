import { BAY_SCORE_END, BAY_SCORE_START, DELIVERY_HALF_WIDTH, TRACK_END } from './stage.ts';

/** Segments in the one preallocated pool, and how long a mark takes to fade out. */
export const SEGMENTS = 48;
export const FADE = 1.5;
/** Rear-contact samples closer than this are merged, and farther than MAX_GAP start a new ribbon instead of a bridge. */
export const MIN_SPACING = 0.3;
export const MAX_GAP = 3;
const HALF_WIDTH = 0.075;
/** Stretch of road either side of a seam that belongs to the tunnel connector. */
export const CONNECTOR = 20;
/** Lift above the deck, clear of lane paint (0.03) and below the gold pad (0.07). */
export const ROAD_LIFT = 0.045;
export const DECK_LIFT = 0.065;

/** True over the gold bay, where marks would sit under the painted pad. `margin` widens the pad a little. */
export function onBayPad(distance: number, offset: number, deliveryOffset: number, margin = 0.45) {
  return distance >= BAY_SCORE_START - 0.5 && distance <= BAY_SCORE_END + 0.5
    && Math.abs(offset - deliveryOffset) < DELIVERY_HALF_WIDTH + margin;
}

/** The short tunnel at each course seam: marks stop before it and the next course starts after it. */
export const inConnector = (distance: number) => distance > TRACK_END - CONNECTOR || distance < CONNECTOR;

/**
 * The ribbon as plain typed arrays so it can be tested without a scene. Each segment owns four vertices
 * (left and right edge at each end), so breaking a ribbon only means not joining the next sample to the last.
 */
export function createRibbon(capacity = SEGMENTS) {
  const positions = new Float32Array(capacity * 12);
  const colors = new Float32Array(capacity * 16);
  const ages = new Float32Array(capacity).fill(Infinity);
  const strengths = new Float32Array(capacity);
  const indices = new Uint16Array(capacity * 6);
  for (let i = 0; i < capacity; i++) {
    const v = i * 4;
    indices.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6);
    for (let c = 0; c < 4; c++) colors.set([0.05, 0.045, 0.07, 0], (v + c) * 4);
  }
  let head = 0;
  let live = 0;
  let dirty = false;
  // The open ribbon's last sample.
  let open = false;
  let lastX = 0, lastY = 0, lastZ = 0, lastDistance = 0, lastContext: unknown;
  let chain = 0;

  function place(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w0: number, w1: number, strength: number) {
    let dx = x1 - x0, dz = z1 - z0;
    const length = Math.hypot(dx, dz);
    if (length < 1e-4) return false;
    dx /= length;
    dz /= length;
    const slot = head;
    head = (head + 1) % capacity;
    if (ages[slot] === Infinity) live++;
    const p = slot * 12;
    // Perpendicular on the ground plane; the edge points follow the road's own height at each end.
    positions.set([x0 + dz * w0, y0, z0 - dx * w0, x0 - dz * w0, y0, z0 + dx * w0,
      x1 - dz * w1, y1, z1 + dx * w1, x1 + dz * w1, y1, z1 - dx * w1], p);
    ages[slot] = 0;
    strengths[slot] = strength;
    for (let c = 0; c < 4; c++) colors[(slot * 4 + c) * 4 + 3] = strength;
    dirty = true;
    return true;
  }

  return {
    positions, colors, indices, capacity,
    /** Segments that are still visible. */
    get live() { return live; },
    /** True after any change; the owner uploads vertex data and calls `clean`. */
    get dirty() { return dirty; },
    clean() { dirty = false; },
    /** End the current ribbon: the next sample starts a new one. */
    breakChain() { open = false; chain = 0; },
    /**
     * Add one rear-contact sample. `context` identifies the stretch and deck, `distance` the position along the
     * course: a change of context, a step backwards (recovery, bay reset) or a gap over MAX_GAP starts a new ribbon.
     */
    sample(x: number, y: number, z: number, context: unknown, distance: number, strength = 0.55) {
      if (open && (context !== lastContext || distance < lastDistance - 0.25 || Math.hypot(x - lastX, z - lastZ) > MAX_GAP)) {
        open = false;
        chain = 0;
      }
      if (!open) {
        open = true;
        chain = 0;
        lastX = x; lastY = y; lastZ = z; lastDistance = distance; lastContext = context;
        return false;
      }
      if (Math.hypot(x - lastX, z - lastZ) < MIN_SPACING) return false;
      // Taper in over the first few segments so a skid starts as a thin line.
      const w0 = HALF_WIDTH * Math.min(1, 0.25 + 0.25 * chain);
      const w1 = HALF_WIDTH * Math.min(1, 0.25 + 0.25 * (chain + 1));
      const placed = place(lastX, lastY, lastZ, x, y, z, w0, w1, strength);
      if (placed) chain++;
      lastX = x; lastY = y; lastZ = z; lastDistance = distance; lastContext = context;
      return placed;
    },
    /** One short mark along (dirX, dirZ) ending at the point, for a hard landing or a reduced-motion skid. Breaks the ribbon. */
    stamp(x: number, y: number, z: number, dirX: number, dirZ: number, length: number, strength = 0.5) {
      open = false;
      chain = 0;
      const norm = Math.hypot(dirX, dirZ) || 1;
      return place(x - dirX / norm * length, y, z - dirZ / norm * length, x, y, z, HALF_WIDTH * 0.4, HALF_WIDTH * 0.9, strength);
    },
    /** Age by elapsed render time. Faded segments collapse to nothing but keep their slot for reuse. */
    update(dt: number) {
      if (live === 0) return;
      for (let slot = 0; slot < capacity; slot++) {
        if (ages[slot] === Infinity) continue;
        ages[slot] += dt;
        const left = 1 - ages[slot] / FADE;
        if (left <= 0) {
          ages[slot] = Infinity;
          live--;
          positions.fill(0, slot * 12, slot * 12 + 12);
          for (let c = 0; c < 4; c++) colors[(slot * 4 + c) * 4 + 3] = 0;
        } else {
          for (let c = 0; c < 4; c++) colors[(slot * 4 + c) * 4 + 3] = strengths[slot] * left;
        }
      }
      dirty = true;
    },
    reset() {
      positions.fill(0);
      ages.fill(Infinity);
      for (let v = 0; v < capacity * 4; v++) colors[v * 4 + 3] = 0;
      head = 0; live = 0; open = false; chain = 0;
      dirty = true;
    },
    /** Alpha of a slot as drawn (for tests). */
    alpha(slot: number) { return colors[slot * 16 + 3]; },
    age(slot: number) { return ages[slot]; },
  };
}

export type Ribbon = ReturnType<typeof createRibbon>;
