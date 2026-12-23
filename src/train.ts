// Runaway Train presentation. Collision data comes from `course.train` and `trainCars`; nothing here feeds back.
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Run } from './game.ts';
import { TRAIN_BEAT } from './game.ts';
import { createLightPatch } from './night-lights.ts';
import { clamp, TRAIN_BEND, TRAIN_CARS, TRAIN_TRACK, trainCars, trainPath, trainProgress } from './stage.ts';
import type { Course } from './stage.ts';
import { loadTrain, trainMaterials } from './train-assets.ts';
import type { TrainModels } from './train-assets.ts';
import { createShapes } from './train-shapes.ts';
import type { Point } from './train-shapes.ts';

type TrainEvent = NonNullable<Course['train']>;

/** The track runs this far before the tunnel coordinate, hidden inside the tunnel shed. */
const SHED_BACK = 16;
/** The mouth stands half the longest car ahead of `tunnel`, so a car is still covered on the frame it becomes `out`. */
const MOUTH = 6.5;
/** How far past the bend the rails are laid across the far side. */
const EXIT = 110;
const FENCE_OFFSET = TRAIN_TRACK - 1.9;
/** Front face of the set-back row behind the track. */
const BACK_ROW = TRAIN_TRACK + 4.5;
/** Rail centres either side of the track centre, matching the wheelset model. */
const GAUGE = 1.05;
/** Wheel radius and axle height of the wheelset model on those rails. */
const WHEEL = 0.4;
const AXLE_HEIGHT = 0.52;
/** Bogie centres along each car kind (art/runaway-train/build_train.py). */
const BOGIES = { engine: 2.9, box: 2.45, flat: 4.5 } as const;

const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Camera widening while the train runs alongside: 0 (normal) to 1. Eased by rider distance. */
export function trainFraming(event: TrainEvent, distance: number) {
  return smooth(event.start + 28, event.start + 50, distance) * (1 - smooth(event.start + 100, event.start + 126, distance));
}

/** Front-row lots and district dressing that would stand in the rail corridor. */
export function trainClears(event: TrainEvent, sign: -1 | 1, z: number, depth: number) {
  const from = sign === event.side ? event.tunnel - SHED_BACK - 2 : event.crossing - 15;
  return z + depth / 2 > from && z - depth / 2 < event.crossing + 25;
}

interface TrainKit {
  material(color: string): StandardMaterial;
  roadHeight(z: number): number;
  facades: readonly string[];
  /** A side that stays open (the beach): no back row there. */
  openSide: -1 | 1 | undefined;
  headlight: StandardMaterial;
  staticMeshes: Mesh[];
}

/** One gate arm stripe or shard: where it rests, and how it leaves when the arm is struck. */
interface Piece { mesh: InstancedMesh; x: number; pivot: number; shard: boolean; spin: number }

export function buildTrain(scene: Scene, root: TransformNode, course: Course, event: TrainEvent, kit: TrainKit) {
  const { center, elevation, roadWidth } = course;
  const { side, tunnel, crossing, gate, ramp, landing } = event;
  const { material, roadHeight, facades, openSide, staticMeshes } = kit;
  const mats = trainMaterials(scene);
  const shapes = createShapes(scene, root);
  const { face, prism, block } = shapes;

  // Frames: across/up offsets from the road at `z`, and from the rail at arc position `s`.
  const road = (z: number, across: number, up: number): Point => [center(z) + across, roadHeight(z) + up, z];
  function rail(s: number) {
    const p = trainPath(event, s);
    return { x: center(p.distance) + p.offset, z: p.distance };
  }
  function track(s: number, across: number, up: number): Point {
    const p = rail(s), a = rail(s - 0.05), b = rail(s + 0.05);
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const x = p.x + (b.z - a.z) / length * across;
    const z = p.z - (b.x - a.x) / length * across;
    return [x, roadHeight(z) + up, z];
  }
  const roadBlock = (mat: StandardMaterial, z0: number, z1: number, a0: number, a1: number, y0: number, y1: number) =>
    block(mat, (a, b, c) => road(c ? z1 : z0, a ? a1 : a0, b ? y1 : y0));
  const trackBlock = (mat: StandardMaterial, s0: number, s1: number, a0: number, a1: number, y0: number, y1: number) =>
    block(mat, (a, b, c) => track(c ? s1 : s0, a ? a1 : a0, b ? y1 : y0));

  // Track (concept A): brown sleepers and grey rails on a stony ballast bed; flush boards where it crosses the street.
  const ballast = material('#6d6975'), stone = material('#a5a1ab'), sleeper = material('#8c522c');
  const steel = material('#a4adbf'), boards = material('#3a3644');
  const bendStart = crossing - TRAIN_BEND;
  const bendEnd = bendStart + TRAIN_BEND * Math.PI / 2;
  const trackEnd = bendEnd + EXIT;
  const onStreet = (s: number) => {
    const p = rail(s);
    return Math.abs(p.x - center(p.z)) < roadWidth(p.z) + 3.2;
  };
  let seed = 4127;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let s = tunnel - SHED_BACK, next = s; s < trackEnd; s = next) {
    next = s + (s > bendStart - 3 && s < bendEnd + 14 ? 1.2 : 2.4);
    const street = onStreet((s + next) / 2);
    if (street) trackBlock(boards, s, next, -1.75, 1.75, -0.02, 0.045);
    else {
      block(ballast, (a, b, c) => track(c ? next : s, (a ? 1 : -1) * (b ? 1.6 : 1.85), b ? 0.045 : -0.1));
      for (let at = s; at < next - 0.05; at += 0.6) {
        for (const edge of [-1, 1]) {
          const across = edge * (1.55 + random() * 0.4), along = at + random() * 0.5, r = 0.09 + random() * 0.09;
          const base = [track(along - r, across - r, 0), track(along - r * 0.4, across + r, 0), track(along + r, across, 0)];
          const peak = track(along, across, 0.05 + r);
          const inside = track(along, across, 0.02);
          for (let i = 0; i < 3; i++) face(stone, [base[i], base[(i + 1) % 3], peak], inside);
        }
      }
    }
    for (const across of [-GAUGE, GAUGE]) trackBlock(steel, s, next, across - 0.07, across + 0.07, 0.04, 0.13);
    // Where the far side is the beach, the rails run out over the sand and sea on a low stone causeway.
    const far = rail((s + next) / 2);
    if (openSide === -side && (far.x - center(far.z)) * openSide > roadWidth(far.z) + 3.1) {
      trackBlock(ballast, s, next, -2.1, 2.1, -0.75, -0.06);
      trackBlock(stone, s, next, -2.3, -2.1, -0.75, 0.02);
      trackBlock(stone, s, next, 2.1, 2.3, -0.75, 0.02);
    }
  }
  for (let s = tunnel - SHED_BACK; s < trackEnd; s += 0.75) {
    if (!onStreet(s + 0.17)) trackBlock(sleeper, s, s + 0.34, -1.5, 1.5, 0.03, 0.085);
  }

  // Tunnel shed behind the mouth (the portals themselves are models).
  const mouth = tunnel + MOUTH;
  const back = tunnel - SHED_BACK;
  const tx = side * TRAIN_TRACK;
  const concrete = material('#8b8894'), footing = material('#6a6675'), dark = material('#17141f');
  for (let z = back; z < mouth - 0.01; z += 4) {
    const z1 = Math.min(mouth, z + 4);
    for (const wall of [-1, 1]) {
      roadBlock(concrete, z, z1, tx + wall * 2.42, tx + wall * 2.9, -0.4, 5.05);
      roadBlock(dark, z, z1, tx + wall * 2.36, tx + wall * 2.42, -0.4, 4.75);
    }
    roadBlock(concrete, z, z1, tx - 2.9, tx + 2.9, 4.8, 5.25);
    roadBlock(dark, z, z1, tx - 2.4, tx + 2.4, 4.74, 4.8);
    // A plinth, a coping and a buttress break up the long side walls.
    for (const wall of [-1, 1]) {
      roadBlock(footing, z, z1, tx + wall * 2.9, tx + wall * 2.98, -0.4, 0.7);
      roadBlock(footing, z, z1, tx + wall * 2.75, tx + wall * 3.08, 5.05, 5.33);
      roadBlock(footing, z, Math.min(z1, z + 0.5), tx + wall * 2.9, tx + wall * 3.06, 0.7, 5.05);
    }
  }
  roadBlock(dark, back + 0.35, back + 0.55, tx - 2.42, tx + 2.42, -0.4, 4.8);

  // Corridor fence (concept A): dark posts and rails with chain link between.
  const iron = material('#55535f');
  for (let z = mouth + 0.5; z < crossing - 17; z += 2.5) {
    const at = side * FENCE_OFFSET;
    roadBlock(iron, z - 0.08, z + 0.08, at - 0.08, at + 0.08, 0, 1.45);
    if (z + 2.5 >= crossing - 17) break;
    for (const y of [0.18, 1.24]) roadBlock(iron, z, z + 2.5, at - 0.05, at + 0.05, y, y + 0.09);
    face(mats.chain, [road(z, at, 0.27), road(z + 2.5, at, 0.27), road(z + 2.5, at, 1.24), road(z, at, 1.24)],
      road(z, at + side, 0.7), 0.8);
  }

  // Back row (concept A): gabled brick depots and taller brick blocks, tinted from the district's facades.
  const roofing = material('#3b3846'), trim = material('#e8dcc0'), shutter = material('#7d7a86');
  const tints = [0, 0, 3, 2].map(i => facades[i % facades.length]);
  /** `yaw` turns the lot; `front` (±1) is the direction of its street face along the lot's across axis. */
  function building(x: number, z: number, y: number, yaw: number, front: number, index: number, gabled: boolean) {
    const brick = mats.brick(tints[index % tints.length]);
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    /** u along the facade, up, v from the lot centre towards the street. */
    const at = (u: number, up: number, v: number): Point => [x + front * v * cos + u * sin, y + up, z - front * v * sin + u * cos];
    const box = (mat: StandardMaterial, u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, tile = 1) =>
      block(mat, (a, b, c) => at(a ? u1 : u0, b ? y1 : y0, c ? v1 : v0), tile);
    if (gabled) {
      const height = 3.5 + index * 5 % 3 * 0.4;
      box(brick, -4.1, 4.1, -1.5, height, -3, 3, 2);
      const peak = height + 2;
      const gable = (v: number) => [at(-4.1, height, v), at(4.1, height, v), at(0, peak, v)];
      prism(brick, gable(-3), gable(3), 2);
      for (const u of [-1, 1]) {
        const slope = (v: number) => [at(u * 4.6, height - 0.15, v), at(u * 4.6, height + 0.18, v), at(0, peak + 0.36, v), at(0, peak + 0.03, v)];
        prism(roofing, slope(-3.3), slope(3.35));
      }
      box(shutter, -1.75, 1.75, 0, 2.7, 3, 3.12);
      box(dark, -1.4, 1.4, 0, 2.35, 3.12, 3.15);
      for (const u of [-0.7, 0.7]) box(shutter, u - 0.62, u + 0.62, 0.08, 2.27, 3.15, 3.18);
      box(trim, -1.9, 1.9, 2.7, 2.95, 3, 3.45);
    } else {
      const height = 7 + index * 5 % 4 * 0.9;
      box(brick, -4.1, 4.1, -1.5, height, -3, 3, 2);
      box(trim, -4.14, 4.14, -1.5, 2.6, 2.9, 3.07);
      box(roofing, -4.45, 4.45, height, height + 0.38, -3.3, 3.35);
      for (const u of [-2.35, 0, 2.35]) {
        box(shutter, u - 0.75, u + 0.75, 0, 2.05, 3.07, 3.12);
        box(mats.glass, u - 0.5, u + 0.5, 3.35, height - 0.7, 3, 3.06);
        box(trim, u - 0.66, u + 0.66, height - 0.7, height - 0.48, 3, 3.12);
        box(trim, u - 0.66, u + 0.66, 3.13, 3.35, 3, 3.15);
        box(roofing, u - 0.03, u + 0.03, 3.35, height - 0.7, 3.06, 3.08);
        box(roofing, u - 0.5, u + 0.5, (height + 2.65) / 2, (height + 2.65) / 2 + 0.07, 3.06, 3.08);
      }
      // A window on each end wall, which the approaching rider sees first.
      for (const u of [-4.1, 4.1]) {
        const out = Math.sign(u) * 0.05;
        box(mats.glass, u - 0.05 + out, u + 0.05 + out, 3.35, height - 0.9, -0.6, 0.6);
        box(trim, u - 0.07 + out, u + 0.07 + out, 3.13, 3.35, -0.75, 0.75);
      }
    }
  }
  let index = 0;
  for (let z = back - 2; z < crossing + 24; z += 9.5, index++) {
    for (const sign of [-1, 1] as const) {
      if (sign === openSide) continue;
      if (sign !== side && z + 4.25 < crossing - 15) continue;
      // A slot where the rails leave the street.
      if (sign !== side && Math.abs(z - crossing) < 8) continue;
      // Turned with the road, so a bend never swings a corner into the track.
      const yaw = Math.atan2(center(z + 4) - center(z - 4), 8);
      const offset = sign > 0 ? 1 : 0;
      building(center(z) + sign * (BACK_ROW + 3), z, elevation(z), yaw, -sign, index + offset, (index + offset) % 3 !== 1);
    }
  }
  // Two rows either side of the exit, so the rails leave between buildings.
  if (-side !== openSide) {
    for (const offset of [31, 40.5, 50]) {
      for (const edge of [-1, 1]) {
        const z = crossing + edge * 8;
        const i = Math.round(offset / 10) + (edge > 0 ? 1 : 0);
        building(center(z) - side * offset, z, elevation(z), edge * Math.PI / 2, 1, i, i % 2 === 0);
      }
    }
  }

  // Loading ramp (concept A): chequer plate deck, teal flanks with yellow edges, a support block and a cyan toe.
  const rampStart = ramp.lip - ramp.length;
  const teal = material('#14b3ad'), yellow = material('#ffc92b'), support = material('#33303f');
  const surface = (s: number, up = 0) => elevation(s) + 0.045 + (s - rampStart) / ramp.length * ramp.rise + up;
  const deck = (s: number, across: number, y: number): Point => [center(s) + across, y, s];
  const left = ramp.offset - ramp.halfWidth, right = ramp.offset + ramp.halfWidth;
  for (let s = rampStart; s < ramp.lip - 0.01; s += 2) {
    const s1 = Math.min(ramp.lip, s + 2);
    const slab = (mat: StandardMaterial, a0: number, a1: number, low: (z: number) => number, high: (z: number) => number) =>
      block(mat, (a, b, c) => { const z = c ? s1 : s; return deck(z, a ? a1 : a0, b ? high(z) : low(z)); });
    face(mats.plate, [deck(s, left, surface(s)), deck(s, right, surface(s)), deck(s1, right, surface(s1)), deck(s1, left, surface(s1))],
      deck(s, ramp.offset, surface(s) - 5));
    for (const [edge, inward] of [[left, 1], [right, -1]]) {
      const under = (z: number) => Math.max(elevation(z), surface(z, -0.42));
      slab(teal, edge - inward * 0.12, edge + inward * 0.06, under, z => surface(z, 0.015));
      slab(yellow, edge - inward * 0.12, edge + inward * 0.3, z => surface(z, 0.005), z => surface(z, 0.04));
    }
  }
  const pier = (from: number, to: number, half: number) => block(support, (a, b, c) => {
    const z = c ? to : from;
    return deck(z, ramp.offset + (a ? half : -half), b ? surface(z, -0.04) : elevation(z));
  });
  pier(ramp.lip - 2.4, ramp.lip - 0.2, 1.3);
  pier(rampStart + 7.4, rampStart + 8.6, 0.9);
  block(teal, (a, b, c) => deck(c ? ramp.lip : ramp.lip - 0.16, a ? right + 0.12 : left - 0.12, surface(ramp.lip, b ? 0.02 : -0.38)));
  block(yellow, (a, b, c) => deck(c ? ramp.lip + 0.02 : ramp.lip - 0.26, a ? right + 0.12 : left - 0.12, surface(ramp.lip, b ? 0.09 : 0.02)));
  block(mats.marker, (a, b, c) => deck(c ? rampStart + 0.18 : rampStart - 0.24, a ? right + 0.12 : left - 0.12, elevation(rampStart) + (b ? 0.14 : 0)));

  // Jump markers (concept A): a cyan centre line and paired arrows into the ramp, and a box where the flight lands.
  const under: Point = [0, -1000, 0];
  const paint = (z0: number, z1: number, a0: number, a1: number) => face(mats.marker,
    [road(z0, a0, 0.075), road(z0, a1, 0.075), road(z1, a1, 0.075), road(z1, a0, 0.075)], under);
  for (let z = rampStart - 36; z < rampStart - 2; z += 3.2) paint(z, z + 1.8, ramp.offset - 0.11, ramp.offset + 0.11);
  for (const z of [rampStart - 27, rampStart - 12]) {
    for (const wing of [-1, 1]) {
      const at = ramp.offset + wing * 1.35;
      paint(z, z + 2.3, at - 0.27, at + 0.27);
      face(mats.marker, [road(z + 2.3, at - 0.8, 0.075), road(z + 2.3, at + 0.8, 0.075), road(z + 4.2, at, 0.075)], under);
    }
  }
  const [from, to] = [landing - 3, landing + 4];
  for (const [a0, a1] of [[left, left + 0.24], [right - 0.24, right], [ramp.offset - 0.9, ramp.offset - 0.66],
    [ramp.offset + 0.66, ramp.offset + 0.9]]) {
    for (let z = from; z < to - 0.01; z += 3.5) paint(z, z + 3.5, a0, a1);
  }
  for (const z of [from, to - 0.3]) paint(z, z + 0.3, left + 0.24, right - 0.24);

  // Crossing posts (concept A) and the gate's short black pivot posts (concept A).
  const white = material('#f4f2f0'), red = material('#df2a2c'), black = material('#1f1c2a');
  const gy = roadHeight(gate);
  /** An upright disc facing the approaching rider. */
  const disc = (mat: StandardMaterial, x: number, y: number, z0: number, z1: number, radius: number) => {
    const ring = (z: number): Point[] => Array.from({ length: 10 }, (_, i) =>
      [x + Math.cos(i / 10 * Math.PI * 2) * radius, y + Math.sin(i / 10 * Math.PI * 2) * radius, z]);
    prism(mat, ring(z0), ring(z1));
  };
  /** A bar in the plane facing the rider, centred on (x, y) and tilted by `angle`. */
  const bar = (mat: StandardMaterial, x: number, y: number, angle: number, u0: number, u1: number, z: number, width: number) =>
    block(mat, (a, b, c) => {
      const u = a ? u1 : u0, v = (b ? 0.5 : -0.5) * width;
      return [x + u * Math.cos(angle) - v * Math.sin(angle), y + u * Math.sin(angle) + v * Math.cos(angle), z + (c ? 0.06 : -0.06)];
    });
  const pivots: { sign: -1 | 1; x: number; length: number }[] = [];
  for (const sign of [-1, 1] as const) {
    // The rails pass just outside the train-side kerb here, so that post stands inside it, its crossbuck above the roofs.
    const post = roadWidth(gate) + (sign === side ? -0.2 : 0.7);
    const x = center(gate) + sign * post;
    roadBlock(white, gate - 0.4, gate + 0.4, sign * post - 0.4, sign * post + 0.4, 0, 0.28);
    roadBlock(white, gate - 0.11, gate + 0.11, sign * post - 0.11, sign * post + 0.11, 0.28, 5.05);
    for (const tilt of [-0.75, 0.75]) {
      const z = gate - 0.18 - (tilt > 0 ? 0.02 : 0);
      bar(white, x, gy + 4.45, tilt, -0.68, 0.68, z, 0.34);
      for (const [u0, u1] of [[-1.12, -0.68], [0.68, 1.12]]) bar(red, x, gy + 4.45, tilt, u0, u1, z, 0.34);
    }
    bar(white, x, gy + 3.05, 0, -0.35, 0.35, gate - 0.13, 0.09);
    [-0.47, 0.47].forEach((dx, i) => {
      disc(black, x + dx, gy + 3.05, gate - 0.27, gate - 0.05, 0.35);
      const lens = lensMesh(scene, mats.lamps[i], 0.23);
      lens.position.set(x + dx, gy + 3.05, gate - 0.29);
      lens.parent = root;
      staticMeshes.push(lens);
    });
    const pivot = sign * (post - 0.45);
    roadBlock(black, gate - 0.26, gate + 0.26, pivot - 0.26, pivot + 0.26, 0, 0.3);
    roadBlock(black, gate - 0.13, gate + 0.13, pivot - 0.13, pivot + 0.13, 0.3, 1.38);
    roadBlock(black, gate - 0.17, gate + 0.17, pivot - 0.17, pivot + 0.17, 1.38, 1.48);
    pivots.push({ sign, x: center(gate) + pivot, length: post - 0.45 });
  }

  // Two breakaway arms of red and white stripes, one instance each, so a strike can scatter them.
  const stripes = [red, white].map((mat, i) => {
    const source = CreateBox(`crossing gate stripe ${i}`, { width: 1, height: 0.24, depth: 0.15 }, scene);
    source.material = mat;
    source.parent = root;
    source.isVisible = false;
    source.isPickable = false;
    return source;
  });
  function piece(stripe: number, x: number, length: number, pivot: number, shard: boolean): Piece {
    const mesh = stripes[stripe % 2].createInstance('crossing gate piece');
    mesh.parent = root;
    mesh.scaling.set(length, shard ? 0.9 : 1, 1);
    mesh.isPickable = false;
    mesh.setEnabled(!shard);
    return { mesh, x, pivot, shard, spin: (random() - 0.5) * 16 };
  }
  const pieces: Piece[] = pivots.flatMap(({ sign, x, length }) => {
    const count = Math.round(length / 0.9);
    return Array.from({ length: count }, (_, i) =>
      piece(i, x - sign * (i + 0.5) * length / count, length / count, x, false));
  });
  for (let i = 0; i < 10; i++) pieces.push(piece(i, 0, 0.22 + random() * 0.25, 0, true));
  const star = starMesh(scene, mats.star);
  star.parent = root;
  star.setEnabled(false);

  shapes.build(staticMeshes);

  // Cars. Local +z is the direction of travel, y = 0 is the road; the models reach the collision roof or deck height.
  const cars = TRAIN_CARS.map(car => {
    const node = new TransformNode('train ' + car.kind, scene);
    node.parent = root;
    node.setEnabled(false);
    return node;
  });
  const axles: InstancedMesh[] = [];
  const beam = createLightPatch(root, kit.headlight, 'vehicle', roadHeight);
  let models: TrainModels | undefined;
  loadTrain(scene).then(loaded => {
    if (root.isDisposed()) return;
    models = loaded;
    TRAIN_CARS.forEach((car, i) => {
      const template = car.kind === 'engine' ? loaded.engine : car.kind === 'flat' ? loaded.flatbed
        : i % 2 ? loaded.boxcar : loaded.boxcarAlt;
      template.clone(`train ${car.kind} model`, cars[i])!.setEnabled(true);
      for (const bogie of [-1, 1]) {
        for (const axle of [-0.7, 0.7]) {
          const wheels = loaded.wheel.createInstance('train wheelset');
          wheels.parent = cars[i];
          wheels.position.set(0, AXLE_HEIGHT, bogie * BOGIES[car.kind] + axle);
          wheels.isPickable = false;
          axles.push(wheels);
        }
      }
    });
    for (const [z, yaw] of [[back - 0.2, 0], [mouth, Math.PI]]) {
      const portal = new TransformNode('train tunnel mouth', scene);
      portal.parent = root;
      portal.position.set(center(z) + tx, roadHeight(z), z);
      portal.rotation.y = yaw;
      loaded.portal.clone('train tunnel portal', portal)!.setEnabled(true);
    }
    }, error => console.warn('Train models failed to load', error));

  /** The struck arm, `age` seconds after the hit at world x `at`. */
  function scatter(age: number, at: number) {
    for (const { mesh, x, pivot, shard, spin } of pieces) {
      const reach = shard ? 0 : Math.abs(x - at);
      const loose = shard || reach < 1.7;
      mesh.setEnabled(!shard || age > 0);
      if (age <= 0 && !shard) {
        mesh.position.set(x, gy + 1.15, gate);
        mesh.rotation.set(0, 0, 0);
      } else if (loose) {
        // Thrown: ballistic until it reaches the road, then it lies where it landed.
        const lift = shard ? 2.5 + Math.abs(spin) * 0.3 : 4.6 - reach * 1.4;
        const drift = shard ? spin * 0.45 : (x - at) * 2.4 + spin * 0.12;
        const ahead = shard ? 2 + Math.abs(spin) * 0.35 : 6.5 - reach * 1.5;
        const t = Math.min(age, (lift + Math.sqrt(lift * lift + 36 * 1.05)) / 18);
        const landed = t < age;
        mesh.position.set((shard ? at : x) + drift * t, gy + 1.15 + lift * t - 9 * t * t, gate + ahead * t);
        mesh.rotation.set(landed ? 0 : spin * t, spin * 0.3 * t, landed ? 0 : spin * 0.6 * t);
      } else {
        // The stub swings open on its pivot and sags.
        const swing = Math.min(1, age * 4) * 1.15 + Math.sin(Math.min(age, 1) * Math.PI * 3) * (1 - Math.min(age, 1)) * 0.18;
        const span = Math.abs(x - pivot), inward = Math.sign(x - pivot);
        mesh.position.set(pivot + inward * span * Math.cos(swing), gy + 1.15 - Math.min(age, 0.5) * span * 0.08, gate + span * Math.sin(swing));
        mesh.rotation.set(0, -inward * swing, 0);
      }
    }
  }
  scatter(0, 0);

  let hitAt: number | undefined;
  let hitX = 0;
  return (run: Run, distance: number, night: number, reducedMotion: boolean) => {
    mats.light(night, models?.windows ?? []);
    // The cars follow rider distance. While a hit holds the rider, they are drawn rolling on to the recovery pose.
    const rolled = run.section === course.section && run.trainBeat !== undefined
      ? distance + (event.recover - distance) * Math.min(1, run.trainBeat / TRAIN_BEAT) : distance;
    const progress = trainProgress(event, rolled);
    let lit = false;
    trainCars(event, rolled).forEach((car, i) => {
      const node = cars[i];
      node.setEnabled(car.out);
      if (!car.out) return;
      const s = progress + car.at;
      const a = rail(s - car.length * 0.35), b = rail(s + car.length * 0.35), mid = rail(s);
      const rise = roadHeight(b.z) - roadHeight(a.z);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const grade = (elevation(mid.z + 1) - elevation(mid.z - 1)) / 2;
      node.position.set(mid.x, roadHeight(mid.z), mid.z);
      node.rotation.set(-Math.atan2(rise, Math.hypot(b.x - a.x, b.z - a.z)), yaw, Math.atan(-grade * Math.sin(yaw)));
      if (car.kind === 'engine' && night > 0) {
        lit = true;
        beam.place(mid.x + Math.sin(yaw) * (car.length / 2), mid.z + Math.cos(yaw) * (car.length / 2), yaw, 1.3);
      }
    });
    beam.mesh.setEnabled(lit);
    for (const axle of axles) axle.rotation.x = reducedMotion ? 0 : progress / WHEEL % (Math.PI * 2);

    // The crossing lamps alternate; reduced motion keeps both lit.
    const phase = Math.floor(run.totalTime * 2.5) % 2;
    mats.lamps.forEach((lamp, i) => lamp.diffuseColor.scaleToRef(reducedMotion || i === phase ? 1.25 : 0.18, lamp.emissiveColor));

    // The gate breaks on a missed ramp.
    const hit = run.section === course.section && run.trainOutcome === 'hit';
    if (!hit) {
      if (hitAt !== undefined) scatter(0, 0);
      for (const { mesh, shard } of pieces) if (shard) mesh.setEnabled(false);
      hitAt = undefined;
      star.setEnabled(false);
      return;
    }
    if (hitAt === undefined) {
      hitAt = run.totalTime;
      hitX = center(gate) + run.offset;
    }
    const age = run.totalTime - hitAt;
    scatter(reducedMotion ? 3 : Math.max(0.001, Math.min(age, 1.5)), hitX);
    const flash = !reducedMotion && age < 0.42;
    star.setEnabled(flash);
    if (flash) {
      star.position.set(hitX, gy + 1.35, gate - 0.3);
      star.scaling.setAll(0.5 + Math.min(1, age / 0.09) * 0.8);
      star.rotation.z = age * 2.5;
    }
  };
}

/** A round lamp lens facing back along the street. */
function lensMesh(scene: Scene, material: StandardMaterial, radius: number) {
  return polygonMesh(scene, 'crossing lamp lens', material, Array<number>(10).fill(radius));
}

/** The flat eight-point impact star of the gate break (concept A). */
function starMesh(scene: Scene, material: StandardMaterial) {
  return polygonMesh(scene, 'gate impact star', material, Array.from({ length: 16 }, (_, i) => i % 2 ? 0.34 : i % 4 ? 0.7 : 1));
}

/** A fan of the given radii around the origin in the x-y plane, facing -z. */
function polygonMesh(scene: Scene, name: string, material: StandardMaterial, radii: readonly number[]) {
  const positions = [0, 0, 0];
  const indices: number[] = [];
  radii.forEach((radius, i) => {
    const angle = i / radii.length * Math.PI * 2;
    positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    indices.push(0, 1 + i, 1 + (i + 1) % radii.length);
  });
  const mesh = new Mesh(name, scene);
  Object.assign(new VertexData(), { positions, indices, normals: positions.map((_, i) => i % 3 === 2 ? -1 : 0) }).applyToMesh(mesh);
  mesh.material = material;
  mesh.isPickable = false;
  return mesh;
}
