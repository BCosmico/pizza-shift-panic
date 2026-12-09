import {
  clamp, DELIVERY_END, DELIVERY_START, hazardOffset, hazards, inAlley, pads, ramps, roadWidth, STEP,
} from './stage.ts';

export const LIMIT = 47;
export const TOP_SPEED = 32;
export const PAD_SPEED = 44;
export const BRAKE_POWER = 33;
export type Phase = 'menu' | 'countdown' | 'run' | 'delivered' | 'timeout';
export type Cue = 'go' | 'hit' | 'warning' | 'pad' | 'near' | 'boost' | 'launch' | 'land'
  | 'smash' | 'deliver' | 'timeout' | 'recovery';

export interface Input {
  throttle: number;
  brake: number;
  steer: number;
  boost: boolean;
}

export interface Run {
  phase: Phase;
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
  checkpoint: number;
  hazardAges: number[];
  hazardGaps: number[];
  passedHazards: Set<number>;
  smashedHazards: Set<number>;
  usedPads: Set<number>;
}

export function createRun(phase: Phase = 'menu'): Run {
  return {
    phase, distance: 0, offset: 0, speed: 0, lateral: 0, elapsed: 0, countdown: 2.5,
    charge: 35, boost: 0, boostSpeed: PAD_SPEED, airHeight: 0, airVelocity: 0, peakHeight: 0,
    bestJump: 0, jumps: 0, score: 0, hits: 0, closeCalls: 0, alley: false, drift: false,
    impact: 0, checkpoint: 0, hazardAges: hazards.map(() => -1),
    hazardGaps: hazards.map(() => Infinity), passedHazards: new Set(), smashedHazards: new Set(), usedPads: new Set(),
  };
}

function hit(run: Run, emit: (cue: Cue) => void) {
  if (run.impact > 0) return;
  run.impact = 0.65;
  run.speed *= 0.65;
  run.boost = 0;
  run.hits++;
  run.score = Math.max(0, run.score - 75);
  emit('hit');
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
  const ramp = ramps.find(({ lip, offset, halfWidth }) =>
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
  if (run.phase !== 'run') return;

  run.elapsed += STEP;
  run.impact = Math.max(0, run.impact - STEP);
  run.boost = Math.max(0, run.boost - STEP);
  const previousDistance = run.distance;
  const airborne = run.airHeight > 0;
  const brake = airborne ? input.brake * 0.14 : input.brake;
  const alley = inAlley(run.distance, run.offset);
  run.alley ||= alley;
  run.drift = !airborne && input.brake > 0.2 && run.speed > 12 && Math.abs(input.steer) > 0.3;
  if (input.boost && run.charge >= 50 && run.boost === 0 && !airborne && brake < 0.1) {
    run.charge -= 50;
    startBoost(run, PAD_SPEED + 4, 2.05);
    emit('boost');
  }
  if (!airborne && brake >= 0.35) run.boost = 0;
  const speedLimit = run.boost > 0 ? run.boostSpeed : alley ? 39 : TOP_SPEED;
  const acceleration = brake > 0.1
    ? -(run.drift ? 11 : BRAKE_POWER) * brake
    : input.throttle * (run.boost > 0 ? 25 : 15) - (1 - input.throttle) * 4.7;
  const speedCap = Math.max(speedLimit, run.speed - (airborne ? 2 : 19) * STEP);
  run.speed = clamp(run.speed + acceleration * STEP, 0, speedCap);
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
    hit(run, emit);
  }

  if (run.drift) {
    run.charge = Math.min(100, run.charge + 18 * STEP);
    run.score += 22 * STEP;
  }

  hazards.forEach((hazard, index) => {
    const gap = hazard.distance - run.distance;
    if (hazard.crossing && gap < 70) {
      if (run.hazardAges[index] < 0) emit('warning');
      run.hazardAges[index] = Math.max(0, run.hazardAges[index]) + STEP;
    }
    if (run.passedHazards.has(index)) return;
    const halfWidth = hazard.crossing ? hazard.length : hazard.width;
    const halfDepth = hazard.crossing ? hazard.width : hazard.length;
    const clearance = Math.abs(run.offset - hazardOffset(hazard, run.hazardAges[index])) - halfWidth;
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
          hit(run, emit);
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

  pads.forEach((pad, index) => {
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
  const atCustomer = run.distance >= DELIVERY_START && run.distance <= DELIVERY_END && Math.abs(run.offset) <= 6.8;
  if (run.elapsed >= LIMIT) {
    run.phase = 'timeout';
    emit('timeout');
  } else if (atCustomer && run.speed <= 6.5 && run.airHeight === 0) {
    run.phase = 'delivered';
    run.score += 500 + Math.floor(LIMIT - run.elapsed) * 25;
    emit('deliver');
  } else if (run.distance > DELIVERY_END + 12) {
    run.elapsed = Math.min(LIMIT, run.elapsed + 4);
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

export function medal(run: Run) {
  if (run.elapsed <= 29 && run.hits <= 1) return 'GOLD';
  if (run.elapsed <= 35 && run.hits <= 3) return 'SILVER';
  return 'BRONZE';
}
