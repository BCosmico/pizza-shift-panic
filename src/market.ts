import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Quaternion, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { shopCell, windowCell } from './city.ts';
import { FX } from './effects.ts';
import type { DistrictScenery, Lot, SceneryFrame, SceneryKit } from './scenery.ts';
import { BAY_SCORE_START, kerbNarrowing, TRUCK_LEAD } from './stage.ts';
import awningTexture from './assets/market-awning.png';
import lanternTexture from './assets/lantern.png';
import signTexture from './assets/sign-market.png';
import cartUrl from './assets/food-cart.glb?url';
import awningUrl from './assets/market-awning.glb?url';

/**
 * Metres between lantern strings across the market street. This is the one knob for the frame budget:
 * raise it to thin the strings out (the lantern count, wire boxes, halos and light pools all follow it).
 */
export const STRING_LIGHT_SPACING = 14;
/** Lanterns hung on each string. */
export const LANTERNS_PER_STRING = 9;
/** Lantern halos drawn at once (billboard sprites), nearest strings first. */
const MAX_HALOS = 24;
/** The squeeze awning swings this far (radians) from hanging to stowed: up past vertical, leaning over its stall. */
export const AWNING_STOWED = 1.75;

const CART_WHEELS: readonly [string, number][] = [['Wheel.L', 0.31], ['Wheel.R', 0.31], ['Caster.L', 0.19], ['Caster.R', 0.19]];

export interface CartRig {
  /** Rolls every wheel as if the cart had travelled this far (metres) along its path. */
  roll(travelled: number): void;
  /** World position of the steam vent, refreshed on each call. */
  vent(out: Vector3): Vector3;
}

export interface MarketAssets {
  mountCart(parent: TransformNode): CartRig;
  /** The awning hangs from `hinge`, an empty at its curb-side top edge. Rotate `hinge.rotation.z` to fold it. */
  mountAwning(parent: TransformNode, side: -1 | 1): { hinge: TransformNode };
  /** A lantern box (colour 0 red, 1 gold, 2 teal, 3 plum) for fixtures that are not batched. */
  mountLantern(parent: TransformNode, colour: number, x: number, y: number, z: number, size?: number): Mesh;
  /** A pictogram blade sign facing the approaching rider (0 noodle bowl, 1 skewer, 2 lantern, 3 tea cup). */
  mountSign(parent: TransformNode, kind: number, x: number, y: number, z: number, size?: number): Mesh;
  materials: { awning: StandardMaterial; lantern: StandardMaterial; sign: StandardMaterial };
  /** Daylight keeps lanterns unlit and awnings saturated; night lights them; frost whitens the canvas. */
  update(night: number, wet: number, frost: number): void;
}

function textured(scene: Scene, name: string, url: string, unlit: boolean) {
  const texture = new Texture(url, scene, false, true, Texture.NEAREST_NEAREST_MIPLINEAR);
  const mat = new StandardMaterial(name, scene);
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  mat.twoSidedLighting = true;
  mat.diffuseTexture = texture;
  if (unlit) {
    mat.disableLighting = true;
    mat.emissiveTexture = texture;
    mat.diffuseColor = Color3.Black();
  }
  return mat;
}

export async function loadMarket(scene: Scene): Promise<MarketAssets> {
  const [cart, awning] = await Promise.all([cartUrl, awningUrl].map(async (url) => {
    const { meshes } = await ImportMeshAsync(url, scene, { pluginExtension: '.glb' });
    meshes[0].setEnabled(false);
    for (const mesh of meshes) mesh.isPickable = false;
    return meshes;
  }));
  const materials = {
    awning: textured(scene, 'market awning', awningTexture, false),
    lantern: textured(scene, 'market lantern', lanternTexture, true),
    sign: textured(scene, 'market sign', signTexture, true),
  };
  // The runtime awning GLB is shared by every panel, so frost can be applied to its one material.
  const canvas = awning.find(mesh => mesh.material)?.material as PBRMaterial | undefined;
  const find = (model: TransformNode, name: string) => {
    const node = model.getDescendants(false, child => child.name.endsWith(name))[0] as TransformNode | undefined;
    if (!node) throw new Error(`Missing market model part ${name}`);
    return node;
  };
  return {
    materials,
    mountCart(parent) {
      const model = cart[0].clone('food cart model', parent)!;
      model.setEnabled(true);
      const wheels = CART_WHEELS.map(([name, radius]) => {
        const wheel = find(model, name);
        wheel.rotationQuaternion = Quaternion.Identity();
        return { wheel, radius };
      });
      const vent = find(model, 'Steam vent');
      return {
        roll(travelled) {
          for (const { wheel, radius } of wheels) wheel.rotationQuaternion = Quaternion.RotationAxis(Vector3.Right(), travelled / radius);
        },
        vent(out) {
          vent.computeWorldMatrix(true);
          return out.copyFrom(vent.getAbsolutePosition());
        },
      };
    },
    mountAwning(parent, side) {
      const hinge = new TransformNode('awning hinge', scene);
      hinge.parent = parent;
      // The model's canvas runs from the hinge toward +X; a hinge on the right edge turns it around.
      const turn = new TransformNode('awning turn', scene);
      turn.parent = hinge;
      turn.rotation.y = side > 0 ? Math.PI : 0;
      const model = awning[0].clone('awning model', turn)!;
      model.setEnabled(true);
      return { hinge };
    },
    mountLantern(parent, colour, x, y, z, size = 1) {
      const [u0, v0, u1, v1] = lanternWindow(colour % 4);
      const mesh = CreateBox('market lantern', { width: 0.42 * size, height: 0.52 * size, depth: 0.42 * size,
        faceUV: Array.from({ length: 6 }, () => new Vector4(u0, v0, u1, v1)), wrap: true }, scene);
      mesh.material = materials.lantern;
      mesh.parent = parent;
      mesh.position.set(x, y, z);
      mesh.isPickable = false;
      return mesh;
    },
    mountSign(parent, kind, x, y, z, size = 1.4) {
      const [u0, v0, u1, v1] = signWindow(kind % 4);
      const plane = CreatePlane('market sign', { size }, scene);
      plane.setVerticesData(VertexBuffer.UVKind, [u0, v0, u1, v0, u1, v1, u0, v1]);
      plane.material = materials.sign;
      plane.parent = parent;
      plane.position.set(x, y, z);
      plane.isPickable = false;
      return plane;
    },
    update(night, wet, frost) {
      const lit = 0.3 + 0.7 * night;
      materials.lantern.emissiveColor.set(lit, lit, lit);
      const glow = 0.45 + 0.55 * night;
      materials.sign.emissiveColor.set(glow, glow, glow);
      // Canvas keeps its saturated stripes by day; frost lifts them toward a pale blue-white.
      const flat = 0.2 - 0.14 * night;
      materials.awning.emissiveColor.set(flat + frost * 0.32, flat + frost * 0.36, flat + frost * 0.4);
      canvas?.emissiveColor.set(frost * 0.34, frost * 0.38, frost * 0.42);
      void wet;
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Quads and boxes that need an explicit texture window (awning colourways, lantern colours, sign pictograms).
// ---------------------------------------------------------------------------------------------------------------

type Point = readonly [number, number, number];
/** [u0, v0, u1, v1] with v measured from the bottom of the image, inset half a texel. */
type Window = readonly [number, number, number, number];

const window_ = (x0: number, y0: number, x1: number, y1: number, width: number, height: number): Window =>
  [(x0 + 0.5) / width, 1 - (y1 - 0.5) / height, (x1 - 0.5) / width, 1 - (y0 + 0.5) / height];
/** One of the four 16 px colourways of market-awning.png (stripes on top, scalloped valance at the bottom). */
const awningWindow = (colourway: number) => window_(0, colourway * 16, 64, colourway * 16 + 16, 64, 64);
const lanternWindow = (colour: number) => window_(colour * 16, 0, colour * 16 + 16, 16, 64, 16);
const signWindow = (kind: number) => window_(kind * 32, 0, kind * 32 + 32, 32, 128, 32);

interface Part { mat: StandardMaterial; positions: number[]; normals: number[]; uvs: number[]; indices: number[] }

function createBatcher(scene: Scene, kit: SceneryKit) {
  const parts = new Map<string, Part>();
  function part(mat: StandardMaterial, z: number) {
    const key = `${Math.floor(z / 120)}:${mat.uniqueId}`;
    let found = parts.get(key);
    if (!found) parts.set(key, found = { mat, positions: [], normals: [], uvs: [], indices: [] });
    return found;
  }
  /** Corners run bottom-left, bottom-right, top-right, top-left as seen from the front; both faces draw. */
  function quad(mat: StandardMaterial, a: Point, b: Point, c: Point, d: Point, [u0, v0, u1, v1]: Window) {
    const target = part(mat, a[2]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    nx /= length; ny /= length; nz /= length;
    const start = target.positions.length / 3;
    target.positions.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) target.normals.push(nx, ny, nz);
    target.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
    target.indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
  }
  /** A box with every face showing the same texture window. `yaw` turns it about Y, `roll` tilts it in its own XY plane. */
  function box(mat: StandardMaterial, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number,
    window: Window, yaw = 0, roll = 0) {
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw), cosR = Math.cos(roll), sinR = Math.sin(roll);
    // Axes in world space: right, up, forward.
    const right: Point = [cosY * cosR, sinR, -sinY * cosR];
    const up: Point = [-cosY * sinR, cosR, sinY * sinR];
    const forward: Point = [sinY, 0, cosY];
    const corner = (i: number, j: number, k: number): Point => [
      cx + right[0] * i * sx / 2 + up[0] * j * sy / 2 + forward[0] * k * sz / 2,
      cy + right[1] * i * sx / 2 + up[1] * j * sy / 2 + forward[1] * k * sz / 2,
      cz + right[2] * i * sx / 2 + up[2] * j * sy / 2 + forward[2] * k * sz / 2,
    ];
    quad(mat, corner(-1, -1, -1), corner(1, -1, -1), corner(1, 1, -1), corner(-1, 1, -1), window);
    quad(mat, corner(1, -1, 1), corner(-1, -1, 1), corner(-1, 1, 1), corner(1, 1, 1), window);
    quad(mat, corner(-1, -1, 1), corner(-1, -1, -1), corner(-1, 1, -1), corner(-1, 1, 1), window);
    quad(mat, corner(1, -1, -1), corner(1, -1, 1), corner(1, 1, 1), corner(1, 1, -1), window);
    quad(mat, corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1), window);
    quad(mat, corner(-1, -1, 1), corner(1, -1, 1), corner(1, -1, -1), corner(-1, -1, -1), window);
  }
  function flush() {
    for (const { mat, positions, normals, uvs, indices } of parts.values()) {
      const mesh = new Mesh('market ' + mat.name, scene);
      const data = new VertexData();
      Object.assign(data, { positions, normals, uvs, indices });
      data.applyToMesh(mesh);
      mesh.material = mat;
      mesh.parent = kit.root;
      mesh.isPickable = false;
      kit.staticMeshes.push(mesh);
    }
    parts.clear();
  }
  return { quad, box, flush };
}

interface Halo { x: number; y: number; z: number; phase: number }
interface Steam { x: number; y: number; z: number; phase: number }
interface State {
  batch: ReturnType<typeof createBatcher>;
  strings: { z: number; halos: Halo[] }[];
  steams: Steam[];
}
const states = new WeakMap<SceneryKit, State>();
function stateOf(kit: SceneryKit) {
  let state = states.get(kit);
  if (!state) states.set(kit, state = { batch: createBatcher(kit.scene, kit), strings: [], steams: [] });
  return state;
}

const FACADES = ['#5a2f5f', '#3b2b5c', '#27747c', '#9b3d49', '#2f5f73', '#6a3552'] as const;
const mod = (value: number, size: number) => ((value % size) + size) % size;
const GOLD = '#ffc94a';
const DARK = '#2a1830';
const PRODUCE = ['#e4543a', '#6fbf5a', '#f5a623', '#c04ca0'] as const;
const COUNTERS = ['#7a2f46', '#26706f', '#4c2a5a', '#a23f3a'] as const;
/** Painted kerb blocks: bright and lit, so the narrowed edge stays visible when rain darkens the road. */
const CURB_PAINT = ['#ff4a3a', '#fff3d8'] as const;

function awningOver(kit: SceneryKit, colourway: number, sign: number, wall: number, front: number, z0: number, z1: number, high: number, low: number, y: number) {
  const { batch } = stateOf(kit);
  void sign;
  batch.quad(kit.market.materials.awning, [front, y + low, z0], [front, y + low, z1], [wall, y + high, z1], [wall, y + high, z0], awningWindow(colourway));
}

function lantern(kit: SceneryKit, colour: number, x: number, y: number, z: number, size = 1) {
  stateOf(kit).batch.box(kit.market.materials.lantern, x, y, z, 0.42 * size, 0.52 * size, 0.42 * size, lanternWindow(colour));
}

function marketLot(kit: SceneryKit, lot: Lot) {
  const { facade, random, market } = kit;
  const { block, sign, z, y, depth, width, height, wall, x, front } = lot;
  const { batch, steams } = stateOf(kit);
  const side = sign > 0 ? 1 : 0;
  // Lit shopfront and upper windows, like Downtown, but under a gold cornice with a coloured band.
  facade('#ffffff', 0.16, 2.3, depth - 1, front, y + 1.2, z, 'shop', 0, shopCell(block, sign));
  const panes = windowCell(block, sign);
  facade('#bdcbdf', width * 0.74, 1.6, 0.1, x, y + 1.7, z - depth / 2, 'windows', 0, panes);
  for (let floor = 4.4; floor < height - 1.3; floor += 3.2) facade('#bdcbdf', 0.15, 1.5, depth - 1.2, front, y + floor, z, 'windows', 0, panes);
  facade(GOLD, width + 0.25, 0.3, depth + 0.3, x, y + height - 0.4, z);
  facade(COUNTERS[mod(block + side, 4)], width + 0.2, 0.7, depth + 0.2, x, y + height - 1.0, z);
  // Striped canvas over the shopfront, with a lantern at each end of the valance.
  const colourway = mod(block * 3 + side * 2, 4);
  const edge = wall - sign * 1.6;
  awningOver(kit, colourway, sign, wall - sign * 0.05, edge, z - depth / 2 + 0.3, z + depth / 2 - 0.3, 3.5, 2.55, y);
  if (mod(block, 2) === 0) {
    for (const end of [-1, 1]) lantern(kit, mod(block + end + 2, 4), edge, y + 2.2, z + end * (depth / 2 - 0.9), 0.9);
    kit.glow(kit.neon[2 + mod(block + side, 2)], wall - sign * 3.6, z, 0, 0.55);
  }
  // A blade sign on a bracket, facing the approaching rider, with a pictogram and no lettering.
  if (mod(block + side, 2) === 0) {
    const sx = wall - sign * 1.5;
    const sz = z - depth / 2 - 0.08;
    facade(DARK, 1.5, 0.08, 0.08, sx, y + 5.7, sz);
    batch.quad(market.materials.sign, [sx - 0.7, y + 4.2, sz], [sx + 0.7, y + 4.2, sz], [sx + 0.7, y + 5.6, sz], [sx - 0.7, y + 5.6, sz],
      signWindow(mod(block + side * 2, 4)));
  }
  // A barrow-style stall on the pavement: counter, produce, posts, canvas, and sometimes a steaming pot.
  if (random() < 0.55 && mod(block + side, 3) !== 1) {
    const sx = wall - sign * 1.75;
    const sz = z + (random() - 0.5) * 3;
    facade(COUNTERS[mod(block + 1 + side, 4)], 1.3, 1.0, 2.2, sx, y + 0.5, sz);
    facade(GOLD, 1.4, 0.07, 2.3, sx, y + 1.03, sz);
    for (let i = 0; i < 3; i++) facade(PRODUCE[mod(block + i, 4)], 0.34, 0.26, 0.5, sx - sign * 0.25, y + 1.2, sz - 0.7 + i * 0.7);
    for (const end of [-1, 1]) {
      facade(DARK, 0.08, 2.4, 0.08, sx - sign * 0.6, y + 1.2, sz + end * 1.05);
      facade(DARK, 0.08, 2.9, 0.08, sx + sign * 0.6, y + 1.45, sz + end * 1.05);
    }
    awningOver(kit, (colourway + 1) % 4, sign, sx + sign * 0.65, sx - sign * 0.7, sz - 1.2, sz + 1.2, 2.9, 2.4, y);
    if (random() < 0.6) {
      facade('#2d2a3a', 0.5, 0.35, 0.5, sx + sign * 0.2, y + 1.25, sz + 0.55);
      steams.push({ x: sx + sign * 0.2, y: y + 1.5, z: sz + 0.55, phase: random() });
    }
  }
}

/** Zones where an overhead lantern string would clip a mega event, ramp, feature or the delivery bay. */
function stringGaps(kit: SceneryKit) {
  const { course } = kit;
  const gaps: { start: number; end: number }[] = [
    { start: BAY_SCORE_START - 45, end: 1000 }, { start: -50, end: 28 }, { start: 326, end: 346 },
  ];
  const { flood, collapse, helicopter, truck, rooftop, bridge } = course;
  // No poles to hang from beside the rail corridor.
  if (course.train) gaps.push({ start: course.train.tunnel - 20, end: course.train.crossing + 30 });
  if (flood) gaps.push({ start: flood.start + 30, end: flood.scaffold.end + 12 });
  if (collapse) gaps.push({ start: collapse.start + 34, end: collapse.ramp.lip + 40 });
  if (bridge) gaps.push({ start: bridge.start + 30, end: bridge.gap.recover + 14 });
  if (helicopter) gaps.push({ start: helicopter.start + 44, end: helicopter.crash.distance + 16 });
  if (truck) gaps.push({ start: truck.ramp.lip - TRUCK_LEAD - 6, end: truck.ramp.lip + 64 });
  if (rooftop) gaps.push({ start: rooftop.start - 18, end: rooftop.end + 10 });
  for (const feature of course.features) gaps.push({ start: feature.start - 12, end: feature.end + 12 });
  for (const ramp of course.ramps) gaps.push({ start: ramp.lip - ramp.length - 14, end: (ramp.landing ?? ramp.lip) + 10 });
  return gaps;
}

function marketStreet(kit: SceneryKit) {
  const { course, facade, box, strip, random, market } = kit;
  const { center, roadWidth, elevation } = course;
  const state = stateOf(kit);
  const { batch } = state;
  const carts = course.hazards.filter(hazard => hazard.kind === 'foodcart');
  const crossings = course.hazards.filter(hazard => hazard.crossing !== undefined);

  // Stall kerbs: bright painted blocks on the narrowed edge, and a row of stall fronts behind them.
  for (const color of CURB_PAINT) {
    const mat = kit.material(color);
    mat.emissiveColor = mat.diffuseColor.scale(0.75);
  }
  for (const kerb of course.kerbs) {
    const narrowing = (z: number) => kerbNarrowing([kerb], z);
    for (const side of [-1, 1]) {
      const edge = (z: number) => side * roadWidth(z);
      for (let z = kerb.start + 2, index = 0; z + 1.6 <= kerb.end - 2; z += 1.6, index++) {
        if (narrowing(z) < 0.35) continue;
        strip('kerb paint', z, z + 1.6, s => edge(s) - 0.25, s => edge(s) + 0.25, CURB_PAINT[index % 2], 0.085);
      }
      for (let z = kerb.start + 2, index = 0; z + 3 <= kerb.end - 2; z += 3, index++) {
        const zc = z + 1.5;
        if (narrowing(zc) < 0.6) continue;
        // Leave the cart bay open where a food cart starts rolling, and keep clear of crossings.
        if (carts.some(cart => Math.sign(cart.offset) === side && Math.abs(cart.distance - zc) < 3.6)) continue;
        if (crossings.some(hazard => Math.abs(hazard.distance - zc) < 5)) continue;
        const dx = center(zc + 1.5) + edge(zc + 1.5) - center(zc - 1.5) - edge(zc - 1.5);
        const yaw = Math.atan2(dx, 3);
        const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
        const at = (across: number, along = 0): [number, number] => [
          center(zc) + edge(zc) + side * rightX * across + Math.sin(yaw) * along, zc + side * rightZ * across + Math.cos(yaw) * along];
        const y = elevation(zc);
        const [cx, cz] = at(0.3 + 0.7);
        const body = box(COUNTERS[(index + (side > 0 ? 1 : 0)) % 4], 1.4, 1.1, 2.9, cx, y + 0.55, cz);
        body.rotation.y = yaw;
        const [tx, tz] = at(0.3 + 0.7);
        box(GOLD, 1.5, 0.08, 3, tx, y + 1.14, tz).rotation.y = yaw;
        for (let i = 0; i < 3; i++) {
          const [px, pz] = at(0.55, -0.9 + i * 0.9);
          box(PRODUCE[(index + i) % 4], 0.38, 0.28, 0.5, px, y + 1.32, pz).rotation.y = yaw;
        }
        for (const end of [-1.4, 1.4]) {
          const [fx, fz] = at(0.36, end);
          box(DARK, 0.09, 2.5, 0.09, fx, y + 1.25, fz);
        }
        // Canvas slopes down toward the road but stops at the painted edge.
        const near = at(0.3), far = at(1.7);
        const half = 1.5;
        const corner = (point: [number, number], along: number): [number, number] =>
          [point[0] + Math.sin(yaw) * along, point[1] + Math.cos(yaw) * along];
        const [a, b, c, d] = [corner(near, -half), corner(near, half), corner(far, half), corner(far, -half)];
        batch.quad(market.materials.awning, [a[0], y + 2.45, a[1]], [b[0], y + 2.45, b[1]], [c[0], y + 3.0, c[1]], [d[0], y + 3.0, d[1]],
          awningWindow((index + (side > 0 ? 2 : 0)) % 4));
        if (index % 2 === 0) {
          const [lx, lz] = at(0.38);
          lantern(kit, (index + 1) % 4, lx, y + 2.05, lz, 0.9);
          kit.glow(kit.neon[2 + index % 2], lx, lz, 0, 0.5);
        }
      }
    }
  }

  // Lantern strings across the street: a sagging wire with paper lanterns, easy to thin with STRING_LIGHT_SPACING.
  const gaps = stringGaps(kit);
  const wire = '#2a1830';
  let stringIndex = 0;
  for (let nominal = 30; nominal < BAY_SCORE_START - 45; nominal += STRING_LIGHT_SPACING, stringIndex++) {
    const z = nominal + (random() - 0.5) * 2;
    if (gaps.some(gap => z > gap.start && z < gap.end)) continue;
    const half = roadWidth(z) + 3.1;
    const cx = center(z), y = elevation(z);
    const top = 7.2, sag = 1.0;
    const wireAt = (u: number) => y + top - sag * (1 - (2 * u - 1) ** 2);
    const segments = 8;
    for (let i = 0; i < segments; i++) {
      const u0 = i / segments, u1 = (i + 1) / segments;
      const x0 = cx + (2 * u0 - 1) * half, x1 = cx + (2 * u1 - 1) * half;
      const dy = wireAt(u1) - wireAt(u0);
      facade(wire, Math.hypot(x1 - x0, dy) + 0.02, 0.05, 0.05, (x0 + x1) / 2, (wireAt(u0) + wireAt(u1)) / 2, z, undefined, Math.atan2(dy, x1 - x0));
    }
    const halos: Halo[] = [];
    for (let i = 0; i < LANTERNS_PER_STRING; i++) {
      const u = (i + 0.5) / LANTERNS_PER_STRING;
      const x = cx + (2 * u - 1) * half;
      const hang = wireAt(u) - 0.36;
      lantern(kit, [0, 1, 0, 1, 2, 3][(i + stringIndex) % 6], x, hang, z);
      if (i % 2 === 0) halos.push({ x, y: hang, z, phase: random() });
    }
    state.strings.push({ z, halos });
    // Warm and red pools on the road, which also read as reflections once the road is wet.
    const lane = stringIndex % 2 ? 2.6 : -2.6;
    kit.glow(kit.neon[2 + stringIndex % 2], cx + lane, z, 0, 1.15);
  }
  state.strings.sort((a, b) => a.z - b.z);
  batch.flush();

  const puff = new Vector3();
  return ({ distance, night, time, reducedMotion }: SceneryFrame) => {
    const { origin, sprites } = kit;
    let halos = 0;
    if (night > 0.12) {
      for (const string of state.strings) {
        if (string.z < distance - 4 || string.z > distance + 48) continue;
        for (const halo of string.halos) {
          if (halos++ >= MAX_HALOS) break;
          const frame = reducedMotion ? 0 : Math.floor(time * 7 + halo.phase * 4) % 4;
          sprites.add(FX.glow + frame, origin.x + halo.x, origin.y + halo.y, origin.z + halo.z, 1.7, night * 0.6);
        }
      }
    }
    for (const steam of state.steams) {
      if (steam.z < distance - 4 || steam.z > distance + 70) continue;
      for (let i = 0; i < 3; i++) {
        const phase = reducedMotion ? 0.3 + i * 0.25 : (time * 0.5 + steam.phase + i / 3) % 1;
        sprites.add(FX.steam + Math.min(5, Math.floor(phase * 6)), origin.x + steam.x + Math.sin(phase * 5 + steam.phase * 9) * 0.12,
          origin.y + steam.y + phase * 1.9, origin.z + steam.z, 0.5 + phase * 1.1, 0.8 * (1 - phase * 0.75));
      }
    }
    void puff;
  };
}

export const marketScenery: DistrictScenery = {
  facades: FACADES,
  land: { kind: 'yard', color: '#7d6a96', fence: '#d9b6e6' },
  wallTile: color => color === '#27747c' || color === '#9b3d49' ? 'bigBrick' : color === '#3b2b5c' ? 'plaster' : 'brick',
  height: random => 7.5 + random() * 6,
  lot: marketLot,
  street: marketStreet,
};
