/**
 * What a turbo addition and its loss look like around the scooter: sparks drawn into the exhaust, a ring on the road,
 * a flare of the flame and the dark puff of a wipeout. Everything moves with the scooter, because anything left in the
 * road is behind the camera within a tenth of a second. The timer itself lives in game.ts and its timing in turbo-feel.ts.
 */
import { clamp } from './stage.ts';
import { superTurbo, type Run } from './game.ts';
import type { FX, Sprites } from './effects.ts';
import { createTurboTrace, flameLevel, MAX_CHAIN_STEP, SUPER_FLAME } from './turbo-feel.ts';

/** Atlas cells used here (passed in so this module has no image import). */
export type TurboFrames = Pick<typeof FX, 'spark' | 'smoke' | 'shadow'>;

export const SPARK_LIFE = 0.42;
const SPARKS_PER_CALL = 9;
/** Two close calls on one tick, or in quick succession, still fit. */
export const SPARK_POOL = 27;
export const RING_LIFE = 0.4;
export const FLARE_LIFE = 0.28;
/** Outlasts the crash's bright burst (0.35 s), which would hide it. */
export const PUFF_LIFE = 1;
const PUFFS = 7;
/** Exhaust in rider space. */
const EXHAUST = [0, 0.6, -1.5] as const;

/** Where spark `index` is after `t` of its life, in rider space: out along the hazard's side, then into the exhaust. */
export function sparkPath(side: number, index: number, t: number): [number, number, number] {
  const spread = (index * 5 % SPARKS_PER_CALL) / (SPARKS_PER_CALL - 1);
  const from = [side * (1.5 + spread * 0.9), 0.35 + (index % 3) * 0.55, 1.5 - spread * 1.6];
  const over = [side * (2.7 + spread * 0.5), 1 + (index % 3) * 0.4, -1.3];
  const u = t * t * (3 - 2 * t); // Peels off, then is drawn in.
  const at = (i: number) => (1 - u) ** 2 * from[i] + 2 * u * (1 - u) * over[i] + u * u * EXHAUST[i];
  return [at(0), at(1), at(2)];
}

interface Spark { side: number; index: number; age: number }
export type Place = (x: number, y: number, z: number) => { x: number; y: number; z: number };

export function createTurboFx(sprites: Pick<Sprites, 'add' | 'free'>, frames: TurboFrames) {
  const read = createTurboTrace();
  const sparks: Spark[] = [];
  let run: unknown;
  let ring = 0;
  let flare = 0;
  let puff = 0;
  let step = 0;
  let level = 0;
  /** Super Turbo as drawn: like everything else here, it waits for a touchdown's hold to end. */
  let blue = false;
  /** The last frame was in a delivery beat, where a kept turbo does not burn. */
  let rested = false;

  function clear() {
    sparks.length = 0;
    ring = flare = puff = 0;
  }

  return {
    /**
     * Once per drawn frame. While `held` (a touchdown that must read first) nothing new starts, and an addition is
     * picked up when the hold ends. A turbo kept through a delivery is out while `resting` and flares up again after it.
     * Returns the flame's size, 0 when it is out.
     */
    frame(next: Run, dt: number, time: number, { held, reduced, resting = false }: { held: boolean; reduced: boolean; resting?: boolean }) {
      if (next !== run) {
        clear();
        rested = false;
      }
      run = next;
      for (const spark of sparks) spark.age += dt;
      while (sparks.length && sparks[0].age >= SPARK_LIFE) sparks.shift();
      ring = Math.max(0, ring - dt);
      flare = Math.max(0, flare - dt);
      puff = Math.max(0, puff - dt);
      if (!held) {
        const turbo = read(next);
        step = turbo.step;
        const lit = superTurbo(next) && !blue;
        blue = superTurbo(next);
        if (reduced) clear();
        else {
          if (turbo.gain) {
            flare = FLARE_LIFE;
            if (turbo.ignited || lit) ring = RING_LIFE;
            if (turbo.gain.source === 'near') {
              for (let i = 0; i < SPARKS_PER_CALL && sparks.length < SPARK_POOL; i++) {
                // An unknown side sends them down both.
                sparks.push({ side: turbo.gain.side || (i % 2 ? 1 : -1), index: i, age: 0 });
              }
            }
          }
          if (turbo.lost) {
            sparks.length = ring = flare = 0;
            puff = PUFF_LIFE;
          }
          if (rested && !resting && next.boost > 0) {
            flare = FLARE_LIFE;
            ring = RING_LIFE;
          }
        }
        rested = resting;
      }
      const steady = flameLevel(next.boost, time, reduced);
      const pop = reduced ? 0 : (flare / FLARE_LIFE) ** 2 * 0.55;
      level = held || resting ? 0 : steady * (1 + (step / MAX_CHAIN_STEP) * 0.4 + pop) * (blue ? SUPER_FLAME : 1);
      return level;
    },
    /** Queues the sparks and the wipeout puff. `place` turns rider space into world space, and `placeSmoke` the same
     * for the scooter as a whole, since a crash shrinks and hides the rider. */
    draw(place: Place, placeSmoke: Place) {
      for (const { side, index, age } of sparks) {
        const t = age / SPARK_LIFE;
        // A short tail of three makes a streak that shows its direction even in one frame.
        for (let tail = 0; tail < 2; tail++) {
          const back = t - tail * 0.07;
          if (back < 0) continue;
          const at = place(...sparkPath(side, index, back));
          sprites.add(frames.spark + (index + tail) % 2, at.x, at.y, at.z, (0.95 - 0.35 * t) * (tail ? 0.6 : 1), tail ? 0.6 : 1, t * 5 * side);
        }
      }
      if (puff > 0) {
        const t = 1 - puff / PUFF_LIFE;
        for (let i = 0; i < PUFFS; i++) {
          const spread = (i / (PUFFS - 1) - 0.5) * 2;
          const at = placeSmoke(spread * (0.4 + t * 1.5), 0.6 + (i % 3) * 0.35 + t * 1.7, -1.8 - (i % 2) * 0.5 - t);
          const size = 1.1 + t * 1.5;
          const alpha = clamp(1.5 - t * 1.5, 0, 1);
          // A soot core inside each puff. The first smoke cells are the dark ones.
          sprites.add(frames.smoke + Math.min(2, Math.floor(t * 2 + i % 2)), at.x, at.y, at.z, size, alpha, spread * t);
          sprites.add(frames.shadow, at.x, at.y, at.z, size * 0.9, alpha * 0.75);
        }
      }
    },
    /** 0..1 through the road ring's life, or undefined when it is not showing. */
    get ring() { return ring > 0 ? 1 - ring / RING_LIFE : undefined; },
    /** The flame and the road ring burn blue. */
    get blue() { return blue; },
    /** Test hook. */
    inspect: () => ({ level, blue, step, sparks: sparks.length, side: sparks[0]?.side ?? 0, ring: ring > 0, puff: puff > 0, flare: flare > 0 }),
  };
}
