import { Vector3, type Matrix } from '@babylonjs/core/Maths/math.vector.js';
import { FX, type Sprites } from './effects.ts';

// Reuse the shared billboard pool. Reconstruct each short-lived particle from the
// riding clock so pauses freeze it and a broken streak leaves no residual trail.
export function createComboEffects(sprites: Sprites) {
  const point = Vector3.Zero();
  return (pose: Matrix, tier: number, time: number, reduced: boolean, blue: boolean) => {
    if (tier <= 1) return;
    const frame = Math.floor(time * 18);
    // One fire at a time: the combo's flames turn blue with Super Turbo.
    const fire = blue ? FX.superFlame : FX.flame;
    if (reduced) {
      // Static pair of tail lights, tucked outside the rear cowl.
      for (let side = -1; side <= 1; side += 2) {
        Vector3.TransformCoordinatesFromFloatsToRef(side * .26, .63, -1.16, pose, point);
        sprites.add(tier >= 2 ? fire : FX.spark, point.x, point.y, point.z, .34, .9);
      }
      return;
    }

    for (let i = 0; i < 6; i++) {
      const t = (time * 4 + i / 6) % 1;
      const side = i % 2 ? 1 : -1;
      Vector3.TransformCoordinatesFromFloatsToRef(side * (.18 + t * .61), .19 + Math.sin(t * Math.PI) * .32,
        -1 - 1.65 * t, pose, point);
      sprites.add(FX.spark, point.x, point.y, point.z, .46 * (1 - .5 * t), 1 - t, side * t * 5);
    }
    if (tier < 2) return;

    Vector3.TransformCoordinatesFromFloatsToRef(.34, .42, -1.31, pose, point);
    sprites.add(fire + frame % 6, point.x, point.y, point.z, .78, .95, -.25);
    if (tier < 3) return;

    // Axles match the modeled scooter. Keep the hub and tread visible.
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1;
      Vector3.TransformCoordinatesFromFloatsToRef(side * .22, .39, i < 2 ? -.82 : .84, pose, point);
      sprites.add(fire + (frame + i) % 6, point.x, point.y, point.z, tier === 5 ? .96 : .68, .87, -.22 * side, 1.3);
    }
    if (tier < 4) return;

    const count = tier === 5 ? 6 : 3;
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const t = (time * 2.8 + i / count) % 1;
      const size = .82 - .32 * t;
      Vector3.TransformCoordinatesFromFloatsToRef(side * (.45 + .62 * t), .4 + .44 * t, -1.3 - 3.2 * t, pose, point);
      sprites.add(fire + (frame + i) % 6, point.x, point.y, point.z, size * 1.4, 1 - t);
      sprites.add(FX.slice, point.x, point.y, point.z, size, 1 - t * t, side * t * 4);
    }
  };
}
