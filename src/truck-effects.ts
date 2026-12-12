import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { FX } from './effects.ts';
import type { Sprites } from './effects.ts';
import { clamp, TRUCK_HALF_LENGTH } from './stage.ts';
import type { Course, Hazard } from './stage.ts';

export const SCRAPER_REACH = 13;

export interface ScrapeWall {
  x: number;
  from: number;
  to: number;
}

export function createTruckEffects(scene: Scene, root: TransformNode, course: Course,
  cars: readonly Hazard[], walls: readonly ScrapeWall[], sprites: Sprites) {
  const { center, elevation } = course;
  const materials: StandardMaterial[] = [];
  function material(color: string, light: number) {
    const mat = new StandardMaterial('truck effect', scene);
    mat.diffuseColor = Color3.FromHexString(color);
    mat.emissiveColor = mat.diffuseColor.scale(light);
    mat.specularColor = Color3.Black();
    mat.disableLighting = light === 1;
    materials.push(mat);
    return mat;
  }
  root.onDisposeObservable.addOnce(() => materials.forEach((mat) => mat.dispose()));
  const metal = material('#2f2538', 0.17);
  const orange = material('#ff8c35', 1);

  const sparks = [-1, 1].flatMap((side) => Array.from({ length: 10 }, (_, index) => ({ side, index })));
  const explosions = new Map(cars.map((car) => {
    const burst = new TransformNode('car explosion', scene);
    burst.parent = root;
    burst.setEnabled(false);
    burst.position.set(center(car.distance) + car.offset, elevation(car.distance) + 1, car.distance);
    const fragments = Array.from({ length: 12 }, (_, index) => {
      const mesh = CreateBox('car debris', {
        width: index < 4 ? 0.75 : 0.18, height: 0.14, depth: index < 4 ? 0.54 : 0.46,
      }, scene);
      mesh.parent = burst;
      mesh.material = index < 4 ? metal : orange;
      mesh.isPickable = false;
      return mesh;
    });
    return [car, { burst, fragments }] as const;
  }));

  return {
    scrape(truckZ: number | undefined, time: number, speed: number, reducedMotion: boolean) {
      for (const { side, index } of sparks) {
        if (truckZ === undefined || (reducedMotion && index >= 4)) continue;
        const age = ((time * (2.5 + index * 0.06) + index * 0.31) % 1) * 0.34;
        const contactZ = truckZ - TRUCK_HALF_LENGTH + age * speed;
        const truckX = center(contactZ + TRUCK_HALF_LENGTH);
        const wall = walls.find(({ x, from, to }) => contactZ > from && contactZ < to
          && (x - truckX) * side > 0 && (x - truckX) * side <= SCRAPER_REACH);
        if (!wall) continue;
        const x = root.position.x + wall.x - side * (0.25 + age * (4 + index % 4));
        const y = root.position.y + elevation(contactZ) + 1.25 + age * (3 + index % 5) - 13 * age ** 2;
        const z = root.position.z + contactZ + age * (5 + index % 4);
        const fade = 1 - age * 2.6;
        sprites.add(FX.spark + index % 2, x, y, z, 1.5 * Math.max(0.3, fade), 1, age * 9 * side);
        // A few sparks leave a puff of smoke behind.
        if (index % 4 === 0) sprites.add(FX.smoke + Math.min(5, Math.floor(age / 0.34 * 6)), x, y + 0.5 + age * 3, z, 2.6, 0.8 - age * 1.4);
      }
    },
    impact(car: Hazard, age: number, reducedMotion: boolean) {
      const explosion = explosions.get(car);
      if (!explosion) return;
      const { burst, fragments } = explosion;
      burst.setEnabled(age < 1.85);
      if (age >= 1.85) return;
      const base = burst.position.add(root.position);
      for (let index = 0; index < 10; index++) {
        const fire = index < 6;
        const since = age - (fire ? index * 0.035 : (index - 6) * 0.13);
        const lifetime = fire ? 0.58 : 1.45;
        if (since < 0 || since >= lifetime || (reducedMotion && index % 2)) continue;
        const progress = since / lifetime;
        const angle = index * 2.4;
        const spread = since * (fire ? 5 : 2);
        const x = base.x + Math.sin(angle) * spread;
        const y = base.y + 0.45 + since * (fire ? 5 : 4.2);
        const z = base.z + Math.cos(angle) * spread - since * 3;
        const size = fire ? 0.9 + 6 * Math.sin(Math.PI * progress) : 2.2 + progress * 4;
        // Fire cycles through the impact flash then the flame; smoke rises through its puff frames.
        sprites.add(fire ? (progress < 0.45 ? FX.star + Math.min(2, Math.floor(progress * 7)) : FX.flame + 3 + Math.min(2, Math.floor(progress * 5)))
          : FX.smoke + Math.min(5, Math.floor(progress * 6)),
        x, y, z, size, clamp((1 - progress) * (fire ? 2.2 : 1.3), 0, 1), angle);
      }
      fragments.forEach((piece, index) => {
        piece.setEnabled(age < 0.94 && (!reducedMotion || index < 4));
        if (!piece.isEnabled()) return;
        const angle = index * 2.4;
        piece.position.set(Math.sin(angle) * age * (6 + index % 4),
          Math.max(-0.7, age * (9 + index % 5 * 2) - 14 * age ** 2),
          age * (Math.cos(angle) * 7 - 11));
        piece.rotation.set(age * 8, angle + age * 6, age * (6 + index));
        piece.scaling.setAll(Math.min(1, (0.94 - age) * 5));
      });
    },
  };
}
