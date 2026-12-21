import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Axis } from '@babylonjs/core/Maths/math.axis.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { clamp, helicopterFlight, HELI_CONTACT, HELI_LAND } from './stage.ts';
import type { Course } from './stage.ts';
import { FX } from './effects.ts';
import type { Sprites } from './effects.ts';
import type { loadVehicles } from './vehicles.ts';

type Material = (color: string) => StandardMaterial;

const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Slings meet 5.6 above the container base (see art/mega-events/build_events.py). */
const APEX = 5.6;
/** The dragged container reaches the building line about this far past its drop distance. */
const IMPACT = 6.5;
const HELI_HEIGHT = 12;
const DEBRIS_FRAMES = [FX.plank, FX.glint, FX.scrap];

/** Helicopter Disaster: a container that travels over a lane, drops onto it and is dragged into the roadside. */
export function buildHelicopter(scene: Scene, root: TransformNode, course: Course,
  event: NonNullable<Course['helicopter']>, vehicles: Awaited<ReturnType<typeof loadVehicles>>,
  sprites: Sprites, material: Material) {
  const { center, elevation, roadWidth } = course;
  const { swings, warning, crash } = event;
  const last = swings[swings.length - 1];
  const owned: StandardMaterial[] = [];
  root.onDisposeObservable.addOnce(() => owned.forEach(mat => mat.dispose()));
  function node(name: string, parent: TransformNode = root) {
    const group = new TransformNode(name, scene);
    group.parent = parent;
    return group;
  }
  function piece(color: string, width: number, height: number, depth: number, x: number, y: number, z: number, parent: TransformNode) {
    const mesh = CreateBox('wreckage', { width, height, depth }, scene);
    mesh.material = material(color);
    mesh.position.set(x, y, z);
    mesh.parent = parent;
    mesh.isPickable = false;
    return mesh;
  }
  function shadowMaterial() {
    const mat = new StandardMaterial('heli shadow', scene);
    mat.diffuseColor = Color3.Black();
    mat.emissiveColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.alpha = 0.34;
    owned.push(mat);
    return mat;
  }
  const shade = shadowMaterial();

  // --- The helicopter, its cable and the hanging container. ---
  const group = node('helicopter disaster');
  group.setEnabled(false);
  const heli = node('cargo helicopter', group);
  const { rotor, tail } = vehicles.mountHelicopter(heli);
  heli.scaling.setAll(1.05);
  rotor.rotationQuaternion = Quaternion.Identity();
  tail.rotationQuaternion = Quaternion.Identity();
  const cable = CreateBox('cargo cable', { width: 0.1, height: 0.1, depth: 1 }, scene);
  cable.material = material('#2a2733');
  cable.parent = group;
  cable.isPickable = false;
  // The container's base centre sits exactly at helicopterPose() offset and height.
  const swinging = node('swinging container', group);
  const { light } = vehicles.mountContainer(swinging);
  light.scaling.setAll(1.7);
  const falling = node('falling container');
  falling.setEnabled(false);
  vehicles.mountContainer(falling).light.setEnabled(false);
  const heliShadow = CreateCylinder('helicopter shadow', { diameter: 9, height: 0.01, tessellation: 12 }, scene);
  const containerShadow = CreateCylinder('container shadow', { diameter: 1, height: 0.01, tessellation: 12 }, scene);
  for (const mesh of [heliShadow, containerShadow]) {
    mesh.material = shade;
    mesh.parent = group;
    mesh.isPickable = false;
  }
  heliShadow.scaling.z = 1.4;
  const hook = new Vector3();
  const apex = new Vector3();

  // --- Demolition targets, one per swing. ---
  type Wreck = (distance: number, time: number, reduced: boolean) => void;
  const wrecks: Wreck[] = event.wreck.map((target, index) => {
    const { side } = target;
    const z = target.distance;
    const hit = z + IMPACT;
    const width = roadWidth(z);
    const base = node(`wreck ${target.kind}`);
    base.setEnabled(false);
    const gx = (out: number) => center(z) + side * (width + out);
    const progress = (distance: number) => clamp((distance - hit) / 9, 0, 1.4);
    // Dust and flying planks leave the impact point while the target breaks.
    function burst(p: number, x: number, y: number, bz: number, reduced: boolean) {
      if (p <= 0 || p >= 1.2 || reduced) return;
      for (let k = 0; k < 6; k++) {
        const age = clamp(p - k * 0.04, 0, 1.2);
        if (age <= 0) continue;
        const spread = age * (3 + k % 3 * 2);
        sprites.add(FX.dust + Math.min(2, Math.floor(age * 3)), root.position.x + x - side * spread * 0.6,
          root.position.y + y + 0.8 + age * (2.5 + k % 3), root.position.z + bz + Math.cos(k * 2.1) * spread,
          2.2 + age * 4, 0.9 * (1 - age / 1.2));
        if (k < 3) sprites.add(DEBRIS_FRAMES[k], root.position.x + x - side * spread * 0.9,
          root.position.y + y + 1.5 + age * 6 - age * age * 9, root.position.z + bz + age * (3 + k * 2), 0.9, 1 - age / 1.2, age * 9);
      }
    }
    const wreckHeight = elevation(z);
    if (target.kind === 'storefront') {
      const front = node('intact storefront', base);
      base.position.set(gx(2.7), wreckHeight, z);
      const shards: { mesh: Mesh; velocity: Vector3; origin: Vector3 }[] = [];
      const parts: [string, number, number, number, number, number, number][] = [
        ['#8fd3f0', 0.1, 1.7, 1.9, 0, 1.3, -2.3], ['#8fd3f0', 0.1, 1.7, 1.9, 0, 1.3, 0],
        ['#8fd3f0', 0.1, 1.7, 1.9, 0, 1.3, 2.3], ['#de5a52', 1.1, 0.2, 2.2, 0.2, 2.5, -2.3],
        ['#f2e0b8', 1.1, 0.2, 2.2, 0.2, 2.5, 0], ['#de5a52', 1.1, 0.2, 2.2, 0.2, 2.5, 2.3],
        ['#ffd45e', 0.2, 0.7, 6.2, 0, 3.1, 0], ['#433547', 0.22, 2.4, 0.22, 0, 1.2, -3.4],
        ['#433547', 0.22, 2.4, 0.22, 0, 1.2, 3.4],
      ];
      parts.forEach(([color, w, h, d, x, y, pz], k) => {
        const mesh = piece(color, w, h, d, x * side, y, pz, front);
        shards.push({ mesh, origin: mesh.position.clone(),
          velocity: new Vector3(-side * (2 + k % 3), 4 + k % 4 * 1.3, 4 + (k * 5) % 7) });
      });
      const rubble = node('storefront rubble', base);
      piece('#5c4a50', 1.6, 0.8, 6, -side * 0.4, 0.4, 0, rubble);
      piece('#8a6f63', 1.2, 0.5, 2.6, -side * 0.9, 0.9, 0.8, rubble).rotation.z = 0.3 * side;
      piece('#f2e0b8', 0.9, 0.3, 1.8, -side * 0.5, 0.7, -1.4, rubble).rotation.y = 0.5;
      rubble.setEnabled(false);
      return (distance, _time, reduced) => {
        const p = progress(distance);
        const near = z - distance < 170 && z - distance > -30;
        base.setEnabled(near);
        if (!near) return;
        for (const { mesh, origin, velocity } of shards) {
          const u = reduced ? Math.min(p, 0.35) * 1.4 : p * 2.2;
          mesh.position.set(origin.x + velocity.x * u * 0.6, Math.max(0.15, origin.y + velocity.y * u - 6 * u * u), origin.z + velocity.z * u * 0.6);
          mesh.rotation.set(u * (index + 2), u * 3, u * 4);
          mesh.setEnabled(p > 0 && p < 1.1);
        }
        front.setEnabled(p <= 0);
        for (const { mesh } of shards) if (p <= 0) mesh.setEnabled(false);
        rubble.setEnabled(p > 0.25);
        burst(p, base.position.x, wreckHeight, z + 1, reduced);
      };
    }
    if (target.kind === 'streetlight') {
      base.position.set(gx(1), wreckHeight, z);
      const lamp = node('streetlight', base);
      piece('#423549', 0.2, 6, 0.2, 0, 3, 0, lamp);
      piece('#403046', 1.8, 0.25, 0.6, -side * 0.8, 6, 0, lamp);
      piece('#ffe297', 1.6, 0.22, 0.51, -side * 0.8, 5.79, 0, lamp);
      return (distance, time, reduced) => {
        const p = progress(distance);
        const near = z - distance < 170 && z - distance > -30;
        base.setEnabled(near);
        if (!near) return;
        const fall = 1 - (1 - clamp(p / 0.7, 0, 1)) ** 2;
        lamp.rotation.z = -side * (reduced ? Math.min(1, p * 2) : fall) * 1.5;
        lamp.rotation.x = reduced ? 0 : fall * 0.25;
        lamp.position.y = fall * 0.05;
        if (!reduced && p > 0 && p < 0.55) {
          sprites.add(FX.spark + Math.floor(time * 20) % 2, root.position.x + base.position.x, root.position.y + wreckHeight + 0.6,
            root.position.z + z, 1.4, 1 - p * 1.8, time * 8);
        }
        burst(p, base.position.x, wreckHeight, z, reduced);
      };
    }
    // Parked car, crushed against the building line.
    const parked = node('parked car', base);
    base.position.set(gx(1.75), wreckHeight, z + 2.4);
    base.rotation.y = side * 0.14;
    vehicles.mountHazard({ kind: index % 2 ? 'van' : 'taxi', width: index % 2 ? 1.56 : 1.45, length: index % 2 ? 2.82 : 2.72,
      offset: 0, distance: 0, paint: index % 2 ? '#f97756' : undefined }, parked);
    return (distance, _time, reduced) => {
      const p = progress(distance);
      const near = z - distance < 170 && z - distance > -30;
      base.setEnabled(near);
      if (!near) return;
      const slam = smooth(0, 0.35, p);
      parked.scaling.y = 1 - 0.55 * slam;
      parked.scaling.x = 1 + 0.12 * slam;
      parked.position.set(-side * slam * 0.1, (reduced ? 0 : Math.sin(Math.min(1, p) * Math.PI) * 0.9), 0);
      parked.rotation.z = reduced ? 0 : -side * 0.5 * smooth(0.1, 0.9, p);
      burst(p, base.position.x, wreckHeight, z + 2.4, reduced);
    };
  });

  const impactPoint = (side: number, z: number) => center(z) + side * (roadWidth(z) + 2.6);
  const BREAK = crash.distance - 10;
  const breakPose = helicopterFlight(event, BREAK);
  // A fixed outline distinguishes the impact footprint from the moving shadow.
  const target = node('container landing zone', group);
  const red = '#ff3927';
  for (const sign of [-1, 1]) {
    piece(red, event.halfWidth * 2, 0.04, 0.32, 0, 0, sign * event.halfDepth, target);
    piece(red, 0.28, 0.04, event.halfDepth * 2, sign * event.halfWidth, 0, 0, target);
    piece('#fff2d6', 3.4, 0.04, 0.36, 0, 0, 0, target).rotation.y = sign * 0.56;
  }
  const FLIGHT = 16;
  // Lands at the roadside between the camera and the rider, who is then FLIGHT metres past the break.
  const LAND = BREAK + FLIGHT - 5;

  function update(distance: number, time: number, reduced: boolean) {
    for (const wreck of wrecks) wreck(distance, time, reduced);
    const visible = distance > warning - 16 && distance < last.distance + 64;
    group.setEnabled(visible);
    // After the last swing the cable snaps: the container arcs over the rider and lands ahead.
    const u = clamp((distance - BREAK) / FLIGHT, 0, 1);
    const crashed = distance >= BREAK && distance < BREAK + FLIGHT + 40;
    falling.setEnabled(crashed);
    if (crashed) {
      const z = last.distance + (LAND - last.distance) * smooth(0, 1, u);
      const landX = center(LAND) + crash.side * (roadWidth(LAND) + 0.9);
      const startX = center(last.distance) + breakPose.offset;
      const lateral = startX + (landX - startX) * smooth(0, 1, u);
      const arc = reduced ? 3 : 9;
      falling.position.set(lateral, elevation(z) + breakPose.height * (1 - u * u) + arc * Math.sin(Math.PI * u) + 0.05, z);
      falling.rotation.set(u * 0.5, smooth(0, 1, u) * (Math.PI / 2 + crash.side * 0.2),
        crash.side * Math.sin(Math.PI * u) * 0.7 + (u >= 1 ? crash.side * 0.06 : 0));
      const since = (distance - BREAK - FLIGHT + 2) / 22;
      if (since > 0 && since < 1 && !reduced) {
        for (let k = 0; k < 9; k++) {
          const a = clamp(since - k * 0.03, 0, 1);
          if (a <= 0) continue;
          sprites.add(FX.dust + Math.min(2, Math.floor(a * 3)), root.position.x + landX + Math.cos(k * 1.9) * a * 6,
            root.position.y + elevation(LAND) + 0.8 + a * (2 + k % 3), root.position.z + LAND + Math.sin(k * 1.9) * a * 6,
            3 + a * 6, 0.85 * (1 - a));
        }
        if (since < 0.12) sprites.add(FX.star + Math.min(2, Math.floor(since * 25)), root.position.x + landX,
          root.position.y + elevation(LAND) + 1.6, root.position.z + LAND, 7, 1 - since * 8);
      }
    }
    if (!visible) return;

    const { offset: x, height, cargoDistance: z, heliDistance } = helicopterFlight(event, distance);
    const next = swings.find(swing => distance < swing.distance + event.halfDepth + 0.75);
    target.setEnabled(!!next && distance >= warning && distance < next.distance + HELI_LAND);
    if (next) {
      const s = next.distance;
      target.position.set(center(s) + next.side * HELI_CONTACT, elevation(s) + 0.09, s);
      target.rotation.x = -Math.atan((elevation(s + 1) - elevation(s - 1)) / 2);
    }
    // The helicopter flies in at the warning, then stays just ahead of the rider.
    const arrive = smooth(warning - 16, warning + 10, distance);
    const leave = smooth(last.distance + 10, last.distance + 56, distance);
    const departure = Math.max(0, distance - BREAK);
    const heliZ = heliDistance + departure;
    const heliX = clamp(x, -HELI_CONTACT, HELI_CONTACT);
    const heliY = elevation(z + departure) + HELI_HEIGHT + (1 - arrive) * 36 + leave * 26 + (reduced ? 0 : Math.sin(time * 1.4) * 0.35);
    heli.position.set(center(z + departure) + heliX, heliY, heliZ);
    heli.rotation.set(reduced ? 0 : 0.06 + Math.sin(time * 1.1) * 0.03, 0, reduced ? 0 : -heliX * 0.02);
    Quaternion.RotationAxisToRef(Axis.Y, time * (reduced ? 6 : 42), rotor.rotationQuaternion!);
    Quaternion.RotationAxisToRef(Axis.X, time * (reduced ? 6 : 55), tail.rotationQuaternion!);

    // The base stays on the collision pose; a small tilt leans the slings toward the hook.
    const baseX = center(z) + x;
    const baseY = elevation(z) + height + (1 - arrive) * 36;
    hook.set(heli.position.x, heli.position.y, heli.position.z);
    const lean = clamp(-Math.atan2(hook.x - baseX, hook.y - baseY - APEX) * 0.3, -0.3, 0.3);
    swinging.position.set(baseX, baseY, z);
    swinging.rotation.z = lean;
    apex.set(baseX - APEX * Math.sin(lean), baseY + APEX * Math.cos(lean), z);
    cable.setEnabled(distance < BREAK);
    swinging.setEnabled(distance < BREAK);
    cable.position.set((hook.x + apex.x) / 2, (hook.y + apex.y) / 2, (hook.z + apex.z) / 2);
    cable.scaling.z = Vector3.Distance(hook, apex);
    cable.lookAt(hook);
    light.setEnabled(reduced || time % 0.5 < 0.28);

    // Dust bursts out of the lane where the container lands.
    if (!reduced) {
      for (const { distance: s, side } of swings) {
        const since = (distance - s - HELI_LAND) / 9;
        if (since <= 0 || since >= 1) continue;
        const lx = center(s) + side * HELI_CONTACT;
        for (let k = 0; k < 7; k++) {
          const a = clamp(since - k * 0.03, 0, 1);
          if (a <= 0) continue;
          sprites.add(FX.dust + Math.min(2, Math.floor(a * 3)), root.position.x + lx + Math.cos(k * 1.7) * (1.5 + a * 5),
            root.position.y + elevation(s) + 0.5 + a * (1.5 + k % 3), root.position.z + s + Math.sin(k * 1.7) * a * 4,
            2.5 + a * 5, 0.85 * (1 - a));
        }
      }
    }

    // Shadows on the road: the helicopter's drifts ahead; the container's marks its lane and tightens as it drops.
    const lowness = 1 - clamp(height / 7, 0, 1) * 0.35;
    // The aircraft's shadow sits under it and shrinks as it climbs away on arrival and departure, so it never pops off.
    const shadowGround = elevation(heliZ - 2) + 0.055;
    const reach = clamp(1 - (heli.position.y - shadowGround - HELI_HEIGHT - 1) / 22, 0, 1);
    heliShadow.position.set(heli.position.x, shadowGround, heliZ - 2);
    heliShadow.scaling.set(reach, 1, 1.4 * reach);
    heliShadow.setEnabled(reach > 0.001);
    containerShadow.position.set(baseX, elevation(z) + 0.06, z);
    containerShadow.scaling.set(6.4 * lowness, 1, 3 * lowness);
    containerShadow.setEnabled(distance < BREAK && Math.abs(x) < roadWidth(z) + 3);
  }
  update(-1000, 0, true);
  const quake = (distance: number) => {
    const bump = swings.reduce((strength, { distance: s }) =>
      Math.max(strength, 0.8 * smooth(s + HELI_LAND - 1.5, s + HELI_LAND, distance) * (1 - smooth(s, s + 9, distance))), 0);
    const crashHit = 0.9 * smooth(LAND - 8, LAND - 2, distance) * (1 - smooth(LAND + 4, LAND + 16, distance));
    const rumble = 0.18 * smooth(warning, warning + 15, distance) * (1 - smooth(last.distance + 20, last.distance + 50, distance));
    return Math.max(bump, crashHit, rumble);
  };
  return { update, quake };
}
