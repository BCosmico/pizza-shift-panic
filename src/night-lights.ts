import { Constants } from '@babylonjs/core/Engines/constants.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { TRACK_END } from './stage.ts';

export function lightMaterial(scene: Scene, name: string, color: string) {
  const material = new StandardMaterial(name, scene);
  material.disableLighting = true;
  material.backFaceCulling = false;
  material.alphaMode = Constants.ALPHA_ADD;
  material.emissiveColor = Color3.FromHexString(color);
  material.alpha = 0;
  return material;
}

// Each row gives the distance, half-width and brightness of the center vertex.
const lampRows = [[-7, 0.6, 0], [-4.6, 3.2, 0.38], [-2.3, 4.7, 0.82],
  [0, 5, 1], [2.3, 4.7, 0.82], [4.6, 3.2, 0.38], [7, 0.6, 0]];
const headlightRows = [[0, 0.21, 0], [1.2, 0.46, 1], [3.1, 0.83, 0.82],
  [5.5, 1.15, 0.50], [8, 1.45, 0.25], [11, 1.7, 0]];
const scooterRows = [[-3.1, 0.22, 0], [-1.6, 0.65, 0.55], [0, 0.98, 1],
  [2, 1.27, 0.68], [4.1, 1.5, 0.26], [6.4, 1.62, 0]];

export function createLightPatch(root: TransformNode, material: StandardMaterial, kind: 'lamp' | 'vehicle' | 'scooter',
  groundHeight: (z: number, x: number) => number) {
  const rows = kind === 'lamp' ? lampRows : kind === 'vehicle' ? headlightRows : scooterRows;
  const moving = kind !== 'lamp';
  const mesh = new Mesh(material.name, root.getScene());
  mesh.parent = root;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.applyFog = false;
  if (moving) {
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.setEnabled(false);
  }
  const positions = new Float32Array(rows.length * 9);
  const colors = new Float32Array(rows.length * 12).fill(1);
  const indices = [];
  for (let row = 0; row < rows.length; row++) {
    colors[row * 12 + 3] = 0;
    colors[row * 12 + 7] = rows[row][2];
    colors[row * 12 + 11] = 0;
    if (row === rows.length - 1) break;
    const vertex = row * 3;
    indices.push(vertex, vertex + 1, vertex + 3, vertex + 1, vertex + 4, vertex + 3,
      vertex + 1, vertex + 2, vertex + 4, vertex + 2, vertex + 5, vertex + 4);
  }
  mesh.hasVertexAlpha = true;
  mesh.setVerticesData(VertexBuffer.PositionKind, positions, true);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  mesh.setIndices(indices);
  return {
    mesh,
    place(x: number, z: number, yaw = 0, widthScale = 1) {
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      rows.forEach(([reach, width], row) => {
        for (let side = -1; side <= 1; side++) {
          const lateral = width * widthScale * side;
          const px = x + sin * reach + cos * lateral;
          const groundZ = z + cos * reach - sin * lateral;
          const pz = kind === 'scooter' ? groundZ : Math.max(-35, Math.min(TRACK_END, groundZ));
          const vertex = row * 9 + (side + 1) * 3;
          positions[vertex] = px;
          positions[vertex + 1] = groundHeight(pz, px) + 0.085;
          positions[vertex + 2] = pz;
        }
      });
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions, !moving);
    },
  };
}

export const scooterLampPitch = 0.19;
export const scooterLampReach = 18;

export function createScooterBeam(rider: TransformNode, emitter: Vector3) {
  const beam = new Mesh('scooter headlamp cone', rider.getScene());
  beam.parent = rider;
  beam.position.copyFrom(emitter);
  beam.rotation.x = scooterLampPitch;
  const material = lightMaterial(rider.getScene(), 'scooter headlamp air', '#fff0b7');
  beam.material = material;
  beam.isPickable = false;
  beam.applyFog = false;
  beam.hasVertexAlpha = true;
  beam.setEnabled(false);

  // Two intersecting light ribbons give the cone a low-poly silhouette.
  beam.setVerticesData(VertexBuffer.PositionKind, [
    0, 0, 0, -0.12, 0, 0.24, 0, 0, 0.24, 0.12, 0, 0.24,
    -1, 0, 1, 0, 0, 1, 1, 0, 1,
    0, -0.1, 0.24, 0, 0.1, 0.24, 0, -0.58, 1, 0, 0.58, 1,
  ]);
  const colors = new Float32Array(11 * 4).fill(1);
  [1, 0, 0.68, 0, 0, 0, 0, 0, 0, 0, 0].forEach((alpha, i) => { colors[i * 4 + 3] = alpha; });
  beam.setVerticesData(VertexBuffer.ColorKind, colors);
  beam.setIndices([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2, 2, 5, 6, 2, 6, 3,
    0, 7, 2, 0, 2, 8, 7, 9, 5, 7, 5, 2, 2, 5, 10, 2, 10, 8]);
  return { mesh: beam, material };
}

export function findLightHit(origin: Vector3, direction: Vector3, height: (z: number, x: number) => number) {
  let clearance = origin.y - height(origin.z, origin.x);
  if (clearance <= 0) return 0;
  for (let distance = 0.5; distance <= scooterLampReach; distance += 0.5) {
    const x = origin.x + direction.x * distance;
    const z = origin.z + direction.z * distance;
    const next = origin.y + direction.y * distance - height(z, x);
    if (next <= 0) return distance - 0.5 * (1 - clearance / (clearance - next));
    clearance = next;
  }
  return undefined;
}
