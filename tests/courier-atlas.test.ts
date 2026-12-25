import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { ATLAS, composeAtlas, PRINT_CENTER, prints, SLICE_BOX } from '../src/courier-atlas.ts';
import { riderSkins } from '../src/rider-skins.ts';
import { catalog, type CatalogItem } from '../src/unlocks.ts';
import { hats } from '../src/wardrobe.ts';
import { hairColors, hatColors } from '../src/wardrobe-colors.ts';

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
const own = catalog.outfit[0];
/** The atlas for the rider's own clothes with this helmet and jacket. */
const compose = (hat: CatalogItem, coat: CatalogItem, outfit = own) =>
  composeAtlas(stock, { outfit, helmet: hat, jacket: coat });
const HEADGEAR = [[64, 0, 128, 64], [64, 72, 80, 88], [64, 88, 96, 104]];
const headgear = (x: number, y: number) => HEADGEAR.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1);
/** Hats are shapes of their own, with no painted helmet. */
const isHat = (item: CatalogItem) => hats.includes(item.id);
const matching = (item: CatalogItem) => !isHat(item) && !!item.unlock && 'outfit' in item.unlock;
/** Hair and hat colors, for the wardrobe's meshes. */
const CELLS = [0, 64, 128, 72];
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

test('all starters return the stock atlas itself', () => {
  assert.equal(compose(helmet('plain'), jacket('slice')), stock);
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
    assert.ok(changed(stock, compose(helmet(hat), jacket(coat))).length > 0, `${hat} ${coat}`);
  }
});

test('checker has a checked band on an enamel shell', () => {
  const atlas = compose(helmet('checker'), jacket('slice'));
  assert.equal(hex(atlas, 76, 28), 'fff9da', 'a light check');
  assert.equal(hex(atlas, 68, 28), '191521', 'a dark check beside it');
  assert.equal(hex(atlas, 76, 36), '191521', 'the second row is offset');
  for (const y of [22, 41]) assert.equal(hex(atlas, 90, y), '191521', `a dark line borders the band at ${y}`);
});

test('hot rod keeps the whole bolt, in gold', () => {
  const atlas = compose(helmet('hotrod'), jacket('slice'));
  const golds = ['fffbd0', 'ffe840', 'ffd020', 'ffa818', 'c05a10'];
  let bolt = 0;
  for (let y = 0; y < 64; y++) for (let x = 64; x < 128; x++) {
    const i = (y * ATLAS + x) * 4;
    const warm = stock[i] > stock[i + 2];
    assert.equal(golds.includes(hex(atlas, x, y)), warm, `${x},${y}`);
    if (warm) bolt++;
  }
  assert.ok(bolt > 700, `${bolt} bolt pixels`);
});

test('every sold or earned helmet repaints the front and leaves no stock teal', () => {
  const teal = new Set<string>();
  for (let y = 0; y < 64; y++) for (let x = 64; x < 68; x++) teal.add(hex(stock, x, y));
  // 'plain', 'none' and 'bolt' wear no paint of their own.
  for (const item of catalog.helmet.filter(item => !isHat(item) && !['plain', 'none', 'bolt'].includes(item.id))) {
    const atlas = compose(item, jacket('slice'));
    // A matching helmet takes its front color from its skin, not from the item.
    if (!matching(item)) assert.equal(hex(atlas, 72, 96), item.color.slice(1), `${item.id} front`);
    for (let y = 0; y < 64; y++) for (let x = 64; x < 128; x++) assert.ok(!teal.has(hex(atlas, x, y)), `${item.id} at ${x},${y}`);
  }
});

test('a print removes the whole slice and leaves the wedge, hem and everything else alone', () => {
  prints.blank = { colors: {}, rows: ['.'] };
  try {
    const bare = compose(helmet('plain'), { ...jacket('flame'), id: 'blank' });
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
  const atlas = compose(helmet('rank3'), jacket('slice'));
  const shell = helmet('rank3').color.slice(1);
  const rgb = (x: number, y: number) => [0, 2, 4].map(at => parseInt(hex(atlas, x, y).slice(at, at + 2), 16));
  const purple = ([r, g, b]: number[]) => b > r && r > g;
  const flame = ([r, g, b]: number[]) => r > g && r > b;
  for (let x = 64; x < 128; x++) {
    assert.ok(purple(rgb(x, 4)), `the top of the shell is plain at ${x}`);
    assert.ok(flame(rgb(x, 57)), `flames reach the rim at ${x}`);
  }
  assert.equal(hex(atlas, 72, 96), shell, 'front and top use the shell color');
  for (const { x, y } of changed(stock, atlas)) assert.ok(x >= 64 && (y < 64 || (x < 96 && y >= 88 && y < 104)), `${x},${y}`);
});

test('Extra Cheese drips down a green shell, the same on every face, and covers the crown', () => {
  const atlas = compose(helmet('stamps7'), jacket('slice'));
  const shell = helmet('stamps7').color.slice(1);
  const green = (x: number, y: number) => {
    const [r, g, b] = [0, 2, 4].map(at => parseInt(hex(atlas, x, y).slice(at, at + 2), 16));
    return g > r && g > b;
  };
  for (let x = 64; x < 128; x++) {
    assert.ok(!green(x, 4), `cheese on top at ${x}`);
    assert.ok(green(x, 61), `green at the rim at ${x}`);
  }
  assert.ok(!green(69, 39), 'the long drip');
  assert.ok(green(75, 39), 'green between drips');
  assert.equal(hex(atlas, 72, 96), shell, 'front uses the shell color');
  assert.equal(hex(atlas, 88, 96), 'fff0b0', 'the crown is cheese');
  for (let y = 0; y < 64; y++) for (let x = 65; x < 105; x++) assert.equal(hex(atlas, x, y), hex(atlas, x + 20, y));
  for (const { x, y } of changed(stock, atlas)) assert.ok(x >= 64 && (y < 64 || (x < 96 && y >= 88 && y < 104)), `${x},${y}`);
});

test('helmet and print combine without erasing each other', () => {
  for (const hat of ['checker', 'hotrod', 'rank3', 'stamps7']) for (const id of Object.keys(prints)) {
    const both = compose(helmet(hat), jacket(id));
    const hatOnly = compose(helmet(hat), jacket('slice'));
    const printOnly = compose(helmet('plain'), jacket(id));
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
    const atlas = compose(helmet('plain'), { ...jacket('flame'), id: 'probe' });
    assert.deepEqual([30, 31, 32].map(x => hex(atlas, x, PRINT_CENTER.y)), ['040506', 'cf6841', '010203']);
  } finally {
    delete prints.probe;
  }
});

test('matching helmets repaint the front and touch only the headgear', () => {
  const items = catalog.helmet.filter(matching);
  assert.equal(items.length, 7);
  for (const item of items) {
    const pixels = changed(compose(item, jacket('slice')), stock);
    assert.ok(pixels.length > 0, item.id);
    for (const { x, y } of pixels) assert.ok(headgear(x, y), `${item.id} at ${x},${y}`);
  }
});

test('every outfit combines with every helmet and jacket', () => {
  const pristine = stock.slice();
  const hats = catalog.helmet.map(item => ({ item, alone: compose(item, jacket('slice')) }));
  const prints = catalog.jacket.map(item => ({ item, alone: compose(helmet('plain'), item) }));
  const expected = new Uint8Array(stock.length);
  for (const outfit of catalog.outfit) {
    const clothes = compose(helmet('plain'), jacket('slice'), outfit);
    assert.equal(clothes === stock, outfit === own, outfit.id);
    for (const hat of hats) for (const coat of prints) {
      // Under another outfit the print does nothing.
      expected.set(outfit === own ? coat.alone : clothes);
      // The dino outfit's back spikes keep their colors in the hair half of the cells, whatever the headgear.
      const [left, top, right, bottom] = CELLS;
      const middle = (left + right) / 2;
      for (const region of [...HEADGEAR, [left, top, middle, bottom], [middle, top, right, bottom]]) {
        const [x0, y0, x1, y1] = region;
        const source = outfit.id === 'dino' && y0 === top && x1 === middle ? clothes : hat.alone;
        for (let y = y0; y < y1; y++) {
          const from = (y * ATLAS + x0) * 4;
          expected.set(source.subarray(from, from + (x1 - x0) * 4), from);
        }
      }
      const atlas = compose(hat.item, coat.item, outfit);
      assert.ok(Buffer.from(atlas.buffer).equals(expected), `${outfit.id} ${hat.item.id} ${coat.item.id}`);
    }
  }
  assert.deepEqual(stock, pristine);
});

const dressed = (rider: string, hat = 'plain', outfit = 'own', coat = 'slice') => composeAtlas(stock, { rider,
  outfit: catalog.outfit.find(item => item.id === outfit)!, helmet: helmet(hat), jacket: jacket(coat) });
const cell = (atlas: Uint8Array, k: number) => '#' + hex(atlas, k * 8 + 4, 68);

test('a hat leaves the helmet paint alone and fills the hair and hat cells', () => {
  // The dino and shark headgear wear their own painted helmet, so they are checked by the test below.
  for (const item of catalog.helmet.filter(item => isHat(item) && !['dino', 'shark'].includes(item.id))) {
    const atlas = compose(item, jacket('slice'));
    for (const { x, y } of changed(stock, atlas)) assert.ok(y >= 64 && y < 72, `${item.id} at ${x},${y}`);
    assert.equal(cell(atlas, 0), hairColors.marco[0], item.id);
    assert.equal(cell(atlas, 8), hatColors[item.id][0], item.id);
  }
});

test('the dino and shark headgear wear their own painted helmet under the spikes', () => {
  for (const id of ['dino', 'shark']) {
    const atlas = compose(helmet(id), jacket('slice'));
    assert.ok(changed(stock, atlas).some(({ x, y }) => headgear(x, y)), id);
    assert.equal(cell(atlas, 8), hatColors[id][0], id);
  }
});

test("Marco's own look and the original helmet need no paint, but his bare head does", () => {
  assert.equal(dressed('marco', 'bolt'), stock);
  assert.equal(cell(dressed('marco', 'none'), 0), hairColors.marco[0]);
});

test('every rider gets their own clothes, hair colors and no stock slice', () => {
  for (const rider of Object.keys(riderSkins)) {
    const atlas = dressed(rider);
    assert.equal(cell(atlas, 0), hairColors[rider][0], rider);
    assert.notEqual(hex(atlas, PRINT_CENTER.x, PRINT_CENTER.y), hex(stock, PRINT_CENTER.x, PRINT_CENTER.y), rider);
  }
});

test("under an outfit nothing of the rider's jacket or picture shows", () => {
  // The body panels: everything left of the helmet and above the cells, and the sleeves and legs below them.
  const clothes = (atlas: Uint8Array) => [hex(atlas, PRINT_CENTER.x, PRINT_CENTER.y), hex(atlas, 32, 4), hex(atlas, 32, 55)];
  for (const rider of Object.keys(riderSkins)) for (const outfit of catalog.outfit.slice(1)) {
    const atlas = dressed(rider, 'none', outfit.id, 'flame');
    assert.deepEqual(clothes(atlas), clothes(dressed('marco', 'none', outfit.id)), `${rider} ${outfit.id}`);
  }
});

test("a print on another rider keeps their jacket around it, without Marco's clay", () => {
  prints.probe = { colors: { a: '#010203' }, rows: ['a'] };
  try {
    for (const rider of Object.keys(riderSkins)) {
      const atlas = dressed(rider, 'plain', 'own', 'flame');
      const probed = composeAtlas(stock, { rider, outfit: own, helmet: helmet('plain'),
        jacket: { ...jacket('flame'), id: 'probe' } });
      assert.equal(hex(probed, PRINT_CENTER.x, PRINT_CENTER.y), '010203', rider);
      assert.ok(changed(atlas, probed).length > 1, `${rider}: the flame print replaces the probe`);
      assert.notEqual(hex(probed, 20, 30), 'cf6841', rider);
    }
  } finally {
    delete prints.probe;
  }
});

test('roxy and luna wear their painted helmet as their own look and under the extra shapes', () => {
  for (const rider of ['roxy', 'luna']) {
    const panel = (atlas: Uint8Array) => Buffer.from(atlas.subarray(0, ATLAS * 64 * 4)).toString('base64');
    assert.notEqual(hex(dressed(rider), 72, 96), hex(stock, 72, 96), rider);
    assert.equal(panel(dressed(rider, 'bolt')).length, panel(stock).length);
    assert.equal(hex(dressed(rider, 'bolt'), 72, 96), hex(stock, 72, 96), `${rider} borrows the original`);
  }
});
