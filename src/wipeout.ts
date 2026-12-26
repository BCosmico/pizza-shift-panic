import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Crash } from './game.ts';
import { floodDeck, rooftopHeight, underpassDeck } from './stage.ts';
import type { Course } from './stage.ts';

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

/** Height of the deck under a crash: the rooftop when the rider was on it, else the underpass ramp or flood scaffold. */
export function crashDeck(course: Course, crash: Crash) {
  const roof = course.rooftop;
  if (roof && crash.distance >= roof.start && crash.distance < roof.end && Math.abs(crash.offset - roof.offset) <= roof.halfWidth) {
    const top = rooftopHeight(crash.distance, roof);
    if (crash.height >= top - 0.1) return top;
  }
  return Math.max(underpassDeck(course, crash.distance, crash.offset), floodDeck(course, crash.distance, crash.offset));
}

export function createWipeout(scene: Scene, material: (color: string) => StandardMaterial, courier: AbstractMesh) {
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
  // Keep the glTF handedness transform and rotate each limb at its authored origin.
  const crashCourier = courier.clone('tumbling courier', body, true)!;
  crashCourier.position.y -= 1.35;
  const parts = courier.getChildMeshes(true).map(mesh => {
    const copy = mesh.clone(mesh.name, crashCourier, true)!;
    copy.rotationQuaternion = null;
    return copy;
  });
  const limbs = ['Arm.L', 'Arm.R', 'Leg.L', 'Leg.R'].map(name => {
    const part = parts.find(mesh => mesh.name === name);
    if (!part) throw new Error(`Missing courier joint ${name}`);
    return part;
  });

  const debris = Array.from({ length: 16 }, (_, index) => {
    const pivot = new TransformNode('flying debris', scene);
    pivot.parent = root;
    if (index < 2) {
      // The two wheels: tire and rim share one axle, so they can roll away.
      disk(pivot, '#1d192b', 0.77, 0.25, 10).rotation.z = Math.PI / 2;
      disk(pivot, '#625873', 0.4, 0.27, 8).rotation.z = Math.PI / 2;
    } else if (index < 4) {
      // Two slices, flat enough to skip along the road.
      disk(pivot, '#ffc555', 0.72, 0.09, 3);
      block(pivot, '#e45358', 0.15, 0.03, 0.15, 0.055);
    } else if (index < 8) {
      // A few toppings that bounce with them.
      const palette = ['#e45358', '#a2e8c1', '#ff9651', '#f9d59b'];
      block(pivot, palette[index - 4], 0.18, 0.12, 0.22);
    } else {
      const palette = ['#e45358', '#f9d59b', '#a2e8c1', '#ff9651'];
      block(pivot, palette[index % palette.length], index === 8 ? 0.95 : 0.18, 0.13, index === 8 ? 0.65 : 0.25);
    }
    return pivot;
  });

  function draw(crash: Crash, age: number, hitNumber: number, origin: { x: number; y: number; z: number },
    center: (distance: number) => number, elevation: (distance: number) => number, deck = 0) {
    root.setEnabled(true);
    const variant = hitNumber % 3;
    const riderTravel = (7 + crash.speed * 0.43) * age;
    const throwSide = crash.side * (2.1 + variant * 1.15);
    body.position.set(origin.x + center(crash.distance + riderTravel) + crash.offset + throwSide * age,
      origin.y + elevation(crash.distance + riderTravel) + 0.67 + bounceHeight(age, crash.height + 0.6, 6 + variant),
      origin.z + crash.distance + riderTravel);
    // Thrown backward, facing the chase camera: the spin builds up, so the shocked face is seen before the tumble.
    const spin = age * Math.min(1, age / 0.35);
    body.rotation.set(-spin * (6.2 + variant * 2.4), Math.PI + spin * 3 * crash.side, spin * 5.2 * crash.side);
    body.scaling.setAll(Math.min(1, Math.max(0, (0.67 - age) * 7)));
    limbs.forEach((limb, index) => {
      limb.rotation.x = Math.sin(age * 20 + index * 2.4) * 1.2;
      limb.rotation.z = (index % 2 ? 1 : -1) * (0.65 + Math.sin(age * 17 + index) * 0.55);
    });

    // Everything fades out before the 0.9 s recovery hands control back.
    const fade = Math.min(1, Math.max(0, (WIPEOUT_DURATION - age) * 9));
    debris.forEach((piece, index) => {
      const angle = index * 2.39996 + variant * 0.9;
      const side = (index % 2 ? -1 : 1) * crash.side;
      if (index < 2) {
        // Wheels spin about their axle as they roll and bounce flat.
        const travel = age * (5.2 + index * 1.6 + crash.speed * 0.16);
        const distance = crash.distance + travel;
        piece.position.set(origin.x + center(distance) + crash.offset + side * (0.8 + travel * 0.5),
          origin.y + deck + elevation(distance) + 0.36 + bounceHeight(age, 0.42 + crash.height * 0.15, 2.6),
          origin.z + distance);
        piece.rotation.set(travel / 0.36, angle * 0.2, side * 0.1);
        piece.scaling.setAll(fade);
        return;
      }
      if (index < 4) {
        // Two slices land flat and skip along the local road.
        const travel = age * (3.4 + index * 0.9 + crash.speed * 0.12);
        const distance = crash.distance + travel;
        piece.position.set(origin.x + center(distance) + crash.offset + side * (1.4 + travel * 0.7),
          origin.y + deck + elevation(distance) + 0.07 + bounceHeight(age, 0.34 + index * 0.08, 3.2),
          origin.z + distance);
        piece.rotation.set(0.02 * Math.sin(age * 12 + index), angle + age * 7.5 * side, 0);
        piece.scaling.setAll(fade);
        return;
      }
      if (index < 8) {
        // A few toppings bounce beside them.
        const travel = age * (3 + index * 0.7 + crash.speed * 0.1);
        const distance = crash.distance + travel;
        piece.position.set(origin.x + center(distance) + crash.offset + side * (1 + travel * 0.8),
          origin.y + deck + elevation(distance) + 0.06 + bounceHeight(age, 0.3 + index * 0.1, 3.6 + index % 3),
          origin.z + distance);
        piece.rotation.set(age * (5 + index), angle + age * 6, age * (index % 3 ? 8 : -9));
        piece.scaling.setAll(fade);
        return;
      }
      // Scraps fountain out and tumble away from the rider.
      const fountain = variant === 1;
      const spread = age * (fountain ? 2 : 3 + index % 5 * 1.35);
      const distance = crash.distance + age * (3 + crash.speed * 0.45) + Math.cos(angle) * spread;
      piece.position.set(origin.x + center(distance) + crash.offset + Math.sin(angle) * spread,
        origin.y + elevation(distance) + 0.15 + bounceHeight(age, crash.height + 0.65, (fountain ? 10 : 4) + index % 5 * 1.9),
        origin.z + distance);
      piece.rotation.set(age * (4 + index), angle + age * 5, age * (index % 3 ? 9 : -12));
      piece.scaling.setAll(fade);
    });
  }

  /** The tumbling courier's parts, so it can be dressed like the rider. */
  return { draw, hide: () => root.setEnabled(false), parts };
}
