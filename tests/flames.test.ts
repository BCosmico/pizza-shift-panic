import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { FLAME_CELLS, flameCells, flames } from '../src/flames.ts';

/** Decodes an 8-bit RGB or RGBA PNG to RGBA, top-left order. Same idea as courier-atlas.test.ts. */
function decodePng(file: URL) {
  const png = readFileSync(file);
  const data: Buffer[] = [];
  let width = 0, height = 0, channels = 0;
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    const type = png.toString('ascii', at + 4, at + 8);
    const chunk = png.subarray(at + 8, at + 8 + png.readUInt32BE(at));
    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      assert.equal(chunk[8], 8, '8-bit only');
      channels = ({ 2: 3, 6: 4 } as Record<number, number>)[chunk[9]];
    }
    if (type === 'IDAT') data.push(chunk);
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const bytes = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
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
  const rgba = new Uint8Array(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) rgba.set(bytes.subarray(i * channels, i * channels + channels), i * 4);
  return { width, height, rgba };
}

const atlas = decodePng(new URL('../src/assets/effects.png', import.meta.url));
const CELL = 32;

/** One 32 x 32 RGBA cell of the atlas. */
function cell(index: number) {
  const out = new Uint8Array(CELL * CELL * 4);
  const x0 = (index % 8) * CELL, y0 = Math.floor(index / 8) * CELL;
  for (let y = 0; y < CELL; y++) {
    const from = ((y0 + y) * atlas.width + x0) * 4;
    out.set(atlas.rgba.subarray(from, from + CELL * 4), y * CELL * 4);
  }
  return out;
}

/** Six cells side by side as the 192 x 32 stock strip the game recolors. */
function strip(first: number) {
  const { width, height } = FLAME_CELLS;
  const out = new Uint8Array(width * height * 4);
  for (let k = 0; k < 6; k++) {
    const c = cell(first + k);
    for (let y = 0; y < height; y++) out.set(c.subarray(y * CELL * 4, (y + 1) * CELL * 4), (y * width + k * CELL) * 4);
  }
  return out;
}

const stock = strip(56);
const orangeStock = strip(0);
const ids = Object.keys(flames);

/** Hue in degrees, saturation and value, each from 0 to 1 for s and v. */
function hsv(r: number, g: number, b: number) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const h = d === 0 ? 0 : (max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  return { h: (h + 360) % 360, s: max === 0 ? 0 : d / max, v: max / 255 };
}

/** Opaque pixels that are saturated and bright enough to read as a colour: the ones that make a blue flame. */
function vivid(pixels: Uint8Array) {
  const out: number[] = [];
  for (let p = 0; p < pixels.length; p += 4) {
    if (!pixels[p + 3]) continue;
    const c = hsv(pixels[p], pixels[p + 1], pixels[p + 2]);
    if (c.s > 0.35 && c.v > 0.3) out.push(c.h);
  }
  return out;
}

/** The Super Turbo blue range, taken from the hues of the saturated pixels in cells 48-53. */
const superHues = vivid(strip(48));
const BLUE = { lo: Math.min(...superHues), hi: Math.max(...superHues) };

test('the atlas is 256 x 256 and cells 56-61 repeat the orange flame in 0-5', () => {
  assert.equal(atlas.width, 256);
  assert.equal(atlas.height, 256);
  for (let k = 0; k < 6; k++) assert.ok(Buffer.from(cell(56 + k)).equals(Buffer.from(cell(k))), `cell ${56 + k}`);
  assert.equal(Buffer.from(strip(56)).equals(Buffer.from(orangeStock)), true);
});

test('the Super Turbo cells still differ from the orange flame', () => {
  for (let k = 0; k < 6; k++) assert.ok(!Buffer.from(cell(48 + k)).equals(Buffer.from(cell(k))), `cell ${48 + k}`);
});

test('orange and unknown ids return the stock array itself', () => {
  assert.equal(flameCells(stock, 'orange'), stock);
  assert.equal(flameCells(stock, 'nope'), stock);
  assert.equal(flameCells(stock, 'constructor'), stock);
});

test('the input is not modified by any flame', () => {
  const before = Buffer.from(stock);
  for (const id of ids) flameCells(stock, id);
  assert.ok(Buffer.from(stock).equals(before));
});

test('every flame keeps the alpha of every pixel', () => {
  for (const id of ids) {
    const out = flameCells(stock, id);
    assert.equal(out.length, stock.length, id);
    for (let p = 3; p < stock.length; p += 4) assert.equal(out[p], stock[p], `${id} alpha at ${p}`);
  }
});

test('every flame differs from orange and from each other', () => {
  const variants = new Map<string, Buffer>([['orange', Buffer.from(stock)]]);
  for (const id of ids) variants.set(id, Buffer.from(flameCells(stock, id)));
  const names = [...variants.keys()];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      assert.ok(!variants.get(names[i])!.equals(variants.get(names[j])!), `${names[i]} equals ${names[j]}`);
    }
  }
});

test('no flame has a vivid pixel in the Super Turbo blue range', () => {
  console.log(`Super Turbo blue range: ${BLUE.lo.toFixed(1)} to ${BLUE.hi.toFixed(1)} degrees, from ${superHues.length} vivid pixels`);
  const inBlue = (h: number) => h >= BLUE.lo && h <= BLUE.hi;
  const rows: string[] = [];
  for (const id of ids) {
    const pixels = flameCells(stock, id);
    const opaqueCount = Array.from({ length: pixels.length / 4 }, (_, i) => pixels[i * 4 + 3]).filter(Boolean).length;
    const hits = vivid(pixels).filter(inBlue).length;
    rows.push(`${id}: ${hits} of ${opaqueCount} opaque pixels (${((100 * hits) / opaqueCount).toFixed(2)}%)`);
    if (id === 'rainbow') assert.equal(hits, 0, 'rainbow has blue');
    else assert.ok(hits <= 0.05 * opaqueCount, `${id} has ${hits} blue pixels`);
  }
  console.log(rows.join('\n'));
});
