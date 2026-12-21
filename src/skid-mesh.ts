import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { createRibbon } from './skid-marks.ts';

/**
 * The one mesh that draws every tyre mark. It is created once with room for the whole pool; later frames only
 * rewrite its vertex data, so retries and long shifts never add meshes. World-space positions, no parent.
 */
export function createSkidMesh(scene: Scene) {
  const ribbon = createRibbon();
  const mesh = new Mesh('tyre marks', scene);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.hasVertexAlpha = true;
  mesh.alphaIndex = 900;
  mesh.setVerticesData(VertexBuffer.PositionKind, ribbon.positions, true);
  mesh.setVerticesData(VertexBuffer.ColorKind, ribbon.colors, true);
  mesh.setIndices(ribbon.indices);
  const material = new StandardMaterial('tyre marks', scene);
  material.disableLighting = true;
  material.emissiveColor = Color3.White();
  material.diffuseColor = Color3.Black();
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.zOffset = -1;
  mesh.material = material;
  mesh.setEnabled(false);
  let shown = false;

  return {
    ribbon,
    mesh,
    /** Age the marks by elapsed render time and upload whatever changed. */
    update(dt: number) {
      ribbon.update(dt);
      if (ribbon.dirty) {
        mesh.updateVerticesData(VertexBuffer.PositionKind, ribbon.positions);
        mesh.updateVerticesData(VertexBuffer.ColorKind, ribbon.colors);
        ribbon.clean();
      }
      const visible = ribbon.live > 0;
      if (visible !== shown) {
        shown = visible;
        mesh.setEnabled(visible);
      }
    },
    reset() {
      ribbon.reset();
    },
  };
}

export type SkidMesh = ReturnType<typeof createSkidMesh>;
