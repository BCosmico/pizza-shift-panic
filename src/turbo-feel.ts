/**
 * Pure timing for how the stacking turbo looks and sounds: the dial ring, the chain steps and the sputter at the end.
 * The simulation owns the timer (`run.boost`); the HUD, the audio and world.ts each read it through these.
 */
import { clamp } from './stage.ts';
import { SUPER_TIME, type Run, type TurboGain } from './game.ts';

/** Turbo seconds that fill the dial ring. A full ring is what lights Super Turbo. More keeps it full, with a brighter edge. */
export const RING_FULL = SUPER_TIME;
/** How much larger the flame burns in Super Turbo. */
export const SUPER_FLAME = 1.1;
/** The flame sputters for this long before the turbo runs out. */
export const SPUTTER = 0.5;
/** Additions after ignition that still raise the flame and the whoosh. */
export const MAX_CHAIN_STEP = 5;

/** 0..1 of the dial ring. */
export const ringFill = (boost: number) => clamp(boost / RING_FULL, 0, 1);
export const ringOverflows = (boost: number) => boost > RING_FULL;

/** Flame size, 1 while running, shrinking through the last half second. Flickers unless motion is reduced. */
export function flameLevel(boost: number, time: number, reducedMotion = false) {
  if (boost <= 0) return 0;
  if (boost >= SPUTTER) return 1;
  const left = boost / SPUTTER;
  if (reducedMotion) return 0.45 + left * 0.55;
  // Two uneven beats, so it reads as an engine running dry rather than a fade.
  const beat = Math.sin(time * 58) + Math.sin(time * 37);
  return (0.3 + left * 0.5) * (beat > 0.2 ? 1 : 0.35);
}

type TurboState = Pick<Run, 'boost' | 'turboGain' | 'turboLost'>;

export interface TurboFrame {
  /** The latest addition, only on the first frame that sees it. */
  gain?: TurboGain;
  /** The addition started the turbo from nothing. */
  ignited: boolean;
  /** 0 for the ignition, then one more per addition while the turbo keeps running, up to MAX_CHAIN_STEP. */
  step: number;
  /** A wipeout ended a running turbo since the last frame. */
  lost: boolean;
}

/** Reads one run's turbo once per drawn frame. A retry is a new Run, so it starts quiet. */
export function createTurboTrace() {
  let run: TurboState | undefined;
  let seq = 0;
  let lost = 0;
  let boost = 0;
  let step = 0;
  return (next: TurboState): TurboFrame => {
    const latest = next.turboGain?.seq ?? 0;
    const known = run === next;
    // An addition already gone by this frame, as when landing into traffic, was never seen or heard.
    const added = known && next.boost > 0 ? latest - seq : 0;
    // Two additions on one tick can light and stack at once, so ignition is read from the last frame, not the record.
    const ignited = added > 0 && boost <= 0;
    if (added > 0) step = Math.min(MAX_CHAIN_STEP, ignited ? added - 1 : step + added);
    else if (next.boost <= 0) step = 0;
    const result = { gain: added > 0 ? next.turboGain : undefined, ignited, step, lost: known && next.turboLost > lost };
    run = next;
    seq = latest;
    lost = next.turboLost;
    boost = next.boost;
    return result;
  };
}
