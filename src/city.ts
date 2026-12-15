import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import skyline from './assets/skyline.png';
import street from './assets/street.glb?url';
import asphalt from './assets/asphalt.png';
import paving from './assets/paving.png';
import steel from './assets/steel.png';
import stucco from './assets/stucco.png';
import windows from './assets/windows.png';
import shop from './assets/shop.png';
import bolt from './assets/bolt.png';
import disc from './assets/disc.png';
import slice from './assets/slice.png';
import panels from './assets/road-panels.png';

export const tiles = { asphalt, paving, steel, stucco, windows, shop, bolt, disc, slice, panels };
export const roadPanels = { jump: 0, escape: 1, pizza: 2, elevated: 3, delivery: 4, long: 5, short: 6, alley: 7 };
export type RoadPanel = keyof typeof roadPanels;
export type Tile = keyof typeof tiles;

export function surface(name: string): Tile | undefined {
  switch (name) {
    case 'road': return 'asphalt';
    case 'sidewalk': case 'court paving': case 'drainage concrete': return 'paving';
    case 'rooftop deck': case 'rooftop descent': return 'steel';
  }
}

export async function loadProps(scene: Scene) {
  const { meshes } = await ImportMeshAsync(street, scene, { pluginExtension: '.glb' });
  const root = meshes[0];
  root.setEnabled(false);
  return (name: 'Crate' | 'Drum' | 'Cone' | 'Beacon', parent: TransformNode) => {
    const source = meshes.find(mesh => mesh.name === name);
    if (!source) throw new Error(`Missing street prop ${name}`);
    const model = root.clone(name, parent, true)!;
    source.clone(name, model, true)!.isPickable = false;
    model.setEnabled(true);
    return model;
  };
}

export function createSky(scene: Scene, rows: number) {
  const sky = CreateBox('city panorama', { size: 100 }, scene);
  sky.infiniteDistance = true;
  sky.isPickable = false;
  sky.applyFog = false;
  // Sample by world direction so the horizon stays level through turns and delivery orbits.
  const material = new ShaderMaterial('sky', scene, {
    vertexSource: `
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = worldViewProjection * vec4(position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentSource: `
      precision highp float;
      varying vec3 ray;
      uniform sampler2D panorama;
      uniform vec3 transition;
      uniform float rows;
      uniform vec3 haze;
      void main() {
        vec3 dir = normalize(ray);
        float u = 0.5 + atan(dir.x, dir.z) / 6.2831853;
        float v = clamp(0.82 - dir.y * 2.7, 0.005, 0.995);
        vec2 levels = (transition.xy + v) / rows;
        gl_FragColor = mix(texture2D(panorama, vec2(u, levels.x)),
                           texture2D(panorama, vec2(u, levels.y)), transition.z);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, haze, smoothstep(0.65, 0.95, v));
      }`,
  }, { attributes: ['position'], uniforms: ['worldViewProjection', 'transition', 'rows', 'haze'], samplers: ['panorama'] });
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.setTexture('panorama', new Texture(skyline, scene, true, false, Texture.NEAREST_SAMPLINGMODE));
  material.setFloat('rows', rows);
  sky.material = material;
  return (from: number, to: number, mix: number) => {
    material.setColor3('haze', scene.fogColor);
    material.setArray3('transition', [from, to, mix]);
  };
}
