import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { bridgeLeaf } from './stage.ts';
import type { Course } from './stage.ts';
import type { RoadPanel, Tile } from './city.ts';
import { FX, type Sprites } from './effects.ts';
import type { Run } from './game.ts';

type Edge = number | ((s: number) => number);
type Strip = (name: string, from: number, to: number, left: Edge, right: Edge, color: string | { panel: RoadPanel },
  lift?: Edge, rightLift?: Edge, parent?: TransformNode) => void;
type Box = (color: string, width: number, height: number, depth: number, x: number, y: number,
  z: number, parent?: TransformNode, tile?: Tile) => Mesh;

export const FALL_DROP = 31;
const WATER_DEPTH = 2;
const WATER_CONTACT = Math.sqrt((WATER_DEPTH + 0.02) / FALL_DROP);
const RIPPLE_LIFE = 0.6;
const SPRAY_LIFE = 0.35;

function buildCanalSplash(scene: Scene, root: TransformNode, course: Course,
  sprites: Sprites, material: (color: string) => StandardMaterial) {
  const ripple = CreateTorus('bridge splash ripple', { diameter: 2, thickness: 0.06, tessellation: 28 }, scene);
  ripple.parent = root;
  ripple.material = material('#caeff8');
  ripple.isPickable = false;
  ripple.setEnabled(false);
  const spray = Array.from({ length: 14 }, (_, i) => {
    const angle = i * Math.PI * 2 / 14;
    return { x: Math.cos(angle), z: Math.sin(angle), lift: 8 + (i % 3) * 2, speed: 4.5 + (i % 4) * 1.1 };
  });
  let impactTime = -Infinity;
  let shift: Run | undefined;

  return (run: Run, reduced: boolean) => {
    if (run !== shift) {
      shift = run;
      impactTime = -Infinity;
    }
    if (run.falling !== undefined && run.falling >= WATER_CONTACT) {
      const contact = run.totalTime - run.falling + WATER_CONTACT;
      if (contact > impactTime + 0.001) {
        impactTime = contact;
        ripple.position.set(course.center(run.distance) + run.offset, course.elevation(run.distance) - WATER_DEPTH + 0.07, run.distance);
        ripple.rotation.x = -Math.atan((course.elevation(run.distance + 1) - course.elevation(run.distance - 1)) / 2);
      }
    }
    const age = run.totalTime - impactTime;
    const visible = run.phase === 'run' && age >= 0 && age < RIPPLE_LIFE;
    ripple.setEnabled(visible);
    if (!visible) return;

    const { x, y, z } = ripple.position;
    const radius = reduced ? 1.55 : 0.7 + 7 * age;
    ripple.scaling.set(radius, 1, radius);
    ripple.visibility = 0.9 * (1 - age / RIPPLE_LIFE);
    if (age >= SPRAY_LIFE) return;
    const t = age / SPRAY_LIFE;
    const alpha = 1 - t;
    if (reduced) {
      sprites.add(FX.foam, root.position.x + x, root.position.y + y + 0.45, root.position.z + z, 3.2, alpha);
      return;
    }
    sprites.add(FX.foam + Number(t >= 0.42), root.position.x + x, root.position.y + y + 0.5 + Math.sin(t * Math.PI) * 0.45,
      root.position.z + z, 2.4 + t * 5, alpha, 0, 0.85);
    for (const drop of spray) {
      const spread = 0.35 + drop.speed * age;
      const height = 0.15 + Math.max(0, (0.36 - age) * age * drop.lift * 4);
      sprites.add(FX.rain, root.position.x + x + drop.x * spread, root.position.y + y + height,
        root.position.z + z + drop.z * spread, 0.75 * (1 - t * 0.35), alpha, -drop.x * 0.9, 1.6);
    }
  };
}

/**
 * Harbor Works drawbridge. The raised leaf matches `rampSurface` at its locked grade.
 */
export function buildBridge(scene: Scene, root: TransformNode, course: Course,
  event: NonNullable<Course['bridge']>, strip: Strip, box: Box, material: (color: string) => StandardMaterial, sprites: Sprites) {
  const { center, elevation, roadWidth } = course;
  const { ramp, gap, hinge, barrier, receivingDeck } = event;
  const { lip, offset, halfWidth, rise } = ramp;
  const length = lip - hinge;
  const steel = '#233b59';
  const yellow = '#f6bc36';
  const group = (name: string) => {
    const node = new TransformNode(name, scene);
    node.parent = root;
    return node;
  };

  // Carry the canal under the fixed leaf so the landing reads as a span above the water.
  strip('canal water', gap.start, receivingDeck.end, s => -roadWidth(s) - 8, s => roadWidth(s) + 8, '#ffffff', -WATER_DEPTH);
  for (const sign of [-1, 1]) {
    strip('canal wall', gap.start, receivingDeck.end, s => sign * roadWidth(s), s => sign * roadWidth(s),
      '#8c86a4', sign < 0 ? 0 : -2, sign < 0 ? -2 : 0);
  }
  for (const z of [gap.start, receivingDeck.end]) {
    box('#8c86a4', 2 * roadWidth(z), 2, 0.3, center(z), elevation(z) - 1, z, undefined, 'concrete');
  }

  const { start: deckStart, end: deckEnd, halfWidth: deckHalfWidth } = receivingDeck;
  strip('bridge plates', deckStart, deckEnd, -deckHalfWidth, deckHalfWidth, '#5c84a8');
  strip('bridge plates', deckStart + 0.6, deckEnd - 0.8, -2.25, 2.25, '#6cd0dc', 0.024);
  for (const x of [-2.25, 2.25]) strip('landing lane edge', deckStart + 0.6, deckEnd - 0.8, x - 0.11, x + 0.11, '#d8fbff', 0.032);
  for (const z of [deckStart + 0.35, deckEnd - 0.55]) {
    strip('far leaf expansion joint', z, z + 0.22, -deckHalfWidth, deckHalfWidth, '#202d43', 0.035);
  }
  for (const sign of [-1, 1]) {
    const edge = sign * deckHalfWidth;
    strip('far leaf upper rail', deckStart, deckEnd, edge - 0.24, edge + 0.24, steel, 1.08);
    strip('far leaf side girder', deckStart, deckEnd, edge, edge, steel, sign < 0 ? -0.55 : 1.08, sign < 0 ? 1.08 : -0.55);
    for (const z of [deckStart + 0.45, deckStart + 5.9, deckEnd - 0.4]) {
      box('#3c6490', 0.56, 1.44, 0.64, center(z) + edge, elevation(z) + 0.68, z, undefined, 'deckPlate');
      box(yellow, 0.34, 0.21, 0.37, center(z) + edge, elevation(z) + 1.48, z);
    }
  }

  // Marked leaf: hinged at `hinge`, tilts from flat to the ramp grade as the rider closes in.
  const foot = group('bridge leaf hinge');
  foot.position.set(center(hinge), elevation(hinge), hinge);
  const leaf = group('bridge leaf');
  leaf.parent = foot;
  leaf.position.copyFrom(foot.position).negateInPlace();
  const deck = (s: number) => 0.06 + rise * (s - hinge) / length;
  const girderTop = (s: number) => deck(s) + 0.2;
  const girderBottom = (s: number) => deck(s) - 0.55;
  strip('bridge leaf', hinge, lip, offset - halfWidth, offset + halfWidth, { panel: 'escape' }, deck, deck, leaf);
  for (const sign of [-1, 1]) {
    const edge = offset + sign * halfWidth;
    strip('leaf stripe', hinge, lip, edge - 0.14, edge + 0.14, '#ffd24a', s => deck(s) + 0.04, undefined, leaf);
    strip('blue steel girder', hinge, lip, edge, edge, steel,
      sign < 0 ? girderBottom : girderTop, sign < 0 ? girderTop : girderBottom, leaf);
  }

  const outerEdge = offset + event.side * halfWidth;
  const hingePin = box(steel, 0.62, 0.42, 0.74, center(hinge) + outerEdge, elevation(hinge) + 0.24, hinge, root);
  hingePin.name = 'bridge hinge pin';

  // The barrel pivots at a fixed road-side mount. The rod emerges from its collar and ends at the leaf pin.
  const barrelLength = 1.16;
  const up = Vector3.Up();
  const difference = new Vector3();
  const hydraulics = [hinge + length * 0.46, hinge + length * 0.72].map(z => {
    const pin = new Vector3(center(z) + outerEdge + event.side * 0.17, elevation(z) + deck(z) + 0.34, z);
    const arm = box(steel, 0.68, 0.52, 0.82, pin.x, pin.y - 0.14, pin.z, leaf);
    arm.name = 'bridge moving clevis';
    const top = new Vector3();
    const localPin = pin.subtract(foot.position);
    const jack = group('bridge hydraulic pivot');
    jack.position.set(pin.x + event.side * 0.68, elevation(z - 1.65) + 0.18, z - 1.65);
    const base = box(steel, 0.92, 0.44, 0.96, jack.position.x, jack.position.y - 0.17, jack.position.z, root);
    base.name = 'bridge fixed clevis';
    jack.rotationQuaternion = Quaternion.Identity();

    function cylinder(name: string, diameter: number, height: number, y: number, color: string) {
      const mesh = CreateCylinder(name, { diameter, height, tessellation: 8 }, scene);
      mesh.parent = jack;
      mesh.position.y = y;
      mesh.material = material(color);
      mesh.isPickable = false;
      return mesh;
    }

    cylinder('bridge hydraulic barrel', 0.52, barrelLength, barrelLength / 2, yellow);
    cylinder('bridge hydraulic collar', 0.63, 0.15, barrelLength - 0.08, steel);
    const rod = cylinder('bridge hydraulic rod', 0.24, 1, 0, '#dbe7eb');
    return { jack, rod, localPin, top };
  });

  // Unraised leaf: stays flat and ends at a soft striped barrier.
  strip('bridge plates', hinge, barrier.distance, barrier.offset - barrier.halfWidth, barrier.offset + barrier.halfWidth,
    '#7c7a90', 0.05);
  box('#ffffff', barrier.halfWidth * 2, 0.9, 0.35, center(barrier.distance) + barrier.offset,
    elevation(barrier.distance) + 0.5, barrier.distance, undefined, 'stripes');
  // Twin warning posts before the canal.
  const warningPost = gap.start - 6;
  for (const sign of [-1, 1]) {
    const x = center(warningPost) + sign * (roadWidth(warningPost) - 0.42);
    const y = elevation(warningPost);
    box('#3c6490', 0.32, 1.8, 0.32, x, y + 0.9, warningPost, undefined, 'pipe');
    box('#e88729', 0.54, 0.31, 0.56, x, y + 1.93, warningPost);
    box(yellow, 0.35, 0.13, 0.37, x, y + 2.13, warningPost);
  }

  const grade = elevation(lip) - elevation(hinge);
  const angle = Math.atan2(grade + rise, length) - Math.atan2(grade, length);
  const rotation = Quaternion.Identity();
  const update = (distance: number) => {
    const lift = bridgeLeaf(event, distance);
    foot.rotation.x = angle * (1 - lift);
    Quaternion.RotationAxisToRef(Vector3.RightReadOnly, foot.rotation.x, rotation);
    for (const { jack, rod, localPin, top } of hydraulics) {
      localPin.rotateByQuaternionToRef(rotation, top).addInPlace(foot.position);
      top.subtractToRef(jack.position, difference);
      const reach = difference.length();
      difference.scaleInPlace(1 / reach);
      Quaternion.FromUnitVectorsToRef(up, difference, jack.rotationQuaternion!);
      rod.scaling.y = Math.max(0, reach - barrelLength);
      rod.position.y = barrelLength + rod.scaling.y / 2;
    }
  };
  update(0);
  const splash = buildCanalSplash(scene, root, course, sprites, material);
  return (distance: number, run: Run, reduced: boolean) => {
    update(distance);
    splash(run, reduced);
  };
}
