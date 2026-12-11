import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { clamp, TRUCK_HALF_LENGTH } from './stage.ts';
import type { Course, Hazard } from './stage.ts';

export const SCRAPER_REACH = 13;

export interface ScrapeWall {
  x: number;
  from: number;
  to: number;
}

export function createTruckEffects(scene: Scene, root: TransformNode, course: Course,
  cars: readonly Hazard[], walls: readonly ScrapeWall[]) {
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
  const hot = material('#fff3a3', 1);
  const orange = material('#ff8c35', 1);
  const red = material('#e14424', 1);
  const smoke = material('#514052', 0.27);
  const metal = material('#2f2538', 0.17);

  const sparks = [-1, 1].flatMap((side) => Array.from({ length: 10 }, (_, index) => {
    const mesh = CreateBox('wall scrape spark', { width: 0.16, height: 0.16, depth: 1.15 }, scene);
    mesh.parent = root;
    mesh.material = index % 3 === 0 ? hot : orange;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return { mesh, side, index };
  }));
  const explosions = new Map(cars.map((car) => {
    const burst = new TransformNode('car explosion', scene);
    burst.parent = root;
    burst.setEnabled(false);
    burst.position.set(center(car.distance) + car.offset, elevation(car.distance) + 1, car.distance);
    const clouds = Array.from({ length: 10 }, (_, index) => {
      const mesh = CreateIcoSphere('explosion cloud', { radius: 1, subdivisions: 1 }, scene);
      mesh.parent = burst;
      mesh.material = index < 6 ? [hot, orange, red][index % 3] : smoke;
      mesh.isPickable = false;
      return mesh;
    });
    const fragments = Array.from({ length: 12 }, (_, index) => {
      const mesh = CreateBox('car debris', {
        width: index < 4 ? 0.75 : 0.18, height: 0.14, depth: index < 4 ? 0.54 : 0.46,
      }, scene);
      mesh.parent = burst;
      mesh.material = index < 4 ? metal : index % 3 === 0 ? hot : orange;
      mesh.isPickable = false;
      return mesh;
    });
    return [car, { burst, clouds, fragments }] as const;
  }));

  return {
    scrape(truckZ: number | undefined, time: number, speed: number, reducedMotion: boolean) {
      for (const { mesh, side, index } of sparks) {
        if (truckZ === undefined || (reducedMotion && index >= 4)) {
          mesh.setEnabled(false);
          continue;
        }
        const age = ((time * (2.5 + index * 0.06) + index * 0.31) % 1) * 0.34;
        const contactZ = truckZ - TRUCK_HALF_LENGTH + age * speed;
        const truckX = center(contactZ + TRUCK_HALF_LENGTH);
        const wall = walls.find(({ x, from, to }) => contactZ > from && contactZ < to
          && (x - truckX) * side > 0 && (x - truckX) * side <= SCRAPER_REACH);
        mesh.setEnabled(Boolean(wall));
        if (!wall) continue;
        mesh.position.set(wall.x - side * (0.25 + age * (4 + index % 4)),
          elevation(contactZ) + 1.25 + age * (3 + index % 5) - 13 * age ** 2,
          contactZ + age * (5 + index % 4));
        mesh.rotation.set(-0.25, -side * 0.36, 0);
        mesh.scaling.setAll(1.25 - age * 2.8);
      }
    },
    impact(car: Hazard, age: number, reducedMotion: boolean) {
      const explosion = explosions.get(car);
      if (!explosion) return;
      const { burst, clouds, fragments } = explosion;
      burst.setEnabled(age < 1.85);
      if (age >= 1.85) return;
      clouds.forEach((cloud, index) => {
        const fire = index < 6;
        const since = age - (fire ? index * 0.035 : (index - 6) * 0.13);
        const lifetime = fire ? 0.58 : 1.45;
        cloud.setEnabled(since >= 0 && since < lifetime && (!reducedMotion || index % 2 === 0));
        if (!cloud.isEnabled()) return;
        const progress = since / lifetime;
        const angle = index * 2.4;
        const spread = since * (fire ? 5 : 2);
        cloud.position.set(Math.sin(angle) * spread, 0.45 + since * (fire ? 5 : 4.2),
          Math.cos(angle) * spread - since * 3);
        cloud.rotation.set(since * 1.4, angle, since);
        const size = fire ? 0.48 + 4.3 * Math.sin(Math.PI * progress) : 1.2 + progress * 2.4;
        cloud.scaling.setAll(size);
        cloud.visibility = clamp((1 - progress) * (fire ? 2.2 : 1.3), 0, 1);
      });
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
