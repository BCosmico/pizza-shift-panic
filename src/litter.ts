/**
 * Kerbside litter: sparse newspaper, cardboard and leaf clusters that scatter once as the scooter passes.
 *
 * Placement runs on its own cosmetic seed, so route generation in stage.ts is never called or changed and a
 * course always yields the same clusters. The pieces are drawn through the shared sprite batch, so nothing is
 * built per frame; the clusters are plain data and are released with the streamed stretch.
 */
import type { Sprites } from './effects.ts';
import { ALLEY_END, ALLEY_START, BAY_SCORE_START, clamp } from './stage.ts';
import type { Course } from './stage.ts';
import type { Run } from './game.ts';

/** A cluster scatters for this long, then rests (stops drawing). */
export const SCATTER_DURATION = 0.65;
/** The scooter sets a cluster off when it passes within this many metres. */
export const TRIGGER_RANGE = 2;
/** At most this many clusters scatter at once. */
export const MAX_ACTIVE = 2;
/** Pieces in each cluster. */
export const CLUSTER_PIECES = 4;
/** Clusters stop well before the gold bay and the delivery zone. */
export const LITTER_END = BAY_SCORE_START - 48;
/** Free sprite slots left for gameplay effects before decorative litter is dropped. */
export const LITTER_SPRITE_BUDGET = 32;
/** How far ahead resting litter is drawn so the kerbs read as lived-in before it reacts. */
export const LITTER_VIEW_AHEAD = 52;
/** Resting litter is kept for a moment behind the scooter so it does not pop out while still on screen. */
export const LITTER_VIEW_BEHIND = 5;
const RAMP_LEAD = 26;

/** A point in world space. Babylon's Vector3 satisfies it; tests use a plain object. */
export interface WorldPoint {
  x: number;
  y: number;
  z: number;
}

export interface LitterPiece {
  /** Atlas cell from the shared effects batch. */
  frame: number;
  /** Lateral offset from the cluster centre, metres. */
  x: number;
  /** Forward offset from the cluster centre, metres. */
  z: number;
  /** Height above the local road at rest. */
  lift: number;
  size: number;
  /** How far the piece is pushed away from the rider when the cluster scatters. */
  drift: number;
  roll: number;
  spin: number;
}

export interface LitterCluster {
  /** Distance along the stretch. */
  distance: number;
  /** Lateral offset from the road centre: just inside the kerb. */
  offset: number;
  side: -1 | 1;
  pieces: LitterPiece[];
}

/** Road profile the field draws against; `Course` supplies both. */
export interface LitterRoad {
  center(distance: number): number;
  elevation(distance: number): number;
}

function makeRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

/** Cosmetic seed: separate from route generation, so litter never perturbs stage.ts. */
export function litterSeed(course: { seed: number; section: number }) {
  let hash = (course.seed ^ Math.imul(course.section + 1, 0x27d4eb2f)) | 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/** Safe kerb: clear of ramps, dash pads, traffic, holes, water, the freight lane and the bay. */
function clearOfRoute(course: Course, distance: number) {
  if (distance < 40 || distance > LITTER_END) return false;
  if (course.ramps.some((ramp) => distance >= ramp.lip - ramp.length - RAMP_LEAD && distance <= ramp.lip + 10)) return false;
  if (course.pads.some((pad) => Math.abs(pad.distance - distance) < 7)) return false;
  if (course.hazards.some((hazard) => Math.abs(hazard.distance - distance) < 9)) return false;
  if (course.collapse?.breaks.some((gap) => distance >= gap.start - 4 && distance <= gap.end + 4)) return false;
  if (course.bridge && distance >= course.bridge.start + 30 && distance <= course.bridge.gap.recover + 6) return false;
  const water = course.flood?.water;
  if (water && distance >= water.start - 4 && distance <= water.end + 4) return false;
  if (course.freight && distance >= course.freight.warning - 8 && distance <= course.freight.distance + 32) return false;
  if (distance >= ALLEY_START - 8 && distance <= ALLEY_END + 8) return false;
  return true;
}

function makeCluster(course: Course, distance: number, side: -1 | 1, random: () => number,
  frames: readonly number[]): LitterCluster {
  const offset = side * (course.roadWidth(distance) - 0.35 - random() * 0.3);
  const pieces = Array.from({ length: CLUSTER_PIECES }, () => ({
    frame: frames[Math.floor(random() * frames.length)],
    x: (random() - 0.5) * 1.2,
    z: (random() - 0.5) * 1.7,
    lift: 0.07 + random() * 0.07,
    size: 0.48 + random() * 0.26,
    drift: 0.7 + random() * 1.3,
    roll: random() * Math.PI * 2,
    spin: (random() - 0.5) * 10,
  }));
  return { distance, offset, side, pieces };
}

/**
 * Deterministic clusters for one stretch: same seed and section, same litter.
 * `frames` are the effects atlas cells to draw from (paper, cardboard, leaf); world.ts passes FX cells,
 * so this module never loads the atlas and stays unit testable.
 */
export function litterClusters(course: Course, frames: readonly number[]): LitterCluster[] {
  const random = makeRandom(litterSeed(course));
  const clusters: LitterCluster[] = [];
  // Sparse: one cluster every 40 to 64 m, so a stretch carries eight to a dozen.
  for (let distance = 44 + random() * 14; distance < LITTER_END; distance += 40 + random() * 24) {
    // A busy kerb (ramp, pad or hazard) nudges the cluster forward instead of leaving a long empty gap.
    for (let shift = 0; shift <= 16; shift += 8) {
      if (!clearOfRoute(course, distance + shift)) continue;
      clusters.push(makeCluster(course, distance + shift, random() < 0.5 ? -1 : 1, random, frames));
      break;
    }
  }
  return clusters;
}

/** True when the rider is passing the cluster. */
export function inRange(clusterDistance: number, riderDistance: number) {
  return Math.abs(clusterDistance - riderDistance) <= TRIGGER_RANGE;
}

/** Scatter progress 0..1 since the trigger, or -1 before it and once the pieces have settled. */
export function scatterProgress(since: number) {
  if (since < 0 || since >= SCATTER_DURATION) return -1;
  return since / SCATTER_DURATION;
}

/** Where one piece is drawn: pushed away from the rider, lifting and fading out by the end. */
export function litterPose(piece: LitterPiece, progress: number, away: number) {
  const push = progress * progress * (3 - 2 * progress);
  return {
    x: piece.x + away * piece.drift * push,
    z: piece.z + piece.drift * 0.35 * push,
    lift: piece.lift + Math.sin(Math.PI * Math.min(1, progress * 1.15)) * (0.16 + piece.drift * 0.1),
    size: piece.size * (1 + push * 0.3),
    alpha: progress >= 1 ? 0 : clamp(1 - Math.max(0, progress - 0.55) / 0.45, 0, 1),
    roll: piece.roll + piece.spin * push,
  };
}

/**
 * Trigger-once state for a fixed cluster list. `road` and `at` place the pieces in the world;
 * tests pass a flat road and the origin.
 */
export function createLitterField(clusters: LitterCluster[], road: LitterRoad, sprites: Sprites, at: WorldPoint) {
  const triggered = new Uint8Array(clusters.length);
  const active: { index: number; time: number }[] = [];
  let run: unknown;
  let disposed = false;
  return {
    /** Call once per drawn frame from the stretch update. */
    update(current: Run, distance: number, reducedMotion: boolean) {
      if (disposed) return;
      // A retry is a new Run on the same stretch: every cluster is fresh again.
      if (current !== run) {
        run = current;
        triggered.fill(0);
        active.length = 0;
      }
      // Airborne or on the rooftop ramp the scooter never knocks ground litter.
      const grounded = !(current.airHeight > 0) && !current.onRooftop;
      if (!reducedMotion) {
        if (grounded) {
          for (let index = 0; index < clusters.length; index++) {
            if (triggered[index] || !inRange(clusters[index].distance, distance)) continue;
            // Consume the cluster even when the budget is full, so it never pops late behind the rider.
            triggered[index] = 1;
            if (active.length < MAX_ACTIVE) active.push({ index, time: current.totalTime });
          }
        }
        for (let i = active.length - 1; i >= 0; i--) {
          const { index, time } = active[i];
          const progress = scatterProgress(current.totalTime - time);
          if (progress < 0) {
            active.splice(i, 1);
            continue;
          }
          const cluster = clusters[index];
          // Push away from wherever the rider is, so the litter never flies into the scooter.
          const away = Math.sign(cluster.offset - current.offset) || cluster.side;
          for (const piece of cluster.pieces) {
            const pose = litterPose(piece, progress, away);
            const along = cluster.distance + pose.z;
            sprites.add(piece.frame, at.x + road.center(along) + cluster.offset + pose.x,
              at.y + road.elevation(along) + pose.lift, at.z + along, pose.size, pose.alpha, pose.roll);
          }
        }
      } else {
        active.length = 0;
      }
      // Resting clusters ahead (and just behind) keep the kerbs lived-in; reduced motion leaves them still.
      for (let index = 0; index < clusters.length; index++) {
        if (triggered[index]) continue;
        const ahead = clusters[index].distance - distance;
        if (ahead < -LITTER_VIEW_BEHIND || ahead > LITTER_VIEW_AHEAD) continue;
        const cluster = clusters[index];
        const away = Math.sign(cluster.offset - current.offset) || cluster.side;
        for (const piece of cluster.pieces) {
          const pose = litterPose(piece, 0, away);
          const along = cluster.distance + pose.z;
          sprites.add(piece.frame, at.x + road.center(along) + cluster.offset + pose.x,
            at.y + road.elevation(along) + pose.lift, at.z + along, pose.size, pose.alpha, pose.roll);
        }
      }
    },
    /** The stretch is gone: drop every cluster and forget the run. */
    dispose() {
      disposed = true;
      triggered.fill(1);
      active.length = 0;
      run = undefined;
    },
  };
}

/** Kerbside litter for one streamed stretch, placed from the course seed and section alone. */
export function createLitter(course: Course, sprites: Sprites, at: WorldPoint, frames: readonly number[]) {
  return createLitterField(litterClusters(course, frames), course, sprites, at);
}
