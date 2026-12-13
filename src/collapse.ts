import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { clamp, FRACTURE_LEAD, TREMOR_LEAD, tremorStrength } from './stage.ts';
import type { Course } from './stage.ts';
import { FX } from './effects.ts';
import type { Sprites } from './effects.ts';
import type { loadVehicles } from './vehicles.ts';

type Edge = number | ((s: number) => number);
type Strip = (name: string, from: number, to: number, left: Edge, right: Edge, color: string,
  lift?: Edge, rightLift?: Edge, parent?: TransformNode) => void;
type Box = (color: string, width: number, height: number, depth: number, x: number, y: number,
  z: number, parent?: TransformNode) => Mesh;

export function buildCollapse(scene: Scene, root: TransformNode, course: Course,
  event: NonNullable<Course['collapse']>, vehicles: Awaited<ReturnType<typeof loadVehicles>>,
  sprites: Sprites, strip: Strip, box: Box) {
  const { center, elevation, roadWidth } = course;
  const { ramp, breaks } = event;
  const { lip, length, offset, halfWidth, rise } = ramp;
  const foot = lip - length;
  const deck = (s: number) => 0.06 + rise * (s - foot) / length;
  const slab = group('buckling asphalt');
  const hinge = group('ramp hinge');
  hinge.position.set(center(foot), elevation(foot), foot);
  slab.parent = hinge;
  slab.position.copyFrom(hinge.position).negateInPlace();
  const cyan = '#49faff';
  strip('road', foot, lip, offset - halfWidth, offset + halfWidth, '#454356', deck, deck, slab);
  for (const sign of [-1, 1]) {
    const edge = offset + sign * halfWidth;
    strip('broken edge', foot, lip, edge, edge, '#272137', sign < 0 ? 0 : deck, sign < 0 ? deck : 0, slab);
    strip('guide', foot - 21, foot, edge - .09, edge + .09, cyan, .08);
    strip('edge', foot, lip, edge - .09, edge + .09, '#fff0cc', s => deck(s) + .04, undefined, slab);
  }
  for (let s = foot + 1; s < lip - 1; s += 3.5) {
    const top = (z: number) => deck(z) + .06;
    strip('arrow stem', s, s + 1, offset - .34, offset + .34, cyan, top, top, slab);
    strip('arrow tip', s + 1, s + 2.4, z => offset - (s + 2.4 - z), z => offset + (s + 2.4 - z), cyan, top, top, slab);
  }

  function group(name: string) {
    const node = new TransformNode(name, scene);
    node.parent = root;
    return node;
  }
  const holes = breaks.map(({ start, end, safe }) => {
    const side = -safe || -Math.sign(offset);
    const mid = start + 5;
    const vehicle = group(safe ? 'falling hatch' : 'falling bus');
    if (safe) vehicles.mountHazard({ kind: 'taxi', width: 1.45, length: 2.72,
      offset: 0, distance: mid, paint: safe > 0 ? '#ffbc57' : '#ef72a1' }, vehicle);
    else vehicles.mountBus(vehicle);
    const lamp = group('toppling streetlight');
    lamp.position.set(center(start) + side * (roadWidth(start) + .6), elevation(start), start);
    box('#423549', .2, 6, .2, 0, 3, 0, lamp);
    box('#403046', 1.8, .25, .6, -side * .8, 6, 0, lamp);
    box('#ffe297', 1.6, .22, .51, -side * .8, 5.79, 0, lamp);
    const width = (s: number) => roadWidth(s) * (safe ? .5 : 1);
    const axis = (s: number) => -safe * width(s);
    strip('abyss', start, end, s => axis(s) - width(s), s => axis(s) + width(s), '#120e22', -14);
    for (const sign of [-1, 1]) {
      const wall = (s: number) => axis(s) + sign * width(s);
      strip('earth', start, end, wall, wall, '#623b41', sign < 0 ? 0 : -14, sign < 0 ? -14 : 0);
      const z = sign < 0 ? start : end;
      box('#392337', 2 * width(z), 14, .21, center(z) + axis(z), elevation(z) - 7, z);
      for (let i = 0; i < 9; i++) {
        const x = center(z) + axis(z) + (i - 4) * width(z) / 4.5;
        box(i % 2 ? '#744451' : '#473344', width(z) / 4, 1.6, 1 + i % 3 * .64,
          x, elevation(z) - 1.1, z).rotation.z = Math.sin(i * 7) * .45;
      }
      for (let z = start + 1; z < end; z += 1.5) {
        const size = .6 + .4 * Math.sin(z * 11);
        const rock = box(size > .7 ? '#865453' : '#573947', size * 2, 2.2, 1.7,
          center(z) + wall(z), elevation(z) - 1.36, z);
        rock.rotation.set(.16, z, sign * .32);
      }
      const pipeZ = start + (sign < 0 ? 3 : 8);
      const pipeX = center(pipeZ) + wall(pipeZ);
      box('#ff712c', 3.6, .76, .76, pipeX, elevation(pipeZ) - 2, pipeZ);
      box('#ff9c4a', .32, 1, 1, pipeX - sign * 1.5, elevation(pipeZ) - 2, pipeZ);
    }
    // Fractures run back toward the rider, confined to the failing lane.
    // Keep the near end visible after the drop so the edge stays readable.
    const fault = [5.9, 3.2, 4.5, 2.1, 3.3, 1.4, 2.4];
    const cracks = fault.slice(1).map((next, i) => {
      const node = group('spreading crack');
      const z = start - i * 4;
      const line = (s: number) => side * (fault[i] + (next - fault[i]) * (z - s) / 4);
      const radius = (s: number) => .18 + .48 * (i % 2 ? (z - s) / 4 : 1 - (z - s) / 4);
      strip('fissure', z - 4, z, s => line(s) - radius(s), s => line(s) + radius(s),
        '#1c1422', .065, .065, node);
      const tip = i % 2 ? z - 4 : z - 2.8;
      strip('exposed edge', tip, tip + 2.8, s => line(s) - .1, s => line(s) + radius(s) * .52,
        '#ff6538', .085, .085, node);
      if (i % 2 === 0) {
        const branch = (s: number) => line(s) + side * (z - s) * .83;
        strip('splinter', z - 4, z, s => branch(s) - .18, s => branch(s) + .18,
          '#201827', .07, .07, node);
      }
      return { node, z, x: center(z) + line(z) };
    });
    const panels = Array.from({ length: 4 }, (_, i) => {
      const panel = group('fractured pavement');
      const edge = (j: number) => (s: number) => axis(s) + width(s) *
        (j / 2 - 1 + (j > 0 && j < 4 ? .12 * Math.sin(s * 2 + j) : 0));
      strip('road', start, end, edge(i), edge(i + 1), '#454356', 0, 0, panel);
      strip('crack', start, end, edge(i), s => edge(i)(s) + .14, '#1b1524', .055, .055, panel);
      return panel;
    });
    const chunks = Array.from({ length: 12 }, (_, i) => {
      const size = .35 + i % 4 * .2;
      return box(i % 2 ? '#564558' : '#a66b58', size, size * .7, size, 0, 0, 0, root);
    });
    return (distance: number, reduced: boolean) => {
      const remaining = start - distance;
      const t = clamp(1 - remaining / FRACTURE_LEAD, 0, 2);
      const strength = tremorStrength(remaining);
      const vibration = reduced ? 0 : strength * Math.sin(distance * 1.6);
      cracks.forEach(({ node, z, x }, i) => {
        const age = (TREMOR_LEAD - remaining - i * 3.4) / 23;
        node.setEnabled(age >= 0);
        if (reduced || age <= 0 || age >= 1) return;
        for (const sign of [-1, 1]) {
          sprites.add(FX.dust + Math.floor(age * 3),
            root.position.x + x + sign * age * 1.6, root.position.y + elevation(z) + .4 + age * 1.9,
            root.position.z + z, 2.1 + age * 3.6, 1 - age ** 2);
        }
      });
      panels.forEach((panel, i) => {
        const fall = Math.max(0, t - i * .06);
        panel.position.y = (i % 2 ? .14 : -.14) * vibration - 32 * fall ** 2;
        panel.setEnabled(fall < .7);
      });
      lamp.rotation.z = side * Math.min(1.86, t * t * 2.4) + vibration * .085;
      lamp.position.y = elevation(start) - Math.max(0, t - .8) * 5;
      if (!reduced && distance > start - 46 && t < .65) {
        for (let i = 0; i < 5; i++) {
          const age = ((distance + 50 + i * 2.6) % 13) / 13;
          sprites.add(FX.smoke + Math.floor(age * 5), root.position.x + center(start) + side * 6.6,
            root.position.y + elevation(start) + age * 4, root.position.z + start + age,
            1 + age * 2, (1 - age) * .8);
        }
      }
      const drop = Math.max(0, t - (safe ? .14 : .42));
      vehicle.setEnabled(drop < 1);
      vehicle.position.set(center(mid) + side * 4.6, elevation(mid) + Math.abs(vibration) * .18 + drop * 3 - drop ** 3 * 20, mid);
      const slope = (elevation(mid + 4) - elevation(mid - 4)) / 8;
      const bend = (center(mid + 4) - center(mid - 4)) / 8;
      vehicle.rotation.set(drop * 1.7 - Math.atan(slope), Math.atan(bend) - side * .08, side * drop * .5 + vibration * .045);
      chunks.forEach((chunk, i) => {
        const age = t - i % 4 * .09;
        const visible = !reduced && age > 0 && age < 1.15;
        chunk.setEnabled(visible);
        if (!visible) return;
        const z = start + (end - start) * (i % 6) / 6;
        const x = center(z) + axis(z) + Math.cos(i * 9) * width(z) * .9;
        const y = elevation(z);
        chunk.position.set(x, y + age * (9 + i % 5 * 3 - 25 * age), z + age * 3);
        chunk.rotation.set(i + age * 6, i, age * 9);
        if (i % 2 === 0) sprites.add(FX.dust + Math.min(2, Math.floor(age * 3)),
          root.position.x + x, root.position.y + y + age * 3, root.position.z + z,
          2 + age * 6, .85 * (1 - age / 1.15));
      });
    };
  });
  function update(distance: number, reduced: boolean) {
    hinge.rotation.x = reduced ? 0 : Math.atan(rise / length) * clamp((foot - 6 - distance) / 16, 0, 1);
    for (const hole of holes) hole(distance, reduced);
  }
  update(0, true);
  return update;
}
