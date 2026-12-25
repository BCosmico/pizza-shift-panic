import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { PATTERN_SIZE, patterns, patternUVs, scooterTexture } from '../src/scooter-patterns.ts';
import { paints } from '../src/unlocks.ts';

const file = readFileSync(new URL('../src/assets/scooter.glb', import.meta.url));
const jsonLength = file.readUInt32LE(12);
const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
const binary = file.subarray(28 + jsonLength);
const view = (i: number) => binary.subarray(gltf.bufferViews[i].byteOffset ?? 0,
  (gltf.bufferViews[i].byteOffset ?? 0) + gltf.bufferViews[i].byteLength);
function read(i: number): number[] {
  const { bufferView, componentType, count, type } = gltf.accessors[i];
  const length = count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[type as 'VEC3'];
  const bytes = view(bufferView);
  return Array.from({ length }, (_, k) => componentType === 5126 ? bytes.readFloatLE(k * 4) : bytes.readUInt16LE(k * 2));
}

/** The model's 64 x 64 atlas, from its PNG. */
function atlas() {
  const png = view(gltf.images[0].bufferView);
  const data: Buffer[] = [], palette: number[] = [];
  let channels = 0;
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    const kind = png.toString('latin1', at + 4, at + 8);
    const chunk = png.subarray(at + 8, at + 8 + png.readUInt32BE(at));
    if (kind === 'IHDR') channels = ({ 2: 3, 3: 1, 6: 4 } as Record<number, number>)[chunk[9]];
    if (kind === 'PLTE') palette.push(...chunk);
    if (kind === 'IDAT') data.push(chunk);
  }
  const rows = inflateSync(Buffer.concat(data));
  const stride = 64 * channels;
  const raw = new Uint8Array(64 * stride);
  for (let y = 0; y < 64; y++) for (let x = 0; x < stride; x++) {
    const filter = rows[y * (stride + 1)];
    const a = x >= channels ? raw[y * stride + x - channels] : 0;
    const b = y ? raw[(y - 1) * stride + x] : 0;
    const c = y && x >= channels ? raw[(y - 1) * stride + x - channels] : 0;
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
    raw[y * stride + x] = rows[y * (stride + 1) + 1 + x] + guess;
  }
  const rgba = new Uint8Array(64 * 64 * 4).fill(255);
  for (let i = 0; i < 64 * 64; i++) {
    const at = i * channels;
    rgba.set(channels === 1 ? palette.slice(raw[at] * 3, raw[at] * 3 + 3) : raw.subarray(at, at + 3), i * 4);
  }
  return rgba;
}

const stock = atlas();
const painted = ['cc403e', 'ed6053', '982e37'];
const meshes = gltf.meshes.map((mesh: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }) => {
  const { attributes, indices } = mesh.primitives[0];
  return { name: mesh.name, positions: read(attributes.POSITION), normals: read(attributes.NORMAL),
    uvs: read(attributes.TEXCOORD_0), indices: read(indices) };
});
const chipAt = (pixels: Uint8Array, size: number, u: number, v: number) => {
  const at = (Math.floor(v * size) * size + Math.floor(u * size)) * 4;
  return Buffer.from(pixels.subarray(at, at + 3)).toString('hex');
};

test('the twelve patterns cover every patterned paint on sale', () => {
  assert.equal(patterns.length, 12);
  for (const id of ['stripes', 'checker', 'candy', 'melon', 'pepperoni', 'tiger']) {
    assert.ok(patterns.includes(id) && paints.some(paint => paint.id === id), id);
  }
});

test('only the painted panels leave the model\'s own chips, and no vertex serves two regions', () => {
  const texture = scooterTexture(stock, 'galaxy');
  let panels = 0;
  for (const { name, positions, normals, uvs, indices } of meshes) {
    const wrapped = patternUVs(positions, normals, uvs, indices, stock);
    const regions = new Map<number, string>();
    for (let t = 0; t < indices.length; t += 3) {
      const corners: number[] = indices.slice(t, t + 3);
      const centre = (list: ArrayLike<number>, a: number) => corners.reduce((sum, k) => sum + list[k * 2 + a], 0) / 3;
      const chip = chipAt(stock, 64, centre(uvs, 0), centre(uvs, 1));
      const isPanel = painted.includes(chip);
      const normal = [0, 1, 2].map(a => Math.abs(normals[corners[0] * 3 + a]));
      const region = isPanel ? `${normal.indexOf(Math.max(...normal))} ${chip === '982e37'}` : 'chip';
      for (const k of corners) {
        assert.equal(regions.get(k) ?? region, region, `${name} vertex ${k}`);
        regions.set(k, region);
      }
      if (isPanel) { panels++; continue; }
      // The same color as before, from the chips' new corner.
      assert.equal(chipAt(texture, PATTERN_SIZE, centre(wrapped, 0), centre(wrapped, 1)), chip, name);
      for (const k of corners) {
        assert.ok(Math.abs(wrapped[k * 2] - uvs[k * 2] / 4) < 1e-6);
        assert.ok(Math.abs(wrapped[k * 2 + 1] - (uvs[k * 2 + 1] + 1) / 4) < 1e-6);
      }
    }
    assert.ok(wrapped.every(n => n >= 0 && n <= 1), name);
    if (name !== 'Scooter mesh') assert.equal(panels, 0, 'the wheels have no paint');
  }
  assert.ok(panels > 200);
});

test('each pattern is opaque, the same every time, different from the others and quick', () => {
  // A first pass, so the timing is not of compiling.
  for (const id of patterns) scooterTexture(stock, id);
  const seen = new Set<string>();
  let slowest = 0;
  for (const id of patterns) {
    const start = performance.now();
    const pixels = scooterTexture(stock, id);
    slowest = Math.max(slowest, performance.now() - start);
    assert.equal(pixels.length, PATTERN_SIZE * PATTERN_SIZE * 4);
    assert.deepEqual(scooterTexture(stock, id), pixels, id);
    assert.ok(pixels.every((v, i) => i % 4 !== 3 || v === 255), id);
    for (let y = 0; y < 64; y++) {
      const at = (y + 64) * PATTERN_SIZE * 4;
      assert.deepEqual(pixels.subarray(at, at + 256), stock.subarray(y * 256, y * 256 + 256), `${id} chips`);
    }
    seen.add(Buffer.from(pixels).toString('base64'));
  }
  assert.equal(seen.size, patterns.length);
  console.log(`slowest pattern texture: ${slowest.toFixed(1)} ms`);
  // The goal is 30 ms. Test files run side by side, so allow much more here.
  assert.ok(slowest < 150, `${slowest} ms`);
});
