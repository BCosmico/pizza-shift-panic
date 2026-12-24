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
import brick from './assets/brick.png';
import bigBrick from './assets/train-brick.png';
import plaster from './assets/plaster.png';
import concrete from './assets/concrete.png';
import stripes from './assets/stripes.png';
import arrow from './assets/arrow-board.png';
import grass from './assets/grass.png';
import slabs from './assets/slabs.png';
import fence from './assets/fence.png';
import ribs from './assets/ribs.png';
import shutter from './assets/shutter.png';
import cloud from './assets/cloud.png';
import cloudRamp from './assets/cloud-ramp.png';
import rampSide from './assets/ramp-side.png';
import sand from './assets/sand.png';
import planks from './assets/planks.png';
import pipe from './assets/pipe.png';
import deckPlate from './assets/deck-plate.png';
import canalWater from './assets/canal-water.png';
import floodWater from './assets/flood-water.png';
import starCoin from './assets/star-coin.png';
import windows from './assets/windows.png';
import shop from './assets/shop.png';
import bolt from './assets/bolt.png';
import disc from './assets/disc.png';
import slice from './assets/slice.png';
import panels from './assets/road-panels.png';

export const tiles = { asphalt, paving, steel, brick, bigBrick, plaster, concrete, stripes, arrow, grass, slabs, fence, ribs, shutter,
  cloud, cloudRamp, rampSide, sand, planks, pipe, deckPlate, canalWater, floodWater, starCoin, windows, shop, bolt, disc, slice, panels };
export const roadPanels = { jump: 0, escape: 1, pizza: 2, elevated: 3, delivery: 4, long: 5, short: 6, alley: 7 };
export type RoadPanel = keyof typeof roadPanels;
export type Tile = keyof typeof tiles;

/** Metres per repeat, across and up, on a box. Every other tile is stretched once over its face. */
const REPEAT: Partial<Record<Tile, readonly [number, number]>> = {
  brick: [7, 7], bigBrick: [7, 7], plaster: [7, 7], concrete: [2.4, 2.4], stripes: [2.6, Infinity], shutter: [4, Infinity],
  cloud: [3, 3], planks: [3, 3], deckPlate: [1.4, 1.4],
};
/** Big plain surfaces that go dark at night, unlike windows and signs. */
export const dimsAtNight = (tile: Tile) => ['brick', 'bigBrick', 'plaster', 'concrete', 'grass', 'slabs', 'sand', 'fence', 'shutter'].includes(tile);
/** The cells of the two 2 x 2 atlases. A lit window may go on any floor, a shopfront only at street level. */
export const WINDOW = { blinds: 0, curtains: 1, shutters: 2, flowers: 3 };
export const SHOP = { lit: 0, bakery: 1, records: 2, pizzeria: 3 };
const mod = (value: number, size: number) => ((value % size) + size) % size;
/** Scenery variants come from the lot's own numbers: an extra random() call would move every later building. */
export const windowCell = (block: number, sign: number) => mod(block * 3 + (sign > 0 ? 1 : 0), 4);
export const shopCell = (block: number, sign: number) => 1 + mod(block * 2 + (sign > 0 ? 1 : 0), 3);

/**
 * UVs for a unit box scaled to w x h x d, from each corner's position and face direction, so pictures stand upright and
 * unmirrored on every wall. CreateBox turns them sideways on the walls that face the street.

 * `cell` picks an atlas picture. On the roadworks arrow 0 points right and 1 left. A container (`ribs`) gets its doors on
 * the ends and ribs on the long sides and the roof. A `pipe` is lit along its length, whichever way it lies.
 */
export function boxUvs(positions: ArrayLike<number>, normals: ArrayLike<number>, w: number, h: number, d: number, tile?: Tile, cell = 0) {
  const uvs: number[] = [];
  const [across, up] = (tile && REPEAT[tile]) ?? [Infinity, Infinity];
  const repeat = (size: number, metres: number) => Math.max(1, Math.round(size / metres));
  const atlas = tile === 'windows' || tile === 'shop';
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [0, 1, 2].map(axis => Math.sign(positions[i + axis]) / 2);
    const side = Math.abs(normals[i]) > 0.5, flat = Math.abs(normals[i + 1]) > 0.5;
    let u = (side ? z * Math.sign(normals[i]) : flat ? x : -x * Math.sign(normals[i + 2])) + 0.5;
    let v = (flat ? z : y) + 0.5;
    if (tile === 'ribs') {
      const doors = !flat && (side ? d : w) <= Math.min(3.1, (side ? w : d) - 0.1);
      u = ((doors ? 64.5 : 0.5) + 63 * u) / 128;
    } else if (tile === 'pipe') {
      if ((flat ? d : h) > (side ? d : w)) [u, v] = [v, u];
    } else if (atlas) {
      // Inside the cell's border of repeated pixels.
      u = ((cell % 2) * 64 + 1 + 62 * u) / 128;
      v = 1 - (Math.floor(cell / 2) * 64 + 1 + 62 * (1 - v)) / 128;
    } else {
      if (tile === 'arrow' && cell) u = 1 - u;
      u *= repeat(side ? d : w, across);
      v *= repeat(flat ? d : h, up);
    }
    uvs.push(u, v);
  }
  return uvs;
}

export function surface(name: string): Tile | undefined {
  switch (name) {
    case 'road': return 'asphalt';
    case 'sidewalk': case 'court paving': case 'drainage concrete': return 'paving';
    case 'lawn': return 'grass';
    case 'yard': return 'slabs';
    case 'ground': return 'sand';
    case 'ramp wall': return 'rampSide';
    case 'canal water': return 'canalWater';
    case 'canal wall': return 'concrete';
    case 'scaffold deck': return 'planks';
    case 'bridge plates': case 'blue steel girder': case 'far leaf side girder': return 'deckPlate';
    case 'cloud ramp deck': return 'cloudRamp';
    case 'rooftop deck': case 'rooftop descent': return 'steel';
  }
}

/** Metres per repeat of a strip's texture. The Cloud Hop ramp is one picture over its whole deck. */
export const stripScale = (tile: Tile) => ({ asphalt: 6, grass: 6, sand: 6, canalWater: 7, deckPlate: 2.25, concrete: 2.4 } as Partial<Record<Tile, number>>)[tile] ?? 3;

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
