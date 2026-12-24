import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { ATLAS, composeAtlas, PRINT_CENTER, prints, SLICE_BOX } from '../src/courier-atlas.ts';
import { catalog, type CatalogItem } from '../src/unlocks.ts';

/** The atlas the game actually loads: the PNG inside courier.glb, as RGBA. */
function stockAtlas() {
  const glb = readFileSync(new URL('../src/assets/courier.glb', import.meta.url));
  const jsonLength = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
  const view = gltf.bufferViews[gltf.images[0].bufferView];
  const start = 28 + jsonLength + (view.byteOffset ?? 0);
  const png = glb.subarray(start, start + view.byteLength);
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

const stock = stockAtlas();
const helmet = (id: string) => catalog.helmet.find(item => item.id === id)!;
const jacket = (id: string) => catalog.jacket.find(item => item.id === id)!;
const hex = (atlas: Uint8Array, x: number, y: number) =>
  Buffer.from(atlas.subarray((y * ATLAS + x) * 4, (y * ATLAS + x) * 4 + 3)).toString('hex');
function changed(a: Uint8Array, b: Uint8Array) {
  const pixels: { x: number; y: number }[] = [];
  for (let y = 0; y < ATLAS; y++) for (let x = 0; x < ATLAS; x++) {
    const i = (y * ATLAS + x) * 4;
    if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) pixels.push({ x, y });
  }
  return pixels;
}

test('both starters return the stock atlas itself', () => {
  assert.equal(composeAtlas(stock, helmet('plain'), jacket('slice')), stock);
});

test('every earned print has data, and only starter jackets do without', () => {
  assert.deepEqual(Object.keys(prints).sort(), catalog.jacket.filter(item => item.unlock).map(item => item.id).sort());
  for (const [id, print] of Object.entries(prints)) {
    assert.ok(print.rows.every(row => row.length === print.rows[0].length), `${id} rows differ in width`);
    for (const char of print.rows.join('')) assert.ok(char === '.' || print.colors[char], `${id} has no color for ${char}`);
  }
});

test('a price of 0 does not make an earned item the original', () => {
  for (const [hat, coat] of [['rank3', 'slice'], ['plain', 'flame']]) {
    assert.ok(changed(stock, composeAtlas(stock, helmet(hat), jacket(coat))).length > 0, `${hat} ${coat}`);
  }
});

/** The helmet loop world.ts used before the atlas moved out, so sold helmets cannot drift. */
function legacyHelmet(style: CatalogItem) {
  const copy = stock.slice();
  const base = [1, 3, 5].map(at => parseInt(style.color.slice(at, at + 2), 16));
  for (let y = 0; y < 58; y++) for (let x = 64; x < 128; x++) {
    const i = (128 * y + x) * 4;
    if (style.id === 'checker') {
      const dark = (Math.floor(x / 8) + Math.floor(y / 8)) % 2;
      copy.set(y >= 24 && y < 40 ? dark ? [25, 21, 33] : [255, 249, 218] : base, i);
    } else copy.set(stock[i] > 170 ? [255, 212, 30] : base, i);
  }
  return copy;
}

test('checker and hot rod pixels are unchanged', () => {
  for (const id of ['checker', 'hotrod']) {
    assert.deepEqual(composeAtlas(stock, helmet(id), jacket('slice')), legacyHelmet(helmet(id)), id);
  }
});

test('a print removes the whole slice and leaves the wedge, hem and everything else alone', () => {
  prints.blank = { colors: {}, rows: ['.'] };
  try {
    const bare = composeAtlas(stock, helmet('plain'), { ...jacket('flame'), id: 'blank' });
    // Only slice pixels changed: the clay and wedge restored under it match the artwork around it.
    for (const { x, y } of changed(stock, bare)) {
      assert.ok(!['cf6841', 'e6864b'].includes(hex(stock, x, y)), `background changed at ${x},${y}`);
    }
    for (let y = 0; y < 54; y++) for (let x = 0; x < 64; x++) {
      assert.ok(['cf6841', 'e6864b'].includes(hex(bare, x, y)), `slice left at ${x},${y}`);
    }
    assert.equal(hex(bare, 32, 15), 'e6864b');
    assert.equal(hex(bare, 32, 55), 'ffbf79');
  } finally {
    delete prints.blank;
  }
});

test('Hot Streak flames sit low on the shell and turn the flat swatches purple', () => {
  const atlas = composeAtlas(stock, helmet('rank3'), jacket('slice'));
  const shell = helmet('rank3').color.slice(1);
  assert.equal(hex(atlas, 75, 4), shell, 'the top of the shell is plain');
  assert.equal(hex(atlas, 75, 57), 'ffd21f', 'flames reach the rim');
  assert.equal(hex(atlas, 72, 96), shell, 'front and top use the shell color');
  for (const { x, y } of changed(stock, atlas)) assert.ok(x >= 64 && (y < 64 || (x < 96 && y >= 88 && y < 104)), `${x},${y}`);
});

test('Extra Cheese drips down a green shell, the same on every face, and covers the crown', () => {
  const atlas = composeAtlas(stock, helmet('stamps7'), jacket('slice'));
  const shell = helmet('stamps7').color.slice(1);
  assert.equal(hex(atlas, 75, 4), 'fff0b0', 'cheese on top');
  assert.equal(hex(atlas, 69, 39), 'fff0b0', 'the long drip');
  assert.equal(hex(atlas, 75, 39), shell, 'green between drips');
  assert.equal(hex(atlas, 72, 61), shell, 'green at the rim');
  assert.equal(hex(atlas, 72, 96), shell, 'front uses the shell color');
  assert.equal(hex(atlas, 88, 96), 'fff0b0', 'the crown is cheese');
  for (let y = 0; y < 64; y++) for (let x = 65; x < 105; x++) assert.equal(hex(atlas, x, y), hex(atlas, x + 20, y));
  for (const { x, y } of changed(stock, atlas)) assert.ok(x >= 64 && (y < 64 || (x < 96 && y >= 88 && y < 104)), `${x},${y}`);
});

test('helmet and print combine without erasing each other', () => {
  for (const hat of ['checker', 'hotrod', 'rank3', 'stamps7']) for (const id of Object.keys(prints)) {
    const both = composeAtlas(stock, helmet(hat), jacket(id));
    const hatOnly = composeAtlas(stock, helmet(hat), jacket('slice'));
    const printOnly = composeAtlas(stock, helmet('plain'), jacket(id));
    assert.deepEqual(changed(both, hatOnly), changed(printOnly, stock), `${hat} ${id}: print`);
    assert.deepEqual(changed(both, printOnly), changed(hatOnly, stock), `${hat} ${id}: helmet`);
    for (const { x, y } of changed(printOnly, stock)) {
      assert.ok(x >= SLICE_BOX.x0 && x < SLICE_BOX.x1 && y >= SLICE_BOX.y0 && y < SLICE_BOX.y1, `${id} at ${x},${y}`);
    }
  }
});

test('a print is mirrored in the atlas, because the mesh mirrors it back', () => {
  prints.probe = { colors: { a: '#010203', b: '#040506' }, rows: ['a.b'] };
  try {
    const atlas = composeAtlas(stock, helmet('plain'), { ...jacket('flame'), id: 'probe' });
    assert.deepEqual([30, 31, 32].map(x => hex(atlas, x, PRINT_CENTER.y)), ['040506', 'cf6841', '010203']);
  } finally {
    delete prints.probe;
  }
});
