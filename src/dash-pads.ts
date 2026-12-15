import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { PAD_HALF_LENGTH, rampSurface, type Course } from './stage.ts';
import type { Run } from './game.ts';
import ovenRush from './assets/oven-rush.png';

// The scene owns two views of one atlas, shared across streamed courses.
export function createDashPads(scene: Scene) {
  function surface(name: string) {
    const mat = new StandardMaterial(name, scene);
    const texture = new Texture(ovenRush, scene, true, false, Texture.BILINEAR_SAMPLINGMODE);
    texture.uScale = texture.vScale = 1 / 5;
    mat.disableLighting = true;
    mat.emissiveTexture = texture;
    return { mat, texture };
  }
  const idle = surface('Oven Rush');
  const fired = surface('Oven Rush contact');
  fired.texture.uOffset = fired.texture.vOffset = 4 / 5;

  return (root: TransformNode, course: Course, roadHeight: (z: number) => number) => {
    const meshes = course.pads.map(pad => {
      const data = new VertexData();
      data.positions = [];
      data.uvs = [];
      data.indices = [];
      // Follow the road through bends and keep sampling half a texel inside the frame.
      const inset = 0.5 / 128;
      for (let row = 0; row <= 4; row++) {
        const t = row / 4;
        const z = pad.distance + (2 * t - 1) * PAD_HALF_LENGTH;
        const x = course.center(z) + pad.offset;
        // The first market-alley pad sits on the ramp, above its painted treads.
        const ramp = rampSurface(z, pad.offset, course.ramps);
        const y = ramp > 0 ? course.elevation(z) + ramp + 0.095 : roadHeight(z) + 0.055;
        const v = 1 - inset - t * (1 - 2 * inset);
        data.positions.push(x - pad.width, y, z, x + pad.width, y, z);
        data.uvs.push(inset, v, 1 - inset, v);
        const i = row * 2;
        if (row < 4) data.indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
      }
      const mesh = new Mesh('dash pad', scene);
      data.applyToMesh(mesh);
      mesh.parent = root;
      mesh.material = idle.mat;
      mesh.isPickable = false;
      return mesh;
    });

    return (run: Run, reducedMotion: boolean) => {
      const frame = reducedMotion ? 0 : Math.floor((run.totalTime % 1) * 24);
      idle.texture.uOffset = (frame % 5) / 5;
      idle.texture.vOffset = Math.floor(frame / 5) / 5;
      meshes.forEach((mesh, index) => {
        mesh.material = !reducedMotion && run.usedPads.has(index) ? fired.mat : idle.mat;
      });
    };
  };
}
