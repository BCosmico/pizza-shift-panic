import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import type { Scene } from '@babylonjs/core/scene.js';

let asked = 0;
let arrived = 0;
let report: ((share: number) => void) | undefined;

/** Reports the share of the requested models that have arrived, from 0 to 1, until called again without a listener. */
export function watchModels(listener?: (share: number) => void) { report = listener; }

export async function loadModel(url: string, scene: Scene) {
  asked++;
  const { meshes } = await ImportMeshAsync(url, scene, { pluginExtension: '.glb' });
  arrived++;
  report?.(arrived / asked);
  return meshes;
}
