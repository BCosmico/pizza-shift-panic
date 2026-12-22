// Greybox for internal testing; final art replaces this (plan S9).
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { clamp, craneBall } from './stage.ts';
import type { Course } from './stage.ts';

type Material = (color: string) => StandardMaterial;

/** Wrecking Ball: a crane beside the road swings a ball across one half of the street per pass. */
export function buildCrane(scene: Scene, root: TransformNode, course: Course,
  event: NonNullable<Course['crane']>, material: Material) {
  const { center, elevation, roadWidth } = course;
  const { side, warning, passes, radius, recover } = event;
  const owned: StandardMaterial[] = [];
  root.onDisposeObservable.addOnce(() => owned.forEach(mat => mat.dispose()));
  const group = new TransformNode('wrecking ball', scene);
  group.parent = root;
  group.setEnabled(false);

  function box(color: string, width: number, height: number, depth: number, x: number, y: number, z: number, parent: TransformNode) {
    const mesh = CreateBox('crane part', { width, height, depth }, scene);
    mesh.material = material(color);
    mesh.position.set(x, y, z);
    mesh.parent = parent;
    mesh.isPickable = false;
    return mesh;
  }
  function paint(name: string, color: string, alpha: number) {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = Color3.FromHexString(color);
    mat.emissiveColor = Color3.FromHexString(color).scale(0.5);
    mat.specularColor = Color3.Black();
    mat.alpha = alpha;
    owned.push(mat);
    return mat;
  }

  // --- Rolling base, mast and boom. The base node moves along the road; the boom is re-aimed each frame. ---
  const base = new TransformNode('crane base', scene);
  base.parent = group;
  box('#8a8a90', 3, 1.2, 5, 0, 1.0, 0, base);
  for (const x of [-1.6, 1.6]) for (const z of [-1.8, 1.8]) {
    const wheel = CreateCylinder('crane wheel', { diameter: 1, height: 0.5, tessellation: 10 }, scene);
    wheel.material = material('#2a2a2e');
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.5, z);
    wheel.parent = base;
    wheel.isPickable = false;
  }
  const mast = box('#a0a0a6', 0.8, 1, 0.8, 0, 0, 0, base);
  const boom = box('#c9c9cf', 0.5, 0.5, 1, 0, 0, 0, group);
  const cable = CreateBox('wrecking cable', { width: 0.16, height: 0.16, depth: 1 }, scene);
  cable.material = material('#3a3a40');
  cable.parent = group;
  cable.isPickable = false;
  const ball = CreateSphere('wrecking ball body', { diameter: radius * 2, segments: 10 }, scene);
  ball.material = material('#4a4a52');
  ball.parent = group;
  ball.isPickable = false;

  // --- Swing shadow and lane markers. ---
  const shadow = CreateCylinder('wrecking shadow', { diameter: 1, height: 0.01, tessellation: 14 }, scene);
  shadow.material = paint('wrecking shadow', '#000000', 0.4);
  shadow.parent = group;
  shadow.isPickable = false;
  const redMat = paint('crane danger', '#ff3927', 0.55);
  const greenMat = paint('crane safe', '#4cd964', 0.55);
  const markers = passes.map(pass => {
    const node = new TransformNode('crane markers', scene);
    node.parent = group;
    node.setEnabled(false);
    const strip = (mat: StandardMaterial, half: number, width: number, middle: number) => {
      const mesh: Mesh = CreateBox('crane lane', { width, height: 0.04, depth: 16 }, scene);
      mesh.material = mat;
      mesh.position.set(center(pass.distance - 2) + half * middle, elevation(pass.distance - 2) + 0.07, pass.distance - 2);
      mesh.rotation.x = -Math.atan((elevation(pass.distance - 1) - elevation(pass.distance - 3)) / 2);
      mesh.parent = node;
      mesh.isPickable = false;
    };
    // The red strip is the ball's real reach: from just past the center line to the far edge of the swing.
    strip(redMat, pass.side, 4.4, 2.1);
    strip(greenMat, -pass.side, 5.5, 3.25);
    return node;
  });

  const tip = new Vector3();
  const centre = new Vector3();
  /** Stretch a unit-depth box from a to b. */
  function span(mesh: Mesh, a: Vector3, b: Vector3) {
    mesh.position.copyFrom(a).addInPlace(b).scaleInPlace(0.5);
    mesh.scaling.z = Vector3.Distance(a, b);
    mesh.lookAt(b);
  }

  function update(distance: number) {
    const visible = distance > warning - 20 && distance < recover + 30;
    group.setEnabled(visible);
    if (!visible) return;
    const pose = craneBall(event, distance);
    const z = pose.distance;
    // On the demolition lot: past the sidewalk and the building line, which the lot leaves open.
    const standX = center(z) + side * (roadWidth(z) + 7);
    base.position.set(standX, elevation(z), z);
    mast.scaling.y = pose.pivot.height - 1;
    mast.position.set(0, 1.6 + (pose.pivot.height - 1) / 2, 0);
    const bz = pose.distance;
    const ballY = elevation(bz) + pose.height;
    centre.set(center(bz) + pose.offset, ballY, bz);
    tip.set(center(bz) + pose.pivot.offset, elevation(bz) + pose.pivot.height, bz);
    ball.position.copyFrom(centre);
    span(boom, new Vector3(standX, elevation(z) + pose.pivot.height, z), tip);
    span(cable, tip, centre);
    const low = 1 - clamp((pose.height - radius) / 5, 0, 1);
    shadow.setEnabled(low > 0.001);
    shadow.position.set(centre.x, elevation(bz) + 0.06, bz);
    shadow.scaling.set(radius * 2 * (0.6 + 0.8 * low), 1, radius * 2 * (0.6 + 0.8 * low));
    (shadow.material as StandardMaterial).alpha = 0.15 + 0.35 * low;
    const showMarkers = distance >= warning && distance < recover;
    markers.forEach((node, i) => node.setEnabled(showMarkers && i === pose.index));
  }
  update(-1000);
  return { update };
}
