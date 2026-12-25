import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { helmetSkins, outfitSkins } from '../src/outfit-skins.ts';
import { masked, paintOutfit, paintSkin } from '../src/outfits.ts';

const ATLAS = 128;
type Box = [number, number, number, number];
const CLOTHES: Box[] = [[0, 0, 64, 64], [0, 72, 64, 88], [80, 72, 128, 88], [0, 88, 32, 104], [76, 104, 128, 128], [0, 120, 32, 128]];
const SKIN: Box[] = [[32, 88, 64, 104], [32, 104, 76, 128]];
const HEADGEAR: Box[] = [[64, 0, 128, 64], [64, 72, 80, 88], [64, 88, 96, 104]];
const OUTFITS = ['chef', 'racer', 'bee', 'ninja', 'robot', 'astro', 'bones', 'santa', 'aloha', 'dino', 'dapper', 'shark'];
const HELMETS = ['racer', 'bee', 'ninja', 'robot', 'astro', 'bones', 'aloha', 'dino', 'shark'];
/** The only colors the ninja's face shows below its eye band: the mask cloth. */
const MASK_CLOTH = ['#363b72'];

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

/** A committed mockup of one outfit, from art/rider-concepts/outfits, as RGBA. */
const mockup = (name: string) => decodePng(readFileSync(new URL(`../art/rider-concepts/outfits/${name}.png`, import.meta.url)));

const stock = stockAtlas();

const inside = (boxes: Box[], at: number) => {
  const x = (at / 4) % ATLAS, y = Math.floor(at / 4 / ATLAS);
  return boxes.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1);
};

/** Pixel byte offsets (RGBA, multiples of 4) that differ between two atlases. */
const changed = (a: Uint8Array, b: Uint8Array) => {
  const at: number[] = [];
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) at.push(i);
  return at;
};

const ownedBy = (id: string): Box[] => [...CLOTHES, ...(masked.includes(id) ? SKIN : [])];

/** The RGBA bytes of every pixel inside the boxes, in order. */
const pixelsIn = (atlas: Uint8Array, boxes: Box[]) => {
  const out: number[] = [];
  for (let at = 0; at < atlas.length; at += 4) if (inside(boxes, at)) out.push(...atlas.subarray(at, at + 3));
  return out;
};

const hexAt = (atlas: Uint8Array, at: number) =>
  '#' + [0, 1, 2].map(c => atlas[at + c].toString(16).padStart(2, '0')).join('');

test('every outfit paints only clothes, and skin only when masked', () => {
  assert.deepEqual(Object.keys(outfitSkins).sort(), [...OUTFITS].sort());
  for (const id of Object.keys(outfitSkins)) {
    const copy = stock.slice();
    paintOutfit(copy, id);
    for (const at of changed(copy, stock)) {
      const allowed = inside(CLOTHES, at) || (masked.includes(id) && inside(SKIN, at));
      assert.ok(allowed, `${id} changes pixel ${(at / 4) % ATLAS},${Math.floor(at / 4 / ATLAS)}`);
      assert.ok(!inside(HEADGEAR, at), `${id} changes the helmet`);
    }
  }
});

test('unmasked outfits leave the face and hands byte-identical', () => {
  for (const id of OUTFITS.filter(id => !masked.includes(id))) {
    const copy = stock.slice();
    paintOutfit(copy, id);
    assert.deepEqual(pixelsIn(copy, SKIN), pixelsIn(stock, SKIN), id);
  }
});

test('helmet skins touch only the headgear, and exist for nine helmets', () => {
  assert.deepEqual(Object.keys(helmetSkins).sort(), [...HELMETS].sort());
  for (const id of HELMETS) {
    const copy = stock.slice();
    paintSkin(copy, helmetSkins[id]);
    const touched = changed(copy, stock);
    assert.ok(touched.length > 0, id);
    for (const at of touched) assert.ok(inside(HEADGEAR, at), `${id} paints outside the headgear`);
  }
});

test('painting "own" or an unknown id changes nothing', () => {
  const copy = stock.slice();
  for (const id of ['own', 'unknown', 'toString']) paintOutfit(copy, id);
  assert.deepEqual(copy, stock);
});

test('every palette character has a color, and every patch row has one length', () => {
  for (const skin of [...Object.values(outfitSkins), ...Object.values(helmetSkins)]) {
    for (const [key, hex] of Object.entries(skin.colors)) {
      assert.match(hex, /^#[0-9a-f]{6}$/i, key);
    }
    for (const patch of skin.patches) {
      assert.ok(patch.rows.length > 0);
      const width = patch.rows[0].length;
      for (const row of patch.rows) {
        assert.equal(row.length, width);
        assert.doesNotMatch(row, /['\\`]/);
        for (const ch of row) assert.ok(ch === '.' || skin.colors[ch], `no color for ${ch}`);
      }
    }
  }
});

test('alpha stays 255 after every outfit and helmet', () => {
  for (const id of OUTFITS) {
    const copy = stock.slice();
    paintOutfit(copy, id);
    if (HELMETS.includes(id)) paintSkin(copy, helmetSkins[id]);
    for (let at = 3; at < copy.length; at += 4) assert.equal(copy[at], 255, id);
  }
});

test('the ninja shows only mask cloth below the eyes', t => {
  const copy = stock.slice();
  paintOutfit(copy, 'ninja');
  const below: Box[] = [[32, 117, 76, 128]];
  const colors = new Set<string>();
  for (let at = 0; at < copy.length; at += 4) if (inside(below, at)) colors.add(hexAt(copy, at));
  t.diagnostic(`ninja colors at y 117..127, x 32..75: ${[...colors].join(' ')}`);
  assert.deepEqual([...colors], MASK_CLOTH);
});

test('outfits and helmets match their committed mockups in the owned areas', () => {
  for (const id of OUTFITS) {
    const copy = stock.slice();
    paintOutfit(copy, id);
    const expected = mockup(id);
    // The ninja's red stripes on sleeves and legs came after the mockup, so that it shows at night.
    if (id === 'ninja') for (const x0 of [22, 38, 86, 102]) for (let y = 72; y < 88; y++) for (let x = x0; x < x0 + 4; x++) {
      const at = (y * 128 + x) * 4;
      assert.ok(copy[at] > 200, `stripe at ${x},${y}`);
      copy.set(expected.subarray(at, at + 4), at);
    }
    assert.deepEqual(pixelsIn(copy, ownedBy(id)), pixelsIn(expected, ownedBy(id)), id);
  }
  for (const id of HELMETS) {
    const copy = stock.slice();
    paintSkin(copy, helmetSkins[id]);
    assert.deepEqual(pixelsIn(copy, HEADGEAR), pixelsIn(mockup(id), HEADGEAR), `${id} headgear`);
  }
});
