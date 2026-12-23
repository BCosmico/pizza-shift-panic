import type { Cue } from './game.ts';

/** Optional impact pause (plan section 4). Off unless the page has ?impactPause. */
export const IMPACT_HOLD = 0.05;

/** Event-scale wipeouts only. Road edges, barricades, sinkhole falls, landings and close calls never pause. */
export const MAJOR_IMPACTS: ReadonlySet<Cue> = new Set(['traffic', 'truckHit', 'freightHit', 'heliHit', 'floodHit', 'craneHit', 'trainHit', 'cloudMiss']);

/**
 * Holds the live frame loop for a short time after a major impact. The hold is consumed from elapsed frame time
 * before it reaches the fixed-step accumulator, so held time is never simulated later and the 60 Hz step is unchanged.
 */
export function createImpactHold(seconds = IMPACT_HOLD) {
  let remaining = 0;
  let pending = false;
  return {
    get holding() {
      return remaining > 0;
    },
    /** Called from the impact cue, inside the tick that processed it. */
    trigger() {
      remaining = seconds;
      pending = true;
    },
    /** Elapsed frame time left for the simulation after the hold takes its share. */
    consume(elapsed: number) {
      const used = Math.min(remaining, Math.max(0, elapsed));
      remaining -= used;
      return elapsed - used;
    },
    /**
     * After each fixed step: if that step triggered the hold, the residual accumulator time from the same frame is
     * held first, so steps after the impact in that frame do not run. Returns the accumulator to keep.
     */
    afterStep(accumulator: number) {
      if (!pending) return accumulator;
      pending = false;
      return this.consume(accumulator);
    },
    clear() {
      remaining = 0;
      pending = false;
    },
  };
}

export type ImpactHold = ReturnType<typeof createImpactHold>;

/**
 * The live loop's fixed-step drain, shared by main.ts and the timing tests: runs `tick` for each whole step in the
 * accumulator and lets a hold triggered inside a tick take the rest of this frame's time first.
 * Returns the accumulator left for interpolation (always below one step).
 */
export function drainSteps(accumulator: number, step: number, hold: ImpactHold, tick: () => void) {
  while (accumulator >= step) {
    tick();
    accumulator -= step;
    accumulator = hold.afterStep(accumulator);
  }
  return accumulator;
}
