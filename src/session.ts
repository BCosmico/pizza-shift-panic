import type { Cue, Run } from './game.ts';
import { BAY_MISS_DISTANCE } from './stage.ts';

// Where the course's mega event begins. Its opening segment is labelled with the event, wherever the event sits.
function eventOrigin(course: Run['course']) {
  return course.collapse?.start ?? course.bridge?.start ?? course.flood?.start ?? course.helicopter?.start
    ?? course.crane?.start ?? course.train?.start ?? course.clouds?.start ?? course.truck?.start ?? 0;
}

export type Device = 'keyboard' | 'touch' | 'gamepad' | 'pointer' | 'unknown';
const signals = new Set<Cue>(['truckClear', 'truckHit', 'escape', 'perfect', 'fall', 'freightHit',
  'floodHit', 'floodClear', 'heliHit', 'heliClear', 'craneHit', 'craneClear', 'trainHit', 'trainClear', 'cloudMiss', 'cloudClear', 'bridgeClear', 'freightClear', 'rooftop', 'recovery', 'deliver', 'timeout', 'hit', 'traffic', 'slice', 'sliceSet']);

// One in-memory report per page. No identifiers, storage writes or network transport.
export function createSession(build: string, test: boolean, now = performance.now.bind(performance)) {
  const events: object[] = [];
  let attempt = 0;
  let activeMs = 0;
  let since: number | undefined;
  let steered = false;
  let alleySection = -1;
  let hits = 0;
  let frames = 0;
  let slowFrames = 0;
  let frameMs = 0;
  const segments: Record<string, { frames: number; slow: number; ms: number }> = {};
  let input: Device = 'unknown';
  const elapsed = () => Math.round(activeMs + (since === undefined ? 0 : now() - since));
  function log(name: string, run?: Run, detail?: string) {
    events.push({ name, attempt, input, activeMs: elapsed(), detail,
      ...(run && { seed: run.course.seed, delivery: run.section + 1, district: run.course.district,
        variants: run.course.sections, distance: Math.round(run.distance), offset: +run.offset.toFixed(2) }) });
  }
  function riding(value: boolean) {
    if (value && since === undefined) since = now();
    if (!value && since !== undefined) {
      activeMs += now() - since;
      since = undefined;
    }
  }
  log('entry');
  return {
    riding,
    device(value: Device) { input = value; },
    start(run: Run, previous: Run['phase'], daily: boolean) {
      riding(false);
      attempt++;
      hits = 0;
      steered = false;
      alleySection = -1;
      log(previous === 'timeout' ? 'retry' : previous === 'menu' ? 'start' : 'restart', run, daily ? 'daily' : 'regular');
    },
    frame(run: Run, steer: number, ms: number) {
      if (run.phase !== 'run') return;
      if (ms > 0) {
        const origin = eventOrigin(run.course);
        const segment = run.deliveries > run.section ? 'connector' : run.distance >= origin && run.distance < (run.course.clouds ? run.course.eventSpan.end : origin + 220)
          ? run.course.event
          : run.course.freight && run.distance >= run.course.freight.warning && run.distance <= run.course.freight.distance + 20 ? run.course.freight.kind : run.course.district;
        const bucket = segments[segment] ??= { frames: 0, slow: 0, ms: 0 };
        bucket.frames++;
        bucket.ms += ms;
        if (ms > 34) bucket.slow++;
        frames++;
        frameMs += ms;
        if (ms > 34) slowFrames++;
      }
      if (!steered && steer) { steered = true; log('steer', run); }
      if (run.alley && alleySection !== run.section) {
        alleySection = run.section;
        log('alley', run);
      }
    },
    cue(run: Run, cue: Cue) {
      if (cue === 'go') { riding(true); log('go', run); }
      if (hits < run.hits) { hits = run.hits; log('wipeout', run, run.contact); }
      if (cue === 'recovery' || (cue === 'timeout' && run.distance > BAY_MISS_DISTANCE)) log('missedBay', run);
      if (signals.has(cue)) log(cue, run);
      if (cue === 'timeout' || cue === 'deliver') riding(false);
    },
    unlock(id: string) { log('unlock', undefined, id); },
    /** A Mystery Box just won, on the road or by beating an event. The prize is left out. */
    box(where: string, run: Run) { log('box', run, where); },
    ticket(id: string, run?: Run) { log('ticket', run, id); },
    rank(rank: number, run?: Run) { log('rank', run, String(rank)); },
    medal(id: string, run?: Run) { log('medal', run, id); },
    stamp(count: number, run?: Run) { log('stamp', run, String(count)); },
    report: () => ({ build, test, attempts: attempt, activeMs: elapsed(), frames, slowFrames, segments,
      fps: frameMs ? Math.round(frames * 1000 / frameMs) : null, events: events.slice() }),
  };
}

// A single loading stall should not reduce resolution. Require two poor windows.
export function frameBudget() {
  let frames = 0;
  let duration = 0;
  let poor = 0;
  return (ms: number) => {
    if (ms <= 0 || ms > 250) return false;
    duration += ms;
    frames++;
    if (duration < 2000) return false;
    poor = frames * 1000 / duration < 28 ? poor + 1 : 0;
    duration = frames = 0;
    return poor >= 2;
  };
}
