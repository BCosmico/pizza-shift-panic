/**
 * Exhaust presentation for the boost: entry detection, the ignition puff, the 70 ms backfire flash and the
 * warm core at full boost. Everything here is pure (or one tiny closure) so the timing rules are unit tested
 * without a scene; world.ts owns the sprite batch and the emitter pose.
 */
import { clamp } from './stage.ts';

/** How long the backfire flash lasts, in seconds. */
export const BACKFIRE_DURATION = 0.07;
/** How long the single ignition puff lasts, in seconds. */
export const IGNITION_DURATION = 0.26;
/** Boost seconds remaining where the core flame is fully lit. */
export const CORE_FULL_BOOST = 1.2;
/** Boost seconds remaining where the core flame starts to show. */
export const CORE_MIN_BOOST = 0.6;
/** Free sprite slots the exhaust smoke leaves for gameplay effects before it stops emitting. */
export const SMOKE_SPRITE_BUDGET = 60;

/** The boost state of the previously drawn frame. */
export interface BoostTrace {
  /** The Run that frame belonged to. A retry is a new Run, so it never counts as an entry. */
  run: unknown;
  boost: number;
}

export function noBoost(): BoostTrace {
  return { run: undefined, boost: 0 };
}

/**
 * True only on the drawn frame where this same Run's boost goes from empty to firing.
 * A boost refreshed while it is already running keeps `trace.boost > 0`, so it is not an entry.
 */
export function boostEntry(trace: BoostTrace, run: { boost: number }) {
  return trace.run === run && trace.boost <= 0 && run.boost > 0;
}

/** 0..1 strength of the warm core, from the boost seconds remaining. */
export function boostCore(boost: number) {
  return clamp((boost - CORE_MIN_BOOST) / (CORE_FULL_BOOST - CORE_MIN_BOOST), 0, 1);
}

/** Advances the backfire flash: a new entry re-arms it, otherwise it counts down by `step`. */
export function backfire(remaining: number, entry: boolean, step: number) {
  if (entry) return BACKFIRE_DURATION;
  return Math.max(0, remaining - Math.max(0, step));
}

/** Advances the ignition puff the same way, over its own (longer) life. */
export function ignition(remaining: number, entry: boolean, step: number) {
  if (entry) return IGNITION_DURATION;
  return Math.max(0, remaining - Math.max(0, step));
}

/** Drawn-frame tracker: consumes the run's boost state once per frame and reports what to draw. */
export function createExhaustFx() {
  const trace = noBoost();
  let flash = 0;
  let puff = 0;
  return {
    /** Call once per drawn frame, before the flame sprites. A turbo `resting` through a delivery fires again after it. */
    frame(run: { boost: number }, step: number, resting = false) {
      const entry = !resting && boostEntry(trace, run);
      trace.run = run;
      trace.boost = resting ? 0 : run.boost;
      flash = backfire(flash, entry, step);
      puff = ignition(puff, entry, step);
      return { entry, backfire: flash, ignition: puff };
    },
  };
}
