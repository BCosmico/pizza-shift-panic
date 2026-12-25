export const DELIVERY_START = 940;
export const DELIVERY_END = 954;
export const DELIVERY_HALF_WIDTH = 1.35;
// Scoring range of the bay (about 46 m, drawn as the gold pad) and the point where an overshoot becomes a
// miss. DELIVERY_START/END stay the progress-gauge anchors ("m remaining") and do not move the bay.
export const BAY_SCORE_START = 928;
export const BAY_SCORE_END = 974;
// Owner decision 2026-12-18: 22 m past the pad (not 12) so the overshoot hint is readable before the reset.
export const BAY_MISS_DISTANCE = BAY_SCORE_END + 22;
export const PAD_HALF_LENGTH = 2;
/** Where the gold delivery pad is drawn: the scoring range and width the simulation uses, nothing else. */
export function bayPadExtent(course: { deliveryOffset: number }) {
  return {
    start: BAY_SCORE_START, end: BAY_SCORE_END, length: BAY_SCORE_END - BAY_SCORE_START,
    offset: course.deliveryOffset, halfWidth: DELIVERY_HALF_WIDTH,
  };
}
export const TRACK_END = 1000;
/** Furthest distance the scooter may brake to during the delivery beat (shared by game.ts and the customer). */
export const DELIVERY_STOP_LIMIT = TRACK_END - 6;
export const STEP = 1 / 60;
/** Cruising speed in m/s: 120 km/h on the dial. */
export const TOP_SPEED = 120 / 3.6;
/** The pace in m/s that turns course distance into time for everything flown or rolled by distance: event jumps, clouds and
 * food carts. It shapes the courses, so it stays put when the cruising speed is tuned. */
export const ARC_SPEED = 32;
export const TRUCK_JUMP_GRAVITY = 50;
export const ALLEY_START = 357;
export const ALLEY_END = 476;
export const ALLEY_EDGE = 8.3;

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function smooth(from: number, to: number, value: number) {
  const fraction = clamp((value - from) / (to - from), 0, 1);
  return fraction * fraction * (3 - 2 * fraction);
}

export function roadWidth(distance: number, alley = true) {
  return 8 + (alley ? 5 * (smooth(342, ALLEY_START, distance) - smooth(ALLEY_END, 510, distance)) : 0)
    + 1.6 * (smooth(105, 130, distance) - smooth(173, 194, distance))
    - 1.25 * (smooth(618, 640, distance) - smooth(688, 706, distance))
    + 1.4 * (smooth(774, 800, distance) - smooth(867, 902, distance));
}

export function inAlley(distance: number, offset: number) {
  return distance >= ALLEY_START && distance <= ALLEY_END && offset > ALLEY_EDGE;
}

export interface Hazard {
  distance: number;
  offset: number;
  width: number;
  length: number;
  kind: 'van' | 'cart' | 'barrels' | 'taxi' | 'crates' | 'pedestrian' | 'barricade' | 'island' | 'pier' | 'foodcart' | 'beachball';
  crossing?: number;
  crossingLead?: number;
  crossingDuration?: number;
  paint?: string;
}

export const hazards: readonly Hazard[] = [
  { distance: 72, offset: 0, width: 1.65, length: 1.25, kind: 'crates' },
  { distance: 95, offset: 4.1, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 129, offset: -3.2, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 176, offset: 4.6, width: 1.7, length: 1.1, kind: 'crates' },
  { distance: 184, offset: -9.8, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: 19.6 },
  { distance: 207, offset: -11, width: 1.65, length: 2.9, kind: 'van', crossing: 22 },
  { distance: 235, offset: -4.5, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 267, offset: 2.9, width: 1.6, length: 1, kind: 'barrels' },
  { distance: 301, offset: -3.4, width: 1.8, length: 1.1, kind: 'crates' },
  { distance: 325, offset: -10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: 20 },
  { distance: 350, offset: 1.4, width: 1.2, length: 1.8, kind: 'cart' },
  { distance: 389, offset: -2.9, width: 1.5, length: 2.6, kind: 'taxi' },
  { distance: 411, offset: 9.1, width: 0.85, length: 1, kind: 'barrels' },
  { distance: 449, offset: 12.35, width: 0.65, length: 1, kind: 'barrels' },
  { distance: 457, offset: -3.5, width: 1.55, length: 1.05, kind: 'crates' },
  { distance: 514, offset: -2.6, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 544, offset: 10, width: 1.1, length: 1.6, kind: 'cart', crossing: -20, crossingLead: 30 },
  { distance: 573, offset: 10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: -20 },
  { distance: 622, offset: -3.7, width: 1.6, length: 2.8, kind: 'taxi' },
  { distance: 657, offset: 3.8, width: 1.8, length: 1.2, kind: 'crates' },
  { distance: 697, offset: 3, width: 1.55, length: 1.25, kind: 'barrels' },
  { distance: 748, offset: -10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: 20 },
  { distance: 766, offset: -10, width: 1.6, length: 2.9, kind: 'van', crossing: 20 },
  { distance: 836, offset: -3, width: 1.6, length: 1.2, kind: 'barrels' },
  { distance: 866, offset: 4.5, width: 1.5, length: 2.6, kind: 'taxi' },
  { distance: 885, offset: 10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: -20 },
];

export interface Ramp {
  lip: number;
  offset: number;
  halfWidth: number;
  length: number;
  rise: number;
  kick: number;
  shortKick?: number;
  landing?: number;
  tossesPizza?: boolean;
  truckJump?: boolean;
  /** The SLICE RAMP of `Course.sliceTrail`: a fixed arc that lands at `landing`. */
  slices?: boolean;
}

const alleyRamp: Ramp = { lip: 383, offset: 10.1, halfWidth: 2.1, length: 12, rise: 2.8, kick: 14 };

export const ramps: readonly Ramp[] = [
  { lip: 54, offset: 0, halfWidth: 2.35, length: 9, rise: 1.5, kick: 11 },
  { lip: 158, offset: 3.5, halfWidth: 2.15, length: 11, rise: 2.4, kick: 14.5 },
  { lip: 262, offset: -3.8, halfWidth: 2.1, length: 10, rise: 1.65, kick: 12 },
  alleyRamp,
  { lip: 505, offset: 3.35, halfWidth: 2.85, length: 14, rise: 1.75, kick: 12 },
  { lip: 608, offset: -3.7, halfWidth: 2.15, length: 11, rise: 2.1, kick: 14 },
  { lip: 721, offset: 0.7, halfWidth: 2.85, length: 15, rise: 3.2, kick: 15.45 },
];

const deliveryRamp: Ramp = {
  lip: 922, offset: 5.85, halfWidth: 1.05, length: 8, rise: 0.65, kick: 4.65, landing: BAY_SCORE_START + 16,
};
const rooftopRamp: Ramp = { lip: 831, offset: -5.2, halfWidth: 1.8, length: 12, rise: 2, kick: 15.3 };
const rooftop = {
  launch: ramps[6].lip,
  start: 756,
  descent: 850,
  end: 875,
  offset: rooftopRamp.offset,
  halfWidth: 2.05,
  height: 4.4,
  ramp: rooftopRamp,
};

const vanRamp = { ...ramps[5], shortKick: 7 };
const vans = [
  { distance: 623, offset: 7.5, width: 1.65, length: 2.9, kind: 'van', crossing: -14.5,
    crossingLead: 52, crossingDuration: 0.78, paint: '#f97756' },
  { distance: 647, offset: -8, width: 1.65, length: 2.9, kind: 'van', crossing: 15,
    crossingLead: 52, crossingDuration: 0.78, paint: '#4fe5cc' },
] satisfies readonly Hazard[];

function vanPair(lip: number, side: number) {
  return vans.map((van) => ({
    ...van, distance: van.distance + lip - vanRamp.lip, offset: van.offset * side, crossing: van.crossing * side,
  }));
}

export function rooftopHeight(distance: number, roof: typeof rooftop) {
  return roof.height * clamp((roof.end - distance) / (roof.end - roof.descent), 0, 1);
}

export function rampSurface(distance: number, offset: number, courseRamps = ramps) {
  const ramp = courseRamps.find(({ lip, halfWidth, length, offset: lane }) =>
    distance >= lip - length && distance < lip && Math.abs(offset - lane) <= halfWidth);
  return ramp ? ramp.rise * (distance - (ramp.lip - ramp.length)) / ramp.length : 0;
}

/** Road kept free of standing hazards before and after a dash pad's centre, across the lanes that can trigger it.
 * The exit is longer because the rider leaves the pad boosted. */
const PAD_CLEAR_LEAD = 20;
const PAD_CLEAR_EXIT = 26;

export const pads = [
  { distance: 289, offset: -4, width: 2.2 },
  { distance: alleyRamp.lip - alleyRamp.length - PAD_HALF_LENGTH - 1, offset: alleyRamp.offset, width: 1.8 },
  { distance: ALLEY_END - PAD_HALF_LENGTH, offset: 10.6, width: 1.8 },
  { distance: 587, offset: 4, width: 2 },
  { distance: 700, offset: -4, width: 2 },
];

export function hazardOffset(hazard: Hazard, age: number) {
  return hazard.offset + (hazard.crossing ?? 0) * crossingProgress(hazard, age);
}

export function crossingProgress(hazard: Hazard, age: number) {
  if (hazard.crossingDuration !== undefined) return clamp(age / hazard.crossingDuration, 0, 1);
  return hazard.kind === 'pedestrian' ? clamp((age - 0.35) / 4.2, 0, 1) : clamp((age - 0.7) / 2.6, 0, 1);
}

function makeRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

export const TRUCK_LEAD = 75;
export const TRUCK_HALF_LENGTH = 6;
// Longitudinal profile of the oncoming GLB, measured from its road-level origin.
export const TRUCK_CARGO_FRONT = -2;
export const TRUCK_CAB_HEIGHT = 10.5;
export const TRUCK_HEIGHT = 12.4;

// Distances keep the warning, rumble and falling panels together through boosts.
export const TREMOR_LEAD = 50;
export const FRACTURE_LEAD = 24;

export function tremorStrength(remaining: number) {
  return smooth(FRACTURE_LEAD - 16, FRACTURE_LEAD, remaining)
    * (1 - smooth(FRACTURE_LEAD, TREMOR_LEAD, remaining));
}

function makeCollapse(section: number, seed: number, start = 0) {
  const random = makeRandom(seed ^ Math.imul(section + 1, 0x517cc1b7));
  const side = random() < 0.5 ? -1 : 1;
  const ramp: Ramp = {
    lip: start + 168, offset: side * (2.8 + random() * 1.4), halfWidth: 2.15, length: 11, rise: 2.4, kick: 15,
  };
  // Safe side is zero at the full-width break, where only the jump clears it.
  const breaks = [
    { start: start + 52, end: start + 64, safe: side },
    { start: start + 108, end: start + 120, safe: -side },
    { start: ramp.lip, end: ramp.lip + 28, safe: 0 },
  ];
  return { start, ramp, breaks };
}

export const MEGA_EVENTS = ['truck', 'collapse', 'flood', 'helicopter', 'bridge', 'wreckingBall', 'train', 'clouds'] as const;
/** Playable only through `?events=` and `makeCourse(..., forcedEvent)` until their plan's release slice. */
export const PROTOTYPE_EVENTS = ['clouds'] as const;
export type MegaEvent = (typeof MEGA_EVENTS)[number] | (typeof PROTOTYPE_EVENTS)[number];

let eventPool: readonly MegaEvent[] = MEGA_EVENTS;
function playableEventPool(pool: readonly MegaEvent[]) {
  if (pool === MEGA_EVENTS) return MEGA_EVENTS;
  const distinct = [...new Set(pool)];
  return distinct.length >= 2 ? distinct : MEGA_EVENTS;
}

/** Use a playtest pool with at least two unique events, or restore the shipped pool. */
export function setEventPool(pool: readonly MegaEvent[] = MEGA_EVENTS) {
  eventPool = playableEventPool(pool);
  return eventPool !== MEGA_EVENTS;
}

export const BRIDGE_HINGE = 100;
export const BRIDGE_RECOVERY = 178;

/**
 * Drawbridge over a canal. The marked leaf rises on the seeded side (`lift`, rider distance 45 to 90 m) and
 * locks before the hinge. `ramp` runs from the hinge to the lip and launches over the canal `gap`, which has no
 * road. Touch down on the far leaf to clear. A fall returns the rider to dry road at `gap.recover`.
 */
function makeBridge(section: number, seed: number, start = 0) {
  const random = makeRandom(mixSeed(seed, section + 0x62726467));
  random();
  const side: -1 | 1 = random() < 0.5 ? -1 : 1;
  const ramp: Ramp = {
    lip: start + 125, offset: side * 3.2, halfWidth: 2.3, length: 25, rise: 3, kick: 12, landing: start + 170,
  };
  const gap = { start: ramp.lip, end: start + 165, safe: 0, recover: start + BRIDGE_RECOVERY };
  return {
    start, side, warning: start + 18, lift: { start: start + 45, end: start + 90 }, hinge: start + BRIDGE_HINGE,
    ramp, gap, landing: start + 170,
    receivingDeck: { start: gap.end, end: start + BRIDGE_RECOVERY, halfWidth: 4.5 },
    // The unraised leaf is a soft barrier: it ends at the water like the rest of the road.
    barrier: { distance: ramp.lip - 3, offset: -side * 3.2, halfWidth: 2.3 },
  };
}

export function onBridgeDeck(bridge: NonNullable<Course['bridge']>, distance: number, offset: number) {
  const { start, end, halfWidth } = bridge.receivingDeck;
  return distance >= start && distance < end && Math.abs(offset) <= halfWidth;
}

export function overBridgeWater(bridge: NonNullable<Course['bridge']>, distance: number, offset: number) {
  return distance >= bridge.gap.start && distance < bridge.receivingDeck.end && !onBridgeDeck(bridge, distance, offset);
}

/** Raised fraction of the marked leaf (0 flat, 1 locked) for a rider at `distance`. Drives drawing only. */
export function bridgeLeaf(bridge: NonNullable<Course['bridge']>, distance: number) {
  return smooth(bridge.lift.start, bridge.lift.end, distance);
}

function mixSeed(seed: number, salt: number) {
  let h = (seed ^ Math.imul(salt, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
}

// Deterministic chain from delivery one. Every pick is uniform over the pool
// minus the previous pick, so no two consecutive deliveries share an event.
export function megaEvent(section: number, seed: number, events?: readonly MegaEvent[]): MegaEvent {
  const kinds = events ? playableEventPool(events) : eventPool;
  let previous: MegaEvent | undefined;
  for (let index = 0; index <= section; index++) {
    const random = makeRandom(mixSeed(seed, index + 0x7f4a7c15));
    random();
    const pool = kinds.filter(kind => kind !== previous);
    previous = pool[Math.floor(random() * pool.length)];
  }
  return previous!;
}

export const FLOOD_SCAFFOLD_HEIGHT = 4.4;
export const FLOOD_SPEED = 24;
export const FLOOD_DEPTH_CLEARANCE = 0.8;

function makeFlood(section: number, seed: number, start = 0) {
  const random = makeRandom(mixSeed(seed, section + 0x3c6ef372));
  random();
  const side: -1 | 1 = random() < 0.5 ? -1 : 1;
  const jetCount = 4 + Math.floor(random() * 3);
  const jets = Array.from({ length: jetCount }, (_, index) => ({
    distance: start + 42 + (index + random() * 0.8) * (52 / jetCount),
    offset: (random() * 2 - 1) * 5.8,
  }));
  const scaffold = {
    start: start + 96, top: start + 112, descent: start + 192, end: start + 206,
    offset: side * 4.3, halfWidth: 2.3, height: FLOOD_SCAFFOLD_HEIGHT,
  };
  const water = { start: start + 104, end: start + 200, depth: 1.1 };
  const kinds = ['car', 'dumpster', 'stall'] as const;
  const paints = ['#52d3b9', '#ef72a1', '#ffbc57', '#8fb8ff', '#f97756'];
  const debris = Array.from({ length: 9 }, (_, index) => {
    const kind = kinds[Math.floor(random() * kinds.length)];
    return {
      kind, distance: water.start + 6 + (index + random() * 0.7) * ((water.end - water.start - 12) / 9),
      offset: (random() * 2 - 1) * 6.4, paint: kind === 'car' ? paints[Math.floor(random() * paints.length)] : undefined,
      spin: (random() * 2 - 1) * 1.6,
    };
  });
  return { start, side, warning: start + 20, jets, surge: start + 70, scaffold, water, debris };
}

export function floodDeck(course: Course, distance: number, offset: number) {
  const scaffold = course.flood?.scaffold;
  if (!scaffold || distance < scaffold.start || distance >= scaffold.end
    || Math.abs(offset - scaffold.offset) > scaffold.halfWidth) return 0;
  return scaffold.height * Math.min(
    clamp((distance - scaffold.start) / (scaffold.top - scaffold.start), 0, 1),
    clamp((scaffold.end - distance) / (scaffold.end - scaffold.descent), 0, 1),
  );
}

export const HELI_SWING_BEFORE = 24;
const HELI_LIFT = 7.5;
export const HELI_CONTACT = 3.2;
export const HELI_LANE = 3.6;
export const HELI_HALF_DEPTH = 1.3;
export const HELI_HALF_WIDTH = 3;

function makeHelicopter(section: number, seed: number, start = 0) {
  const random = makeRandom(mixSeed(seed, section + 0x1b873593));
  random();
  const first: -1 | 1 = random() < 0.5 ? -1 : 1;
  const sides: (-1 | 1)[] = [first];
  for (let index = 1; index < 3; index++) sides.push(random() < 0.7 ? -sides[index - 1] as -1 | 1 : sides[index - 1]);
  if (sides.every(side => side === first)) sides[1] = -first as -1 | 1;
  const swings = sides.map((side, index) => ({ distance: start + 85 + index * 45 + (random() * 2 - 1) * 2, side }));
  const kinds = ['storefront', 'streetlight', 'parked'] as const;
  const wreck = swings.map(swing => ({
    distance: swing.distance, side: swing.side, kind: kinds[Math.floor(random() * kinds.length)],
  }));
  const last = swings[swings.length - 1];
  return {
    start, warning: start + 20, swings, halfWidth: HELI_HALF_WIDTH, halfDepth: HELI_HALF_DEPTH, bottom: 0.3, top: 3.2, wreck,
    crash: { distance: last.distance + 20, side: -last.side as -1 | 1 },
  };
}

/** Base height while the container hangs above its lane. */
export const HELI_HANG = 5.2;
/** The container lets go this far before its drop distance and is on the road by HELI_LAND. */
export const HELI_DROP = -9;
export const HELI_LAND = -3;
const ease = (t: number) => t * t * (3 - 2 * t);

// Follow the road toward the strike, braking smoothly to zero forward speed at touchdown.
// The lead tends to 32 m plus the landing margin on a long approach.
export function helicopterPose(event: NonNullable<Course['helicopter']>, swing: number, riderDistance: number) {
  const { distance, side } = event.swings[swing];
  const gap = riderDistance - distance;
  const remaining = Math.max(0, HELI_LAND - gap);
  const cargoDistance = distance - remaining * remaining / (remaining + 32);
  const fall = clamp((gap - HELI_DROP) / (HELI_LAND - HELI_DROP), 0, 1);
  const drag = ease(clamp((gap - 2.5) / (HELI_LIFT - 2.5), 0, 1));
  const lift = ease(clamp((gap - HELI_LIFT) / (12 - HELI_LIFT), 0, 1));
  // The aircraft pulls ahead as it pays out the cable and drags the load off the road.
  const pull = ease(clamp((gap - HELI_DROP) / (HELI_LIFT - HELI_DROP), 0, 1));
  return {
    offset: side * (HELI_CONTACT + (9.6 - HELI_CONTACT) * drag),
    height: 0.04 + HELI_HANG * (1 - fall * fall + lift),
    cargoDistance,
    heliDistance: cargoDistance + 4 + 10 * pull,
  };
}

// Start reeling in as soon as the load reaches the roadside. Blend into the moving
// approach, so both the position and forward speed match when the lane settles.
export function helicopterFlight(event: NonNullable<Course['helicopter']>, distance: number) {
  const { swings } = event;
  let index = 0;
  while (index < swings.length - 1 && distance >= swings[index].distance + HELI_LIFT) index++;
  const to = helicopterPose(event, index, distance);
  const end = swings[index].distance - HELI_SWING_BEFORE;
  if (!index || distance >= end) return to;
  const start = swings[index - 1].distance + HELI_LIFT;
  const from = helicopterPose(event, index - 1, distance);
  const t = ease((distance - start) / (end - start));
  const across = ease(clamp((distance - start - 3) / (end - start - 3), 0, 1));
  return {
    offset: from.offset + (to.offset - from.offset) * across,
    height: from.height,
    cargoDistance: from.cargoDistance + (to.cargoDistance - from.cargoDistance) * t,
    heliDistance: from.heliDistance + (to.heliDistance - from.heliDistance) * t,
  };
}

export const CRANE_RADIUS = 2;
export const CRANE_CABLE = 13;
/** Ball center height at the bottom of the swing. The ball just touches the road. */
export const CRANE_LOW = 2;
/** Ball center height while parked or returning, with the crane luffed up. */
export const CRANE_HIGH = 7;
/** Lateral reach of the low swing into the marked half, and where the ball waits beside the road. */
export const CRANE_REACH = 2;
export const CRANE_REST = 9.5;
export const CRANE_LANE = 3.6;
/** Top of the rider and scooter above the road. */
export const CRANE_RIDER_TOP = 2.4;
export const CRANE_APPROACH = 22;
export const CRANE_HOLD = 2;
export const CRANE_RETURN = 14;
/** Half width of the rider for ball contact. */
export const CRANE_RIDER_HALF = 0.52;

/**
 * Wrecking crane rolling on the demolition site beside the road. It makes two passes on opposite halves of the
 * street (`passes`, rider distance from the course start). The first marked half is the site side. Between passes
 * the ball is parked above head height outside the road, so only the marked half is ever dangerous.
 */
function makeCrane(section: number, seed: number, start = 0) {
  const random = makeRandom(mixSeed(seed, section + 0x63726e65));
  random();
  const side: -1 | 1 = random() < 0.5 ? -1 : 1;
  const passes = [
    { distance: start + 90, side },
    { distance: start + 165, side: -side as -1 | 1 },
  ];
  return {
    start, side, warning: start + 20, passes, pivot: side * 8.5,
    // Demolition lot: no buildings on the crane side here, so the crane base and the later facade fall have room.
    site: { start: start + 40, end: passes[1].distance + CRANE_RETURN + 30 }, cable: CRANE_CABLE, radius: CRANE_RADIUS, rimClearance: 0.35,
    recover: passes[1].distance + CRANE_RETURN + 14,
  };
}

/** Swing fraction for a pass (0 parked, 1 at the low point). Depends on rider distance only. */
export function craneSwing(pass: { distance: number }, riderDistance: number) {
  const { distance } = pass;
  return smooth(distance - CRANE_APPROACH, distance - CRANE_HOLD, riderDistance)
    * (1 - smooth(distance + CRANE_HOLD, distance + CRANE_RETURN, riderDistance));
}

/** Crane position along the road: parked at the first pass, rolling to the second after the first clears. */
export function craneDistance(event: NonNullable<Course['crane']>, riderDistance: number) {
  const [first, second] = event.passes;
  return first.distance + (second.distance - first.distance)
    * smooth(first.distance + CRANE_RETURN, second.distance - CRANE_APPROACH, riderDistance);
}

/** Ball center for a pass, with the boom tip (`pivot`) that keeps the cable at a fixed length. */
export function cranePose(event: NonNullable<Course['crane']>, passIndex: number, riderDistance: number) {
  const pass = event.passes[passIndex];
  const swing = craneSwing(pass, riderDistance);
  const parked = event.side * CRANE_REST;
  const offset = parked + (pass.side * CRANE_REACH - parked) * swing;
  // Lift early in the swing, so the ball is above head height wherever it crosses the center line.
  const height = CRANE_LOW + (CRANE_HIGH - CRANE_LOW) * smooth(0, 1, (1 - swing) * 3.5);
  const across = Math.min(Math.abs(offset - event.pivot), event.cable);
  return {
    distance: craneDistance(event, riderDistance), offset, height, swing,
    pivot: { offset: event.pivot, height: height + Math.sqrt(event.cable ** 2 - across ** 2) },
  };
}

/** The pass the ball is on: the first until it has returned, then the second. */
export function craneBall(event: NonNullable<Course['crane']>, riderDistance: number) {
  const index = riderDistance < event.passes[0].distance + CRANE_RETURN ? 0 : 1;
  return { index, ...cranePose(event, index, riderDistance) };
}

export function eventTarget(course: Course, distance: number): { offset: number; jump: boolean } | undefined {
  return megaTarget(course, distance) ?? squeezeTarget(course, distance);
}

function megaTarget(course: Course, distance: number): { offset: number; jump: boolean } | undefined {
  if (distance < (course.collapse ?? course.bridge ?? course.flood ?? course.crane ?? course.helicopter ?? course.train ?? course.clouds)?.start!) return;
  const collapse = course.collapse;
  if (collapse) {
    if (distance >= collapse.ramp.lip) return;
    const next = collapse.breaks.find(gap => distance < gap.end)!;
    return { offset: next.safe * 3.5 || collapse.ramp.offset, jump: !next.safe };
  }
  const bridge = course.bridge;
  if (bridge) return distance < bridge.ramp.lip ? { offset: bridge.ramp.offset, jump: true }
    : distance < bridge.landing ? { offset: 0, jump: true } : undefined;
  const flood = course.flood;
  if (flood) return distance < flood.scaffold.end ? { offset: flood.scaffold.offset, jump: false } : undefined;
  const train = course.train;
  if (train) return distance < train.landing ? { offset: train.ramp.offset, jump: true } : undefined;
  const clouds = course.clouds;
  if (clouds) {
    // The next cloud, from the warning until the rider leaves the last one. The drop to the road needs no lane.
    const next = clouds.clouds.find(cloud => distance < cloud.leave);
    return next ? { offset: next.offset, jump: true } : undefined;
  }
  const crane = course.crane;
  if (crane) {
    const next = crane.passes.find(pass => distance < pass.distance + crane.radius + 0.75);
    return next ? { offset: -next.side * CRANE_LANE, jump: false } : undefined;
  }
  const heli = course.helicopter;
  if (heli) {
    const next = heli.swings.find(swing => distance < swing.distance + heli.halfDepth + 0.75);
    return next ? { offset: -next.side * HELI_LANE, jump: false } : undefined;
  }
}

function squeezeTarget(course: Course, distance: number) {
  const squeeze = course.freight?.kind === 'squeeze' ? course.freight : undefined;
  if (!squeeze || distance < squeeze.warning || distance >= squeeze.distance + 2) return;
  // Switch to the second lane as soon as the first awning is behind the rider.
  const first = squeeze.panels[0];
  return { offset: squeeze.lanes[distance < first.distance + first.depth / 2 + .75 ? 0 : 1].offset, jump: false };
}
export const collapseTarget = eventTarget;

/** Runaway Train. Every distance below counts from the event `start`. */
export const TRAIN_WARNING = 15;
export const TRAIN_TUNNEL = 25;
export const TRAIN_LIP = 122;
export const TRAIN_GATE = 139;
export const TRAIN_CROSSING = 145;
export const TRAIN_RECOVER = 156;
export const TRAIN_LANDING = 176;
/** Track centre from the road centre on the parallel run, and the radius of the bend into the crossing. */
export const TRAIN_TRACK = 14;
export const TRAIN_BEND = 14;
/** Takeoff velocity of the loading ramp. The flight follows rider distance, like the bridge. */
export const TRAIN_KICK = 15.45;

/** Cars in arc metres ahead (+) or behind (-) of the flatbed centre. `height` is the roof or deck above the road. */
export const TRAIN_CARS = [
  // The cab and rear body reach 3.8; the hood ahead of `from` (metres forward of the engine's centre) is lower.
  { kind: 'engine', at: 31, length: 10, width: 3.2, height: 3.8, hood: { from: 1.55, height: 3.05 } },
  { kind: 'box', at: 20.5, length: 8, width: 3, height: 3.2 },
  { kind: 'box', at: 11.5, length: 8, width: 3, height: 3.2 },
  { kind: 'flat', at: 0, length: 13, width: 3, height: 1.2 },
  { kind: 'box', at: -11.5, length: 8, width: 3, height: 3.2 },
  { kind: 'box', at: -20.5, length: 8, width: 3, height: 3.2 },
] as const;

function makeTrain(section: number, seed: number, start = 0) {
  const random = makeRandom(mixSeed(seed, section + 0x7261696c));
  random();
  const side: -1 | 1 = random() < 0.5 ? -1 : 1;
  // The loading ramp is on the side away from the train.
  const ramp: Ramp = {
    lip: start + TRAIN_LIP, offset: -side * 3.6, halfWidth: 2.3, length: 14, rise: 2.4, kick: TRAIN_KICK,
    landing: start + TRAIN_LANDING,
  };
  return {
    start, side, warning: start + TRAIN_WARNING, tunnel: start + TRAIN_TUNNEL, gate: start + TRAIN_GATE,
    crossing: start + TRAIN_CROSSING, recover: start + TRAIN_RECOVER, landing: start + TRAIN_LANDING, ramp,
  };
}

type TrainEvent = ReturnType<typeof makeTrain>;

/**
 * The rail at arc position `s` (equal to course distance along the parallel run): straight beside the road, a
 * quarter bend, then straight across it. `heading` is in radians from the +distance axis toward +offset.
 */
export function trainPath(event: TrainEvent, s: number) {
  const { side, crossing } = event;
  const bendStart = crossing - TRAIN_BEND;
  const arc = TRAIN_BEND * Math.PI / 2;
  if (s <= bendStart) return { distance: s, offset: side * TRAIN_TRACK, heading: 0 };
  if (s <= bendStart + arc) {
    const angle = (s - bendStart) / TRAIN_BEND;
    return {
      distance: bendStart + TRAIN_BEND * Math.sin(angle),
      offset: side * (TRAIN_TRACK - TRAIN_BEND * (1 - Math.cos(angle))), heading: -side * angle,
    };
  }
  return {
    distance: crossing, offset: side * (TRAIN_TRACK - TRAIN_BEND - (s - bendStart - arc)),
    heading: -side * Math.PI / 2,
  };
}

/** Arc position of the flatbed centre. Bound to rider distance, so it spans the ramp lane at the crossing. */
export function trainProgress(event: TrainEvent, riderDistance: number) {
  const { start, side, crossing, ramp } = event;
  // On the straight across, where the flatbed centre sits in the ramp lane.
  const meet = crossing - TRAIN_BEND + TRAIN_BEND * Math.PI / 2 + (TRAIN_TRACK - TRAIN_BEND - side * ramp.offset);
  const lead = TRAIN_CARS[0].at;
  // [rider metres from start, engine metres from start]: emerges behind, pulls alongside, then races ahead.
  const knots = [[0, -10], [35, 25], [55, 58], [95, 104], [TRAIN_CROSSING, meet - start + lead], [222, meet - start + lead + 60]];
  const gap = riderDistance - start;
  let index = 1;
  while (index < knots.length - 1 && gap > knots[index][0]) index++;
  const [[fromGap, from], [toGap, to]] = [knots[index - 1], knots[index]];
  return start + from + (to - from) * clamp((gap - fromGap) / (toGap - fromGap), 0, 1) - lead;
}

/** Every car's pose for a rider at `riderDistance`. A car still inside the tunnel is not `out`. */
export function trainCars(event: TrainEvent, riderDistance: number) {
  const progress = trainProgress(event, riderDistance);
  return TRAIN_CARS.map(car => {
    const s = progress + car.at;
    return { ...car, ...trainPath(event, s), out: s >= event.tunnel };
  });
}

/** Cloud Hop. Every distance below counts from the event `start`; heights are metres above the road. */
export const CLOUD_LIP = 54;
export const CLOUD_FIRST_TOUCHDOWN = 96;
/** Road distance the scooter rolls on each cloud before the bounce. */
export const CLOUD_ROLL = 6;
/** From leaving the last cloud to touching the road. */
export const CLOUD_DROP = 39;
/** Cleared road kept past the final touchdown. */
export const CLOUD_RECOVERY = 17;
export const CLOUD_HALF_WIDTH = 2.2;
/** Top of the launch arc. */
export const CLOUD_PEAK = 18;
/** Gravity of the hops and the final drop, at an ARC_SPEED pace. The launch uses a stronger one, see cloudPath. */
export const CLOUD_GRAVITY = 20;
/** Far heavier than real gravity, so a hop of the same length rises high and snaps back down: it reads as a bounce. */
export const CLOUD_HOP_GRAVITY = 55;
/** The last drop: a smaller bounce, since it already starts at cloud height and runs 39 m. */
export const CLOUD_DROP_GRAVITY = 32;
/** The final touchdown is here or earlier, counted from the course start, leaving room to line up with the bay. */
export const CLOUD_LAST_TOUCHDOWN = 820;
/** Wider than any road. makeCourse narrows the ramp to the road's own width at the lip. */
const CLOUD_RAMP_HALF_WIDTH = 13;
const CLOUD_AVERAGE_GAP = { 3: 26, 4: 28, 5: 29 } as const;
export type CloudCount = keyof typeof CLOUD_AVERAGE_GAP;

export interface Cloud {
  /** Course distance where the wheels land on the cloud. */
  touchdown: number;
  /** Course distance where it bounces the rider off (touchdown + CLOUD_ROLL). */
  leave: number;
  /** Centre of the cloud from the road centre, negative left. */
  offset: number;
  /** Height of its top above the road, held for the whole roll. */
  height: number;
}

/** Final touchdown, counted from the event start. */
function cloudReach(count: CloudCount) {
  return CLOUD_FIRST_TOUCHDOWN + count * CLOUD_ROLL + (count - 1) * CLOUD_AVERAGE_GAP[count] + CLOUD_DROP;
}

function cloudRandom(section: number, seed: number) {
  const random = makeRandom(mixSeed(seed, section + 0x636c6f75));
  random();
  const count = (3 + Math.floor(random() * 3)) as CloudCount;
  return { random, count };
}

/** Launch speed and gravity that leave the lip at `rise`, peak at CLOUD_PEAK and land on `height` at the first cloud. */
function cloudLaunch(rise: number, height: number) {
  const time = (CLOUD_FIRST_TOUCHDOWN - CLOUD_LIP) / ARC_SPEED;
  const up = CLOUD_PEAK - rise;
  const gravity = ((Math.sqrt(2 * up) + Math.sqrt(2 * (CLOUD_PEAK - height))) / time) ** 2;
  return { gravity, velocity: Math.sqrt(2 * gravity * up) };
}

function makeClouds(section: number, seed: number, start = 0, count: CloudCount = cloudRandom(section, seed).count) {
  const { random } = cloudRandom(section, seed);
  const between = (from: number, to: number) => from + random() * (to - from);
  // Gaps of 24 to 34 m that add up to the count's average.
  let spare = (count - 1) * CLOUD_AVERAGE_GAP[count];
  let touchdown = start + CLOUD_FIRST_TOUCHDOWN;
  let height = between(11, 14);
  let offset = between(-1.5, 1.5);
  const clouds: Cloud[] = [];
  for (let index = 0; index < count; index++) {
    if (index) {
      const left = count - index - 1;
      const gap = between(Math.max(24, spare - 34 * left), Math.min(34, spare - 24 * left));
      spare -= gap;
      touchdown += CLOUD_ROLL + gap;
      height = between(Math.max(11, height - 2), Math.min(14, height + 2));
      const shift = between(1.5, 3) * (random() < 0.5 ? -1 : 1);
      // A shift that would leave the 4 m band goes the other way.
      offset += Math.abs(offset + shift) > 4 ? -shift : shift;
    }
    clouds.push({ touchdown, leave: touchdown + CLOUD_ROLL, offset, height });
  }
  const landing = start + cloudReach(count);
  const rise = 2.4;
  const ramp: Ramp = {
    lip: start + CLOUD_LIP, offset: 0, halfWidth: CLOUD_RAMP_HALF_WIDTH, length: 12, rise,
    kick: cloudLaunch(rise, clouds[0].height).velocity, landing,
  };
  return { start, count, halfWidth: CLOUD_HALF_WIDTH, ramp, clouds, landing };
}

export type CloudEvent = ReturnType<typeof makeClouds>;

/**
 * Height above the road of a rider who makes every cloud, by course distance alone, so any speed flies the same arc on
 * any hill. It runs from `ramp.rise` at the lip to 0 at `landing`, holds each cloud's height from `touchdown` to
 * `leave`, and is 0 before the lip and from `landing` on (the ramp deck itself is `rampSurface`). Steering is not
 * considered: the caller decides whether a cloud was missed.
 */
export function cloudPath(event: CloudEvent, distance: number) {
  const { ramp, clouds, landing } = event;
  if (distance < ramp.lip || distance >= landing) return 0;
  const next = clouds.findIndex(cloud => distance < cloud.leave);
  if (next === 0) {
    const first = clouds[0];
    if (distance >= first.touchdown) return first.height;
    const { gravity, velocity } = cloudLaunch(ramp.rise, first.height);
    const time = (distance - ramp.lip) / ARC_SPEED;
    return ramp.rise + velocity * time - gravity * time * time / 2;
  }
  const to = next < 0 ? undefined : clouds[next];
  if (to && distance >= to.touchdown) return to.height;
  const from = clouds[(next < 0 ? clouds.length : next) - 1];
  const total = ((to?.touchdown ?? landing) - from.leave) / ARC_SPEED;
  const time = (distance - from.leave) / ARC_SPEED;
  const gravity = to ? CLOUD_HOP_GRAVITY : CLOUD_DROP_GRAVITY;
  const velocity = ((to?.height ?? 0) - from.height) / total + gravity * total / 2;
  return Math.max(0, from.height + velocity * time - gravity * time * time / 2);
}

function makeTruckEvent(section: number, seed: number, start = 0) {
  const random = makeRandom(seed ^ Math.imul(section + 1, 0x9e3779b1));
  const ramp: Ramp = {
    lip: start + 119 + random() * 10, offset: (random() * 2 - 1) * 5.7,
    halfWidth: 1.3, length: 8, rise: 2.45, kick: 34, truckJump: true,
  };
  const cars: Hazard[] = ['#52d3b9', '#ef72a1', '#ffbc57'].map((paint, index) => ({
    kind: 'taxi', distance: ramp.lip + 31 + index * 8.5, offset: index % 2 === 0 ? -3.2 : 3.2,
    width: 1.5, length: 2.8, paint,
  }));
  return { start, ramp, cars };
}

/** The truck keeps less road than its warning covers, so a ramp can still come before it: one ending here leaves
 * room to land and line up. */
const TRUCK_CLEAR_LEAD = 50;

/** Road an opening-sized event keeps to itself, measured from its `start`. */
const EVENT_LENGTH = 222;

/** The stretch an event clears of ordinary ramps, hazards, pads, kerbs, sand and litter. Cloud Hop's length follows
 * its cloud count; the rest share EVENT_LENGTH. */
function eventSpanOf(truck: ReturnType<typeof makeTruckEvent> | undefined, start: number, length = EVENT_LENGTH) {
  return truck ? { start: truck.ramp.lip - TRUCK_CLEAR_LEAD, end: truck.ramp.lip + 64 } : { start, end: start + length };
}

/** Every whole metre where a Cloud Hop of `count` clouds misses the structures and lands early enough. */
function cloudStarts(count: CloudCount, structures: Spans) {
  const reach = cloudReach(count);
  const starts: number[] = [];
  for (let start = 0; start + reach <= CLOUD_LAST_TOUCHDOWN; start++) {
    const end = start + reach + CLOUD_RECOVERY;
    if (structures.every(other => end < other.start || start > other.end)) starts.push(start);
  }
  return starts;
}

/** The seeded cloud count, one cloud fewer while it has no legal start. Three clouds always fit the opening. */
function cloudPlan(section: number, seed: number, structures: Spans) {
  let { count } = cloudRandom(section, seed);
  let starts = cloudStarts(count, structures);
  while (!starts.length && count > 3) starts = cloudStarts(--count as CloudCount, structures);
  return { count, starts };
}

/** An event's stretch ends by here, leaving room to line up with the bay. */
export const EVENT_END = 870;

/** Every whole metre where the event's stretch misses the structures and the hill lets the event be beaten. The
 * opening counts as clear of structures. */
export function legalEventStarts(event: MegaEvent, section: number, seed: number, structures: Spans,
  elevation: (distance: number) => number) {
  const starts = structureStarts(event, section, seed, structures);
  if (event !== 'truck') return starts;
  const clear = starts.filter(start => truckClears(makeTruckEvent(section, seed, start).ramp, elevation));
  return clear.length ? clear : starts;
}

function structureStarts(event: MegaEvent, section: number, seed: number, structures: Spans) {
  if (event === 'clouds') return cloudPlan(section, seed, structures).starts;
  const truck = event === 'truck' ? makeTruckEvent(section, seed) : undefined;
  const span = eventSpanOf(truck, 0);
  // Structures stay clear of the whole warned approach.
  if (truck) span.start = truck.ramp.lip - TRUCK_LEAD;
  const starts = [0];
  for (let start = 1; start + span.end <= EVENT_END; start++) {
    if (structures.every(other => start + span.end < other.start || start + span.start > other.end)) starts.push(start);
  }
  return starts;
}

function placeEvent(event: MegaEvent, section: number, seed: number, structures: Spans,
  elevation: (distance: number) => number) {
  const starts = structureStarts(event, section, seed, structures);
  const random = makeRandom(mixSeed(seed, section + 0x706c6163));
  random();
  // Redraw until the hill lets the truck be jumped. This is as uniform as filtering first, and flies far fewer jumps:
  // makeCourse runs during play.
  for (;;) {
    const index = Math.floor(random() * starts.length);
    const start = starts[index];
    if (event !== 'truck' || starts.length === 1 || truckClears(makeTruckEvent(section, seed, start).ramp, elevation)) return start;
    starts.splice(index, 1);
  }
}

let forcedEventStart: number | undefined;
/** Testing aid for `?eventAt=`: place every mega event this far down the course. Call with nothing to restore. */
export function setEventStart(start?: number) {
  forcedEventStart = start !== undefined && Number.isFinite(start) ? clamp(start, 0, TRACK_END) : undefined;
}

/** `count` applies to Cloud Hop only and defaults to its seeded count, before any fallback for lack of room. */
export function eventPayload(event: MegaEvent, section: number, seed: number, start = 0, count?: CloudCount) {
  switch (event) {
    case 'truck': return makeTruckEvent(section, seed, start);
    case 'collapse': return makeCollapse(section, seed, start);
    case 'flood': return makeFlood(section, seed, start);
    case 'helicopter': return makeHelicopter(section, seed, start);
    case 'bridge': return makeBridge(section, seed, start);
    case 'wreckingBall': return makeCrane(section, seed, start);
    case 'train': return makeTrain(section, seed, start);
    case 'clouds': return makeClouds(section, seed, start, count);
  }
}

export function truckDistance(ramp: Ramp, riderDistance: number) {
  return ramp.lip + 37 - (riderDistance - ramp.lip) * 0.7;
}

export function truckPitch(elevation: (distance: number) => number, distance: number) {
  return -Math.atan((elevation(distance + 1) - elevation(distance - 1)) / 2);
}

/** Whether the truck jump gets over the truck on this stretch of hill, at ordinary and fully boosted speed. The jump
 * and the truck both follow rider distance, so this flies the same arc as the simulation. */
export function truckClears(ramp: Ramp, elevation: (distance: number) => number) {
  return [TOP_SPEED, 56].every(speed => {
    let distance = ramp.lip, height = ramp.rise, velocity = ramp.kick;
    for (;;) {
      distance += speed * STEP;
      if (height > 0) {
        const dt = speed * STEP / ARC_SPEED;
        velocity -= TRUCK_JUMP_GRAVITY * dt;
        height = Math.max(0, height + velocity * dt);
      }
      const truck = truckDistance(ramp, distance);
      const forward = distance - truck;
      const rise = height + elevation(distance) - elevation(truck);
      const pitch = truckPitch(elevation, truck);
      const localForward = forward * Math.cos(pitch) - rise * Math.sin(pitch);
      if (Math.abs(localForward) <= TRUCK_HALF_LENGTH + 0.75 && rise * Math.cos(pitch) + forward * Math.sin(pitch)
        < (localForward < TRUCK_CARGO_FRONT ? TRUCK_CAB_HEIGHT : TRUCK_HEIGHT)) return false;
      if (forward > TRUCK_HALF_LENGTH + 0.75) return true;
    }
  });
}

function rampFork(main: Ramp, otherSide: Ramp, pizzaSide: number): readonly [Ramp, Ramp] {
  const [left, right] = main.offset < 0 ? [main, otherSide] : [otherSide, main];
  return [{ ...left, tossesPizza: pizzaSide === -1 }, { ...right, tossesPizza: pizzaSide === 1 }];
}

function streetFork(ramp: Ramp, pizzaSide: number) {
  return rampFork(ramp, { ...ramp, offset: -ramp.offset, length: 9, rise: 1.25, kick: 9 }, pizzaSide);
}

type RoadFeature =
  | { kind: 'underpass'; start: number; end: number; ramp: Ramp; piers: readonly Hazard[] }
  | { kind: 'roadworks'; start: number; end: number; barricades: readonly Hazard[] }
  | { kind: 'drainage'; start: number; end: number; ramp: Ramp }
  | { kind: 'court'; start: number; end: number; island: Hazard };

const sectionVariants = {
  opening: ['uphill-switchback', 'boulevard'],
  approach: ['traffic-street', 'underpass', 'roadworks', 'drainage'],
  market: ['market-alley', 'market-street'],
  junction: ['pizza-fork', 'crosswalk'],
  crossing: ['twin-vans', 'narrow-street'],
  late: ['rooftop-chain', 'rolling-street'],
  finish: ['bay-jump', 'court', 'street-bay'],
} as const;

type SectionVariant = (typeof sectionVariants)[keyof typeof sectionVariants][number];

function roadFeature(variant: SectionVariant, side: number): RoadFeature | undefined {
  switch (variant) {
    case 'underpass':
      return {
        kind: 'underpass', start: 224, end: 352,
        ramp: { lip: 316, offset: 8.65, halfWidth: 2.35, length: 60, rise: 3.8, kick: 2.2 },
        piers: [
          { kind: 'pier', distance: 280, offset: -0.8, width: 0.8, length: 1.4 },
          { kind: 'pier', distance: 304, offset: 1.2, width: 0.8, length: 1.4 },
        ],
      };
    case 'roadworks':
      return {
        kind: 'roadworks', start: 252, end: 346,
        barricades: [
          { kind: 'barricade', distance: 280, offset: 4, width: 4, length: 2 },
          { kind: 'barricade', distance: 326, offset: -4, width: 4, length: 2 },
        ],
      };
    case 'drainage':
      return {
        kind: 'drainage', start: 272, end: 344,
        ramp: { lip: 272, offset: 4.65 * side, halfWidth: 1.9, length: 10, rise: 1.6, kick: 12, landing: 333 },
      };
    case 'court':
      return {
        kind: 'court', start: 880, end: 980,
        island: { kind: 'island', distance: 895, offset: 2.8 * side, width: 1.8, length: 4.5 },
      };
  }
}

// Each choice contributes a local profile. Smooth steps carry the resulting offset
// into the next section while leaving the grade and direction flat at the joins.
type Profile = readonly (readonly [start: number, end: number, change: number])[];

const roadProfiles: Record<SectionVariant, { turns: Profile; grades: Profile }> = {
  'uphill-switchback': { turns: [[70, 155, 38], [158, 216, -26]], grades: [[72, 152, 21], [158, 216, -21]] },
  boulevard: { turns: [[56, 184, -38]], grades: [[74, 140, 10], [151, 210, -10]] },
  'traffic-street': { turns: [[232, 346, -56]], grades: [[230, 279, -11], [283, 344, 11]] },
  underpass: { turns: [[232, 344, 50]], grades: [] },
  roadworks: { turns: [[233, 345, 43]], grades: [] },
  drainage: { turns: [[232, 346, -50]], grades: [[272, 295, -6], [314, 344, 6]] },
  'market-alley': { turns: [[362, 466, 33]], grades: [[367, 448, 8]] },
  'market-street': { turns: [[364, 474, -34]], grades: [[370, 460, 12]] },
  'pizza-fork': { turns: [[489, 573, 34]], grades: [[522, 571, -7]] },
  crosswalk: { turns: [[488, 572, -26]], grades: [[490, 570, -8]] },
  'twin-vans': { turns: [[586, 688, 24]], grades: [[633, 686, -5]] },
  'narrow-street': { turns: [[590, 685, -25]], grades: [[602, 685, -9]] },
  'rooftop-chain': { turns: [[707, 852, -55]], grades: [[706, 784, 18], [810, 868, -15]] },
  'rolling-street': { turns: [[704, 865, 53]], grades: [[708, 780, -12], [789, 865, 13]] },
  'bay-jump': { turns: [[884, 930, 30]], grades: [[883, 926, -19]] },
  court: { turns: [[888, 948, 15]], grades: [[886, 925, -4]] },
  'street-bay': { turns: [[884, 950, -23]], grades: [[881, 916, -5]] },
};

/** Seeded shape of the opening hill. Other sections keep the profile their variant chooses. */
export const OPENING_GRADES = ['climb', 'flat', 'descent'] as const;
export type OpeningGrade = (typeof OPENING_GRADES)[number];

function sampleProfile(profile: Profile, distance: number) {
  return profile.reduce((value, [start, end, change]) => value + change * smooth(start, end, distance), 0);
}

export type FreightKind = 'gates' | 'cargo' | 'squeeze' | 'pullout';

/** Every district, in display order. */
export const DISTRICTS = [
  { id: 'downtown', name: 'Downtown', freight: 'gates' },
  { id: 'port-electric', name: 'Port Electric', freight: 'cargo' },
  { id: 'night-market', name: 'Neon Night Market', freight: 'squeeze' },
  { id: 'beach-boulevard', name: 'Beach Boulevard', freight: 'pullout' },
] as const satisfies readonly { id: string; name: string; freight: FreightKind }[];
export type District = (typeof DISTRICTS)[number];
export type DistrictId = District['id'];

/** Districts with content. A district joins the rotation only once its course, scenery and freight exist. */
export const DISTRICT_POOL: readonly DistrictId[] = ['downtown', 'port-electric', 'night-market', 'beach-boulevard'];

export function districtById(id: DistrictId): District {
  return DISTRICTS.find(district => district.id === id)!;
}

// Same chain as megaEvent with its own salt, so district and event picks are independent.
// Every pick is uniform over the pool minus the previous pick, from delivery one.
export function districtFor(section: number, seed: number, pool: readonly DistrictId[] = DISTRICT_POOL): DistrictId {
  let previous: DistrictId | undefined;
  for (let index = 0; index <= section; index++) {
    const random = makeRandom(mixSeed(seed, index + 0x2545f491));
    random();
    const choices = pool.filter(id => id !== previous);
    previous = choices[Math.floor(random() * choices.length)];
  }
  return previous!;
}

export const FREIGHT_WARNING = 350;
/** Every freight obstacle is in its final pose by here, so braking or boosting cannot change the safe line. */
export const FREIGHT_SETTLE = 405;
export const FREIGHT_DISTANCE = 420;
/** The stall squeeze: two awnings fold down from opposite sides, staggered along the road. */
// The plan started at 410 and 428 m. 24 m apart lets a rider boosted off a pad follow the guides across.
export const SQUEEZE_AWNINGS = [410, 434] as const;
/** Each awning reaches this far past the road centre, so the rider has to switch sides between them. */
export const SQUEEZE_OVERLAP = 0.3;
/** Open-lane centre for the squeeze guides, measured from the road centre. */
export const SQUEEZE_LANE = 2.6;

export interface FreightPanel {
  offset: number;
  width: number;
  height: number;
  depth: number;
  /** Along-road position of this panel. Gates and cargo use the event distance. */
  distance: number;
  /** For the squeeze: the curb the awning hangs from (-1 left, 1 right). For the pull-out: the hotel side. */
  side?: -1 | 1;
}

/** Tour bus pull-out. The bus leaves a hotel bay beyond the curb on its side and settles angled across that half of
 * the road, nose toward the centre line, by FREIGHT_SETTLE. The settled footprint reaches BUS_REACH past the centre. */
export const BUS_WIDTH = 2.6;
export const BUS_LENGTH = 11;
export const BUS_HEIGHT = 4.2;
/** Settled heading against the road direction, in radians: the nose points across toward the centre line. */
export const BUS_YAW = 0.49;
/** How far the settled bus reaches past the road centre, so the open lane is the other half. */
export const BUS_REACH = 0.3;
/** Lateral and along-road half extents of the settled bus footprint. */
export const BUS_HALF_ACROSS = (BUS_LENGTH / 2) * Math.sin(BUS_YAW) + (BUS_WIDTH / 2) * Math.cos(BUS_YAW);
export const BUS_HALF_ALONG = (BUS_LENGTH / 2) * Math.cos(BUS_YAW) + (BUS_WIDTH / 2) * Math.sin(BUS_YAW);
/** Where the bus waits in the hotel bay before the warning, measured from the road centre. */
export const BUS_BAY_OFFSET = 11.5;

// Keep the market alley open as a high-risk bypass. Every animated obstacle
// settles before contact, so braking or boosting cannot change the safe lane.
export function freightEvent(section: number, seed: number, kind: FreightKind = section % 2 ? 'cargo' : 'gates') {
  if (!section) return;
  const side = makeRandom(seed ^ Math.imul(section, 0x45d9f3b))() < .5 ? -1 : 1;
  const base = { warning: FREIGHT_WARNING, settle: FREIGHT_SETTLE };
  switch (kind) {
    case 'cargo':
      return { ...base, kind, distance: FREIGHT_DISTANCE, target: -side * 4,
        lanes: [{ distance: FREIGHT_DISTANCE, offset: -side * 4 }],
        panels: [{ offset: side * 3.95, width: 8.1, height: 4, depth: 3, distance: FREIGHT_DISTANCE }] as FreightPanel[] };
    case 'gates':
      return { ...base, kind, distance: FREIGHT_DISTANCE, target: 0, lanes: [{ distance: FREIGHT_DISTANCE, offset: 0 }],
        panels: [-1, 1].map(sign => ({ offset: sign * 5.65, width: 4.7, height: 3, depth: 1, distance: FREIGHT_DISTANCE })) as FreightPanel[] };
    case 'squeeze': {
      // The first awning hangs from `side`, so the open lane runs from the other side across to this one.
      const halfWidth = 8.6 / 2;
      const panels: FreightPanel[] = SQUEEZE_AWNINGS.map((distance, index) => {
        const from = (index ? -side : side) as -1 | 1;
        return { offset: from * (halfWidth - SQUEEZE_OVERLAP), width: 2 * halfWidth, height: 2.4, depth: 1, distance, side: from };
      });
      const lanes = panels.map(panel => ({ distance: panel.distance, offset: -panel.side! * SQUEEZE_LANE }));
      return { ...base, kind, distance: SQUEEZE_AWNINGS[1], target: lanes[0].offset, lanes, panels };
    }
    case 'pullout': {
      // `side` is the hotel the bus pulls out from: it covers that half, so the open lane is the other one.
      const offset = side * (BUS_HALF_ACROSS - BUS_REACH);
      return { ...base, kind, distance: FREIGHT_DISTANCE, target: -side * 4,
        lanes: [{ distance: FREIGHT_DISTANCE, offset: -side * 4 }],
        panels: [{ offset, width: BUS_WIDTH, height: BUS_HEIGHT, depth: BUS_LENGTH, distance: FREIGHT_DISTANCE, side }] as FreightPanel[] };
    }
  }
}

export type FreightEvent = NonNullable<ReturnType<typeof freightEvent>>;

/** `fold` runs from 0 (awning stowed against the stall) to 1 (down across the road). `yaw` turns the bus about its
 * centre, positive turning its nose (the +distance end) toward +offset. `pull` runs from 0 (bus in the hotel bay) to 1. */
export function freightPose(event: FreightEvent, distance: number) {
  const open = 1 - smooth(event.warning, event.settle, distance);
  return event.panels.map(panel => {
    if (event.kind === 'pullout') {
      const side = panel.side ?? 1;
      // Out of the bay first, then swing the nose across: the bus is square to the road while it is still parked.
      const pull = 1 - open;
      const slide = smooth(0, 0.75, pull);
      return { ...panel, offset: side * BUS_BAY_OFFSET + (panel.offset - side * BUS_BAY_OFFSET) * slide,
        yaw: -side * BUS_YAW * smooth(0.1, 1, pull), lift: 0, fold: 1, pull };
    }
    return {
      ...panel, offset: panel.offset + (event.kind === 'gates' ? Math.sign(panel.offset) * 5.5 * open : 0),
      yaw: 0, lift: event.kind === 'cargo' ? open * 5 : 0,
      fold: event.kind === 'squeeze' ? 1 - open : 1, pull: 1,
    };
  });
}

/** Along-road half extent of a freight panel's footprint, plus the rider's reach. */
export function freightReach(panel: FreightPanel & { yaw?: number }) {
  const yaw = panel.yaw ?? 0;
  return Math.abs(panel.depth / 2 * Math.cos(yaw)) + Math.abs(panel.width / 2 * Math.sin(yaw)) + .75;
}

/** Heading of the road at `distance`, in radians from the +distance axis toward +offset. The renderer turns the bus
 * by this plus its pose `yaw`. */
export function roadHeading(center: (distance: number) => number, distance: number) {
  return Math.atan2(center(distance + 1) - center(distance - 1), 2);
}

/** A rider at road `distance` and `offset`, seen from the posed tour bus. The bus is a rigid box drawn at the road
 * heading plus its yaw, so this runs in world space and undoes the road heading; freightContact and freightGap then
 * apply the pose yaw. */
export function busFrame(course: { center: (distance: number) => number },
  panel: FreightPanel & { yaw: number }, distance: number, offset: number) {
  const heading = roadHeading(course.center, panel.distance);
  const dx = course.center(distance) + offset - course.center(panel.distance) - panel.offset;
  const dz = distance - panel.distance;
  return { dx: dx * Math.cos(heading) - dz * Math.sin(heading), dz: dx * Math.sin(heading) + dz * Math.cos(heading) };
}

export function busContact(course: { center: (distance: number) => number },
  panel: FreightPanel & { yaw: number }, distance: number, offset: number) {
  const at = busFrame(course, panel, distance, offset);
  return freightContact(panel, at.dx, at.dz);
}

/** Whether a rider at `dx` across and `dz` along the road from a panel's centre touches it. Panels with `yaw` are
 * tested as an oriented box; the rider counts as 0.52 m across and 0.75 m along, as for upright panels. */
export function freightContact(panel: FreightPanel & { yaw?: number }, dx: number, dz: number) {
  const { across, along } = panelAxes(panel, dx, dz);
  return Math.abs(across) < panel.width / 2 + .52 && Math.abs(along) <= panel.depth / 2 + .75;
}

/** Distance from the rider's centre to the panel's footprint, for close calls. */
export function freightGap(panel: FreightPanel & { yaw?: number }, dx: number, dz: number) {
  const { across, along } = panelAxes(panel, dx, dz);
  return Math.hypot(Math.max(0, Math.abs(across) - panel.width / 2), Math.max(0, Math.abs(along) - panel.depth / 2));
}

/** `across` along the panel's width, `along` along its depth. */
function panelAxes({ yaw = 0 }: { yaw?: number }, dx: number, dz: number) {
  return { across: dx * Math.cos(yaw) - dz * Math.sin(yaw), along: dx * Math.sin(yaw) + dz * Math.cos(yaw) };
}

/** Stall fronts narrow the market road by this much per side. */
export const KERB_NARROWING = 1.5;
/** The plan's 120-300 m window is nearly always taken by the mega event, the approach feature and ramps, so
 * stall kerbs may stand anywhere up to the bay approach. */
const KERB_WINDOW = { start: 120, end: 860 };
export const FOODCART_TOP = 1.5;

type Spans = readonly { start: number; end: number }[];
const overlaps = (start: number, end: number, spans: Spans) => spans.some(span => start < span.end && end > span.start);

// Market obstacles draw from their own seeded stream so the shared course is unchanged.
function marketLayout(section: number, seed: number, blocked: Spans, rampSpans: Spans) {
  const random = makeRandom(mixSeed(seed, section + 0x6a09e667));
  random();
  const kerbs: { start: number; end: number }[] = [];
  for (let attempt = 0; attempt < 40 && kerbs.length < 2; attempt++) {
    const length = 2 * KERB_TAPER + 12 + random() * 30;
    const start = KERB_WINDOW.start + random() * (KERB_WINDOW.end - KERB_WINDOW.start - length);
    const end = start + length;
    if (overlaps(start - 12, end + 12, [...blocked, ...rampSpans, ...kerbs])) continue;
    kerbs.push({ start: Math.round(start), end: Math.round(end) });
  }
  return { random, kerbs: kerbs.sort((a, b) => a.start - b.start) };
}

export const FOODCART_LEAD = 46;
/** Half the cart's length along the road (its `width` while crossing). */
const FOODCART_DEPTH = 0.8;
/** How far a cart's edge clears a rider holding the centre line. Beyond the 1.8 m close-call range, so a near
 * miss takes steering toward the cart's path. */
const FOODCART_PASS = 2;
/** Lateral half extent of a crossing cart (its `length`). */
const FOODCART_HALF_ACROSS = 1.15;
/** Drop over the 30 m ahead of a cart that counts as a downhill grade for it to roll down. */
const FOODCART_MIN_DROP = 0.3;

// Two or three carts per course, each at the top of a downhill grade. A cart never shares a 40 m window
// with a pedestrian crossing: the market's carts take the place of any crossing that close, since the
// fixed crossings would otherwise leave almost no room. Carts never sit on a ramp, pad, feature, the
// freight window or the bay approach.
function foodcarts(random: () => number, widthAt: (distance: number) => number, elevation: (distance: number) => number,
  blocked: Spans, shared: readonly Hazard[]) {
  const candidates: number[] = [];
  for (let distance = 232; distance <= 850; distance += 2) {
    if (elevation(distance) - elevation(distance + 30) < FOODCART_MIN_DROP) continue;
    if (overlaps(distance - 6, distance + 6, blocked)) continue;
    if (shared.some(hazard => hazard.kind !== 'pedestrian' && Math.abs(hazard.distance - distance) < (hazard.crossing ? 24 : 14))) continue;
    candidates.push(distance);
  }
  const wanted = 2 + Math.floor(random() * 2);
  const carts: Hazard[] = [];
  for (let attempt = 0; attempt < 40 && carts.length < wanted && candidates.length; attempt++) {
    const distance = candidates[Math.floor(random() * candidates.length)];
    if (carts.some(cart => Math.abs(cart.distance - distance) < 34)) continue;
    const side = random() < 0.5 ? -1 : 1;
    // The cart rolls from one curb to the other. A rider holding the centre line sees it pass FOODCART_PASS
    // clear on the far side, just outside close-call range. game.ts rolls it with the rider's distance, so speed
    // never changes that, and only steering toward the side it rolls to runs into it.
    const curb = widthAt(distance) - 1.2;
    const reach = (FOODCART_LEAD - FOODCART_DEPTH - 0.75) / ARC_SPEED;
    const progress = (curb + FOODCART_HALF_ACROSS + FOODCART_PASS) / (2 * curb);
    carts.push({ kind: 'foodcart', distance, offset: side * curb, crossing: -side * 2 * curb,
      crossingLead: FOODCART_LEAD, crossingDuration: reach / progress, width: FOODCART_DEPTH, length: FOODCART_HALF_ACROSS });
  }
  return carts.sort((a, b) => a.distance - b.distance);
}

/** Beach ball bounce: three arcs from the curb, each lower than the last. Heights in metres, times in seconds. */
export const BALL_BOUNCES = [2.2, 1.4, 0.8] as const;
const BALL_GRAVITY = 9.8;
const BALL_ARCS = BALL_BOUNCES.map(peak => 2 * Math.sqrt(2 * peak / BALL_GRAVITY));
/** Time for the ball to cross from one pavement to the other: the sum of its arcs. */
export const BALL_CROSSING = BALL_ARCS.reduce((sum, arc) => sum + arc, 0);
/** The ball only collides while its centre is below this height. Above it the rider passes underneath. */
export const BALL_CONTACT_HEIGHT = 1.1;
/** Radius of the drawn ball and its collision half extent. */
export const BALL_RADIUS = 0.45;
/** Sideways shove from a beach ball, in metres. */
export const BALL_PUSH = 1.5;
/** Distance before the ball at which it leaves the pavement. */
export const BALL_LEAD = 62;
/** No ball within this many metres of any other crossing. */
const BALL_SPACING = 30;

/** Height of a beach ball's centre above the road at `age` seconds after it leaves the pavement. Rests after landing. */
export function beachBallHeight(age: number) {
  if (age <= 0) return BALL_RADIUS;
  let start = 0;
  for (let index = 0; index < BALL_ARCS.length; index++) {
    const arc = BALL_ARCS[index];
    if (age < start + arc) {
      const t = age - start;
      const rise = Math.sqrt(2 * BALL_GRAVITY * BALL_BOUNCES[index]);
      return BALL_RADIUS + Math.max(0, rise * t - BALL_GRAVITY * t * t / 2);
    }
    start += arc;
  }
  return BALL_RADIUS;
}

/** Sand drifts slow the scooter to this share of its speed on entry, over SAND_SLOW seconds. */
export const SAND_SPEED_SCALE = 0.8;
export const SAND_SLOW = 0.4;
/** Every sand patch leaves at least this much road clear beside it (half the 8 m road), so a clean line exists. */
const SAND_CLEAR = 3.6;

/** A sand patch on the road. `from` and `to` are lateral offsets (from < to). */
export interface SandDrift { start: number; end: number; from: number; to: number }

/** What the wheels roll on at `distance` and `offset`. Presentation and the sand slowdown both read it. */
export function surfaceAt(course: { sand: readonly SandDrift[] }, distance: number, offset: number): 'sand' | 'road' {
  return course.sand.some(patch => distance >= patch.start && distance < patch.end && offset >= patch.from && offset <= patch.to)
    ? 'sand' : 'road';
}

// Beach obstacles draw from their own seeded stream, so the shared course is unchanged. Balls cross on straight-ish
// road between features; sand lies on straights and never under ramps, landings, pads, the freight window or the bay.
function beachLayout(section: number, seed: number, widthAt: (distance: number) => number,
  center: (distance: number) => number, blocked: Spans, rampSpans: Spans, shared: readonly Hazard[]) {
  const random = makeRandom(mixSeed(seed, section + 0x3c6ef3a5));
  random();
  const crossings = shared.filter(hazard => hazard.crossing).map(hazard => hazard.distance);
  const candidates: number[] = [];
  for (let distance = 236; distance <= 850; distance += 2) {
    if (overlaps(distance - 8, distance + 8, [...blocked, ...rampSpans])) continue;
    if (crossings.some(at => Math.abs(at - distance) < BALL_SPACING)) continue;
    if (shared.some(hazard => !hazard.crossing && Math.abs(hazard.distance - distance) < 10)) continue;
    candidates.push(distance);
  }
  // Walk every candidate in a seeded order, so a course gets its two or three balls whenever the gaps allow.
  const shuffle = <T>(items: T[]) => {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  };
  const wanted = 2 + Math.floor(random() * 2);
  const balls: Hazard[] = [];
  for (const distance of shuffle(candidates)) {
    if (balls.length >= wanted) break;
    if (balls.some(ball => Math.abs(ball.distance - distance) < BALL_SPACING)) continue;
    const side = random() < 0.5 ? -1 : 1;
    // From pavement to pavement, so a ball at rest lies off the road.
    const reach = widthAt(distance) + 1.5;
    balls.push({ kind: 'beachball', distance, offset: side * reach, crossing: -side * 2 * reach,
      crossingLead: BALL_LEAD, crossingDuration: BALL_CROSSING, width: BALL_RADIUS, length: BALL_RADIUS });
  }
  // Landing zones: no ramp in the shared set throws the rider more than about 45 m past its lip.
  const landings = rampSpans.map(span => ({ start: span.start, end: span.end + 45 }));
  const sand: SandDrift[] = [];
  const wantedSand = 2 + Math.floor(random() * 2);
  const starts = shuffle(Array.from({ length: (850 - 26 - 236) / 2 + 1 }, (_, i) => 236 + i * 2));
  for (const start of starts) {
    if (sand.length >= wantedSand) break;
    const end = start + Math.round(14 + random() * 12);
    if (overlaps(start - 6, end + 6, [...blocked, ...landings, ...sand])) continue;
    // Straights only: the centre line bends less than a metre across the patch.
    const mid = (start + end) / 2;
    if (Math.abs(center(end) - 2 * center(mid) + center(start)) > 0.8) continue;
    const half = Math.min(widthAt(start), widthAt(end)) - 0.55;
    const lanes = random() < 0.5 ? 1 : 2;
    const width = Math.min(lanes === 1 ? 3.6 : 6.8, 2 * half - SAND_CLEAR);
    const side = random() < 0.5 ? -1 : 1;
    const outer = side * half;
    const inner = outer - side * width;
    sand.push({ start: Math.round(start), end: Math.round(end), from: Math.min(outer, inner), to: Math.max(outer, inner) });
  }
  return { balls: balls.sort((a, b) => a.distance - b.distance), sand: sand.sort((a, b) => a.start - b.start) };
}

/** Length of each end of a kerb stretch. Long enough that a rider hugging the curb can steer off as it narrows. */
export const KERB_TAPER = 18;

/** How far stall fronts narrow the road at `distance`, per side. The renderer draws the same curve. */
export function kerbNarrowing(kerbs: Spans, distance: number) {
  return kerbs.reduce((width, kerb) =>
    width + KERB_NARROWING * (smooth(kerb.start, kerb.start + KERB_TAPER, distance) - smooth(kerb.end - KERB_TAPER, kerb.end, distance)), 0);
}

/** Slice Trail (plans/SLICE_TRAIL_PLAN.md). The ramp is fixed against the trail's `start`; the slices follow the road. */
export const SLICE_LIP = 28;
export const SLICE_LANDING = 62;
/** The earliest start a rider boosted to 56 m/s from the other side of the road can still reach the ramp from. */
export const SLICE_MIN_START = 9;
/** Ranges the five slices are drawn from: the first after the touchdown, then each after the one before. */
export const SLICE_FIRST_GAP = { min: 24, max: 34 } as const;
export const SLICE_GAP = { min: 16, max: 34 } as const;
/** Largest sideways step between slices, in metres and per metre of road, so a boosted rider can make it. */
export const SLICE_STEP = 3.5;
/** A gap this long or longer goes round whatever is in it: the rider takes their own line and has this much road,
 * clear for the last SLICE_RECOVER metres, to get to the next slice. */
export const SLICE_SKIP = 55;
/** No slice sits closer than this before the mega event or a structure, or sooner than SLICE_RECOVER after it. */
export const SLICE_LEAD = 15;
export const SLICE_RECOVER = 30;
export const SLICE_SLOPE = 0.17;
export const SLICE_MAX_OFFSET = 5.5;
export const SLICE_EDGE = 1.2;
/** A slice is collected within this far sideways and with the wheels below this height. */
export const SLICE_REACH = 1.1;
export const SLICE_HEIGHT = 1.5;
/** The ramp sits off the center line, where a rider who is not after it does not meet it by default. */
export const SLICE_RAMP_HALF_WIDTH = 1.8;
export const SLICE_RAMP_OFFSET = { min: 2.4, max: 4.5 } as const;
/** Takeoff velocity of the slice ramp. The flight follows rider distance, so it lands at SLICE_LANDING at any speed. */
const SLICE_RISE = 1.8;
const SLICE_FLIGHT = (SLICE_LANDING - SLICE_LIP) / ARC_SPEED;
export const SLICE_KICK = 20 * (SLICE_FLIGHT + STEP) / 2 - SLICE_RISE / SLICE_FLIGHT;
/** Room left beyond the rider's half width between the line through the slices and anything solid. */
const SLICE_CLEARANCE = 0.35;
/** After the fifth slice the road stays rideable this far. */
const SLICE_EXIT = 30;

export interface SliceTrail {
  /** `ramp.lip - SLICE_LIP`. */
  start: number;
  /** Just past the fifth slice. */
  end: number;
  /** The SLICE RAMP, also in `Course.ramps`. */
  ramp: Ramp;
  /** In collection order. `offset` is from the road center, like a hazard's. */
  slices: readonly { distance: number; offset: number }[];
}

let sliceMode: 'force' | 'off' | undefined;
/** Testing aid for `?slices=`: 'off' puts a trail on no course. Every course with room gets one anyway, so 'force'
 * changes nothing. Call with nothing to restore the default. */
export function setSliceTrails(mode?: 'force' | 'off') {
  sliceMode = mode;
  recentTrails.clear();
}

/** The last few searches. The simulation and the renderer each build a delivery's course, inside a frame. */
const recentTrails = new Map<string, SliceTrail | undefined>();

/** `makeSliceTrail`, searched once per road. The key names everything the road comes from. */
function sliceTrailFor(key: string, section: number, seed: number, road: Omit<TrailRoad, 'at'>) {
  if (recentTrails.has(key)) return recentTrails.get(key);
  const trail = makeSliceTrail(section, seed, road);
  if (recentTrails.size >= 8) recentTrails.delete(recentTrails.keys().next().value!);
  recentTrails.set(key, trail);
  return trail;
}

/** What a trail has to fit around. It is read, never changed. */
interface TrailRoad {
  /** Stretches a trail stays out of: the mega event and the structures with their own lines. */
  blocked: Spans;
  ramps: readonly Ramp[];
  pads: readonly { distance: number; offset: number; width: number }[];
  hazards: readonly Hazard[];
  sand: readonly SandDrift[];
  widthAt: (distance: number) => number;
  /** `blockedRoad` over the rest. */
  at: (distance: number) => number[];
}

/** Adds the sideways band, as a pair of limits, in which a rider at `distance` can meet this hazard. Crossing
 * traffic moves with the rider's arrival, so every speed from cruising to fully boosted counts. */
function addBands(bands: number[], hazard: Hazard, distance: number) {
  const half = hazard.crossing ? hazard.length : hazard.width;
  const depth = hazard.crossing ? hazard.width : hazard.length;
  if (Math.abs(distance - hazard.distance) > depth + 0.75) return;
  const reach = half + 0.52 + SLICE_CLEARANCE;
  if (!hazard.crossing) {
    bands.push(hazard.offset - reach, hazard.offset + reach);
    return;
  }
  const run = (hazard.crossingLead ?? 70) - (hazard.distance - distance);
  for (const speed of [30, 36, 42, 48, 56]) {
    const offset = hazardOffset(hazard, Math.max(0, run) / (hazard.kind === 'foodcart' ? ARC_SPEED : speed));
    bands.push(offset - reach, offset + reach);
  }
}

/** Where a rider on the ground cannot be, at each half metre: the sideways limit, then the bands taken by hazards and
 * sand. The search asks about the same few hundred places thousands of times, so each is worked out once. */
function blockedRoad(road: Omit<TrailRoad, 'at'>) {
  const cache = new Array<number[] | undefined>(2 * TRACK_END).fill(undefined);
  return (distance: number) => cache[distance * 2] ??= (() => {
    const bands = [road.widthAt(distance) - 0.9];
    for (const hazard of road.hazards) addBands(bands, hazard, distance);
    for (const patch of road.sand) {
      if (distance >= patch.start && distance <= patch.end) bands.push(patch.from - 0.3, patch.to + 0.3);
    }
    return bands;
  })();
}

/** Whether the straight line between two points stays on the road, out of sand and everything solid and off other
 * ramps, so the rider on it stays on the ground. Both ends are whole or half metres. */
function clearLine(road: TrailRoad, from: number, fromOffset: number, to: number, toOffset: number) {
  const slope = (toOffset - fromOffset) / (to - from);
  for (const ramp of road.ramps) {
    if (ramp.lip > from && ramp.lip <= to
      && Math.abs(fromOffset + slope * (ramp.lip - from) - ramp.offset) <= ramp.halfWidth + 0.55) return false;
  }
  // A coarse pass first: most lines that fail do so over a long stretch, and the order does not change the answer.
  for (const step of [4, 0.5]) {
    for (let distance = from; ; distance = Math.min(to, distance + step)) {
      const offset = fromOffset + (toOffset - fromOffset) * (distance - from) / (to - from);
      const bands = road.at(distance);
      if (Math.abs(offset) > bands[0]) return false;
      for (let i = 1; i < bands.length; i += 2) if (offset > bands[i] && offset < bands[i + 1]) return false;
      if (distance === to) break;
    }
  }
  return true;
}

/** Whether some straight path, level or slanted, passes within reach of every slice. */
function straightLineTakesAll(slices: SliceTrail['slices']) {
  let low = -Infinity;
  let high = Infinity;
  for (let i = 0; i < slices.length; i++) {
    for (let j = i + 1; j < slices.length; j++) {
      const run = slices[j].distance - slices[i].distance;
      low = Math.max(low, (slices[j].offset - slices[i].offset - 2 * SLICE_REACH - 0.2) / run);
      high = Math.min(high, (slices[j].offset - slices[i].offset + 2 * SLICE_REACH + 0.2) / run);
    }
  }
  return low <= high;
}

/** Whether the straight line to a slice crosses a ramp whose jump, even boosted, carries over that slice. */
function fliesOver(road: TrailRoad, from: number, fromOffset: number, to: number, toOffset: number) {
  return road.ramps.some(ramp => {
    if (ramp.lip <= from || ramp.lip > to) return false;
    const offset = fromOffset + (toOffset - fromOffset) * (ramp.lip - from) / (to - from);
    return ramp.lip + flight(ramp, 56) >= to && Math.abs(offset - ramp.offset) <= ramp.halfWidth + 0.55;
  });
}

/** Five slices a rider can collect in one run from the touchdown, or nothing. Close ones sit along a line that is
 * clear to ride. Where the road has no such line, the next one waits beyond it. */
function sliceLine(random: () => number, road: TrailRoad, landing: number, rampOffset: number) {
  let tries = 150;
  const zones = road.blocked.map(zone => ({ start: zone.start - SLICE_LEAD, end: zone.end + SLICE_RECOVER }));
  const extend = (slices: { distance: number; offset: number }[]): typeof slices | undefined => {
    const last = slices.at(-1) ?? { distance: landing, offset: rampOffset };
    if (slices.length === 5) {
      const after = last.distance + SLICE_EXIT;
      return !straightLineTakesAll(slices)
        && [0, -3, 3].some(move => clearLine(road, last.distance, last.offset, after, last.offset + move))
        ? slices : undefined;
    }
    const gaps = slices.length ? SLICE_GAP : SLICE_FIRST_GAP;
    for (let attempt = 0; attempt < 7 && tries > 0; attempt++) {
      tries--;
      let distance = Math.round(last.distance + gaps.min + random() * (gaps.max - gaps.min));
      // The last attempts go round, for road that has no line through it.
      if (slices.length && attempt > 2) distance = Math.round(last.distance + SLICE_SKIP + random() * 40);
      // Out of anything the slice would sit in; a gap across one is long enough to go round it. Only moves forward.
      for (;;) {
        const inside = zones.find(zone => distance > zone.start && distance < zone.end);
        if (inside) distance = Math.ceil(inside.end + random() * 20);
        else if (distance - last.distance < SLICE_SKIP
          && zones.some(zone => zone.start >= last.distance && zone.end <= distance)) distance = last.distance + SLICE_SKIP;
        else break;
      }
      if (distance + 10 > EVENT_END) continue;
      const skip = distance - last.distance >= SLICE_SKIP;
      // The first slice is seen from the air, so it always has a clear line from the touchdown.
      if (skip && !slices.length) continue;
      const limit = Math.min(SLICE_MAX_OFFSET, road.widthAt(distance) - SLICE_EDGE);
      const most = Math.min(SLICE_STEP, SLICE_SLOPE * (distance - last.distance));
      const offset = skip ? (random() * 2 - 1) * limit : last.offset + (random() * 2 - 1) * most;
      if (Math.abs(offset) > limit) continue;
      if (skip ? fliesOver(road, last.distance, last.offset, distance, offset)
        || !clearLine(road, last.distance, last.offset, last.distance + 12, last.offset)
        || !clearLine(road, distance - SLICE_RECOVER, offset, distance, offset)
        : !clearLine(road, last.distance, last.offset, distance, offset)) continue;
      const found = extend([...slices, { distance, offset }]);
      if (found) return found;
    }
  };
  return extend([]);
}

/** How far a jump off this ramp carries at `speed`; above cruising it is a boosted takeoff. */
function flight(ramp: Ramp, speed: number) {
  if (ramp.landing !== undefined) return ramp.landing - ramp.lip;
  const velocity = ramp.kick * (speed > TOP_SPEED ? 1.22 : 1);
  return speed * (velocity + Math.sqrt(velocity ** 2 + 40 * ramp.rise)) / 20;
}

/** Whether the ramp can stand at this start without taking anything from the road: no other ramp or pad under it or
 * its flight, and no earlier ramp whose ordinary jump carries over it. */
function rampRoom(road: TrailRoad, start: number) {
  const lip = start + SLICE_LIP;
  const landing = start + SLICE_LANDING;
  return !overlaps(start, landing + 10, road.blocked)
    // One right beside the slice ramp is handled by keeping the two apart sideways.
    && road.ramps.every(ramp => ramp.lip > lip - 12 || ramp.lip + flight(ramp, ARC_SPEED) <= lip - 10)
    && road.hazards.every(hazard => !hazard.crossing || hazard.distance < lip - 16 || hazard.distance > landing + 8);
}

/** A rider who does not want the ramp, or drives over it by accident, is not put into anything by it: nothing on the
 * deck and nothing where the jump comes down, even steering in the air. */
function rampClear(road: TrailRoad, lip: number, landing: number, offset: number) {
  const { length, halfWidth } = { length: 10, halfWidth: SLICE_RAMP_HALF_WIDTH };
  return road.widthAt(lip) - Math.abs(offset) >= halfWidth + 0.2 && road.widthAt(lip - length) - Math.abs(offset) >= halfWidth
    && road.sand.every(patch => patch.end < lip - length || patch.start > lip
      || patch.to < offset - halfWidth || patch.from > offset + halfWidth)
    && road.hazards.every(hazard => {
      const aside = Math.abs(hazard.offset - offset) - hazard.width;
      // The deck, and the first metres of the jump while it is still low.
      if (hazard.distance >= lip - length - 10 && hazard.distance - hazard.length <= lip + 6) return aside >= halfWidth + 0.6;
      return hazard.distance < landing - 12 || hazard.distance > landing + 14 || aside >= 2;
    })
    // A ramp or pad the flight passes over is well to the side, so nobody loses it by way of this ramp.
    && road.ramps.every(ramp => ramp.lip <= lip - 12 || ramp.lip - ramp.length >= landing + 5
      || Math.abs(ramp.offset - offset) > ramp.halfWidth + halfWidth + 0.8)
    && road.pads.every(pad => pad.distance < lip - 14 || pad.distance > landing + 7
      || Math.abs(pad.offset - offset) > pad.width + halfWidth + 0.8)
    && clearLine(road, Math.max(0, lip - 30), offset, lip - 0.5, offset);
}

/** The trail for a finished course, or nothing: its own seeded stream tries starts and lines until one fits around
 * what is there, which happens on a little under half of courses. */
function makeSliceTrail(section: number, seed: number, course: Omit<TrailRoad, 'at'>): SliceTrail | undefined {
  const random = makeRandom(mixSeed(seed, section + 0x736c6963));
  random();
  random();
  const widths = new Array<number | undefined>(TRACK_END).fill(undefined);
  const measured = { ...course, widthAt: (distance: number) => widths[distance] ??= course.widthAt(distance) };
  // The half-metre samples of a line need the exact width between whole metres.
  const road = { ...measured, at: blockedRoad(course) };
  const starts: number[] = [];
  for (let start = SLICE_MIN_START; start + SLICE_LANDING + 80 <= EVENT_END; start++) {
    if (rampRoom(road, start)) starts.push(start);
  }
  for (let attempt = 0; attempt < 150 && starts.length; attempt++) {
    const [start] = starts.splice(Math.floor(random() * starts.length), 1);
    const lip = start + SLICE_LIP;
    const landing = start + SLICE_LANDING;
    for (const side of random() < 0.5 ? [-1, 1, -1, 1] : [1, -1, 1, -1]) {
      const offset = side * (SLICE_RAMP_OFFSET.min + random() * (SLICE_RAMP_OFFSET.max - SLICE_RAMP_OFFSET.min));
      if (!rampClear(road, lip, landing, offset)) continue;
      const slices = sliceLine(random, road, landing, offset);
      if (slices) {
        return {
          start, end: slices[4].distance + 10, slices,
          ramp: { lip, offset, halfWidth: SLICE_RAMP_HALF_WIDTH, length: 10, rise: SLICE_RISE, kick: SLICE_KICK,
            landing, slices: true },
        };
      }
    }
  }
}

/** Mystery Box (plans/MYSTERY_BOX_PLAN.md). It is taken within this far sideways and with the wheels below this height. */
export const MYSTERY_REACH = 1.2;
export const MYSTERY_HEIGHT = SLICE_HEIGHT;
/** The stretch of road a box can stand on: past the start, and well before the bay approach. */
export const MYSTERY_WINDOW = { start: 80, end: 850 } as const;
/** A box stands this far from the road centre or further, off the line a rider holds by default. */
export const MYSTERY_MIN_OFFSET = 2.4;
/** And no further than this, which keeps it on the main road beside the market alley. */
const MYSTERY_MAX_OFFSET = 6.5;
const MYSTERY_EVENT_GAP = 10;
/** The box's lane is clear this far before it and after it. */
export const MYSTERY_LEAD = 18;
export const MYSTERY_EXIT = 22;

let spotsOff = false;
/** Testing aid: leave the box spot off courses, to show that placing it changes nothing else. */
export function setMysterySpots(on = true) {
  spotsOff = !on;
}

interface SpotRoad extends Omit<TrailRoad, 'at'> {
  slices: SliceTrail['slices'];
  /** The open lane at the last freight obstacle. A box far across the road from it needs more room after it. */
  exit?: { distance: number; offset: number };
}

/** Where this course's box would stand, from its own seeded stream: beside a standing hazard where one has a fair
 * side, else on open road, else nowhere. Whether a box is there at all is decided outside the course. */
function mysterySpot(section: number, seed: number, road: SpotRoad) {
  const random = makeRandom(mixSeed(seed, section + 0x6d797374));
  random();
  random();
  const at = blockedRoad(road);
  const fair = (distance: number, offset: number, traffic: number) => {
    const aside = Math.abs(offset);
    if (distance < MYSTERY_WINDOW.start || distance > MYSTERY_WINDOW.end || aside < MYSTERY_MIN_OFFSET
      || aside > Math.min(MYSTERY_MAX_OFFSET, road.widthAt(distance) - 1.2)) return false;
    if (overlaps(distance, distance, road.blocked)) return false;
    const { exit } = road;
    if (exit && distance > exit.distance && distance < exit.distance + 60 && Math.abs(offset - exit.offset) > 6) return false;
    if (road.hazards.some(hazard => hazard.crossing && Math.abs(hazard.distance - distance) < traffic)) return false;
    if (road.pads.some(pad => Math.abs(pad.distance - distance) < 14)) return false;
    if (road.slices.some(slice => Math.abs(slice.distance - distance) < 12)) return false;
    // Never on a ramp, nor in the lane its jump carries over.
    if (road.ramps.some(ramp => distance > ramp.lip - ramp.length - 12 && distance < ramp.lip + flight(ramp, 56) + 10
      && (Math.abs(offset - ramp.offset) < ramp.halfWidth + MYSTERY_REACH + 1.2
        || (distance > ramp.lip - ramp.length - 4 && distance < ramp.lip + 4)))) return false;
    for (let d = distance - MYSTERY_LEAD; d <= distance + MYSTERY_EXIT; d += 0.5) {
      const bands = at(d);
      if (aside > bands[0]) return false;
      for (let i = 1; i < bands.length; i += 2) if (offset > bands[i] && offset < bands[i + 1]) return false;
    }
    return true;
  };
  const pick = (spots: readonly { distance: number; offset: number }[], traffic = 24) => {
    const left = [...spots];
    while (left.length) {
      const [spot] = left.splice(Math.floor(random() * left.length), 1);
      if (fair(spot.distance, spot.offset, traffic)) return spot;
    }
  };
  const beside = road.hazards.filter(hazard => !hazard.crossing).flatMap(hazard => [-1, 1].flatMap(side => {
    const offset = hazard.offset + side * (hazard.width + 1.7);
    return [-2, 0, 2].map(along => ({ distance: Math.round(hazard.distance) + along, offset }));
  }));
  const open = Array.from({ length: (MYSTERY_WINDOW.end - MYSTERY_WINDOW.start) / 5 + 1 }, (_, i) =>
    [-5, -3.5, -2.5, 2.5, 3.5, 5].map(offset => ({ distance: MYSTERY_WINDOW.start + i * 5, offset }))).flat();
  // A crowded night market has no quiet stretch: there a cart may cross close by, and the lane check still holds.
  return pick(beside) ?? pick(open) ?? pick(open, 6);
}

/** Everything the road's width, curve and hills are computed from. */
export interface RoadShape {
  turns: Profile;
  grades: Profile;
  bendScale: number;
  gradeScale: number;
}

/** The road of a course. `course.kerbs` is read on each call, so it may still be replaced while a course is built. */
export function roadShape(course: { shape: RoadShape; kerbs: Spans; features: readonly RoadFeature[]; alley?: object }) {
  return {
    roadWidth: (distance: number) => roadWidth(distance, Boolean(course.alley)) - kerbNarrowing(course.kerbs, distance)
      + course.features.reduce((width, feature) => {
        const extra = feature.kind === 'court' ? 5.5 : feature.kind === 'underpass' ? 4.5 : 0;
        return width + extra * (smooth(feature.start, feature.start + 17, distance) - smooth(feature.end - 18, feature.end, distance));
      }, 0),
    center: (distance: number) => course.shape.bendScale * sampleProfile(course.shape.turns, distance),
    elevation: (distance: number) => course.shape.gradeScale * sampleProfile(course.shape.grades, distance),
  };
}

let recordedCourses: ((section: number, seed: number) => Course | undefined) | undefined;
/** Testing aid: `makeCourse` returns a recorded course where `source` has one. Call with nothing to restore. */
export function setCourseSource(source?: typeof recordedCourses) {
  recordedCourses = source;
}

export function makeCourse(section: number, seed = 0, districtId: DistrictId = districtFor(section, seed), forcedEvent?: MegaEvent, forcedStart = forcedEventStart): CourseData {
  return recordedCourses?.(section, seed) ?? generateCourse(section, seed, districtId, forcedEvent, forcedStart);
}

function generateCourse(section: number, seed: number, districtId: DistrictId, forcedEvent?: MegaEvent, forcedStart?: number) {
  const district = districtById(districtId);
  const market = districtId === 'night-market';
  const beach = districtId === 'beach-boulevard';
  const deliveryOffset = section % 2 === 0 ? 4 : -4;
  const side = Math.sign(deliveryOffset);
  const random = makeRandom(seed ^ Math.imul(section + 1, 0x9e3779b1) ^ 0x85ebca6b);
  const pick = <T>(choices: readonly T[]) => choices[Math.floor(random() * choices.length)];
  const sections = {
    opening: pick(sectionVariants.opening),
    approach: pick(sectionVariants.approach),
    market: pick(sectionVariants.market),
    junction: pick(sectionVariants.junction),
    crossing: pick(sectionVariants.crossing),
    late: pick(sectionVariants.late),
    finish: pick(sectionVariants.finish),
  };
  // The opening grade draws from its own seeded stream, so the shared picks and their order are unchanged.
  const openingRandom = makeRandom(mixSeed(seed, section + 0x67726164));
  openingRandom();
  const openingGrade = OPENING_GRADES[Math.floor(openingRandom() * OPENING_GRADES.length)];
  const profiles = Object.values(sections).map((variant) => roadProfiles[variant]);
  const turns = profiles.flatMap((profile) => profile.turns);
  const openingShape = profiles[0].grades;
  const grades: Profile = [
    ...(openingGrade === 'flat' ? []
      : openingGrade === 'descent' ? openingShape.map(([start, end, change]) => [start, end, -change] as const)
      : openingShape),
    ...profiles.slice(1).flatMap((profile) => profile.grades),
  ];
  const bendScale = 0.88 + random() * 0.24;
  const gradeScale = 0.86 + random() * 0.24;
  const approach = roadFeature(sections.approach, side);
  const finish = roadFeature(sections.finish, side);
  const features = [approach, finish].filter((feature) => feature !== undefined);
  const alley = sections.market === 'market-alley' ? { start: ALLEY_START, end: ALLEY_END } : undefined;
  let kerbs: Spans = [];
  const shape: RoadShape = { turns, grades, bendScale, gradeScale };
  // `road.kerbs` is filled in as the stalls are laid out.
  const road = { shape, features, alley, get kerbs() { return kerbs; } };
  const { roadWidth: widthAt, center, elevation } = roadShape(road);

  const streetPizzaRoll = random();
  const streetPizzaSide = streetPizzaRoll < 0.25 ? -1 : streetPizzaRoll < 0.5 ? 1 : 0;
  const earlyFork = streetFork({ ...ramps[1], lip: sections.opening === 'uphill-switchback' ? 158 : 184 }, streetPizzaSide);
  const marketRamp = ramps[4];
  const marketFork = sections.junction === 'pizza-fork'
    ? rampFork(marketRamp, { ...marketRamp, offset: -marketRamp.offset }, random() < 0.5 ? -1 : 1)
    : undefined;
  const split = sections.crossing === 'twin-vans' ? { ...vanRamp, offset: vanRamp.offset * side } : undefined;
  const roofDeck = sections.late === 'rooftop-chain' ? { ...rooftop, offset: rooftop.offset * side,
    ramp: { ...rooftop.ramp, offset: rooftop.ramp.offset * side } } : undefined;
  const delivery = sections.finish === 'bay-jump' ? { ...deliveryRamp, offset: deliveryRamp.offset * side } : undefined;
  const baseForks = [earlyFork, ...(marketFork ? [marketFork] : [])];
  const courseRamps = [
    sections.opening === 'uphill-switchback' ? ramps[0] : { ...ramps[0], lip: 65 },
    ...baseForks.flat(),
    ...(sections.approach === 'traffic-street' ? [ramps[2]] : []),
    ...(approach?.kind === 'drainage' || approach?.kind === 'underpass' ? [approach.ramp] : []),
    ...(alley ? [ramps[3]] : []),
    ...(split ? [split] : []),
    ...(roofDeck ? [ramps[6]] : []),
    ...(delivery ? [delivery] : []),
  ].sort((a, b) => a.lip - b.lip);

  const freight = freightEvent(section, seed, district.freight);
  // Everything above and below is built without knowing the event. The event is laid over it at the end,
  // clear of the structures that cannot lose their ramps or barriers. The freight obstacle is not one of them: an
  // event that reaches it takes its place.
  const event = forcedEvent ?? megaEvent(section, seed);
  const structures: Spans = [
    ...features.map(feature => ({ start: feature.start, end: feature.end + 8 })),
    ...(alley ? [{ start: ALLEY_START - 20, end: ALLEY_END + 20 }] : []),
    ...(sections.late === 'rooftop-chain' ? [{ start: rooftop.launch - 15, end: rooftop.end + 6 }] : []),
  ];
  const start = forcedStart ?? placeEvent(event, section, seed, structures, elevation);
  const truck = event === 'truck' ? makeTruckEvent(section, seed, start) : undefined;
  const collapse = event === 'collapse' ? makeCollapse(section, seed, start) : undefined;
  const flood = event === 'flood' ? makeFlood(section, seed, start) : undefined;
  const helicopter = event === 'helicopter' ? makeHelicopter(section, seed, start) : undefined;
  const bridge = event === 'bridge' ? makeBridge(section, seed, start) : undefined;
  const crane = event === 'wreckingBall' ? makeCrane(section, seed, start) : undefined;
  const train = event === 'train' ? makeTrain(section, seed, start) : undefined;
  let clouds: CloudEvent | undefined;
  if (event === 'clouds') {
    let { count } = cloudPlan(section, seed, structures);
    // A forced start past the planned count's room (`?eventAt=`, tests) takes fewer clouds if that makes it fit.
    if (forcedStart !== undefined) {
      let fits = count;
      while (fits > 3 && !cloudStarts(fits, structures).includes(start)) fits = (fits - 1) as CloudCount;
      if (cloudStarts(fits, structures).includes(start)) count = fits;
    }
    clouds = makeClouds(section, seed, start, count);
  }
  const eventSpan = eventSpanOf(truck, start, clouds && clouds.landing + CLOUD_RECOVERY - start);
  const overEvent = (from: number, to = from) => to >= eventSpan.start && from <= eventSpan.end;
  const rampUnderEvent = (ramp: Ramp) => overEvent(ramp.lip - ramp.length, ramp.landing ?? ramp.lip);
  const rampSpans = courseRamps.map(ramp => ({ start: ramp.lip - ramp.length - 10, end: (ramp.landing ?? ramp.lip) + 6 }));
  const roof = sections.late === 'rooftop-chain' ? { start: rooftop.launch - 15, end: rooftop.end + 6 } : undefined;
  const blocked: Spans = [
    ...features.map(feature => ({ start: feature.start - 10, end: feature.end + 8 })),
    ...pads.map(pad => ({ start: pad.distance - PAD_HALF_LENGTH - 4, end: pad.distance + PAD_HALF_LENGTH + 4 })),
    ...(freight ? [{ start: freight.warning - 8, end: freight.distance + 32 }] : []),
    ...(alley ? [{ start: ALLEY_START - 20, end: ALLEY_END + 20 }] : []),
    ...(roof ? [roof] : []),
    { start: 0, end: 230 }, { start: 860, end: TRACK_END },
  ];
  const kerbBlocked = blocked.filter(span => span.start > 0);
  const layout = market ? marketLayout(section, seed, kerbBlocked, rampSpans) : undefined;
  kerbs = layout?.kerbs ?? [];

  const lane = (distance: number, offset: number) => {
    const sign = random() < 0.5 ? -1 : 1;
    return clamp(offset * sign + (random() - 0.5) * 2, -widthAt(distance) + 1.5, widthAt(distance) - 1.5);
  };
  const vans = split ? vanPair(split.lip, side) : [];
  // The twin-van ramp and both vans stay or go together.
  const vansCleared = split !== undefined && overEvent(split.lip - split.length, split.lip + 47);
  const courseHazards = hazards.flatMap((hazard) => {
    if (hazard.distance === 622 && split) return vans;
    const distance = hazard.distance === 514 && marketFork ? marketRamp.lip + 22 : hazard.distance + (random() - 0.5) * 12;
    if (features.some((feature) => {
      const lead = feature.kind === 'drainage' ? feature.ramp.length + 5 : 9;
      const exit = feature.kind === 'drainage' ? 20 : 6;
      return distance >= feature.start - lead && distance <= feature.end + exit;
    })) return [];
    if (split && distance >= split.lip - 36 && distance <= split.lip + 47) return [];
    const rampsNearby = courseRamps.filter((ramp) => distance >= ramp.lip - ramp.length - 10 && distance <= ramp.lip + 3);
    if (hazard.crossing) {
      if (rampsNearby.length) return [];
      const direction = random() < 0.5 ? -1 : 1;
      return [{ ...hazard, distance, offset: direction * hazard.offset, crossing: direction * hazard.crossing }];
    }
    const offset = alley && inAlley(distance, hazard.offset) ? hazard.offset : lane(distance, hazard.offset);
    if (rampsNearby.some((ramp) => Math.abs(ramp.offset - offset) < ramp.halfWidth + hazard.width + 0.6)) return [];
    return [{ ...hazard, distance, offset }];
  });
  if (approach?.kind === 'roadworks') courseHazards.push(...approach.barricades);
  if (approach?.kind === 'underpass') courseHazards.push(...approach.piers);
  if (finish?.kind === 'court') courseHazards.push(finish.island);

  if (layout) {
    const carts = foodcarts(layout.random, widthAt, elevation, [...blocked, ...rampSpans], courseHazards);
    const crowded = (hazard: Hazard) => hazard.kind === 'pedestrian' && carts.some(cart => Math.abs(cart.distance - hazard.distance) < 40);
    courseHazards.splice(0, courseHazards.length, ...courseHazards.filter(hazard => !crowded(hazard)), ...carts);
  }
  // The beach keeps every shared hazard and adds balls in the gaps between crossings.
  const beachSet = beach ? beachLayout(section, seed, widthAt, center,
    blocked, rampSpans, courseHazards) : undefined;
  if (beachSet) courseHazards.push(...beachSet.balls);
  const traffic = freight ? courseHazards.filter(h => h.distance < freight.warning - 8 || h.distance > freight.distance + 32) : courseHazards;
  const coursePads = pads.filter((pad) => pad.offset < 8 || alley)
    .filter((pad) => !features.some((feature) => pad.distance >= feature.start && pad.distance <= feature.end))
    .map((pad) => ({
      ...pad,
      offset: pad.offset > 8 ? pad.offset
        : pad.distance === 587 && split ? Math.abs(pad.offset) * side : lane(pad.distance, pad.offset),
    }));
  // Lay the event over the finished course: clear its stretch, then add its own ramp and cars.
  kerbs = kerbs.filter(kerb => !overEvent(kerb.start, kerb.end));
  const cleared = (ramp: Ramp) => rampUnderEvent(ramp) || (ramp === split && vansCleared);
  // The cloud ramp reaches both road edges at its lip, so nobody can steer past it.
  if (clouds) clouds.ramp.halfWidth = widthAt(clouds.ramp.lip);
  const eventRamp = collapse?.ramp ?? bridge?.ramp ?? truck?.ramp ?? train?.ramp ?? clouds?.ramp;
  const placedRamps = [...courseRamps.filter(ramp => !cleared(ramp)), ...(eventRamp ? [eventRamp] : [])]
    .sort((a, b) => a.lip - b.lip);
  const rampForks = baseForks.filter(fork => !fork.some(rampUnderEvent));
  // A truck is measured from its warning, so the two alerts never share the road.
  const warnedFrom = truck ? truck.ramp.lip - TRUCK_LEAD : eventSpan.start;
  const freightReplaced = freight !== undefined
    && freight.distance + 32 >= warnedFrom && freight.warning - 8 <= eventSpan.end;
  const placedPads = coursePads.filter(pad => !overEvent(pad.distance - PAD_HALF_LENGTH, pad.distance + PAD_HALF_LENGTH));
  // Only standing wipeouts can wall off a pad: moving hazards are warned and clear the lane, and crates smash.
  const blocksPad = (hazard: Hazard) => !hazard.crossing && hazard.kind !== 'crates' && placedPads.some(pad =>
    hazard.distance + hazard.length >= pad.distance - PAD_CLEAR_LEAD
    && hazard.distance - hazard.length <= pad.distance + PAD_CLEAR_EXIT
    && Math.abs(hazard.offset - pad.offset) < pad.width + hazard.width + 0.52);
  // The slice trail is fitted into the finished course. It adds its ramp and slices and takes nothing away.
  const placedFreight = freightReplaced ? undefined : freight;
  const courseSand = (beachSet?.sand ?? []).filter(span => !overEvent(span.start, span.end));
  const placedHazards = [...traffic.filter(h => !overEvent(h.distance) && !(vansCleared && (vans as readonly unknown[]).includes(h)) && !blocksPad(h)), ...(truck?.cars ?? [])];
  const trail = sliceTrailFor(`${section}/${seed}/${districtId}/${event}/${eventSpan.start}/${eventSpan.end}`, section, seed, {
    blocked: [
      { start: warnedFrom, end: eventSpan.end },
      ...features.map(feature => ({ start: feature.start - 10, end: feature.end + 8 })),
      ...(roof ? [roof] : []),
      ...(placedFreight ? [{ start: placedFreight.warning - 8, end: placedFreight.distance + 32 }] : []),
    ],
    ramps: placedRamps, pads: placedPads, hazards: placedHazards, sand: courseSand, widthAt,
  });
  const sliceTrail = sliceMode === 'off' ? undefined : trail;
  // Placed last, on the finished course. It keeps clear of the trail even with trails off, so it never moves.
  const mystery = spotsOff ? undefined : mysterySpot(section, seed, {
    ramps: trail ? [...placedRamps, trail.ramp] : placedRamps, pads: placedPads, hazards: placedHazards, sand: courseSand,
    slices: trail?.slices ?? [], widthAt,
    blocked: [
      { start: warnedFrom - MYSTERY_EVENT_GAP, end: eventSpan.end + MYSTERY_EVENT_GAP },
      ...features.map(feature => ({ start: feature.start - 10, end: feature.end + 10 })),
      ...(roof ? [roof] : []),
      ...(placedFreight ? [{ start: placedFreight.warning - 8, end: placedFreight.distance + 32 }] : []),
    ],
    exit: placedFreight?.lanes.at(-1),
  });
  return {
    ...(mystery ? { mystery } : {}),
    district: district.name, districtId, freight: placedFreight, kerbs, sand: courseSand,
    eventSpan, section, seed, sections, openingGrade, event, truck, collapse, flood, helicopter, bridge, crane, train, clouds, deliveryOffset, features, approach, finish, alley,
    sliceTrail,
    roadWidth: widthAt,
    shape,
    center,
    elevation,
    hazards: placedHazards,
    ramps: sliceTrail ? [...placedRamps, sliceTrail.ramp].sort((a, b) => a.lip - b.lip) : placedRamps,
    rampForks,
    pads: placedPads,
    rooftop: roofDeck,
    jumps: { vans: split && !cleared(split) ? split.lip : undefined,
      delivery: delivery && !rampUnderEvent(delivery) ? delivery : undefined },
  };
}

export type Course = ReturnType<typeof generateCourse>;
type CourseData = Course;

export function underpassDeck(course: Course, distance: number, offset: number) {
  const feature = course.approach;
  return feature?.kind === 'underpass' ? rampSurface(distance, offset, [feature.ramp]) : 0;
}
