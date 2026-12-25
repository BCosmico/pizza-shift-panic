/**
 * Patterned scooter paint. The painted panels get three flat projections (side, top and front) in one 256 x 256
 * texture, with a darker copy below for the shaded panels. Everything else keeps the model's color chips, moved into
 * one corner. Both sides of the scooter share a projection, so every pattern is mirrored.
 */
export const patterns: readonly string[] = ['stripes', 'checker', 'candy', 'melon', 'pepperoni', 'tiger',
  'camo', 'cow', 'leopard', 'flames', 'circuit', 'galaxy'];

/** Width and height of a pattern texture. */
export const PATTERN_SIZE = 256;
/** The model's own color chips are 64 x 64 and sit at this row. */
const STOCK_SIZE = 64;
const STOCK_ROW = 64;
/** How far down the darker copy starts. */
const SHADED = 128;
const Z0 = -1.25;
/** The chips of the painted panels: red, light and shade. The vents are drawn on the first two. */
const RED = 0xcc403e, LIGHT = 0xed6053, SHADE = 0x982e37;

/** 0 looks from the side (z along, y up), 1 from above (x, z), 2 from the front or back (x, y). */
type Axis = 0 | 1 | 2;

/** Where a point of a painted panel falls, in texture pixels. */
function place(axis: Axis, x: number, y: number, z: number): [number, number] {
  if (axis === 0) return [(z - Z0) / 2.56 * 128, (1.48 - y) / 1.28 * 64];
  if (axis === 1) return [192 + (x + .64) / 1.28 * 64, (z - Z0) / 2.56 * 128];
  return [128 + (x + .64) / 1.28 * 64, (1.48 - y) / 1.28 * 64];
}

/** New texture coordinates for one of the scooter's meshes. `stock` is the model's 64 x 64 RGBA atlas. */
export function patternUVs(positions: ArrayLike<number>, normals: ArrayLike<number>, uvs: ArrayLike<number>,
  indices: ArrayLike<number>, stock: Uint8Array): Float32Array {
  const out = new Float32Array(uvs.length);
  for (let i = 0; i < uvs.length; i += 2) {
    out[i] = uvs[i] * STOCK_SIZE / PATTERN_SIZE;
    out[i + 1] = (uvs[i + 1] * STOCK_SIZE + STOCK_ROW) / PATTERN_SIZE;
  }
  for (let t = 0; t < indices.length; t += 3) {
    const corners = [indices[t], indices[t + 1], indices[t + 2]];
    const [u, v] = [0, 1].map(a => corners.reduce((sum, k) => sum + uvs[k * 2 + a], 0) / 3);
    const at = (Math.floor(v * STOCK_SIZE) * STOCK_SIZE + Math.floor(u * STOCK_SIZE)) * 4;
    const chip = stock[at] << 16 | stock[at + 1] << 8 | stock[at + 2];
    if (chip !== RED && chip !== LIGHT && chip !== SHADE) continue;
    const normal = [0, 1, 2].map(a => Math.abs(normals[corners[0] * 3 + a]));
    const axis = normal.indexOf(Math.max(...normal)) as Axis;
    for (const k of corners) {
      const [px, py] = place(axis, positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2]);
      out[k * 2] = px / PATTERN_SIZE;
      out[k * 2 + 1] = (py + (chip === SHADE ? SHADED : 0)) / PATTERN_SIZE;
    }
  }
  return out;
}

/** The color at a point of the scooter. `px` and `py` are the texture pixel, for speckles one pixel wide. */
type Pattern = (axis: Axis, x: number, y: number, z: number, px: number, py: number) => number;

/** A remainder that is never negative. */
const mod = (a: number, b: number) => (a % b + b) % b;
/** The two coordinates that lie in the projection's plane. */
const along = (axis: Axis, x: number, y: number, z: number): [number, number] =>
  axis === 0 ? [z, y] : axis === 1 ? [x, z] : [x, y];

/** A seeded number from 0 to 1 for a grid cell. */
function random(i: number, j: number, n: number) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(n, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1103515245);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

/** Distance to the nearest ragged spot on a jittered, staggered grid, in spot radii. */
function grid(a: number, b: number, cell: number, radius: number, seed: number) {
  let best = 9;
  const j0 = Math.floor(b / cell);
  for (let j = j0 - 1; j < j0 + 2; j++) {
    const i0 = Math.floor(a / cell - .5 * mod(j, 2));
    for (let i = i0 - 1; i < i0 + 3; i++) {
      const u = (i + .5 * mod(j, 2) + .5 + (random(i, j, seed) - .5) * .32) * cell;
      const v = (j + .5 + (random(i, j, seed + 1) - .5) * .28) * cell;
      const distance = Math.sqrt((a - u) ** 2 + (b - v) ** 2);
      // A spot is at most 1.56 times the radius, so most cells cannot win and need no outline.
      if (distance >= best * radius * 1.56) continue;
      const turn = Math.atan2(b - v, a - u);
      const size = radius * (.8 + random(i, j, seed + 2) * .4)
        * (1 + .18 * Math.sin(2 * turn + i) + .12 * Math.sin(3 * turn + j));
      best = Math.min(best, distance / size);
    }
  }
  return best;
}

/** 1 at the middle of each tongue of flame, 0 between them. */
const tongue = (a: number, width: number) => 1 - Math.abs(2 * mod(a / width, 1) - 1);

/**
 * Flames that rise from the lower edge of the flanks, tail and leg shield, and run forward from the tail along the
 * top, so they show from behind.
 */
const flames: Pattern = (axis, x, y, z) => {
  let heat: number;
  if (axis === 0) {
    // The tongues lean back, as if the wind took them.
    const lean = z + (y - .4) * .5;
    heat = .6 + tongue(lean, .27) ** 1.5 * (.32 + .1 * Math.sin(lean * 11)) - y;
  } else if (axis === 2) {
    heat = .65 + tongue(x + .07, .14) ** 1.5 * (.24 + .06 * Math.cos(x * 14)) - y;
  } else {
    const length = .2 + tongue(x + .08, .16) ** 1.5 * .55;
    heat = Math.max(length + .2 - (z - Z0), length - (1.2 - z)) * .5;
  }
  return heat > .26 ? 0xfff0a0 : heat > .14 ? 0xffc81e : heat > .03 ? 0xff7a14 : heat > -.035 ? 0xd8221a : 0x201a28;
};

const designs: Record<string, Pattern> = {
  stripes: (axis, x, y) => {
    if (axis === 0) return y > .74 && y < .84 || y > .87 && y < .9 ? 0xffffff : 0x1f5fd8;
    return Math.abs(x) < .1 || Math.abs(x) > .14 && Math.abs(x) < .17 ? 0xffffff : 0x1f5fd8;
  },
  checker: (axis, x, y, z) => {
    const [a, b] = along(axis, x, y, z);
    return mod(Math.floor(a / .13) + Math.floor(b / .13), 2) ? 0xf8f4ea : 0xe0302c;
  },
  candy: (axis, x, y, z) => {
    const [a, b] = along(axis, x, y, z);
    return mod(a + b, .3) < .15 ? 0xe0243a : 0xfff6f2;
  },
  melon: (axis, x, y, z) => {
    const h = axis === 1 ? 1.2 : y;
    const [a, b] = along(axis, x, y, z);
    if (h < .52) return mod(a + .03 * Math.sin(y * 40), .2) < .09 ? 0x1f7a34 : 0x58c04a;
    if (h < .6) return 0xf0f8d8;
    const u = mod(a, .24) - .12, v = mod(b, .22) - .11;
    return (u / .022) ** 2 + (v / .042) ** 2 < 1 ? 0x2a1a1e : 0xff4a5e;
  },
  pepperoni: (axis, x, y, z, px, py) => {
    const spot = grid(...along(axis, x, y, z), .27, .088, 9);
    return spot < .8 ? 0xd8301e : spot < 1 ? 0x8a1610 : (px * 7 + py * 13) % 11 ? 0xffc83a : 0xffe48a;
  },
  tiger: (axis, x, y, z) => {
    const [a, b] = along(axis, x, y, z);
    const wave = Math.sin(a * 19 + Math.sin(b * 8) * 1.6);
    const edge = axis ? .55 : .55 - .2 * Math.abs(y - .75);
    return wave > edge + .1 ? 0x20161c : axis === 1 || y > .45 ? 0xff8a1e : 0xfff0d8;
  },
  camo: (axis, x, y, z) => {
    const [a, b] = along(axis, x, y, z);
    const v = Math.sin(a * 8 + Math.sin(b * 9)) + Math.sin(b * 11 + Math.sin(a * 7) * 1.4);
    return v > .8 ? 0xff4aa0 : v > -.1 ? 0xff9ad0 : v > -.9 ? 0xb83ae0 : 0xfff0fa;
  },
  cow: (axis, x, y, z) => grid(...along(axis, x, y, z), .3, .115, 3) < 1 ? 0x2a2430 : 0xfbf7ee,
  leopard: (axis, x, y, z) => {
    const spot = grid(...along(axis, x, y, z), .15, .058, 5);
    return spot < .5 ? 0xc8741e : spot < 1 ? 0x3a1c14 : 0xffc04a;
  },
  flames,
  circuit: (_axis, _x, _y, _z, px, py) => {
    const gx = px % 16, gy = py % 16;
    if ((gx - 3) ** 2 + (gy - 12) ** 2 <= 4) return 0xb8ffe0;
    return gy === 4 && gx < 11 || gx === 10 && gy >= 4 && gy < 13 || gy === 12 && gx >= 10 ? 0x22e8a0 : 0x0c2a3a;
  },
  galaxy: (axis, x, y, z, px, py) => {
    const [a, b] = along(axis, x, y, z);
    const v = Math.sin(a * 4 + b * 3) + Math.sin(b * 7 - a * 2) * .6;
    if ((px * 73 + py * 151 + px * py * 7) % 97 === 0) return 0xffffff;
    return v > 1.15 ? 0xff5ac8 : v > .5 ? 0x8a3ae0 : v > -.4 ? 0x3a2aa0 : 0x181448;
  },
};

/** How bright the darker copy is. Flames glow, so they lose less. */
const shading: Record<string, number> = { flames: .9 };

/** The RGBA pixels of one pattern, with the model's own chips `stock` in their corner. */
export function scooterTexture(stock: Uint8Array, id: string): Uint8Array {
  const design = designs[id];
  const shade = shading[id] ?? .62;
  const pixels = new Uint8Array(PATTERN_SIZE * PATTERN_SIZE * 4).fill(128);
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  const put = (px: number, py: number, color: number, light: number) => {
    const at = (py * PATTERN_SIZE + px) * 4;
    pixels[at] = Math.round((color >> 16) * light);
    pixels[at + 1] = Math.round((color >> 8 & 255) * light);
    pixels[at + 2] = Math.round((color & 255) * light);
  };
  // The side view fills the first 128 columns, the front the next 64 and the top the last 64.
  for (let py = 0; py < SHADED; py++) for (let px = 0; px < PATTERN_SIZE; px++) {
    const axis: Axis = px >= 192 ? 1 : px < 128 ? 0 : 2;
    if (axis !== 1 && py >= 64) continue;
    const height = 1.48 - py / 64 * 1.28;
    const color = axis === 0 ? design(0, .5, height, Z0 + px / 128 * 2.56, px, py)
      : axis === 1 ? design(1, (px - 192) / 64 * 1.28 - .64, 1.4, Z0 + py / 128 * 2.56, px, py)
      : design(2, (px - 128) / 64 * 1.28 - .64, height, 1, px, py);
    put(px, py, color, 1);
    put(px, py + SHADED, color, shade);
  }
  for (let y = 0; y < STOCK_SIZE; y++) {
    pixels.set(stock.subarray(y * STOCK_SIZE * 4, (y + 1) * STOCK_SIZE * 4), (y + STOCK_ROW) * PATTERN_SIZE * 4);
  }
  return pixels;
}
