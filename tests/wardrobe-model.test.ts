// The wardrobe GLB (art/courier/build_wardrobe.py): node names, budgets, color cells and fit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hairColors, hatColors } from '../src/wardrobe-colors.ts';

const RIDERS = ['marco', 'pepper', 'roxy', 'sal', 'otis', 'luna', 'kenji', 'bianca', 'coco', 'dex', 'viggo', 'rosa'];
const HATS = ['chef', 'antennae', 'viking', 'santa', 'party', 'prop', 'cowboy', 'slice', 'wizard', 'king', 'cone', 'duck',
  'tophat', 'dino', 'shark', 'cap'];
const SWINGS = ['hair.roxy.swing', 'hair.luna.swing', 'hat.santa.swing', 'hat.antennae.swing', 'hat.prop.swing'];
const FACES = ['face.sal', 'face.viggo', 'face.santa'];
const NODES = [...RIDERS.flatMap((id) => [`hair.${id}`, `hair.${id}.flat`]), ...HATS.map((id) => `hat.${id}`),
  ...SWINGS, ...FACES, 'back.dino'];

type V = [number, number, number];
const file = readFileSync(new URL('../src/assets/wardrobe.glb', import.meta.url));
const jsonLength = file.readUInt32LE(12);
const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
const binary = file.subarray(28 + jsonLength);

function read(index: number): number[][] {
  const { bufferView, componentType, count, type, normalized } = gltf.accessors[index];
  const view = gltf.bufferViews[bufferView];
  const size = ({ 5120: 1, 5123: 2, 5126: 4 } as Record<number, number>)[componentType];
  const width = ({ SCALAR: 1, VEC2: 2, VEC3: 3 } as Record<string, number>)[type];
  return Array.from({ length: count }, (_, i) => Array.from({ length: width }, (_, k) => {
    const at = view.byteOffset + i * (view.byteStride ?? size * width) + k * size;
    const value = componentType === 5126 ? binary.readFloatLE(at)
      : componentType === 5123 ? binary.readUInt16LE(at) : binary.readInt8(at);
    return normalized ? value / (componentType === 5123 ? 65535 : 127) : value;
  }));
}

/** A node's triangles in the body mesh's space, with their color cells. */
function mesh(name: string) {
  const node = gltf.nodes.find((n: { name: string }) => n.name === name);
  assert.ok(node, `missing node ${name}`);
  const [primitive] = gltf.meshes[node.mesh].primitives;
  const points = read(primitive.attributes.POSITION)
    .map((p) => p.map((v, k) => v + node.translation[k] - (k === 1 ? 1.35 : 0)) as V);
  const uvs = read(primitive.attributes.TEXCOORD_0);
  const index = read(primitive.indices).map(([i]) => i);
  const triangles = Array.from({ length: index.length / 3 }, (_, t) => index.slice(t * 3, t * 3 + 3).map((i) => points[i]));
  return { node, points, uvs, triangles };
}

const count = (name: string) => gltf.nodes.some((n: { name: string }) => n.name === name) ? mesh(name).triangles.length : 0;

test('the contracted nodes exist, and only they', () => {
  assert.deepEqual(gltf.nodes.map((n: { name: string }) => n.name).sort(), [...NODES].sort());
  for (const name of NODES) {
    const { node } = mesh(name);
    assert.ok(!node.rotation && !node.scale && !node.matrix, `${name} has more than a translation`);
    if (!SWINGS.includes(name)) assert.deepEqual(node.translation, [0, 1.35, 0], name);
  }
  assert.ok(file.length < 300_000, `${file.length} bytes`);
});

test('hairstyles and hats keep to 250 triangles', () => {
  for (const id of RIDERS) {
    const extra = count(`hair.${id}.swing`) + count(`face.${id}`);
    for (const name of [`hair.${id}`, `hair.${id}.flat`]) assert.ok(count(name) + extra <= 250, `${name}: ${count(name) + extra}`);
  }
  for (const id of HATS) assert.ok(count(`hat.${id}`) + count(`hat.${id}.swing`) <= 250, id);
});

test('every triangle uses one color cell of its half, and the cell has a color', () => {
  for (const name of NODES) {
    const [kind, id] = name.split('.');
    const hat = kind === 'hat' || name === 'face.santa';
    // The back spikes use cells 6 and 7, which no hair does.
    const first = kind === 'back' ? 6 : 0;
    const colors = kind === 'back' ? hatColors.dino : hat ? hatColors[id] : hairColors[id];
    assert.ok(colors.length <= (kind === 'hair' || kind === 'face' && !hat ? 6 : 8), name);
    for (const [u, v] of mesh(name).uvs) {
      const cell = Math.round((u * 128 - 4) / 8);
      assert.ok(Math.abs(u - (8 * cell + 4) / 128) < 1e-4 && Math.abs(v - 68 / 128) < 1e-4, `${name}: uv ${u} ${v}`);
      assert.ok(cell >= (hat ? 8 : 0) && cell < (hat ? 16 : 8), `${name}: cell ${cell}`);
      assert.match(colors[cell % 8 - first] ?? '', /^#[0-9a-f]{6}$/, `${name}: cell ${cell}`);
    }
  }
});

// The painted helmet of build_courier.py: y (mesh space), forward centre, half width, half depth.
const SHELL = [[.41, .05, .17, .18], [.45, .05, .205, .215], [.60, .06, .21, .23], [.685, .06, .16, .18], [.72, .06, .09, .10]];

/** Distance inside the eight-sided shell, negative outside. */
function inside([x, y, z]: V): number {
  const i = Math.max(0, SHELL.findIndex((row) => row[0] >= y) - 1);
  const [a, b] = [SHELL[i], SHELL[i + 1]];
  const t = (y - a[0]) / (b[0] - a[0]);
  const [cz, w, d] = [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t);
  const ring = Array.from({ length: 8 }, (_, j) => {
    const angle = 2 * Math.PI * (j - .5) / 8;
    return [w * Math.sin(angle), cz - d * Math.cos(angle)];
  });
  return Math.min(SHELL.at(-1)![0] - y, ...ring.map(([px, pz], j) => {
    const [qx, qz] = ring[(j + 1) % 8];
    return ((qx - px) * (z - pz) - (qz - pz) * (x - px)) / Math.hypot(qx - px, qz - pz);
  }));
}

test('flat hair stays inside the painted helmet', () => {
  for (const id of RIDERS) for (const point of mesh(`hair.${id}.flat`).points) {
    const [x, y, z] = point;
    if (y < .505) continue; // hangs by the shell's lower edge: side curls, the ponytail's tie, long hair
    if (y <= .601 && z > .12 && Math.abs(x) < .19) continue; // in the open face, up to the head's rim
    assert.ok(inside(point) >= .012 - 1e-4, `${id}: ${point.map((v) => v.toFixed(3))} is ${inside(point).toFixed(3)} inside`);
  }
});

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Whether the ray leaves through the outer face of a triangle, so the camera sees that face over `from`. */
function covers(from: V, direction: V, [a, b, c]: V[]): boolean {
  const e1 = sub(b, a), e2 = sub(c, a);
  if (dot(cross(e1, e2), direction) <= 0) return false;
  const p = cross(direction, e2), det = dot(e1, p);
  if (Math.abs(det) < 1e-12) return false;
  const s = sub(from, a), u = dot(s, p) / det, q = cross(s, e1), v = dot(direction, q) / det;
  return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && dot(e2, q) / det > 0;
}

test('no hair comes through a hat', () => {
  // Points over each flat hairstyle: corners, edge middles and centres.
  const WEIGHTS = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [1 / 3, 1 / 3, 1 / 3]];
  const samples = new Map<string, V>();
  for (const id of RIDERS) for (const t of mesh(`hair.${id}.flat`).triangles) for (const weights of WEIGHTS) {
    const point = [0, 1, 2].map((k) => t[0][k] * weights[0] + t[1][k] * weights[1] + t[2][k] * weights[2]) as V;
    samples.set(point.map((v) => v.toFixed(4)).join(), point);
  }
  // dino and shark sit on the painted helmet instead.
  for (const id of HATS.filter((name) => name !== 'dino' && name !== 'shark')) {
    const { triangles } = mesh(`hat.${id}`);
    for (const point of samples.values()) {
      if (point[1] < .645) continue; // shows below the hat's edge
      const away = sub(point, [0, .55, .07]);
      assert.ok(triangles.some((t) => covers(point, away, t)), `${id}: hair at ${point.map((v) => v.toFixed(3))}`);
    }
  }
});
