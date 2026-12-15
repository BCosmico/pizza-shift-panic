import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { FX, type Sprites } from './effects.ts';
import { DELIVERY_END, DELIVERY_HALF_WIDTH, DELIVERY_START, type Course } from './stage.ts';

/** A translucent light curtain on the scoring boundary, with an open view of the road. */
export function buildDeliveryZone(root: TransformNode, course: Course, sprites: Sprites) {
  const mesh = new Mesh('delivery lights', root.getScene());
  mesh.parent = root;
  mesh.isPickable = false;
  const { center, elevation, deliveryOffset } = course;
  mesh.position.y = elevation(DELIVERY_START);
  const positions: number[] = [], colors: number[] = [], indices: number[] = [], uvs: number[] = [];
  // Fade the scrolling bands into the pavement and sky without moving the boundary.
  const profile = [[0.04, 0], [0.16, 1], [1.45, 1], [1.85, 0]];
  function column(z: number, side: number) {
    const start = positions.length / 3;
    const x = center(z) + deliveryOffset + side * DELIVERY_HALF_WIDTH;
    for (const [height, alpha] of profile) {
      const i = positions.length / 3;
      positions.push(x, elevation(z) - mesh.position.y + height, z);
      uvs.push(0, height / 0.46);
      colors.push(1, 1, 1, alpha);
      if (start && i > start) {
        const j = i - profile.length;
        indices.push(j - 1, j, i, j - 1, i, i - 1);
      }
    }
  }
  for (let z = DELIVERY_START; z <= DELIVERY_END; z++) column(z, -1);
  for (let z = DELIVERY_END; z >= DELIVERY_START; z--) column(z, 1);
  column(DELIVERY_START, -1);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  data.uvs = uvs;
  data.applyToMesh(mesh);
  mesh.hasVertexAlpha = true;
  const mat = new StandardMaterial('delivery glow', root.getScene());
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  // One repeating stripe with a bright core and a translucent halo.
  const stripe = [28, 28, 32, 42, 64, 112, 220, 255, 255, 220, 112, 64, 42, 32, 28, 28];
  const pixels = Uint8Array.from(stripe.flatMap(alpha => [255, 255, 255, alpha]));
  const bands = RawTexture.CreateRGBATexture(pixels, 1, stripe.length, root.getScene(), false, false,
    Texture.BILINEAR_SAMPLINGMODE);
  bands.wrapV = Texture.WRAP_ADDRESSMODE;
  mat.opacityTexture = bands;
  mesh.material = mat;
  mesh.onDisposeObservable.addOnce(() => mat.dispose(false, true));
  const gold = Color3.FromHexString('#ffda30');
  const green = Color3.FromHexString('#50ff99');
  const z = DELIVERY_START + 1;
  const x = center(z) + deliveryOffset;
  const y = elevation(z) + 3.45;
  return (distance: number, time: number, delivered: boolean, reducedMotion: boolean) => {
    mat.emissiveColor = delivered ? green : gold;
    const moving = !reducedMotion && !delivered;
    bands.vOffset = moving ? -(time * 2.5 % 1) : 0;
    mat.alpha = moving ? 0.78 + 0.22 * Math.cos(time * 4 * Math.PI) : 1;
    // Keep the rider visible through the camera sweep after braking.
    mesh.scaling.y = delivered ? 0.45 : 1;
    const gap = DELIVERY_START - distance;
    if (delivered || gap < -1 || gap > 100) return;
    const bob = reducedMotion ? 0 : 0.18 * Math.sin(time * 6);
    sprites.add(FX.slice, root.position.x + x, root.position.y + y + bob, root.position.z + z,
      3.45, Math.min(1, (100 - gap) / 15, (gap + 1) / 6), 0.19);
  };
}
