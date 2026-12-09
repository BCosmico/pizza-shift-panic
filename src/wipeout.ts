import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Crash } from './game.ts';

const GRAVITY = 26;
export const WIPEOUT_DURATION = 0.9;

export function bounceHeight(age: number, height: number, velocity: number) {
  for (let contact = 0; contact < 3; contact++) {
    const impactSpeed = Math.sqrt(velocity ** 2 + 2 * GRAVITY * height);
    const flight = (velocity + impactSpeed) / GRAVITY;
    if (age <= flight) return Math.max(0, height + velocity * age - GRAVITY * age ** 2 / 2);
    age -= flight;
    height = 0;
    velocity = impactSpeed * 0.43;
  }
  return 0;
}

export function createWipeout(scene: Scene, material: (color: string) => StandardMaterial) {
  const root = new TransformNode('wipeout', scene);
  root.setEnabled(false);
  function block(parent: TransformNode, color: string, width: number, height: number, depth: number, y = 0) {
    const mesh = CreateBox('wipeout block', { width, height, depth }, scene);
    mesh.material = material(color);
    mesh.parent = parent;
    mesh.position.y = y;
    mesh.isPickable = false;
    return mesh;
  }
  function disk(parent: TransformNode, color: string, diameter: number, height: number, tessellation: number) {
    const mesh = CreateCylinder('wipeout disk', { diameter, height, tessellation }, scene);
    mesh.material = material(color);
    mesh.parent = parent;
    mesh.isPickable = false;
    return mesh;
  }

  const body = new TransformNode('tumbling rider', scene);
  body.parent = root;
  block(body, '#f08d48', 0.65, 0.7, 0.46);
  const helmet = disk(body, '#227c77', 0.66, 0.52, 8);
  helmet.position.y = 0.6;
  const visor = block(body, '#a2e8c1', 0.38, 0.13, 0.12, 0.64);
  visor.position.z = 0.31;
  const limbs = Array.from({ length: 4 }, (_, index) => {
    const side = index % 2 ? 1 : -1;
    const arm = index < 2;
    const joint = new TransformNode(arm ? 'shoulder' : 'hip', scene);
    joint.parent = body;
    joint.position.set(side * (arm ? 0.32 : 0.21), arm ? 0.24 : -0.31, 0);
    block(joint, arm ? '#d38248' : '#223349', 0.23, arm ? 0.63 : 0.68, 0.25, -0.29);
    const tip = block(joint, arm ? '#f5bc80' : '#252234', 0.22, 0.17, 0.26, -0.61);
    tip.position.z = arm ? 0 : 0.07;
    return joint;
  });

  const debris = Array.from({ length: 16 }, (_, index) => {
    const pivot = new TransformNode('flying debris', scene);
    pivot.parent = root;
    if (index < 2) {
      disk(pivot, '#1d192b', 0.77, 0.25, 10).rotation.z = Math.PI / 2;
      disk(pivot, '#625873', 0.4, 0.27, 8).rotation.z = Math.PI / 2;
    } else if (index < 7) {
      disk(pivot, '#ffc555', 0.72, 0.09, 3);
      block(pivot, '#e45358', 0.15, 0.03, 0.15, 0.055);
    } else {
      const palette = ['#e45358', '#f9d59b', '#a2e8c1', '#ff9651'];
      block(pivot, palette[index % palette.length], index === 7 ? 0.95 : 0.18, 0.13, index === 7 ? 0.65 : 0.25);
    }
    return pivot;
  });

  function draw(crash: Crash, age: number, hitNumber: number, origin: { x: number; y: number; z: number },
    center: (distance: number) => number, elevation: (distance: number) => number) {
    root.setEnabled(true);
    const variant = hitNumber % 3;
    const riderTravel = (7 + crash.speed * 0.43) * age;
    const throwSide = crash.side * (2.1 + variant * 1.15);
    body.position.set(origin.x + center(crash.distance + riderTravel) + crash.offset + throwSide * age,
      origin.y + elevation(crash.distance + riderTravel) + 0.67 + bounceHeight(age, crash.height + 0.6, 6 + variant),
      origin.z + crash.distance + riderTravel);
    body.rotation.set(age * (6.2 + variant * 2.4), age * 3 * crash.side, age * 5.2 * crash.side);
    body.scaling.setAll(Math.min(1, Math.max(0, (0.67 - age) * 7)));
    limbs.forEach((limb, index) => {
      limb.rotation.x = Math.sin(age * 20 + index * 2.4) * 1.2;
      limb.rotation.z = (index % 2 ? 1 : -1) * (0.65 + Math.sin(age * 17 + index) * 0.55);
    });

    debris.forEach((piece, index) => {
      const angle = index * 2.39996 + variant * 0.9;
      const fountain = variant === 1 && index >= 2 && index < 7;
      const spread = age * (fountain ? 2 : 3 + index % 5 * 1.35);
      const distance = crash.distance + age * (3 + crash.speed * 0.45) + Math.cos(angle) * spread;
      piece.position.set(origin.x + center(distance) + crash.offset + Math.sin(angle) * spread,
        origin.y + elevation(distance) + 0.15 + bounceHeight(age, crash.height + 0.65, (fountain ? 10 : 4) + index % 5 * 1.9),
        origin.z + distance);
      piece.rotation.set(age * (4 + index), angle + age * 5, age * (index % 3 ? 9 : -12));
      piece.scaling.setAll(Math.min(1, (WIPEOUT_DURATION - age) * 9));
    });
  }

  return { draw, hide: () => root.setEnabled(false) };
}
