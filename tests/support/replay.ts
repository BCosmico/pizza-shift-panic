import { createRun, step } from '../../src/game.ts';
import type { Cue, Run } from '../../src/game.ts';
import { clamp, collapseTarget, eventTarget, STEP } from '../../src/stage.ts';

/** Simulation-only fields a fixed-seed replay must reproduce exactly. Presentation fields are deliberately left out. */
export function simulationState(run: Run) {
  return {
    phase: run.phase, section: run.section, deliveries: run.deliveries, distance: run.distance.toFixed(4), offset: run.offset.toFixed(4),
    speed: run.speed.toFixed(4), elapsed: run.elapsed.toFixed(4), totalTime: run.totalTime.toFixed(4), score: run.score, hits: run.hits,
    closeCalls: run.closeCalls, jumps: run.jumps, comboCount: run.comboCount, comboBonus: run.comboBonus, charge: run.charge.toFixed(4),
    completedOrders: run.completedOrders, crateCount: run.crateCount, bestJump: run.bestJump.toFixed(4),
  };
}

/** Drives a seeded shift with a weaving steering pattern that lines up for each bay, returning a cue log and final state. */
export function replay(seed: number, ticks = 60 * 100, observe: (run: Run, cue: Cue) => void = () => {}) {
  const run = createRun('run', seed);
  const cues: string[] = [];
  for (let tick = 0; tick < ticks && run.phase !== 'timeout'; tick++) {
    const weave = Math.sin(tick * STEP * 0.8 + seed) * 3;
    const ramp = run.course.truck?.ramp;
    const truck = ramp && run.distance > ramp.lip - 50 && run.distance < ramp.lip ? ramp.offset : undefined;
    const target = run.distance > 880 ? run.course.deliveryOffset
      : collapseTarget(run.course, run.distance)?.offset ?? eventTarget(run.course, run.distance)?.offset ?? truck ?? weave;
    const steer = clamp((target - run.offset) * 1.4, -1, 1);
    step(run, { steer }, (cue) => {
      cues.push(`${tick}:${cue}`);
      observe(run, cue);
    });
  }
  return { cues: cues.join(','), state: simulationState(run) };
}
