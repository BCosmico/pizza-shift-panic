// Runaway Train models and materials, loaded only once a course with the train exists.
// Models and textures come from art/runaway-train/ (build_train.py, build_textures.py).
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/2.0/glTFLoader.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import engineUrl from './assets/train-engine.glb?url';
import boxcarUrl from './assets/train-boxcar.glb?url';
import boxcarAltUrl from './assets/train-boxcar-alt.glb?url';
import flatbedUrl from './assets/train-flatbed.glb?url';
import wheelsetUrl from './assets/train-wheelset.glb?url';
import portalUrl from './assets/train-portal.glb?url';
import brickUrl from './assets/train-brick.png?url';
import plateUrl from './assets/train-plate.png?url';
import chainlinkUrl from './assets/train-chainlink.png?url';

const WINDOW_DAY = Color3.FromHexString('#45566f');
const WINDOW_LIT = Color3.FromHexString('#ffd47e');

async function load(scene: Scene) {
  const import_ = async (url: string) => {
    const { meshes } = await ImportMeshAsync(url, scene, { pluginExtension: '.glb' });
    meshes[0].setEnabled(false);
    for (const mesh of meshes) mesh.isPickable = false;
    return meshes;
  };
  const [engine, boxcar, boxcarAlt, flatbed, wheelset, portal] = await Promise.all(
    [engineUrl, boxcarUrl, boxcarAltUrl, flatbedUrl, wheelsetUrl, portalUrl].map(import_));
  // One wheelset mesh, instanced under every axle of a stretch.
  const wheel = wheelset[1] as Mesh;
  wheel.setParent(null);
  wheel.bakeCurrentTransformIntoVertices();
  wheelset[0].dispose();
  // Only the instances are drawn; disabling the source would hide them too.
  wheel.isVisible = false;
  const windows = [engine, boxcar, boxcarAlt, flatbed, portal].flat()
    .map(mesh => mesh.material).filter(mat => mat?.name === 'train window') as PBRMaterial[];
  return {
    engine: engine[0], boxcar: boxcar[0], boxcarAlt: boxcarAlt[0], flatbed: flatbed[0], portal: portal[0], wheel, windows,
  };
}

export type TrainModels = Awaited<ReturnType<typeof load>>;
const models = new WeakMap<Scene, Promise<TrainModels>>();

export function loadTrain(scene: Scene) {
  let pending = models.get(scene);
  if (!pending) {
    models.set(scene, pending = load(scene));
    // A failed download is tried again by the next stretch.
    pending.catch(() => models.delete(scene));
  }
  return pending;
}

function createMaterials(scene: Scene) {
  function paint(name: string, color: string, glow = 0.26) {
    const mat = new StandardMaterial(`train ${name}`, scene);
    mat.diffuseColor = Color3.FromHexString(color);
    mat.emissiveColor = mat.diffuseColor.scale(glow);
    mat.specularColor = Color3.Black();
    return mat;
  }
  function textured(name: string, url: string, color = '#ffffff') {
    const mat = paint(name, color);
    mat.diffuseTexture = new Texture(url, scene, false, true, Texture.NEAREST_LINEAR_MIPLINEAR);
    return mat;
  }
  const chain = textured('chain link', chainlinkUrl);
  chain.diffuseTexture!.hasAlpha = true;
  chain.backFaceCulling = false;
  const bricks = new Map<string, StandardMaterial>();
  const star = paint('impact star', '#ffe62e', 1);
  star.disableLighting = true;
  star.backFaceCulling = false;
  return {
    chain,
    plate: textured('chequer plate', plateUrl),
    /** Cyan road paint of the jump markers, bright enough to read at night. */
    marker: paint('jump marker', '#35f2e4', 0.6),
    glass: paint('back row window', '#45566f'),
    lamps: [paint('crossing lamp', '#e0201c'), paint('crossing lamp', '#e0201c')],
    star,
    brick(color: string) {
      let mat = bricks.get(color);
      if (!mat) bricks.set(color, mat = textured(`brick ${color}`, brickUrl, color));
      return mat;
    },
    /** Day to night: windows light up and brick walls dim like the other facades. */
    light(night: number, windows: readonly PBRMaterial[]) {
      for (const mat of bricks.values()) mat.diffuseColor.scaleToRef(0.26 - 0.2 * night, mat.emissiveColor);
      Color3.LerpToRef(WINDOW_DAY.scale(0.26), WINDOW_LIT, night, this.glass.emissiveColor);
      for (const mat of windows) Color3.LerpToRef(Color3.BlackReadOnly, WINDOW_LIT.scale(0.8), night, mat.emissiveColor);
    },
  };
}

const materials = new WeakMap<Scene, ReturnType<typeof createMaterials>>();

export function trainMaterials(scene: Scene) {
  let set = materials.get(scene);
  if (!set) materials.set(scene, set = createMaterials(scene));
  return set;
}
