// Runaway Train: greybox presentation. Collision data comes from `course.train` and `trainCars`; nothing here feeds back.
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Run } from './game.ts';
import { TRAIN_BEAT } from './game.ts';
import { clamp, TRAIN_BEND, TRAIN_CARS, TRAIN_TRACK, trainCars, trainPath, trainProgress } from './stage.ts';
import type { Course } from './stage.ts';

type TrainEvent = NonNullable<Course['train']>;
type Width = number | ((distance: number) => number);
type Box = (color: string, w: number, h: number, d: number, x: number, y: number, z: number, parent?: TransformNode) => Mesh;
type Strip = (name: string, from: number, to: number, left: Width, right: Width, paint: string, lift?: Width, rightLift?: Width) => void;

/** The track runs this far before the tunnel coordinate, hidden inside the tunnel shed. */
const SHED_BACK = 16;
/** The mouth stands half the longest car ahead of `tunnel`, so a car is still covered on the frame it becomes `out`. */
const MOUTH = 6.5;
/** How far past the bend the rails are laid across the far side. */
const EXIT = 110;
const FENCE_OFFSET = TRAIN_TRACK - 1.9;
/** Front face of the set-back row behind the track. */
const BACK_ROW = TRAIN_TRACK + 4.5;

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

export function buildTrain(scene: Scene, root: TransformNode, course: Course, event: TrainEvent, box: Box, strip: Strip,
  roadHeight: (z: number) => number, facades: readonly string[], openSide: -1 | 1 | undefined) {
  const { center, elevation, roadWidth } = course;
  const { side, tunnel, crossing, gate, ramp, landing } = event;
  const owned: StandardMaterial[] = [];
  root.onDisposeObservable.addOnce(() => owned.forEach(mat => mat.dispose()));
  function glow(color: string) {
    const mat = new StandardMaterial('train lamp', scene);
    mat.diffuseColor = Color3.FromHexString(color);
    mat.emissiveColor = Color3.FromHexString(color);
    mat.specularColor = Color3.Black();
    owned.push(mat);
    return mat;
  }
  /** World point of the rail at arc position `s`. */
  function rail(s: number) {
    const p = trainPath(event, s);
    return { x: center(p.distance) + p.offset, y: roadHeight(p.distance), z: p.distance };
  }

  // Rails, sleepers and ballast, laid in short straight pieces along the path.
  const bendEnd = crossing - TRAIN_BEND + TRAIN_BEND * Math.PI / 2;
  const trackEnd = bendEnd + EXIT;
  function lay(color: string, s: number, length: number, across: number, width: number, height: number, lift: number) {
    const a = rail(s), b = rail(s + length);
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const flat = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const mesh = box(color, width, height, Math.hypot(flat, dy) + 0.04, (a.x + b.x) / 2 + Math.cos(yaw) * across,
      (a.y + b.y) / 2 + lift, (a.z + b.z) / 2 - Math.sin(yaw) * across);
    // Across the road the sleepers lie along the grade, so the piece rolls with it.
    const d = (a.z + b.z) / 2;
    const grade = (elevation(d + 1) - elevation(d - 1)) / 2;
    mesh.rotation.set(-Math.atan2(dy, flat), yaw, Math.atan(-grade * Math.sin(yaw)));
  }
  for (let s = tunnel - SHED_BACK; s < trackEnd; s += 1.5) {
    lay('#4a4250', s, 1.5, 0, 3.8, 0.08, -0.05);
    lay('#8a5a3c', s + 0.3, 0.5, 0, 3.2, 0.08, 0.02);
    for (const across of [-0.9, 0.9]) lay('#d9e2ee', s, 1.5, across, 0.16, 0.12, 0.07);
  }

  // Tunnel mouth: a closed shed on the track, with a bright portal frame facing down the street.
  const mouth = tunnel + MOUTH;
  const back = tunnel - SHED_BACK;
  const tx = side * TRAIN_TRACK;
  for (let z = back; z < mouth - 0.01; z += 4) {
    const length = Math.min(4, mouth - z);
    const mid = z + length / 2;
    const y = roadHeight(mid);
    for (const wall of [-2.2, 2.2]) box('#2e2a3c', 0.5, 5.6, length + 0.1, center(mid) + tx + wall, y + 2.3, mid);
    box('#2e2a3c', 4.9, 0.7, length + 0.1, center(mid) + tx, y + 5.1, mid);
  }
  box('#11101a', 4.4, 5.4, 0.3, center(back) + tx, roadHeight(back) + 2.3, back);
  // The train runs the rider's way, so the mouth it leaves by faces away. The rear end gets the same frame.
  for (const z of [back - 0.2, mouth]) {
    const x = center(z) + tx, y = roadHeight(z);
    for (const wall of [-2.3, 2.3]) box('#b9a58f', 0.8, 6, 0.6, x + wall, y + 2.6, z);
    box('#b9a58f', 5.6, 1.3, 0.6, x, y + 5.5, z);
    box('#ffcb57', 4.4, 0.18, 0.66, x, y + 4.8, z);
  }

  // Fence between the sidewalk and the track.
  for (let z = mouth + 0.5; z < crossing - 17; z += 2.5) {
    const y = roadHeight(z + 1.25);
    const x = center(z + 1.25) + side * FENCE_OFFSET;
    const yaw = Math.atan2(center(z + 2.5) - center(z), 2.5);
    const pitch = -Math.atan((elevation(z + 2.5) - elevation(z)) / 2.5);
    box('#c9c2d6', 0.14, 1.3, 0.14, center(z) + side * FENCE_OFFSET, roadHeight(z) + 0.55, z);
    for (const height of [0.55, 1.05]) box('#c9c2d6', 0.07, 0.09, 2.55, x, y + height, z + 1.25).rotation.set(pitch, yaw, 0);
  }

  // Set-back back row, leaving a slot where the rails leave the street.
  let index = 0;
  for (let z = back - 2; z < crossing + 24; z += 9.5, index++) {
    for (const sign of [-1, 1] as const) {
      if (sign === openSide) continue;
      if (sign !== side && z + 4.25 < crossing - 15) continue;
      if (sign !== side && Math.abs(z - crossing) < 8) continue;
      const height = 5 + (index * 5 + (sign > 0 ? 3 : 0)) % 7;
      const x = center(z) + sign * (BACK_ROW + 3);
      const y = elevation(z);
      // Turned with the road, so a bend never swings a corner into the track.
      const yaw = Math.atan2(center(z + 4) - center(z - 4), 8);
      box(facades[(index + (sign > 0 ? 2 : 0)) % facades.length], 6, height + 2, 8.5, x, y + height / 2 - 1, z).rotation.y = yaw;
      box('#30283e', 6.3, 0.35, 8.8, x, y + height, z).rotation.y = yaw;
      box('#ffce72', 0.1, 0.9, 6.5, x - sign * 3.05 * Math.cos(yaw), y + 2, z + sign * 3.05 * Math.sin(yaw)).rotation.y = yaw;
    }
  }
  // Two blocks either side of the exit, so the rails leave between buildings.
  for (const offset of [30, 40, 50]) {
    for (const edge of [-1, 1]) {
      const z = crossing + edge * 8;
      if (-side === openSide) continue;
      box(facades[(offset / 10 + (edge > 0 ? 1 : 0)) % facades.length], 8, 9, 8, center(z) - side * offset, elevation(z) + 3.5, z);
    }
  }

  // Loading ramp: side skirts and a lip bumper on the generic ramp deck, chevrons before it and a landing mark.
  const rampStart = ramp.lip - ramp.length;
  const surface = (s: number) => roadHeight(s) - elevation(s) + (s - rampStart) / ramp.length * ramp.rise;
  for (const edge of [ramp.offset - ramp.halfWidth, ramp.offset + ramp.halfWidth]) {
    strip('train ramp skirt', rampStart, ramp.lip, edge, edge, '#5b6472', -0.02, surface);
  }
  box('#ffd45e', ramp.halfWidth * 2 + 0.2, 0.16, 0.4, center(ramp.lip) + ramp.offset, elevation(ramp.lip) + ramp.rise + 0.06, ramp.lip);
  const onRoad = (lift: number) => (s: number) => roadHeight(s) - elevation(s) + lift;
  for (const distance of [rampStart - 16, rampStart - 11]) {
    for (const wing of [-1, 1]) {
      const bar = box('#ffd45e', 1.7, 0.04, 0.45, center(distance) + ramp.offset + wing * 0.7, roadHeight(distance) + 0.08, distance);
      bar.rotation.y = wing * 0.6;
    }
  }
  for (let s = landing - 3; s < landing + 4; s += 2.4) {
    strip('train landing', s, s + 1.2, ramp.offset - ramp.halfWidth, ramp.offset + ramp.halfWidth, '#63ffcb', onRoad(0.075));
  }

  // Crossing posts with alternating lamps, and a two-arm breakaway gate.
  const red = glow('#ff3b30');
  const lamps: Mesh[][] = [[], []];
  const arms: { node: TransformNode; inward: number; x: number }[] = [];
  const gy = roadHeight(gate);
  for (const sign of [-1, 1]) {
    // The rails pass just outside the train-side kerb here, so that post stands inside it, its crossbuck above the roofs.
    const post = roadWidth(gate) + (sign === side ? -0.2 : 0.7);
    const x = center(gate) + sign * post;
    box('#efe9f5', 0.28, 4.9, 0.28, x, gy + 2.45, gate);
    for (const tilt of [-0.75, 0.75]) box('#fff7e0', 1.9, 0.26, 0.08, x, gy + 4.6, gate - 0.2).rotation.z = tilt;
    box('#1d1a28', 1.5, 0.6, 0.2, x, gy + 3, gate - 0.1);
    [-0.42, 0.42].forEach((dx, i) => {
      const lamp = box('#ff3b30', 0.44, 0.44, 0.12, x + dx, gy + 3, gate - 0.24, root);
      lamp.material = red;
      lamps[i].push(lamp);
    });
    const node = new TransformNode('crossing gate arm', scene);
    node.parent = root;
    node.position.set(x, gy + 1.15, gate);
    const length = post - 0.3;
    for (let d = 0, stripe = 0; d < length; d += 1.1, stripe++) {
      box(stripe % 2 ? '#f4f1ea' : '#e4453a', Math.min(1.1, length - d), 0.17, 0.12,
        -sign * (d + Math.min(1.1, length - d) / 2), 0, 0, node);
    }
    arms.push({ node, inward: -sign, x });
  }

  // Cars. Local +z is the direction of travel, y = 0 is the rail head, `height` is the collision roof or deck.
  const cars = TRAIN_CARS.map((car, index) => {
    const node = new TransformNode('train ' + car.kind, scene);
    node.parent = root;
    node.setEnabled(false);
    const { width: w, height: h, length: l } = car;
    const part = (color: string, bw: number, bh: number, bd: number, x: number, y: number, z: number) =>
      box(color, bw, bh, bd, x, y, z, node);
    part('#211d2b', w - 0.3, 0.45, l, 0, 0.72, 0);
    for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) {
      for (const z of [-l / 2 + 1, -l / 2 + 2.3, l / 2 - 2.3, l / 2 - 1]) part('#0f0e15', 0.3, 0.65, 0.9, x, 0.38, z);
    }
    if (car.kind === 'engine') {
      part('#e8332c', 2.3, h - 1.85, l * 0.58, 0, 0.95 + (h - 1.85) / 2, l * 0.12);
      part('#e8332c', w, h - 1.15, l * 0.3, 0, 0.95 + (h - 1.15) / 2, -l * 0.34);
      part('#ffd23f', w + 0.06, 0.28, l + 0.04, 0, 1.1, 0);
      part('#ffd23f', w + 0.1, 0.22, l * 0.3, 0, h - 0.11, -l * 0.34);
      part('#bfe8ff', w + 0.04, 0.75, l * 0.22, 0, h - 0.8, -l * 0.34);
      part('#ffd23f', 2.4, 1.15, 0.2, 0, 1.55, l * 0.41);
      part('#fff6c8', 0.7, 0.45, 0.24, 0, 2.3, l * 0.42);
      part('#1d1a28', 0.75, 1.1, 0.75, 0, h - 0.55, l * 0.27);
      part('#ffd23f', w, 0.5, 0.5, 0, 0.5, l / 2 - 0.25).rotation.x = 0.5;
    } else if (car.kind === 'box') {
      const paint = ['#3f8f9c', '#d9873c', '#7a5aa6', '#4f9560'][index % 4];
      part(paint, w, h - 1.1, l - 0.2, 0, 0.95 + (h - 1.1) / 2, 0);
      part('#2a2636', w + 0.06, 0.18, l - 0.1, 0, h - 0.09, 0);
      for (const z of [-l * 0.28, 0, l * 0.28]) part('#2a2636', w + 0.08, h - 1.3, 0.16, 0, 0.95 + (h - 1.3) / 2, z);
    } else {
      part('#8b8f9d', w, h - 0.95, l, 0, 0.95 + (h - 0.95) / 2, 0);
      for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) part('#ffd45e', 0.18, 0.04, l, x, h - 0.01, 0);
    }
    return node;
  });

  let hitAt: number | undefined;
  return (run: Run, distance: number, reducedMotion: boolean) => {
    // The cars follow rider distance. While a hit holds the rider, they are drawn rolling on to the recovery pose.
    const rolled = run.section === course.section && run.trainBeat !== undefined
      ? distance + (event.recover - distance) * Math.min(1, run.trainBeat / TRAIN_BEAT) : distance;
    trainCars(event, rolled).forEach((car, i) => {
      const node = cars[i];
      node.setEnabled(car.out);
      if (!car.out) return;
      const s = trainProgress(event, rolled) + car.at;
      const a = rail(s - car.length * 0.35), b = rail(s + car.length * 0.35), mid = rail(s);
      const flat = Math.hypot(b.x - a.x, b.z - a.z);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const grade = (elevation(mid.z + 1) - elevation(mid.z - 1)) / 2;
      node.position.set(mid.x, mid.y, mid.z);
      node.rotation.set(-Math.atan2(b.y - a.y, flat), yaw, Math.atan(-grade * Math.sin(yaw)));
    });
    const phase = Math.floor(run.totalTime * 2.5) % 2;
    lamps.forEach((set, i) => set.forEach(lamp => { lamp.visibility = reducedMotion || i === phase ? 1 : 0.12; }));
    // The gate breaks on a missed ramp.
    const hit = run.section === course.section && run.trainOutcome === 'hit';
    if (!hit) hitAt = undefined;
    else hitAt ??= run.totalTime;
    const age = hitAt === undefined ? 0 : run.totalTime - hitAt;
    const flung = reducedMotion && hitAt !== undefined ? 1 : Math.min(age, 1.2);
    for (const { node, inward, x } of arms) {
      node.position.set(x + inward * flung, gy + 1.15 + Math.max(-1, 6 * flung - 8 * flung * flung), gate + 7 * flung);
      node.rotation.set(flung * 2.5, -inward * flung * 1.9, inward * flung * 0.8);
    }
  };
}
