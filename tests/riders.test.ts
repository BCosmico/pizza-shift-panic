import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { paintSkin } from '../src/outfits.ts';
import { riderSkins } from '../src/rider-skins.ts';
import { paintRider, riderShapes, shapeBody, type RiderLayer, type Shape } from '../src/riders.ts';

const ATLAS = 128;
type Box = [number, number, number, number];
const CLOTHES: Box[] = [[0, 0, 64, 64], [0, 72, 64, 88], [80, 72, 128, 88], [0, 88, 32, 104], [76, 104, 128, 128], [0, 120, 32, 128]];
const SKIN: Box[] = [[32, 88, 64, 104], [32, 104, 76, 128]];
const HEADGEAR: Box[] = [[64, 0, 128, 64], [64, 72, 80, 88], [64, 88, 96, 104]];
const BACK: Box[] = [[0, 0, 64, 64]];
const LAYER_AREA: Record<RiderLayer, Box[]> = { skin: SKIN, jacket: CLOTHES, picture: BACK, helmet: HEADGEAR };
const LAYERS: RiderLayer[] = ['skin', 'jacket', 'picture', 'helmet'];
const RIDERS = Object.keys(riderSkins);
const WOMEN = ['roxy', 'luna', 'pepper', 'bianca', 'rosa', 'coco'];
const SHAPES: Shape[] = ['regular', 'slim', 'wide', 'broad'];
const EYES: Box = [40, 105, 68, 118];

/** Decodes a non-interlaced 8-bit PNG (RGB, RGBA or indexed) that is 128 x 128 into RGBA. */
function decodePng(png: Buffer): Uint8Array {
  const data: Buffer[] = [];
  let channels = 0;
  let indexed: Buffer | undefined;
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    const type = png.toString('ascii', at + 4, at + 8);
    const chunk = png.subarray(at + 8, at + 8 + png.readUInt32BE(at));
    if (type === 'IHDR') {
      assert.deepEqual([chunk.readUInt32BE(0), chunk.readUInt32BE(4), chunk[8]], [ATLAS, ATLAS, 8]);
      channels = ({ 2: 3, 3: 1, 6: 4 } as Record<number, number>)[chunk[9]];
    }
    if (type === 'PLTE') indexed = chunk;
    if (type === 'IDAT') data.push(chunk);
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = ATLAS * channels;
  const bytes = new Uint8Array(stride * ATLAS);
  for (let y = 0; y < ATLAS; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? bytes[y * stride + x - channels] : 0;
      const up = y ? bytes[(y - 1) * stride + x] : 0;
      const corner = y && x >= channels ? bytes[(y - 1) * stride + x - channels] : 0;
      const p = left + up - corner;
      const [a, b, c] = [left, up, corner].map(v => Math.abs(p - v));
      const paeth = a <= b && a <= c ? left : b <= c ? up : corner;
      bytes[y * stride + x] = raw[y * (stride + 1) + 1 + x] + [0, left, up, (left + up) >> 1, paeth][filter];
    }
  }
  const rgba = new Uint8Array(ATLAS * ATLAS * 4).fill(255);
  for (let i = 0; i < ATLAS * ATLAS; i++) {
    const from = indexed ? indexed.subarray(bytes[i] * 3, bytes[i] * 3 + 3) : bytes.subarray(i * channels, i * channels + 3);
    rgba.set(from, i * 4);
  }
  return rgba;
}

/** The atlas the game actually loads: the PNG inside courier.glb, as RGBA. */
function stockAtlas() {
  const glb = readFileSync(new URL('../src/assets/courier.glb', import.meta.url));
  const jsonLength = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
  const view = gltf.bufferViews[gltf.images[0].bufferView];
  const start = 28 + jsonLength + (view.byteOffset ?? 0);
  return decodePng(glb.subarray(start, start + view.byteLength));
}

const stock = stockAtlas();

/** Whether the byte offset of a pixel (RGBA, multiple of 4) lies inside any box. */
const inside = (boxes: Box[], at: number) => {
  const x = (at / 4) % ATLAS, y = Math.floor(at / 4 / ATLAS);
  return boxes.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1);
};
const where = (at: number) => `${(at / 4) % ATLAS},${Math.floor(at / 4 / ATLAS)}`;

/** Byte offsets of pixels whose RGB differs between two atlases. */
const changed = (a: Uint8Array, b: Uint8Array) => {
  const at: number[] = [];
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) at.push(i);
  return at;
};

const rgbAt = (atlas: Uint8Array, at: number) => [atlas[at], atlas[at + 1], atlas[at + 2]];
const isWhite = (c: number[]) => Math.min(...c) > 225;
const isBlack = (c: number[]) => Math.max(...c) < 40;

/** Byte offsets that a skin's patches write, counting only the '.' that keep the layer beneath. */
function paintedOffsets(skin: { patches: { x: number; y: number; rows: string[] }[] }) {
  const at: number[] = [];
  for (const { x, y, rows } of skin.patches) {
    rows.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx++) if (row[dx] !== '.') at.push((ATLAS * (y + dy) + x + dx) * 4);
    });
  }
  return at.sort((a, b) => a - b);
}

test('each layer touches only its own area', () => {
  for (const id of RIDERS) {
    for (const layer of LAYERS) {
      const copy = stock.slice();
      paintRider(copy, id, layer);
      for (const at of changed(copy, stock)) {
        assert.ok(inside(LAYER_AREA[layer], at), `${id} ${layer} changes ${where(at)}`);
      }
    }
  }
});

test('only roxy and luna have a helmet layer, and sal and rosa have no picture', () => {
  assert.deepEqual(RIDERS.filter(id => riderSkins[id].helmet).sort(), ['luna', 'roxy']);
  assert.deepEqual(riderSkins.sal.picture.patches, []);
  assert.deepEqual(riderSkins.rosa.picture.patches, []);
});

test('the jacket has no emblem: the picture changes exactly its own pixels', () => {
  for (const id of RIDERS) {
    const jacket = stock.slice();
    paintRider(jacket, id, 'jacket');
    const pictured = stock.slice();
    paintRider(pictured, id, 'jacket');
    paintRider(pictured, id, 'picture');
    assert.deepEqual(changed(pictured, jacket).sort((a, b) => a - b), paintedOffsets(riderSkins[id].picture), id);
  }
});

test('the eyes keep Marco\'s whites and pupils; the women add two lashes per eye and nothing else', () => {
  for (const id of RIDERS) {
    const copy = stock.slice();
    for (const layer of LAYERS) paintRider(copy, id, layer);
    const lashes = [0, 0];
    for (let y = EYES[1]; y < EYES[3]; y++) for (let x = EYES[0]; x < EYES[2]; x++) {
      const at = (ATLAS * y + x) * 4;
      const before = rgbAt(stock, at), after = rgbAt(copy, at);
      if (isWhite(before) || isBlack(before)) assert.deepEqual(after, before, `${id} eye pixel ${x},${y}`);
      else if (isBlack(after)) lashes[x < 54 ? 0 : 1]++;
    }
    assert.deepEqual(lashes, WOMEN.includes(id) ? [2, 2] : [0, 0], id);
  }
});

test('marco, unknown ids and missing layers change nothing', () => {
  for (const id of ['marco', 'unknown', 'toString']) {
    for (const layer of LAYERS) {
      const copy = stock.slice();
      paintRider(copy, id, layer);
      assert.deepEqual(copy, stock, `${id} ${layer}`);
    }
  }
  const copy = stock.slice();
  paintRider(copy, 'otis', 'helmet');
  assert.deepEqual(copy, stock);
});

test('body shapes keep the vertex count and height, and leave the head alone', () => {
  const body = [.2, -.5, .1, -.25, 0, .15, .3, .1, -.2, .1, .4, .3, -.4, .22, -.1, .25, .05, .2, .1, .4, .2];
  for (const shape of SHAPES) {
    const out = shapeBody(body, shape);
    assert.equal(out.length, body.length, shape);
    for (let i = 1; i < body.length; i += 3) assert.equal(out[i], Math.fround(body[i]), shape);
    assert.equal(out.constructor, Float32Array);
  }
  const slim = shapeBody(body, 'slim');
  for (let i = 0; i < body.length; i += 3) {
    if (body[i + 1] > .29) assert.deepEqual([slim[i], slim[i + 2]], [Math.fround(body[i]), Math.fround(body[i + 2])]);
  }
  assert.deepEqual(Array.from(shapeBody(body, 'regular')), body.map(Math.fround));
});

test('body shapes follow the mockup formulas and stay symmetric in x', () => {
  const near = (a: ArrayLike<number>, b: number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `${v} vs ${b[i]}`));
  near(shapeBody([.1, -.25, .1], 'slim'), [.1 * .8, -.25, .1 * .92]);
  near(shapeBody([.1, .0, .1], 'slim'), [.1 * .9, 0, .1]);
  near(shapeBody([.1, .1, .1], 'wide'), [.1 * 1.16, .1, .1]);
  near(shapeBody([.1, .25, .1], 'broad'), [.1 * (1 + .08 * .6), .25, .1]);
  near(shapeBody([.1, -.1, .1], 'wide'), [.1 * 1.16, -.1, .1 * 1.28]);
  const body = [.2, -.5, .1, -.25, 0, .15, .3, .1, -.2, .1, .4, .3, .22, .05, -.1, .25, .05, .2];
  const mirror = (p: number[]) => p.map((v, i) => i % 3 === 0 ? -v : v);
  for (const shape of SHAPES) {
    assert.deepEqual(Array.from(shapeBody(mirror(body), shape)), Array.from(shapeBody(body, shape)).map((v, i) => i % 3 === 0 ? -v : v), shape);
  }
});

test('every rider has a body shape, and riders with a shape have data', () => {
  for (const id of RIDERS) assert.ok(Object.hasOwn(riderShapes, id), id);
  for (const shape of Object.values(riderShapes)) assert.ok(SHAPES.includes(shape));
  assert.equal(riderShapes.sal, 'wide');
  assert.equal(riderShapes.viggo, 'broad');
});

test('every palette character has a color, patch rows fit the atlas, and colors are hex', () => {
  for (const { skin, jacket, picture, helmet } of Object.values(riderSkins)) {
    for (const layer of [skin, jacket, picture, helmet]) {
      if (!layer) continue;
      for (const hex of Object.values(layer.colors)) assert.match(hex, /^#[0-9a-f]{6}$/i);
      for (const patch of layer.patches) {
        assert.ok(patch.rows.length > 0);
        const width = patch.rows[0].length;
        assert.ok(patch.x >= 0 && patch.y >= 0 && patch.x + width <= ATLAS && patch.y + patch.rows.length <= ATLAS);
        for (const row of patch.rows) {
          assert.equal(row.length, width);
          assert.doesNotMatch(row, /['\\`]/);
          for (const ch of row) assert.ok(ch === '.' || layer.colors[ch], `no color for ${ch}`);
        }
      }
    }
  }
});

test('alpha stays 255 after every rider and helmet layer', () => {
  for (const id of RIDERS) {
    const copy = stock.slice();
    for (const layer of LAYERS) paintRider(copy, id, layer);
    for (let at = 3; at < copy.length; at += 4) assert.equal(copy[at], 255, id);
  }
  const copy = stock.slice();
  paintSkin(copy, riderSkins.roxy.skin);
  for (let at = 3; at < copy.length; at += 4) assert.equal(copy[at], 255);
});
