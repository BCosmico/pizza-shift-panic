/**
 * Pure helpers for the delivery-beat sounds. They hold no audio nodes, so Node tests can exercise
 * the once-per-event and rate-limit rules directly.
 */

export type BeatEvent = 'catch' | 'cheer';
/** A cue that is later than this behind its time (a stalled tab) is skipped, not played out of sync. */
export const LATE_LIMIT = 0.3;

/**
 * Fires each beat event once per delivery as `deliveryTime` crosses its time. Only the delivery phase
 * of a successful delivery exists in the simulation, so a missed delivery never reaches it. Resets when
 * the run object changes (retry), the phase is left, or the time moves backwards (next delivery).
 */
export function createBeatTrigger(times: Record<BeatEvent, number>) {
  let owner: object | undefined;
  let previous = -1;
  const fired = new Set<BeatEvent>();

  function reset() {
    previous = -1;
    fired.clear();
  }

  return {
    /** Returns the events that fire for this observation (usually none). */
    update(run: object, phase: string, deliveryTime: number): BeatEvent[] {
      if (owner !== run) {
        owner = run;
        reset();
      }
      if (phase !== 'delivery') {
        reset();
        return [];
      }
      if (deliveryTime < previous) reset();
      const events: BeatEvent[] = [];
      for (const event of ['catch', 'cheer'] as const) {
        const at = times[event];
        if (fired.has(event) || deliveryTime < at) continue;
        fired.add(event);
        if (deliveryTime - at <= LATE_LIMIT) events.push(event);
      }
      previous = deliveryTime;
      return events;
    },
  };
}

/**
 * Rate limiter for the coin ticks on the tips plate. A tick plays at most once per `gap` seconds, so a
 * 50-coin burst stays a light patter. Ticks that follow each other closely climb a pitch ladder, which
 * resets after a pause.
 */
export function createTickLimiter(gap = 0.04, ladder = 6, chain = 0.18) {
  let lastTick = -Infinity;
  let step = 0;
  return {
    /** Returns the pitch step (0 to ladder - 1) to play at `now`, or undefined to stay silent. */
    take(now: number): number | undefined {
      if (now < lastTick) lastTick = -Infinity;
      if (now - lastTick < gap) return undefined;
      step = now - lastTick <= chain ? Math.min(ladder - 1, step + 1) : 0;
      lastTick = now;
      return step;
    },
    reset() {
      lastTick = -Infinity;
      step = 0;
    },
  };
}
