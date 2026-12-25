import { prepareOrder, meetsOrder, type OrderId } from './orders.ts';
import {
  freightPose, freightContact, freightGap, freightReach, busFrame, FOODCART_TOP, clamp, beachBallHeight, BALL_CONTACT_HEIGHT, BALL_PUSH,
  SAND_SLOW, SAND_SPEED_SCALE, surfaceAt, BAY_MISS_DISTANCE, DELIVERY_STOP_LIMIT, BAY_SCORE_END, BAY_SCORE_START, DELIVERY_HALF_WIDTH, hazardOffset, inAlley, makeCourse, PAD_HALF_LENGTH, rooftopHeight, STEP,
  FRACTURE_LEAD, TREMOR_LEAD, TRACK_END, TRUCK_CAB_HEIGHT, TRUCK_CARGO_FRONT, TRUCK_HALF_LENGTH, TRUCK_HEIGHT, TRUCK_LEAD, ARC_SPEED, TOP_SPEED, TRUCK_JUMP_GRAVITY,
  truckDistance, truckPitch, underpassDeck, floodDeck, helicopterPose, HELI_DROP, FLOOD_SPEED, FLOOD_DEPTH_CLEARANCE, onBridgeDeck, overBridgeWater,
  craneBall, CRANE_APPROACH, CRANE_RETURN, CRANE_RIDER_HALF, CRANE_RIDER_TOP, trainCars, TRAIN_CARS, SLICE_HEIGHT, SLICE_REACH, cloudPath, CLOUD_GRAVITY,
  MYSTERY_HEIGHT, MYSTERY_REACH,
} from './stage.ts';
import type { Course, Ramp } from './stage.ts';

export const LIMIT = 32;
const MIN_LIMIT = 29;
export { TOP_SPEED };
/** Every turbo source runs at this speed in m/s: 173 km/h. What was done only decides how long it lasts. */
export const TURBO_SPEED = 48;
/** Super Turbo: 202 km/h, from the moment SUPER_TIME seconds are stacked until the turbo runs out. */
export const SUPER_SPEED = 56;
export const SUPER_TIME = 5;
/** Every addition jumps a slower scooter to at least this speed. */
export const TURBO_KICK = 38;
// Delivery beat, in seconds since the delivery phase started (run.deliveryTime). The camera sweep, the tally, the
// HUD, the atmosphere and the browser tests all read these. Timeline: brake to a stop by about 0.7 s, throw at
// 0.4 s, catch at 0.9 s (the tally starts with it), tally done at 2.1 s, control back at 2.8 s.
export const BEAT_THROW = 0.4;
export const BEAT_CATCH = 0.9;
export const BEAT_TALLY_START = 0.9;
export const BEAT_TALLY_END = 2.1;
/** Steering at or after this time snaps the tally to its final value; the score is unchanged. */
export const BEAT_SKIP_MIN = 0.8;
export const BEAT_SWEEP_IN = 0.9;
export const BEAT_SWEEP_OUT = 0.8;
/** Steering magnitude that counts as a deliberate skip, so a resting stick or drift does not skip. */
export const BEAT_SKIP_STEER = 0.3;
export const BEAT_END = 2.8;
/** Length of the delivery phase: control returns when deliveryTime reaches this, after the tally has finished
 * (owner decision 2026-12-18). */
export const DELIVERY_CUT = BEAT_END;
export const MISSED_DELIVERY_PENALTY = 6;
export const WIPEOUT_PENALTY = 2;
export const ROOFTOP_POINTS = 250;
export const PIZZA_CATCH_POINTS = 200;
export const BRIDGE_CLEAR_POINTS = 300;
export const TRAIN_CLEAR_POINTS = 300;
export const CLOUD_CLEAR_POINTS = 300;
/** Flat points for each cloud landed on. It refreshes the streak timer without raising the streak. */
export const CLOUD_HOP_POINTS = 50;
/** Metres past the event start where Cloud Hop is announced. */
const CLOUD_WARNING = 5;
/** Seconds a train hit holds the rider short of the rails, so the gate, the crash and the train are seen. */
export const TRAIN_BEAT = 0.6;
const GRAVITY = 20;
const DELIVERY_POINTS = 500;
const POINTS_PER_SECOND = 25;

export function deliveryLimit(section: number) {
  return Math.max(MIN_LIMIT, LIMIT - section);
}

export function deliverySecondsLeft(run: Run) {
  return Math.max(0, deliveryLimit(run.section) - run.elapsed);
}

export function deliveryTally(run: Run) {
  const seconds = Math.floor(deliverySecondsLeft(run));
  const timePoints = seconds * POINTS_PER_SECOND;
  const progress = run.tallySkipped ? 1 : clamp((run.deliveryTime - BEAT_TALLY_START) / (BEAT_TALLY_END - BEAT_TALLY_START), 0, 1);
  const counted = Math.floor(timePoints * progress);
  return {
    seconds, timePoints, counted, pointsPerSecond: POINTS_PER_SECOND,
    deliveryPoints: DELIVERY_POINTS, comboBonus: run.comboBonus, total: Math.floor(run.score - timePoints + counted),
  };
}
export type Phase = 'menu' | 'countdown' | 'run' | 'delivery' | 'timeout';
export type Cue = 'go' | 'hit' | 'traffic' | 'warning' | 'crosswalk' | 'pad' | 'near' | 'boost' | 'superTurbo' | 'launch' | 'land'
  | 'rooftop' | 'chain' | 'catch' | 'smash' | 'deliver' | 'timeout' | 'recovery'
  | 'collapseWarning' | 'tremor' | 'fracture' | 'fall' | 'escape' | 'perfect'
  | 'freightWarning' | 'freightClear' | 'freightHit' | 'awning' | 'cartBell' | 'busPullout' | 'ballBoing' | 'sand'
  | 'truckWarning' | 'truckSmash' | 'truckHit' | 'truckClear'
  | 'floodWarning' | 'floodSurge' | 'floodHit' | 'floodClear'
  | 'heliWarning' | 'heliSwing' | 'heliHit' | 'heliClear' | 'heliCrash'
  | 'bridgeWarning' | 'bridgeLift' | 'bridgeClear'
  | 'craneWarning' | 'craneSwing' | 'craneHit' | 'craneClear'
  | 'trainWarning' | 'trainHorn' | 'trainHit' | 'trainClear'
  | 'sliceRamp' | 'slice' | 'sliceSet'
  | 'cloudWarning' | 'cloudLaunch' | 'cloudHop' | 'cloudMiss' | 'cloudClear'
  | 'mysteryGrab';

export interface Input {
  steer: number;
}

export interface Crash {
  section: number;
  distance: number;
  offset: number;
  height: number;
  speed: number;
  side: number;
  time: number;
}

interface TrafficImpact {
  offset: number;
  side: number;
  speed: number;
  time: number;
  backwards?: boolean;
}

interface LoosePizza {
  age: number;
  offset: number;
  side: number;
}

/** What the wheels met on touchdown. 'wet' only inside flood water; rain is a presentation layer on 'road'. */
export type Surface = 'road' | 'wet' | 'metal' | 'roof' | 'sand';

/**
 * Cloud Hop flight, set from the step the rider crosses the ramp lip until the wheels are back on the road.
 * `run.airHeight` and `run.airVelocity` (at an ARC_SPEED pace) carry the height throughout.
 */
export interface CloudFlight {
  /** Index into `course.clouds.clouds` of the cloud being flown to or rolled on; `clouds.length` on the final drop.
   * Every cloud below it has been left. A miss stops it at the missed cloud. */
  cloud: number;
  /** The wheels are rolling on that cloud. */
  on: boolean;
  /** Set once a cloud is missed: where the fall to the road began. */
  fall?: { distance: number; height: number };
}

/**
 * Presentation record of one scored touchdown, captured on the fixed step that increments `run.jumps`. The road
 * landing that ends a Cloud Hop, cleared or missed, is recorded too, though it earns no jump score or boost.
 * `seq` equals `run.jumps` after the landing, so a consumer fires once when `seq` changes (and resets on a new Run).
 * Nothing in the simulation reads it.
 */
export interface Touchdown {
  seq: number;
  /** run.totalTime at contact. */
  time: number;
  section: number;
  distance: number;
  offset: number;
  /** Height of the deck the wheels met (0 on the road). */
  deck: number;
  surface: Surface;
  /** Downward speed in m/s just before contact. */
  impact: number;
  /** Peak height of the jump, in metres. */
  height: number;
  kind: 'land' | 'rooftop' | 'escape' | 'perfect';
}

/**
 * Presentation record of one close call. `side` is where the hazard was relative to the rider at the smallest
 * clearance (-1 left, 1 right, 0 unknown). `seq` equals `run.closeCalls` after the award.
 */
export interface NearMiss {
  seq: number;
  time: number;
  side: number;
}

/**
 * Presentation record of one beach ball bump. `side` is the way the rider was shoved (-1 left, 1 right), `speed` the
 * closing speed in m/s for pitching the boing. `seq` counts bumps in the run.
 */
export interface BallBump {
  seq: number;
  time: number;
  side: number;
  speed: number;
  hazard: number;
}

/** What added turbo time. */
export type TurboSource = 'near' | 'smash' | 'clear' | 'land' | 'pad';

/**
 * Presentation record of the latest turbo addition. `seq` rises by one per addition in the run, so a consumer reacts
 * once. `side` is the hazard's side for a close call and 0 otherwise. `ignited` when no turbo was running before it.
 */
export interface TurboGain {
  seq: number;
  time: number;
  seconds: number;
  source: TurboSource;
  side: number;
  ignited: boolean;
}

export function loosePizzaPose(pizza: LoosePizza) {
  const drift = clamp(pizza.age / 0.62, 0, 1);
  return {
    offset: pizza.offset + 3.8 * drift * pizza.side,
    lift: 1.35 + 2.4 * Math.sin(Math.PI * clamp(pizza.age / 0.86, 0, 1)),
  };
}

export interface Run {
  phase: Phase;
  section: number;
  course: Course;
  deliveries: number;
  deliveryTime: number;
  /** The rider steered after BEAT_SKIP_MIN: the tally shows its final value. */
  tallySkipped: boolean;
  /** Set once steering has been released during the beat, so a key or thumb still held from lining up never skips. */
  skipArmed: boolean;
  totalTime: number;
  skid: number;
  distance: number;
  offset: number;
  speed: number;
  lateral: number;
  elapsed: number;
  countdown: number;
  /** Turbo seconds left. Every source adds to it, with no cap, and a wipeout empties it. It stands still from a delivery
   * until the next course begins. */
  boost: number;
  /** TURBO_SPEED, or SUPER_SPEED once Super Turbo is lit. Only meaningful while `boost` runs. */
  boostSpeed: number;
  /** Turbo seconds earned in the air, added on touchdown. A wipeout empties it too. */
  turboWaiting: number;
  /** What earned the latest waiting seconds, for `turboGain` on touchdown. */
  turboWaitingFrom?: { source: TurboSource; side: number };
  /** Latest turbo addition (presentation only). */
  turboGain?: TurboGain;
  /** Set by a delivery: the speed the rider leaves the bay at, and the shift time they do, which stands still until then. */
  relaunch?: { speed: number; time: number };
  /** Wipeouts that ended a running turbo (presentation only). */
  turboLost: number;
  airHeight: number;
  airVelocity: number;
  truckJump: boolean;
  onRooftop: boolean;
  loosePizza?: LoosePizza;
  /** In the air off the SLICE RAMP, on its fixed arc. */
  sliceJump: boolean;
  /** Set when this course's SLICE RAMP launches the rider. Until then there are no slices to draw or collect. */
  sliceLaunch?: { time: number; distance: number };
  /** Indices into `course.sliceTrail.slices` collected on this course. */
  slicesCollected: Set<number>;
  /** Latest collected slice (presentation only). `seq` equals `slicesCollected.size` after it. */
  sliceCatch?: { seq: number; time: number; index: number };
  peakHeight: number;
  bestJump: number;
  jumps: number;
  completedOrders: number;
  alleyDeliveries: number;
  preparation?: ReturnType<typeof prepareOrder>;
  incoming?: { course: Course; order?: OrderId };
  order?: OrderId;
  lastOffer?: OrderId;
  orderWon: boolean;
  startHits: number;
  startNear: number;
  airTicks: number;
  crateCount: number;
  countedLips: Set<number>;
  countingJump: boolean;
  score: number;
  comboCount: number;
  comboTicks: number;
  comboBonus: number;
  hits: number;
  closeCalls: number;
  alley: boolean;
  impact: number;
  contact?: string;
  freightOutcome?: 'hit' | 'clear';
  crash?: Crash;
  checkpoint: number;
  hazardAges: number[];
  hazardGaps: number[];
  passedHazards: Set<number>;
  smashedCrates: Map<number, [leftImpactTime?: number, rightImpactTime?: number]>;
  struckTraffic: Map<number, TrafficImpact>;
  usedPads: Set<number>;
  collapseJump?: boolean;
  collapseOutcome?: 'miss' | 'clear';
  falling?: number;
  truckOutcome?: 'hit' | 'clear';
  floodOutcome?: 'hit' | 'clear';
  heliOutcome?: 'hit' | 'clear';
  /** Wrecking Ball: one ball strike ends the event as 'hit'; 'clear' once the second sweep has exited. */
  craneOutcome?: 'hit' | 'clear';
  /** Bridge Opening: 'miss' after the first fall, 'clear' on a far-bank touchdown. */
  bridgeOutcome?: 'miss' | 'clear';
  /** Runaway Train: the gate or a car ends the event as 'hit'; 'clear' on a landing past the crossing. */
  trainOutcome?: 'hit' | 'clear';
  /** Seconds since a train hit, while the rider waits short of the rails before the recovery. */
  trainBeat?: number;
  /** Cloud Hop: 'miss' from the moment a cloud is missed, 'clear' on the road landing after every cloud. */
  cloudOutcome?: 'miss' | 'clear';
  cloudFlight?: CloudFlight;
  /** The road edge only clamps, without a crash: from the cloud launch until the rider is next clear of the curb. */
  cloudCurb?: boolean;
  heliHits: Set<number>;
  /** Smallest gap so far to the event or freight obstacle being passed. Replaced, never changed, so a copied run can share it. */
  skim?: { id: string; gap: number; side: number };
  /** One close call per freight event, though the squeeze has two awnings. */
  freightNear?: boolean;
  /** Side of each hazard relative to the rider at its smallest clearance (presentation only). */
  hazardSides: number[];
  /** Latest scored touchdown (presentation only). */
  touchdown?: Touchdown;
  /** Latest close call (presentation only). */
  nearMiss?: NearMiss;
  /** Sideways shove still to apply from a beach ball, in metres (signed). */
  ballPush: number;
  /** Beach balls bumped this run. Soft hits: not wipeouts, so `hits` does not count them. */
  ballBumps: number;
  /** Latest beach ball bump (presentation only). */
  ballBump?: BallBump;
  /** Whether this delivery's course has a Mystery Box, set from outside. False again from the delivery, when the caller
   * sets it for the next course. */
  mysteryHere: boolean;
  /** 'carried' from the grab until the next course begins. Presentation only: the box is already kept. */
  mystery: 'none' | 'carried';
  /** While in a sand drift: the speed it slows the scooter to and the drift's start, so the cue fires once a drift. */
  sand?: { cap: number; rate: number; start: number; limit: number };
}

/** Seconds from Start to GO, and from a retry to GO. */
export const COUNTDOWN = 2.5;
export const RETRY_COUNTDOWN = 0.8;

export function createRun(phase: Phase = 'menu', seed = 0): Run {
  const course = makeCourse(0, seed);
  return {
    phase, section: 0, course, deliveries: 0, deliveryTime: 0, tallySkipped: false, skipArmed: false, totalTime: 0, skid: 0,
    distance: 0, offset: 0, speed: 0, lateral: 0, elapsed: 0, countdown: COUNTDOWN,
    boost: 0, boostSpeed: TURBO_SPEED, turboWaiting: 0, turboLost: 0, airHeight: 0, airVelocity: 0, truckJump: false,
    peakHeight: 0, onRooftop: false, sliceJump: false, slicesCollected: new Set(),
    comboCount: 0, comboTicks: 0, comboBonus: 0,
    completedOrders: 0, alleyDeliveries: 0, orderWon: false, startHits: 0, startNear: 0,
    airTicks: 0, crateCount: 0, countedLips: new Set(), countingJump: false,
    bestJump: 0, jumps: 0, score: 0, hits: 0, closeCalls: 0, alley: false,
    impact: 0, checkpoint: 0, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity), hazardSides: course.hazards.map(() => 0), passedHazards: new Set(), smashedCrates: new Map(),
    struckTraffic: new Map(), usedPads: new Set(), heliHits: new Set(), ballPush: 0, ballBumps: 0,
    mysteryHere: false, mystery: 'none',
  };
}

export function retryRun(previous: Run, seed: number, daily = false): Run {
  const freshSeed = !daily && seed === previous.course.seed ? (seed + 1) >>> 0 : seed;
  const run = createRun('countdown', freshSeed);
  run.countdown = RETRY_COUNTDOWN;
  return run;
}

export function riderHeight(run: Run) {
  const roof = run.course.rooftop;
  return run.onRooftop && roof ? rooftopHeight(run.distance, roof)
    : Math.max(run.airHeight, supportDeck(run.course, run.distance, run.offset));
}

function supportDeck(course: Course, distance: number, offset: number) {
  return Math.max(underpassDeck(course, distance, offset), floodDeck(course, distance, offset));
}

export const COMBO_TICKS = 240;
const tiers = [
  { multiplier: 1, bonus: 0 }, { multiplier: 1.5, bonus: 50 }, { multiplier: 2, bonus: 100 },
  { multiplier: 3, bonus: 200 }, { multiplier: 4, bonus: 300 }, { multiplier: 5, bonus: 400 },
];
const tierFor = (count: number) => tiers[Math.min(Math.floor(count / 2), tiers.length - 1)];
export const comboTier = (count: number) => tierFor(count).multiplier;

export type Award = { base: number; points: number; count: number; previousTier: number; tier: number };
type Emit = (cue: Cue, award?: Award) => void;

function breakCombo(run: Run) {
  run.comboCount = run.comboTicks = 0;
}

function award(run: Run, emit: Emit, cue: Cue, base: number) {
  const previousTier = comboTier(run.comboCount);
  if (run.deliveries === run.section && !run.impact && run.falling === undefined) {
    run.comboCount++;
    run.comboTicks = COMBO_TICKS;
  }
  const tier = comboTier(run.comboCount);
  const points = Math.round(base * tier);
  run.score += points;
  emit(cue, { base, points, count: run.comboCount, previousTier, tier });
}

function hit(run: Run, direction: number, emit: Emit, cue: 'hit' | 'traffic' | 'truckHit' | 'fall' | 'freightHit' | 'floodHit' | 'heliHit' | 'craneHit' | 'trainHit' | 'cloudMiss' = 'hit', contact: string = cue) {
  loseTurbo(run);
  if (run.impact > 0) {
    if (cue !== 'hit' && cue !== 'fall') emit(cue);
    return;
  }
  breakCombo(run);
  run.contact = contact;
  run.crash = {
    section: run.section, distance: run.distance, offset: run.offset, height: riderHeight(run),
    speed: run.speed, side: Math.sign(direction || -run.lateral || 1), time: run.totalTime,
  };
  run.impact = 0.65;
  run.loosePizza = undefined;
  run.speed *= 0.65;
  if (run.course.collapse && (run.collapseJump || (run.distance >= run.course.collapse.start && run.distance <= run.course.collapse.ramp.lip)) && !run.collapseOutcome) {
    run.collapseOutcome = 'miss';
  }
  run.hits++;
  run.score = Math.max(0, run.score - 75);
  if (run.deliveries === run.section) {
    run.elapsed = Math.min(deliveryLimit(run.section), run.elapsed + WIPEOUT_PENALTY);
  }
  emit(cue);
}

/** Turbo seconds each source adds. Ordinary landings use `landingTurbo`. */
export const NEAR_TURBO = 1.5;
export const SMASH_TURBO = 0.5;
export const CLEAR_TURBO = 2;
export const ROOFTOP_TURBO = 2.45;
export const PAD_TURBO = 1.45;
/** Close calls, crates and clears add nothing this close to the bay, so the rider can line up. */
export const TURBO_BAY_CUTOFF = BAY_SCORE_START - 55;
/** Seconds an ordinary landing adds, from the jump's peak height in metres. */
export const landingTurbo = (height: number) => 0.55 + height * 0.15;

function clearTurbo(run: Run) {
  run.boost = run.turboWaiting = 0;
  run.turboWaitingFrom = undefined;
}

/** Ends the turbo in a wipeout. One lit on this same tick was never seen running, so it is not counted as lost. */
function loseTurbo(run: Run) {
  const unseen = run.turboGain?.ignited && run.turboGain.time === run.totalTime;
  if (run.boost > 0 && !unseen) run.turboLost++;
  clearTurbo(run);
}

export const superTurbo = (run: Pick<Run, 'boost' | 'boostSpeed'>) => run.boost > 0 && run.boostSpeed >= SUPER_SPEED;

/** Adds turbo time. Every source runs at one speed, and enough stacked time lights Super Turbo. */
function addTurbo(run: Run, emit: Emit, source: TurboSource, seconds: number, side = 0) {
  if (run.impact > 0) return;
  const ignited = run.boost <= 0;
  if (ignited) run.boostSpeed = TURBO_SPEED;
  run.boost += seconds;
  run.speed = Math.max(run.speed, TURBO_KICK);
  run.turboGain = { seq: (run.turboGain?.seq ?? 0) + 1, time: run.totalTime, seconds, source, side, ignited };
  if (run.boost >= SUPER_TIME && !superTurbo(run)) {
    run.boostSpeed = SUPER_SPEED;
    emit('superTurbo');
  }
}

/** Turbo for a risk taken: at once on the ground, on touchdown in the air, where it would change the jump's distance. */
function riskTurbo(run: Run, emit: Emit, source: TurboSource, seconds: number, side = 0, atBay = false) {
  if (run.impact > 0 || run.deliveries > run.section || (run.distance >= TURBO_BAY_CUTOFF && !atBay)) return;
  if (run.airHeight > 0) {
    run.turboWaiting += seconds;
    run.turboWaitingFrom = { source, side };
    return;
  }
  if (run.boost <= 0) emit('boost');
  addTurbo(run, emit, source, seconds, side);
}

function payWaitingTurbo(run: Run, emit: Emit) {
  if (!run.turboWaiting || run.airHeight > 0) return;
  const { turboWaiting, turboWaitingFrom } = run;
  run.turboWaiting = 0;
  run.turboWaitingFrom = undefined;
  riskTurbo(run, emit, turboWaitingFrom!.source, turboWaiting, turboWaitingFrom!.side);
}

/** A mega event or freight cleared: its points, then its turbo time. */
function clearEvent(run: Run, emit: Emit, cue: Cue, base: number) {
  award(run, emit, cue, base);
  riskTurbo(run, emit, 'clear', CLEAR_TURBO);
}

/** `atBay`: the planter in front of a bay pays its turbo there too, for the next course. */
function closeCall(run: Run, side: number, emit: Emit, atBay = false) {
  run.closeCalls++;
  run.nearMiss = { seq: run.closeCalls, time: run.totalTime, side };
  award(run, emit, 'near', 150);
  riskTurbo(run, emit, 'near', NEAR_TURBO, side, atBay);
}

/** Closer than this to an obstacle's edge, without touching it, is a close call. */
const NEAR_GAP = 1.8;

/** Keeps the smallest gap to one mega event or freight obstacle while the rider passes it. */
function trackSkim(run: Run, id: string, gap: number, side: number) {
  // The wrecking ball is measured from the start of the course, so a distant one must not displace the freight.
  if (gap >= NEAR_GAP) return;
  if (run.skim?.id !== id || gap < run.skim.gap) run.skim = { id, gap, side: Math.sign(side) };
}

/** Pays the close call once the rider is past the obstacle, on the terms traffic uses. */
function settleSkim(run: Run, id: string, emit: Emit) {
  const skim = run.skim;
  if (skim?.id !== id) return false;
  run.skim = undefined;
  if (run.speed <= 12) return false;
  closeCall(run, skim.side, emit);
  return true;
}

function launch(run: Run, ramp: Ramp, base: number, emit: Emit) {
  run.onRooftop = false;
  run.countingJump = !run.countedLips.has(ramp.lip);
  run.countedLips.add(ramp.lip);
  run.airHeight = base + ramp.rise;
  run.peakHeight = run.airHeight;
  const onInnerHalf = (run.offset - ramp.offset) * Math.sign(ramp.offset) <= 0;
  const kick = onInnerHalf ? ramp.shortKick ?? ramp.kick : ramp.kick;
  run.truckJump = !!ramp.truckJump;
  run.airVelocity = run.truckJump ? kick : kick * clamp(run.speed / TOP_SPEED, 0.35, 1.22);
  const bridgeJump = ramp === run.course.bridge?.ramp;
  // The loading ramp flies like the bridge ramp: a fixed arc over rider distance, whatever the speed.
  const fixedArc = bridgeJump || ramp === run.course.train?.ramp;
  run.collapseJump = ramp === run.course.collapse?.ramp || fixedArc;
  run.sliceJump = !!ramp.slices;
  if (run.collapseJump || run.sliceJump) run.airVelocity = ramp.kick;
  const truckRamp = run.course.truck?.ramp;
  if (truckRamp && ramp.lip < truckRamp.lip) {
    // A fast first jump still needs to touch down before the narrow truck ramp.
    const speed = Math.max(run.speed, run.boost > 0 ? run.boostSpeed : TOP_SPEED);
    const flight = (truckRamp.lip - ramp.lip - 6) / speed;
    run.airVelocity = Math.min(run.airVelocity, GRAVITY * (flight + STEP) / 2 - run.airHeight / flight);
  }
  if (ramp.landing !== undefined && !fixedArc && !run.sliceJump) {
    const flight = (ramp.landing - run.distance) / Math.max(run.speed, 24);
    run.airVelocity = GRAVITY * (flight + STEP) / 2 - run.airHeight / flight;
  }
  if (ramp.tossesPizza) {
    const side = Math.abs(run.offset) > 2 ? -Math.sign(run.offset) : Math.sign(run.course.deliveryOffset);
    run.loosePizza = { age: 0, offset: run.offset, side };
  }
  emit(base > 0 ? 'chain' : 'launch');
  if (run.sliceJump) {
    run.sliceLaunch = { time: run.totalTime, distance: run.distance };
    emit('sliceRamp');
  }
}

/**
 * Cloud Hop. The lip launches everyone who crosses it, airborne or not, and the height then follows `cloudPath` by
 * rider distance. Steering decides the rest: wheels outside a cloud during its roll drop the rider to the road.
 * Returns whether the flight owns the rider's height this step. It counts toward no jump record, order or boost.
 */
function updateClouds(run: Run, previousDistance: number, emit: Emit) {
  const event = run.course.clouds;
  if (!event) return false;
  let flight = run.cloudFlight;
  const launching = !flight && !run.cloudOutcome && crossed(run, previousDistance, event.ramp.lip);
  if (launching) {
    flight = run.cloudFlight = { cloud: 0, on: false };
    run.onRooftop = run.truckJump = run.collapseJump = run.countingJump = false;
    run.peakHeight = 0;
    run.loosePizza = undefined;
    run.speed = Math.max(run.speed, TOP_SPEED);
    run.cloudCurb = true;
    emit('cloudLaunch');
  }
  if (!flight) return false;

  let cloud = event.clouds[flight.cloud];
  if (!flight.fall && flight.on && run.distance >= cloud.leave) {
    flight.on = false;
    cloud = event.clouds[++flight.cloud];
  }
  if (!flight.fall && cloud && run.distance >= cloud.touchdown) {
    if (Math.abs(run.offset - cloud.offset) > event.halfWidth) {
      flight.on = false;
      flight.fall = { distance: run.distance, height: cloud.height };
      run.cloudOutcome = 'miss';
      // One wipeout, even just after another. Like a street fall, the drop is its own animation, so no crash pieces.
      run.impact = 0;
      run.airHeight = cloud.height;
      hit(run, run.offset - cloud.offset, emit, 'cloudMiss', 'cloud');
      run.crash = undefined;
    } else if (!flight.on) {
      flight.on = true;
      run.score += CLOUD_HOP_POINTS;
      if (run.comboCount) run.comboTicks = COMBO_TICKS;
      emit('cloudHop');
    }
  }

  const fall = flight.fall;
  const time = fall ? (run.distance - fall.distance) / ARC_SPEED : 0;
  const height = fall ? Math.max(0, fall.height - CLOUD_GRAVITY * time * time / 2) : cloudPath(event, run.distance);
  if (height > 0) {
    const travel = run.distance - previousDistance;
    run.airVelocity = fall ? -CLOUD_GRAVITY * time
      : launching ? event.ramp.kick
        : flight.on || travel <= 0 ? 0 : (height - cloudPath(event, previousDistance)) * ARC_SPEED / travel;
    run.airHeight = height;
    return true;
  }

  // Back on the road.
  const impact = Math.max(0, -run.airVelocity);
  run.cloudFlight = undefined;
  run.airHeight = run.airVelocity = 0;
  run.jumps++;
  recordTouchdown(run, 'land', impact, fall?.height ?? event.clouds[event.clouds.length - 1].height);
  if (!fall) {
    run.cloudOutcome = 'clear';
    clearEvent(run, emit, 'cloudClear', CLOUD_CLEAR_POINTS);
  }
  return true;
}

function updateJump(run: Run, previousDistance: number, previousOffset: number, emit: Emit) {
  if (updateClouds(run, previousDistance, emit)) return;
  const roof = run.course.rooftop;
  const overRoof = roof && run.distance >= roof.start && run.distance < roof.end
    && Math.abs(run.offset - roof.offset) <= roof.halfWidth;
  const deck = overRoof && roof ? rooftopHeight(run.distance, roof) : 0;
  const crossed = ({ lip, offset, halfWidth }: Ramp) =>
    previousDistance < lip && run.distance >= lip && Math.abs(run.offset - offset) <= halfWidth;
  if (run.onRooftop && roof) {
    if (overRoof && crossed(roof.ramp)) {
      launch(run, roof.ramp, deck, emit);
      return;
    }
    if (overRoof) return;
    run.onRooftop = false;
    run.airHeight = rooftopHeight(run.distance, roof);
    run.airVelocity = 0;
    run.peakHeight = 0;
    return;
  }
  if (run.airHeight > 0) {
    const previousHeight = run.airHeight;
    // Event jumps follow distance so changes in speed cannot shorten the crossing.
    const crossingGap = run.collapseJump;
    const dt = run.truckJump || crossingGap || run.sliceJump ? (run.distance - previousDistance) / ARC_SPEED : STEP;
    run.airVelocity -= (run.truckJump ? TRUCK_JUMP_GRAVITY : GRAVITY) * dt;
    run.airHeight = Math.max(0, run.airHeight + run.airVelocity * dt);
    if (run.airHeight <= supportDeck(run.course, run.distance, run.offset)) run.airHeight = 0;
    if (run.peakHeight === 0) return; // A drop from the side is not a scored jump.
    run.peakHeight = Math.max(run.peakHeight, run.airHeight);
    run.onRooftop = deck > 0 && run.airVelocity < 0 && previousHeight >= deck && run.airHeight <= deck;
    if (run.airHeight > 0 && !run.onRooftop) return;
    const impact = Math.max(0, -run.airVelocity);
    run.airHeight = 0;
    run.airVelocity = 0;
    run.truckJump = false;
    run.collapseJump = false;
    run.sliceJump = false;
    const bridge = run.course.bridge;
    if (bridge && overBridgeWater(bridge, run.distance, run.offset)) {
      // The fall handler owns a short landing in the canal.
      run.peakHeight = 0;
      return;
    }
    const height = run.peakHeight;
    run.bestJump = Math.max(run.bestJump, height);
    run.jumps++;
    addTurbo(run, emit, 'land', run.onRooftop ? ROOFTOP_TURBO : landingTurbo(height));
    let base = Math.round(height * 45);
    if (run.onRooftop) base += ROOFTOP_POINTS;
    const bridgeClear = bridge && crossingGap && onBridgeDeck(bridge, run.distance, run.offset) && !run.bridgeOutcome;
    const train = run.course.train;
    const trainClear = train && crossingGap && run.distance > train.crossing && !run.trainOutcome;
    const kind = !bridge && !train && crossingGap && run.collapseOutcome !== 'clear' ? (run.collapseOutcome ? 'escape' : 'perfect')
      : run.onRooftop ? 'rooftop' : 'land';
    recordTouchdown(run, kind, impact, height);
    if (kind === 'escape' || kind === 'perfect') {
      base += kind === 'perfect' ? 500 : 250;
      run.collapseOutcome = 'clear';
      clearEvent(run, emit, kind, base);
      return;
    }
    if (bridgeClear) {
      // The clear rides on the touchdown award, so the combo advances once.
      run.bridgeOutcome = 'clear';
      base += BRIDGE_CLEAR_POINTS;
      clearEvent(run, emit, 'bridgeClear', base);
      return;
    }
    if (trainClear) {
      run.trainOutcome = 'clear';
      clearEvent(run, emit, 'trainClear', base + TRAIN_CLEAR_POINTS);
      return;
    }
    award(run, emit, kind, base);
    return;
  }
  // The cloud ramp only launches through updateClouds, once per course.
  const ramp = run.course.ramps.find(ramp => ramp !== run.course.clouds?.ramp && crossed(ramp));
  if (ramp) {
    launch(run, ramp, 0, emit);
    return;
  }
  const previousDeck = supportDeck(run.course, previousDistance, previousOffset);
  if (previousDeck > 0 && supportDeck(run.course, run.distance, run.offset) === 0) {
    run.airHeight = previousDeck;
    run.airVelocity = 0;
    run.peakHeight = 0;
  }
}

function recordTouchdown(run: Run, kind: Touchdown['kind'], impact: number, height: number) {
  const roof = run.course.rooftop;
  const deck = run.onRooftop && roof ? rooftopHeight(run.distance, roof) : supportDeck(run.course, run.distance, run.offset);
  const water = run.course.flood?.water;
  const bridge = run.course.bridge;
  const surface: Surface = run.onRooftop ? 'roof'
    : (bridge && onBridgeDeck(bridge, run.distance, run.offset)) || floodDeck(run.course, run.distance, run.offset) > 0 ? 'metal'
      : deck === 0 && water && run.distance >= water.start && run.distance < water.end ? 'wet'
        : deck === 0 ? surfaceAt(run.course, run.distance, run.offset) : 'road';
  run.touchdown = {
    seq: run.jumps, time: run.totalTime, section: run.section, distance: run.distance, offset: run.offset,
    deck, surface, impact, height, kind,
  };
}

function updateLoosePizza(run: Run, emit: Emit) {
  const pizza = run.loosePizza;
  if (!pizza) return;
  pizza.age += STEP;
  if (run.airHeight === 0 || pizza.age > 1.2) {
    run.loosePizza = undefined;
  } else if (pizza.age >= 0.75 && Math.abs(run.offset - loosePizzaPose(pizza).offset) < 0.85) {
    run.loosePizza = undefined;
    run.score += PIZZA_CATCH_POINTS;
    emit('catch');
  }
}

/** Where a missed bay sends the rider back to. Every trail is behind it. */
const BAY_CHECKPOINT = 900;

/** Whether the HUD shows the slice count: from the launch until just past the trail, never after a bay reset. */
export function sliceCounterShown(run: Run) {
  const trail = run.course.sliceTrail;
  if (!trail || !run.sliceLaunch || run.deliveries > run.section) return false;
  // A full set keeps it up while the celebration plays over it.
  const celebrating = run.slicesCollected.size === trail.slices.length
    && run.totalTime - run.sliceCatch!.time < SLICE_SET_SECONDS;
  return celebrating || run.distance < Math.min(trail.end + 40, BAY_CHECKPOINT);
}

export const SLICE_POINTS = 50;
export const SLICE_SET_POINTS = 200;
/** How long the full-set celebration plays; the CSS animation in style.css matches. */
export const SLICE_SET_SECONDS = 1.6;

// A slice is taken where the rider crosses its distance, read between the two ticks so no boost can step over it.
// Each pays flat points; only the full set goes through the award path, and a miss costs nothing.
function updateSlices(run: Run, previousDistance: number, previousOffset: number, height: number, emit: Emit) {
  const trail = run.course.sliceTrail;
  if (!trail || !run.sliceLaunch) return;
  trail.slices.forEach((slice, index) => {
    if (!crossed(run, previousDistance, slice.distance) || run.slicesCollected.has(index) || height >= SLICE_HEIGHT) return;
    const t = (slice.distance - previousDistance) / (run.distance - previousDistance);
    if (Math.abs(previousOffset + (run.offset - previousOffset) * t - slice.offset) > SLICE_REACH) return;
    run.slicesCollected.add(index);
    run.sliceCatch = { seq: run.slicesCollected.size, time: run.totalTime, index };
    run.score += SLICE_POINTS;
    emit('slice');
    if (run.slicesCollected.size === trail.slices.length) award(run, emit, 'sliceSet', SLICE_SET_POINTS);
  });
}

// Swept between ticks like the slices. A rider in the air above MYSTERY_HEIGHT passes over it.
function updateMystery(run: Run, previousDistance: number, previousOffset: number, height: number, emit: Emit) {
  const box = run.course.mystery;
  if (!box || !run.mysteryHere || run.mystery === 'carried' || !crossed(run, previousDistance, box.distance)
    || height >= MYSTERY_HEIGHT) return;
  const t = (box.distance - previousDistance) / (run.distance - previousDistance);
  if (Math.abs(previousOffset + (run.offset - previousOffset) * t - box.offset) > MYSTERY_REACH) return;
  run.mystery = 'carried';
  emit('mysteryGrab');
}

function updateTruck(run: Run, previousDistance: number, height: number, emit: Emit) {
  const truck = run.course.truck;
  if (!truck || run.truckOutcome || run.distance < truck.ramp.lip - TRUCK_LEAD) return;
  if (previousDistance < truck.ramp.lip - TRUCK_LEAD) emit('truckWarning');

  // Tie the pass to the approach so the truck meets the jump even during a boost.
  const distance = truckDistance(truck.ramp, run.distance);
  const front = distance - TRUCK_HALF_LENGTH;
  const firstCar = run.course.hazards.length - truck.cars.length;
  truck.cars.forEach((car, carIndex) => {
    const index = firstCar + carIndex;
    if (front > car.distance + car.length || run.struckTraffic.has(index)) return;
    run.passedHazards.add(index);
    run.struckTraffic.set(index, {
      offset: car.offset, side: Math.sign(car.offset), speed: run.speed * 0.7, time: run.totalTime, backwards: true,
    });
    emit('truckSmash');
  });

  const forward = run.distance - distance;
  const { elevation } = run.course;
  const rise = height + elevation(run.distance) - elevation(distance);
  const pitch = truckPitch(elevation, distance);
  // Test in the same pitched frame as the rendered truck.
  const localHeight = rise * Math.cos(pitch) + forward * Math.sin(pitch);
  const localForward = forward * Math.cos(pitch) - rise * Math.sin(pitch);
  const alongside = Math.abs(localForward) <= TRUCK_HALF_LENGTH + 0.75;
  if (alongside && localHeight < (localForward < TRUCK_CARGO_FRONT ? TRUCK_CAB_HEIGHT : TRUCK_HEIGHT)) {
    run.truckOutcome = 'hit';
    hit(run, run.offset, emit, 'truckHit');
  } else if (forward > TRUCK_HALF_LENGTH + 0.75) {
    run.truckOutcome = 'clear';
    clearEvent(run, emit, 'truckClear', 0);
  }
}

function crossed(run: Run, previousDistance: number, distance: number) {
  return previousDistance < distance && run.distance >= distance;
}

function updateBridge(run: Run, previousDistance: number, height: number, emit: Emit) {
  const bridge = run.course.bridge;
  if (!bridge) return;
  if (crossed(run, previousDistance, bridge.warning)) emit('bridgeWarning');
  if (crossed(run, previousDistance, bridge.lift.start)) emit('bridgeLift');
  const { barrier } = bridge;
  if (height === 0 && crossed(run, previousDistance, barrier.distance)
    && Math.abs(run.offset - barrier.offset) <= barrier.halfWidth) {
    // The soft gate knocks off speed and the turbo. Only the canal fall right behind it charges the wipeout.
    run.speed *= 0.65;
    loseTurbo(run);
    run.skid = bridge.side;
  }
  if (height > 0 || run.falling !== undefined || !overBridgeWater(bridge, run.distance, run.offset)) return;
  // No road over the canal: a grounded rider drops. The first fall is the miss, and a respawn earns nothing.
  hit(run, bridge.side, emit, 'fall');
  run.crash = undefined;
  run.bridgeOutcome ||= 'miss';
  breakCombo(run);
  run.falling = 0;
}

function updateFlood(run: Run, previousDistance: number, height: number, emit: Emit) {
  const flood = run.course.flood;
  if (!flood) return;
  const { water, scaffold } = flood;
  if (crossed(run, previousDistance, flood.warning)) emit('floodWarning');
  if (crossed(run, previousDistance, flood.surge)) emit('floodSurge');
  if (run.floodOutcome) return;
  if (run.distance >= water.start && run.distance < water.end && height < FLOOD_DEPTH_CLEARANCE) {
    run.floodOutcome = 'hit';
    hit(run, run.offset - scaffold.offset, emit, 'floodHit', 'flood');
  } else if (crossed(run, previousDistance, scaffold.end)) {
    run.floodOutcome = 'clear';
    clearEvent(run, emit, 'floodClear', 300);
  }
}

export const CRANE_CLEAR_POINTS = 300;

/**
 * Wrecking Ball. The ball's pose depends only on rider distance, so the rider's path between two ticks is
 * sampled finely and checked against the sphere at every sample: no boost speed can step over a strike.
 * A strike ends the event as a hit; the clear is awarded once the second pass has risen out of the way.
 */
function updateCrane(run: Run, previousDistance: number, previousOffset: number, emit: Emit) {
  const crane = run.course.crane;
  if (!crane) return;
  if (crossed(run, previousDistance, crane.warning)) emit('craneWarning');
  for (const pass of crane.passes) {
    if (crossed(run, previousDistance, pass.distance - CRANE_APPROACH)) emit('craneSwing');
  }
  if (run.craneOutcome) return;
  const travel = Math.hypot(run.distance - previousDistance, run.offset - previousOffset);
  const samples = Math.max(1, Math.ceil(travel / 0.2));
  const reach = crane.radius + CRANE_RIDER_HALF - crane.rimClearance;
  const base = riderHeight(run);
  // The ball holds its place along the road through a pass, so past this distance it can no longer be touched.
  const behind = crane.radius + 0.75;
  for (let sample = 1; sample <= samples; sample++) {
    const t = sample / samples;
    const distance = previousDistance + (run.distance - previousDistance) * t;
    const offset = previousOffset + (run.offset - previousOffset) * t;
    const ball = craneBall(crane, distance);
    // The rider is a vertical segment from the road (or the jump height) up to its top.
    const closest = clamp(ball.height, base, base + CRANE_RIDER_TOP);
    const range = Math.hypot(ball.distance - distance, ball.offset - offset, ball.height - closest);
    if (range >= reach) {
      if (distance - ball.distance <= behind) trackSkim(run, `ball ${ball.index}`, range - crane.radius, ball.offset - offset);
      continue;
    }
    run.craneOutcome = 'hit';
    hit(run, offset - ball.offset, emit, 'craneHit', 'wrecking ball');
    return;
  }
  crane.passes.forEach((pass, index) => {
    if (crossed(run, previousDistance, pass.distance + behind)) settleSkim(run, `ball ${index}`, emit);
  });
  const last = crane.passes[crane.passes.length - 1];
  if (crossed(run, previousDistance, last.distance + CRANE_RETURN)) {
    run.craneOutcome = 'clear';
    clearEvent(run, emit, 'craneClear', CRANE_CLEAR_POINTS);
  }
}

function updateHelicopter(run: Run, previousDistance: number, height: number, emit: Emit) {
  const heli = run.course.helicopter;
  if (!heli) return;
  if (crossed(run, previousDistance, heli.warning)) emit('heliWarning');
  const depth = heli.halfDepth + 0.75;
  heli.swings.forEach((swing, index) => {
    if (crossed(run, previousDistance, swing.distance + HELI_DROP)) emit('heliSwing');
    if (Math.abs(swing.distance - run.distance) > depth || run.heliHits.has(index)) return;
    const pose = helicopterPose(heli, index, run.distance);
    if (height >= heli.top) return;
    const gap = Math.abs(run.offset - pose.offset) - heli.halfWidth;
    if (gap >= 0.52) {
      trackSkim(run, `container ${index}`, gap, pose.offset - run.offset);
      return;
    }
    run.heliHits.add(index);
    run.heliOutcome = 'hit';
    hit(run, run.offset - pose.offset, emit, 'heliHit', 'container');
  });
  const last = heli.swings[heli.swings.length - 1];
  if (!run.heliOutcome && crossed(run, previousDistance, last.distance + depth)) {
    run.heliOutcome = 'clear';
    clearEvent(run, emit, 'heliClear', 300);
  }
  heli.swings.forEach((swing, index) => {
    if (crossed(run, previousDistance, swing.distance + depth) && !run.heliHits.has(index)) settleSkim(run, `container ${index}`, emit);
  });
  if (crossed(run, previousDistance, heli.crash.distance + 6)) emit('heliCrash');
}

const TRAIN_HORN_LEAD = 55;
/** A grounded or barely airborne rider breaks the gate before the rails. */
const TRAIN_GATE_HEIGHT = 1.5;
const TRAIN_RIDER_HALF = 0.52;

/** Whether a rider whose wheels are `height` above the road overlaps any car that has left the tunnel. */
export function trainContact(train: NonNullable<Course['train']>, distance: number, offset: number, height: number) {
  return trainCars(train, distance).some(car => {
    if (!car.out || height >= car.height) return false;
    const ahead = distance - car.distance;
    const aside = offset - car.offset;
    const cos = Math.cos(car.heading);
    const sin = Math.sin(car.heading);
    const along = ahead * cos + aside * sin;
    // Only a rider wholly past the cab is over the hood.
    if ('hood' in car && along > car.hood.from + TRAIN_RIDER_HALF && height >= car.hood.height) return false;
    return Math.abs(along) <= car.length / 2 + TRAIN_RIDER_HALF
      && Math.abs(aside * cos - ahead * sin) <= car.width / 2 + TRAIN_RIDER_HALF;
  });
}

/**
 * Runaway Train. The cars' poses depend only on rider distance, so the path between two ticks is sampled like the
 * wrecking ball's. One contact with the gate or a car ends the event and puts the rider back on the road past the rails.
 */
function updateTrain(run: Run, previousDistance: number, previousOffset: number, height: number, emit: Emit) {
  const train = run.course.train;
  if (!train) return;
  if (crossed(run, previousDistance, train.warning)) emit('trainWarning');
  if (crossed(run, previousDistance, train.start + TRAIN_HORN_LEAD)) emit('trainHorn');
  if (run.trainOutcome) return;
  let struck = height < TRAIN_GATE_HEIGHT && crossed(run, previousDistance, train.gate);
  const travel = Math.hypot(run.distance - previousDistance, run.offset - previousOffset);
  const samples = Math.max(1, Math.ceil(travel / 0.2));
  for (let sample = 1; sample <= samples && !struck; sample++) {
    const t = sample / samples;
    struck = trainContact(train, previousDistance + (run.distance - previousDistance) * t,
      previousOffset + (run.offset - previousOffset) * t, height);
  }
  if (!struck) return;
  run.trainOutcome = 'hit';
  // Counts even just after another wipeout: the rider is moved past the rails, so it needs its own crash and cue.
  run.impact = 0;
  hit(run, -train.side, emit, 'trainHit', 'train');
  // The crash pieces start at the impact (run.crash). The rider waits there, short of the rails, for TRAIN_BEAT.
  run.trainBeat = 0;
  run.distance = Math.min(run.distance, train.gate);
  run.lateral = run.skid = run.ballPush = 0;
  run.airHeight = run.airVelocity = run.peakHeight = 0;
  run.collapseJump = run.truckJump = run.onRooftop = run.countingJump = false;
  run.loosePizza = undefined;
}

// Sand drifts ease the scooter toward SAND_SPEED_SCALE of its entry speed over SAND_SLOW seconds and hold it there
// until it leaves. Airborne riders fly over. The cue fires once per drift.
function updateSand(run: Run, airborne: boolean, emit: Emit) {
  const patch = airborne ? undefined
    : run.course.sand.find(p => run.distance >= p.start && run.distance < p.end && run.offset >= p.from && run.offset <= p.to);
  if (!patch) {
    run.sand = undefined;
    return;
  }
  if (run.sand?.start !== patch.start) {
    run.sand = { cap: run.speed * SAND_SPEED_SCALE, rate: run.speed * (1 - SAND_SPEED_SCALE) / SAND_SLOW, start: patch.start,
      limit: run.speed };
    emit('sand');
  }
  // The limit falls on its own clock, so acceleration cannot cancel the drag.
  run.sand.limit = Math.max(run.sand.cap, run.sand.limit - run.sand.rate * STEP);
  run.speed = Math.min(run.speed, run.sand.limit);
}

// A beach ball collides only while low. Contact shoves the rider sideways and ends the streak, with no wipeout and
// no time penalty. Riding underneath it while it is high is a close call.
function updateBall(run: Run, index: number, gap: number, offset: number, height: number, emit: Emit) {
  const hazard = run.course.hazards[index];
  const ball = beachBallHeight(run.hazardAges[index]);
  const dx = run.offset - offset;
  const clearance = Math.abs(dx) - hazard.length;
  if (Math.abs(gap) <= hazard.width + 0.75) {
    const low = ball < BALL_CONTACT_HEIGHT && height < BALL_CONTACT_HEIGHT;
    // Under a high ball counts as the closest possible shave; beside a low one counts its real clearance.
    const effective = low ? clearance : clearance < 0.52 ? 0 : clearance;
    if (effective < run.hazardGaps[index]) {
      run.hazardGaps[index] = effective;
      run.hazardSides[index] = Math.sign(offset - run.offset);
    }
    if (low && clearance < 0.52) {
      run.passedHazards.add(index);
      const side = Math.sign(dx || -hazard.crossing! || 1);
      run.ballPush = side * BALL_PUSH;
      run.ballBumps++;
      run.ballBump = { seq: run.ballBumps, time: run.totalTime, side, speed: run.speed, hazard: index };
      breakCombo(run);
      emit('ballBoing');
    }
  } else if (gap < -hazard.width - 0.75) {
    run.passedHazards.add(index);
    // A ball resting on the pavement is not a close call.
    if (run.hazardGaps[index] < NEAR_GAP && run.speed > 12 && Math.abs(offset) < run.course.roadWidth(hazard.distance)) {
      closeCall(run, run.hazardSides[index] ?? 0, emit);
    }
  }
}

export function step(run: Run, input: Input, emit: Emit) {
  if (run.phase === 'countdown') {
    run.countdown -= STEP;
    if (run.countdown <= 0) {
      run.phase = 'run';
      emit('go');
    }
    return;
  }
  if (run.phase === 'delivery') {
    // A feasibility replay ends on delivery, before this preparation step.
    if (!run.incoming) {
      const course = makeCourse(run.section + 1, run.course.seed);
      run.incoming = { course };
      run.preparation = prepareOrder(course, run.section + 1, run.lastOffer);
    }
    // Three full 32-second traces take at most 145 slices of the 168-tick beat.
    if (run.preparation) {
      const result = run.preparation.next();
      if (result.done) {
        run.incoming.order = result.value;
        run.preparation = undefined;
      }
    }
    run.deliveryTime += STEP;
    if (Math.abs(input.steer) < BEAT_SKIP_STEER) run.skipArmed = true;
    else if (run.skipArmed && run.deliveryTime >= BEAT_SKIP_MIN) run.tallySkipped = true;
    run.speed = Math.max(0, run.speed - 58 * STEP);
    // Braking from top speed stops about 17 m on, so even the last scoring metre stays short of the connector.
    run.distance = Math.min(DELIVERY_STOP_LIMIT, run.distance + run.speed * STEP);
    if (run.deliveryTime >= DELIVERY_CUT) {
      run.phase = 'run';
      run.comboBonus = 0;
      // Straight back to the speed the rider braked from, or cruising speed after a slow arrival.
      run.speed = run.relaunch?.speed ?? TOP_SPEED;
      run.skid = 0;
    }
    return;
  }
  if (run.phase !== 'run') return;

  const continuing = run.deliveries > run.section;
  if (!continuing && run.comboTicks > 0 && --run.comboTicks === 0) breakCombo(run);
  if (!continuing) run.elapsed = Math.min(deliveryLimit(run.section), run.elapsed + STEP);
  run.totalTime += STEP;
  run.impact = Math.max(0, run.impact - STEP);
  // The turbo kept from the last course waits for the next one, like its clock.
  if (!continuing) run.boost = Math.max(0, run.boost - STEP);
  if (run.falling !== undefined) {
    run.falling += STEP;
    if (deliverySecondsLeft(run) === 0) {
      breakCombo(run);
      run.order = undefined;
      clearTurbo(run);
      run.phase = 'timeout';
      emit('timeout');
    } else if (run.falling >= 0.5) {
      const bridgeGap = run.course.bridge?.gap;
      const gap = bridgeGap ?? run.course.collapse!.breaks.find(g => run.distance >= g.start && run.distance < g.end)!;
      run.distance = bridgeGap?.recover ?? gap.end + 1;
      run.offset = gap.safe * 2;
      run.lateral = 0;
      run.falling = undefined;
    }
    return;
  }
  if (run.trainBeat !== undefined) {
    run.trainBeat += STEP;
    if (deliverySecondsLeft(run) === 0) {
      breakCombo(run);
      run.order = undefined;
      clearTurbo(run);
      run.phase = 'timeout';
      emit('timeout');
    } else if (run.trainBeat >= TRAIN_BEAT) {
      run.distance = run.course.train!.recover;
      run.offset = 0;
      run.trainBeat = undefined;
    }
    return;
  }
  const previousDistance = run.distance;
  const previousOffset = run.offset;
  const airborne = run.airHeight > 0;
  const alley = Boolean(run.course.alley) && inAlley(run.distance, run.offset);
  run.alley ||= alley;
  const skidDirection = Math.sign(input.steer || run.skid || (run.offset > 0 ? 1 : -1));
  run.skid += (0 - run.skid) * Math.min(1, STEP * 10);
  const speedLimit = run.boost > 0 ? run.boostSpeed : alley ? 39 : TOP_SPEED;
  const acceleration = run.boost > 0 ? 25 : 15;
  const speedCap = Math.max(speedLimit, run.speed - (airborne ? 2 : 19) * STEP);
  run.speed = clamp(run.speed + acceleration * STEP, 0, speedCap);
  const water = run.course.flood?.water;
  if (water && run.distance >= water.start && run.distance < water.end && riderHeight(run) < FLOOD_DEPTH_CLEARANCE) {
    run.speed = Math.min(run.speed, FLOOD_SPEED); // Dragging through the flood is visible and costly.
  }
  updateSand(run, airborne, emit);
  const steeringSpeed = Math.min(11.5, 2.5 + run.speed * 0.35);
  const targetLateral = input.steer * steeringSpeed * (airborne ? 0.55 : 1);
  run.lateral += (targetLateral - run.lateral) * 10 * STEP;
  if (run.speed < 0.3) run.lateral = 0;
  // A made cloud flight never drops below cruising speed.
  if (run.cloudFlight && !run.cloudFlight.fall) run.speed = Math.max(run.speed, TOP_SPEED);
  run.distance += run.speed * STEP;
  run.offset += run.lateral * STEP;
  if (run.ballPush) {
    // A beach ball shoves the rider over about a fifth of a second, never past the road edge.
    const move = Math.sign(run.ballPush) * Math.min(Math.abs(run.ballPush), BALL_PUSH * 5 * STEP);
    const limit = run.course.roadWidth(run.distance) - 0.6;
    run.offset = clamp(run.offset + move, -limit, limit);
    run.ballPush -= move;
    if (Math.abs(run.ballPush) < 1e-6) run.ballPush = 0;
  }
  const clouds = run.course.clouds;
  if (clouds && crossed(run, previousDistance, clouds.start + CLOUD_WARNING)) emit('cloudWarning');
  updateJump(run, previousDistance, previousOffset, emit);
  updateLoosePizza(run, emit);
  const height = riderHeight(run);
  const edge = run.course.roadWidth(run.distance) - 0.55;
  if (Math.abs(run.offset) > edge) {
    run.offset = clamp(run.offset, -edge, edge);
    run.lateral = 0;
    if (!run.cloudCurb) hit(run, -run.offset, emit, 'hit', 'Road edge');
  } else if (run.cloudCurb && !run.cloudFlight && Math.abs(run.offset) < edge - 0.3) run.cloudCurb = false;

  const collapse = run.course.collapse;
  if (collapse) {
    if (previousDistance < collapse.start + 5 && run.distance >= collapse.start + 5) emit('collapseWarning');
    for (const gap of collapse.breaks) {
      const remaining = gap.start - run.distance;
      if (previousDistance < gap.start - TREMOR_LEAD && remaining <= TREMOR_LEAD) emit('tremor');
      if (previousDistance < gap.start - FRACTURE_LEAD && remaining <= FRACTURE_LEAD) emit('fracture');
      if (run.distance >= gap.start && run.distance < gap.end && height === 0 && gap.safe * run.offset < 0.55) {
        // The fall has its own recovery animation, including during wall-hit immunity.
        hit(run, gap.safe, emit, 'fall');
        run.crash = undefined;
        run.collapseOutcome = 'miss';
        breakCombo(run);
        run.falling = 0;
        run.skim = undefined;
        break;
      }
      // Riding the edge of a hole that leaves half the road. The last one can only be jumped, so it pays none.
      if (!gap.safe) continue;
      const id = `hole ${gap.start}`;
      if (run.distance >= gap.start && run.distance < gap.end && height === 0) trackSkim(run, id, gap.safe * run.offset, -gap.safe);
      if (crossed(run, previousDistance, gap.end)) settleSkim(run, id, emit);
    }
  }
  updateSlices(run, previousDistance, previousOffset, height, emit);
  updateMystery(run, previousDistance, previousOffset, height, emit);
  updateBridge(run, previousDistance, height, emit);
  updateTruck(run, previousDistance, height, emit);
  updateFlood(run, previousDistance, height, emit);
  updateHelicopter(run, previousDistance, height, emit);
  updateCrane(run, previousDistance, previousOffset, emit);
  updateTrain(run, previousDistance, previousOffset, height, emit);
  const freight = run.course.freight;
  if (freight && !run.freightOutcome && run.distance >= freight.warning) {
    if (previousDistance < freight.warning) {
      emit('freightWarning');
      if (freight.kind === 'squeeze') emit('awning');
      if (freight.kind === 'pullout') emit('busPullout');
    }
    // Each panel has its own distance (the squeeze staggers two awnings). One contact ends the event.
    for (const panel of freightPose(freight, run.distance)) {
      if (Math.abs(panel.distance - run.distance) > freightReach(panel)) continue;
      // Awnings hang from the curbs and follow the road, so the squeeze is measured across the road.
      // The tour bus is a rigid box at the road heading plus its yaw, tested in world space as it is drawn.
      // Gates and cargo stand square to the street at their own distance.
      const bend = freight.kind === 'squeeze' ? 0 : run.course.center(run.distance) - run.course.center(panel.distance);
      const dx = run.offset + bend - panel.offset;
      const at = freight.kind === 'pullout' ? busFrame(run.course, panel, run.distance, run.offset)
        : { dx, dz: run.distance - panel.distance };
      if (height > panel.height + panel.lift) continue;
      if (!freightContact(panel, at.dx, at.dz)) {
        trackSkim(run, `freight ${panel.distance}`, freightGap(panel, at.dx, at.dz), -dx);
        continue;
      }
      run.freightOutcome = 'hit';
      hit(run, dx, emit, 'freightHit', freight.kind);
      break;
    }
    const passed = freightPose(freight, freight.settle).map(panel => ({ id: `freight ${panel.distance}`, at: panel.distance + freightReach(panel) }));
    const last = Math.max(...passed.map(panel => panel.at));
    if (!run.freightOutcome && run.distance > last && previousDistance <= last) {
      run.freightOutcome = 'clear';
      clearEvent(run, emit, 'freightClear', 300);
    }
    for (const { id, at } of passed) {
      if (run.freightOutcome === 'hit' || run.freightNear || run.distance <= at || previousDistance > at) continue;
      run.freightNear = settleSkim(run, id, emit);
    }
  }
  run.course.hazards.forEach((hazard, index) => {
    const gap = hazard.distance - run.distance;
    const lead = hazard.crossingLead ?? 70;
    if (hazard.crossing && gap < lead) {
      // The beach ball has no warning: its shadow on the road is the tell.
      if (run.hazardAges[index] < 0 && hazard.kind !== 'beachball') {
        emit(hazard.kind === 'pedestrian' ? 'crosswalk' : hazard.kind === 'foodcart' ? 'cartBell' : 'warning');
      }
      // A food cart rolls with the rider's distance, timed as if at top speed, so a turbo cannot
      // move its pass point. Its danger is steering toward the side it rolls to.
      run.hazardAges[index] = hazard.kind === 'foodcart' ? Math.max(run.hazardAges[index], (lead - gap) / ARC_SPEED)
        : Math.max(0, run.hazardAges[index]) + STEP;
    }
    if (run.passedHazards.has(index)) return;
    const halfWidth = hazard.crossing ? hazard.length : hazard.width;
    const halfDepth = hazard.crossing ? hazard.width : hazard.length;
    const offset = hazardOffset(hazard, run.hazardAges[index]);
    const dx = run.offset - offset;
    const clearance = Math.abs(dx) - halfWidth;
    if (hazard.kind === 'beachball') {
      updateBall(run, index, gap, offset, height, emit);
      return;
    }
    if (Math.abs(gap) <= halfDepth + 0.75) {
      const top = hazard.kind === 'pier' ? 7.2 : hazard.kind === 'van' ? 2.6
        : hazard.kind === 'island' ? 1.47 : hazard.kind === 'crates' ? 1.14
        : hazard.kind === 'barrels' ? 1.65 : hazard.kind === 'foodcart' ? FOODCART_TOP : hazard.kind === 'barricade' ? (Math.abs(dx) < 1.52 ? 2.35 : 1.07) : 1.9;
      if (height > top) return;
      if (clearance < run.hazardGaps[index]) {
        run.hazardGaps[index] = clearance;
        run.hazardSides[index] = Math.sign(offset - run.offset);
      }
      if (clearance < 0.52) {
        if (hazard.kind === 'crates') {
          const crate = dx < 0 ? 0 : 1;
          const impacts = run.smashedCrates.get(index) ?? [];
          if (impacts[crate] !== undefined) return;
          run.crateCount++;
          impacts[crate] = run.totalTime;
          run.smashedCrates.set(index, impacts);
          run.speed *= 0.72 + 0.22 * Math.min(run.speed / 17, 1);
          award(run, emit, 'smash', 110);
          riskTurbo(run, emit, 'smash', SMASH_TURBO);
        } else {
          run.passedHazards.add(index);
          const traffic = hazard.kind === 'taxi' || hazard.kind === 'van';
          if (traffic) {
            run.struckTraffic.set(index, {
              offset, side: Math.sign(offset - run.offset || hazard.crossing || offset || 1),
              speed: run.speed, time: run.totalTime,
            });
          }
          hit(run, dx, emit, traffic ? 'traffic' : 'hit', hazard.kind);
        }
      }
    } else if (gap < -halfDepth - 0.75) {
      run.passedHazards.add(index);
      if (!run.smashedCrates.has(index) && run.hazardGaps[index] < NEAR_GAP && run.speed > 12) {
        closeCall(run, run.hazardSides[index] ?? 0, emit, hazard.kind === 'island');
      }
    }
  });

  run.course.pads.forEach((pad, index) => {
    if (height > 0 || run.usedPads.has(index) || run.distance < pad.distance - PAD_HALF_LENGTH || previousDistance > pad.distance + PAD_HALF_LENGTH
      || Math.abs(run.offset - pad.offset) > pad.width) return;
    run.usedPads.add(index);
    addTurbo(run, emit, 'pad', PAD_TURBO);
    run.score += 100;
    emit('pad');
  });
  payWaitingTurbo(run, emit);

  if (!continuing && run.countingJump && run.airHeight > 0 && run.peakHeight > 0
    && !run.onRooftop && run.falling === undefined) run.airTicks++;
  if (run.distance >= 800) run.checkpoint = BAY_CHECKPOINT;
  const atCustomer = run.distance >= BAY_SCORE_START && run.distance <= BAY_SCORE_END
    && Math.abs(run.offset - run.course.deliveryOffset) <= DELIVERY_HALF_WIDTH;
  if (continuing && run.distance >= TRACK_END) {
    run.distance -= TRACK_END;
    run.section++;
    run.course = run.incoming?.course ?? makeCourse(run.section, run.course.seed);
    run.order = run.incoming?.order;
    if (run.order) run.lastOffer = run.order;
    run.incoming = undefined;
    run.orderWon = false;
    run.startHits = run.hits;
    run.startNear = run.closeCalls;
    run.airTicks = run.crateCount = 0;
    run.countedLips.clear();
    run.countingJump = false;
    run.sliceJump = false;
    run.sliceLaunch = run.sliceCatch = undefined;
    run.slicesCollected.clear();
    run.alley = false;
    run.elapsed = 0;
    run.checkpoint = 0;
    run.hazardAges = run.course.hazards.map(() => -1);
    run.hazardGaps = run.course.hazards.map(() => Infinity);
    run.hazardSides = run.course.hazards.map(() => 0);
    run.passedHazards.clear();
    run.smashedCrates.clear();
    run.struckTraffic.clear();
    run.usedPads.clear();
    run.truckOutcome = undefined;
    run.floodOutcome = undefined;
    run.heliOutcome = undefined;
    run.craneOutcome = undefined;
    run.heliHits.clear();
    run.collapseOutcome = undefined;
    run.bridgeOutcome = undefined;
    run.trainOutcome = undefined;
    run.trainBeat = undefined;
    run.cloudOutcome = undefined;
    run.cloudFlight = undefined;
    run.cloudCurb = false;
    run.freightOutcome = undefined;
    run.freightNear = undefined;
    run.skim = undefined;
    run.ballPush = 0;
    run.ballBump = undefined;
    run.sand = undefined;
    run.mystery = 'none';
  } else if (!continuing && deliverySecondsLeft(run) === 0) {
    breakCombo(run);
    run.order = undefined;
    clearTurbo(run);
    run.phase = 'timeout';
    emit('timeout');
  } else if (!continuing && atCustomer && run.airHeight === 0) {
    run.phase = 'delivery';
    run.deliveryTime = 0;
    run.tallySkipped = false;
    run.skipArmed = false;
    run.deliveries++;
    if (run.alley) run.alleyDeliveries++;
    run.orderWon = !!run.order && meetsOrder(run, run.order);
    if (run.orderWon) run.completedOrders++;
    run.skid = skidDirection;
    run.relaunch = { speed: Math.max(run.speed, TOP_SPEED), time: run.totalTime };
    run.comboBonus = tierFor(run.comboCount).bonus;
    breakCombo(run);
    run.mysteryHere = false;
    run.score += run.comboBonus + DELIVERY_POINTS + Math.floor(deliverySecondsLeft(run)) * POINTS_PER_SECOND;
    emit('deliver');
  } else if (!continuing && run.distance > BAY_MISS_DISTANCE) {
    breakCombo(run);
    run.elapsed = Math.min(deliveryLimit(run.section), run.elapsed + MISSED_DELIVERY_PENALTY);
    if (deliverySecondsLeft(run) === 0) {
      run.order = undefined;
      clearTurbo(run);
      run.phase = 'timeout';
      emit('timeout');
      return;
    }
    run.distance = run.checkpoint;
    run.offset = 0;
    run.speed = 7;
    run.lateral = 0;
    clearTurbo(run);
    run.airHeight = 0;
    run.airVelocity = 0;
    run.truckJump = false;
    run.onRooftop = false;
    run.loosePizza = undefined;
    run.cloudFlight = undefined;
    run.cloudCurb = false;
    emit('recovery');
  }
}
