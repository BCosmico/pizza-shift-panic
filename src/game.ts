import {
  clamp, DELIVERY_END, DELIVERY_HALF_WIDTH, DELIVERY_START, hazardOffset, inAlley, makeCourse, roadWidth, STEP, TRACK_END,
} from './stage.ts';
import type { Course } from './stage.ts';

export const LIMIT = 47;
export const TOP_SPEED = 32;
export const PAD_SPEED = 44;
export const BRAKE_POWER = 63;
export const DELIVERY_CUT = 5;
export const MISSED_DELIVERY_PENALTY = 6;
const DELIVERY_POINTS = 500;
const POINTS_PER_SECOND = 25;

export function deliveryTally(run: Run) {
  const seconds = Math.max(0, Math.floor(LIMIT - run.elapsed));
  const timePoints = seconds * POINTS_PER_SECOND;
  const progress = clamp((run.deliveryTime - 1.25) / 2.25, 0, 1);
  const counted = Math.floor(timePoints * progress);
  return {
    seconds, timePoints, counted, pointsPerSecond: POINTS_PER_SECOND,
    deliveryPoints: DELIVERY_POINTS, total: Math.floor(run.score - timePoints + counted),
  };
}
export type Phase = 'menu' | 'countdown' | 'run' | 'delivery' | 'timeout';
export type Cue = 'go' | 'hit' | 'traffic' | 'warning' | 'crosswalk' | 'pad' | 'near' | 'boost' | 'launch' | 'land'
  | 'smash' | 'deliver' | 'timeout' | 'recovery';

export interface Input {
  throttle: number;
  brake: number;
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
}

export interface Run {
  phase: Phase;
  section: number;
  course: Course;
  deliveries: number;
  deliveryTime: number;
  totalTime: number;
  skid: number;
  brakeHeld: boolean;
  bite: number;
  distance: number;
  offset: number;
  speed: number;
  lateral: number;
  elapsed: number;
  countdown: number;
  charge: number;
  boost: number;
  boostSpeed: number;
  airHeight: number;
  airVelocity: number;
  peakHeight: number;
  bestJump: number;
  jumps: number;
  score: number;
  hits: number;
  closeCalls: number;
  alley: boolean;
  drift: boolean;
  impact: number;
  crash?: Crash;
  checkpoint: number;
  hazardAges: number[];
  hazardGaps: number[];
  passedHazards: Set<number>;
  smashedHazards: Set<number>;
  struckTraffic: Map<number, TrafficImpact>;
  usedPads: Set<number>;
}

export function createRun(phase: Phase = 'menu'): Run {
  const course = makeCourse(0);
  return {
    phase, section: 0, course, deliveries: 0, deliveryTime: 0, totalTime: 0, skid: 0, brakeHeld: false, bite: 0,
    distance: 0, offset: 0, speed: 0, lateral: 0, elapsed: 0, countdown: 2.5,
    charge: 35, boost: 0, boostSpeed: PAD_SPEED, airHeight: 0, airVelocity: 0, peakHeight: 0,
    bestJump: 0, jumps: 0, score: 0, hits: 0, closeCalls: 0, alley: false, drift: false,
    impact: 0, checkpoint: 0, hazardAges: course.hazards.map(() => -1),
    hazardGaps: course.hazards.map(() => Infinity), passedHazards: new Set(), smashedHazards: new Set(),
    struckTraffic: new Map(), usedPads: new Set(),
  };
}

function hit(run: Run, direction: number, emit: (cue: Cue) => void, cue: 'hit' | 'traffic' = 'hit') {
  if (run.impact > 0) {
    if (cue === 'traffic') emit(cue);
    return;
  }
  run.crash = {
    section: run.section, distance: run.distance, offset: run.offset, height: run.airHeight,
    speed: run.speed, side: Math.sign(direction || -run.lateral || 1), time: run.totalTime,
  };
  run.impact = 0.65;
  run.speed *= 0.65;
  run.boost = 0;
  run.hits++;
  run.score = Math.max(0, run.score - 75);
  emit(cue);
}

function startBoost(run: Run, speed: number, duration: number) {
  const carriedSpeed = run.boost > 0 ? run.boostSpeed : 0;
  run.boostSpeed = Math.max(speed, carriedSpeed);
  run.boost = Math.max(duration, run.boost);
}

function updateJump(run: Run, previousDistance: number, emit: (cue: Cue) => void) {
  if (run.airHeight > 0) {
    run.airVelocity -= 20 * STEP;
    run.airHeight = Math.max(0, run.airHeight + run.airVelocity * STEP);
    run.peakHeight = Math.max(run.peakHeight, run.airHeight);
    if (run.airHeight > 0) return;
    const height = run.peakHeight;
    run.bestJump = Math.max(run.bestJump, height);
    run.jumps++;
    // Both the immediate speed kick and the time it lasts scale with peak height.
    const kick = 4 + height * 1.18;
    startBoost(run, Math.min(56, TOP_SPEED + kick), 0.55 + height * 0.15);
    run.speed = Math.min(run.boostSpeed, run.speed + kick);
    run.charge = Math.min(100, run.charge + height * 2.4);
    run.score += Math.round(height * 45);
    emit('land');
    return;
  }
  const ramp = run.course.ramps.find(({ lip, offset, halfWidth }) =>
    previousDistance < lip && run.distance >= lip && Math.abs(run.offset - offset) <= halfWidth);
  if (!ramp) return;
  run.airHeight = ramp.rise;
  run.peakHeight = ramp.rise;
  run.airVelocity = ramp.kick * clamp(run.speed / TOP_SPEED, 0.35, 1.22);
  emit('launch');
}

export function step(run: Run, input: Input, emit: (cue: Cue) => void) {
  if (run.phase === 'countdown') {
    run.countdown -= STEP;
    if (run.countdown <= 0) {
      run.phase = 'run';
      emit('go');
    }
    return;
  }
  if (run.phase === 'delivery') {
    run.deliveryTime += STEP;
    run.speed = Math.max(0, run.speed - 58 * STEP);
    run.distance = Math.min(DELIVERY_END + 3, run.distance + run.speed * STEP);
    if (run.deliveryTime >= DELIVERY_CUT) {
      run.phase = 'run';
      run.speed = 13;
      run.skid = 0;
    }
    return;
  }
  if (run.phase !== 'run') return;

  const continuing = run.deliveries > run.section;
  if (!continuing) run.elapsed += STEP;
  run.totalTime += STEP;
  run.impact = Math.max(0, run.impact - STEP);
  run.boost = Math.max(0, run.boost - STEP);
  const previousDistance = run.distance;
  const airborne = run.airHeight > 0;
  const brake = airborne ? input.brake * 0.14 : input.brake;
  const hardBrake = !airborne && brake > 0.45;
  if (hardBrake && !run.brakeHeld && run.speed > 9) run.bite = 0.16;
  run.brakeHeld = hardBrake;
  run.bite = Math.max(0, run.bite - STEP);
  const alley = inAlley(run.distance, run.offset);
  run.alley ||= alley;
  run.drift = !airborne && input.brake > 0.2 && run.speed > 8 && Math.abs(input.steer) > 0.22;
  const skidDirection = Math.sign(input.steer || run.skid || (run.offset > 0 ? 1 : -1));
  const skidTarget = hardBrake && run.speed > 5 ? skidDirection * (run.drift ? 1 : 0.65) : 0;
  run.skid += (skidTarget - run.skid) * Math.min(1, STEP * (hardBrake ? 19 : 10));
  if (input.throttle > 0.3 && run.charge >= 50 && run.boost === 0 && !airborne && brake < 0.1
      && !continuing && run.distance < DELIVERY_START - 55) {
    run.charge -= 50;
    startBoost(run, PAD_SPEED + 4, 2.05);
    emit('boost');
  }
  if (!airborne && brake >= 0.35) run.boost = 0;
  const speedLimit = run.boost > 0 ? run.boostSpeed : alley ? 39 : TOP_SPEED;
  const acceleration = brake > 0.1
    ? -((run.drift ? 34 : BRAKE_POWER) + (run.bite > 0 ? 25 : 0)) * brake
    : input.throttle * (run.boost > 0 ? 25 : 15) - (1 - input.throttle) * 4.7;
  const speedCap = Math.max(speedLimit, run.speed - (airborne ? 2 : 19) * STEP);
  run.speed = clamp(run.speed + acceleration * STEP, 0, speedCap);
  if (hardBrake && run.distance > DELIVERY_START - 7 && run.distance < DELIVERY_START) {
    run.speed = Math.max(7, run.speed);
  }
  const steeringSpeed = Math.min(11.5, 2.5 + run.speed * 0.35);
  const targetLateral = input.steer * steeringSpeed * (airborne ? 0.55 : run.drift ? 1.32 : 1);
  run.lateral += (targetLateral - run.lateral) * (run.drift ? 4.5 : 10) * STEP;
  if (run.speed < 0.3) run.lateral = 0;
  run.distance += run.speed * STEP;
  run.offset += run.lateral * STEP;
  updateJump(run, previousDistance, emit);
  const edge = roadWidth(run.distance) - 0.55;
  if (Math.abs(run.offset) > edge) {
    run.offset = clamp(run.offset, -edge, edge);
    run.lateral = 0;
    hit(run, -run.offset, emit);
  }

  if (run.drift) {
    run.charge = Math.min(100, run.charge + 18 * STEP);
    run.score += 22 * STEP;
  }

  run.course.hazards.forEach((hazard, index) => {
    const gap = hazard.distance - run.distance;
    if (hazard.crossing && gap < 70) {
      if (run.hazardAges[index] < 0) emit(hazard.kind === 'pedestrian' ? 'crosswalk' : 'warning');
      run.hazardAges[index] = Math.max(0, run.hazardAges[index]) + STEP;
    }
    if (run.passedHazards.has(index)) return;
    const halfWidth = hazard.crossing ? hazard.length : hazard.width;
    const halfDepth = hazard.crossing ? hazard.width : hazard.length;
    const offset = hazardOffset(hazard, run.hazardAges[index]);
    const clearance = Math.abs(run.offset - offset) - halfWidth;
    if (Math.abs(gap) <= halfDepth + 0.75) {
      if (run.airHeight > (hazard.kind === 'van' ? 2.6 : 1.9)) return;
      run.hazardGaps[index] = Math.min(run.hazardGaps[index], clearance);
      if (clearance < 0.52) {
        run.passedHazards.add(index);
        if (hazard.kind === 'crates' && run.speed >= 17) {
          run.smashedHazards.add(index);
          run.speed *= 0.94;
          run.charge = Math.min(100, run.charge + 12);
          run.score += 110;
          emit('smash');
        } else {
          const traffic = hazard.kind === 'taxi' || hazard.kind === 'van';
          if (traffic) {
            run.struckTraffic.set(index, {
              offset, side: Math.sign(offset - run.offset || hazard.crossing || offset || 1),
              speed: run.speed, time: run.totalTime,
            });
          }
          hit(run, run.offset - offset, emit, traffic ? 'traffic' : 'hit');
        }
      }
    } else if (gap < -halfDepth - 0.75) {
      run.passedHazards.add(index);
      if (run.hazardGaps[index] < 1.8 && run.speed > 12) {
        run.closeCalls++;
        run.score += 150;
        run.charge = Math.min(100, run.charge + 22);
        emit('near');
      }
    }
  });

  run.course.pads.forEach((pad, index) => {
    if (run.airHeight > 0 || run.usedPads.has(index) || run.distance < pad.distance - 2 || previousDistance > pad.distance + 2
      || Math.abs(run.offset - pad.offset) > pad.width) return;
    run.usedPads.add(index);
    startBoost(run, PAD_SPEED, 1.45);
    run.speed = Math.max(run.speed, 38);
    run.charge = Math.min(100, run.charge + 19);
    run.score += 100;
    emit('pad');
  });

  if (run.distance >= 800) run.checkpoint = 900;
  const atCustomer = run.distance >= DELIVERY_START && run.distance <= DELIVERY_END
    && Math.abs(run.offset - run.course.deliveryOffset) <= DELIVERY_HALF_WIDTH;
  if (continuing && run.distance >= TRACK_END) {
    run.distance -= TRACK_END;
    run.section++;
    run.course = makeCourse(run.section);
    run.elapsed = 0;
    run.checkpoint = 0;
    run.hazardAges = run.course.hazards.map(() => -1);
    run.hazardGaps = run.course.hazards.map(() => Infinity);
    run.passedHazards.clear();
    run.smashedHazards.clear();
    run.struckTraffic.clear();
    run.usedPads.clear();
  } else if (!continuing && run.elapsed >= LIMIT) {
    run.phase = 'timeout';
    emit('timeout');
  } else if (!continuing && atCustomer && run.airHeight === 0) {
    run.phase = 'delivery';
    run.deliveryTime = 0;
    run.deliveries++;
    run.skid = skidDirection;
    run.boost = 0;
    run.score += DELIVERY_POINTS + Math.max(0, Math.floor(LIMIT - run.elapsed)) * POINTS_PER_SECOND;
    emit('deliver');
  } else if (!continuing && run.distance > DELIVERY_END + 12) {
    run.elapsed = Math.min(LIMIT, run.elapsed + MISSED_DELIVERY_PENALTY);
    run.distance = run.checkpoint;
    run.offset = 0;
    run.speed = 7;
    run.lateral = 0;
    run.boost = 0;
    run.airHeight = 0;
    run.airVelocity = 0;
    emit('recovery');
  }
}
