// Cloud Hop presentation, greybox shapes. Collision data comes from `course.clouds` and `cloudPath`; nothing here feeds back.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Run } from './game.ts';
import { clamp, CLOUD_ROLL } from './stage.ts';
import type { Course } from './stage.ts';

type CloudEvent = NonNullable<Course['clouds']>;

/** Road distance over which a cloud grows from nothing to full size. */
const GROW = 18;
/** Road distance after the lip by which the first cloud is full size, and the last one. */
const FIRST_FULL = 20;
const LAST_FULL = 33;
/** Road distance over which a left cloud breaks up: gone before the chase camera, some 11 m back, gets over it. */
const DISPERSE = 6;
/** Road distance after the lip over which the passed ramp drops into the road, out of the view from behind. */
const RETRACT = 2.5;
/** How far the top gives under the scooter. */
const SQUASH = 1;
/** Road before and after a roll over which the rider eases onto, and off, the level top. */
const EASE = 6;

const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
/** 0 to 1 with a slight overshoot. */
const overshoot = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

/** Centre, radii and growth delay (share of the growth) of one puff, in metres from the middle of the cloud's top. */
type Puff = readonly [x: number, y: number, z: number, rx: number, ry: number, rz: number, delay: number];
// The white rim stays just below the top, so it never hides the wheels or widens what looks landable by much.
const TOP: readonly Puff[] = [
  [-1.75, -0.75, -2.7, 0.9, 0.75, 1.3, 0], [1.75, -0.8, 0.2, 0.95, 0.8, 1.5, 0], [-0.3, -0.85, 3.7, 1.3, 0.85, 1.2, 0],
  [1.6, -0.75, -2.8, 0.95, 0.75, 1.2, 0.2], [-1.8, -0.75, -0.3, 0.85, 0.75, 1.5, 0.3], [-1.65, -0.8, 2.3, 1, 0.8, 1.4, 0.4],
  [1.65, -0.75, 2.8, 0.95, 0.75, 1.3, 0.25], [0.3, -0.85, -3.8, 1.35, 0.8, 1.15, 0.35],
];
const UNDER: readonly Puff[] = [
  [-0.9, -1.25, -1.6, 1.5, 0.95, 1.9, 0.15], [1, -1.35, 0.9, 1.6, 1.05, 2.1, 0], [-0.7, -1.3, 2.1, 1.3, 0.85, 1.6, 0.45],
  [0.2, -1.5, -0.4, 1.5, 1.05, 2.4, 0.3],
];

/** Level of the cloud under the flight, above the road: the camera treats it as its ground. */
export function cloudFloor(event: CloudEvent, distance: number) {
  const { ramp, clouds, landing } = event;
  if (distance <= ramp.lip) return 0;
  const next = clouds.findIndex(cloud => distance < cloud.leave);
  if (next === 0) return clouds[0].height * smooth(ramp.lip, ramp.lip + 0.55 * (clouds[0].touchdown - ramp.lip), distance);
  if (next > 0) {
    const from = clouds[next - 1], to = clouds[next];
    return from.height + (to.height - from.height) * smooth(from.leave, to.touchdown, distance);
  }
  const last = clouds[clouds.length - 1];
  return last.height * (1 - smooth(last.leave + 6, landing - 2, distance));
}

interface Kit { top: StandardMaterial; under: StandardMaterial; marker: StandardMaterial }
const kits = new WeakMap<Scene, Kit>();
function materials(scene: Scene) {
  let kit = kits.get(scene);
  if (!kit) {
    const make = (name: string, color: string, glow: number) => {
      const mat = new StandardMaterial(name, scene);
      mat.diffuseColor = Color3.FromHexString(color);
      mat.emissiveColor = mat.diffuseColor.scale(glow);
      mat.specularColor = Color3.Black();
      return mat;
    };
    kits.set(scene, kit = {
      top: make('cloud top', '#f6f2ff', 0.2), under: make('cloud underside', '#a9a6dd', 0.2),
      marker: make('cloud marker', '#ff6b4a', 0.55),
    });
  }
  return kit;
}

interface Kit3d {
  strip(name: string, from: number, to: number, left: number | ((s: number) => number), right: number | ((s: number) => number),
    paint: string, lift?: number | ((s: number) => number), rightLift?: number | ((s: number) => number),
    parent?: TransformNode): void;
  box(color: string, width: number, height: number, depth: number, x: number, y: number, z: number,
    parent?: TransformNode): unknown;
}

export function buildClouds(scene: Scene, root: TransformNode, course: Course, event: CloudEvent, kit: Kit3d) {
  const { center, elevation, roadWidth } = course;
  const { ramp, clouds } = event;
  const { strip, box } = kit;
  const mats = materials(scene);

  // Shared low-poly shapes. Each cloud clones them (same geometry) so it can fade on its own, and instances the clones.
  const shapes = {
    puff: CreateIcoSphere('cloud puff', { radius: 1, subdivisions: 2, flat: true }, scene),
    deck: CreateCylinder('cloud deck', { diameter: 2, height: 1, tessellation: 14 }, scene),
    ring: CreateTorus('cloud ring', { diameter: 2, thickness: 0.17, tessellation: 24 }, scene),
    bar: CreateBox('cloud bar', { size: 1 }, scene),
  };
  for (const mesh of Object.values(shapes)) {
    mesh.parent = root;
    mesh.setEnabled(false);
  }
  function source(shape: Mesh, material: StandardMaterial) {
    const mesh = shape.clone('cloud source', root);
    mesh.setEnabled(true);
    mesh.isVisible = false;
    mesh.isPickable = false;
    mesh.material = material;
    return mesh;
  }

  interface Part { mesh: InstancedMesh; puff: Puff }
  interface Body { node: TransformNode; parts: Part[]; sources: Mesh[] }
  function body(name: string, top: readonly Puff[], under: readonly Puff[]): Body {
    const node = new TransformNode(name, scene);
    node.parent = root;
    node.setEnabled(false);
    const sources: Mesh[] = [];
    const parts: Part[] = [];
    const add = (shape: Mesh, material: StandardMaterial, puffs: readonly Puff[]) => {
      if (!puffs.length) return;
      const from = source(shape, material);
      sources.push(from);
      for (const puff of puffs) {
        const mesh = from.createInstance(name);
        mesh.parent = node;
        mesh.isPickable = false;
        parts.push({ mesh, puff });
      }
    };
    add(shapes.puff, mats.top, top);
    add(shapes.puff, mats.under, under);
    return { node, parts, sources };
  }

  const tops = clouds.map(cloud => {
    const middle = cloud.touchdown + CLOUD_ROLL / 2;
    const entry = body('hop cloud', TOP, UNDER);
    // The flat deck is the landable width. The marker sits on it.
    const add = (shape: Mesh, material: StandardMaterial, puff: Puff) => {
      const from = source(shape, material);
      entry.sources.push(from);
      const mesh = from.createInstance('hop cloud');
      mesh.parent = entry.node;
      mesh.isPickable = false;
      entry.parts.push({ mesh, puff });
      return mesh;
    };
    add(shapes.deck, mats.top, [0, -0.3, 0, event.halfWidth, 0.6, 4.4, 0.2]);
    add(shapes.ring, mats.marker, [0, 0.05, 0, 1.5, 0.8, 2.7, 0.35]);
    for (const side of [-1, 1]) {
      // A chevron pointing down the road, inside the ring.
      add(shapes.bar, mats.marker, [side * 0.42, 0.04, -0.1, 1.15, 0.08, 0.42, 0.35]).rotation.y = side * 0.65;
    }
    const top = elevation(middle) + cloud.height;
    entry.node.position.set(center(middle) + cloud.offset, top, middle);
    entry.node.rotation.y = Math.atan2(center(middle + 3) - center(middle - 3), 6);
    return { ...entry, top, cloud };
  });

  // The floating cloud above the ramp: the sign for the event. It breaks apart before the rider gets to it.
  const sign = body('cloud ramp sign', TOP, UNDER);
  const SIGN_HEIGHT = 8;
  sign.node.position.set(center(ramp.lip), elevation(ramp.lip) + SIGN_HEIGHT, ramp.lip + 1);
  sign.node.scaling.setAll(0.85);

  // The ramp, across the whole road, under one node so it can retract.
  const deck = new TransformNode('cloud ramp', scene);
  deck.parent = root;
  const start = ramp.lip - ramp.length;
  const left = (s: number) => -roadWidth(s);
  const surface = (s: number) => 0.045 + (s - start) / ramp.length * ramp.rise;
  strip('cloud ramp deck', start, ramp.lip, left, roadWidth, '#4f63b8', surface, surface, deck);
  for (const side of [-1, 1]) {
    const edge = (s: number) => side * roadWidth(s);
    strip('cloud ramp wall', start, ramp.lip, edge, edge, '#343c70', side < 0 ? -0.02 : surface, side < 0 ? surface : -0.02, deck);
    const inner = (s: number) => side * (roadWidth(s) - 0.35);
    const outer = (s: number) => side * roadWidth(s);
    const from = side < 0 ? outer : inner, to = side < 0 ? inner : outer;
    strip('cloud ramp edge', start, ramp.lip, from, to, '#bfeaff', s => surface(s) + 0.03, s => surface(s) + 0.03, deck);
    strip('cloud ramp guide', start - 16, start, from, to, '#bfeaff', 0.063, 0.063, deck);
  }
  box('#343c70', roadWidth(ramp.lip) * 2, ramp.rise, 0.33, center(ramp.lip), elevation(ramp.lip) + ramp.rise / 2, ramp.lip, deck);
  strip('cloud ramp lip', ramp.lip - 0.5, ramp.lip, left, roadWidth, '#bfeaff', s => surface(s) + 0.04, s => surface(s) + 0.04, deck);

  // The cloud icon painted on the deck: a flat cloud outline, stretched along the road against the low view.
  const ICON_WIDTH = 0.65;
  function icon(name: string, material: StandardMaterial, grow: number, lift: number) {
    const circles = [[-1.9, 0.9, 1.3], [0, 1.7, 1.9], [2, 0.95, 1.35]];
    const half = 3.3 + grow, steps = 48;
    const positions: number[] = [], indices: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = -half + 2 * half * i / steps;
      let high = 0.45 - Math.max(0, Math.abs(x) - 3);
      for (const [cx, cy, r] of circles) {
        const reach = (r + grow) ** 2 - (x - cx) ** 2;
        if (reach > 0) high = Math.max(high, cy + Math.sqrt(reach));
      }
      for (const y of [-grow, Math.max(high, -grow)]) {
        const s = ramp.lip - 8 + y * 1.4;
        positions.push(center(s) + x * ICON_WIDTH, elevation(s) + surface(s) + lift, s);
      }
      if (i < steps) indices.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const data = new VertexData();
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    Object.assign(data, { positions, indices, normals });
    const mesh = new Mesh(name, scene);
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.parent = deck;
    mesh.isPickable = false;
  }
  icon('cloud ramp icon rim', mats.under, 0.28, 0.05);
  icon('cloud ramp icon', mats.top, 0, 0.075);

  /** `grown` 0 to 1 while appearing, `gone` 0 to 1 while breaking up. */
  function shape(entry: Body, grown: number, gone: number, reducedMotion: boolean) {
    entry.node.setEnabled(grown > 0 && gone < 1);
    if (grown <= 0 || gone >= 1) return;
    // Reduced motion: full size throughout, with a plain fade.
    for (const mesh of entry.sources) mesh.visibility = reducedMotion ? grown * (1 - gone) : 1;
    for (const { mesh, puff: [x, y, z, rx, ry, rz, delay] } of entry.parts) {
      const t = reducedMotion ? 1 : clamp((grown - delay) / (1 - delay), 0, 1);
      const scale = reducedMotion ? 1 : overshoot(t) * (1 - gone) ** 2;
      const gather = reducedMotion ? 1 : 0.45 + 0.55 * smooth(0, 1, grown);
      const spread = gather * (reducedMotion ? 1 : 1 - 0.5 * gone);
      mesh.setEnabled(scale > 0.01);
      // A left cloud draws together toward its far end and drops, away from the camera that follows over it.
      const away = reducedMotion ? 0 : gone;
      mesh.position.set(x * spread, y * gather - 3 * away * away, z * spread + 4 * away);
      mesh.scaling.set(rx * scale, ry * scale, rz * scale);
    }
  }

  // Up from the start: the next stretch is on view through the connector before its first update.
  shape(sign, 1, 0, false);

  let missed: { index: number; at: number } | undefined;

  /** The squash under the scooter: how far the top of the cloud it rolls on has given. */
  function give(distance: number, leave: number) {
    const rolled = (distance - leave + CLOUD_ROLL) / CLOUD_ROLL;
    if (rolled <= 0) return 0;
    if (rolled < 1) return SQUASH * Math.sin(Math.PI * rolled);
    // Springs up past rest after the bounce.
    const after = (distance - leave) / 5;
    return after < 1 ? -SQUASH * 0.6 * Math.sin(Math.PI * after) : 0;
  }

  return {
    update(run: Run, distance: number, reducedMotion: boolean) {
      const here = run.section === course.section;
      const travel = here ? distance - ramp.lip : 0;
      const fall = here ? run.cloudFlight?.fall : undefined;
      if (travel <= 0) missed = undefined;
      else if (fall) missed = { index: run.cloudFlight!.cloud, at: fall.distance };
      tops.forEach((entry, i) => {
        const full = FIRST_FULL + (LAST_FULL - FIRST_FULL) * i / (tops.length - 1);
        const grown = clamp((travel - (full - GROW)) / GROW, 0, 1);
        const left = missed && i >= missed.index ? missed.at : entry.cloud.leave;
        const gone = clamp((distance - left) / DISPERSE, 0, 1);
        shape(entry, grown, gone, reducedMotion);
        const rode = !missed || i < missed.index;
        const squash = reducedMotion || !rode || !here ? 0 : give(distance, entry.cloud.leave);
        entry.node.position.y = entry.top - squash;
        entry.node.scaling.set(1 + squash * 0.2, 1 - squash * 0.35, 1 + squash * 0.1);
      });
      // The ramp is above the road by `rise` at most, so this much lower it is wholly under it.
      deck.position.y = here ? -(ramp.rise + 0.4) * smooth(ramp.lip, ramp.lip + RETRACT, distance) : 0;
      deck.setEnabled(deck.position.y > -(ramp.rise + 0.4));
      shape(sign, 1, here ? smooth(ramp.lip - 17, ramp.lip - 5, distance) : 0, reducedMotion);
    },
    /**
     * What the drawn scooter adds to the flight height and pitch. The clouds are level while the road below may climb or
     * fall, so the rider eases onto each top, rolls level and sinks with the squash.
     */
    ride(run: Run, distance: number, reducedMotion: boolean) {
      const flight = run.section === course.section ? run.cloudFlight : undefined;
      if (!flight) return { lift: 0, pitch: undefined, stretch: 0 };
      let lift = 0;
      tops.forEach(({ top, cloud }, i) => {
        if (flight.fall && i > flight.cloud) return;
        const out = flight.fall && i === flight.cloud ? flight.fall.distance : cloud.leave;
        const weight = smooth(cloud.touchdown - EASE, cloud.touchdown, distance) * (1 - smooth(out, out + EASE, distance));
        if (weight > 0) lift += weight * (top - cloud.height - elevation(distance));
      });
      let pitch: number | undefined;
      const cloud = flight.on ? clouds[flight.cloud] : undefined;
      if (cloud) {
        if (!reducedMotion) lift -= give(distance, cloud.leave);
        // Settle out of the nose-down landing, then lift the nose into the bounce.
        pitch = 0.3 * (1 - smooth(cloud.touchdown, cloud.touchdown + 2, distance))
          - 0.3 * smooth(cloud.leave - 1.5, cloud.leave, distance);
      }
      // Squash and stretch: the scooter crouches into the cloud, springs out long, then settles.
      let stretch = 0;
      if (!reducedMotion && !flight.fall) {
        if (cloud) stretch = -0.28 * Math.sin(Math.PI * clamp((distance - cloud.touchdown) / CLOUD_ROLL, 0, 1));
        const left = clouds[flight.cloud - 1];
        const out = left && !flight.on ? (distance - left.leave) / 9 : 1;
        if (out >= 0 && out < 1) stretch = 0.25 * Math.sin(Math.PI * out);
      }
      return { lift, pitch, stretch };
    },
    /** World height, from the stretch origin, of the cloud top under this spot, for the rider's shadow. */
    under(run: Run, distance: number, offset: number) {
      const flight = run.section === course.section ? run.cloudFlight : undefined;
      if (!flight || flight.fall) return;
      return tops.find(({ cloud }) => distance >= cloud.touchdown - 1.4 && distance <= cloud.leave + 1.4
        && Math.abs(offset - cloud.offset) <= event.halfWidth)?.top;
    },
  };
}
