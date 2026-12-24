// Cloud Hop presentation (art choices in art/cloud-hop). Collision data comes from `course.clouds` and `cloudPath`; nothing here feeds back.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Run } from './game.ts';
import { clamp, CLOUD_ROLL } from './stage.ts';
import type { Course } from './stage.ts';
import type { Tile } from './city.ts';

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
/** Road distance over which the loose puffs of a left cloud drift apart. */
const DRIFT = 8;
/** Loose puffs per cloud: they swirl in as it forms, pop out under a landing and drift apart once left. */
const BITS = 7;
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
/** Round puffs around a landing cloud's cushion. Those at the sides stay 0.32 below its top, so they never look like ground to land on. */
const RIM: readonly Puff[] = [
  [-2.75, -1.17, -3.1, 1.15, 0.85, 1.2, 0], [2.7, -1.07, -3.2, 0.95, 0.75, 0.95, 0.1], [-3, -1.02, -1.5, 0.75, 0.7, 0.9, 0.15],
  [2.95, -1.37, -1.5, 1.25, 1.05, 1.5, 0.05], [-2.95, -1.4, 0.4, 1.2, 1.08, 1.6, 0.3], [2.85, -1.07, 0.6, 0.8, 0.75, 1, 0.2],
  [2.75, -1.3, 2.4, 1.2, 0.98, 1.5, 0.25], [-2.75, -1.12, 2.6, 0.95, 0.8, 1.1, 0.1],
  [-1.5, -1.05, -4.1, 1.5, 0.9, 1.15, 0.2], [0.35, -1.25, -4.5, 0.95, 0.75, 0.75, 0], [1.75, -1.02, -4, 1.25, 0.85, 1.05, 0.3],
  [-1.6, -0.9, 3.8, 1.3, 0.8, 1.05, 0.35], [0.5, -0.92, 4.2, 1.5, 0.88, 1, 0.15], [2.1, -1.05, 3.8, 0.9, 0.75, 0.9, 0.4],
];
const BELLY: readonly Puff[] = [
  [-1.25, -1.35, -2.4, 1.45, 0.8, 1.6, 0], [1.35, -1.4, -1.6, 1.4, 0.85, 1.7, 0.15], [-1.2, -1.4, 1.2, 1.5, 0.85, 1.8, 0.3],
  [1.2, -1.35, 2.2, 1.4, 0.8, 1.6, 0.2], [0, -1.8, -0.2, 1.3, 0.75, 2.2, 0.45],
];
/** The puffs of the sign floating over the ramp. */
const SIGN_TOP: readonly Puff[] = [
  [0, 0, 0, 1.9, 1.55, 1.6, 0], [-1.9, -0.45, 0.1, 1.4, 1.1, 1.3, 0.2], [1.95, -0.5, 0, 1.35, 1.05, 1.25, 0.25],
  [0.8, 0.55, -0.3, 1.15, 1.05, 1.1, 0.35],
];
const SIGN_UNDER: readonly Puff[] = [[-0.6, -0.85, 0.2, 1.7, 0.7, 1.4, 0.1], [1, -0.9, -0.1, 1.5, 0.65, 1.3, 0.3]];

/** A flat round coin of radius 1. Its picture's top points down the road. */
function coinMesh(scene: Scene) {
  const positions = [0, 0, 0], uvs = [0.5, 0.5], indices: number[] = [], normals = [0, 1, 0];
  const sides = 24;
  for (let i = 0; i < sides; i++) {
    const angle = i * 2 * Math.PI / sides, x = Math.sin(angle), z = Math.cos(angle);
    positions.push(x, 0, z);
    normals.push(0, 1, 0);
    // Just inside the drawn rim, so no background shows.
    uvs.push(0.5 + 0.485 * x, 0.5 + 0.485 * z);
    indices.push(0, 1 + (i + 1) % sides, 1 + i);
  }
  const mesh = new Mesh('cloud coin', scene);
  Object.assign(new VertexData(), { positions, indices, normals, uvs }).applyToMesh(mesh);
  return mesh;
}

/** Soft shading baked into a cloud shape: white on top, lilac blue underneath and a little more on the right. */
function shade(mesh: Mesh) {
  const normals = mesh.getVerticesData(VertexBuffer.NormalKind)!;
  const colors: number[] = [];
  for (let i = 0; i < normals.length; i += 3) {
    const light = smooth(-0.9, 0.75, normals[i + 1] - 0.15 * normals[i]);
    colors.push(0.56 + 0.44 * light, 0.64 + 0.36 * light, 0.9 + 0.1 * light, 1);
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  return mesh;
}

/** A round puff of radius 1. The cloud picture runs over it from the far side, across the top and down the near side. */
function puffMesh(scene: Scene) {
  const mesh = CreateIcoSphere('cloud puff', { radius: 1, subdivisions: 3, flat: false }, scene);
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!, uvs: number[] = [];
  for (let i = 0; i < positions.length; i += 3) uvs.push(positions[i] / 2.6 + 0.3, (positions[i + 2] + positions[i + 1]) / 2.6 + 0.4);
  mesh.setVerticesData(VertexBuffer.UVKind, uvs);
  return shade(mesh);
}

/** Rings of the cushion from its flat top down: share of the outline, height. */
const CUSHION: readonly (readonly [number, number])[] = [
  [0, 0], [0.86, 0], [0.93, -0.14], [1, -0.5], [0.96, -0.85], [0.75, -1.2], [0, -1.35]];
/** The landable top: a rounded cushion with a scalloped edge. Its flat part ends at `halfWidth`, where a landing starts to miss. */
function cushionMesh(scene: Scene, halfWidth: number) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [], normals: number[] = [];
  const sides = 40, lobes = 10, scallop = 0.07;
  const reachX = halfWidth / (CUSHION[1][0] * (1 + scallop));
  for (const [share, y] of CUSHION) {
    for (let i = 0; i <= sides; i++) {
      const angle = i * 2 * Math.PI / sides, sin = Math.sin(angle), cos = Math.cos(angle);
      const bulge = 1 + scallop * Math.abs(Math.sin(angle * lobes / 2));
      // Between an ellipse and a rectangle, so the corners of the landable width stay on it.
      const reach = share * bulge / (Math.abs(sin) ** 3.2 + Math.abs(cos) ** 3.2) ** (1 / 3.2);
      const x = sin * reach * reachX, z = cos * reach * 4.6;
      positions.push(x, y, z);
      uvs.push(x / 3, (z + y) / 3);
    }
  }
  for (let ring = 0; ring + 1 < CUSHION.length; ring++) {
    for (let i = 0; i < sides; i++) {
      const a = ring * (sides + 1) + i, b = a + sides + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  VertexData.ComputeNormals(positions, indices, normals);
  const mesh = new Mesh('cloud cushion', scene);
  Object.assign(new VertexData(), { positions, indices, normals, uvs }).applyToMesh(mesh);
  return shade(mesh);
}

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

interface Kit { body: StandardMaterial; under: StandardMaterial; puff: StandardMaterial; sign: StandardMaterial; coin: StandardMaterial; rim: StandardMaterial }
type Paint = (color: string, tile?: Tile) => StandardMaterial;
const kits = new WeakMap<Scene, Kit>();
function materials(scene: Scene, paint: Paint) {
  let kit = kits.get(scene);
  if (!kit) {
    const make = (name: string, color: string, glow: number, tile?: Tile) => {
      const mat = new StandardMaterial(name, scene);
      mat.diffuseColor = Color3.FromHexString(color);
      mat.emissiveColor = mat.diffuseColor.scale(glow);
      mat.specularColor = Color3.Black();
      if (tile) mat.diffuseTexture = paint('#ffffff', tile).diffuseTexture;
      return mat;
    };
    const coin = make('cloud coin', '#000000', 0);
    // Drawn as painted, by day and by night.
    coin.disableLighting = true;
    coin.emissiveTexture = paint('#ffffff', 'starCoin').diffuseTexture;
    kits.set(scene, kit = {
      body: make('cloud body', '#dcdce4', 0.15, 'cloud'), under: make('cloud underside', '#b4bde4', 0.18),
      puff: make('cloud puff', '#dcdce4', 0.18, 'cloud'),
      // Seen from below against the sky and the houses, so it glows enough to stay the white cloud to aim at.
      sign: make('cloud sign', '#e6e4e6', 0.85, 'cloud'), coin, rim: make('cloud coin rim', '#d9820c', 0.45),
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
  material: Paint;
}

export function buildClouds(scene: Scene, root: TransformNode, course: Course, event: CloudEvent, kit: Kit3d) {
  const { center, elevation, roadWidth } = course;
  const { ramp, clouds } = event;
  const { strip, box } = kit;
  const mats = materials(scene, kit.material);

  // Shared low-poly shapes. Each cloud clones them (same geometry) so it can fade on its own, and instances the clones.
  const shapes = {
    puff: puffMesh(scene),
    cushion: cushionMesh(scene, event.halfWidth),
    coin: coinMesh(scene),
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
  function loose(entry: Body) {
    const from = source(shapes.puff, mats.puff);
    entry.sources.push(from);
    return Array.from({ length: BITS }, () => {
      const mesh = from.createInstance('cloud bit');
      mesh.parent = entry.node;
      mesh.isPickable = false;
      mesh.setEnabled(false);
      return mesh;
    });
  }
  function body(name: string, shape: Mesh, top: readonly Puff[], under: readonly Puff[], topPaint: StandardMaterial): Body {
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
    add(shape, topPaint, top);
    add(shape, mats.under, under);
    return { node, parts, sources };
  }

  const tops = clouds.map(cloud => {
    const middle = cloud.touchdown + CLOUD_ROLL / 2;
    const entry = body('hop cloud', shapes.puff, RIM, BELLY, mats.puff);
    // The cushion's flat top is the landable width. The star coin sits on it.
    const add = (shape: Mesh, material: StandardMaterial, puff: Puff) => {
      const from = source(shape, material);
      entry.sources.push(from);
      const mesh = from.createInstance('hop cloud');
      mesh.parent = entry.node;
      mesh.isPickable = false;
      entry.parts.push({ mesh, puff });
      return mesh;
    };
    add(shapes.cushion, mats.body, [0, 0, 0, 1, 1, 1, 0.2]);
    // The coin is stretched along the road against the low view from behind. An amber edge sets it off from the cloud.
    add(shapes.coin, mats.rim, [0, 0.03, 0, 2, 1, 3.55, 0.35]);
    add(shapes.coin, mats.coin, [0, 0.07, 0, 1.88, 1, 3.35, 0.4]);
    const top = elevation(middle) + cloud.height;
    entry.node.position.set(center(middle) + cloud.offset, top, middle);
    entry.node.rotation.y = Math.atan2(center(middle + 3) - center(middle - 3), 6);
    return { ...entry, top, cloud, bits: loose(entry) };
  });

  // The floating cloud above the ramp: the sign for the event. It breaks apart before the rider gets to it.
  const sign = body('cloud ramp sign', shapes.puff, SIGN_TOP, SIGN_UNDER, mats.sign);
  const SIGN_HEIGHT = 8;
  sign.node.position.set(center(ramp.lip), elevation(ramp.lip) + SIGN_HEIGHT, ramp.lip + 1);
  sign.node.scaling.setAll(0.85);

  // The ramp, across the whole road, under one node so it can retract.
  const deck = new TransformNode('cloud ramp', scene);
  deck.parent = root;
  const start = ramp.lip - ramp.length;
  const left = (s: number) => -roadWidth(s);
  const surface = (s: number) => 0.045 + (s - start) / ramp.length * ramp.rise;
  strip('cloud ramp deck', start, ramp.lip, left, roadWidth, '#ffffff', surface, surface, deck);
  for (const side of [-1, 1]) {
    const edge = (s: number) => side * roadWidth(s);
    strip('cloud ramp wall', start, ramp.lip, edge, edge, '#2b6f9e', side < 0 ? -0.02 : surface, side < 0 ? surface : -0.02, deck);
    const inner = (s: number) => side * (roadWidth(s) - 0.35);
    const outer = (s: number) => side * roadWidth(s);
    const from = side < 0 ? outer : inner, to = side < 0 ? inner : outer;
    strip('cloud ramp edge', start, ramp.lip, from, to, '#bfeaff', s => surface(s) + 0.03, s => surface(s) + 0.03, deck);
    strip('cloud ramp guide', start - 16, start, from, to, '#bfeaff', 0.063, 0.063, deck);
  }
  box('#2b6f9e', roadWidth(ramp.lip) * 2, ramp.rise, 0.33, center(ramp.lip), elevation(ramp.lip) + ramp.rise / 2, ramp.lip, deck);
  strip('cloud ramp lip', ramp.lip - 0.5, ramp.lip, left, roadWidth, '#bfeaff', s => surface(s) + 0.04, s => surface(s) + 0.04, deck);

  /** `grown` 0 to 1 while appearing, `gone` 0 to 1 while breaking up. */
  function shape(entry: Body, grown: number, gone: number, reducedMotion: boolean, lingering = false) {
    entry.node.setEnabled(grown > 0 && (gone < 1 || lingering));
    if (grown <= 0) return;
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

  /** The loose puffs: `forming` 0 to 1 while it grows, `popped` since a touchdown, `drifted` since it was left. */
  function scatter(bits: InstancedMesh[], forming: number, popped: number, drifted: number) {
    bits.forEach((bit, i) => {
      const side = i % 2 ? 1 : -1;
      const along = (i / (BITS - 1) - 0.5) * 7;
      let x = 0, y = 0, z = along, size = 0;
      if (drifted > 0 && drifted < 1) {
        // Split into small round puffs that drift apart, sink and shrink, away from the camera that follows.
        x = side * (1 + 2.6 * drifted + (i % 3) * 0.3);
        y = -0.8 - (1.5 + (i % 3)) * drifted;
        z = along * 0.5 + 5 * drifted;
        size = (0.5 + (i % 3) * 0.1) * (1 - drifted);
      } else if (popped > 0 && popped < 1) {
        // A few puffs pop out sideways from under the wheels.
        x = side * (2.2 + 2.4 * popped);
        y = -0.5 + (1 + (i % 3) * 0.5) * Math.sin(Math.PI * popped);
        size = 0.55 * Math.sin(Math.PI * popped ** 0.6);
      } else if (forming > 0 && forming < 1) {
        // Swirl in from around the cloud and merge into it.
        const angle = i / BITS * Math.PI * 2 + forming * 4;
        const reach = 1.5 + 4 * (1 - forming);
        x = Math.cos(angle) * reach;
        y = -0.9 + Math.sin(angle) * reach * 0.55;
        z = along * forming;
        size = 0.8 * Math.sin(Math.PI * forming ** 0.7);
      }
      bit.setEnabled(size > 0.02);
      bit.position.set(x, y, z);
      bit.scaling.setAll(size);
    });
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
        const drifted = (distance - left) / DRIFT;
        shape(entry, grown, gone, reducedMotion, !reducedMotion && drifted < 1);
        const rode = !missed || i < missed.index;
        const popped = rode && here ? (distance - entry.cloud.touchdown) / (CLOUD_ROLL + 3) : 0;
        if (reducedMotion) for (const bit of entry.bits) bit.setEnabled(false);
        else scatter(entry.bits, grown, popped, drifted);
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
