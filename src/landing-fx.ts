import type { Touchdown } from './game.ts';
import type { FX, Sprites } from './effects.ts';

/** Atlas cells the landing effects use (pass `FX`; kept as a parameter so this module has no image import). */
export type LandingFrames = Pick<typeof FX, 'dust' | 'splash' | 'spark'>;

export type LandingStyle = 'dust' | 'spray' | 'sparks';

/** Downward speed in m/s from which a metal or rooftop landing throws sparks. Softer ones kick up dust. */
export const HARD_IMPACT = 4;
/** Most particles one touchdown spawns, and the size of the pool. */
export const MAX_PARTICLES = 6;
const POOL = 24;

/**
 * Pick the response from surface data the simulation reported. `rain` is the atmosphere's wet value: a dry-road
 * touchdown only turns to spray while it is actually raining. Water is never inferred from a nearby flood,
 * and an unknown surface defaults to dust.
 */
export function landingStyle(touchdown: Pick<Touchdown, 'surface' | 'impact'>, rain = 0): LandingStyle {
  switch (touchdown.surface) {
    case 'wet': return 'spray';
    case 'metal':
    case 'roof': return touchdown.impact >= HARD_IMPACT ? 'sparks' : 'dust';
    case 'road': return rain > 0.6 ? 'spray' : 'dust';
    default: return 'dust';
  }
}

export const landingCount = (impact: number) => Math.min(MAX_PARTICLES, Math.max(3, Math.round(2 + impact * 0.45)));

interface Particle {
  live: boolean;
  style: LandingStyle;
  x: number; y: number; z: number; floor: number;
  vx: number; vy: number; vz: number;
  age: number; life: number; size: number; roll: number; index: number;
}

/**
 * A fixed pool of landing particles drawn through the shared sprite batch. `spawn` fills free slots only, so a
 * burst can never grow past POOL sprites, and `draw` adds one sprite per live particle.
 */
export function createLandingFx(sprites: Pick<Sprites, 'add'>, frames: LandingFrames) {
  const pool: Particle[] = Array.from({ length: POOL }, () => ({
    live: false, style: 'dust', x: 0, y: 0, z: 0, floor: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, size: 1, roll: 0, index: 0,
  }));
  let live = 0;

  function claim() {
    for (const particle of pool) if (!particle.live) return particle;
    return undefined;
  }

  return {
    /**
     * Fan out from the contact point. (sideX, sideZ) is the unit vector across the scooter, so the fan opens left
     * and right of the road whichever way the rider is turned. Returns how many particles were spawned.
     */
    spawn(style: LandingStyle, impact: number, x: number, y: number, z: number, sideX: number, sideZ: number) {
      const count = landingCount(impact);
      const power = Math.min(1, 0.45 + impact / 14);
      let spawned = 0;
      for (let i = 0; i < count; i++) {
        const particle = claim();
        if (!particle) break;
        const side = i % 2 ? 1 : -1;
        const rank = i >> 1;
        const speed = side * (style === 'dust' ? 5 + rank * 1.8 : style === 'spray' ? 2.2 + rank * 1.1 : 1.6 + rank * 0.9) * power;
        Object.assign(particle, {
          live: true, style, age: -i * 0.02, index: i,
          life: style === 'dust' ? 0.45 : style === 'spray' ? 0.36 : 0.28,
          floor: y, x: x + side * 0.45 * sideX, y: y + (style === 'dust' ? 0.3 : 0.1), z: z + side * 0.45 * sideZ - 0.4 + rank * 0.5,
          vx: speed * sideX, vz: speed * sideZ + (rank - 1) * 0.6,
          vy: style === 'dust' ? 0.9 : style === 'spray' ? 3.4 * power + rank * 0.5 : 2.4 * power + rank * 0.7,
          size: (style === 'dust' ? 1.5 : style === 'spray' ? 0.8 : 0.55) * (0.7 + 0.5 * power),
          roll: (i * 1.7) % 6.28,
        });
        live++;
        spawned++;
      }
      return spawned;
    },
    /** Age every particle by `step` seconds of render time and queue its sprite. */
    draw(step: number) {
      for (const particle of pool) {
        if (!particle.live) continue;
        particle.age += step;
        if (particle.age > particle.life) {
          particle.live = false;
          live--;
          continue;
        }
        if (particle.age < 0) continue;
        const { age, life, style } = particle;
        const t = age / life;
        const drift = 1 - t * 0.5;
        if (style === 'dust') {
          sprites.add(frames.dust + Math.min(2, Math.floor(t * 3)), particle.x + particle.vx * age * drift,
            particle.y + particle.vy * age * 0.5, particle.z + particle.vz * age * drift, particle.size + t * 2.2, 0.95 * (1 - t));
        } else if (style === 'spray') {
          sprites.add(frames.splash + Math.min(2, Math.floor(t * 3)), particle.x + particle.vx * age,
            Math.max(particle.floor, particle.y + particle.vy * age - 9 * age * age), particle.z + particle.vz * age, particle.size + t * 0.5, 1 - t * t);
        } else {
          sprites.add(frames.spark + particle.index % 2, particle.x + particle.vx * age,
            Math.max(particle.floor, particle.y + particle.vy * age - 12 * age * age), particle.z + particle.vz * age, particle.size * (1.2 - t * 0.6), 1 - t, particle.roll);
        }
      }
    },
    clear() {
      for (const particle of pool) particle.live = false;
      live = 0;
    },
    get active() { return live; },
    capacity: POOL,
  };
}

export type LandingFx = ReturnType<typeof createLandingFx>;
