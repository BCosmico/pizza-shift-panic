import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import shopperUrl from './assets/market-shopper.glb?url';
import commuterUrl from './assets/commuter.glb?url';
import regularUrl from './assets/record-shop-regular.glb?url';

const urls = [shopperUrl, commuterUrl, regularUrl];
/** Index into the loaded models for each customer id from celebration.ts. */
export const CUSTOMER_MODEL = { 'market-shopper': 0, commuter: 1, 'record-shop-regular': 2 } as const;

export async function loadPedestrians(scene: Scene) {
  const templates = await Promise.all(urls.map(async (url) => {
    const { meshes } = await ImportMeshAsync(url, scene, { pluginExtension: '.glb' });
    const root = meshes[0];
    root.setEnabled(false);
    for (const mesh of meshes) mesh.isPickable = false;
    return root;
  }));

  return function mountPedestrian(variant: number, parent: TransformNode) {
    const template = templates[variant % templates.length];
    // Keep the glTF handedness transform, with each limb at its authored pivot.
    const model = template.clone('pedestrian model', parent, true)!;
    const parts = template.getChildMeshes(true).map(mesh => {
      const part = mesh.clone(mesh.name, model, true)!;
      part.rotationQuaternion = null;
      return part;
    });
    const [leftArm, rightArm, leftLeg, rightLeg] = ['Arm.L', 'Arm.R', 'Leg.L', 'Leg.R'].map(name => {
      const part = parts.find(mesh => mesh.name === name);
      if (!part) throw new Error(`Missing pedestrian joint ${name}`);
      return part;
    });
    model.setEnabled(true);
    const hipHeight = leftLeg.position.y;
    const sole = leftLeg.getBoundingInfo().boundingBox;
    const toeReach = Math.max(Math.abs(sole.minimum.z), Math.abs(sole.maximum.z));

    const walk = (stride: number) => {
      const angle = stride * 0.42;
      leftLeg.rotation.x = angle;
      rightLeg.rotation.x = -angle;
      leftArm.rotation.x = -angle * 0.75;
      rightArm.rotation.x = angle * 0.75;
      // Compensate for the swinging leg's shorter vertical reach and lowered toe.
      model.position.y = toeReach * Math.abs(Math.sin(angle)) - hipHeight * (1 - Math.cos(angle));
    };
    // The customer drives the limbs directly for catch and reaction poses.
    return Object.assign(walk, { model, leftArm, rightArm, leftLeg, rightLeg, hipHeight, toeReach });
  };
}
