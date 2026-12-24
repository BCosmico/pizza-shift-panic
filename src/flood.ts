import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { clamp, floodDeck } from './stage.ts';
import type { Course } from './stage.ts';
import type { Tile } from './city.ts';
import { FX } from './effects.ts';
import type { Sprites } from './effects.ts';
import type { loadVehicles } from './vehicles.ts';

type Edge = number | ((s: number) => number);
type Strip = (name: string, from: number, to: number, left: Edge, right: Edge, color: string,
  lift?: Edge, rightLift?: Edge, parent?: TransformNode) => void;
type Box = (color: string, width: number, height: number, depth: number, x: number, y: number,
  z: number, parent?: TransformNode, tile?: Tile) => Mesh;
type Material = (color: string, tile?: Tile) => StandardMaterial;

const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Flash Flood: manhole geysers, a surge of water, tumbling debris and the scaffold ramp. */
export function buildFlood(scene: Scene, root: TransformNode, course: Course,
  event: NonNullable<Course['flood']>, vehicles: Awaited<ReturnType<typeof loadVehicles>>,
  sprites: Sprites, strip: Strip, box: Box, material: Material) {
  const { center, elevation, roadWidth } = course;
  const { scaffold, water, jets, debris, surge, warning } = event;
  const { start, top, descent, end, offset, halfWidth } = scaffold;
  const deck = (s: number) => floodDeck(course, s, offset);
  const cyan = '#64f5ff';
  const owned: StandardMaterial[] = [];
  root.onDisposeObservable.addOnce(() => owned.forEach(mat => mat.dispose()));

  // --- Scaffold: the walkable surface is floodDeck(), sampled on its three straight pieces. ---
  const lift = (s: number) => deck(s) + 0.012;
  for (const [from, to] of [[start, top], [top, descent], [descent, end]]) {
    strip('scaffold deck', from, to, offset - halfWidth, offset + halfWidth, '#d8d0cc', lift);
    for (const sign of [-1, 1]) {
      const edge = offset + sign * (halfWidth - 0.09);
      strip('scaffold edge', from, to, edge - 0.09, edge + 0.09, '#ff8c35', s => deck(s) + 0.03);
    }
  }
  for (const sign of [-1, 1]) {
    const edge = offset + sign * (halfWidth - 0.07);
    strip('ramp guide', start - 24, start, edge - 0.11, edge + 0.11, cyan, 0.063);
  }
  for (let s = start + 2.5; s + 2.4 < end - 1; s += 6) {
    if ([top, descent].some(corner => corner > s - 0.2 && corner < s + 2.6)) continue;
    const surface = (z: number) => deck(z) + 0.034;
    strip('arrow stem', s, s + 1, offset - 0.32, offset + 0.32, cyan, surface, surface);
    strip('arrow tip', s + 1, s + 2.4, z => offset - (s + 2.4 - z), z => offset + (s + 2.4 - z), cyan, surface, surface);
  }
  // A beam from point a to point b in stretch space.
  function beam(color: string, thick: number, a: Vector3, b: Vector3) {
    const length = Vector3.Distance(a, b);
    const mesh = box(color, thick, thick, length, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, undefined, 'pipe');
    mesh.lookAt(b);
    return mesh;
  }
  const point = (s: number, lateral: number, height: number) =>
    new Vector3(center(s) + lateral, elevation(s) + height, s);
  const frame = '#f08038';
  const bents: number[] = [];
  for (let s = start + 6; s < end - 3; s += 8) bents.push(s);
  bents.forEach((s, index) => {
    const height = deck(s);
    if (height < 0.4) return;
    for (const sign of [-1, 1]) {
      const lateral = offset + sign * (halfWidth - 0.15);
      box(frame, 0.22, height, 0.22, center(s) + lateral, elevation(s) + height / 2 - 0.05, s, undefined, 'pipe');
      box(frame, 0.2, 0.2, 0.9, center(s) + lateral, elevation(s) + 0.1, s, undefined, 'pipe');
      const next = bents[index + 1];
      if (next !== undefined && deck(next) > 0.4) {
        beam(frame, 0.12, point(s, lateral, 0.3), point(next, lateral, deck(next) - 0.35));
        beam(frame, 0.12, point(s, lateral, deck(s) - 0.35), point(next, lateral, 0.3));
      }
    }
    box(frame, halfWidth * 2 + 0.3, 0.2, 0.3, center(s) + offset, elevation(s) + height - 0.2, s, undefined, 'pipe');
    beam(frame, 0.11, point(s, offset - halfWidth + 0.15, 0.3), point(s, offset + halfWidth - 0.15, height - 0.35));
    beam(frame, 0.11, point(s, offset + halfWidth - 0.15, 0.3), point(s, offset - halfWidth + 0.15, height - 0.35));
  });
  for (const sign of [-1, 1]) {
    const lateral = offset + sign * (halfWidth - 0.04);
    for (let s = start; s < end - 0.5; s += 2) {
      const to = Math.min(s + 2, end);
      const rise = deck(to) - deck(s);
      const mid = point((s + to) / 2, lateral, (deck(s) + deck(to)) / 2 + 0.2);
      const kick = box(Math.round((s - start) / 2) % 2 ? '#3c3648' : '#ffd84a', 0.1, 0.28, to - s + 0.02,
        mid.x, mid.y, mid.z, undefined, 'pipe');
      kick.rotation.x = -Math.atan2(rise, to - s);
    }
    const posts: number[] = [];
    for (let s = start + 2; s < end - 1; s += 4) posts.push(s);
    posts.forEach((s, index) => {
      box('#ff8c35', 0.08, 0.7, 0.08, center(s) + lateral, elevation(s) + deck(s) + 0.37, s, undefined, 'pipe');
      const next = posts[index + 1];
      if (next !== undefined) beam('#ff8c35', 0.09, point(s, lateral, deck(s) + 0.7), point(next, lateral, deck(next) + 0.7));
    });
  }
  // Amber beacons at the foot flash with the roadwork lights.
  const beacons: Mesh[] = [];
  for (const sign of [-1, 1]) {
    const lateral = offset + sign * (halfWidth + 0.5);
    box('#433547', 0.14, 2.4, 0.14, center(start - 2) + lateral, elevation(start - 2) + 1.2, start - 2);
    beacons.push(box('#ffb43a', 0.34, 0.26, 0.2, center(start - 2) + lateral, elevation(start - 2) + 2.5, start - 2, root));
  }

  // --- Manhole covers rattle, then geysers burst through them. ---
  const dark = material('#3a3948');
  const puddleMaterial = material('#274463');
  const manholes = jets.map(jet => {
    const node = new TransformNode('manhole', scene);
    node.parent = root;
    node.setEnabled(false);
    const ground = elevation(jet.distance);
    node.position.set(center(jet.distance) + jet.offset, ground, jet.distance);
    const puddle = CreateCylinder('manhole puddle', { diameter: 3, height: 0.01, tessellation: 10 }, scene);
    puddle.material = puddleMaterial;
    puddle.parent = node;
    puddle.position.y = 0.04;
    puddle.isPickable = false;
    const cover = CreateCylinder('manhole cover', { diameter: 1.15, height: 0.1, tessellation: 10 }, scene);
    cover.material = dark;
    cover.parent = node;
    cover.position.y = 0.06;
    cover.isPickable = false;
    return { node, cover, puddle, jet };
  });

  // --- Water: a gridded surface whose front is the surge wall. ---
  const COLUMNS = 6;
  const ROWS = 22;
  const waterMaterial = new StandardMaterial('flood water', scene);
  waterMaterial.diffuseColor = Color3.White();
  waterMaterial.diffuseTexture = material('#ffffff', 'floodWater').diffuseTexture;
  waterMaterial.emissiveColor = waterMaterial.diffuseColor.scale(0.3);
  waterMaterial.specularColor = Color3.Black();
  waterMaterial.alpha = 0.93;
  waterMaterial.backFaceCulling = false;
  owned.push(waterMaterial);
  const positions = new Float32Array((ROWS + 1) * (COLUMNS + 1) * 3);
  const colors = new Float32Array((ROWS + 1) * (COLUMNS + 1) * 4).fill(1);
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < normals.length; i += 3) normals[i + 1] = 1;
  const uvs = new Float32Array((ROWS + 1) * (COLUMNS + 1) * 2);
  const indices: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLUMNS; c++) {
      const a = r * (COLUMNS + 1) + c;
      indices.push(a, a + COLUMNS + 1, a + 1, a + 1, a + COLUMNS + 1, a + COLUMNS + 2);
    }
  }
  const surface = new Mesh('flood surface', scene);
  const data = new VertexData();
  data.positions = Array.from(positions);
  data.normals = Array.from(normals);
  data.colors = Array.from(colors);
  data.uvs = Array.from(uvs);
  data.indices = indices;
  data.applyToMesh(surface, true);
  surface.material = waterMaterial;
  surface.parent = root;
  surface.isPickable = false;
  surface.alwaysSelectAsActiveMesh = true;
  surface.hasVertexAlpha = false;
  surface.setEnabled(false);

  function frontAt(distance: number) {
    return clamp(distance + 100 - (distance - surge) * 3.6, water.start, water.end);
  }
  function drawWater(front: number, time: number, reduced: boolean) {
    const length = water.end - front;
    for (let r = 0; r <= ROWS; r++) {
      const along = length * (r / ROWS) ** 1.5;
      const s = front + along;
      // The first metres rise into a crest of foam; the body ripples gently.
      const crest = Math.exp(-(((along - 1.8) / 2.4) ** 2)) * 2.5;
      const ripple = reduced ? 0 : Math.sin(s * 0.9 - time * 3.2) * 0.07 + Math.sin(s * 0.37 + time * 1.7) * 0.05;
      // Never let the foam crest rise over the scaffold deck it is meant to be safe beneath.
      const raw = water.depth * smooth(0, 5, along) + crest + ripple;
      const level = s >= start && s < end ? Math.min(raw, Math.max(water.depth, deck(s) - 0.2)) : raw;
      const x = center(s);
      const wide = roadWidth(s) + 3.3;
      const y = elevation(s) + Math.max(0.05, level);
      const shade = clamp(0.92 + ripple * 1.6 + crest * 0.4, 0.75, 1.3);
      for (let c = 0; c <= COLUMNS; c++) {
        const v = r * (COLUMNS + 1) + c;
        positions[v * 3] = x + (c / COLUMNS * 2 - 1) * wide;
        positions[v * 3 + 1] = y + (reduced ? 0 : Math.sin(c * 2.1 + s * 0.6 + time * 2.4) * 0.04);
        positions[v * 3 + 2] = s;
        uvs[v * 2] = positions[v * 3] / 5;
        // The waves run toward the rider.
        uvs[v * 2 + 1] = s / 5 + (reduced ? 0 : time * 0.9 % 1);
        const foam = clamp(1 - along / 4.5, 0, 1);
        colors[v * 4] = Math.min(1, shade + foam * 0.25);
        colors[v * 4 + 1] = Math.min(1, shade + foam * 0.22);
        colors[v * 4 + 2] = Math.min(1, shade + foam * 0.2);
      }
    }
    surface.updateVerticesData(VertexBuffer.PositionKind, positions);
    surface.updateVerticesData(VertexBuffer.ColorKind, colors);
    surface.updateVerticesData(VertexBuffer.UVKind, uvs);
  }

  // --- Debris carried by the flood. ---
  const carried = debris.map((item, index) => {
    const node = new TransformNode(`flood ${item.kind}`, scene);
    node.parent = root;
    node.setEnabled(false);
    if (item.kind === 'car') {
      vehicles.mountHazard({ kind: 'taxi', width: 1.45, length: 2.72, offset: 0, distance: 0, paint: item.paint }, node);
    } else if (item.kind === 'dumpster') {
      vehicles.mountDumpster(node);
    } else {
      vehicles.mountStall(node);
    }
    return { item, node, index, z: 0, x: 0, kick: 0, roll: 0 };
  });

  function update(distance: number, time: number, reduced: boolean) {
    const active = distance > warning - 40 && distance < scaffold.end + 24;
    for (let i = 0; i < manholes.length; i++) {
      const { node, cover, puddle, jet } = manholes[i];
      const ahead = jet.distance - distance;
      node.setEnabled(ahead > -24 && ahead < 150);
      if (!node.isEnabled()) continue;
      const rattle = reduced ? 0 : smooth(warning - 6, warning + 30, distance);
      const burst = smooth(jet.distance - 62, jet.distance - 24, distance);
      const shake = rattle * (0.35 + burst);
      cover.position.y = 0.06 + Math.abs(Math.sin(time * 41 + i * 2.3)) * 0.1 * shake + burst * 0.12;
      cover.rotation.x = Math.sin(time * 37 + i) * 0.16 * shake;
      cover.rotation.z = Math.cos(time * 33 + i * 1.7) * 0.16 * shake;
      puddle.scaling.setAll(0.5 + burst * 1.2);
      puddle.setEnabled(burst > 0.02);
      if (burst <= 0.02) continue;
      const ground = elevation(jet.distance) + root.position.y;
      const x = root.position.x + center(jet.distance) + jet.offset;
      const z = root.position.z + jet.distance;
      const height = 2.6 + burst * 4.4;
      sprites.add(FX.splash + 1, x, ground + 0.12, z, 1.6 + burst * 2.4, burst * 0.9);
      const count = reduced ? 4 : 9;
      for (let k = 0; k < count; k++) {
        // Streaks climb the column; pale puffs bloom at the top.
        const phase = reduced ? (k + 0.5) / count : (time * 1.9 + k / count + i * 0.37) % 1;
        const sway = (reduced ? 0 : Math.sin(time * 6 + k * 2 + i)) * 0.35 * phase + Math.cos(k * 2.4) * 0.28;
        sprites.add(FX.rain, x + sway, ground + 0.2 + phase * height * 0.8, z + Math.sin(k * 3.1) * 0.25,
          0.55 + burst * 0.5, burst * (1 - phase * 0.4), 0, 3.4);
      }
      for (let k = 0; k < (reduced ? 2 : 4); k++) {
        const phase = reduced ? 0.6 + k * 0.1 : (time * 1.3 + k * 0.25 + i * 0.21) % 1;
        sprites.add(FX.steam + 3 + Math.min(2, Math.floor(phase * 3)), x + Math.cos(k * 2.2 + i) * (0.5 + phase),
          ground + height * (0.6 + phase * 0.5), z, 1.2 + burst * 1.8 * (0.5 + phase), burst * 0.75 * (1 - phase * 0.6));
      }
      if (!reduced) {
        for (let k = 0; k < 4; k++) {
          const phase = (time * 2.3 + k * 0.25 + i * 0.19) % 1;
          const angle = k * 1.7 + i;
          sprites.add(FX.rain, x + Math.cos(angle) * phase * 2.4, ground + height * (0.65 + 0.35 * Math.sin(phase * Math.PI)) - phase * phase * 2.6,
            z + Math.sin(angle) * phase * 1.6, 0.4, burst * (1 - phase), 0, 1.5);
        }
      }
    }
    for (const beacon of beacons) beacon.setEnabled(active && (reduced || time % 0.8 < 0.5));

    const front = frontAt(distance);
    const wet = distance >= surge && distance < scaffold.end + 40;
    surface.setEnabled(wet);
    const running = wet && front < water.end - 1;
    if (running) drawWater(front, time, reduced);
    if (running && !reduced && front > distance - 4) {
      // Foam and spray along the face of the wall.
      for (let k = 0; k < 7; k++) {
        const across = (k / 6 * 2 - 1) * (roadWidth(front) + 2);
        const phase = (time * 1.9 + k * 0.37) % 1;
        sprites.add(FX.dust + Math.min(2, Math.floor(phase * 3)), root.position.x + center(front) + across,
          root.position.y + elevation(front) + 1.2 + phase * 1.6, root.position.z + front + 0.5, 3 + phase * 2.4, 0.8 * (1 - phase));
      }
    }
    const flow = Math.max(0, distance - surge);
    for (const entry of carried) {
      const { item, index } = entry;
      entry.z = item.distance - flow * 0.22;
      entry.x = item.offset + (reduced ? 0 : Math.sin(time * 0.9 + index) * 0.5);
      entry.kick = 0;
      entry.roll = 0;
    }
    if (!reduced) {
      for (let a = 0; a < carried.length; a++) {
        for (let b = a + 1; b < carried.length; b++) {
          const first = carried[a], second = carried[b];
          const dz = Math.abs(first.z - second.z), dx = Math.abs(first.x - second.x);
          if (dz > 4.6 || dx > 3.4) continue;
          const hit = 1 - Math.max(dz / 4.6, dx / 3.4);
          const away = Math.sign(first.x - second.x) || 1;
          first.x += away * hit * 1.1; second.x -= away * hit * 1.1;
          first.kick += hit; second.kick += hit;
          first.roll += away * hit * 0.55; second.roll -= away * hit * 0.55;
          if (hit > 0.45 && wet) {
            const z = (first.z + second.z) / 2;
            sprites.add(FX.star + Math.floor(time * 12) % 3, root.position.x + center(z) + (first.x + second.x) / 2,
              root.position.y + elevation(z) + water.depth + 0.9, root.position.z + z, 1.5 + hit * 2, hit);
          }
        }
      }
    }
    for (const entry of carried) {
      const { item, node, index, z, x, kick, roll } = entry;
      const clearOfRamp = Math.abs(x - offset) > halfWidth + 1.2 || z > top + 4;
      const inWater = clearOfRamp && z > Math.max(front + 3, water.start + 1.5) && z < water.end && z > distance - 14;
      node.setEnabled(active && wet && inWater);
      if (!node.isEnabled()) continue;
      const bob = reduced ? 0 : Math.sin(time * 2.1 + index * 1.9) * 0.12;
      const lift = item.kind === 'car' ? water.depth - 0.5 : water.depth - 0.2;
      node.position.set(center(z) + x, elevation(z) + lift + bob + Math.min(1, kick) * 0.4, z);
      const tumble = reduced ? 0 : Math.sin(time * 0.8 + index * 2) * 0.5;
      node.rotation.set(reduced ? 0 : Math.sin(time * 1.3 + index) * 0.16,
        index * 1.1 + item.spin * (reduced ? 0 : time * 0.45), (item.kind === 'car' ? 0.35 : 0.85) * tumble * item.spin + roll);
      if (!reduced && Math.abs(kick) > 0.3 && distance - 8 < z) {
        sprites.add(FX.splash + Math.floor(time * 10 + index) % 3, root.position.x + center(z) + x,
          root.position.y + elevation(z) + water.depth + 0.4, root.position.z + z, 2.2, 0.7);
      }
    }
  }
  // Hidden until the rider is in range: the connector shows the next stretch before its first update.
  update(-1000, 0, true);
  const quake = (distance: number) => 0.55 * smooth(warning, warning + 22, distance)
    * (1 - smooth(start - 6, end - 14, distance)) + 0.2 * smooth(surge, start - 8, distance) * (1 - smooth(descent, end, distance));
  return { update, quake };
}
