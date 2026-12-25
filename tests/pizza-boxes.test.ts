import assert from 'node:assert/strict';
import test from 'node:test';
import { CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure.js';
import { boxArt } from '../src/box-art.ts';
import { BOX_TEXTURE, boxModel, type BoxModel } from '../src/pizza-boxes.ts';

const IDS = ['melon', 'gift', 'cheese', 'dice', 'check', 'ladybug', 'chest', 'boombox', 'goldbar'];

/** Signed area of each triangle against its vertex normal: negative means the winding points into the box. */
function windingSigns(positions: ArrayLike<number>, normals: ArrayLike<number>, indices: ArrayLike<number>) {
  const signs: number[] = [];
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]];
    const p = (i: number) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    const [pa, pb, pc] = [p(a), p(b), p(c)];
    const e1 = pb.map((v, i) => v - pa[i]), e2 = pc.map((v, i) => v - pa[i]);
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const n = [normals[a * 3], normals[a * 3 + 1], normals[a * 3 + 2]];
    signs.push(Math.sign(cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2]));
  }
  return signs;
}

test('every design id has a box model; old designs and unknown ids have none', () => {
  for (const id of IDS) assert.ok(boxModel(id), id);
  for (const id of ['kraft', 'pizzeria', 'midnight', 'nope', 'constructor', '__proto__']) assert.equal(boxModel(id), undefined, id);
});

test('pixel buffer is the texture size, fully opaque', () => {
  for (const id of IDS) {
    const { pixels } = boxModel(id) as BoxModel;
    assert.equal(pixels.length, BOX_TEXTURE.width * BOX_TEXTURE.height * 4);
    for (let i = 3; i < pixels.length; i += 4) assert.equal(pixels[i], 255, id);
  }
});

test('picture rows have the right lengths and every character has a color', () => {
  for (const id of IDS) {
    const { colors, top, side } = boxArt[id];
    assert.equal(top.length, 48, id);
    assert.equal(side.length, 24, id);
    for (const row of [...top, ...side]) {
      assert.equal(row.length, BOX_TEXTURE.width, id);
      for (const key of row) assert.match(colors[key] ?? '', /^#[0-9a-f]{6}$/, `${id} ${key}`);
    }
  }
});

test('positions fit the rack footprint and stay under the boombox handle', () => {
  for (const id of IDS) {
    const { positions } = boxModel(id) as BoxModel;
    for (let i = 0; i < positions.length; i += 3) {
      assert.ok(Math.abs(positions[i]) <= 0.34 + 1e-9, `${id} x ${positions[i]}`);
      assert.ok(Math.abs(positions[i + 2]) <= 0.245 + 1e-9, `${id} z ${positions[i + 2]}`);
      assert.ok(positions[i + 1] >= 0 && positions[i + 1] <= 0.39, `${id} y ${positions[i + 1]}`);
    }
  }
});

test('uvs are in 0..1 and indices and normals are valid', () => {
  for (const id of IDS) {
    const { uvs, indices, normals, positions } = boxModel(id) as BoxModel;
    assert.ok(uvs.every((v) => v >= 0 && v <= 1), id);
    assert.equal(indices.length % 3, 0, id);
    assert.ok(indices.every((i) => Number.isInteger(i) && i >= 0 && i < positions.length / 3), id);
    for (let i = 0; i < normals.length; i += 3) {
      assert.ok(Math.abs(Math.hypot(normals[i], normals[i + 1], normals[i + 2]) - 1) < 1e-9, id);
    }
  }
});

test('winding points into the box, the same sign as Babylon box', () => {
  const babylon = CreateBoxVertexData({ size: 1 });
  const reference = windingSigns(babylon.positions as number[], babylon.normals as number[], babylon.indices as number[]);
  assert.ok(reference.every((s) => s < 0));
  for (const id of IDS) {
    const { positions, normals, indices } = boxModel(id) as BoxModel;
    const signs = windingSigns(positions, normals, indices);
    assert.ok(signs.every((s) => s === reference[0]), id);
  }
});

test('gift has extra bow geometry and the others do not', () => {
  const plain = boxModel('melon') as BoxModel;
  assert.equal(plain.positions.length / 3, 24);
  assert.ok((boxModel('gift') as BoxModel).positions.length > plain.positions.length);
});

test('two calls give equal data', () => {
  for (const id of IDS) assert.deepEqual(boxModel(id), boxModel(id));
});
