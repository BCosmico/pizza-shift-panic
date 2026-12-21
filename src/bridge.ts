import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { bridgeLeaf } from './stage.ts';
import type { Course } from './stage.ts';
import type { RoadPanel } from './city.ts';

type Edge = number | ((s: number) => number);
type Strip = (name: string, from: number, to: number, left: Edge, right: Edge, color: string | { panel: RoadPanel },
  lift?: Edge, rightLift?: Edge, parent?: TransformNode) => void;
type Box = (color: string, width: number, height: number, depth: number, x: number, y: number,
  z: number, parent?: TransformNode) => Mesh;

/**
 * Greybox drawbridge: canal water over the gap, a hinged leaf that lifts as the rider approaches, a striped
 * barrier on the unraised leaf and warning posts. The leaf deck is drawn at its locked grade once the rider
 * reaches the hinge, so it matches `rampSurface` for the ramp in `Course.ramps`.
 */
export function buildBridge(scene: Scene, root: TransformNode, course: Course,
  event: NonNullable<Course['bridge']>, strip: Strip, box: Box) {
  const { center, elevation, roadWidth } = course;
  const { ramp, gap, hinge, barrier } = event;
  const { lip, offset, halfWidth, rise } = ramp;
  const length = lip - hinge;
  const group = (name: string) => {
    const node = new TransformNode(name, scene);
    node.parent = root;
    return node;
  };

  // Canal: water below road level, banks at both ends, no road in between.
  strip('canal water', gap.start, gap.end, s => -roadWidth(s) - 8, s => roadWidth(s) + 8, '#2c6f9c', -0.7);
  for (const sign of [-1, 1]) {
    strip('canal wall', gap.start, gap.end, s => sign * roadWidth(s), s => sign * roadWidth(s),
      '#3b3550', sign < 0 ? 0 : -0.7, sign < 0 ? -0.7 : 0);
  }
  for (const z of [gap.start, gap.end]) {
    box('#3b3550', 2 * roadWidth(z), 0.9, 0.3, center(z), elevation(z) - 0.45, z);
  }

  // Marked leaf: hinged at `hinge`, tilts from flat to the ramp grade as the rider closes in.
  const foot = group('bridge leaf hinge');
  foot.position.set(center(hinge), elevation(hinge), hinge);
  const leaf = group('bridge leaf');
  leaf.parent = foot;
  leaf.position.copyFrom(foot.position).negateInPlace();
  const deck = (s: number) => 0.06 + rise * (s - hinge) / length;
  strip('bridge leaf', hinge, lip, offset - halfWidth, offset + halfWidth, { panel: 'escape' }, deck, deck, leaf);
  for (const sign of [-1, 1]) {
    const edge = offset + sign * halfWidth;
    strip('leaf stripe', hinge, lip, edge - 0.14, edge + 0.14, '#ffd24a', s => deck(s) + 0.04, undefined, leaf);
  }
  // Striped arm beside the leaf, swinging up with it.
  const arm = group('bridge arm');
  arm.parent = foot;
  box('#e8e2d0', 0.25, 0.25, length, offset + event.side * (halfWidth + 0.5), 0.9, hinge + length / 2 - hinge, arm);
  for (let i = 0; i < 5; i++) {
    box(i % 2 ? '#e8e2d0' : '#e0443e', 0.28, 0.28, length / 5, offset + event.side * (halfWidth + 0.5), 0.9,
      (i + 0.5) * length / 5, arm);
  }
  arm.position.set(center(hinge) - center(hinge), 0, 0);

  // Unraised leaf: stays flat and ends at a soft striped barrier.
  strip('unraised leaf', hinge, barrier.distance, barrier.offset - barrier.halfWidth, barrier.offset + barrier.halfWidth,
    '#52505f', 0.05);
  for (let i = 0; i < 6; i++) {
    box(i % 2 ? '#fff0cc' : '#e0443e', barrier.halfWidth / 3, 0.9, 0.35,
      center(barrier.distance) + barrier.offset - barrier.halfWidth + (i + 0.5) * barrier.halfWidth / 3, 0.5,
      barrier.distance, root);
  }
  // Twin warning posts before the canal.
  for (const sign of [-1, 1]) {
    box('#e0443e', 0.3, 2.4, 0.3, center(gap.start - 6) + sign * (roadWidth(gap.start - 6) - 0.5), 1.2, gap.start - 6, root);
  }

  const angle = Math.atan2(rise, length);
  return (distance: number) => {
    const lift = bridgeLeaf(event, distance);
    // Presentation only. Rotation about X lowers the lip end when the leaf is not yet up.
    foot.rotation.x = angle * (1 - lift) * 0.8;
  };
}
