import { Constants } from '@babylonjs/core/Engines/constants.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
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

export function createLightPatch(root: TransformNode, material: StandardMaterial, moving: boolean,
  groundHeight: (z: number, x: number) => number) {
  const rows = moving ? headlightRows : lampRows;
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
          const pz = Math.max(-35, Math.min(TRACK_END, z + cos * reach - sin * lateral));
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
