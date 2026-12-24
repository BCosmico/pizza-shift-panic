import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { shopCell, windowCell } from './city.ts';
import { FX } from './effects.ts';
import type { DistrictScenery, Lot, SceneryFrame, SceneryKit } from './scenery.ts';
import { BUS_BAY_OFFSET, TRACK_END } from './stage.ts';
import type { Course } from './stage.ts';
import atlasUrl from './assets/effects.png';
import seaTexture from './assets/sea.png';
import driftTexture from './assets/sand-drift.png';
import fringeTexture from './assets/sand-fringe.png';
import foamTexture from './assets/shore-foam.png';
import ballUrl from './assets/beach-ball.glb?url';
import palmUrl from './assets/palm.glb?url';

/** Sand-coloured ground under the whole district. world.ts tints it toward snow like the roofs. */
export const BEACH_GROUND = '#dcc08c';
/** Palette: sand, coral, turquoise, white, sunset orange. */
const WHITE = '#f6f1e6', CORAL = '#ff7f6b', SAND = '#f1d9a6', TURQUOISE = '#57cfc8', ORANGE = '#ffa35a', DEEP = '#1f8f98';
const FACADES = [WHITE, CORAL, SAND, TURQUOISE, ORANGE] as const;
const TRIM = [CORAL, TURQUOISE, ORANGE, DEEP] as const;
/** Warm edge light on the hotels: it glows at dusk and fades into the night windows. */
const RIM = '#ffb066';
/** Metres from the sea wall to the shoreline, where the sea plane starts. */
const BEACH_WIDTH = 15;
const SEA_LEVEL = -0.28;
/** How far the palm sways (radians) and how fast. */
const SWAY = 0.035;
const CANOPY_COLOURS = [['#ff7f6b', '#fbf6ea'], ['#57cfc8', '#fbf6ea'], ['#ffa35a', '#f1d9a6']] as const;
/** The nearest this many metres of road ahead keep animated palms, parasols and foam. */
// Cut from 125 m with the palm and parasol density to keep the phone frame budget (plan verification 4).
const NEAR = 90;
const MAX_HALOS = 14;
const MAX_FOAM = 14;

export interface BeachAssets {
  /** A beach ball (origin at its centre, radius BALL_RADIUS). */
  mountBall(parent: TransformNode): TransformNode;
  /** A flat ground quad textured with the shadow cell. Unit size; scale x and z, set `visibility`, place at road height. */
  mountShadow(parent: TransformNode): Mesh;
  /** A palm tree: `holder` stands at the trunk base and is the sway pivot (rotate it about X and Z). Starts disabled. */
  mountPalm(parent: TransformNode): { holder: TransformNode };
  /** A parasol canopy (colourway 0 coral, 1 turquoise, 2 orange) with its apex up; the pole is drawn by the lot. */
  mountCanopy(parent: TransformNode, colourway: number): InstancedMesh;
  /** The hotel edge light material, set by the street builder so `update` can glow it at dusk. */
  rim: StandardMaterial | undefined;
  /** Sea scroll, sky tint and weather: call once per frame. Palm sway and wave scroll stop under reduced motion. */
  update(night: number, wet: number, frost: number, time: number, reducedMotion: boolean): void;
  materials: { sea: StandardMaterial; drift: StandardMaterial; fringe: StandardMaterial; foam: StandardMaterial; parasol: StandardMaterial; shadow: StandardMaterial };
}

function ribbonMaterial(scene: Scene, name: string, url: string) {
  const texture = new Texture(url, scene, false, true, Texture.NEAREST_NEAREST_MIPLINEAR);
  const mat = new StandardMaterial(name, scene);
  mat.diffuseTexture = texture;
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  return mat;
}

/** An eight-panel cone, one vertex colour per panel, apex up. The canopy of a beach parasol. */
function canopyMesh(scene: Scene, name: string, [a, b]: readonly [string, string], material: StandardMaterial) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const colourA = Color3.FromHexString(a), colourB = Color3.FromHexString(b);
  const radius = 1.15, height = 0.52, panels = 8;
  for (let i = 0; i < panels; i++) {
    const a0 = (i / panels) * Math.PI * 2, a1 = ((i + 1) / panels) * Math.PI * 2;
    const colour = i % 2 ? colourB : colourA;
    // Rim points sag a little between ribs, so the canopy reads as cloth.
    positions.push(0, height, 0, Math.cos(a0) * radius, 0, Math.sin(a0) * radius, Math.cos(a1) * radius, 0, Math.sin(a1) * radius);
    for (let v = 0; v < 3; v++) colors.push(colour.r, colour.g, colour.b, 1);
    indices.push(i * 3, i * 3 + 2, i * 3 + 1);
  }
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  Object.assign(data, { positions, indices, normals, colors });
  data.applyToMesh(mesh);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.isVisible = false;
  return mesh;
}

export async function loadBeach(scene: Scene): Promise<BeachAssets> {
  const [ball, palm] = await Promise.all([ballUrl, palmUrl].map(async (url) => {
    const { meshes } = await ImportMeshAsync(url, scene, { pluginExtension: '.glb' });
    for (const mesh of meshes) mesh.isPickable = false;
    return meshes;
  }));
  ball[0].setEnabled(false);
  // Palms are drawn as instances of one mesh (one draw call for the whole street). The source is hidden, not disabled.
  const palmSource = palm.find(mesh => mesh instanceof Mesh && mesh.getTotalVertices() > 0) as Mesh;
  palm[0].setEnabled(false);
  const palmMaterial = palmSource.material as PBRMaterial | null;
  // The glTF loader's handedness root turns the model; instances sit under their own holder, so copy that turn.
  const root = palm[0];
  const turn = root.rotationQuaternion?.clone() ?? Quaternion.RotationYawPitchRoll(root.rotation.y, root.rotation.x, root.rotation.z);
  const meshTurn = palmSource.rotationQuaternion?.clone() ?? Quaternion.RotationYawPitchRoll(palmSource.rotation.y, palmSource.rotation.x, palmSource.rotation.z);
  const palmRotation = turn.multiply(meshTurn);
  const palmScaling = root.scaling.multiply(palmSource.scaling);
  const palmPosition = palmSource.position.clone();
  palmSource.parent = null;
  palmSource.setEnabled(true);
  palmSource.isVisible = false;
  palmSource.alwaysSelectAsActiveMesh = false;

  const sea = ribbonMaterial(scene, 'beach sea', seaTexture);
  const drift = ribbonMaterial(scene, 'sand drift', driftTexture);
  drift.emissiveColor = new Color3(0.32, 0.29, 0.22);
  // Cut-outs: their ragged edges are holes in the pictures.
  const fringe = ribbonMaterial(scene, 'sand fringe', fringeTexture);
  const foam = ribbonMaterial(scene, 'shore foam', foamTexture);
  for (const mat of [fringe, foam]) mat.diffuseTexture!.hasAlpha = true;
  fringe.emissiveColor = drift.emissiveColor;
  foam.emissiveColor = new Color3(0.4, 0.42, 0.42);
  const seaTexture_ = sea.diffuseTexture as Texture;
  const parasol = new StandardMaterial('beach parasol', scene);
  parasol.specularColor = Color3.Black();
  parasol.backFaceCulling = false;
  const canopies = CANOPY_COLOURS.map((colours, i) => canopyMesh(scene, `parasol canopy ${i}`, colours, parasol));
  // The ball shadow reads from the shared effect atlas (cell FX.shadow), drawn flat on the road.
  const atlas = new Texture(atlasUrl, scene, true, false, Texture.NEAREST_SAMPLINGMODE);
  atlas.hasAlpha = true;
  const shadow = new StandardMaterial('ball shadow', scene);
  shadow.diffuseTexture = atlas;
  shadow.useAlphaFromDiffuseTexture = true;
  shadow.disableLighting = true;
  shadow.emissiveTexture = atlas;
  shadow.emissiveColor = Color3.White();
  shadow.diffuseColor = Color3.Black();
  shadow.specularColor = Color3.Black();
  shadow.backFaceCulling = false;
  shadow.disableDepthWrite = true;
  shadow.zOffset = -2;
  const column = FX.shadow % 8, row = Math.floor(FX.shadow / 8);
  const pad = 0.5 / 256;
  const [u0, u1, v0, v1] = [column / 8 + pad, (column + 1) / 8 - pad, row / 6 + pad, (row + 1) / 6 - pad];

  const assets: BeachAssets = {
    materials: { sea, drift, fringe, foam, parasol, shadow },
    rim: undefined,
    mountBall(parent) {
      const model = ball[0].clone('beach ball model', parent)!;
      model.setEnabled(true);
      return model;
    },
    mountShadow(parent) {
      const mesh = new Mesh('ball shadow', scene);
      const data = new VertexData();
      data.positions = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5];
      data.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
      data.uvs = [u0, v1, u1, v1, u1, v0, u0, v0];
      data.indices = [0, 2, 1, 0, 3, 2];
      data.applyToMesh(mesh);
      mesh.material = shadow;
      mesh.parent = parent;
      mesh.isPickable = false;
      mesh.alphaIndex = 10;
      return mesh;
    },
    mountPalm(parent) {
      const holder = new TransformNode('palm', scene);
      holder.parent = parent;
      holder.setEnabled(false);
      const instance = palmSource.createInstance('palm tree');
      instance.parent = holder;
      instance.rotationQuaternion = palmRotation.clone();
      instance.scaling.copyFrom(palmScaling);
      instance.position.copyFrom(palmPosition);
      instance.isPickable = false;
      return { holder };
    },
    mountCanopy(parent, colourway) {
      const instance = canopies[colourway % canopies.length].createInstance('parasol canopy');
      instance.parent = parent;
      instance.isPickable = false;
      return instance;
    },
    update(night, wet, frost, time, reducedMotion) {
      // The sea is lit like the street, with a floor so it stays turquoise at noon. Rain darkens it and snow greys it.
      const bright = 1 - 0.42 * wet - 0.22 * frost;
      sea.diffuseColor.set(bright, bright, bright);
      const floor = (0.34 - 0.24 * night) * (1 - 0.45 * wet);
      sea.emissiveColor.set(floor * 0.9, floor, floor);
      drift.diffuseColor.set(1 - 0.25 * wet, 1 - 0.25 * wet, 1 - 0.28 * wet);
      fringe.diffuseColor.copyFrom(drift.diffuseColor);
      const glow = (0.34 - 0.2 * night) * (1 - 0.4 * wet);
      drift.emissiveColor.set(glow, glow * 0.92, glow * 0.7);
      const lit = 0.2 - 0.14 * night;
      parasol.emissiveColor.set(lit, lit, lit);
      parasol.diffuseColor.set(1 - 0.3 * wet, 1 - 0.3 * wet, 1 - 0.3 * wet);
      if (!reducedMotion) {
        seaTexture_.vOffset = (time * 0.07) % 1;
        seaTexture_.uOffset = (time * 0.025) % 1;
      } else {
        seaTexture_.vOffset = seaTexture_.uOffset = 0;
      }
      // Frost whitens the palms (emissive lift), rain darkens them a touch.
      palmMaterial?.emissiveColor.set(frost * 0.5, frost * 0.55, frost * 0.6);
      if (assets.rim) {
        // Dusk is night 0.79; full night is 1. The rim peaks at dusk and eases at night, when the windows take over.
        const dusk = Math.max(0, 1 - Math.abs(night - 0.75) * 2.4) * (1 - wet * 0.5);
        const base = Color3.FromHexString(RIM);
        assets.rim.emissiveColor.set(base.r * dusk, base.g * dusk, base.b * dusk);
      }
    },
  };
  return assets;
}

// ---------------------------------------------------------------------------------------------------------------
// Street scenery
// ---------------------------------------------------------------------------------------------------------------

interface Part { mat: StandardMaterial; positions: number[]; normals: number[]; uvs: number[]; indices: number[] }
interface Palm { holder: TransformNode; z: number; phase: number }
interface Parasol { canopy: InstancedMesh; x: number; y: number; z: number; closed: number }
interface Point { x: number; y: number; z: number; phase: number }
interface State {
  parts: Map<string, Part>;
  palms: Palm[];
  parasols: Parasol[];
  halos: Point[];
  foam: Point[];
  root: TransformNode;
  seaward: -1 | 1;
}
const states = new WeakMap<SceneryKit, State>();
function stateOf(kit: SceneryKit): State {
  let state = states.get(kit);
  if (!state) states.set(kit, state = { parts: new Map(), palms: [], parasols: [], halos: [], foam: [], root: kit.root, seaward: seawardSide(kit.course) });
  return state;
}

/** The sea is opposite the hotel the tour bus leaves from; without a bus it follows the seed. */
export function seawardSide(course: Course): -1 | 1 {
  const hotel = course.freight?.kind === 'pullout' ? course.freight.panels[0].side : undefined;
  return hotel ? (-hotel as -1 | 1) : (course.seed & 1 ? 1 : -1);
}

const mod = (value: number, size: number) => ((value % size) + size) % size;

/** The bus bay: the hotel side beside the tour bus, as a half-open stretch of the lot loop. */
function busBay(course: Course) {
  const event = course.freight;
  return event?.kind === 'pullout' ? { side: event.panels[0].side as -1 | 1, z: event.distance } : undefined;
}

function part(kit: SceneryKit, name: string, mat: StandardMaterial) {
  const { parts } = stateOf(kit);
  let found = parts.get(name);
  if (!found) parts.set(name, found = { mat, positions: [], normals: [], uvs: [], indices: [] });
  return found;
}

/**
 * A strip of ground following the road: `left` and `right` are lateral offsets from the road centre as functions of
 * distance, `lift` is metres above the road surface. UVs use `scale` metres per texture tile along and across.
 */
function ribbon(kit: SceneryKit, target: Part, from: number, to: number, left: (s: number) => number, right: (s: number) => number,
  lift: (s: number) => number, step: number, scale: number) {
  const { course } = kit;
  const segments = Math.max(1, Math.ceil((to - from) / step));
  const start = target.positions.length / 3;
  for (let i = 0; i <= segments; i++) {
    const s = from + (to - from) * i / segments;
    const x = course.center(s), y = kit.roadHeight(s) + lift(s);
    const l = left(s), r = right(s);
    target.positions.push(x + l, y, s, x + r, y, s);
    target.normals.push(0, 1, 0, 0, 1, 0);
    const v = (s + course.section * TRACK_END) / scale;
    target.uvs.push(l / scale, v, r / scale, v);
    if (i < segments) {
      const k = start + i * 2;
      target.indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
}

/** Distance along the road and lateral offset from its centre. */
type Spot = readonly [s: number, lateral: number];
/** Points every `step` metres or less along the road. */
function along(from: number, to: number, step: number, lateral: (s: number) => number): Spot[] {
  const segments = Math.max(1, Math.ceil((to - from) / step));
  return Array.from({ length: segments + 1 }, (_, i): Spot => {
    const s = from + (to - from) * i / segments;
    return [s, lateral(s)];
  });
}

/** A ragged border between two lines: the picture's bottom edge lies on `inner`, its top on `outer`. `scale` metres per repeat. */
function border(kit: SceneryKit, target: Part, inner: Spot[], outer: Spot[], lift: number, scale: number) {
  const { course } = kit;
  const start = target.positions.length / 3;
  let run = inner[0][0];
  inner.forEach((point, i) => {
    if (i) run += Math.hypot(point[0] - inner[i - 1][0], point[1] - inner[i - 1][1]);
    [point, outer[i]].forEach(([s, lateral], v) => {
      target.positions.push(course.center(s) + lateral, kit.roadHeight(s) + lift, s);
      target.normals.push(0, 1, 0);
      target.uvs.push(run / scale, v ? 0.98 : 0.02);
    });
    if (i) {
      const k = start + i * 2 - 2;
      target.indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  });
}

function flush(kit: SceneryKit) {
  const { parts, root } = stateOf(kit);
  for (const { mat, positions, normals, uvs, indices } of parts.values()) {
    if (!indices.length) continue;
    const mesh = new Mesh(mat.name, kit.scene);
    const data = new VertexData();
    Object.assign(data, { positions, normals, uvs, indices });
    data.applyToMesh(mesh);
    mesh.material = mat;
    mesh.parent = root;
    mesh.isPickable = false;
    kit.staticMeshes.push(mesh);
  }
  parts.clear();
}

function hotel(kit: SceneryKit, lot: Pick<Lot, 'block' | 'sign' | 'z' | 'y' | 'depth' | 'width' | 'height' | 'wall' | 'x' | 'front'>, awning: boolean) {
  const { facade, random } = kit;
  const { block, sign, z, y, depth, width, height, wall, x, front } = lot;
  const trim = TRIM[mod(block, TRIM.length)];
  // Lit lobby and shopfront under a trimmed cornice; the short end faces the chase camera between neighbours.
  const panes = windowCell(block, sign);
  facade('#ffffff', 0.16, 2.3, depth - 1, front, y + 1.2, z, 'shop', 0, shopCell(block, sign));
  facade(trim, 0.3, 0.2, depth, front - sign * 0.08, y + 2.5, z);
  facade('#bdcbdf', width * 0.74, 1.65, 0.1, x, y + 1.7, z - depth / 2, 'windows', 0, panes);
  // Rows of window bands, with a balcony slab and white rail in front of every other floor.
  for (let floor = 4, row = 0; floor < height - 1.3; floor += 3.2, row++) {
    facade('#bdcbdf', 0.15, 1.6, depth - 1.2, front, y + floor, z, 'windows', 0, panes);
    if (row % 2 === 0) {
      facade(trim, 1.0, 0.14, depth - 1.4, wall - sign * 0.55, y + floor - 0.95, z);
      facade('#ffffff', 0.06, 0.5, depth - 1.4, wall - sign * 1.03, y + floor - 0.63, z);
    }
    if (random() > 0.5) facade('#ffffff', width * 0.74, 1.6, 0.1, x, y + floor, z - depth / 2, 'windows', 0, panes);
  }
  // Parapet, then a narrower upper tier: the stepped art-deco outline of the concept.
  facade(trim, width + 0.25, 0.38, depth + 0.3, x, y + height - 0.45, z);
  if (height > 10) {
    facade(FACADES[mod(block + 1, FACADES.length)], width * 0.62, 2.6, depth * 0.62, x + sign * width * 0.08, y + height + 1.05, z, 'plaster');
    facade('#bdcbdf', width * 0.62 + 0.04, 1.2, 0.1, x + sign * width * 0.08, y + height + 1.15, z - depth * 0.31, 'windows', 0, panes);
    facade(trim, width * 0.62 + 0.2, 0.26, depth * 0.62 + 0.2, x + sign * width * 0.08, y + height + 2.5, z);
  }
  // Warm edge light on the corners facing the sunset: dusk only (kit.beach.rim).
  kit.beach.rim ??= kit.material(RIM);
  for (const end of [-1, 1]) facade(RIM, 0.12, height - 0.6, 0.12, wall - sign * 0.04, y + height / 2 - 0.1, z + end * (depth / 2 - 0.06));
  if (awning) {
    for (let i = 0; i < 6; i++) {
      facade(i % 2 ? WHITE : TRIM[mod(block + 1, TRIM.length)], 2.4, 0.16, 0.66, wall - sign * 0.95, y + 2.6, z - 1.65 + i * 0.66, undefined, sign * 0.18);
    }
  }
}

function palmAt(kit: SceneryKit, x: number, y: number, z: number, phase: number) {
  const { holder } = kit.beach.mountPalm(stateOf(kit).root);
  holder.position.set(x, y, z);
  holder.rotation.y = phase * 6.28;
  stateOf(kit).palms.push({ holder, z, phase });
}

function parasolAt(kit: SceneryKit, x: number, y: number, z: number, colourway: number) {
  const { facade } = kit;
  const base = y - 0.4;
  facade(WHITE, 0.07, 2.3, 0.07, x, base + 1.15, z);
  const canopy = kit.beach.mountCanopy(stateOf(kit).root, colourway);
  canopy.position.set(x, base + 1.85, z);
  canopy.setEnabled(false);
  stateOf(kit).parasols.push({ canopy, x, y: base + 1.85, z, closed: 0 });
  // A lounger and a towel beside each parasol.
  facade(colourway % 2 ? CORAL : TURQUOISE, 0.6, 0.18, 1.7, x + 1.1, base + 0.2, z + 0.3);
  facade(WHITE, 0.5, 0.06, 0.8, x + 1.1, base + 0.36, z + 0.55, undefined, 0);
}

function lifeguardHut(kit: SceneryKit, sign: number, x: number, y: number, z: number) {
  const { facade } = kit;
  const base = y - 0.4;
  for (const dx of [-0.7, 0.7]) for (const dz of [-0.7, 0.7]) facade('#8d6a45', 0.12, 1.3, 0.12, x + dx, base + 0.65, z + dz);
  facade('#c9a36d', 2.1, 0.12, 2.1, x, base + 1.35, z);
  facade(WHITE, 1.7, 1.45, 1.7, x, base + 2.15, z);
  facade(TURQUOISE, 1.74, 0.3, 1.74, x, base + 2.2, z);
  facade(CORAL, 2.3, 0.18, 2.3, x, base + 3.0, z);
  facade(CORAL, 1.6, 0.16, 1.6, x, base + 3.16, z);
  // Hatch toward the road, ramp steps and a flag.
  facade(DEEP, 0.7, 0.7, 0.06, x - sign * 0.88, base + 2.2, z, 'windows');
  facade('#8d6a45', 0.5, 0.1, 1.4, x - sign * 1.4, base + 0.5, z, undefined, sign * 0.5);
  facade('#8d6a45', 0.05, 1.5, 0.05, x + sign * 0.6, base + 3.85, z + 0.6);
  facade(ORANGE, 0.05, 0.4, 0.7, x + sign * 0.6, base + 4.4, z + 0.95);
}

const hotelLot = (kit: SceneryKit, lot: Lot) => {
  const { block, sign, z, y, wall } = lot;
  const seaward = stateOf(kit).seaward;
  if (sign === seaward) return seaLot(kit, lot);
  hotel(kit, lot, mod(block, 2) === 0);
  if (mod(block, 4) === 0) palmAt(kit, wall - sign * 1.55, y + 0.03, z + 1.2, ((block * 37) % 11) / 11);
};

function seaLot(kit: SceneryKit, lot: Lot) {
  const { facade, random } = kit;
  const { block, sign, z, y, depth, wall, s } = lot;
  // Low sea wall along the promenade, with a coral cap. Gaps between lots are the steps down to the sand.
  const wx = wall + sign * 0.35;
  facade(WHITE, 0.5, 0.9, depth + 0.4, wx, y + 0.45, z);
  facade(CORAL, 0.68, 0.12, depth + 0.5, wx, y + 0.95, z);
  if (mod(block, 4) === 2) palmAt(kit, wall - sign * 1.45, y + 0.03, z - 1.4, ((block * 53) % 13) / 13);
  // Parasols in clusters, a lifeguard hut every sixth lot, lamp posts along the promenade.
  const out = wall + sign * (3 + random() * 6);
  if (mod(block, 6) === 3) lifeguardHut(kit, sign, wall + sign * 5.5, y, z);
  else if (random() < 0.4) {
    parasolAt(kit, out, y, z - 1.2, mod(block, 3));
    if (random() < 0.3) parasolAt(kit, out + sign * 3, y, z + 1.6, mod(block + 1, 3));
  }
  if (s % 3 === 0 && Math.floor(s / 9) % 4 === 0) {
    const pole = wall - sign * 2.4;
    facade('#433547', 0.13, 5.0, 0.13, pole, y + 2.5, z);
    facade('#433547', 0.42, 0.5, 0.42, pole, y + 0.25, z);
    facade('#433547', 1.3, 0.16, 0.4, pole + sign * 0.55, y + 5.05, z);
    facade('#ffce72', 1.0, 0.18, 0.36, pole + sign * 0.5, y + 4.9, z);
    kit.glow(kit.streetlight, pole - sign * 3, z);
    stateOf(kit).halos.push({ x: pole + sign * 0.5, y: y + 4.8, z, phase: random() });
  }
}

function beachStreet(kit: SceneryKit) {
  const { course, facade, box, random, beach } = kit;
  const { center, roadWidth } = course;
  const state = stateOf(kit);
  const { seaward } = state;
  const from = course.section === 0 ? -35 : 0;
  const drift = part(kit, 'sand drift', beach.materials.drift);
  const fringe = part(kit, 'sand fringe', beach.materials.fringe);
  const sea = part(kit, 'sea', beach.materials.sea);
  const foam = part(kit, 'shore foam', beach.materials.foam);

  // Sea: one scrolling plane from the shoreline outward on the seaward side; foam line along the shore.
  const shore = (s: number) => seaward * (roadWidth(s) + 3.1 + BEACH_WIDTH);
  const lo = (s: number) => Math.min(shore(s), seaward * 110), hi = (s: number) => Math.max(shore(s), seaward * 110);
  ribbon(kit, sea, from, TRACK_END, lo, hi, () => SEA_LEVEL, 8, 6);
  border(kit, foam, along(from, TRACK_END, 8, s => shore(s) + seaward * 1.1), along(from, TRACK_END, 8, s => shore(s) - seaward * 1.5), SEA_LEVEL + 0.02, 5);
  for (let s = from + 3; s < TRACK_END; s += 5.5) {
    state.foam.push({ x: center(s) + shore(s) + seaward * 0.6, y: kit.roadHeight(s) + SEA_LEVEL + 0.18, z: s, phase: random() });
  }

  // Sand drifts exactly over course.sand: rippled and light. Beyond it, loose sand thins out over the road.
  for (const patch of course.sand) {
    const { start, end } = patch;
    ribbon(kit, drift, start, end, () => patch.from, () => patch.to, () => 0.05, 1, 3);
    const loose = 0.7;
    for (const [inner, side] of [[patch.from, -1], [patch.to, 1]]) {
      border(kit, fringe, along(start, end, 2, () => inner), along(start, end, 2, () => inner + side * loose), 0.05, 2.4);
    }
    for (const [inner, side] of [[start, -1], [end, 1]]) {
      // From corner to corner of the loose sand along the sides.
      const across = (s: number, grow: number) => [[s, patch.from - grow], [s, patch.to + grow]] as Spot[];
      border(kit, fringe, across(inner, 0), across(inner + side * loose, loose * 0.6), 0.05, 2.4);
    }
  }

  // The hotel bay: a pale apron beyond the curb where the tour bus waits, a coral kerb line, and a portico over it.
  const bay = busBay(course);
  if (bay) {
    const { side, z } = bay;
    const apron = part(kit, 'bay apron', kit.material('#eadfca'));
    const kerb = part(kit, 'bay kerb', kit.material(CORAL));
    kerb.mat.emissiveColor = kerb.mat.diffuseColor.scale(0.5);
    const inner = (s: number) => side * (roadWidth(s) + 0.2), outer = (s: number) => side * (BUS_BAY_OFFSET + 3.6);
    ribbon(kit, apron, z - 9, z + 9, s => Math.min(inner(s), outer(s)), s => Math.max(inner(s), outer(s)), () => 0.045, 3, 3);
    ribbon(kit, kerb, z - 9, z + 9, s => Math.min(side * (roadWidth(s) + 0.2), side * (roadWidth(s) + 0.55)),
      s => Math.max(side * (roadWidth(s) + 0.2), side * (roadWidth(s) + 0.55)), () => 0.055, 3, 3);
    const x = center(z), y = kit.roadHeight(z);
    // Portico: four posts and a striped canopy high above the bus (4.2 m), clear of the road side.
    for (const dz of [-7.5, 7.5]) for (const lateral of [BUS_BAY_OFFSET - 2.1, BUS_BAY_OFFSET + 3.2]) {
      facade(WHITE, 0.3, 5.6, 0.3, x + side * lateral, y + 2.8, z + dz);
    }
    for (let i = 0; i < 6; i++) {
      facade(i % 2 ? WHITE : CORAL, 5.6, 0.22, 2.5, x + side * (BUS_BAY_OFFSET + 0.55), y + 5.7, z - 6.25 + i * 2.5);
    }
    // The hotel behind the bay, set back so the parked bus is never inside it.
    const wall = x + side * (BUS_BAY_OFFSET + 5.2);
    hotel(kit, { block: 2, sign: side, z, y, depth: 22, width: 16, height: 15, wall, x: wall + side * 8, front: wall - side * 0.08 }, false);
    const foundation = y - Math.min(y, course.elevation(z - 11), course.elevation(z + 11));
    facade(WHITE, 16, 15 + foundation, 22, wall + side * 8, y + (15 - foundation) / 2 - 0.5, z, 'plaster');
    // Entrance: a lit lobby front and a coral canopy edge.
    facade('#ffffff', 0.16, 3, 9, wall - side * 0.1, y + 1.6, z, 'shop');
    facade(CORAL, 0.5, 0.3, 10, wall - side * 0.2, y + 3.3, z);
  }

  // A pier into the sea with lamp posts: lit at night through the fixture colours and halo sprites.
  const seeded = 190 + mod(course.seed + course.section * 97, 380);
  // The pier never stands across the Runaway Train's rails.
  const rails = course.train;
  const pierZ = rails && seeded > rails.tunnel - 20 && seeded < rails.crossing + 30 ? rails.crossing + 60 : seeded;
  const pierX = center(pierZ) + shore(pierZ);
  const pierY = kit.roadHeight(pierZ);
  box('#c9a36d', 54, 0.22, 3.4, pierX + seaward * 27, pierY + 0.6, pierZ).isPickable = false;
  for (let d = 2; d < 54; d += 6) {
    for (const dz of [-1.4, 1.4]) facade('#6e5236', 0.3, 1.4, 0.3, pierX + seaward * d, pierY - 0.1, pierZ + dz);
  }
  for (let d = 3; d < 54; d += 10) {
    for (const dz of [-1.55, 1.55]) {
      facade('#433547', 0.1, 2.5, 0.1, pierX + seaward * d, pierY + 1.9, pierZ + dz);
      facade(d % 20 === 3 ? '#fff3bf' : '#ffce72', 0.34, 0.3, 0.34, pierX + seaward * d, pierY + 3.2, pierZ + dz);
      state.halos.push({ x: pierX + seaward * d, y: pierY + 3.2, z: pierZ + dz, phase: random() });
    }
  }
  facade(WHITE, 54, 0.5, 0.1, pierX + seaward * 27, pierY + 1.0, pierZ - 1.7);
  facade(WHITE, 54, 0.5, 0.1, pierX + seaward * 27, pierY + 1.0, pierZ + 1.7);
  facade(CORAL, 3.6, 2.6, 3.4, pierX + seaward * 56, pierY + 1.6, pierZ);
  facade(WHITE, 4.0, 0.3, 3.8, pierX + seaward * 56, pierY + 3.0, pierZ);

  flush(kit);
  state.palms.sort((a, b) => a.z - b.z);
  state.halos.sort((a, b) => a.z - b.z);

  return ({ distance, night, time, reducedMotion, wet, frost }: SceneryFrame) => {
    const { origin, sprites } = kit;
    beach.update(night, wet, frost, time, reducedMotion);
    // Palm sway: a slow lean about the trunk base. Still under reduced motion.
    for (const palm of state.palms) {
      const near = palm.z > distance - 25 && palm.z < distance + NEAR;
      if (palm.holder.isEnabled(false) !== near) palm.holder.setEnabled(near);
      if (!near) continue;
      const sway = reducedMotion ? 0 : Math.sin(time * 0.9 + palm.phase * 20) * SWAY;
      palm.holder.rotation.z = sway;
      palm.holder.rotation.x = reducedMotion ? 0 : Math.cos(time * 0.7 + palm.phase * 11) * SWAY * 0.6;
    }
    // Parasols open in good weather, close in rain, and are gone from an empty snowy beach.
    const closed = Math.min(1, wet * 1.6);
    for (const parasol of state.parasols) {
      const near = parasol.z > distance - 25 && parasol.z < distance + NEAR && frost < 0.5;
      if (parasol.canopy.isEnabled(false) !== near) parasol.canopy.setEnabled(near);
      if (!near || parasol.closed === closed) continue;
      parasol.closed = closed;
      parasol.canopy.scaling.set(1 - 0.78 * closed, 1 + 1.4 * closed, 1 - 0.78 * closed);
      parasol.canopy.position.y = parasol.y - 0.12 * closed;
    }
    // Sea foam along the shore, pulsing in and out. A still wash under reduced motion.
    let used = 0;
    for (const foam of state.foam) {
      if (foam.z < distance - 4 || foam.z > distance + 80) continue;
      if (used++ >= MAX_FOAM) break;
      const pulse = reducedMotion ? 0.75 : 0.55 + 0.35 * Math.sin(time * 1.4 + foam.phase * 12);
      const frame = reducedMotion ? 0 : Math.floor(time * 0.9 + foam.phase * 3) % 2;
      sprites.add(FX.foam + frame, origin.x + foam.x, origin.y + foam.y, origin.z + foam.z, 4.4, pulse * (1 - frost * 0.5), 0, 0.42);
    }
    // Lamp halos for the pier and the promenade at night.
    if (night > 0.12) {
      let halos = 0;
      for (const halo of state.halos) {
        if (halo.z < distance - 4 || halo.z > distance + 90) continue;
        if (halos++ >= MAX_HALOS) break;
        const frame = reducedMotion ? 0 : Math.floor(time * 5 + halo.phase * 4) % 4;
        sprites.add(FX.glow + frame, origin.x + halo.x, origin.y + halo.y, origin.z + halo.z, 1.8, night * 0.55);
      }
    }
  };
}

export const beachScenery: DistrictScenery = {
  facades: FACADES,
  wallTile: () => 'plaster',
  // The seaward side is a low open beach: its lot is a hidden block, with the sea wall drawn by the lot builder.
  height: (random, sign, course) => (course && sign === seawardSide(course) ? 0.02 : 8 + random() * 8),
  lot: hotelLot,
  street: beachStreet,
  land: { kind: 'lawn', color: '#a4d468', fence: '#ffffff' },
  open: course => ({ side: seawardSide(course), color: BEACH_GROUND }),
  reserved: (course, sign, z, depth) => {
    const bay = busBay(course);
    return bay !== undefined && bay.side === sign && Math.abs(z - bay.z) < 12 + depth / 2;
  },
};
