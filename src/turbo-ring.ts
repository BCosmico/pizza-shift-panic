import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';

/** The short orange ring that opens on the road behind the rear wheel when the turbo lights. */
export function createTurboRing(scene: Scene) {
  const size = 64;
  const texture = new DynamicTexture('turbo ring', size, scene, false, DynamicTexture.NEAREST_SAMPLINGMODE);
  const context = texture.getContext() as CanvasRenderingContext2D;
  for (const [radius, width, color] of [[26, 9, 'rgba(255,140,32,.75)'], [26, 4, '#fff3d2']] as const) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
    context.stroke();
  }
  texture.hasAlpha = true;
  texture.update(false);
  const material = new StandardMaterial('turbo ring', scene);
  material.diffuseTexture = material.emissiveTexture = texture;
  material.useAlphaFromDiffuseTexture = true;
  material.emissiveColor = Color3.White();
  material.diffuseColor = material.specularColor = Color3.Black();
  material.disableLighting = true;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.zOffset = -3;
  const mesh = CreateGround('turbo ring', { width: 1, height: 1 }, scene);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.setEnabled(false);

  /** `t` is 0..1 through its life, or undefined to hide it. `ground` is the road under the scooter. */
  return (t: number | undefined, scooter: Vector3, ground: number, pitch: number, yaw: number) => {
    mesh.setEnabled(t !== undefined);
    if (t === undefined) return;
    const open = 1 - (1 - t) ** 2;
    const back = 1.2 + open * 1.4;
    mesh.position.set(scooter.x - Math.sin(yaw) * back, ground + 0.07 + Math.tan(pitch) * back, scooter.z - Math.cos(yaw) * back);
    mesh.rotation.set(pitch, yaw, 0);
    mesh.scaling.setAll(1.6 + open * 4.6);
    material.alpha = 1 - t * t;
  };
}
