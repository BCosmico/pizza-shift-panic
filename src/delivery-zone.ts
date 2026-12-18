import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { FX, type Sprites } from './effects.ts';
import { bayPadExtent, type Course } from './stage.ts';

export { bayPadExtent };

const PAD_LIFT = 0.07;
const CHEVRON_PITCH = 5;

/** The gold pad: base, chevrons pointing down the road, and start and end lines, over the whole scoring length. */
function buildPad(root: TransformNode, course: Course) {
  const { start, end, offset, halfWidth } = bayPadExtent(course);
  const { center, elevation } = course;
  const mesh = new Mesh('delivery pad', root.getScene());
  mesh.parent = root;
  mesh.isPickable = false;
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const gold = [1, 0.78, 0.16, 1], pale = [1, 0.96, 0.66, 1], deep = [0.74, 0.44, 0.07, 1];
  // Layers sit a few millimetres apart so the paint never z-fights inside the one mesh.
  const quad = (corners: number[][], color: number[], layer: number) => {
    const i = positions.length / 3;
    for (const [x, z] of corners) {
      positions.push(center(z) + offset + x, elevation(z) + PAD_LIFT + layer * 0.012, z);
      colors.push(...color);
    }
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (let z = start; z < end; z += 2) {
    const to = Math.min(end, z + 2);
    quad([[-halfWidth, z], [halfWidth, z], [halfWidth, to], [-halfWidth, to]], gold, 0);
  }
  // Chevrons: two arms meeting at the lane centre, tips toward the end of the bay, clear of both lines.
  const arm = halfWidth * 0.84, rise = 1.5, thick = 0.62;
  for (let z = start + 3; z + rise + thick <= end - 2; z += CHEVRON_PITCH) {
    for (const side of [-1, 1]) {
      quad([[side * arm, z], [side * arm, z + thick], [0, z + rise + thick], [0, z + rise]], pale, 1);
    }
  }
  for (const z of [start, end - 0.45]) {
    quad([[-halfWidth, z], [halfWidth, z], [halfWidth, z + 0.45], [-halfWidth, z + 0.45]], deep, 2);
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  data.applyToMesh(mesh);
  const mat = new StandardMaterial('delivery pad paint', root.getScene());
  mat.disableLighting = true;
  mat.emissiveColor = Color3.White();
  mat.backFaceCulling = false;
  mat.zOffset = -2;
  mesh.material = mat;
  mesh.onDisposeObservable.addOnce(() => mat.dispose(false, true));
  return mesh;
}

/** A translucent light curtain on the scoring boundary, with an open view of the road. */
export function buildDeliveryZone(root: TransformNode, course: Course, sprites: Sprites) {
  const { start: BAY_START, end: BAY_END, halfWidth: BAY_HALF_WIDTH } = bayPadExtent(course);
  buildPad(root, course);
  const mesh = new Mesh('delivery lights', root.getScene());
  mesh.parent = root;
  mesh.isPickable = false;
  const { center, elevation, deliveryOffset } = course;
  mesh.position.y = elevation(BAY_START);
  const positions: number[] = [], colors: number[] = [], indices: number[] = [], uvs: number[] = [];
  // Fade the scrolling bands into the pavement and sky without moving the boundary.
  const profile = [[0.04, 0], [0.16, 1], [1.45, 1], [1.85, 0]];
  function column(z: number, side: number) {
    const start = positions.length / 3;
    const x = center(z) + deliveryOffset + side * BAY_HALF_WIDTH;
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
  for (let z = BAY_START; z <= BAY_END; z++) column(z, -1);
  for (let z = BAY_END; z >= BAY_START; z--) column(z, 1);
  column(BAY_START, -1);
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
  const z = BAY_START + 1;
  const x = center(z) + deliveryOffset;
  const y = elevation(z) + 3.45;
  return (distance: number, time: number, delivered: boolean, reducedMotion: boolean) => {
    mat.emissiveColor = delivered ? green : gold;
    const moving = !reducedMotion;
    bands.vOffset = moving ? -(time * 2.5 % 1) : 0;
    mat.alpha = moving ? 0.78 + 0.22 * Math.cos(time * 4 * Math.PI) : 1;
    // Keep the rider visible through the camera sweep after braking.
    mesh.scaling.y = delivered ? 0.6 : 1;
    const gap = BAY_START - distance;
    if (delivered || gap < -1 || gap > 100) return;
    const bob = reducedMotion ? 0 : 0.18 * Math.sin(time * 6);
    sprites.add(FX.slice, root.position.x + x, root.position.y + y + bob, root.position.z + z,
      3.45, Math.min(1, (100 - gap) / 15, (gap + 1) / 6), 0.19);
  };
}
